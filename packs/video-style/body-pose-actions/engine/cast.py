"""The cast: characters from reusable/cast.json, each with its own bones (Library) and design tokens, for one render style.

  python3 -m engine.cast --style flat --out DIR            a line-up of every character (front and side), SVG + PNG
  python3 -m engine.cast --list                            ids and one-line descriptions

A timeline picks a character with `"character": "woman_2"` (top level, or per shot). No key = the cast's default (man_1, the
original figure). `Cast.pair(name)` returns the (Library, tokens) the engine draws that character with.
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path
from typing import Any

from . import render
from .library import Library
from .look import character_tokens, scaled_body
from .rig import ROOT, STYLES, Body, doc, figure_svg, ground_svg, load_tokens, place

log = logging.getLogger("cast")


def load_specs(root: Path | None = None) -> tuple[str, dict[str, dict[str, Any]]]:
    data = json.loads(((root or ROOT) / "reusable/cast.json").read_text(encoding="utf-8"))
    return data["default"], {k: v for k, v in data["characters"].items()}


def describe_spec(spec: dict[str, Any], style: str) -> str:
    """The look of a character for the video prompt, in this drawing style (the tube style has its own description)."""
    if style == "greybox":
        from .greybox import greybox_desc
        return greybox_desc(spec)
    if style == "pillar":
        from .greybox import pillar_desc
        return pillar_desc(spec)
    return str(spec.get("tube_desc") or spec["desc"]) if style == "tube" else str(spec["desc"])


class Cast:
    def __init__(self, style: str = "flat", root: Path | None = None, default: str | None = None) -> None:
        self.root = root or ROOT
        self.style = style
        self.default, self.specs = load_specs(self.root)
        if default:
            self.check(default)
            self.default = default
        self._pairs: dict[str, tuple[Library, dict[str, Any]]] = {}

    @property
    def names(self) -> list[str]:
        return list(self.specs)

    def check(self, name: str) -> str:
        if name not in self.specs:
            raise ValueError(f"unknown character {name!r}; choose from {', '.join(self.specs)}")
        return name

    def resolve(self, name: str | None) -> str:
        return self.check(name) if name else self.default

    def pair(self, name: str | None = None) -> tuple[Library, dict[str, Any]]:
        key = self.resolve(name)
        if key not in self._pairs:
            spec = self.specs[key]
            base = Library(self.root)
            lib = Library(self.root, body=scaled_body(base.body, spec)) if spec.get("body") else base
            self._pairs[key] = (lib, character_tokens(load_tokens(style=self.style), spec))
        return self._pairs[key]

    def lib(self, name: str | None = None) -> Library:
        return self.pair(name)[0]

    def tok(self, name: str | None = None) -> dict[str, Any]:
        return self.pair(name)[1]

    def describe(self, name: str | None = None) -> str:
        return describe_spec(self.specs[self.resolve(name)], self.style)


LABEL = 'font-family="Helvetica,Arial,sans-serif" font-size="22" fill="{c}" text-anchor="middle"'
LABEL_COLOR = {"flat": "#AEB8D6", "skeleton": "#FFFFFF", "outline": "#111111", "tube": "#C9CCD8", "greybox": "#E8EAEA", "pillar": "#E8EAEA"}


def lineup(cast: Cast) -> str:
    """Every character standing in front view and in side view on one ground line, scaled so the adult man is 0.8 of the cell."""
    names = cast.names
    base = cast.tok()
    wide = base["render_style"] == "pillar"                 # a pillar is one wide box: more room between the two views and between characters
    cell_w, h = (350.0 if wide else 230.0), 620.0
    sep = 80.0 if wide else 45.0
    ground, sc = 500.0, 0.8
    inner = ""
    for i, n in enumerate(names):
        lib, tok = cast.pair(n)
        for row, view in enumerate(("front", "side")):
            pl = place(lib.pose("stand_front" if view == "front" else "stand", view), view, lib.body, 0.0, 0.0)
            cx = cell_w * (i + 0.5)
            inner += f'<g transform="translate({cx + (-sep if row == 0 else sep):g} {ground:g}) scale({sc})">{figure_svg(pl, lib.body, tok)}</g>'
        inner += f'<text x="{cell_w * (i + 0.5):g}" y="{ground + 60:g}" {LABEL.format(c=LABEL_COLOR[base["render_style"]])}>{n}</text>'
    inner = f'<path d="M0 {ground:g}L{cell_w * len(names):g} {ground:g}" stroke="{base["colors"]["ground"]}" stroke-width="3"/>' + inner
    return doc(cell_w * len(names), h, inner, base["colors"]["background"])


def main(argv: list[str]) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("--style", choices=STYLES, default=None, help="flat / skeleton / outline / tube / greybox / pillar")
    ap.add_argument("--out", help="folder for cast.svg / cast.png")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--png-width", type=int, default=2200)
    a = ap.parse_args(argv)
    cast = Cast(a.style or "flat")
    if a.list or not a.out:
        for n, s in cast.specs.items():
            print(f"{n:9s} {s['label']}{'  (default)' if n == cast.default else ''}")
        return 0
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    p = out / f"cast-{a.style or 'flat'}.svg"
    p.write_text(lineup(cast), encoding="utf-8")
    render.svg_to_png(p, p.with_suffix(".png"), a.png_width)
    log.info("wrote %s (+png)", p)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
