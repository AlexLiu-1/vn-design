"""The tube style: plain grey round tubes with dot eyes on a dark night page. Same bones as the other styles, characters differ by
head shape, torso shape and a few accessories (top hat, bow, backpack, dress) with one accent colour."""
from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

import pytest

from engine import build
from engine.cast import Cast, describe_spec, load_specs
from engine.library import Library
from engine.props import hold_svg
from engine.rig import STYLES, bounds, figure_svg, load_tokens, place
from engine.tube import ACCESSORIES

DEFAULT, SPECS = load_specs()
NAMES = list(SPECS)
HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
FLAT_COLORS = ("#F2C4A3", "#C7322F", "#6C93D1", "#6B4226", "#D49A74")          # skin, top, pants, hair, far skin of the flat style


def _draw(name: str, pose: str = "stand", view: str = "side") -> str:
    lib, tok = Cast("tube").pair(name)
    return figure_svg(place(lib.pose(pose, view), view, lib.body, 0.0, 0.0), lib.body, tok)


def test_tube_is_a_listed_style_with_its_own_tokens() -> None:
    assert "tube" in STYLES
    tok = load_tokens(style="tube")
    assert tok["render_style"] == "tube" and tok["tube"]["head"] == "round" and tok["tube"]["torso"] == "tube"
    assert tok["colors"]["background"] != load_tokens()["colors"]["background"]
    for other in ("flat", "skeleton", "outline"):
        assert "tube" not in load_tokens(style=other)                   # the style's parameters do not leak into the others


def test_the_plain_figure_is_grey_tubes_with_two_dot_eyes_and_nothing_else() -> None:
    svg = _draw("man_1")
    assert not any(c in svg for c in FLAT_COLORS)
    assert svg.count("<circle") == 4                                      # head ink ring + head disc + two eyes: no hands, no shoes, no hair
    assert "<ellipse" not in svg and "#05080F" in svg                   # every part carries the thin near-black outline
    assert svg.count("stroke-linecap=\"round\"") >= 12                   # arms, legs and feet are round-capped tubes, each with its ink pass


def test_far_side_limbs_are_one_step_darker_and_the_back_view_has_no_eyes() -> None:
    tok = Cast("tube").tok("man_1")
    assert tok["colors"]["skin_far"] in _draw("man_1") and tok["colors"]["skin_far"] != tok["colors"]["skin"]
    assert _draw("man_1", "stand_front", "back").count("<circle") == 2  # only the head: ink ring + disc


def test_every_character_has_a_valid_tube_look() -> None:
    for name, spec in SPECS.items():
        ov = spec.get("tube", {})
        assert ov.get("head", "round") in ("round", "cube") and ov.get("torso", "tube") in ("tube", "block"), name
        for key in ACCESSORIES:
            val = ov.get(key)
            if isinstance(val, dict):
                assert HEX.match(str(val.get("color", val.get("band", "#000000")))), (name, key)
            elif isinstance(val, str):
                assert HEX.match(val), (name, key)
        for col in ov.get("colors", {}).values():
            assert HEX.match(col), name
        assert spec["tube_desc"], name


def test_characters_are_told_apart_by_accessories() -> None:
    drawn = {n: _draw(n) for n in NAMES}
    assert len(set(drawn.values())) == len(NAMES)
    assert SPECS["man_2"]["tube"]["hat"]["color"] in drawn["man_2"] and SPECS["man_2"]["tube"]["hat"]["band"] in drawn["man_2"]
    assert SPECS["woman_1"]["tube"]["dress"]["color"] in drawn["woman_1"] and SPECS["woman_1"]["tube"]["bow"]["color"] in drawn["woman_1"]
    assert SPECS["boy"]["tube"]["backpack"]["color"] in drawn["boy"]
    assert Cast("tube").tok("man_1")["tube"]["hat"] is None


def test_the_cube_head_is_a_square_with_a_folded_corner_and_the_round_head_a_disc() -> None:
    boy, man = _draw("boy"), _draw("man_1")
    assert "<circle r=" not in boy.split("<g transform")[-1].split("</g>")[0].replace("circle cx", "")   # the head is not a disc
    assert "<circle r=" in man
    assert boy.count("Z") >= 3                                            # square + fold (+ backpack / body parts)


def test_a_dress_replaces_the_torso_and_a_block_torso_is_a_flat_shape() -> None:
    cast = Cast("tube")
    slab = 'stroke-width="14" stroke-linejoin="round"'                     # the torso slab's colour pass (rounded corners)
    assert _draw("man_1").count(slab) == 1 and _draw("woman_1").count(slab) == 0   # no slab under a dress
    suit = _draw("man_2")
    assert cast.tok("man_2")["colors"]["top"] in suit and "<path d=\"M" in suit


@pytest.mark.parametrize("name", NAMES)
def test_geometry_is_the_flat_geometry(name: str) -> None:
    """Same bones, same placement: only the drawing differs (the tube figure fits the same hip, head and feet)."""
    lib_f, _ = Cast("flat").pair(name)
    lib_t, tok = Cast("tube").pair(name)
    assert lib_f.body == lib_t.body
    for pose, view in (("stand", "side"), ("walk_0", "side"), ("stand_front", "front")):
        try:
            pf = place(lib_f.pose(pose, view), view, lib_f.body, 0.0, 0.0)
        except (KeyError, ValueError):
            continue
        pt = place(lib_t.pose(pose, view), view, lib_t.body, 0.0, 0.0)
        assert pf == pt
        x0, y0, x1, y1 = bounds(pt, lib_t.body, tok)
        assert x1 > x0 and y1 > y0


def test_held_prop_has_a_small_knuckle_not_a_fist_in_tube_and_the_old_fist_elsewhere() -> None:
    for style, rx in (("tube", "8"), ("flat", "18"), ("outline", "18")):
        lib, tok = Cast(style).pair()
        pl = place(lib.pose("stand", "side"), "side", lib.body, 0.0, 0.0)
        pl = type(pl)(**{**pl.__dict__, "hold": "cup"})
        assert f'rx="{rx}"' in hold_svg(pl, tok), style


def test_script_uses_the_tube_description_of_the_character(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    def no_subprocess(*a: object, **k: object) -> None:
        raise AssertionError("no ffmpeg without --video")
    monkeypatch.setattr(subprocess, "run", no_subprocess)
    tl = {"canvas": [1920, 1080], "fps": 30, "ground_y": 0.86, "scale": 1.0, "camera": "follow", "follow_x": 0.5,
          "shots": [{"character": n, "title": n, "segments": [{"action": "walk", "dur": 2.0, "x0": 0.5, "facing": "right"}]}
                    for n in ("woman_1", "boy")]}
    p = tmp_path / "tl.json"
    p.write_text(json.dumps(tl), encoding="utf-8")
    assert build.main([str(p), str(tmp_path / "t"), "--style", "tube"]) == 0
    assert build.main([str(p), str(tmp_path / "f"), "--style", "flat"]) == 0
    tube_script = (tmp_path / "t/script.md").read_text(encoding="utf-8")
    flat_script = (tmp_path / "f/script.md").read_text(encoding="utf-8")
    assert SPECS["woman_1"]["tube_desc"] in tube_script and SPECS["boy"]["tube_desc"] in tube_script
    assert SPECS["woman_1"]["desc"] in flat_script and SPECS["woman_1"]["tube_desc"] not in flat_script
    assert describe_spec(SPECS["boy"], "tube") == SPECS["boy"]["tube_desc"] and describe_spec(SPECS["boy"], "outline") == SPECS["boy"]["desc"]
    assert (tmp_path / "t/chunks/chunk_01.md").read_text(encoding="utf-8").count(SPECS["boy"]["tube_desc"]) == 1


def test_a_tube_scenario_builds_without_warnings_in_the_runway_and_the_parkour_courses(tmp_path: Path) -> None:
    for rel in ("scenarios/autoshow/5s/timeline.json", "scenarios/parkour/10s/timeline.json", "scenarios/sore-throat-care/10s/timeline.json"):
        src = Path(__file__).resolve().parents[2] / rel
        assert build.main([str(src), str(tmp_path / src.parent.parent.name), "--style", "tube"]) == 0
        svgs = list((tmp_path / src.parent.parent.name / "svg").glob("*.svg"))
        assert svgs and not any(c in s.read_text(encoding="utf-8") for s in svgs for c in FLAT_COLORS)
    assert Library().body is not None
