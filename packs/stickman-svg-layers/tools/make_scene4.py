#!/usr/bin/env python3
"""Scene 4 keyframes (A1 light stickman, 1920x1080, text-free), built from named layers.

Same conventions as scenes 1-3: animated layers are also written as separate transparent
full-frame SVGs in ../layers/ and left out of each shot's `_base.svg`.
Run: python3 make_scene4.py -> ../svg/s4_*.svg, ../layers/s4_*_<layer>.svg
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_scene2 import floor, layer_svg, standing  # noqa: E402
from make_svgs import BG, BLUE, INK, SW, circle, path, rect, svg  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def desk():
    return (path([(1050, 620), (1650, 620)]) + path([(1090, 620), (1090, 860)]) + path([(1610, 620), (1610, 860)]))


def shot_4_1():
    x0 = 900
    me = standing(x0, [[(990, 470), (1085, 608)], [(860, 470), (850, 540)]],
                  [[(x0 + 30, 710), (x0 + 30, 860)], [(x0 - 30, 710), (x0 - 30, 860)]])
    barbell = (path([(420, 806), (780, 806)], INK, 12) + rect(406, 756, 24, 100, INK, SW, BG)
               + rect(770, 756, 24, 100, INK, SW, BG))
    cloth = rect(1050, 596, 80, 24, INK, 6, BG, rx=8)
    clean = path([(1050, 620), (1650, 620)], BLUE, SW)
    return [("base", floor() + desk() + me, False), ("barbell", barbell, True),
            ("cloth", cloth, True), ("desk_clean", clean, True)]


def shot_4_2():
    x0 = 760
    me = standing(x0, [[(850, 470), (960, 525)], [(690, 470), (680, 545)]],
                  [[(x0 + 30, 710), (x0 + 30, 860)], [(x0 - 30, 710), (x0 - 30, 860)]])
    bubble = rect(1040, 230, 560, 260, BLUE, SW, BG, rx=40) + path([(1090, 490), (985, 565), (1150, 490)], BLUE, SW, fill=BG)
    dots = "".join(circle(cx, 360, 14, BLUE, 4, fill=BLUE) for cx in (1250, 1320, 1390))
    return [("base", floor() + me, False), ("bubble", bubble, True), ("dots", dots, True)]


SHOTS = {"s4_1_wipe_desk": shot_4_1, "s4_2_hand_over": shot_4_2}

if __name__ == "__main__":
    (ROOT / "svg").mkdir(exist_ok=True)
    (ROOT / "layers").mkdir(exist_ok=True)
    for name, fn in SHOTS.items():
        layers = fn()
        (ROOT / "svg" / f"{name}.svg").write_text(svg("".join(b for _, b, _ in layers)), encoding="utf-8")
        (ROOT / "layers" / f"{name}_base.svg").write_text(svg("".join(b for _, b, a in layers if not a)), encoding="utf-8")
        for lname, body, anim in layers:
            if anim:
                (ROOT / "layers" / f"{name}_{lname}.svg").write_text(layer_svg(body), encoding="utf-8")
        print(name, [("*" if a else "") + n for n, _, a in layers])
