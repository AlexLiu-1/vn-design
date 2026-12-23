"""A parametric face for the flat bust (design space of reusable/character-*.svg: the head centre is x=300, the eyes sit at y=234).

An expression is a handful of numbers, not a picture, so two expressions can be blended (an in-between face for a smooth
change) and a head action can be applied on top (engine/bust.py). Colours and shapes are those of reusable/expression-*.svg.
"""
from __future__ import annotations

from dataclasses import dataclass, fields, replace

DARK, BROW, MOUTH, TONGUE, BLUSH, SKIN, TEETH = "#2E1A0F", "#6B4226", "#8E2F3B", "#E9737F", "#F28B9C", "#F2C4A3", "#FFFFFF"
CX = 300.0                                                   # centre line of the face
EYE_X, EYE_Y = (252.0, 348.0), 234.0
BROW_X = ((222.0, 280.0), (320.0, 378.0))                    # (outer, inner) of the left brow, (inner, outer) of the right one
BROW_Y = 192.0
MOUTH_Y = 332.0


@dataclass(frozen=True)
class Face:
    """All numbers are px in design space; 0 is the neutral face."""
    eye_h: float = 1.0          # eye height factor: 1 normal, 1.3 wide open, 0.2 nearly shut
    gaze_x: float = 0.0         # where the eyes look (px, + = viewer's right)
    gaze_y: float = 0.0         # (px, + = down)
    lid: float = 0.0            # share of the eye the upper lid covers (0-1)
    lid_tilt: float = 0.0       # + angry (inner end lower), - sad (outer end lower)
    brow_y: float = 0.0         # both brows up (-) or down (+)
    brow_l: float = 0.0         # left brow extra offset
    brow_r: float = 0.0         # right brow extra offset
    brow_tilt: float = 0.0      # inner end lower (+, angry) or higher (-, sad / worried), px
    mouth_w: float = 34.0       # half width
    mouth_dx: float = 0.0       # shift of the whole mouth
    skew: float = 0.0           # the viewer's-right corner goes up and the left one down by this much (a smirk)
    wink_l: float = 0.0         # 0-1: how shut the viewer's-left eye is
    wink_r: float = 0.0         # 0-1: how shut the viewer's-right eye is
    corner: float = 0.0         # corner height relative to the mouth line (- = corners up)
    up: float = 3.0             # middle of the upper lip relative to the corners (- = up)
    low: float = 3.0            # middle of the lower lip relative to the corners (+ = down); low - up < 4 means a closed mouth
    teeth: float = 0.0          # 1 = a white strip of teeth under the upper lip
    tongue: float = 0.0         # 1 = a tongue at the bottom of an open mouth
    blush: float = 0.0          # 0-1 opacity of the cheeks


def mix(a: Face, b: Face, k: float) -> Face:
    """Blend two faces (k = 0 gives a, k = 1 gives b)."""
    k = min(1.0, max(0.0, k))
    return Face(**{f.name: getattr(a, f.name) + (getattr(b, f.name) - getattr(a, f.name)) * k for f in fields(Face)})


EXPRESSIONS: dict[str, Face] = {
    "neutral": Face(),
    "smile": Face(eye_h=0.82, brow_y=-4, mouth_w=56, corner=-6, up=0, low=32, teeth=1, blush=0.35),
    "surprise": Face(eye_h=1.3, brow_y=-20, mouth_w=21, corner=30, up=-28, low=29),
    "pain": Face(eye_h=0.78, lid=0.3, lid_tilt=-1.0, brow_y=3, brow_tilt=-12, mouth_w=36, corner=8, up=-7, low=-7),
    "angry": Face(eye_h=0.9, lid=0.32, lid_tilt=1.0, brow_y=6, brow_tilt=15, mouth_w=46, corner=8, up=-6, low=-6),
    "think": Face(gaze_x=9, gaze_y=-9, brow_l=-16, brow_r=2, brow_tilt=-3, mouth_w=24, mouth_dx=16, corner=-1, up=4, low=4),
    "sad": Face(eye_h=0.85, gaze_y=5, lid=0.22, lid_tilt=-1.0, brow_y=2, brow_tilt=-14, mouth_w=30, corner=10, up=-9, low=-9),
    "fear": Face(eye_h=1.35, brow_y=-14, brow_tilt=-10, mouth_w=38, corner=14, up=-4, low=22),
    "disgust": Face(eye_h=0.8, lid=0.25, lid_tilt=0.5, brow_l=4, brow_r=-4, brow_tilt=8, mouth_w=36, corner=6, up=-12, low=-2, teeth=1),
    "laugh": Face(eye_h=0.25, brow_y=-6, mouth_w=64, up=0, low=48, teeth=1, tongue=1, blush=0.4),
    "wink": Face(eye_h=0.85, brow_y=-3, wink_r=1.0, mouth_w=52, corner=-6, mouth_dx=6, skew=4, up=0, low=28, teeth=1, blush=0.3),
    "smirk": Face(eye_h=0.9, brow_r=-8, mouth_w=32, mouth_dx=8, skew=7, up=4, low=4),
    "sleepy": Face(eye_h=0.5, lid=0.45, brow_y=5, mouth_w=26, up=-1, low=-1),
    "shy": Face(gaze_x=-4, gaze_y=8, brow_y=-2, brow_tilt=-5, mouth_w=26, corner=-4, up=6, low=6, blush=1.0),
}

DESCRIBE: dict[str, str] = {
    "neutral": "neutral: brows flat, eyes naturally open, lips lightly closed",
    "smile": "smile: eyes slightly narrowed, brows slightly raised, mouth corners up showing teeth, cheeks flushed",
    "surprise": "surprise: brows raised high, eyes wide, mouth open in a small round O",
    "pain": "pain: inner brows pulled up and together, eyes half shut, mouth corners down and pressed",
    "angry": "angry: brows lowered and pulled in, glaring eyes with the upper lids pressed down on the inner side, mouth corners down",
    "think": "thinking: one brow raised, eyes looking up and to the right, a small mouth pulled to one side",
    "sad": "sad: inner brows up, drooping lids, gaze slightly down, mouth corners down",
    "fear": "fear: eyes very wide, brows raised and drawn together, mouth slightly open and pulled down",
    "disgust": "disgust: eyes narrowed, brows lowered, upper lip raised showing teeth, mouth corners down",
    "laugh": "laugh: eyes squeezed to lines, brows up, mouth wide open with teeth and tongue, cheeks flushed",
    "wink": "wink: one eye (viewer's right) shut, a toothy smile slightly to one side",
    "smirk": "smirk: one brow cocked, mouth closed with one corner raised",
    "sleepy": "sleepy: heavy half-closed lids, slack brows, a small loose mouth",
    "shy": "shy: eyes cast down, brows slightly raised, a small closed smile, clearly flushed cheeks",
}


def speaking(f: Face, amount: float) -> Face:
    """The face while talking: the mouth opens by `amount` (0-1) on top of whatever expression it has."""
    a = min(1.0, max(0.0, amount))
    return replace(f, low=f.low + 26.0 * a, up=f.up - 3.0 * a, mouth_w=f.mouth_w * (1.0 - 0.2 * a))


def _brow(side: int, f: Face) -> str:
    """Left (0) or right (1) brow: a round-capped line; the inner end gets the tilt."""
    (x0, x1) = BROW_X[side]
    inner, outer = (x1, x0) if side == 0 else (x0, x1)
    y = BROW_Y + f.brow_y + (f.brow_l if side == 0 else f.brow_r)
    yi, yo = y + f.brow_tilt, y - f.brow_tilt * 0.3
    return f'<path d="M{outer:g} {yo:.1f}L{inner:g} {yi:.1f}" stroke="{BROW}" stroke-width="8" stroke-linecap="round"/>'


def _eye(side: int, f: Face) -> str:
    cx = EYE_X[side] + f.gaze_x
    cy = EYE_Y + f.gaze_y
    ry = max(2.5, 14.0 * f.eye_h * (1.0 - 0.9 * (f.wink_l if side == 0 else f.wink_r)))
    rx = 11.0 * (1.0 + (f.eye_h - 1.0) * 0.3)
    out = f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" fill="{DARK}"/>'
    if f.lid > 0.01:                                          # a skin-coloured lid over the top of the eye, slanted by lid_tilt
        top = EYE_Y + f.gaze_y - 14.0 * max(f.eye_h, 1.0) - 6
        cover = cy - ry + f.lid * 2 * ry
        s = 9.0 * f.lid_tilt
        inner_is_right = side == 0
        y_in, y_out = cover + s, cover - s
        y_l, y_r = (y_out, y_in) if inner_is_right else (y_in, y_out)
        out += (f'<path d="M{cx - rx - 6:.1f} {top:.1f}L{cx + rx + 6:.1f} {top:.1f}L{cx + rx + 6:.1f} {y_r:.1f}L{cx - rx - 6:.1f} {y_l:.1f}Z" '
                f'fill="{SKIN}"/>')
    return out


def _mouth(f: Face) -> str:
    cx = CX + f.mouth_dx
    xl, xr = cx - f.mouth_w, cx + f.mouth_w
    yc = MOUTH_Y + f.corner
    yr, yl = yc - f.skew, yc + f.skew                          # corner heights: skew > 0 lifts the viewer's-right one (y points down)
    if f.low - f.up < 4.0:                                    # closed: one curved line
        mid = (f.up + f.low) / 2
        return (f'<path d="M{xl:.1f} {yl:.1f}Q{cx:.1f} {yc + 2 * mid:.1f} {xr:.1f} {yr:.1f}" stroke="{MOUTH}" stroke-width="8" '
                f'fill="none" stroke-linecap="round"/>')
    s = min(0.33, f.mouth_w / 200.0) * 2 * f.mouth_w                  # control points: straight down at the corners when narrow (an O)
    cu, cl = yc + f.up * 4 / 3, yc + f.low * 4 / 3
    d = (f"M{xl:.1f} {yl:.1f}C{xl + s:.1f} {cu:.1f} {xr - s:.1f} {cu:.1f} {xr:.1f} {yr:.1f}"
         f"C{xr - s:.1f} {cl:.1f} {xl + s:.1f} {cl:.1f} {xl:.1f} {yl:.1f}Z")
    out = f'<path d="{d}" fill="{MOUTH}"/>'
    if f.tongue > 0.01:
        out += f'<ellipse cx="{cx:.1f}" cy="{yc + f.low * 0.82:.1f}" rx="{f.mouth_w * 0.5:.1f}" ry="12" fill="{TONGUE}" opacity="{min(1.0, f.tongue):.2f}"/>'
    if f.teeth > 0.01:
        t = f.mouth_w * 0.78
        out += (f'<path d="M{cx - t:.1f} {yc + 6:.1f}Q{cx:.1f} {yc + 2 * f.up + 22:.1f} {cx + t:.1f} {yc + 6:.1f}L{cx + t:.1f} {yc + 14:.1f}'
                f'Q{cx:.1f} {yc + 2 * f.up + 30:.1f} {cx - t:.1f} {yc + 14:.1f}Z" fill="{TEETH}" opacity="{min(1.0, f.teeth):.2f}"/>')
    return out


def face_svg(f: Face) -> str:
    """The face as SVG elements in design space (no wrapper)."""
    cheeks = ""
    if f.blush > 0.01:
        cheeks = "".join(f'<ellipse cx="{x}" cy="306" rx="26" ry="15" fill="{BLUSH}" opacity="{min(1.0, f.blush):.2f}"/>' for x in (222, 378))
    return cheeks + _eye(0, f) + _eye(1, f) + _brow(0, f) + _brow(1, f) + _mouth(f)


def with_(f: Face, **kw: float) -> Face:
    return replace(f, **kw)
