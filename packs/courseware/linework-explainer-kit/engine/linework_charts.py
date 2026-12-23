"""Hand-drawn chart SVGs for explainer videos (standard library only). Axes, curves and dots draw themselves (SMIL draw-on).

  from linework_charts import chart
  svg, size = chart("forgetting-curve", draw=True)         # size = (width, height) of the viewBox in design units
"""
from __future__ import annotations

import math

import linework_fig as F


def _axes(pen, w, h, pad=40, sw=6.0):
    keep = pen.draw
    if keep is not None:                            # the axes draw together and fast: 0.35 s in all
        class _Sim(dict):
            pass
        pen.draw = {"t": 0.0, "dur": 0.35}
    x0, y0 = pad, h - pad
    def reset():
        if keep is not None:
            pen.draw["t"] = 0.0
    reset(); pen.seg((x0, pad), (x0, y0), sw, F.INK, 1.5)           # y axis
    reset(); pen.seg((x0, y0), (w - pad / 2, y0), sw, F.INK, 1.5)   # x axis
    for (a, b) in (((x0 - 12, pad + 18), (x0, pad)), ((x0 + 12, pad + 18), (x0, pad)),
                   ((w - pad / 2 - 18, y0 - 12), (w - pad / 2, y0)), ((w - pad / 2 - 18, y0 + 12), (w - pad / 2, y0))):
        reset(); pen.seg(a, b, sw, F.INK, 0.8)
    if keep is not None:
        pen.draw = {"t": 0.4, "dur": keep["dur"]}
    return x0, y0


def _curve_pts(x0, y0, w, h, pad, stab, t0=0.0, t1=1.0, start=1.0, n=40):
    """Memory retention R = start * exp(-t / stab) between t0 and t1 (fractions of the x axis); y is 0..1 of the plot height."""
    pw, ph = w - 2 * pad, h - 2 * pad
    pts = []
    for i in range(n + 1):
        t = t0 + (t1 - t0) * i / n
        r = start * math.exp(-(t - t0) / stab)
        pts.append((x0 + t * pw, y0 - r * ph))
    return pts


def chart(kind: str, w=900.0, h=520.0, draw=True, reviews=None, dur=1.4):
    pen = F.Pen("chart-" + kind)
    if draw:
        pen.draw = {"t": 0.0, "dur": 0.5}
    pad = 40
    x0, y0 = _axes(pen, w, h, pad)
    if kind == "forgetting-curve":                  # one steep curve, then it flattens
        pts = _curve_pts(x0, y0, w, h, pad, 0.28)
        if draw:
            pen.draw["dur"] = dur
        pen.path(F._catmull(pts), pts, 7.5, F.RED)
    elif kind == "spaced-curve":                    # reviews lift the curve back up, each time it falls more slowly
        rv = reviews or [0.18, 0.4, 0.66]
        stabs = [0.2, 0.34, 0.55, 0.95]
        edges = [0.0] + rv + [1.0]
        for i in range(len(edges) - 1):
            seg = _curve_pts(x0, y0, w, h, pad, stabs[min(i, len(stabs) - 1)], edges[i], edges[i + 1], 1.0, 18)
            if draw:
                pen.draw["dur"] = dur / (len(edges) - 1)
            pen.path(F._catmull(seg), seg, 7.5, F.RED if i == 0 else F.INK)
            if i < len(edges) - 2:                  # review: a green tick on the axis and a jump back up to the top
                nxt = _curve_pts(x0, y0, w, h, pad, stabs[min(i + 1, len(stabs) - 1)], edges[i + 1], edges[i + 2], 1.0, 18)[0]
                if draw:
                    pen.draw["dur"] = 0.2
                pen.seg(seg[-1], nxt, 5.5, F.GREEN, 0.8)
                bx = seg[-1][0]
                if draw:
                    pen.draw["dur"] = 0.22
                pen.seg((bx, y0), (bx, y0 + 18), 6, F.GREEN, 0.5)
    elif kind == "timeline-dots":                   # reviews as dots on a time line
        n = len((reviews or [0.1, 0.3, 0.55, 0.8, 0.95]))
        for fx in (reviews or [0.1, 0.3, 0.55, 0.8, 0.95]):
            cx = x0 + fx * (w - 2 * pad)
            if draw:
                pen.draw["dur"] = 0.18
            pen.ellipse((cx, y0 - 60), 20, 20, 0, sw=6.5, col=F.INK, fill=F.YEL)
    else:
        raise ValueError(f"unknown chart {kind}")
    svg, box = F.svg_doc(pen, "steps", pad=14)
    return svg, (box[2] - box[0], box[3] - box[1])
