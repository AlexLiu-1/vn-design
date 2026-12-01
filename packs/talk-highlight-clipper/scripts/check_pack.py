#!/usr/bin/env python3
"""Validate this pack. Usage: python3 -I check_pack.py [<pack-dir>]   (default: the folder above scripts/)

Checks: required files; manifest.json (spec_version "2", kind clip-slicing); the scoring module dependency exists; merged scoring category is valid (weights sum to 1, known
gates, duration order, max_clips table); every flag used by a gate/penalty is documented; prompts carry no
hard-coded seconds; scripts compile; every row of the vn-recipe status table has a status word.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _common  # noqa: F401,E402  (makes stdout UTF-8 on Windows)

REQUIRED = ["README.md", "pack.json", "manifest.json", "prompts.md", "flow.md", "style-card.md", "vn-recipe.md",
            "qa-checklist.md", "CHANGELOG.md",
            "docs/autoclip-analysis.md", "docs/permissions-notes.md", "docs/trial-report.md",
            "docs/vn-issues-and-workarounds.md",
            "tokens/design-tokens.json", "source/source.json", "selection/scoring/pack.json",
            "reusable/vn-presets.json", "templates/run.json",
            "prompts/segment-map.md", "prompts/select-live-addendum.md", "prompts/title-copy.md",
            "prompts/chapter-map.md", "prompts/collection-cluster.md",
            "scripts/_common.py", "scripts/windows.py", "scripts/snap_boundaries.py", "scripts/caption_split.py", "scripts/bilingual.py",
            "scripts/build_scoring_pack.py", "scripts/build_plan.py", "scripts/qa_check.py",
            "scripts/import_autoclip.py", "scripts/build_collections.py", "scripts/score_spread.py",
            "scripts/chapters.py", "scripts/run_stage2.py", "scripts/transcript_health.py",
            "scripts/check_pack.py", "scripts/stage_media.py", "scripts/package_pack.py"]
# Hard-coded seconds in prompts (digits followed by s / sec); numbers must come from pack variables.
SECONDS = re.compile(r"\d+\s*(s\b|sec)", re.I)
STATUS = ("tested", "supported", "approximate", "impossible", "untested")


def validate(root: Path) -> list:
    """Return a list of problem strings (empty list = pack is valid)."""
    root = Path(root).expanduser().resolve()
    problems = [f"missing: {f}" for f in REQUIRED if not (root / f).exists()]
    if problems:
        return problems
    sys.path.insert(0, str(root / "scripts"))
    from build_scoring_pack import build  # noqa: E402

    try:
        manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
    except ValueError as e:
        return [f"manifest.json does not parse: {e}"]
    if manifest.get("spec_version") != "2":
        problems.append('manifest.json: spec_version must be "2"')
    if "clip-slicing" not in str(manifest.get("kind", "")):
        problems.append('manifest.json: kind must contain "clip-slicing"')
    pack = json.loads((root / "pack.json").read_text(encoding="utf-8"))
    # depends_on.scoring_pack is a folder relative to the pack directory (e.g. "selection/scoring")
    if not (root / Path(pack["depends_on"]["scoring_pack"]) / "pack.json").exists():
        problems.append("scoring module not found at depends_on.scoring_pack (relative to the pack folder)")
    else:
        merged = build(str(root / "pack.json"), 120)
        key = pack["scoring"]["category_key"]
        cat = merged["categories"][key]
        if abs(sum(cat["weights"].values()) - 1) > 0.001:
            problems.append("weights do not sum to 1")
        problems += [f"unknown gate {g}" for g in cat["gates"] if g not in merged["gates"]]
        d = cat["duration"]
        lo, hi = d["target_sec"]
        if not (0 < d["min_sec"] <= lo < hi <= d["max_sec"]):
            problems.append("duration must satisfy 0 < min <= target_lo < target_hi <= max")
        if d["exception_sec"][1] < d["max_sec"]:
            problems.append("exception range below max_sec")
        s = cat["selection"]
        if not (0 < s["threshold"] <= 1 and 0 <= s["min_keep"] <= s["max_clips"]):
            problems.append("bad selection parameters")
        for name, g in merged["gates"].items():
            if g["flag"] not in merged["flags"]:
                problems.append(f"gate {name}: flag {g['flag']} is not documented in flags")
        problems += [f"penalty flag {f} not documented" for f in merged["penalties"] if f not in merged["flags"]]
        table = pack["scoring"]["overrides"]["category"]["selection"]["max_clips_by_source_min"]
        if table[-1][0] is not None or [t[0] for t in table[:-1]] != sorted(t[0] for t in table[:-1]):
            problems.append("max_clips_by_source_min must be ascending and end with null")
    col = pack.get("collections", {}).get("rules", {})
    if not (1 < col.get("min_clips", 0) <= col.get("max_clips", 0)):
        problems.append("collections.rules: need 1 < min_clips <= max_clips")
    cal = pack.get("calibration", {})
    if not (0 < cal.get("max_pass_rate", 0) < 1 and 0 < cal.get("rank_share", 0) <= 1 and cal.get("min_spread", 0) > 0):
        problems.append("calibration: need 0<max_pass_rate<1, 0<rank_share<=1, min_spread>0")
    tiers = pack.get("chapters", {}).get("by_source_length", {})
    for name in ("short", "medium", "long"):
        t = tiers.get(name, {})
        lo, hi = t.get("target_sec", [0, 0])
        if not (0 < t.get("min_sec", 0) <= lo < hi <= t.get("max_sec", 0)):
            problems.append(f"chapters.by_source_length.{name}: need 0 < min_sec <= target_lo < target_hi <= max_sec")
    chp = pack.get("chapters", {})
    hl = chp.get("highlights", {})
    cat_d = pack["scoring"]["overrides"]["category"]["duration"]
    if not (hl.get("per_chapter_max", 0) >= 1 and 0 <= hl.get("per_chapter_min", 0) <= hl.get("per_chapter_max", 0)):
        problems.append("chapters.highlights: need per_chapter_max >= 1 and 0 <= per_chapter_min <= per_chapter_max")
    if hl.get("max_sec") != cat_d["max_sec"]:
        problems.append("chapters.highlights.max_sec must equal the scoring category duration.max_sec")
    if not 0 < chp.get("coverage", {}).get("min_hit_ratio", 0) <= 1:
        problems.append("chapters.coverage.min_hit_ratio must be in (0, 1]")
    for k in ("merge_gap_sec", "snap_sec", "max_unlabeled_gap_sec"):
        if not chp.get(k, 0) > 0:
            problems.append(f"chapters.{k} must be > 0")
    for opt, spec in pack["layouts"]["options"].items():
        if not spec.get("status"):
            problems.append(f"layout {opt}: missing status")
    if pack["layouts"]["default"] not in pack["layouts"]["options"]:
        problems.append("default layout is not an option")
    for p in sorted((root / "prompts").glob("*.md")):
        if SECONDS.search(p.read_text(encoding="utf-8")):
            problems.append(f"{p.name}: hard-coded seconds; use pack variables")
    for s in (root / "scripts").glob("*.py"):
        try:
            compile(s.read_text(encoding="utf-8"), str(s), "exec")
        except SyntaxError as e:
            problems.append(f"{s.name}: {e}")
    for line in (root / "vn-recipe.md").read_text(encoding="utf-8").splitlines():
        if line.startswith("|") and not re.match(r"^\|[\s\-|:]+\|$", line):
            cells = [c.strip() for c in line.strip("|").split("|")]
            if "Status" in cells:  # table header row
                continue
            if not any(w in line.lower() for w in STATUS):
                problems.append(f"vn-recipe.md row without status word: {line[:50]}")
    return problems


def main() -> None:
    if len(sys.argv) > 2:
        sys.exit(__doc__)
    root = Path(sys.argv[1]) if len(sys.argv) == 2 else Path(__file__).resolve().parent.parent
    problems = validate(root)
    if problems:
        sys.exit("PROBLEMS:\n- " + "\n- ".join(problems))
    print("OK")


if __name__ == "__main__":
    main()
