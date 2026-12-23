"""Linework actions: multi-keyframe body actions and extra gaits for the stick figure (standard library only).

Each action is a short loop. A pose is described by angles, not coordinates, so limb lengths never change while
it moves between key poses:

  lean   torso tilt in degrees (+ = towards the facing side)      bend  spine curve in units
  tilt   head roll in degrees                                      hd    head drop towards the body, in units
  hx     hip shift in units (+ = towards the facing side)         air   height above the floor in units
  arms   ((upper, fore) near arm, (upper, fore) far arm); angles from 0 = hanging down, +90 = straight ahead, 180 = up
  legs   ((thigh, knee bend) near leg, (thigh, knee bend) far leg); thigh 0 = down, + = forward, the shin turns back by the bend

The standing foot is put on the floor automatically (the hip follows), so a key pose only says what the limbs do.

  python engine/linework_actions.py --out reusable/figure-library [--lean] [--sheets <folder>]        (macOS: python3; Windows: python or py -3)

`linework_fig.py --out ...` calls this module as the last step of the library build.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import linework_fig as F  # noqa: E402

INK, PAPER, RED, BLUE, YEL, GREY = F.INK, F.PAPER, F.RED, F.BLUE, F.YEL, F.GREY
FPS = 15                  # key-pose samples per second of loop; the player interpolates between them
SAMPLES = (12, 36)        # fewest and most samples in one loop

DN = ((28, 6), (-28, -6))          # arms hanging
REST_FAR = (-30, -34)              # far arm hanging loosely
STAND = ((11, 11), (-11, -11))     # legs standing
SQUAT = ((75, 125), (65, 115))
CROUCH = ((60, 110), (50, 100))
DEFAULT = dict(lean=0.0, bend=0.0, tilt=0.0, hd=0.0, hx=0.0, air=0.0, arms=DN, legs=STAND)
_NAMES = ["lean", "bend", "tilt", "hd", "hx", "air"]


def pose(**kw):
    p = dict(DEFAULT)
    p.update(kw)
    return p


def _vec(p):
    a, l = p["arms"], p["legs"]
    return [p[n] for n in _NAMES] + [a[0][0], a[0][1], a[1][0], a[1][1], l[0][0], l[0][1], l[1][0], l[1][1]]


def _unvec(v):
    d = {n: v[i] for i, n in enumerate(_NAMES)}
    d["arms"] = ((v[6], v[7]), (v[8], v[9]))
    d["legs"] = ((v[10], v[11]), (v[12], v[13]))
    return d


def _ease(s, mode):
    if mode == "lin":
        return s
    if mode == "in":
        return s * s
    if mode == "out":
        return 1 - (1 - s) ** 2
    if mode == "snap":
        return 1.0 if s >= 0.999 else 0.0
    return s * s * (3 - 2 * s)


def pose_at(a, u):
    """Pose of action `a` at loop position u in [0, 1]."""
    if "fn" in a:
        return a["fn"](u % 1.0 if u < 1.0 else 1.0)
    keys = a["keys"]
    u = min(max(u, 0.0), 1.0)
    for (t0, p0, _), (t1, p1, mode) in zip(keys, keys[1:]):
        if u <= t1 + 1e-9:
            s = 0.0 if t1 == t0 else (u - t0) / (t1 - t0)
            e = _ease(min(max(s, 0.0), 1.0), mode)
            v0, v1 = _vec(p0), _vec(p1)
            return _unvec([x0 + (x1 - x0) * e for x0, x1 in zip(v0, v1)])
    return dict(keys[-1][1])


def K(t, mode="smooth", **kw):
    return (t, pose(**kw), mode)


def loop(keys):
    """Close a key list: first key at 0, last key at 1 equal to the first unless given."""
    keys = sorted(keys, key=lambda k: k[0])
    if keys[0][0] > 0:
        keys.insert(0, (0.0, keys[0][1], "smooth"))
    if keys[-1][0] < 1.0:
        keys.append((1.0, keys[0][1], "smooth"))
    return keys


# ---------- geometry of one frame ----------
def geom(a, p, x, y, sg, s):
    k = s * F.BK
    r = F.HEAD_R * s
    body = F._body(p["lean"])
    bend = p["bend"]
    sho = (body["shoulder"][0] + 0.31 * bend, body["shoulder"][1])
    legs = a.get("legs_xy") or F._G(p["legs"][0][0], p["legs"][0][1], p["legs"][1][0], p["legs"][1][1])
    if "legs_xy" in p:
        legs = p["legs_xy"]
    arms = a.get("arms_xy") or F._A(p["arms"][0][0], p["arms"][0][1], p["arms"][1][0], p["arms"][1][1])
    if "arms_xy" in p:
        arms = p["arms_xy"]
    dy = 300.0 - max(lg[1][1] for lg in legs) - p["air"]
    hx, hy = x + p["hx"] * sg * k, y + dy * k

    def P(o, base=(0, 0)):
        return (hx + (base[0] + o[0]) * sg * k, hy + (base[1] + o[1]) * k)
    hip, neck, shp = P((0, 0)), P(body["neck"]), P(sho)
    mid = ((neck[0] + hip[0]) / 2 + bend * sg * k + 2.5, (neck[1] + hip[1]) / 2)
    d = body["dir"]
    dl = math.hypot(*d)
    ta = math.radians(p["tilt"] * sg)
    dx, dy_ = d[0] / dl * sg, d[1] / dl
    dx, dy_ = dx * math.cos(ta) - dy_ * math.sin(ta), dx * math.sin(ta) + dy_ * math.cos(ta)
    return dict(
        hip=hip, neck=neck, mid=mid,
        arms=[[shp, P(e, sho), P(h, sho)] for e, h in arms],
        legs=[[hip, P(kn), P(ft)] for kn, ft in legs],
        head_pos=(neck[0] - dx * p["hd"] * k, neck[1] - dy_ * p["hd"] * k),
        head_rot=math.degrees(math.atan2(dx, -dy_)),
        floor=y + 300.0 * k)


def _unwrap(vals, base=0.0):
    out, prev = [], base
    for v in vals:
        while v - prev > 180:
            v -= 360
        while v - prev < -180:
            v += 360
        out.append(v)
        prev = v
    return out


def _fmt(vs):
    return ";".join(vs)


class Ctx:
    """What a decoration or a prop needs to know about the frames being drawn."""

    compact = False                                    # contact sheets: keep thrown objects close

    def __init__(self, a, us, gs, x, y, s, sg, anim, dur):
        self.a, self.us, self.gs, self.x, self.y, self.s, self.sg, self.anim, self.dur = a, us, gs, x, y, s, sg, anim, dur
        self.k = s * F.BK

    def hand(self, i):
        return [g["arms"][i][2] for g in self.gs]

    def foot(self, i):
        return [g["legs"][i][2] for g in self.gs]

    def head(self):
        return [(g["head_pos"][0], g["head_pos"][1]) for g in self.gs]

    def at(self, fn):
        """Evaluate fn(u) over the frames: a list (one entry per frame, one for a still)."""
        return [fn(u) for u in self.us]


def track(pen, ctx, pos, rot, vis, draw, pad=40.0):
    """Draw `draw(pen)` (content around the origin) and move it: pos/rot/vis hold one entry per frame (one for a still)."""
    box = (pen.x0, pen.y0, pen.x1, pen.y1)
    n = len(pos)
    if n == 1:
        attrs = f' transform="translate({pos[0][0]:.1f} {pos[0][1]:.1f}) rotate({rot[0]:.1f})"'
        if vis[0] < 0.999:
            attrs += f' opacity="{vis[0]:.2f}"'
        pen.begin(None, attrs)
        draw(pen)
        pen.end()
    else:
        d = ctx.dur
        tr = _fmt(f"{p[0]:.1f} {p[1]:.1f}" for p in pos)
        pen.begin(None, ' opacity="1"' if min(vis) < 0.999 else "")
        pen.raw(f'<animateTransform attributeName="transform" type="translate" values="{tr}" dur="{d}s" repeatCount="indefinite"/>')
        if min(vis) < 0.999:
            kt = _fmt(f"{i / (n - 1):.4f}" for i in range(n))
            pen.raw(f'<animate attributeName="opacity" values="{_fmt(f"{v:.2f}" for v in vis)}" keyTimes="{kt}" dur="{d}s" repeatCount="indefinite"/>')
        pen.begin(None)
        pen.raw(f'<animateTransform attributeName="transform" type="rotate" values="{_fmt(f"{r:.1f}" for r in rot)}" dur="{d}s" repeatCount="indefinite"/>')
        draw(pen)
        pen.end()
        pen.end()
    pen.x0, pen.y0, pen.x1, pen.y1 = box
    for p in pos:
        pen._pt(p[0], p[1], pad)


def limb(pen, ctx, pts_frames, sw, col, rad=26.0):
    """A filled limb outline that morphs through the frames."""
    ds = [F._limb_d(pts, sw, rad, kr=6, kf=4) for pts in pts_frames]          # lighter outline than a still figure: smaller files
    allp = [q for pts in pts_frames for q in pts]
    inner = f'<animate attributeName="d" values="{_fmt(ds)}" dur="{ctx.dur}s" repeatCount="indefinite"/>' if len(ds) > 1 else ""
    pen.path(ds[0], allp, 0.6, col, col, inner=inner)


# ---------- extra props (drawn around the hand at the origin; cs = +1/-1 direction of the forearm in the drawing) ----------
def prop_extra(pen, name, cs, k, col, anim=False, dur=2.0):
    ln = 5.0
    if name == "ball":
        pen.ellipse((cs * 22 * k, -4 * k), 27 * k, 27 * k, 0, sw=ln, col=col, fill=PAPER)
        pen.path(f"M{cs*22*k-24*k:.1f},{-4*k-6*k:.1f} Q{cs*22*k:.1f},{-4*k+14*k:.1f} {cs*22*k+24*k:.1f},{-4*k-6*k:.1f}", [(0, 0)], 3.4, col)
        pen.seg((cs * 22 * k, -4 * k - 27 * k), (cs * 22 * k, -4 * k + 27 * k), 3.4, col, 0.5)
    elif name == "phone":
        F._rect(pen, (cs * 12 * k, -34 * k), 44 * k, 76 * k, 0, ln, col, "#E9EEF2")
        pen.seg((cs * 12 * k - 12 * k, -34 * k - 22 * k), (cs * 12 * k + 12 * k, -34 * k - 22 * k), 3.4, GREY, 0.3)
        pen.seg((cs * 12 * k - 12 * k, -34 * k - 4 * k), (cs * 12 * k + 8 * k, -34 * k - 4 * k), 3.4, GREY, 0.3)
        pen.seg((cs * 12 * k - 12 * k, -34 * k + 14 * k), (cs * 12 * k + 4 * k, -34 * k + 14 * k), 3.4, GREY, 0.3)
    elif name == "book":
        c = (cs * 18 * k, -30 * k)
        L = [(c[0] - 62 * k, c[1] - 36 * k), (c[0], c[1] - 28 * k), (c[0], c[1] + 40 * k), (c[0] - 62 * k, c[1] + 46 * k)]
        R = [(c[0], c[1] - 28 * k), (c[0] + 62 * k, c[1] - 36 * k), (c[0] + 62 * k, c[1] + 46 * k), (c[0], c[1] + 40 * k)]
        F._poly_closed(pen, L, ln, col, PAPER)
        F._poly_closed(pen, R, ln, col, "#FBFBF6")
        for i in range(3):
            pen.seg((c[0] + 10 * k, c[1] - 12 * k + i * 16 * k), (c[0] + 52 * k, c[1] - 14 * k + i * 16 * k), 3.4, GREY, 0.6)
            pen.seg((c[0] - 52 * k, c[1] - 14 * k + i * 16 * k), (c[0] - 10 * k, c[1] - 12 * k + i * 16 * k), 3.4, GREY, 0.6)
    elif name == "pointer":
        pen.seg((-cs * 20 * k, 4 * k), (cs * 230 * k, -4 * k), 7, "#C98E3C", 1.0)
        pen.ellipse((cs * 232 * k, -4 * k), 7 * k, 7 * k, 0, sw=3, col=col, fill=RED)
    elif name == "apple":
        pen.ellipse((cs * 14 * k, -12 * k), 25 * k, 24 * k, 0, sw=ln, col=col, fill="#E9695F")
        pen.seg((cs * 14 * k, -36 * k), (cs * 20 * k, -50 * k), 4.4, col, 0.3)
        pen.path(f"M{cs*20*k:.1f},{-46*k:.1f} q{cs*16*k:.1f},{-8*k:.1f} {cs*26*k:.1f},{4*k:.1f} q{-cs*12*k:.1f},{8*k:.1f} {-cs*26*k:.1f},{-4*k:.1f}z",
                 [(0, 0)], 3.4, col, "#7BC38A")
    elif name == "barbell":
        W = 270 * k
        pen.seg((-W / 2, 0), (W / 2, 0), 9, col, 1.0)
        for sx in (-1, 1):
            for off, hgt in ((0, 96), (26, 70)):
                F._rect(pen, (sx * (W / 2 - 4 * k - off * k), 0), 22 * k, hgt * k, 0, 4.6, col, "#D8DADC")
    else:
        raise ValueError(f"unknown prop {name}")


# ---------- one action, one SVG ----------
def _face_at(a, u):
    fl = a["faces"]
    cur = fl[0]
    for f in fl:
        if f[0] <= u + 1e-9:
            cur = f
    return cur


def _norm_faces(a):
    out = []
    for f in a["faces"]:
        t, name = f[0], f[1]
        turn = f[2] if len(f) > 2 else a.get("turn", 0.0)
        gaze = f[3] if len(f) > 3 else a.get("gaze", (0.0, 0.0))
        out.append((t, name, turn, gaze))
    a["faces"] = out
    return out


def render(name, x=960.0, y=800.0, s=1.0, flip=False, anim=True, u=None, sw=F.SW, col=INK, box=None, compact=False):
    """SVG text and bounding box of an action: animated loop (anim=True) or one still at loop position u."""
    a = ACTIONS[name]
    sg = -1 if flip else 1
    k = s * F.BK
    r = F.HEAD_R * s
    n = max(SAMPLES[0], min(SAMPLES[1], int(round(a["dur"] * FPS))))
    hero = a.get("hero", 0.5) if u is None else u
    us = [i / n for i in range(n + 1)] if anim else [hero]
    ps = [pose_at(a, v) for v in us]
    gs = [geom(a, p, x, y, sg, s) for p in ps]
    ctx = Ctx(a, us, gs, x, y, s, sg, anim and n > 0, a["dur"])
    ctx.compact = compact
    pen = F.Pen("act-" + name)
    if a.get("scene"):
        F._scene(pen, a["scene"], (x, y), sg, s, col)
    if a.get("pre"):
        a["pre"](pen, ctx)
    # legs and feet
    for li in (0, 1):
        limb(pen, ctx, [g["legs"][li] for g in gs], sw, col)
        fpos, frot = [], []
        for g in gs:
            kn, ft = g["legs"][li][1], g["legs"][li][2]
            ang = math.degrees(math.atan2(ft[0] - kn[0], ft[1] - kn[1]))
            wgt = min(1.0, max(0.0, (g["floor"] - ft[1] - 6 * k) / (50 * k)))
            fpos.append(ft)
            frot.append(-0.5 * ang * wgt)
        track(pen, ctx, fpos, _unwrap(frot), [1.0] * len(gs),
              lambda p_: p_.ellipse((20 * sg * s, 6 * s), 36 * s, 9.5 * s, 0, sw=sw * 0.8, col=col), 46 * s)
    # torso
    ds = [F._taper_d(F._bezier_line(g["hip"], g["mid"], g["neck"], 12), sw, (0.72, 0.5)) for g in gs]
    inner = f'<animate attributeName="d" values="{_fmt(ds)}" dur="{a["dur"]}s" repeatCount="indefinite"/>' if len(ds) > 1 else ""
    pen.path(ds[0], [q for g in gs for q in (g["hip"], g["mid"], g["neck"])], 0.6, col, col, inner=inner)
    # arms, hands, props
    props = a.get("props", [])
    hstyle = a.get("hands", ("oval", "oval"))
    for ai in (0, 1):
        limb(pen, ctx, [g["arms"][ai] for g in gs], sw, col, 18.0)
        hp = [g["arms"][ai][2] for g in gs]
        angs = [math.degrees(math.atan2(g["arms"][ai][2][1] - g["arms"][ai][1][1], g["arms"][ai][2][0] - g["arms"][ai][1][0])) for g in gs]
        hero_i = 0 if anim else 0
        cs = 1 if math.cos(math.radians(angs[hero_i])) >= 0 else -1
        canon = 0.0 if cs == 1 else 180.0
        rot = _unwrap([ang - canon for ang in angs], 0.0)
        for pr in [pr for pr in props if pr[1] == ai]:
            def draw_prop(p_, pr=pr, cs=cs):
                if pr[0] in ("note", "paper", "mug", "magnifier", "pencil", "flag", "box"):
                    F._prop(p_, pr[0], [(0, 0)], sg * cs, s, col, anim=False)
                else:
                    prop_extra(p_, pr[0], cs, k, col)
            pv = [pr[2](v) if len(pr) > 2 else 1.0 for v in us]
            track(pen, ctx, hp, rot, pv, draw_prop, 120 * s)

        def draw_hand(p_, ai=ai, cs=cs):
            F._hand(p_, [(-60.0 * cs, 0.0), (0.0, 0.0)], hstyle[ai], s, sw, col, anim=False)   # the action moves the hand: no extra finger motion
        track(pen, ctx, hp, rot, [1.0] * len(gs), draw_hand, 60 * s)
    # barbell and other props held between both hands
    for pr in props:
        if pr[1] == "mid":
            mp = [((g["arms"][0][2][0] + g["arms"][1][2][0]) / 2, (g["arms"][0][2][1] + g["arms"][1][2][1]) / 2) for g in gs]
            track(pen, ctx, mp, [0.0] * len(gs), [1.0] * len(gs), lambda p_, nm=pr[0]: prop_extra(p_, nm, 1, k, col), 150 * s)
    # head: canonical drawing with the neck at the origin, moved and rolled per frame
    faces = _norm_faces(a)
    hpos = [g["head_pos"] for g in gs]
    hrot = _unwrap([g["head_rot"] for g in gs], 0.0)

    def draw_head(p_):
        cc = (0.0, -r)
        pts = []
        for i in range(17):
            ang = math.radians(-105 + 360 * i / 14)
            rr = r * (1 + p_.j(0.016))
            pts.append((cc[0] + rr * math.cos(ang), cc[1] + rr * math.sin(ang)))
        p_.path(F._catmull(pts), pts, sw * 1.08, col)
        variants = faces if anim and len(faces) > 1 else [_face_at(a, hero) if not anim else faces[0]]
        for vi, (t0, fname, turn, gaze) in enumerate(variants):
            if anim and len(faces) > 1:
                vals = []
                for uu in us:
                    cur = _face_at(a, uu)
                    vals.append("1" if (cur[0], cur[1], cur[2]) == (t0, fname, turn) else "0")
                kt = _fmt(f"{i / (len(us) - 1):.4f}" for i in range(len(us)))
                p_.begin(None, ' opacity="0"')
                p_.raw(f'<animate attributeName="opacity" values="{_fmt(vals)}" keyTimes="{kt}" calcMode="discrete" dur="{a["dur"]}s" repeatCount="indefinite"/>')

            def HT(px, py, turn=turn):
                px = px * (1 - 0.18 * abs(turn)) + turn * 0.14
                return (cc[0] + px * r * sg, cc[1] + py * r)
            for tt in ([HT(-0.46, -0.93), HT(-0.60, -1.04), HT(-0.60, -1.17), HT(-0.46, -1.23)],
                       [HT(-0.16, -0.99), HT(-0.22, -1.16), HT(0.00, -1.32), HT(0.26, -1.24)],
                       [HT(0.14, -1.0), HT(0.14, -1.12), HT(0.30, -1.21), HT(0.44, -1.12)]):
                p_.path(f"M{tt[0][0]:.1f},{tt[0][1]:.1f} C{tt[1][0]:.1f},{tt[1][1]:.1f} {tt[2][0]:.1f},{tt[2][1]:.1f} {tt[3][0]:.1f},{tt[3][1]:.1f}",
                        tt, sw * 0.62, col)
            F._face(p_, cc, r, fname, gaze, 0.0, sg, turn=turn, blink=(anim and len(faces) == 1))
            if anim and len(faces) > 1:
                p_.end()
    pad = (2.5 if any(f[1] in ("aha", "sleepy", "dizzy", "scared", "scream", "speechless") for f in faces) else 1.5) * r
    track(pen, ctx, hpos, hrot, [1.0] * len(gs), draw_head, 0.0)
    for g in gs:
        c = (g["head_pos"][0] + math.sin(math.radians(g["head_rot"])) * r, g["head_pos"][1] - math.cos(math.radians(g["head_rot"])) * r)
        pen._pt(c[0], c[1], pad)
    if a.get("post"):
        a["post"](pen, ctx)
    for g in gs:                                       # limbs and feet inside the frame box
        for pts in g["arms"] + g["legs"]:
            for q in pts:
                pen._pt(q[0], q[1], 40 * s)
    if box:
        pen._pt(box[0], box[1])
        pen._pt(box[2], box[3])
    return F.svg_doc(pen, "group", pad=10)


ACTIONS: dict = {}


# ---------- the actions ----------
def _A(nu, nf, fu, ff):
    return ((nu, nf), (fu, ff))


def _lipsync(dur, step=0.14, seq=("happy", "speak", "speak-wide", "speak", "happy", "speak", "speak", "speak-wide")):
    out, t, i = [], 0.0, 0
    while t < 1.0:
        out.append((round(t, 4), seq[i % len(seq)]))
        t += step / dur
        i += 1
    return out


def define(name, group, dur, note, **kw):
    kw.update(group=group, dur=dur, note=note)
    ACTIONS[name] = kw


# --- social ---
define("bow", "social", 2.4, "a polite bow: lean forward from the hips, hold, stand up", turn=0.3, hero=0.45, hands=("oval", "oval"),
       faces=[(0, "happy"), (0.25, "relieved"), (0.72, "happy")],
       keys=loop([K(0, ), K(0.3, lean=60, hx=-18, arms=_A(20, 10, -20, -10), hd=6), K(0.62, lean=60, hx=-18, arms=_A(20, 10, -20, -10), hd=6),
                  K(0.9), K(1.0)]))
define("clap", "social", 1.0, "applause: palms meet in front of the chest, small bounce", hero=0.2, hands=("oval", "oval"),
       faces=[(0, "happy"), (0.5, "laugh")],
       keys=loop([K(0, arms=_A(60, 150, -60, -150)), K(0.2, arms=_A(40, 218, -40, -218), air=4), K(0.5, arms=_A(60, 150, -60, -150)),
                  K(0.7, arms=_A(40, 218, -40, -218), air=4), K(1.0, arms=_A(60, 150, -60, -150))]))
define("jump", "sport", 1.6, "crouch, launch, tuck at the top, land, stand", hero=0.5, hands=("open", "open"),
       faces=[(0, "determined"), (0.34, "excited"), (0.74, "happy")],
       keys=loop([K(0), K(0.18, lean=28, arms=_A(-35, -45, -45, -55), legs=CROUCH, hd=4),
                  K(0.34, lean=0, arms=_A(140, 165, -140, -165), legs=((8, 8), (-8, -8)), air=22),
                  K(0.5, arms=_A(135, 160, -135, -160), legs=((30, 70), (20, 60)), air=150),
                  K(0.66, arms=_A(95, 110, -95, -110), legs=((10, 10), (-10, -10)), air=40),
                  K(0.74, lean=22, arms=_A(60, 95, -60, -95), legs=CROUCH), K(0.9), K(1.0)]))


# --- helpers for moving props ---
def _fly(ctx, pa, pb, u0, u1, arc, fade=0.12):
    """Positions and visibility of a thrown object going from pa to pb between loop positions u0 and u1."""
    pos, vis = [], []
    for u in ctx.us:
        t = min(max((u - u0) / (u1 - u0), 0.0), 1.0)
        pos.append((pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t - arc * 4 * t * (1 - t)))
        vis.append(1.0 if u0 <= u <= u1 else 0.0)
    return pos, vis


def _hand_at(ctx, hand_i, u):
    g = geom(ctx.a, pose_at(ctx.a, u), ctx.x, ctx.y, ctx.sg, ctx.s)
    return g["arms"][hand_i][2]


def post_out(hand_i, u_rel, u_end, to, arc):
    """A ball leaves the hand at u_rel and flies to `to` (offset in units from the hip, + x = facing side)."""
    def post(pen, ctx):
        tgt = (ctx.x + to[0] * (0.3 if ctx.compact else 1.0) * ctx.sg * ctx.k, ctx.y + to[1] * ctx.k)
        pos, vis = _fly(ctx, _hand_at(ctx, hand_i, u_rel), tgt, u_rel, u_end, arc * ctx.k)
        track(pen, ctx, pos, [0.0] * len(pos), vis, lambda p_: prop_extra(p_, "ball", 0, ctx.k, INK), 40 * ctx.s)
    return post


def post_in(hand_i, u_start, u_catch, frm, arc):
    def post(pen, ctx):
        src = (ctx.x + frm[0] * (0.3 if ctx.compact else 1.0) * ctx.sg * ctx.k, ctx.y + frm[1] * ctx.k)
        pos, vis = _fly(ctx, src, _hand_at(ctx, hand_i, u_catch), u_start, u_catch, arc * ctx.k)
        track(pen, ctx, pos, [0.0] * len(pos), vis, lambda p_: prop_extra(p_, "ball", 0, ctx.k, INK), 40 * ctx.s)
    return post


def post_kick(u_hit, u_end, to, arc):
    def post(pen, ctx):
        k = ctx.k
        rest = (ctx.x + 215 * ctx.sg * k, ctx.y + 300 * k - 24 * k)
        tgt = (ctx.x + to[0] * (0.3 if ctx.compact else 1.0) * ctx.sg * k, ctx.y + to[1] * k)
        pos, vis = _fly(ctx, rest, tgt, u_hit, u_end, arc * k)
        for i, u in enumerate(ctx.us):
            if u < u_hit:
                pos[i], vis[i] = rest, 1.0
            elif u > 0.9:
                pos[i], vis[i] = rest, min(1.0, (u - 0.9) / 0.08)
        track(pen, ctx, pos, [0.0] * len(pos), vis, lambda p_: prop_extra(p_, "ball", 0, k, INK), 40 * ctx.s)
    return post


def post_rope(anchor_dx):
    """A rope from the midpoint of both hands to a post on the facing side."""
    def post(pen, ctx):
        k, sg = ctx.k, ctx.sg
        ax, ay = ctx.x + anchor_dx * (0.4 if ctx.compact else 1.0) * sg * k, ctx.y + 30 * k
        pen.seg((ax, ay - 70 * k), (ax, ay + 280 * k), 11, INK, 1.0)
        ds, allp = [], []
        for g in ctx.gs:
            m = ((g["arms"][0][2][0] + g["arms"][1][2][0]) / 2, (g["arms"][0][2][1] + g["arms"][1][2][1]) / 2)
            c = ((m[0] + ax) / 2, (m[1] + ay) / 2 + 14 * k)
            ds.append(f"M{m[0]:.1f},{m[1]:.1f} Q{c[0]:.1f},{c[1]:.1f} {ax:.1f},{ay:.1f}")
            allp += [m, c]
        inner = f'<animate attributeName="d" values="{_fmt(ds)}" dur="{ctx.dur}s" repeatCount="indefinite"/>' if len(ds) > 1 else ""
        pen.path(ds[0], allp, 6, "#B07C3A", inner=inner)
    return post


def pre_ladder(period):
    def pre(pen, ctx):
        k, sg = ctx.k, ctx.sg
        x0 = ctx.x + 150 * sg * k
        top, bot, sp = ctx.y - 1150 * k, ctx.y + 330 * k, 130 * k
        pen.seg((x0, top), (x0, bot), 9, INK, 0.6)
        pen.seg((x0 + 44 * sg * k, top), (x0 + 44 * sg * k, bot), 9, INK, 0.6)
        n = int((bot - top) / sp) + 2
        rungs = [(top + i * sp) for i in range(n) if top + i * sp <= bot - sp]
        if len(ctx.us) > 1:
            pen.begin(None)
            pen.raw(f'<animateTransform attributeName="transform" type="translate" values="0 0;0 {sp:.1f}" dur="{ctx.dur * period}s" repeatCount="indefinite"/>')
        else:
            off = (ctx.us[0] / period % 1.0) * sp
            pen.begin(None, f' transform="translate(0 {off:.1f})"')
        for yy in rungs:
            pen.seg((x0, yy), (x0 + 44 * sg * k, yy), 8, INK, 0.6)
        pen.end()
    return pre


def post_spray(u0, u1):
    """Short droplet strokes in front of the mouth between u0 and u1 (a sneeze)."""
    def post(pen, ctx):
        k, sg, r = ctx.k, ctx.sg, F.HEAD_R * ctx.s
        pos, rot, vis = [], [], []
        for g, u in zip(ctx.gs, ctx.us):
            hp, hr = g["head_pos"], math.radians(g["head_rot"])
            mx, my = 0.0, -0.5 * r
            pos.append((hp[0] + mx * math.cos(hr) - my * math.sin(hr), hp[1] + mx * math.sin(hr) + my * math.cos(hr)))
            rot.append(g["head_rot"])
            vis.append(1.0 if u0 <= u <= u1 else 0.0)

        def draw(p_):
            for dy, ln in ((-18, 70), (0, 96), (18, 70)):
                p_.seg((r * 0.9 * sg, dy * ctx.s), ((r * 0.9 + ln * ctx.s) * sg, dy * 1.6 * ctx.s), 5, GREY, 0.4)
        track(pen, ctx, pos, rot, vis, draw, 60 * ctx.s)
    return post


# --- social ---
define("nod_yes", "social", 1.6, "nodding yes: the head dips and returns twice", turn=0.2, hero=0.2, hands=("oval", "oval"),
       faces=[(0, "happy")],
       keys=loop([K(0), K(0.2, lean=8, hd=16), K(0.4), K(0.6, lean=8, hd=16), K(0.8), K(1.0)]))
define("shake_no", "social", 1.6, "shaking the head no, arms crossed", hero=0.15, hands=("fist", "fist"), arms_xy=F.ARMS["cross"],
       faces=[(0, "determined", 0.0), (0.15, "determined", -0.45), (0.33, "determined", 0.0), (0.5, "determined", 0.45),
              (0.68, "determined", 0.0), (0.85, "determined", -0.45)],
       keys=loop([K(0), K(0.15, tilt=-6), K(0.33), K(0.5, tilt=6), K(0.68), K(0.85, tilt=-6), K(1.0)]))
define("beckon", "social", 1.4, "come here: the forearm curls towards the body three times", turn=0.3, hero=0.17, hands=("open", "fist"),
       faces=[(0, "smirk")],
       keys=loop([K(0, lean=3, arms=_A(60, 165, *REST_FAR)), K(0.17, lean=3, arms=_A(60, 120, *REST_FAR)), K(0.33, lean=3, arms=_A(60, 165, *REST_FAR)),
                  K(0.5, lean=3, arms=_A(60, 120, *REST_FAR)), K(0.67, lean=3, arms=_A(60, 165, *REST_FAR)), K(0.83, lean=3, arms=_A(60, 120, *REST_FAR)),
                  K(1.0, lean=3, arms=_A(60, 165, *REST_FAR))]))
define("refuse", "social", 2.0, "refusing: palm out, small pushes, head shake", hero=0.4, hands=("palm", "fist"),
       faces=[(0, "determined", 0.0), (0.35, "determined", -0.45), (0.5, "determined", 0.45), (0.65, "determined", -0.45), (0.8, "determined", 0.0)],
       keys=loop([K(0), K(0.2, lean=-4, arms=_A(80, 140, *REST_FAR)), K(0.35, lean=-4, arms=_A(86, 146, *REST_FAR)),
                  K(0.5, lean=-4, arms=_A(80, 140, *REST_FAR)), K(0.65, lean=-4, arms=_A(86, 146, *REST_FAR)),
                  K(0.8, lean=-4, arms=_A(80, 140, *REST_FAR)), K(1.0)]))
define("shush", "social", 2.4, "quiet please: index finger to the lips", turn=0.3, gaze=(0.8, 0.0), hero=0.5, hands=("shush", "fist"),
       faces=[(0, "neutral"), (0.25, "determined")],
       keys=loop([K(0), K(0.25, lean=4, tilt=4, arms=_A(120, 238, *REST_FAR)), K(0.78, lean=4, tilt=4, arms=_A(120, 238, *REST_FAR)), K(1.0)]))
define("shout", "social", 1.8, "shouting through cupped hands: breathe in, call out, twice", hero=0.3, hands=("open", "open"),
       faces=[(0, "neutral"), (0.1, "speak"), (0.26, "speak-wide"), (0.46, "speak-wide"), (0.52, "speak"), (0.62, "speak"), (0.76, "speak-wide"),
              (0.92, "neutral")],
       keys=loop([K(0, arms=_A(125, 239, -125, -239)), K(0.12, lean=-10, arms=_A(125, 239, -125, -239)),
                  K(0.28, lean=8, arms=_A(125, 239, -125, -239)), K(0.5, arms=_A(125, 239, -125, -239)),
                  K(0.62, lean=-10, arms=_A(125, 239, -125, -239)), K(0.78, lean=8, arms=_A(125, 239, -125, -239)), K(1.0, arms=_A(125, 239, -125, -239))]))
define("talk", "social", 2.0, "explaining: open hands gesture while the mouth moves (lip-sync mouths)", turn=0.25, hero=0.3, hands=("open", "open"),
       faces=_lipsync(2.0),
       keys=loop([K(0, arms=_A(50, 100, -35, -30), tilt=2), K(0.25, lean=2, arms=_A(62, 125, -50, -95), tilt=-2),
                  K(0.5, arms=_A(75, 98, -35, -30), tilt=3), K(0.75, lean=2, arms=_A(55, 135, -55, -100), tilt=-2), K(1.0, arms=_A(50, 100, -35, -30), tilt=2)]))

# --- work and study ---
define("write_notes", "work", 1.2, "writing in a notebook: small pen strokes, eyes on the page", turn=0.5, hero=0.2, hands=("grip", "grip"),
       props=[("pencil", 0), ("note", 1)], faces=[(0, "focused"), (0.5, "thinking")],
       keys=loop([K(0, lean=8, tilt=6, arms=_A(55, 95, 38, 100)), K(0.125, lean=8, tilt=6, arms=_A(55, 106, 38, 100)),
                  K(0.25, lean=8, tilt=6, arms=_A(55, 95, 38, 100)), K(0.375, lean=8, tilt=6, arms=_A(58, 104, 38, 100)),
                  K(0.5, lean=8, tilt=6, arms=_A(55, 95, 38, 100)), K(0.625, lean=8, tilt=6, arms=_A(55, 106, 38, 100)),
                  K(0.75, lean=8, tilt=6, arms=_A(55, 95, 38, 100)), K(0.875, lean=8, tilt=6, arms=_A(58, 104, 38, 100)),
                  K(1.0, lean=8, tilt=6, arms=_A(55, 95, 38, 100))]))
define("phone", "work", 3.0, "looking at a phone: scrolling, a smirk, a surprise", turn=0.4, hero=0.3, hands=("grip", "fist"),
       props=[("phone", 0)], faces=[(0, "bored"), (0.4, "smirk"), (0.62, "surprised"), (0.82, "laugh")],
       keys=loop([K(0, lean=3, hd=5, arms=_A(60, 190, *REST_FAR)), K(0.2, lean=3, hd=5, arms=_A(60, 198, *REST_FAR)),
                  K(0.4, lean=3, hd=5, arms=_A(60, 190, *REST_FAR)), K(0.6, lean=2, hd=2, arms=_A(62, 195, *REST_FAR)),
                  K(0.8, lean=3, hd=5, arms=_A(60, 190, *REST_FAR)), K(1.0, lean=3, hd=5, arms=_A(60, 190, *REST_FAR))]))
define("read_book", "work", 3.0, "reading a book: eyes sweep along the lines, a slow nod", turn=0.5, hero=0.3, hands=("grip", "grip"),
       props=[("book", 0)], faces=[(0, "thinking", 0.5, (0.8, 0.6)), (0.3, "thinking", 0.5, (-0.8, 0.6)), (0.5, "thinking", 0.5, (0.8, 0.6)),
                                   (0.7, "happy", 0.5, (-0.8, 0.6))],
       keys=loop([K(0, lean=6, tilt=5, arms=_A(48, 104, 42, 100)), K(0.5, lean=8, tilt=7, hd=4, arms=_A(48, 106, 42, 102)),
                  K(1.0, lean=6, tilt=5, arms=_A(48, 104, 42, 100))]))
define("teach_point", "work", 2.4, "teaching: tapping a board with a pointer, other hand on the hip", turn=0.5, gaze=(0.8, -0.4), hero=0.25,
       hands=("grip", "fist"), props=[("pointer", 0)], faces=[(0, "happy")],
       keys=loop([K(0, lean=-3, arms=_A(100, 135, -49, 41)), K(0.15, lean=-3, arms=_A(100, 122, -49, 41)), K(0.3, lean=-3, arms=_A(100, 135, -49, 41)),
                  K(0.45, lean=-3, arms=_A(100, 122, -49, 41)), K(0.6, lean=-3, arms=_A(100, 135, -49, 41)), K(0.8, lean=-3, arms=_A(96, 128, -49, 41), tilt=-3),
                  K(1.0, lean=-3, arms=_A(100, 135, -49, 41))]))
define("search", "work", 2.6, "searching with a magnifier: the lens sweeps left to right", turn=0.6, hero=0.3, hands=("grip", "fist"),
       props=[("magnifier", 0)], faces=[(0, "focused", 0.6, (0.9, 0.6)), (0.5, "thinking", 0.6, (0.9, 0.6)), (0.8, "focused", 0.6, (0.9, 0.6))],
       keys=loop([K(0, lean=22, tilt=8, arms=_A(55, 70, -30, -20), legs=((20, 20), (-30, -20))), K(0.5, lean=22, tilt=8, arms=_A(60, 102, -30, -20), legs=((20, 20), (-30, -20))),
                  K(1.0, lean=22, tilt=8, arms=_A(55, 70, -30, -20), legs=((20, 20), (-30, -20)))]))
define("eat", "work", 2.8, "taking bites of an apple", turn=0.3, hero=0.3, hands=("grip", "fist"), props=[("apple", 0)],
       faces=[(0, "happy"), (0.3, "speak"), (0.37, "happy"), (0.46, "speak"), (0.53, "happy"), (0.62, "speak"), (0.69, "happy"), (0.78, "relieved")],
       keys=loop([K(0, lean=3, arms=_A(50, 100, *REST_FAR)), K(0.25, lean=3, arms=_A(125, 239, *REST_FAR)), K(0.72, lean=3, arms=_A(125, 239, *REST_FAR)),
                  K(0.9, lean=3, arms=_A(50, 100, *REST_FAR)), K(1.0, lean=3, arms=_A(50, 100, *REST_FAR))]))

# --- sport and effort ---
define("pickup", "sport", 2.6, "crouch down, pick a ball up and lift it", turn=0.3, hero=0.45, hands=("grip", "fist"), props=[("ball", 0)],
       faces=[(0, "determined"), (0.55, "happy"), (0.78, "grin")],
       keys=loop([K(0, arms=_A(30, 8, *REST_FAR)), K(0.25, lean=36, arms=_A(40, 12, -30, -20), legs=SQUAT, hd=3), K(0.42, lean=36, arms=_A(40, 12, -30, -20), legs=SQUAT, hd=3),
                  K(0.62, lean=10, arms=_A(60, 100, -30, -30), legs=((30, 40), (20, 30))), K(0.8, arms=_A(130, 160, -30, -30)),
                  K(0.9, arms=_A(130, 160, -30, -30)), K(1.0, arms=_A(30, 8, *REST_FAR))]))
define("throw", "sport", 1.4, "wind up and throw a ball, follow through", turn=0.4, hero=0.3, hands=("grip", "fist"),
       props=[("ball", 0, lambda u: 1.0 if (u < 0.4 or u > 0.88) else 0.0)], post=post_out(0, 0.4, 0.78, (950, -120), 260),
       faces=[(0, "determined"), (0.4, "effort"), (0.62, "happy")],
       keys=loop([K(0, arms=_A(30, 12, *REST_FAR)), K(0.2, lean=-14, hx=-10, arms=_A(-100, -190, 70, 80), legs=((30, 30), (-30, 0))),
                  K(0.4, "out", lean=22, hx=12, arms=_A(140, 105, -30, -20), legs=((50, 50), (-30, 0))), K(0.52, lean=30, hx=16, arms=_A(100, 60, -30, -20), legs=((50, 50), (-30, 0))),
                  K(0.8, lean=6, arms=_A(40, 30, *REST_FAR)), K(1.0, arms=_A(30, 12, *REST_FAR))]))
define("catch", "sport", 1.6, "a ball comes in, hands reach and pull it close", turn=0.3, hero=0.45, hands=("open", "open"),
       props=[("ball", 0, lambda u: 1.0 if 0.4 <= u <= 0.82 else 0.0)], post=post_in(0, 0.0, 0.4, (900, -260), 200),
       faces=[(0, "determined"), (0.3, "surprised"), (0.48, "happy")],
       keys=loop([K(0, lean=4, arms=_A(50, 100, 45, 98), legs=((25, 25), (-20, -10))), K(0.34, lean=6, arms=_A(85, 92, 80, 90), legs=((25, 25), (-20, -10))),
                  K(0.46, lean=0, arms=_A(55, 150, 50, 140), legs=((25, 25), (-20, -10))), K(0.82, arms=_A(55, 150, 50, 140)), K(1.0, lean=4, arms=_A(50, 100, 45, 98), legs=((25, 25), (-20, -10)))]))
define("kick", "sport", 1.6, "kicking a ball: swing back, strike, follow through", turn=0.6, hero=0.4, hands=("fist", "fist"),
       post=post_kick(0.4, 0.8, (950, -60), 260), faces=[(0, "determined"), (0.4, "effort"), (0.6, "excited")],
       keys=loop([K(0), K(0.25, lean=-6, arms=_A(40, 60, -40, -50), legs=((-35, 60), (-6, -6))),
                  K(0.4, "out", lean=8, arms=_A(-30, -35, 60, 70), legs=((75, 8), (-6, -6))), K(0.55, lean=12, arms=_A(-40, -40, 55, 65), legs=((92, 15), (-6, -6))),
                  K(0.8, arms=_A(30, 10, -30, -10)), K(1.0)]))
define("lift", "sport", 2.4, "lifting a barbell: pull to the chest, press overhead, lower", hero=0.62, hands=("grip", "grip"),
       props=[("barbell", "mid")], faces=[(0, "determined"), (0.45, "strain"), (0.62, "excited"), (0.85, "relieved")],
       keys=loop([K(0, arms=_A(18, 8, -18, -8)), K(0.2, lean=20, arms=_A(18, 8, -18, -8), legs=((45, 70), (35, 60))),
                  K(0.45, lean=0, arms=_A(70, 200, -70, -200), legs=STAND), K(0.62, lean=-4, hd=26, arms=_A(135, 168, -135, -168), legs=STAND),
                  K(0.8, lean=-4, hd=26, arms=_A(135, 168, -135, -168)), K(0.92, arms=_A(18, 8, -18, -8)), K(1.0, arms=_A(18, 8, -18, -8))]))
define("pull_rope", "sport", 1.6, "hand over hand: pulling a rope towards the body", turn=0.6, hero=0.25, hands=("grip", "grip"),
       post=post_rope(760), faces=[(0, "strain")],
       keys=loop([K(0, lean=-14, arms=_A(82, 92, 32, 60), legs=((30, 35), (-30, 0))), K(0.5, lean=-14, arms=_A(32, 60, 82, 92), legs=((30, 35), (-30, 0))),
                  K(1.0, lean=-14, arms=_A(82, 92, 32, 60), legs=((30, 35), (-30, 0)))]))
define("climb", "sport", 1.6, "climbing a ladder: hands and feet alternate, the rungs slide down", turn=0.5, hero=0.2, hands=("grip", "grip"),
       pre=pre_ladder(0.5), faces=[(0, "determined", 0.5)],
       keys=loop([K(0, lean=8, arms=_A(140, 165, 70, 95), legs=((70, 75), (8, 8))), K(0.25, "lin", lean=8, air=8, arms=_A(105, 130, 105, 130), legs=((40, 45), (40, 45))),
                  K(0.5, lean=8, arms=_A(70, 95, 140, 165), legs=((8, 8), (70, 75))), K(0.75, "lin", lean=8, air=8, arms=_A(105, 130, 105, 130), legs=((40, 45), (40, 45))),
                  K(1.0, lean=8, arms=_A(140, 165, 70, 95), legs=((70, 75), (8, 8)))]))

# --- everyday life ---
define("stretch", "life", 3.0, "waking up: arms overhead, a big yawn, relax", hero=0.4, hands=("oval", "oval"),
       faces=[(0, "sleepy"), (0.28, "speak-wide"), (0.62, "relieved")],
       keys=loop([K(0), K(0.3, lean=-14, air=6, arms=_A(120, 165, -120, -165)), K(0.65, lean=-14, air=6, arms=_A(120, 165, -120, -165)),
                  K(0.88), K(1.0)]))
define("dance", "life", 1.6, "disco dance: arms swap up and down, knee lifts, hip sway", hero=0.0, hands=("open", "open"),
       faces=[(0, "laugh"), (0.5, "grin")],
       keys=loop([K(0, lean=6, hx=8, air=12, arms=_A(135, 150, -95, -70), legs=((40, 60), (-11, -11))),
                  K(0.25, arms=_A(100, 120, -100, -120)),
                  K(0.5, lean=-6, hx=-8, air=12, arms=_A(95, 70, -135, -150), legs=((11, 11), (-40, -60))),
                  K(0.75, arms=_A(100, 120, -100, -120)),
                  K(1.0, lean=6, hx=8, air=12, arms=_A(135, 150, -95, -70), legs=((40, 60), (-11, -11)))]))
define("trip", "life", 3.2, "walking, tripping, falling flat, getting up embarrassed", turn=0.3, hero=0.7, hands=("open", "open"),
       faces=[(0, "neutral"), (0.2, "surprised"), (0.36, "scream"), (0.68, "dizzy"), (0.88, "embarrassed")],
       keys=loop([K(0, arms=_A(25, 40, -25, -30), legs=((25, 35), (-20, -10))),
                  K(0.12, lean=4, arms=_A(25, 40, -25, -30), legs=((25, 35), (-20, -10))),
                  K(0.24, lean=25, hx=10, arms=_A(120, 140, -120, -130), legs=((50, 30), (-45, 100))),
                  K(0.38, lean=50, hx=25, arms=_A(110, 115, 95, 105), legs=((55, 20), (-70, 60))),
                  K(0.52, lean=78, hx=55, air=40, arms=_A(95, 95, 85, 90), legs=((-60, 10), (-75, 20))),
                  K(0.62, lean=90, hx=60, air=75, arms=_A(92, 90, 88, 88), legs=((-88, 0), (-90, 0))),
                  K(0.82, lean=90, hx=60, air=75, arms=_A(92, 90, 88, 88), legs=((-88, 0), (-90, 0))),
                  K(0.9, lean=14, hx=20, arms=_A(30, 50, -20, -30), legs=((80, 5), (60, 0))),
                  K(1.0, arms=_A(25, 40, -25, -30), legs=((25, 35), (-20, -10)))]))
define("faint", "life", 3.2, "swaying, then fainting backwards", hero=0.8, hands=("open", "open"),
       faces=[(0, "dizzy"), (0.75, "sleepy")],
       keys=loop([K(0, arms=_A(30, 10, -30, -10)), K(0.15, lean=6, tilt=6), K(0.3, lean=-6, tilt=-6),
                  K(0.45, lean=-30, hx=-10, arms=_A(130, 150, -130, -150), legs=((8, 8), (-8, -8))),
                  K(0.6, lean=-70, hx=-25, air=20, arms=_A(120, 140, -120, -140), legs=((50, 70), (40, 60))),
                  K(0.75, lean=-90, hx=-30, air=75, arms=_A(80, 88, 78, 86), legs=((88, 2), (86, -2))),
                  K(0.9, lean=-90, hx=-30, air=75, arms=_A(80, 88, 78, 86), legs=((88, 2), (86, -2))), K(1.0, arms=_A(30, 10, -30, -10))]))
define("sleep_sit", "life", 3.2, "dozing off on a chair: the head sinks, jerks up, sinks again", scene="chair", hero=0.45, hands=("oval", "oval"),
       legs_xy=F.LEGS["sit"], arms_xy=F.ARMS["down"], faces=[(0, "sleepy"), (0.5, "surprised"), (0.62, "sleepy")],
       keys=loop([K(0, air=88), K(0.38, air=88, lean=8, tilt=22, hd=8), K(0.5, air=88, lean=8, tilt=22, hd=8), K(0.54, "out", air=88, lean=-3, tilt=-6),
                  K(0.68, air=88), K(1.0, air=88)]))
define("shiver", "life", 0.5, "shivering with cold: arms wrapped, fast tremble", hero=0.25, hands=("fist", "fist"), arms_xy=F.ARMS["cross"],
       faces=[(0, "scared"), (0.5, "nervous")],
       keys=loop([K(0, hx=3, lean=1.5, legs=((22, 40), (-22, -30))), K(0.25, hx=-3, lean=-1.5, legs=((22, 40), (-22, -30))),
                  K(0.5, hx=3, lean=1.5, legs=((22, 40), (-22, -30))), K(0.75, hx=-3, lean=-1.5, legs=((22, 40), (-22, -30))),
                  K(1.0, hx=3, lean=1.5, legs=((22, 40), (-22, -30)))]))
define("sneeze", "life", 2.4, "a sneeze: head back, hold, ACHOO forward, relief", hero=0.58, hands=("open", "fist"), post=post_spray(0.56, 0.72),
       faces=[(0, "neutral"), (0.28, "strain"), (0.56, "speak-wide"), (0.74, "relieved")],
       keys=loop([K(0), K(0.3, lean=-14, hd=-3, arms=_A(125, 239, *REST_FAR)), K(0.5, lean=-14, hd=-3, arms=_A(125, 239, *REST_FAR)),
                  K(0.56, "out", lean=28, hx=8, arms=_A(100, 200, *REST_FAR)), K(0.7, lean=14, arms=_A(110, 220, *REST_FAR)),
                  K(0.9, arms=_A(40, 20, *REST_FAR)), K(1.0)]))


# --- gaits (procedural: the foot paths come from a stance/swing model, the arms swing against the legs) ---
def _legs_cycle(u, amp, lift, floor=300.0):
    out = []
    for li in (0, 1):
        t = (u + 0.5 * li) % 1.0
        if t < 0.5:
            fx, fy = amp - 2 * amp * (t / 0.5), floor
        else:
            v = (t - 0.5) / 0.5
            fx, fy = -amp + 2 * amp * v, floor - lift * math.sin(math.pi * v)
        out.append(F._two_bone(fx, fy))
    return out


def _gait(amp, lift, floor, spread, fwd, swing, bend_el, lean, tilt, hd, bob, spine=0.0):
    """spread: arms held away from the body (near +, far -); fwd: both arms carried forward; swing: arm swing against the legs;
    bend_el: how far each forearm folds forward."""
    def fn(u):
        c = math.cos(2 * math.pi * u)
        an = spread + fwd - swing * c
        af = -spread + fwd + swing * c
        p = pose(lean=lean, tilt=tilt, hd=hd, bend=spine, air=bob * (1 - math.cos(4 * math.pi * u)) / 2,
                 arms=((an, an + bend_el), (af, af + bend_el)))
        p["legs_xy"] = _legs_cycle(u, amp, lift, floor)
        return p
    return fn


define("sneak", "gait", 1.6, "sneaking: low and slow, short steps, arms tucked, looking around", turn=0.5, gaze=(0.9, 0.0), hero=0.1,
       hands=("fist", "fist"), faces=[(0, "smirk"), (0.5, "worried")],
       fn=_gait(34, 26, 268, 8, 14, 8, 60, 14, 6, 4, 2))
define("jog", "gait", 0.7, "easy jog: bent arms, a small bounce, a lighter stride than the run", turn=0.4, hero=0.1, hands=("fist", "fist"),
       faces=[(0, "effort")], fn=_gait(58, 62, 300, 6, 22, 32, 80, 7, 0, 0, 10))
define("shuffle", "gait", 1.8, "tired shuffle: tiny steps, feet barely lift, head and spine drooping", turn=0.3, hero=0.1, hands=("oval", "oval"),
       faces=[(0, "deflated"), (0.5, "sad")], fn=_gait(18, 8, 296, 20, 0, 6, 0, 14, 12, 8, 0, -30))
define("march", "gait", 0.9, "marching: knees high, stiff arms swinging", hero=0.0, hands=("fist", "fist"), faces=[(0, "determined")],
       keys=loop([K(0, "lin", arms=_A(-35, -40, 55, 60), legs=((80, 80), (-6, -6))), K(0.25, "lin", arms=_A(10, 10, -10, -10), legs=STAND),
                  K(0.5, "lin", arms=_A(55, 60, -35, -40), legs=((6, 6), (-80, -80))), K(0.75, "lin", arms=_A(10, 10, -10, -10), legs=STAND),
                  K(1.0, "lin", arms=_A(-35, -40, 55, 60), legs=((80, 80), (-6, -6)))]))
define("skip", "gait", 0.9, "skipping: alternate hops with a high knee, arms swinging wide", turn=0.3, hero=0.0, hands=("open", "open"),
       faces=[(0, "happy"), (0.5, "laugh")],
       keys=loop([K(0, "lin", arms=_A(-45, -55, 80, 90), legs=((68, 78), (-6, -6)), air=6), K(0.25, "lin", arms=_A(10, 20, 10, 20), legs=((20, 30), (-15, -10)), air=26),
                  K(0.5, "lin", arms=_A(80, 90, -45, -55), legs=((6, 6), (-68, -78)), air=6), K(0.75, "lin", arms=_A(10, 20, 10, 20), legs=((15, 10), (-20, -30)), air=26),
                  K(1.0, "lin", arms=_A(-45, -55, 80, 90), legs=((68, 78), (-6, -6)), air=6)]))


def build_actions(out, lib=None, lean=False):
    """Write actions/<name>.svg (animated loop). Unless lean: also actions-still/<name>.svg (hero pose) and the strip sheets."""
    out = Path(out)
    for d in ("actions",) + (() if lean else ("actions-still",)):
        (out / d).mkdir(parents=True, exist_ok=True)
    meta = {}
    for name, a in ACTIONS.items():
        svg, box = render(name, anim=True)
        (out / "actions" / f"{name}.svg").write_text(svg, encoding="utf-8")
        meta[name] = {"file": f"actions/{name}.svg", "group": a["group"], "loop_seconds": a["dur"],
                      "use": a["note"], "bbox_at_hip_960_800": [round(v, 1) for v in box]}
        if not lean:
            svg_s, box_s = render(name, anim=False)
            (out / "actions-still" / f"{name}.svg").write_text(svg_s, encoding="utf-8")
            meta[name]["still"] = f"actions-still/{name}.svg"
    if lib is not None:
        lib["actions"] = meta
    if not lean:
        _strips(out)
    return meta


def strip_sheet(names, path, cols=6, title="Linework actions"):
    items, labels = [], []
    for nm in names:
        us = [i / cols for i in range(cols)]
        bx = [render(nm, anim=False, u=u, compact=True)[1] for u in us]
        box = (min(b[0] for b in bx), min(b[1] for b in bx), max(b[2] for b in bx), max(b[3] for b in bx))
        for i, u in enumerate(us):
            items.append(render(nm, anim=False, u=u, box=box, compact=True)[0])
            labels.append(f"{nm} {i}/{cols}")
    F._sheet(items, cols, 250, 400, 1.0, title, labels, path)


def _strips(out):
    sd = F.sheets_dir(out)
    sd.mkdir(parents=True, exist_ok=True)
    groups = {}
    for nm, a in ACTIONS.items():
        groups.setdefault(a["group"], []).append(nm)
    for g, names in groups.items():
        for i in range(0, len(names), 6):
            part = names[i:i + 6]
            suffix = "" if len(names) <= 6 else f"-{i // 6 + 1}"
            strip_sheet(part, sd / f"sheet-actions-{g}{suffix}.svg", 6, f"Linework actions: {g}{suffix} (loop phases left to right)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--only", help="comma-separated action names")
    ap.add_argument("--lean", action="store_true", help="animated loops only (no still copies, no strip sheets)")
    ap.add_argument("--sheets", help="folder for the contact sheets (default: <pack>/sheets next to reusable/, else <out>/sheets)")
    args = ap.parse_args()
    if args.sheets:
        os.environ["LINEWORK_SHEETS"] = args.sheets
    if args.only:
        for nm in list(ACTIONS):
            if nm not in args.only.split(","):
                del ACTIONS[nm]
    build_actions(Path(args.out), lean=args.lean)
    print(json.dumps({"actions": len(ACTIONS)}))
