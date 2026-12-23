"""Sync a changed plan into an existing VN project touching only what changed, with a persistent id map.

  python3 vn_sync.py steps  PLAN.json IDS.json            what to do: remove ids, add ops (plan order), items to keep
  python3 vn_sync.py record IDS.json PLAN.json KEY ITEM_ID [--project 62]   after each add_svg: remember the VN item id

IDS.json is the id map: {"project": "62", "items": {"<key>": {"id": "<VN item id>", "digest": "<plan digest>"}}}.
`steps` compares each key's digest (SVG bytes + frame + times + keyframes) with the stored one.
Loop for an agent: lint the plan -> `steps` -> remove_items(remove) -> add_svg / set_keyframes for each op in `add`
(set_keyframes needs the id returned by the add of the same key) -> `record` each key -> preview_frames.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from plan_diff import items as plan_digests  # noqa: E402


def steps(plan: dict[str, Any], ids: dict[str, Any]) -> dict[str, Any]:
    new = plan_digests(plan)
    known = ids.get("items", {})
    keep, remove, redo = [], [], set()
    for key, dg in new.items():
        if key in known and known[key]["digest"] == dg:
            keep.append(key)
        else:
            redo.add(key)
            if key in known:
                remove.append(known[key]["id"])
    remove += [v["id"] for k, v in known.items() if k not in new]
    return {"project": ids.get("project"), "remove": remove, "keep": keep,
            "add": [op for op in plan["operations"] if op["key"] in redo]}


def main(argv: list[str]) -> int:
    if len(argv) >= 3 and argv[0] == "steps":
        plan = json.loads(Path(argv[1]).read_text(encoding="utf-8"))
        ids = json.loads(Path(argv[2]).read_text(encoding="utf-8")) if Path(argv[2]).exists() else {"items": {}}
        sys.stdout.write(json.dumps(steps(plan, ids), ensure_ascii=False, indent=1) + "\n")
        return 0
    if len(argv) >= 5 and argv[0] == "record":
        ids_path, plan_path, key, item_id = Path(argv[1]), Path(argv[2]), argv[3], argv[4]
        ids = json.loads(ids_path.read_text(encoding="utf-8")) if ids_path.exists() else {"project": None, "items": {}}
        plan = json.loads(plan_path.read_text(encoding="utf-8"))
        if "--project" in argv:
            ids["project"] = argv[argv.index("--project") + 1]
        ids["items"][key] = {"id": item_id, "digest": plan_digests(plan)[key]}
        ids_path.write_text(json.dumps(ids, ensure_ascii=False, indent=1), encoding="utf-8")
        return 0
    sys.exit(__doc__)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
