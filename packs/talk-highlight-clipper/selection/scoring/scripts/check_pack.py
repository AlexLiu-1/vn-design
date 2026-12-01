#!/usr/bin/env python3
"""Validate the scoring module. Usage: python3 -I check_pack.py <module-dir>

Checks: required files; every category has weights that sum to 1, known dimensions,
sane duration ranges, known gates; visual_value only where a visual route exists;
prompts carry no hard-coded seconds (durations come from pack.json variables).
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

REQUIRED = ["README.md", "pack.json", "scoring-card.md", "vn-recipe.md",
            "prompts/score-clips.md", "prompts/score-visual-events.md", "prompts/hook-check.md",
            "scripts/score_select.py"]
# "秒" is the Chinese unit "seconds", kept so legacy Chinese prompts are still caught.
SECONDS = re.compile(r"\d+\s*(秒|s\b|sec)", re.I)


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    root = Path(sys.argv[1])
    problems = [f"missing: {f}" for f in REQUIRED if not (root / f).exists()]
    if problems:
        sys.exit("PROBLEMS:\n- " + "\n- ".join(problems))
    pack = json.loads((root / "pack.json").read_text(encoding="utf-8"))
    dims, gates = pack["dimensions"], pack["gates"]
    for key, cat in pack["categories"].items():
        w = cat["weights"]
        if abs(sum(w.values()) - 1.0) > 0.001:
            problems.append(f"{key}: weights sum to {sum(w.values()):.3f}, not 1")
        problems += [f"{key}: unknown dimension {d}" for d in w if d not in dims]
        problems += [f"{key}: unknown gate {g}" for g in cat["gates"] if g not in gates]
        d = cat["duration"]
        lo, hi = d["target_sec"]
        if not (0 < d["min_sec"] <= lo < hi <= d["max_sec"]):
            problems.append(f"{key}: duration must satisfy 0 < min <= target_lo < target_hi <= max")
        if "exception_sec" in d and d["exception_sec"][1] < d["max_sec"]:
            problems.append(f"{key}: exception range is below max_sec")
        s = cat["selection"]
        if not (0 < s["threshold"] <= 1 and 0 <= s["min_keep"] <= s["max_clips"]):
            problems.append(f"{key}: bad selection parameters")
        if cat["route"] == "subtitle" and w.get("visual_value", 0) > 0:
            problems.append(f"{key}: subtitle route must not weight visual_value")
        if cat["route"] != "subtitle" and w.get("visual_value", 0) <= 0:
            problems.append(f"{key}: {cat['route']} route should weight visual_value")
        if "non_play_event" in cat["gates"] and cat["route"] == "subtitle":
            problems.append(f"{key}: non_play_event gate needs a visual route")
    for p in (root / "prompts").glob("*.md"):
        hits = SECONDS.findall(p.read_text(encoding="utf-8"))
        if hits:
            problems.append(f"{p.name}: hard-coded seconds found; use {{MIN_SEC}}-style variables")
    print(f"categories: {len(pack['categories'])} | dimensions: {len(dims)} | gates: {len(gates)}")
    if problems:
        sys.exit("PROBLEMS:\n- " + "\n- ".join(problems))
    print("OK")


if __name__ == "__main__":
    main()
