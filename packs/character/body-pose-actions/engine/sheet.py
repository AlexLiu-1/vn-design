"""Pose sheets: every key pose of an action in one row (human check), and a one-picture board of all actions.

  python3 -m engine.sheet ACTION [ACTION ...] --out DIR      one sheet per action  (SVG + PNG)
  python3 -m engine.sheet --board --out DIR                  all actions, one representative pose each
"""
from __future__ import annotations

import argparse
from dataclasses import replace
import logging
import sys
from pathlib import Path

from . import render
from .cast import Cast
from .library import Library, Action
from .rig import GREY_STYLES, STYLES, chair_svg, doc, figure_svg, ground_svg, load_tokens, place

log = logging.getLogger("sheet")
CELL_W, CELL_H, SCALE, GROUND = 300.0, 460.0, 0.52, 410.0
LABEL = 'font-family="Helvetica,Arial,sans-serif" font-size="15" fill="#AEB8D6"'


def cell(lib: Library, tok: dict, action: Action, pose: tuple[float, ...], x0: float, y0: float, label: str,
         joints: bool = False) -> str:
    body = lib.body
    pl = place(pose, action.view, body, 0.0, 0.0, rise=action.ref_rise)
    inner = ""
    if action.chair_pose is not None:
        sit = place(action.chair_pose, action.view, body, 0.0, 0.0)
        inner += chair_svg(sit.hip[1] + 24 - 0.0, sit.hip[0] - 41, 0.0, tok)
        pl = place(pose, action.view, body, 0.0, 0.0, rise=action.ref_rise)
    if action.hold:
        pl = replace(pl, hold=action.hold)
    floor = ""
    if tok.get("render_style") in GREY_STYLES:                      # a dark tiled floor under the ground line
        from .greybox import ground_band
        floor = ground_band(-400, 400, 0, 260, tok, step=120)
    inner += floor + f'<path d="M-400 0L400 0" stroke="{tok["colors"]["ground"]}" stroke-width="5"/>' + figure_svg(pl, body, tok, joints)
    cx = x0 + CELL_W / 2
    return (f'<g transform="translate({cx:g} {y0 + GROUND:g}) scale({SCALE})">{inner}</g>'
            f'<text x="{x0 + 10:g}" y="{y0 + 24:g}" {LABEL}>{label}</text>')


def action_sheet(lib: Library, tok: dict, name: str, joints: bool = False) -> str:
    act = lib.action(name)
    raw = lib._raw_actions[name]  # noqa: SLF001 - names of the key poses
    keys = act.keys
    if raw.get("reverse_of") or act.kind == "loop-mirror":
        labels = [f"{name} {i + 1}/{len(keys)}" for i in range(len(keys))]
    else:
        labels = [f"{k[0]}  t={k[1]:g}" for k in raw["keys"]]
    w, h = CELL_W * len(keys), CELL_H
    inner = "".join(cell(lib, tok, act, p, i * CELL_W, 0, labels[i], joints) for i, (_, p) in enumerate(keys))
    return doc(w, h, inner, tok["colors"]["background"])


def board(lib: Library, tok: dict, cols: int = 5, joints: bool = False) -> str:
    names = lib.names
    rows = (len(names) + cols - 1) // cols
    parts = []
    for i, n in enumerate(names):
        act = lib.action(n)
        keys = act.keys
        idx = 0 if act.kind in ("loop", "loop-mirror", "hold") else len(keys) // 2
        if n == "run":
            idx = 7  # a flight pose reads best
        if n == "walk":
            idx = 0
        if n == "jumping_jack":
            idx = 1  # the open pose
        if n == "lean_car_side":
            idx = len(keys) - 1  # the settled lean
        parts.append(cell(lib, tok, act, keys[idx][1], (i % cols) * CELL_W, (i // cols) * CELL_H, n, joints))
    return doc(CELL_W * cols, CELL_H * rows, "".join(parts), tok["colors"]["background"])


def main(argv: list[str]) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("actions", nargs="*")
    ap.add_argument("--out", required=True)
    ap.add_argument("--board", action="store_true")
    ap.add_argument("--joints", action="store_true")
    ap.add_argument("--character", default=None, help="draw this character of reusable/cast.json (default man_1, the original figure)")
    ap.add_argument("--style", choices=STYLES, default=None, help="flat / skeleton / outline / tube / greybox / pillar; ask the user which before using the pack")
    ap.add_argument("--png-width", type=int, default=1800)
    a = ap.parse_args(argv)
    if a.style is None:
        log.warning("no --style given: using flat. Ask the user first which style they want (flat / skeleton / outline / tube / greybox / pillar), see README.")
    lib, tok = Cast(a.style or "flat").pair(a.character)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    jobs = {"board": board(lib, tok, joints=a.joints)} if a.board else {n: action_sheet(lib, tok, n, a.joints) for n in (a.actions or lib.names)}
    png_ok = render.png_available()
    if not png_ok:
        log.warning("no PNG sheets: they need macOS qlmanage + sips (the SVGs are written; open them in VN or a browser)")
    for name, svg in jobs.items():
        p = out / f"{name}.svg"
        p.write_text(svg, encoding="utf-8")
        if png_ok:
            render.svg_to_png(p, out / f"{name}.png", a.png_width)
        log.info("wrote %s", p)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
