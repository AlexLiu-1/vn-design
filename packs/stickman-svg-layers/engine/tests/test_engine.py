"""pytest -q engine/tests (run from the pack folder)."""
import json
import re
from pathlib import Path

import pytest

from engine import build, motions, props, stickman, timing
from engine.lint_svg import lint
from engine.svgkit import Canvas, doc, pivot_doc, pivot_frame

PACK = Path(__file__).resolve().parents[2]
CV = Canvas()

# the focus video: measured silences (analyze_audio, -38 dB, 0.2 s) and the true sentence starts
FOCUS_SENTENCES = ["为什么你坐了一小时，却什么都没做完？", "你以为，是意志力不够。", "其实，是你的大脑被切来切去。",
                   "每看一眼手机，上一件事就还黏在脑子里。", "这叫注意力残留。", "手机就算扣在桌上，也可能在分走你的脑力。",
                   "因为大脑要分一部分力气，忍住不去看。", "所以第一步，不是忍，是移走。", "把手机放到另一个房间。",
                   "桌上只留一件事要用的东西。", "然后设个计时器，只专注二十五分钟。", "时间到就休息，别硬撑。",
                   "说到底，专注不是你有多坚强。", "而是你的环境，有多干净。", "别再训练意志力了，先整理你的桌子。",
                   "你桌上最让你分心的是什么？", "评论区告诉我。"]
FOCUS_SILENCES = [[3.083, 3.782], [5.594, 6.159], [9.112, 9.779], [10.95, 11.165], [13.269, 13.608], [15.418, 16.024],
                  [17.649, 17.871], [19.547, 20.173], [23.091, 23.672], [24.508, 24.805], [25.372, 25.728], [26.467, 26.794],
                  [28.63, 29.196], [31.345, 32.027], [33.439, 33.754], [35.277, 35.812], [37.13, 37.443], [38.118, 38.431],
                  [39.144, 39.57], [41.522, 41.996], [44.199, 44.942], [46.235, 46.615], [47.717, 48.345], [50.195, 50.699]]
FOCUS_STARTS = [0, 3.782, 6.159, 9.779, 13.608, 16.024, 20.173, 23.672, 26.794, 29.196, 32.027, 35.812, 38.431,
                41.996, 44.942, 48.345, 50.699]


@pytest.mark.unit
def test_timing_maps_measured_silences_to_sentences():
    t = timing.from_silences(FOCUS_SENTENCES, FOCUS_SILENCES, 51.775)
    starts = [s["start"] for s in t["sentences"]]
    assert starts == pytest.approx(FOCUS_STARTS, abs=0.01)


@pytest.mark.unit
def test_timing_finds_measured_comma_pauses():
    t = timing.from_silences(FOCUS_SENTENCES, FOCUS_SILENCES, 51.775)
    assert t["sentences"][3]["pauses"] == [[10.95, 11.165]]
    assert t["sentences"][7]["pauses"] == [[24.508, 24.805], [25.372, 25.728]]


@pytest.mark.unit
def test_figure_on_floor_has_feet_on_the_line():
    y = stickman.hip_on_floor(CV, 0.796, "stand")
    svg = stickman.figure(CV, 0.3, y)
    ys = [float(v) for v in re.findall(r",([\d.]+)", svg)]
    assert max(ys) == pytest.approx(0.796 * 1080, abs=0.6)


@pytest.mark.unit
def test_every_prop_draws_and_passes_lint():
    for name in props.PROPS:
        args = {"x": 0.5, "y": 0.5}
        if name == "floor":
            args = {}
        body = props.draw(CV, name, **args)
        assert body.startswith("<")
        assert not [e for e in lint(doc(CV, body), name) if "colour" in e or "<text>" in e or "stroke-width" in e]


@pytest.mark.unit
def test_pivot_frame_centres_on_the_pivot():
    f = pivot_frame(CV, (1305.6, 453.6), (260, 260))
    assert f["x"] + f["width"] / 2 == pytest.approx(0.68, abs=1e-4)
    assert f["y"] + f["height"] / 2 == pytest.approx(0.42, abs=1e-4)
    assert 'viewBox="0 0 260 260"' in pivot_doc("<g/>", (1305.6, 453.6), (260, 260))


@pytest.mark.unit
def test_motion_presets_start_hidden_and_cue_sfx():
    m = motions.make({"preset": "drop_in"})
    assert m.keyframes[0]["opacity"] == 0 and m.keyframes[-1]["opacity"] == 1
    assert m.sfx == [(0.3, "pop")]
    assert motions.make({"preset": "jiggle", "count": 4}).keyframes[-1]["dx"] == 0


@pytest.mark.unit
def test_lint_flags_text_and_foreign_colour():
    bad = '<svg viewBox="0 0 1920 1080"><text>x</text><path d="M0,0 L10,10" stroke="#00ff00" stroke-width="8"/></svg>'
    errs = lint(bad, "bad")
    assert any("<text>" in e for e in errs) and any("colour" in e for e in errs)


@pytest.mark.integration
def test_build_example_storyboard(tmp_path):
    sb = json.loads((PACK / "examples" / "procrastination" / "storyboard.json").read_text(encoding="utf-8"))
    t = timing.estimate(sb["narration"], 55.0)
    r = build.build(sb, t, tmp_path, "files")
    assert len(r["shots"]) == 16 and r["warnings"] == []
    srt = (tmp_path / "captions.srt").read_text(encoding="utf-8")
    assert all(len(re.findall(r"[一-鿿]", line)) <= 14 for line in srt.splitlines() if not re.match(r"^[\d:, >-]+$", line))
    assert r["calls"][0]["tool"] == "add_clips" and all("color" in c for c in r["calls"][0]["args"]["clips"]) and r["shots"][-1]["start"] + r["shots"][-1]["dur"] == pytest.approx(55.5, abs=0.01)
    for f in (tmp_path / "layers").glob("*.svg"):
        assert lint(f.read_text(encoding="utf-8"), f.name) == []


@pytest.mark.integration
def test_build_inline_route_uses_add_svg(tmp_path):
    sb = json.loads((PACK / "examples" / "procrastination" / "storyboard.json").read_text(encoding="utf-8"))
    r = build.build(sb, None, tmp_path, "inline", scene=1)
    tools = [c["tool"] for c in r["calls"]]
    assert "add_svg" in tools and "add_overlay" not in tools
    assert r["shots"][0]["start"] == 0


@pytest.mark.unit
def test_element_layers_use_their_own_small_canvas():
    svg, frame, base = build.layer_doc(CV, {"name": "q", "elements": [{"prop": "question_mark", "x": 0.31, "y": 0.17}]})
    assert frame["width"] < 0.1 and frame["height"] < 0.2
    assert base == pytest.approx((frame["x"] + frame["width"] / 2, frame["y"] + frame["height"] / 2), abs=1e-5)
    assert 'data-canvas="1920x1080"' in svg and lint(svg, "q") == []


@pytest.mark.integration
def test_no_layer_file_is_as_large_as_the_video(tmp_path):
    sb = json.loads((PACK / "examples" / "procrastination" / "storyboard.json").read_text(encoding="utf-8"))
    build.build(sb, None, tmp_path, "files")
    for f in (tmp_path / "layers").glob("*.svg"):
        w, h = (float(v) for v in re.search(r'viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"', f.read_text()).groups())
        assert not (w >= 1900 and h >= 1070), f.name


# ---------- themes (v0.3) ----------
from engine import svgkit  # noqa: E402


@pytest.mark.integration
@pytest.mark.parametrize("style", ["A1-light", "A1-dark", "B1", "A2.1", "B3"])
def test_every_style_builds_and_lints(tmp_path, style):
    sb = json.loads((PACK / "examples" / "procrastination" / "storyboard.json").read_text(encoding="utf-8"))
    r = build.build(sb, None, tmp_path, "files", style=style)
    assert r["style"] == style and r["warnings"] == []
    th = svgkit.load_theme(style)
    assert r["calls"][0]["args"]["clips"][0]["color"] == th["colors"]["bg"]
    for f in (tmp_path / "layers").glob("*.svg"):
        assert lint(f.read_text(encoding="utf-8"), f.name) == [], f.name
    assert (tmp_path / "layers" / "_background.svg").exists() == bool(th["background"].get("pattern"))


@pytest.mark.unit
def test_theme_colours_and_variants():
    svgkit.set_theme("A2.1")
    fig = stickman.figure(CV, 0.3, 0.5)
    assert svgkit.color("shirt") in fig and svgkit.color("beanie") in fig
    svgkit.set_theme("B3")
    assert f'fill="{svgkit.color("ink")}"' in stickman.figure(CV, 0.3, 0.5)          # filled silhouette head
    svgkit.set_theme("B1")
    a = stickman.figure(CV, 0.3, 0.5, face="happy")
    assert a == stickman.figure(CV, 0.3, 0.5, face="happy")                          # wobble is deterministic
    svgkit.set_theme("A1-light")
    assert stickman.figure(CV, 0.3, 0.5, face="happy").count("<circle") == 1          # no faces in A1
