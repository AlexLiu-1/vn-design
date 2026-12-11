#!/usr/bin/env python3
"""Bridge: turn an AutoClip project's metadata into chapters.json (read-only; never calls AutoClip).

Why: AutoClip's outline -> timeline -> score steps already give a cheap, time-ordered chapter map of a long
video (topic, start/end, 0-1 score, one-line reason). This pack uses it as a *chapter layer*: a pool of search
windows for highlight picking and the raw material for collections. AutoClip chapters are NOT final shorts:
in a real run they were 51-299 s (mean 139 s) and covered 91% of the video.

Reads (all optional except step3_all_scored.json), from <project>/metadata/:
  step3_all_scored.json  every scored topic (id, outline, content, start_time, end_time, final_score, recommend_reason)
  step4_titles.json      generated_title per id (missing/equal to outline = title generation failed for that id)
  step5_collections.json AutoClip's own collections (kept as a reference, never trusted for grouping)
  quality_report.json    duration profile, merges, coverage, selection info
  input.srt              the transcript AutoClip used (path is recorded; its timing is source-absolute)

Optional bridge: only needed if you already ran AutoClip. <AutoClip project folder> is the project folder shown
by AutoClip's own settings (it contains metadata/).

Usage:
  python3 -I import_autoclip.py --project "<AutoClip project folder>" \
      --out work/chapters.json [--pack pack.json]
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import load_json, parse_ts, read_srt, punct_ratio, write_json  # noqa: E402
from score_spread import extract_scores, spread  # noqa: E402


def meta_dir(project: str) -> Path:
    p = Path(project).expanduser()
    if (p / "metadata").is_dir():
        return p / "metadata"
    if (p / "step3_all_scored.json").exists():
        return p
    sys.exit(f"not an AutoClip project/metadata dir: {p}")


def maybe(path: Path):
    return load_json(path) if path.exists() else None


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--pack", default=str(Path(__file__).resolve().parent.parent / "pack.json"))
    a = ap.parse_args()

    md = meta_dir(a.project)
    scored = load_json(md / "step3_all_scored.json")
    if not scored:
        sys.exit("step3_all_scored.json is empty: nothing to import")
    titles = {str(t.get("id")): t for t in (maybe(md / "step4_titles.json") or [])}
    q = maybe(md / "quality_report.json") or {}
    pack = load_json(a.pack) if Path(a.pack).exists() else {}
    cat = (pack.get("scoring", {}).get("overrides", {}).get("category", {}) or {})
    max_short = (cat.get("duration") or {}).get("max_sec", 120)
    threshold = (q.get("step3") or {}).get("threshold", 0.7)
    cal = pack.get("calibration", {})

    chapters, warnings = [], []
    for c in sorted(scored, key=lambda x: int(x.get("id", 0))):
        cid = str(c["id"])
        start, end = parse_ts(c["start_time"]), parse_ts(c["end_time"])
        gen = (titles.get(cid) or {}).get("generated_title")
        fallback = (not gen) or gen == c.get("outline")
        outline = c.get("outline", "")
        chapters.append({
            "id": f"ch{cid}", "autoclip_id": cid,
            "start": round(start, 3), "end": round(end, 3), "duration": round(end - start, 3),
            "title": gen if not fallback else outline,
            "title_fallback": fallback,
            "outline": outline,
            # outline parts are separated by the full-width semicolon (；)
            "outline_parts": [x for x in outline.split("；") if x],
            "subtopics": c.get("content") if isinstance(c.get("content"), list) else [],
            "autoclip_score": c.get("final_score"),
            "autoclip_reason": c.get("recommend_reason", ""),
            "score_source": c.get("score_source", ""),
            "too_long_for_short": (end - start) > max_short,
        })

    n_fallback = sum(1 for c in chapters if c["title_fallback"])
    if n_fallback:
        warnings.append(f"title_fallback: {n_fallback}/{len(chapters)} chapters have no generated title (using the outline text); "
                        f"write titles in the Agent step, do not ship these")
    sp = spread(extract_scores(chapters), threshold, cal.get("max_pass_rate", 0.7), cal.get("min_spread", 0.2),
                cal.get("rank_share", 0.4), 1)
    if sp.get("non_discriminative"):
        warnings.append(f"scores_not_discriminative: pass_rate={sp['pass_rate']} spread={sp['spread']}; "
                        f"rank by score instead of trusting the threshold (suggested keep {sp['suggested_keep']})")
    n_long = sum(1 for c in chapters if c["too_long_for_short"])
    if n_long:
        warnings.append(f"too_long_for_short: {n_long}/{len(chapters)} chapters exceed {max_short:.0f} s; use them as search "
                        f"windows for highlights, not as shorts")

    srt_path = md / "input.srt"
    transcript = {"path": str(srt_path) if srt_path.exists() else None}
    if srt_path.exists():
        cues = read_srt(srt_path)
        transcript.update({"cues": len(cues), "punct_ratio": round(punct_ratio(cues), 3)})
        if transcript["punct_ratio"] < 0.05:
            warnings.append("transcript has no sentence punctuation: sentence-level cuts rely on cue boundaries + silences")
        # characters that only occur in Traditional Chinese text (to flag script mix-ups)
        if any(ch in "".join(c["text"] for c in cues[:50]) for ch in "這個們說會對時裡麼"):
            warnings.append("transcript looks Traditional Chinese (AutoClip's Whisper default); names/terms may differ from the "
                            "LLM-corrected titles. Prefer a Simplified SRT from VN transcribe_media and pass it as srt_path.")

    s2 = q.get("step2") or {}
    out = {
        "source": "autoclip", "project_dir": str(md.parent), "total_sec": (s2.get("profile") or {}).get("total_sec"),
        "coverage": s2.get("coverage"), "profile": s2.get("profile"), "merged_topics": s2.get("merged", []),
        "selection": q.get("step3"), "score_spread": sp, "transcript": transcript,
        "autoclip_collections": maybe(md / "step5_collections.json") or [],
        "warnings": warnings, "chapters": chapters,
    }
    write_json(a.out, out)
    print(f"{len(chapters)} chapters -> {a.out}  (coverage={out['coverage']}, pass_rate={sp.get('pass_rate')}, "
          f"title_fallback={n_fallback}, too_long_for_short={n_long})")
    for w in warnings:
        print("  WARN", w)


if __name__ == "__main__":
    main()
