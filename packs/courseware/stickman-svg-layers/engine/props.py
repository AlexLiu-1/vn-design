"""Props and icons for the A1 stickman engine. Every prop: fn(cv, x, y, s=1.0, **args) -> SVG string.

(x, y) is the prop's anchor in canvas fractions (see each docstring); sizes are design units scaled by
s * cv.u. Line weights stay constant (A1: one weight). Register new props in PROPS at the bottom.
"""
from __future__ import annotations

import math

from .svgkit import (BG, BLUE, INK, RED, SW, SW_ICON, SW_THIN, Canvas, circle, color, curve, group,
                     path, rect, solid_rect)


def _p(cv: Canvas, x: float, y: float, s: float):
    ax, ay = cv.px(x, y)
    k = s * cv.u
    return (lambda dx, dy: (ax + dx * k, ay + dy * k)), k, ax, ay


def floor(cv, x=0.5, y=0.796, s=1.0, w=1400):
    """Floor line; anchor = centre. y 0.796 = 860 px on 1080p."""
    P, k, *_ = _p(cv, x, y, s)
    return path([P(-w / 2, 0), P(w / 2, 0)], INK, SW_THIN * cv.u)


def desk(cv, x, y, s=1.0, w=700, h=260, col="ink"):
    """Desk seen from the side; anchor = middle of the top edge."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    return (path([P(-w / 2, 0), P(w / 2, 0)], col, sw) + path([P(-w / 2 + 40, 0), P(-w / 2 + 40, h)], col, sw)
            + path([P(w / 2 - 40, 0), P(w / 2 - 40, h)], col, sw))


def desk_top(cv, x, y, s=1.0, w=700, col="blue"):
    """Only the desk top line (to recolour it as a layer)."""
    P, *_ = _p(cv, x, y, s)
    return path([P(-w / 2, 0), P(w / 2, 0)], col, SW * cv.u)


def chair(cv, x, y, s=1.0):
    """Side-view chair facing right; anchor = middle of the seat."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    return (path([P(-60, 0), P(60, 0)], INK, sw) + path([P(-60, 0), P(-60, -194)], INK, sw)
            + path([P(-50, 0), P(-50, 196)], INK, sw) + path([P(50, 0), P(50, 196)], INK, sw))


def sofa(cv, x, y, s=1.0):
    """Side-view sofa; anchor = middle of the seat top."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    return (rect(*P(-200, 0), 400 * k, 70 * k, INK, sw, BG, 14 * k) + rect(*P(-230, -170), 60 * k, 240 * k, INK, sw, BG, 20 * k)
            + path([P(-180, 70), P(-180, 110)], INK, sw) + path([P(180, 70), P(180, 110)], INK, sw))


def clock_face(cv, x, y, s=1.0, r=90, col="ink"):
    """Wall clock without hands; anchor = centre (pivot of the hands)."""
    P, k, *_ = _p(cv, x, y, s)
    out = [circle(*P(0, 0), r * k, col, SW * cv.u)]
    for a in range(0, 360, 90):
        c, si = math.cos(math.radians(a)), math.sin(math.radians(a))
        out.append(path([P(c * r * 0.93, si * r * 0.93), P(c * (r - 22), si * (r - 22))], col, SW_THIN * cv.u))
    return "".join(out)


def hand(cv, x, y, s=1.0, angle=0, length=50, col="ink"):
    """One clock or timer hand from the pivot (anchor); angle in degrees clockwise from 12 o'clock."""
    P, k, *_ = _p(cv, x, y, s)
    a = math.radians(angle)
    return path([P(0, 0), P(length * math.sin(a), -length * math.cos(a))], col, SW * cv.u)


def timer(cv, x, y, s=1.0, r=110, col="blue"):
    """Stopwatch ring with crown and centre dot (no hand); anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    return (circle(*P(0, 0), r * k, col, sw) + path([P(0, -r), P(0, -r - 24)], col, sw)
            + path([P(-22, -r - 24), P(22, -r - 24)], col, sw) + circle(*P(0, 0), 8 * k, col, 4 * cv.u, fill=col))


def mountain(cv, x, y, s=1.0, w=880, h=530, col="ink"):
    """Mountain outline; anchor = middle of the base."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    return path([P(-w / 2, 0), P(0, -h), P(w / 2, 0)], col, sw) + path([P(-w * .16, -h * .64), P(-w * .09, -h * .7), P(-w * .02, -h * .6)], col, sw)


def flag(cv, x, y, s=1.0, h=90, col="ink"):
    """Small flag on a pole; anchor = pole base."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    return path([P(0, 0), P(0, -h)], col, sw) + path([P(0, -h), P(80, -h + 22), P(0, -h + 44)], col, sw, close=True)


def step_block(cv, x, y, s=1.0, w=160, h=70, col="ink"):
    """One stair step (outline); anchor = bottom-left corner."""
    P, k, *_ = _p(cv, x, y, s)
    return rect(*P(0, -h), w * k, h * k, col, SW * cv.u, BG)


def stairs(cv, x, y, s=1.0, n=4, w=160, h=70, col="ink"):
    """n steps rising to the right; anchor = bottom-left corner of the first step."""
    out = []
    for i in range(n):
        out.append(step_block(cv, x + i * w * s * cv.u / cv.w, y, s, w, h * (i + 1), col))
    return "".join(out)


def door(cv, x, y, s=1.0, w=200, h=420, col="ink"):
    """Closed door; anchor = bottom-left corner."""
    P, k, *_ = _p(cv, x, y, s)
    return rect(*P(0, -h), w * k, h * k, col, SW * cv.u, BG) + circle(*P(w - 34, -h / 2), 10 * k, col, 6 * cv.u, fill=col)


def table(cv, x, y, s=1.0, w=300, h=160, col="ink"):
    """Small table; anchor = middle of the top edge."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    return path([P(-w / 2, 0), P(w / 2, 0)], col, sw) + path([P(-w / 2 + 30, 0), P(-w / 2 + 30, h)], col, sw) + path([P(w / 2 - 30, 0), P(w / 2 - 30, h)], col, sw)


def phone(cv, x, y, s=1.0, col="red"):
    """Upright phone; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    return rect(*P(-46, -76), 92 * k, 152 * k, col, SW * cv.u, BG, 12 * k) + path([P(-20, 40), P(20, 40)], col, SW_ICON * cv.u)


def phone_flat(cv, x, y, s=1.0, col="red"):
    """Phone lying face down; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    return rect(*P(-65, -11), 130 * k, 22 * k, col, SW * cv.u, BG, 8 * k)


def notebook(cv, x, y, s=1.0, col="blue"):
    """Notebook lying flat; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    return rect(*P(-95, -11), 190 * k, 22 * k, col, SW * cv.u, BG, 5 * k)


def pen(cv, x, y, s=1.0, angle=-45, length=60, col="blue"):
    """Pen as a short line from its tip (anchor); angle in degrees from +x."""
    P, k, *_ = _p(cv, x, y, s)
    a = math.radians(angle)
    return path([P(0, 0), P(length * math.cos(a), length * math.sin(a))], col, SW * cv.u)


def barbell(cv, x, y, s=1.0, w=480, col="ink"):
    """Barbell; anchor = centre of the bar."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    return (path([P(-w / 2, 0), P(w / 2, 0)], col, 12 * cv.u) + rect(*P(-w / 2 - 20, -60), 24 * k, 120 * k, col, sw, BG)
            + rect(*P(w / 2 - 4, -60), 24 * k, 120 * k, col, sw, BG))


def sticky(cv, x, y, s=1.0, size=104, rot=-10, col="red", sw=None):
    """Sticky note with a folded corner; anchor = centre."""
    P, k, ax, ay = _p(cv, x, y, s)
    h, f = size * k / 2, size * k * 0.24
    pts = [(-h, -h), (h, -h), (h, h - f), (h - f, h), (-h, h)]
    w = (sw or SW) * cv.u
    body = path(pts, col, w, close=True, fill=BG) + path([(h, h - f), (h - f, h - f), (h - f, h)], col, w)
    return group(body, f"translate({ax:.1f} {ay:.1f}) rotate({rot})")


def tape(cv, x, y, s=1.0, w=180, h=52, rot=-6, col="red"):
    """Strip of tape; anchor = centre."""
    P, k, ax, ay = _p(cv, x, y, s)
    return group(solid_rect(-w * k / 2, -h * k / 2, w * k, h * k, col), f"translate({ax:.1f} {ay:.1f}) rotate({rot})")


def speech_bubble(cv, x, y, s=1.0, w=560, h=260, tail=(-235, 75), col="blue"):
    """Rounded speech bubble; anchor = centre; tail = tip offset from the centre (design units)."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    tx, ty = tail
    base = h / 2
    return (rect(*P(-w / 2, -h / 2), w * k, h * k, col, sw, BG, 40 * k)
            + path([P(tx + 60, base), P(tx, ty + base), P(tx + 120, base)], col, sw, fill=BG))


def thought_bubble(cv, x, y, s=1.0, w=420, h=190, col="blue"):
    """Thought bubble with two trailing circles towards the lower left; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    return (rect(*P(-w / 2, -h / 2), w * k, h * k, col, sw, BG, 90 * k) + circle(*P(-w / 2 + 30, h / 2 + 40), 22 * k, col, sw)
            + circle(*P(-w / 2 - 10, h / 2 + 90), 12 * k, col, sw))


def dots(cv, x, y, s=1.0, n=3, gap=70, r=14, col="blue"):
    """Row of filled dots; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    off = (n - 1) * gap / 2
    return "".join(circle(*P(-off + i * gap, 0), r * k, col, 4 * cv.u, fill=col) for i in range(n))


def battery(cv, x, y, s=1.0, level=1, cells=4, col="red"):
    """Battery with `level` filled cells out of `cells`; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    sw = SW * cv.u
    out = [rect(*P(-90, -40), 180 * k, 80 * k, col, sw, BG, 12 * k), rect(*P(90, -16), 18 * k, 32 * k, col, sw, BG, 4 * k)]
    cw = (180 - 28 - (cells - 1) * 8) / cells
    for i in range(level):
        out.append(solid_rect(*P(-76 + i * (cw + 8), -26), cw * k, 52 * k, col, 4 * k))
    return "".join(out)


def brain(cv, x, y, s=1.0, col="ink"):
    """Simple brain outline (two lobes and folds); anchor = centre."""
    P, k, ax, ay = _p(cv, x, y, s)
    sw = SW * cv.u
    d = (f"M{ax-150*k:.1f},{ay+20*k:.1f} C{ax-190*k:.1f},{ay-60*k:.1f} {ax-120*k:.1f},{ay-140*k:.1f} {ax-40*k:.1f},{ay-120*k:.1f} "
         f"C{ax-10*k:.1f},{ay-170*k:.1f} {ax+90*k:.1f},{ay-160*k:.1f} {ax+110*k:.1f},{ay-100*k:.1f} "
         f"C{ax+190*k:.1f},{ay-90*k:.1f} {ax+200*k:.1f},{ay+20*k:.1f} {ax+150*k:.1f},{ay+60*k:.1f} "
         f"C{ax+130*k:.1f},{ay+130*k:.1f} {ax+30*k:.1f},{ay+140*k:.1f} {ax-10*k:.1f},{ay+100*k:.1f} "
         f"C{ax-80*k:.1f},{ay+140*k:.1f} {ax-170*k:.1f},{ay+100*k:.1f} {ax-150*k:.1f},{ay+20*k:.1f} Z")
    folds = (path([P(0, -125), P(-10, -60), P(10, 0), P(-5, 95)], col, sw)
             + curve(f"M{ax-110*k:.1f},{ay-40*k:.1f} Q{ax-70*k:.1f},{ay-10*k:.1f} {ax-100*k:.1f},{ay+40*k:.1f}", col, SW_THIN * cv.u)
             + curve(f"M{ax+110*k:.1f},{ay-40*k:.1f} Q{ax+70*k:.1f},{ay-10*k:.1f} {ax+100*k:.1f},{ay+40*k:.1f}", col, SW_THIN * cv.u))
    return curve(d, col, sw) + folds


def bell(cv, x, y, s=1.0, col="red"):
    """Alarm bell icon; anchor = centre."""
    P, k, ax, ay = _p(cv, x, y, s)
    w = SW_ICON * cv.u
    body = curve(f"M{ax-40*k:.1f},{ay+34*k:.1f} L{ax-40*k:.1f},{ay-4*k:.1f} Q{ax-40*k:.1f},{ay-46*k:.1f} {ax:.1f},{ay-46*k:.1f} "
                 f"Q{ax+40*k:.1f},{ay-46*k:.1f} {ax+40*k:.1f},{ay-4*k:.1f} L{ax+40*k:.1f},{ay+34*k:.1f} Z", col, w)
    return body + path([P(-56, 34), P(56, 34)], col, w) + circle(*P(0, 58), 9 * k, col, 6 * cv.u)


def chat(cv, x, y, s=1.0, col="red"):
    """Chat bubble icon; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    w = SW_ICON * cv.u
    return rect(*P(-66, -42), 132 * k, 84 * k, col, w, BG, 18 * k) + path([P(-24, 42), P(-38, 74), P(6, 42)], col, w)


def window(cv, x, y, s=1.0, col="red"):
    """Browser window icon; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    w = SW_ICON * cv.u
    return (rect(*P(-80, -56), 160 * k, 112 * k, col, w, BG, 8 * k) + path([P(-80, -22), P(80, -22)], col, w)
            + circle(*P(-56, -39), 5 * k, col, 5 * cv.u) + circle(*P(-38, -39), 5 * k, col, 5 * cv.u))


def phone_icon(cv, x, y, s=1.0, col="red"):
    """Small phone icon; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    w = SW_ICON * cv.u
    return rect(*P(-36, -62), 72 * k, 124 * k, col, w, BG, 12 * k) + path([P(-12, 40), P(12, 40)], col, w)


def check(cv, x, y, s=1.0, col="blue"):
    """Check mark; anchor = centre."""
    P, *_ = _p(cv, x, y, s)
    return path([P(-62, 0), P(-17, 45), P(63, -45)], col, 14 * cv.u)


def cross(cv, x, y, s=1.0, size=200, col="red"):
    """Big X; anchor = centre."""
    P, *_ = _p(cv, x, y, s)
    h = size / 2
    return path([P(-h, -h), P(h, h)], col, 16 * cv.u) + path([P(h, -h), P(-h, h)], col, 16 * cv.u)


def arrow(cv, x, y, s=1.0, to=(0.6, 0.5), col="red"):
    """Arrow from (x, y) to `to` (both fractions)."""
    x0, y0 = cv.px(x, y)
    x1, y1 = cv.px(*to)
    a = math.atan2(y1 - y0, x1 - x0)
    hl = 26 * cv.u
    p1 = (x1 - hl * math.cos(a - .5), y1 - hl * math.sin(a - .5))
    p2 = (x1 - hl * math.cos(a + .5), y1 - hl * math.sin(a + .5))
    sw = SW * cv.u
    return path([(x0, y0), (x1, y1)], col, sw) + path([p1, (x1, y1), p2], col, sw)


def rays(cv, x, y, s=1.0, r1=74, r2=110, angles=(-150, -120, -90, -60, -30), col="blue"):
    """Short radiating lines around a centre (anchor)."""
    P, *_ = _p(cv, x, y, s)
    out = []
    for d in angles:
        a = math.radians(d)
        out.append(path([P(r1 * math.cos(a), r1 * math.sin(a)), P(r2 * math.cos(a), r2 * math.sin(a))], col, SW_THIN * cv.u))
    return "".join(out)


def spark(cv, x, y, s=1.0, r=40, col="blue"):
    """Four-point spark; anchor = centre."""
    P, *_ = _p(cv, x, y, s)
    sw = SW_THIN * cv.u
    return path([P(0, -r), P(0, r)], col, sw) + path([P(-r, 0), P(r, 0)], col, sw) + path([P(-r * .5, -r * .5), P(r * .5, r * .5)], col, sw) + path([P(r * .5, -r * .5), P(-r * .5, r * .5)], col, sw)


def question_mark(cv, x, y, s=1.0, col="red"):
    """Question mark drawn as a stroke; anchor = centre."""
    P, k, ax, ay = _p(cv, x, y, s)
    d = (f"M{ax-40*k:.1f},{ay-50*k:.1f} C{ax-40*k:.1f},{ay-90*k:.1f} {ax+40*k:.1f},{ay-90*k:.1f} {ax+40*k:.1f},{ay-45*k:.1f} "
         f"C{ax+40*k:.1f},{ay-10*k:.1f} {ax:.1f},{ay-10*k:.1f} {ax:.1f},{ay+22*k:.1f}")
    return curve(d, col, 10 * cv.u) + circle(*P(0, 52), 7 * k, col, 4 * cv.u, fill=col)


def exclaim(cv, x, y, s=1.0, col="red"):
    """Exclamation mark; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    return path([P(0, -60), P(0, 20)], col, 12 * cv.u) + circle(*P(0, 52), 8 * k, col, 4 * cv.u, fill=col)


def drop(cv, x, y, s=1.0, col="red"):
    """Sweat drop; anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    return path([P(0, -20), P(-9, 2), P(9, 2)], col, 5 * cv.u, close=True, fill=col) + circle(*P(0, 4), 9 * k, col, 4 * cv.u, fill=col)


def dashed(cv, x, y, s=1.0, points=((0.6, 0.5),), col="red"):
    """Dashed line from (x, y) through `points` (fractions)."""
    pts = [cv.px(x, y)] + [cv.px(*p) for p in points]
    return path(pts, col, SW_THIN * cv.u, dash=f"{4 * cv.u:.1f} {18 * cv.u:.1f}")


def lines(cv, x, y, s=1.0, n=3, length=90, gap=24, angle=20, col="red"):
    """Short parallel lines (gaze, motion or tremble marks); anchor = start of the first line."""
    P, *_ = _p(cv, x, y, s)
    a = math.radians(angle)
    return "".join(path([P(0, i * gap), P(length * math.cos(a), i * gap + length * math.sin(a))], col, SW_THIN * cv.u) for i in range(n))


def paper_stack(cv, x, y, s=1.0, n=6, col="ink"):
    """Stack of papers; anchor = middle of the bottom."""
    P, k, *_ = _p(cv, x, y, s)
    out = []
    for i, (dx, w) in enumerate([(0, 220), (14, 210), (-10, 224), (18, 206), (-6, 218), (10, 212)][:n]):
        out.append(rect(*P(-110 + dx, -22 - i * 26), w * k, 22 * k, col, 6 * cv.u, BG))
    return "".join(out)


def room_box(cv, x, y, s=1.0, to=(0.865, 0.796), col="ink"):
    """Room outline (ceiling and side walls) from (x, y) top-left to `to` bottom-right."""
    x0, y0 = cv.px(x, y)
    x1, y1 = cv.px(*to)
    return path([(x0, y1), (x0, y0), (x1, y0), (x1, y1)], col, SW * cv.u)


def poly(cv, x, y, s=1.0, points=((0.6, 0.5), (0.6, 0.6)), col="ink", close=True, fill="none"):
    """Free shape through (x, y) and `points` (fractions): for one-off outlines such as a slice of a mountain."""
    pts = [cv.px(x, y)] + [cv.px(*p) for p in points]
    return path(pts, col, SW * cv.u, close=close, fill=fill)


def glass_card(cv, x, y, s=1.0, w=420, h=260, col="glass_edge", fill="glass"):
    """Empty glass UI card (A2.1 placeholder for screens and UI, which go on top as VN text or images); anchor = centre."""
    P, k, *_ = _p(cv, x, y, s)
    return rect(*P(-w / 2, -h / 2), w * k, h * k, col, SW_THIN * cv.u, fill, 28 * k) + path([P(-w / 2 + 30, -h / 2 + 50), P(-w / 2 + 160, -h / 2 + 50)], col, SW_THIN * cv.u)


PROPS = {f.__name__: f for f in (poly, glass_card,
    floor, desk, desk_top, chair, sofa, clock_face, hand, timer, mountain, flag, step_block, stairs, door, table,
    phone, phone_flat, notebook, pen, barbell, sticky, tape, speech_bubble, thought_bubble, dots, battery, brain,
    bell, chat, window, phone_icon, check, cross, arrow, rays, spark, question_mark, exclaim, drop, dashed, lines,
    paper_stack, room_box)}


def draw(cv: Canvas, name: str, **args) -> str:
    """Draw a registered prop; x, y, s and the prop's own arguments are keywords (omitted ones use the prop's defaults)."""
    if name not in PROPS:
        raise KeyError(f"unknown prop '{name}'; known: {', '.join(sorted(PROPS))}")
    for key in ("col", "fill"):
        if key in args:
            args[key] = color(args[key])
    return PROPS[name](cv, **args)


__all__ = ["PROPS", "draw", "INK", "RED", "BLUE"]
