"""SVG -> PNG needs only macOS tools (qlmanage + sips), never ffmpeg. Run:  python3 -m pytest -q engine/tests"""
from __future__ import annotations

import shutil
import struct
import subprocess
from pathlib import Path

import pytest

from engine import render

HAVE_MAC = shutil.which("qlmanage") is not None and shutil.which("sips") is not None
pytestmark = pytest.mark.skipif(not HAVE_MAC, reason="needs macOS qlmanage and sips")


def _size(png: Path) -> tuple[int, int]:
    d = png.read_bytes()
    assert d[:8] == b"\x89PNG\r\n\x1a\n"
    w, h = struct.unpack(">II", d[16:24])
    return w, h


def _svg(tmp: Path, w: int, h: int) -> Path:
    p = tmp / "a.svg"
    p.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">'
                 f'<rect width="{w}" height="{h}" fill="#1B2644"/><circle cx="{w / 2}" cy="{h / 2}" r="{h / 4}" fill="#ff0"/></svg>',
                 encoding="utf-8")
    return p


@pytest.mark.parametrize("w,h", [(1280, 720), (720, 1280), (900, 900)])
def test_svg_to_png_keeps_the_aspect_without_ffmpeg(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, w: int, h: int) -> None:
    real = shutil.which
    monkeypatch.setattr(render.shutil, "which", lambda n: None if n in ("ffmpeg", "ffprobe") else real(n))
    real_run = subprocess.run

    def run(cmd, *a, **k):  # type: ignore[no-untyped-def]
        assert cmd[0] != "ffmpeg", cmd
        return real_run(cmd, *a, **k)
    monkeypatch.setattr(render.subprocess, "run", run)
    out = tmp_path / "o.png"
    render.svg_to_png(_svg(tmp_path, w, h), out, 600)
    ow, oh = _size(out)
    assert ow == pytest.approx(600 if w >= h else 600 * w / h, abs=1.5)
    assert oh == pytest.approx(600 * h / w if w >= h else 600, abs=1.5)


def test_encoding_a_video_still_says_what_to_do_without_ffmpeg(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    real = shutil.which
    monkeypatch.setattr(render.shutil, "which", lambda n: None if n == "ffmpeg" else real(n))
    with pytest.raises(SystemExit) as e:
        render.encode_mp4(tmp_path, "f%05d.png", 30, 16 / 9, tmp_path / "x.mp4")
    assert "VN" in str(e.value) and "post_export" in str(e.value)
