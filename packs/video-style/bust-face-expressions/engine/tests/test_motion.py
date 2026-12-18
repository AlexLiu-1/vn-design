"""Timeline -> state at a time, the written script, the arms and the reference outputs (engine/motion.py, arms.py, reference.py)."""
from __future__ import annotations

import json
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

from engine.arms import GESTURES, ArmState, geometry
from engine.face import EXPRESSIONS
from engine.motion import check, face_at, head_at, script_text, state_at
from engine.reference import flipbook, frame_svg, main

DEMO = Path(__file__).resolve().parents[2] / "example/bust-demo/timeline.json"
TL = {"fps": 12, "total": 6.0,
      "face": [{"t": 0, "expr": "neutral"}, {"t": 2.0, "expr": "surprise", "blend": 0.5}],
      "head": [{"t": 1.0, "do": "nod", "dur": 1.0, "amp": 10, "cycles": 2}, {"t": 3.0, "do": "turn", "dur": 2.0, "to": -30}],
      "speak": [{"t": 0.2, "dur": 0.6}],
      "hands": [{"t": 4.0, "dur": 1.5, "do": "chin", "arm": "r"}]}


def test_the_face_blends_between_beats_and_holds_after_them() -> None:
    a, b = EXPRESSIONS["neutral"], EXPRESSIONS["surprise"]
    assert face_at({"face": TL["face"]}, 1.9) == a and face_at({"face": TL["face"]}, 2.6) == b
    mid = face_at({"face": TL["face"]}, 2.25)
    assert a.eye_h < mid.eye_h < b.eye_h


def test_intensity_makes_a_subtler_face() -> None:
    full = face_at({"face": [{"t": 0, "expr": "sad"}]}, 1.0)
    half = face_at({"face": [{"t": 0, "expr": "sad", "intensity": 0.5}]}, 1.0)
    assert 0 < half.brow_tilt / full.brow_tilt < 1 and abs(half.brow_tilt / full.brow_tilt - 0.5) < 1e-6


def test_head_actions_start_and_end_at_rest_and_reach_their_angle() -> None:
    assert head_at(TL, 0.5) == (0.0, 0.0, 0.0) and head_at(TL, 2.0) == pytest.approx((0.0, 0.0, 0.0), abs=1e-9)
    assert head_at(TL, 1.125)[1] == pytest.approx(10.0)                      # nod: a quarter cycle in = +amp (down)
    assert head_at(TL, 4.0)[0] == pytest.approx(-30.0) and head_at(TL, 5.5) == (0.0, 0.0, 0.0)


def test_hands_rise_hold_and_lower() -> None:
    assert state_at(TL, 3.9).arms == {} and state_at(TL, 4.0).arms == {}
    assert state_at(TL, 4.8).arms["r"].weight == pytest.approx(1.0) and state_at(TL, 5.5).arms == {}


def test_speaking_moves_the_mouth_only_inside_its_window() -> None:
    quiet = face_at({"face": [{"t": 0, "expr": "neutral"}]}, 0.5)
    talking = face_at({"face": [{"t": 0, "expr": "neutral"}], "speak": TL["speak"]}, 0.5)
    assert talking.low > quiet.low and face_at({"face": [{"t": 0, "expr": "neutral"}], "speak": TL["speak"]}, 1.5) == quiet


def test_unknown_names_are_refused_with_the_choices() -> None:
    for bad, word in (({"face": [{"t": 0, "expr": "grin"}]}, "surprise"), ({"head": [{"t": 0, "do": "spin", "dur": 1}]}, "nod"),
                      ({"hands": [{"t": 0, "dur": 1, "do": "salute"}]}, "chin")):
        with pytest.raises(ValueError, match=word):
            check(bad)


@pytest.mark.parametrize("gesture", list(GESTURES))
def test_every_gesture_reaches_the_face_from_below_for_both_arms(gesture: str) -> None:
    for arm in ("l", "r"):
        e, w = geometry(arm, ArmState(gesture, 1.0))
        assert 250 < w[1] < 520 and e[1] > 700                                 # the hand is at the face, the elbow is below the picture
        assert (w[0] - 300) * (1 if arm == "r" else -1) > 0                     # on its own side of the centre line (mirrored for "l")
    assert geometry("l", ArmState(gesture, 0.0))[1][1] > 700                   # a hanging hand is below the picture


def test_the_script_has_one_line_per_change() -> None:
    text = script_text(TL)
    assert "nods 2 time(s)" in text and "head turns to the left of the picture, 30 deg" in text and "rests on the chin" in text
    assert "eases from 'neutral' to 'surprise'" in text
    assert "expression holds 'surprise'" in text                                 # a held face is not described again in full
    assert text.count("\n- ") >= 4


def test_demo_timeline_is_valid_and_all_its_frames_are_well_formed() -> None:
    tl = json.loads(DEMO.read_text(encoding="utf-8"))
    check(tl)
    assert set(e["expr"] for e in tl["face"]) <= set(EXPRESSIONS)
    for t in (0.0, 0.9, 2.7, 5.0, 9.8, 11.9):
        ET.fromstring(frame_svg(tl, t, 16 / 9))
    ET.fromstring(flipbook({**tl, "total": 1.0}, 16 / 9))


def test_cli_writes_script_and_flipbook(tmp_path: Path) -> None:
    assert main([str(DEMO), str(tmp_path), "--ratio", "9:16"]) == 0
    assert (tmp_path / "script.md").read_text(encoding="utf-8").startswith("# Face and head action script")
    assert 'viewBox="40 ' in (tmp_path / "flipbook.svg").read_text(encoding="utf-8")[:200]
