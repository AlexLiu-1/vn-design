"""The greybox (blockout / white-model) style: a figure built from rigid boxes, like the placeholder mannequins of a game prototype.

Seen in the reference stills: a cube head with a black visor slit on the face, a box torso, arms and legs that are single straight boxes
(no round caps, no hands or feet), one flat colour per figure with a darker shade on the side faces, on a plain grey room with dark grey
blocks. No outlines, no gradients.

How it is drawn in 2D: the same joints as every other style. Each part is a rectangle laid along its bone (the lit front face), plus an
oblique extrusion toward the upper right (the darker side face, and for the head and torso a lighter top face), which is what gives the
flat bones their volume. The extrusion points the same way for every part and every facing, as a fixed light and camera do in a 3D
scene. Seen from the front or the back the arms and legs are moved a little outward so that the boxes do not overlap the torso.
Parameters: `tok["greybox"]`, colours: `tok["colors"]` (`body`, `body_side`, `body_top`, `body_far`, `body_far_side`, `visor`).
"""
from __future__ import annotations

import math
from collections.abc import Mapping, Sequence
from typing import Any

from .rig import FRONTAL, Body, Placed, Pt, _f

Poly = Sequence[Pt]


def _hull(pts: list[Pt]) -> list[Pt]:
    """Convex hull (monotone chain)."""
    p = sorted(set(pts))
    if len(p) < 3:
        return p

    def cross(o: Pt, a: Pt, b: Pt) -> float:
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lo: list[Pt] = []
    for q in p:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], q) <= 0:
            lo.pop()
        lo.append(q)
    up: list[Pt] = []
    for q in reversed(p):
        while len(up) >= 2 and cross(up[-2], up[-1], q) <= 0:
            up.pop()
        up.append(q)
    return lo[:-1] + up[:-1]


def _poly(pts: Poly, color: str) -> str:
    return f'<path d="M{"L".join(f"{_f(x)} {_f(y)}" for x, y in pts)}Z" fill="{color}"/>'


def _shift(pts: Poly, d: Pt) -> list[Pt]:
    return [(x + d[0], y + d[1]) for x, y in pts]


def _extrusion(width: float, gb: Mapping[str, Any]) -> Pt:
    """The oblique offset of the back face of a part of this width (screen px): up and to the right, in proportion to its width."""
    k = min(max(float(gb["depth_k"]) * width, float(gb["depth_min"])), float(gb["depth_max"]))
    return (k, -float(gb["depth_up"]) * k)


def prism(quad: Poly, width: float, front: str, side: str, top: str | None, gb: Mapping[str, Any]) -> str:
    """One box: the dark silhouette of the extruded shape, the lighter top face, then the lit front face."""
    d = _extrusion(width, gb)
    out = _poly(_hull(list(quad) + _shift(quad, d)), side)
    if top:
        i = min(range(4), key=lambda k: quad[k][1] + quad[(k + 1) % 4][1])       # the edge whose midpoint is highest
        a, b = quad[i], quad[(i + 1) % 4]
        out += _poly([a, b, (b[0] + d[0], b[1] + d[1]), (a[0] + d[0], a[1] + d[1])], top)
    return out + _poly(quad, front)


def segment_quad(p0: Pt, p1: Pt, w: float, e0: float = 0.0, e1: float = 0.0) -> list[Pt]:
    """The front face of a box laid along the bone p0 -> p1: `w` wide, lengthened by e0 behind p0 and e1 beyond p1 (so joints overlap)."""
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    n = math.hypot(dx, dy) or 1.0
    ux, uy = dx / n, dy / n
    nx, ny = -uy * w / 2, ux * w / 2
    a = (p0[0] - ux * e0, p0[1] - uy * e0)
    b = (p1[0] + ux * e1, p1[1] + uy * e1)
    return [(a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny), (b[0] - nx, b[1] - ny), (a[0] - nx, a[1] - ny)]


def _head(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    """A cube with a black visor slit on the face: across the front when seen head-on, a short slit at the facing edge from the side, none from behind."""
    gb, c = tok["greybox"], tok["colors"]
    s = 2.0 * body.head_r * float(gb["head_k"])
    cx, cy = pl.head
    a = math.radians(pl.head_angle)
    if pl.view in FRONTAL:
        th = a * 0.5                                       # a head-on head tilts only a little
    else:
        th = math.atan2(math.sin(a), pl.sign * math.cos(a))
    ex, ey = (math.cos(th), math.sin(th)), (-math.sin(th), math.cos(th))

    def pt(u: float, v: float) -> Pt:
        return (cx + ex[0] * u * s + ey[0] * v * s, cy + ex[1] * u * s + ey[1] * v * s)

    quad = [pt(-0.5, -0.5), pt(0.5, -0.5), pt(0.5, 0.5), pt(-0.5, 0.5)]
    out = prism(quad, s, c["body"], c["body_side"], c["body_top"], gb)
    vz = gb["visor"]
    if pl.view == "front":
        u0, u1, v0, v1 = -vz["front_w"] / 2, vz["front_w"] / 2, vz["y"] - vz["h"] / 2, vz["y"] + vz["h"] / 2
        out += _poly([pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)], c["visor"])
    elif pl.view == "side":
        u1 = 0.5 + 0.02                                    # the slit wraps round the front edge: from the side a short bar at the facing edge
        u0 = u1 - vz["side_w"]
        v0, v1 = vz["y"] - vz["h"] / 2, vz["y"] + vz["h"] / 2
        out += _poly([pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)], c["visor"])
    return out


def greybox_figure(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    gb, c, st = tok["greybox"], tok["colors"], tok["stroke"]
    front = pl.view in FRONTAL
    sh_a, sh_l = (float(gb["arm_shift"]), float(gb["leg_shift"])) if front else (0.0, 0.0)

    def mv(p: Pt, dx: float) -> Pt:
        return (p[0] + dx, p[1])

    def arm_pts(i: int) -> tuple[Pt, Pt, Pt]:
        dx = (-sh_a if i == 0 else sh_a)                    # front / back: the image-left arm (0) moves left, the right arm moves right
        s, e, w = pl.arms[i]
        return mv(s, dx), mv(e, dx), mv(w, dx)

    def arm(i: int, far: bool, part: str = "all") -> str:
        s, e, w = arm_pts(i)
        f, sd = (c["body_far"], c["body_far_side"]) if far else (c["body"], c["body_side"])
        aw = float(st["arm"])
        up = prism(segment_quad(s, e, aw, 6, 14), aw, f, sd, None, gb)
        fore = prism(segment_quad(e, w, aw, 0, 6), aw, f, sd, None, gb)
        return {"up": up, "fore": fore}.get(part, up + fore)

    def leg(i: int) -> str:
        h, k, a, _, _ = pl.legs[i]
        dx = -sh_l if i == 0 else sh_l                     # (sh_l is 0 unless seen head-on / from behind)
        far = (i == 1) and not front
        f, sd = (c["body_far"], c["body_far_side"]) if far else (c["body"], c["body_side"])
        lw = float(st["leg"])
        foot = float(gb["foot_drop"])                       # the leg box ends on the floor, not at the ankle joint
        thigh = prism(segment_quad(mv(h, dx), mv(k, dx), lw, 4, 12), lw, f, sd, None, gb)
        shin = prism(segment_quad(mv(k, dx), mv(a, dx), lw * 0.94, 0, foot), lw * 0.94, f, sd, None, gb)
        return thigh + shin

    tw = float(st["torso"]) if front else float(gb["torso_side_w"])
    torso = prism(segment_quad(pl.hip, pl.neck_base, tw, 10, 6), tw, c["body"], c["body_side"], c["body_top"], gb)
    head = _head(pl, body, tok)
    if pl.view == "back":                                  # the forearms point forward: the torso hides them
        parts = [arm(0, False, "fore"), arm(1, False, "fore"), leg(0), leg(1), torso, arm(0, False, "up"), arm(1, False, "up"), head]
    elif front:
        parts = [leg(0), leg(1), torso, arm(0, False), arm(1, False), head]
    else:
        parts = [arm(1, True), leg(1), torso, leg(0), head, arm(0, False)]
    return "".join(parts)


def ground_band(x0: float, x1: float, y: float, depth: float, tok: Mapping[str, Any], step: float) -> str:
    """The floor of a greybox scene: a dark slab under the ground line with light tile lines across it."""
    c = tok["colors"]
    out = f'<rect x="{_f(x0)}" y="{_f(y)}" width="{_f(x1 - x0)}" height="{_f(depth)}" fill="{c.get("course_floor", c["floor"])}"/>'
    k0 = math.floor(x0 / step)
    d = "".join(f"M{_f(k * step)} {_f(y)}L{_f(k * step)} {_f(y + depth)}" for k in range(k0, math.ceil(x1 / step) + 1))
    return out + f'<path d="{d}" stroke="{tok["greybox"]["grid"]}" stroke-width="{_f(float(tok["greybox"]["grid_w"]))}" fill="none"/>'


def extent_pts(pl: Placed, body: Body, tok: Mapping[str, Any]) -> list[tuple[float, float, float]]:
    """Extra (x, y, radius) circles for `bounds`: the cube head is bigger than the head circle."""
    s = 2.0 * body.head_r * float(tok["greybox"]["head_k"])
    return [(pl.head[0], pl.head[1], s * 0.75)]


# --- characters ----------------------------------------------------------------------------------------------------------------

def _mix(a: str, b: str, k: float) -> str:
    x, y = a.lstrip("#"), b.lstrip("#")
    return "#" + "".join(f"{round(int(x[i:i + 2], 16) * (1 - k) + int(y[i:i + 2], 16) * k):02X}" for i in (0, 2, 4))


def shades(base: str) -> dict[str, str]:
    """The five shades of a figure from its lit colour: a darker side face, a lighter top face, and the far-side limb (side view) in both."""
    black, white = "#000000", "#FFFFFF"
    return {"body": base.upper(), "body_side": _mix(base, black, 0.24), "body_top": _mix(base, white, 0.28),
            "body_far": _mix(base, black, 0.12), "body_far_side": _mix(base, black, 0.33)}


def greybox_tokens(t: dict[str, Any], spec: Mapping[str, Any], k: float = 1.0) -> dict[str, Any]:
    """The tokens of one character in the greybox style (`t` is already thickness-scaled by the caller): its own colour (the "greybox" block's
    `color`, else the character's top colour, else the style's pink) and the box widths that follow its build."""
    gb = t["greybox"]
    own = spec.get("greybox", {})
    base = own.get("color") or spec.get("colors", {}).get("top")
    if base:
        t["colors"].update(shades(base))
    for key in ("torso_side_w", "arm_shift", "leg_shift"):
        gb[key] = float(gb[key]) * k
    if "pillar" in t:
        t["pillar"]["w"] = float(t["pillar"]["w"]) * k
    return t


def greybox_desc(spec: Mapping[str, Any]) -> str:
    """The look of a character in the greybox style, for the video prompt."""
    own = spec.get("greybox", {})
    kid = float(spec.get("body", {}).get("height", 1.0)) < 0.7
    name = own.get("name", "pink")
    return (f"a {name} greybox mannequin (the blockout placeholder of a game prototype): a cube head with a black visor slit across the face, a box torso, arms and legs that "
            "are straight rectangular boxes (no hands or feet), one flat colour with a darker shade on the side faces, no outlines" + (", short with a large head" if kid else ""))


# --- the pillar: the greybox taken to the extreme ---------------------------------------------------------------------------------
#
# ONE box from the feet to the top of the head, with a black visor slit near the top that says which way it faces. It keeps what a
# person's whole body does and drops what the limbs do. LIMITS_EN is printed in script.md and the build warns when an
# action that is mostly told by its limbs is used, because a video model given only a moving pillar cannot learn a vault from it.

POSITIONAL_ACTIONS = frozenset({"stand", "stand_front", "stand_back", "walk", "walk_front", "walk_back", "run", "run_front", "run_back",
                                "catwalk", "catwalk_front", "catwalk_back", "turn", "jump", "runway_pose", "runway_pose_front"})

LIMITS_EN = ("WARNING - the pillar style can show only: position, route, speed and rhythm of movement, facing, how high the body is off the floor "
             "(it also gets shorter in a crouch or a sit), and the camera and the space. It CANNOT show arm and leg movement: the pose information of running, "
             "jumping, climbing, rolling and vaulting is gone, only a pillar moves. Use it only for blocking (where, which way, when, from which camera); "
             "to make a video model learn the movement itself, use flat, skeleton, outline, tube or greybox.")


def pillar_axis(pl: Placed, body: Body, tok: Mapping[str, Any]) -> tuple[Pt, Pt]:
    """(bottom, top) of the pillar: the middle of the feet at the floor, and the top of the head. A crouch makes it shorter, a jump lifts it, a lean tilts it."""
    gb = tok["greybox"]
    feet = [lg[2] for lg in pl.legs]
    bottom = (sum(p[0] for p in feet) / len(feet), max(p[1] for p in feet) + float(gb["foot_drop"]))
    half = body.head_r * float(gb["head_k"])
    dx, dy = pl.head[0] - bottom[0], pl.head[1] - bottom[1]
    n = math.hypot(dx, dy) or 1.0
    return bottom, (pl.head[0] + dx / n * half, pl.head[1] + dy / n * half)


def pillar_between(b: Pt, t: Pt, view: str, sign: float, tok: Mapping[str, Any]) -> str:
    """The pillar standing from the point `b` (bottom middle) to the point `t` (top middle), as seen from `view` by a figure that faces `sign`."""
    gb, c, pb = tok["greybox"], tok["colors"], tok["pillar"]
    w = float(pb["w"])
    quad = segment_quad(b, t, w)
    out = prism(quad, w, c["body"], c["body_side"], c["body_top"], gb)
    ax, ay = t[0] - b[0], t[1] - b[1]
    length = math.hypot(ax, ay) or 1.0
    ux, uy = ax / length, ay / length
    nx, ny = -uy, ux
    if view == "side" and nx * sign < 0:
        nx, ny = -nx, -ny                                   # the facing side
    vz = pb["visor"]

    def pt(frac: float, across: float) -> Pt:
        return (b[0] + ux * length * frac + nx * across, b[1] + uy * length * frac + ny * across)

    f1, f0 = 1.0 - float(vz["top"]), 1.0 - float(vz["top"]) - float(vz["h"])
    if view == "front":
        half = float(vz["w"]) * w / 2
        out += _poly([pt(f0, -half), pt(f1, -half), pt(f1, half), pt(f0, half)], c["visor"])
    elif view == "side":
        e = w / 2 + 1.0
        out += _poly([pt(f0, e - float(vz["side_w"]) * w), pt(f1, e - float(vz["side_w"]) * w), pt(f1, e), pt(f0, e)], c["visor"])
    return out


def pillar_figure(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    b, t = pillar_axis(pl, body, tok)
    return pillar_between(b, t, pl.view, pl.sign, tok)


def pillar_bounds(pl: Placed, body: Body, tok: Mapping[str, Any]) -> tuple[float, float, float, float]:
    """Tight box of the pillar with its extruded faces (and the prop in the hand, which a pillar does not draw, is left out)."""
    gb, pb = tok["greybox"], tok["pillar"]
    b, t = pillar_axis(pl, body, tok)
    w = float(pb["w"])
    quad = segment_quad(b, t, w)
    d = _extrusion(w, gb)
    pts = quad + _shift(quad, d)
    m = 2.0
    return (min(p[0] for p in pts) - m, min(p[1] for p in pts) - m, max(p[0] for p in pts) + m, max(p[1] for p in pts) + m)


def pillar_desc(spec: Mapping[str, Any]) -> str:
    own = spec.get("greybox", {})
    return (f"a single {own.get('name', 'pink')} box pillar (the simplest greybox placeholder): the whole person is one rectangular column from the feet to the top "
            "of the head, with a black visor slit near the top that shows which way it faces, no arms, legs or head, one flat colour with a darker side face, no outlines; "
            "only position, facing, movement and height can be read")
