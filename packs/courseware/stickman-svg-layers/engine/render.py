"""Render SVG frames to PNG locally (no VN import needed) and build a contact sheet.

macOS `qlmanage -t` only makes SQUARE thumbnails and crops wide images, so each frame is first padded into
a square viewBox, rendered, then cropped back to its aspect with the system ffmpeg.

  python3 -m engine.render DIR_WITH_SVGS [--size 960] [--sheet OUT.jpg --cols 4]
"""
from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def _square(svg: str) -> tuple[str, float]:
    """Pad the image into a square canvas. The viewBox origin stays 0 0 (QuickLook mishandles other
    origins); the content is shifted by a translate instead."""
    m = re.search(r'viewBox="([\d.\-]+) ([\d.\-]+) ([\d.]+) ([\d.]+)"', svg)
    x, y, w, h = (float(v) for v in m.groups())
    side = max(w, h)
    dx, dy = (side - w) / 2 - x, (side - h) / 2 - y
    inner = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)
    out = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {side} {side}" width="{side}" height="{side}">'
           f'<g transform="translate({dx} {dy})">{inner}</g></svg>')
    return out, w / h


def render(svgs: list[Path], out_dir: Path, size: int = 960) -> list[Path]:
    if not shutil.which("qlmanage") or not shutil.which("ffmpeg"):
        raise SystemExit("needs macOS qlmanage and the system ffmpeg (brew install ffmpeg); on Windows put the plan into VN and look there")
    out_dir.mkdir(parents=True, exist_ok=True)
    pngs = []
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        aspects = {}
        for f in svgs:
            sq, a = _square(f.read_text(encoding="utf-8"))
            (t / f.name).write_text(sq, encoding="utf-8")
            aspects[f.name] = a
        subprocess.run(["qlmanage", "-t", "-s", str(size), "-o", str(t)] + [str(t / f.name) for f in svgs],
                       check=True, capture_output=True, timeout=120)
        for f in svgs:
            src, dst = t / f"{f.name}.png", out_dir / f"{f.stem}.png"
            a = aspects[f.name]
            crop = "crop=iw:iw/{a}".format(a=a) if a >= 1 else "crop=ih*{a}:ih".format(a=a)
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-vf", crop, str(dst)], check=True)
            pngs.append(dst)
    return pngs


def sheet(pngs: list[Path], out: Path, cols: int = 4, width: int = 480) -> None:
    """Grid of the PNGs in reading order (labels are the file order; see the file names in png/)."""
    inputs, chains, pos = [], [], []
    for i, p in enumerate(pngs):
        inputs += ["-i", str(p)]
        h = width * 9 // 16 // 2 * 2       # every tile is a 16:9 box, whatever the file's own aspect
        chains.append(f"[{i}:v]scale={width}:{h}:force_original_aspect_ratio=decrease,"
                      f"pad={width + 8}:{h + 8}:(ow-iw)/2:(oh-ih)/2:white[v{i}]")
        c, r = i % cols, i // cols
        pos.append(("+".join(["w0"] * c) or "0") + "_" + ("+".join(["h0"] * r) or "0"))
    graph = ";".join(chains) + ";" + "".join(f"[v{i}]" for i in range(len(pngs))) + \
        f"xstack=inputs={len(pngs)}:layout={'|'.join(pos)}:fill=white"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y"] + inputs + ["-filter_complex", graph, "-frames:v", "1", str(out)], check=True)


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("dir")
    ap.add_argument("--size", type=int, default=960)
    ap.add_argument("--sheet")
    ap.add_argument("--cols", type=int, default=4)
    a = ap.parse_args(argv)
    d = Path(a.dir)
    svgs = sorted(d.glob("*.svg"), key=lambda p: [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", p.stem)])
    pngs = render(svgs, d / "png", a.size)
    if a.sheet and len(pngs) > 1:
        sheet(pngs, Path(a.sheet), a.cols)
    print(f"{len(pngs)} png -> {d / 'png'}" + (f", sheet -> {a.sheet}" if a.sheet else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
