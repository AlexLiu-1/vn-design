"""Prototype checks for the parametric face and the head actions (engine/face.py, engine/bust.py)."""
from __future__ import annotations

import xml.etree.ElementTree as ET

import pytest

from engine.bust import bust_svg, sheet
from engine.face import DESCRIBE, EXPRESSIONS, Face, face_svg, mix, speaking


def _ok(svg: str) -> None:
    ET.fromstring(svg if svg.startswith("<svg") else f"<svg xmlns='http://www.w3.org/2000/svg'>{svg}</svg>")


def test_there_are_fourteen_distinct_expressions_each_with_a_description() -> None:
    assert len(EXPRESSIONS) == 14 and set(EXPRESSIONS) == set(DESCRIBE)
    assert len({face_svg(f) for f in EXPRESSIONS.values()}) == 14


def test_mix_ends_are_the_faces_and_the_middle_is_between_them() -> None:
    a, b = EXPRESSIONS["neutral"], EXPRESSIONS["surprise"]
    assert mix(a, b, 0.0) == a and mix(a, b, 1.0) == b
    mid = mix(a, b, 0.5)
    assert a.eye_h < mid.eye_h < b.eye_h and b.brow_y < mid.brow_y < a.brow_y
    assert mix(a, b, -3) == a and mix(a, b, 7) == b                      # clamped


@pytest.mark.parametrize("name", list(EXPRESSIONS))
def test_every_expression_draws_in_every_head_pose(name: str) -> None:
    for yaw in (-45.0, 0.0, 45.0):
        for pitch in (-30.0, 0.0, 30.0):
            _ok(bust_svg(EXPRESSIONS[name], yaw, pitch, 8.0))


def test_a_closed_mouth_is_a_line_and_an_open_one_is_a_shape() -> None:
    assert "fill=\"none\"" in face_svg(Face())
    assert face_svg(EXPRESSIONS["surprise"]).count("<path") >= 3          # brows + the open mouth


def test_the_face_slides_with_the_head_turn() -> None:
    f = EXPRESSIONS["neutral"]
    assert bust_svg(f, 30, 0) != bust_svg(f, -30, 0) != bust_svg(f, 0, 0)


def test_sheet_is_well_formed() -> None:
    _ok(sheet())


def test_speaking_opens_the_mouth_and_zero_changes_nothing() -> None:
    f = EXPRESSIONS["neutral"]
    assert speaking(f, 0.0) == f and speaking(f, 1.0).low > f.low + 20
    assert 'fill="none"' in face_svg(f) and 'fill="none"' not in face_svg(speaking(f, 1.0))   # the closed line became an open shape


def test_wink_shuts_one_eye_and_skew_lifts_one_corner() -> None:
    w, n = face_svg(EXPRESSIONS["wink"]), face_svg(EXPRESSIONS["neutral"])
    assert 'ry="2.5"' in w and 'ry="2.5"' not in n
    assert face_svg(Face(skew=8)) != face_svg(Face())
