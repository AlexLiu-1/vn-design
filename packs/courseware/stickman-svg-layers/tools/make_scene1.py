#!/usr/bin/env python3
"""Scene 1 keyframes rebuilt from named layers (same pictures as make_svgs.py).

Layers marked animated are also written as separate transparent full-frame SVGs in ../layers/
(same viewBox, so each sits exactly in place as a VN overlay) and are left out of the shot's
`_base.svg`. Motion goes on those element layers only, never on the whole frame.

Run: python3 make_scene1.py  -> ../svg/s1_*.svg (composites), ../layers/s1_*_<layer>.svg
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_scene2 import layer_svg  # noqa: E402
from make_svgs import (ARMS_ON_DESK, ARMS_ON_HEAD, HEAD, RED, SW, arrow, clock_hands,  # noqa: E402
                       icon_bell, icon_chat, icon_phone, icon_window, path, rect, room,
                       seated, sticky, svg)

ROOT = Path(__file__).resolve().parent.parent


def shot_1_1():
    return [("base", room(hands=False) + seated(ARMS_ON_DESK), False),
            ("clock_hands", clock_hands(), True)]


def shot_1_2():
    bx, by, bw, bh = 550, 190, 180, 80
    outline = rect(bx, by, bw, bh, RED, SW, rx=12) + rect(bx + bw, by + 24, 18, 32, RED, SW, rx=4)
    cell = f'<rect x="{bx + 14}" y="{by + 14}" width="38" height="{bh - 28}" rx="4" fill="{RED}"/>'
    return [("base", room() + seated(ARMS_ON_HEAD), False),
            ("battery", outline, True), ("cell", cell, True)]


def shot_1_3():
    return [("base", room(clock=False) + seated(ARMS_ON_DESK), False),
            ("pull_phone", arrow((602, 366), (440, 256)) + icon_phone(380, 205), True),
            ("pull_chat", arrow((684, 356), (880, 236)) + icon_chat(960, 190), True),
            ("pull_bell", arrow((696, 402), (940, 412)) + icon_bell(1030, 400), True),
            ("pull_window", arrow((588, 420), (400, 470)) + icon_window(300, 490), True)]


def shot_1_4():
    hx, _ = HEAD
    phone = rect(960, 444, 92, 152, RED, SW, rx=12) + path([(986, 560), (1026, 560)], RED, 7)
    gaze = "".join(path(p, RED, 6) for p in [[(716, 392), (806, 424)], [(722, 418), (812, 446)], [(716, 444), (806, 468)]])
    return [("base", room(clock=False) + seated(ARMS_ON_DESK), False),
            ("phone", phone, True), ("gaze", gaze, True), ("note", sticky(hx, 338, 104, -10), True)]


def shot_1_5():
    tape = '<g transform="translate(960 244) rotate(-6)"><rect x="-90" y="-26" width="180" height="52" fill="#E5262D"/></g>'
    return [("note", sticky(960, 520, 560, -6, RED, 12), True), ("tape", tape, True)]


SHOTS = {"s1_1_desk": shot_1_1, "s1_2_battery": shot_1_2, "s1_3_pulled": shot_1_3,
         "s1_4_phone_note": shot_1_4, "s1_5_note_closeup": shot_1_5}

if __name__ == "__main__":
    (ROOT / "svg").mkdir(exist_ok=True)
    (ROOT / "layers").mkdir(exist_ok=True)
    for name, fn in SHOTS.items():
        layers = fn()
        (ROOT / "svg" / f"{name}.svg").write_text(svg("".join(b for _, b, _ in layers)), encoding="utf-8")
        base = "".join(b for _, b, anim in layers if not anim)
        (ROOT / "layers" / f"{name}_base.svg").write_text(svg(base), encoding="utf-8")  # white canvas when empty
        for lname, body, anim in layers:
            if anim:
                (ROOT / "layers" / f"{name}_{lname}.svg").write_text(layer_svg(body), encoding="utf-8")
        print(name, [("*" if a else "") + n for n, _, a in layers])

    # Clock hands that must ROTATE: tight 200x200 layers with the pivot at the exact centre, so VN's
    # rotation (around the overlay centre) turns them about the clock. Place the overlay at the clock:
    # frame x=(1380-100)/1920, y=(260-100)/1080, width=200/1920, height=200/1080.
    tight = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 200 200" width="200" height="200">{}</svg>\n'
    (ROOT / "layers" / "s1_1_desk_clock_minute.svg").write_text(tight.format(path([(0, 0), (0, -50)])), encoding="utf-8")
    (ROOT / "layers" / "s1_1_desk_clock_hour.svg").write_text(tight.format(path([(0, 0), (40, 25)])), encoding="utf-8")
    print("tight clock hands written")
