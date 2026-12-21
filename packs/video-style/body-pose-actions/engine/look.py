"""Characters on top of the one rig: build (bone lengths, head size), hair, glasses, beard, shorts and skirts, colours.

The physics never change: a character is a `Body` with scaled bones (so strides, reach, hip heights and seat heights follow the
build) plus design tokens with the character's colours and a `look` block that the three drawing styles read. The original figure
(man_1) has no overrides and draws exactly as before.
"""
from __future__ import annotations

import copy
import math
from dataclasses import replace
from typing import Any, Mapping, Sequence

from .rig import FRONTAL, GREY_STYLES, Body, Placed, Pt, _disc, _f, _quad

FAR = 0.8                      # far-side colour = near colour x this
THICK_KEYS = ("torso", "arm", "leg", "foot", "neck")
BONE_KEYS = ("bone", "joint_r", "head")
BARE_LEG = 0.8                 # a bare leg is this much thinner than a trouser leg


def darken(color: str, k: float = FAR) -> str:
    c = color.lstrip("#")
    return "#" + "".join(f"{max(0, min(255, round(int(c[i:i + 2], 16) * k))):02X}" for i in (0, 2, 4))


def thickness(spec: Mapping[str, Any]) -> float:
    """Stroke-width factor of a build: limbs of a short body are thinner, but not in proportion (children look chubby)."""
    b = spec.get("body", {})
    return float(b.get("height", 1.0)) ** 0.7 * float(b.get("width", 1.0))


def scaled_body(body: Body, spec: Mapping[str, Any]) -> Body:
    """The rig's bones for this character: lengths x height, head x height x head, widths x height x width."""
    b = spec.get("body", {})
    h, hd, wd = float(b.get("height", 1.0)), float(b.get("head", 1.0)), float(b.get("width", 1.0))
    return replace(body, head_r=body.head_r * h * hd, neck=body.neck * h, torso=body.torso * h, uparm=body.uparm * h,
                   forearm=body.forearm * h, thigh=body.thigh * h, shin=body.shin * h, foot=body.foot * h,
                   shoulder_drop=body.shoulder_drop * h, front_shoulder_half=body.front_shoulder_half * h * wd,
                   front_hip_half=body.front_hip_half * h * wd)


def character_tokens(tok: Mapping[str, Any], spec: Mapping[str, Any]) -> dict[str, Any]:
    """Design tokens of one character in the tokens' own style. A character with no overrides gets a plain copy."""
    t: dict[str, Any] = copy.deepcopy(dict(tok))
    style = t["render_style"]
    own = ("body", "tube") if style == "tube" else ("body", "greybox") if style in GREY_STYLES else ("body", "hair", "outfit", "colors", "colors_outline")
    if not any(key in spec for key in own):
        return t                                            # the original figure: exactly the style's own tokens
    k = thickness(spec)
    if abs(k - 1.0) > 1e-9:
        for key in THICK_KEYS:
            t["stroke"][key] = t["stroke"][key] * k
        for key in BONE_KEYS:
            if key in t["stroke"]:
                t["stroke"][key] = t["stroke"][key] * max(0.8, k)
        if "shape" in t:
            t["shape"] = {key: (v * k if key != "sleeve_len" and isinstance(v, (int, float)) else [x * k for x in v] if isinstance(v, list) else v)
                          for key, v in t["shape"].items()}
    if style == "tube":                                    # no hair and no outfit: accessories and one accent colour (engine/tube.py)
        from .tube import tube_tokens
        return tube_tokens(t, spec)
    if style in GREY_STYLES:                               # no hair and no outfit: one body colour, the build changes the box widths (engine/greybox.py)
        from .greybox import greybox_tokens
        return greybox_tokens(t, spec, k)
    colors = t["colors"]
    if style != "skeleton":
        colors.update(spec.get("colors_outline" if style == "outline" else "colors", {}))
        hair = spec.get("hair", {})
        if hair:
            colors["hair"] = hair.get("color_outline", hair["color"]) if style == "outline" else hair["color"]
        for near, far in (("skin", "skin_far"), ("pants", "pants_far"), ("top", "top_far")):
            if near in spec.get("colors_outline" if style == "outline" else "colors", {}):
                colors[far] = darken(colors[near])
        colors.setdefault("top_far", darken(colors["top"]))
        colors["skirt"] = colors.get("skirt", colors["top"])
    hair = spec.get("hair")
    outfit = spec.get("outfit", {})
    if hair or outfit:
        ol = style == "outline"
        t["look"] = {
            "hair": hair["style"] if hair else "curly", "color": colors["hair"],
            "accent": hair.get("accent_outline", hair.get("accent", "#F4F4F4")) if hair and ol else (hair or {}).get("accent", "#F4F4F4"),
            "accent2": hair.get("accent2_outline", hair.get("accent2", "#CFCFCF")) if hair and ol else (hair or {}).get("accent2", "#CFCFCF"),
            "beard": bool((hair or {}).get("beard")), "glasses": bool((hair or {}).get("glasses")), "frame": "#1A1A1A",
            "pants_len": float(outfit.get("pants_len", 1.0)), "skirt": outfit.get("skirt"),
        }
    return t


def pants_len(tok: Mapping[str, Any]) -> float:
    return float(tok.get("look", {}).get("pants_len", 1.0))


def cut_polyline(pts: Sequence[Pt], frac: float) -> list[Pt]:
    """The first `frac` (0-1) of a polyline's length, ending exactly there."""
    lens = [math.dist(a, b) for a, b in zip(pts, pts[1:])]
    left = sum(lens) * min(max(frac, 0.0), 1.0)
    out = [pts[0]]
    for (a, b), ln in zip(zip(pts, pts[1:]), lens):
        if left >= ln - 1e-9:
            out.append(b)
            left -= ln
        else:
            t = left / ln if ln else 0.0
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            break
    return out


def trouser_path(h: Pt, k: Pt, hem: Pt, w0: float, w1: float, w2: float, cover: float) -> str:
    """Outline-style trousers from hip to hem; with `cover` < 1 (shorts) they stop that share of the way down the leg."""
    if cover >= 1.0:
        return _quad(h, k, w0, w1) + _quad(k, hem, w1, w2) + _disc(h, w0 / 2) + _disc(k, w1 / 2)
    cp = cut_polyline([h, k, hem], cover)
    if len(cp) == 2:
        wc = w0 + (w1 - w0) * math.dist(h, cp[1]) / (math.dist(h, k) or 1.0)
        return _disc(h, w0 / 2) + _quad(h, cp[1], w0, wc)
    wc = w1 + (w2 - w1) * math.dist(k, cp[2]) / (math.dist(k, hem) or 1.0)
    return _disc(h, w0 / 2) + _quad(h, k, w0, w1) + _disc(k, w1 / 2) + _quad(k, cp[2], w1, wc)


def skirt_path(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str | None:
    """The outline of a skirt / dress hanging from the hip (canvas px), or None."""
    sk = tok.get("look", {}).get("skirt")
    if not sk:
        return None
    tw = tok["stroke"]["torso"]
    side = 0.78 if pl.view not in FRONTAL else 1.0
    wt, wh = 0.5 * tw * side, (0.5 + 0.55 * float(sk.get("flare", 1.0))) * tw * side
    drop = float(sk["len"]) * (body.thigh + body.shin)
    x, y = pl.hip
    y0 = y - 0.1 * drop
    return (f"M{_f(x - wt)} {_f(y0)}L{_f(x + wt)} {_f(y0)}L{_f(x + wh)} {_f(y + drop)}"
            f"Q{_f(x)} {_f(y + drop + 0.1 * wh)} {_f(x - wh)} {_f(y + drop)}Z")


def extent_pts(pl: Placed, body: Body, tok: Mapping[str, Any]) -> list[tuple[float, float, float]]:
    """Extra (x, y, radius) circles for `bounds`: hair and skirts that stick out of the head and hip circles."""
    if tok.get("render_style") == "tube":
        from .tube import extent_pts as tube_extent
        return tube_extent(pl, body, tok)
    lk = tok.get("look")
    if not lk:
        return []
    r, (hx, hy), s = body.head_r, pl.head, pl.sign
    front = pl.view in FRONTAL
    out: list[tuple[float, float, float]] = []
    st = lk["hair"]
    if st == "long":
        out.append((hx, hy + 1.3 * r, 1.45 * r))
    elif st == "ponytail":
        out.append((hx - s * (0.0 if front else 1.25 * r), hy + (1.1 if front else 0.5) * r, 1.05 * r))
    elif st == "pigtails":
        out += [(hx + sx * 1.15 * r, hy + 0.8 * r, 0.9 * r) for sx in (-1, 1)] if front else [(hx - s * 1.0 * r, hy + 0.7 * r, 0.9 * r)]
    elif st == "spiky":
        out.append((hx, hy - 1.35 * r, 0.4 * r))
    elif st == "cap" and not front:
        out.append((hx + s * 1.3 * r, hy - 0.1 * r, 0.4 * r))
    elif st == "bob":
        out.append((hx, hy + 0.3 * r, 1.2 * r))
    sk = lk.get("skirt")
    if sk:
        drop = float(sk["len"]) * (body.thigh + body.shin)
        out.append((pl.hip[0], pl.hip[1] + 0.5 * drop, (0.5 + 0.55 * float(sk.get("flare", 1.0))) * tok["stroke"]["torso"] + 6))
    return out


# --- heads -------------------------------------------------------------------------------------------------------------------

def _c(x: float, y: float, r: float, col: str) -> str:
    return f'<circle cx="{_f(x)}" cy="{_f(y)}" r="{_f(r)}" fill="{col}"/>'


def _e(x: float, y: float, rx: float, ry: float, col: str, rot: float = 0.0) -> str:
    tr = f' transform="rotate({_f(rot)} {_f(x)} {_f(y)})"' if rot else ""
    return f'<ellipse cx="{_f(x)}" cy="{_f(y)}" rx="{_f(rx)}" ry="{_f(ry)}" fill="{col}"{tr}/>'


def _poly(pts: Sequence[Pt], col: str) -> str:
    return '<path d="M' + "L".join(f"{_f(x)} {_f(y)}" for x, y in pts) + f'Z" fill="{col}"/>'


def _spikes(cx: float, cy: float, rr: float, col: str) -> str:
    out = []
    for a in (-160, -135, -110, -85, -60, -35, -10):
        pts = [(cx + math.cos(math.radians(a + d)) * rr * 0.9, cy + math.sin(math.radians(a + d)) * rr * 0.9) for d in (-11, 11)]
        out.append(_poly([pts[0], (cx + math.cos(math.radians(a)) * rr * 1.45, cy + math.sin(math.radians(a)) * rr * 1.45), pts[1]], col))
    return "".join(out)


def _dome(r: float, col: str) -> tuple[str, float]:
    y0 = -0.12 * r
    return f'<path d="M{_f(-r)} {_f(y0)}A{_f(r)} {_f(r)} 0 0 1 {_f(r)} {_f(y0)}Z" fill="{col}"/>', y0


def hair_layers(view: str, style: str, r: float, k: float, h: str, a: str, a2: str) -> tuple[str, str]:
    """(behind the face, over the face) in head-local px (origin = head centre, +x = forward in side view)."""
    if style == "shaved":
        return "", ""
    if style == "cap":
        dome, y0 = _dome(1.0 * r, a)
        if view == "side":
            brim = f'<rect x="{_f(0.5 * r)}" y="{_f(y0 - 0.02 * r)}" width="{_f(1.05 * r)}" height="{_f(0.2 * r)}" rx="{_f(0.1 * r)}" fill="{a2}"/>'
            return _c(-4 * k, -1 * k, 0.9 * r, h), dome + brim
        if view == "front":
            return _c(0, -4 * k, r + 2 * k, h), dome + _e(0, y0 + 0.02 * r, 1.0 * r, 0.2 * r, a2)
        return _c(0, -2 * k, r + 3 * k, h) + dome + _c(0, y0 - 1.0 * r, 0.12 * r, a2), ""
    if style == "long":
        if view == "side":
            return _e(-0.8 * r, 1.25 * r, 0.55 * r, 1.25 * r, h) + _c(-4 * k, -4 * k, r, h), _e(0.5 * r, -0.66 * r, 0.62 * r, 0.3 * r, h, -12)
        if view == "front":
            return (_c(0, -4 * k, r + 2 * k, h) + _e(-0.98 * r, 1.0 * r, 0.4 * r, 1.3 * r, h) + _e(0.98 * r, 1.0 * r, 0.4 * r, 1.3 * r, h),
                    _e(0, -0.58 * r, 0.95 * r, 0.36 * r, h))
        return _c(0, -2 * k, r + 3 * k, h) + _e(0, 1.1 * r, 1.0 * r, 1.3 * r, h), ""
    if style == "ponytail":
        if view == "side":
            return _c(-4 * k, -4 * k, r, h) + _e(-1.2 * r, 0.3 * r, 0.3 * r, 0.95 * r, h, 25), _c(-0.82 * r, -0.5 * r, 0.2 * r, a)
        if view == "front":
            return _c(0, -4 * k, r + 2 * k, h), _c(0, -1.08 * r, 0.26 * r, h)
        return _c(0, -2 * k, r + 3 * k, h) + _e(0, 0.85 * r, 0.33 * r, 1.1 * r, h) + _c(0, -0.2 * r, 0.2 * r, a), ""
    if style == "bob":
        if view == "side":
            return _e(-0.3 * r, 0.2 * r, 1.08 * r, 1.05 * r, h), _e(0.5 * r, -0.62 * r, 0.56 * r, 0.27 * r, h, -10)
        if view == "front":
            return _e(0, 0.2 * r, 1.12 * r, 1.12 * r, h), _e(0, -0.56 * r, 0.92 * r, 0.34 * r, h)
        return _e(0, 0.1 * r, 1.15 * r, 1.1 * r, h), ""
    if style == "spiky":
        if view == "side":
            return _c(-4 * k, -4 * k, r, h) + _spikes(-4 * k, -4 * k, r, h), ""
        if view == "front":
            return _c(0, -4 * k, r + 2 * k, h) + _spikes(0, -4 * k, r + 2 * k, h), ""
        return _c(0, -2 * k, r + 3 * k, h) + _spikes(0, -2 * k, r + 3 * k, h), ""
    if style == "pigtails":
        if view == "side":
            return (_c(-4 * k, -4 * k, 0.98 * r, h) + _e(-1.05 * r, 0.65 * r, 0.3 * r, 0.7 * r, h, 15),
                    _c(-0.87 * r, -0.05 * r, 0.17 * r, a))
        tails = "".join(_e(sx * 1.18 * r, 0.85 * r, 0.3 * r, 0.7 * r, h, -sx * 12) + _c(sx * 1.08 * r, 0.2 * r, 0.17 * r, a) for sx in (-1, 1))
        if view == "front":
            return _c(0, -4 * k, r + 2 * k, h) + tails, _e(0, -0.58 * r, 0.85 * r, 0.28 * r, h)
        return _c(0, -2 * k, r + 3 * k, h) + tails, ""
    raise ValueError(f"unknown hair style {style!r}")


def look_head(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    """The head of a character with a hair style other than the original curly one (flat and outline styles; the outline's ink is
    added to every filled shape afterwards, like for the rest of the figure)."""
    c, lk, r = tok["colors"], tok["look"], body.head_r
    k = r / 36.0
    x, y = pl.head
    rot = f"translate({_f(x)} {_f(y)}) scale({_f(pl.sign)} 1) rotate({_f(pl.head_angle)})"
    skin, hair, eye = c["skin"], lk["color"], c["eye"]
    back, over = hair_layers(pl.view, lk["hair"], r, k, hair, lk["accent"], lk["accent2"])
    if pl.view == "back":
        shaved = _c(0, -1 * k, 0.98 * r, skin) if lk["hair"] == "shaved" else ""
        return f'<g transform="{rot}">{shaved}{back}{over}</g>'
    bald = lk["hair"] == "shaved"
    fx, fy, fr = (0.0, -1 * k, 0.98 * r) if bald else ((3 * k, 2 * k, 0.93 * r) if pl.view == "side" else (0.0, 3 * k, 0.93 * r))
    parts = [back, _c(fx, fy, fr, skin)]
    if pl.view == "side":
        if lk["beard"]:
            parts.append(_e(0.42 * r, 0.66 * r, 0.58 * r, 0.38 * r, hair))
        parts += [_c(0.98 * r, 6 * k, 6 * k, skin), _c(0.5 * r, -1 * k, 3.5 * k, eye)]
        if lk["glasses"]:
            gx, gy, gr = 0.52 * r, -1 * k, 0.27 * r
            parts.append(f'<circle cx="{_f(gx)}" cy="{_f(gy)}" r="{_f(gr)}" fill="none" stroke="{lk["frame"]}" stroke-width="{_f(3 * k)}"/>'
                         f'<path d="M{_f(gx - gr)} {_f(gy)}L{_f(-0.5 * r)} {_f(-3 * k)}" fill="none" stroke="{lk["frame"]}" stroke-width="{_f(2.5 * k)}" stroke-linecap="round"/>')
    else:
        if lk["beard"]:
            parts.append(_e(0, 0.64 * r, 0.62 * r, 0.4 * r, hair))
        ey = fy + (2 * k if bald else -1 * k)
        parts += [_c(-12 * k, ey, 3.5 * k, eye), _c(12 * k, ey, 3.5 * k, eye)]
        if lk["glasses"]:
            gr = 0.27 * r
            parts.append("".join(f'<circle cx="{_f(sx * 12 * k)}" cy="{_f(ey)}" r="{_f(gr)}" fill="none" stroke="{lk["frame"]}" stroke-width="{_f(3 * k)}"/>' for sx in (-1, 1))
                         + f'<path d="M{_f(-12 * k + gr)} {_f(ey)}L{_f(12 * k - gr)} {_f(ey)}" fill="none" stroke="{lk["frame"]}" stroke-width="{_f(2.5 * k)}"/>')
    parts.append(over)
    return f'<g transform="{rot}">{"".join(parts)}</g>'


def skeleton_marks(pl: Placed, body: Body, tok: Mapping[str, Any]) -> str:
    """Skeleton style: the hair silhouette, glasses and skirt as thin lines in bone colour (the build comes from the scaled bones)."""
    lk = tok.get("look")
    if not lk:
        return ""
    r, w, col = body.head_r, tok["stroke"]["head"] * 0.8, tok["colors"]["bone"]
    x, y = pl.head
    rot = f"translate({_f(x)} {_f(y)}) scale({_f(pl.sign)} 1) rotate({_f(pl.head_angle)})"
    front = pl.view in FRONTAL
    ds: list[str] = []
    st = lk["hair"]
    if st == "cap":
        ds.append(f"M{_f(-1.1 * r)} {_f(-0.12 * r)}A{_f(1.1 * r)} {_f(1.1 * r)} 0 0 1 {_f(1.1 * r)} {_f(-0.12 * r)}")
        if not front:
            ds.append(f"M{_f(0.5 * r)} {_f(-0.1 * r)}L{_f(1.55 * r)} {_f(-0.1 * r)}")
    elif st == "long":
        ds += [f"M{_f(-0.8 * r)} {_f(0.2 * r)}L{_f(-1.0 * r)} {_f(2.4 * r)}"] if pl.view == "side" else \
              [f"M{_f(sx * r)} {_f(0.2 * r)}L{_f(sx * 1.15 * r)} {_f(2.3 * r)}" for sx in (-1, 1)]
    elif st == "ponytail":
        ds.append(f"M{_f(-0.9 * r)} {_f(-0.5 * r)}Q{_f(-1.8 * r)} {_f(-0.1 * r)} {_f(-1.35 * r)} {_f(1.2 * r)}" if pl.view == "side"
                  else f"M0 {_f(-r)}L0 {_f(-1.35 * r)}" if pl.view == "front" else f"M0 {_f(0.2 * r)}L0 {_f(2.0 * r)}")
    elif st == "bob":
        ds.append(f"M{_f(-1.1 * r)} {_f(-0.2 * r)}L{_f(-1.1 * r)} {_f(0.9 * r)}" + (f"M{_f(1.1 * r)} {_f(-0.2 * r)}L{_f(1.1 * r)} {_f(0.9 * r)}" if pl.view != "side" else ""))
    elif st == "pigtails":
        ds += [f"M{_f(-0.9 * r)} {_f(-0.05 * r)}L{_f(-1.1 * r)} {_f(1.3 * r)}"] if pl.view == "side" else \
              [f"M{_f(sx * 1.05 * r)} {_f(0.1 * r)}L{_f(sx * 1.3 * r)} {_f(1.5 * r)}" for sx in (-1, 1)]
    elif st == "spiky":
        ds += [f"M{_f(math.cos(math.radians(a)) * r)} {_f(math.sin(math.radians(a)) * r)}L{_f(math.cos(math.radians(a)) * 1.4 * r)} {_f(math.sin(math.radians(a)) * 1.4 * r)}"
               for a in (-150, -120, -90, -60, -30)]
    if lk["glasses"] and pl.view != "back":
        gr = 0.27 * r
        ds += [f"M{_f(0.52 * r - gr)} 0a{_f(gr)} {_f(gr)} 0 1 0 {_f(2 * gr)} 0a{_f(gr)} {_f(gr)} 0 1 0 {_f(-2 * gr)} 0"] if pl.view == "side" else \
              [f"M{_f(sx * 12 * r / 36 - gr)} 0a{_f(gr)} {_f(gr)} 0 1 0 {_f(2 * gr)} 0a{_f(gr)} {_f(gr)} 0 1 0 {_f(-2 * gr)} 0" for sx in (-1, 1)]
    out = (f'<g transform="{rot}" fill="none" stroke="{col}" stroke-width="{_f(w)}" stroke-linecap="round" stroke-linejoin="round">'
           + "".join(f'<path d="{d}"/>' for d in ds) + "</g>") if ds else ""
    sp = skirt_path(pl, body, tok)
    if sp:
        out += f'<path d="{sp}" fill="none" stroke="{col}" stroke-width="{_f(w)}" stroke-linejoin="round"/>'
    return out
