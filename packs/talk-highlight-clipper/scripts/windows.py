#!/usr/bin/env python3
"""Window splitting and candidate merging for long transcripts.

Subcommands
  merge-srt        join per-part SRTs (transcribe_media run part by part) into one master SRT
  split            cut master SRT into overlapping windows of `id|time|text` rows for the Agent
  split-chapters   chapter-first mode: one window per group of consecutive chapters (chapters.json), topic-aligned
  fix-names       replace misrecognized names in an SRT using a user-confirmed map {"wrong": "right"}
  merge-candidates join per-window candidate JSONs into one candidates.json, dedupe overlaps

Examples
  python3 -I windows.py merge-srt --parts p1.srt p2.srt --offsets 0 1200 --out master.srt
  python3 -I windows.py split master.srt --size-min 60 --overlap-min 4 --out-dir work/windows [--exclude exclude.json]
  python3 -I windows.py merge-candidates w01.json w02.json --source-duration 10800 --category interview_live --out candidates.json

exclude.json: {"ranges": [{"start": 0, "end": 300, "type": "intro_smalltalk"}, ...]}  (absolute seconds)
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import fmt_clock, load_json, read_srt, write_json, write_srt, write_text_lf  # noqa: E402


def cmd_merge_srt(a) -> None:
    offsets = a.offsets or [0.0] * len(a.parts)
    if len(offsets) != len(a.parts):
        sys.exit("--offsets must have one value per part")
    merged = []
    for path, off in zip(a.parts, offsets):
        for c in read_srt(path):
            merged.append({"start": c["start"] + off, "end": c["end"] + off, "text": c["text"]})
    merged.sort(key=lambda c: (c["start"], c["end"]))
    out, dropped = [], 0
    for c in merged:  # parts that overlap produce duplicate cues
        if out and abs(c["start"] - out[-1]["start"]) < 0.3 and c["text"] == out[-1]["text"]:
            dropped += 1
            continue
        out.append(c)
    write_srt(a.out, out)
    print(f"cues: {len(out)} (dropped duplicates: {dropped}) -> {a.out}; last end {fmt_clock(out[-1]['end']) if out else '-'}")


def make_windows(duration: float, size: float, overlap: float, min_tail: float) -> list:
    stride = size - overlap
    if stride <= 0:
        sys.exit("overlap must be smaller than size")
    wins, start = [], 0.0
    while True:
        end = min(duration, start + size)
        wins.append([start, end])
        if end >= duration:
            break
        start += stride
    if len(wins) > 1 and (wins[-1][1] - wins[-1][0]) < min_tail:  # tiny tail: absorb into previous
        wins[-2][1] = wins[-1][1]
        wins.pop()
    return wins


def in_ranges(mid: float, ranges: list) -> bool:
    return any(r["start"] <= mid < r["end"] for r in ranges)


def cmd_split(a) -> None:
    cues = read_srt(a.srt)
    if not cues:
        sys.exit("empty SRT")
    ranges = load_json(a.exclude)["ranges"] if a.exclude else []
    duration = max(c["end"] for c in cues)
    wins = make_windows(duration, a.size_min * 60.0, a.overlap_min * 60.0, a.min_tail_min * 60.0)
    out_dir = Path(a.out_dir).expanduser()
    out_dir.mkdir(parents=True, exist_ok=True)
    index = {"source_duration": duration, "excluded_ranges": ranges, "windows": []}
    for n, (ws, we) in enumerate(wins, 1):
        rows, skipped = [], 0
        for gid, c in enumerate(cues):
            if c["end"] <= ws or c["start"] >= we:
                continue
            if in_ranges((c["start"] + c["end"]) / 2, ranges):
                skipped += 1
                continue
            rows.append(f"{gid}|{fmt_clock(c['start'])}|{c['text']}")
        name = f"window_{n:02d}.txt"
        header = (f"# window {n}/{len(wins)} absolute {ws:.1f}-{we:.1f} s; rows are id|start(H:MM:SS.s)|text; "
                  f"report start/end as ABSOLUTE seconds\n")
        write_text_lf(out_dir / name, header + "\n".join(rows) + "\n")
        index["windows"].append({"n": n, "start": ws, "end": we, "file": name, "rows": len(rows), "excluded_cues": skipped})
    write_json(out_dir / "windows.json", index)
    print(f"duration {duration:.1f}s -> {len(wins)} window(s) in {out_dir}")
    for w in index["windows"]:
        print(f"  {w['file']}: {w['start']:.0f}-{w['end']:.0f}s rows={w['rows']} excluded={w['excluded_cues']}")


def group_chapters(chapters: list, max_sec: float) -> list:
    """Greedy: consecutive chapters share one window until adding the next would exceed max_sec."""
    groups, cur = [], []
    for ch in sorted(chapters, key=lambda c: c["start"]):
        if cur and ch["end"] - cur[0]["start"] > max_sec:
            groups.append(cur)
            cur = []
        cur.append(ch)
    if cur:
        groups.append(cur)
    return groups


def cmd_split_chapters(a) -> None:
    """One window per group of consecutive chapters (chapter-first mode): small contexts, topic-aligned."""
    cues = read_srt(a.srt)
    data = load_json(a.chapters)
    chapters = data["chapters"] if isinstance(data, dict) else data
    if not cues or not chapters:
        sys.exit("empty SRT or no chapters")
    ranges = load_json(a.exclude)["ranges"] if a.exclude else []
    out_dir = Path(a.out_dir).expanduser()
    out_dir.mkdir(parents=True, exist_ok=True)
    groups = group_chapters(chapters, a.max_window_min * 60.0)
    index = {"source_duration": max(c["end"] for c in cues), "pad_sec": a.pad_sec, "windows": []}
    for n, grp in enumerate(groups, 1):
        ws, we = max(0.0, grp[0]["start"] - a.pad_sec), grp[-1]["end"] + a.pad_sec
        rows = [f"{gid}|{fmt_clock(c['start'])}|{c['text']}" for gid, c in enumerate(cues)
                if c["end"] > ws and c["start"] < we and not in_ranges((c["start"] + c["end"]) / 2, ranges)]
        listing = "; ".join(f"{g['id']} {g['start']:.1f}-{g['end']:.1f} \"{g.get('title', '')}\"" for g in grp)
        name = f"window_ch{n:02d}.txt"
        header = (f"# chapter window {n}/{len(groups)} absolute {ws:.1f}-{we:.1f} s; chapters: {listing}; rows are "
                  f"id|start(H:MM:SS.s)|text; report start/end as ABSOLUTE seconds; a pick must stay inside ONE chapter\n")
        write_text_lf(out_dir / name, header + "\n".join(rows) + "\n")
        index["windows"].append({"n": n, "start": ws, "end": we, "file": name, "rows": len(rows),
                                 "chapters": [g["id"] for g in grp]})
    write_json(out_dir / "windows.json", index)
    print(f"{len(chapters)} chapter(s) -> {len(groups)} window(s) in {out_dir}")
    for w in index["windows"]:
        print(f"  {w['file']}: {w['start']:.0f}-{w['end']:.0f}s rows={w['rows']} chapters={','.join(w['chapters'])}")


def cmd_fix_names(a) -> None:
    mapping = load_json(a.map)
    cues = read_srt(a.srt)
    hits = {k: 0 for k in mapping}
    # longest first: a short wrong form must not eat a longer one that contains it
    ordered = sorted(mapping.items(), key=lambda kv: -len(kv[0]))
    for c in cues:
        for wrong, right in ordered:
            n = c["text"].count(wrong)
            if n:
                c["text"] = c["text"].replace(wrong, right)
                hits[wrong] += n
    write_srt(a.out, cues)
    print("replacements:", ", ".join(f"{k}->{mapping[k]} x{v}" for k, v in hits.items()) or "none", f"-> {a.out}")


def overlap_ratio(a: dict, b: dict) -> float:
    inter = max(0.0, min(a["end"], b["end"]) - max(a["start"], b["start"]))
    short = min(a["end"] - a["start"], b["end"] - b["start"])
    return inter / short if short > 0 else 0.0


def rough_quality(c: dict) -> float:
    s = c.get("scores") or {}
    vals = [v for v in s.values() if isinstance(v, (int, float)) and not isinstance(v, bool)]
    return sum(vals) / len(vals) if vals else 0.0


def cmd_merge_candidates(a) -> None:
    pool, problems, notes = [], [], []
    for path in a.files:
        data = load_json(path)
        items = data["candidates"] if isinstance(data, dict) else data
        if isinstance(data, dict):
            notes.extend(data.get("chapter_notes", []) + ([data["chapter_note"]] if data.get("chapter_note") else []))
        for c in items:
            s, e = c.get("start"), c.get("end")
            ok = all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in (s, e))
            if not ok or not 0 <= s < e or (a.source_duration and e > a.source_duration + 1e-6):
                problems.append({"file": Path(path).name, "id": c.get("id"), "problem": "bad_time_range_or_beyond_source"})
                continue
            c = dict(c)
            c["origin"] = Path(path).name
            pool.append(c)
    pool.sort(key=lambda c: (-rough_quality(c), -(c["end"] - c["start"])))
    kept, dups = [], []
    for c in pool:
        hit = next((k for k in kept if overlap_ratio(c, k) > a.dedupe_overlap), None)
        if hit:
            dups.append({"dropped": c.get("id"), "origin": c["origin"], "kept": hit.get("id"), "kept_origin": hit["origin"]})
        else:
            kept.append(c)
    kept.sort(key=lambda c: c["start"])
    for i, c in enumerate(kept, 1):
        c["window_id"] = c.get("id")
        c["id"] = f"c{i}"
    result = {"category": a.category, "source_duration": a.source_duration, "candidates": kept, "chapter_notes": notes,
              "merge_report": {"input": len(pool) + len(problems), "kept": len(kept), "duplicates": dups, "rejected": problems}}
    write_json(a.out, result)
    print(f"input {result['merge_report']['input']} -> kept {len(kept)}, duplicates {len(dups)}, rejected {len(problems)} -> {a.out}")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("merge-srt")
    m.add_argument("--parts", nargs="+", required=True)
    m.add_argument("--offsets", nargs="+", type=float)
    m.add_argument("--out", required=True)
    s = sub.add_parser("split")
    s.add_argument("srt")
    s.add_argument("--size-min", type=float, default=60)
    s.add_argument("--overlap-min", type=float, default=4)
    s.add_argument("--min-tail-min", type=float, default=8)
    s.add_argument("--exclude")
    s.add_argument("--out-dir", required=True)
    sc = sub.add_parser("split-chapters")
    sc.add_argument("srt")
    sc.add_argument("--chapters", required=True, help="chapters.json (import_autoclip.py or the chapter-map prompt)")
    sc.add_argument("--max-window-min", type=float, default=20)
    sc.add_argument("--pad-sec", type=float, default=15)
    sc.add_argument("--exclude")
    sc.add_argument("--out-dir", required=True)
    f = sub.add_parser("fix-names")
    f.add_argument("srt")
    f.add_argument("--map", required=True)
    f.add_argument("--out", required=True)
    c = sub.add_parser("merge-candidates")
    c.add_argument("files", nargs="+")
    c.add_argument("--source-duration", type=float)
    c.add_argument("--category", default="interview_live")
    c.add_argument("--dedupe-overlap", type=float, default=0.5)
    c.add_argument("--out", required=True)
    a = p.parse_args()
    {"merge-srt": cmd_merge_srt, "split": cmd_split, "split-chapters": cmd_split_chapters, "fix-names": cmd_fix_names,
     "merge-candidates": cmd_merge_candidates}[a.cmd](a)


if __name__ == "__main__":
    main()
