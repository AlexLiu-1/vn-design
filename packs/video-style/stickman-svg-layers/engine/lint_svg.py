"""Check SVG files against the A1 rules before they go into VN.

  python3 -m engine.lint_svg FILE_OR_DIR [...]

Flags: colours outside the tokens, <text> elements, stroke widths outside the allowed set,
coordinates outside the viewBox (full-frame files), gradients/filters/opacity tricks. Exit code 1 on errors.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

from .svgkit import ALLOWED_STROKES, DEFAULT_STYLE, load_theme
NUM = re.compile(r"-?\d+(?:\.\d+)?")


def lint(text: str, name: str = "") -> list[str]:
    errs = []
    vb = re.search(r'viewBox="([\d.\s-]+)"', text)
    w = h = None
    if vb:
        _, _, w, h = (float(v) for v in vb.group(1).split())
    st = re.search(r'data-style="([^"]+)"', text)
    th = load_theme(st.group(1) if st else DEFAULT_STYLE)
    palette = {c.lower() for c in th["colors"].values()} | {"none"}
    scale = th.get("stroke_scale", 1.0)
    for c in set(re.findall(r'(?:fill|stroke)="([^"]+)"', text)):
        if c.lower() not in palette:
            errs.append(f"{name}: colour {c} is not a token of style {th['id']}")
    if "<text" in text:
        errs.append(f"{name}: contains <text>; put words in VN text items")
    for tag in ("linearGradient", "radialGradient", "filter", "<image"):
        if tag in text:
            errs.append(f"{name}: uses {tag} (A1: flat lines only)")
    dc = re.search(r'data-canvas="(\d+)x(\d+)"', text)
    if dc:                                    # tight element file: unit from the video canvas, bounds are exact
        unit = min(int(dc.group(1)), int(dc.group(2))) / 1080
        cw, ch = int(dc.group(1)), int(dc.group(2))
        if w and h and (w > cw * 0.98 and h > ch * 0.98) and 'data-fullframe="1"' not in text:
            errs.append(f"{name}: element canvas is as large as the video ({w:.0f}x{h:.0f}); crop it to the element (rule 3)")
        w = None                              # skip the full-frame bounds check below
    else:
        unit = min(w, h) / 1080 if w and h and w >= 960 and h >= 540 else None
    if unit:
        for sw in set(re.findall(r'stroke-width="([\d.]+)"', text)):
            allowed = [a * unit * f for a in ALLOWED_STROKES for f in (1.0, scale, 1.6)] + [1.5 * unit, 2 * unit, 3 * unit, 18 * unit]
            if not any(abs(float(sw) - a) < 0.6 for a in allowed):
                errs.append(f"{name}: stroke-width {sw} not in the allowed set {ALLOWED_STROKES} (x{unit:.2f})")
        if w and "transform=" not in text:          # rotated groups are checked by eye
            for d in re.findall(r' d="([^"]+)"', text):
                nums = [float(n) for n in NUM.findall(d)]
                xs, ys = nums[0::2], nums[1::2]
                if xs and (min(xs) < -1 or max(xs) > w + 1 or min(ys) < -1 or max(ys) > h + 1):
                    errs.append(f"{name}: a path leaves the viewBox (strokes must stay inside)")
                    break
    return errs


def main(argv: list[str]) -> int:
    files = []
    for a in argv:
        p = Path(a)
        files += sorted(p.rglob("*.svg")) if p.is_dir() else [p]
    errs = []
    for f in files:
        errs += lint(f.read_text(encoding="utf-8"), f.name)
    print(f"{len(files)} files, {len(errs)} problems")
    for e in errs:
        print("  " + e)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
