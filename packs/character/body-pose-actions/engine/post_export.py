"""What VN MCP has to cut once a full-length video of the timeline exists (VN's own export, or a local render).

The engine cannot call MCP tools, so it writes the calls as data (plan.json "post_export" and post_export.md); the
assistant runs them with VN MCP's trim_media / extract_frame and moves the results to `rename_to`.
Nothing here needs ffmpeg. The names are the ones the local --video route writes, so both routes give the same tree.
"""
from __future__ import annotations

from typing import Any

from .timeline import Shot

# VN MCP does not cut on a frame boundary reliably: a start that is a hair past a frame (7.066667 s is frame 212.00001)
# loses that frame, and an end exactly on a frame boundary keeps one frame too many. Measured on 316-frame sample, every
# shot cut matched the frame count and the first frame: start a quarter frame BEFORE the first frame wanted, end HALF a
# frame AFTER the last frame wanted. extract_frame saves the first frame at or after the time asked (quarter early too).
QUARTER = 0.25


def _start(frame: int, fps: float) -> float:
    """Time that makes VN start on `frame`."""
    return _sec(max(0.0, (frame - QUARTER) / fps))


def _end(last_frame: int, fps: float) -> float:
    """Time that makes VN stop after `last_frame` (inclusive)."""
    return _sec((last_frame + 0.5) / fps)


def _sec(v: float) -> float:
    return round(v, 6)


def _frame_ranges(shots: tuple[Shot, ...], fps: float) -> list[tuple[int, int]]:
    """Inclusive (first, last) frame of every shot: the same rule the local render draws by (a frame belongs to the
    last shot that has started). Kept here so this module does not import build.py."""
    total = round((shots[-1].offset + shots[-1].rs.total) * fps)
    first: dict[int, int] = {}
    last: dict[int, int] = {}
    for k in range(total):
        t = k / fps
        i = next(s for s in reversed(shots) if s.offset <= t + 1e-9).index
        first.setdefault(i, k)
        last[i] = k
    return [(first[s.index], last[s.index]) for s in shots]


def build_post_export(shots: tuple[Shot, ...], groups: list[tuple[Shot, ...]]) -> dict[str, Any]:
    fps = shots[0].rs.fps
    ranges = _frame_ranges(shots, fps)
    ops: list[dict[str, Any]] = []
    for i, g in enumerate(groups, 1):
        a, b = g[0].offset, g[-1].offset + g[-1].rs.total
        ops.append({"id": f"chunk_{i:02d}", "tool": "trim_media",
                    "args": {"startSec": _start(round(a * fps), fps), "endSec": _end(round(b * fps) - 1, fps), "mode": "video"},
                    "expect_frames": round(b * fps) - round(a * fps), "rename_to": f"chunks/chunk_{i:02d}.mp4"})
    times: list[float] = []
    names: list[str] = []
    for sh, (fa, fb) in zip(shots, ranges):
        n = sh.index + 1
        ops.append({"id": f"shot_{n:02d}", "tool": "trim_media",
                    "args": {"startSec": _start(fa, fps), "endSec": _end(fb, fps), "mode": "video"},
                    "expect_frames": fb - fa + 1, "rename_to": f"shots/shot_{n:02d}.mp4"})
        times += [_start(fa, fps), _start(fb, fps)]
        names += [f"shots/shot_{n:02d}_first.png", f"shots/shot_{n:02d}_last.png"]
    ops.append({"id": "shot_frames", "tool": "extract_frame",
                "args": {"timesSec": times, "format": "png"}, "rename_to": names})
    return {"fps": fps, "total_frames": ranges[-1][1] + 1,
            "inputPath": "<the full-length mp4: VN export_project output, or reference.mp4>",
            "needs_local_render": [s.index + 1 for s in shots if s.rs.cc or s.rs.top],
            "ops": ops}


def render_md(pe: dict[str, Any]) -> str:
    rows = ["| ID | Tool | Range / times (s) | Expected frames | Put the result in |", "|---|---|---|---|---|"]
    for o in pe["ops"]:
        a = o["args"]
        if o["tool"] == "trim_media":
            span, frames, dst = f"{a['startSec']:g} – {a['endSec']:g}", str(o["expect_frames"]), o["rename_to"]
        else:
            span, frames, dst = f"{len(a['timesSec'])} times (the first and the last frame of every shot)", "—", f"shots/shot_NN_first|last.png ({len(o['rename_to'])} files)"
        rows.append(f"| {o['id']} | `{o['tool']}` | {span} | {frames} | {dst} |")
    local = pe["needs_local_render"]
    note = (f"\n> Shot(s) {', '.join(map(str, local))} use a perspective or overhead camera that VN cannot draw, so those shots can only come from the local render "
            "(`--video`, which needs macOS qlmanage and ffmpeg).\n") if local else ""
    return ("# After the VN export: cutting with the VN MCP\n\n"
            "No ffmpeg is needed. Start from one **full-length** mp4 (the output of VN `export_project`, or the local `reference.mp4`), then:\n\n"
            "1. `inspect_media` shows its frame rate and length; the length must equal `total_sec` ("
            f"{pe['total_frames']} frames @ {pe['fps']:g} fps).\n"
            "2. Call the tool of each row of the table below with this mp4 as `inputPath` and the arguments copied from `post_export.ops` in `plan.json` "
            "(**do not round the start and end times to whole frames**: they sit between frames on purpose, so that VN cuts whole frames). "
            "`trim_media` writes `<name>_trim.mp4` each time (`_2`, `_3` when the name is taken): **`mv` each result to \"Put the result in\" right after it is cut**; "
            "`outputDir` must exist already, and without it the output lands beside the input file.\n"
            "3. `extract_frame` takes all the `timesSec` at once and writes `<name>_frames/frame_001_....png` ...; they match `shot_frames.rename_to` in order "
            "(shot 1 first, shot 1 last, shot 2 first, ...).\n"
            "4. Check every `trim_media` result with `inspect_media`: the frame count must equal \"Expected frames\" (length x fps).\n"
            "5. VN writes only to its own folders (on macOS Movies, Pictures and its workspace; ask `get_workspace`): when the pack is not in one of them, copy the full-length mp4 into one first, then cut.\n\n"
            + "\n".join(rows) + "\n" + note)
