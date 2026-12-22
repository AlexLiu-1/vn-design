"""The office desk of the front-view desk scenario: a wood-coloured top seen from a little above, a front panel that hides the seated
figure's legs, and the things lying on it (a cup, a phone). Everything is drawn in rig px in the figure's own coordinate system
(origin on the floor under the hip), so it scales and moves with the figure under any camera.

Where things lie comes from the poses: the cup stands where the near hand holds it in `item.pose`, and the desk top is the plane the
cup's base rests on. A thing that is in the hand during the segment (`hold`) is not drawn on the desk."""
from __future__ import annotations

from typing import Any, Mapping

from .library import Library
from .props import CUP_H, HAND_LIFT, _cup, hand_centre
from .rig import _f, hold_arm, inkify, place

SURFACE_DEPTH = 22.0          # the visible top surface, from the front edge back (rig px)
EDGE = 12.0                   # thickness of the front edge
PHONE_FLAT = (72.0, 9.0)      # a phone lying on the desk: width, thickness (rig px)
PHONE_HELD = (42.0, 78.0)     # a phone in the hand: width, height
HALF_SPAN = 4000.0            # the desk is wider than any frame


def _rest_spot(lib: Library, pose: str, hold: str) -> tuple[float, float]:
    pl = place(lib.pose(pose, "front"), "front", lib.body, 0.0, 0.0)
    hx, hy = hand_centre(pl, hold_arm(hold, "front"))
    return hx, hy


def layout(lib: Library, spec: Mapping[str, Any]) -> dict[str, Any]:
    """{"top": y of the plane the things stand on, "items": [{"type", "x", "y"}]} in rig px, y down from the floor. The first item with a cup
    sets the height of the desk top (the base of the cup is 0.18 of its height below the hand centre ... see props._cup)."""
    items = []
    top = None
    for it in spec.get("items", []):
        hx, hy = _rest_spot(lib, it["pose"], it["type"])
        if it["type"] == "cup":
            base = hy - CUP_H * HAND_LIFT + CUP_H / 2
        else:
            base = hy + 20.0 + (0 if top is None else 0)
        items.append({"type": it["type"], "x": hx, "y": base, "hand_y": hy})
        if it["type"] == "cup" and top is None:
            top = base
    if top is None:
        raise ValueError("a desk needs a cup item (the cup base sets the desk-top height)")
    return {"top": top, "items": items}


def phone_flat(tok: Mapping[str, Any], x: float, y: float) -> str:
    w, t = PHONE_FLAT
    c = tok["colors"]["phone"]
    return inkify(f'<rect x="{_f(x - w / 2)}" y="{_f(y - t)}" width="{_f(w)}" height="{_f(t)}" rx="3" fill="{c}"/>', tok)


def phone_held(tok: Mapping[str, Any]) -> str:
    """The phone upright, back toward the camera, centred on the origin."""
    w, h = PHONE_HELD
    c = tok["colors"]["phone"]
    return inkify(f'<rect x="{_f(-w / 2)}" y="{_f(-h / 2)}" width="{_f(w)}" height="{_f(h)}" rx="8" fill="{c}"/>', tok)


def layers(lib: Library, tok: Mapping[str, Any], lay: Mapping[str, Any], holding: str | None) -> tuple[str, str]:
    """(behind the figure, in front of the figure): the desk top and the things on it, then the front panel."""
    c = tok["colors"]
    top = lay["top"]
    surf = (f'<rect x="{_f(-HALF_SPAN)}" y="{_f(top - SURFACE_DEPTH)}" width="{_f(2 * HALF_SPAN)}" height="{_f(SURFACE_DEPTH + EDGE)}" '
            f'fill="{c["desk_top"]}"/>')
    behind = inkify(surf, tok)
    for it in lay["items"]:
        if it["type"] == holding:
            continue
        if it["type"] == "cup":
            behind += (f'<g transform="translate({_f(it["x"])} {_f(it["hand_y"])}) translate(0 {_f(-CUP_H * HAND_LIFT)})">'
                       f'{_cup(tok, 1.0)}</g>')
        elif it["type"] == "phone":
            behind += phone_flat(tok, it["x"], it["y"])
    panel = (f'<rect x="{_f(-HALF_SPAN)}" y="{_f(top + EDGE)}" width="{_f(2 * HALF_SPAN)}" height="{_f(HALF_SPAN)}" fill="{c["desk"]}"/>')
    return behind, inkify(panel, tok)
