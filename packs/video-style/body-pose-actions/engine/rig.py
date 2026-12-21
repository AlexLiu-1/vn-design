"""Joint-angle rig -> minimal flat SVG figure (side view or front view).

A pose is 14 numbers (angles in degrees, offsets in px). The figure is built with forward kinematics and drawn
as round-capped lines plus a few circles (about a dozen elements). The lowest foot is put on the ground line
automatically, so poses never need a hip height.

Angle conventions (all absolute, i.e. measured against the world, not against the parent bone):
  torso, head : from straight up,   + = leaning toward the facing direction (side) / image-right (front)
  arms, legs  : from straight down, + = swinging toward the facing direction (side) / image-right (front)
  foot        : from horizontal-forward, + = toes up (side view only)
  len_p/len_q : leg length factor 0.5-1.0 (foreshortening when a leg steps toward / away from the camera)
  len_ap0.. : arm segment length factors (upper arm, forearm of limb p / q), 0.3-1.0: the elbow or the hand comes toward the camera
              (front view: a cup at the lips). Written in a pose as the 3rd and 4th number of `arm_x`: [upper, fore, k_upper, k_fore].
Views: "side", "front" (facing the camera), "back" (same geometry as front, back of the head).
"""
from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Mapping, Sequence

ROOT = Path(__file__).resolve().parent.parent
BODY_H = 480.0             # standing height in rig px at scale 1 (one "body height")

# order of the 16 numbers in a Pose
FIELDS: tuple[str, ...] = (
    "torso", "head", "hx", "air",
    "arm_p0", "arm_p1", "arm_q0", "arm_q1",
    "leg_p0", "leg_p1", "leg_p2", "leg_q0", "leg_q1", "leg_q2",
    "len_p", "len_q", "air_r",
    "len_ap0", "len_ap1", "len_aq0", "len_aq1",
)
Pose = tuple[float, ...]

# the two limbs of each pair, per view: p is drawn in front, q behind (side) / image-left, image-right (front)
LIMB_NAMES: dict[str, tuple[str, str]] = {"side": ("n", "f"), "front": ("l", "r"), "back": ("l", "r")}
FRONTAL = ("front", "back")


@dataclass(frozen=True)
class Body:
    head_r: float
    neck: float
    torso: float
    uparm: float
    forearm: float
    thigh: float
    shin: float
    foot: float
    shoulder_drop: float
    front_shoulder_half: float
    front_hip_half: float

    @staticmethod
    def load(path: Path | None = None) -> "Body":
        data = json.loads((path or ROOT / "reusable/rig.json").read_text(encoding="utf-8"))
        return Body(**{k: float(v) for k, v in data.items() if k != "note"})


STYLES = ("flat", "skeleton", "outline", "tube", "greybox", "pillar")
GREY_STYLES = ("greybox", "pillar")        # the grey-room family: the pillar is the greybox taken to the extreme (one box, no limbs)
BAND_STYLES = ("flat", "skeleton", *GREY_STYLES)      # styles whose side-view course shots show a floor band under the ground line


def load_tokens(path: Path | None = None, style: str = "flat") -> dict[str, Any]:
    """Design tokens. "skeleton" swaps the palette for the pose-reference look (black, white bones, dim props); "outline" for the
    cross-section illustration look (white page, black ink outline on every shape, flat light fills); "tube" for the night look (dark
    page, plain grey round tubes with dot eyes, see engine/tube.py); "greybox" for the game-prototype blockout look (rigid boxes, a cube head with a
    visor slit, a grey room, see engine/greybox.py); "pillar" for the same grey room with a single box instead of a body (position, route and
    facing only: no limbs at all, see greybox.pillar_figure)."""
    if style not in STYLES:
        raise ValueError(f"unknown style {style!r}; choose from {STYLES}")
    tok = json.loads((path or ROOT / "engine/tokens.json").read_text(encoding="utf-8"))
    tok["render_style"] = style
    parent = (tok.get(style) or {}).get("inherits")                   # a style that builds on another (pillar on greybox)
    chain = ([parent] if parent else []) + [style]
    for own in ("tube", "greybox", "pillar"):                       # the parameters of a style belong to that style (and the style it builds on)
        if own not in chain:
            tok.pop(own, None)
    if style != "flat":
        for name in chain:
            over = tok[name]
            tok["colors"] = {**tok["colors"], **over["colors"]}
            tok["stroke"] = {**tok["stroke"], **over.get("stroke", {})}
            for extra in ("ink", "shape", "tube", "greybox"):       # drawing-only parameters of the outline, tube and greybox styles
                if extra in over:
                    tok[extra] = over[extra]
    return tok


_FILL_ONLY = re.compile(r'<(path|rect|circle|ellipse)\b((?:(?!stroke=)[^>])*?\bfill="#[0-9A-Fa-f]{6}"(?:(?!stroke=)[^>])*?)(/?)>')


def inkify(svg: str, tok: Mapping[str, Any], width: float | None = None) -> str:
    """The outline style: give every filled shape that has no stroke of its own a black ink outline (round joins). `width` is in the
    coordinate system of `svg` (default: the ink width in rig px, for things drawn at figure scale). Other styles: returned as is."""
    ink = tok.get("ink")
    if tok.get("render_style") != "outline" or not ink:
        return svg
    w = _f(width if width is not None else ink["rig"])
    return _FILL_ONLY.sub(lambda m: f'<{m.group(1)}{m.group(2)} stroke="{ink["color"]}" stroke-width="{w}" stroke-linejoin="round"{m.group(3)}>', svg)


def resolve_pose(spec: Mapping[str, Any], view: str, library: Mapping[str, Mapping[str, Any]] | None = None) -> Pose:
    """Pose JSON -> tuple. `base` names another pose to start from; unspecified fields keep the base value."""
    a, b = LIMB_NAMES[view]
    default = tuple(1.0 if f.startswith("len_") else 0.0 for f in FIELDS)
    base = resolve_pose(library[spec["base"]], view, library) if "base" in spec and library else default
    v = dict(zip(FIELDS, base))
    for key in ("torso", "head", "hx", "air", "air_r", "len_p", "len_q"):
        if key in spec:
            v[key] = float(spec[key])
    for tag, name in (("p", a), ("q", b)):
        if f"len_{name}" in spec:
            v[f"len_{tag}"] = float(spec[f"len_{name}"])
    for kind, n_fields in (("arm", 2), ("leg", 3)):
        for tag, name in (("p", a), ("q", b)):
            val = spec.get(f"{kind}_{name}")
            if val is not None:
                for i in range(n_fields):
                    v[f"{kind}_{tag}{i}"] = float(val[i])
                if kind == "arm" and len(val) == 4:          # optional foreshortening of the upper arm and the forearm
                    v[f"len_a{tag}0"], v[f"len_a{tag}1"] = float(val[2]), float(val[3])
    return tuple(v[f] for f in FIELDS)


def mirror_pose(p: Pose, reflect: bool = False) -> Pose:
    """Swap the two arms and legs (second half of a walk or run cycle). With `reflect` (front/back view) the
    figure is also mirrored left-right: every angle and the hip shift change sign."""
    v = dict(zip(FIELDS, p))
    out = dict(v)
    for kind, n in (("arm", 2), ("leg", 3)):
        for i in range(n):
            out[f"{kind}_p{i}"], out[f"{kind}_q{i}"] = v[f"{kind}_q{i}"], v[f"{kind}_p{i}"]
    out["len_p"], out["len_q"] = v["len_q"], v["len_p"]
    for i in (0, 1):
        out[f"len_ap{i}"], out[f"len_aq{i}"] = v[f"len_aq{i}"], v[f"len_ap{i}"]
    if reflect:
        for f in FIELDS:
            if f.startswith(("arm_", "leg_")) or f in ("torso", "head", "hx"):
                out[f] = -out[f]
    return tuple(out[f] for f in FIELDS)


def _down(angle: float, length: float) -> tuple[float, float]:
    r = math.radians(angle)
    return math.sin(r) * length, math.cos(r) * length


def _up(angle: float, length: float) -> tuple[float, float]:
    r = math.radians(angle)
    return math.sin(r) * length, -math.cos(r) * length


def _foot(angle: float, length: float) -> tuple[float, float]:
    r = math.radians(angle)
    return math.cos(r) * length, -math.sin(r) * length


Pt = tuple[float, float]


@dataclass(frozen=True)
class Placed:
    """A pose placed on the canvas: joint positions in canvas px (y down)."""
    view: str
    sign: float                      # +1 faces right, -1 faces left (mirror)
    ox: float                        # canvas x of the figure origin (hip x before hx)
    ground: float
    hip: Pt
    neck_base: Pt
    head: Pt
    head_angle: float
    arms: tuple[tuple[Pt, Pt, Pt], tuple[Pt, Pt, Pt]]            # per limb (shoulder, elbow, wrist)
    legs: tuple[tuple[Pt, Pt, Pt, Pt, Pt], tuple[Pt, Pt, Pt, Pt, Pt]]  # per limb (hip, knee, ankle, toe, toe)
    hold: str | None = None          # a prop held in the near hand (see engine/props.py), set by the timeline, never by `place`


def hold_arm(hold: str | None, view: str) -> int:
    """Index into Placed.arms of the hand that carries a prop: the near hand in side view; in front view the cup is in the image-left hand
    (the figure's right hand), the phone in the image-right hand."""
    return 1 if (hold == "phone" and view in FRONTAL) else 0


def lift_px(v: Mapping[str, float], rise: float) -> float:
    """Height of the figure above its floor: `air` px plus `air_r` times the segment's `rise` (body heights). Never below the floor."""
    return max(0.0, v["air"] + v["air_r"] * rise * BODY_H)


def place(pose: Pose, view: str, body: Body, ox: float, ground: float, sign: float = 1.0,
          foot_clear: float = 13.0, rise: float = 0.0) -> Placed:
    v = dict(zip(FIELDS, pose))
    front = view in FRONTAL
    sx = body.front_shoulder_half if front else 0.0
    hx_off = body.front_hip_half if front else 0.0
    neck = _up(v["torso"], body.torso)
    shoulder_y = _up(v["torso"], body.torso - body.shoulder_drop)
    head = (neck[0] + _up(v["head"], body.neck)[0], neck[1] + _up(v["head"], body.neck)[1])

    def arm(tag: str, side: float) -> tuple[Pt, Pt, Pt]:
        s = (shoulder_y[0] + side * sx, shoulder_y[1])
        du = _down(v[f"arm_{tag}0"], body.uparm * v[f"len_a{tag}0"])
        df = _down(v[f"arm_{tag}1"], body.forearm * v[f"len_a{tag}1"])
        e = (s[0] + du[0], s[1] + du[1])
        return s, e, (e[0] + df[0], e[1] + df[1])

    def leg(tag: str, side: float) -> tuple[Pt, Pt, Pt, Pt, Pt]:
        h = (side * hx_off, 0.0)
        k = v[f"len_{tag}"]
        dt = _down(v[f"leg_{tag}0"], body.thigh * k)
        ds = _down(v[f"leg_{tag}1"], body.shin * k)
        kn = (h[0] + dt[0], h[1] + dt[1])
        a = (kn[0] + ds[0], kn[1] + ds[1])
        ft = _foot(v[f"leg_{tag}2"], body.foot) if not front else (0.0, 0.0)
        t = (a[0] + ft[0], a[1] + ft[1])
        return h, kn, a, t, t

    sides = (-1.0, 1.0) if front else (0.0, 0.0)
    arms = (arm("p", sides[0]), arm("q", sides[1]))
    legs = (leg("p", sides[0]), leg("q", sides[1]))
    lowest = max(max(lg[2][1], lg[3][1]) for lg in legs)
    clear = foot_clear if not front else 17.0
    hip = (ox + sign * v["hx"], ground - lift_px(v, rise) - clear - lowest)

    def mv(p: Pt) -> Pt:
        return (hip[0] + sign * p[0], hip[1] + p[1])

    return Placed(
        view=view, sign=sign, ox=ox, ground=ground, hip=hip, neck_base=mv(neck), head=mv(head),
        head_angle=v["head"],
        arms=tuple(tuple(mv(p) for p in a) for a in arms),   # type: ignore[arg-type]
        legs=tuple(tuple(mv(p) for p in lg) for lg in legs),  # type: ignore[arg-type]
    )


def bounds(pl: Placed, body: Body, tok: Mapping[str, Any]) -> tuple[float, float, float, float]:
    """Tight box (x0, y0, x1, y1) of the drawn figure, stroke widths included."""
    st = tok["stroke"]
    if tok.get("render_style") == "pillar":                        # the single box (and the prop, if any) is all there is
        from .greybox import pillar_bounds
        return pillar_bounds(pl, body, tok)
    pts: list[tuple[float, float, float]] = [(pl.hip[0], pl.hip[1], st["torso"] / 2),
                                            (pl.neck_base[0], pl.neck_base[1], st["torso"] / 2),
                                            (pl.head[0], pl.head[1], body.head_r + 8)]
    for arm in pl.arms:
        pts += [(p[0], p[1], st["arm"] / 2) for p in arm]
    for leg in pl.legs:
        pts += [(p[0], p[1], st["leg"] / 2) for p in leg[:3]]
        pts.append((leg[3][0], leg[3][1], st["foot"] / 2))
    if pl.hold:                                                    # the prop sticks out around the hand
        w = pl.arms[hold_arm(pl.hold, pl.view)][2]
        pts.append((w[0], w[1], 60.0))
    if tok.get("look") or tok.get("render_style") == "tube":       # hair, skirts, hats and backpacks that stick out of the head / hip circles
        from .look import extent_pts
        pts += extent_pts(pl, body, tok)
    if tok.get("render_style") == "greybox":                        # the cube head is bigger than the head circle
        from .greybox import extent_pts as grey_extent
        pts += grey_extent(pl, body, tok)
    m = 0.0
    if tok.get("render_style") == "outline":                       # the ink outline and the part shapes (thicker thigh, sleeve, fist) stick out
        m = tok["ink"]["rig"] + tok["shape"]["extra"]
    elif tok.get("render_style") == "tube":                        # the thin ink ring round every part, and the slab's rounded corners
        m = tok["tube"]["ink"]["width"] + 2.0
    elif tok.get("render_style") == "greybox":                     # the extruded side faces and the outward shift of the limbs seen head-on
        m = float(tok["greybox"]["margin"])
    return (min(x - r for x, _, r in pts) - m, min(y - r for _, y, r in pts) - m,
            max(x + r for x, _, r in pts) + m, max(y + r for _, y, r in pts) + m)


def _f(x: float) -> str:
    s = f"{x:.1f}"
    return s[:-2] if s.endswith(".0") else s


def _path(pts: Sequence[Pt]) -> str:
    return "M" + "L".join(f"{_f(x)} {_f(y)}" for x, y in pts)


def figure_svg(pl: Placed, body: Body, tok: Mapping[str, Any], joints: bool = False) -> str:
    """The figure as SVG elements (no <svg> wrapper), plus the prop in its hand if it holds one."""
    out = _figure_body(pl, body, tok, joints)
    if pl.hold and tok.get("render_style") != "pillar":              # a pillar has no hands to hold anything
        from .props import hold_svg                       # props imports this module
        out += hold_svg(pl, tok)
    return out


def _skirt_flat(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    if not tok.get("look", {}).get("skirt"):
        return ""
    from .look import skirt_path
    return f'<path d="{skirt_path(pl, body, tok)}" fill="{tok["colors"]["skirt"]}" stroke="none"/>'


def _figure_body(pl: Placed, body: Body, tok: Mapping[str, Any], joints: bool = False) -> str:
    """The figure as SVG elements (no <svg> wrapper). About a dozen elements (a bit more as a skeleton)."""
    if tok.get("render_style") == "skeleton":
        return _skeleton(pl, body, tok)
    if tok.get("render_style") == "outline":
        return _outlined(pl, body, tok)
    if tok.get("render_style") == "tube":
        from .tube import tube_figure
        return tube_figure(pl, body, tok)
    if tok.get("render_style") == "greybox":
        from .greybox import greybox_figure
        return greybox_figure(pl, body, tok)
    if tok.get("render_style") == "pillar":
        from .greybox import pillar_figure
        return pillar_figure(pl, body, tok)
    c, st = tok["colors"], tok["stroke"]
    front = pl.view in FRONTAL
    out: list[str] = []

    def line(pts: Sequence[Pt], color: str, w: float) -> str:
        return f'<path d="{_path(pts)}" stroke="{color}" stroke-width="{_f(w)}"/>'

    def limb_arm(i: int, far: bool) -> str:
        s, e, w = pl.arms[i]
        return line([s, e, w], c["skin_far"] if far else c["skin"], st["arm"])

    def limb_leg(i: int, far: bool) -> list[str]:
        _, k, a, t, _ = pl.legs[i]
        h = pl.legs[i][0]
        cover = float(tok.get("look", {}).get("pants_len", 1.0))
        pc = c["pants_far"] if far else c["pants"]
        if cover >= 1.0:
            res = [line([h, k, a], pc, st["leg"])]
        else:                                                  # shorts / a skirt: a bare leg with the trousers over its upper part
            from .look import BARE_LEG, cut_polyline
            res = [line([h, k, a], c["skin_far"] if far else c["skin"], st["leg"] * BARE_LEG)]
            if cover > 0:
                res.append(line(cut_polyline([h, k, a], cover), pc, st["leg"]))
        if not front:
            res.append(line([a, t], c["shoe_far"] if far else c["shoe"], st["foot"]))
        return res

    skirt = _skirt_flat(pl, body, tok)
    out.append('<g fill="none" stroke-linecap="round" stroke-linejoin="round">')
    if pl.view == "back":                      # seen from behind the forearms point forward: the torso hides them, only the upper arms show over it
        out += [line([pl.arms[i][1], pl.arms[i][2]], c["skin"], st["arm"]) for i in (0, 1)]
        out += limb_leg(0, False) + limb_leg(1, False)
        out.append(skirt)
        out.append(line([pl.hip, pl.neck_base], c["top"], st["torso"]))
        out.append(line([pl.neck_base, pl.head], c["skin"], st["neck"]))
        out += [line([pl.arms[i][0], pl.arms[i][1]], c["skin"], st["arm"]) for i in (0, 1)]
    elif front:
        out += limb_leg(0, False) + limb_leg(1, False)
        out.append(skirt)
        out.append(line([pl.hip, pl.neck_base], c["top"], st["torso"]))
        out.append(line([pl.neck_base, pl.head], c["skin"], st["neck"]))
        out += [limb_arm(0, False), limb_arm(1, False)]
    else:
        out.append(limb_arm(1, True))
        out += limb_leg(1, True)
        out.append(line([pl.hip, pl.neck_base], c["top"], st["torso"]))
        out.append(line([pl.neck_base, pl.head], c["skin"], st["neck"]))
        out += limb_leg(0, False)
        out.append(skirt)
    out.append("</g>")
    out.append(_head(pl, body, tok))
    if joints:
        pts = [pl.hip] + [p for arm in pl.arms for p in arm] + [p for lg in pl.legs for p in lg[:3]]
        out.append("".join(f'<circle cx="{_f(x)}" cy="{_f(y)}" r="6" fill="{c["joint"]}"/>' for x, y in pts))
    if not front:  # the near arm sits above the head (reaching up beside the face)
        out.append(f'<g fill="none" stroke-linecap="round" stroke-linejoin="round">{limb_arm(0, False)}</g>')
    return "".join(out)


def _lerp(a: Pt, b: Pt, k: float) -> Pt:
    return (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)


def _quad(p0: Pt, p1: Pt, w0: float, w1: float) -> str:
    """A tapered bar from p0 (width w0) to p1 (width w1) with flat ends, as a closed path."""
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    n = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / n, dx / n
    pts = [(p0[0] + nx * w0 / 2, p0[1] + ny * w0 / 2), (p1[0] + nx * w1 / 2, p1[1] + ny * w1 / 2),
           (p1[0] - nx * w1 / 2, p1[1] - ny * w1 / 2), (p0[0] - nx * w0 / 2, p0[1] - ny * w0 / 2)]
    return _path(pts) + "Z"


def _disc(p: Pt, r: float) -> str:
    """A circle as a closed path (so a limb is a handful of paths that can share one ink pass)."""
    x, y = p
    return f"M{_f(x - r)} {_f(y)}a{_f(r)} {_f(r)} 0 1 0 {_f(2 * r)} 0a{_f(r)} {_f(r)} 0 1 0 {_f(-2 * r)} 0Z"


def _oval(rx: float, ry: float, c: Pt = (0.0, 0.0)) -> str:
    """An ellipse as a closed path, centred on c."""
    x, y = c
    return f"M{_f(x - rx)} {_f(y)}a{_f(rx)} {_f(ry)} 0 1 0 {_f(2 * rx)} 0a{_f(rx)} {_f(ry)} 0 1 0 {_f(-2 * rx)} 0Z"


def _outlined(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    """The cross-section illustration look. The same joints as the flat figure, drawn like the reference character: a T-shirt that is
    narrower at the chest than at the hem; short sleeves with a flat cuff; arms that taper from shoulder to wrist and end in a mitten hand
    with a thumb; trousers that taper hip to ankle and end in a flat hem that sits over a low white sneaker. Every part is a black ink
    shape (grown by the ink width) with the coloured shape on top, so a part that overlaps another is cut off by a thin black line (arm
    over shirt, near leg over far leg, hem over shoe). A part made of several pieces paints all its ink first and all its colour after,
    so no seam shows inside it. The neck goes before the torso, which covers its end."""
    c, st, ink, sh = tok["colors"], tok["stroke"], tok["ink"], tok["shape"]
    front = pl.view in FRONTAL
    o = 2.0 * ink["rig"]
    ic = ink["color"]

    def solid(d: str, color: str) -> str:
        """One part: an ink shape grown by half `o` on every side, then the colour shape."""
        return (f'<path d="{d}" fill="{ic}" stroke="{ic}" stroke-width="{_f(o)}" stroke-linejoin="round"/>'
                f'<path d="{d}" fill="{color}" stroke="none"/>')

    def stroke(pts: Sequence[Pt], color: str, w: float) -> str:
        """A round-capped line part (neck, torso): ink line wider by `o`, then the colour line."""
        d = _path(pts)
        return (f'<path d="{d}" fill="none" stroke="{ic}" stroke-width="{_f(w + o)}" stroke-linecap="round" stroke-linejoin="round"/>'
                f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{_f(w)}" stroke-linecap="round" stroke-linejoin="round"/>')

    def arm(i: int, far: bool, part: str = "all") -> str:
        """`part` "fore" = forearm, hand and thumb, "up" = upper arm, elbow and sleeve (seen from behind the forearm is drawn under the torso)."""
        s_, e_, w_ = pl.arms[i]
        ws, we, ew, ww = sh["arm"]
        skin = c["skin_far"] if far else c["skin"]
        d = _quad(s_, e_, ws, we) + _quad(e_, w_, ew, ww) + _disc(e_, we / 2)           # upper arm, forearm, a round elbow
        ux, uy = w_[0] - e_[0], w_[1] - e_[1]
        n = math.hypot(ux, uy) or 1.0
        ux, uy = ux / n, uy / n
        nx, ny = -uy, ux
        tx, ty = (pl.hip[0] - w_[0], -0.3) if pl.view in FRONTAL else (pl.sign, -0.5)
        if nx * tx + ny * ty < 0:
            nx, ny = -nx, -ny                                  # the thumb side: toward the body (head-on) or toward where it faces
        hl, hw = sh["hand"]
        cx, cy = w_[0] + ux * hl * 0.55, w_[1] + uy * hl * 0.55
        ang = math.degrees(math.atan2(uy, ux))
        hand = (f'<g transform="translate({_f(cx)} {_f(cy)}) rotate({_f(ang)})">'
                + solid(_oval(hl, hw), skin) + "</g>")
        tl, tw = sh["thumb"]
        thumb = (f'<g transform="translate({_f(cx + nx * hw * 0.75 + ux * hl * 0.25)} {_f(cy + ny * hw * 0.75 + uy * hl * 0.25)}) rotate({_f(ang)})">'
                 + solid(_oval(tl, tw), skin) + "</g>")
        sp = _lerp(s_, e_, sh["sleeve_len"])
        sleeve = solid(_quad(s_, sp, sh["sleeve"] - 2, sh["sleeve"]) + _disc(s_, (sh["sleeve"] - 2) / 2), c["top_far"] if far else c["top"])
        if part == "fore":
            return solid(_quad(e_, w_, ew, ww) + _disc(e_, we / 2), skin) + thumb + hand
        if part == "up":
            return solid(_quad(s_, e_, ws, we) + _disc(e_, we / 2), skin) + sleeve
        return solid(d, skin) + thumb + hand + sleeve

    def leg(i: int, far: bool) -> str:
        h, k, a, t, _ = pl.legs[i]
        w0, w1, w2 = sh["thigh"]
        col = c["pants_far"] if far else c["pants"]
        sx, sy = a[0] - k[0], a[1] - k[1]
        sn = math.hypot(sx, sy) or 1.0
        hem = (a[0] - sx / sn * sh["hem_up"], a[1] - sy / sn * sh["hem_up"])       # the trousers stop above the ankle, over the shoe
        cover = float(tok.get("look", {}).get("pants_len", 1.0))
        bare = ""
        if cover < 1.0:                                        # shorts / a skirt: a bare leg under the trousers
            from .look import BARE_LEG
            bw = (w0 * BARE_LEG, w1 * BARE_LEG, w2 * BARE_LEG)
            bare = solid(_quad(h, k, bw[0], bw[1]) + _quad(k, a, bw[1], bw[2]) + _disc(h, bw[0] / 2) + _disc(k, bw[1] / 2),
                         c["skin_far"] if far else c["skin"])
        from .look import trouser_path
        pants = bare + (solid(trouser_path(h, k, hem, w0, w1, w2, cover), col) if cover > 0 else "")
        if front:
            return pants
        dx, dy = t[0] - a[0], t[1] - a[1]
        n = math.hypot(dx, dy) or 1.0
        ux, uy = dx / n, dy / n
        vx, vy = -uy, ux
        if vy < 0:
            vx, vy = -vx, -vy                                  # `v` points from the top of the foot to the sole
        ln = n + sh["shoe_len_extra"]
        shape = (f"M-16 -15L-18 8Q-18 13 -10 13L{_f(ln - 21)} 13Q{_f(ln)} 13 {_f(ln)} 6Q{_f(ln - 2)} 1 {_f(ln - 24)} -3"
                 f"Q{_f(ln - 42)} -8 6 -15Z")
        shoe = (f'<g transform="matrix({_f(ux)} {_f(uy)} {_f(vx)} {_f(vy)} {_f(a[0])} {_f(a[1])})">'
                + solid(shape, c["shoe_far"] if far else c["shoe"])
                + f'<path d="M-12 13L{_f(ln - 22)} 13" fill="none" stroke="{ic}" stroke-width="{_f(ink["rig"] + 3)}" stroke-linecap="round"/></g>')
        return shoe + pants                                    # the hem lies over the shoe opening

    def skirt() -> str:
        from .look import skirt_path
        d = skirt_path(pl, body, tok)
        return solid(d, c["skirt"]) if d else ""

    def shoes() -> str:                                           # head-on: a sneaker seen from the front is a flat oval under each ankle
        return "".join(solid(_oval(24, 13, (pl.legs[i][2][0], pl.legs[i][2][1] + 9)), c["shoe"]) for i in (0, 1))

    neck = stroke([pl.neck_base, pl.head], c["skin"], st["neck"])
    mid = _lerp(pl.hip, pl.neck_base, 0.5)
    torso = stroke([pl.hip, mid], c["top"], sh["hem"]) + stroke([mid, pl.neck_base], c["top"], sh["chest"])
    if pl.view == "back":
        out = [arm(0, False, "fore") + arm(1, False, "fore"), leg(0, False) + leg(1, False), shoes() + skirt(),
               neck + torso + arm(0, False, "up") + arm(1, False, "up")]
    elif front:
        out = [leg(0, False) + leg(1, False), shoes() + skirt(), neck + torso + arm(0, False) + arm(1, False)]
    else:
        out = [arm(1, True), leg(1, True) + neck + torso + leg(0, False) + skirt()]
    out.append(_head(pl, body, tok))
    if not front:                                                # the near arm sits above the head (reaching up beside the face)
        out.append(arm(0, False))
    return inkify("".join(out), tok)


def _skeleton(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    """Pose-reference drawing: bones as lines, joints as dots, the head as an outline with a facing tick.
    Far-side limbs are grey (side view). Same geometry as the flat figure, so positions and timing carry over."""
    c, st = tok["colors"], tok["stroke"]
    front = pl.view in FRONTAL
    w, jr = st["bone"], st["joint_r"]

    def bone(pts: Sequence[Pt], color: str) -> str:
        return f'<path d="{_path(pts)}" stroke="{color}" stroke-width="{_f(w)}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'

    def dots(pts: Sequence[Pt], color: str) -> str:
        return "".join(f'<circle cx="{_f(x)}" cy="{_f(y)}" r="{_f(jr)}" fill="{color}"/>' for x, y in pts)

    order = [(1, c["bone_far"] if not front else c["bone"]), (0, c["bone"])]
    out: list[str] = []
    for i, col in order:                                   # far limbs first
        s_, e_, w_ = pl.arms[i]
        if pl.view == "back":                              # the forearm points forward, behind the body: the far-side grey
            out.append(bone([s_, e_], col) + bone([e_, w_], c["bone_far"]))
        else:
            out.append(bone([s_, e_, w_], col))
        _, k, a, t, _ = pl.legs[i]
        h = pl.legs[i][0]
        out.append(bone([h, k, a], col))
        if not front:
            out.append(bone([a, t], col))
        out.append(dots([s_, e_, w_, h, k, a], col))
    out.append(bone([pl.hip, pl.neck_base, pl.head], c["bone"]))
    out.append(dots([pl.hip, pl.neck_base], c["bone"]))
    r = body.head_r
    out.append(f'<circle cx="{_f(pl.head[0])}" cy="{_f(pl.head[1])}" r="{_f(r)}" fill="none" stroke="{c["bone"]}" stroke-width="{_f(st["head"])}"/>')
    if pl.view == "side":                                   # facing tick
        a_ = math.radians(pl.head_angle)
        fx, fy = pl.sign * math.cos(a_), math.sin(a_) * pl.sign
        out.append(bone([(pl.head[0] + pl.sign * 0, pl.head[1]), (pl.head[0] + pl.sign * 1.6 * r * math.cos(a_), pl.head[1] + 1.6 * r * math.sin(a_))], c["bone"]))
    elif pl.view == "front":
        out.append(dots([(pl.head[0] - 12, pl.head[1]), (pl.head[0] + 12, pl.head[1])], c["bone"]))
    if tok.get("look"):
        from .look import skeleton_marks
        out.append(skeleton_marks(pl, body, tok))
    return "".join(out)


def _hair_bumps(r: float, angles: Sequence[float], color: str, k: float = 0.36, dist: float = 0.8) -> str:
    """A curly hair cap: small circles around the head, at screen angles in degrees (0 = right, -90 = up)."""
    return "".join(f'<circle cx="{_f(math.cos(math.radians(a)) * r * dist)}" cy="{_f(math.sin(math.radians(a)) * r * dist)}" '
                   f'r="{_f(r * k)}" fill="{color}"/>' for a in angles)


def _head_outline(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    """The reference character's head: a small round face with a dark curly hair cap (bumps along the top and back), a nose in profile,
    ears seen from the front or back. The same transform as the flat head, so it turns with the head angle."""
    c, r = tok["colors"], body.head_r
    x, y = pl.head
    rot = f"translate({_f(x)} {_f(y)}) scale({_f(pl.sign)} 1) rotate({_f(pl.head_angle)})"
    hair, skin = c["hair"], c["skin"]
    if pl.view == "back":
        ring = _hair_bumps(r, range(-180, 180, 36), hair, 0.38, 0.78)
        ears = "".join(f'<circle cx="{_f(sx * r * 0.95)}" cy="6" r="8" fill="{skin}"/>' for sx in (-1, 1))
        return f'<g transform="{rot}">{ears}<circle cy="0" r="{_f(r * 0.95)}" fill="{hair}"/>{ring}</g>'
    if pl.view == "front":
        ears = "".join(f'<circle cx="{_f(sx * r * 0.92)}" cy="6" r="8" fill="{skin}"/>' for sx in (-1, 1))
        crown = _hair_bumps(r, (-170, -145, -118, -90, -62, -35, -10), hair, 0.38, 0.82)
        return (f'<g transform="{rot}">{ears}<circle cy="-6" r="{_f(r * 0.9)}" fill="{hair}"/>{crown}'
                f'<circle cy="4" r="{_f(r * 0.9)}" fill="{skin}"/>'
                f'<circle cx="-12" cy="4" r="3.5" fill="{c["eye"]}"/><circle cx="12" cy="4" r="3.5" fill="{c["eye"]}"/></g>')
    cap = _hair_bumps(r, (-175, -148, -120, -92, -64, -36, -14, 160, 135), hair, 0.38, 0.8)
    return (f'<g transform="{rot}"><circle cx="-6" cy="-4" r="{_f(r * 0.9)}" fill="{hair}"/>{cap}'
            f'<circle cx="5" cy="4" r="{_f(r * 0.86)}" fill="{skin}"/>'
            f'<circle cx="{_f(r * 0.9)}" cy="8" r="6.5" fill="{skin}"/>'
            f'<circle cx="{_f(r * 0.45)}" cy="2" r="3.5" fill="{c["eye"]}"/></g>')


def _head(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    lk = tok.get("look")
    if lk and lk["hair"] != "curly":                          # a character with its own hair style (engine/look.py)
        from .look import look_head
        return look_head(pl, body, tok)
    if tok.get("render_style") == "outline":
        return _head_outline(pl, body, tok)
    c, r = tok["colors"], body.head_r
    x, y = pl.head
    rot = f"translate({_f(x)} {_f(y)}) scale({_f(pl.sign)} 1) rotate({_f(pl.head_angle)})"
    if pl.view == "back":
        return (f'<g transform="{rot}"><circle cy="-2" r="{_f(r + 3)}" fill="{c["hair"]}"/></g>')
    if pl.view == "front":
        return (f'<g transform="{rot}"><circle cy="-4" r="{_f(r + 2)}" fill="{c["hair"]}"/>'
                f'<circle cy="3" r="{_f(r * 0.93)}" fill="{c["skin"]}"/>'
                f'<circle cx="-12" cy="2" r="3.5" fill="{c["eye"]}"/><circle cx="12" cy="2" r="3.5" fill="{c["eye"]}"/></g>')
    return (f'<g transform="{rot}"><circle cx="-4" cy="-4" r="{_f(r)}" fill="{c["hair"]}"/>'
            f'<circle cx="3" cy="2" r="{_f(r * 0.93)}" fill="{c["skin"]}"/>'
            f'<circle cx="{_f(r * 0.98)}" cy="6" r="6" fill="{c["skin"]}"/>'
            f'<circle cx="{_f(r * 0.5)}" cy="-1" r="3.5" fill="{c["eye"]}"/></g>')


def chair_svg(seat_y: float, back_x: float, ground: float, tok: Mapping[str, Any], sign: float = 1.0,
              seat_len: float = 100.0, back_h: float = 150.0) -> str:
    """Side-view chair, back on the left of `back_x` when sign=+1. One path."""
    c, w = tok["colors"]["chair"], tok["stroke"]["chair"]
    fx = back_x + sign * seat_len
    d = (f"M{_f(back_x)} {_f(seat_y - back_h)}L{_f(back_x)} {_f(seat_y)}L{_f(fx)} {_f(seat_y)}"
         f"M{_f(back_x)} {_f(seat_y)}L{_f(back_x)} {_f(ground)}M{_f(fx)} {_f(seat_y)}L{_f(fx)} {_f(ground)}")
    ink = tok.get("ink") if tok.get("render_style") == "outline" else None
    under = (f'<path d="{d}" fill="none" stroke="{ink["color"]}" stroke-width="{_f(w + 2 * ink["rig"])}" stroke-linecap="round" '
             f'stroke-linejoin="round"/>') if ink else ""
    return (under + f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{_f(w)}" stroke-linecap="round" '
            f'stroke-linejoin="round"/>')


CAR_LEN, CAR_H = 1200.0, 390.0


def car_svg(tok: Mapping[str, Any], sign: float = 1.0) -> str:
    """Side-view sports car, rear bumper at x=0, nose at x=sign*1200, wheels on y=0 (rig px). Six elements."""
    c = tok["colors"]
    body = ("M0 -62L0 -150Q6 -176 50 -182L330 -198Q450 -312 640 -318L760 -318Q870 -312 930 -220L1130 -190"
            "Q1190 -172 1200 -130L1200 -62Z")
    window = "M430 -202Q540 -292 690 -298L780 -298Q840 -290 880 -222Z"
    wheels = "".join(f'<circle cx="{x}" cy="-62" r="62" fill="{c["tyre"]}"/><circle cx="{x}" cy="-62" r="26" fill="{c["hub"]}"/>'
                     for x in (250, 960))
    flip = f' transform="scale({_f(sign)} 1)"' if sign < 0 else ""
    return inkify(f'<g{flip}><path d="{body}" fill="{c["car"]}"/><path d="{window}" fill="{c["car_window"]}"/>{wheels}</g>', tok)


CAR_FRONT_W, CAR_FRONT_H, CAR_FRONT_BODY = 300.0, 236.0, 164.0   # width, total height, height of the body (hood line)


def car_front_svg(tok: Mapping[str, Any]) -> str:
    """The same car seen from the front, centred on x=0 with its tyres on y=0 (rig px, 300 wide, 236 tall). Eight elements."""
    c = tok["colors"]
    wheels = "".join(f'<ellipse cx="{x}" cy="-66" rx="24" ry="56" fill="{c["tyre"]}"/>' for x in (-138, 138))
    return inkify(wheels
            + f'<path d="M-150 -11L-150 -106Q-150 -150 -112 -164L112 -164Q150 -150 150 -106L150 -11Z" fill="{c["car"]}"/>'
            + f'<path d="M-98 -164L-66 -236L66 -236L98 -164Z" fill="{c["car_cabin"]}"/>'
            + f'<path d="M-84 -170L-56 -225L56 -225L84 -170Z" fill="{c["car_window"]}"/>'
            + f'<rect x="-132" y="-117" width="264" height="14" rx="7" fill="{c["headlight"]}"/>'
            + f'<rect x="-72" y="-64" width="144" height="30" rx="8" fill="{c["grille"]}"/>'
            + f'<rect x="-28" y="-58" width="56" height="19" rx="4" fill="{c["plate"]}"/>', tok)


def ground_svg(width: float, y: float, tok: Mapping[str, Any], style: str = "line") -> str:
    """Ground line, or a runway deck (a lighter band under the line)."""
    line = (f'<path d="M0 {_f(y)}L{_f(width)} {_f(y)}" stroke="{tok["colors"]["ground"]}" '
            f'stroke-width="{tok["stroke"]["ground"]}"/>')
    if style != "runway":
        return line
    deck = f'<rect x="0" y="{_f(y)}" width="{_f(width)}" height="{tok["stroke"]["deck"]}" fill="{tok["colors"]["runway"]}"/>'
    return inkify(deck, tok, (tok.get("ink") or {}).get("screen")) + line


def doc(width: float, height: float, inner: str, background: str | None = None,
        viewbox: tuple[float, float, float, float] | None = None) -> str:
    x0, y0, w, h = viewbox or (0.0, 0.0, width, height)
    bg = f'<rect x="{_f(x0)}" y="{_f(y0)}" width="{_f(w)}" height="{_f(h)}" fill="{background}"/>' if background else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{_f(x0)} {_f(y0)} {_f(w)} {_f(h)}" '
            f'width="{_f(width)}" height="{_f(height)}">{bg}{inner}</svg>')
