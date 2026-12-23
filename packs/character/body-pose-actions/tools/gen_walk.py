"""Regenerate the walk and catwalk poses (4 each) in reusable/poses.json from ankle trajectories (two-link IK).

Why: hand-picked leg angles leave a heel floating at foot contact and make feet slide. Here the near leg's ankle
path over 8 phases of a cycle is written down (x forward of the hip, height above the ground, foot angle, hip height), the hip height
bobs, and the thigh/shin angles follow from IK. The far leg is the same path shifted by half a cycle.

  python3 tools/gen_walk.py            # rewrite walk_* and catwalk_* in reusable/poses.json
Then check:  python3 -m engine.slide walk catwalk
"""
from __future__ import annotations

import json
import math
from pathlib import Path

THIGH, SHIN, FOOT_CLEAR = 118.0, 112.0, 13.0
# phase k: (ankle x rel hip, ankle height above ground, foot angle deg, hip height above ground)
WALK_PATH = [
    (92.0, 13.0, 18.0, 222.0),     # 0 heel strike (toe up)
    (46.0, 13.0, 0.0, 232.0),      # 1 foot flat, loading
    (0.0, 13.0, 0.0, 238.0),       # 2 mid stance (hip highest)
    (-41.0, 34.0, -25.0, 232.0),   # 3 heel rises, toe still planted
    (-77.0, 48.0, -45.0, 222.0),   # 4 other heel strikes, near toe about to leave
    (-62.0, 68.0, -50.0, 232.0),   # 5 swing starts, foot trails behind
    (10.0, 60.0, -25.0, 238.0),    # 6 swing passes the stance leg
    (66.0, 34.0, 5.0, 232.0),      # 7 swing extends forward
]
# runway walk: longer stride, straighter legs, higher heel strike, small arm swing, chin up, chest open
CATWALK_PATH = [
    (98.0, 13.0, 22.0, 220.0),     # front leg almost straight at heel strike
    (49.0, 13.0, 0.0, 236.0),
    (0.0, 13.0, 0.0, 242.0),       # stance leg fully extended under the hip
    (-44.0, 36.0, -28.0, 236.0),
    (-82.0, 52.0, -48.0, 220.0),
    (-66.0, 70.0, -52.0, 236.0),
    (12.0, 62.0, -25.0, 242.0),
    (70.0, 36.0, 6.0, 236.0),
]
# name prefix -> (path, torso lean, head angle, arm swing, elbow base flex, extra flex when the arm is forward)
GAITS = {
    "walk": (WALK_PATH, 3.0, 0.0, 28.0, 12.0, 14.0),
    "catwalk": (CATWALK_PATH, -2.0, -4.0, 16.0, 10.0, 8.0),
}
PHASES = ("contact", "down", "pass", "up")


def ik(x: float, y: float) -> tuple[float, float]:
    """Thigh and shin angles (from straight down, + = forward) so the ankle is at (x, y below the hip); knee forward."""
    d = min(math.hypot(x, y), THIGH + SHIN - 0.01)
    base = math.atan2(x, y)
    alpha = math.acos((THIGH**2 + d**2 - SHIN**2) / (2 * THIGH * d))
    beta = math.acos((SHIN**2 + d**2 - THIGH**2) / (2 * SHIN * d))
    return math.degrees(base + alpha), math.degrees(base - beta)


def leg(path: list[tuple[float, float, float, float]], k: int) -> list[float]:
    x, h, foot, hip_h = path[k % 8]
    t, s = ik(x, hip_h - h)
    return [round(t, 1), round(s, 1), foot]


def arm(k: int, swing: float, base: float, extra: float) -> list[float]:
    up = -swing * math.cos(2 * math.pi * k / 8)
    return [round(up, 1), round(up + base + extra * max(0.0, up / swing), 1)]


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    targets = {"walk": root / "reusable/poses.json", "catwalk": root / "scenarios/autoshow/poses.json"}
    loaded = {p: json.loads(p.read_text(encoding="utf-8")) for p in set(targets.values())}
    for prefix, (gait, torso, head, swing, base, extra) in GAITS.items():
        path = targets[prefix]
        data = loaded[path]
        for k, phase in enumerate(PHASES):
            name = f"{prefix}_{phase}"
            data["side"][name] = {"base": "stand", "torso": torso, "head": head,
                                  "arm_n": arm(k, swing, base, extra), "arm_f": arm(k + 4, swing, base, extra),
                                  "leg_n": leg(gait, k), "leg_f": leg(gait, k + 4)}
            print(name, data["side"][name])
    for path, data in loaded.items():
        path.write_text(json.dumps(data, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
