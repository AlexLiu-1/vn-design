"""Per-segment checks of a parkour shot, shared by `build` (warnings), the tests and the height sweep (`tools/sweep_heights.py`).

  grab_error   how far (rig px) the hands are from the obstacle top while they should be planted
  penetration  how deep (rig px) ankles, toes and knees go into an obstacle block, and when
  frontal_issues  a walking / running action seen from the front or back: do the arms and legs look like a real walker's (engine/frontal.py)
"""
from __future__ import annotations

from .frontal import limits_for
from .library import Library, sample
from .reach import grab_miss
from .rig import BODY_H, place
from .rig import FIELDS
from .timeline import Resolved, Seg, _seg_pose, frame_at

# A vault swings the legs BESIDE the box (a depth the side view cannot show), so its legs may overlap the box outline more than a shoe's thickness:
# measured at 120 fps the far foot dips 65 px into the outline for ~30 ms as it swings over (the old 48 was calibrated on 30 fps samples, which missed it).
ALLOW_DEPTH = {"speed_vault": 70.0}
DEFAULT_DEPTH = 24.0
FPS = 120      # a leg crosses a wall corner in ~40 ms: sampling at 30 fps missed a 36 px dip


def allowed_depth(action: str) -> float:
    return ALLOW_DEPTH.get(action, DEFAULT_DEPTH)


def grab_error(lib: Library, rs: Resolved, seg: Seg) -> float:
    """Largest hand miss (rig px) over the planted part of the segment (0 when the segment has no grab or does not show that part)."""
    if not seg.grab:
        return 0.0
    u0, u1 = seg.grab["u"]
    ramp = seg.grab["ramp"]
    worst = 0.0
    for k in range(9):
        u = u0 + ramp + (u1 - u0 - 2 * ramp) * k / 8
        if not seg.u0 <= u <= seg.u1:
            continue
        pl, x, _, sc, _ = frame_at(lib, rs, seg.start + (u - seg.u0) / (seg.u1 - seg.u0) * seg.dur)
        worst = max(worst, grab_miss(pl, seg.grab, x, sc, seg.sign, seg.elev))
    return worst


def penetration(lib: Library, rs: Resolved, seg: Seg) -> tuple[float, float, str]:
    """(deepest, time, obstacle id): how far a knee, ankle or toe goes into an obstacle block during the segment, every frame."""
    deepest, when, which = 0.0, 0.0, ""
    for k in range(max(1, int(seg.dur * FPS))):
        t = seg.start + (k + 0.5) / FPS
        pl, x, _, sc, _ = frame_at(lib, rs, t)
        for lg in pl.legs:
            for px_, py_ in lg[1:4]:
                wx, hy = x + seg.sign * px_ * sc, (-py_) * sc + seg.elev * BODY_H * sc
                for b in rs.boxes:
                    top = b.h * BODY_H * sc
                    if b.type == "deck" and hy < top - 0.12 * BODY_H * sc:
                        continue                                       # the space under a deck is open
                    if b.x < wx < b.x + b.w and 0 < hy < top:
                        depth = min(wx - b.x, b.x + b.w - wx, hy, top - hy) / sc
                        if depth > deepest:
                            deepest, when, which = depth, t, b.id
    return deepest, when, which


def floor_clamp(lib: Library, rs: Resolved, seg: Seg) -> float:
    """How far (rig px) the pose wanted to sink below the floor and was held up by the floor clamp: the move is then no longer the move
    (a hang with feet on the ground is a stand with hands on a shelf). Measured on the raw pose, every frame."""
    worst = 0.0
    for k in range(max(1, int(seg.dur * FPS))):
        pose = _seg_pose(lib, seg, (k + 0.5) / FPS)
        v = dict(zip(FIELDS, pose))
        raw = v["air"] + v["air_r"] * seg.rise * BODY_H
        worst = max(worst, -raw)
    return worst


def peak_hip(lib: Library, rs: Resolved, seg: Seg) -> float:
    """Highest the hip gets above the floor the runner started on (body heights): a vault cannot take the hip higher than a person can jump."""
    best = 0.0
    for k in range(max(1, int(seg.dur * FPS))):
        pl, _, _, sc, _ = frame_at(lib, rs, seg.start + (k + 0.5) / FPS)
        best = max(best, (-pl.hip[1]) / BODY_H)
    return best


def fall_g(lib: Library, seg: Seg, drop_rise: float, unit_m: float) -> float:
    """Effective gravity (m/s^2) of a drop: from the last key standing on the edge to the key that lands, height / time gives g = 2h / t^2."""
    act = lib.action(seg.action)
    keys = [(t, dict(zip(FIELDS, p))["air_r"]) for t, p in act.keys]
    t0 = max(t for t, r in keys if r >= 0.999)                                  # leaves the edge
    t1 = next(t for t, r in keys if t > t0 and r <= 1e-6)                       # lands
    fall = (t1 - t0) * seg.dur / (seg.u1 - seg.u0)
    return 2 * drop_rise * unit_m / (fall * fall)


def frontal_stats(lib: Library, name: str) -> dict[str, float]:
    """Over the cycle of an action seen from the front / back: the farthest a hand is from the hip line, the least a hand is below the shoulder line,
    the farthest a foot is from the hip line, the widest a thigh opens (all rig px, degrees)."""
    act = lib.action(name)
    reach, below, foot, abduct = 0.0, 1e9, 0.0, 0.0
    for k in range(101):
        pose = sample(act, k / 100)
        pl = place(pose, act.view, lib.body, 0.0, 0.0)
        for arm in pl.arms:
            reach = max(reach, abs(arm[2][0] - pl.hip[0]))
            below = min(below, arm[2][1] - pl.neck_base[1])
        for lg in pl.legs:
            foot = max(foot, abs(lg[3][0] - pl.hip[0]))
        v = dict(zip(FIELDS, pose))
        abduct = max(abduct, abs(v["leg_p0"]), abs(v["leg_q0"]))
    return {"reach_px": reach, "below_shoulder_px": below, "foot_px": foot, "abduct_deg": abduct}


def frontal_issues(lib: Library, name: str) -> list[str]:
    """What is wrong with a travelling action seen from the front or back (empty for side actions, gestures and holds): arms that fly out sideways or
    rise to the shoulders, feet far off the hip line, thighs that open wide. The lesson of the parkour run: a swing in depth must be drawn as a
    foreshortening (`len_*`, the 4-value arm), not as a rotation in the picture plane."""
    act = lib.action(name)
    if act.view not in ("front", "back") or not act.travel or act.frontal_exempt:
        return []
    lim = limits_for(name, act.default_sec, act.alt_of)
    st = frontal_stats(lib, name)
    out = []
    if st["reach_px"] > lim.reach_px:
        out.append(f"a hand gets {st['reach_px']:.0f} px from the hip line (limit {lim.reach_px:.0f}): the arm is swinging out sideways; seen from the front or back it should be foreshortened, see engine/frontal.py")
    if st["below_shoulder_px"] < lim.below_shoulder_px:
        out.append(f"a hand rises to {st['below_shoulder_px']:.0f} px below the shoulder line (it must stay at least {lim.below_shoulder_px:.0f} px below): fists at the neck or face read as a guard or a gesture")
    if st["foot_px"] > lim.foot_px:
        out.append(f"a foot gets {st['foot_px']:.0f} px from the hip line (limit {lim.foot_px:.0f}): the feet should stay on two lines either side of it")
    if st["abduct_deg"] > lim.abduct_deg:
        out.append(f"a thigh opens {st['abduct_deg']:.0f} deg (limit {lim.abduct_deg:.0f}): the leg swing is in depth, shorten the leg (len_l / len_r) instead")
    return out
