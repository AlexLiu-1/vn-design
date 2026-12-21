"""Without macOS qlmanage / sips (Windows, Linux) the PNG preview is skipped and the --video render stops early, never half-way. Run:  python -m pytest -q engine/tests"""
from __future__ import annotations

import logging
from pathlib import Path

import pytest

from engine import render


@pytest.fixture(autouse=True)
def no_tools(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(render.shutil, "which", lambda n: None)


def test_svg_to_png_is_skipped_with_a_warning(tmp_path: Path, caplog: pytest.LogCaptureFixture) -> None:
    svg = tmp_path / "a.svg"
    svg.write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>', encoding="utf-8")
    with caplog.at_level(logging.WARNING, logger="render"):
        render.svg_to_png(svg, tmp_path / "a.png")
    assert not (tmp_path / "a.png").exists()
    assert len(caplog.records) == 1


def test_the_video_render_stops_before_drawing_and_names_the_vn_route() -> None:
    assert not render.png_available()
    with pytest.raises(SystemExit) as e:
        render.require_video_tools()
    assert "VN MCP" in str(e.value) and "ffmpeg" in str(e.value)
