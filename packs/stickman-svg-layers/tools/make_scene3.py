#!/usr/bin/env python3
"""Scene 3 keyframes (A1 light stickman, 1920x1080, text-free), built from named layers.

Same conventions as make_scene1/2: animated layers are also written as separate transparent
full-frame SVGs in ../layers/ and left out of each shot's `_base.svg`. The timer hand is a tight
240x240 layer with its pivot at the exact centre so VN's rotation turns it about the timer.
Timer ring centre (1380, 300): overlay frame x=(1380-120)/1920, y=(300-120)/1080, w=240/1920, h=240/1080.

Run: python3 make_scene3.py -> ../svg/s3_*.svg, ../layers/s3_*_<layer>.svg
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_scene2 import floor, layer_svg, standing  # noqa: E402
from make_svgs import BG, BLUE, INK, RED, SW, SWT, circle, path, rect, room, seated, svg  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
TC = (1380, 300)          # timer centre
TR = 110                  # timer radius


def timer_ring():
    cx, cy = TC
    return (circle(cx, cy, TR, BLUE, SW) + path([(cx, cy - TR), (cx, cy - TR - 24)], BLUE, SW)
            + path([(cx - 22, cy - TR - 24), (cx + 22, cy - TR - 24)], BLUE, SW)
            + circle(cx, cy, 8, BLUE, 4, fill=BLUE))


def timer_hand_static(deg):
    cx, cy = TC
    a = math.radians(deg)
    return path([(cx, cy), (cx + 80 * math.sin(a), cy - 80 * math.cos(a))], BLUE, SW)


def notebook():
    return rect(880, 574, 190, 22, BLUE, SW, rx=5)


WRITE_ARMS = [[(775, 570), (930, 592)], [(720, 545), (830, 598)]]
ARMS_UP = [[(560, 410), (530, 310)], [(720, 410), (750, 310)]]


def shot_3_1():
    pen = path([(922, 590), (964, 548)], BLUE, SW)
    return [("base", room(papers=False, clock=False) + seated(WRITE_ARMS) + notebook() + timer_ring(), False),
            ("pen", pen, True),
            # full-frame copy of the hand at 0 degrees, only so the composite preview shows it;
            # VN uses the tight s3_1_timer_hand.svg instead (rotation about the timer centre)
            ("timer_hand_full", timer_hand_static(0), True)]


def shot_3_2():
    cx, cy = TC
    rays = "".join(path([(cx + 140 * math.cos(a), cy + 140 * math.sin(a)), (cx + 178 * math.cos(a), cy + 178 * math.sin(a))], BLUE, 6)
                   for a in [math.radians(d) for d in range(-180, 180, 45)])
    pen_rest = path([(920, 584), (1000, 584)], BLUE, SW)
    return [("base", room(papers=False, clock=False) + seated(ARMS_UP) + notebook() + pen_rest
             + timer_ring() + timer_hand_static(300), False),
            ("ring_rays", rays, True)]


def shot_3_3():
    x0 = 760
    bar = (path([(520, 190), (1000, 190)], INK, 12) + rect(500, 130, 24, 120, INK, SW, BG)
           + rect(996, 130, 24, 120, INK, SW, BG))
    lifter = (standing(x0, [[(660, 335), (672, 196)], [(860, 335), (848, 196)]],
                       [[(700, 700), (690, 860)], [(820, 700), (830, 860)]]) + bar)

    def drop(cx, cy):
        return path([(cx, cy - 20), (cx - 9, cy + 2), (cx + 9, cy + 2)], RED, 5, close=True, fill=RED) + circle(cx, cy + 4, 9, RED, 4, fill=RED)

    sweat = drop(850, 270) + drop(872, 330) + drop(648, 262)
    cross = path([(1280, 460), (1480, 660)], RED, 16) + path([(1480, 460), (1280, 660)], RED, 16)
    return [("base", floor(), False), ("lifter", lifter, True), ("sweat", sweat, True), ("cross", cross, True)]


def shot_3_4():
    glow = path([(860, 600), (1560, 600)], BLUE, SW)
    cx, cy = 1212, 430
    check = path([(1150, 430), (1195, 475), (1275, 385)], BLUE, 14)
    rays = "".join(path([(cx + 100 * math.cos(a), cy + 100 * math.sin(a)), (cx + 136 * math.cos(a), cy + 136 * math.sin(a))], BLUE, 6)
                   for a in [math.radians(d) for d in (-150, -120, -90, -60, -30)])
    return [("base", room(papers=False, clock=False) + seated([[(745, 560), (870, 596)], [(720, 545), (830, 598)]]), False),
            ("desk_glow", glow, True), ("check", check, True), ("rays", rays, True)]


SHOTS = {"s3_1_timer_writing": shot_3_1, "s3_2_break": shot_3_2, "s3_3_barbell": shot_3_3, "s3_4_clean_calm": shot_3_4}

if __name__ == "__main__":
    (ROOT / "svg").mkdir(exist_ok=True)
    (ROOT / "layers").mkdir(exist_ok=True)
    for name, fn in SHOTS.items():
        layers = fn()
        (ROOT / "svg" / f"{name}.svg").write_text(svg("".join(b for _, b, _ in layers)), encoding="utf-8")
        base = "".join(b for _, b, anim in layers if not anim)
        (ROOT / "layers" / f"{name}_base.svg").write_text(svg(base), encoding="utf-8")
        for lname, body, anim in layers:
            if anim:
                (ROOT / "layers" / f"{name}_{lname}.svg").write_text(layer_svg(body), encoding="utf-8")
        print(name, [("*" if a else "") + n for n, _, a in layers])
    tight = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -120 240 240" width="240" height="240">{}</svg>\n'
    (ROOT / "layers" / "s3_1_timer_hand.svg").write_text(tight.format(path([(0, 0), (0, -80)], BLUE, SW)), encoding="utf-8")
    print("tight timer hand written")
