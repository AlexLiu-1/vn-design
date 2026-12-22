#!/usr/bin/env python3
"""pendulum_kit.py - keyframe generator for the pendulum + spotlight style.

Pure standard library, no hard-coded paths. Writes JSON files that the agent pastes
into VN's set_keyframes calls (one call per list; VN accepts at most 50 keyframes
per call, so long lists are already split into numbered chunks).

Canvas: 1080x1920 (9:16). VN positions are fractions of the canvas, measured at the
item centre. Rotation is clockwise-positive, so a line hanging from the pivot needs
rotation = -theta where theta is the ball angle (left of vertical is negative).

Usage:
  python3 pendulum_kit.py --out ./kf                       # defaults = the reference build
  python3 pendulum_kit.py --out ./kf --amp 20 --length 1000 --hook-end 4.4
  python3 pendulum_kit.py --selftest
"""
import argparse
import json
import math
import os
import sys

W, H = 1080.0, 1920.0
CHUNK = 50


def make(args):
    A, L, HP = args.amp, args.length, args.half_period
    pivot_y = args.pivot_y  # px, pivot is above the canvas top by this much (negative)

    def th(t):  # degrees, starts at the left extreme, half period = HP
        return -A * math.cos(math.pi * t / HP)

    def bx(t):
        return 0.5 + L * math.sin(math.radians(th(t))) / W

    def by(t):
        return (pivot_y + L * math.cos(math.radians(th(t)))) / H

    step = 0.1
    n = int(round(args.swing_end / step))
    ts = [round(i * step, 2) for i in range(n + 1)]

    out = {}

    def chunks(name, kfs):
        for i in range(0, len(kfs), CHUNK):
            out["%s_%02d" % (name, i // CHUNK + 1)] = kfs[i:i + CHUNK]

    chunks("rotation_line", [{"atSec": t, "rotation": round(-th(t), 2), "easing": "linear"} for t in ts])

    def path(lag):
        return [{"atSec": t, "x": round(bx(t - lag), 4), "y": round(by(t - lag), 4), "easing": "linear"} for t in ts]

    chunks("ball", path(0.0))
    for i, lag in enumerate(args.lags, 1):
        chunks("ghost%d" % i, path(lag))

    # Hook text reveal masks: a wide mask whose edge follows the ball across the text.
    # --text name:start:end:LR|RL:widthPx:fontSize
    scale_for = lambda fs: 2.85 * fs / 100.0 / W
    for spec in args.text:
        name, s, e, d, wpx, fs = spec.split(":")
        s, e, wpx, fs = float(s), float(e), float(wpx), float(fs)
        wf = wpx * scale_for(fs)
        left = 0.5 - wf / 2
        kfs = []
        m = int(round((e - s) / step))
        for i in range(m + 1):
            t = round(s + i * step, 2)
            r = (bx(min(t, args.hook_end)) - left) / wf
            if d == "LR":
                right = max(-0.45, min(1.3, r + 0.02))
                kfs.append({"atSec": t, "mask": {"x": round((right - 0.5) / 2, 4), "y": 0.5,
                                                 "width": round(right + 0.5, 4), "height": 2},
                            "easing": "linear"})
            else:
                lft = max(-0.3, min(1.45, r - 0.02))
                kfs.append({"atSec": t, "mask": {"x": round((lft + 1.5) / 2, 4), "y": 0.5,
                                                 "width": round(1.5 - lft, 4), "height": 2},
                            "easing": "linear"})
        out["reveal_" + name] = kfs

    # Dark hole: an INVERTED custom polygon mask on a black overlay.
    # 1) wipe: left edge follows the ball (hook_end..swing_end)
    # 2) collapse to a dot, 3) re-expand as spotlight wedges from the ball's apex.
    F = args.feather
    x0 = bx(0)

    def wipe(t):
        xe = round(max(0.0, bx(t) - x0) * 1.35, 4)
        return [{"x": xe, "y": -0.5}, {"x": 1.5, "y": -0.5}, {"x": 1.5, "y": 1.5},
                {"x": xe, "y": 1.5}, {"x": xe, "y": 1.5}]

    dark = []
    t = args.hook_end
    while t < args.swing_end - 1e-6:
        dark.append({"atSec": round(t, 2), "mask": {"points": wipe(t), "feather": F}, "easing": "linear"})
        t += step
    t_dot_far = round(args.swing_end + 0.1, 2)
    dark.append({"atSec": t_dot_far, "mask": {"points": [{"x": 1.5, "y": 1.5}] * 5, "feather": F}, "easing": "ease"})
    ax, ay = args.apex_x, args.apex_y  # apex of the spotlight, fractions
    t_apex = round(t_dot_far + 0.5, 2)
    dark.append({"atSec": t_apex, "mask": {"points": [{"x": ax, "y": ay}] * 5, "feather": F}, "easing": "ease"})

    AX, AY = ax * W, ay * H - 0.0
    XMIN, XMAX, YMAX = -W / 2, W * 1.5, H * 1.5

    def hit(phi):
        p = math.radians(phi)
        dx, dy = math.sin(p), math.cos(p)
        c = []
        if dx > 1e-9:
            c.append((XMAX - AX) / dx)
        if dx < -1e-9:
            c.append((XMIN - AX) / dx)
        if dy > 1e-9:
            c.append((YMAX - AY) / dy)
        s = min(v for v in c if v > 0)
        return AX + dx * s, AY + dy * s

    def fr(px, py):
        return {"x": round(px / W, 4), "y": round(py / H, 4)}

    def wedge(center, half):
        P1 = fr(*hit(center - half))
        P2 = fr(*hit(center + half))
        side = lambda P: "L" if P["x"] <= -0.4999 else ("R" if P["x"] >= 1.4999 else "B")
        s1, s2 = side(P1), side(P2)
        C1 = {"x": -0.5, "y": 1.5} if (s1 == "L" and s2 != "L") else P1
        C2 = {"x": 1.5, "y": 1.5} if (s2 == "R" and s1 != "R") else P2
        return [fr(AX, AY), P1, C1, C2, P2]

    # (offset from t_apex, centre angle deg, half angle deg): left tilt, right tilt, centre, open
    for dt, c, h in args.wedges:
        dark.append({"atSec": round(t_apex + dt, 2), "mask": {"points": wedge(c, h), "feather": F}, "easing": "ease"})
    dark.sort(key=lambda k: k["atSec"])
    out["dark_hole"] = dark
    out["dark_hole_fade"] = [{"atSec": round(t_apex + 2.4, 2), "opacity": 1, "easing": "linear"},
                             {"atSec": round(t_apex + 3.0, 2), "opacity": 0, "easing": "linear"}]
    out["_meta"] = {"amp_deg": A, "length_px": L, "half_period_s": HP, "feather": F,
                    "ball_start": [round(bx(0), 4), round(by(0), 4)],
                    "ball_end": [round(bx(args.swing_end), 4), round(by(args.swing_end), 4)],
                    "apex_time_s": t_apex}
    return out


def parse():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out", default="kf", help="output folder (created)")
    p.add_argument("--amp", type=float, default=21.7, help="swing amplitude in degrees")
    p.add_argument("--length", type=float, default=1100.0, help="pendulum length in px")
    p.add_argument("--half-period", type=float, default=1.1, help="seconds for one side-to-side pass")
    p.add_argument("--pivot-y", type=float, default=-60.0, help="pivot height in px (negative = above canvas)")
    p.add_argument("--hook-end", type=float, default=4.4, help="last text reveal ends here; the transition swing starts")
    p.add_argument("--swing-end", type=float, default=5.5, help="transition swing ends here")
    p.add_argument("--lags", type=lambda s: [float(v) for v in s.split(",")], default=[0.05, 0.10, 0.15, 0.20],
                   help="comet tail ghost lags in seconds")
    p.add_argument("--feather", type=float, default=25.0, help="mask feather 0-100 for the dark hole / spotlight edge")
    p.add_argument("--apex-x", type=float, default=0.5)
    p.add_argument("--apex-y", type=float, default=0.1719, help="spotlight apex (ball parked at the top)")
    p.add_argument("--text", action="append", default=[],
                   help="reveal mask: name:startSec:endSec:LR|RL:textWidthPx:vnFontSize (repeatable)")
    p.add_argument("--selftest", action="store_true")
    a = p.parse_args()
    a.wedges = [(0.2, -38, 6), (0.5, 0, 9), (1.0, 38, 11), (1.5, 0, 15), (2.0, 0, 18), (2.4, 0, 40), (2.8, 0, 80)]
    return a


def selftest():
    a = parse_defaults()
    out = make(a)
    assert all(len(v) <= CHUNK for k, v in out.items() if k != "_meta"), "chunk too long"
    for k, v in out.items():
        if k == "_meta":
            continue
        ts = [x["atSec"] for x in v]
        assert ts == sorted(ts) and all(b - a_ >= 0.05 - 1e-9 for a_, b in zip(ts, ts[1:])), k + " spacing"
    ball = out["ball_01"]
    assert abs(ball[0]["x"] - 0.5) > 0.2, "ball should start at an extreme"
    print("selftest ok:", sorted(k for k in out if k != "_meta"))


def parse_defaults():
    sys.argv = [sys.argv[0]]
    return parse()


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
        sys.exit(0)
    args = parse()
    out = make(args)
    os.makedirs(args.out, exist_ok=True)
    for k, v in out.items():
        with open(os.path.join(args.out, k + ".json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump(v, f, separators=(",", ":"))
    print("wrote %d files to %s" % (len(out), args.out))
