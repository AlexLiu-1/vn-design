"""The tube style ("night tube figures"): the same rig drawn like four reference stills of a minimal night animation.

What the references show, measured on the stills: a big bare grey disc head (diameter about 0.2 of the figure) sitting right on the
torso with no neck, two close dot eyes in the middle of the face; a torso that is a tall flat slab (about 0.08-0.1 of the height wide)
with softly rounded corners; arms and legs that are plain round-ended tubes (about 0.05 of the height) with no hands and only a small
stub for a foot; a thin near-black outline round every part, so a part lying over another (arm over torso, near thigh over the
slab, hem over the leg) is cut off by a line; one flat grey (#777A79) with the far side a step darker; a white variant with a
paper-note cube head. Characters differ by one or two accessories and an accent colour: a top hat, a bow, a backpack, a dress.

What a character may carry is written in `reusable/cast.json` under "tube" (see `tube_tokens`):
  head       "round" | "cube"
  torso      "tube" | "block"       (the slab; a block, e.g. a suit, is a little wider)
  hat        {color, band}          top hat (head-local, tilts with the head)
  bow        {color}                a bow on the top left of the head
  backpack   {color}                behind the torso (side), straps (front), the whole pack (back)
  dress      {color, len, flare}    a trapezoid from the shoulders down to `len` x leg length (replaces the slab)
  tie        "#hex"                 a small tie at the neck (block torso, front view)
  colors     {...}                  overrides of the tube palette (skin = limbs and head, top = torso, pants = legs, head = head only)
"""
from __future__ import annotations

import copy
import math
from typing import Any, Mapping, Sequence

from .look import darken
from .rig import FRONTAL, Body, Placed, Pt, _f, _lerp, _path

ACCESSORIES = ("hat", "bow", "backpack", "dress", "tie")
CORNER = 14.0                  # the slab's corner rounding (rig px), drawn as a round-joined stroke of this width


def tube_tokens(t: dict[str, Any], spec: Mapping[str, Any]) -> dict[str, Any]:
    """Merge a character's "tube" block into tube-style tokens `t` (already thickness-scaled by the caller)."""
    tb = t["tube"]
    ov = spec.get("tube", {})
    for key in ("head", "torso", *ACCESSORIES):
        if key in ov:
            tb[key] = copy.deepcopy(ov[key])
    colors = t["colors"]
    colors.update(ov.get("colors", {}))
    for near, far in (("skin", "skin_far"), ("pants", "pants_far"), ("top", "top_far")):
        if near in ov.get("colors", {}) and far not in ov["colors"]:
            colors[far] = darken(colors[near])
    if "skin" in ov.get("colors", {}) and "head" not in ov["colors"]:
        colors["head"] = colors["skin"]
    colors["shoe"], colors["shoe_far"] = colors["pants"], colors["pants_far"]       # no shoes and no hands: the tube's own colour
    colors["fist"] = colors["skin"]
    return t


# --- parts with a thin dark outline ------------------------------------------------------------------------------------------

def _o(tok: Mapping[str, Any]) -> float:
    """Width of the ink ring added to a part (twice the ink width: it grows on both sides of a stroke)."""
    return 2.0 * float(tok["tube"]["ink"]["width"])


def _ic(tok: Mapping[str, Any]) -> str:
    return str(tok["tube"]["ink"]["color"])


def _tube(pts: Sequence[Pt], color: str, w: float, tok: Mapping[str, Any]) -> str:
    """A round-capped limb: an ink line wider by the ink ring, then the colour line."""
    d = _path(pts)
    return (f'<path d="{d}" fill="none" stroke="{_ic(tok)}" stroke-width="{_f(w + _o(tok))}" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{_f(w)}" stroke-linecap="round" stroke-linejoin="round"/>')


def _solid(pts: Sequence[Pt], color: str, tok: Mapping[str, Any], grow: float = 4.0) -> str:
    """A closed flat part with softly rounded corners (a round-joined stroke `grow` wide, so pass points inset by grow / 2)."""
    d = f"{_path(pts)}Z"
    return (f'<path d="{d}" fill="{_ic(tok)}" stroke="{_ic(tok)}" stroke-width="{_f(grow + _o(tok))}" stroke-linejoin="round"/>'
            f'<path d="{d}" fill="{color}" stroke="{color}" stroke-width="{_f(grow)}" stroke-linejoin="round"/>')


def _axis(pl: Placed) -> tuple[Pt, Pt, float]:
    """Unit vector hip -> neck base, its normal, and the torso's length."""
    dx, dy = pl.neck_base[0] - pl.hip[0], pl.neck_base[1] - pl.hip[1]
    n = math.hypot(dx, dy) or 1.0
    return (dx / n, dy / n), (-dy / n, dx / n), n


def _bar(p0: Pt, p1: Pt, w: float) -> list[Pt]:
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    n = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / n, dx / n
    return [(p0[0] + nx * w / 2, p0[1] + ny * w / 2), (p1[0] + nx * w / 2, p1[1] + ny * w / 2),
            (p1[0] - nx * w / 2, p1[1] - ny * w / 2), (p0[0] - nx * w / 2, p0[1] - ny * w / 2)]


def _slab_w(pl: Placed, tok: Mapping[str, Any]) -> float:
    tb = tok["tube"]
    return tok["stroke"]["torso"] * (1.2 if pl.view in FRONTAL else 1.0) * (float(tb["block_k"]) if tb["torso"] == "block" else 1.0)


def _slab(pl: Placed, tok: Mapping[str, Any]) -> str:
    """The torso: a tall rounded slab from just under the hip joint up to the shoulder line."""
    (ux, uy), _, _ = _axis(pl)
    w, g = _slab_w(pl, tok), CORNER
    low = tok["stroke"]["torso"] * 0.3
    p0 = (pl.hip[0] - ux * low + ux * g / 2, pl.hip[1] - uy * low + uy * g / 2)
    up = tok["stroke"]["arm"] * 0.4                                  # the slab reaches a little above the shoulder joint, under the head
    p1 = (pl.neck_base[0] + ux * (up - g / 2), pl.neck_base[1] + uy * (up - g / 2))
    return _solid(_bar(p0, p1, w - g), tok["colors"]["top"], tok, g)


def _dress_pts(pl: Placed, body: Body, tok: Mapping[str, Any]) -> list[Pt]:
    dr = tok["tube"]["dress"]
    _, (nx, ny), _ = _axis(pl)
    front = pl.view in FRONTAL
    top = tok["stroke"]["torso"] * (0.55 if front else 0.45)
    legs = body.thigh + body.shin
    half = float(dr.get("flare", 1.0)) * 0.3 * legs * (1.0 if front else 0.7)
    cx, hy = pl.hip[0], pl.hip[1] + float(dr["len"]) * legs
    nb = pl.neck_base
    return [(nb[0] - nx * top, nb[1] - ny * top), (cx - half, hy - 4), (cx + half, hy - 4), (nb[0] + nx * top, nb[1] + ny * top)]


def _backpack(pl: Placed, tok: Mapping[str, Any]) -> tuple[str, str]:
    """(the pack, the front straps). Side: a block behind the torso; back view: a block over it; front view: two straps."""
    col = tok["tube"]["backpack"]["color"]
    _, (nx, ny), _ = _axis(pl)
    tw = tok["stroke"]["torso"]
    a, b = _lerp(pl.hip, pl.neck_base, 0.3), _lerp(pl.hip, pl.neck_base, 0.95)
    if pl.view == "front":
        strap = darken(col, 0.8)
        sx = tw * 0.3
        return "", "".join(_tube([(pl.neck_base[0] + k * sx, pl.neck_base[1] + 4), (pl.hip[0] + k * sx * 0.8, pl.hip[1] - 12)], strap, 5, tok) for k in (-1, 1))
    g = 6.0
    if pl.view == "back":
        return _solid(_bar(a, b, tw * 1.1 - g), col, tok, g), ""
    depth = tw * 0.75
    sgn = 1.0 if nx * (-pl.sign) > 0 else -1.0                       # the normal that points to the back, away from where it faces
    mv = (nx * sgn * (tw / 2 + depth / 2 - 5), ny * sgn * (tw / 2 + depth / 2 - 5))
    a2, b2 = (a[0] + mv[0], a[1] + mv[1]), (b[0] + mv[0], b[1] + mv[1])
    return _solid(_bar(a2, b2, depth - g), col, tok, g), ""


# --- the head ----------------------------------------------------------------------------------------------------------------

def head_geom(pl: Placed, body: Body, tok: Mapping[str, Any]) -> tuple[Pt, float]:
    """Where the head disc is drawn and how big: bigger than the rig's head, sitting right on the torso (no neck showing)."""
    tb = tok["tube"]
    r = body.head_r * float(tb["head_scale"])
    nb, hd = pl.neck_base, pl.head
    d = math.dist(nb, hd) or 1.0
    k = min(1.0, r * float(tb["head_sink"]) / d)
    return (nb[0] + (hd[0] - nb[0]) * k, nb[1] + (hd[1] - nb[1]) * k), r


def _head(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    c, tb = tok["colors"], tok["tube"]
    (x, y), r = head_geom(pl, body, tok)
    col = c.get("head", c["skin"])
    ink, ring = _ic(tok), float(tb["ink"]["width"])
    eye, er = c["eye"], r * 0.1
    rot = f"translate({_f(x)} {_f(y)}) scale({_f(pl.sign)} 1) rotate({_f(pl.head_angle)})"
    if tb["head"] == "cube":
        s, cut, g = r * 0.96 - 5, 0.4 * r, 10.0
        pts = [(-s, -s), (s - cut, -s), (s, -s + cut), (s, s), (-s, s)]
        d = f"{_path(pts)}Z"
        fold = _path([(s - cut, -s - 3), (s + 3, -s + cut), (s - cut, -s + cut)])
        shape = (f'<path d="{d}" fill="{ink}" stroke="{ink}" stroke-width="{_f(g + 2 * ring)}" stroke-linejoin="round"/>'
                 f'<path d="{d}" fill="{col}" stroke="{col}" stroke-width="{_f(g)}" stroke-linejoin="round"/>'
                 f'<path d="{fold}Z" fill="{darken(col, 0.78)}" stroke="{ink}" stroke-width="{_f(ring * 0.6)}" stroke-linejoin="round"/>')
        ey, ex_side = 0.07 * r, (0.56, 0.76)
    else:
        shape = f'<circle r="{_f(r + ring)}" fill="{ink}"/><circle r="{_f(r)}" fill="{col}"/>'
        ey, ex_side = -0.02 * r, (0.18, 0.51)
    if pl.view == "back":
        eyes = ""
    elif pl.view == "front":
        eyes = "".join(f'<circle cx="{_f(k * 0.26 * r)}" cy="{_f(ey)}" r="{_f(er)}" fill="{eye}"/>' for k in (-1, 1))
    else:
        eyes = "".join(f'<circle cx="{_f(k * r)}" cy="{_f(ey)}" r="{_f(er)}" fill="{eye}"/>' for k in ex_side)
    extra = ""
    if tb.get("bow"):
        bx, by, rotb = (-0.2, -0.98, -20) if pl.view == "side" else (-0.62, -0.8, -28)
        w, h = 0.5 * r, 0.32 * r
        bc = tb["bow"]["color"]
        d = f"M0 0L{_f(-w)} {_f(-h)}L{_f(-w)} {_f(h)}ZM0 0L{_f(w)} {_f(-h)}L{_f(w)} {_f(h)}Z"
        extra += (f'<g transform="translate({_f(bx * r)} {_f(by * r)}) rotate({rotb})">'
                  f'<path d="{d}" fill="{ink}" stroke="{ink}" stroke-width="{_f(0.1 * r + 2 * ring)}" stroke-linejoin="round"/>'
                  f'<path d="{d}" fill="{bc}" stroke="{bc}" stroke-width="{_f(0.1 * r)}" stroke-linejoin="round"/>'
                  f'<circle r="{_f(0.17 * r)}" fill="{darken(bc, 0.85)}"/></g>')
    if tb.get("hat"):
        hc, band = tb["hat"]["color"], tb["hat"].get("band", tb["hat"]["color"])
        by = -0.86 * r
        cw, ch = 1.48 * r, 1.0 * r
        extra += (f'<g transform="rotate(-7 0 {_f(by)})">'
                  f'<rect x="{_f(-cw / 2 - ring)}" y="{_f(by - ch - ring)}" width="{_f(cw + 2 * ring)}" height="{_f(ch + 2 * ring)}" rx="{_f(0.06 * r)}" fill="{ink}"/>'
                  f'<ellipse cx="0" cy="{_f(by)}" rx="{_f(1.24 * r + ring)}" ry="{_f(0.17 * r + ring)}" fill="{ink}"/>'
                  f'<rect x="{_f(-cw / 2)}" y="{_f(by - ch)}" width="{_f(cw)}" height="{_f(ch)}" rx="{_f(0.06 * r)}" fill="{hc}"/>'
                  f'<rect x="{_f(-cw / 2)}" y="{_f(by - 0.4 * r)}" width="{_f(cw)}" height="{_f(0.26 * r)}" fill="{band}"/>'
                  f'<ellipse cx="0" cy="{_f(by)}" rx="{_f(1.24 * r)}" ry="{_f(0.17 * r)}" fill="{hc}"/></g>')
    return f'<g transform="{rot}">{shape}{eyes}{extra}</g>'


# --- the figure --------------------------------------------------------------------------------------------------------------

def tube_figure(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    c, st, tb = tok["colors"], tok["stroke"], tok["tube"]
    front = pl.view in FRONTAL

    def arm(i: int, far: bool, part: str = "all") -> str:
        """`part` "up" = shoulder to elbow, "fore" = elbow to wrist (seen from behind the forearm is drawn under the torso)."""
        pts = list(pl.arms[i])
        pts = pts[:2] if part == "up" else pts[1:] if part == "fore" else pts
        return _tube(pts, c["skin_far"] if far else c["skin"], st["arm"], tok)

    def leg(i: int, far: bool) -> str:
        h, k, a, t, _ = pl.legs[i]
        col = c["pants_far"] if far else c["pants"]
        toe = _lerp(a, t, float(tb["foot_len"]))                          # the foot is only a short stub on the end of the leg tube
        if front:
            return _tube([h, k, a], col, st["leg"], tok)
        return _tube([a, toe], c["shoe_far"] if far else c["shoe"], st["foot"], tok) + _tube([h, k, a], col, st["leg"], tok)

    pack, straps = _backpack(pl, tok) if tb.get("backpack") else ("", "")
    dress = _solid(_dress_pts(pl, body, tok), tb["dress"]["color"], tok, 6.0) if tb.get("dress") else ""
    torso = "" if tb.get("dress") else _slab(pl, tok)
    tie = ""
    if tb.get("tie") and front and tb["torso"] == "block":
        p = _lerp(pl.neck_base, pl.hip, 0.1)
        tie = _solid([(p[0], p[1] + 2), (p[0] + 4, p[1] + 10), (p[0], p[1] + 32), (p[0] - 4, p[1] + 10)], tb["tie"], tok, 2.0)
    head = _head(pl, body, tok)
    if pl.view == "back":                      # the forearms point forward: the body hides them, only the upper arms show over it
        parts = [arm(0, False, "fore"), arm(1, False, "fore"), leg(0, False), leg(1, False), torso, dress, pack,
                 arm(0, False, "up"), arm(1, False, "up"), head]
    elif front:
        parts = [leg(0, False), leg(1, False), torso, dress, pack, straps, tie, arm(0, False), arm(1, False), head]
    else:
        parts = [arm(1, True), leg(1, True), pack, torso, leg(0, False), dress, head, arm(0, False)]
    return "".join(parts)


def extent_pts(pl: Placed, body: Body, tok: Mapping[str, Any]) -> list[tuple[float, float, float]]:
    """Extra (x, y, radius) circles for `bounds`: the big head, hat, bow, backpack, the dress hem and the slab."""
    tb = tok.get("tube")
    if not tb:
        return []
    (hx, hy), r = head_geom(pl, body, tok)
    out: list[tuple[float, float, float]] = [(hx, hy, r * 1.02)]
    if tb.get("hat"):
        out.append((hx, hy - 1.7 * r, 1.45 * r))
    if tb.get("bow"):
        out += [(hx + k * 0.65 * r, hy - 1.0 * r, 0.75 * r) for k in (-1, 1)]
    if tb.get("backpack"):
        _, _, ln = _axis(pl)
        mid = _lerp(pl.hip, pl.neck_base, 0.6)
        out.append((mid[0], mid[1], 0.5 * ln + tok["stroke"]["torso"] * 1.2))
    if tb.get("dress"):
        out += [(x, y, 6.0) for x, y in _dress_pts(pl, body, tok)]
    w = _slab_w(pl, tok)
    out += [(pl.hip[0], pl.hip[1], w / 2), (pl.neck_base[0], pl.neck_base[1], w / 2)]
    return out
