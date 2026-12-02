#!/usr/bin/env python3
"""Build the scoring pack used by the scoring module's score_select.py for this pack's category.

The scoring module's pack.json (selection/scoring/) + this pack's overrides (extra flags/gates/penalties and the `interview_live` category,
whose weights are inherited from `interview_podcast`) -> one merged pack.json.
max_clips is chosen from the source length (max_clips_by_source_min).

Usage:
  python3 -I build_scoring_pack.py <this pack's pack.json> --source-min 180 --out merged_pack.json
Then:
  python3 -I selection/scoring/scripts/score_select.py merged_pack.json candidates.json --out result.json
"""
from __future__ import annotations

import argparse
import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import load_json, write_json  # noqa: E402


def pick_max_clips(table: list, source_min: float) -> int:
    for limit, n in table:
        if limit is None or source_min <= limit:
            return n
    return table[-1][1]


def build(pack_path: str, source_min: float, n_chapters=None) -> dict:
    p1 = load_json(pack_path)
    base_dir = Path(pack_path).expanduser().resolve().parent
    # depends_on.scoring_pack is a folder relative to this pack's directory (e.g. "selection/scoring")
    p0 = load_json(base_dir / Path(p1["depends_on"]["scoring_pack"]) / "pack.json")
    ov = p1["scoring"]["overrides"]
    merged = copy.deepcopy(p0)
    merged["id"] = f"{p1['id']}+{p0['id']}"
    merged["version"] = f"{p1['version']}+{p0['version']}"
    merged["flags"].update(ov["flags"])
    merged["gates"].update(ov["gates"])
    merged["penalties"].update(ov["penalties"])
    c = copy.deepcopy(ov["category"])
    base = merged["categories"][c.pop("inherit_weights_from")]
    c["weights"] = dict(base["weights"])
    sel = c["selection"]
    table = sel.pop("max_clips_by_source_min")
    per = p1.get("chapters", {}).get("highlights", {}).get("per_chapter_max", 2)
    # chapter mode: the cap is per chapter (chapters.py cap); the global cap only has to be large enough
    sel["max_clips"] = max(1, n_chapters * per) if n_chapters else pick_max_clips(table, source_min)
    merged["categories"][p1["scoring"]["category_key"]] = c
    return merged


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("pack")
    p.add_argument("--source-min", type=float, required=True, help="source length in minutes")
    p.add_argument("--chapters", help="chapters.json: global max_clips = non-excluded chapters x per_chapter_max")
    p.add_argument("--out", required=True)
    a = p.parse_args()
    n_ch = None
    if a.chapters:
        n_ch = sum(1 for c in load_json(a.chapters)["chapters"] if not c.get("excluded"))
    merged = build(a.pack, a.source_min, n_ch)
    write_json(a.out, merged)
    key = [k for k in merged["categories"] if k == load_json(a.pack)["scoring"]["category_key"]][0]
    c = merged["categories"][key]
    print(f"{key}: max_clips={c['selection']['max_clips']} threshold={c['selection']['threshold']} "
          f"gates={len(c['gates'])} -> {a.out}")


if __name__ == "__main__":
    main()
