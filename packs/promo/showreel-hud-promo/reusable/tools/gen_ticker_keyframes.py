#!/usr/bin/env python3
"""Beat-stepped marquee keyframes for scene 8 (and scene 5 marquees at a slower rate).

  python3 gen_ticker_keyframes.py --dir left   # x 0.95 -> 0.075 in 0.25 s cubic-out steps
  python3 gen_ticker_keyframes.py --dir right  # x 0.05 -> 0.925
"""
import argparse, json
ap = argparse.ArgumentParser()
ap.add_argument("--dir", choices=["left", "right"], required=True)
ap.add_argument("--t0", type=float, default=11.0)
ap.add_argument("--step", type=float, default=0.25)
ap.add_argument("--steps", type=int, default=8)
ap.add_argument("--dx", type=float, default=0.125)
ap.add_argument("--fade-at", type=float, default=12.8)
a = ap.parse_args()
k = []
for i in range(a.steps):
    x = (0.95 - a.dx*i) if a.dir == "left" else (0.05 + a.dx*i)
    d = {"atSec": round(a.t0 + a.step*i, 3), "x": round(x, 3), "opacity": 1}
    if i:
        d["easing"] = "cubic-out"
    k.append(d)
k.append({"atSec": a.fade_at, "opacity": 1})
k.append({"atSec": round(a.fade_at + 0.12, 3), "opacity": 0})
print(json.dumps(k, indent=1))
