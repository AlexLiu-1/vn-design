"""Fast checks for the pose engine (no rendering needed). Run:  python3 -m pytest -q engine/tests"""
from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

import pytest

from engine.build import flipbook, still_svgs
from engine.library import Library, sample
from engine.rig import FIELDS, figure_svg, car_front_svg, car_svg, ground_svg, lift_px, load_tokens, mirror_pose, place
from engine.slide import fit
from engine.build import pack_chunks
from engine.reach import solve_arm, target_point
from engine.timeline import cam_x_at, frame_at, resolve, resolve_shots

PACK = Path(__file__).resolve().parents[2]
LIB = Library()
TOK = load_tokens()


def lowest(pl) -> float:
    return max(max(lg[2][1], lg[3][1]) for lg in pl.legs)


@pytest.mark.parametrize("name", LIB.names)
def test_every_key_pose_stands_on_the_ground(name: str) -> None:
    act = LIB.action(name)
    for _, pose in act.keys:
        pl = place(pose, act.view, LIB.body, 0.0, 0.0, rise=act.ref_rise)
        lift = lift_px(dict(zip(FIELDS, pose)), act.ref_rise)
        clear = 13.0 if act.view == "side" else 17.0
        if dict(zip(FIELDS, pose))["air"] < 0:       # roll poses are lifted until the back, not the feet, rests on the floor
            return
        assert abs(lowest(pl) + clear + lift) < 1e-6   # the lowest foot point sits `lift` px above y=0 (floor)


def test_mirror_is_an_involution() -> None:
    p = LIB.action("walk").keys[1][1]
    assert mirror_pose(mirror_pose(p)) == p


@pytest.mark.parametrize("name", ["walk", "catwalk", "run", "wave", "jumping_jack"])
def test_loops_are_periodic(name: str) -> None:
    act = LIB.action(name)
    a, b = sample(act, 0.0), sample(act, 1.0)
    assert all(abs(x - y) < 1e-6 for x, y in zip(a, b))


@pytest.mark.parametrize("name,limit", [("walk", 12.0), ("run", 12.0), ("catwalk", 15.0)])
def test_planted_feet_barely_slide(name: str, limit: float) -> None:
    r = fit(LIB, LIB.action(name))
    assert r.stride > 300
    assert r.max_drift < limit, f"{name}: feet drift {r.max_drift:.1f} px while planted"


def test_car_and_runway_are_minimal() -> None:
    svg = car_svg(TOK)
    assert len(re.findall(r"<(?:path|circle)\b", svg)) == 6 and len(svg) < 900
    assert "<rect" in ground_svg(1920, 900, TOK, "runway") and "<rect" not in ground_svg(1920, 900, TOK)
    assert 'scale(-1 1)' in car_svg(TOK, -1.0)


def test_runway_5s_sample_has_no_warnings() -> None:
    tl = json.loads((PACK / "scenarios/autoshow/5s/timeline.json").read_text(encoding="utf-8"))
    rs = resolve(tl, LIB)
    assert [w for s in rs.segs for w in s.warnings] == [] and abs(rs.total - 5.0) < 1e-6 and len(rs.cars) == 1


def test_pose_svg_is_minimal_and_flat() -> None:
    for name in LIB.names:
        for stem, svg in still_svgs(LIB, TOK, name, False):
            elements = len(re.findall(r"<(?:path|circle|rect|g)\b", svg))
            assert elements <= 22, f"{stem}: {elements} elements"
            assert len(svg.encode()) < 2500, f"{stem}: {len(svg)} bytes"
            assert not re.search(r"<(text|linearGradient|radialGradient|filter|image)", svg)
            colours = set(re.findall(r'#[0-9A-Fa-f]{6}', svg))
            assert colours <= {v.upper() for v in TOK["colors"].values()} | set(TOK["colors"].values())


def test_demo_timeline_has_no_warnings() -> None:
    tl = json.loads((PACK / "example/timeline-demo.json").read_text(encoding="utf-8"))
    rs = resolve(tl, LIB)
    warns = [w for s in rs.segs for w in s.warnings]
    assert warns == [], warns                              # the turn goes through the front: no instant flip


def test_flipbook_has_one_group_per_distinct_pose() -> None:
    tl = json.loads((PACK / "example/timeline-demo.json").read_text(encoding="utf-8"))
    rs = resolve(tl, LIB)
    hold = next(s for s in rs.segs if s.action == "sit")
    svg, _, n = flipbook(LIB, TOK, rs, hold, 12, False)
    assert n == 1 and "<animate" not in svg
    walk = next(s for s in rs.segs if s.action == "walk")
    svg, _, n = flipbook(LIB, TOK, rs, walk, 12, False)
    assert n > 6 and svg.count("<animate") == 2 * (n - 1)


def test_front_car_is_minimal_and_centred() -> None:
    svg = car_front_svg(TOK)
    assert len(re.findall(r"<(?:path|rect|ellipse)\b", svg)) == 8 and len(svg) < 1300


def test_frontal_mirror_reflects_the_whole_figure() -> None:
    p = LIB.pose("fcat_contact", "front")
    q = mirror_pose(p, reflect=True)
    v, w = dict(zip(FIELDS, p)), dict(zip(FIELDS, q))
    assert w["hx"] == -v["hx"] and w["torso"] == -v["torso"]
    assert w["leg_p0"] == -v["leg_q0"] and w["len_p"] == v["len_q"]
    assert mirror_pose(q, reflect=True) == p


def test_back_view_shares_front_poses() -> None:
    act = LIB.action("catwalk_back")
    assert act.view == "back" and len(act.keys) == 8
    assert "<circle" in __import__("engine.rig", fromlist=["figure_svg"]).figure_svg(
        place(act.keys[0][1], "back", LIB.body, 0.0, 0.0), LIB.body, TOK)


def test_20s_sample_has_six_shots_no_warnings() -> None:
    tl = json.loads((PACK / "scenarios/autoshow/20s/timeline.json").read_text(encoding="utf-8"))
    shots = resolve_shots(tl, LIB)
    assert [round(sh.rs.total, 2) for sh in shots] == [3.45, 3.45, 4.0, 2.3, 3.35, 3.45]            # the close-up is 4 s
    assert abs(shots[-1].offset + shots[-1].rs.total - 20.0) < 1e-6
    assert [w for sh in shots for s in sh.rs.segs for w in s.warnings] == []
    assert [bool(sh.rs.persp) for sh in shots] == [False, True, True, True, False, True]
    assert [len(sh.rs.cars) for sh in shots] == [1] * 6                               # one car, in every shot
    approach = shots[1].rs                      # walking toward the camera: scale grows, feet move down the frame
    sizes = [frame_at(LIB, approach, t)[3] for t in (0.0, 1.0, 2.0, 3.4)]
    feet = [frame_at(LIB, approach, t)[2] for t in (0.0, 1.0, 2.0, 3.4)]
    assert sizes == sorted(sizes) and feet == sorted(feet) and sizes[-1] / sizes[0] > 1.3


def test_20s_world_is_consistent_across_shots() -> None:
    """One world, five cameras: the model's position chains from shot to shot, the car never moves, it stands on the
    runway and the model walks right beside it."""
    tl = json.loads((PACK / "scenarios/autoshow/20s/timeline.json").read_text(encoding="utf-8"))
    shots = resolve_shots(tl, LIB)
    wd = tl["world"]
    car_x, car_lat, hw, model_lat = wd["car"]["x"], wd["car"]["lateral"], wd["half_width"], wd["model_lat"]
    focal = 4.0
    cams = [(sh.rs.world or {})["cam_x"] for sh in shots]

    def wx_of(rs, scale: float) -> float:                  # perspective: depth = focal / scale
        assert rs.world is not None
        return rs.world["cam_x"] - focal / scale

    s1, s2, s3, s4, s5, s6 = (sh.rs for sh in shots)
    assert s2.world is not None and s3.world is not None and s4.world is not None and s6.world is not None
    ppu1 = 480 * 1.1                                       # shot 1: follow camera, world px = wx * 480 * scale
    w1_end = s1.segs[0].x1 / ppu1
    assert abs(s1.cars[0].back_x / ppu1 - car_x) < 1e-6
    assert car_x <= w1_end < car_x + 0.4                   # shot 1 ends alongside the rear of the car
    assert abs(wx_of(s2, s2.segs[0].s0) - w1_end) < 1e-6   # shot 2 starts where shot 1 ended ...
    w2_end = wx_of(s2, s2.segs[0].s1)
    assert w2_end > w1_end and abs(w2_end - (car_x + 2.5)) < 0.15          # ... walks alongside the car to its nose
    assert abs(wx_of(s3, s3.segs[0].s0) - w2_end) < 1e-6                              # close-up: same spot ...
    assert abs(s3.world["cam_x1"] - focal / s3.segs[0].s1 - w2_end) < 1e-6              # ... held while the camera dollies in (scale grows)
    assert s3.segs[0].s1 > s3.segs[0].s0
    assert abs(wx_of(s4, s4.segs[0].s0) - w2_end) < 1e-6                   # rear shot walks back along the car
    w4_end = wx_of(s4, s4.segs[0].s1)
    assert w4_end < w2_end and car_x < w4_end < car_x + 2.5     # rear shot walks back along the car and stops beside it
    ppu5, view_x = 480 * 0.7, 4.45                                         # shot 5: static side wide, walk + lean
    walk, lean = s5.segs
    w5_start = (walk.x0 - 960) / ppu5 + view_x
    w5_walk_end = (walk.x1 - 960) / ppu5 + view_x
    assert abs(w5_start - w4_end) < 1e-6 and walk.x1 > walk.x0              # walks +x along the car again
    assert abs(lean.x0 - walk.x1) < 1e-6 and lean.action == "lean_car_side"
    assert abs(w5_walk_end - (car_x + 2.5 + 0.09)) < 0.05                   # stops right in front of the nose
    assert abs((s5.cars[0].back_x - 960) / ppu5 + view_x - car_x) < 1e-6 and s5.cars[0].sign == 1.0
    lean_wx = (lean.x0 - 960) / ppu5 + view_x                              # shot 6: the same moment seen from the front
    assert abs(wx_of(s6, s6.segs[0].s0) - lean_wx) < 1e-6 and s6.segs[0].s1 > s6.segs[0].s0       # held spot, slow dolly-in
    assert abs(s6.world["cam_x1"] - focal / s6.segs[0].s1 - lean_wx) < 1e-6
    assert s6.world["model_lat"] == s6.world["cam_lat"] == car_lat        # camera and model on the car's centre line, car right behind her
    assert abs(cams[1] - cams[3]) < 1e-9 and shots[1].rs.world == shots[3].rs.world   # same camera for shots 2 and 4
    # the car is ON the runway (right half) and the model's lane is right beside it
    assert car_lat + 0.515 <= hw and car_lat - 0.515 > model_lat
    assert (car_lat - 0.515) - (model_lat + 0.07) < 0.3


def test_side_lean_puts_the_hips_against_the_nose() -> None:
    """Facing +x with the nose of the car behind: the back is tilted toward it and the hips touch its front edge."""
    act = LIB.action("lean_car_side")
    pose = act.keys[-1][1]
    nose = 1200.0                                             # side-view car: nose at 1200 rig px from the rear bumper
    origin = nose + 0.09 * 480                                # where the 20 s sample stops her (nose + 0.09 body heights)
    pl = place(pose, "side", LIB.body, origin, 0.0)
    assert pl.neck_base[0] < pl.hip[0]                         # leaning back, toward the car
    back_edge = pl.hip[0] - 31                                 # half the torso width
    assert 0 <= back_edge - nose < 25                          # the back edge is at the nose, not floating away
    assert -205 < pl.hip[1] < -185                             # hips lowered to the height of the hood edge (nose top is 172 px up)


def test_skeleton_style_is_black_and_white() -> None:
    sk = load_tokens(style="skeleton")
    svg = figure_svg(place(LIB.pose("walk_contact", "side"), "side", LIB.body, 0.0, 0.0), LIB.body, sk)
    assert svg.count("<path") <= 14 and svg.count("<circle") <= 16
    colours = set(re.findall(r"#[0-9A-Fa-f]{6}", svg))
    assert colours <= {sk["colors"]["bone"], sk["colors"]["bone_far"]}
    assert sk["colors"]["background"] == "#000000" and load_tokens()["colors"]["background"] != "#000000"


def test_turn_goes_through_the_front_without_a_flip_warning() -> None:
    tl = {"canvas": [1920, 1080], "segments": [{"action": "stand", "dur": 0.5, "x0": 0.5, "facing": "right"},
                                               {"action": "turn", "to": "left", "dur": 1.0}, {"action": "stand", "dur": 0.5}]}
    rs = resolve_shots(tl, LIB)[0].rs
    assert [s.action for s in rs.segs] == ["stand", "stand", "stand_front", "stand", "stand"]
    assert [s.sign for s in rs.segs] == [1.0, 1.0, 1.0, -1.0, -1.0]
    assert all(not s.warnings for s in rs.segs) and abs(rs.total - 2.0) < 1e-9


def test_two_bone_ik_reaches_and_stretches() -> None:
    a1, a2, ok = solve_arm((0.0, 0.0), (60.0, 120.0), 92.0, 86.0, True)
    ex, ey = 92 * math.sin(math.radians(a1)), 92 * math.cos(math.radians(a1))
    hx, hy = ex + 86 * math.sin(math.radians(a2)), ey + 86 * math.cos(math.radians(a2))
    assert ok and math.hypot(hx - 60, hy - 120) < 1e-6 and ey > 0                 # elbow bends down
    _, _, ok = solve_arm((0.0, 0.0), (400.0, 400.0), 92.0, 86.0, True)
    assert not ok                                                               # out of reach: stretches, reports it


@pytest.mark.parametrize("model_lat", [0.1, 0.2])
def test_hand_lands_on_the_car_whatever_the_lane(model_lat: float) -> None:
    tl = json.loads((PACK / "scenarios/autoshow/20s/timeline.json").read_text(encoding="utf-8"))
    tl["world"]["model_lat"] = model_lat
    shots = resolve_shots(tl, LIB)
    for si, dur in ((1, 3.45), (2, 4.0), (3, 2.3)):
        rs = shots[si].rs
        assert rs.segs[0].touch is not None and rs.world is not None
        tp = target_point(rs.segs[0].touch, rs.world)
        worst = max(math.dist(frame_at(LIB, rs, k / 30)[0].arms[1][2], tp) for k in range(int(dur * 30)))
        assert worst < 1.0, f"shot {si + 1}, lane {model_lat}: hand misses the car by {worst:.1f} px"


def test_dolly_and_truck_move_the_camera() -> None:
    tl = json.loads((PACK / "scenarios/autoshow/20s/timeline.json").read_text(encoding="utf-8"))
    shots = resolve_shots(tl, LIB)
    rs3, rs5 = shots[2].rs, shots[4].rs
    assert cam_x_at(rs3, 0.0) == 7.5 and abs(cam_x_at(rs3, rs3.total) - 7.2) < 1e-9
    sizes = [frame_at(LIB, rs3, t)[3] for t in (0.0, 1.0, 2.0, 3.9)]
    assert sizes == sorted(sizes) and sizes[-1] / sizes[0] > 1.15
    assert rs5.pan is not None and rs5.pan[1] > 0                                 # truck to the right, with her


def test_chunks_cut_on_shot_boundaries() -> None:
    tl = json.loads((PACK / "scenarios/autoshow/20s/timeline.json").read_text(encoding="utf-8"))
    shots = resolve_shots(tl, LIB)
    groups = pack_chunks(shots, 15.0)
    assert [[s.index + 1 for s in g] for g in groups] == [[1, 2, 3, 4], [5, 6]]
    assert all(g[-1].offset + g[-1].rs.total - g[0].offset <= 15.0 + 1e-9 for g in groups)
    assert len(pack_chunks(shots, 25.0)) == 1 and len(pack_chunks(shots, 5.0)) == 6   # long shots stay whole


def test_touch_out_of_reach_stretches_and_is_reported(tmp_path: Path) -> None:
    from engine.build import build_plan
    tl = json.loads((PACK / "scenarios/autoshow/20s/timeline.json").read_text(encoding="utf-8"))
    tl["world"]["model_lat"] = 0.0                                   # too far from the car for a straight arm at this height
    shots = resolve_shots(tl, LIB)
    plan = build_plan(LIB, TOK, shots, tmp_path, 12, False)
    warned = [s for s in plan["segments"] if any("misses the car" in w for w in s["warnings"])]
    assert warned and all(s["action"].startswith("catwalk") for s in warned)


def test_docs_state_the_real_number_of_actions() -> None:
    """The action count is written in several places; it drifted before. Keep the docs honest."""
    generic = len(json.loads((PACK / "reusable/actions.json").read_text(encoding="utf-8"))["actions"])
    scenario = sum(len(json.loads(f.read_text(encoding="utf-8"))["actions"]) for f in (PACK / "scenarios").glob("*/actions.json"))
    n = generic + scenario
    assert n == len(LIB.names)                                       # the library really merges both
    readme = (PACK / "README.md").read_text(encoding="utf-8")
    card = (PACK / "style-card.md").read_text(encoding="utf-8")
    assert f"{n} common actions" in readme and f"for each of the {n} actions" in readme
    per = {f.parent.name: len(json.loads(f.read_text(encoding="utf-8"))["actions"]) for f in (PACK / "scenarios").glob("*/actions.json")}
    assert f"Action vocabulary ({n}: {generic} generic" in card
    assert f"{per['autoshow']} autoshow" in card and f"{per['parkour']} parkour" in card
    manifest = json.loads((PACK / "manifest.json").read_text(encoding="utf-8"))
    assert f"{n} actions" in manifest["summary"]


def test_plan_diff_sees_what_changed(tmp_path: Path) -> None:
    import importlib.util
    spec = importlib.util.spec_from_file_location("plan_diff", PACK / "tools/plan_diff.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    svg = tmp_path / "a.svg"
    svg.write_text("<svg/>", encoding="utf-8")
    op: dict[str, Any] = {"tool": "add_svg", "key": "a", "args": {"path": str(svg), "atSec": 0, "durationSec": 1,
                                                  "frame": {"x": 0, "y": 0, "width": 1, "height": 1}}}
    base = {"operations": [op]}
    assert mod.items(base) == mod.items({"operations": [json.loads(json.dumps(op))]})
    before = mod.items(base)["a"]
    svg.write_text("<svg><g/></svg>", encoding="utf-8")              # the SVG content alone is enough to count as changed
    assert mod.items(base)["a"] != before
    longer = {"tool": "add_svg", "key": "a", "args": {**op["args"], "durationSec": 2}}   # so is a different duration
    assert mod.items({"operations": [longer]})["a"] != mod.items(base)["a"]


def _tool(name: str):
    import importlib.util
    spec = importlib.util.spec_from_file_location(name, PACK / f"tools/{name}.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_vn_plan_lint_passes_the_samples_and_catches_known_mistakes(tmp_path: Path) -> None:
    """The samples are built fresh: a shipped plan.json holds absolute paths of the machine that built it, and VN needs absolute ones."""
    import copy
    from engine.build import main as build_main
    lint = _tool("plan_lint").lint
    for sample_dir in ("5s", "20s"):
        out = tmp_path / sample_dir
        assert build_main([str(PACK / f"scenarios/autoshow/{sample_dir}/timeline.json"), str(out)]) == 0
        plan = json.loads((out / "plan.json").read_text(encoding="utf-8"))
        assert lint(plan) == ([], [])
    bad = copy.deepcopy(plan)
    bad["operations"][0]["args"]["durationSec"] = 99                      # ends after the main track
    kf = next(o for o in bad["operations"] if o["tool"] == "set_keyframes")
    kf["args"]["keyframes"][0]["x"] = 1.4                                   # centre must stay in 0-1
    errors, _ = lint(bad)
    assert any("after the main track" in e for e in errors) and any("outside 0-1" in e for e in errors)


def test_vn_sync_only_redoes_what_changed(tmp_path: Path) -> None:
    sync = _tool("vn_sync")
    from engine.build import build_plan
    plan = build_plan(LIB, TOK, resolve_shots(json.loads((PACK / "scenarios/autoshow/20s/timeline.json").read_text(encoding="utf-8")), LIB), tmp_path, 12, False)
    ids: dict[str, Any] = {"project": "62", "items": {k: {"id": f"ID-{k}", "digest": d} for k, d in sync.plan_digests(plan).items()}}
    assert sync.steps(plan, ids)["add"] == [] and sync.steps(plan, ids)["remove"] == []
    first = plan["operations"][1]["key"]
    ids["items"][first]["digest"] = "stale"                                   # that item changed since it was added
    ids["items"]["gone"] = {"id": "ID-gone", "digest": "x"}                   # and one item no longer exists in the plan
    s = sync.steps(plan, ids)
    assert set(s["remove"]) == {f"ID-{first}", "ID-gone"} and {o["key"] for o in s["add"]} == {first}
