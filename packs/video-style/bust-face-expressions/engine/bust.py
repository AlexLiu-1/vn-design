"""The flat bust with a parametric face and head actions (yaw / pitch / roll), drawn from the pack's own character SVGs.

  python3 -m engine.bust --out DIR        contact sheet: 6 expressions, a blend, head turns, nods and a tilt (SVG + PNG)

Head actions: roll tilts the whole head about the neck; yaw (turn) and pitch (nod) move and squash the face and the hair locks
over the skull like a sphere, and hide the far ear. They are approximations for small angles (|yaw| <= 45, |pitch| <= 30).
"""
from __future__ import annotations

import argparse
import logging
import math
import re
import sys
from pathlib import Path

from . import render
from .arms import ArmState, arm_svg
from .face import EXPRESSIONS, Face, face_svg, mix

ROOT = Path(__file__).resolve().parent.parent
PIVOT = (300.0, 440.0)                       # the neck, in design space
FACE_C = (300.0, 285.0)                      # where the face is centred
RX, RY = 100.0, 100.0                        # how far the face slides over the skull per sin(angle)
BG = "#1B2644"
log = logging.getLogger("bust")
CHARACTER_FILES = {"hairBack.svg": "character-hair-back.svg", "body.svg": "character-body.svg", "head.svg": "character-head.svg"}


def _parts(name: str) -> list[str]:
    svg = (ROOT / "reusable" / CHARACTER_FILES[name]).read_text(encoding="utf-8")
    return re.findall(r"<(?:ellipse|path)\b[^>]*/>", svg)


def _face_matrix(yaw: float, pitch: float, k: float = 1.0) -> str:
    """A transform that slides a layer over the skull: `k` = 1 for the face, less for things nearer the skull's edge."""
    cy, cp = math.cos(math.radians(yaw)), math.cos(math.radians(pitch))
    dx, dy = RX * math.sin(math.radians(yaw)) * k, RY * math.sin(math.radians(pitch)) * k
    return f'translate({FACE_C[0] + dx:.1f} {FACE_C[1] + dy:.1f}) scale({cy:.4f} {cp:.4f}) translate({-FACE_C[0]} {-FACE_C[1]})'


def bust_svg(face: Face, yaw: float = 0.0, pitch: float = 0.0, roll: float = 0.0, wrap: bool = True,
             arms: dict[str, ArmState] | None = None, ratio: float | None = None) -> str:
    """The bust in design space (viewBox 40 0 520 700). yaw + = face toward the viewer's right, pitch + = nodding down, roll + = clockwise."""
    hair_back, = _parts("hairBack.svg")
    neck, sweater = _parts("body.svg")
    ear_l, ear_r, skin, *locks = _parts("head.svg")
    shift = RX * math.sin(math.radians(yaw)) * 0.25
    ears = ""
    if yaw <= 8:                                              # the ear that turns away is hidden
        ears += ear_l
    if yaw >= -8:
        ears += ear_r
    head = (f'<g transform="rotate({roll:g} {PIVOT[0]:g} {PIVOT[1]:g})">'
            f'<g transform="translate({shift:.1f} 0)">{hair_back}</g>'
            f'{ears}{skin}<g transform="{_face_matrix(yaw, pitch)}">{face_svg(face)}</g>{"".join(locks)}</g>')
    # the neck and the sweater go over the hair at the back, so they are drawn after hairBack but before the skull
    inner = f'{hair_back_first(hair_back, shift, roll)}{neck}{sweater}' + head.replace(f'<g transform="translate({shift:.1f} 0)">{hair_back}</g>', "", 1)
    inner += "".join(arm_svg(a, st) for a, st in (arms or {}).items())      # hands are in front of the face
    if not wrap:
        return inner
    x0, y0, w, h = view_box(ratio)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:g} {y0:g} {w:g} {h:g}" width="{w:g}" height="{h:g}">'
            f'<rect x="{x0:g}" y="{y0:g}" width="{w:g}" height="{h:g}" fill="{BG}"/>{inner}</svg>')


def view_box(ratio: float | None) -> tuple[float, float, float, float]:
    """(x, y, w, h) of the picture: the bust box (40, 0, 520, 700) by default, widened (16:9) or made taller (9:16) around the same centre."""
    if ratio is None:
        return 40.0, 0.0, 520.0, 700.0
    h, w = (700.0, 700.0 * ratio) if ratio >= 520 / 700 else (520.0 / ratio, 520.0)
    return 300.0 - w / 2, 660.0 - h, w, h


def hair_back_first(hair_back: str, shift: float, roll: float) -> str:
    return f'<g transform="rotate({roll:g} {PIVOT[0]:g} {PIVOT[1]:g})"><g transform="translate({shift:.1f} 0)">{hair_back}</g></g>'


# --- the contact sheet -------------------------------------------------------------------------------------------------------

CELL_W, CELL_H, COLS = 190.0, 258.0, 7
LABEL = 'font-family="Helvetica,Arial,sans-serif" font-size="13" fill="#AEB8D6" text-anchor="middle"'
ROW_LABEL = 'font-family="Helvetica,Arial,sans-serif" font-size="14" fill="#FFFFFF"'
PITCH = CELL_H + 44


def _cell(face: Face, col: int, row: int, label: str, arms: dict[str, ArmState] | None = None, **head: float) -> str:
    x, y = col * CELL_W, 36 + row * PITCH + 20
    return (f'<g transform="translate({x:g} {y:g}) scale({CELL_W / 520:.4f})"><g transform="translate(-40 0)">'
            f'{bust_svg(face, wrap=False, arms=arms, **head)}</g></g>'
            f'<text x="{x + CELL_W / 2:g}" y="{y + CELL_H + 15:g}" {LABEL}>{label}</text>')


def sheet() -> str:
    n = list(EXPRESSIONS.items())
    neutral, smile, think = EXPRESSIONS["neutral"], EXPRESSIONS["smile"], EXPRESSIONS["think"]
    rows: list[tuple[str, list[tuple[Face, str, dict]]]] = [
        ("Expressions (14, front view)", [(f, k, {}) for k, f in n[:7]]),
        ("", [(f, k, {}) for k, f in n[7:]]),
        ("neutral -> surprise (blended step by step, not a cut)", [(mix(neutral, EXPRESSIONS["surprise"], k / 6), f"{k / 6:.2f}", {}) for k in range(7)]),
        ("Head turn yaw (negative = face toward the left of the picture) and tilt roll", [(neutral, f"{a:+d}°", {"yaw": float(a)}) for a in (-40, -20, 0, 20, 40)]
         + [(smile, "roll +9°", {"roll": 9.0}), (think, "turn+down+tilt", {"yaw": 22.0, "pitch": 8.0, "roll": -6.0})]),
        ("Nod pitch (negative = head up, positive = head down)", [(neutral, f"{a:+d}°", {"pitch": float(a)}) for a in (-18, -9, 0, 10, 20)]),
        ("Gestures (the character's left hand = right of the picture)", [
            (smile, "wave", {"arms": {"r": ArmState("wave", 1.0, 0.1)}}),
            (think, "chin", {"arms": {"r": ArmState("chin", 1.0)}}),
            (EXPRESSIONS["fear"], "mouth", {"arms": {"r": ArmState("mouth", 1.0)}}),
            (EXPRESSIONS["shy"], "cheek", {"arms": {"r": ArmState("cheek", 1.0)}}),
            (EXPRESSIONS["surprise"], "cheeks, both hands", {"arms": {"l": ArmState("cheek", 1.0), "r": ArmState("cheek", 1.0)}}),
            (EXPRESSIONS["smirk"], "point", {"arms": {"r": ArmState("point", 1.0)}}),
            (EXPRESSIONS["wink"], "left hand wave", {"arms": {"l": ArmState("wave", 1.0, 0.1)}})]),
    ]
    body = ""
    for r, (title, cells) in enumerate(rows):
        if title:
            body += f'<text x="8" y="{36 + r * PITCH + 14:g}" {ROW_LABEL}>{title}</text>'
        for c, (face, label, head) in enumerate(cells):
            body += _cell(face, c, r, label, **head)
    h = 36 + len(rows) * PITCH + 6
    w = CELL_W * COLS
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" width="{w:g}" height="{h:g}"><rect width="{w:g}" height="{h:g}" fill="{BG}"/>{body}</svg>'


def main(argv: list[str]) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--png-width", type=int, default=2400)
    a = ap.parse_args(argv)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    p = out / "bust-sheet.svg"
    p.write_text(sheet(), encoding="utf-8")
    render.svg_to_png(p, p.with_suffix(".png"), a.png_width)
    log.info("wrote %s (+png)", p)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
