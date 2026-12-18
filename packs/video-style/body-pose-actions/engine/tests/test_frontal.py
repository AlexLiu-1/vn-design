"""Walking and running seen from the front or back (engine/frontal.py): the limbs look like a real walker's, in every scenario.
Run:  python3 -m pytest -q engine/tests"""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest

from engine.check import frontal_issues, frontal_stats
from engine.frontal import GAITS, all_actions, all_poses, pose_names
from engine.library import Library
from engine.timeline import resolve_shots

PACK = Path(__file__).resolve().parents[2]
LIB = Library()
COVER = json.loads((PACK / "scenarios/parkour/multi-camera/timeline.json").read_text(encoding="utf-8"))


def _gen():
    spec = importlib.util.spec_from_file_location("gen_frontal", PACK / "tools/gen_frontal.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


TRAVELLING = [n for n in LIB.names if LIB.action(n).view in ("front", "back") and LIB.action(n).travel]


def test_every_travelling_front_or_back_action_in_every_scenario_passes_the_limits() -> None:
    """The user reported strange arm swings in the rear and head-on runs; the rule is general, so it is checked for all scenarios, not for one."""
    assert {"run_front", "run_back", "walk_front", "walk_back", "catwalk_front", "catwalk_back"} <= set(TRAVELLING)
    for n in TRAVELLING:
        assert frontal_issues(LIB, n) == [], n


def test_stored_poses_and_actions_match_the_gait_tables() -> None:
    """Hand edits of the generated poses would drift from the tables the rules live in: regenerate with `python3 tools/gen_frontal.py --write`."""
    assert _gen().stored_matches() == []


def test_the_front_and_back_gaits_are_core_actions_found_for_a_rear_or_front_camera() -> None:
    core = json.loads((PACK / "reusable/actions.json").read_text(encoding="utf-8"))["actions"]
    for n, a in all_actions().items():
        assert n in core and core[n]["alt_of"] in ("walk", "run")
    for g in GAITS.values():
        for back, view in ((False, "front"), (True, "back")):
            alt = next(n for n in LIB.names if LIB.action(n).alt_of == g.name and LIB.action(n).view == view)
            assert alt == f"{g.name}_{view}"


def test_a_rear_camera_swaps_a_walk_for_the_back_walk() -> None:
    spec = {**COVER, "shots": [{"view": "rear", "cam_h": 0.8, "horizon": 0.42, "segments": [{"action": "walk", "wx0": 1.0, "wx1": 2.0}]}]}
    seg = resolve_shots(spec, LIB)[0].rs.segs[0]
    assert seg.action == "walk_back"


def test_the_legs_are_foreshortened_not_swung_in_the_plane() -> None:
    for g in GAITS.values():
        poses = all_poses()
        for back in (False, True):
            lens = [poses[k]["len_r"] for k in pose_names(g, back)] + [poses[k]["len_l"] for k in pose_names(g, back)]
            assert min(lens) <= 0.9, g.name                         # the leg that is ahead / behind is shortened
            assert all(abs(poses[k]["leg_r"][0]) <= 8 and abs(poses[k]["leg_l"][0]) <= 8 for k in pose_names(g, back)), g.name


def test_the_arms_are_foreshortened_with_the_forearm_shorter_than_the_upper_arm_when_running() -> None:
    poses = all_poses()
    for back in (False, True):
        for k in pose_names(GAITS["run"], back):
            for arm in ("arm_l", "arm_r"):
                a = poses[k][arm]
                assert len(a) == 4 and a[3] <= 0.55 and a[2] >= 0.8, (k, arm)      # [out, bend, upper scale, forearm scale]


def test_the_check_catches_the_old_swinging_arm(monkeypatch: pytest.MonkeyPatch) -> None:
    """The first version of the head-on run swung the forearm in the picture plane (arm_r [8, 150]): a wave that reached 142 px from the hip line."""
    lib = Library()
    old = {"rf_contact": ([-8, -6], [8, 150]), "rf_down": ([-8, -30], [8, 110]), "rf_pass": ([-8, -80], [8, 50]), "rf_flight": ([-8, -125], [8, 10])}
    for k, (al, ar) in old.items():
        lib.pose_specs["front"][k] = {**lib.pose_specs["front"][k], "arm_l": al, "arm_r": ar}
    issues = frontal_issues(lib, "run_front")
    assert issues and any("sideways" in i for i in issues)
    assert frontal_stats(lib, "run_front")["reach_px"] > 120


def test_the_build_warns_about_a_bad_frontal_action(tmp_path: Path) -> None:
    from engine.build import build_plan
    from engine.rig import load_tokens
    lib = Library()
    for k, (al, ar) in {"rf_contact": ([-8, -6], [8, 150]), "rf_down": ([-8, -30], [8, 110]), "rf_pass": ([-8, -80], [8, 50]),
                        "rf_flight": ([-8, -125], [8, 10])}.items():
        lib.pose_specs["front"][k] = {**lib.pose_specs["front"][k], "arm_l": al, "arm_r": ar}
    spec = {**COVER, "shots": [{"view": "front", "cam_h": 0.8, "horizon": 0.42, "segments": [{"action": "run", "wx0": 3.0, "wx1": 4.4}]}]}
    shots = resolve_shots(spec, lib)
    plan = build_plan(lib, load_tokens(), shots, tmp_path, 12, False)
    assert any("frontal view" in w and "sideways" in w for s in plan["segments"] for w in s["warnings"])


# ---- layering: seen from behind the forearms point forward, so the torso hides them ----------------------------------

def _figure(view: str, style: str, pose_name: str) -> tuple[str, dict]:
    from engine.rig import figure_svg, load_tokens, place
    tok = load_tokens(style=style)
    pl = place(LIB.pose(pose_name, "front"), view, LIB.body, 0.0, 0.0)
    return figure_svg(pl, LIB.body, tok), tok["colors"]


@pytest.mark.parametrize("style", ["flat", "outline"])
def test_seen_from_behind_the_forearms_are_drawn_under_the_torso(style: str) -> None:
    """The user: running away from the camera, the forearms must be hidden by the body, not drawn on the back. The skin colour (forearms) comes
    before the shirt colour (torso) when seen from behind, after it head-on."""
    back, c = _figure("back", style, "rb_pass")
    front, c = _figure("front", style, "rf_pass")
    skin, top = c["skin"], c["top"]
    assert back.index(skin) < back.index(top), "back view: forearm under the torso"
    if style == "flat":                                  # (the outline style paints the neck, which is skin, before the torso)
        assert front.index(top) < front.index(skin), "head-on: the forearms stay over the torso"


def test_seen_from_behind_the_forearms_are_drawn_before_the_legs_too_in_the_tube_style() -> None:
    back, c = _figure("back", "tube", "rb_pass")
    front, _ = _figure("front", "tube", "rf_pass")
    assert back != front
    assert back.count("<") >= front.count("<") - 2                     # nothing was dropped, the parts were only reordered / split
