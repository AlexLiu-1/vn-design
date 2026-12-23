"""The outline style (cross-section illustration look): white page, black ink outline on every shape, flat light fills.
Same geometry as the flat style, so positions, timing and VN plans carry over; only colours and outlines differ."""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from engine.build import main as build_main
from engine.library import Library
from engine.rig import STYLES, bounds, car_front_svg, car_svg, chair_svg, figure_svg, ground_svg, inkify, load_tokens, place
from engine.scene import frame_svg, top_frame
from engine.timeline import resolve_shots

PACK = Path(__file__).resolve().parents[2]
LIB = Library()
OL, FLAT = load_tokens(style="outline"), load_tokens()
HEX = re.compile(r"#[0-9A-Fa-f]{6}")
COVER = json.loads((PACK / "scenarios/parkour/multi-camera/timeline.json").read_text(encoding="utf-8"))
CSHOTS = resolve_shots(COVER, LIB)


def _colours(svg: str) -> set[str]:
    return {c.upper() for c in HEX.findall(svg)}


def test_styles_are_listed_and_unknown_ones_are_refused() -> None:
    assert STYLES == ("flat", "skeleton", "outline", "tube", "greybox", "pillar")
    with pytest.raises(ValueError):
        load_tokens(style="watercolour")
    assert OL["colors"]["background"] == "#FFFFFF" and OL["render_style"] == "outline"


@pytest.mark.parametrize("pose,view", [("walk_contact", "side"), ("stand", "side"), ("stand_front", "front"), ("stand_front", "back")])
def test_every_figure_part_has_an_ink_outline_and_only_palette_colours(pose: str, view: str) -> None:
    ink = OL["ink"]["color"].upper()
    svg = figure_svg(place(LIB.pose(pose, view), view, LIB.body, 0.0, 0.0), LIB.body, OL)
    assert svg.count(f'stroke="{OL["ink"]["color"]}"') >= 6                      # torso, neck, two legs, two arms, each with an underlay
    assert "gradient" not in svg and "<text" not in svg and "filter" not in svg
    allowed = {ink} | {v.upper() for k, v in OL["colors"].items()
                       if k in ("skin", "skin_far", "top", "top_far", "pants", "pants_far", "shoe", "shoe_far", "hair", "eye")}
    assert _colours(svg) <= allowed
    for circle in re.findall(r"<circle[^>]*>", svg):                           # the head circles are outlined too
        assert "stroke=" in circle


def test_ink_is_painted_under_each_coloured_stroke() -> None:
    """Every coloured part has an ink stroke of the same path, wider by two ink widths and painted earlier: an overlap shows a black
    line instead of merging two colours. """
    for pose in ("walk_contact", "sit", "reach_up"):
        svg = figure_svg(place(LIB.pose(pose, "side"), "side", LIB.body, 0.0, 0.0), LIB.body, OL)
        paths = [(m.start(), d, col.upper(), float(w)) for m in re.finditer(r'<path d="([^"]+)" stroke="(#[0-9A-Fa-f]{6})" stroke-width="([\d.]+)"', svg)
                 for d, col, w in [m.groups()]]
        ink = OL["ink"]["color"].upper()
        for pos, d, col, w in paths:
            if col == ink:
                continue
            assert any(p2 < pos and d2 == d and c2 == ink and abs(w2 - w - 2 * OL["ink"]["rig"]) < 0.11 for p2, d2, c2, w2 in paths), (pose, d, col)


@pytest.mark.parametrize("pose,view", [("walk_contact", "side"), ("sit", "side"), ("stand_front", "front"), ("reach_up", "side")])
def test_filled_parts_have_their_ink_shape_painted_first(pose: str, view: str) -> None:
    """Arms, hands, legs, shoes and sleeves are filled shapes: each coloured shape is preceded by the same path in ink, grown by a stroke."""
    svg = figure_svg(place(LIB.pose(pose, view), view, LIB.body, 0.0, 0.0), LIB.body, OL)
    ink = OL["ink"]["color"]
    inked = {m.group(1) for m in re.finditer(rf'<path d="([^"]+)" fill="{ink}" stroke="{ink}" stroke-width="{OL["ink"]["rig"] * 2:g}"', svg)}
    coloured = re.findall(r'<path d="([^"]+)" fill="#[0-9A-Fa-f]{6}" stroke="none"', svg)
    assert len(coloured) >= 8 and all(d in inked for d in coloured)
    for d in coloured:
        at = svg.index(f'<path d="{d}" fill="{ink}"')                        # the ink shape comes first, the colour shape right after it
        assert svg.index(f'<path d="{d}" fill="', at + 1) > at and 'stroke="none"' in svg[svg.index(f'<path d="{d}" fill="', at + 1):][:400]


def test_parts_follow_the_reference_character() -> None:
    """A T-shirt narrower at the chest than at the hem, a short sleeve, an arm and a leg that taper, a hem above a low sneaker, a mitten hand
    with a thumb, curly hair. Checked on the settings and on the figure's markup, so a change that loses one fails here."""
    sh = OL["shape"]
    assert sh["hem"] > sh["chest"] and 0 < sh["sleeve_len"] < 1
    assert sh["arm"][0] >= sh["arm"][1] > sh["arm"][3] and sh["thigh"][0] >= sh["thigh"][1] > sh["thigh"][2]      # tapering
    pl = place(LIB.pose("stand", "side"), "side", LIB.body, 0.0, 0.0)
    svg = figure_svg(pl, LIB.body, OL)
    widths = {float(w) for w in re.findall(r'stroke="#0092ED" stroke-width="([\d.]+)"', svg)}
    assert {float(sh["hem"]), float(sh["chest"])} <= widths                                          # shirt body
    assert svg.count(f'fill="{OL["colors"]["shoe"]}"') >= 1 and "matrix(" in svg                      # the sneaker is a shape placed on the foot
    assert svg.count(f'fill="{OL["colors"]["hair"]}"') >= 10                                          # a bumpy hair cap, not one disc
    assert svg.count(f'fill="{OL["colors"]["skin"]}"') >= 4                                           # arm, hand, thumb, face
    hem = pl.legs[0][2]                                                                               # the trousers end above the ankle, over the shoe
    assert sh["hem_up"] > 0 and hem[1] > pl.legs[0][1][1]


def test_geometry_is_the_same_in_every_style() -> None:
    """Outline changes how parts are drawn, never where the joints are: stroke widths that decide seat height and contacts match flat."""
    assert OL["stroke"] == FLAT["stroke"]


def test_the_outline_sticks_out_of_the_bounding_box() -> None:
    pl = place(LIB.pose("stand", "side"), "side", LIB.body, 0.0, 0.0)
    f, o = bounds(pl, LIB.body, FLAT), bounds(pl, LIB.body, OL)
    margin = OL["ink"]["rig"] + OL["shape"]["extra"]                  # the ink, and the parts that are thicker than the flat strokes
    assert all(abs(abs(a - b) - margin) < 1e-6 for a, b in zip(f, o))
    assert o[0] < f[0] and o[1] < f[1] and o[2] > f[2] and o[3] > f[3]


def test_props_are_outlined_and_other_styles_are_left_alone() -> None:
    for svg in (car_svg(OL), car_front_svg(OL), ground_svg(1920, 800, OL, "runway")):
        fills = re.findall(r"<(?:path|rect|circle|ellipse)[^>]*fill=\"#[0-9A-Fa-f]{6}\"[^>]*>", svg)
        assert fills and all("stroke=" in e for e in fills), svg
    assert 'stroke="#111111"' in chair_svg(300, 0, 400, OL)
    assert inkify('<rect fill="#112233"/>', FLAT) == '<rect fill="#112233"/>'                 # flat: unchanged
    assert inkify('<rect fill="#112233"/>', load_tokens(style="skeleton")) == '<rect fill="#112233"/>'
    assert inkify('<rect fill="#112233" stroke="#000000"/>', OL) == '<rect fill="#112233" stroke="#000000"/>'   # never stroked twice


def test_no_flat_colours_leak_in_any_camera() -> None:
    """Side, rear, head-on and overhead frames of the multi-camera sample use only the outline palette (and its derived ink)."""
    banned = {v.upper() for k, v in FLAT["colors"].items() if k in ("top", "pants", "pants_far", "skin", "hair", "plan_pad", "plan_low", "plan_mid",
                                                                  "plan_high", "box_low", "box_mid", "box_high", "background", "runway", "ground")}
    banned -= {v.upper() for v in OL["colors"].values()}
    for sh in CSHOTS:
        t = min(0.3, sh.rs.total / 2)
        svg = top_frame(LIB, sh.rs, OL, t) if sh.rs.top else frame_svg(LIB, OL, sh.rs, t)
        assert "gradient" not in svg and "<text" not in svg
        assert not _colours(svg) & banned, (sh.title, _colours(svg) & banned)
        assert OL["colors"]["background"].upper() in _colours(svg)


def test_build_in_outline_style_makes_a_white_plan_without_warnings(tmp_path: Path) -> None:
    out = tmp_path / "o"
    assert build_main([str(PACK / "scenarios/autoshow/5s/timeline.json"), str(out), "--style", "outline"]) == 0
    plan = json.loads((out / "plan.json").read_text(encoding="utf-8"))
    assert plan["background"] == "#FFFFFF"
    svgs = sorted((out / "svg").glob("*.svg"))
    assert svgs and all("#1B2644" not in p.read_text(encoding="utf-8") for p in svgs)


def test_build_and_sheet_remind_to_ask_for_the_style_when_none_is_given(tmp_path: Path, caplog: pytest.LogCaptureFixture) -> None:
    """The pack's rule: ask the user which style first. A run without --style still works (flat) but says so in the log."""
    tl = str(PACK / "scenarios/autoshow/5s/timeline.json")
    with caplog.at_level("WARNING"):
        assert build_main([tl, str(tmp_path / "a")]) == 0
    assert any("Ask the user first" in r.getMessage() for r in caplog.records)
    caplog.clear()
    with caplog.at_level("WARNING"):
        assert build_main([tl, str(tmp_path / "b"), "--style", "flat"]) == 0
    assert not any("Ask the user first" in r.getMessage() for r in caplog.records)
