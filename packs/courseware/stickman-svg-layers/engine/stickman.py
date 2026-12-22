"""A1 stick figure: hollow round head, no face, exactly two arms and two legs, single lines.

A figure = body (torso and head) + arms preset + legs preset, placed by its HIP point (canvas fractions),
with scale and horizontal flip. All joint offsets are design units (1080-px short edge), y pointing down.
Arms are relative to the shoulder, legs to the hip. Add a pose by adding one entry to a table below.
"""
from __future__ import annotations

import math

from .svgkit import INK, SW, SW_THIN, Canvas, circle, curve, path, theme

HEAD_R = 52

# body: head centre, neck, shoulder (relative to hip)
BODIES: dict[str, dict[str, tuple[float, float]]] = {
    "stand":   {"head": (0, -260), "neck": (0, -208), "shoulder": (0, -168)},
    "sit":     {"head": (0, -248), "neck": (0, -196), "shoulder": (0, -158)},
    "recline": {"head": (-110, -215), "neck": (-88, -168), "shoulder": (-74, -140)},
    "lean":    {"head": (40, -252), "neck": (32, -201), "shoulder": (26, -162)},
}

# arms: two polylines (elbow, hand) relative to the shoulder; the first is the near arm
ARMS: dict[str, list[list[tuple[float, float]]]] = {
    "down":     [[(45, 78), (52, 153)], [(-45, 78), (-52, 153)]],
    "desk":     [[(105, 70), (230, 106)], [(80, 55), (190, 108)]],
    "head":     [[(84, 34), (48, -54)], [(-84, 34), (-48, -54)]],
    "up":       [[(80, -80), (110, -180)], [(-80, -80), (-110, -180)]],
    "hold_out": [[(60, 78), (120, 40)], [(-45, 78), (-85, 133)]],
    "give":     [[(90, 78), (200, 133)], [(-70, 78), (-80, 153)]],
    "mouth":    [[(108, 18), (54, -62)], [(80, 55), (190, 108)]],
    "wipe":     [[(90, 78), (185, 216)], [(-40, 78), (-50, 148)]],
    "lift":     [[(100, -57), (88, -196)], [(-100, -57), (-88, -196)]],
    "swing":    [[(60, 78), (100, 130)], [(-45, 78), (-85, 133)]],
    "hug":      [[(70, 60), (40, 120)], [(-30, 60), (20, 120)]],
    "lazy":     [[(70, 40), (140, 70)], [(-60, 60), (-120, 90)]],
    "think":    [[(70, 70), (52, -40)], [(-40, 78), (-30, 150)]],
}

# legs: two polylines (knee, foot) relative to the hip
LEGS: dict[str, list[list[tuple[float, float]]]] = {
    "stand":   [[(30, 150), (30, 300)], [(-30, 150), (-30, 300)]],
    "walk":    [[(45, 152), (75, 300)], [(-45, 152), (-85, 300)]],
    "wide":    [[(60, 140), (70, 300)], [(-60, 140), (-70, 300)]],
    "step":    [[(70, 70), (110, 150)], [(-25, 150), (-30, 300)]],
    "sit":     [[(140, 0), (140, 212)], [(200, 0), (200, 212)]],
    "recline": [[(150, -10), (300, 30)], [(175, 5), (320, 55)]],
    "huddle":  [[(60, 60), (40, 150)], [(20, 70), (-10, 150)]],
}


def _fig() -> dict:
    return theme().get("figure", {})


def foot_depth(legs: str) -> float:
    """Lowest foot below the hip, in design units (to stand a figure on a floor line); includes the theme's limb scale."""
    return max(p[-1][1] for p in LEGS[legs]) * _fig().get("limb_scale", 1.0)


def hip_on_floor(cv: Canvas, floor_y: float, legs: str = "stand", s: float = 1.0) -> float:
    """Hip y (fraction) that puts the lowest foot on the floor line floor_y (fraction)."""
    return (floor_y * cv.h - foot_depth(legs) * s * cv.u) / cv.h


def figure(cv: Canvas, x: float, y: float, body: str = "stand", arms: str = "down", legs: str = "stand",
           s: float = 1.0, flip: bool = False, col: str = INK, face: str | None = None) -> str:
    """SVG of one stick figure with its hip at (x, y) fractions, drawn in the active theme's variant:
    line (A1), outfit (A2.1: red beanie + yellow T-shirt + shorts), silhouette (B3: filled head, heavy limbs).
    `face` (neutral, happy, sad, worried, shock) is drawn only when the theme allows faces (B1)."""
    f = _fig()
    variant, r, ls = f.get("variant", "line"), f.get("head_r", HEAD_R), f.get("limb_scale", 1.0)
    hx, hy = cv.px(x, y)
    k, sg = s * cv.u, (-1 if flip else 1)

    def P(o, base=(0, 0), m=1.0):
        return hx + (base[0] + o[0] * m) * sg * k, hy + (base[1] + o[1] * m) * k

    b = BODIES[body]
    neck, sh = P(b["neck"]), b["shoulder"]
    hd = (b["head"][0] - b["neck"][0], b["head"][1] - b["neck"][1])
    hl = math.hypot(*hd) or 1
    pic = variant == "pictogram"               # IT: solid pictogram person, head detached from the torso
    gap = 12 if pic else 0
    head = (neck[0] + hd[0] / hl * (r + gap) * sg * k, neck[1] + hd[1] / hl * (r + gap) * k)
    heavy = variant == "silhouette"
    sw = SW * cv.u * (2.0 if pic else 1.6 if heavy else 1.0)
    legs_pl = [[P((0, 0))] + [P(p, m=ls) for p in leg] for leg in LEGS[legs]]
    arms_pl = [[P(sh)] + [P(p, sh, m=ls) for p in arm] for arm in ARMS[arms]]
    parts = [path(pl, col, sw) for pl in legs_pl]
    if variant == "outfit":                    # dark shorts over the top of each leg
        for pl in legs_pl:
            (x0, y0), (x1, y1) = pl[0], pl[1]
            parts.append(path([(x0, y0), (x0 + (x1 - x0) * .35, y0 + (y1 - y0) * .35)], col, 18 * cv.u))
    if pic:                                    # filled, rounded torso instead of a single line
        parts.append(_torso(neck, P((0, 0)), k, col, cv))
    else:
        parts.append(path([neck, P((0, 0))], col, sw))
    if variant == "outfit":                    # shirt under the arms, sleeves over them
        body_svg, sleeves_svg = _shirt(neck, P((0, 0)), arms_pl, k, cv)
        parts.append(body_svg)
    parts += [path(pl, col, sw) for pl in arms_pl]
    if variant == "outfit":
        parts.append(sleeves_svg)
    if f.get("joints"):                        # BP: drafting-mannequin joints at hip, elbows and knees
        joints = [legs_pl[0][:1]] + [pl[1:-1] for pl in legs_pl + arms_pl]      # hip once; knees; elbows
        for jx, jy in (p for pts in joints for p in pts):
            parts.append(circle(jx, jy, 7 * k, col, SW_THIN * cv.u, fill="bg"))
    head_sw = SW_THIN * cv.u if pic else sw
    parts.append(circle(head[0], head[1], r * k, col, head_sw, fill=(col if (heavy or pic) else "none")))
    if variant == "outfit":
        parts.append(_beanie(head, r * k, cv))
    if face and f.get("faces"):
        parts.append(_face(head, r * k, face, col, cv))
    return "".join(parts)


def _perp(a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    ln = math.hypot(dx, dy) or 1
    return -dy / ln, dx / ln


def _torso(neck, hip, k, col, cv) -> str:
    """Filled rounded torso for the pictogram variant (a tapered block; the round stroke softens the corners)."""
    px, py = _perp(neck, hip)
    top = (neck[0] + (hip[0] - neck[0]) * .06, neck[1] + (hip[1] - neck[1]) * .06)
    w1, w2 = 26 * k, 22 * k
    poly = [(top[0] + px * w1, top[1] + py * w1), (top[0] - px * w1, top[1] - py * w1),
            (hip[0] - px * w2, hip[1] - py * w2), (hip[0] + px * w2, hip[1] + py * w2)]
    return path(poly, col, 10 * cv.u, close=True, fill=col)


def _shirt(neck, hip, arms_pl, k, cv) -> tuple[str, str]:
    px, py = _perp(neck, hip)
    top = (neck[0] + (hip[0] - neck[0]) * .12, neck[1] + (hip[1] - neck[1]) * .12)
    bot = (neck[0] + (hip[0] - neck[0]) * .92, neck[1] + (hip[1] - neck[1]) * .92)
    w1, w2 = 30 * k, 26 * k
    body = [(top[0] + px * w1, top[1] + py * w1), (top[0] - px * w1, top[1] - py * w1),
            (bot[0] - px * w2, bot[1] - py * w2), (bot[0] + px * w2, bot[1] + py * w2)]
    shirt = path(body, INK, SW_THIN * cv.u, close=True, fill="shirt")
    out = []
    for pl in arms_pl:                         # short sleeves over the upper arm
        s0, e = pl[0], pl[1]
        s1 = (s0[0] + (e[0] - s0[0]) * .3, s0[1] + (e[1] - s0[1]) * .3)
        qx, qy = _perp(s0, s1)
        w = 11 * k
        out.append(path([(s0[0] + qx * w, s0[1] + qy * w), (s1[0] + qx * w, s1[1] + qy * w),
                         (s1[0] - qx * w, s1[1] - qy * w), (s0[0] - qx * w, s0[1] - qy * w)],
                        INK, SW_THIN * cv.u, close=True, fill="shirt"))
    return shirt, "".join(out)


def _beanie(head, r, cv) -> str:
    """Smooth knit cap on the top of the head, no pom-pom (A2 anchor)."""
    rr = r + 4 * cv.u
    pts = [(head[0] + rr * math.cos(math.radians(a)), head[1] + rr * math.sin(math.radians(a))) for a in range(195, 346, 10)]
    return path(pts, INK, SW_THIN * cv.u, close=True, fill="beanie")


def _face(head, r, face: str, col: str, cv) -> str:
    """Simple expressive face (B1 only): two dots and a mouth."""
    ex, ey, d = r * .34, -r * .12, 3.8 * cv.u
    eyes = circle(head[0] - ex, head[1] + ey, d, col, 2 * cv.u, fill=col) + circle(head[0] + ex, head[1] + ey, d, col, 2 * cv.u, fill=col)
    mx, my, mw = head[0], head[1] + r * .38, r * .34
    w = SW_THIN * cv.u * .8
    mouths = {
        "neutral": path([(mx - mw, my), (mx + mw, my)], col, w),
        "happy": curve(f"M{mx - mw:.1f},{my - 3:.1f} Q{mx:.1f},{my + mw * .9:.1f} {mx + mw:.1f},{my - 3:.1f}", col, w),
        "sad": curve(f"M{mx - mw:.1f},{my + 6:.1f} Q{mx:.1f},{my - mw * .7:.1f} {mx + mw:.1f},{my + 6:.1f}", col, w),
        "worried": path([(mx - mw, my + 2), (mx - mw / 3, my - 3), (mx + mw / 3, my + 3), (mx + mw, my - 2)], col, w),
        "shock": circle(mx, my + 2, r * .14, col, w),
    }
    return eyes + mouths.get(face, mouths["neutral"])


def poses() -> dict[str, list[str]]:
    return {"bodies": list(BODIES), "arms": list(ARMS), "legs": list(LEGS)}
