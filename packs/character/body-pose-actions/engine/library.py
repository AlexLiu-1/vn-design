"""Pose + action library: load JSON, interpolate poses over time, measure stride."""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .rig import BODY_H, FIELDS, FRONTAL, ROOT, Body, Pose, mirror_pose, place, resolve_pose

KeyList = tuple[tuple[float, Pose], ...]


@dataclass(frozen=True)
class Action:
    name: str
    view: str
    kind: str                    # hold | seq | loop | loop-mirror
    keys: KeyList                # (time 0..1, pose); for loops the keys already cover the full cycle
    default_sec: float           # cycle_sec for loops, dur for sequences
    cycle_range: tuple[float, float] | None
    travel: bool
    chair_pose: Pose | None      # pose in which the seat is tangent to the thigh
    stride_of: str | None = None  # take the stride from this (side-view) action, for front/back walking
    grab: dict[str, Any] | None = None   # hands plant on the segment's obstacle: {"u": [from, to], "dx": body heights behind its front edge, "ramp": share of the segment}
    floor: str = "keep"           # "ground": the segment's floor is the ground (a drop lands there) whatever the runner stood on
    elev_after: str = "keep"      # "top": the runner ends on top of the segment's obstacle (a climb)
    ref_rise: float = 0.0         # obstacle height (body heights) used for the stills and sheets of this action
    x_prof: tuple[tuple[float, float], ...] | None = None   # (time share, travelled share) keys: not constant speed (a climb stalls at the wall)
    unwrap: bool = False          # keys turn the body through more than half a turn (a roll): interpolate angles the short way
    auto: dict[str, Any] | None = None   # where the move starts / ends, from its obstacle: {"x0": [anchor, offset], "x1": [anchor, offset]} (body heights)
    dur_scale: str | None = None  # "sqrt_rise": the default duration follows the obstacle height (a fall takes sqrt(2h/g)), from `ref_rise`
    rise_range: tuple[float, float] | None = None   # obstacle heights (body heights) this action was checked for (tools/sweep_heights.py)
    alt_of: str | None = None     # this is the front / back view of that side-view action (a rear or front camera swaps it in)
    hold: str | None = None       # a prop the figure holds in its near hand during this action ("cup"); a segment can set its own `hold`
    frontal_exempt: str | None = None   # why a travelling front / back action skips `check.frontal_issues` (an arm deliberately placed on a prop)


class Library:
    def __init__(self, root: Path | None = None, body: Body | None = None) -> None:
        self.root = root or ROOT
        raw = json.loads((self.root / "reusable/poses.json").read_text(encoding="utf-8"))
        self._raw_actions: dict[str, Any] = json.loads(
            (self.root / "reusable/actions.json").read_text(encoding="utf-8"))["actions"]
        self.pose_specs: dict[str, dict[str, Any]] = {
            v: {k: s for k, s in raw[v].items() if not k.startswith("_")} for v in ("side", "front")}
        for scen in sorted((self.root / "scenarios").glob("*/")):    # scenario packs add poses and actions on top
            if (scen / "poses.json").exists():
                extra = json.loads((scen / "poses.json").read_text(encoding="utf-8"))
                for v in ("side", "front"):
                    self.pose_specs[v].update({k: s for k, s in extra.get(v, {}).items() if not k.startswith("_")})
            if (scen / "actions.json").exists():
                self._raw_actions.update(json.loads((scen / "actions.json").read_text(encoding="utf-8"))["actions"])
        self.body = body or Body.load(self.root / "reusable/rig.json")      # a character passes its own bones (engine/cast.py)
        self._cache: dict[str, Action] = {}

    def pose(self, name: str, view: str) -> Pose:
        pv = "front" if view == "back" else view   # back view shares the front-view pose tables
        spec = self.pose_specs[pv][name]
        return self._finish(resolve_pose(spec, view, self.pose_specs[pv]), spec, view)

    def _finish(self, pose: Pose, spec: dict[str, Any], view: str) -> Pose:
        """Pose helpers that need the body: `hip_h` / `hip_r` give the hip height as `hip_h` + `hip_r` x rise (body heights)
        and are turned into `air` / `air_r`; `"ground": "body"` lifts the figure until its lowest drawn point rests on the
        floor (rolls, where the back is the lowest point, not the feet)."""
        if "hip_h" not in spec and "hip_r" not in spec and spec.get("ground") != "body":
            return pose
        v = dict(zip(FIELDS, pose))
        v["air"], v["air_r"] = 0.0, 0.0
        pl = place(tuple(v[f] for f in FIELDS), view, self.body, 0.0, 0.0)
        if "hip_h" in spec or "hip_r" in spec:
            v["air"] = float(spec.get("hip_h", 0.0)) * BODY_H + pl.hip[1]      # pl.hip[1] = -(foot clearance + lowest foot)
            v["air_r"] = float(spec.get("hip_r", 0.0))
        else:
            r = self.body.head_r + 8
            pts = [(pl.hip[1], 20.0), (pl.neck_base[1], 31.0), (pl.head[1], r)]
            for arm in pl.arms:
                pts += [(p[1], 13.0) for p in arm]
            for leg in pl.legs:
                pts += [(p[1], 17.0) for p in leg[:4]]
            v["air"] = max(0.0, max(y + rad for y, rad in pts))
        return tuple(v[f] for f in FIELDS)

    @property
    def names(self) -> list[str]:
        return list(self._raw_actions)

    def action(self, name: str) -> Action:
        if name not in self._cache:
            self._cache[name] = self._build(name)
        return self._cache[name]

    def _build(self, name: str) -> Action:
        a = self._raw_actions[name]
        view = a["view"]
        if "reverse_of" in a:
            src = self.action(a["reverse_of"])
            keys = tuple((round(1 - t, 4), p) for t, p in reversed(src.keys))
            return Action(name, view, "seq", keys, a.get("dur", src.default_sec), None, False, src.chair_pose,
                          grab=src.grab, floor=src.floor, elev_after=src.elev_after, ref_rise=src.ref_rise, x_prof=src.x_prof,
                          unwrap=src.unwrap, alt_of=src.alt_of, dur_scale=src.dur_scale, rise_range=src.rise_range, auto=src.auto, hold=a.get("hold", src.hold))
        kind = a["kind"]
        if kind == "loop-mirror":
            half = [self.pose(k, view) for k in a["keys"]]
            n = len(half)
            second = [mirror_pose(p, view in FRONTAL) for p in half]
            if a.get("keep_arms"):                 # one hand keeps touching the car: arms are not swapped
                second = [_with_arms(m, p) for m, p in zip(second, half)]
            full = half + second
            keys = tuple((i / (2 * n), p) for i, p in enumerate(full))
        else:
            keys = tuple((float(t), self.pose(k, view)) for k, t in a["keys"])
            if a.get("unwrap"):
                keys = _unwrap(keys)
        chair = self.pose(a["chair"], view) if "chair" in a else None
        sec = float(a.get("cycle_sec", a.get("dur", 1.0)))
        rng = tuple(a["cycle_range"]) if "cycle_range" in a else None
        return Action(name, view, kind, keys, sec, rng, bool(a.get("travel")), chair, a.get("stride_of"),  # type: ignore[arg-type]
                      grab=a.get("grab"), floor=a.get("floor", "keep"), elev_after=a.get("elev_after", "keep"), ref_rise=float(a.get("ref_rise", 0.0)),
                      x_prof=tuple((float(u), float(f)) for u, f in a["x_prof"]) if "x_prof" in a else None, unwrap=bool(a.get("unwrap")),
                      dur_scale=a.get("dur_scale"), rise_range=tuple(a["rise_range"]) if "rise_range" in a else None, alt_of=a.get("alt_of"), auto=a.get("auto"), hold=a.get("hold"),
                      frontal_exempt=a.get("frontal_exempt"))


ANGLE_IDX = tuple(i for i, f in enumerate(FIELDS) if f not in ("hx", "air", "air_r") and not f.startswith("len_"))


def _wrap_to(a: float, ref: float) -> float:
    return a - 360.0 * round((a - ref) / 360.0)


def _unwrap(keys: KeyList) -> KeyList:
    """Shift each key's angles by whole turns so that neighbouring keys differ by at most half a turn (a roll can then be
    written as 55, 115, 180 ... degrees of rotation and the spline never swings a limb the long way round)."""
    out: list[tuple[float, Pose]] = []
    for t, p in keys:
        v = list(p)
        if out:
            prev = out[-1][1]
            for i in ANGLE_IDX:
                v[i] = _wrap_to(v[i], prev[i])
        out.append((t, tuple(v)))
    return tuple(out)


def _with_arms(target: Pose, source: Pose) -> Pose:
    t, src = dict(zip(FIELDS, target)), dict(zip(FIELDS, source))
    for f in ("arm_p0", "arm_p1", "arm_q0", "arm_q1", "len_ap0", "len_ap1", "len_aq0", "len_aq1"):
        t[f] = src[f]
    return tuple(t[f] for f in FIELDS)


def _hermite(p0: float, p1: float, m0: float, m1: float, u: float, dt: float) -> float:
    u2, u3 = u * u, u * u * u
    return ((2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * dt * m0
            + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * dt * m1)


def sample(action: Action, u: float) -> Pose:
    """Pose at normalised time u: wraps for loops, clamps for sequences (non-uniform cardinal spline)."""
    keys = action.keys
    if len(keys) == 1:
        return keys[0][1]
    periodic = action.kind in ("loop", "loop-mirror")
    if periodic:
        u = u % 1.0
        pts = [(t - 1.0, p) for t, p in keys[-2:]] + list(keys) + [(t + 1.0, p) for t, p in keys[:2]]
    else:
        u = min(max(u, 0.0), 1.0)
        first, last = keys[0], keys[-1]
        pts = [(first[0] - 1e-3, first[1])] + list(keys) + [(last[0] + 1e-3, last[1])]
    i = 1
    for j in range(1, len(pts) - 2):
        if pts[j][0] <= u + 1e-12:
            i = j
    t0, a = pts[i]
    t1, b = pts[i + 1]
    tm, pm = pts[i - 1]
    tp, pp = pts[i + 2]
    dt = t1 - t0
    uu = 0.0 if dt <= 0 else (u - t0) / dt
    out: list[float] = []
    for f in range(len(FIELDS)):
        m0 = 0.0 if (not periodic and i == 1) else (b[f] - pm[f]) / (t1 - tm)
        m1 = 0.0 if (not periodic and i == len(pts) - 3) else (pp[f] - a[f]) / (tp - t0)
        out.append(_hermite(a[f], b[f], m0, m1, uu, dt))
    return tuple(out)       # air may be negative here: rig.lift_px adds air_r * rise and clamps at the floor


def progress(prof: tuple[tuple[float, float], ...] | None, u: float) -> float:
    """Share of the segment's travel done at time share u: linear, or a monotone cubic (Fritsch-Carlson) through `prof` keys."""
    u = min(max(u, 0.0), 1.0)
    if not prof:
        return u
    pts = [(0.0, 0.0)] + [k for k in prof if 0.0 < k[0] < 1.0] + [(1.0, 1.0)]
    d = [(pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]) for i in range(len(pts) - 1)]
    m = [d[0]] + [0.0 if d[i - 1] * d[i] <= 0 else (d[i - 1] + d[i]) / 2 for i in range(1, len(d))] + [d[-1]]
    for i in range(len(d)):
        if d[i] == 0:
            m[i] = m[i + 1] = 0.0
        else:
            a, b = m[i] / d[i], m[i + 1] / d[i]
            if a * a + b * b > 9:
                t = 3 / (a * a + b * b) ** 0.5
                m[i], m[i + 1] = t * a * d[i], t * b * d[i]
    i = max(j for j in range(len(pts) - 1) if pts[j][0] <= u + 1e-12)
    (t0, y0), (t1, y1) = pts[i], pts[i + 1]
    h, s = t1 - t0, (u - t0) / (t1 - t0)
    return _hermite(y0, y1, m[i], m[i + 1], s, h)


def blend(p: Pose, q: Pose, w: float, wrap: bool = False) -> Pose:
    """Smooth mix of two poses. With `wrap` the angles take the short way round (a pose that ends a roll holds angles a whole turn
    away from the base poses)."""
    w = min(max(w, 0.0), 1.0)
    w = w * w * (3 - 2 * w)
    if wrap:
        q = tuple(_wrap_to(b, a) if i in ANGLE_IDX else b for i, (a, b) in enumerate(zip(p, q)))
    return tuple(a + (b - a) * w for a, b in zip(p, q))
