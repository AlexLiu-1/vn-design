"""Hand-held props (`hold: "cup"`) and the sore-throat scenario that uses them."""
from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

import pytest

from engine.library import Library
from engine.props import HOLDABLE, cup_tilt
from engine.rig import STYLES, bounds, figure_svg, load_tokens, place
from engine.timeline import frame_at, resolve_shots

PACK = Path(__file__).resolve().parents[2]
LIB = Library()
TIMELINE = json.loads((PACK / "scenarios/sore-throat-care/10s/timeline.json").read_text(encoding="utf-8"))


def _placed(action: str, key: str, hold: str | None = "cup", sign: float = 1.0):
    pl = place(LIB.pose(key, "side"), "side", LIB.body, 0.0, 0.0, sign)
    return replace(pl, hold=hold)


@pytest.mark.parametrize("style", STYLES)
def test_a_held_cup_is_drawn_in_every_style_and_only_when_held(style: str) -> None:
    if style == "pillar":
        pytest.skip("a pillar has no hands: it draws no prop")
    tok = load_tokens(style=style)
    held = figure_svg(_placed("drink", "sip"), LIB.body, tok)
    free = figure_svg(_placed("drink", "sip", None), LIB.body, tok)
    assert tok["colors"]["cup_water"].upper() in held.upper()
    assert tok["colors"]["cup_water"].upper() not in free.upper()


def test_the_cup_tips_toward_the_face_only_while_sipping() -> None:
    assert cup_tilt(_placed("sit", "sit")) == 0.0                       # forearm level on the lap: upright
    assert cup_tilt(_placed("drink", "sip")) < -25                      # forearm rising to the mouth: leaning toward the face
    assert cup_tilt(_placed("sit", "sit", sign=-1.0)) == 0.0            # same when the figure faces left
    assert cup_tilt(_placed("drink", "sip", sign=-1.0)) == cup_tilt(_placed("drink", "sip"))


def test_an_unknown_prop_is_refused() -> None:
    assert HOLDABLE == ("cup", "phone")
    with pytest.raises(ValueError):
        figure_svg(_placed("sit", "sit", "teapot"), LIB.body, load_tokens())


def test_bounds_grow_around_the_hand_when_a_prop_is_held() -> None:
    tok = load_tokens(style="outline")
    free, held = (bounds(_placed("sit_down", "sit_mid", h), LIB.body, tok) for h in (None, "cup"))   # arms forward, cup out in front
    assert held[0] <= free[0] and held[1] <= free[1] and held[2] > free[2] and held[3] >= free[3]


def test_the_hold_follows_the_segment_and_the_action() -> None:
    rs = resolve_shots(TIMELINE, LIB)[0].rs
    held = {s.action: s.hold for s in rs.segs}
    assert held["drink"] == "cup" and held["sit_decline"] == "cup"     # from the action
    assert held["sit_down"] == "cup" and held["stand_up"] == "cup"     # from the segment
    assert held["hold_throat"] is None and held["walk"] is None        # not before the cup is picked up
    seg = next(s for s in rs.segs if s.action == "drink")
    assert frame_at(LIB, rs, seg.start + 0.1)[0].hold == "cup"


def test_the_sore_throat_sample_builds_without_warnings() -> None:
    rs = resolve_shots(TIMELINE, LIB)[0].rs
    assert abs(rs.total - 10.0) < 1e-6
    assert [w for s in rs.segs for w in s.warnings] == []
    assert LIB.action("hold_throat").view == "side" and LIB.action("sit_decline").kind == "loop"
