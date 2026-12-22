"""SVG primitives, canvas geometry and the active visual THEME for the stickman engine (standard library only).

Coordinates in storyboards are FRACTIONS of the canvas (x, y in 0..1), so one storyboard works for
16:9 and 9:16. Sizes are design units of a 1080-px short edge; `Canvas.u` scales them.

Colours are written by ROLE ("ink", "red", "blue", "bg", plus theme extras such as "shirt" or "glass")
and resolved against the active theme when the SVG text is produced, so the same storyboard renders in any
style (tokens/themes/*.json). set_theme() switches it; build.py does this from the storyboard's "style".
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

PACK = Path(__file__).resolve().parent.parent
THEME_DIR = PACK / "tokens" / "themes"
DEFAULT_STYLE = "A1-light"

# colour roles (resolved by color())
INK, RED, BLUE, BG = "ink", "red", "blue", "bg"
SW = 8          # figure and props
SW_THIN = 6     # floor, ticks, helper lines
SW_ICON = 7     # small icons
ALLOWED_STROKES = (4, 5, 6, 7, 8, 10, 12, 14, 16)   # design units, before the theme's stroke_scale

_THEME: dict = {}


def load_theme(style: str) -> dict:
    p = THEME_DIR / f"{style}.json"
    if not p.exists():
        known = sorted(f.stem for f in THEME_DIR.glob("*.json"))
        raise KeyError(f"unknown style '{style}'; known: {', '.join(known)}")
    return json.loads(p.read_text(encoding="utf-8"))


def set_theme(style: str = DEFAULT_STYLE) -> dict:
    global _THEME
    _THEME = load_theme(style)
    return _THEME


def theme() -> dict:
    return _THEME or set_theme(DEFAULT_STYLE)


def styles() -> list[str]:
    return sorted(f.stem for f in THEME_DIR.glob("*.json"))


def color(name_or_hex: str) -> str:
    if name_or_hex in ("none", "") or name_or_hex.startswith("#"):
        return name_or_hex
    c = theme()["colors"]
    if name_or_hex in c:
        return c[name_or_hex]
    # roles a theme does not define fall back to a core role (e.g. "glass" on A1 becomes the background)
    fallback = {"white": "bg", "black": "ink", "glass": "bg", "glass_edge": "blue", "shirt": "bg",
                "beanie": "red", "floor": "ink", "grid": "ink", "scan": "bg", "grey": "ink"}
    return c.get(fallback.get(name_or_hex, ""), name_or_hex)


def _sw(sw: float) -> float:
    return sw * theme().get("stroke_scale", 1.0)


@dataclass(frozen=True)
class Canvas:
    w: int = 1920
    h: int = 1080
    unit: float | None = None      # override the design-unit scale (contact sheets use 1.0)

    @property
    def u(self) -> float:
        """Design-unit scale: 1.0 for a 1080-px short edge."""
        return self.unit if self.unit is not None else min(self.w, self.h) / 1080

    def px(self, x: float, y: float) -> tuple[float, float]:
        return x * self.w, y * self.h

    def frac(self, px: float, py: float) -> tuple[float, float]:
        return px / self.w, py / self.h


def _n(v: float) -> str:
    return f"{v:.1f}".rstrip("0").rstrip(".")


# ---------- hand-drawn wobble (themes with "jitter" > 0, e.g. B1) ----------
def _noise(x: float, y: float, i: int) -> float:
    """Deterministic pseudo-random value in [-1, 1]: the same drawing always wobbles the same way."""
    v = math.sin(x * 12.9898 + y * 78.233 + i * 37.719) * 43758.5453
    return (v - math.floor(v)) * 2 - 1


def _wobble(pts, amp: float, closed: bool):
    seq = list(pts) + ([pts[0]] if closed else [])
    out = []
    for (x0, y0), (x1, y1) in zip(seq, seq[1:]):
        ln = math.hypot(x1 - x0, y1 - y0)
        n = max(1, int(ln / 36))
        nx, ny = (-(y1 - y0) / ln, (x1 - x0) / ln) if ln else (0, 0)
        for i in range(n):
            t = i / n
            j = amp * _noise(x0, y0, i) if i else 0.0
            out.append((x0 + (x1 - x0) * t + nx * j, y0 + (y1 - y0) * t + ny * j))
    out.append(seq[-1])
    return out


def _jitter() -> float:
    return float(theme().get("jitter", 0) or 0)


# ---------- primitives ----------
def path(pts, col: str = INK, sw: float = SW, dash: str | None = None, close: bool = False,
         fill: str = "none") -> str:
    pts = list(pts)
    if _jitter() and not dash and len(pts) > 1:
        pts = _wobble(pts, _jitter(), close)
    d = "M" + " L".join(f"{_n(x)},{_n(y)}" for x, y in pts) + (" Z" if close else "")
    extra = f' stroke-dasharray="{dash}"' if dash else ""
    return (f'<path d="{d}" fill="{color(fill)}" stroke="{color(col)}" stroke-width="{_n(_sw(sw))}" '
            f'stroke-linecap="round" stroke-linejoin="round"{extra}/>')


def curve(d: str, col: str = INK, sw: float = SW, fill: str = "none") -> str:
    """Raw path data, for curves (C / Q / A commands)."""
    return (f'<path d="{d}" fill="{color(fill)}" stroke="{color(col)}" stroke-width="{_n(_sw(sw))}" '
            f'stroke-linecap="round" stroke-linejoin="round"/>')


def circle(cx: float, cy: float, r: float, col: str = INK, sw: float = SW, fill: str = "none") -> str:
    if _jitter() and r > 12:
        pts = [(cx + r * (1 + 0.02 * _noise(cx, cy, k)) * math.cos(math.radians(k * 15)),
                cy + r * (1 + 0.02 * _noise(cx, cy, k)) * math.sin(math.radians(k * 15))) for k in range(24)]
        d = "M" + " L".join(f"{_n(x)},{_n(y)}" for x, y in pts) + " Z"
        return (f'<path d="{d}" fill="{color(fill)}" stroke="{color(col)}" stroke-width="{_n(_sw(sw))}" '
                f'stroke-linecap="round" stroke-linejoin="round"/>')
    return (f'<circle cx="{_n(cx)}" cy="{_n(cy)}" r="{_n(r)}" fill="{color(fill)}" '
            f'stroke="{color(col)}" stroke-width="{_n(_sw(sw))}"/>')


def rect(x: float, y: float, w: float, h: float, col: str = INK, sw: float = SW, fill: str = BG,
         rx: float = 0) -> str:
    if _jitter() and rx < 1:
        return path([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], col, sw, close=True, fill=fill)
    return (f'<rect x="{_n(x)}" y="{_n(y)}" width="{_n(w)}" height="{_n(h)}" rx="{_n(rx)}" '
            f'fill="{color(fill)}" stroke="{color(col)}" stroke-width="{_n(_sw(sw))}" stroke-linejoin="round"/>')


def solid_rect(x: float, y: float, w: float, h: float, fill: str, rx: float = 0) -> str:
    return f'<rect x="{_n(x)}" y="{_n(y)}" width="{_n(w)}" height="{_n(h)}" rx="{_n(rx)}" fill="{color(fill)}"/>'


def group(body: str, transform: str = "") -> str:
    return f'<g transform="{transform}">{body}</g>' if transform else f"<g>{body}</g>"


# ---------- documents ----------
def _tags(cv: Canvas | None, extra: str = "", reason: str = "group") -> str:
    # data-vn-reason: why this is an SVG and not a VN item (vn-design svg audit): a drawn figure or prop is a group
    t = f' data-style="{theme()["id"]}" data-vn-reason="{reason}"'
    if cv:
        t += f' data-canvas="{cv.w}x{cv.h}"'
    return t + extra


def doc(cv: Canvas, body: str, background: bool = True, fullframe: bool = False) -> str:
    """Full-frame SVG (composites for review, or a pattern background with fullframe=True).
    background=False gives a transparent layer of the same size."""
    bg = f'<rect width="{cv.w}" height="{cv.h}" fill="{color(BG)}"/>' if background else ""
    tag = ' data-fullframe="1"' if fullframe else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {cv.w} {cv.h}" '
            f'width="{cv.w}" height="{cv.h}"{_tags(None, tag, "steps" if fullframe else "group")}>{bg}{body}</svg>\n')


def pivot_doc(body: str, pivot_px: tuple[float, float], box_px: tuple[float, float], cv: Canvas | None = None) -> str:
    """Tight SVG whose CENTRE is the pivot, so VN's rotation/scale (about the overlay centre) turns the
    element about its pivot. Place it with pivot_frame()."""
    bw, bh = box_px
    tx, ty = bw / 2 - pivot_px[0], bh / 2 - pivot_px[1]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {_n(bw)} {_n(bh)}" width="{_n(bw)}" '
            f'height="{_n(bh)}"{_tags(cv)}><g transform="translate({_n(tx)} {_n(ty)})">{body}</g></svg>\n')


def pivot_frame(cv: Canvas, pivot_px: tuple[float, float], box_px: tuple[float, float]) -> dict:
    bw, bh = box_px
    return {"x": round((pivot_px[0] - bw / 2) / cv.w, 6), "y": round((pivot_px[1] - bh / 2) / cv.h, 6),
            "width": round(bw / cv.w, 6), "height": round(bh / cv.h, 6)}


def tight_doc(cv: Canvas, body: str, box: tuple[float, float, float, float]) -> str:
    """SVG whose canvas is only the element's bounding box (rule 3: as small as possible).
    The viewBox starts at 0 0 and the content is shifted in (macOS QuickLook mishandles a non-zero origin;
    VN draws both). data-canvas tells lint_svg the video canvas (for stroke checks)."""
    x0, y0, x1, y1 = (round(v, 1) for v in box)
    w, h = round(x1 - x0, 1), round(y1 - y0, 1)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {_n(w)} {_n(h)}" width="{_n(w)}" '
            f'height="{_n(h)}"{_tags(cv)}><g transform="translate({_n(-x0)} {_n(-y0)})">{body}</g></svg>\n')


def box_frame(cv: Canvas, box: tuple[float, float, float, float]) -> dict:
    """Overlay frame (fractions) that puts a tight_doc exactly where its content is in the video."""
    x0, y0, x1, y1 = (round(v, 1) for v in box)
    return {"x": round(x0 / cv.w, 6), "y": round(y0 / cv.h, 6),
            "width": round((x1 - x0) / cv.w, 6), "height": round((y1 - y0) / cv.h, 6)}


# ---------- theme backgrounds (the one allowed full-frame SVG: a pattern that really fills the frame) ----------
def background_svg(cv: Canvas) -> str | None:
    """Pattern layer for the active theme, or None when the theme is a flat colour (the main track's
    colour blocks already give it)."""
    bg = theme().get("background", {})
    pat = bg.get("pattern")
    out = []
    if pat == "grid":                          # B1: faint square grid on paper
        step = bg.get("step", 64) * cv.u
        x = step
        while x < cv.w:
            out.append(f'<path d="M{_n(x)},0 L{_n(x)},{cv.h}" stroke="{color("grid")}" stroke-width="{_n(1.5 * cv.u)}"/>')
            x += step
        y = step
        while y < cv.h:
            out.append(f'<path d="M0,{_n(y)} L{cv.w},{_n(y)}" stroke="{color("grid")}" stroke-width="{_n(1.5 * cv.u)}"/>')
            y += step
    elif pat == "scanlines":                   # B3: restrained CRT lines
        step = bg.get("step", 6) * cv.u
        y = 0.0
        while y < cv.h:
            out.append(f'<path d="M0,{_n(y)} L{cv.w},{_n(y)}" stroke="{color("scan")}" stroke-width="{_n(2 * cv.u)}"/>')
            y += step
    elif pat == "floor_grid":                  # A2.1: light perspective floor grid below the horizon
        hy = bg.get("horizon", 0.62) * cv.h
        vx = cv.w / 2
        out.append(f'<path d="M0,{_n(hy)} L{cv.w},{_n(hy)}" stroke="{color("floor")}" stroke-width="{_n(3 * cv.u)}"/>')
        for k in range(-12, 13):               # lines converging on the vanishing point, clipped to the frame
            x0, x1, y1 = vx + k * 40 * cv.u, vx + k * 260 * cv.u, float(cv.h)
            if x1 < 0 or x1 > cv.w:
                edge = 0.0 if x1 < 0 else float(cv.w)
                t = (edge - x0) / (x1 - x0)
                if not 0 < t <= 1:
                    continue
                x1, y1 = edge, hy + (cv.h - hy) * t
            out.append(f'<path d="M{_n(x0)},{_n(hy)} L{_n(x1)},{_n(y1)}" stroke="{color("floor")}" stroke-width="{_n(2 * cv.u)}"/>')
        y, gap = hy, 18 * cv.u
        while y + gap < cv.h:                  # horizontal lines, spacing grows towards the viewer
            y += gap
            gap *= 1.35
            out.append(f'<path d="M0,{_n(y)} L{cv.w},{_n(y)}" stroke="{color("floor")}" stroke-width="{_n(2 * cv.u)}"/>')
    elif pat == "blueprint":                   # BP: drafting grid (minor lines, heavier every 4th) + an inner border
        step = bg.get("step", 32) * cv.u
        for vertical in (True, False):
            n, pos, limit = 0, 0.0, (cv.w if vertical else cv.h)
            while pos <= limit:
                major = n % 4 == 0
                d = f"M{_n(pos)},0 L{_n(pos)},{cv.h}" if vertical else f"M0,{_n(pos)} L{cv.w},{_n(pos)}"
                out.append(f'<path d="{d}" stroke="{color("grid_major" if major else "grid")}" '
                           f'stroke-width="{_n((3 if major else 1.5) * cv.u)}"/>')
                pos += step
                n += 1
        m = 24 * cv.u
        out.append(f'<rect x="{_n(m)}" y="{_n(m)}" width="{_n(cv.w - 2 * m)}" height="{_n(cv.h - 2 * m)}" fill="none" '
                   f'stroke="{color("grid_major")}" stroke-width="{_n(4 * cv.u)}"/>')
    elif pat == "chalkboard":                  # CB: soft chalk-dust smudges (flat fills, no filters) + a wooden frame
        u01 = lambda a, b, c: (_noise(a, b, c) + 1) / 2
        for i in range(9):
            cx, cy = cv.w * (0.1 + 0.8 * u01(i, 1, 3)), cv.h * (0.12 + 0.76 * u01(i, 2, 5))
            rx, ry = cv.w * (0.10 + 0.10 * u01(i, 3, 7)), cv.h * (0.025 + 0.03 * u01(i, 4, 9))
            ang = 12 * _noise(i, 5, 11)
            out.append(f'<ellipse cx="{_n(cx)}" cy="{_n(cy)}" rx="{_n(rx)}" ry="{_n(ry)}" fill="{color("dust")}" '
                       f'transform="rotate({_n(ang)} {_n(cx)} {_n(cy)})"/>')
        t = 22 * cv.u
        for x, y, w, h in ((0, 0, cv.w, t), (0, cv.h - t, cv.w, t), (0, 0, t, cv.h), (cv.w - t, 0, t, cv.h)):
            out.append(f'<rect x="{_n(x)}" y="{_n(y)}" width="{_n(w)}" height="{_n(h)}" fill="{color("wood")}"/>')
    elif pat == "dots":                        # IT: quiet dot matrix (one path of round-capped dots)
        step = bg.get("step", 48) * cv.u
        segs = []
        y = step / 2
        while y < cv.h:
            x = step / 2
            while x < cv.w - 1:
                segs.append(f"M{_n(x)},{_n(y)} L{_n(x + 0.1)},{_n(y)}")
                x += step
            y += step
        out.append(f'<path d="{" ".join(segs)}" stroke="{color("dot")}" stroke-width="{_n(6 * cv.u)}" '
                   f'stroke-linecap="round" fill="none"/>')
    else:
        return None
    return doc(cv, "".join(out), background=False, fullframe=True)
