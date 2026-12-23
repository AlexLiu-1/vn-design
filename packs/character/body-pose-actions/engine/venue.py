"""Parkour venue: one data file -> plan map, side elevation along the route lane, and a facility table.

  python3 -m engine.venue scenarios/parkour/venue.json OUT_DIR

The same file feeds the timeline engine (side-view obstacles on the route lane), so the maps and the reference video
cannot disagree. Units are body heights (1 = 480 rig px = `unit_m` metres). The SVGs hold no text (labels are VN text
or the table), flat fills, no gradients; far side props stay darker than the figure.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from .library import Library
from .rig import BAND_STYLES, BODY_H, doc, figure_svg, inkify, load_tokens, place

PX = 90.0                     # map px per body height (plan and elevation share it, so x lines up)
MARGIN = 60.0
STATION_COLORS = {"vault": "#35C59A", "climb": "#FF9F5A", "leap": "#6CC8FF", "drop": "#FF7AA8", "roll": "#B58CFF"}
CLASS_FILL = (("low", 0.6, "#5F6C96"), ("mid", 1.0, "#7A86A8"), ("high", 99.0, "#A9B4D6"))
SHADOW, PAD, DIM = "#18213F", "#232F55", "#2F3C6E"
ROUTE = "#FFD86B"


def palette(tok: dict[str, Any] | None = None) -> dict[str, str]:
    """Colours of the plan drawing: the flat blues by default, or the design tokens' (so the skeleton style gets its greys)."""
    c = (tok or {}).get("colors", {})
    return {"pad": c.get("plan_pad", PAD), "shadow": c.get("plan_shadow", SHADOW), "dim": c.get("plan_dim", DIM),
            "low": c.get("plan_low", CLASS_FILL[0][2]), "mid": c.get("plan_mid", CLASS_FILL[1][2]), "high": c.get("plan_high", CLASS_FILL[2][2]),
            "border": c.get("plan_border", "#4A5A8A"), "rail": c.get("plan_rail", "#C9D2EA"), "zone": c.get("plan_zone", c.get("light", ROUTE)), "route": c.get("plan_route", ROUTE)}


def load(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def height_class(h: float) -> str:
    return next(name for name, top, _ in CLASS_FILL if h < top)


def fill_of(h: float) -> str:
    return next(c for _, top, c in CLASS_FILL if h < top)


def lane_hit(f: dict[str, Any], route: dict[str, Any]) -> bool:
    """Does the facility cover the route lane (so a side camera sees it in front of the runner)?"""
    lo, hi = route["lane_y"] - route["lane_half"], route["lane_y"] + route["lane_half"]
    if f["type"] in ("cylinder",):
        return f["y"] - f["r"] <= hi and f["y"] + f["r"] >= lo
    if f["type"] == "lwall":
        ys = [p[1] for p in f["pts"]]
        return min(ys) <= hi and max(ys) >= lo
    return f["h"] > 0 and f["y"] <= hi and f["y"] + f["d"] >= lo


def x_span(f: dict[str, Any]) -> tuple[float, float]:
    if f["type"] == "cylinder":
        return f["x"] - f["r"], f["x"] + f["r"]
    if f["type"] == "lwall":
        xs = [p[0] for p in f["pts"]]
        return min(xs) - f["t"] / 2, max(xs) + f["t"] / 2
    return f["x"], f["x"] + f["w"]


def on_route(venue: dict[str, Any]) -> list[dict[str, Any]]:
    """Facilities the side camera sees on the route lane: these become the engine's obstacles."""
    return [f for f in venue["facilities"] if f.get("h", 0) > 0 and f["type"] in ("box", "block", "deck", "slab", "lowwall")
            and lane_hit(f, venue["route"])]


def obstacles(venue: dict[str, Any]) -> list[dict[str, Any]]:
    return [{"id": f["id"], "type": f["type"], "x": f["x"], "w": f["w"], "h": f["h"], "y": f["y"], "d": f["d"], "name": f.get("name", "")}
            for f in on_route(venue)]


# ---- plan ---------------------------------------------------------------------------------------------------------

def _mp(x: float, y: float) -> tuple[float, float]:
    return MARGIN + x * PX, MARGIN / 2 + y * PX


def _rect(x: float, y: float, w: float, d: float, color: str) -> str:
    px, py = _mp(x, y)
    return f'<rect x="{px:.1f}" y="{py:.1f}" width="{w * PX:.1f}" height="{d * PX:.1f}" fill="{color}"/>'


def _plan_item(f: dict[str, Any], pal: dict[str, str]) -> str:
    t, h = f["type"], f.get("h", 0.0)
    col, off = (pal["low"] if h < 0.6 else pal["mid"] if h < 1.0 else pal["high"]), h * 12.0
    sh = pal["shadow"]
    if t in ("box", "block", "slab", "lowwall", "deck", "ramp"):
        px, py = _mp(f["x"], f["y"])
        w, d = f["w"] * PX, f["d"] * PX
        out = f'<rect x="{px + off:.1f}" y="{py + off:.1f}" width="{w:.1f}" height="{d:.1f}" fill="{sh}"/>'
        out += f'<rect x="{px:.1f}" y="{py:.1f}" width="{w:.1f}" height="{d:.1f}" fill="{col}"/>'
        if t == "ramp":                          # the high end is the lighter strip on the right
            out += f'<rect x="{px + w * 0.72:.1f}" y="{py:.1f}" width="{w * 0.28:.1f}" height="{d:.1f}" fill="{pal["high"]}"/>'
        if t == "deck":                          # four columns under the deck
            for cx, cy in ((0.12, 0.12), (0.88, 0.12), (0.12, 0.88), (0.88, 0.88)):
                out += f'<rect x="{px + w * cx - 6:.1f}" y="{py + d * cy - 6:.1f}" width="12" height="12" fill="{pal["dim"]}"/>'
        return out
    if t == "cylinder":
        cx, cy = _mp(f["x"], f["y"])
        r = f["r"] * PX
        return (f'<circle cx="{cx + off:.1f}" cy="{cy + off:.1f}" r="{r:.1f}" fill="{sh}"/>'
                f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="{col}"/>')
    if t == "lwall":
        pts = "L".join(f"{_mp(*p)[0]:.1f} {_mp(*p)[1]:.1f}" for p in f["pts"])
        d = "M" + pts
        sd = "M" + "L".join(f"{_mp(*p)[0] + off:.1f} {_mp(*p)[1] + off:.1f}" for p in f["pts"])
        w = f["t"] * PX
        return (f'<path d="{sd}" fill="none" stroke="{sh}" stroke-width="{w:.1f}" stroke-linejoin="miter"/>'
                f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{w:.1f}" stroke-linejoin="miter"/>')
    if t == "rail":
        px, py = _mp(f["x"], f["y"])
        w, d = f["w"] * PX, f["d"] * PX
        bars = "".join(f'<path d="M{px:.1f} {py + d * k:.1f}L{px + w:.1f} {py + d * k:.1f}" stroke="{pal["rail"]}" stroke-width="4"/>'
                       for k in (0.0, 1.0))
        posts = "".join(f'<circle cx="{px + w * a:.1f}" cy="{py + d * b:.1f}" r="7" fill="{pal["rail"]}"/>'
                        for a in (0.0, 1.0) for b in (0.0, 1.0))
        return f'<rect x="{px:.1f}" y="{py:.1f}" width="{w:.1f}" height="{d:.1f}" fill="none" stroke="{pal["dim"]}" stroke-width="2"/>{bars}{posts}'
    if t == "zone":
        px, py = _mp(f["x"], f["y"])
        return (f'<rect x="{px:.1f}" y="{py:.1f}" width="{f["w"] * PX:.1f}" height="{f["d"] * PX:.1f}" fill="none" '
                f'stroke="{pal["zone"]}" stroke-width="3" stroke-dasharray="14 10"/>')
    raise ValueError(f"unknown facility type {t!r}")


SHOT_COLORS = ("#FFD86B", "#6CC8FF", "#FF9F5A", "#35C59A", "#FF7AA8", "#B58CFF", "#E8EEF9", "#9AD66B")


def camera_marks(cameras: list[dict[str, Any]], y0: float) -> str:
    """One row per shot under the map: a bracket for the stretch a fixed camera sees (a dashed one for a truck), an arrow for the
    track a following camera covers. Colours match `cameras.md`; no text."""
    out = []
    for i, c in enumerate(cameras):
        col = SHOT_COLORS[i % len(SHOT_COLORS)]
        y = y0 + i * 16
        a, b = MARGIN + c["lo"] * PX, MARGIN + c["hi"] * PX
        if c["kind"] == "follow":
            out.append(f'<path d="M{a:.1f} {y:.1f}L{b:.1f} {y:.1f}" stroke="{col}" stroke-width="5" stroke-linecap="round"/>'
                       f'<path d="M{b - 12:.1f} {y - 8:.1f}L{b:.1f} {y:.1f}L{b - 12:.1f} {y + 8:.1f}" stroke="{col}" stroke-width="5" '
                       f'stroke-linecap="round" stroke-linejoin="round" fill="none"/>')
        else:
            dash = ' stroke-dasharray="10 8"' if c["kind"] == "truck" else ""
            out.append(f'<path d="M{a:.1f} {y - 7:.1f}L{a:.1f} {y + 7:.1f}M{a:.1f} {y:.1f}L{b:.1f} {y:.1f}M{b:.1f} {y - 7:.1f}L{b:.1f} {y + 7:.1f}" '
                       f'stroke="{col}" stroke-width="4"{dash} fill="none"/>')
    return "".join(out)


def plan_inner(venue: dict[str, Any], route_marks: bool = True, tok: dict[str, Any] | None = None) -> str:
    """The plan drawing (pad, facilities with their shadows, optionally the route and stations) at PX px per body height, the venue's
    left edge at x = MARGIN. The overhead shot reuses it under a transform."""
    sx, sy = venue["size"]["x"], venue["size"]["y"]
    pal = palette(tok)
    pad = _rect(0, 0, sx, sy, pal["pad"])
    pad += (f'<rect x="{MARGIN:.1f}" y="{MARGIN / 2:.1f}" width="{sx * PX:.1f}" height="{sy * PX:.1f}" fill="none" '
            f'stroke="{pal["border"]}" stroke-width="4"/>')
    order = sorted(venue["facilities"], key=lambda f: (f["type"] == "zone", f.get("h", 0)))
    items = "".join(_plan_item(f, pal) for f in reversed(order) if f["type"] == "zone") \
        + "".join(_plan_item(f, pal) for f in order if f["type"] != "zone")
    plan_w = (tok or {}).get("ink", {}).get("plan")                 # outline style: ink width in plan px
    if not route_marks:
        return inkify(pad + items, tok or {}, plan_w)
    r = venue["route"]
    ly = r["lane_y"]
    x0, y0 = _mp(r["start_x"], ly)
    x1, _ = _mp(r["end_x"], ly)
    rc = pal["route"]
    route = (f'<path d="M{x0:.1f} {y0:.1f}L{x1:.1f} {y0:.1f}" stroke="{rc}" stroke-width="6" stroke-linecap="round" '
             f'stroke-dasharray="2 16" fill="none"/>'
             f'<path d="M{x1 - 26:.1f} {y0 - 16:.1f}L{x1:.1f} {y0:.1f}L{x1 - 26:.1f} {y0 + 16:.1f}" stroke="{rc}" '
             f'stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
             f'<circle cx="{x0:.1f}" cy="{y0:.1f}" r="12" fill="{rc}"/>')
    dots = "".join(
        f'<circle cx="{_mp(s["x"], ly)[0]:.1f}" cy="{y0:.1f}" r="13" fill="{STATION_COLORS[s["kind"]]}" stroke="#F4FAFF" stroke-width="3"/>'
        for s in venue.get("stations", []))
    return inkify(pad + items, tok or {}, plan_w) + route + dots


def plan_svg(venue: dict[str, Any], cameras: list[dict[str, Any]] | None = None, tok: dict[str, Any] | None = None) -> str:
    sx, sy = venue["size"]["x"], venue["size"]["y"]
    W, H = MARGIN * 2 + sx * PX, MARGIN + sy * PX + (len(cameras) * 16 + 20 if cameras else 0)
    marks = camera_marks(cameras, MARGIN / 2 + sy * PX + 26) if cameras else ""
    return doc(W, H, plan_inner(venue, tok=tok) + marks, None)


# ---- elevation ----------------------------------------------------------------------------------------------------

def _eh(h: float) -> float:
    return h * PX


def _elev_item(f: dict[str, Any], base: float, lit: bool) -> str:
    t, h = f["type"], f.get("h", 0.0)
    if t == "zone" or h <= 0:
        return ""
    col = fill_of(h) if lit else DIM
    x0, x1 = x_span(f)
    a, b = MARGIN + x0 * PX, MARGIN + x1 * PX
    top = base - _eh(h)
    if t == "ramp":
        return f'<path d="M{a:.1f} {base:.1f}L{b:.1f} {top:.1f}L{b:.1f} {base:.1f}Z" fill="{col}"/>'
    if t == "cylinder":
        return f'<rect x="{a:.1f}" y="{top:.1f}" width="{b - a:.1f}" height="{_eh(h):.1f}" fill="{col}"/>'
    if t == "rail":
        bar = f'<path d="M{a:.1f} {top:.1f}L{b:.1f} {top:.1f}" stroke="{col if lit else DIM}" stroke-width="6" stroke-linecap="round"/>'
        posts = "".join(f'<path d="M{p:.1f} {top:.1f}L{p:.1f} {base:.1f}" stroke="{col if lit else DIM}" stroke-width="5"/>' for p in (a, b))
        return bar + posts
    if t == "deck":                              # deck slab on columns: thin top, columns below
        slab = f'<rect x="{a:.1f}" y="{top:.1f}" width="{b - a:.1f}" height="{_eh(0.12):.1f}" fill="{col}"/>'
        cols = "".join(f'<rect x="{p - 7:.1f}" y="{top:.1f}" width="14" height="{_eh(h):.1f}" fill="{DIM if lit else SHADOW}"/>'
                       for p in (a + 10, b - 10))
        return cols + slab
    return f'<rect x="{a:.1f}" y="{top:.1f}" width="{b - a:.1f}" height="{_eh(h):.1f}" fill="{col}"/>'


def elevation_svg(venue: dict[str, Any], lib: Library, tok: dict[str, Any]) -> str:
    sx = venue["size"]["x"]
    W = MARGIN * 2 + sx * PX
    top_h = 1.7                                    # room above the tallest facility (body heights)
    H = _eh(top_h) + 50
    base = H - 30
    ids = {f["id"] for f in on_route(venue)}
    far = "".join(_elev_item(f, base, False) for f in venue["facilities"] if f["id"] not in ids)
    near = "".join(_elev_item(f, base, True) for f in venue["facilities"] if f["id"] in ids)
    ground = f'<path d="M0 {base:.1f}L{W:.1f} {base:.1f}" stroke="{tok["colors"].get("course_line", tok["colors"]["ground"])}" stroke-width="6"/>'
    ruler = "".join(
        f'<path d="M{MARGIN - 40:.1f} {base - _eh(k * 0.5):.1f}L{MARGIN - (24 if k % 2 else 12):.1f} {base - _eh(k * 0.5):.1f}" '
        f'stroke="#8D99BD" stroke-width="3"/>' for k in range(1, int(top_h / 0.5) + 1))
    ruler += f'<path d="M{MARGIN - 40:.1f} {base:.1f}L{MARGIN - 40:.1f} {base - _eh(1.5):.1f}" stroke="#8D99BD" stroke-width="3"/>'
    pl = place(lib.pose("stand", "side"), "side", lib.body, 0.0, 0.0)
    fig = f'<g transform="translate({MARGIN + venue["route"]["start_x"] * PX:.1f} {base:.1f}) scale({PX / BODY_H:.4f})">{figure_svg(pl, lib.body, tok)}</g>'
    stations = "".join(
        f'<circle cx="{MARGIN + s["x"] * PX:.1f}" cy="{base + 16:.1f}" r="10" fill="{STATION_COLORS[s["kind"]]}"/>'
        for s in venue.get("stations", []))
    floor_c = tok["colors"].get("course_floor")
    strip = (f'<rect x="0" y="{base:.1f}" width="{W:.1f}" height="34" fill="{floor_c}"/>'
             if floor_c and tok.get("render_style", "flat") in BAND_STYLES else "")   # the ground under the line, the colour the cameras show
    return doc(W, H, far + near + strip + ground + ruler + fig + stations, None)


def table_md(venue: dict[str, Any]) -> str:
    u = float(venue["unit_m"])
    r = venue["route"]
    lines = ["# Venue facility table (unit: body height = %.2f m)" % u, "",
             f"Venue {venue['size']['x'] * u:.1f} m × {venue['size']['y'] * u:.1f} m; the route runs along the x axis, the lane lateral position is y = {r['lane_y']}.", "",
             "| ID | Type | Name | x (body heights) | Size w × d × h (m) | Height class | On the route |", "|---|---|---|---|---|---|---|"]
    ids = {f["id"] for f in on_route(venue)}
    for f in venue["facilities"]:
        if f["type"] == "cylinder":
            size = f"diameter {2 * f['r'] * u:.2f} × height {f['h'] * u:.2f}"
            x = f"{f['x']:g}"
        elif f["type"] == "lwall":
            size = f"thickness {f['t'] * u:.2f} × height {f['h'] * u:.2f} (polyline, {len(f['pts'])} points)"
            x = f"{x_span(f)[0]:g}–{x_span(f)[1]:g}"
        else:
            size = f"{f['w'] * u:.2f} × {f['d'] * u:.2f} × {f['h'] * u:.2f}"
            x = f"{f['x']:g}–{f['x'] + f['w']:g}"
        cls = height_class(f.get("h", 0.0)) if f.get("h", 0) > 0 else "—"
        lines.append(f"| {f['id']} | {f['type']} | {f.get('name', '')} | {x} | {size} | {cls} | {'yes' if f['id'] in ids else ''} |")
    lines += ["", "## Action stations on the route", "", "| x (body heights) | Action | Description |", "|---|---|---|"]
    for s in venue.get("stations", []):
        lines.append(f"| {s['x']:g} | {s['kind']} | {s['name']} |")
    lines += ["", "Height class: low < 0.6 body heights (about 1.05 m), mid 0.6–1.0, high ≥ 1.0 (about 1.75 m and up)."]
    return "\n".join(lines) + "\n"


def cameras_md(cameras: list[dict[str, Any]], unit: float) -> str:
    kinds = {"follow": "follow (arrow = the stretch the camera travels)", "static": "fixed (bracket = the stretch in frame)", "truck": "truck (dashed bracket = the stretch the truck sweeps)"}
    lines = ["# Cameras and positions", "", "One row per shot under the plan (top to bottom = shot 1...n), colours as in the table below; range in metres along the route, 0 = left end of the venue.", "",
             "| Shot | Colour | Type | Coverage (m) | Notes |", "|---|---|---|---|---|"]
    for i, c in enumerate(cameras):
        lines.append(f"| {i + 1} | {SHOT_COLORS[i % len(SHOT_COLORS)]} | {kinds[c['kind']]} | {c['lo'] * unit:.1f}–{c['hi'] * unit:.1f} | {c.get('title', '')} |")
    return "\n".join(lines) + "\n"


def write_layout(venue: dict[str, Any], lib: Library, tok: dict[str, Any], out: Path, cameras: list[dict[str, Any]] | None = None) -> None:
    out.mkdir(parents=True, exist_ok=True)
    (out / "plan.svg").write_text(plan_svg(venue, cameras, tok), encoding="utf-8")
    (out / "elevation.svg").write_text(elevation_svg(venue, lib, tok), encoding="utf-8")
    md = table_md(venue)
    if cameras:
        md += "\n" + cameras_md(cameras, float(venue["unit_m"]))
    (out / "venue.md").write_text(md, encoding="utf-8")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("venue")
    ap.add_argument("out")
    a = ap.parse_args(argv)
    venue = load(Path(a.venue))
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    lib, tok = Library(), load_tokens()
    write_layout(venue, lib, tok, out)
    print(f"plan.svg, elevation.svg, venue.md -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
