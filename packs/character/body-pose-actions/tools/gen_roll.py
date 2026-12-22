"""Forward-roll key poses: the tucked crouch (`pk_ro_in`) rotated as a whole by phi degrees.

Rotating clockwise (the head goes forward and down) by phi adds phi to the torso and head angles and subtracts phi from every
limb angle (limbs are measured from straight down, toward the facing direction, which turns the other way) and from the foot
angle. `"ground": "body"` then lifts the figure until its lowest drawn point rests on the floor, so the back or shoulder is the
contact point instead of the feet. Prints the JSON lines for scenarios/parkour/poses.json (`python3 tools/gen_roll.py`).
"""
from __future__ import annotations

import json

TORSO, HEAD = 52.0, 25.0
ARMS = {"arm_n": (55.0, 60.0), "arm_f": (50.0, 55.0)}
LEGS = {"leg_n": (88.0, -52.0, 0.0), "leg_f": (85.0, -54.0, 0.0)}
STEPS = (("pk_ro_r1", 55), ("pk_ro_r2", 115), ("pk_ro_r3", 180), ("pk_ro_r4", 245), ("pk_ro_r5", 305))


def rotated(phi: float) -> dict[str, object]:
    out: dict[str, object] = {"base": "stand", "torso": TORSO + phi, "head": HEAD + phi, "ground": "body"}
    for k, (a0, a1) in ARMS.items():
        out[k] = [a0 - phi, a1 - phi]
    for k, (l0, l1, foot) in LEGS.items():
        out[k] = [l0 - phi, l1 - phi, foot - phi]
    return out


if __name__ == "__main__":
    for name, phi in STEPS:
        print(f'    "{name}": {json.dumps(rotated(phi))},')
