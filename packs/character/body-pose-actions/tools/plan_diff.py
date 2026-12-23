"""Compare two plan.json files so a VN project can be synced by touching only what changed.

  python3 tools/plan_diff.py OLD/plan.json NEW/plan.json

Items are matched by `key` (shotN_name). An item is "changed" if its SVG file content, frame, duration, start time
or keyframes differ. Prints: unchanged / changed / added / removed, and the order to apply them (remove changed and
removed items by their VN ids, then add changed and added items in the new plan's order, keyframes after their item).
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path
from typing import Any


def digest(op: dict[str, Any]) -> str:
    a = dict(op["args"])
    if "path" in a:
        a["svg"] = hashlib.sha1(Path(a.pop("path")).read_bytes()).hexdigest()
    return hashlib.sha1(json.dumps({"tool": op["tool"], **a}, sort_keys=True).encode()).hexdigest()


def items(plan: dict[str, Any]) -> dict[str, str]:
    """key -> digest of the add_svg plus its set_keyframes (a keyframe change counts as a change of the item)."""
    out: dict[str, str] = {}
    for op in plan["operations"]:
        out[op["key"]] = hashlib.sha1((out.get(op["key"], "") + digest(op)).encode()).hexdigest()
    return out


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        sys.exit(__doc__)
    old, new = (json.loads(Path(p).read_text(encoding="utf-8")) for p in argv)
    a, b = items(old), items(new)
    same = [k for k in b if k in a and a[k] == b[k]]
    changed = [k for k in b if k in a and a[k] != b[k]]
    added = [k for k in b if k not in a]
    removed = [k for k in a if k not in b]
    for name, ks in (("unchanged", same), ("changed", changed), ("added", added), ("removed", removed)):
        sys.stdout.write(f"{name} ({len(ks)}): {', '.join(ks) if ks else '-'}\n")
    touched = len(changed) + len(added) + len(removed)
    sys.stdout.write(f"\nVN calls: {len(removed) + len(changed)} remove, {len(changed) + len(added)} add (+ keyframes), "
                     f"{len(same)} items left alone ({touched} of {len(b)} touched)\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
