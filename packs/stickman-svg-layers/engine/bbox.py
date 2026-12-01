"""Bounding box of the SVG markup that svgkit produces, so every element layer can sit on the SMALLEST
canvas that holds it (rule 3) instead of a full-frame canvas.

Handles exactly what svgkit writes: <path d> with absolute M/L/C/Q/Z coordinates, <circle>, <rect>, and
<g transform="translate(a b) rotate(r)"> wrappers. Stroke width is added as padding.
"""
from __future__ import annotations

import math
import re

_TAG = re.compile(r"<(/?)(g|path|circle|rect)\b([^>]*?)(/?)>")
_ATTR = re.compile(r'([\w-]+)="([^"]*)"')
_NUM = re.compile(r"-?\d+(?:\.\d+)?")


def _parse_transform(t: str):
    tx = ty = rot = 0.0
    m = re.search(r"translate\(([-\d.]+)[ ,]+([-\d.]+)\)", t)
    if m:
        tx, ty = float(m.group(1)), float(m.group(2))
    m = re.search(r"rotate\(([-\d.]+)\)", t)
    if m:
        rot = math.radians(float(m.group(1)))
    return tx, ty, rot


def _apply(stack, x: float, y: float) -> tuple[float, float]:
    for tx, ty, rot in reversed(stack):          # innermost transform first
        c, s = math.cos(rot), math.sin(rot)
        x, y = x * c - y * s + tx, x * s + y * c + ty
    return x, y


def bbox(markup: str) -> tuple[float, float, float, float] | None:
    """(x0, y0, x1, y1) in canvas pixels including stroke padding; None if nothing drawn."""
    stack: list[tuple[float, float, float]] = []
    xs: list[float] = []
    ys: list[float] = []

    def add(x: float, y: float, pad: float) -> None:
        for dx, dy in ((-pad, -pad), (pad, pad), (-pad, pad), (pad, -pad)):
            px, py = _apply(stack, x + dx, y + dy)
            xs.append(px)
            ys.append(py)

    for close, tag, attrs, selfclose in _TAG.findall(markup):
        a = dict(_ATTR.findall(attrs))
        if tag == "g":
            if close:
                if stack:
                    stack.pop()
            elif not selfclose:
                stack.append(_parse_transform(a.get("transform", "")))
            continue
        pad = float(a.get("stroke-width", 0) or 0) / 2 + 1
        if tag == "path":
            nums = [float(n) for n in _NUM.findall(a.get("d", ""))]
            for x, y in zip(nums[0::2], nums[1::2]):
                add(x, y, pad)
        elif tag == "circle":
            cx, cy, r = float(a["cx"]), float(a["cy"]), float(a["r"])
            for ang in range(0, 360, 30):
                add(cx + r * math.cos(math.radians(ang)), cy + r * math.sin(math.radians(ang)), pad)
        elif tag == "rect":
            x, y, w, h = float(a.get("x", 0)), float(a.get("y", 0)), float(a["width"]), float(a["height"])
            for px, py in ((x, y), (x + w, y), (x, y + h), (x + w, y + h)):
                add(px, py, pad)
    if not xs:
        return None
    return min(xs), min(ys), max(xs), max(ys)
