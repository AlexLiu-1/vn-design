"""The front-view desk scenario (scenarios/office-desk): foreshortened arms, desk and the things on it, the phone prop."""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from engine.build import script_text
from engine.desk import PHONE_FLAT, layout, layers
from engine.library import Library, sample
from engine.props import CUP_H, HAND_LIFT, cup_tilt, hand_centre
from engine.rig import FIELDS, STYLES, FRONTAL, hold_arm, load_tokens, mirror_pose, place, resolve_pose
from engine.scene import frame_svg
from engine.timeline import frame_at, resolve_shots

PACK = Path(__file__).resolve().parents[2]
LIB = Library()
TL = json.loads((PACK / "scenarios/office-desk/8.5s/timeline.json").read_text(encoding="utf-8"))
SHOTS = resolve_shots(TL, LIB)
DESK = TL["props"][0]
LAY = layout(LIB, DESK)
FIST_R = 15.0


def _pl(name: str):
    return place(LIB.pose(name, "front"), "front", LIB.body, 0.0, 0.0)


def test_arm_length_factors_default_to_one_and_ride_on_the_arm_numbers() -> None:
    plain = dict(zip(FIELDS, resolve_pose({"arm_l": [10, 20]}, "front")))
    assert (plain["len_ap0"], plain["len_ap1"], plain["len_aq0"], plain["len_aq1"]) == (1.0, 1.0, 1.0, 1.0)
    short = resolve_pose({"arm_l": [10, 20, 0.5, 0.6], "arm_r": [-10, -20, 0.7, 0.8]}, "front")
    v = dict(zip(FIELDS, short))
    assert (v["len_ap0"], v["len_ap1"], v["len_aq0"], v["len_aq1"]) == (0.5, 0.6, 0.7, 0.8)
    m = dict(zip(FIELDS, mirror_pose(short)))
    assert (m["len_ap0"], m["len_ap1"], m["len_aq0"], m["len_aq1"]) == (0.7, 0.8, 0.5, 0.6)      # the arms swap with their factors
    a, b = (place(resolve_pose({"arm_l": [0, 0, k, 1.0]}, "front"), "front", LIB.body, 0.0, 0.0) for k in (1.0, 0.5))
    assert abs((b.arms[0][1][1] - b.arms[0][0][1]) - 0.5 * (a.arms[0][1][1] - a.arms[0][0][1])) < 1e-6


def test_the_cup_base_rests_on_the_desk_top_and_the_phone_lies_on_it() -> None:
    cup = next(i for i in LAY["items"] if i["type"] == "cup")
    phone = next(i for i in LAY["items"] if i["type"] == "phone")
    held_base = hand_centre(_pl("desk_cup_down"))[1] - CUP_H * HAND_LIFT + CUP_H / 2        # base of the cup in the hand
    assert abs(held_base - LAY["top"]) < 1e-6 and abs(cup["y"] - LAY["top"]) < 1e-6
    assert abs(phone["x"] + cup["x"]) < 1e-6                                                 # mirror image of the cup about the figure
    assert PHONE_FLAT[0] / 2 < abs(phone["x"]) - 80                                         # clear of the resting hand


def test_the_phone_is_held_in_the_image_right_hand_and_the_cup_in_the_image_left_hand() -> None:
    assert hold_arm("cup", "front") == 0 and hold_arm("phone", "front") == 1 and hold_arm("phone", "side") == 0
    pl = _pl("desk_phone_chest")
    assert hand_centre(pl, 1)[0] > 0 > hand_centre(pl, 0)[0]


def test_front_view_cup_tips_toward_the_face_only_near_the_mouth() -> None:
    def tilt(name: str) -> float:
        from dataclasses import replace
        return cup_tilt(replace(_pl(name), hold="cup"))
    assert tilt("desk_cup_down") == 0.0 and tilt("desk_cup_chest") == 0.0
    assert tilt("desk_cup_sip") > 30 and tilt("desk_cup_lip") > 30


def test_the_hands_stay_on_or_above_the_desk_through_every_action() -> None:
    for name in ("desk_reach_cup", "desk_lift_cup", "desk_sip", "desk_hold_cup", "desk_release_cup", "desk_take_phone", "desk_phone_up"):
        act = LIB.action(name)
        for k in range(0, 121):
            pl = place(sample(act, k / 120), "front", LIB.body, 0.0, 0.0)
            for arm in (0, 1):
                hx, hy = hand_centre(pl, arm)
                assert hy + FIST_R <= LAY["top"] + 12.0 + 1e-6, (name, k, arm, hy)      # never sunk behind the front panel


def test_the_cup_is_in_the_hand_while_it_moves_and_on_the_desk_when_it_does_not() -> None:
    tok = load_tokens(style="skeleton")
    behind_free, _ = layers(LIB, tok, LAY, None)
    behind_cup, _ = layers(LIB, tok, LAY, "cup")
    behind_phone, _ = layers(LIB, tok, LAY, "phone")
    water = tok["colors"]["cup_water"]                                              # (skeleton: the same grey as the desk top, so count shapes instead)
    cups = [b.count("<g ") for b in (behind_free, behind_cup, behind_phone)]          # the resting cup is a <g> ...
    rects = [b.count("<rect") for b in (behind_free, behind_cup, behind_phone)]       # ... the desk top and the resting phone are <rect>s
    assert cups == [1, 0, 1] and rects == [2, 2, 1]
    assert water in behind_free


def test_the_sample_chains_from_shot_to_shot_and_builds_without_warnings() -> None:
    assert [round(s.rs.total, 3) for s in SHOTS] == [2.0, 2.5, 1.0, 3.0]
    assert [w for s in SHOTS for seg in s.rs.segs for w in seg.warnings] == []
    # the pose at the end of each shot is the pose at the start of the next one (cut on the action)
    for a, b in zip(SHOTS, SHOTS[1:]):
        end = frame_at(LIB, a.rs, a.rs.total - 1e-6)[0]
        start = frame_at(LIB, b.rs, 0.0)[0]
        for ja, jb in zip(end.arms, start.arms):
            assert all(abs(p[0] - q[0]) < 2 and abs(p[1] - q[1]) < 2 for p, q in zip(ja, jb))
    holds = [[seg.hold for seg in s.rs.segs] for s in SHOTS]
    assert holds == [[None, "cup"], ["cup"], ["cup", None], [None, "phone"]]


@pytest.mark.parametrize("style", STYLES)
def test_every_frame_is_valid_and_the_desk_is_drawn_in_each_style(style: str) -> None:
    tok = load_tokens(style=style)
    for sh in SHOTS:
        svg = frame_svg(LIB, tok, sh.rs, sh.rs.total / 2)
        assert tok["colors"]["desk"].upper() in svg.upper() and tok["colors"]["desk_top"].upper() in svg.upper()
    if style == "skeleton":                                                         # a pose reference carries no colour at all
        for sh in SHOTS:
            for t in (0.0, sh.rs.total * 0.6):
                for hexcol in re.findall(r"#([0-9A-Fa-f]{6})", frame_svg(LIB, tok, sh.rs, t)):
                    assert hexcol[0:2] == hexcol[2:4] == hexcol[4:6], hexcol


def test_the_script_describes_the_desk_and_not_a_runway_or_a_car() -> None:
    text = script_text(LIB, SHOTS)
    assert "desk" in text and "runway" not in text
    assert "only the cup on it" in text                                               # the close-up does not show the phone
    assert text.count("### Shot") == 4 and "(facing the camera)" in text


def test_the_figure_is_the_front_view_everywhere() -> None:
    for sh in SHOTS:
        assert all(seg.view in FRONTAL and seg.sign == 1.0 for seg in sh.rs.segs)


def test_shot_one_pulls_out_and_the_script_says_so() -> None:
    rs = SHOTS[0].rs
    assert rs.segs[0].s0 > rs.segs[-1].s1 and abs(rs.segs[0].s1 - rs.segs[1].s0) < 1e-9     # one continuous move, no jump between segments
    text = script_text(LIB, SHOTS)
    assert text.count("pulling slowly back") == 1
    # the desk top stays where it is in the frame while the figure shrinks (focus on the desk-top height)
    from engine.scene import cam_dy
    tops = []
    for t in (0.0, 1.0, 1.99):
        _, _, gy, sc, _ = frame_at(LIB, rs, t)
        tops.append(gy + cam_dy(LIB, rs, t) + LAY["top"] * sc)
    assert max(tops) - min(tops) < 12.0                                      # about 1 % of the frame height (the focus is smoothed over half a second)


def test_the_pace_is_within_natural_limits() -> None:
    """Peak hand speed per action stays below a quick but ordinary reach (1.2 m/s, 1 body height = 1.75 m) and the sip keeps a pause at the lips."""
    import math
    for name, dur in (("desk_reach_cup", 0.6), ("desk_lift_cup", 1.4), ("desk_sip", 2.5), ("desk_release_cup", 0.5), ("desk_take_phone", 0.6), ("desk_phone_up", 2.4)):
        act = LIB.action(name)
        arm = 1 if "phone" in name else 0
        pts = [hand_centre(place(sample(act, k / 120), "front", LIB.body, 0.0, 0.0), arm) for k in range(121)]
        peak = max(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:])) * 120 / dur * 1.75 / 480
        assert peak < 1.2, (name, peak)
    sip = [t for t, _ in LIB.action("desk_sip").keys]
    assert (sip[3] - sip[2]) * 2.5 >= 0.25                                  # a swallow at the lips (desk_cup_sip held)
