#!/usr/bin/env python3
"""Aggregate sub-scores into a final score, apply gates, dedupe and select clips.

The model (the Agent) gives 1-5 integer sub-scores, evidence quotes and flags.
This script owns everything that can be computed: weights, penalties, hard gates,
duration check, overlap dedupe, threshold, min_keep, max_clips.

Usage:
    python3 -I score_select.py <pack.json> <candidates.json> [--out result.json]

candidates.json:
{
  "category": "interview_podcast",
  "source_duration": 3600.0,
  "candidates": [
    {"id": "c1", "title": "...", "start": 12.0, "end": 70.5,
     "scores": {"information_value": 4, ...one per weighted dimension...},
     "evidence": {"information_value": "quote or frame note", ...},
     "flags": {"boundary_complete": true, "fabricated_claim": false, ...}}
  ]
}
"""
from __future__ import annotations

import json
import sys
from pathlib import Path


def overlap_ratio(a: dict, b: dict) -> float:
    inter = max(0.0, min(a["end"], b["end"]) - max(a["start"], b["start"]))
    short = min(a["end"] - a["start"], b["end"] - b["start"])
    return inter / short if short > 0 else 0.0


def is_num(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def score_one(pack: dict, cat: dict, cand: dict, source_duration) -> dict:
    row = {"id": cand.get("id"), "title": cand.get("title", ""), "start": cand.get("start"),
           "end": cand.get("end"), "warnings": [], "gates_failed": [], "errors": []}
    start, end = cand.get("start"), cand.get("end")
    if not (is_num(start) and is_num(end) and 0 <= start < end):
        row["errors"].append("bad_time_range")
    elif is_num(source_duration) and end > source_duration + 1e-6:
        row["errors"].append("end_beyond_source")

    weights = {d: w for d, w in cat["weights"].items() if w > 0}
    need = pack["scale"]["evidence_required_at"]
    used = {}
    scores, evidence = cand.get("scores", {}), cand.get("evidence", {})
    for dim in weights:
        v = scores.get(dim)
        if not isinstance(v, int) or isinstance(v, bool) or not 1 <= v <= 5:
            row["errors"].append(f"missing_or_invalid_score:{dim}")
            continue
        if v >= need and not str(evidence.get(dim, "")).strip():
            row["warnings"].append(f"{dim}: score {v} has no evidence, capped to {need - 1}")
            v = need - 1
        used[dim] = v
    if row["errors"]:
        row["status"] = "invalid"
        return row

    flags = cand.get("flags", {})
    # hard gates
    for name in cat["gates"]:
        g = pack["gates"][name]
        flag = g["flag"]
        if flag not in flags:
            row["warnings"].append(f"flag not provided: {flag}")
            continue
        val = flags[flag]
        failed = (val == g["fail_when"]) if "fail_when" in g else (val in g["fail_when_in"])
        if failed:
            row["gates_failed"].append(name)
    # duration gate (with the category's exception range)
    length = end - start
    d = cat["duration"]
    hi = d["max_sec"]
    if flags.get("continuous_argument_or_laughter") and "exception_sec" in d:
        hi = max(hi, d["exception_sec"][1])
    row["duration_sec"] = round(length, 3)
    if length < d["min_sec"] or length > hi:
        row["gates_failed"].append("duration_out_of_range")

    base = sum(weights[k] * used[k] / 5 for k in used)
    pen = 0.0
    for name, amount in pack["penalties"].items():
        if flags.get(name) is True:
            pen += amount
            row["warnings"].append(f"penalty {name} -{amount}")
    row["base_score"] = round(base, 3)
    row["penalty"] = round(pen, 3)
    row["final_score"] = round(min(1.0, max(0.0, base - pen)), 3)
    row["status"] = "gated" if row["gates_failed"] else "ok"
    return row


def select(rows: list[dict], sel: dict) -> dict:
    ok = sorted((r for r in rows if r["status"] == "ok"), key=lambda r: -r["final_score"])
    kept: list[dict] = []
    for r in ok:
        if any(overlap_ratio(r, k) > sel["dedupe_overlap"] for k in kept):
            r["disposition"] = "duplicate"
            continue
        kept.append(r)
    chosen = [r for r in kept if r["final_score"] >= sel["threshold"]]
    for r in chosen:
        r["disposition"] = "selected"
        r["selected_by"] = "threshold"
    for r in kept:
        if r not in chosen:
            r["disposition"] = "below_threshold"
    fallback = 0
    for r in kept:
        if len(chosen) >= sel["min_keep"]:
            break
        if r not in chosen:
            r["disposition"] = "selected"
            r["selected_by"] = "fallback_low_confidence"
            chosen.append(r)
            fallback += 1
    truncated = 0
    if len(chosen) > sel["max_clips"]:
        chosen.sort(key=lambda r: -r["final_score"])
        for r in chosen[sel["max_clips"]:]:
            r["disposition"] = "over_max_clips"
        truncated = len(chosen) - sel["max_clips"]
        chosen = chosen[: sel["max_clips"]]
    for r in rows:
        if r["status"] == "gated":
            r["disposition"] = "gated"
        elif r["status"] == "invalid":
            r["disposition"] = "invalid"
    chosen.sort(key=lambda r: r["start"])
    return {"selected": [r["id"] for r in chosen], "counts": {
        "candidates": len(rows), "invalid": sum(r["status"] == "invalid" for r in rows),
        "gated": sum(r["status"] == "gated" for r in rows),
        "duplicate": sum(r.get("disposition") == "duplicate" for r in rows),
        "selected": len(chosen), "fallback": fallback, "truncated": truncated},
        "zero_result": not chosen}


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = None
    if "--out" in sys.argv:
        out = Path(sys.argv[sys.argv.index("--out") + 1])
        args = [a for a in args if a != str(out)]
    if len(args) != 2:
        sys.exit(__doc__)
    pack = json.loads(Path(args[0]).read_text(encoding="utf-8"))
    data = json.loads(Path(args[1]).read_text(encoding="utf-8"))
    cat_key = data.get("category")
    if cat_key not in pack["categories"]:
        sys.exit(f"unknown category: {cat_key!r}; choose from {list(pack['categories'])}")
    cat = pack["categories"][cat_key]
    rows = [score_one(pack, cat, c, data.get("source_duration")) for c in data.get("candidates", [])]
    result = {"pack": pack["id"], "pack_version": pack["version"], "category": cat_key,
              "threshold": cat["selection"]["threshold"], **select(rows, cat["selection"]), "candidates": rows}
    text = json.dumps(result, ensure_ascii=False, indent=2)
    if out:
        out.write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
