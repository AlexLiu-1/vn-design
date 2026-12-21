"""Blocking scenes: several people, a moving vehicle with doors and a building, in the pillar style (position, route, timing, camera).

  python3 -m engine.blocking scenarios/taxi-pickup/timeline.json OUT_DIR [--video] [--style pillar]

The ordinary timeline engine has ONE figure per timeline. A blocking scene has any number of actors, each a pillar (the greybox taken to
the extreme, see engine/greybox.py), and props that move: a taxi that drives off and whose doors open and close, a hotel front. Everything is a set
of keyframes in seconds; numbers are rig px at scale 1 (one body height = 480 px), x to the right, y up is negative, the floor is y = 0.

  actors[].keys   t, x (world) or rx (relative to the taxi), mode walk | stand, facing +1 | -1, sit 0..1 (0 standing, 1 seated: the pillar gets shorter and
                  stands on the seat), layer front | inside (inside = drawn inside the taxi, seen through its windows and open doors); numbers are
                  interpolated, mode / facing / layer hold their value until the next key that sets them; `ease` on a key shapes the move that ends there.
  taxi.x, taxi.doors.front / rear   [t, value] keyframes (door 0 = closed, 1 = open).
  beats           [{t0, t1, en}] the story, copied into script.md.

LIMITS: it is a blocking tool. Pillars show where people are, which way they face, how fast they move and when; they show NO limb movement (see
greybox.LIMITS_EN). Only the pillar style is drawn; other styles would need seated poses and a body that fits the seats.
"""
from __future__ import annotations

import argparse
import json
import logging
import math
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

from . import render
from .cast import Cast, describe_spec
from .greybox import LIMITS_EN, _poly, pillar_axis, pillar_between, prism, segment_quad
from .library import sample
from .rig import doc, load_tokens, place

log = logging.getLogger("blocking")

SEAT_K = 0.50            # a seated person's height as a share of the standing height
ENTER_DEG = 68.0         # how far a door swings open

# the taxi, in its own px: rear bumper at x = 0, facing right, tyres on y = 0
TAXI_L = 1400.0
ROOF, BELT, SILL = -440.0, -255.0, -75.0
REAR_DOOR, FRONT_DOOR = (330.0, 660.0), (700.0, 1040.0)
TAXI_COL = {"body": "#E6B422", "side": "#A8841A", "top": "#F2CF5E", "glass": "#2C2F31", "seat": "#4A4D50", "tyre": "#1F2123", "sign": "#EDEDED",
            "sign_side": "#B5B7B8", "tail": "#8E2B22", "lamp": "#F4E3A0", "gap": "#7A5E12"}


# --- keyframes -------------------------------------------------------------------------------------------------------------------

def _ease(k: float, kind: str | None) -> float:
    if kind == "in":
        return k * k
    if kind == "out":
        return 1 - (1 - k) * (1 - k)
    if kind == "inout":
        return 3 * k * k - 2 * k * k * k
    return k


def value(keys: list[dict[str, Any]], t: float, field: str, default: float = 0.0) -> float:
    """A number field at time t: linear (or eased) between the keys that set it, held before the first and after the last."""
    ks = sorted((k for k in keys if field in k), key=lambda k: k["t"])
    if not ks:
        return default
    if t <= ks[0]["t"]:
        return float(ks[0][field])
    for a, b in zip(ks, ks[1:]):
        if a["t"] <= t <= b["t"]:
            span = (b["t"] - a["t"]) or 1.0
            return float(a[field]) + (float(b[field]) - float(a[field])) * _ease((t - a["t"]) / span, b.get("ease"))
    return float(ks[-1][field])


def held(keys: list[dict[str, Any]], t: float, field: str, default: Any) -> Any:
    """A choice field (mode, facing, layer): the value of the last key at or before t that sets it."""
    out = default
    for k in sorted(keys, key=lambda k: k["t"]):
        if k["t"] <= t + 1e-9 and field in k:
            out = k[field]
    return out


def taxi_x(sc: dict[str, Any], t: float) -> float:
    return _pairs(sc["taxi"]["x"], t)


def _pairs(keys: list[list[Any]], t: float) -> float:
    """[t, value] keyframes (an optional third item is the ease of the move that ends there)."""
    return value([{"t": k[0], "v": k[1], "ease": k[2] if len(k) > 2 else None} for k in keys], t, "v")


def track(sc: dict[str, Any], keys: list[dict[str, Any]], t: float) -> float:
    """World x along keys that each give `x` (world) or `rx` (relative to the taxi): between two keys that are both relative the point rides along with the
    taxi; otherwise the keys' world positions are interpolated. Used for the actors and for the camera."""
    ks = sorted(keys, key=lambda k: k["t"])

    def world(k: dict[str, Any]) -> float:
        return float(k["x"]) if "x" in k else taxi_x(sc, k["t"]) + float(k["rx"])

    if t <= ks[0]["t"]:
        return world(ks[0])
    for p, q in zip(ks, ks[1:]):
        if p["t"] <= t <= q["t"]:
            k = _ease((t - p["t"]) / ((q["t"] - p["t"]) or 1.0), q.get("ease"))
            if "rx" in p and "rx" in q:
                return taxi_x(sc, t) + float(p["rx"]) + (float(q["rx"]) - float(p["rx"])) * k
            return world(p) + (world(q) - world(p)) * k
    last = ks[-1]
    return taxi_x(sc, t) + float(last["rx"]) if "rx" in last else float(last["x"])


def actor_x(sc: dict[str, Any], a: dict[str, Any], t: float) -> float:
    """World x of an actor at time t."""
    return track(sc, a["keys"], t)


def num(spec: Any, t: float, default: float = 0.0) -> float:
    """A number that is either constant or a list of [t, value] keyframes."""
    if spec is None:
        return default
    return _pairs(spec, t) if isinstance(spec, list) else float(spec)


def shots_of(sc: dict[str, Any]) -> list[dict[str, Any]]:
    """The shots, in order (a scene without `shots` is one fixed side shot)."""
    return sc.get("shots") or [{"id": 1, "t0": 0.0, "t1": float(sc["duration"]), "view": "side", "scale": sc.get("scale", 0.7), "gy": sc.get("ground_y", 0.84),
                                "cx": [{"t": 0.0, "x": sc.get("cx", 1371)}]}]


def shot_at(sc: dict[str, Any], t: float) -> dict[str, Any]:
    out = shots_of(sc)[0]
    for sh in shots_of(sc):
        if float(sh["t0"]) <= t + 1e-9:
            out = sh
    return out


# --- drawing -------------------------------------------------------------------------------------------------------------------

def _rect(x0: float, y0: float, x1: float, y1: float, color: str) -> str:
    return _poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], color)


def _box(x0: float, y0: float, x1: float, y1: float, front: str, side: str, top: str | None, gb: dict[str, Any]) -> str:
    return prism([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], x1 - x0, front, side, top, gb)


def hotel_svg(tok: dict[str, Any], x0: float, x1: float) -> str:
    """The hotel front: a tall dark block with a dark glass doorway, a canopy over it, a sign block and rows of windows."""
    c, gb = tok["colors"], tok["greybox"]
    wall, win, glass = c["box_high"], c["box_top"], c["box_leg"]
    out = _box(x0, -1600, x1, 0, wall, c["box_leg"], None, {**gb, "depth_max": 70})
    for row in (-1250, -950, -650):
        for k in range(int((x1 - x0 - 120) // 200)):
            wx = x0 + 70 + k * 200
            if 520 <= wx + 140 and wx <= 820:        # leave the doorway column free
                continue
            out += _rect(wx, row, wx + 140, row + 170, win)
    door0, door1 = 560.0, 800.0
    out += _rect(door0, -360, door1, 0, glass)
    out += _rect(door0 + 110, -360, door0 + 130, 0, c["box_mid"])                        # the door's middle bar
    out += _box(door0 - 90, -430, door1 + 90, -385, c["box_top"], c["box_leg"], c["box_top"], gb)   # the canopy
    out += _box(door0 - 20, -560, door1 + 20, -470, TAXI_COL["lamp"], TAXI_COL["side"], TAXI_COL["top"], gb)   # the sign block (no text)
    return out


def taxi_parts(tok: dict[str, Any], doors: dict[str, float]) -> tuple[str, str]:
    """(inside, body): what is drawn before the people inside it (its back panel and seats) and after them (the body with its window holes, wheels, roof
    sign and open doors), in taxi px."""
    gb = tok["greybox"]
    k = TAXI_COL
    inside = _rect(REAR_DOOR[0], ROOF + 25, FRONT_DOOR[1], SILL, k["glass"])
    inside += _rect(350, -150, 600, SILL, k["seat"]) + _rect(350, -270, 395, SILL, k["seat"])          # rear seat and its back
    inside += _rect(800, -150, 1000, SILL, k["seat"]) + _rect(950, -270, 1000, SILL, k["seat"])        # front seat and its back
    body = ""
    body += _box(0, BELT, REAR_DOOR[0], -45, k["body"], k["side"], k["top"], gb)                 # the boot
    body += _box(FRONT_DOOR[1], BELT, TAXI_L, -45, k["body"], k["side"], k["top"], gb)           # the bonnet
    body += _rect(REAR_DOOR[0], SILL, FRONT_DOOR[1], -45, k["body"])                              # the sill under the doors
    for name, (x0, x1) in (("rear", REAR_DOOR), ("front", FRONT_DOOR)):
        d = doors.get(name, 0.0)
        if d < 0.02:
            body += _rect(x0, BELT, x1, SILL, k["body"]) + _rect(x0, BELT, x0 + 5, SILL, k["gap"]) + _rect(x1 - 5, BELT, x1, SILL, k["gap"])
    body += _box(300, ROOF, 1080, ROOF + 25, k["body"], k["side"], k["top"], gb)                 # the roof
    for x0, x1 in ((300, 350), (640, 700), (1040, 1080)):                                           # C, B and A pillars
        body += _rect(x0, ROOF, x1, SILL if x0 == 640 else BELT, k["body"])
    for x0, x1 in ((200, 340), (1060, 1200)):                                                       # wheels (blocky)
        body += _box(x0, -140, x1, 0, k["tyre"], "#101213", None, gb)
    body += _box(600, ROOF - 50, 800, ROOF, k["sign"], k["sign_side"], k["sign"], gb)             # the roof sign
    body += _rect(TAXI_L - 12, -215, TAXI_L, -170, k["lamp"]) + _rect(0, -215, 12, -170, k["tail"])
    for name, (x0, x1) in (("rear", REAR_DOOR), ("front", FRONT_DOOR)):
        d = doors.get(name, 0.0)
        if d >= 0.02:                                                                               # an open door: a strip at its front edge, foreshortened
            a = math.radians(ENTER_DEG * min(d, 1.0))
            hx, free = x1, x1 - (x1 - x0) * math.cos(a)
            body += _poly([(hx, ROOF + 25), (free, ROOF + 25 + 45 * math.sin(a)), (free, SILL + 75 * math.sin(a)), (hx, SILL)], k["side"])
            body += _poly([(hx, ROOF + 25), (free + 6, ROOF + 25 + 45 * math.sin(a) + 6), (free + 6, SILL + 75 * math.sin(a) - 6), (hx, SILL - 6)], k["body"])
    return inside, body


def actor_svg(sc: dict[str, Any], cast: Cast, a: dict[str, Any], t: float) -> tuple[str, str]:
    """(layer, svg) of one actor at time t, in world px."""
    keys = a["keys"]
    lib, tok = cast.pair(a.get("character"))
    x = actor_x(sc, a, t)
    facing = float(held(keys, t, "facing", 1.0))
    mode = str(held(keys, t, "mode", "stand"))
    sit = min(max(value(keys, t, "sit", 0.0), 0.0), 1.0)
    layer = str(held(keys, t, "layer", "front"))
    if mode == "walk":
        act = lib.action("walk")
        u = (t / act.default_sec + float(a.get("phase", 0.0))) % 1.0
        pl = place(sample(act, u), "side", lib.body, 0.0, 0.0, sign=facing)
    else:
        pl = place(sample(lib.action("stand"), 0.0), "side", lib.body, 0.0, 0.0, sign=facing)
    b, top = pillar_axis(pl, lib.body, tok)
    length = math.hypot(top[0] - b[0], top[1] - b[1])
    length *= 1.0 - sit * (1.0 - SEAT_K)                                       # a seated pillar is shorter and stands on the seat
    ux, uy = (top[0] - b[0]), (top[1] - b[1])
    n = math.hypot(ux, uy) or 1.0
    seat_y = float(a.get("seat_y", 125.0)) * sit
    b2 = (b[0], b[1] - seat_y)
    t2 = (b2[0] + ux / n * length, b2[1] + uy / n * length)
    return layer, f'<g transform="translate({x:.1f} 0)">{pillar_between(b2, t2, "side", facing, tok)}</g>'


def side_frame(sc: dict[str, Any], cast: Cast, tok: dict[str, Any], t: float, shot: dict[str, Any]) -> str:
    """A side view with the shot's camera: centre x, scale and the height of the floor line may all move."""
    W, H = sc["canvas"]
    s = num(shot.get("scale"), t, 0.7)
    gy = num(shot.get("gy"), t, 0.84) * H
    cx = track(sc, shot["cx"], t) if shot.get("cx") else (W / s) / 2
    x_lo, x_hi = cx - W / (2 * s), cx + W / (2 * s)
    c, gb = tok["colors"], tok["greybox"]
    tx = taxi_x(sc, t)
    doors = {name: _pairs(keys, t) for name, keys in sc["taxi"].get("doors", {}).items()}
    inside_back, body = taxi_parts(tok, doors)
    parts: dict[str, list[str]] = {"inside": [], "front": []}
    for a in sc["actors"]:
        layer, svg = actor_svg(sc, cast, a, t)
        parts.setdefault(layer, []).append(svg)
    floor_h = max((H - gy) / s + 50, 60.0)
    step = float(gb.get("grid_step", 220))
    grid = "".join(f"M{k * step:g} 0L{k * step:g} {floor_h:g}" for k in range(math.floor(x_lo / step), math.ceil(x_hi / step) + 1))
    world = (f'<rect x="{x_lo - 100:g}" y="0" width="{x_hi - x_lo + 200:g}" height="{floor_h:g}" fill="{c["floor"]}"/>'
             f'<path d="{grid}" stroke="{gb["grid"]}" stroke-width="3" fill="none"/>'
             f'<path d="M{x_lo - 100:g} 0L{x_hi + 100:g} 0" stroke="{c["ground"]}" stroke-width="4"/>'
             + hotel_svg(tok, -300, float(sc.get("hotel", {}).get("x1", 900)))
             + f'<g transform="translate({tx:.1f} 0)">{inside_back}</g>' + "".join(parts["inside"])
             + f'<g transform="translate({tx:.1f} 0)">{body}</g>' + "".join(parts["front"]))
    return doc(W, H, f'<g transform="translate({W / 2 - cx * s:g} {gy:g}) scale({s:g})">{world}</g>', c["background"])


def taxi_rear_svg(sc: dict[str, Any], cast: Cast, tok: dict[str, Any]) -> str:
    """The taxi seen from behind (centred on x = 0, tyres on y = 0, taxi px): a flat rear face with its extruded side, the rear window with the four people's heads
    over the seat backs, tail lights, plate, roof sign. The people are drawn as pillars seen from behind (no visor)."""
    gb = tok["greybox"]
    k = TAXI_COL
    out = _box(-240, -255, 240, -45, k["body"], k["side"], k["top"], gb)                                  # the lower body
    out += _rect(-240, -75, 240, -45, k["gap"])                                                            # the bumper
    out += _rect(-215, -415, 215, -255, k["glass"])                                                         # the rear window opening
    seats = {"driver": (-105, -125, SEAT_K), "father": (105, -125, SEAT_K), "mother": (-55, -125, SEAT_K), "son": (60, -125, SEAT_K)}
    order = ["driver", "father", "mother", "son"]                                                           # far to near
    standing = {}
    for a in sc["actors"]:
        lib, tk = cast.pair(a.get("character"))
        pl = place(sample(lib.action("stand"), 0.0), "side", lib.body, 0.0, 0.0)
        bb, tt = pillar_axis(pl, lib.body, tk)
        standing[a["id"]] = (tk, math.hypot(tt[0] - bb[0], tt[1] - bb[1]))
    for name in order:
        if name not in standing:
            continue
        tk, length = standing[name]
        x, y0, kk = seats[name]
        small = {**tk, "pillar": {**tk["pillar"], "w": float(tk["pillar"]["w"]) * 0.5}}
        out += pillar_between((x, y0), (x, y0 - length * kk), "back", 1.0, small)
    out += _box(-240, -440, 240, -415, k["body"], k["side"], k["top"], gb)                                  # the roof edge
    for x0, x1 in ((-240, -215), (215, 240)):
        out += _rect(x0, -440, x1, -255, k["body"])                                                         # the side pillars
    out += _box(-90, -490, 90, -440, k["sign"], k["sign_side"], k["sign"], gb)                              # the roof sign
    out += _rect(-232, -232, -170, -182, k["tail"]) + _rect(170, -232, 232, -182, k["tail"])                # the tail lights
    out += _rect(-55, -150, 55, -105, k["sign"]) + _rect(-45, -140, 45, -115, k["gap"])                    # the plate
    for x0, x1 in ((-228, -150), (150, 228)):
        out += _box(x0, -45, x1, 0, k["tyre"], "#101213", None, gb)                                          # the tyres under the body
    return out


def rear_frame(sc: dict[str, Any], cast: Cast, tok: dict[str, Any], t: float, shot: dict[str, Any]) -> str:
    """The taxi drives away from the camera down a road: a camera behind it (at the hotel), a horizon, a road with lane lines and a dashed centre line, the hotel
    wall receding at the left. Sizes are focal / distance, the pinhole model the other perspective shots use."""
    W, H = sc["canvas"]
    c, gb = tok["colors"], tok["greybox"]
    hz = float(shot.get("horizon", 0.40)) * H
    f, xc, ch = float(shot.get("focal", 2200)), float(shot.get("cam_x", 700)), float(shot.get("cam_h", 170))
    d = max(taxi_x(sc, t) - xc, 50.0)
    s = f / d
    gy = hz + ch * s
    vpx = W / 2
    out = f'<rect x="0" y="{hz:g}" width="{W}" height="{H - hz:g}" fill="{c["floor"]}"/>' + f'<path d="M0 {hz:g}L{W} {hz:g}" stroke="{c["ground"]}" stroke-width="4"/>'
    for sx in (0.10, 0.90):                                                                               # the road edges
        out += f'<path d="M{vpx:g} {hz:g}L{W * sx:g} {H}" stroke="{gb["grid"]}" stroke-width="5"/>'
    for kk in range(16):                                                                                  # the dashed centre line
        dn = 300 * (1.32 ** kk)
        df = dn + 140
        yn, yf = hz + ch * f / dn, hz + ch * f / df
        wn, wf = 16 * f / dn, 16 * f / df
        out += _poly([(vpx - wf, yf), (vpx + wf, yf), (vpx + wn, yn), (vpx - wn, yn)], c["box_top"])
    wall_top, wall_bot, xf = hz - 0.62 * H, hz + 0.62 * H, 0.30 * W                                       # the hotel wall at the left, receding to the vanishing point

    def at(x: float, frac: float) -> tuple[float, float]:
        k = (vpx - x) / vpx
        top, bot = hz + (wall_top - hz) * k, hz + (wall_bot - hz) * k
        return (x, top + (bot - top) * frac)

    out += _poly([at(0, 0), at(xf, 0), at(xf, 1), at(0, 1)], c["box_high"])
    for r0 in (0.10, 0.34, 0.58):
        for a0 in (0.02, 0.09, 0.16, 0.23):
            xa, xb = a0 * W, (a0 + 0.045) * W
            out += _poly([at(xa, r0), at(xb, r0), at(xb, r0 + 0.16), at(xa, r0 + 0.16)], c["box_top"])
    out += _poly([at(0.02 * W, 0.78), at(0.26 * W, 0.78), at(0.26 * W, 0.86), at(0.02 * W, 0.86)], TAXI_COL["lamp"])    # the sign band
    out += f'<g transform="translate({vpx:g} {gy:g}) scale({s:g})">{taxi_rear_svg(sc, cast, tok)}</g>'
    return doc(W, H, out, c["background"])


def frame_svg(sc: dict[str, Any], cast: Cast, tok: dict[str, Any], t: float) -> str:
    shot = shot_at(sc, t)
    if shot.get("view") == "rear":
        return rear_frame(sc, cast, tok, t, shot)
    return side_frame(sc, cast, tok, t, shot)


# --- the script ----------------------------------------------------------------------------------------------------------------

def script_text(sc: dict[str, Any], cast: Cast, style: str) -> str:
    total = float(sc["duration"])
    w, h = sc["canvas"]
    lines = [f"# Blocking script ({total:g} s, {int(w)}x{int(h)}, {len(sc.get('shots') or [1])} shots)", ""]
    if style == "pillar":
        lines += [LIMITS_EN, ""]
    lines += ["## Cast", ""]
    for a in sc["actors"]:
        spec = cast.specs[cast.resolve(a.get("character"))]
        lines.append(f"- {a.get('name_en', a['id'])}: {describe_spec(spec, style)}")
    lines += ["", "## Scene", "", sc["scene"]["en"], ""]
    if sc.get("shots"):
        lines += ["## Shot list (hard cuts)", ""]
        for sh in sc["shots"]:
            lines.append(f"- Shot {sh['id']} ({sh['t0']:g}-{sh['t1']:g}s) {sh['title_en']}: {sh['en']}")
        lines.append("")
    lines += ["## Timeline", ""]
    for b in sc["beats"]:
        lines.append(f"- {b['t0']:g}-{b['t1']:g}s: {b['en']}")
    return "\n".join(lines) + "\n"


# --- build ---------------------------------------------------------------------------------------------------------------------

def load(path: Path) -> dict[str, Any]:
    sc = json.loads(path.read_text(encoding="utf-8"))
    for key in ("canvas", "fps", "duration", "taxi", "actors", "beats", "scene"):
        if key not in sc:
            raise ValueError(f"{path}: missing {key!r}")
    return sc  # type: ignore[no-any-return]


def build(sc: dict[str, Any], out: Path, style: str, video: bool) -> Path | None:
    if style != "pillar":
        raise ValueError("blocking scenes are drawn in the pillar style only (seated bodies for the other styles are not built)")
    cast = Cast(style)
    tok = load_tokens(style=style)
    out.mkdir(parents=True, exist_ok=True)
    (out / "script.md").write_text(script_text(sc, cast, style), encoding="utf-8")
    log.warning("PILLAR STYLE: %s", LIMITS_EN)
    if not video:
        return None
    render.require_video_tools()
    fps, total = int(sc["fps"]), float(sc["duration"])
    frames = out / "_frames"
    shutil.rmtree(frames, ignore_errors=True)
    frames.mkdir(parents=True)
    svgs = []
    for k in range(round(total * fps)):
        p = frames / f"f{k:05d}.svg"
        p.write_text(frame_svg(sc, cast, tok, k / fps), encoding="utf-8")
        svgs.append(p)
    png = out / "_png"
    shutil.rmtree(png, ignore_errors=True)
    render.rasterize_square(svgs, png, 1280)
    mp4 = out / "reference.mp4"
    w, h = sc["canvas"]
    render.encode_mp4(png, "f%05d.png", fps, w / h, mp4)
    if sc.get("shots"):                                                      # one clip per shot, cut by frame number (so none takes a frame of the next)
        (out / "clips").mkdir(exist_ok=True)
        info = []
        for sh in sc["shots"]:
            a = math.ceil(float(sh["t0"]) * fps - 1e-6)
            e = min(math.ceil(float(sh["t1"]) * fps - 1e-6), round(total * fps)) - 1
            clip = out / "clips" / f"shot{int(sh['id']):02d}.mp4"
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(mp4), "-vf", f"select=between(n\\,{a}\\,{e}),setpts=N/({fps}*TB)",
                            "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", str(clip)], check=True)
            info.append({"shot": sh["id"], "title": sh["title_en"], "start": float(sh["t0"]), "end": float(sh["t1"]), "frames": [a, e], "clip": f"clips/{clip.name}"})
        (out / "shots.json").write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding="utf-8")
    shutil.rmtree(frames, ignore_errors=True)
    shutil.rmtree(png, ignore_errors=True)
    return mp4


def main(argv: list[str]) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("timeline")
    ap.add_argument("out")
    ap.add_argument("--video", action="store_true", help="render reference.mp4 locally")
    ap.add_argument("--style", default="pillar")
    a = ap.parse_args(argv)
    mp4 = build(load(Path(a.timeline)), Path(a.out).resolve(), a.style, a.video)
    if mp4:
        log.info("video -> %s", mp4)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
