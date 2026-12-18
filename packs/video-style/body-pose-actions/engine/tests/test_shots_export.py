"""Per-shot export: shots/shot_NN.md|mp4|first.png|last.png and the index.
Run:  python3 -m pytest -q engine/tests"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from engine.build import SHORT_SHOT_SEC, write_shots
from engine.library import Library
from engine.timeline import resolve_shots

PACK = Path(__file__).resolve().parents[2]
LIB = Library()
SAMPLE = json.loads((PACK / "scenarios/parkour/multi-camera/timeline.json").read_text(encoding="utf-8"))
SHOTS = resolve_shots(SAMPLE, LIB)
HAVE_FFMPEG = shutil.which("ffmpeg") is not None and shutil.which("ffprobe") is not None


def test_scripts_only_without_reference(tmp_path: Path) -> None:
    info = write_shots(LIB, SHOTS, tmp_path, None)
    assert len(info) == len(SHOTS)
    for e in info:
        assert (tmp_path / e["script"]).is_file()
        assert "video" not in e and not list((tmp_path / "shots").glob("*.mp4"))
    assert (tmp_path / "shots/index.md").is_file()


def test_each_script_covers_that_shot_alone_with_times_from_zero(tmp_path: Path) -> None:
    info = write_shots(LIB, SHOTS, tmp_path, None)
    for sh, e in zip(SHOTS, info):
        text = (tmp_path / e["script"]).read_text(encoding="utf-8")
        assert text.count("### Shot") == 1 and f"# Shot {sh.index + 1} " in text
        assert "(0-" in text                      # the shot's own timeline starts at 0
        assert "Venue and route" in text                 # course block repeated so the shot stands alone


def test_short_flag_matches_duration(tmp_path: Path) -> None:
    info = write_shots(LIB, SHOTS, tmp_path, None)
    for sh, e in zip(SHOTS, info):
        assert e["short"] == (sh.rs.total < SHORT_SHOT_SEC - 1e-9)
        assert abs(e["dur"] - sh.rs.total) < 1e-3
    assert [e["shot"] for e in info] == list(range(1, len(SHOTS) + 1))


def _duration(p: Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)],
                       capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


@pytest.mark.skipif(not HAVE_FFMPEG, reason="ffmpeg/ffprobe not installed")
def test_clips_and_end_frames(tmp_path: Path) -> None:
    total = SHOTS[-1].offset + SHOTS[-1].rs.total
    ref = tmp_path / "reference.mp4"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"testsrc=size=160x90:rate={SHOTS[0].rs.fps}",
                    "-t", f"{total:.3f}", "-pix_fmt", "yuv420p", str(ref)], check=True)
    info = write_shots(LIB, SHOTS, tmp_path, ref)
    for e in info:
        assert abs(_duration(tmp_path / e["video"]) - (e["frames"][1] - e["frames"][0] + 1) / SHOTS[0].rs.fps) < 0.1, e
        for k in ("first", "last"):
            assert (tmp_path / e[k]).stat().st_size > 0


@pytest.mark.skipif(not HAVE_FFMPEG, reason="ffmpeg/ffprobe not installed")
def test_first_and_last_png_are_the_shots_own_end_frames(tmp_path: Path) -> None:
    """Every reference frame N has a unique colour; shot k's first/last png must match frames start and end-1 of that shot,
    so the last png is never the next shot's first frame."""
    Image = pytest.importorskip("PIL.Image")
    fps = SHOTS[0].rs.fps
    total = SHOTS[-1].offset + SHOTS[-1].rs.total
    ref = tmp_path / "reference.mp4"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"color=c=black:size=64x64:rate={fps}",
                    "-vf", "geq=lum='mod(N,16)*16':cb='64+floor(N/16)*10':cr=128", "-t", f"{total:.3f}", "-pix_fmt", "yuv420p", str(ref)], check=True)
    info = write_shots(LIB, SHOTS, tmp_path, ref)

    def pixel(path: Path) -> tuple[int, ...]:
        return tuple(Image.open(path).convert("RGB").getpixel((32, 32)))

    def ref_frame(n: int) -> tuple[int, ...]:
        png = tmp_path / f"ref{n}.png"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(ref), "-vf", f"select=eq(n\\,{n})", "-frames:v", "1", str(png)], check=True)
        return pixel(png)

    for sh, e in zip(SHOTS, info):
        mine = [k for k in range(round(total * fps)) if next(s for s in reversed(SHOTS) if s.offset <= k / fps + 1e-9) is sh]
        a, b = mine[0], mine[-1]
        assert e["frames"] == [a, b]
        for key, n in (("first", a), ("last", b)):
            got, want = pixel(tmp_path / e[key]), ref_frame(n)
            assert max(abs(x - y) for x, y in zip(got, want)) <= 14, (e["shot"], key, got, want)
