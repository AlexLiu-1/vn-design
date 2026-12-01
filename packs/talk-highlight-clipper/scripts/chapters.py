#!/usr/bin/env python3
"""Chapter layer for the two-stage flow:  stage 1 = chapters that tile the whole video,
stage 2 = 0..N complete highlights INSIDE each chapter, then a coverage check.

(Idea from autoclip's outline -> timeline steps; the coverage check and the per-chapter quota are new.)

Subcommands
  merge     per-window chapter-map JSONs (prompts/chapter-map.md) or an import_autoclip.py chapters.json
            -> one chapters.json: overlap resolution, edges snapped to cue boundaries (pauses preferred),
            small gaps closed, too-short chapters merged, too-long ones flagged, every gap listed
            (a gap the model did not explain in `skipped` needs review)
  assign    give every candidate a chapter_id (largest overlap); flag candidates that cross chapters or sit in a gap
  cap       keep at most N selected highlights per chapter (best final_score first)
  coverage  every non-excluded chapter must have a selected highlight OR a written none_reason; gaps must be
            explained; exit code 1 when not (a low hit ratio only warns)

Usage
  python3 -I chapters.py merge ch_w1.json ch_w2.json --srt master.srt --pack pack.json [--silences silences.json] --out chapters.json
  python3 -I chapters.py assign --candidates candidates.json --chapters chapters.json --out candidates_ch.json
  python3 -I chapters.py cap --result result.json --candidates candidates_ch.json --pack pack.json --out result_capped.json
  python3 -I chapters.py coverage --chapters chapters.json --result result_capped.json --candidates candidates_ch.json --pack pack.json
"""
from __future__ import annotations

import argparse
import difflib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import build_sentences, load_json, load_silences, normalize, read_srt, write_json  # noqa: E402


def num(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def similar(a: str, b: str, floor: float = 0.6) -> bool:
    return difflib.SequenceMatcher(None, a, b).ratio() >= floor


def tier_for(pack: dict, total_sec: float):
    tiers = pack["chapters"]["by_source_length"]
    for name in ("short", "medium", "long"):
        under = tiers[name].get("under_min")
        if under is None or total_sec / 60.0 < under:
            return name, tiers[name]
    return "long", tiers["long"]


def snap_edge(t: float, bounds: list, pause: set, window: float, bonus: float) -> float:
    best = None
    for x in bounds:
        d = abs(x - t)
        if d > window:
            continue
        score = d - (bonus if round(x, 3) in pause else 0.0)
        if best is None or score < best[0]:
            best = (score, x)
    return best[1] if best else t


def cue_text(cues: list, a: float, b: float, limit: int = 60) -> str:
    return "".join(c["text"] for c in cues if c["end"] > a and c["start"] < b)[:limit]


# ------------------------------------------------------------------ merge
def merge_short(chs: list, tier: dict, log: list) -> list:
    changed = True
    while changed:
        changed = False
        for i, c in enumerate(chs):
            if c["end"] - c["start"] >= tier["min_sec"] or c.get("excluded"):
                continue
            options = []
            for j in (i - 1, i + 1):
                if not (0 <= j < len(chs)) or chs[j].get("excluded"):
                    continue
                edge_a = chs[j]["end"] if j < i else chs[j]["start"]
                edge_b = c["start"] if j < i else c["end"]
                if abs(edge_a - edge_b) > 1e-6:  # not contiguous (a gap sits between them)
                    continue
                span = max(c["end"], chs[j]["end"]) - min(c["start"], chs[j]["start"])
                if span <= tier["max_sec"]:
                    options.append((chs[j]["end"] - chs[j]["start"], j))
            if not options:
                continue
            j = min(options)[1]
            base = dict(chs[j])
            base["start"], base["end"] = min(c["start"], chs[j]["start"]), max(c["end"], chs[j]["end"])
            base.setdefault("merged_from", []).append(c.get("title", ""))
            log.append({"kept": chs[j].get("title", ""), "absorbed": c.get("title", ""),
                        "reason": f"shorter than {tier['min_sec']} s; merged with a contiguous neighbour"})
            lo, hi = sorted((i, j))
            chs[lo:hi + 1] = [base]
            changed = True
            break
    return chs


def cmd_merge(a) -> None:
    pack = load_json(a.pack)
    chp, b = pack["chapters"], pack["boundary"]
    cues = read_srt(a.srt)
    dur = a.source_duration or max(c["end"] for c in cues)
    sil = load_silences(a.silences) if a.silences else []
    sents = build_sentences(cues, b["sentence_gap_sec"], sil, b.get("pause_min_sec", 0.35))
    pause = {round(s["start"], 3) for s in sents} | {round(s["end"], 3) for s in sents}
    bounds = sorted({round(c["start"], 3) for c in cues} | {round(c["end"], 3) for c in cues})
    tier_name, tier = tier_for(pack, dur)
    snap_sec = chp.get("snap_sec", 3.0)
    merge_gap = chp.get("merge_gap_sec", 5.0)
    max_gap = chp.get("max_unlabeled_gap_sec", 20.0)
    bonus = b.get("pause_bonus_sec", 0.5)

    raw, rejected, skipped = [], [], []
    for f in a.files:
        d = load_json(f)
        items = d["chapters"] if isinstance(d, dict) else d
        if isinstance(d, dict):
            skipped += [s for s in d.get("skipped", []) if num(s.get("start")) and num(s.get("end"))]
        for c in items:
            s, e = c.get("start"), c.get("end")
            if not (num(s) and num(e) and 0 <= s < e <= dur + 1e-6):
                rejected.append({"file": Path(f).name, "title": c.get("title"), "problem": "bad_time_range_or_beyond_source"})
                continue
            x = dict(c)
            x["origin"] = Path(f).name
            raw.append(x)
    raw.sort(key=lambda c: (c["start"], c["end"]))

    out, overlaps = [], []
    for c in raw:
        if not out or c["start"] >= out[-1]["end"]:
            out.append(c)
            continue
        p = out[-1]
        ov = min(p["end"], c["end"]) - max(p["start"], c["start"])
        short = min(p["end"] - p["start"], c["end"] - c["start"])
        if ov / short > 0.5:  # the same chapter seen from two windows: keep the longer
            keep, drop = (p, c) if (p["end"] - p["start"]) >= (c["end"] - c["start"]) else (c, p)
            out[-1] = keep
            overlaps.append({"kept": keep.get("title"), "dropped": drop.get("title"), "reason": "duplicate across windows"})
        else:  # partial overlap: the shared stretch belongs to the earlier chapter
            c = dict(c)
            c["start"] = p["end"]
            out.append(c)
            overlaps.append({"trimmed": c.get("title"), "reason": "start moved to the previous chapter's end"})

    warnings = []
    for c in out:  # snap edges to cue boundaries, pauses preferred
        c["start"] = snap_edge(c["start"], bounds, pause, snap_sec, bonus)
        c["end"] = snap_edge(c["end"], bounds, pause, snap_sec, bonus)
    clean = []
    for c in out:
        if clean and c["start"] < clean[-1]["end"]:
            c["start"] = clean[-1]["end"]
        if c["end"] - c["start"] < 1.0:
            overlaps.append({"dropped": c.get("title"), "reason": "empty after snapping"})
            continue
        clean.append(c)
    out = clean

    for c in out:  # first_text / last_text guard
        ft, lt = normalize(c.get("first_text", "")), normalize(c.get("last_text", ""))
        first = next((q for q in cues if q["start"] >= c["start"] - 0.05), None)
        last = next((q for q in reversed(cues) if q["end"] <= c["end"] + 0.05), None)
        if ft and first and not similar(normalize(first["text"])[:10], ft[:10]):
            warnings.append(f"{c.get('title', '')[:14]}: first_text does not match the cue at the chapter start ('{first['text'][:12]}')")
        if lt and last and not similar(normalize(last["text"])[-10:], lt[-10:]):
            warnings.append(f"{c.get('title', '')[:14]}: last_text does not match the cue at the chapter end ('...{last['text'][-12:]}')")
        if c.get("teaser_repeat"):
            c["excluded"] = "teaser_repeat"

    gaps = []

    def add_gap(s: float, e: float) -> None:
        sec = e - s
        covered = sum(max(0.0, min(e, k["end"]) - max(s, k["start"])) for k in skipped)
        why = next((k.get("reason", "") for k in skipped if min(e, k["end"]) - max(s, k["start"]) > 0), "") if covered >= 0.8 * sec else ""
        gaps.append({"start": round(s, 3), "end": round(e, 3), "sec": round(sec, 1),
                     "acknowledged": why or None, "needs_review": bool(sec > max_gap and not why),
                     "sample": cue_text(cues, s, e)})

    if out and out[0]["start"] > merge_gap:
        add_gap(0.0, out[0]["start"])
    for i in range(1, len(out)):
        gap = out[i]["start"] - out[i - 1]["end"]
        if 0 < gap <= merge_gap:
            out[i - 1]["end"] = out[i]["start"]  # small gap: the earlier chapter absorbs it
        elif gap > merge_gap:
            add_gap(out[i - 1]["end"], out[i]["start"])
    if out and dur - out[-1]["end"] > merge_gap:
        add_gap(out[-1]["end"], dur)
    if not out:
        sys.exit("no valid chapters")

    merge_log = []
    out = merge_short(out, tier, merge_log)
    for i, c in enumerate(out, 1):
        c["id"] = f"ch{i}"
        c["duration"] = round(c["end"] - c["start"], 3)
        c["start"], c["end"] = round(c["start"], 3), round(c["end"], 3)
        c["oversize"] = c["duration"] > tier["max_sec"]
        c.setdefault("excluded", None)
    tiled = sum(c["duration"] for c in out) / dur
    review = [g for g in gaps if g["needs_review"]]
    result = {"source": "chapters.py", "total_sec": round(dur, 3), "tier": tier_name, "tier_profile": tier,
              "tiled_ratio": round(tiled, 3), "gaps": gaps, "overlaps": overlaps, "merged": merge_log, "rejected": rejected,
              "warnings": warnings, "chapters": out}
    write_json(a.out, result)
    print(f"{len(out)} chapters (tier {tier_name}: min {tier['min_sec']}s, max {tier['max_sec']}s), tiled {tiled:.0%}, "
          f"gaps {len(gaps)} (need review: {len(review)}), merged {len(merge_log)}, oversize {sum(c['oversize'] for c in out)} -> {a.out}")
    for g in gaps:
        flag = "NEEDS REVIEW" if g["needs_review"] else ("ok: " + g["acknowledged"] if g["acknowledged"] else "small")
        print(f"  gap {g['start']:.0f}-{g['end']:.0f}s ({g['sec']}s) [{flag}] {g['sample'][:30]}")
    for w in warnings:
        print("  WARN", w)


# ------------------------------------------------------------------ assign
def cmd_assign(a) -> None:
    chs = load_json(a.chapters)["chapters"]
    data = load_json(a.candidates)
    n_cross = n_gap = n_diff = 0
    for c in data["candidates"]:
        dur = c["end"] - c["start"]
        ovs = sorted(((max(0.0, min(c["end"], ch["end"]) - max(c["start"], ch["start"])) / dur, ch["id"]) for ch in chs),
                     reverse=True)
        ovs = [o for o in ovs if o[0] > 0]
        if "chapter_id" in c and "chapter_id_model" not in c:
            c["chapter_id_model"] = c["chapter_id"]
        if not ovs:
            c["chapter_id"], c["in_gap"], c["crosses_chapters"] = None, True, []
            n_gap += 1
            continue
        c["chapter_id"], c["chapter_overlap"] = ovs[0][1], round(ovs[0][0], 3)
        c["crosses_chapters"] = [i for r, i in ovs[1:] if r >= 0.2]
        c["in_gap"] = sum(r for r, _ in ovs) < 0.5
        n_cross += bool(c["crosses_chapters"])
        n_gap += c["in_gap"]
        n_diff += bool(c.get("chapter_id_model") and c["chapter_id_model"] != c["chapter_id"])
    write_json(a.out, data)
    print(f"{len(data['candidates'])} candidates assigned; crossing chapters: {n_cross}, mostly in a gap: {n_gap}, "
          f"model chapter_id differs: {n_diff} -> {a.out}")


# ------------------------------------------------------------------ cap
def cmd_cap(a) -> None:
    pack = load_json(a.pack)
    n = a.per_chapter or pack["chapters"]["highlights"]["per_chapter_max"]
    res = load_json(a.result)
    cands = {c["id"]: c for c in load_json(a.candidates)["candidates"]}
    by = {}
    for r in res["candidates"]:
        if r.get("disposition") == "selected":
            by.setdefault(cands.get(r["id"], {}).get("chapter_id") or "none:" + r["id"], []).append(r)
    dropped = []
    for cid, rows in by.items():
        if cid.startswith("none:"):
            continue
        rows.sort(key=lambda r: -r["final_score"])
        for r in rows[n:]:
            r["disposition"] = "over_chapter_quota"
            dropped.append(r["id"])
    chosen = sorted((r for r in res["candidates"] if r.get("disposition") == "selected"), key=lambda r: r["start"])
    res["selected"] = [r["id"] for r in chosen]
    res["counts"]["selected"] = len(chosen)
    res["counts"]["chapter_quota_dropped"] = len(dropped)
    res["zero_result"] = not chosen
    res["chapter_quota"] = {"per_chapter_max": n, "dropped": dropped}
    write_json(a.out, res)
    print(f"per-chapter quota {n}: kept {len(chosen)}, dropped {len(dropped)} {dropped} -> {a.out}")


# ------------------------------------------------------------------ coverage
def cmd_coverage(a) -> int:
    pack = load_json(a.pack)
    cov = pack["chapters"]["coverage"]
    min_ratio = a.min_hit_ratio if a.min_hit_ratio is not None else cov["min_hit_ratio"]
    chdata = load_json(a.chapters)
    chs = chdata["chapters"]
    res = load_json(a.result)
    cdata = load_json(a.candidates)
    cands = {c["id"]: c for c in cdata["candidates"]}
    notes = {n.get("chapter_id"): n.get("none_reason", "") for n in cdata.get("chapter_notes", []) if n.get("none_reason")}
    sel = [r for r in res["candidates"] if r.get("disposition") == "selected"]
    rows, hit, just, miss = [], 0, 0, 0
    content = [c for c in chs if not c.get("excluded")]
    for ch in chs:
        if ch.get("excluded"):
            rows.append({"id": ch["id"], "status": "excluded", "why": ch["excluded"], "title": ch.get("title", "")})
            continue
        mine = [r for r in sel if cands.get(r["id"], {}).get("chapter_id") == ch["id"]]
        if mine:
            hit += 1
            rows.append({"id": ch["id"], "status": "hit", "clips": [r["id"] for r in mine],
                         "clip_sec": round(sum(r["end"] - r["start"] for r in mine), 1), "title": ch.get("title", "")})
        elif notes.get(ch["id"]):
            just += 1
            rows.append({"id": ch["id"], "status": "none_reason", "why": notes[ch["id"]], "title": ch.get("title", "")})
        else:
            miss += 1
            rows.append({"id": ch["id"], "status": "MISS", "title": ch.get("title", ""), "summary": ch.get("summary", "")})
    review = [g for g in chdata.get("gaps", []) if g.get("needs_review")]
    ratio = hit / len(content) if content else 1.0
    ok = miss == 0 and not review          # a written none_reason counts as 'looked at'
    low_hit = ratio < min_ratio             # many chapters without a highlight: read the reasons, but do not fail
    out = {"content_chapters": len(content), "hit": hit, "none_reason": just, "miss": miss, "hit_ratio": round(ratio, 3),
           "min_hit_ratio": min_ratio, "low_hit_ratio_warning": low_hit, "gaps_needing_review": review, "oversize_chapters": [c["id"] for c in chs if c.get("oversize")],
           "selected_sec": round(sum(r["end"] - r["start"] for r in sel), 1),
           "content_sec": round(sum(c["end"] - c["start"] for c in content), 1), "pass": ok, "chapters": rows}
    if a.out:
        write_json(a.out, out)
    print(f"chapters {len(content)} (excluded {len(chs) - len(content)}): hit {hit}, none_reason {just}, MISS {miss}; "
          f"hit ratio {ratio:.0%} (min {min_ratio:.0%}); gaps needing review {len(review)}; "
          f"selected {out['selected_sec']:.0f}s of {out['content_sec']:.0f}s content")
    for r in rows:
        extra = {"hit": f"clips {','.join(r.get('clips', []))} ({r.get('clip_sec', 0)}s)", "excluded": f"excluded: {r.get('why')}",
                 "none_reason": f"no highlight: {r.get('why', '')[:40]}", "MISS": "NO HIGHLIGHT AND NO REASON -> run stage 2 again for this chapter"}[r["status"]]
        print(f"  {r['id']:>5} [{r['status']:<11}] {r['title'][:20]:<20} {extra}")
    for g in review:
        print(f"  GAP {g['start']:.0f}-{g['end']:.0f}s ({g['sec']}s) NOT EXPLAINED: {g['sample'][:30]}")
    if out["oversize_chapters"]:
        print("  note: oversize chapters (longer than the tier max):", ", ".join(out["oversize_chapters"]))
    if low_hit:
        print(f"  WARN hit ratio {ratio:.0%} is below {min_ratio:.0%}: many chapters ended with no highlight; read the none_reason lines")
    print("PASS" if ok else "FAIL")
    return 0 if ok else 1


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("merge")
    m.add_argument("files", nargs="+")
    m.add_argument("--srt", required=True)
    m.add_argument("--pack", required=True)
    m.add_argument("--silences")
    m.add_argument("--source-duration", type=float)
    m.add_argument("--out", required=True)
    s = sub.add_parser("assign")
    s.add_argument("--candidates", required=True)
    s.add_argument("--chapters", required=True)
    s.add_argument("--out", required=True)
    c = sub.add_parser("cap")
    c.add_argument("--result", required=True)
    c.add_argument("--candidates", required=True)
    c.add_argument("--pack", required=True)
    c.add_argument("--per-chapter", type=int)
    c.add_argument("--out", required=True)
    v = sub.add_parser("coverage")
    v.add_argument("--chapters", required=True)
    v.add_argument("--result", required=True)
    v.add_argument("--candidates", required=True)
    v.add_argument("--pack", required=True)
    v.add_argument("--min-hit-ratio", type=float)
    v.add_argument("--out")
    a = p.parse_args()
    if a.cmd == "coverage":
        sys.exit(cmd_coverage(a))
    {"merge": cmd_merge, "assign": cmd_assign, "cap": cmd_cap}[a.cmd](a)


if __name__ == "__main__":
    main()
