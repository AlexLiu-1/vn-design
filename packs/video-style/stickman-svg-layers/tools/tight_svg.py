#!/usr/bin/env python3
"""Tight canvas for one SVG layer: compute the bounding box of the drawn content (plus stroke padding)
and return an SVG whose viewBox is just that box, and the VN overlay frame (fractions of the video frame).

Rule: every SVG element's canvas is as small as possible, never the whole video frame. A tight canvas also
puts VN's scale/rotation pivot (the overlay centre) on the element itself.

Coordinates stay in the video's pixel space (1920x1080 by default); only the viewBox moves, so a layer drawn
in frame coordinates needs no rewriting.

  python3 tight_svg.py layers.json OUT_DIR [--W 1920 --H 1080]
layers.json: {"name": "<inner SVG markup in video pixels>", ...}
Prints one JSON line per layer: {"name", "frame": {x,y,width,height}, "svg": "<svg viewBox=...>...</svg>"}
and writes OUT_DIR/<name>.svg.
Box math: path coordinates (all points, control points included, so the box is conservative),
circle cx±r, ellipse, rect, line; padding = largest stroke-width/2 + 3 px. Transforms are not supported.
"""
import json
import re
import sys
from pathlib import Path

NUM = r"-?\d+(?:\.\d+)?"


def bbox(markup: str):
    xs, ys = [], []
    for d in re.findall(r'\sd="([^"]+)"', markup):
        nums = [float(n) for n in re.findall(NUM, d)]
        xs += nums[0::2]; ys += nums[1::2]
    for tag in re.findall(r"<(circle|ellipse|rect|line)\b([^>]*)>", markup):
        a = dict(re.findall(r'(\w[\w-]*)="([^"]*)"', tag[1]))
        g = lambda k: float(a.get(k, 0))
        if tag[0] == "circle":
            xs += [g("cx") - g("r"), g("cx") + g("r")]; ys += [g("cy") - g("r"), g("cy") + g("r")]
        elif tag[0] == "ellipse":
            xs += [g("cx") - g("rx"), g("cx") + g("rx")]; ys += [g("cy") - g("ry"), g("cy") + g("ry")]
        elif tag[0] == "rect":
            xs += [g("x"), g("x") + g("width")]; ys += [g("y"), g("y") + g("height")]
        else:
            xs += [g("x1"), g("x2")]; ys += [g("y1"), g("y2")]
    sw = max([float(s) for s in re.findall(r'stroke-width="(' + NUM + ')"', markup)] or [0])
    pad = sw / 2 + 3
    return min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad


def tight(markup: str, W=1920, H=1080):
    x0, y0, x1, y1 = bbox(markup)
    x0, y0 = max(0, round(x0)), max(0, round(y0))
    x1, y1 = min(W, round(x1)), min(H, round(y1))
    w, h = x1 - x0, y1 - y0
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} {y0} {w} {h}" width="{w}" height="{h}">'
           f"{markup}</svg>")
    frame = {"x": round(x0 / W, 6), "y": round(y0 / H, 6), "width": round(w / W, 6), "height": round(h / H, 6)}
    return svg, frame


if __name__ == "__main__":
    a = sys.argv[1:]
    W = int(a[a.index("--W") + 1]) if "--W" in a else 1920
    H = int(a[a.index("--H") + 1]) if "--H" in a else 1080
    layers = json.loads(Path(a[0]).read_text(encoding="utf-8"))
    out = Path(a[1]); out.mkdir(parents=True, exist_ok=True)
    for name, markup in layers.items():
        svg, frame = tight(markup, W, H)
        (out / f"{name}.svg").write_text(svg + "\n", encoding="utf-8")
        print(json.dumps({"name": name, "frame": frame, "area": round(frame["width"] * frame["height"], 3), "svg": svg}, ensure_ascii=False))
