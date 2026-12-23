"""Timeline JSON -> resolved segments, and the pose of the figure at any time.

A timeline is a list of actions played one after another. Travel (walk, run) is solved so that feet do not slide:
the number of cycles follows from the distance, the cadence from duration / cycles.
"""
from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Any

from .library import Action, Library, blend, progress, sample
from .slide import stride_px
from .reach import apply_grab, apply_touch
from .rig import BODY_H, FIELDS, Pose, chair_svg, place

CHAIR_HIP_FROM_BACK = 41.0   # px from the chair back to the hip joint when seated
DEFAULT_BLEND = 0.2


@dataclass(frozen=True)
class Seg:
    index: int
    action: str
    view: str
    start: float
    dur: float
    sign: float            # +1 faces right, -1 faces left
    x0: float              # figure origin, canvas px
    x1: float
    cycles: float
    cycle_sec: float
    blend: float
    warnings: tuple[str, ...]
    s0: float = 1.0        # figure scale at the start / end (differs only in perspective shots)
    s1: float = 1.0
    touch: dict[str, Any] | None = None   # {"arm": "r", "target": "car_flank"|"car_hood_corner", "height": 0.45}
    elev: float = 0.0      # floor height under the runner in this segment (body heights; a platform top)
    rise: float = 0.0      # obstacle height the pose field `air_r` is a multiple of (body heights)
    grab: dict[str, Any] | None = None    # both hands planted on an obstacle: {"x_px", "far_dx_px", "top", "u": [a, b], "ramp"}
    obstacle: str = ""
    w0: float = 0.0        # course position (body heights from the venue's left edge) at the start / end of the segment
    w1: float = 0.0
    u0: float = 0.0        # the part of the action this segment shows (cut on the action: wide, then close-up, of the same move)
    u1: float = 1.0
    hold: str | None = None   # prop in the near hand during this segment (the segment's own `hold`, else the action's)

    @property
    def end(self) -> float:
        return self.start + self.dur


@dataclass(frozen=True)
class Box:
    """A parkour obstacle on the route lane, in the shot's own world px (x) and body heights (w in px, h in body heights)."""
    id: str
    type: str
    x: float
    w: float
    h: float
    name: str = ""


@dataclass(frozen=True)
class Chair:
    back_x: float          # canvas px
    sign: float


@dataclass(frozen=True)
class Resolved:
    segs: tuple[Seg, ...]
    chairs: tuple[Chair, ...]
    total: float
    canvas: tuple[float, float]
    ground: float          # canvas px
    scale: float
    fps: int
    cars: tuple[Chair, ...] = ()
    ground_style: str = "line"
    camera: str = "static"        # static | follow (figure stays at follow_x, the world scrolls)
    follow_x: float = 0.5
    persp: dict[str, float] | None = None   # horizon (px), cam_h, half_width (body heights), focal, end_scale
    world: dict[str, float] | None = None   # shared world in body heights: runway_length, half_width, car_x, car_lat, cam_x, cam_x1
    pan: tuple[float, float] | None = None  # static side camera trucking: (start, end) camera offset in px
    boxes: tuple[Box, ...] = ()
    follow_y: float = 0.0          # 0..1: how much of the runner's climb the camera follows (vertical tilt)
    course: dict[str, Any] | None = None   # {"unit_m": 1.75, "obstacles": [...]} of the venue, for the script
    cam_span: tuple[float, float] | None = None   # course x (body heights) the camera covers: its view (static / truck) or the track it follows
    top: dict[str, Any] | None = None             # overhead camera: {"base": px offset of the course x axis} (the plan drawn from above)
    cc: dict[str, Any] | None = None              # rear / front perspective camera on the course: {"look", "dist", "cam_h", "focal", "on_floor"}
    focus: tuple[Any, float] | None = None        # close-up: (what the camera frames: "hands" | "feet" | "head" | "hip" | "chest" | height, where on screen 0-1)
    desk: dict[str, Any] | None = None            # front-view desk scenario: {"items": [{"type": "cup" | "phone", "pose": a pose that holds it}]} (engine/desk.py)

    @property
    def tilts(self) -> bool:
        """The camera moves vertically (follows height, or frames a body part)."""
        return self.follow_y > 0 or self.focus is not None


@dataclass(frozen=True)
class Shot:
    index: int
    offset: float          # seconds from the start of the whole timeline
    rs: Resolved
    title: str
    character: str = ""    # which character of the cast plays this shot ("" = the cast's default)




def resolve(tl: dict[str, Any], lib: Library) -> Resolved:
    w, h = (float(v) for v in tl.get("canvas", (1920, 1080)))
    ground = float(tl.get("ground_y", 0.86)) * h
    scale = float(tl.get("scale", 1.0))
    def props(kind: str) -> tuple[Chair, ...]:
        return tuple(Chair(float(p["x"]) * w, 1.0 if p.get("facing", "right") == "right" else -1.0)
                     for p in tl.get("props", []) if p["type"] == kind)

    chairs, cars = props("chair"), props("car")
    pc = tl.get("perspective")
    persp = None if not pc else {"horizon": float(pc.get("horizon", 0.40)) * h, "cam_h": float(pc.get("cam_h", 0.75)),
                                 "half_width": float(pc.get("half_width", 0.95)), "focal": float(pc.get("focal", 4.0)),
                                 "end_scale": float(pc.get("end_scale", 0.0))}
    world = None
    if tl.get("world") and not tl.get("no_car", False):
        wd = tl["world"]
        world = {"runway_length": float(wd["runway_length"]), "half_width": float(wd.get("half_width", 0.95)),
                 "car_x": float(wd["car"]["x"]), "car_lat": float(wd["car"].get("lateral", 1.8)),
                 "model_lat": float(tl.get("model_lat", wd.get("model_lat", 0.0))),
                 "cam_lat": float(tl.get("cam_lat", 0.0)),
                 "cam_x": float(tl.get("cam_x", 0.0)), "cam_x1": float(tl.get("cam_x1", tl.get("cam_x", 0.0)))}
    segs: list[Seg] = []
    t = 0.0
    x_cur = 0.5 * w
    sign = 1.0
    for i, s in enumerate(tl["segments"]):
        act = lib.action(s["action"])
        warns: list[str] = []
        new_sign = (1.0 if s["facing"] == "right" else -1.0) if "facing" in s else sign
        pu0, pu1 = s.get("_part", (0.0, 1.0))
        dur = float(s.get("dur", act.default_sec * (pu1 - pu0)))

        def px(v: Any, _act: Action = act, _sign: float = new_sign) -> float:
            if v == "@chair":
                if _act.chair_pose is None and s["action"] not in ("walk", "run", "stand"):
                    warns.append("@chair used on an action without a chair")
                if not chairs:
                    raise ValueError("segment uses @chair but the timeline has no chair prop")
                ch = chairs[0]
                return ch.back_x + ch.sign * (CHAIR_HIP_FROM_BACK - _sit_hx(lib)) * scale
            return float(v) * w

        x0 = px(s["x0"]) if "x0" in s else x_cur
        cycles, cyc_sec, x1 = 1.0, act.default_sec, x0
        sc0 = float(s.get("scale0", scale))
        sc1 = float(s.get("scale1", sc0))
        if act.kind in ("loop", "loop-mirror"):
            if act.travel and act.view in ("front", "back"):
                # walking toward / away from the camera: depth travelled follows from the scale change
                if persp is None and sc0 != sc1:
                    warns.append("scale0/scale1 need a perspective block in the timeline")
                src = lib.action(act.stride_of) if act.stride_of else act
                depth_stride = stride_px(lib, src) / BODY_H
                depth = s.get("_depth", abs(persp["focal"] * (1 / sc1 - 1 / sc0)) if persp else 0.0)
                cycles = max(1.0, round(depth / depth_stride)) if sc0 != sc1 else max(1.0, round(dur / act.default_sec))
                if sc0 != sc1 and abs(depth / cycles - depth_stride) / depth_stride > 0.12:
                    warns.append(f"foot slide: the scale change covers {depth / cycles / depth_stride:.2f}x the natural "
                                 f"stride per cycle (change scale0/scale1; natural {depth_stride:.2f} body heights)")
            elif act.travel:
                stride = stride_px(lib, act) * scale
                if "x1" in s:
                    x1 = px(s["x1"])
                    cycles = max(1.0, round(abs(x1 - x0) / stride))
                else:
                    cycles = max(1.0, round(dur / act.default_sec))
                    x1 = x0 + new_sign * cycles * stride
                if (x1 - x0) * new_sign < -1e-6:
                    warns.append("travel direction is opposite to facing (the figure moonwalks)")
                # solve the stride from the real distance, so feet do not slide
                real = abs(x1 - x0) / max(cycles, 1.0)
                if abs(real - stride) / stride > 0.12:
                    warns.append(f"foot slide: needs {real / stride:.2f}x the natural stride "
                                 f"(change dur or x1; natural stride {stride:.0f} px per cycle)")
            else:
                cycles = max(1.0, round(dur / act.default_sec))
            cyc_sec = dur / cycles
            if act.cycle_range and not (act.cycle_range[0] - 1e-6 <= cyc_sec <= act.cycle_range[1] + 1e-6):
                warns.append(f"cadence {cyc_sec:.2f} s per cycle is outside {act.cycle_range}; change dur or x1")
        elif act.kind == "seq" and not act.dur_scale and not (0.6 * act.default_sec * (pu1 - pu0) <= dur <= 2.2 * act.default_sec * (pu1 - pu0)):
            warns.append(f"dur {dur:g} s is far from the natural {act.default_sec * (pu1 - pu0):g} s")
        if "x1" in s and act.kind not in ("loop", "loop-mirror"):
            x1 = px(s["x1"])
        in_turn = bool(s.get("_turn"))
        if i > 0 and new_sign != sign and not in_turn:
            warns.append("facing changes here: the figure flips instantly (use a `turn` segment to turn through the front)")
        blend_s = float(s.get("blend", 0.0 if (i == 0 or new_sign != sign or in_turn) else DEFAULT_BLEND))
        warns += list(s.get("_warns", ()))
        segs.append(Seg(i, s["action"], act.view, t, dur, new_sign, x0, x1, cycles, cyc_sec, blend_s, tuple(warns), sc0, sc1, s.get("touch"),
                        float(s.get("elev", 0.0)), float(s.get("rise", 0.0)), s.get("_grab"), str(s.get("obstacle", "")),
                        float(s.get("_w0", 0.0)), float(s.get("_w1", 0.0)), float(pu0), float(pu1),
                        s.get("hold", act.hold)))
        t += dur
        x_cur, sign = x1, new_sign
    boxes = tuple(Box(b["id"], b["type"], float(b["x"]), float(b["w"]), float(b["h"]), b.get("name", "")) for b in tl.get("_boxes", ()))
    return Resolved(tuple(segs), chairs, t, (w, h), ground, scale, int(tl.get("fps", 30)),
                    cars, tl.get("ground", "line"), tl.get("camera", "static"), float(tl.get("follow_x", 0.5)), persp, world,
                    (0.0, float(tl["pan_px"])) if "pan_px" in tl else None,
                    boxes, float(tl.get("follow_y", 0.0)), tl.get("_course"),
                    tuple(tl["_span"]) if "_span" in tl else None,
                    tl.get("_top"), tl.get("_cc"), (tl["focus"]["on"], float(tl["focus"].get("at", 0.5))) if tl.get("focus") else None,
                    next((p for p in tl.get("props", []) if p["type"] == "desk"), None))


TURN_SPLIT = (0.3, 0.4, 0.3)   # share of a turn spent facing the old way, through the front/back, facing the new way


def expand_turns(segs: list[dict[str, Any]], fac: float) -> tuple[list[dict[str, Any]], float]:
    """Replace `{"action": "turn", "to": "left"|"right", "via": "front"|"back", "dur": 0.8}` with three short segments:
    stand facing the old way, stand facing the camera (or away from it), stand facing the new way. The turn
    changes facing without the "flips instantly" warning. `fac` is the facing (+1 right, -1 left) carried in."""
    out: list[dict[str, Any]] = []
    for s in segs:
        if s["action"] == "turn":
            if "to" not in s:
                raise ValueError("a turn segment needs `to`: 'left' or 'right'")
            new = 1.0 if s["to"] == "right" else -1.0
            old_name, new_name = ("right" if fac > 0 else "left"), s["to"]
            d = float(s.get("dur", 0.8))
            mid = "stand_back" if s.get("via", "front") == "back" else "stand_front"
            parts = [("stand", old_name), (mid, None), ("stand", new_name)]
            for (act, face), share in zip(parts, TURN_SPLIT):
                piece = {"action": act, "dur": round(d * share, 3), "_turn": True}
                if face:
                    piece["facing"] = face
                out.append(piece)
            fac = new
        else:
            if "facing" in s:
                fac = 1.0 if s["facing"] == "right" else -1.0
            out.append(s)
    return out, fac


CAR_LEN_H = 2.5            # the side-view car is 1200 rig px long = 2.5 body heights


def apply_world(cfg: dict[str, Any], lib: Library, wx: float, fac: float) -> tuple[dict[str, Any], float, float]:
    """Turn world coordinates (body heights along the runway) into this shot's own numbers.

    One world, several cameras: the runway lies along x (the model walks toward +x to the end of the runway),
    the car is parked beside it with its nose toward +x. A side camera (follow / static) shows x as screen x and
    the car behind the model; a perspective camera stands beyond the end of the runway and looks back along -x,
    so +x is toward the camera and the car (lateral > 0) is on the right. Positions chain from segment to
    segment and from shot to shot: `wx0` only needs to be written once. Returns (new cfg, wx, facing)."""
    world = cfg.get("world")
    if not world:
        return cfg, wx, fac
    W, _ = (float(v) for v in cfg.get("canvas", (1920, 1080)))
    scale = float(cfg.get("scale", 1.0))
    cam = cfg.get("camera", "static")
    ppu = BODY_H * scale                                  # px per body height for side cameras
    view_x = float(cfg.get("view_x", wx))
    persp = cfg.get("perspective")
    focal = float(persp["focal"]) if persp else 4.0
    cam_x = float(cfg.get("cam_x", world["runway_length"] + 3.0))
    cam_x1 = float(cfg.get("cam_x1", cam_x))                # dolly: the perspective camera moves from cam_x to cam_x1
    total_t = sum(float(r.get("dur", lib.action(r["action"]).default_sec)) for r in cfg["segments"])
    t_cur = 0.0

    def cam_t(t: float) -> float:
        return cam_x + (cam_x1 - cam_x) * (t / total_t if total_t else 0.0)

    def to_px(x: float) -> float:
        return x * ppu if cam == "follow" else W / 2 + (x - view_x) * ppu

    segs = []
    for raw in cfg["segments"]:
        s = dict(raw)
        act = lib.action(s["action"])
        if act.view == "side" and "facing" in s:
            fac = 1.0 if s["facing"] == "right" else -1.0
        direction = {"side": fac, "front": 1.0, "back": -1.0}[act.view]
        w0 = float(s.pop("wx0", wx))
        w1 = float(s.pop("wx1")) if "wx1" in s else None
        if act.travel and act.kind in ("loop", "loop-mirror"):
            src = lib.action(act.stride_of) if act.stride_of else act
            stride_w = stride_px(lib, src) / BODY_H
            dur = float(s.get("dur", act.default_sec))
            cycles = max(1, round(abs(w1 - w0) / stride_w)) if w1 is not None else max(1, round(dur / act.default_sec))
            w1 = w0 + direction * cycles * stride_w if w1 is None else w1
        else:
            w1 = w0
        seg_dur = float(s.get("dur", act.default_sec))
        if persp:
            s["x0"] = 0.5
            s["scale0"], s["scale1"] = focal / (cam_t(t_cur) - w0), focal / (cam_t(t_cur + seg_dur) - w1)
            s["_depth"] = abs(w1 - w0)                     # world distance walked (the camera may move too)
        else:
            s["x0"] = to_px(w0) / W
            if w1 != w0:
                s["x1"] = to_px(w1) / W
        wx = w1
        t_cur += seg_dur
        segs.append(s)
    out = {**cfg, "segments": segs, "world": world, "cam_x": cam_x, "cam_x1": cam_x1}
    if not persp and "view_x1" in cfg and cam != "follow":   # truck: the static side camera slides along the runway
        out["pan_px"] = (float(cfg["view_x1"]) - view_x) * ppu
    if not persp and not cfg.get("no_car"):
        out["props"] = [{"type": "car", "x": to_px(float(world["car"]["x"])) / W, "facing": "right"}]
    elif persp and not cfg.get("no_car"):
        out["props"] = [{"type": "car", "x": 0.5, "facing": "right"}]
    else:
        out["props"] = []
    return out, wx, fac


def _surface(obs: list[dict[str, Any]], x: float, margin: float = 0.04) -> float:
    """Height (body heights) of the highest obstacle top under a runner standing at world x."""
    return max([float(o["h"]) for o in obs if o["x"] + margin <= x <= o["x"] + o["w"] - margin] or [0.0])


def auto_span(act: Action, s: dict[str, Any], ob: dict[str, Any] | None, wx: float, elev: float,
              obs: list[dict[str, Any]], given0: float | None = None, given1: float | None = None) -> tuple[float, float] | None:
    """Start and end of a move placed from its obstacle (body heights): the action's `auto` says where, e.g. a speed vault takes off 0.675 before
    the box and lands 0.55 past its back edge. Anchors: front / back = the obstacle's edges; under_back = the back edge of the platform the
    runner stands on now (a leap takes off from it); start = where the move starts (a roll travels a fixed distance)."""
    spec = act.auto
    if not spec:
        return None

    def anchor(kind: str, base: float) -> float:
        if kind == "start":
            return base
        if kind in ("front", "back"):
            if ob is None:
                raise ValueError(f"{s['action']} needs `obstacle` to place its start and end (or give wx0 / wx1)")
            return ob["x"] if kind == "front" else ob["x"] + ob["w"]
        if kind == "under_back":
            under = next((o for o in obs if o["x"] - 1e-6 <= wx <= o["x"] + o["w"] + 1e-6 and abs(o["h"] - elev) < 0.02), None)
            if under is None:
                raise ValueError(f"{s['action']}: the runner is not on a platform at x = {wx:.2f}, there is no edge to take off from")
            return under["x"] + under["w"]
        raise ValueError(f"unknown anchor {kind!r}")

    k0, o0 = spec.get("x0", ["start", 0.0])
    x0 = given0 if given0 is not None else anchor(k0, wx) + float(o0)            # what the user wrote wins, so only the missing end needs its anchor
    k1, o1 = spec["x1"]
    return x0, given1 if given1 is not None else anchor(k1, x0) + float(o1)


def apply_course(cfg: dict[str, Any], lib: Library, venue: dict[str, Any], wx: float, fac: float, elev: float,
                 carry: dict[str, Any] | None = None) -> tuple[dict[str, Any], float, float, float]:
    """Parkour world, side cameras only. The venue's obstacles on the route lane are laid out along x (body heights);
    each segment says where it starts (`wx0`, chained) and ends (`wx1`), which obstacle it works on (`obstacle`), and
    optionally which floor the runner stands on (`on`: an obstacle id or "ground"). Returns (cfg, wx, facing, elevation)."""
    from .venue import obstacles
    obs = obstacles(venue)
    by_id = {o["id"]: o for o in obs}
    W, _ = (float(v) for v in cfg.get("canvas", (1920, 1080)))
    scale = float(cfg.get("scale", 1.0))
    ppu = BODY_H * scale
    cam = cfg.get("camera", "static")
    view_x = float(cfg.get("view_x", wx))

    def to_px(x: float) -> float:
        return x * ppu if cam == "follow" else W / 2 + (x - view_x) * ppu

    carry = carry if carry is not None else {}
    view = cfg.get("view")                              # None = side camera; "top" = overhead (side-camera numbers, drawn from above); "rear" / "front" = perspective camera behind / ahead of the runner
    cdist, ccam_h, cfocal = float(cfg.get("dist", 4.2)), float(cfg.get("cam_h", 0.7)), float(cfg.get("focal", 4.0))
    segs = []
    raw_segs = list(cfg["segments"])
    for si, raw in enumerate(raw_segs):
        s = dict(raw)
        act = lib.action(s["action"])
        warns: list[str] = []
        to_next = s.pop("to", None)                     # a run "to": "next" ends exactly at the take-off point of the move that follows
        ob = by_id.get(s.get("obstacle", ""))
        if s.get("obstacle") and ob is None:
            raise ValueError(f"segment refers to obstacle {s['obstacle']!r}, which is not on the route lane of the venue")
        if act.view == "side" and "facing" in s:
            fac = 1.0 if s["facing"] == "right" else -1.0
        if act.view != "side":
            raise ValueError(f"{s['action']}: a course shot uses side-view actions only")
        part = s.pop("part", None)
        u0, u1 = (float(part[0]), float(part[1])) if part else (0.0, 1.0)
        if part and act.kind != "seq":
            raise ValueError(f"{s['action']}: `part` (cut on the action) works on sequence actions, not loops")
        if not 0.0 <= u0 < u1 <= 1.0:
            raise ValueError(f"{s['action']}: part must satisfy 0 <= from < to <= 1")
        pend = carry.get("pending")
        if u0 > 0.0 and pend and pend["action"] == s["action"] and abs(pend["u1"] - u0) < 1e-6:
            s.pop("wx0", None)
            s.pop("wx1", None)
            w0, w1 = pend["w0"], pend["w1"]                       # the rest of the same action: same start and end as its first part
        else:
            if u0 > 0.0:
                raise ValueError(f"{s['action']}: part starts at {u0:g} but the previous segment did not stop at that point of the same action")
            if "on" in s:                                       # the floor under the runner at the start (needed to find a platform's edge)
                elev = 0.0 if s["on"] == "ground" else float(by_id[s["on"]]["h"])
            auto = auto_span(act, s, ob, float(s["wx0"]) if "wx0" in s else wx, elev, obs,
                             float(s["wx0"]) if "wx0" in s else None, float(s["wx1"]) if "wx1" in s else None) if act.auto else None
            w0 = float(s["wx0"]) if "wx0" in s else (auto[0] if auto else wx)
            w1 = float(s["wx1"]) if "wx1" in s else (auto[1] if auto else None)
            s.pop("wx0", None)
            s.pop("wx1", None)
            if auto and abs(wx - w0) > 0.02 and "wx0" not in raw and abs(carry.get("arrived", -99.0) - w0) > 0.02:
                warns.append(f"the runner is at x = {wx:.2f} but {s['action']} takes off at {w0:.2f}: the move would jump {w0 - wx:+.2f} body heights. "
                             'Put {"action": "run", "to": "next"} before it, or write wx0')
        if "on" in s:
            target = s.pop("on")
            elev = 0.0 if target == "ground" else float(by_id[target]["h"])
        if to_next:
            if not (act.travel and act.kind in ("loop", "loop-mirror")):
                raise ValueError(f"`to` goes with a run (or walk), not {s['action']}")
            nxt = raw_segs[si + 1] if si + 1 < len(raw_segs) else cfg.get("_after")
            if nxt is None:
                raise ValueError('`"to": "next"` needs a segment after the run (in this shot or the next)')
            nact, nob = lib.action(nxt["action"]), by_id.get(nxt.get("obstacle", ""))
            nsp = auto_span(nact, nxt, nob, wx, elev, obs) if nact.auto else None
            target = float(nxt["wx0"]) if "wx0" in nxt else (nsp[0] if nsp else None)
            if target is None:
                raise ValueError(f"`to` cannot find where {nxt['action']} starts: give it an obstacle or wx0")
            w1 = target
            carry["arrived"] = target
            stride_w = stride_px(lib, act) / BODY_H
            n = max(1, round((w1 - w0) / stride_w))
            if w1 < w0 - 0.02:
                warns.append(f"the runner is already {w0 - w1:.2f} body heights past the take-off point of {nxt['action']}")
            elif abs((w1 - w0) / n / stride_w - 1.0) > 0.12:
                warns.append(f"run to the take-off of {nxt['action']}: {w1 - w0:.2f} body heights is {n} cycle(s) of {(w1 - w0) / n / stride_w:.0%} of a natural stride "
                             f"(natural {stride_w:.2f}); start the run {(w1 - w0) - n * stride_w:+.2f} body heights further along, or end the move before it that much earlier, for exact strides")
        elif not (u0 > 0.0):
            carry["arrived"] = -99.0
        if act.travel and act.kind in ("loop", "loop-mirror"):
            stride_w = stride_px(lib, act) / BODY_H
            dur = float(s.get("dur", act.default_sec))
            cycles = max(1, round(abs(w1 - w0) / stride_w)) if w1 is not None else max(1, round(dur / act.default_sec))
            if w1 is not None and "dur" not in s:
                s["dur"] = cycles * act.default_sec           # a run to a given point lasts as many cycles as it takes
            w1 = w0 + fac * cycles * stride_w if w1 is None else w1
        elif w1 is None:
            w1 = w0
        floor = 0.0 if act.floor == "ground" else elev
        s["elev"] = floor
        s["rise"] = float(s["rise"]) if "rise" in s else (float(ob["h"]) if ob else 0.0)
        if act.dur_scale == "sqrt_rise" and "dur" not in s and s["rise"] > 0 and act.ref_rise > 0:
            # a fall takes sqrt(2h/g): the default duration follows the height (the action's own keys are timed for `ref_rise`)
            s["dur"] = act.default_sec * min(max((s["rise"] / act.ref_rise) ** 0.5, 0.5), 1.6) * (u1 - u0)
        if ob and act.rise_range and not act.rise_range[0] - 1e-6 <= float(ob["h"]) <= act.rise_range[1] + 1e-6:
            warns.append(f"{ob['id']} is {float(ob['h']) * float(venue['unit_m']):.2f} m high, outside the {act.rise_range[0] * float(venue['unit_m']):.2f}-"
                         f"{act.rise_range[1] * float(venue['unit_m']):.2f} m this action was checked for (tools/sweep_heights.py): the pose may look wrong")
        if act.grab and ob:
            g = act.grab
            s["_grab"] = {"x_px": to_px(ob["x"] + float(g.get("dx", 0.1))), "far_dx_px": float(g.get("far_dx", 0.07)) * ppu,
                          "top": float(ob["h"]), "u": list(g["u"]), "ramp": float(g.get("ramp", 0.08)),
                          "x": ob["x"] + float(g.get("dx", 0.1))}
        elev_end = float(ob["h"]) if (act.elev_after == "top" and ob) else floor
        start_el = float(ob["h"]) if (act.floor == "ground" and ob) else floor
        for label, wx_, el in (("start", w0, start_el), ("end", w1, elev_end)):
            if (label == "start" and u0 > 0.0) or (label == "end" and u1 < 1.0):
                continue                                                # only the first and last part of an action touch its start and end
            under = _surface(obs, wx_)
            if abs(under - el) > 0.02:
                warns.append(f"{label}: the runner's floor is {el:.2f} body heights but the surface under the feet is {under:.2f} "
                             f"(x = {wx_:.2f}): {'inside an obstacle' if under > el else 'off the edge'}")
        s["x0"] = to_px(w0) / W
        if w1 != w0:
            s["x1"] = to_px(w1) / W
        if view in ("rear", "front"):                                  # the same run, seen from behind / ahead: a front or back version of the action
            want = "back" if view == "rear" else "front"
            alt = next((n for n in lib.names if lib.action(n).alt_of == s["action"] and lib.action(n).view == want), None)
            if alt is None:
                raise ValueError(f"{s['action']} has no {view} view: a {view} camera shows run segments only")
            s["action"] = alt
            s["scale0"] = s["scale1"] = cfocal / cdist
            s["x0"] = float(cfg.get("follow_x", 0.5))
            s.pop("x1", None)
        at = lambda u: w0 + (w1 - w0) * progress(act.x_prof, u)    # noqa: E731
        s["_w0"], s["_w1"] = at(u0), at(u1)
        s["_part"] = (u0, u1)
        s["_warns"] = warns
        if u1 < 1.0:                                                   # the action goes on in the next segment (another camera)
            carry["pending"] = {"action": s["action"], "w0": w0, "w1": w1, "u1": u1}
            wx = at(u1)
        else:
            carry["pending"] = None
            elev = elev_end
            wx = w1
        segs.append(s)
    out = {**cfg, "segments": segs,
           "_boxes": [{"id": o["id"], "type": o["type"], "x": to_px(o["x"]), "w": o["w"] * ppu, "h": o["h"], "name": o["name"]}
                      for o in obs],
           "_course": {"unit_m": float(venue["unit_m"]), "obstacles": obs, "lane_y": venue["route"]["lane_y"],
                       "facilities": venue["facilities"], "venue": venue},
           "props": []}
    if "view_x1" in cfg and cam != "follow":            # truck: the static side camera slides along the route
        out["pan_px"] = (float(cfg["view_x1"]) - view_x) * ppu
    fo = cfg.get("focus")
    if fo and isinstance(fo["on"], str) and fo["on"].startswith("top:"):     # frame the top of an obstacle (a ledge, a box top)
        out["focus"] = {**fo, "on": float(by_id[fo["on"][4:]]["h"])}
    if view == "top":
        out["_top"] = {"base": 0.0 if cam == "follow" else W / 2 - view_x * ppu}
    if view in ("rear", "front"):
        out["perspective"] = {"horizon": float(cfg.get("horizon", 0.40)), "cam_h": ccam_h, "focal": cfocal}
        out["_cc"] = {"look": view, "dist": cdist, "cam_h": ccam_h, "focal": cfocal, "on_floor": bool(cfg.get("on_floor", False)),
                      "lane": float(venue["route"]["lane_y"])}
        out["_span"] = (min(float(s["_w0"]) for s in segs) - (cdist if view == "rear" else 0.0),
                        max(float(s["_w1"]) for s in segs) + (cdist if view == "front" else 0.0))
        return out, wx, fac, elev
    half = W / 2 / ppu
    if cam == "follow":
        ws = [float(s["_w0"]) for s in segs] + [float(s["_w1"]) for s in segs]
        out["_span"] = (min(ws), max(ws))
    else:
        out["_span"] = (view_x - half, float(cfg.get("view_x1", view_x)) + half)
    return out, wx, fac, elev


def resolve_shots(tl: dict[str, Any], lib: Library, cast: Any = None) -> tuple[Shot, ...]:
    """A timeline is either one shot (the usual keys) or `shots`: a list of shots, each overriding the top-level
    camera settings (scale, ground_y, camera, props, perspective, ...) and holding its own `segments`.
    With a top-level `world` all shots share one world (see apply_world). `character` (top level or per shot) names the
    character of the cast (engine/cast.py) that plays it; with a `cast` each shot is solved with that character's bones."""
    base = {k: v for k, v in tl.items() if k not in ("shots", "segments")}
    cfgs = tl["shots"] if "shots" in tl else [{"segments": tl["segments"]}]
    shots, t = [], 0.0
    wx, fac, elev = float(tl.get("start_x", 0.0)), 1.0, 0.0
    carry: dict[str, Any] = {}
    venue = None
    if tl.get("venue"):
        from .venue import load as load_venue
        venue = load_venue(lib.root / tl["venue"])
    for i, cfg in enumerate(cfgs):
        who = str(cfg.get("character", base.get("character", "")))
        shot_lib = cast.lib(who or None) if cast is not None else lib
        expanded, fac_after = expand_turns(list(cfg["segments"]), fac)
        if venue is not None:
            after = cfgs[i + 1]["segments"][0] if i + 1 < len(cfgs) and cfgs[i + 1].get("segments") else None
            merged, wx, _, elev = apply_course({**base, **cfg, "segments": expanded, "_after": after}, shot_lib, venue, wx, fac, elev, carry)
        else:
            merged, wx, _ = apply_world({**base, **cfg, "segments": expanded}, shot_lib, wx, fac)
        fac = fac_after
        rs = resolve(merged, shot_lib)
        shots.append(Shot(i, t, rs, str(cfg.get("title", "")), cast.resolve(who or None) if cast is not None else who))
        t += rs.total
    return tuple(shots)


def _sit_hx(lib: Library) -> float:
    """hx of the seated pose (the chair is sized for it)."""
    return dict(zip(FIELDS, lib.pose("sit", "side")))["hx"]


def chair_group(lib: Library, tok: dict[str, Any], chair: Chair, scale: float, ground: float) -> str:
    """The chair as one SVG group, in canvas px (seat height follows the seated pose)."""
    sit = place(lib.pose("sit", "side"), "side", lib.body, 0.0, 0.0)
    seat_y = sit.hip[1] + tok["stroke"]["leg"] / 2 + tok["stroke"]["chair"] / 2
    inner = chair_svg(seat_y, 0.0, 0.0, tok, chair.sign)
    return f'<g transform="translate({chair.back_x:g} {ground:g}) scale({scale:g})">{inner}</g>'


def _seg_pose(lib: Library, seg: Seg, local: float) -> Pose:
    act = lib.action(seg.action)
    if act.kind in ("loop", "loop-mirror"):
        return sample(act, local / seg.cycle_sec)
    if act.kind == "seq":
        return sample(act, action_u(seg, local))
    return act.keys[0][1]


def action_u(seg: Seg, local: float) -> float:
    """Position in the whole action (0-1) at `local` seconds into a segment that shows only part of it."""
    return seg.u0 + (seg.u1 - seg.u0) * min(max(local / seg.dur, 0.0), 1.0)


def state_at(lib: Library, rs: Resolved, t: float) -> tuple[Pose, float, Seg]:
    """(pose, figure origin x in canvas px, segment) at time t (clamped to the timeline)."""
    t = min(max(t, 0.0), rs.total - 1e-6)
    seg = next(s for s in rs.segs if s.start <= t < s.end)
    local = t - seg.start
    pose = _seg_pose(lib, seg, local)
    if seg.index > 0 and seg.blend > 0 and local < seg.blend:
        prev = rs.segs[seg.index - 1]
        pose = blend(_seg_pose(lib, prev, prev.dur), pose, local / seg.blend,
                     lib.action(prev.action).unwrap or lib.action(seg.action).unwrap)
    x = seg.x0 + (seg.x1 - seg.x0) * progress(lib.action(seg.action).x_prof, action_u(seg, local))
    return pose, x, seg


def cam_x_at(rs: Resolved, t: float) -> float:
    """Perspective camera position (body heights along the runway) at shot time t: a straight dolly from cam_x to cam_x1."""
    wd = rs.world or {}
    return wd["cam_x"] + (wd["cam_x1"] - wd["cam_x"]) * min(max(t / rs.total, 0.0), 1.0)


def seg_scale(seg: Seg, u: float) -> float:
    """Figure scale at fraction u of a segment: perspective-correct (depth is linear in time, scale = 1/depth)."""
    if seg.s0 == seg.s1:
        return seg.s0
    return 1.0 / ((1 - u) / seg.s0 + u / seg.s1)


def frame_at(lib: Library, rs: Resolved, t: float):
    """(placed figure, origin x in world px, ground y in canvas px, scale, segment) at time t."""
    pose, x, seg = state_at(lib, rs, t)
    if seg.touch and rs.world:                         # the hand follows a point on the car (2-bone IK)
        pose = apply_touch(pose, seg.view, lib.body, seg.touch, rs.world, seg.sign)
    local = min(max(t, 0.0), rs.total - 1e-6) - seg.start
    sc = seg_scale(seg, local / seg.dur)
    if seg.grab:                                       # both hands stay on the obstacle (2-bone IK, world-fixed point)
        pose = apply_grab(pose, lib.body, seg.grab, x, sc, seg.sign, seg.elev, seg.rise, action_u(seg, local))
    gy = rs.ground
    if rs.persp:
        gy = rs.persp["horizon"] + rs.persp["cam_h"] * BODY_H * sc
        if rs.world:                                   # the model walks in her own lane, `model_lat` body heights right of the centre line
            x += (rs.world["model_lat"] - rs.world["cam_lat"]) * BODY_H * sc
    if rs.cc:                                          # rear / front camera: the platform is lower than the camera, or the camera stands on it too
        gy = rs.persp["horizon"] + (rs.cc["cam_h"] + (seg.elev if rs.cc["on_floor"] else 0.0) - seg.elev) * BODY_H * sc  # type: ignore[index]
    else:
        gy -= seg.elev * BODY_H * sc                   # the runner stands on a platform: the whole figure is drawn higher
    pl = place(pose, seg.view, lib.body, 0.0, 0.0, seg.sign, rise=seg.rise)
    if seg.hold:
        pl = replace(pl, hold=seg.hold)
    return pl, x, gy, sc, seg
