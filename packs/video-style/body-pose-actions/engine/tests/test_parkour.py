"""Parkour scenario: venue data, obstacles, elevation, hands on the obstacle, rolls, camera tilt, script numbers.
Run:  python3 -m pytest -q engine/tests"""
from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

from engine.build import script_text
from engine.check import allowed_depth
from engine.library import Library, progress, sample
from engine.reach import grab_miss, grab_weight
from engine.rig import BODY_H, FIELDS, lift_px, load_tokens, place
from engine.scene import cam_dy, frame_svg
from engine.timeline import frame_at, resolve_shots
from engine.venue import elevation_svg, load, obstacles, on_route, plan_svg, table_md

PACK = Path(__file__).resolve().parents[2]
LIB = Library()
VENUE = load(PACK / "scenarios/parkour/venue.json")
SAMPLE = json.loads((PACK / "scenarios/parkour/10s/timeline.json").read_text(encoding="utf-8"))
SHOTS = resolve_shots(SAMPLE, LIB)
SEGS = [(sh, seg) for sh in SHOTS for seg in sh.rs.segs]
FPS = 30
CHECK_FPS = 120


def test_venue_ids_are_unique_and_the_route_obstacles_are_the_lane_facilities() -> None:
    ids = [f["id"] for f in VENUE["facilities"]]
    assert len(ids) == len(set(ids))
    assert [o["id"] for o in obstacles(VENUE)] == [f["id"] for f in on_route(VENUE)] == ["B1", "P1", "P2"]
    assert all(o["h"] > 0 for o in obstacles(VENUE))


def test_stations_lie_on_the_route() -> None:
    r = VENUE["route"]
    assert all(r["start_x"] <= s["x"] <= r["end_x"] for s in VENUE["stations"])


def test_sample_has_no_warnings() -> None:
    assert [w for _, seg in SEGS for w in seg.warnings] == []


def test_floor_height_chains_between_segments() -> None:
    """A climb ends on top of its wall, a drop starts at the top of its deck and ends on the ground; every other segment keeps the floor."""
    segs = [seg for _, seg in SEGS]
    for a, b in zip(segs, segs[1:]):
        end = a.rise if LIB.action(a.action).elev_after == "top" else a.elev
        start = b.rise if LIB.action(b.action).floor == "ground" else b.elev
        assert end == pytest.approx(start, abs=1e-6), (a.action, b.action)


def _plateau(seg):
    u0, u1 = seg.grab["u"]
    r = seg.grab["ramp"]
    return [u0 + r + (u1 - u0 - 2 * r) * k / 8 for k in range(9)]


@pytest.mark.parametrize("action", ["speed_vault", "climb_up"])
def test_hands_stay_on_the_obstacle_while_planted(action: str) -> None:
    sh, seg = next((sh, s) for sh, s in SEGS if s.action == action)
    assert seg.grab
    for u in _plateau(seg):
        pl, x, _, sc, _ = frame_at(LIB, sh.rs, seg.start + u * seg.dur)
        assert grab_miss(pl, seg.grab, x, sc, seg.sign, seg.elev) < 2.0, (action, u)


def test_grab_weight_is_a_plateau_with_ramps() -> None:
    g = {"u": [0.4, 0.6], "ramp": 0.1}
    assert grab_weight(g, 0.0) == 0 and grab_weight(g, 1.0) == 0
    assert grab_weight(g, 0.5) == pytest.approx(1.0)
    assert 0 < grab_weight(g, 0.35) < 1


def test_feet_and_knees_do_not_go_through_an_obstacle() -> None:
    """Every frame at 120 fps (a leg crosses a wall corner in ~40 ms: 30 fps missed a 36 px dip in the climb), ankles, toes and knees stay out of the
    obstacle blocks: at most 24 px of contact (a shoe is 26 px thick), more for the vault's lateral leg swing (`allowed_depth`).
    This test found a climb with feet 179 px inside the wall."""
    deep: list[tuple[object, ...]] = []
    for sh, seg in SEGS:
        rs = sh.rs
        allow = allowed_depth(seg.action)
        for k in range(int(seg.dur * CHECK_FPS)):
            t = seg.start + (k + 0.5) / CHECK_FPS
            pl, x, _, sc, _ = frame_at(LIB, rs, t)
            for lg in pl.legs:
                for px_, py_ in (p for p in lg[1:4]):
                    wx, hy = x + seg.sign * px_ * sc, (-py_) * sc + seg.elev * BODY_H * sc
                    for b in rs.boxes:
                        top = b.h * BODY_H * sc
                        if b.type == "deck" and hy < top - 0.12 * BODY_H * sc:
                            continue                                  # the space under a deck is open
                        if b.x < wx < b.x + b.w and 0 < hy < top:
                            depth = min(wx - b.x, b.x + b.w - wx, hy, top - hy) / sc
                            if depth > allow:
                                deep.append((seg.action, round(t, 2), b.id, round(depth)))
    assert deep == []


def test_climb_clears_the_wall_corner_at_every_height_in_its_range() -> None:
    """The climb used to drive a knee 31 px and a toe 36 px through the wall corner for a few frames (hips too low to swing the leg over, trailing
    leg dangling): measured at 240 fps over the whole range the action claims."""
    import engine.check as chk
    sw = _sweep()
    venue = json.loads(sw.VENUE.read_text(encoding="utf-8"))
    lo, hi = LIB.action("climb_up").rise_range or (0.0, 0.0)
    old, chk.FPS = chk.FPS, 240
    try:
        for h in (lo, (lo + hi) / 2, hi):
            r = sw.run_case(LIB, venue, "climb_up", round(h, 2))
            assert r["depth_px"] <= 8.0 and r["grab_miss_px"] <= 2.0, r
    finally:
        chk.FPS = old


def test_drop_ends_on_the_floor_and_roll_never_spins_the_long_way() -> None:
    drop = LIB.action("drop")
    for k in range(0, 9):                                          # from the landing key to the end: no lift left from the deck height
        v = dict(zip(FIELDS, sample(drop, 0.62 + 0.38 * k / 8)))
        assert lift_px(v, 1.25) <= 1.0
    roll = LIB.action("roll")
    prev = sample(roll, 0.0)
    for k in range(1, 61):
        cur = sample(roll, k / 60)
        for f, a, b in zip(FIELDS, prev, cur):
            if f in ("torso", "head") or f.startswith(("arm_", "leg_")):
                assert abs(b - a) < 25.0, (f, k)                 # at most 25 degrees per 1/60 of the roll
        prev = cur


def test_roll_keeps_the_body_above_the_floor() -> None:
    roll = LIB.action("roll")
    for _, pose in roll.keys:
        pl = place(pose, "side", LIB.body, 0.0, 0.0)
        pts = [pl.hip, pl.neck_base, pl.head] + [p for a in pl.arms for p in a] + [p for lg in pl.legs for p in lg[:4]]
        assert max(p[1] for p in pts) <= 1.0                       # nothing drawn below the floor line


def test_hip_height_helper_matches_the_authored_height() -> None:
    pose = LIB.pose("pk_sv_over", "side")
    spec = LIB.pose_specs["side"]["pk_sv_over"]
    for rise in (0.4, 0.55, 0.9):
        pl = place(pose, "side", LIB.body, 0.0, 0.0, rise=rise)
        assert -place(pose, "side", LIB.body, 0.0, 0.0, rise=rise).hip[1] == pytest.approx((spec["hip_h"] + spec["hip_r"] * rise) * BODY_H, abs=1e-6)


def test_progress_profile_is_monotone_and_hits_the_ends() -> None:
    prof = LIB.action("climb_up").x_prof
    vals = [progress(prof, k / 200) for k in range(201)]
    assert vals[0] == 0 and vals[-1] == pytest.approx(1.0)
    assert all(b >= a - 1e-9 for a, b in zip(vals, vals[1:]))
    assert progress(None, 0.3) == 0.3


def test_vertical_camera_follow_only_when_asked() -> None:
    climb = next(sh for sh, s in SEGS if s.action == "climb_up")           # static: no tilt
    leap_shot = next(sh for sh, s in SEGS if s.action == "leap")           # follow_y = 1
    assert cam_dy(LIB, climb.rs, 1.0) == 0.0
    assert cam_dy(LIB, leap_shot.rs, 0.3) > 100.0                           # on top of a 2.2 m block the world has moved down


def test_script_gives_real_sizes_and_no_runway_words() -> None:
    text = script_text(LIB, SHOTS)
    assert "0.96 m" in text and "2.19 m" in text and "Parkour box" in text and "top 0.96 m high" in text
    assert "runway" not in text.lower()
    assert text.count("[at ") >= len(SEGS) // 2


def test_maps_have_no_text_and_list_every_facility() -> None:
    tok = load_tokens()
    assert "<text" not in plan_svg(VENUE) and "<text" not in elevation_svg(VENUE, LIB, tok)
    table = table_md(VENUE)
    assert all(f["id"] in table for f in VENUE["facilities"])


def test_obstacles_draw_in_flat_and_skeleton_styles() -> None:
    for style in ("flat", "skeleton"):
        tok = load_tokens(style=style)
        svg = frame_svg(LIB, tok, SHOTS[2].rs, 0.5)
        assert svg.count("<rect") >= 2 and "gradient" not in svg


def test_roll_poses_match_their_generator() -> None:
    """The roll's key poses are computed (tools/gen_roll.py), not hand-tuned: editing one by hand would break the rotation."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("gen_roll", PACK / "tools/gen_roll.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    poses = json.loads((PACK / "scenarios/parkour/poses.json").read_text(encoding="utf-8"))["side"]
    for name, phi in mod.STEPS:
        assert poses[name] == json.loads(json.dumps(mod.rotated(phi))), name


# ---- multi-camera sample: several cameras on one line ---------------------------------------------------------------

COVER = json.loads((PACK / "scenarios/parkour/multi-camera/timeline.json").read_text(encoding="utf-8"))
CSHOTS = resolve_shots(COVER, LIB)
CSEGS = [(sh, seg) for sh in CSHOTS for seg in sh.rs.segs]


def test_multi_camera_sample_has_no_warnings_and_every_camera_kind() -> None:
    assert [w for _, seg in CSEGS for w in seg.warnings] == []
    kinds = {("top" if sh.rs.top else "rear/front" if sh.rs.cc else "focus" if sh.rs.focus else "side") for sh in CSHOTS}
    assert kinds == {"top", "rear/front", "focus", "side"}
    assert {sh.rs.cc["look"] for sh in CSHOTS if sh.rs.cc} == {"rear", "front"}


def test_cutting_on_the_action_is_seamless() -> None:
    """Pieces of one action shown by different cameras: parts follow each other, the positions chain, the pose at a cut is the same pose."""
    from engine.timeline import _seg_pose
    flat = [seg for _, seg in CSEGS]
    for a, b in zip(flat, flat[1:]):
        if a.action == b.action and a.u1 < 1.0:
            assert b.u0 == pytest.approx(a.u1)
            assert b.w0 == pytest.approx(a.w1, abs=1e-6)
            pa, pb = _seg_pose(LIB, a, a.dur), _seg_pose(LIB, b, 0.0)
            assert max(abs(x - y) for x, y in zip(pa, pb)) < 1e-6
    for name in ("speed_vault", "climb_up", "leap", "drop", "roll"):
        parts = [s for s in flat if s.action == name]
        assert sum(s.u1 - s.u0 for s in parts) == pytest.approx(1.0)
        assert sum(s.dur for s in parts) == pytest.approx(LIB.action(name).default_sec, abs=1e-6)


def test_part_must_continue_the_same_action() -> None:
    bad = {**COVER, "shots": [{"camera": "follow", "scale": 0.9, "segments": [{"action": "speed_vault", "obstacle": "B1", "wx1": 4.0, "part": [0.5, 1.0]}]}]}
    with pytest.raises(ValueError, match="part starts"):
        resolve_shots(bad, LIB)


def test_close_ups_keep_the_framed_part_near_its_place_in_the_frame() -> None:
    """`focus` puts the hands / feet / chest at about the requested height of the frame (smoothed, so allow a tenth of the frame)."""
    for sh in CSHOTS:
        rs = sh.rs
        if not rs.focus or rs.focus[0] not in ("hands", "feet", "chest"):
            continue
        H = rs.canvas[1]
        for k in range(1, 5):
            t = rs.total * k / 5
            pl, x, gy, sc, seg = frame_at(LIB, rs, t)
            pts = {"hands": [a[2] for a in pl.arms], "feet": [lg[2] for lg in pl.legs],
                   "chest": [((pl.hip[0] + pl.neck_base[0]) / 2, (pl.hip[1] + pl.neck_base[1]) / 2)]}[rs.focus[0]]
            y = gy + cam_dy(LIB, rs, t) + sum(p[1] for p in pts) / len(pts) * sc
            assert abs(y - H * rs.focus[1]) < 0.12 * H, (sh.title, rs.focus, t, y / H)


def test_rear_and_front_cameras_keep_the_runner_the_same_size_and_height() -> None:
    for sh in CSHOTS:
        if not sh.rs.cc:
            continue
        rs, cc = sh.rs, sh.rs.cc
        scales = {round(frame_at(LIB, rs, sh.rs.total * k / 4)[3], 6) for k in range(4)}
        assert scales == {round(cc["focal"] / cc["dist"], 6)}
        gy = frame_at(LIB, rs, 0.01)[2]
        seg0 = rs.segs[0]
        assert rs.persp is not None
        expect = rs.persp["horizon"] + (cc["cam_h"] + (seg0.elev if cc["on_floor"] else 0.0) - seg0.elev) * BODY_H * (cc["focal"] / cc["dist"])
        assert gy == pytest.approx(expect)


def _rear(cam_h: float):
    spec = {**COVER, "shots": [{"view": "rear", "cam_h": cam_h, "horizon": 0.4,
                                "segments": [{"action": "stand", "dur": 0.01, "facing": "right", "wx0": 4.4}, {"action": "run", "dur": 0.7}]}]}
    return resolve_shots(spec, LIB)[0]


def test_a_low_camera_does_not_see_the_top_of_a_platform_but_a_high_one_does() -> None:
    from engine.scene import persp_course
    tok = load_tokens()
    top_col = tok["colors"]["box_top"]
    assert top_col not in persp_course(_rear(0.3).rs, tok, 0.3)      # lower than every facility (0.4 m and up): only faces
    assert top_col in persp_course(_rear(1.9).rs, tok, 0.3)          # 3.3 m up: it looks onto the tops of the blocks


def test_rear_camera_refuses_actions_it_has_no_back_view_for() -> None:
    bad = {**COVER, "shots": [{"view": "rear", "segments": [{"action": "speed_vault", "obstacle": "B1", "wx1": 4.0}]}]}
    with pytest.raises(ValueError, match="no rear view"):
        resolve_shots(bad, LIB)


def test_overhead_shadow_grows_with_height() -> None:
    import re
    from engine.scene import top_frame
    tok = load_tokens()

    def offset(on: str | None, wx: float) -> float:
        seg = {"action": "stand", "dur": 0.4, "facing": "right", "wx0": wx}
        if on:
            seg["on"] = on
        sh = resolve_shots({**COVER, "shots": [{"view": "top", "camera": "follow", "follow_x": 0.4, "scale": 0.55, "segments": [seg]}]}, LIB)[0]
        svg = top_frame(LIB, sh.rs, tok, 0.1)
        shadow = re.findall(r'<ellipse cx="([\d.\-]+)" cy="[\d.\-]+" rx="[\d.]+" ry="[\d.]+" fill="#111A33"', svg)[0]
        body = re.findall(r'<circle cx="([\d.\-]+)" cy="[\d.\-]+" r="[\d.]+" fill="#6B4226"', svg)[0]
        return float(shadow) - float(body)

    b = BODY_H * 0.55
    assert offset("P1", 6.8) - offset(None, 4.4) == pytest.approx(1.25 * 0.13 * b, rel=0.05)      # on a 2.2 m block: the shadow slides away


def test_render_only_shots_become_clips_in_the_plan() -> None:
    """Needs a plan written with the local render (`engine.build ... --video`); the pack ships none, so it skips on a clean checkout."""
    path = PACK / "scenarios/parkour/multi-camera/out/plan.json"
    if not path.is_file():
        pytest.skip("no local render of the multi-camera sample (run engine.build with --video, which needs macOS qlmanage and ffmpeg)")
    plan = json.loads(path.read_text(encoding="utf-8"))
    clips = [o for o in plan["operations"] if o["tool"] == "add_overlay"]
    render_only = [sh.index for sh in CSHOTS if sh.rs.cc or sh.rs.top]
    assert [o["key"] for o in clips] == [f"shot{i}_clip" for i in render_only]
    assert all(Path(o["args"]["path"]).is_file() for o in clips)


def test_skeleton_style_has_no_flat_colours_in_any_camera() -> None:
    """The skeleton reference exists so the model cannot copy colours: overhead, rear, head-on and side frames must use the grey palette only."""
    tok, flat = load_tokens(style="skeleton"), load_tokens()
    banned = {v.upper() for k, v in flat["colors"].items() if k in ("top", "pants", "pants_far", "skin", "hair", "plan_pad", "plan_low", "plan_mid",
                                                                  "plan_high", "box_low", "box_mid", "box_high", "background")}
    from engine.scene import top_frame
    for sh in CSHOTS:
        t = min(0.3, sh.rs.total / 2)
        svg = top_frame(LIB, sh.rs, tok, t) if sh.rs.top else frame_svg(LIB, tok, sh.rs, t)
        used = {c.upper() for c in __import__("re").findall(r'#[0-9A-Fa-f]{6}', svg)}
        assert not used & banned, (sh.title, used & banned)


# ---- obstacle heights: what each action was checked for (tools/sweep_heights.py) ---------------------------------

def _sweep():
    import importlib.util
    spec = importlib.util.spec_from_file_location("sweep_heights", PACK / "tools/sweep_heights.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.mark.parametrize("action", ["speed_vault", "climb_up", "drop"])
def test_action_height_range_matches_the_sweep(action: str) -> None:
    """The range stored in actions.json (`rise_range`) must be what the sweep finds: the edges pass, one step outside fails."""
    sw = _sweep()
    lo, hi = LIB.action(action).rise_range or (None, None)
    assert lo is not None, f"{action} has no rise_range: run `python3 tools/sweep_heights.py --write`"
    venue = json.loads(sw.VENUE.read_text(encoding="utf-8"))
    heights = sw.CASES[action][2]
    step = round(heights[1] - heights[0], 2)
    assert sw.run_case(LIB, venue, action, lo)["ok"] and sw.run_case(LIB, venue, action, hi)["ok"]
    if round(lo - step, 2) in heights:
        assert not sw.run_case(LIB, venue, action, round(lo - step, 2))["ok"]
    if round(hi + step, 2) in heights:
        assert not sw.run_case(LIB, venue, action, round(hi + step, 2))["ok"]


def test_an_obstacle_outside_the_checked_range_is_warned_about(tmp_path: Path) -> None:
    v = json.loads((PACK / "scenarios/parkour/venue.json").read_text(encoding="utf-8"))
    next(f for f in v["facilities"] if f["id"] == "B1")["h"] = 0.3
    (tmp_path / "v.json").write_text(json.dumps(v), encoding="utf-8")
    tl = {"venue": str(tmp_path / "v.json"), "shots": [{"camera": "follow", "scale": 0.9, "segments": [
        {"action": "speed_vault", "obstacle": "B1", "wx0": 2.325, "wx1": 4.0, "facing": "right"}]}]}
    warns = resolve_shots(tl, LIB)[0].rs.segs[0].warnings
    assert any("outside the" in w and "this action was checked for" in w for w in warns)


def test_a_drop_lasts_as_long_as_gravity_says() -> None:
    """Default duration follows sqrt(height): a drop from 4x the height takes twice as long (the action's own keys are timed for 1.25 body heights)."""
    def dur(h: float) -> float:
        v = json.loads((PACK / "scenarios/parkour/venue.json").read_text(encoding="utf-8"))
        next(f for f in v["facilities"] if f["id"] == "P2")["h"] = h
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "v.json").write_text(json.dumps(v), encoding="utf-8")
            tl = {"venue": str(Path(tmp) / "v.json"), "shots": [{"camera": "follow", "scale": 0.9, "segments": [
                {"action": "drop", "obstacle": "P2", "wx0": 10.8, "wx1": 12.26, "facing": "right"}]}]}
            return resolve_shots(tl, LIB)[0].rs.segs[0].dur
    assert dur(1.25) == pytest.approx(LIB.action("drop").default_sec)
    assert dur(0.5) / dur(1.25) == pytest.approx((0.5 / 1.25) ** 0.5, rel=1e-6)
    assert dur(1.6) / dur(0.4) == pytest.approx(2.0, rel=1e-6)


# ---- take-off positions are computed, not written ----------------------------------------------------------------

def _tl(segs: list[dict], start_x: float = 0.9, venue: str = "scenarios/parkour/venue.json") -> dict:
    return {"venue": venue, "start_x": start_x, "shots": [{"camera": "follow", "scale": 0.9, "segments": segs}]}


def _obs() -> dict:
    return {o["id"]: o for o in obstacles(VENUE)}


def test_a_move_starts_and_ends_where_its_action_says() -> None:
    o = _obs()
    cases = {
        "speed_vault": ({"obstacle": "B1"}, 0.0, (o["B1"]["x"] - 0.675, o["B1"]["x"] + o["B1"]["w"] + 0.55)),
        "climb_up": ({"obstacle": "P1"}, 0.0, (o["P1"]["x"] - 0.575, o["P1"]["x"] + 0.1)),
        "drop": ({"obstacle": "P2", "on": "P2"}, 0.0, (o["P2"]["x"] + o["P2"]["w"] - 0.1, o["P2"]["x"] + o["P2"]["w"] + 1.36)),
    }
    for action, (extra, _, (w0, w1)) in cases.items():
        seg = resolve_shots(_tl([{"action": action, "facing": "right", **extra}], start_x=w0), LIB)[0].rs.segs[0]
        assert (seg.w0, seg.w1) == (pytest.approx(w0), pytest.approx(w1))
        assert seg.warnings == ()


def test_a_leap_takes_off_from_the_edge_it_stands_on_and_lands_past_the_far_platforms_front() -> None:
    o = _obs()
    segs: list[dict] = [{"action": "stand", "dur": 0.01, "facing": "right", "on": "P1"}, {"action": "leap", "obstacle": "P2"}]
    seg = resolve_shots(_tl(segs, start_x=o["P1"]["x"] + o["P1"]["w"] - 0.075), LIB)[0].rs.segs[1]
    assert seg.w0 == pytest.approx(o["P1"]["x"] + o["P1"]["w"] - 0.075)
    assert seg.w1 == pytest.approx(o["P2"]["x"] + 0.875)
    assert seg.warnings == ()
    with pytest.raises(ValueError, match="not on a platform"):
        resolve_shots(_tl([{"action": "leap", "obstacle": "P2", "facing": "right"}], start_x=1.0), LIB)


def test_what_the_user_writes_wins_over_the_computed_position() -> None:
    seg = resolve_shots(_tl([{"action": "speed_vault", "obstacle": "B1", "wx0": 2.4, "wx1": 4.1, "facing": "right"}], start_x=2.4), LIB)[0].rs.segs[0]
    assert (seg.w0, seg.w1) == (pytest.approx(2.4), pytest.approx(4.1))


def test_a_run_to_next_ends_exactly_at_the_takeoff_of_the_following_move() -> None:
    """Across every `to: next` run of both samples (also when the move is in the next shot): the run ends where the move starts, no warnings."""
    for shots in (SHOTS, CSHOTS):
        flat = [s for sh in shots for s in sh.rs.segs]
        runs = [(a, b) for a, b in zip(flat, flat[1:]) if a.action.startswith("run") and b.action in ("speed_vault", "climb_up", "leap", "drop")]
        assert len(runs) >= 4
        for a, b in runs:
            assert a.w1 == pytest.approx(b.w0, abs=1e-6)
            assert a.warnings == () and b.warnings == ()


def test_a_run_lasts_as_many_cycles_as_the_distance_needs() -> None:
    seg = resolve_shots(_tl([{"action": "run", "to": "next"}, {"action": "speed_vault", "obstacle": "B1"}], start_x=2.325 - 2 * 1.4252), LIB)[0].rs.segs[0]
    assert seg.cycles == 2 and seg.dur == pytest.approx(1.4)


def test_the_runner_not_at_the_takeoff_is_told_so() -> None:
    warns = resolve_shots(_tl([{"action": "speed_vault", "obstacle": "B1", "facing": "right"}], start_x=1.0), LIB)[0].rs.segs[0].warnings
    assert any("would jump" in w and "to" in w and "next" in w for w in warns)


def test_a_run_that_cannot_fit_whole_strides_suggests_where_to_start() -> None:
    segs = [{"action": "run", "to": "next", "facing": "right"}, {"action": "speed_vault", "obstacle": "B1"}]
    warns = resolve_shots(_tl(segs, start_x=2.325 - 1.0), LIB)[0].rs.segs[0].warnings                       # 1.0 body heights = 70 % of one stride
    assert any("start the run" in w and "%" in w for w in warns)


def test_to_is_only_for_runs_and_needs_something_after_it() -> None:
    with pytest.raises(ValueError, match="goes with a run"):
        resolve_shots(_tl([{"action": "speed_vault", "obstacle": "B1", "to": "next", "wx0": 2.325, "facing": "right"}], start_x=2.325), LIB)
    with pytest.raises(ValueError, match="needs a segment after"):
        resolve_shots(_tl([{"action": "run", "to": "next", "facing": "right"}]), LIB)


def test_the_samples_write_no_coordinates() -> None:
    for tl in (SAMPLE, COVER):
        text = json.dumps(tl)
        assert '"wx0"' not in text and '"wx1"' not in text


# ---- rear / head-on cameras: what stands between the lens and the runner is not drawn ----------------------------

AFTER_VAULT = {"cam_h": 0.5, "horizon": 0.42, "view": "rear", "segments": [{"action": "run", "wx0": 4.0, "wx1": 5.4}]}


def _after_vault():
    """A rear camera at the moment the runner has just left the vaulted box B1 (x = 4.0 body heights, the box ends at 3.43)."""
    return resolve_shots({**COVER, "shots": [AFTER_VAULT]}, LIB)[0].rs


def test_a_box_the_runner_just_passed_is_not_drawn_between_the_rear_camera_and_him() -> None:
    """The user saw a dark block 'in front of' the runner that the map does not have: the vaulted box B1, nearer to the rear camera than the runner,
    was painted behind him and so read as a block ahead. It is cut away now (the camera sees through it)."""
    import engine.scene as sc
    rs = _after_vault()
    assert "B1" in sc.cut_away(rs, 0.0)
    tok = load_tokens()
    fill = f'fill="{tok["colors"]["box_low"]}"'
    shown = sc.persp_course(rs, tok, 0.0).count(fill)
    orig = sc.cut_away
    sc.cut_away = lambda *_a, **_k: []                              # type: ignore[assignment]
    try:
        all_drawn = sc.persp_course(rs, tok, 0.0).count(fill)
    finally:
        sc.cut_away = orig                                          # type: ignore[assignment]
    assert all_drawn > shown


def test_only_facilities_in_the_lane_and_nearer_than_the_runner_are_cut_away() -> None:
    from engine.scene import cut_away
    rs = _after_vault()
    lane = rs.cc["lane"]
    by_id = {f["id"]: f for f in rs.course["facilities"]}
    for t in (0.0, 0.2, 0.4, 0.6):
        for fid in cut_away(rs, t):
            f = by_id[fid]
            y0, y1 = (f["y"] - f["r"], f["y"] + f["r"]) if f["type"] == "cylinder" else (f["y"], f["y"] + f["d"])
            assert y0 < lane + 0.55 and y1 > lane - 0.55, fid      # in the lane: what stands beside it stays
    assert "P1" not in cut_away(rs, 0.0)                            # ahead of the runner: drawn


def test_the_platform_the_runner_stands_on_is_never_cut_away() -> None:
    from engine.scene import cut_away
    shots = [sh for sh in CSHOTS if sh.rs.cc and sh.rs.cc["look"] == "rear" and sh.rs.cc["on_floor"]]
    assert shots, "the multi-camera sample has a rear shot on a platform"
    for sh in shots:
        for t in (0.05, sh.rs.total / 2, sh.rs.total - 0.05):
            assert "P1" not in cut_away(sh.rs, t)


def test_the_camera_text_says_which_facility_is_left_out() -> None:
    from engine.build import course_camera_text
    low = next(sh for sh in CSHOTS if sh.rs.cc and sh.rs.cc["look"] == "rear" and not sh.rs.cc["on_floor"])
    text = course_camera_text(low.rs)
    assert "B1" in text and "sees through it" in text


# ---- the ground must not look like the facilities ----------------------------------------------------------------

def _lum(hex_: str) -> float:
    r, g, b = (int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


@pytest.mark.parametrize("style,gap", [("flat", 0.2), ("skeleton", 0.08)])
def test_course_floor_is_clearly_different_from_every_facility_colour(style: str, gap: float) -> None:
    """The user found the ground (a dark blue) too close to the boxes (lighter blues): flat now has a light concrete ground, skeleton a floor
    a step darker than its boxes."""
    c = load_tokens(style=style)["colors"]
    for k in ("box_low", "box_mid", "box_high"):
        assert abs(_lum(c["course_floor"]) - _lum(c[k])) >= gap, (style, k)


def test_plan_facilities_stand_out_from_the_concrete_pad() -> None:
    c = load_tokens()["colors"]
    for k in ("plan_low", "plan_mid", "plan_high", "plan_route"):
        assert abs(_lum(c["plan_pad"]) - _lum(c[k])) >= 0.2, k
    assert _lum(c["plan_shadow"]) < _lum(c["plan_pad"])           # a shadow is darker than the ground it falls on


def test_side_view_shows_a_floor_band_in_flat_and_skeleton_only() -> None:
    from engine.scene import course_ground
    shot = next(sh for sh in CSHOTS if not sh.rs.cc and not sh.rs.top and not sh.rs.focus and sh.rs.course)
    for style, want in (("flat", True), ("skeleton", True), ("outline", False), ("tube", False)):
        tok = load_tokens(style=style)
        floor_c, _ = course_ground(tok)
        svg = frame_svg(LIB, tok, shot.rs, 0.2)
        band = f'<rect x="0" y="{shot.rs.ground:g}" width="' in svg and f'fill="{floor_c}"/>' in svg
        assert band == want, style


def test_other_styles_keep_their_old_ground_colours() -> None:
    """The ground change is the flat style's: outline and tube still draw the colours they had."""
    for style in ("outline", "tube"):
        c = load_tokens(style=style)["colors"]
        assert c["course_line"] == c["ground"], style


# ---- running seen from behind / head-on: the arms pump near the body, they do not wave --------------------------

@pytest.mark.parametrize("name,view", [("run_front", "front"), ("run_back", "back")])
def test_run_arms_stay_near_the_body_in_a_rear_or_head_on_view(name: str, view: str) -> None:
    """The arms of a rear or head-on run must look like the reference footage (elbows bent and a little out, the forearm foreshortened, the fists at
    belly-to-chest height). Two failures the user reported: (1) the forearm swung out sideways to 142 px (a wave); (2) the fists folded up to the
    shoulders / neck, a hands-at-the-face signal for a video model. So: the hand stays within 70 px of the hip line and at least 35 px below the shoulders."""
    act = LIB.action(name)
    for k in range(101):
        pl = place(sample(act, k / 100), view, LIB.body, 0.0, 0.0)
        for arm in pl.arms:
            hx, hy = arm[2]
            assert abs(hx - pl.hip[0]) <= 70.0, (name, k)
            assert hy >= pl.neck_base[1] + 35.0, (name, k)      # y grows downward: the hand is well below the shoulders
