"""List every action seen from the front or back with how far its limbs reach, and flag the walking / running ones that break the limits.

  python3 tools/audit_frontal.py            run from the pack folder

Columns: hand reach from the hip line, the closest a hand comes to the shoulder line (rig px, one body height = 480), the foot's distance
from the hip line, the thigh's outward angle. The limits are in engine/frontal.py; gestures (waving, jumping jacks, desk work) are listed
but only travelling actions are judged. Use it when you add a scenario or a front / back action: a new gait goes in engine/frontal.py.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.check import frontal_issues, frontal_stats  # noqa: E402
from engine.library import Library  # noqa: E402


def main() -> int:
    lib = Library()
    bad = 0
    print(f"{'action':26s}{'view':6s}{'reach':>7s}{'below':>7s}{'foot':>6s}{'abduct':>8s}  verdict")
    for name in lib.names:
        a = lib.action(name)
        if a.view not in ("front", "back"):
            continue
        st = frontal_stats(lib, name)
        issues = frontal_issues(lib, name)
        bad += bool(issues)
        verdict = "ok" if a.travel and not a.frontal_exempt and not issues else ("exempt" if a.frontal_exempt else "not a gait") if not issues else "; ".join(issues)
        print(f"{name:26s}{a.view:6s}{st['reach_px']:7.0f}{st['below_shoulder_px']:7.0f}{st['foot_px']:6.0f}{st['abduct_deg']:8.0f}  {verdict}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
