"""Write the key poses and actions of the front / back walk and run (engine/frontal.py) into the pack.

  python3 tools/gen_frontal.py            show whether the stored poses / actions match the tables
  python3 tools/gen_frontal.py --write    store them in reusable/poses.json (front table) and reusable/actions.json,
                                          and remove the older copies that lived in scenarios/parkour

Run from the pack folder.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from engine.frontal import all_actions, all_poses  # noqa: E402

POSES, ACTIONS = ROOT / "reusable/poses.json", ROOT / "reusable/actions.json"
OLD_POSES, OLD_ACTIONS = ROOT / "scenarios/parkour/poses.json", ROOT / "scenarios/parkour/actions.json"


def _load(p: Path) -> dict[str, Any]:
    return json.loads(p.read_text(encoding="utf-8"))  # type: ignore[no-any-return]


def stored_matches() -> list[str]:
    """What differs between the tables and the stored files (empty = in sync)."""
    out: list[str] = []
    front = _load(POSES)["front"]
    for name, spec in all_poses().items():
        if front.get(name) != spec:
            out.append(f"pose {name}")
    acts = _load(ACTIONS)["actions"]
    for name, a in all_actions().items():
        if acts.get(name) != a:
            out.append(f"action {name}")
    return out


def write() -> None:
    poses = _load(POSES)
    poses["front"].update(all_poses())
    POSES.write_text(json.dumps(poses, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    acts = _load(ACTIONS)
    acts["actions"].update(all_actions())
    ACTIONS.write_text(json.dumps(acts, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for path, key, drop in ((OLD_POSES, "front", [n for n in all_poses() if n.startswith(("rf_", "rb_"))]),
                            (OLD_ACTIONS, "actions", ["run_front", "run_back"])):
        data = _load(path)
        for n in drop:
            data[key].pop(n, None)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args(argv)
    if a.write:
        write()
    diff = stored_matches()
    print("in sync" if not diff else "out of sync: " + ", ".join(diff))
    return 0 if not diff else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
