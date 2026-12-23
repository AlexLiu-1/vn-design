#!/usr/bin/env python3
"""Scene 2 keyframes (A1 light stickman, 1920x1080, text-free).

Every shot is built from named layers. Layers marked animated are ALSO written as separate
transparent full-frame SVGs (same viewBox, so they sit exactly in place as VN overlays) and are
left out of the shot's `_base.svg`. Motion later goes on those element layers only:
no whole-frame entrance, exit or transition effects.

Run: python3 make_scene2.py  -> ../svg/s2_*.svg (composites), ../layers/s2_*_<layer>.svg
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_svgs import (BG, BLUE, H, HEAD, HEAD_R, HIP, INK, RED, SW, SWT, W,  # noqa: E402
                       circle, path, rect, room, seated, svg)

ROOT = Path(__file__).resolve().parent.parent


def layer_svg(body: str) -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
            f'{body}</svg>\n')


def standing(x0, arms, legs):
    parts = [circle(x0, 300, HEAD_R), path([(x0, 352), (x0, 560)])]
    parts += [path([(x0, 560)] + leg) for leg in legs]
    parts += [path([(x0, 392)] + arm) for arm in arms]
    return "".join(parts)


def floor():
    return path([(260, 860), (1660, 860)], sw=SWT)


# ---------- shot 2.1: face-down phone drains the head ----------
def shot_2_1():
    desk_arms = [[(745, 560), (870, 596)], [(720, 545), (830, 598)]]
    phone = rect(1000, 576, 130, 22, RED, SW, rx=8)
    drain = path([(1050, 560), (980, 470), (860, 420), (708, 404)], RED, 6, dash="4 18")
    return [("base", room(clock=False) + seated(desk_arms), False),
            ("phone", phone, True), ("drain", drain, True)]


# ---------- shot 2.2: hand over mouth, eyes on the phone ----------
def shot_2_2():
    hand_mouth = [[(748, 508), (694, 428)], [(720, 545), (830, 598)]]
    phone = rect(1000, 576, 130, 22, RED, SW, rx=8)
    gaze = "".join(path(p, RED, 6) for p in [[(722, 396), (812, 440)], [(724, 418), (814, 462)], [(720, 440), (810, 484)]])
    return [("base", room(clock=False) + seated(hand_mouth) + phone, False), ("gaze", gaze, True)]


# ---------- shot 2.3: carry the phone to the door ----------
def shot_2_3():
    x0 = 1000
    door = rect(1480, 440, 200, 420, INK, SW) + circle(1646, 660, 10, INK, 6, fill=INK)
    walker = (standing(x0, [[(x0 + 60, 470), (x0 + 120, 432)], [(x0 - 45, 470), (x0 - 85, 525)]],
                       [[(x0 + 45, 712), (x0 + 75, 860)], [(x0 - 45, 712), (x0 - 85, 860)]])
              + rect(x0 + 112, 368, 52, 88, RED, 6, rx=9))
    return [("base", floor() + door, False), ("walker", walker, True)]


# ---------- shot 2.4: phone in the other room, door shut ----------
def shot_2_4():
    x0 = 700
    wall = (path([(260, 150), (1660, 150)]) + path([(260, 150), (260, 860)]) + path([(1660, 150), (1660, 860)])
            + path([(940, 150), (940, 480)]) + path([(1060, 150), (1060, 480)]) + path([(940, 480), (1060, 480)])
            + path([(940, 480), (940, 860)]) + path([(1060, 480), (1060, 860)]))
    me = standing(x0, [[(745, 470), (752, 545)], [(655, 470), (648, 545)]],
                  [[(x0 + 34, 710), (x0 + 34, 860)], [(x0 - 34, 710), (x0 - 34, 860)]])
    table = path([(1280, 700), (1580, 700)]) + path([(1310, 700), (1310, 860)]) + path([(1550, 700), (1550, 860)])
    phone = rect(1360, 676, 130, 22, RED, SW, rx=8)
    door = rect(940, 480, 120, 380, INK, SW, fill=BG) + circle(1034, 680, 10, INK, 6, fill=INK)
    return [("base", floor() + wall + me + table, False), ("phone", phone, True), ("door", door, True)]


# ---------- shot 2.5: clean desk, one notebook ----------
def shot_2_5():
    write_arms = [[(775, 570), (930, 592)], [(720, 545), (830, 598)]]
    notebook = rect(880, 574, 190, 22, BLUE, SW, rx=5)
    pen = path([(922, 590), (964, 548)], BLUE, SW)
    rays = "".join(path([(970 + r1 * math.cos(a), 500 + r1 * math.sin(a)), (970 + r2 * math.cos(a), 500 + r2 * math.sin(a))], BLUE, 6)
                   for a in [math.radians(d) for d in (-150, -120, -90, -60, -30)] for r1, r2 in [(74, 110)])
    return [("base", room(papers=False, clock=False) + seated(write_arms) + notebook, False),
            ("pen", pen, True), ("rays", rays, True)]


SHOTS = {"s2_1_phone_drain": shot_2_1, "s2_2_hold_back": shot_2_2, "s2_3_carry_phone": shot_2_3,
         "s2_4_door_shut": shot_2_4, "s2_5_clean_desk": shot_2_5}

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
