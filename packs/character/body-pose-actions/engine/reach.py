"""Reach: put a hand on a point of the car with 2-bone inverse kinematics.

The poses in reusable/poses.json hold hand-tuned arm angles. A segment with `"touch"` overrides one arm every frame so
the hand lands on a surface of the car whatever the figure's lane (`model_lat`), hip sway or height are, instead of
re-tuning angles when the layout changes.

  touch = {"arm": "r", "target": "car_flank", "height": 0.45}     the car's left side, 0.45 body heights above the floor
  touch = {"arm": "r", "target": "car_hood_corner"}               the top of the front-left corner of the hood

Only for front/back views (the car is to the image-right of the model, so the right arm reaches it).
"""
from __future__ import annotations

import math
from typing import Any, Mapping

from .rig import BODY_H, CAR_FRONT_BODY, CAR_FRONT_W, FIELDS, Body, Pose, place

CAR_HALF_W = 0.515                                    # half the width of the car, in body heights
HOOD_H = CAR_FRONT_BODY / CAR_FRONT_W * 1.03          # height of the hood line, in body heights
FINGER = 13.0                                         # half the arm stroke: the hand stops at the surface, not inside it


def solve_arm(shoulder: tuple[float, float], target: tuple[float, float], upper: float, fore: float,
              right: bool) -> tuple[float, float, bool]:
    """Absolute angles (degrees from straight down, + toward image-right) of upper arm and forearm so the wrist
    reaches `target`; the elbow bends down. If out of reach the arm stretches toward the target. Also returns
    whether the target was reached."""
    dx, dy = target[0] - shoulder[0], target[1] - shoulder[1]
    d = math.hypot(dx, dy)
    reachable = d <= upper + fore - 0.5
    d = max(min(d, upper + fore - 0.5), abs(upper - fore) + 0.5)
    phi = math.atan2(dx, dy)
    alpha = math.acos(max(-1.0, min(1.0, (upper**2 + d**2 - fore**2) / (2 * upper * d))))
    a1 = phi - alpha if right else phi + alpha
    ex, ey = shoulder[0] + upper * math.sin(a1), shoulder[1] + upper * math.cos(a1)
    tx, ty = shoulder[0] + d * math.sin(phi), shoulder[1] + d * math.cos(phi)
    a2 = math.atan2(tx - ex, ty - ey)
    return math.degrees(a1), math.degrees(a2), reachable


def target_point(spec: Mapping[str, Any], world: Mapping[str, float]) -> tuple[float, float]:
    """(x, y) of the touch point in rig px, x relative to the model's own lane, y up from the floor (negative)."""
    edge = world["car_lat"] - CAR_HALF_W
    h = HOOD_H if spec["target"] == "car_hood_corner" else float(spec.get("height", 0.45))
    return (edge - world["model_lat"]) * BODY_H - FINGER, -h * BODY_H


def apply_touch(pose: Pose, view: str, body: Body, spec: Mapping[str, Any], world: Mapping[str, float], sign: float) -> Pose:
    right = spec["arm"] == "r"
    idx, tag = (1, "q") if right else (0, "p")
    pl = place(pose, view, body, 0.0, 0.0, sign)
    a1, a2, _ = solve_arm(pl.arms[idx][0], target_point(spec, world), body.uparm, body.forearm, right)
    v = dict(zip(FIELDS, pose))
    v[f"arm_{tag}0"], v[f"arm_{tag}1"] = a1, a2
    return tuple(v[f] for f in FIELDS)


def _smooth(u: float) -> float:
    u = min(max(u, 0.0), 1.0)
    return u * u * (3 - 2 * u)


def grab_weight(grab: Mapping[str, Any], u: float) -> float:
    """0 before the hands arrive, 1 while planted, 0 after they let go (smooth ramps, `ramp` = share of the segment)."""
    a, b = grab["u"]
    ramp = max(float(grab.get("ramp", 0.08)), 1e-3)
    return _smooth((u - (a - ramp)) / ramp) * (1.0 - _smooth((u - b) / ramp))


def grab_targets(grab: Mapping[str, Any], fig_x: float, scale: float, sign: float, elev: float) -> list[tuple[float, float]]:
    """Hand targets (near hand, far hand) in the unmirrored rig frame of a figure at canvas x `fig_x`: forward = +x, up = -y."""
    y = -(float(grab["top"]) - elev) * BODY_H - FINGER
    return [(sign * (float(grab["x_px"]) + k * float(grab["far_dx_px"]) - fig_x) / scale, y) for k in (0.0, 1.0)]


def apply_grab(pose: Pose, body: Body, grab: Mapping[str, Any], fig_x: float, scale: float, sign: float,
               elev: float, rise: float, u: float) -> Pose:
    """Plant both hands on the top of an obstacle (vault, climb): each frame the arms are solved to the world-fixed points."""
    w = grab_weight(grab, u)
    if w <= 1e-4:
        return pose
    pl = place(pose, "side", body, 0.0, 0.0, 1.0, rise=rise)
    v = dict(zip(FIELDS, pose))
    for idx, tag, tgt in ((0, "p", 0), (1, "q", 1)):
        a1, a2, _ = solve_arm(pl.arms[idx][0], grab_targets(grab, fig_x, scale, sign, elev)[tgt], body.uparm, body.forearm, True)
        v[f"arm_{tag}0"] += w * (a1 - v[f"arm_{tag}0"])
        v[f"arm_{tag}1"] += w * (a2 - v[f"arm_{tag}1"])
    return tuple(v[f] for f in FIELDS)


def grab_miss(pl: Any, grab: Mapping[str, Any], fig_x: float, scale: float, sign: float, elev: float) -> float:
    """Largest distance (rig px) between a wrist of the placed figure `pl` (already solved by apply_grab) and its target."""
    return max(math.dist((sign * pl.arms[i][2][0], pl.arms[i][2][1]), tg)
               for i, tg in enumerate(grab_targets(grab, fig_x, scale, sign, elev)))
