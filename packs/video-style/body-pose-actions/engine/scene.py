"""The world around the figure: ground, runway, car, chair, perspective runway; full frames and VN world items."""
from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from .library import Library
from .rig import BAND_STYLES, GREY_STYLES, CAR_FRONT_BODY, CAR_FRONT_W, CAR_H, CAR_LEN, car_front_svg, car_svg, chair_svg, doc, figure_svg, ground_svg, inkify, place
from .timeline import BODY_H, CAR_LEN_H, Box, Resolved, cam_x_at, chair_group, frame_at

TICK = 200.0   # world px between ground marks (follow camera), scaled with the figure


def _screen(tok: dict) -> float | None:
    """Ink width in screen px (outline style), for things drawn directly in canvas px."""
    return (tok.get("ink") or {}).get("screen")


def tick_elements(xs: list[float], y: float, tok: dict, style: str) -> str:
    """Ground marks under the line (they scroll with the world so travel is visible): ticks, or runway lights."""
    c, gw = tok["colors"], tok["stroke"]["ground"]
    if style == "runway":
        return "".join(f'<circle cx="{x:.1f}" cy="{y + tok["stroke"]["deck"] / 2:g}" r="5" fill="{c["light"]}"/>' for x in xs)
    if tok.get("render_style") in GREY_STYLES:             # tile lines across the whole floor band (they scroll with the world)
        gb = tok["greybox"]
        d = "".join(f"M{x:.1f} {y:g}L{x:.1f} {y + float(gb['grid_depth']):g}" for x in xs)
        return f'<path d="{d}" stroke="{gb["grid"]}" stroke-width="{gb["grid_w"]}" fill="none"/>'
    d = "".join(f"M{x:.1f} {y + 14:g}L{x:.1f} {y + 34:g}" for x in xs)
    return f'<path d="{d}" stroke="{c["ground"]}" stroke-width="{gw}" stroke-linecap="round"/>'


def ticks_path(rs: Resolved, cam: float, y: float, x_lo: float, x_hi: float, tok: dict) -> str:
    step = TICK * rs.scale
    k0 = math.floor((x_lo + cam) / step)
    xs = [k * step - cam for k in range(k0, math.ceil((x_hi + cam) / step) + 1)]
    return tick_elements([x for x in xs if x_lo - 5 <= x <= x_hi + 5], y, tok, rs.ground_style)


def cam_at(rs: Resolved, x: float, t: float = 0.0) -> float:
    """Camera offset in world px at shot time t: follows the model, or trucks along (pan), or stands still."""
    if rs.camera == "follow":
        return x - rs.canvas[0] * rs.follow_x
    if rs.pan:
        return rs.pan[0] + (rs.pan[1] - rs.pan[0]) * min(max(t / rs.total, 0.0), 1.0)
    return 0.0


def box_extrusion(tok: dict, b: Box, scale: float) -> tuple[float, float]:
    """(dx, dy) of the back face of a side-view obstacle in the greybox style (up and to the right, like the figure's boxes); (0, 0) in the other styles."""
    if tok.get("render_style") not in GREY_STYLES:
        return 0.0, 0.0
    gb = tok["greybox"]
    h = b.h * BODY_H * scale
    dx = min(max(float(gb["depth_k"]) * 0.8 * min(b.w, h), 10 * scale), 70 * scale)
    return dx, -float(gb["depth_up"]) * dx


def box_inner(tok: dict, b: Box, scale: float) -> str:
    """A parkour obstacle in side view, left edge at x=0, floor at y=0 (canvas px at the shot scale): a flat block with a light top
    edge (so the standing surface reads), or a deck: a thin slab on two columns."""
    c = tok["colors"]
    h = b.h * BODY_H * scale
    col = c["box_low"] if b.h < 0.6 else c["box_mid"] if b.h < 1.0 else c["box_high"]
    t = 0.12 * BODY_H * scale if b.type == "deck" else h             # the deck's slab, or the block's whole height (its side face)
    if b.type == "deck":
        cols = "".join(f'<rect x="{x:.1f}" y="{-h:.1f}" width="{14 * scale:.1f}" height="{h:.1f}" fill="{c["box_leg"]}"/>'
                       for x in (10 * scale, b.w - 24 * scale))
        body = f'{cols}<rect x="0" y="{-h:.1f}" width="{b.w:.1f}" height="{t:.1f}" fill="{col}"/>'
    else:
        body = f'<rect x="0" y="{-h:.1f}" width="{b.w:.1f}" height="{h:.1f}" fill="{col}"/>'
    if tok.get("render_style") in GREY_STYLES:             # a block with a darker side face and a lighter top face
        dx, dy = box_extrusion(tok, b, scale)
        w = b.w
        side = f'<path d="M{w:.1f} {-h:.1f}L{w + dx:.1f} {-h + dy:.1f}L{w + dx:.1f} {-h + dy + t:.1f}L{w:.1f} {-h + t:.1f}Z" fill="{c["box_leg"]}"/>'
        topf = f'<path d="M0 {-h:.1f}L{w:.1f} {-h:.1f}L{w + dx:.1f} {-h + dy:.1f}L{dx:.1f} {-h + dy:.1f}Z" fill="{c["box_top"]}"/>'
        return side + topf + body
    top = f'<path d="M0 {-h:.1f}L{b.w:.1f} {-h:.1f}" stroke="{c["box_top"]}" stroke-width="{6 * scale:.1f}" stroke-linecap="round"/>'
    return inkify(body, tok, tok.get("ink", {}).get("rig", 0) * scale) + top


def box_group(tok: dict, b: Box, x: float, scale: float, ground: float) -> str:
    return f'<g transform="translate({x:.1f} {ground:g})">{box_inner(tok, b, scale)}</g>'


def cam_dy(lib: Library, rs: Resolved, t: float) -> float:
    """Vertical camera move (px the world moves down).
    `focus` (a close-up): the camera frames a body part or a height, so that point sits at `at` (0-1) of the frame height, smoothed over
    about half a second so a stride does not shake the shot. `follow_y`: the runner's height above the starting floor, smoothed over about
    a second, times `follow_y`. Zero on flat ground without either, so existing shots are unchanged."""
    if not rs.tilts:
        return 0.0
    H = rs.canvas[1]

    def point(tt: float) -> float:
        """Height (px above the base floor) of the framed point."""
        pl, _, _, sc, seg = frame_at(lib, rs, tt)
        what = rs.focus[0] if rs.focus else "feet"
        if isinstance(what, (int, float)):
            return float(what) * BODY_H * sc
        ys = {"hands": [a[2][1] for a in pl.arms], "feet": [lg[2][1] for lg in pl.legs], "head": [pl.head[1]],
              "hip": [pl.hip[1]], "chest": [(pl.hip[1] + pl.neck_base[1]) / 2]}[str(what)]
        return (-sum(ys) / len(ys) + seg.elev * BODY_H) * sc

    if rs.focus:
        ts = [min(max(t + k * 0.08, 0.0), rs.total - 1e-6) for k in range(-3, 4)]
        h = sum(point(x) for x in ts) / len(ts)
        return H * rs.focus[1] - (rs.ground - h)

    def support(tt: float) -> float:
        pl, _, _, sc, seg = frame_at(lib, rs, tt)
        foot = max(max(lg[2][1], lg[3][1]) for lg in pl.legs)       # y down, ground at 0
        return (-foot + seg.elev * BODY_H) * sc

    ts = [min(max(t + k * 0.15, 0.0), rs.total - 1e-6) for k in range(-3, 4)]
    return rs.follow_y * max(0.0, sum(support(x) for x in ts) / len(ts) - 20.0 * rs.scale)


def car_group(tok: dict, back_x: float, sign: float, scale: float, ground: float) -> str:
    return f'<g transform="translate({back_x:.1f} {ground:g}) scale({scale:g})">{car_svg(tok, sign)}</g>'


def _persp_world(rs: Resolved, tok: dict, t: float = 0.0) -> str:
    """The shared world seen from a camera standing beyond the end of the runway and looking back along it:
    the runway is a trapezoid from its far end to its near end, the car is parked beside it, nose toward the camera.
    Every size and position is focal / depth, the same pinhole model that scales the figure."""
    W, H = rs.canvas
    p, wd = rs.persp or {}, rs.world or {}
    hz, ch, foc = p["horizon"], p["cam_h"], p["focal"]
    hw, length, cam = wd["half_width"], wd["runway_length"], cam_x_at(rs, t)
    cx = W * rs.follow_x
    c = tok["colors"]

    def at(x: float, lat: float) -> tuple[float, float, float]:
        s = foc / (cam - x)
        return cx + (lat - wd["cam_lat"]) * BODY_H * s, hz + ch * BODY_H * s, s

    near = min(length, cam - 0.8)                    # a close-up camera stands inside the runway: clip it
    (fl, yf, _), (fr, _, _) = at(0.0, -hw), at(0.0, hw)
    (nl, yn, _), (nr, _, _) = at(near, -hw), at(near, hw)
    deck = f'<path d="M{fl:.1f} {yf:.1f}L{fr:.1f} {yf:.1f}L{nr:.1f} {yn:.1f}L{nl:.1f} {yn:.1f}Z" fill="{c["runway"]}"/>'
    edge = (f'<path d="M{fl:.1f} {yf:.1f}L{fr:.1f} {yf:.1f}L{nr:.1f} {yn:.1f}L{nl:.1f} {yn:.1f}Z" fill="none" '
            f'stroke="{c["ground"]}" stroke-width="{tok["stroke"]["ground"]}" stroke-linejoin="round"/>')
    dots = []
    for i in range(int(near) + 1):
        for lat in (-hw, hw):
            x, y, s = at(float(i), lat)
            dots.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{max(2.0, 6.0 * s):.1f}" fill="{c["light"]}"/>')
    car = ""
    if rs.cars:                                       # on the runway, nose toward the camera; we see the front and its left side
        cl, cn = wd["car_lat"], wd["car_x"] + CAR_LEN_H
        xn, yb, sn = at(cn, cl)
        k = 1.03 * BODY_H * sn / CAR_FRONT_W           # a real car is about 1.03 body heights wide
        xl_n, _, _ = at(cn, cl - 0.515)
        xl_r, yb_r, sr = at(wd["car_x"], cl - 0.515)
        kr = 1.03 * BODY_H * sr / CAR_FRONT_W
        flank = (f'<path d="M{xl_n:.1f} {yb:.1f}L{xl_n:.1f} {yb - CAR_FRONT_BODY * k:.1f}L{xl_r:.1f} {yb_r - CAR_FRONT_BODY * kr:.1f}'
                 f'L{xl_r:.1f} {yb_r:.1f}Z" fill="{c["car_cabin"]}"/>')
        car = flank + f'<g transform="translate({xn:.1f} {yb:.1f}) scale({k:.4f})">{car_front_svg(tok)}</g>'
    return inkify(deck, tok, _screen(tok)) + edge + "".join(dots) + car


def runner_wx(rs: Resolved, t: float) -> tuple[float, Any]:
    """Course position (body heights) of the runner at shot time t, and the segment (run segments move at constant speed)."""
    t = min(max(t, 0.0), rs.total - 1e-6)
    seg = next(s for s in rs.segs if s.start <= t < s.end)
    return seg.w0 + (seg.w1 - seg.w0) * (t - seg.start) / seg.dur, seg


_SOLID = ("box", "block", "deck", "slab", "lowwall", "cylinder", "ramp")


def course_ground(tok: dict) -> tuple[str, str]:
    """(floor, line) colours of a parkour course: its own tokens, falling back to the page's floor and ground line."""
    c = tok["colors"]
    return c.get("course_floor", c["floor"]), c.get("course_line", c["ground"])


def course_look(tok: dict, rs: "Resolved") -> tuple[dict, str | None]:
    """(tokens with the course's ground line colour, floor-band colour or None): what a side-view course shot draws under the runner."""
    if not rs.course and tok.get("render_style") not in GREY_STYLES:
        return tok, None
    floor_c, line_c = course_ground(tok)
    gtok = {**tok, "colors": {**tok["colors"], "ground": line_c}}
    return gtok, (floor_c if tok.get("render_style") in BAND_STYLES else None)


LANE_HALF = 0.55          # half the width (body heights) of the sight line between a rear / head-on camera and the runner


def cut_away(rs: Resolved, t: float) -> list[str]:
    """Ids of the facilities a rear / head-on camera does not draw at shot time t: they stand in the lane between the lens and the runner
    (the box the runner has just vaulted, seen from behind), so they would hide the runner's legs, and drawn behind him they would look like a
    block ahead of him. The camera sees through them; facilities beside the lane, and the one the runner stands on, are drawn as usual."""
    cc = rs.cc
    if not cc or not rs.course:
        return []
    rx, seg = runner_wx(rs, t)
    rear = cc["look"] == "rear"
    cam_x = rx - cc["dist"] if rear else rx + cc["dist"]
    lane = cc["lane"]
    out = []
    for f in rs.course.get("facilities", []):
        if f["type"] not in _SOLID or f.get("h", 0) <= seg.elev + 1e-6:
            continue                                                   # lower than the runner's feet (he is up on a platform): it hides nothing
        if f["type"] == "cylinder":
            x0, x1, y0, y1 = f["x"] - f["r"], f["x"] + f["r"], f["y"] - f["r"], f["y"] + f["r"]
        else:
            x0, x1, y0, y1 = f["x"], f["x"] + f["w"], f["y"], f["y"] + f["d"]
        d_far = (x1 - cam_x) if rear else (cam_x - x0)
        if 0.5 <= d_far < cc["dist"] - 0.05 and y0 < lane + LANE_HALF and y1 > lane - LANE_HALF:
            out.append(str(f["id"]))
    return out


def persp_course(rs: Resolved, tok: dict, t: float) -> str:
    """The course from a camera behind (rear) or ahead of (front) the runner, at a fixed distance, looking along the route: a pinhole
    camera, so every size is focal / depth, the same model that scales the runner. Facilities show their near face, their top when the
    camera is above it, and the side that faces the middle of the frame. A camera lower than a platform looks up at it (low angle);
    one higher than it looks down onto its top (high angle)."""
    W, H = rs.canvas
    cc = rs.cc or {}
    c = tok["colors"]
    hz, foc, cx = (rs.persp or {})["horizon"], cc["focal"], W * rs.follow_x
    rx, seg = runner_wx(rs, t)
    rear = cc["look"] == "rear"
    cam_x = rx - cc["dist"] if rear else rx + cc["dist"]
    cam_h = cc["cam_h"] + (seg.elev if cc["on_floor"] else 0.0)
    lane, sgn = cc["lane"], (1.0 if rear else -1.0)
    hidden = set(cut_away(rs, t))

    def depth(x: float) -> float:
        return (x - cam_x) if rear else (cam_x - x)

    def sx(lat: float, x: float) -> float:
        return cx + sgn * (lat - lane) * BODY_H * foc / depth(x)

    def sy(h: float, x: float) -> float:
        return hz + (cam_h - h) * BODY_H * foc / depth(x)

    def quad(pts: list[tuple[float, float]], fill: str) -> str:
        return f'<path d="M{"L".join(f"{x:.1f} {y:.1f}" for x, y in pts)}Z" fill="{fill}"/>'

    floor_c, line_c = course_ground(tok)
    out = [f'<rect x="0" y="{hz:.1f}" width="{W:g}" height="{H - hz:.1f}" fill="{floor_c}"/>',
           f'<path d="M0 {hz:.1f}L{W:g} {hz:.1f}" stroke="{line_c}" stroke-width="{tok["stroke"]["ground"]}"/>']
    sign_d = 1.0 if rear else -1.0
    xn, xf = cam_x + sign_d * 0.45, cam_x + sign_d * 40.0           # the lane, from just in front of the lens to far away
    for lat in (lane - 0.5, lane + 0.5):
        out.append(f'<path d="M{sx(lat, xn):.1f} {sy(0, xn):.1f}L{sx(lat, xf):.1f} {sy(0, xf):.1f}" stroke="{line_c}" stroke-width="4"/>')
    k0 = math.floor(min(xn, xf)) + 1
    for k in range(k0, k0 + 42):                                       # a mark across the lane every body height: motion reads
        xk = float(k)
        if depth(xk) < 0.6 or depth(xk) > 40:
            continue
        out.append(f'<path d="M{sx(lane - 0.5, xk):.1f} {sy(0, xk):.1f}L{sx(lane + 0.5, xk):.1f} {sy(0, xk):.1f}" '
                   f'stroke="{line_c}" stroke-width="{max(1.5, 4 * foc / depth(xk) / 4):.1f}"/>')
    items = []
    for f in (rs.course or {}).get("facilities", []):
        if f["type"] not in _SOLID or f.get("h", 0) <= 0:
            continue
        if f["type"] == "cylinder":
            x0, x1, y0, y1 = f["x"] - f["r"], f["x"] + f["r"], f["y"] - f["r"], f["y"] + f["r"]
        else:
            x0, x1, y0, y1 = f["x"], f["x"] + f["w"], f["y"], f["y"] + f["d"]
        near, far = (x0, x1) if rear else (x1, x0)
        if depth(far) < 0.5 or depth(near) > 45:
            continue
        if str(f["id"]) in hidden:
            continue                                                   # on the sight line, nearer than the runner: cut away
        items.append((depth(far), f, near, far, y0, y1))
    for _, f, near, far, y0, y1 in sorted(items, key=lambda i: -i[0]):
        h = float(f["h"])
        around = depth(near) < 0.45                                   # the camera is on / inside it: only the top and the far end show
        if around:
            near = cam_x + sign_d * 0.45
        col = c["box_low"] if h < 0.6 else c["box_mid"] if h < 1.0 else c["box_high"]
        xl, xr = sorted((sx(y0, near), sx(y1, near)))
        if f["type"] == "deck":                                        # a thin slab on two columns: the space under it stays open
            top_n, bot_n = sy(h, near), sy(h - 0.12, near)
            for lat in (y0 + 0.05, y1 - 0.05):
                a, b = sorted((sx(lat - 0.04, near), sx(lat + 0.04, near)))
                out.append(f'<rect x="{a:.1f}" y="{bot_n:.1f}" width="{max(b - a, 1):.1f}" height="{sy(0, near) - bot_n:.1f}" fill="{c["box_leg"]}"/>')
            if cam_h > h:
                out.append(quad([(xl, top_n), (xr, top_n), (sx(y1 if sgn > 0 else y0, far), sy(h, far)),
                                 (sx(y0 if sgn > 0 else y1, far), sy(h, far))], c["box_top"]))
            out.append(f'<rect x="{xl:.1f}" y="{top_n:.1f}" width="{xr - xl:.1f}" height="{bot_n - top_n:.1f}" fill="{col}"/>')
            continue
        edge = y0 if abs(sx(y0, near) - cx) < abs(sx(y1, near) - cx) else y1
        if min(xl, xr) > cx - 1 or max(xl, xr) < cx + 1:                # wholly to one side: the side facing the middle shows
            out.append(quad([(sx(edge, near), sy(0, near)), (sx(edge, near), sy(h, near)), (sx(edge, far), sy(h, far)), (sx(edge, far), sy(0, far))],
                            c["box_leg"]))
        if cam_h > h:
            out.append(quad([(xl, sy(h, near)), (xr, sy(h, near)), (sx(y1 if sgn > 0 else y0, far), sy(h, far)),
                             (sx(y0 if sgn > 0 else y1, far), sy(h, far))], c["box_top"]))
        if not around:
            out.append(f'<rect x="{xl:.1f}" y="{sy(h, near):.1f}" width="{xr - xl:.1f}" height="{sy(0, near) - sy(h, near):.1f}" fill="{col}"/>')
    return inkify("".join(out), tok, _screen(tok))


def top_frame(lib: Library, rs: Resolved, tok: dict, t: float) -> str:
    """The overhead shot (straight down): the venue plan drawn at the shot's scale, the runner as a small figure seen from above. Height
    shows as the runner's shadow sliding away and the figure growing a little; the camera follows or stays, exactly as a side camera."""
    from .venue import MARGIN, PX, plan_inner
    W, H = rs.canvas
    c = tok["colors"]
    pl, x, _, sc, seg = frame_at(lib, rs, t)
    cam = cam_at(rs, x, t)
    ppu = BODY_H * rs.scale                                   # px per body height on screen (x and lateral alike)
    course, top = rs.course or {}, rs.top or {}
    lane = float(course["lane_y"])
    k = ppu / PX
    gx, gy = top["base"] - cam, H * 0.5 - lane * ppu           # plan px -> screen px: x = gx + k*(plan_x - MARGIN), y = gy + k*(plan_y - MARGIN/2)
    plan = (f'<g transform="translate({gx:.1f} {gy:.1f}) scale({k:.4f}) translate({-MARGIN:.1f} {-MARGIN / 2:.1f})">'
            f'{plan_inner(course["venue"], route_marks=False, tok=tok)}</g>')
    z = (seg.elev * BODY_H + max(0.0, max(-lg[2][1] for lg in pl.legs) - 13.0)) / BODY_H   # body heights above the floor (platform + jump)
    sx_, sy_ = x - cam, H * 0.5
    b = ppu                                                   # one body height in px
    sh = z * 0.13 * b                                         # the shadow slides toward lower right, like the shadows of the facilities
    k_z = 1.0 + 0.12 * z
    phase = ((t - seg.start) / seg.cycle_sec) % 1.0 if seg.cycle_sec else 0.0
    stride = 0.22 * b * math.sin(2 * math.pi * phase) if lib.action(seg.action).kind in ("loop", "loop-mirror") else 0.0
    sw, sd, hr = 0.40 * b * k_z, 0.16 * b * k_z, 0.095 * b * k_z
    skel = tok.get("render_style") == "skeleton"                 # the pose-reference look: white outlines, grey legs, no colours
    grey = tok.get("render_style") in GREY_STYLES                # blockout: a lit box for the shoulders, a lighter cube for the head
    pillar = tok.get("render_style") == "pillar"                 # a pillar seen from above is just its top face
    shadow = (f'<ellipse cx="{sx_ + sh:.1f}" cy="{sy_ + sh:.1f}" rx="{sw / 2 + 0.03 * b:.1f}" ry="{sd / 2 + 0.05 * b:.1f}" '
              f'fill="{c["plan_marker"]}"/>')
    leg_col = c["bone_far"] if skel else c["body_side"] if grey else c["pants"]
    legs = "".join(f'<ellipse cx="{sx_ + s * stride - 0.02 * b:.1f}" cy="{sy_ + o * 0.09 * b:.1f}" rx="{0.11 * b * k_z:.1f}" ry="{0.05 * b * k_z:.1f}" '
                   f'fill="{leg_col}"/>' for s, o in ((1, -1), (-1, 1)))
    if skel:
        body = (f'<rect x="{sx_ - sw / 2:.1f}" y="{sy_ - sd / 2:.1f}" width="{sw:.1f}" height="{sd:.1f}" rx="{sd / 2:.1f}" fill="none" '
                f'stroke="{c["bone"]}" stroke-width="{tok["stroke"]["head"]}"/>'
                f'<circle cx="{sx_ + 0.02 * b:.1f}" cy="{sy_:.1f}" r="{hr:.1f}" fill="none" stroke="{c["bone"]}" stroke-width="{tok["stroke"]["head"]}"/>')
    elif pillar:
        body = f'<rect x="{sx_ - sw / 2:.1f}" y="{sy_ - sw / 2:.1f}" width="{sw:.1f}" height="{sw:.1f}" fill="{c["body_top"]}"/>'
    elif grey:
        body = (f'<rect x="{sx_ - sw / 2:.1f}" y="{sy_ - sd / 2:.1f}" width="{sw:.1f}" height="{sd:.1f}" fill="{c["body"]}"/>'
                f'<rect x="{sx_ + 0.02 * b - hr:.1f}" y="{sy_ - hr:.1f}" width="{2 * hr:.1f}" height="{2 * hr:.1f}" fill="{c["body_top"]}"/>')
    else:
        body = (f'<rect x="{sx_ - sw / 2:.1f}" y="{sy_ - sd / 2:.1f}" width="{sw:.1f}" height="{sd:.1f}" rx="{sd / 2:.1f}" fill="{c["top"]}"/>'
                f'<circle cx="{sx_ + 0.02 * b:.1f}" cy="{sy_:.1f}" r="{hr:.1f}" fill="{c["hair"]}"/>')
    ring = ""
    if b < 120:                                               # a small runner in a wide shot gets a ring so the eye can find it
        ring = f'<circle cx="{sx_:.1f}" cy="{sy_:.1f}" r="{max(0.55 * b, 16):.1f}" fill="none" stroke="{c.get("plan_zone", c["light"])}" stroke-width="3"/>'
    return doc(W, H, plan + inkify(shadow + legs + body, tok, _screen(tok)) + ring, c["background"])


def persp_runway(rs: Resolved, tok: dict, t: float = 0.0) -> str:
    if rs.world:
        return _persp_world(rs, tok, t)
    """Runway seen from the end of the catwalk: a triangle from the horizon to the bottom of the frame with
    edge lights. Positions come from the same pinhole model that scales the figure (scale = focal / depth)."""
    W, H = rs.canvas
    p = rs.persp or {}
    hz, ch, hw, foc = p["horizon"], p["cam_h"], p["half_width"], p["focal"]
    cx = W * rs.follow_x
    sb = (H - hz) / (ch * BODY_H)            # figure scale whose feet are at the bottom of the frame
    c = tok["colors"]

    def pt(s: float) -> tuple[float, float]:
        return hz + ch * BODY_H * s, hw * BODY_H * s

    yb, hwb = pt(sb)
    se = p.get("end_scale", 0.0) or (0.43 if rs.cars else 0.0)   # the runway stops here; 0 = runs to the horizon
    ye, hwe = pt(se) if se else (hz, 0.0)
    deck = (f'<path d="M{cx - hwe:.1f} {ye:.1f}L{cx - hwb:.1f} {H:g}L{cx + hwb:.1f} {H:g}L{cx + hwe:.1f} {ye:.1f}Z" '
            f'fill="{c["runway"]}"/>')
    edge = (f'<path d="M{cx - hwb:.1f} {H:g}L{cx - hwe:.1f} {ye:.1f}L{cx + hwe:.1f} {ye:.1f}L{cx + hwb:.1f} {H:g}" fill="none" '
            f'stroke="{c["ground"]}" stroke-width="{tok["stroke"]["ground"]}" stroke-linejoin="round"/>')
    dots, z = [], foc / sb
    while foc / z > max(0.07, se):
        s = foc / z
        y, w = pt(s)
        r = max(2.0, 7.0 * s)
        dots.append(f'<circle cx="{cx - w:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{c["light"]}"/>'
                    f'<circle cx="{cx + w:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{c["light"]}"/>')
        z *= 1.28
    car = ""
    if rs.cars and se:                        # the car waits at the end of the runway, nose toward the camera
        k = 1.5 * BODY_H * se / CAR_FRONT_W    # drawn 1.5 body heights wide (a real car is ~1.0): the model must not hide it
        car_x = rs.cars[0].back_x                # parked beside the end of the runway, nose toward the camera
        car = f'<g transform="translate({car_x:g} {ye:.1f}) scale({k:.4f})">{car_front_svg(tok)}</g>'
    return inkify(deck, tok, _screen(tok)) + edge + "".join(dots) + car


def frame_svg(lib: Library, tok: dict, rs: Resolved, t: float, joints: bool = False) -> str:
    """One full-canvas frame of one shot at its local time t."""
    w, h = rs.canvas
    pl, x, gy, sc, seg = frame_at(lib, rs, t)
    cam = cam_at(rs, x, t)
    if rs.top:
        return top_frame(lib, rs, tok, t)
    if rs.cc:
        parts = [persp_course(rs, tok, t)]
    elif rs.persp:
        parts = [persp_runway(rs, tok, t)]
    else:
        gtok, floor_c = course_look(tok, rs)            # a parkour course: its own ground colour, and a floor band under the line (flat / skeleton)
        band = f'<rect x="0" y="{rs.ground:g}" width="{w:g}" height="{h * 3:g}" fill="{floor_c}"/>' if floor_c else ""
        parts = [band + ground_svg(w, rs.ground, gtok, rs.ground_style)]
        if rs.camera == "follow":
            parts.append(ticks_path(rs, cam, rs.ground, 0.0, w, gtok))
        parts += [car_group(tok, c.back_x - cam, c.sign, rs.scale, rs.ground) for c in rs.cars]
        parts += [chair_group(lib, tok, type(c)(c.back_x - cam, c.sign), rs.scale, rs.ground) for c in rs.chairs]
        parts += [box_group(tok, b, b.x - cam, rs.scale, rs.ground) for b in rs.boxes]
    body_svg = figure_svg(pl, lib.body, tok, joints)
    if rs.desk:                                        # desk top and the things on it behind the figure, the front panel over its legs
        from .desk import layout, layers
        behind, front = layers(lib, tok, layout(lib, rs.desk), seg.hold)
        body_svg = behind + body_svg + front
    parts.append(f'<g transform="translate({x - cam:.1f} {gy:.1f}) scale({sc:.4f})">{body_svg}</g>')
    dy = cam_dy(lib, rs, t)
    if dy:
        return doc(w, h, f'<g transform="translate(0 {dy:.1f})">{"".join(parts)}</g>', tok["colors"]["background"])
    return doc(w, h, "".join(parts), tok["colors"]["background"])


def _chair_box(lib: Library, tok: dict, sign: float) -> tuple[float, float, float, float, float]:
    """(x0, y0, x1, y1, seat_y) of a chair in rig px, back at x=0, ground at y=0."""
    sit = place(lib.pose("sit", "side"), "side", lib.body, 0.0, 0.0)
    seat_y = sit.hip[1] + (tok["stroke"]["leg"] + tok["stroke"]["chair"]) / 2
    xa, xb = sorted((0.0, sign * 100.0))
    return xa - 8, seat_y - 150 - 8, xb + 8, 8.0, seat_y


def frame_ratio(rs: Resolved, cx: float, cy: float, w: float, h: float) -> dict[str, float]:
    W, H = rs.canvas
    return {"x": round((cx - w / 2) / W, 5), "y": round((cy - h / 2) / H, 5), "width": round(w / W, 5), "height": round(h / H, 5)}


def world_ops(lib: Library, tok: dict, rs: Resolved, out: Path, prefix: str) -> list[dict[str, Any]]:
    """Ground, runway, props as VN items (times local to the shot)."""
    W, H = rs.canvas
    s = rs.scale
    dur = round(rs.total, 3)
    svg_dir = out / "svg"
    return _world_items(lib, tok, rs, out, prefix, svg_dir, dur)


def _world_items(lib: Library, tok: dict, rs: Resolved, out: Path, prefix: str, svg_dir: Path, dur: float) -> list[dict[str, Any]]:
    W, H = rs.canvas
    s = rs.scale
    if rs.persp:
        hz = rs.persp["horizon"]
        svg = doc(W, H - hz, persp_runway(rs, tok), None, (0, hz, W, H - hz))
        (svg_dir / f"{prefix}runway_persp.svg").write_text(svg, encoding="utf-8")
        ops = [{"tool": "add_svg", "key": "runway", "args": {
            "path": str(svg_dir / f"{prefix}runway_persp.svg"), "atSec": 0, "durationSec": dur,
            "frame": frame_ratio(rs, W / 2, (hz + H) / 2, W, H - hz)}, "check_layer": "below the figure"}]
        wd = rs.world or {}
        if wd and wd["cam_x1"] != wd["cam_x"]:     # dolly: scale the flat image about the projection centre (exact at the subject's depth)
            w0 = wd["cam_x"] - rs.persp["focal"] / rs.segs[0].s0
            cx, c0y = W * rs.follow_x, (hz + H) / 2
            kfs = []
            for k in range(6):
                t = (rs.total - 0.03) * k / 5
                r = (wd["cam_x"] - w0) / (cam_x_at(rs, t) - w0)
                kfs.append({"atSec": round(t, 3), "x": round((cx + (W / 2 - cx) * r) / W, 5),
                            "y": round((hz + (c0y - hz) * r) / H, 5), "scale": round(r, 4)})
            ops.append({"tool": "set_keyframes", "key": "runway", "args": {"replace": True, "keyframes": kfs}})
        return ops
    if rs.ground > H + 10:                       # close-up: the ground is below the frame
        return []
    gtok, floor_c = course_look(tok, rs)
    if rs.camera != "follow" and not rs.pan:
        yl = 4.0
        gh = yl + (tok["stroke"]["deck"] if rs.ground_style == "runway" else 0.0) + 4.0
        fill = ""
        if floor_c:                              # the floor band runs from the line to the bottom of the frame
            gh = yl + max(H - rs.ground, 0.0) + 4.0
            fill = f'<rect x="0" y="{yl:g}" width="{W:g}" height="{gh - yl:g}" fill="{floor_c}"/>'
        (svg_dir / f"{prefix}ground.svg").write_text(doc(W, gh, fill + ground_svg(W, yl, gtok, rs.ground_style), None), encoding="utf-8")
        static: list[dict[str, Any]] = [{"tool": "add_svg", "key": "ground", "args": {
            "path": str(svg_dir / f"{prefix}ground.svg"), "atSec": 0, "durationSec": dur,
            "frame": frame_ratio(rs, W / 2, rs.ground + gh / 2 - yl, W, gh)}}]
        for ci, car in enumerate(rs.cars):
            x0c, x1c = sorted((0.0, car.sign * CAR_LEN))
            bx0, bx1, by0, by1 = x0c - 8, x1c + 8, -CAR_H - 8, 8.0
            svg = doc((bx1 - bx0) * s, (by1 - by0) * s, car_svg(tok, car.sign), None, (bx0, by0, bx1 - bx0, by1 - by0))
            (svg_dir / f"{prefix}car{ci}.svg").write_text(svg, encoding="utf-8")
            static.append({"tool": "add_svg", "key": f"car{ci}", "args": {
                "path": str(svg_dir / f"{prefix}car{ci}.svg"), "atSec": 0, "durationSec": dur,
                "frame": frame_ratio(rs, car.back_x + (bx0 + bx1) / 2 * s, rs.ground + (by0 + by1) / 2 * s,
                                     (bx1 - bx0) * s, (by1 - by0) * s)}, "check_layer": "below the figure"})
        for bi, bx in enumerate(rs.boxes):
            bh = bx.h * BODY_H * s
            edx, edy = box_extrusion(tok, bx, s)                      # greybox: the side and top faces stick out to the upper right
            vw, vh = bx.w + edx, bh + 8 - edy
            svg = doc(vw, vh, box_inner(tok, bx, s), None, (0, -bh + edy, vw, vh))
            (svg_dir / f"{prefix}box{bi}.svg").write_text(svg, encoding="utf-8")
            static.append({"tool": "add_svg", "key": f"box{bi}", "args": {
                "path": str(svg_dir / f"{prefix}box{bi}.svg"), "atSec": 0, "durationSec": dur,
                "frame": frame_ratio(rs, bx.x + vw / 2, rs.ground + (-bh + edy + 8) / 2, vw, vh)}, "check_layer": "below the figure"})
        for ci, ch in enumerate(rs.chairs):
            bx0, by0, bx1, by1, seat_y = _chair_box(lib, tok, ch.sign)
            svg = doc((bx1 - bx0) * s, (by1 - by0) * s, chair_svg(seat_y, 0.0, 0.0, tok, ch.sign), None,
                      (bx0, by0, bx1 - bx0, by1 - by0))
            (svg_dir / f"{prefix}chair{ci}.svg").write_text(svg, encoding="utf-8")
            static.append({"tool": "add_svg", "key": f"chair{ci}", "args": {
                "path": str(svg_dir / f"{prefix}chair{ci}.svg"), "atSec": 0, "durationSec": dur,
                "frame": frame_ratio(rs, ch.back_x + (bx0 + bx1) / 2 * s, rs.ground + (by0 + by1) / 2 * s,
                                     (bx1 - bx0) * s, (by1 - by0) * s)}, "check_layer": "below the figure"})
        return static
    # scrolling camera (follow, or a truck along the runway): one canvas-wide band; the world inside it scrolls by SMIL
    # animateTransform (VN keeps x keyframes of an overlay inside the frame, so scrolling has to happen inside the SVG)
    xs = [seg.x0 for seg in rs.segs] + [seg.x1 for seg in rs.segs]
    pad = W + (abs(rs.pan[1]) if rs.pan else 0.0)
    lo, hi = min(xs) - pad, max(xs) + pad
    top = -(CAR_H + 10) * s if rs.cars else (-230.0 * s if rs.chairs else -20.0)
    if rs.boxes:
        top = min(top, -(max(b.h for b in rs.boxes) * BODY_H * s + 20))
    fill = f'<rect x="0" y="0" width="{hi - lo:g}" height="{H * 3:g}" fill="{floor_c}"/>' if floor_c else ""
    world = f'<g transform="translate({lo:g} 0)">{fill}{ground_svg(hi - lo, 0, gtok, rs.ground_style)}</g>'
    step = TICK * s
    world += tick_elements([k * step for k in range(math.floor(lo / step), math.ceil(hi / step) + 1)], 0.0, gtok, rs.ground_style)
    for car in rs.cars:
        world += car_group(tok, car.back_x, car.sign, s, 0.0)
    for bx in rs.boxes:
        world += box_group(tok, bx, bx.x, s, 0.0)
    for ch in rs.chairs:
        _, _, _, _, seat_y = _chair_box(lib, tok, ch.sign)
        world += f'<g transform="translate({ch.back_x:g} 0) scale({s:g})">{chair_svg(seat_y, 0.0, 0.0, tok, ch.sign)}</g>'
    times = sorted({0.0, rs.total - 0.001} | {seg.start for seg in rs.segs} | {max(seg.end - 0.001, 0.0) for seg in rs.segs})
    tilt = rs.tilts
    if tilt:                                    # the camera follows the runner's height or frames a body part: more samples, and the band is the whole frame
        times = sorted(set(times) | {min(k * 0.1, rs.total - 0.001) for k in range(int(rs.total / 0.1) + 1)})
    pairs = [(t, -cam_at(rs, frame_at(lib, rs, t)[1], t)) for t in times]
    key_times = ";".join(f"{t / rs.total:.5f}" for t, _ in pairs)
    if tilt:
        values = ";".join(f"{tx:.1f} {rs.ground + cam_dy(lib, rs, t):.1f}" for t, tx in pairs)
        anim = (f'<animateTransform attributeName="transform" type="translate" values="{values}" keyTimes="{key_times}" '
                f'dur="{rs.total:g}s" fill="freeze"/>')
        svg = doc(W, H, f'<g transform="translate({pairs[0][1]:.1f} {rs.ground:.1f})">{anim}{world}</g>', None, (0, 0, W, H))
        (svg_dir / f"{prefix}world.svg").write_text(svg, encoding="utf-8")
        return [{"tool": "add_svg", "key": "world", "args": {
            "path": str(svg_dir / f"{prefix}world.svg"), "atSec": 0, "durationSec": dur,
            "frame": {"x": 0.0, "y": 0.0, "width": 1.0, "height": 1.0}}, "check_layer": "below the figure"}]
    values = ";".join(f"{tx:.1f} 0" for _, tx in pairs)
    anim = (f'<animateTransform attributeName="transform" type="translate" values="{values}" keyTimes="{key_times}" '
            f'dur="{rs.total:g}s" fill="freeze"/>')
    bottom = max(H - rs.ground, 0.0) + 4.0 if floor_c else 40.0           # a floor band runs on to the bottom of the frame
    band_h = bottom - top
    svg = doc(W, band_h, f'<g transform="translate({pairs[0][1]:.1f} 0)">{anim}{world}</g>', None, (0, top, W, band_h))
    (svg_dir / f"{prefix}world.svg").write_text(svg, encoding="utf-8")
    return [{"tool": "add_svg", "key": "world", "args": {
        "path": str(svg_dir / f"{prefix}world.svg"), "atSec": 0, "durationSec": dur,
        "frame": frame_ratio(rs, W / 2, rs.ground + (top + bottom) / 2, W, band_h)}, "check_layer": "below the figure"}]
