"""VN-first media work: the engine lists what VN MCP (trim_media / extract_frame) has to cut after export,
so nothing has to call ffmpeg. Run:  python3 -m pytest -q engine/tests"""
from __future__ import annotations

import json
import math
import struct
import subprocess
import sys
import zlib
from pathlib import Path
from typing import Any

import pytest

from engine import build
from engine.build import pack_chunks, shot_frame_ranges
from engine.library import Library
from engine.post_export import build_post_export
from engine.timeline import resolve_shots

PACK = Path(__file__).resolve().parents[2]
LIB = Library()


def _shots(rel: str) -> tuple[Any, ...]:
    return resolve_shots(json.loads((PACK / rel).read_text(encoding="utf-8")), LIB)


COVERAGE = _shots("scenarios/parkour/multi-camera/timeline.json")
TEN = _shots("scenarios/parkour/10s/timeline.json")


def _ops(shots: tuple[Any, ...], max_sec: float = 15.0) -> dict[str, Any]:
    return build_post_export(shots, pack_chunks(shots, max_sec))


def _by_id(pe: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {o["id"]: o for o in pe["ops"]}


def test_every_shot_has_a_frame_exact_trim() -> None:
    pe = _ops(COVERAGE)
    fps = COVERAGE[0].rs.fps
    ops = _by_id(pe)
    for sh, (fa, fb) in zip(COVERAGE, shot_frame_ranges(COVERAGE)):
        o = ops[f"shot_{sh.index + 1:02d}"]
        assert o["tool"] == "trim_media" and o["args"]["mode"] == "video"
        assert math.ceil(o["args"]["startSec"] * fps - 1e-9) == fa      # the first frame at or after the start
        assert math.floor(o["args"]["endSec"] * fps) == fb              # the last frame before the end
        assert o["args"]["endSec"] * fps - fb == pytest.approx(0.5, abs=1e-3)     # never on a frame boundary
        assert o["expect_frames"] == fb - fa + 1
        assert o["rename_to"] == f"shots/shot_{sh.index + 1:02d}.mp4"


def test_chunks_follow_the_groups() -> None:
    groups = pack_chunks(TEN, 4.0)
    pe = build_post_export(TEN, groups)
    ops = _by_id(pe)
    assert len(groups) > 1
    for i, g in enumerate(groups, 1):
        o = ops[f"chunk_{i:02d}"]
        fps = TEN[0].rs.fps
        a, b = round(g[0].offset * fps), round((g[-1].offset + g[-1].rs.total) * fps)
        assert math.ceil(o["args"]["startSec"] * fps - 1e-9) == a and math.floor(o["args"]["endSec"] * fps) == b - 1
        assert o["expect_frames"] == b - a
        assert o["rename_to"] == f"chunks/chunk_{i:02d}.mp4"


def test_asked_times_land_on_the_first_and_last_frame_of_each_shot() -> None:
    """extract_frame saves the first frame at or after the time asked, so the time is asked a quarter frame early."""
    pe = _ops(COVERAGE)
    fps = COVERAGE[0].rs.fps
    o = _by_id(pe)["shot_frames"]
    assert o["tool"] == "extract_frame" and o["args"]["format"] == "png"
    times, names = o["args"]["timesSec"], o["rename_to"]
    ranges = shot_frame_ranges(COVERAGE)
    assert len(times) == len(names) == 2 * len(ranges)
    want = []
    for n, (fa, fb) in enumerate(ranges, 1):
        want += [(fa, f"shots/shot_{n:02d}_first.png"), (fb, f"shots/shot_{n:02d}_last.png")]
    for t, (frame, name), got in zip(times, want, names):
        assert math.ceil(t * fps - 1e-9) == frame, (t, frame)
        assert got == name


def test_names_are_the_same_as_the_ffmpeg_route_and_unique() -> None:
    pe = _ops(COVERAGE)
    names: list[str] = []
    for o in pe["ops"]:
        names += o["rename_to"] if isinstance(o["rename_to"], list) else [o["rename_to"]]
    assert len(names) == len(set(names))
    assert "shots/shot_01_first.png" in names and "chunks/chunk_01.mp4" in names


def test_render_only_shots_are_named() -> None:
    """Perspective / overhead shots VN cannot draw from SVG: they still need the local render (qlmanage + ffmpeg)."""
    cov = _ops(COVERAGE)["needs_local_render"]
    assert cov and all(isinstance(i, int) for i in cov)
    expect = [s.index + 1 for s in COVERAGE if s.rs.cc or s.rs.top]
    assert cov == expect
    assert _ops(TEN)["needs_local_render"] == []


def test_times_are_plain_numbers_on_the_frame_grid() -> None:
    pe = _ops(TEN)
    assert pe["fps"] == TEN[0].rs.fps
    assert pe["total_frames"] == shot_frame_ranges(TEN)[-1][1] + 1
    json.dumps(pe)                                        # plain JSON, nothing to convert


def test_build_without_video_never_calls_ffmpeg(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    def boom(*a: Any, **k: Any) -> None:
        raise AssertionError(f"subprocess used: {a}")
    monkeypatch.setattr(subprocess, "run", boom)
    monkeypatch.setattr(build.subprocess, "run", boom)
    assert build.main([str(PACK / "scenarios/parkour/10s/timeline.json"), str(tmp_path), "--style", "flat"]) == 0
    plan = json.loads((tmp_path / "plan.json").read_text(encoding="utf-8"))
    assert "post_export" in plan and plan["post_export"]["ops"]
    md = (tmp_path / "post_export.md").read_text(encoding="utf-8")
    assert "trim_media" in md and "extract_frame" in md and "inspect_media" in md
    assert not list(tmp_path.rglob("*.mp4"))


def test_solid_png_tool_writes_a_valid_png(tmp_path: Path) -> None:
    out = tmp_path / "bg.png"
    subprocess.run([sys.executable, str(PACK / "tools/solid_png.py"), "#1B2644", "64", "36", str(out)], check=True)
    data = out.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    length, kind = struct.unpack(">I4s", data[8:16])
    assert kind == b"IHDR" and struct.unpack(">II", data[16:24]) == (64, 36)
    idat = data.index(b"IDAT")
    (n,) = struct.unpack(">I", data[idat - 4:idat])
    raw = zlib.decompress(data[idat + 4:idat + 4 + n])
    assert len(raw) == 36 * (1 + 64 * 3)
    assert raw[:4] == b"\x00\x1b\x26\x44"                 # filter byte 0, then the colour #1B2644
    with pytest.raises(subprocess.CalledProcessError):
        subprocess.run([sys.executable, str(PACK / "tools/solid_png.py"), "nope", "64", "36", str(out)], check=True, capture_output=True)
