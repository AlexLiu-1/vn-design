#!/usr/bin/env python3
"""Scene 2 exit: split a word along a zigzag edge so it tears with two colour blocks.

  python3 gen_tear_masks.py                       # numbers used in the pack (BUILD, size 96)
  python3 gen_tear_masks.py --cx 0.5 --cy 0.53 --box-w 0.77 --box-h 0.176

Prints JSON: the zigzag edge (frame fractions), the two custom-mask point lists for the
two copies of the word (top piece, bottom piece; coordinates are inside the TEXT BOX,
not the frame) and the keyframes for each copy so that it follows its colour block.

How the numbers were found (do this again for another word or size):
  1. add_text the word with track "overlay" and backgroundColor "#FF000080".
  2. preview_frames at a time after the word has finished its entrance; measure the red box
     as fractions of the frame (box-w, box-h; centre = cx, cy). Then set backgroundColor none.
  3. Run this script with those numbers, set_mask custom on each copy, set_keyframes.
Reading the box needs VN Pro only because custom masks need Pro.
"""
import argparse, json, math
ap = argparse.ArgumentParser()
ap.add_argument("--cx", type=float, default=0.5)
ap.add_argument("--cy", type=float, default=0.53)
ap.add_argument("--box-w", type=float, default=0.77)
ap.add_argument("--box-h", type=float, default=0.176)
ap.add_argument("--t0", type=float, default=3.56, help="tear starts (same time as the blocks' first keyframe)")
ap.add_argument("--t1", type=float, default=3.94, help="tear ends (blocks' last keyframe)")
ap.add_argument("--rot", type=float, default=-8.0)
ap.add_argument("--top-end", type=float, nargs=2, default=[0.02, 0.0], help="where the top block's centre ends (frame fractions)")
ap.add_argument("--bottom-end", type=float, nargs=2, default=[0.98, 1.0], help="where the bottom block's centre ends")
a = ap.parse_args()
W, H = 1080.0, 1920.0

# zigzag edge from the top-right to the bottom-left, left to right after sorting
edge = []
for k in range(21):
    x = 1 - 0.05 * k
    y = 0.286 + 0.034 * (k // 2) + (0.045 if k % 2 else 0)
    edge.append((round(x, 3), round(y, 3)))
edge.sort()

x0, x1 = a.cx - a.box_w / 2, a.cx + a.box_w / 2
y0 = a.cy - a.box_h / 2
def yat(x):
    for (xa, ya), (xb, yb) in zip(edge, edge[1:]):
        if xa <= x <= xb:
            return ya + (yb - ya) * (x - xa) / (xb - xa)
pts = [(x0, yat(x0))] + [p for p in edge if x0 < p[0] < x1] + [(x1, yat(x1))]
loc = [(round((x - x0) / (x1 - x0), 4), round(min(1, max(0, (y - y0) / a.box_h)), 4)) for x, y in pts]
top = [{"x": x, "y": y} for x, y in loc[:-1]] + [{"x": 1, "y": 0}, {"x": 0, "y": 0}]
top = [p for i, p in enumerate(top) if i == 0 or p != top[i - 1]]
bottom = [{"x": x, "y": y} for x, y in loc] + [{"x": 1, "y": 1}, {"x": 0, "y": 1}]

def follow(end):
    """Centre of the word copy when it rides on a full-frame block rotating about its own centre."""
    th = math.radians(a.rot)
    dx, dy = (a.cx - 0.5) * W, (a.cy - 0.5) * H
    rx, ry = dx * math.cos(th) - dy * math.sin(th), dx * math.sin(th) + dy * math.cos(th)
    x, y = (end[0] * W + rx) / W, (end[1] * H + ry) / H
    return round(min(1, max(0, x)), 4), round(min(1, max(0, y)), 4)  # VN text keyframes take 0-1 only

def kf(end):
    x, y = follow(end)
    return [{"atSec": a.t0, "x": a.cx, "y": a.cy, "rotation": 0},
            {"atSec": a.t1, "x": x, "y": y, "rotation": a.rot, "easing": "cubic-in"}]

print(json.dumps({"edge": edge, "mask_top": top, "mask_bottom": bottom,
                  "keyframes_top": kf(a.top_end), "keyframes_bottom": kf(a.bottom_end)}, indent=1))
