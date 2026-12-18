"""Arms and hands for the bust, drawn in the head's scale: a hand about half a head tall, a forearm as wide as the neck.

The sweater already covers the shoulders, so an arm that hangs down is simply not drawn; a gesture lifts the hand from a rest point below
the picture to a spot near the face. In a bust shot the elbow is far below the bottom edge, so each gesture gives the hand centre and
`dir`, the direction from the wrist toward the elbow. Only the forearm and the hand are drawn: the forearm comes up from the bottom edge
(a real forearm is about a head tall at this scale) and the upper arm and the shoulder are never seen. Sleeves are a darker red than the sweater so an arm in front of the chest still reads.
Arm names are the viewer's: "l" = the arm on the left of the picture, "r" = the one on the right (the character's left hand).
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

REST = {"l": (120.0, 900.0), "r": (480.0, 900.0)}         # hand centre of a hanging arm, below the picture
FOREARM = 400.0                                           # wrist -> elbow: the elbow is below the picture for every gesture
HAND = 70.0                                               # wrist -> hand centre
SLEEVE, CUFF, SKIN, SKIN_LINE = "#B02B28", "#8E2420", "#F2C4A3", "#D7A27E"
# hand centre of the viewer's-right arm (the left arm mirrors x about the centre line); `dir` = wrist -> elbow
GESTURES: dict[str, dict[str, Any]] = {
    "chin": {"hand": (326.0, 440.0), "dir": (0.34, 0.94), "kind": "fist", "en": "rests on the chin"},
    "mouth": {"hand": (318.0, 352.0), "dir": (0.40, 0.92), "kind": "open", "en": "covers the mouth"},
    "cheek": {"hand": (396.0, 332.0), "dir": (0.30, 0.95), "kind": "open", "en": "rests on the cheek"},
    "wave": {"hand": (486.0, 324.0), "dir": (0.20, 0.98), "kind": "open", "en": "raised, waving"},
    "point": {"hand": (480.0, 318.0), "dir": (0.16, 0.99), "kind": "point", "en": "raised with the index finger pointing up"},
}


@dataclass(frozen=True)
class ArmState:
    """One arm: a gesture name and how far it is raised (0 = hanging, 1 = fully in place)."""
    gesture: str = "chin"
    weight: float = 0.0
    phase: float = 0.0            # seconds into the gesture, for the wave


def _lerp(a: tuple[float, float], b: tuple[float, float], k: float) -> tuple[float, float]:
    return (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)


def _dir(arm: str, st: ArmState) -> tuple[float, float]:
    dx, dy = GESTURES[st.gesture]["dir"]
    return (-dx if arm == "l" else dx), dy


def hand_centre(arm: str, st: ArmState) -> tuple[float, float]:
    hx, hy = GESTURES[st.gesture]["hand"]
    if arm == "l":
        hx = 600.0 - hx
    return _lerp(REST[arm], (hx, hy), st.weight)


def geometry(arm: str, st: ArmState) -> tuple[tuple[float, float], tuple[float, float]]:
    """(elbow, wrist) of an arm: the elbow is always below the picture."""
    c = hand_centre(arm, st)
    dx, dy = _dir(arm, st)
    w = (c[0] + dx * HAND, c[1] + dy * HAND)
    return (w[0] + dx * FOREARM, w[1] + dy * FOREARM), w


def _hand(kind: str, thumb_side: float) -> str:
    """A flat mitten hand in local coordinates: origin at the hand centre, +x toward the fingertips, `thumb_side` = +1 / -1 for the thumb's side."""
    s = thumb_side
    thumb = f'<ellipse cx="-8" cy="{s * 50:g}" rx="38" ry="18" transform="rotate({s * 28:g} -8 {s * 50:g})" fill="{SKIN}"/>'
    if kind == "fist":
        return (thumb + f'<rect x="-52" y="-46" width="104" height="92" rx="40" fill="{SKIN}"/>'
                f'<path d="M14 -34L14 34M34 -30L34 30" stroke="{SKIN_LINE}" stroke-width="5" stroke-linecap="round"/>')
    if kind == "point":                                   # the index finger sticks out of a fist, on the side away from the thumb
        return thumb + (f'<rect x="-52" y="-46" width="104" height="92" rx="40" fill="{SKIN}"/>'
                        f'<rect x="30" y="{-s * 26 - 12:g}" width="100" height="24" rx="12" fill="{SKIN}"/>')
    out = thumb + f'<rect x="-52" y="-46" width="150" height="92" rx="44" fill="{SKIN}"/>'
    return out + f'<path d="M52 -26L92 -26M56 0L96 0M52 26L92 26" stroke="{SKIN_LINE}" stroke-width="5" stroke-linecap="round"/>'


def arm_svg(arm: str, st: ArmState) -> str:
    """The arm as SVG in design space; empty while it hangs (weight ~ 0)."""
    if st.weight < 0.02:
        return ""
    e, w = geometry(arm, st)
    c = hand_centre(arm, st)
    dx, dy = _dir(arm, st)
    ang = math.degrees(math.atan2(-dy, -dx))              # the hand points from the wrist away from the elbow
    if st.gesture == "wave":
        ang += 16.0 * math.sin(2 * math.pi * 2.5 * st.phase) * st.weight
    # the thumb goes toward the face: the local +y axis points to (-sin, cos) of the angle
    toward_face = 300.0 - c[0]
    thumb = 1.0 if -math.sin(math.radians(ang)) * toward_face > 0 else -1.0
    cx, cy = c
    cuff_end = (w[0] + dx * 34, w[1] + dy * 34)
    body = (f'<path d="M{e[0]:.1f} {e[1]:.1f}L{w[0]:.1f} {w[1]:.1f}" fill="none" stroke="{SLEEVE}" stroke-width="86" stroke-linecap="round"/>'
            f'<path d="M{w[0]:.1f} {w[1]:.1f}L{cuff_end[0]:.1f} {cuff_end[1]:.1f}" stroke="{CUFF}" stroke-width="92" stroke-linecap="round"/>')
    hand = f'<g transform="translate({cx:.1f} {cy:.1f}) rotate({ang:.1f})">{_hand(GESTURES[st.gesture]["kind"], thumb)}</g>'
    return f'<g opacity="{min(1.0, st.weight * 4):.2f}">{body}{hand}</g>'
