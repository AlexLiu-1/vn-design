"""Timeline of face / head / speech / hand events -> a reference video and an action script for AI video generation.

  python3 -m engine.reference example/bust-demo/timeline.json OUT [--ratio 16:9] [--video]

Writes OUT/script.md (an English action script, one line per stretch where something changes), OUT/flipbook.svg
(every frame as a group switched on by SMIL, for VN `add_svg`; export the video from VN) and, with --video, OUT/reference.mp4 rendered
locally (macOS qlmanage + ffmpeg; the VN route needs neither).
"""
from __future__ import annotations

import argparse
import json
import logging
import shutil
import sys
from pathlib import Path
from typing import Any

from . import render
from .bust import bust_svg, view_box
from .motion import check, script_text, state_at

log = logging.getLogger("reference")
RATIOS = {"16:9": 16 / 9, "3:4": 3 / 4, "9:16": 9 / 16}


def frame_svg(tl: dict[str, Any], t: float, ratio: float | None, wrap: bool = True) -> str:
    st = state_at(tl, t)
    return bust_svg(st.face, st.yaw, st.pitch, st.roll, wrap=wrap, arms=st.arms, ratio=ratio)


def flipbook(tl: dict[str, Any], ratio: float | None) -> str:
    """One SVG: the background once, then every frame as a group that is visible for exactly its own 1/fps."""
    fps, n = int(tl.get("fps", 12)), round(float(tl["total"]) * int(tl.get("fps", 12)))
    x0, y0, w, h = view_box(ratio)
    groups = "".join(
        f'<g opacity="0">{frame_svg(tl, k / fps, ratio, wrap=False)}'
        f'<animate attributeName="opacity" from="1" to="1" begin="{k / fps:.3f}s" dur="{1 / fps:.3f}s" fill="remove"/></g>' for k in range(n))
    from .bust import BG
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:g} {y0:g} {w:g} {h:g}" width="{w:g}" height="{h:g}">'
            f'<rect x="{x0:g}" y="{y0:g}" width="{w:g}" height="{h:g}" fill="{BG}"/>{groups}</svg>')


def render_video(tl: dict[str, Any], out: Path, ratio: float | None, size: int, keep: bool) -> Path:
    fps, n = int(tl.get("fps", 12)), round(float(tl["total"]) * int(tl.get("fps", 12)))
    render.require_video_tools()
    frames, pngs = out / "_frames", out / "_png"
    shutil.rmtree(frames, ignore_errors=True)
    frames.mkdir(parents=True)
    svgs = []
    for k in range(n):
        p = frames / f"f{k:05d}.svg"
        p.write_text(frame_svg(tl, k / fps, ratio), encoding="utf-8")
        svgs.append(p)
    shutil.rmtree(pngs, ignore_errors=True)
    render.rasterize_square(svgs, pngs, size)
    mp4 = out / "reference.mp4"
    _, _, w, h = view_box(ratio)
    render.encode_mp4(pngs, "f%05d.png", fps, w / h, mp4)
    if not keep:
        shutil.rmtree(frames, ignore_errors=True)
        shutil.rmtree(pngs, ignore_errors=True)
    return mp4


def main(argv: list[str]) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("timeline")
    ap.add_argument("out")
    ap.add_argument("--ratio", choices=list(RATIOS), default="16:9")
    ap.add_argument("--video", action="store_true", help="render reference.mp4 locally (macOS qlmanage + ffmpeg)")
    ap.add_argument("--size", type=int, default=1280, help="video width in px")
    ap.add_argument("--keep-frames", action="store_true")
    a = ap.parse_args(argv)
    tl = json.loads(Path(a.timeline).read_text(encoding="utf-8"))
    check(tl)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    ratio = RATIOS[a.ratio]
    (out / "script.md").write_text(script_text(tl), encoding="utf-8")
    (out / "flipbook.svg").write_text(flipbook(tl, ratio), encoding="utf-8")
    log.info("wrote %s and flipbook.svg (%d frames)", out / "script.md", round(float(tl["total"]) * int(tl.get("fps", 12))))
    if a.video:
        log.info("video -> %s", render_video(tl, out, ratio, a.size, a.keep_frames))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
