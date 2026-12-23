"""Linework stick-figure kit: a slender hand-drawn figure with expressive faces (standard library only).

  python engine/linework_fig.py --out reusable/figure-library --lean   # what a project uses directly (this is what the pack ships): no still copies, no sheets
  python engine/linework_fig.py --out <folder>                          # everything: still copies, poses/, and the contact sheets (svg) in <pack>/sheets (or --sheets <folder>)
  (macOS: python3; Windows: python or py -3)

Design rules (see style-card.md):
  * single-line torso and limbs, thick slightly irregular pen line, small oval hands and feet
  * head about 1/4.5 of the standing height; two curved hair tufts on top
  * tiny close-set solid black vertical-oval eyes; brows and mouth carry the emotion
  * no filled torso, no cartoon eyes, no shading
Coordinates are design units on a 1920x1080 canvas (1 unit = 1 px at 1080p).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import sys
from pathlib import Path

INK = "#2B2B2B"
PAPER = "#FDFDFC"
RED = "#EC4338"
BLUE = "#6FA8DC"
YEL = "#FFF3B0"     # sticky-note yellow
GREEN = "#3FA36C"
GREY = "#8A8A8A"
LIMB = 0.9            # limbs are a little finer than the head outline
SW = 6.0            # pen width: 1/24 of the head diameter; raise it for a bolder line
HEAD_R = 72         # head radius (dia 144)
BK = 0.89           # body scale: an upright figure is about 4.25 heads tall

# body: neck and shoulder offsets relative to the hip, and the head direction from the neck
BODIES = {
    "stand":   {"neck": (0, -208), "shoulder": (0, -168), "dir": (0, -1)},
    "sit":     {"neck": (0, -196), "shoulder": (0, -158), "dir": (0, -1)},
    "recline": {"neck": (-88, -168), "shoulder": (-74, -140), "dir": (-0.45, -0.89)},
    "lean":    {"neck": (32, -201), "shoulder": (26, -162), "dir": (0.15, -0.99)},
    "sprint":  {"neck": (62, -192), "shoulder": (50, -154), "dir": (0.30, -0.95)},   # running: leans about 17 degrees forward
}


def _body(lean_deg, neck=208.0, shoulder=168.0):
    """Straight torso tilted lean_deg from vertical (+ = towards the facing side)."""
    a = math.radians(lean_deg)
    return {"neck": (neck * math.sin(a), -neck * math.cos(a)), "shoulder": (shoulder * math.sin(a), -shoulder * math.cos(a)),
            "dir": (math.sin(a), -math.cos(a))}


BODIES["bow"] = _body(55)          # bowing, picking something up from the floor
BODIES["crouch"] = _body(32)       # squatting, ducking, searching low
BODIES["arch"] = _body(-14)        # leaning back: stretching, proud, shock
BODIES["lie"] = _body(-90)         # lying on the back, head to the left
# arms: [elbow, hand] relative to the shoulder; the first is the near arm
ARMS = {
    "down":     [[(45, 78), (52, 153)], [(-45, 78), (-52, 153)]],
    "desk":     [[(105, 70), (230, 106)], [(80, 55), (190, 108)]],
    "head":     [[(84, 34), (48, -54)], [(-84, 34), (-48, -54)]],
    "up":       [[(80, -80), (110, -180)], [(-80, -80), (-110, -180)]],
    "hold_out": [[(60, 78), (120, 40)], [(-45, 78), (-85, 133)]],
    "give":     [[(90, 78), (200, 133)], [(-70, 78), (-80, 153)]],
    "mouth":    [[(108, 18), (54, -62)], [(80, 55), (190, 108)]],
    "wipe":     [[(90, 78), (185, 216)], [(-40, 78), (-50, 148)]],
    "lift":     [[(110, -57), (102, -192)], [(-110, -57), (-102, -192)]],
    "swing":    [[(60, 78), (100, 130)], [(-45, 78), (-85, 133)]],
    "hug":      [[(70, 60), (40, 120)], [(-30, 60), (20, 120)]],
    "lazy":     [[(70, 40), (140, 70)], [(-60, 60), (-120, 90)]],
    "think":    [[(70, 70), (52, -40)], [(-40, 78), (-30, 150)]],
    # single-hand gesture poses
    "point":    [[(110, 10), (235, -8)], [(-45, 78), (-52, 153)]],
    "shrug":    [[(95, 50), (135, -15)], [(-95, 50), (-135, -15)]],
    "push":     [[(85, 20), (185, 12)], [(70, 52), (168, 46)]],
    "wave":     [[(70, -40), (100, -150)], [(-45, 78), (-52, 153)]],
    "facepalm": [[(72, 22), (20, -118)], [(-45, 78), (-52, 153)]],
    "carry":    [[(70, 70), (135, 48)], [(48, 85), (122, 70)]],
    "reach_up": [[(60, -60), (82, -195)], [(-45, 78), (-52, 153)]],
    # more everyday gestures
    "hips":     [[(90, 78), (26, 152)], [(-90, 78), (-26, 152)]],
    "cross":    [[(48, 72), (-42, 52)], [(-48, 78), (46, 60)]],
    "clasp":    [[(58, 86), (14, 104)], [(-58, 86), (-14, 104)]],
    "scratch":  [[(92, -5), (60, -118)], [(-45, 78), (-52, 153)]],
    "present":  [[(75, 70), (152, 44)], [(-75, 70), (-152, 44)]],
    "read":     [[(60, 60), (108, 8)], [(46, 82), (96, 30)]],
    "cheer":    [[(80, -80), (118, -186)], [(-70, -40), (-132, -128)]],  # asymmetric victory
    "open_hand": [[(110, 20), (215, -30)], [(-55, 78), (-62, 150)]],      # presenting with one open hand
    "thumbs_up": [[(92, 38), (160, 8)], [(-45, 78), (-52, 153)]],
    "fist_up":  [[(72, -4), (118, -86)], [(-45, 78), (-52, 153)]],
}
LEGS = {
    "stand":   [[(30, 150), (30, 300)], [(-30, 150), (-30, 300)]],
    "walk":    [[(45, 152), (75, 300)], [(-45, 152), (-85, 300)]],
    "wide":    [[(60, 140), (70, 300)], [(-60, 140), (-70, 300)]],
    "step":    [[(70, 70), (110, 150)], [(-25, 150), (-30, 300)]],
    "sit":     [[(140, 0), (140, 212)], [(200, 0), (200, 212)]],
    "recline": [[(150, -10), (300, 30)], [(175, 5), (320, 55)]],
    "huddle":  [[(60, 60), (40, 150)], [(20, 70), (-10, 150)]],
    "run":     [[(85, 110), (160, 250)], [(-70, 150), (-125, 295)]],
    "brace":   [[(80, 140), (125, 300)], [(-50, 150), (-70, 300)]],
    "jump":    [[(75, 95), (120, 190)], [(-75, 95), (-120, 190)]],
    "relax":   [[(16, 150), (20, 300)], [(-50, 150), (-98, 298)]],      # weight on one straight leg, other leg angled out
    "stride":  [[(92, 150), (130, 300)], [(-28, 150), (-46, 300)]],     # wide, uneven stance
    "cross":   [[(12, 150), (-38, 300)], [(-12, 150), (42, 300)]],
}
ARM_L1, ARM_L2, LEG_L1, LEG_L2 = 92.0, 78.0, 152.0, 150.0


def _A(nu, nf, fu, ff):
    """Two arms from angles (degrees, 0 = hanging down, +90 = straight forward, 180 = straight up): upper arm and forearm, near arm first."""
    out = []
    for u, f in ((nu, nf), (fu, ff)):
        e = (ARM_L1 * math.sin(math.radians(u)), ARM_L1 * math.cos(math.radians(u)))
        out.append([e, (e[0] + ARM_L2 * math.sin(math.radians(f)), e[1] + ARM_L2 * math.cos(math.radians(f)))])
    return out


def _G(t1, k1, t2, k2):
    """Two legs from thigh angle (0 = down, + = forward) and knee bend (the shin turns backwards by k)."""
    out = []
    for t, k in ((t1, k1), (t2, k2)):
        kn = (LEG_L1 * math.sin(math.radians(t)), LEG_L1 * math.cos(math.radians(t)))
        a = math.radians(t - k)
        out.append([kn, (kn[0] + LEG_L2 * math.sin(a), kn[1] + LEG_L2 * math.cos(a))])
    return out


_REST = (-30, -34)           # the far arm hanging loosely
ARMS.update({
    "salute":        _A(123, 213, *_REST),
    "surrender":     _A(95, 170, -95, -170),
    "gasp":          _A(125, 239, *_REST),                 # one hand over the mouth
    "shush":         _A(120, 238, *_REST),                 # index finger to the lips
    "clap":          _A(40, 218, -40, 142),                # palms meeting in front of the chest
    "cup_ear":       _A(125, 175, *_REST),                 # listening: hand behind the ear
    "stop":          _A(80, 140, *_REST),                  # palm out, fingers up
    "beckon":        _A(60, 160, *_REST),                  # come here
    "flex":          _A(100, 178, *_REST),                 # biceps
    "point_down":    _A(25, 12, *_REST),                   # index finger to the floor: here
    "rub_hands":     _A(35, 231, -35, 129),                # scheming, or cold
    "behind_back":   _A(-18, -10, -40, -35),
    "point_up":      _A(75, 172, *_REST),                  # an idea: index finger up
    "pray":          _A(45, 218, -45, 142),                # please
    "stretch_up": _A(120, 165, -120, -165),
    "reach_forward": _A(80, 90, 70, 92),
    "pull":          _A(50, 80, 45, 78),
    "throw_back":    _A(-100, -190, 70, 80),               # wound up behind the head, the other arm aims
    "shield":        _A(75, 205, -75, -205),               # forearms up in front of the face
    "dance":         _A(135, 150, -95, -70),
    "lie":           [[(92, 18), (168, 26)], [(80, 30), (156, 40)]],   # lying on the back: arms along the body
})
LEGS.update({
    "squat":      _G(75, 125, 65, 115),
    "kneel":      _G(85, 85, 0, 90),                       # one knee up, one on the floor
    "kneel_both": _G(5, 95, -5, 93),
    "lunge":      _G(65, 65, -45, 0),
    "kick":       _G(70, 10, -8, 0),
    "sit_cross":  [[(125, 28), (30, 68)], [(-125, 28), (-30, 68)]],     # sitting on the floor, legs crossed
    "sit_out":    [[(152, 5), (305, 12)], [(160, -2), (312, 5)]],       # sitting on the floor, legs straight ahead
    "stumble":    [[(116, 98), (167, 239)], [(-125, 60), (-262, -10)]],
    "leap":       [[(130, 60), (280, 90)], [(-120, 70), (-250, 120)]],  # airborne split
    "one_leg":    [[(147, 39), (147, 189)], [(-8, 152), (-10, 300)]],   # one knee raised
    "lie":        [[(152, 4), (304, 8)], [(160, -6), (312, -4)]],
})
# poses whose feet are not at the standing floor level get the hip lowered so the lowest foot touches it
GROUNDED = ("squat", "kneel", "kneel_both", "lunge", "sit_cross", "sit_out", "stumble", "lie")
LEG_DROP = {n: 300.0 - max(leg[-1][1] for leg in LEGS[n]) for n in GROUNDED}
# local motion (SMIL inside the SVG, plays in VN and in the export): head rock (degrees, seconds) and arm swing per arm pose
HEAD_ANIM = {"excited": (3.5, 0.8), "laugh": (3.5, 0.7), "grin": (4, 1.2), "happy": (3, 2.4), "worried": (3, 2.0), "nervous": (3, 1.2),
             "thinking": (3, 2.8), "strain": (2, 0.5), "frustrated": (3, 0.9), "sad": (2, 3.6), "deflated": (2, 3.8), "confused": (4, 2.2),
             "skeptical": (2, 3.0), "smirk": (2, 2.8), "wink": (3, 2.0), "embarrassed": (3, 1.8), "bored": (2, 4.0), "sleepy": (4, 3.2),
             "dizzy": (6, 1.4), "scared": (3, 0.35), "scream": (2, 0.5), "disgusted": (3, 1.5), "hopeful": (3, 2.4), "bawling": (3, 0.6),
             "aha": (2, 1.0), "focused": (1.2, 3.0), "silly": (4, 1.0), "speechless": (2, 3.5)}
ARM_ANIM = {"wave": [(16, 0.8)], "up": [(7, 0.7), (-7, 0.7)], "cheer": [(8, 0.65), (-7, 0.8)], "lift": [(6, 0.6), (-6, 0.6)],
            "give": [(7, 1.4)], "hold_out": [(5, 1.6)], "point": [(3, 1.8)], "shrug": [(5, 1.8), (-5, 1.8)],
            "present": [(6, 1.5), (-6, 1.5)], "swing": [(6, 0.9), (-6, 0.9)], "desk": [(2.5, 0.45), (-2.5, 0.45)],
            "reach_up": [(5, 1.0)], "open_hand": [(6, 1.5)], "head": [(3, 1.2), (-3, 1.2)], "thumbs_up": [(4, 1.0)], "fist_up": [(14, 0.5)]}
FACES = ["neutral", "happy", "grin", "laugh", "surprised", "excited", "worried", "sad",
         "frustrated", "strain", "proud", "thinking", "determined", "deflated",
         "nervous", "angry", "relieved", "confused", "effort",
         "skeptical", "smirk", "wink", "embarrassed", "bored", "sleepy", "dizzy", "scared", "scream", "disgusted",
         "hopeful", "bawling", "aha", "focused", "silly", "speechless", "speak", "speak-wide"]
NEW_FACES = set(FACES[19:])


def round1(v):
    return round(float(v), 1)


def _rnd(seed: str, i: int, amp: float) -> float:
    h = hashlib.md5(f"{seed}:{i}".encode()).digest()[0] / 255.0
    return (h - 0.5) * 2 * amp


def _path_len(d: str) -> float:
    """Length of an SVG path made of M, L, Q, C, Z (absolute), by sampling the curves."""
    import re
    toks = re.findall(r"[MLQCZ]|-?\d+\.?\d*", d)
    i, cur, start, total = 0, (0.0, 0.0), (0.0, 0.0), 0.0

    def num(n):
        nonlocal i
        v = [float(x) for x in toks[i:i + n]]
        i += n
        return v
    cmd = None
    while i < len(toks):
        if toks[i] in "MLQCZ":
            cmd = toks[i]
            i += 1
            if cmd == "Z":
                total += math.hypot(start[0] - cur[0], start[1] - cur[1])
                cur = start
                continue
        if cmd == "M":
            x, y = num(2); cur = start = (x, y); cmd = "L"
        elif cmd == "L":
            x, y = num(2); total += math.hypot(x - cur[0], y - cur[1]); cur = (x, y)
        elif cmd == "Q":
            cx, cy, x, y = num(4)
            prev = cur
            for k in range(1, 21):
                t = k / 20
                px = (1 - t) ** 2 * cur[0] + 2 * (1 - t) * t * cx + t * t * x
                py = (1 - t) ** 2 * cur[1] + 2 * (1 - t) * t * cy + t * t * y
                total += math.hypot(px - prev[0], py - prev[1]); prev = (px, py)
            cur = (x, y)
        elif cmd == "C":
            c1x, c1y, c2x, c2y, x, y = num(6)
            prev = cur
            for k in range(1, 21):
                t = k / 20
                px = (1 - t) ** 3 * cur[0] + 3 * (1 - t) ** 2 * t * c1x + 3 * (1 - t) * t * t * c2x + t ** 3 * x
                py = (1 - t) ** 3 * cur[1] + 3 * (1 - t) ** 2 * t * c1y + 3 * (1 - t) * t * t * c2y + t ** 3 * y
                total += math.hypot(px - prev[0], py - prev[1]); prev = (px, py)
            cur = (x, y)
        else:
            break
    return total


class Pen:
    """Collects path strings and the extent of every point they use."""

    def __init__(self, seed: str = "lw1"):
        self.seed, self.n = seed, 0
        self.parts: list[str] = []
        self.x0 = self.y0 = 1e9
        self.x1 = self.y1 = -1e9

    def _pt(self, x, y, pad=0.0):
        self.x0, self.y0 = min(self.x0, x - pad), min(self.y0, y - pad)
        self.x1, self.y1 = max(self.x1, x + pad), max(self.y1, y + pad)

    def raw(self, text):
        self.parts.append(text)

    def begin(self, gid=None, attrs=""):
        gid_attr = f' id="{gid}"' if gid else ""
        self.parts.append(f"<g{gid_attr}{attrs}>")

    def end(self):
        self.parts.append("</g>")

    def j(self, amp=1.0):
        self.n += 1
        return _rnd(self.seed, self.n, amp)

    draw = None          # set to {"t": 0.0, "dur": 0.3} to make every following stroke draw itself (SMIL stroke-dashoffset)

    def path(self, d, pts, sw=SW, col=INK, fill="none", cap="round", extra="", inner=""):
        for p in pts:
            self._pt(p[0], p[1], sw / 2)
        if self.draw is not None and not inner:
            t, dur = self.draw["t"], self.draw["dur"]
            if fill == "none":                         # stroke: explicit dash = path length (VN ignores pathLength), gap longer than the path
                L = _path_len(d) + 2
                extra += f' stroke-dasharray="{L:.1f} {L + 20:.1f}" stroke-dashoffset="{L:.1f}"'
                inner = (f'<animate attributeName="stroke-dashoffset" from="{L:.1f}" to="0" begin="{t:.2f}s" dur="{dur:.2f}s" '
                         f'fill="freeze"/>')
                self.draw["t"] = t + dur * 0.92
            else:                                      # filled dot: appears once the strokes before it are done
                extra += ' opacity="0"'
                inner = f'<set attributeName="opacity" to="1" begin="{t:.2f}s" fill="freeze"/>'
        end = f">{inner}</path>" if inner else "/>"
        self.parts.append(f'<path d="{d}" fill="{fill}" stroke="{col}" stroke-width="{sw:g}" '
                          f'stroke-linecap="{cap}" stroke-linejoin="round"{extra}{end}')

    def seg(self, a, b, sw=SW, col=INK, bow=3.0):
        """Slightly bowed pen stroke from a to b."""
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy) or 1
        off = self.j(bow)
        cx, cy = mx - dy / L * off, my + dx / L * off
        self.path(f"M{a[0]:.1f},{a[1]:.1f} Q{cx:.1f},{cy:.1f} {b[0]:.1f},{b[1]:.1f}", [a, (cx, cy), b], sw, col)

    def poly(self, pts, sw=SW, col=INK, bow=2.5):
        for a, b in zip(pts, pts[1:]):
            self.seg(a, b, sw, col, bow)

    def ellipse(self, c, rx, ry, rot=0.0, sw=SW * 0.75, col=INK, fill="none"):
        k = 0.5523
        ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))

        def T(px, py):
            return (c[0] + px * ca - py * sa, c[1] + px * sa + py * ca)
        p = [T(rx, 0), T(rx, ry * k), T(rx * k, ry), T(0, ry), T(-rx * k, ry), T(-rx, ry * k), T(-rx, 0),
             T(-rx, -ry * k), T(-rx * k, -ry), T(0, -ry), T(rx * k, -ry), T(rx, -ry * k), T(rx, 0)]
        d = (f"M{p[0][0]:.1f},{p[0][1]:.1f} C{p[1][0]:.1f},{p[1][1]:.1f} {p[2][0]:.1f},{p[2][1]:.1f} {p[3][0]:.1f},{p[3][1]:.1f} "
             f"C{p[4][0]:.1f},{p[4][1]:.1f} {p[5][0]:.1f},{p[5][1]:.1f} {p[6][0]:.1f},{p[6][1]:.1f} "
             f"C{p[7][0]:.1f},{p[7][1]:.1f} {p[8][0]:.1f},{p[8][1]:.1f} {p[9][0]:.1f},{p[9][1]:.1f} "
             f"C{p[10][0]:.1f},{p[10][1]:.1f} {p[11][0]:.1f},{p[11][1]:.1f} {p[12][0]:.1f},{p[12][1]:.1f}Z")
        self.path(d, p, sw, col, fill)


# ---------- head and face (head-local coordinates, unit = head radius r) ----------
def _face(pen: Pen, c, r, face: str, gaze=(0.0, 0.0), rot=0.0, flip=1, line=None, turn=0.0, blink=False):
    """turn: -1..1 head turn. 0 front, ~0.45 three-quarter, ~0.9 profile; + = towards the figure's facing side."""
    ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    tn = max(-1.0, min(1.0, turn))
    at = abs(tn)

    def L(x, y):                                       # head-local (in r units) -> canvas, with head turn
        x, y = (x * (1 - 0.5 * at) + math.copysign(0.8 * at if at <= 0.6 else 0.48 + (at - 0.6) * 0.45, tn)) * r * flip, y * r
        return (c[0] + x * ca - y * sa, c[1] + x * sa + y * ca)

    def E(x, y):                                       # head-local, no turn (points on the outline)
        x, y = x * r * flip, y * r
        return (c[0] + x * ca - y * sa, c[1] + x * sa + y * ca)

    def far(side):                                     # the eye on the far side of a turned head
        return side * tn < 0

    gx, gy = gaze[0] * 0.09, gaze[1] * 0.08
    sw = line or max(3.4, SW * 0.7)

    def eye(side, ry=0.15, rx=0.052, closed=False, squint=False):
        if far(side) and at > 0.85:
            return                                     # hidden behind the profile
        w = (1 - 0.5 * at) if far(side) else 1.0
        ex, ey = side * 0.225 + gx, -0.08 + gy
        if closed:                                     # happy arc  ^
            pen.path(f"M{L(ex-.13*w,ey+.04)[0]:.1f},{L(ex-.13*w,ey+.04)[1]:.1f} Q{L(ex,ey-.14)[0]:.1f},{L(ex,ey-.14)[1]:.1f} "
                     f"{L(ex+.13*w,ey+.04)[0]:.1f},{L(ex+.13*w,ey+.04)[1]:.1f}", [L(ex - .13 * w, ey), L(ex, ey - .14), L(ex + .13 * w, ey)], sw)
        elif squint:                                   # > <
            a, b, d = L(ex - side * .13 * w, ey - .1), L(ex + side * .1 * w, ey), L(ex - side * .13 * w, ey + .1)
            pen.poly([a, b, d], sw, INK, 0.5)
        elif blink:                                    # open eye fades out for a moment while a closed-eye stroke fades in
            kt = "0;.30;.31;.36;.37;.70;.71;.76;.77;1"
            pen.begin(None, ' opacity="1"')
            pen.raw(f'<animate attributeName="opacity" dur="3s" repeatCount="indefinite" calcMode="discrete" keyTimes="{kt}" values="1;1;0;0;1;1;0;0;1;1"/>')
            pen.ellipse(L(ex, ey), rx * w * r, ry * r, rot * flip, sw=1.2, fill=INK)
            pen.end()
            a_, b_, m_ = L(ex - .11 * w, ey + .02), L(ex + .11 * w, ey + .02), L(ex, ey + .09)
            pen.begin(None, ' opacity="0"')
            pen.raw(f'<animate attributeName="opacity" dur="3s" repeatCount="indefinite" calcMode="discrete" keyTimes="{kt}" values="0;0;1;1;0;0;1;1;0;0"/>')
            pen.path(f"M{a_[0]:.1f},{a_[1]:.1f} Q{m_[0]:.1f},{m_[1]:.1f} {b_[0]:.1f},{b_[1]:.1f}", [a_, m_, b_], sw)
            pen.end()
        else:
            pen.ellipse(L(ex, ey), rx * w * r, ry * r, rot * flip, sw=1.2, fill=INK)

    def brow(side, ang=0.0, lift=0.0, ln=0.165):
        if far(side) and at > 0.85:
            return
        if far(side):
            ln *= 1 - 0.4 * at
        ang, lift = ang * 1.25, lift * 1.2                 # visibly raised / pinched / asymmetric brows
        bx, by = side * 0.285 + gx * .5, -0.41 - lift      # centred over the outer half of the eye: a clear gap between the two brows
        # angle>0: inner end (towards face centre) goes up
        inner = L(bx - side * ln * 0.9, by - ang * ln)
        outer = L(bx + side * ln * 0.9, by + ang * ln)
        ctl = L(bx, by - 0.06)                             # arched like a pen stroke, not a ruler line
        # brush-like brow: thicker at the inner end, tapering to the outer end (filled outline)
        n_ = 10
        cl = []
        for i_ in range(n_ + 1):
            t_ = i_ / n_
            cl.append(((1 - t_) ** 2 * inner[0] + 2 * (1 - t_) * t_ * ctl[0] + t_ * t_ * outer[0],
                       (1 - t_) ** 2 * inner[1] + 2 * (1 - t_) * t_ * ctl[1] + t_ * t_ * outer[1]))
        left, right = [], []
        for i_, (px_, py_) in enumerate(cl):
            qx_, qy_ = cl[min(i_ + 1, n_)][0] - cl[max(i_ - 1, 0)][0], cl[min(i_ + 1, n_)][1] - cl[max(i_ - 1, 0)][1]
            ql_ = math.hypot(qx_, qy_) or 1.0
            hw_ = sw * (1.0 - 0.68 * i_ / n_) / 2
            left.append((px_ - qy_ / ql_ * hw_, py_ + qx_ / ql_ * hw_)); right.append((px_ + qy_ / ql_ * hw_, py_ - qx_ / ql_ * hw_))
        poly_ = left + right[::-1]
        pen.path("M" + " L".join(f"{x_:.1f},{y_:.1f}" for x_, y_ in poly_) + "Z", poly_, 0.8, INK, INK)

    def lid(side, y, w=0.125):                         # eyelid stroke: a flat arc across the top of the eye
        if far(side) and at > 0.85:
            return
        a, b, m = L(side * 0.225 - w + gx, y + 0.015 + gy), L(side * 0.225 + w + gx, y + 0.015 + gy), L(side * 0.225 + gx, y - 0.03 + gy)
        pen.path(f"M{a[0]:.1f},{a[1]:.1f} Q{m[0]:.1f},{m[1]:.1f} {b[0]:.1f},{b[1]:.1f}", [a, m, b], sw)

    def mouth_curve(w, curve, y=0.42, ox=0.0):
        a, b = L(ox - w, y), L(ox + w, y)
        m = L(ox, y + curve)
        pen.path(f"M{a[0]:.1f},{a[1]:.1f} Q{m[0]:.1f},{m[1]:.1f} {b[0]:.1f},{b[1]:.1f}", [a, m, b], sw)

    def mouth_open(w, depth, y=0.30, teeth=False, tongue=True, top=0.0):
        a, b = L(-w, y), L(w, y)
        m = L(0, y + depth)
        c1, c2 = L(-w * 0.9, y + depth * 0.95), L(w * 0.9, y + depth * 0.95)
        t = L(0, y - top)
        d = f"M{a[0]:.1f},{a[1]:.1f} Q{t[0]:.1f},{t[1]:.1f} {b[0]:.1f},{b[1]:.1f} C{c2[0]:.1f},{c2[1]:.1f} {c1[0]:.1f},{c1[1]:.1f} {a[0]:.1f},{a[1]:.1f}Z"
        pen.path(d, [a, b, m, c1, c2], sw, INK, PAPER)
        if tongue:
            tc = L(0, y + depth * 0.68)
            pen.ellipse(tc, 0.3 * w * r, 0.16 * depth * r, rot, sw=0, col=RED, fill=RED)

    def drop(x, y, col=BLUE, s=1.0):
        p = L(x, y)
        pen.path(f"M{p[0]:.1f},{p[1]:.1f} q{-5*s:.1f},{11*s:.1f} 0,{17*s:.1f} q{5*s:.1f},{-6*s:.1f} 0,{-17*s:.1f}z", [p, (p[0], p[1] + 17 * s)],
                 2.2, INK, col)

    f = face
    if f == "embarrassed":                             # eyes slide away and down
        gaze = (gaze[0] - 0.8 * (1 if tn >= 0 else -1), gaze[1] + 0.6)
        gx, gy = gaze[0] * 0.09, gaze[1] * 0.08
    if f == "neutral":
        eye(-1); eye(1); brow(-1, 0.05, 0.0); brow(1, -0.03, 0.0); mouth_curve(0.15, 0.05, 0.44, 0.02)
    elif f == "happy":
        eye(-1); eye(1); brow(-1, -0.1, 0.06); brow(1, -0.1, 0.06); mouth_curve(0.3, 0.22)
    elif f == "grin":
        eye(-1); eye(1); brow(-1, -0.14, 0.12); brow(1, -0.14, 0.12); mouth_open(0.52, 0.5, 0.26, top=-0.06)
    elif f == "laugh":
        eye(-1, closed=True); eye(1, closed=True); brow(-1, -0.1, 0.12); brow(1, -0.1, 0.12); mouth_open(0.46, 0.5, 0.25, top=-0.05)
    elif f == "surprised":
        eye(-1, 0.21, 0.066); eye(1, 0.21, 0.066); brow(-1, -0.2, 0.3); brow(1, -0.2, 0.3)
        pen.ellipse(L(0, 0.5), 0.2 * r, 0.3 * r, rot, sw=sw, fill=PAPER)
    elif f == "excited":
        eye(-1, 0.2, 0.062); eye(1, 0.2, 0.062); brow(-1, -0.25, 0.3); brow(1, -0.25, 0.3); mouth_open(0.48, 0.58, 0.25, top=-0.09)
    elif f == "worried":
        eye(-1); eye(1); brow(-1, 0.5, 0.16); brow(1, 0.22, 0.02)       # asymmetric pinch
        a, b = L(-0.22, 0.46), L(0.22, 0.46)
        pen.path(f"M{a[0]:.1f},{a[1]:.1f} Q{L(-0.1,0.38)[0]:.1f},{L(-0.1,0.38)[1]:.1f} {L(0,0.46)[0]:.1f},{L(0,0.46)[1]:.1f} "
                 f"T{b[0]:.1f},{b[1]:.1f}", [a, b, L(0, 0.38)], sw)
        drop(0.82, -0.28)
    elif f == "sad":
        for s_ in (-1, 1):                              # half-closed eyes: small oval under a heavy lid, a bag line below
            eye(s_, 0.085, 0.05)
            lid(s_, -0.105)
            if not (far(s_) and at > 0.85):
                a_, b_, m_ = L(s_ * 0.225 - 0.08, 0.075), L(s_ * 0.225 + 0.08, 0.075), L(s_ * 0.225, 0.115)
                pen.path(f"M{a_[0]:.1f},{a_[1]:.1f} Q{m_[0]:.1f},{m_[1]:.1f} {b_[0]:.1f},{b_[1]:.1f}", [a_, m_, b_], sw * 0.7)
        brow(-1, 0.5, 0.06); brow(1, 0.42, 0.06); mouth_curve(0.28, -0.26, 0.58)
        drop(0.38 * (1 if tn >= 0 else -1), 0.3, BLUE, 1.15)
    elif f == "frustrated":
        eye(-1, 0.11); eye(1, 0.11); brow(-1, -0.4, -0.02); brow(1, -0.4, -0.02)
        mouth_open(0.36, 0.32, 0.4, tongue=False, top=0.12)
        for p1, p2 in (((0.98, -0.62), (1.2, -0.9)), ((1.08, -0.42), (1.38, -0.5))):
            pen.seg(L(*p1), L(*p2), 4.2, RED, 0.3)
    elif f == "strain":
        eye(-1, squint=True); eye(1, squint=True); brow(-1, -0.3, 0.0); brow(1, -0.3, 0.0)
        q1, q2, q3, q4 = L(-0.32, 0.36), L(0.32, 0.36), L(0.32, 0.56), L(-0.32, 0.56)
        pen.path(f"M{q1[0]:.1f},{q1[1]:.1f} L{q2[0]:.1f},{q2[1]:.1f} L{q3[0]:.1f},{q3[1]:.1f} L{q4[0]:.1f},{q4[1]:.1f}Z", [q1, q2, q3, q4], sw, INK, PAPER)
        for x in (-0.1, 0.1):
            p, q = L(x, 0.36), L(x, 0.56); pen.seg(p, q, 2.6, INK, 0.2)
        drop(0.86, -0.34); drop(-0.9, -0.1, BLUE, 0.8)
    elif f == "proud":
        eye(-1, 0.10); eye(1, 0.10); brow(-1, -0.05, 0.05); brow(1, 0.2, 0.2)
        for s_ in (-1, 1):                              # half-lowered lids over the eyes
            lid(s_, -0.125)
        a, b = L(-0.22, 0.4), L(0.3, 0.34); m = L(0.05, 0.56)
        pen.path(f"M{a[0]:.1f},{a[1]:.1f} Q{m[0]:.1f},{m[1]:.1f} {b[0]:.1f},{b[1]:.1f}", [a, m, b], sw)
    elif f == "thinking":
        gaze = (gaze[0] + 0.8, gaze[1] - 0.7)
        gx, gy = gaze[0] * 0.09, gaze[1] * 0.08
        eye(-1); eye(1); brow(-1, 0.1, 0.02); brow(1, -0.1, 0.18)
        a, b = L(-0.05, 0.46), L(0.2, 0.42); pen.seg(a, b, sw, INK, 1.0)
    elif f == "determined":
        eye(-1, 0.12); eye(1, 0.12); brow(-1, -0.3, 0.0); brow(1, -0.3, 0.0)
        mouth_curve(0.27, 0.05, 0.45)
    elif f == "deflated":
        for s_ in (-1, 1):
            eye(s_, 0.08, 0.075)
            lid(s_, -0.11)
        brow(-1, 0.28, 0.0); brow(1, 0.28, 0.0); mouth_curve(0.2, -0.12, 0.5)
    elif f == "nervous":                               # awkward smile with a sweat drop
        eye(-1); eye(1); brow(-1, 0.3, 0.12); brow(1, 0.3, 0.12)
        pen.poly([L(-0.34, 0.42), L(-0.17, 0.52), L(0, 0.4), L(0.17, 0.52), L(0.34, 0.42)], sw, INK, 0.4)
        drop(0.86, -0.3)
    elif f == "angry":
        eye(-1, 0.1); eye(1, 0.1); brow(-1, -0.55, -0.02, 0.27); brow(1, -0.55, -0.02, 0.27)
        mouth_curve(0.3, -0.16, 0.54)
        for p1, p2 in (((0.9, -0.72), (1.12, -1.0)), ((1.02, -0.5), (1.34, -0.6)), ((0.72, -0.9), (0.84, -1.22))):
            pen.seg(L(*p1), L(*p2), 4.2, RED, 0.3)
    elif f == "relieved":                              # relaxed closed eyes, soft smile, one drop
        for s in (-1, 1):
            if far(s) and at > 0.85:
                continue
            a, b, m = L(s * 0.21 - 0.14, -0.08), L(s * 0.21 + 0.14, -0.08), L(s * 0.21, 0.08)
            pen.path(f"M{a[0]:.1f},{a[1]:.1f} Q{m[0]:.1f},{m[1]:.1f} {b[0]:.1f},{b[1]:.1f}", [a, m, b], sw)
        brow(-1, -0.05, 0.12); brow(1, -0.05, 0.12); mouth_curve(0.2, 0.15, 0.44)
        drop(0.9, -0.3)
    elif f == "effort":                                # running: eyes fixed ahead, mouth open to breathe, sweat flying off the back
        gaze = (gaze[0] + 1.0, gaze[1] - 0.1)
        gx, gy = gaze[0] * 0.09, gaze[1] * 0.08
        eye(-1, 0.15, 0.05); eye(1, 0.15, 0.05); brow(-1, -0.1, 0.0); brow(1, -0.1, 0.0)
        mouth_open(0.27, 0.34, 0.38, tongue=False, top=0.05)
        sgn_ = 1 if tn >= 0 else -1
        for px_, py_, ss_ in ((-1.16, -0.42, 1.0), (-1.1, -0.02, 0.8), (-1.22, 0.3, 0.6)):
            q_ = E(sgn_ * px_, py_)
            pen.path(f"M{q_[0]:.1f},{q_[1]:.1f} q{-4*ss_:.1f},{9*ss_:.1f} 0,{14*ss_:.1f} q{4*ss_:.1f},{-5*ss_:.1f} 0,{-14*ss_:.1f}z", [q_, (q_[0], q_[1] + 14 * ss_)], 2.2, INK, BLUE)
    elif f == "confused":                              # one brow up, wavy mouth, red question mark
        eye(-1); eye(1); brow(-1, 0.05, 0.0); brow(1, -0.2, 0.26)
        pen.poly([L(-0.26, 0.45), L(-0.09, 0.38), L(0.08, 0.5), L(0.26, 0.4)], sw, INK, 0.4)
        mark_question(pen, E(1.18 * (1 if tn >= 0 else -1), -0.95), r * 0.62, RED, 5.5)
    elif f in NEW_FACES:
        _face_extra(pen, f, L, E, eye, brow, lid, mouth_curve, mouth_open, drop, sw, r, rot, tn, at, far)
    else:
        raise ValueError(f"unknown face {face}")
    if at > 0.8:                                       # tiny nose bump on the profile outline
        sgn = 1 if tn > 0 else -1
        pen.poly([E(sgn * 0.97, 0.0), E(sgn * 1.15, 0.13), E(sgn * 0.96, 0.22)], sw, INK, 0.3)


def _pq(pen, a, m, b, sw, col=INK):
    pen.path(f"M{a[0]:.1f},{a[1]:.1f} Q{m[0]:.1f},{m[1]:.1f} {b[0]:.1f},{b[1]:.1f}", [a, m, b], sw, col)


def _star(pen, c, rad, sw=3.0, fill="none", col=INK, rot=-90.0):
    """Five-point star outline centred on c."""
    pts = []
    for i in range(10):
        a = math.radians(rot + i * 36)
        rr = rad if i % 2 == 0 else rad * 0.45
        pts.append((c[0] + rr * math.cos(a), c[1] + rr * math.sin(a)))
    d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + "Z"
    pen.path(d, pts, sw, col, fill)


def _face_extra(pen, f, L, E, eye, brow, lid, mouth_curve, mouth_open, drop, sw, r, rot, tn, at, far):
    """Faces added after the first 19 (same drawing rules: narrow eyes, brush brows, the mood in brows and mouth)."""
    sgn = 1 if tn >= 0 else -1

    def spiral(side):
        if far(side) and at > 0.85:
            return
        w = (1 - 0.5 * at) if far(side) else 1.0
        pts = []
        for i in range(27):
            t = i / 26
            a = 2.3 * 2 * math.pi * t + (0 if side < 0 else math.pi)
            pts.append(L(side * 0.225 + 0.15 * t * math.cos(a) * w, -0.08 + 0.15 * t * math.sin(a)))
        pen.path(_catmull(pts), pts, sw * 0.8)

    def blush(side):
        if far(side) and at > 0.85:
            return
        for k in range(3):
            x = side * (0.5 + 0.09 * k)
            pen.seg(L(x, 0.17), L(x + side * 0.05, 0.3), 3.6, RED, 0.2)

    def tongue(x0, x1, y0, h):                         # hanging tongue: a rounded U with a centre line
        a, b = L(x0, y0), L(x1, y0)
        c1, c2 = L(x0, y0 + h), L(x1, y0 + h)
        pen.path(f"M{a[0]:.1f},{a[1]:.1f} C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {b[0]:.1f},{b[1]:.1f}Z", [a, c1, c2, b], 2.6, INK, RED)
        m0, m1 = L((x0 + x1) / 2, y0 + h * 0.2), L((x0 + x1) / 2, y0 + h * 0.55)
        pen.seg(m0, m1, 2.2, INK, 0.2)

    def zed(x, y, z):
        pts = [E(sgn * x - z, y - z), E(sgn * x + z, y - z), E(sgn * x - z, y + z), E(sgn * x + z, y + z)]
        pen.poly(pts, sw * 0.75, INK, 0.4)

    if f == "skeptical":                               # one brow up, heavy lids, flat slanted mouth
        for s in (-1, 1):
            eye(s, 0.09, 0.05); lid(s, -0.105)
        brow(-1, -0.3, -0.01); brow(1, -0.25, 0.3)
        pen.seg(L(-0.2, 0.48), L(0.22, 0.41), sw, INK, 0.6)
    elif f == "smirk":                                 # lopsided smile with a dimple tick
        eye(-1); eye(1); brow(-1, -0.08, 0.02); brow(1, 0.14, 0.18)
        _pq(pen, L(-0.2, 0.47), L(0.1, 0.56), L(0.34, 0.33), sw)
        pen.seg(L(0.34, 0.33), L(0.42, 0.26), sw * 0.8, INK, 0.3)
    elif f == "wink":
        eye(-1); eye(1, closed=True); brow(-1, -0.1, 0.08); brow(1, -0.12, 0.02)
        mouth_open(0.36, 0.3, 0.34, tongue=False, top=-0.05)
    elif f == "embarrassed":                           # eyes away, wobbly smile, blush hatching, one drop
        eye(-1); eye(1); brow(-1, 0.4, 0.12); brow(1, 0.4, 0.12)
        pen.poly([L(-0.26, 0.46), L(-0.13, 0.42), L(0, 0.5), L(0.13, 0.42), L(0.26, 0.46)], sw, INK, 0.4)
        blush(-1); blush(1)
        drop(0.88, -0.3)
    elif f == "bored":                                 # flat: half lids, level brows, a short straight mouth
        for s in (-1, 1):
            eye(s, 0.075, 0.055); lid(s, -0.1)
        brow(-1, 0.0, -0.02); brow(1, 0.0, -0.02)
        pen.seg(L(-0.17, 0.5), L(0.17, 0.5), sw, INK, 0.8)
    elif f == "sleepy":                                # closed drooping lids, small yawn, Z marks
        for s in (-1, 1):
            if far(s) and at > 0.85:
                continue
            _pq(pen, L(s * 0.21 - 0.13, -0.05), L(s * 0.21, 0.07), L(s * 0.21 + 0.13, -0.05), sw)
        brow(-1, 0.25, 0.0); brow(1, 0.25, 0.0)
        mouth_open(0.14, 0.24, 0.42, tongue=False, top=0.02)
        zed(1.25, -0.62, 0.15); zed(1.55, -1.0, 0.21)
    elif f == "dizzy":                                 # spiral eyes, wavy mouth, stars over the head
        spiral(-1); spiral(1); brow(-1, 0.2, 0.2); brow(1, 0.2, 0.2)
        pen.poly([L(-0.3, 0.46), L(-0.15, 0.54), L(0, 0.44), L(0.15, 0.54), L(0.3, 0.46)], sw, INK, 0.5)
        for x, y, k in ((-0.55, -1.5, 0.2), (0.2, -1.68, 0.25), (0.88, -1.44, 0.2)):
            _star(pen, E(x, y), k * r, 3.2, YEL)
    elif f == "scared":                                # tall eyes, pinched brows, shaky mouth, drops, tremble ticks
        eye(-1, 0.2, 0.06); eye(1, 0.2, 0.06); brow(-1, 0.55, 0.28); brow(1, 0.55, 0.28)
        pen.poly([L(-0.3, 0.52), L(-0.15, 0.44), L(0, 0.54), L(0.15, 0.44), L(0.3, 0.52)], sw, INK, 0.4)
        drop(0.86, -0.3); drop(-0.92, -0.1, BLUE, 0.8)
        for x in (1.22, 1.38, -1.22, -1.38):
            pen.seg(E(x, -0.2), E(x, 0.22), 3.6, INK, 1.6)
    elif f == "scream":                                # huge open mouth, wide eyes
        eye(-1, 0.22, 0.07); eye(1, 0.22, 0.07); brow(-1, 0.5, 0.34); brow(1, 0.5, 0.34)
        pen.ellipse(L(0, 0.52), 0.27 * r, 0.34 * r, rot, sw=sw, fill=PAPER)
        pen.ellipse(L(0, 0.74), 0.15 * r, 0.1 * r, rot, sw=0, col=RED, fill=RED)
        for s in (-1, 1):
            pen.seg(E(s * 1.25, 0.1), E(s * 1.5, 0.0), 3.8, INK, 0.3); pen.seg(E(s * 1.25, 0.32), E(s * 1.5, 0.4), 3.8, INK, 0.3)
    elif f == "disgusted":                             # lowered inner brows, heavy lids, tongue out
        for s in (-1, 1):
            eye(s, 0.1, 0.05); lid(s, -0.115)
        brow(-1, -0.35, -0.02); brow(1, -0.35, -0.02)
        tongue(-0.1, 0.16, 0.5, 0.42)
        pen.poly([L(-0.3, 0.5), L(-0.15, 0.43), L(0, 0.53), L(0.15, 0.43), L(0.3, 0.5)], sw, INK, 0.4)
    elif f == "hopeful":                               # big eyes, inner brows up, small hopeful smile
        for s in (-1, 1):                              # puppy eyes: outlined, with a big dark pupil looking up
            if far(s) and at > 0.85:
                continue
            w = (1 - 0.5 * at) if far(s) else 1.0
            pen.ellipse(L(s * 0.225, -0.06), 0.1 * w * r, 0.19 * r, rot, sw=sw * 0.75, fill=PAPER)
            pen.ellipse(L(s * 0.225, -0.1), 0.065 * w * r, 0.12 * r, rot, sw=1.2, fill=INK)
        brow(-1, 0.5, 0.2); brow(1, 0.5, 0.2)
        mouth_curve(0.14, 0.1, 0.55)
    elif f == "bawling":                               # squeezed eyes, tear streams, wide wail
        for s in (-1, 1):
            if far(s) and at > 0.85:
                continue
            _pq(pen, L(s * 0.21 - 0.14, -0.08), L(s * 0.21, 0.08), L(s * 0.21 + 0.14, -0.08), sw)
            q = [L(s * 0.22, 0.08), L(s * 0.3, 0.1), L(s * 0.66, 0.5), L(s * 0.58, 0.54), L(s * 0.3, 0.3)]
            pen.path(_catmull(q + q[:1]), q, 2.2, INK, BLUE)
        brow(-1, 0.5, 0.1); brow(1, 0.5, 0.1)
        mouth_open(0.4, 0.46, 0.36, tongue=False, top=0.14)
    elif f == "aha":                                   # wide eyes, open mouth, a light bulb
        eye(-1, 0.2, 0.062); eye(1, 0.2, 0.062); brow(-1, -0.15, 0.28); brow(1, -0.15, 0.28)
        mouth_open(0.3, 0.38, 0.32, top=-0.06)
        mark_bulb(pen, E(sgn * 0.78, -1.72), r / HEAD_R * 0.8)
    elif f == "focused":                               # slit eyes, low brows, pursed mouth
        eye(-1, 0.06, 0.1); eye(1, 0.06, 0.1); brow(-1, -0.38, -0.02); brow(1, -0.38, -0.02)
        pen.ellipse(L(0, 0.5), 0.07 * r, 0.085 * r, rot, sw=sw * 0.8)
    elif f == "silly":                                 # squinted eye, big eye, tongue hanging out
        eye(-1, squint=True); eye(1, 0.17, 0.06); brow(-1, -0.2, 0.1); brow(1, -0.05, 0.2)
        tongue(0.02, 0.3, 0.48, 0.46)
        mouth_curve(0.32, 0.2, 0.4)
    elif f == "speechless":                            # dot eyes, flat mouth, "..." beside the head
        eye(-1, 0.075, 0.07); eye(1, 0.075, 0.07); brow(-1, 0.0, 0.06); brow(1, 0.0, 0.06)
        pen.poly([L(-0.18, 0.5), L(0, 0.47), L(0.18, 0.5)], sw, INK, 0.3)
        for k in range(3):
            pen.ellipse(E(sgn * (1.2 + 0.24 * k), -0.78), 0.075 * r, 0.075 * r, sw=0, fill=INK)
    elif f == "speak":                                 # lip-sync: small open mouth
        eye(-1); eye(1); brow(-1, -0.08, 0.05); brow(1, -0.08, 0.05)
        mouth_open(0.2, 0.3, 0.38, tongue=False, top=0.03)
    elif f == "speak-wide":                            # lip-sync: wide open mouth
        eye(-1); eye(1); brow(-1, -0.12, 0.1); brow(1, -0.12, 0.1)
        mouth_open(0.3, 0.44, 0.32, top=-0.02)


def figure(pen: Pen, x, y, body="stand", arms="down", legs="stand", face="neutral", s=1.0, flip=False,
           gaze=(0.0, 0.0), tilt=0.0, col=INK, sw=SW, hands=True, feet=True, turn=0.0, prop=None, scene=None, bend=0.0, anim=False, gait=None, hand=None):
    """Draw one figure with the hip at (x, y); adds to pen.

    turn  head turn -1..1 (0.45 three-quarter, 0.9 profile)   bend  spine curve in units (+ bows the back away from the facing side)
    gait  'walk' | 'run': with anim=True the legs cycle, arms swing against them, the upper body bobs
    hand  hand style (or one per arm) from HAND_STYLES; default follows the arm pose (HAND_STYLE)
    prop  object in the hand(s): see PROPS    scene  chair | desk (furniture behind a seated figure; desk adds a side-view laptop)
    Proportions: head radius HEAD_R, body tables scaled by BK so an upright figure is about 4.25 heads tall.
    """
    sg = -1 if flip else 1
    b = BODIES[body]
    k = s * BK
    if not gait:
        y = y + LEG_DROP.get(legs, 0.0) * k
    if scene:
        _scene(pen, scene, (x, y), sg, s, col)

    def P(o, base=(0, 0)):
        return (x + (base[0] + o[0]) * sg * k, y + (base[1] + o[1]) * k)

    hip = P((0, 0))
    neck = P(b["neck"])
    sh = (b["shoulder"][0] + 0.31 * bend, b["shoulder"][1])          # shoulders ride on the curved spine
    r = HEAD_R * s
    run = gait == "run"
    walking = bool(anim and gait == "walk")
    if run:
        n_run = 16
        poses = [_run_pose(RUN_T0 + i / n_run) for i in range(n_run + 1)]
        pose0 = poses[0]
        y = y + pose0["dy"] * k                        # the body sits at the still pose's height (P reads y late)
        hip = P((0, 0))
        neck = P(b["neck"])
        if anim:
            vals = ";".join(f"0 {(po['dy'] - pose0['dy']) * k:.1f}" for po in poses)
            pen.begin("body")
            pen.raw(f'<animateTransform attributeName="transform" type="translate" values="{vals}" dur="{RUN_T}s" repeatCount="indefinite"/>')
    # legs and feet: long flat oval shoes
    if run:
        for li in (0, 1):
            fr = [(P(po["legs"][li][0]), P(po["legs"][li][1])) for po in poses]
            ds = [_limb_d([hip, kn, ft], sw) for kn, ft in fr]
            f0 = fr[0][1]
            inner = f'<animate attributeName="d" values="{";".join(ds)}" dur="{RUN_T}s" repeatCount="indefinite"/>' if anim else ""
            pen.path(ds[0], [hip] + [q for kn, ft in fr for q in (kn, ft)] if anim else [hip, fr[0][0], f0], 0.6, col, col, inner=inner)
            if feet:
                if anim:
                    tr = ";".join(f"{ft[0] - f0[0]:.1f} {ft[1] - f0[1]:.1f}" for kn, ft in fr)
                    ang = []
                    for kn, ft in fr:                  # the shoe turns with the shin: toe down when the heel is kicked up
                        ang.append(f"{-0.45 * math.degrees(math.atan2(ft[1] - kn[1], (ft[0] - kn[0]) * sg)) * sg + 0.0:.1f} {f0[0]:.1f} {f0[1]:.1f}")
                    pen.begin(None)
                    pen.raw(f'<animateTransform attributeName="transform" type="translate" values="{tr}" dur="{RUN_T}s" repeatCount="indefinite"/>')
                    pen.begin(None)
                    pen.raw(f'<animateTransform attributeName="transform" type="rotate" values="{";".join(ang)}" dur="{RUN_T}s" repeatCount="indefinite"/>')
                    pen.ellipse((f0[0] + 20 * sg * s, f0[1] + 6 * s), 36 * s, 9.5 * s, 0, sw=sw * 0.8, col=col)
                    pen.end(); pen.end()
                    for kn, ft in fr[1:]:
                        pen._pt(ft[0] + 20 * sg * s, ft[1] + 6 * s, 44 * s)
                else:
                    pen.ellipse((f0[0] + 20 * sg * s, f0[1] + 6 * s), 36 * s, 9.5 * s, 0, sw=sw * 0.8, col=col)
    elif walking:
        _gait_legs(pen, hip, P, sg, s, sw, col, gait, feet)
        g = GAITS[gait]
        bob = ";".join(f"0 {-g['bob'] * (1 - math.cos(4 * math.pi * i / 12)) / 2:.1f}" for i in range(13))
        pen.begin("upper")
        pen.raw(f'<animateTransform attributeName="transform" type="translate" values="{bob}" dur="{g["T"]}s" repeatCount="indefinite"/>')
    else:
        for leg in LEGS[legs]:
            pts = [hip] + [P(p) for p in leg]
            pen.path(_limb_d(pts, sw), pts, 0.6, col, col)
            if feet:
                fx, fy = pts[-1]
                pen.ellipse((fx + 20 * sg * s, fy + 6 * s), 36 * s, 9.5 * s, 0, sw=sw * 0.8, col=col)
    # torso: one slightly bowed line, curved when `bend`
    if bend:
        mid = ((neck[0] + hip[0]) / 2 + bend * sg * k, (neck[1] + hip[1]) / 2)
        pen.path(_taper_d(_bezier_line(hip, mid, neck), sw, (0.72, 0.5)), [hip, mid, neck], 0.6, col, col)
    else:
        pen.path(_taper_d(_bezier_line(hip, ((neck[0] + hip[0]) / 2 + 2.5, (neck[1] + hip[1]) / 2), neck), sw, (0.72, 0.5)), [hip, neck], 0.6, col, col)
    if run:                                            # elbows bent, big drive against the legs; fists
        for ai in (0, 1):
            fr = [(P(po["arms"][ai][0], sh), P(po["arms"][ai][1], sh)) for po in poses]
            sp = P(sh)
            ds = [_limb_d([sp, el, hd], sw, 18.0) for el, hd in fr]
            inner = f'<animate attributeName="d" values="{";".join(ds)}" dur="{RUN_T}s" repeatCount="indefinite"/>' if anim else ""
            pen.path(ds[0], [sp] + [q for el, hd in fr for q in (el, hd)] if anim else [sp, fr[0][0], fr[0][1]], 0.6, col, col, inner=inner)
            e0, h0 = fr[0]
            hp = [e0, h0]
            if anim:
                tr = ";".join(f"{hd[0] - h0[0]:.1f} {hd[1] - h0[1]:.1f}" for el, hd in fr)
                a0 = math.degrees(math.atan2(h0[1] - e0[1], h0[0] - e0[0]))
                rt = ";".join(f"{math.degrees(math.atan2(hd[1] - el[1], hd[0] - el[0])) - a0:.1f} {h0[0]:.1f} {h0[1]:.1f}" for el, hd in fr)
                pen.begin(None)
                pen.raw(f'<animateTransform attributeName="transform" type="translate" values="{tr}" dur="{RUN_T}s" repeatCount="indefinite"/>')
                pen.begin(None)
                pen.raw(f'<animateTransform attributeName="transform" type="rotate" values="{rt}" dur="{RUN_T}s" repeatCount="indefinite"/>')
                _hand(pen, hp, "fist", s, sw, col, anim=False)
                pen.end(); pen.end()
                for el, hd in fr[1:]:
                    pen._pt(hd[0], hd[1], 26 * s)
            else:
                _hand(pen, hp, "fist", s, sw, col)
    else:
        # arms: compute first so a prop can be drawn under the hands
        arm_pts = []
        for arm in ARMS[arms]:
            arm_pts.append([P(sh)] + [P(p, sh) for p in arm])
        hand_pts = [pts[-1] for pts in arm_pts]
        grip = PAPER if (prop or scene) else "none"
        swing = ARM_ANIM.get(arms) if anim else None
        held = PROP_HOLD.get(prop) if prop else None

        styles = hand if isinstance(hand, (list, tuple)) else ([hand] * len(arm_pts) if hand else None)

        def style_of(ai):
            if styles:
                return styles[min(ai, len(styles) - 1)]
            if prop and (held == "both" or ai == 0):
                return "grip"
            if scene == "desk" and arms == "desk":
                return "type"
            hs = HAND_STYLE.get(arms)
            return hs[min(ai, len(hs) - 1)] if hs else "oval"

        def draw_arm(pts, ai=0):
            pen.path(_limb_d(pts, sw, 18.0), pts, 0.6, col, col)
            if hands:
                st = style_of(ai)
                _hand(pen, pts, st, s, sw, col, anim=anim, fill=grip, flick=14 if (anim and st == "open" and arms == "wave") else 0.0)

        def arm_motion(ai, pts):                           # swing about the shoulder, outward only
            if walking and arms == "swing":                # arms swing against the legs, both ways
                return _rot_cycle(pts[0][0], pts[0][1], GAITS[gait]["arm"], GAITS[gait]["T"], phase=0.5 if ai == 0 else 0.0)
            if swing and ai < len(swing) and swing[ai][0]:
                amp, dur = swing[ai]
                return _rot(pts[0][0], pts[0][1], amp, dur)
            return None

        if prop and anim and held == "both":               # both hands carry it: prop and arms sway as one group
            amp, dur = PROP_SWING.get(prop, (3, 1.6))
            mx, my = pts_mid = ((arm_pts[0][0][0] + arm_pts[-1][0][0]) / 2, arm_pts[0][0][1])
            pen.begin("grip"); pen.raw(_rot(mx, my, amp, dur))
            _prop(pen, prop, hand_pts, sg, s, col, anim=True)
            for ai, pts in enumerate(arm_pts):
                draw_arm(pts, ai)
            pen.end()
        else:
            for ai, pts in enumerate(arm_pts):
                if prop and ai == 0:                       # the gripping hand: prop moves with the arm
                    if anim and held == "near":
                        amp, dur = PROP_SWING.get(prop, (3, 1.6))
                        pen.begin("arm0"); pen.raw(_rot(pts[0][0], pts[0][1], amp, dur))
                        _prop(pen, prop, hand_pts, sg, s, col, anim=True)
                        draw_arm(pts, ai)
                        pen.end()
                    else:
                        _prop(pen, prop, hand_pts, sg, s, col, anim=False)
                        draw_arm(pts, ai)
                    continue
                mo = arm_motion(ai, pts)
                if mo:
                    pen.begin(f"arm{ai}"); pen.raw(mo)
                draw_arm(pts, ai)
                if mo:
                    pen.end()
    # head: sits straight on the neck (no neck line), rolled by `tilt`
    d = b["dir"]
    dl = math.hypot(*d)
    ta = math.radians(tilt * sg)
    dx, dy = d[0] / dl * sg, d[1] / dl
    dx, dy = dx * math.cos(ta) - dy * math.sin(ta), dx * math.sin(ta) + dy * math.cos(ta)
    c = (neck[0] + dx * r, neck[1] + dy * r)
    rot = math.degrees(math.atan2(dx, -dy))               # head's own roll
    pen.begin("head")
    if anim:                                              # head rocks about the neck joint
        amp, dur = HEAD_ANIM.get(face, (2.5, 3.4))
        nx, ny = neck
        vals = f"0 {nx:.1f} {ny:.1f};{amp} {nx:.1f} {ny:.1f};0 {nx:.1f} {ny:.1f};{-amp*0.7:.1f} {nx:.1f} {ny:.1f};0 {nx:.1f} {ny:.1f}"
        pen.raw(f'<animateTransform attributeName="transform" type="rotate" values="{vals}" dur="{dur}s" repeatCount="indefinite"/>')
    pts = []
    n = 14
    for i in range(n + 3):                                # overlap a little at the end, like a hand-drawn circle
        a_ = math.radians(-105 + 360 * i / n)
        rr = r * (1 + pen.j(0.016))
        pts.append((c[0] + rr * math.cos(a_), c[1] + rr * math.sin(a_)))
    pen.path(_catmull(pts), pts, sw * 1.08, col)

    def HT(px, py):                                       # head-local -> canvas for the hair
        a_ = math.radians(rot)
        px = px * (1 - 0.18 * abs(turn)) + turn * 0.14
        return (c[0] + (px * math.cos(a_) - py * math.sin(a_)) * r * sg, c[1] + (px * math.sin(a_) + py * math.cos(a_)) * r)
    # hair: uneven strands, a short hook on the left and a longer arc curling right
    tA = [HT(-0.46, -0.93), HT(-0.60, -1.04), HT(-0.60, -1.17), HT(-0.46, -1.23)]
    tB = [HT(-0.16, -0.99), HT(-0.22, -1.16), HT(0.00, -1.32), HT(0.26, -1.24)]
    tC = [HT(0.14, -1.0), HT(0.14, -1.12), HT(0.30, -1.21), HT(0.44, -1.12)]
    for t in (tA, tB, tC):
        pen.path(f"M{t[0][0]:.1f},{t[0][1]:.1f} C{t[1][0]:.1f},{t[1][1]:.1f} {t[2][0]:.1f},{t[2][1]:.1f} {t[3][0]:.1f},{t[3][1]:.1f}",
                 t, sw * 0.62, col)
    _face(pen, c, r, face, gaze, rot, sg, turn=turn, blink=anim)
    pen.end()
    if walking:
        pen.end()
    if run and anim:
        pen.end()


# ---------- props held in the hands, furniture, annotation marks ----------
def _poly_closed(pen, pts, sw, col=INK, fill="none"):
    d = "M" + " L".join(f"{p[0]:.1f},{p[1]:.1f}" for p in pts) + "Z"
    pen.path(d, pts, sw, col, fill)


def _rect(pen, c, w, h, rot, sw, col=INK, fill="none"):
    ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    pts = [(c[0] + px * ca - py * sa, c[1] + px * sa + py * ca) for px, py in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
    _poly_closed(pen, pts, sw, col, fill)
    return pts


def mark_question(pen, top, h, col=RED, sw=6.0):
    """Hand-drawn question mark; `top` is the centre of its top edge, h its height."""
    x, y = top
    d = (f"M{x-0.30*h:.1f},{y+0.30*h:.1f} C{x-0.30*h:.1f},{y-0.04*h:.1f} {x+0.34*h:.1f},{y-0.04*h:.1f} {x+0.32*h:.1f},{y+0.28*h:.1f} "
         f"C{x+0.30*h:.1f},{y+0.52*h:.1f} {x:.1f},{y+0.50*h:.1f} {x:.1f},{y+0.74*h:.1f}")
    pen.path(d, [(x - 0.3 * h, y), (x + 0.34 * h, y + 0.3 * h), (x, y + 0.74 * h)], sw, col)
    pen.ellipse((x, y + 1.02 * h), sw * 0.45, sw * 0.45, 0, sw=sw * 0.6, col=col, fill=col)


def mark_exclaim(pen, top, h, col=RED, sw=6.5):
    x, y = top
    pen.seg((x - 0.02 * h, y), (x, y + 0.72 * h), sw, col, 1.0)
    pen.ellipse((x, y + 1.02 * h), sw * 0.45, sw * 0.45, 0, sw=sw * 0.6, col=col, fill=col)


def _rot(cx, cy, amp, dur, swing_back=0.35, begin=0.0):
    """animateTransform rotate about (cx, cy): out to `amp`, back, a little the other way, back; repeats."""
    v = f"0 {cx:.1f} {cy:.1f};{amp} {cx:.1f} {cy:.1f};0 {cx:.1f} {cy:.1f};{amp*swing_back:.1f} {cx:.1f} {cy:.1f};0 {cx:.1f} {cy:.1f}"
    return f'<animateTransform attributeName="transform" type="rotate" values="{v}" dur="{dur}s" begin="{begin}s" repeatCount="indefinite"/>'


def _shift(dx, dy, dur, begin=0.0):
    v = f"0 0;{dx} {dy};0 0;{dx*0.4:.1f} {dy*0.4:.1f};0 0"
    return f'<animateTransform attributeName="transform" type="translate" values="{v}" dur="{dur}s" begin="{begin}s" repeatCount="indefinite"/>'


# how a held prop is carried: which hands grip it, and how the grip sways (degrees, seconds)
PROP_HOLD = {"note": "near", "mug": "near", "flag": "near", "magnifier": "near", "pencil": "near", "paper": "both", "box": "both"}
PROP_SWING = {"note": (5, 1.5), "mug": (4, 2.6), "flag": (6, 1.1), "magnifier": (9, 1.9), "pencil": (7, 0.35), "paper": (2.5, 2.0), "box": (2, 1.0)}


# ---------- running: its own model, not a quicker walk ----------
# forward lean, thigh swing -27..+63 degrees, knee folding to ~100 degrees (heel to the seat), elbows bent ~90 degrees and
# driving hard, and a flight phase where the whole body rises. Legs and arms are forward kinematics, not IK.
RUN_T = 0.62          # seconds per cycle
RUN_T0 = 0.125        # phase of the still pose: both feet off the ground, one reaching, one kicked back
RUN_SF = 0.36         # fraction of the cycle one foot spends on the ground (walking is 0.5; running leaves a flight phase)
RUN_XS = 40.0         # stance foot travels +XS .. -XS under the hip, at body speed
# swing path of the foot relative to the hip: (x, height above the stance level), toe-off -> heel kick -> knee drive -> reach -> landing
RUN_SWING = [(-40, 0), (-84, 62), (-62, 136), (6, 156), (58, 96), (46, 12), (40, 0)]


def _rounded(pts, rad=26.0, bow=0.035):
    """Polyline with softly rounded joints (quadratic fillets) and a faint bow on each straight run, like a hand-drawn line.
    Same path structure for every pose, so animated `d` morphs stay smooth and nothing overshoots on a folded knee or elbow."""
    def run(a, b, k):                                  # straight run a -> b, bowed to alternating sides
        L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1.0
        o = bow * L * (1 if k % 2 == 0 else -1)
        c = ((a[0] + b[0]) / 2 - (b[1] - a[1]) / L * o, (a[1] + b[1]) / 2 + (b[0] - a[0]) / L * o)
        return f" Q{c[0]:.1f},{c[1]:.1f} {b[0]:.1f},{b[1]:.1f}"
    d = f"M{pts[0][0]:.1f},{pts[0][1]:.1f}"
    cur = pts[0]
    for i in range(1, len(pts) - 1):
        p0, p1, p2 = pts[i - 1], pts[i], pts[i + 1]
        l0 = math.hypot(p1[0] - p0[0], p1[1] - p0[1]) or 1.0
        l2 = math.hypot(p2[0] - p1[0], p2[1] - p1[1]) or 1.0
        r0, r2 = min(rad, l0 * 0.5), min(rad, l2 * 0.5)
        a = (p1[0] + (p0[0] - p1[0]) * r0 / l0, p1[1] + (p0[1] - p1[1]) * r0 / l0)
        b = (p1[0] + (p2[0] - p1[0]) * r2 / l2, p1[1] + (p2[1] - p1[1]) * r2 / l2)
        d += run(cur, a, i - 1) + f" Q{p1[0]:.1f},{p1[1]:.1f} {b[0]:.1f},{b[1]:.1f}"
        cur = b
    return d + run(cur, pts[-1], len(pts) - 2)


def _centerline(pts, rad=26.0, bow=0.035, kr=10, kf=6):
    """Dense centre line of a rounded, faintly bowed polyline; the point count depends only on len(pts), so morphs stay consistent."""
    def quad(a, c, b, k):
        return [((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1])
                for t in ((j + 1) / k for j in range(k))]

    def run(a, b, i):
        L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1.0
        o = bow * L * (1 if i % 2 == 0 else -1)
        c = ((a[0] + b[0]) / 2 - (b[1] - a[1]) / L * o, (a[1] + b[1]) / 2 + (b[0] - a[0]) / L * o)
        return quad(a, c, b, kr)
    out, cur = [pts[0]], pts[0]
    for i in range(1, len(pts) - 1):
        p0, p1, p2 = pts[i - 1], pts[i], pts[i + 1]
        l0 = math.hypot(p1[0] - p0[0], p1[1] - p0[1]) or 1.0
        l2 = math.hypot(p2[0] - p1[0], p2[1] - p1[1]) or 1.0
        r0, r2 = min(rad, l0 * 0.5), min(rad, l2 * 0.5)
        a = (p1[0] + (p0[0] - p1[0]) * r0 / l0, p1[1] + (p0[1] - p1[1]) * r0 / l0)
        b = (p1[0] + (p2[0] - p1[0]) * r2 / l2, p1[1] + (p2[1] - p1[1]) * r2 / l2)
        out += run(cur, a, i - 1) + quad(a, p1, b, kf)
        cur = b
    return out + run(cur, pts[-1], len(pts) - 2)


def _bezier_line(a, c, b, k=24):
    return [((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1])
            for t in (j / k for j in range(k + 1))]


TAPER = (0.6, 0.58)   # width profile along a limb: 0.6 of the pen at both ends, 1.18 in the middle (thin at the ends, fuller between)


def _taper_d(center, W, prof=TAPER, ncap=5):
    """Filled outline of a line whose width is W*(prof0 + prof1*sin(pi*s)), s = fraction of arc length, with round ends."""
    n = len(center)
    cum = [0.0]
    for i in range(1, n):
        cum.append(cum[-1] + math.hypot(center[i][0] - center[i - 1][0], center[i][1] - center[i - 1][1]))
    tot = cum[-1] or 1.0
    left, right, tang = [], [], []
    for i in range(n):
        dx, dy = center[min(i + 1, n - 1)][0] - center[max(i - 1, 0)][0], center[min(i + 1, n - 1)][1] - center[max(i - 1, 0)][1]
        dl = math.hypot(dx, dy) or 1.0
        tang.append((dx / dl, dy / dl))
        w = W * (prof[0] + prof[1] * math.sin(math.pi * cum[i] / tot)) / 2
        left.append((center[i][0] - dy / dl * w, center[i][1] + dx / dl * w))
        right.append((center[i][0] + dy / dl * w, center[i][1] - dx / dl * w))

    def cap(c, t, w, sgn):                             # half circle round the end, from one side to the other
        pts = []
        for j in range(1, ncap):
            a = math.pi * j / ncap
            nx, ny = -t[1], t[0]
            pts.append((c[0] + sgn * (t[0] * math.sin(a) * w) - nx * math.cos(a) * w * sgn, c[1] + sgn * (t[1] * math.sin(a) * w) - ny * math.cos(a) * w * sgn))
        return pts
    w_end = W * (prof[0]) / 2
    poly = left + cap(center[-1], tang[-1], w_end, 1) + right[::-1] + cap(center[0], tang[0], w_end, -1)
    return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in poly) + "Z"


def _limb_d(pts, W, rad=26.0, kr=10, kf=6):
    """Filled outline of a limb. kr / kf: samples per straight run / per rounded joint (fewer = smaller files)."""
    return _taper_d(_centerline(pts, rad, kr=kr, kf=kf), W)


def _rounded_unused(pts, rad=26.0, bow=0.035):
    return None


def _catmull_pt(pts, u):
    n = len(pts) - 1
    f = min(max(u, 0.0), 1.0) * n
    i = min(int(f), n - 1)
    t = f - i
    p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n)]
    return tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                        + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in (0, 1))


def _two_bone(fx, fy, L=152.0):
    d = math.hypot(fx, fy)
    d = max(min(d, 2 * L - 0.5), 20.0)
    sc = d / math.hypot(fx, fy)
    fx, fy = fx * sc, fy * sc
    h = math.sqrt(max(L * L - (d / 2) ** 2, 0.0))
    return (fx / 2 + fy / d * h, fy / 2 - fx / d * h), (fx, fy)       # knee bends forward (+x)


def _run_pose(t, A1=92.0, A2=78.0):
    """Hip-relative knees and feet, shoulder-relative elbows and hands (body units) and the body's drop dy (+ = lower)."""
    h = 289 - 11 * math.cos(4 * math.pi * (t - 0.18))                   # hip height: lowest at mid-stance, highest in flight
    legs = []
    for li in (0, 1):
        tt = (t + 0.5 * li) % 1.0
        if tt < RUN_SF:                                                 # stance: foot on the floor, moving back under the body
            u = tt / RUN_SF
            fx, fy = RUN_XS - 2 * RUN_XS * u, h
        else:                                                           # swing: heel kick, knee drive, reach
            x, lift = _catmull_pt(RUN_SWING, (tt - RUN_SF) / (1 - RUN_SF))
            fx, fy = x, h - lift
        legs.append(_two_bone(fx, fy))
    arms = []
    for ai in (0, 1):
        ph = 2 * math.pi * (t + 0.5 + 0.5 * ai)
        al = math.radians(4 + 52 * math.sin(ph))
        be = math.radians(88 + 16 * math.sin(ph))
        el = (A1 * math.sin(al), A1 * math.cos(al))
        arms.append((el, (el[0] + A2 * math.sin(al + be), el[1] + A2 * math.cos(al + be))))
    return dict(dy=300.0 - h, legs=legs, arms=arms)


def _rot_cycle(cx, cy, amp, dur, phase=0.0, n=8):
    """rotate about (cx, cy) as a sine of the gait cycle (swings both ways), `phase` in cycles"""
    vals = ";".join(f"{amp * math.sin(2 * math.pi * (i / n + phase)):.1f} {cx:.1f} {cy:.1f}" for i in range(n + 1))
    return f'<animateTransform attributeName="transform" type="rotate" values="{vals}" dur="{dur}s" repeatCount="indefinite"/>'


# ---------- gait: walking and running legs (SMIL on the leg path and the shoe) ----------
GAITS = {"walk": dict(A=48, lift=42, T=0.9, arm=14, bob=2.5), "run": dict(T=0.62)}   # run uses _run_pose


def _leg_pose(t, A, lift, L=152.0):
    """Hip-relative (knee, foot) in body units for gait phase t in [0,1): stance 0-.5 (foot drags back on the floor), swing .5-1 (lifts and returns)."""
    if t < 0.5:
        u = t / 0.5
        fx, fy = A - 2 * A * u, 300.0
    else:
        u = (t - 0.5) / 0.5
        fx, fy = -A + 2 * A * u, 300.0 - lift * math.sin(math.pi * u)
    d = math.hypot(fx, fy)
    if d > 2 * L - 0.5:                                # clamp: the leg cannot stretch
        fx, fy, d = fx * (2 * L - 0.5) / d, fy * (2 * L - 0.5) / d, 2 * L - 0.5
    h = math.sqrt(max(L * L - (d / 2) ** 2, 0.0))
    kx, ky = fx / 2 + fy / d * h, fy / 2 - fx / d * h  # knee bends forward (+x)
    return (kx, ky), (fx, fy)


def _gait_legs(pen, hip, P, sg, s, sw, col, gait, feet=True, n=12):
    g = GAITS[gait]
    for li in (0, 1):
        frames = []
        for i in range(n + 1):
            kn, ft = _leg_pose(((i / n) + li * 0.5) % 1.0, g["A"], g["lift"])
            frames.append((P(kn), P(ft)))
        ds = [_limb_d([hip, k, f], sw) for k, f in frames]
        pts = [hip] + [p for k, f in frames for p in (k, f)]
        inner = f'<animate attributeName="d" values="{";".join(ds)}" dur="{g["T"]}s" repeatCount="indefinite"/>'
        pen.path(ds[0], pts, 0.6, col, col, inner=inner)
        if feet:
            f0 = frames[0][1]
            tr = ";".join(f"{f[0] - f0[0]:.1f} {f[1] - f0[1]:.1f}" for k, f in frames)
            pen.begin(None)
            pen.raw(f'<animateTransform attributeName="transform" type="translate" values="{tr}" dur="{g["T"]}s" repeatCount="indefinite"/>')
            pen.ellipse((f0[0] + 20 * sg * s, f0[1] + 6 * s), 36 * s, 9.5 * s, 0, sw=sw * 0.8, col=col)
            pen.end()
            for k, f in frames[1:]:
                pen._pt(f[0] + 20 * sg * s, f[1] + 6 * s, 40 * s)


# ---------- hands with fingers ----------
HAND_STYLES = ["oval", "open", "point", "fist", "thumb", "grip", "type", "ok", "peace", "palm", "shush"]
# per arm: the first (near) arm carries the gesture, the other hand is a loose fist or relaxed, never a second gesture
HAND_STYLE = {"wave": ["open", "fist"], "up": ["open", "open"], "cheer": ["open", "fist"], "lift": ["fist", "fist"], "point": ["point", "fist"],
              "present": ["open", "open"], "open_hand": ["open", "fist"], "shrug": ["open", "open"], "give": ["open", "fist"],
              "hold_out": ["open", "fist"], "facepalm": ["open", "fist"], "head": ["open", "open"], "think": ["point", "fist"],
              "hips": ["fist", "fist"], "clasp": ["fist", "fist"], "cross": ["fist", "fist"], "reach_up": ["open", "fist"],
              "push": ["open", "open"], "scratch": ["open", "fist"], "thumbs_up": ["thumb", "fist"], "fist_up": ["fist", "fist"],
              "desk": ["type", "type"], "mouth": ["grip", "fist"],
              "salute": ["open", "fist"], "surrender": ["palm", "palm"], "gasp": ["open", "fist"], "shush": ["shush", "fist"],
              "clap": ["oval", "oval"], "cup_ear": ["open", "fist"], "stop": ["palm", "fist"], "beckon": ["open", "fist"],
              "flex": ["fist", "fist"], "point_down": ["point", "fist"], "rub_hands": ["oval", "oval"], "behind_back": ["fist", "fist"],
              "point_up": ["point", "fist"], "pray": ["oval", "oval"], "stretch_up": ["open", "open"], "reach_forward": ["open", "open"],
              "pull": ["grip", "grip"], "throw_back": ["fist", "fist"], "shield": ["fist", "fist"], "dance": ["open", "open"],
              "lie": ["oval", "oval"]}


def _hand(pen, pts, style, s, sw, col, anim=False, fill="none", flick=0.0):
    """Hand at the end of an arm (pts[-2] -> pts[-1]). Hands are small plain ovals; a gesture is one narrow
    outlined capsule (the raised index finger or thumb) on the oval, with a few emphasis ticks. +y of the local frame is world-up."""
    (x0, y0), (x1, y1) = pts[-2], pts[-1]
    ang = math.atan2(y1 - y0, x1 - x0)
    ca, sa = math.cos(ang), math.sin(ang)
    side = -1 if ca >= 0 else 1
    deg = math.degrees(ang)
    lw = sw * 0.85

    def H(x, y):
        y *= side
        return (x1 + (x * ca - y * sa) * s, y1 + (x * sa + y * ca) * s)

    def palm(cx, rx, ry, f=PAPER):
        pen.ellipse(H(cx, 0), rx * s, ry * s, deg, sw=lw, col=col, fill=f)

    def capsule(b, e, wd, rock=0.0, dur=1.0, begin=0.0):
        """Narrow outlined finger from local point b to e, width wd (rounded ends), paper-filled."""
        p0, p1 = H(*b), H(*e)
        L = math.hypot(p1[0] - p0[0], p1[1] - p0[1]) or 1.0
        h = wd * s / 2
        nx, ny = -(p1[1] - p0[1]) / L * h, (p1[0] - p0[0]) / L * h
        d = (f"M{p0[0]+nx:.1f},{p0[1]+ny:.1f} L{p1[0]+nx:.1f},{p1[1]+ny:.1f} A{h:.1f},{h:.1f} 0 0 0 {p1[0]-nx:.1f},{p1[1]-ny:.1f} "
             f"L{p0[0]-nx:.1f},{p0[1]-ny:.1f} A{h:.1f},{h:.1f} 0 0 0 {p0[0]+nx:.1f},{p0[1]+ny:.1f}Z")
        pts_ = [(p0[0] + nx, p0[1] + ny), (p1[0] + nx, p1[1] + ny), (p1[0] - nx, p1[1] - ny), (p0[0] - nx, p0[1] - ny)]
        if anim and rock:
            pen.begin(None)
            pen.raw(_rot(p0[0], p0[1], rock, dur, begin=begin))
            pen.path(d, pts_, lw * 0.9, col, PAPER)
            pen.end()
        else:
            pen.path(d, pts_, lw * 0.9, col, PAPER)

    def line(a_, b_, w=None):
        pa, pb = H(*a_), H(*b_)
        pen.path(f"M{pa[0]:.1f},{pa[1]:.1f} L{pb[0]:.1f},{pb[1]:.1f}", [pa, pb], w or lw * 0.55, col)

    def ticks(cx, cy, angs, r0=9.0, r1=16.0):          # emphasis ticks radiating from the finger tip
        if anim:
            pen.begin(None)
            pen.raw('<animate attributeName="opacity" values="1;0.15;1" dur="0.8s" repeatCount="indefinite"/>')
        for a_ in angs:
            c_, s_ = math.cos(math.radians(a_)), math.sin(math.radians(a_))
            line((cx + r0 * c_, cy + r0 * s_), (cx + r1 * c_, cy + r1 * s_), lw * 0.6)
        if anim:
            pen.end()

    if flick and anim:                                 # the whole hand flicks about the wrist (waving)
        pen.begin(None)
        pen.raw(_rot_cycle(x1, y1, flick, 0.5))
    if style == "open":                                # mitten with a thumb: a flat open hand
        capsule((7, 5), (12, 18), 7, rock=6, dur=1.3)
        palm(13, 13, 10)
        line((19, -3), (26, -3)); line((19, 2.5), (26, 2.5))
    elif style == "point":                             # round fist, one raised index finger
        capsule((13, 3.5), (39, 7.5), 6.6, rock=6, dur=0.8)
        palm(9, 9.5, 9.5)
        ticks(39, 7.5, (38, 72, 106), 11.0, 18.0)
    elif style == "fist":
        palm(10, 11, 10)
    elif style == "thumb":                             # round fist, thumb up
        capsule((9, 5), (9, 25), 7, rock=14, dur=0.7)
        palm(10, 11, 10)
        ticks(9, 25, (30, 75, 120), 9.0, 16.0)
    elif style == "grip":                              # fingers are hidden behind the held object
        palm(8, 12.5, 10.5)
    elif style == "type":
        if anim:
            pen.begin(None)
            pen.raw(_rot(x1, y1, 4, 0.26))
        palm(10, 12, 9.5)
        line((17, -3), (24, -3)); line((17, 2), (24, 2))
        if anim:
            pen.end()
    elif style == "palm":                              # flat hand held up, four fingers fanned, thumb to the side
        for b_, e_ in (((22, -9), (42, -14)), ((24, -3), (46, -5)), ((24, 3), (46, 5)), ((22, 9), (42, 14))):
            capsule(b_, e_, 5.6)
        capsule((9, 10), (19, 22), 6.0)
        palm(14, 14, 11.5)
    elif style == "ok":                                # thumb and index make a ring, three fingers fanned
        for b_, e_ in (((17, -3), (38, -5)), ((16, -8), (35, -15)), ((15, -12), (30, -23))):
            capsule(b_, e_, 5.4)
        palm(11, 12, 10.5)
        pen.ellipse(H(28, 8), 8.5 * s, 8 * s, deg, sw=lw * 0.9, col=col, fill="none")
    elif style == "peace":                             # fist with index and middle finger raised in a V
        capsule((13, 4), (40, 15), 6.0, rock=4, dur=1.2)
        capsule((13, -1), (42, -8), 6.0, rock=-4, dur=1.2)
        palm(9, 10.5, 10)
    elif style == "shush":                             # one index finger, no emphasis ticks
        capsule((12, 0), (36, 0), 6.0)
        palm(8, 9.5, 9.5)
    else:                                              # oval: the plain mitt
        pen.ellipse(H(10, 0), 15 * s, 10 * s, deg, sw=lw, col=col, fill=fill)
    if flick and anim:
        pen.end()


def make_hand(style, anim=False, scale=3.2):
    """Close-up of one hand on a short arm, for the library sheet."""
    pen = Pen("hand-" + style)
    sw = SW * 1.6
    arm = [(-60.0, 0.0), (0.0, 0.0)]
    pen.poly(arm, sw, INK, 1.0)
    _hand(pen, arm, style, scale, sw, INK, anim=anim, flick=16 if (anim and style == "open") else 0.0)
    return svg_doc(pen, "group", pad=30 if anim else 10)


def _prop(pen, name, hands, sg, s, col, anim=False):
    """Draw a prop where the figure's hands are. hands = canvas hand positions, near arm first.
    anim: add the prop's own motion (note flutters, steam rises, flag ripples, lens sways, box bobs)."""
    h0 = hands[0]
    hm = ((hands[0][0] + hands[-1][0]) / 2, (hands[0][1] + hands[-1][1]) / 2)
    k = s
    ln = 5.0
    if name == "note":                                 # sticky note held up by the near hand
        c = (h0[0] + sg * 16 * k, h0[1] - 38 * k)
        if anim:                                       # flutters about its centre
            pen.begin(None); pen.raw(_rot(c[0], c[1], 4 * sg, 1.3))
        pts = _rect(pen, c, 98 * k, 88 * k, -6 * sg, ln, "#333638", YEL)
        for i, wd in enumerate((54, 38)):
            y = c[1] - 14 * k + i * 22 * k
            pen.seg((c[0] - 34 * k * sg, y), (c[0] - 34 * k * sg + wd * k * sg, y - 2), 4, GREY, 0.8)
        if anim:
            pen.end()
    elif name == "paper":                              # sheet held in both hands at chest height
        c = (hm[0] + sg * 30 * k, hm[1] - 40 * k)
        if anim:
            pen.begin(None); pen.raw(_rot(c[0], c[1] + 50 * k, 2.5 * sg, 2.4))      # page tips about the bottom edge
        _rect(pen, c, 100 * k, 112 * k, 3 * sg, ln, "#333638", PAPER)
        for i in range(4):
            y = c[1] - 32 * k + i * 20 * k
            pen.seg((c[0] - 34 * k, y), (c[0] + (34 - 12 * (i == 3)) * k, y), 4, GREY, 0.8)
        if anim:
            pen.end()
    elif name == "mug":                                # coffee mug at the mouth, tilted
        c = (h0[0] + sg * 6 * k, h0[1] - 10 * k)
        if anim:                                       # sips: tips towards the mouth and back
            pen.begin(None); pen.raw(_rot(h0[0], h0[1], -9 * sg, 3.0))
        _rect(pen, c, 44 * k, 52 * k, 14 * sg, ln, col, PAPER)
        pen.path(f"M{c[0]+sg*22*k:.1f},{c[1]-12*k:.1f} q{sg*22*k:.1f},{4*k:.1f} {sg*2*k:.1f},{28*k:.1f}", [(c[0] + sg * 36 * k, c[1])], ln, col)
        for di, dx in enumerate((-8, 8)):
            inner = (f'<animate attributeName="opacity" values="0.95;0.25;0.95" dur="{1.3 + 0.4 * di}s" repeatCount="indefinite"/>'
                     f'<animateTransform attributeName="transform" type="translate" values="0 0;0 {-7 * k:.1f};0 0" dur="{1.3 + 0.4 * di}s" repeatCount="indefinite"/>') if anim else ""
            pen.path(f"M{c[0]+dx*k:.1f},{c[1]-44*k:.1f} q{-6*k:.1f},{-10*k:.1f} 0,{-18*k:.1f} q{6*k:.1f},{-10*k:.1f} 0,{-18*k:.1f}",
                     [(c[0] + dx * k, c[1] - 80 * k)], 4.2, GREY, inner=inner)
        if anim:
            pen.end()
    elif name == "box":                                # cardboard box carried in front
        c = (hm[0] + sg * 12 * k, hm[1] - 38 * k)
        if anim:                                       # the load shifts with each step
            pen.begin(None); pen.raw(_shift(0, -5 * k, 0.9))
        _rect(pen, c, 120 * k, 92 * k, 0, ln, col, "#F3E4C8")
        pen.seg((c[0] - 60 * k, c[1] - 22 * k), (c[0] + 60 * k, c[1] - 22 * k), 4.4, col, 0.6)
        if anim:
            pen.end()
    elif name == "flag":                               # red pennant on a stick
        top = (h0[0] + 4 * sg * k, h0[1] - 200 * k)
        pen.seg((h0[0], h0[1] + 20 * k), top, 6, col, 1.5)
        tip = [top, (top[0] + sg * 84 * k, top[1] + 22 * k), (top[0], top[1] + 48 * k)]
        if anim:                                       # cloth ripples: the free tip moves up and down
            def dd(dy1, dy2):
                return (f"M{top[0]:.1f},{top[1]:.1f} L{top[0]+sg*84*k:.1f},{top[1]+(22+dy1)*k:.1f} L{top[0]:.1f},{top[1]+(48+dy2)*k:.1f}Z")
            vals = ";".join([dd(0, 0), dd(-9, 4), dd(2, -4), dd(8, 3), dd(0, 0)])
            inner = f'<animate attributeName="d" values="{vals}" dur="0.9s" repeatCount="indefinite"/>'
            pen.path(dd(0, 0), tip, 5, "#333638", RED, inner=inner)
        else:
            _poly_closed(pen, tip, 5, "#333638", RED)
    elif name == "magnifier":                          # lens a bit ahead of the hand
        lc = (h0[0] + sg * 52 * k, h0[1] - 46 * k)
        pen.seg(h0, (lc[0] - sg * 26 * k, lc[1] + 26 * k), 8, col, 1.0)
        pen.ellipse(lc, 38 * k, 38 * k, 0, sw=ln, col=col, fill="#EAF4FB")
        if anim:                                       # a glint sliding over the glass
            g0, g1 = (lc[0] - sg * 16 * k, lc[1] - 14 * k), (lc[0] - sg * 4 * k, lc[1] - 22 * k)
            inner = '<animate attributeName="opacity" values="0;0.9;0;0" keyTimes="0;.3;.6;1" dur="1.9s" repeatCount="indefinite"/>'
            pen.path(f"M{g0[0]:.1f},{g0[1]:.1f} Q{(g0[0]+g1[0])/2-4:.1f},{(g0[1]+g1[1])/2-6:.1f} {g1[0]:.1f},{g1[1]:.1f}", [g0, g1], 4, "#FFFFFF", extra=' opacity="0"', inner=inner)
    elif name == "pencil":
        a, b = (h0[0] - sg * 6 * k, h0[1] + 24 * k), (h0[0] + sg * 70 * k, h0[1] - 64 * k)
        pen.seg(a, b, 9, "#E8B93C", 0.6)
        pen.seg(b, (b[0] + sg * 14 * k, b[1] - 18 * k), 6, col, 0.3)
    else:
        raise ValueError(f"unknown prop {name}")


def _scene(pen, name, hip, sg, s, col):
    """Chair (and desk with laptop) behind a seated figure."""
    x, y = hip
    k = s * BK
    thin = SW * 0.7

    def P(dx, dy):
        return (x + dx * sg * k, y + dy * k)
    seat = 15
    floor = 226
    pen.seg(P(-80, seat), P(222, seat), thin, col, 2)                 # seat
    pen.seg(P(-80, seat), P(-86, -176), thin, col, 2)                 # back rest
    pen.seg(P(-72, seat), P(-72, floor), thin, col, 2)                # chair legs
    pen.seg(P(210, seat), P(210, floor), thin, col, 2)
    if name == "desk":
        top = -34
        pen.seg(P(118, top), P(540, top), SW * 0.78, col, 2)          # desk top
        pen.seg(P(290, top), P(290, floor), thin, col, 2)             # desk legs
        pen.seg(P(515, top), P(515, floor), thin, col, 2)
        # laptop seen from the side: base and a lid tilted away from the figure
        base = [P(208, top - 8), P(208, top - 18), P(408, top - 18), P(408, top - 8)]
        _poly_closed(pen, base, 5.6, "#333638", PAPER)
        lid = [P(396, top - 18), P(432, top - 186), P(450, top - 182), P(414, top - 18)]
        _poly_closed(pen, lid, 5.6, "#333638", PAPER)
        pen.ellipse(P(424, top - 104), 9 * k, 9 * k, 0, sw=3.2, col=GREY)
    elif name != "chair":
        raise ValueError(f"unknown scene {name}")


# ---------- annotation marks: thin hand-drawn arrows, underlines, ticks (the teacher's pen) ----------
def _jit(pen, pts, amp):
    return [(px + pen.j(amp), py + pen.j(amp)) for px, py in pts]


def mark_arrow(pen, a, b, bend=0.0, sw=6.5, col=INK, head=30.0, both=False):
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    dx, dy = b[0] - a[0], b[1] - a[1]
    Ln = math.hypot(dx, dy) or 1
    cx, cy = mx - dy / Ln * bend * Ln, my + dx / Ln * bend * Ln
    pen.path(f"M{a[0]:.1f},{a[1]:.1f} Q{cx:.1f},{cy:.1f} {b[0]:.1f},{b[1]:.1f}", [a, (cx, cy), b], sw, col)
    for tip, ctl in ((b, (cx, cy)),) + (((a, (cx, cy)),) if both else ()):
        ang = math.atan2(tip[1] - ctl[1], tip[0] - ctl[0])
        for da in (0.5, -0.5):
            pen.seg((tip[0] - head * math.cos(ang + da), tip[1] - head * math.sin(ang + da)), tip, sw, col, 1.0)


def mark_underline(pen, w=300, col=RED, sw=7.0, wavy=False):
    if wavy:
        pts = [(i * w / 12, 7 * math.sin(i * math.pi / 1.5) + pen.j(1.5)) for i in range(13)]
        pen.path(_catmull(pts), pts, sw, col)
    else:
        pen.seg((0, 0), (w, -5), sw, col, 4)
        pen.seg((w * 0.12, 20), (w * 0.82, 14), sw * 0.8, col, 3)


def mark_circle(pen, rx=170, ry=70, col=RED, sw=6.0):
    pts = []
    for i in range(40):                                # one and a bit turns, radius creeping out
        a = math.radians(-120 + i * 9.8)
        g = 1 + 0.06 * i / 39
        pts.append((rx * g * math.cos(a) + pen.j(2), ry * g * math.sin(a) + pen.j(1.5)))
    pen.path(_catmull(pts), pts, sw, col)


def mark_check(pen, col=GREEN, sw=9.0):
    pen.seg((0, 52), (34, 90), sw, col, 1.5)
    pen.seg((34, 90), (104, -6), sw, col, 3)


def mark_cross(pen, col=RED, sw=8.0):
    pen.seg((0, 0), (80, 84), sw, col, 3)
    pen.seg((82, -2), (-2, 86), sw, col, 3)


def mark_spark(pen, col=INK, sw=6.5):
    for ang, a, b in ((-90, 26, 66), (-40, 30, 62), (-140, 30, 62), (0, 30, 56), (180, 30, 56)):
        r1, r2 = math.radians(ang), math.radians(ang)
        pen.seg((a * math.cos(r1), a * math.sin(r1)), (b * math.cos(r2), b * math.sin(r2)), sw, col, 1.0)


def mark_speed(pen, col=INK, sw=6.0):
    for i, (x0, ln) in enumerate(((0, 120), (30, 90), (10, 70))):
        pen.seg((x0, i * 26), (x0 + ln, i * 26), sw, col, 2)


def mark_bulb(pen, c=(0, 0), s=1.0, col=INK, sw=5.5):
    """Light bulb: yellow glass, filament, screw base, short rays."""
    x, y = c
    w = max(2.4, sw * s * 0.8)
    g = [(x + 34 * s * math.cos(math.radians(a)), y + 36 * s * math.sin(math.radians(a))) for a in range(-90, 270, 20)]
    pen.path(_catmull(g + g[:3]), g, w, col, YEL)
    base = [(x - 14 * s, y + 34 * s), (x + 14 * s, y + 34 * s), (x + 11 * s, y + 54 * s), (x - 11 * s, y + 54 * s)]
    pen.path("M" + " L".join(f"{a:.1f},{b:.1f}" for a, b in base) + "Z", base, w, col, PAPER)
    pen.seg((x - 12 * s, y + 44 * s), (x + 12 * s, y + 44 * s), w * 0.7, col, 0.3)
    pen.poly([(x - 9 * s, y + 14 * s), (x - 4 * s, y - 2 * s), (x + 4 * s, y + 10 * s), (x + 9 * s, y - 6 * s)], w * 0.7, col, 0.4)
    for a in (-90, -135, -45, -170, -10):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        pen.seg((x + 48 * s * ca, y + 50 * s * sa), (x + 66 * s * ca, y + 68 * s * sa), w * 0.8, col, 0.3)


def mark_heart(pen, col=RED, sw=7.0):
    pts = [(0, 40), (-52, -4), (-48, -44), (-14, -50), (0, -24), (14, -50), (48, -44), (52, -4), (0, 40)]
    pen.path(_catmull(pts), pts, sw, col)
    pen.seg((-34, -30), (-26, -36), sw * 0.6, col, 0.2)


def mark_zzz(pen, col=INK, sw=6.0):
    for k, (x, y, z) in enumerate(((0, 92, 16), (36, 44, 24), (84, -24, 34))):
        pen.poly([(x - z, y - z), (x + z, y - z), (x - z, y + z), (x + z, y + z)], sw, col, 0.8)


def mark_stars(pen, col=INK, sw=4.0):
    for x, y, k in ((0, 28, 34), (84, 0, 40), (168, 28, 34)):
        _star(pen, (x, y), k, sw, YEL, col)


def mark_note(pen, col=INK, sw=6.0):
    for x, y in ((0, 0), (78, -22)):
        pen.ellipse((x, y + 70), 24, 17, -20, sw=sw, col=col, fill=col)
        pen.seg((x + 22, y + 66), (x + 22, y - 20), sw, col, 1.0)
        pen.path(f"M{x+22:.1f},{y-20:.1f} Q{x+46:.1f},{y-6:.1f} {x+40:.1f},{y+22:.1f}", [(x + 22, y - 20), (x + 46, y - 6), (x + 40, y + 22)], sw, col)


def mark_ellipsis(pen, col=INK, sw=6.0):
    for k in range(3):
        pen.ellipse((k * 54, 0), 11, 11, sw=0, fill=col)


def mark_gear(pen, col=INK, sw=6.0):
    n = 8
    pts = []
    for i in range(n * 4):
        a = math.radians(i * 360 / (n * 4))
        rr = 56 if i % 4 in (1, 2) else 42
        pts.append((rr * math.cos(a), rr * math.sin(a)))
    pen.path("M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + "Z", pts, sw, col)
    pen.ellipse((0, 0), 18, 18, sw=sw * 0.9, col=col)


def mark_shine(pen, col=INK, sw=5.5):
    def star4(x, y, k):
        pts = [(x, y - k), (x + k * 0.22, y - k * 0.22), (x + k, y), (x + k * 0.22, y + k * 0.22), (x, y + k),
               (x - k * 0.22, y + k * 0.22), (x - k, y), (x - k * 0.22, y - k * 0.22)]
        pen.path("M" + " L".join(f"{a:.1f},{b:.1f}" for a, b in pts) + "Z", pts, sw, col, YEL)
    star4(0, 0, 54); star4(70, -48, 26); star4(-62, 52, 20)


MARKS = {
    "arrow-curve-right": lambda p: mark_arrow(p, (0, 130), (270, 40), 0.30),
    "arrow-curve-down":  lambda p: mark_arrow(p, (0, 0), (90, 230), -0.32),
    "arrow-straight":    lambda p: mark_arrow(p, (0, 0), (280, 0), 0.04),
    "arrow-double":      lambda p: mark_arrow(p, (0, 0), (280, 0), 0.05, both=True),
    "underline":         lambda p: mark_underline(p),
    "underline-wavy":    lambda p: mark_underline(p, 300, wavy=True),
    "circle-scribble":   lambda p: mark_circle(p),
    "check":             lambda p: mark_check(p),
    "cross":             lambda p: mark_cross(p),
    "question":          lambda p: mark_question(p, (0, 0), 120, RED, 7.5),
    "exclaim":           lambda p: mark_exclaim(p, (0, 0), 120, RED, 8),
    "spark":             lambda p: mark_spark(p),
    "speed-lines":       lambda p: mark_speed(p),
    "lightbulb":         lambda p: mark_bulb(p, (0, 0), 1.6),
    "heart":             lambda p: mark_heart(p),
    "zzz":               lambda p: mark_zzz(p),
    "dizzy-stars":       lambda p: mark_stars(p),
    "music-note":        lambda p: mark_note(p),
    "ellipsis":          lambda p: mark_ellipsis(p),
    "gear":              lambda p: mark_gear(p),
    "shine":             lambda p: mark_shine(p),
}


MARK_DRAW = {"arrow-curve-right": 0.32, "arrow-curve-down": 0.32, "arrow-straight": 0.3, "arrow-double": 0.28, "underline": 0.3,
             "underline-wavy": 0.55, "circle-scribble": 0.6, "check": 0.22, "cross": 0.2, "question": 0.45, "exclaim": 0.25,
             "spark": 0.12, "speed-lines": 0.15,
             "lightbulb": 0.25, "heart": 0.5, "zzz": 0.25, "dizzy-stars": 0.2, "music-note": 0.3, "ellipsis": 0.12, "gear": 0.7, "shine": 0.2}


def make_mark(name: str, anim=False):
    """A mark as an SVG. anim=True: every stroke draws itself in order (head strokes after the shaft, dot last)."""
    pen = Pen("mark-" + name)
    if anim:
        pen.draw = {"t": 0.0, "dur": MARK_DRAW.get(name, 0.3)}
    MARKS[name](pen)
    return svg_doc(pen, "steps", pad=10)


def _catmull(pts):
    d = f"M{pts[0][0]:.1f},{pts[0][1]:.1f}"
    for i in range(len(pts) - 1):
        p0 = pts[max(i - 1, 0)]; p1 = pts[i]; p2 = pts[i + 1]; p3 = pts[min(i + 2, len(pts) - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f" C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}"
    return d


def svg_doc(pen: Pen, reason="group", pad=10, meta=""):
    x0, y0, x1, y1 = pen.x0 - pad, pen.y0 - pad, pen.x1 + pad, pen.y1 + pad
    w, h = x1 - x0, y1 - y0
    body = "".join(pen.parts)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" data-vn-reason="{reason}" viewBox="0 0 {w:.1f} {h:.1f}" width="{w:.1f}" height="{h:.1f}" {meta}>'
            f'<g transform="translate({-x0:.1f} {-y0:.1f})">{body}</g></svg>\n'), (x0, y0, x1, y1)


def make(name: str, hip=(960, 800), **kw):
    pen = Pen(name)
    figure(pen, hip[0], hip[1], **kw)
    return svg_doc(pen, pad=44 if kw.get("anim") else 10)      # animated parts swing outside the still bbox


def head_only(name: str, face: str, size=300, turn=0.0):
    pen = Pen(name)
    c = (0, 0)
    r = HEAD_R * 2.2
    pts = []
    n = 14
    for i in range(n + 3):
        a = math.radians(-105 + 360 * i / n)
        rr = r * (1 + pen.j(0.018))
        pts.append((rr * math.cos(a), rr * math.sin(a)))
    pen.path(_catmull(pts), pts, SW * 1.5)
    for t in ([(-0.46, -0.93), (-0.60, -1.04), (-0.60, -1.17), (-0.46, -1.23)], [(-0.16, -0.99), (-0.22, -1.16), (0.00, -1.32), (0.26, -1.24)],
              [(0.14, -1.0), (0.14, -1.12), (0.30, -1.21), (0.44, -1.12)]):
        q = [((px * (1 - 0.18 * abs(turn)) + turn * 0.14) * r, py * r) for px, py in t]
        pen.path(f"M{q[0][0]:.1f},{q[0][1]:.1f} C{q[1][0]:.1f},{q[1][1]:.1f} {q[2][0]:.1f},{q[2][1]:.1f} {q[3][0]:.1f},{q[3][1]:.1f}", q, SW * 0.95)
    _face(pen, c, r, face, line=SW * 1.5 * 0.72, turn=turn)
    for px, py in ((-1.45, -2.05), (1.45, 1.1)):         # same frame for every face, so the sheet shows heads at one size
        pen._pt(px * r, py * r)
    return pen


# ---------- presets: named acting combinations ----------
PRESETS = {
    "celebrate":       dict(arms="up", legs="wide", face="excited", note="a win: arms up, wide stance, open-mouth joy"),
    "cheer-laugh":     dict(arms="lift", legs="wide", face="laugh", note="loud joy at the final beat"),
    "proud-hands-hip": dict(arms="hold_out", legs="stand", face="proud", tilt=-4, note="smug satisfaction"),
    "worried-head":    dict(arms="head", legs="stand", face="worried", tilt=6, note="hands on head, sweat drop"),
    "overwhelmed":     dict(arms="shrug", legs="huddle", face="surprised", note="too big: shrug and wide eyes"),
    "frustrated":      dict(arms="facepalm", legs="stand", face="frustrated", tilt=-8, note="open-mouth frustration, anger marks"),
    "strain-push":     dict(arms="push", legs="brace", face="strain", body="lean", note="pushing a heavy thing: lean, squint, sweat"),
    "deflated":        dict(arms="down", legs="stand", face="deflated", body="lean", tilt=10, note="let down after effort"),
    "sad-sit":         dict(arms="down", legs="sit", body="sit", face="sad", note="sitting, tear"),
    "thinking":        dict(arms="think", legs="stand", face="thinking", tilt=-6, note="hand to chin, eyes up"),
    "point-at":        dict(arms="point", legs="stand", face="determined", note="indicate an object"),
    "give-note":       dict(arms="give", legs="stand", face="happy", note="hand something over"),
    "hold-up":         dict(arms="hold_out", legs="stand", face="grin", note="present an object"),
    "step-forward":    dict(arms="swing", legs="step", face="determined", note="one small step up"),
    "walk-happy":      dict(arms="swing", legs="walk", face="happy", note="walking in"),
    "run-excited":     dict(arms="swing", legs="run", face="effort", body="sprint", note="sprinting: forward lean, big stride, bent pumping arms"),
    "wave-hello":      dict(arms="wave", legs="stand", face="happy", note="greeting / outro"),
    "desk-work":       dict(arms="desk", legs="sit", body="sit", face="neutral", note="typing, seated"),
    "idle":            dict(arms="down", legs="stand", face="neutral", note="listening, neutral"),
}
# head turns, props in the hands, furniture, more everyday acting
PRESETS.update({
    "desk-work":       dict(arms="desk", legs="sit", body="sit", face="determined", turn=0.9, tilt=6, gaze=(0.6, 0.6), scene="desk",
                            note="typing on a laptop, profile view, chair and desk"),
    "desk-stuck":      dict(arms="head", legs="sit", body="sit", face="frustrated", turn=0.5, scene="desk",
                            note="stuck at the desk: hands on head"),
    "confused-scratch": dict(arms="scratch", legs="stand", face="confused", turn=0.4, tilt=8, note="scratching head, ? mark"),
    "shrug-idk":       dict(arms="shrug", legs="stand", face="confused", tilt=-6, note="no idea: shrug, brow up"),
    "nervous-smile":   dict(arms="clasp", legs="stand", face="nervous", tilt=5, note="awkward smile, hands together"),
    "relieved-sigh":   dict(arms="down", legs="stand", face="relieved", body="lean", tilt=-6, note="exhale after the pressure is gone"),
    "angry-hips":      dict(arms="hips", legs="wide", face="angry", note="angry stance with anger marks"),
    "confident-hips":  dict(arms="hips", legs="stand", face="proud", turn=0.3, note="hands on hips, proud"),
    "arms-crossed":    dict(arms="cross", legs="stand", face="determined", turn=0.3, note="firm / stubborn"),
    "present-both":    dict(arms="present", legs="stand", face="happy", note="two palms up: here is the idea"),
    "look-up-wow":     dict(arms="down", legs="stand", face="surprised", turn=0.45, tilt=-10, gaze=(0.6, -1.0),
                            note="looking up at something huge"),
    "jump-joy":        dict(arms="up", legs="jump", face="laugh", note="jumping for joy"),
    "sit-chair-sad":   dict(arms="down", legs="sit", body="sit", face="sad", scene="chair", note="slumped on a chair"),
    "hold-note":       dict(arms="hold_out", legs="stand", face="happy", turn=0.35, prop="note", note="holding up a sticky note"),
    "read-paper":      dict(arms="read", legs="stand", face="thinking", turn=0.5, tilt=5, prop="paper", note="reading a sheet"),
    "drink-coffee":    dict(arms="mouth", legs="stand", face="relieved", turn=0.5, prop="mug", note="sipping coffee"),
    "carry-box":       dict(arms="carry", legs="walk", face="strain", turn=0.6, prop="box", note="carrying a heavy box"),
    "inspect":         dict(arms="hold_out", legs="stand", face="thinking", turn=0.6, prop="magnifier", note="looking closely"),
    "raise-flag":      dict(arms="wave", legs="stand", face="grin", turn=0.3, prop="flag", note="planting a flag: start / goal"),
})
# gait and hands
PRESETS.update({
    "thumbs-up":  dict(arms="thumbs_up", legs="relax", face="grin", turn=0.3, tilt=-5, note="approval: thumb up, grin"),
    "fist-pump":  dict(arms="fist_up", legs="stride", face="excited", turn=0.3, tilt=-6, body="lean", note="yes! fist pump"),
})
PRESETS["walk-happy"]["gait"] = "walk"
PRESETS["run-excited"]["gait"] = "run"
PRESETS["carry-box"]["gait"] = "walk"
# Body language pass (spec: act with the whole body, asymmetry over front-facing pictograms):
# every preset gets a spine bend, head turn, weight-bearing stance or head roll unless it already sets one.
_TWEAKS = {
    "celebrate": dict(arms="cheer", bend=12, tilt=-6, turn=0.3), "cheer-laugh": dict(bend=-10, tilt=8, turn=0.2),
    "proud-hands-hip": dict(legs="relax", bend=14, turn=0.35), "worried-head": dict(legs="relax", bend=-10),
    "overwhelmed": dict(bend=16, tilt=-8, turn=0.3), "frustrated": dict(legs="relax", bend=12, turn=0.4),
    "strain-push": dict(turn=0.5), "deflated": dict(bend=-20, turn=0.3), "sad-sit": dict(bend=-16, tilt=12, turn=0.3),
    "thinking": dict(legs="relax", bend=10, turn=0.5), "point-at": dict(legs="stride", bend=8, turn=0.6),
    "give-note": dict(legs="relax", turn=0.4, bend=8), "hold-up": dict(legs="relax", turn=0.3, bend=-8),
    "step-forward": dict(turn=0.35, bend=10), "walk-happy": dict(turn=0.4, bend=6), "run-excited": dict(bend=6, turn=0.7, tilt=4),
    "wave-hello": dict(legs="relax", turn=0.3, bend=6), "idle": dict(legs="relax", turn=0.25, bend=6),
    "desk-stuck": dict(bend=-10), "shrug-idk": dict(legs="relax", turn=0.3, bend=8), "nervous-smile": dict(legs="relax", bend=10, turn=0.3),
    "relieved-sigh": dict(legs="relax", turn=0.3), "angry-hips": dict(bend=-8, turn=0.3), "confident-hips": dict(legs="relax", bend=12),
    "arms-crossed": dict(legs="relax", bend=8), "present-both": dict(legs="relax", turn=0.3, bend=8), "look-up-wow": dict(legs="relax", bend=-12),
    "jump-joy": dict(bend=10, turn=0.3), "sit-chair-sad": dict(bend=-16, tilt=12, turn=0.3), "hold-note": dict(legs="relax", bend=8),
    "read-paper": dict(legs="relax", bend=10), "drink-coffee": dict(legs="relax", bend=8), "carry-box": dict(bend=12),
    "inspect": dict(legs="relax", bend=12), "raise-flag": dict(legs="relax", bend=8), "desk-work": dict(bend=-8),
    "thumbs-up": dict(bend=6), "fist-pump": dict(bend=8),
}
for _n, _t in _TWEAKS.items():
    for _k, _v in _t.items():
        if _n in PRESETS and (_k not in PRESETS[_n] or _k == "arms" and _n == "celebrate"):
            PRESETS[_n][_k] = _v * 3 if _k == "bend" else _v      # bend values above are in thirds of a unit
PRESET_GROUPS = {"core": list(PRESETS)[:19], "more": list(PRESETS)[19:]}

# new expressions, gestures and body types (version 1.1)
_EMO = {
    "skeptical-look":  dict(arms="cross", legs="relax", face="skeptical", turn=0.3, tilt=-4, bend=18, note="not convinced: crossed arms, one brow up"),
    "smirk-lean":      dict(arms="hips", legs="relax", face="smirk", turn=0.35, tilt=-5, bend=24, note="knowing smile, hands on hips"),
    "wink-point":      dict(arms="point", legs="stride", face="wink", turn=0.4, tilt=-6, bend=18, note="a wink and a point: this one is for you"),
    "embarrassed-rub": dict(arms="scratch", legs="relax", face="embarrassed", turn=0.3, tilt=8, bend=18, note="caught out: scratching the head, blushing"),
    "shy-hide":        dict(arms="behind_back", legs="cross", face="embarrassed", turn=0.6, tilt=10, bend=-20, note="shy, hands behind the back"),
    "bored-slump":     dict(arms="down", legs="relax", face="bored", body="lean", tilt=8, bend=-24, note="nothing is happening: slumped, flat face"),
    "sleepy-yawn":     dict(arms="down", legs="relax", face="sleepy", body="lean", tilt=10, bend=-18, note="half asleep on its feet"),
    "dizzy-sway":      dict(arms="swing", legs="relax", face="dizzy", tilt=12, bend=24, note="spinning head, stars"),
    "scared-cower":    dict(arms="shield", legs="brace", face="scared", body="arch", note="frightened: leaning away, hands up"),
    "scream-out":      dict(arms="head", legs="wide", face="scream", body="arch", note="screaming with both hands on the head"),
    "disgusted-recoil": dict(arms="stop", legs="relax", face="disgusted", body="arch", turn=0.3, note="recoiling: palm out, tongue out"),
    "hopeful-pray":    dict(arms="pray", legs="stand", face="hopeful", tilt=6, note="hands together: please, please"),
    "bawl-cry":        dict(arms="facepalm", legs="relax", face="bawling", body="lean", tilt=-8, bend=18, note="crying loudly, tear streams"),
    "aha-idea":        dict(arms="point_up", legs="relax", face="aha", turn=0.3, bend=-12, note="a bright idea: finger up, light bulb"),
    "focused-think":   dict(arms="think", legs="relax", face="focused", turn=0.5, tilt=-4, bend=18, note="concentrating hard"),
    "silly-tongue":    dict(arms="cheer", legs="stride", face="silly", turn=0.3, tilt=-6, bend=18, note="goofing around, tongue out"),
    "speechless-blank": dict(arms="down", legs="stand", face="speechless", tilt=-4, note="no words: dot eyes and an ellipsis"),
    "talk-explain":    dict(arms="present", legs="relax", face="speak", turn=0.25, bend=18, note="explaining with open hands, mid-sentence"),
}
_GEST = {
    "salute-ready":    dict(arms="salute", legs="stand", face="determined", note="yes, sir"),
    "surrender-hands": dict(arms="surrender", legs="stand", face="worried", tilt=4, note="hands up: I give up"),
    "gasp-shock":      dict(arms="gasp", legs="relax", face="surprised", body="arch", turn=0.3, note="hand over the mouth: oh no"),
    "shush-quiet":     dict(arms="shush", legs="relax", face="determined", turn=0.3, gaze=(0.8, 0.0), bend=12, note="quiet please"),
    "clap-applause":   dict(arms="clap", legs="stand", face="happy", note="applause"),
    "listen-ear":      dict(arms="cup_ear", legs="relax", face="thinking", body="lean", turn=0.5, note="listening closely"),
    "stop-palm":       dict(arms="stop", legs="stride", face="determined", turn=0.3, bend=-12, note="stop right there"),
    "beckon-come":     dict(arms="beckon", legs="relax", face="smirk", turn=0.3, bend=12, note="come here"),
    "flex-muscle":     dict(arms="flex", legs="stride", face="proud", turn=0.3, bend=-12, note="showing strength"),
    "point-down-here": dict(arms="point_down", legs="relax", face="happy", turn=0.3, bend=12, note="right here"),
    "scheme-rub":      dict(arms="rub_hands", legs="relax", face="smirk", body="lean", turn=0.3, note="scheming or rubbing hands in the cold"),
    "hands-behind":    dict(arms="behind_back", legs="relax", face="happy", turn=0.4, bend=12, note="relaxed, hands behind the back"),
    "idea-finger":     dict(arms="point_up", legs="stand", face="happy", turn=0.3, note="one more thing: a finger up"),
    "overhead-joy":    dict(arms="stretch_up", legs="wide", face="laugh", body="arch", note="arms overhead, pure joy"),
    "reach-out":       dict(arms="reach_forward", legs="step", face="hopeful", body="lean", turn=0.5, note="reaching for something"),
    "tug-pull":        dict(arms="pull", legs="brace", face="strain", body="arch", turn=0.6, note="pulling hard"),
    "windup-throw":    dict(arms="throw_back", legs="stride", face="determined", body="arch", turn=0.5, note="about to throw"),
    "dance-pose":      dict(arms="dance", legs="step", face="laugh", tilt=-6, bend=18, note="a dance move"),
}
_BODY = {
    "bow-polite":      dict(arms="down", legs="stand", face="relieved", body="bow", note="polite bow"),
    "crouch-reach":    dict(arms="reach_forward", legs="squat", face="focused", body="crouch", turn=0.5, note="crouching to reach something low"),
    "kneel-propose":   dict(arms="present", legs="kneel", face="hopeful", turn=0.3, note="down on one knee, offering"),
    "kneel-sorry":     dict(arms="pray", legs="kneel_both", face="sad", tilt=6, note="apologising on both knees"),
    "lunge-ready":     dict(arms="reach_forward", legs="lunge", face="determined", body="lean", turn=0.5, note="ready to go"),
    "kick-pose":       dict(arms="swing", legs="kick", face="effort", body="lean", turn=0.6, note="mid-kick"),
    "sit-floor-think": dict(arms="think", legs="sit_cross", face="thinking", tilt=-5, turn=0.3, note="sitting on the floor, thinking"),
    "sit-floor-relax": dict(arms="down", legs="sit_out", face="relieved", turn=0.3, note="sitting on the floor, legs out"),
    "one-leg-wink":    dict(arms="cheer", legs="one_leg", face="wink", turn=0.3, bend=12, note="playful one-leg stance"),
    "stumble-oops":    dict(arms="surrender", legs="stumble", face="scream", body="lean", turn=0.4, note="tripping over"),
    "leap-air":        dict(arms="up", legs="leap", face="excited", note="a leap through the air"),
    "lie-sleep":       dict(arms="lie", legs="lie", face="sleepy", body="lie", note="lying on the back, asleep"),
    "arch-stretch":    dict(arms="stretch_up", legs="stand", face="relieved", body="arch", note="a big stretch"),
}
PRESETS.update(_EMO)
PRESETS.update(_GEST)
PRESETS.update(_BODY)
PRESET_GROUPS = {"core": list(PRESETS)[:19], "more": list(PRESETS)[19:39], "emotions": list(_EMO), "gestures": list(_GEST), "bodies": list(_BODY)}


def build_library(out: Path, lean: bool = False):
    """Write the figure library. lean=True writes only what is used directly (faces, head turns and the animated figures,
    marks, hands and actions) and puts pose data into library.json instead of one still SVG per pose; no contact sheets."""
    for d in ("faces", "turns") + (() if lean else ("poses", "presets", "marks")):
        (out / d).mkdir(parents=True, exist_ok=True)
    lib = {"version": "1.1", "stroke_width": SW, "head_radius": HEAD_R, "canvas": "1920x1080",
           "faces": {}, "arms": {}, "legs": {}, "bodies": {}, "presets": {}, "marks": {}, "props": PROPS, "scenes": SCENES, "head_turn": TURNS}
    for f in FACES:                                    # head close-ups
        svg, box = svg_doc(head_only("face-" + f, f), "group")
        (out / "faces" / f"{f}.svg").write_text(svg, encoding='utf-8')
        lib["faces"][f] = {"file": f"faces/{f}.svg"}
    for f in TURN_FACES:                               # head turns: 3/4 and profile
        for tname, tv in TURNS.items():
            if tv == 0:
                continue
            svg, box = svg_doc(head_only(f"turn-{f}-{tname}", f, turn=tv), "group")
            (out / "turns" / f"{f}_{tname}.svg").write_text(svg, encoding='utf-8')
    for a in ARMS:                                     # poses: neutral face on every arms/legs pose
        if lean:
            lib["arms"][a] = {"elbow_hand": [[list(map(round1, q)) for q in arm] for arm in ARMS[a]]}   # near arm first, relative to the shoulder
            continue
        svg, box = make("pose-arms-" + a, arms=a, legs="stand", face="neutral")
        (out / "poses" / f"arms_{a}.svg").write_text(svg, encoding='utf-8')
        lib["arms"][a] = {"file": f"poses/arms_{a}.svg"}
    for l in LEGS:
        if lean:
            lib["legs"][l] = {"knee_foot": [[list(map(round1, q)) for q in leg] for leg in LEGS[l]], "hip_drop": round1(LEG_DROP.get(l, 0.0))}
            continue
        kw = dict(arms="down", legs=l, face="neutral")
        if l in ("sit",):
            kw["body"] = "sit"
        svg, box = make("pose-legs-" + l, **kw)
        (out / "poses" / f"legs_{l}.svg").write_text(svg, encoding='utf-8')
        lib["legs"][l] = {"file": f"poses/legs_{l}.svg"}
    for bn, kw in BODY_SHOW.items():                   # body types, each with a pose that suits it
        if lean:
            lib["bodies"][bn] = {"neck_shoulder_dir": {k: list(map(round1, v)) for k, v in BODIES[bn].items()}, "params": kw}
            continue
        svg, box = make("pose-body-" + bn, face="neutral", **kw)
        (out / "poses" / f"body_{bn}.svg").write_text(svg, encoding='utf-8')
        lib["bodies"][bn] = {"file": f"poses/body_{bn}.svg", "params": kw}
    for name, p in PRESETS.items():
        kw = {k: v for k, v in p.items() if k != "note"}
        svg, box = make("preset-" + name, **kw)
        info = {"params": {k: (list(v) if isinstance(v, tuple) else v) for k, v in kw.items()}, "use": p["note"],
                "bbox_at_hip_960_800": [round(v, 1) for v in box]}
        if not lean:
            (out / "presets" / f"{name}.svg").write_text(svg, encoding='utf-8')
            info = {"file": f"presets/{name}.svg", **info}
        lib["presets"][name] = info
    for m in MARKS:
        svg, box = make_mark(m)
        lib["marks"][m] = {"size": [round(box[2] - box[0]), round(box[3] - box[1])]}
        if not lean:
            (out / "marks" / f"{m}.svg").write_text(svg, encoding='utf-8')
            lib["marks"][m] = {"file": f"marks/{m}.svg", **lib["marks"][m]}
    for d in ("presets-anim", "marks-anim"):
        (out / d).mkdir(exist_ok=True)
    for name, p in PRESETS.items():                    # animated copies (blink, head rock, arm swing, prop motion)
        kw = {k: v for k, v in p.items() if k != "note"}
        svg, box = make("preset-" + name, anim=True, **kw)
        (out / "presets-anim" / f"{name}.svg").write_text(svg, encoding='utf-8')
        lib["presets"][name]["file_anim"] = f"presets-anim/{name}.svg"
    for m in MARKS:
        svg, box = make_mark(m, anim=True)
        (out / "marks-anim" / f"{m}.svg").write_text(svg, encoding='utf-8')
        lib["marks"][m]["file_anim"] = f"marks-anim/{m}.svg"
    for d in ("hands-anim",) + (() if lean else ("hands",)):
        (out / d).mkdir(exist_ok=True)
    lib["hands"] = {}
    for st in HAND_STYLES:
        (out / "hands-anim" / f"{st}.svg").write_text(make_hand(st, anim=True)[0], encoding='utf-8')
        lib["hands"][st] = {"file_anim": f"hands-anim/{st}.svg"}
        if not lean:
            (out / "hands" / f"{st}.svg").write_text(make_hand(st)[0], encoding='utf-8')
            lib["hands"][st]["file"] = f"hands/{st}.svg"
    lib["gaits"] = GAITS
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import linework_actions as _actions               # multi-keyframe actions and extra gaits (this module is its base)
    _actions.build_actions(out, lib, lean=lean)
    (out / "library.json").write_text(json.dumps(lib, indent=1), encoding='utf-8')
    if not lean:
        _sheets(out)
    return lib


BODY_SHOW = {"stand": dict(arms="down", legs="stand"), "sit": dict(arms="down", legs="sit", body="sit"),
             "recline": dict(arms="lie", legs="recline", body="recline"), "lean": dict(arms="down", legs="stand", body="lean"),
             "sprint": dict(arms="down", legs="run", body="sprint"), "bow": dict(arms="down", legs="stand", body="bow"),
             "crouch": dict(arms="reach_forward", legs="squat", body="crouch"), "arch": dict(arms="stretch_up", legs="stand", body="arch"),
             "lie": dict(arms="lie", legs="lie", body="lie")}
PROPS = ["note", "paper", "mug", "box", "flag", "magnifier", "pencil"]
SCENES = ["chair", "desk"]
TURNS = {"front": 0.0, "three-quarter": 0.45, "profile": 0.9}
TURN_FACES = ["neutral", "happy", "worried", "thinking", "confused", "surprised",
              "skeptical", "smirk", "sad", "angry", "scared", "aha"]


def _sheet(items, cols, cell_w, cell_h, scale, title, labels, path: Path):
    rows = math.ceil(len(items) / cols)
    W0, H0 = cols * cell_w, rows * cell_h + 70
    W = H = max(W0, H0)
    g = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="{PAPER}"/>',
         f'<text x="30" y="44" font-family="Helvetica" font-size="30" fill="#333">{title}</text>']
    for i, (svg, label) in enumerate(zip(items, labels)):
        c, r = i % cols, i // cols
        import re
        m = re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', svg)
        w, h = float(m.group(1)), float(m.group(2))
        sc = min((cell_w - 30) / w, (cell_h - 60) / h) * scale
        ox = c * cell_w + (cell_w - w * sc) / 2
        oy = 70 + r * cell_h + 8
        inner = svg[svg.index(">") + 1:svg.rindex("</svg>")]
        g.append(f'<g transform="translate({ox:.1f} {oy:.1f}) scale({sc:.3f})">{inner}</g>')
        g.append(f'<text x="{c*cell_w+cell_w/2:.0f}" y="{70+r*cell_h+cell_h-14}" text-anchor="middle" font-family="Helvetica" font-size="20" fill="#555">{label}</text>')
    g.append("</svg>")
    path.write_text("".join(g), encoding='utf-8')


def sheets_dir(out: Path) -> Path:
    """Where the contact sheets (review pictures with labels and a paper background) go. They are not parts to use in a
    video, so in the pack they live in <pack>/sheets, outside reusable/."""
    if os.environ.get("LINEWORK_SHEETS"):  # set by --sheets; an environment variable because linework_actions imports this module again
        return Path(os.environ["LINEWORK_SHEETS"])
    if out.name == "figure-library" and out.parent.name == "reusable":
        return out.parent.parent / "sheets"
    return out / "sheets"


def _sheets(out: Path):
    sd = sheets_dir(out)
    sd.mkdir(parents=True, exist_ok=True)
    faces = [(out / "faces" / f"{f}.svg").read_text(encoding='utf-8') for f in FACES]
    _sheet(faces, 7, 270, 300, 1.0, f"Linework expression set ({len(FACES)} faces)", FACES, sd / "sheet-expressions.svg")
    items, labels = [], []
    for f in TURN_FACES:
        for tname, tv in TURNS.items():
            src = out / ("faces" if tv == 0 else "turns") / (f"{f}.svg" if tv == 0 else f"{f}_{tname}.svg")
            items.append(src.read_text(encoding='utf-8')); labels.append(f"{f} / {tname}")
    _sheet(items, 6, 330, 360, 1.0, "Linework head turns: front, three-quarter, profile", labels, sd / "sheet-turns.svg")
    for key, names in PRESET_GROUPS.items():
        pres = [(out / "presets" / f"{n}.svg").read_text(encoding='utf-8') for n in names]
        cw = 420 if key in ("more", "bodies") else 330
        _sheet(pres, 5, cw, 560, 1.0, f"Linework acting presets: {key} ({len(names)})", names, sd / f"sheet-presets-{key}.svg")
    arms = [(out / "poses" / f"arms_{a}.svg").read_text(encoding='utf-8') for a in ARMS]
    legs = [(out / "poses" / f"legs_{l}.svg").read_text(encoding='utf-8') for l in LEGS]
    h = (len(ARMS) + 1) // 2
    _sheet(arms[:h], 8, 230, 400, 1.0, f"Linework arm poses, part 1 ({h} of {len(ARMS)})", list(ARMS)[:h], sd / "sheet-arms-1.svg")
    _sheet(arms[h:], 8, 230, 400, 1.0, f"Linework arm poses, part 2 ({len(ARMS) - h} of {len(ARMS)})", list(ARMS)[h:], sd / "sheet-arms-2.svg")
    bodies = [(out / "poses" / f"body_{bn}.svg").read_text(encoding='utf-8') for bn in BODY_SHOW]
    _sheet(legs + bodies, 8, 270, 420, 1.0, f"Linework leg poses ({len(LEGS)}) and body types ({len(BODY_SHOW)})",
           ["legs:" + l for l in LEGS] + ["body:" + bn for bn in BODY_SHOW], sd / "sheet-legs-bodies.svg")
    global RUN_T0
    t_keep, items_run, labels_run = RUN_T0, [], []
    for i in range(8):                                 # the run cycle in eight still phases
        RUN_T0 = i / 8
        kw = {k: v for k, v in PRESETS["run-excited"].items() if k != "note"}
        items_run.append(make("run-phase", hip=(500, 700), **kw)[0]); labels_run.append(f"phase {i}/8")
    RUN_T0 = t_keep
    _sheet(items_run, 4, 300, 560, 1.0, "Linework run cycle: 8 phases (knee drive, heel kick, flight, bent pumping arms)", labels_run, sd / "sheet-run-cycle.svg")
    hands = [(out / "hands" / f"{h}.svg").read_text(encoding='utf-8') for h in HAND_STYLES]
    _sheet(hands, 4, 420, 300, 0.95, f"Linework hands with fingers ({len(HAND_STYLES)})", HAND_STYLES, sd / "sheet-hands.svg")
    marks = [(out / "marks" / f"{m}.svg").read_text(encoding='utf-8') for m in MARKS]
    _sheet(marks, 5, 360, 300, 0.9, f"Linework hand-drawn marks ({len(MARKS)})", list(MARKS), sd / "sheet-marks.svg")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--lean", action="store_true", help="write only the files a project uses directly (no still copies, no contact sheets)")
    ap.add_argument("--sheets", help="folder for the contact sheets (default: <pack>/sheets next to reusable/, else <out>/sheets)")
    a = ap.parse_args()
    if a.sheets:
        os.environ["LINEWORK_SHEETS"] = a.sheets
    lib = build_library(Path(a.out), lean=a.lean)
    print(json.dumps({k: len(v) if isinstance(v, dict) else v for k, v in lib.items()}))
