"""Render SVG to PNG locally (macOS QuickLook + sips, both built into macOS), so nothing has to be imported into VN to look.
On Windows (or any system without them) the PNG preview is skipped with a warning: the SVGs are still written, and VN shows them.

qlmanage only makes SQUARE thumbnails, so each SVG is first padded into a square canvas (origin kept at 0 0),
rendered, and cropped back to its own aspect ratio with sips. ffmpeg is needed ONLY by encode_mp4 (the optional local
--video render); everything else that touches video goes through VN MCP, see post_export.py.
"""
from __future__ import annotations

import logging
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

log = logging.getLogger("render")
CHUNK = 40
PNG_TOOLS = ("qlmanage", "sips")          # what the PNG preview needs (macOS)


def _missing(*names: str) -> list[str]:
    return [n for n in names if not shutil.which(n)]


def _need_tools(*names: str) -> None:
    missing = _missing(*names)
    if missing:
        raise SystemExit(f"missing {', '.join(missing)}: PNG rendering needs macOS qlmanage + sips; the local --video render also needs ffmpeg "
                         "(macOS: brew install ffmpeg). On Windows, or without ffmpeg: build without --video, put plan.json into VN with VN MCP, "
                         "export there and cut with trim_media / extract_frame (see flow.md, post_export.md)")


def square(svg: str) -> tuple[str, float]:
    m = re.search(r'viewBox="([\d.\-]+) ([\d.\-]+) ([\d.]+) ([\d.]+)"', svg)
    if not m:
        raise ValueError("svg has no viewBox")
    x, y, w, h = (float(v) for v in m.groups())
    side = max(w, h)
    dx, dy = (side - w) / 2 - x, (side - h) / 2 - y
    inner = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)  # type: ignore[union-attr]
    out = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {side:g} {side:g}" width="{side:g}" '
           f'height="{side:g}"><g transform="translate({dx:g} {dy:g})">{inner}</g></svg>')
    return out, w / h


def rasterize_square(svgs: list[Path], out_dir: Path, size: int) -> dict[Path, float]:
    """Write <stem>.png (SQUARE, padded) for every svg into out_dir. Returns aspect ratio per svg."""
    _need_tools("qlmanage")
    out_dir.mkdir(parents=True, exist_ok=True)
    aspects: dict[Path, float] = {}
    for i in range(0, len(svgs), CHUNK):
        chunk = svgs[i:i + CHUNK]
        with tempfile.TemporaryDirectory() as tmp:
            t = Path(tmp)
            for f in chunk:
                sq, a = square(f.read_text(encoding="utf-8"))
                (t / f.name).write_text(sq, encoding="utf-8")
                aspects[f] = a
            subprocess.run(["qlmanage", "-t", "-s", str(size), "-o", str(t)] + [str(t / f.name) for f in chunk],
                           check=True, capture_output=True, timeout=300)
            for f in chunk:
                shutil.move(str(t / f"{f.name}.png"), str(out_dir / f"{f.stem}.png"))
    return aspects


def _png_size(png: Path) -> tuple[int, int]:
    out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(png)], check=True, capture_output=True, text=True).stdout
    vals = {k: int(v) for k, v in re.findall(r"(pixelWidth|pixelHeight):\s*(\d+)", out)}
    return vals["pixelWidth"], vals["pixelHeight"]


def crop_png(src: Path, dst: Path, aspect: float) -> None:
    """Centre crop of the padded square back to its own aspect ratio (sips, no ffmpeg)."""
    _need_tools("sips")
    w, h = _png_size(src)
    ow, oh = (w, max(1, round(w / aspect))) if aspect >= 1 else (max(1, round(h * aspect)), h)
    subprocess.run(["sips", "-c", str(oh), str(ow), str(src), "--out", str(dst)], check=True, capture_output=True)


def png_available() -> bool:
    """Whether this system has the macOS tools that turn an SVG into a PNG."""
    return not _missing(*PNG_TOOLS)


def require_video_tools() -> None:
    """Stop before any frame is drawn when the local --video render cannot finish (it needs the PNG tools and ffmpeg)."""
    _need_tools(*PNG_TOOLS, "ffmpeg")


def svg_to_png(svg: Path, png: Path, size: int = 1200) -> None:
    """Write the PNG preview of an SVG; where there is no macOS qlmanage + sips, warn and leave the SVG alone as the result."""
    if not png_available():
        log.warning("no PNG for %s: it needs macOS qlmanage + sips (the SVG is written; open it in VN or a browser)", svg.name)
        return
    with tempfile.TemporaryDirectory() as tmp:
        aspects = rasterize_square([svg], Path(tmp), size)
        crop_png(Path(tmp) / f"{svg.stem}.png", png, aspects[svg])


def encode_mp4(square_dir: Path, pattern: str, fps: int, aspect: float, out: Path) -> None:
    """Image sequence of square PNGs -> cropped H.264 mp4 (even dimensions). The only step that needs ffmpeg."""
    _need_tools("qlmanage", "ffmpeg")
    crop = f"crop=iw:trunc(iw/{aspect}/2)*2" if aspect >= 1 else f"crop=trunc(ih*{aspect}/2)*2:ih"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-framerate", str(fps), "-i", str(square_dir / pattern),
                    "-vf", f"{crop},format=yuv420p", "-c:v", "libx264", "-crf", "16", "-movflags", "+faststart",
                    str(out)], check=True)
