"""The cast: eight characters (3 men, 3 women, a boy, a girl) on one rig. A character is a Body with scaled bones + design tokens
with its colours and a `look` block; the original figure (man_1) must stay exactly as it was."""
from __future__ import annotations

import json
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

from engine import build
from engine.cast import Cast, load_specs
from engine.library import Library
from engine.look import character_tokens, cut_polyline, extent_pts, scaled_body, thickness, trouser_path
from engine.rig import STYLES, bounds, figure_svg, load_tokens, place
from engine.slide import stride_px
from engine.timeline import resolve_shots

PACK = Path(__file__).resolve().parents[2]
DEFAULT, SPECS = load_specs()
NAMES = list(SPECS)
HAIR_STYLES = {"curly", "shaved", "cap", "long", "ponytail", "bob", "spiky", "pigtails"}
HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
VIEWS = (("stand", "side"), ("stand_front", "front"), ("stand_front", "back"))


def _walkers(names: list[str], dur: float = 2.0) -> dict:
    return {"canvas": [1920, 1080], "fps": 30, "ground_y": 0.86, "scale": 1.0, "camera": "follow", "follow_x": 0.5,
            "shots": [{"character": n, "title": n, "segments": [{"action": "walk", "dur": dur, "x0": 0.5, "facing": "right"}]} for n in names]}


def test_the_cast_has_the_requested_roles() -> None:
    kinds = [s["kind"] for s in SPECS.values()]
    assert kinds.count("man") >= 2 and kinds.count("woman") >= 2 and kinds.count("child") == 2
    assert {"boy", "girl"} <= set(NAMES) and DEFAULT == "man_1" and len(NAMES) == 8
    for name, s in SPECS.items():
        assert s["label"] and s["desc"], name


@pytest.mark.parametrize("name", NAMES)
def test_every_character_is_well_formed(name: str) -> None:
    s = SPECS[name]
    assert s.get("hair", {"style": "curly"})["style"] in HAIR_STYLES
    for key in ("colors", "colors_outline"):
        for k, v in s.get(key, {}).items():
            assert HEX.match(v), (name, key, k)
    b = s.get("body", {})
    assert 0.5 <= b.get("height", 1.0) <= 1.1 and 0.8 <= b.get("width", 1.0) <= 1.2
    assert 0.0 <= s.get("outfit", {}).get("pants_len", 1.0) <= 1.0


def test_man_1_is_the_original_figure_in_every_style() -> None:
    for style in STYLES:
        cast = Cast(style)
        lib, tok = cast.pair("man_1")
        assert tok == load_tokens(style=style) and lib.body == Library().body
        for pose, view in VIEWS:
            pl = place(lib.pose(pose, view), view, lib.body, 0.0, 0.0)
            assert figure_svg(pl, lib.body, tok) == figure_svg(pl, Library().body, load_tokens(style=style))


@pytest.mark.parametrize("style", STYLES)
@pytest.mark.parametrize("name", NAMES)
def test_every_character_draws_in_every_style_and_view(name: str, style: str) -> None:
    lib, tok = Cast(style).pair(name)
    for pose, view in VIEWS:
        pl = place(lib.pose(pose, view), view, lib.body, 0.0, 0.0)
        svg = figure_svg(pl, lib.body, tok)
        ET.fromstring(f"<svg xmlns='http://www.w3.org/2000/svg'>{svg}</svg>")             # well-formed
        x0, y0, x1, y1 = bounds(pl, lib.body, tok)
        assert x1 > x0 and y1 > y0
        for cx, cy, r in extent_pts(pl, lib.body, tok):                                    # hair / skirt are inside the box
            assert x0 <= cx - r + 1e-6 and cx + r <= x1 + 1e-6 and y0 <= cy - r + 1e-6 and cy + r <= y1 + 1e-6


def test_characters_look_different_from_each_other() -> None:
    lib0 = Library()
    drawn = {}
    for n in NAMES:
        lib, tok = Cast("flat").pair(n)
        pl = place(lib.pose("stand_front", "front"), "front", lib.body, 0.0, 0.0)
        drawn[n] = figure_svg(pl, lib.body, tok)
    assert len(set(drawn.values())) == len(NAMES)
    tops = {Cast("flat").tok(n)["colors"]["top"] for n in NAMES}
    assert len(tops) >= 7                                                                  # not just hair: the clothes differ too
    assert lib0.body.head_r == 36.0


def test_builds_follow_the_spec() -> None:
    cast = Cast("flat")
    height = {}
    for n in NAMES:
        lib = cast.lib(n)
        pl = place(lib.pose("stand", "side"), "side", lib.body, 0.0, 0.0)
        height[n] = -(pl.head[1] - lib.body.head_r)                                        # px from the ground to the top of the head
    base = height["man_1"]
    for n in NAMES:
        want = SPECS[n].get("body", {}).get("height", 1.0)
        assert height[n] / base == pytest.approx(want, abs=0.06), n
    assert height["boy"] < 0.7 * base and height["girl"] < 0.65 * base and height["man_3"] > base > height["woman_1"]
    assert cast.lib("boy").body.head_r / cast.lib("boy").body.thigh > 1.25 * Library().body.head_r / Library().body.thigh     # a child's head is bigger for its legs
    assert stride_px(cast.lib("girl"), cast.lib("girl").action("walk")) < 0.7 * stride_px(Library(), Library().action("walk"))


def test_stroke_widths_follow_the_build() -> None:
    adult, boy = Cast("flat").tok("man_1"), Cast("flat").tok("boy")
    assert boy["stroke"]["torso"] < 0.8 * adult["stroke"]["torso"] and boy["stroke"]["ground"] == adult["stroke"]["ground"]
    assert thickness({}) == 1.0 and thickness(SPECS["man_3"]) > 1.0
    ol = Cast("outline").tok("girl")
    assert ol["shape"]["chest"] < Cast("outline").tok("man_1")["shape"]["chest"] and ol["shape"]["sleeve_len"] == 0.55


def test_far_side_colours_are_derived() -> None:
    tok = Cast("flat").tok("woman_2")
    assert tok["colors"]["pants_far"] != tok["colors"]["pants"] and tok["colors"]["skin_far"] != tok["colors"]["skin"]
    assert Cast("flat").tok("man_1")["colors"]["pants_far"] == load_tokens()["colors"]["pants_far"]


def test_skeleton_keeps_its_palette_and_adds_only_marks() -> None:
    sk = Cast("skeleton")
    assert sk.tok("woman_3")["colors"]["background"] == "#000000" and sk.tok("woman_3")["colors"]["bone"] == "#FFFFFF"
    lib, tok = sk.pair("woman_3")
    pl = place(lib.pose("stand_front", "front"), "front", lib.body, 0.0, 0.0)
    svg = figure_svg(pl, lib.body, tok)
    base = figure_svg(place(Library().pose("stand_front", "front"), "front", Library().body, 0.0, 0.0), Library().body, load_tokens(style="skeleton"))
    assert svg.count("<path") > base.count("<path")                                         # hair lines + the skirt outline
    assert set(re.findall(r"#[0-9A-Fa-f]{6}", svg)) <= {c.upper() for c in set(re.findall(r"#[0-9A-Fa-f]{6}", base))} | set(re.findall(r"#[0-9A-Fa-f]{6}", base))


def test_skirt_and_shorts_are_drawn() -> None:
    for style in ("flat", "outline"):
        cast = Cast(style)
        for name, colour_key in (("woman_3", "skirt"), ("girl", "skirt")):
            lib, tok = cast.pair(name)
            pl = place(lib.pose("stand", "side"), "side", lib.body, 0.0, 0.0)
            assert tok["colors"][colour_key] in figure_svg(pl, lib.body, tok)
        lib, tok = cast.pair("boy")                                                         # shorts: a bare leg in skin colour under the trousers
        pl = place(lib.pose("stand", "side"), "side", lib.body, 0.0, 0.0)
        svg = figure_svg(pl, lib.body, tok)
        assert tok["colors"]["skin"] in svg and tok["colors"]["pants"] in svg
    lib, tok = Cast("flat").pair("woman_1")
    assert "skirt" not in tok["look"] or not tok["look"]["skirt"]


def test_cut_polyline_and_trouser_path() -> None:
    pts = [(0.0, 0.0), (0.0, 100.0), (0.0, 200.0)]
    assert cut_polyline(pts, 1.0) == pts and cut_polyline(pts, 0.0)[-1] == (0.0, 0.0)
    assert cut_polyline(pts, 0.25) == [(0.0, 0.0), (0.0, 50.0)]
    assert cut_polyline(pts, 0.75) == [(0.0, 0.0), (0.0, 100.0), (0.0, 150.0)]
    full = trouser_path(pts[0], pts[1], pts[2], 40.0, 36.0, 30.0, 1.0)
    short = trouser_path(pts[0], pts[1], pts[2], 40.0, 36.0, 30.0, 0.4)
    assert short != full and len(short) < len(full)


def test_each_shot_can_have_its_own_character() -> None:
    cast = Cast("flat")
    shots = resolve_shots(_walkers(["man_1", "woman_3", "boy", "girl"]), cast.lib(), cast)
    assert [s.character for s in shots] == ["man_1", "woman_3", "boy", "girl"]
    strides = [abs(s.rs.segs[0].x1 - s.rs.segs[0].x0) / s.rs.segs[0].cycles for s in shots]
    assert strides[2] < 0.7 * strides[0] and strides[3] < strides[2] + 1e-6 and strides[1] < strides[0]
    assert not any(s.warnings for sh in shots for s in sh.rs.segs)                          # the cadence stays inside the walk's range


def test_default_character_and_timeline_level_character() -> None:
    cast = Cast("flat")
    tl = _walkers(["man_1"])
    for sh in tl["shots"]:
        sh.pop("character")
    assert resolve_shots(tl, cast.lib(), cast)[0].character == "man_1"
    tl["character"] = "girl"
    assert resolve_shots(tl, cast.lib(), cast)[0].character == "girl"
    assert Cast("flat", default="boy").resolve(None) == "boy"
    assert resolve_shots(_walkers(["man_1"]), Library())[0].character == "man_1"           # without a cast the name is only carried along


def test_unknown_character_is_refused_with_the_choices() -> None:
    with pytest.raises(ValueError, match="woman_3"):
        resolve_shots(_walkers(["nobody"]), Cast("flat").lib(), Cast("flat"))
    with pytest.raises(ValueError):
        Cast("flat", default="nobody")


def test_build_draws_each_shot_with_its_character_and_writes_the_look_in_the_script(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    def no_subprocess(*a: object, **k: object) -> None:
        raise AssertionError("no ffmpeg without --video")
    monkeypatch.setattr(subprocess, "run", no_subprocess)
    tl = tmp_path / "tl.json"
    tl.write_text(json.dumps(_walkers(["woman_2", "boy"])), encoding="utf-8")
    assert build.main([str(tl), str(tmp_path / "out"), "--style", "outline"]) == 0
    out = tmp_path / "out"
    plan = json.loads((out / "plan.json").read_text(encoding="utf-8"))
    assert [s["character"] for s in plan["shots"]] == ["woman_2", "boy"]
    script = (out / "script.md").read_text(encoding="utf-8")
    assert SPECS["woman_2"]["desc"] in script and SPECS["boy"]["desc"] in script
    svgs = sorted((out / "svg").glob("shot*_seg*_walk.svg"))
    texts = [p.read_text(encoding="utf-8") for p in svgs]
    assert len(texts) == 2 and Cast("outline").tok("woman_2")["colors"]["top"] in texts[0] and Cast("outline").tok("boy")["colors"]["top"] in texts[1]
    assert Cast("outline").tok("boy")["colors"]["top"] not in texts[0]
    assert (out / "poses").glob("walk_*.svg")


def test_cli_character_overrides_the_timeline_character(tmp_path: Path) -> None:
    tl = tmp_path / "tl.json"
    data = _walkers(["man_1"])
    data["shots"][0].pop("character")
    data["character"] = "man_2"
    tl.write_text(json.dumps(data), encoding="utf-8")
    build.main([str(tl), str(tmp_path / "a"), "--style", "flat"])
    build.main([str(tl), str(tmp_path / "b"), "--style", "flat", "--character", "woman_1"])
    assert json.loads((tmp_path / "a/plan.json").read_text(encoding="utf-8"))["shots"][0]["character"] == "man_2"
    assert json.loads((tmp_path / "b/plan.json").read_text(encoding="utf-8"))["shots"][0]["character"] == "woman_1"


def test_a_character_without_overrides_gets_a_plain_copy() -> None:
    tok = load_tokens(style="outline")
    copy = character_tokens(tok, {})
    assert copy == tok and copy is not tok and scaled_body(Library().body, {}) == Library().body


def test_cast_sample_timeline_builds_without_warnings(tmp_path: Path) -> None:
    tl = json.loads((PACK / "scenarios/cast/16s/timeline.json").read_text(encoding="utf-8"))
    cast = Cast("flat")
    shots = resolve_shots(tl, cast.lib(), cast)
    assert [s.character for s in shots] == NAMES
    assert not any(s.warnings for sh in shots for s in sh.rs.segs)
