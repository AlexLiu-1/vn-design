"""Hand-held props. A segment (or an action) can say `"hold": "cup"`: the prop is drawn on the near hand in every frame of it.

The prop follows the arm, so it needs no angles of its own: its tilt comes from where the forearm points (upright while the
forearm is level, tipping toward the face as the forearm rises to the mouth)."""
from __future__ import annotations

import math
from typing import Any, Mapping

from .rig import FRONTAL, Placed, Pt, _f, hold_arm, inkify

HOLDABLE = ("cup", "phone")
# the hand that carries a prop is `hold_arm(prop, view)` (rig.py): the near hand in side view; in front view the cup is in the image-left
# hand, the phone in the image-right hand
CUP_W_TOP, CUP_W_BOT, CUP_H = 50.0, 39.0, 62.0     # rig px
HAND_LIFT = 0.18              # the cup sits this share of its height above the hand centre, so the fist covers its lower half
HEAD_NEAR, HEAD_FAR = 50.0, 100.0   # front view: the cup tips toward the face between these hand-to-head distances (rig px)
TILT_MAX = 48.0               # degrees the cup leans toward the face when the forearm points at the mouth
PHONE_LIFT = 24.0              # the phone sits this far above the hand centre (the fist covers its lower end)
PROP_MARGIN = 60.0            # px around the wrist that bounds() adds for a held prop


def cup_tilt(pl: Placed) -> float:
    """Cup lean in degrees, + toward the facing direction. 0 while the forearm points forward or down, up to -TILT_MAX when it
    points back-and-up at the mouth (a sip)."""
    if pl.view in FRONTAL:                             # seen from the front the tip can only be told from how close the hand is to the face
        hx, hy = hand_centre(pl, hold_arm("cup", pl.view))
        d = math.hypot(hx - pl.head[0], hy - pl.head[1])
        k = min(max((HEAD_FAR - d) / (HEAD_FAR - HEAD_NEAR), 0.0), 1.0)
        return TILT_MAX * k                            # the image-left hand holds the cup: its rim tips toward image-right (clockwise)
    _, e, w = pl.arms[hold_arm("cup", pl.view)]
    dx, dy = (w[0] - e[0]) * pl.sign, w[1] - e[1]
    theta = math.degrees(math.atan2(dx, -dy))          # forearm direction measured from straight up, + toward the facing side
    k = min(max((90.0 - theta) / 147.0, 0.0), 1.0)
    return -TILT_MAX * k


def hand_centre(pl: Placed, arm: int = 0) -> Pt:
    _, e, w = pl.arms[arm]
    ux, uy = w[0] - e[0], w[1] - e[1]
    n = math.hypot(ux, uy) or 1.0
    return (w[0] + ux / n * 11.0, w[1] + uy / n * 11.0)


def _cup(tok: Mapping[str, Any], sign: float) -> str:
    """A mug, centred on the middle of its body, opening up (-y); handle on the side away from where the figure faces."""
    c = tok["colors"]
    hw_t, hw_b, h = CUP_W_TOP / 2, CUP_W_BOT / 2, CUP_H / 2
    body = f'M{_f(-hw_t)} {_f(-h)}L{_f(hw_t)} {_f(-h)}L{_f(hw_b)} {_f(h)}L{_f(-hw_b)} {_f(h)}Z'
    water = f'M{_f(-hw_t + 2.5)} {_f(-h + 10)}L{_f(hw_t - 2.5)} {_f(-h + 10)}L{_f(hw_b - 1.5)} {_f(h - 4)}L{_f(-hw_b + 1.5)} {_f(h - 4)}Z'
    hx = -sign * (hw_t + 1)
    handle_d = f"M{_f(hx)} {_f(-h + 12)}C{_f(hx - sign * 13)} {_f(-h + 12)} {_f(hx - sign * 13)} {_f(h - 12)} {_f(hx)} {_f(h - 12)}"
    ink = tok.get("ink") if tok.get("render_style") == "outline" else None
    handle = ""
    if ink:
        handle += f'<path d="{handle_d}" fill="none" stroke="{ink["color"]}" stroke-width="{_f(8 + 2 * ink["rig"])}" stroke-linecap="round"/>'
    handle += f'<path d="{handle_d}" fill="none" stroke="{c["cup"]}" stroke-width="8" stroke-linecap="round"/>'
    inner = handle + f'<path d="{body}" fill="{c["cup"]}"/>' + f'<path d="{water}" fill="{c["cup_water"]}"/>'
    return inkify(inner, tok)


def hold_svg(pl: Placed, tok: Mapping[str, Any]) -> str:
    """The held prop plus a fist closed over its lower half, in rig px (same coordinates as the figure)."""
    if not pl.hold:
        return ""
    if pl.hold not in HOLDABLE:
        raise ValueError(f"unknown hold prop {pl.hold!r}; choose from {HOLDABLE}")
    cx, cy = hand_centre(pl, hold_arm(pl.hold, pl.view))
    skin = tok["colors"].get("fist", tok["colors"]["skin"])     # skeleton style: a neutral grey fist, not a skin-coloured one
    fx, fy = (tok.get("tube") or {}).get("fist", (18, 15))      # tube style: no hands, so only a small knuckle over the prop
    if pl.hold == "phone":                             # an upright block in the hand (the user asked for a plain rectangle)
        from .desk import phone_held
        phone = f'<g transform="translate({_f(cx)} {_f(cy)}) translate(0 {_f(-PHONE_LIFT)})">{phone_held(tok)}</g>'
        return phone + inkify(f'<ellipse cx="{_f(cx)}" cy="{_f(cy)}" rx="{fx}" ry="{fy}" fill="{skin}"/>', tok)
    tilt = cup_tilt(pl)
    s = pl.sign
    # the cup sits a little above the hand so that the fist covers its lower half
    cup = (f'<g transform="translate({_f(cx)} {_f(cy)}) rotate({_f(tilt * s)}) translate(0 {_f(-CUP_H * HAND_LIFT)})">{_cup(tok, s)}</g>')
    fist = inkify(f'<ellipse cx="{_f(cx)}" cy="{_f(cy)}" rx="{fx}" ry="{fy}" fill="{skin}"/>', tok)
    return cup + fist
