"""Timeline -> reference video, SVG flipbooks, VN plan and the script prompt.

  python3 -m engine.build example/timeline-demo.json OUT_DIR [--video] [--joints] [--flip-fps 12]

A timeline is one shot, or a list of `shots` (different camera set-ups played one after another, hard cuts).
Writes (OUT_DIR):
  plan.json          resolved segments (cadence, stride, warnings) + ordered VN MCP operations (global times)
  script.md          timed motion text per shot in English, to paste into a video-generation prompt
  svg/               world / ground / car / runway SVGs and seg<NN>_<action>.svg flipbooks (tight canvas each)
  poses/             one still per key pose of every action used (tight, shared canvas per action)
  reference.mp4      (with --video) the whole timeline rendered locally at the timeline fps
  post_export.md     the VN MCP calls (trim_media / extract_frame) that cut chunks, shots and first/last frames from a full-length mp4
"""
from __future__ import annotations

import argparse
from dataclasses import replace
import json
import logging
import math
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

from . import render
from .cast import Cast, describe_spec, load_specs
from .greybox import LIMITS_EN, POSITIONAL_ACTIONS
from .library import Library
from .rig import STYLES, Placed, bounds, doc, figure_svg, load_tokens, place
from .check import allowed_depth, frontal_issues, grab_error, penetration
from .post_export import build_post_export, render_md
from .reach import target_point
from .scene import cam_at, cam_dy, cut_away, frame_ratio, frame_svg, world_ops
from .timeline import Resolved, Seg, Shot, frame_at, resolve_shots

log = logging.getLogger("build")
PAD = 10.0
Box = tuple[float, float, float, float]


def _union(boxes: list[Box]) -> Box:
    return (min(b[0] for b in boxes) - PAD, min(b[1] for b in boxes) - PAD,
            max(b[2] for b in boxes) + PAD, max(b[3] for b in boxes) + PAD)


def _key(pl: Placed) -> tuple[int, ...]:
    pts = [pl.hip, pl.head] + [p for a in pl.arms for p in a] + [p for lg in pl.legs for p in lg[:4]]
    return tuple(round(c / 1.5) for p in pts for c in p)


def flipbook(lib: Library, tok: dict, rs: Resolved, seg: Seg, fps: int, joints: bool) -> tuple[str, Box, int]:
    """One SVG for a whole segment: poses switched by SMIL opacity (the technique H used for faces).

    Drawn at the segment's start scale. Returns (svg, bbox in rig px relative to the figure origin, distinct poses)."""
    n = max(1, math.ceil(seg.dur * fps))
    frames: list[tuple[Placed, int]] = []
    for k in range(n):
        pl = frame_at(lib, rs, seg.start + (k + 0.5) / fps)[0]
        if frames and _key(frames[-1][0]) == _key(pl):
            frames[-1] = (frames[-1][0], frames[-1][1] + 1)
        else:
            frames.append((pl, 1))
    box = _union([bounds(pl, lib.body, tok) for pl, _ in frames])
    x0, y0, x1, y1 = box
    ramp = min(0.01, 0.4 / fps)
    body: list[str] = []
    t = 0.0
    for i, (pl, count) in enumerate(frames):
        start, end = t, t + count / fps
        t = end
        anim = ""
        if i > 0:
            anim += f'<animate attributeName="opacity" from="0" to="1" begin="{start:.3f}s" dur="{ramp:g}s" fill="freeze"/>'
        if i < len(frames) - 1:
            anim += f'<animate attributeName="opacity" from="1" to="0" begin="{end:.3f}s" dur="{ramp:g}s" fill="freeze"/>'
        body.append(f'<g opacity="{1 if i == 0 else 0}">{anim}{figure_svg(pl, lib.body, tok, joints)}</g>')
    s = seg.s0
    svg = doc((x1 - x0) * s, (y1 - y0) * s, "".join(body), None, (x0, y0, x1 - x0, y1 - y0))
    return svg, box, len(frames)


def still_svgs(lib: Library, tok: dict, action_name: str, joints: bool) -> list[tuple[str, str]]:
    act = lib.action(action_name)
    placed = [place(p, act.view, lib.body, 0.0, 0.0, rise=act.ref_rise) for _, p in act.keys]
    if act.hold:
        placed = [replace(pl, hold=act.hold) for pl in placed]
    x0, y0, x1, y1 = _union([bounds(pl, lib.body, tok) for pl in placed])
    return [(f"{action_name}_{i + 1:02d}", doc(x1 - x0, y1 - y0, figure_svg(pl, lib.body, tok, joints), None,
                                               (x0, y0, x1 - x0, y1 - y0))) for i, pl in enumerate(placed)]


def _shift(op: dict[str, Any], offset: float, prefix: str) -> dict[str, Any]:
    """Local shot time -> global time, key prefixed with the shot."""
    out = json.loads(json.dumps(op))
    out["key"] = prefix + out["key"]
    if "atSec" in out["args"]:
        out["args"]["atSec"] = round(out["args"]["atSec"] + offset, 3)
    for k in out["args"].get("keyframes", []):
        k["atSec"] = round(k["atSec"] + offset, 3)
    return out


def shot_ops(lib: Library, tok: dict, shot: Shot, out: Path, fps: int, joints: bool) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    rs = shot.rs
    W, H = rs.canvas
    prefix = f"shot{shot.index}_"
    if rs.cc or rs.top:                                        # a perspective or overhead camera: the VN plan has no way to draw it, so this shot is a rendered clip
        return [], [{"shot": shot.index, "index": s.index, "action": s.action, "view": s.view, "start": round(shot.offset + s.start, 3),
                     "dur": round(s.dur, 3), "facing": "right", "x0_px": 0, "x1_px": 0, "scale0": 0, "scale1": 0, "cycles": s.cycles,
                     "cycle_sec": round(s.cycle_sec, 3), "distinct_poses": 0, "svg_bytes": 0,
                     "warnings": list(s.warnings) + ([f"frontal view: {w}" for w in frontal_issues(lib, s.action)] if s.view != "side" else []),
                     "render_only": True} for s in rs.segs]
    ops = world_ops(lib, tok, rs, out, prefix)
    segs_out: list[dict[str, Any]] = []
    for seg in rs.segs:
        svg, box, n_poses = flipbook(lib, tok, rs, seg, fps, joints)
        name = f"seg{seg.index:02d}_{seg.action}"
        path = out / "svg" / f"{prefix}{name}.svg"
        path.write_text(svg, encoding="utf-8")
        sref = seg.s0
        ccx, ccy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2          # bbox centre in rig px
        bw, bh = (box[2] - box[0]) * sref, (box[3] - box[1]) * sref

        def centre(t: float) -> tuple[float, float, float]:
            _, x, gy, sc, _ = frame_at(lib, rs, t)
            return x - cam_at(rs, x, t) + ccx * sc, gy + cam_dy(lib, rs, t) + ccy * sc, sc

        cx0, cy0, _ = centre(seg.start)
        ops.append({"tool": "add_svg", "key": name, "args": {
            "path": str(path), "atSec": round(seg.start, 3), "durationSec": round(seg.dur, 3),
            "frame": frame_ratio(rs, cx0, cy0, bw, bh)}, "check_layer": "above ground / runway / props"})
        scaling = abs(seg.s1 - seg.s0) > 1e-6
        moving = rs.camera != "follow" and (abs(seg.x1 - seg.x0) > 1 or bool(rs.pan))
        tilting = rs.tilts                           # the camera follows the runner's height or frames a body part: the figure moves on screen
        if scaling or moving or tilting:
            n = 6 if scaling else (max(2, math.ceil(seg.dur / 0.15)) if tilting else 2)
            kfs = []
            for k in range(n):
                t = seg.start + (seg.dur - 0.03) * k / (n - 1)
                cx, cy, sc = centre(t)
                kf = {"atSec": round(t, 3), "x": round(cx / W, 5), "y": round(cy / H, 5)}
                if scaling:
                    kf["scale"] = round(sc / sref, 4)
                kfs.append(kf)
            ops.append({"tool": "set_keyframes", "key": name, "args": {"replace": True, "keyframes": kfs}})
        warns = list(seg.warnings)
        if seg.touch and rs.world:
            idx = 1 if seg.touch["arm"] == "r" else 0
            tp = target_point(seg.touch, rs.world)
            miss = max(math.dist(frame_at(lib, rs, seg.start + seg.dur * k / 10)[0].arms[idx][2], tp) for k in range(10))
            if miss > 2.0:
                warns.append(f"touch: the hand misses the car by {miss:.0f} px (out of reach: move the model closer or lower `height`)")
        if seg.grab:
            miss = grab_error(lib, rs, seg)
            if miss > 2.0:
                warns.append(f"grab: the hands miss the top of {seg.obstacle} by {miss:.0f} px (move the segment's start or end, or check the obstacle height)")
        if rs.boxes:
            depth, when, which = penetration(lib, rs, seg)
            if depth > allowed_depth(seg.action):
                warns.append(f"a foot or knee goes {depth:.0f} px into {which} at {when - seg.start:.2f} s into the segment (limit {allowed_depth(seg.action):.0f} px): "
                             "move the segment's start / end or check the obstacle height")
        if seg.view != "side":                               # a rear / head-on walk or run: the limbs must look like a real walker's from there
            warns += [f"frontal view: {w}" for w in frontal_issues(lib, seg.action)]
        segs_out.append({"shot": shot.index, "index": seg.index, "action": seg.action, "view": seg.view,
                         "start": round(shot.offset + seg.start, 3), "dur": round(seg.dur, 3),
                         "facing": "right" if seg.sign > 0 else "left", "x0_px": round(seg.x0, 1), "x1_px": round(seg.x1, 1),
                         "scale0": round(seg.s0, 3), "scale1": round(seg.s1, 3), "cycles": seg.cycles,
                         "cycle_sec": round(seg.cycle_sec, 3), "distinct_poses": n_poses,
                         "svg_bytes": len(svg.encode()), "warnings": warns})
    return [_shift(o, shot.offset, prefix) for o in ops], segs_out


def build_plan(lib: Library, tok: dict, shots: tuple[Shot, ...], out: Path, fps: int, joints: bool, cast: Cast | None = None) -> dict[str, Any]:
    (out / "svg").mkdir(parents=True, exist_ok=True)
    ops: list[dict[str, Any]] = []
    segs: list[dict[str, Any]] = []
    for shot in shots:
        shot_lib, shot_tok = cast.pair(shot.character or None) if cast else (lib, tok)       # each shot is drawn by its own character
        o, s = shot_ops(shot_lib, shot_tok, shot, out, fps, joints)
        ops += o
        segs += s
    rs = shots[0].rs
    total = shots[-1].offset + shots[-1].rs.total
    return {"canvas": list(rs.canvas), "fps": rs.fps, "total_sec": round(total, 3),
            "shots": [{"index": s.index, "start": round(s.offset, 3), "dur": round(s.rs.total, 3), "title": s.title, "character": s.character,
                       "camera": "perspective" if s.rs.persp else s.rs.camera, "scale": s.rs.scale} for s in shots],
            "background": tok["colors"]["background"], "segments": segs, "operations": ops}


def course_camera_text(rs: Resolved) -> str:
    if rs.top:
        follow = rs.camera == "follow"
        return (("Overhead drone shot (straight down), the camera following the runner" if follow else
                 "Overhead drone shot (straight down), locked off with the whole venue in frame")
                + ": the structures are blocks on the floor plan and the runner is a small figure seen from above; the further the shadow slides away, the higher "
                "the runner is off the floor (visible on the platforms and in flight)")
    if rs.cc:
        cc, u = rs.cc, float((rs.course or {}).get("unit_m", 1.75))
        h_m, d_m = cc["cam_h"] * u, cc["dist"] * u
        low, high = cc["cam_h"] < 0.55, cc["cam_h"] > 1.2
        angle = "low-angle (looking up)" if low else "high-angle (looking down)" if high else "eye-level"
        floor = ", the camera standing on the same platform as the runner" if cc["on_floor"] else ""
        gone = sorted({i for k in range(int(rs.total * 10) + 1) for i in cut_away(rs, min(k / 10, rs.total - 1e-6))})
        gone_en = f"; {', '.join(gone)} stands between the lens and the runner and is left out of the picture (the camera sees through it so it never hides the runner)" if gone else ""
        if cc["look"] == "rear":
            return (f"Rear chase shot, {angle}: the camera is about {d_m:.1f} m behind the runner and {h_m:.1f} m above the floor{floor}, moving with the runner, who runs away from the lens while the structures ahead grow and approach" + gone_en)
        return (f"Head-on shot, {angle}: the camera is about {d_m:.1f} m ahead of the runner and {h_m:.1f} m above the floor{floor}, backing away as the runner comes straight at it, the structures falling back behind" + gone_en)
    tilt = "; the camera tilts up and down gently with the runner's height" if rs.follow_y else ""
    if rs.camera == "follow":
        size = "close shot" if rs.scale >= 1.1 else "medium shot"
        return f"Side tracking {size}: the camera moves with the runner, who stays left of centre while the ground and obstacles slide past" + tilt
    if rs.pan:
        return "Side wide shot at a fixed height, the camera trucking slowly along the route to keep the runner and the landing in frame"
    if rs.scale < 0.4:
        return "Locked-off side extreme-wide shot: the whole route and every obstacle are in frame, the runner is small; it establishes the venue and the layout"
    return "Locked-off side wide shot: the obstacle and the runner are fully in frame, so the obstacle height can be judged against the runner"


def course_text(shots: tuple[Shot, ...]) -> str:
    """The venue block of a parkour script: units, the obstacles on the route with real sizes, and the runner's route in metres."""
    rs0 = shots[0].rs
    c = rs0.course or {}
    u = float(c.get("unit_m", 1.75))
    obs = {o["id"]: o for o in c.get("obstacles", [])}
    block = ["## Venue and route (shared by all shots)", "",
             f"- Units: positions are metres along the route from the left end of the venue; the runner is {u:.2f} m tall and runs left to right throughout.",
             "- Facilities on the route (side view, left to right):"]
    for o in sorted(obs.values(), key=lambda o: o["x"]):
        block.append(f"  - {o['id']} {o['name']}: from {o['x'] * u:.1f} m to {(o['x'] + o['w']) * u:.1f} m, top surface {o['h'] * u:.2f} m high")
    block.append("")
    return "\n".join(block)


def desk_camera_text(rs: Resolved) -> str:
    """Camera line of a front-view desk shot (the desk scenario has one static camera in front of the desk; shots differ in framing)."""
    on_desk = "a cup and a phone on the desk" if len(rs.desk.get("items", [])) > 1 else "a cup on the desk"  # type: ignore[union-attr]
    if rs.segs[-1].s1 - rs.segs[0].s0 < -0.2:                       # a slow pull-out (the scale falls during the shot)
        return f"Front camera pulling slowly back from a medium close-up to a medium shot: the woman sits centred behind the desk facing the camera, the desk top across the foreground, {on_desk}, no other background"
    return _desk_camera(rs, on_desk)


def _desk_camera(rs: Resolved, on_desk: str) -> str:
    if rs.scale >= 3.0:
        return "Locked-off close-up of the desk top, the cup and the hand: the desk top across the lower part of the frame, only the cup on it, no other background"
    if rs.scale >= 2.5:
        return f"Locked-off medium close-up (waist up): the woman sits centred behind the desk facing the camera, the desk top along the bottom edge, {on_desk}, no other background"
    return f"Locked-off front medium shot: the woman sits centred behind the desk facing the camera, the desk top across the foreground, {on_desk}, no other background"


def camera_text(rs: Resolved) -> str:
    if rs.course:
        return course_camera_text(rs)
    if rs.desk:
        return desk_camera_text(rs)
    first = rs.segs[0]
    move_en = ""
    wd = rs.world or {}
    if wd and wd["cam_x1"] != wd["cam_x"]:
        closer = wd["cam_x1"] < wd["cam_x"]
        move_en = "; the camera dollies slowly in" if closer else "; the camera dollies slowly out"
    if rs.pan:
        move_en = "; the camera trucks slowly along the runway with the model"
    if rs.persp:
        if first.view == "back":
            return "Locked-off rear shot: the model walks away from the camera down the centre line, getting smaller as the runway converges toward the horizon" + move_en
        if first.s0 >= 1.6:
            return "Front medium close-up (waist up): the model faces the camera with the car in frame" + move_en
        return "Locked-off front shot: the model walks toward the camera down the centre line, getting larger as the runway converges toward the horizon" + move_en
    if rs.camera == "follow":
        return "Side tracking shot: the camera moves with the model, who stays in the middle of the frame while the runway, car and background slide past"
    if rs.scale >= 1.8:
        return "Locked-off medium close-up (waist up), the model in the middle of the frame"
    if not rs.cars:                                       # no car: a plain ground line (and maybe a chair)
        return "Locked-off side wide shot: only a ground line" + (" and one chair" if rs.chairs else "") + " in frame, no other background"
    return "Locked-off side wide shot: the whole runway and the car are in frame, the model crosses from one side to the other" + move_en


def pillar_limited_actions(shots: tuple[Shot, ...]) -> list[str]:
    """The actions of a timeline that a pillar cannot show: everything except standing, walking, running, turning and jumping."""
    return sorted({sg.action for sh in shots for sg in sh.rs.segs} - POSITIONAL_ACTIONS)


def script_text(lib: Library, shots: tuple[Shot, ...], style: str = "flat") -> str:
    """The timed script to paste into a video prompt: a venue block, then each shot with its camera, character and actions."""
    raw = lib._raw_actions  # noqa: SLF001
    specs = load_specs(lib.root)[1]
    total = shots[-1].offset + shots[-1].rs.total
    w, h = shots[0].rs.canvas
    lines = [f"# Action script ({total:g} s, {int(w)}x{int(h)}, {len(shots)} shots, hard cuts between shots)", ""]
    if style == "pillar":                                   # the style's limits go first, so nobody mistakes the pillar for a pose reference
        weak = pillar_limited_actions(shots)
        lines += [LIMITS_EN + (f" In this timeline these actions are told mainly by the limbs and will not read: {', '.join(weak)}." if weak else ""), ""]
    course = shots[0].rs.course
    if course:
        lines += [course_text(shots)]
    unit = float(course["unit_m"]) if course else 0.0
    obstacles_by_id = {o["id"]: o for o in course["obstacles"]} if course else {}
    prev_sign = shots[0].rs.segs[0].sign
    for shot in shots:
        rs = shot.rs
        cam = camera_text(rs)
        t0, t1 = shot.offset, shot.offset + rs.total
        who = ""
        if shot.character:                                  # the look of this shot's character, for the video prompt
            spec = specs.get(shot.character)
            if spec:
                who = f"Character: {describe_spec(spec, style)}"
        lines += [f"### Shot {shot.index + 1}{(': ' + shot.title) if shot.title else ''} ({t0:g}-{t1:g}s)", f"Camera: {cam}"] + ([who] if who else []) + [""]
        for seg in rs.segs:
            a = raw[seg.action]
            side = seg.view == "side"
            turn = side and seg.sign != prev_sign
            if side:
                prev_sign = seg.sign
            cad_en = ""
            if a["kind"] in ("loop", "loop-mirror"):
                rate = (2 if a["kind"] == "loop-mirror" else 1) * seg.cycles / seg.dur
                unit_en = "steps" if a["kind"] == "loop-mirror" else "times"
                cad_en = f" (about {rate:.1f} {unit_en} per second)"
            face_en = ("facing right" if seg.sign > 0 else "facing left") if side else (
                "facing the camera" if seg.view == "front" else "seen from behind")
            body_en = a.get("prompt_en", "")
            body_en = ("Turns around first, then " + body_en[:1].lower() + body_en[1:]) if turn else body_en
            g0, g1 = shot.offset + seg.start, shot.offset + seg.end
            where_en = ""
            if course:
                where_en = f" [at {seg.w0 * unit:.1f}->{seg.w1 * unit:.1f} m]" if abs(seg.w1 - seg.w0) > 1e-6 else f" [at {seg.w0 * unit:.1f} m]"
                if seg.obstacle:
                    ob = obstacles_by_id[seg.obstacle]
                    where_en += f" [obstacle {ob['id']}, top {ob['h'] * unit:.2f} m high]"
            lines.append(f"- {g0:g}-{g1:g}s | {seg.action.replace('_', ' ')} ({face_en}){cad_en}{where_en}: {body_en}")
        lines.append("")
    return "\n".join(lines) + "\n"


def lint_plan(plan: dict[str, Any]) -> tuple[list[str], list[str]]:
    """Run tools/plan_lint.py (VN limits) on the plan before any VN call is spent on it. Empty lists if the tool is absent."""
    import importlib.util
    path = Path(__file__).resolve().parent.parent / "tools/plan_lint.py"
    if not path.exists():
        return [], []
    spec = importlib.util.spec_from_file_location("plan_lint", path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.lint(plan)


def pack_chunks(shots: tuple[Shot, ...], max_sec: float) -> list[tuple[Shot, ...]]:
    """Group consecutive shots into chunks no longer than max_sec (a video model often caps one generation at ~15 s).
    Cuts only fall on shot boundaries; a single shot longer than max_sec is kept whole (and reported)."""
    groups: list[list[Shot]] = []
    for sh in shots:
        if groups and (sh.offset + sh.rs.total) - groups[-1][0].offset <= max_sec + 1e-9:
            groups[-1].append(sh)
        else:
            groups.append([sh])
    return [tuple(g) for g in groups]


def write_chunks(lib: Library, group_list: list[tuple[Shot, ...]], out: Path, reference: Path | None, style: str = "flat") -> list[dict[str, Any]]:
    """chunks/chunk_NN.md (script, times rebased to the chunk) and, when the reference video exists, chunk_NN.mp4."""
    d = out / "chunks"
    d.mkdir(exist_ok=True)
    info = []
    for i, g in enumerate(group_list, 1):
        a, b = g[0].offset, g[-1].offset + g[-1].rs.total
        rebased = tuple(replace(s, offset=s.offset - a) for s in g)
        head = (f"# Part {i}/{len(group_list)} (whole film {a:g}–{b:g} s, this part {b - a:g} s, containing shots {g[0].index + 1}–{g[-1].index + 1})\n"
                "> When generating this part on its own: use the same-named `chunk_NN.mp4` as the reference video; repeat the \"Venue and route\" sentences in the prompt so the runway, the car's position and heading, "
                "and the relative position of the model and the car stay consistent with the other parts.\n\n")
        (d / f"chunk_{i:02d}.md").write_text(head + script_text(lib, rebased, style), encoding="utf-8")
        entry = {"index": i, "start": round(a, 3), "end": round(b, 3), "dur": round(b - a, 3),
                 "shots": [s.index + 1 for s in g], "script": f"chunks/chunk_{i:02d}.md"}
        if reference is not None:
            mp4 = d / f"chunk_{i:02d}.mp4"
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", f"{a:.3f}", "-t", f"{b - a:.3f}", "-i", str(reference),
                            "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(mp4)], check=True)
            entry["video"] = f"chunks/chunk_{i:02d}.mp4"
        info.append(entry)
    return info


SHORT_SHOT_SEC = 2.0     # video models rarely follow a reference shorter than this; flagged in the index, use the chunk instead


def shot_of_frame(shots: tuple[Shot, ...], k: int, fps: float) -> Shot:
    """The shot that owns reference frame k (the same rule render_video draws by)."""
    t = k / fps
    return next(s for s in reversed(shots) if s.offset <= t + 1e-9)


def shot_frame_ranges(shots: tuple[Shot, ...]) -> list[tuple[int, int]]:
    """Inclusive (first, last) reference-frame index of every shot. A shot that is not a whole number of frames long
    (16.5 frames) owns the frame that falls inside it, so cutting by time would take one frame too many or too few."""
    fps = shots[0].rs.fps
    total = round((shots[-1].offset + shots[-1].rs.total) * fps)
    first: dict[int, int] = {}
    last: dict[int, int] = {}
    for k in range(total):
        i = shot_of_frame(shots, k, fps).index
        first.setdefault(i, k)
        last[i] = k
    return [(first[sh.index], last[sh.index]) for sh in shots]


def _frame_png(src: Path, dst: Path, last: bool) -> None:
    """First frame, or the last one (the tail is decoded and each frame overwrites the png: no seek past the end)."""
    cmd = ["ffmpeg", "-loglevel", "error", "-y"] + (["-sseof", "-0.5", "-i", str(src), "-update", "1"] if last else ["-i", str(src), "-frames:v", "1"])
    subprocess.run(cmd + [str(dst)], check=True)


def write_shots(lib: Library, shots: tuple[Shot, ...], out: Path, reference: Path | None, style: str = "flat") -> list[dict[str, Any]]:
    """shots/shot_NN.md (script of this shot alone, times from 0) and, with the reference video, shot_NN.mp4 plus
    shot_NN_first.png / shot_NN_last.png (the first and last frame: start / end frame for a video model)."""
    d = out / "shots"
    d.mkdir(exist_ok=True)
    info = []
    ranges = shot_frame_ranges(shots)
    for sh, (fa, fb) in zip(shots, ranges):
        n = sh.index + 1
        solo = (replace(sh, offset=0.0),)
        head = (f"# Shot {n} (whole film {sh.offset:g}–{sh.offset + sh.rs.total:g} s, this shot {sh.rs.total:g} s)\n"
                "> To generate this shot alone: use the same-named `shot_NN.mp4` as the reference video, and `shot_NN_first.png` / `shot_NN_last.png` as the first / last frame images. "
                "Keep the \"Venue and route\" sentences in the prompt so the venue, obstacles and figure stay consistent across shots.\n\n")
        (d / f"shot_{n:02d}.md").write_text(head + script_text(lib, solo, style), encoding="utf-8")
        entry: dict[str, Any] = {"shot": n, "title": sh.title, "start": round(sh.offset, 3), "end": round(sh.offset + sh.rs.total, 3),
                                 "dur": round(sh.rs.total, 3), "short": sh.rs.total < SHORT_SHOT_SEC - 1e-9, "script": f"shots/shot_{n:02d}.md"}
        if reference is not None:
            mp4 = d / f"shot_{n:02d}.mp4"
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(reference),
                            "-vf", f"select=between(n\\,{fa}\\,{fb}),setpts=N/({sh.rs.fps}*TB)",
                            "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", str(mp4)], check=True)
            entry["frames"] = [fa, fb]
            _frame_png(mp4, d / f"shot_{n:02d}_first.png", False)
            _frame_png(mp4, d / f"shot_{n:02d}_last.png", True)
            entry.update(video=f"shots/shot_{n:02d}.mp4", first=f"shots/shot_{n:02d}_first.png", last=f"shots/shot_{n:02d}_last.png")
        info.append(entry)
    rows = ["| Shot | Time in film | Duration | Files |", "|---|---|---|---|"]
    for e in info:
        files = f"[{Path(e['script']).name}]({Path(e['script']).name})"
        if "video" in e:
            files += f", {Path(e['video']).name}, first / last frame png"
        rows.append(f"| {e['shot']}{': ' + e['title'] if e['title'] else ''} | {e['start']:g}–{e['end']:g} s | {e['dur']:g} s"
                    f"{' (short)' if e['short'] else ''} | {files} |")
    (d / "index.md").write_text("# Shot-by-shot export\n\n" + "\n".join(rows) + f"\n\n> Shots shorter than {SHORT_SHOT_SEC:g} s (marked \"short\") are hard for most video models to generate from a reference; use the whole chunk in `chunks/` instead, or merge neighbouring shots.\n",
                                encoding="utf-8")
    return info


def render_video(lib: Library, tok: dict, shots: tuple[Shot, ...], out: Path, joints: bool, size: int, keep: bool, cast: Cast | None = None) -> Path:
    render.require_video_tools()
    frames_dir = out / "_frames"
    shutil.rmtree(frames_dir, ignore_errors=True)
    frames_dir.mkdir(parents=True)
    fps = shots[0].rs.fps
    total = shots[-1].offset + shots[-1].rs.total
    svgs = []
    for k in range(round(total * fps)):
        t = k / fps
        shot = shot_of_frame(shots, k, fps)
        p = frames_dir / f"f{k:05d}.svg"
        shot_lib, shot_tok = cast.pair(shot.character or None) if cast else (lib, tok)
        p.write_text(frame_svg(shot_lib, shot_tok, shot.rs, t - shot.offset, joints), encoding="utf-8")
        svgs.append(p)
    png_dir = out / "_png"
    shutil.rmtree(png_dir, ignore_errors=True)
    render.rasterize_square(svgs, png_dir, size)
    mp4 = out / "reference.mp4"
    w, h = shots[0].rs.canvas
    render.encode_mp4(png_dir, "f%05d.png", fps, w / h, mp4)
    if not keep:
        shutil.rmtree(frames_dir, ignore_errors=True)
        shutil.rmtree(png_dir, ignore_errors=True)
    return mp4


def main(argv: list[str]) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("timeline")
    ap.add_argument("out")
    ap.add_argument("--video", action="store_true", help="render reference.mp4 locally (needs macOS qlmanage + ffmpeg; the VN route needs neither: see post_export.md)")
    ap.add_argument("--joints", action="store_true", help="draw white joint dots (clearer skeleton, more elements)")
    ap.add_argument("--character", default=None, help="who plays the timeline (a key of reusable/cast.json, e.g. woman_2); overrides the timeline's top-level `character`")
    ap.add_argument("--style", choices=STYLES, default=None,
                    help="skeleton = black background, white bones (pose reference); outline = white page, black ink outlines (cross-section illustration); tube = dark night page, plain grey tubes with dot eyes")
    ap.add_argument("--max-seg", type=float, default=15.0, help="longest single generation in seconds (chunks cut on shot boundaries)")
    ap.add_argument("--flip-fps", type=int, default=12)
    ap.add_argument("--size", type=int, default=1280, help="video width in px")
    ap.add_argument("--keep-frames", action="store_true")
    a = ap.parse_args(argv)
    if a.style is None:
        log.warning("no --style given: using flat. Ask the user first which style they want (flat / skeleton / outline / tube / greybox / pillar), see README.")
    tl = json.loads(Path(a.timeline).read_text(encoding="utf-8"))
    if a.character:
        tl = {**tl, "character": a.character}
    cast = Cast(a.style or "flat")
    lib, tok = cast.pair()
    shots = resolve_shots(tl, lib, cast)
    out = Path(a.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    plan = build_plan(lib, tok, shots, out, a.flip_fps, a.joints, cast)
    (out / "plan.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / "script.md").write_text(script_text(lib, shots, tok["render_style"]), encoding="utf-8")
    if tok["render_style"] == "pillar":
        log.warning("PILLAR STYLE: %s", LIMITS_EN)
        limited = pillar_limited_actions(shots)
        if limited:
            log.warning("PILLAR STYLE: these actions are told by their limbs and will not read as a pillar: %s", ", ".join(limited))
    (out / "poses").mkdir(exist_ok=True)
    first_who: dict[str, str] = {}
    for sh in shots:
        for sg in sh.rs.segs:
            first_who.setdefault(sg.action, sh.character)
    for name in sorted(first_who):                                       # stills: drawn by the first character that plays the action
        still_lib, still_tok = cast.pair(first_who[name] or None)
        for stem, svg in still_svgs(still_lib, still_tok, name, a.joints):
            (out / "poses" / f"{stem}.svg").write_text(svg, encoding="utf-8")
    for s in plan["segments"]:
        for w in s["warnings"]:
            log.warning("shot %d seg %02d %s: %s", s["shot"], s["index"], s["action"], w)
    log.info("%d shots, %.2f s, %d operations -> %s", len(shots), plan["total_sec"], len(plan["operations"]), out / "plan.json")
    errors, warns = lint_plan(plan)
    for w in warns:
        log.warning("VN plan: %s", w)
    for e in errors:
        log.error("VN plan: %s", e)
    mp4 = render_video(lib, tok, shots, out, a.joints, a.size, a.keep_frames, cast) if a.video else None
    if mp4:
        log.info("video -> %s", mp4)
    groups = pack_chunks(shots, a.max_seg)
    for g in groups:
        if len(g) == 1 and g[0].rs.total > a.max_seg + 1e-9:
            log.warning("shot %d is %.2f s, longer than --max-seg %.1f s: it cannot be split on a shot boundary", g[0].index + 1, g[0].rs.total, a.max_seg)
    if shots[0].rs.course:                                 # parkour: venue maps with this timeline's cameras drawn under the plan
        from .venue import load as load_venue, write_layout
        cams = [{"kind": "truck" if s.rs.pan else s.rs.camera, "lo": s.rs.cam_span[0], "hi": s.rs.cam_span[1], "title": s.title}
                for s in shots if s.rs.cam_span]
        write_layout(load_venue(lib.root / tl["venue"]), lib, tok, out / "layout", cams)
        log.info("venue maps -> %s", out / "layout")
    clips = [s for s in shots if s.rs.cc or s.rs.top]
    if clips:                                              # shots VN cannot draw from SVG become rendered clips, laid over the main track at their time
        if mp4 is None:
            log.warning("%d shot(s) with a perspective / overhead camera are render-only: run with --video so the plan can use their clips", len(clips))
        else:
            (out / "clips").mkdir(exist_ok=True)
            for s in clips:
                cp = out / "clips" / f"shot{s.index}.mp4"
                subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", f"{s.offset:.3f}", "-t", f"{s.rs.total:.3f}", "-i", str(mp4),
                                "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-an", str(cp)], check=True)
                plan["operations"].append({"tool": "add_overlay", "key": f"shot{s.index}_clip", "args": {
                    "path": str(cp), "atSec": round(s.offset, 3), "durationSec": round(s.rs.total, 3),
                    "frame": {"x": 0.0, "y": 0.0, "width": 1.0, "height": 1.0}}, "check_layer": "above everything of other shots (rendered clip)"})
            errors, warns = lint_plan(plan)
            for e in errors:
                log.error("VN plan: %s", e)
    plan["chunks"] = write_chunks(lib, groups, out, mp4, tok["render_style"])
    plan["shots_export"] = write_shots(lib, shots, out, mp4, tok["render_style"])
    plan["post_export"] = build_post_export(shots, groups)       # what VN MCP cuts after export: no ffmpeg needed
    (out / "post_export.md").write_text(render_md(plan["post_export"]), encoding="utf-8")
    if plan["post_export"]["needs_local_render"] and mp4 is None:
        log.warning("shot(s) %s need the local render (--video: macOS qlmanage + ffmpeg); the rest can be cut with VN MCP, see post_export.md",
                    plan["post_export"]["needs_local_render"])
    short = [e["shot"] for e in plan["shots_export"] if e["short"]]
    if short:
        log.info("shot(s) %s are shorter than %.0f s: marked in shots/index.md (use the chunk for those)", short, SHORT_SHOT_SEC)
    (out / "plan.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
    log.info("%d chunk(s) of at most %.0f s -> %s", len(groups), a.max_seg, out / "chunks")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
