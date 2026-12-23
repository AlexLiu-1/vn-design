#!/usr/bin/env python3
"""Scene 1 keyframes for the A1 (light) stickman video, text-free SVG at 1920x1080.

Run: python3 make_svgs.py   (writes ../svg/s1_*.svg)
Rules from the style pack: pure white canvas, one black line weight, hollow round head,
no face, exactly two arms and two legs, <= 3 accent colours (red = distraction, blue = focus).
All text (labels, captions) is added later as VN text items, never inside the SVG.
"""
from pathlib import Path

W, H = 1920, 1080
INK, RED, BLUE, BG = "#000000", "#E5262D", "#1F5BFF", "#FFFFFF"
SW = 8          # figure and prop line weight
SWT = 6         # thin helper lines (floor, ticks)

HEAD = (640, 400)
HEAD_R = 52
HIP = (640, 648)


def path(pts, color=INK, sw=SW, dash=None, close=False, fill="none"):
    d = "M" + " L".join(f"{x},{y}" for x, y in pts) + (" Z" if close else "")
    extra = f' stroke-dasharray="{dash}"' if dash else ""
    return (f'<path d="{d}" fill="{fill}" stroke="{color}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round"{extra}/>')


def circle(cx, cy, r, color=INK, sw=SW, fill="none"):
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}" stroke="{color}" stroke-width="{sw}"/>'


def rect(x, y, w, h, color=INK, sw=SW, fill=BG, rx=0):
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" '
            f'stroke="{color}" stroke-width="{sw}" stroke-linejoin="round"/>')


def svg(body: str) -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
            f'<rect width="{W}" height="{H}" fill="{BG}"/>{body}</svg>\n')


# ---------- scene pieces ----------
def room(papers=True, clock=True, hands=True):
    parts = [
        path([(260, 860), (1660, 860)], sw=SWT),                       # floor
        path([(860, 600), (1560, 600)]),                               # desk top
        path([(900, 600), (900, 860)]), path([(1520, 600), (1520, 860)]),
        # chair
        path([(580, 664), (700, 664)]), path([(580, 664), (580, 470)]),
        path([(590, 664), (590, 860)]), path([(690, 664), (690, 860)]),
    ]
    if papers:
        for k, (dx, w) in enumerate([(0, 220), (14, 210), (-10, 224), (18, 206), (-6, 218), (10, 212)]):
            y = 596 - 22 - k * 26
            parts.append(rect(1180 + dx, y, w, 22, sw=6))
    if clock:
        cx, cy = 1380, 260
        parts += [circle(cx, cy, 90, sw=SW)]
        for ax, ay, bx, by in [(0, -90, 0, -68), (90, 0, 68, 0), (0, 90, 0, 68), (-90, 0, -68, 0)]:
            parts.append(path([(cx + ax * .93, cy + ay * .93), (cx + bx, cy + by)], sw=SWT))
        if hands:
            parts.append(clock_hands())
    return "".join(parts)


def clock_hands():
    """Both clock hands; pivot (1380, 260). Kept separate so they can be animated alone."""
    cx, cy = 1380, 260
    return path([(cx, cy), (cx, cy - 50)]) + path([(cx, cy), (cx + 40, cy + 25)])


def seated(arms):
    """Seated stick figure in side view. `arms` = two polylines from the shoulder."""
    hx, hy = HEAD
    shoulder = (hx, hy + HEAD_R + 38)
    neck = (hx, hy + HEAD_R)
    parts = [
        circle(hx, hy, HEAD_R),
        path([neck, HIP]),                                     # torso
        path([HIP, (780, 648), (780, 860)]),                   # near leg
        path([HIP, (840, 648), (840, 860)]),                   # far leg
    ]
    for a in arms:
        parts.append(path([shoulder] + a))
    return "".join(parts)


ARMS_ON_DESK = [[(745, 560), (870, 596)], [(720, 545), (830, 598)]]
ARMS_ON_HEAD = [[(556, 524), (592, 436)], [(724, 524), (688, 436)]]


# ---------- icons (distraction sources, red) ----------
def icon_phone(cx, cy):
    return rect(cx - 36, cy - 62, 72, 124, RED, 7, rx=12) + path([(cx - 12, cy + 40), (cx + 12, cy + 40)], RED, 7)


def icon_chat(cx, cy):
    return (rect(cx - 66, cy - 42, 132, 84, RED, 7, rx=18)
            + path([(cx - 24, cy + 42), (cx - 38, cy + 74), (cx + 6, cy + 42)], RED, 7))


def icon_bell(cx, cy):
    return (path([(cx - 40, cy + 34), (cx - 40, cy - 6), (cx - 18, cy - 44), (cx + 18, cy - 44), (cx + 40, cy - 6), (cx + 40, cy + 34)],
                 RED, 7, close=True)
            + path([(cx - 56, cy + 34), (cx + 56, cy + 34)], RED, 7) + circle(cx, cy + 58, 9, RED, 6))


def icon_window(cx, cy):
    return (rect(cx - 80, cy - 56, 160, 112, RED, 7, rx=8)
            + path([(cx - 80, cy - 22), (cx + 80, cy - 22)], RED, 7)
            + circle(cx - 56, cy - 39, 5, RED, 5) + circle(cx - 38, cy - 39, 5, RED, 5))


def arrow(a, b, color=RED):
    (x1, y1), (x2, y2) = a, b
    import math
    ang = math.atan2(y2 - y1, x2 - x1)
    h = 26
    p1 = (x2 - h * math.cos(ang - .5), y2 - h * math.sin(ang - .5))
    p2 = (x2 - h * math.cos(ang + .5), y2 - h * math.sin(ang + .5))
    return path([a, b], color, SW) + path([p1, b, p2], color, SW)


def sticky(cx, cy, size, rot, color=RED, sw=SW):
    s = size / 2
    fold = size * .24
    pts = [(-s, -s), (s, -s), (s, s - fold), (s - fold, s), (-s, s)]
    note = path(pts, color, sw, close=True, fill=BG)
    foldp = path([(s, s - fold), (s - fold, s - fold), (s - fold, s)], color, sw)
    return f'<g transform="translate({cx} {cy}) rotate({rot})">{note}{foldp}</g>'


# ---------- shots ----------
def shot_1_1():
    return svg(room() + seated(ARMS_ON_DESK))


def shot_1_2():
    hx, hy = HEAD
    bx, by, bw, bh = 550, 190, 180, 80
    battery = (rect(bx, by, bw, bh, RED, SW, rx=12)
               + rect(bx + bw, by + 24, 18, 32, RED, SW, rx=4)
               + f'<rect x="{bx + 14}" y="{by + 14}" width="38" height="{bh - 28}" rx="4" fill="{RED}"/>')
    return svg(room() + seated(ARMS_ON_HEAD) + battery)


def shot_1_3():
    hx, hy = HEAD
    pulls = (
        arrow((602, 366), (440, 256)) + icon_phone(380, 205)
        + arrow((684, 356), (880, 236)) + icon_chat(960, 190)
        + arrow((696, 402), (940, 412)) + icon_bell(1030, 400)
        + arrow((588, 420), (400, 470)) + icon_window(300, 490)
    )
    return svg(room(clock=False) + seated(ARMS_ON_DESK) + pulls)


def shot_1_4():
    hx, hy = HEAD
    phone = rect(960, 444, 92, 152, RED, SW, rx=12) + path([(986, 560), (1026, 560)], RED, 7)
    gaze = "".join(path(p, RED, 6) for p in [[(716, 392), (806, 424)], [(722, 418), (812, 446)], [(716, 444), (806, 468)]])
    note = sticky(hx, 338, 104, -10)
    return svg(room(clock=False) + seated(ARMS_ON_DESK) + phone + gaze + note)


def shot_1_5():
    note = sticky(960, 520, 560, -6, RED, 12)
    tape = '<g transform="translate(960 244) rotate(-6)"><rect x="-90" y="-26" width="180" height="52" fill="#E5262D"/></g>'
    return svg(note + tape)


SHOTS = {"s1_1_desk": shot_1_1, "s1_2_battery": shot_1_2, "s1_3_pulled": shot_1_3,
         "s1_4_phone_note": shot_1_4, "s1_5_note_closeup": shot_1_5}

if __name__ == "__main__":
    out = Path(__file__).resolve().parent.parent / "svg"
    out.mkdir(exist_ok=True)
    for name, fn in SHOTS.items():
        (out / f"{name}.svg").write_text(fn(), encoding="utf-8")
        print("wrote", out / f"{name}.svg")
