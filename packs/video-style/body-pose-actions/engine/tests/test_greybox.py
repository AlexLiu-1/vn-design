"""The greybox and pillar styles (engine/greybox.py) and the blocking scenes (engine/blocking.py)."""
from __future__ import annotations

import pytest

from engine import blocking
from engine.cast import Cast, describe_spec
from engine.greybox import LIMITS_EN, POSITIONAL_ACTIONS, greybox_desc, pillar_bounds, pillar_desc, shades
from engine.library import Library
from engine.rig import STYLES, bounds, figure_svg, load_tokens, place

LIB = Library()


def _placed(pose: str = "stand", view: str = "side"):
    return place(LIB.pose(pose, view), view, LIB.body, 0.0, 0.0)


def test_the_grey_styles_are_listed_and_keep_their_parameters_to_themselves() -> None:
    assert "greybox" in STYLES and "pillar" in STYLES
    assert "greybox" in load_tokens(style="greybox") and "pillar" not in load_tokens(style="greybox")
    assert "greybox" in load_tokens(style="pillar") and "pillar" in load_tokens(style="pillar")
    assert "greybox" not in load_tokens(style="flat") and "pillar" not in load_tokens(style="tube")


@pytest.mark.parametrize("style", ["greybox", "pillar"])
@pytest.mark.parametrize("view,pose", [("side", "stand"), ("front", "stand_front"), ("back", "stand_front")])
def test_a_grey_figure_is_drawn_inside_its_bounds(style: str, view: str, pose: str) -> None:
    tok = Cast(style).tok("man_1")
    pl = _placed(pose, view)
    svg = figure_svg(pl, LIB.body, tok)
    assert svg.count("<path") >= (1 if style == "pillar" else 6)
    x0, y0, x1, y1 = bounds(pl, LIB.body, tok)
    assert x0 < x1 and y0 < y1


def test_the_pillar_is_one_box_and_is_shorter_when_the_body_crouches() -> None:
    tok = Cast("pillar").tok("man_1")
    standing, crouching = (pillar_bounds(_placed(p), LIB.body, tok) for p in ("stand", "crouch"))
    assert (crouching[3] - crouching[1]) < (standing[3] - standing[1])


def test_shades_darken_the_sides_and_lighten_the_top() -> None:
    s = shades("#808080")
    assert s["body"] == "#808080" and s["body_side"] < s["body"] < s["body_top"]


def test_descriptions_are_english_and_follow_the_character() -> None:
    cast = Cast("greybox")
    spec = cast.specs[cast.default]
    assert greybox_desc(spec).startswith("a ") and "greybox" in greybox_desc(spec)
    assert pillar_desc(spec).startswith("a single ") and "pillar" in pillar_desc(spec)
    assert describe_spec(spec, "greybox") == greybox_desc(spec) and describe_spec(spec, "pillar") == pillar_desc(spec)
    assert all(ord(ch) < 128 for ch in LIMITS_EN + greybox_desc(spec) + pillar_desc(spec))


def test_the_positional_actions_are_the_ones_a_pillar_can_tell() -> None:
    assert {"stand", "walk", "run", "turn", "jump"} <= POSITIONAL_ACTIONS and "speed_vault" not in POSITIONAL_ACTIONS


def test_keyframes_are_interpolated_and_choices_are_held() -> None:
    keys = [{"t": 0.0, "x": 0.0, "mode": "stand"}, {"t": 2.0, "x": 100.0, "mode": "walk"}, {"t": 4.0, "x": 100.0}]
    assert blocking.value(keys, 1.0, "x") == 50.0 and blocking.value(keys, 9.0, "x") == 100.0
    assert blocking.held(keys, 1.0, "mode", "stand") == "stand" and blocking.held(keys, 3.0, "mode", "stand") == "walk"
    assert blocking._pairs([[0, 0.0], [2, 10.0]], 1.0) == 5.0                       # noqa: SLF001
    sc = {"taxi": {"x": [[0.0, 0.0], [2.0, 200.0]]}}
    riding = [{"t": 0.0, "rx": 10.0}, {"t": 2.0, "rx": 10.0}]
    assert blocking.track(sc, riding, 1.0) == 110.0                                 # between two relative keys the point rides with the taxi


def test_a_blocking_scene_is_drawn_and_scripted_in_the_pillar_style_only(tmp_path) -> None:
    sc = {"canvas": [1280, 720], "fps": 10, "duration": 1.0, "scene": {"en": "A street."}, "beats": [{"t0": 0, "t1": 1, "en": "Wait."}],
          "taxi": {"x": [[0.0, 0.0]], "doors": {"rear": [[0.0, 0.0], [1.0, 1.0]]}},
          "actors": [{"id": "a", "name_en": "Anna", "character": "man_1", "keys": [{"t": 0.0, "x": 200.0, "mode": "walk"}]}]}
    cast = Cast("pillar")
    tok = load_tokens(style="pillar")
    assert blocking.frame_svg(sc, cast, tok, 0.5).startswith("<svg")
    text = blocking.script_text(sc, cast, "pillar")
    assert "Anna" in text and "A street." in text and "Wait." in text and LIMITS_EN in text
    with pytest.raises(ValueError):
        blocking.build(sc, tmp_path, "flat", False)
    blocking.build(sc, tmp_path, "pillar", False)
    assert (tmp_path / "script.md").read_text(encoding="utf-8") == text
