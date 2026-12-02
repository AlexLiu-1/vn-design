#!/usr/bin/env python3
"""Is the score threshold actually selecting anything?  (calibration check; read-only)

autoclip's absolute threshold (0.7) passed 11 of 11 candidates in a real run (all scores 0.78-0.95), so
"selection" degenerated to "keep everything, cut the tail by max_clips". This script reports pass rate and
spread and, when the threshold is not discriminative, suggests a rank-based cut.

Accepts: pack result.json (candidates[].final_score), chapters.json (chapters[].autoclip_score or final_score),
or a plain JSON list of numbers / {"id","final_score"} rows.

Usage:
  python3 -I score_spread.py result.json [--threshold 0.7] [--max-pass-rate 0.7] [--min-spread 0.2] [--rank-share 0.4]
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import load_json  # noqa: E402


def extract_scores(data) -> list:
    """[(id, score)] from any of the accepted shapes; rows without a numeric score are skipped."""
    if isinstance(data, dict):
        rows = data.get("chapters") or data.get("candidates") or []
    else:
        rows = data
    out = []
    for i, r in enumerate(rows):
        if isinstance(r, (int, float)) and not isinstance(r, bool):
            out.append((str(i), float(r)))
            continue
        if not isinstance(r, dict):
            continue
        v = r.get("final_score", r.get("autoclip_score", r.get("base_score")))
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            out.append((str(r.get("id", i)), float(v)))
    return out


def spread(scores: list, threshold: float, max_pass_rate: float = 0.7, min_spread: float = 0.2,
           rank_share: float = 0.4, min_keep: int = 1) -> dict:
    """Pure function: returns the calibration verdict (also used by import_autoclip.py)."""
    vals = sorted((s for _, s in scores), reverse=True)
    n = len(vals)
    if n == 0:
        return {"n": 0, "non_discriminative": False, "note": "no scores"}
    passed = sum(1 for v in vals if v >= threshold)
    rate = passed / n
    span = vals[0] - vals[-1]
    non_disc = n >= 4 and (rate > max_pass_rate or span < min_spread)
    keep = max(min_keep, math.ceil(rank_share * n)) if non_disc else passed
    keep = min(keep, n)
    return {
        "n": n, "threshold": threshold, "pass": passed, "pass_rate": round(rate, 3),
        "min": round(vals[-1], 3), "max": round(vals[0], 3), "spread": round(span, 3),
        "distinct": len(set(round(v, 2) for v in vals)),
        "non_discriminative": non_disc,
        "suggested_keep": keep,
        "suggested_cutoff": round(vals[keep - 1], 3) if keep else None,
        "note": ("threshold passes almost everything: select by rank (top share), then apply gates / min_keep / max_clips"
                 if non_disc else "threshold separates candidates; keep as is"),
    }


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("file")
    p.add_argument("--threshold", type=float, default=0.7)
    p.add_argument("--max-pass-rate", type=float, default=0.7)
    p.add_argument("--min-spread", type=float, default=0.2)
    p.add_argument("--rank-share", type=float, default=0.4)
    p.add_argument("--min-keep", type=int, default=1)
    a = p.parse_args()
    scores = extract_scores(load_json(a.file))
    r = spread(scores, a.threshold, a.max_pass_rate, a.min_spread, a.rank_share, a.min_keep)
    for k, v in r.items():
        print(f"{k}: {v}")
    if r.get("non_discriminative"):
        top = sorted(scores, key=lambda t: -t[1])[: r["suggested_keep"]]
        print("suggested keep (id:score):", ", ".join(f"{i}:{s:.2f}" for i, s in top))


if __name__ == "__main__":
    main()
