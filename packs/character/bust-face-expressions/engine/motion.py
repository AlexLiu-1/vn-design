"""A timeline of face, head, speech and hand events -> the state of the bust at any time, and the written action script.

{ "fps": 12, "total": 10.0,
  "face":  [ {"t": 0, "expr": "neutral"}, {"t": 1.5, "expr": "surprise", "blend": 0.25, "intensity": 1.0} ],
  "head":  [ {"t": 2, "do": "nod", "dur": 1.2, "amp": 10, "cycles": 2},  {"t": 4, "do": "turn", "dur": 2, "to": -28} ],
  "speak": [ {"t": 5, "dur": 2.5, "amp": 0.8} ],
  "hands": [ {"t": 6, "dur": 2, "do": "chin", "arm": "r"} ] }

Head actions: nod (pitch, + = down), shake (yaw), and the held ones turn (yaw, + = toward the picture's right), look (pitch, + = down),
tilt (roll, + = clockwise). `amp` is the swing of nod / shake in degrees, `to` the angle a held action reaches, `cycles` the number of
swings, `hold` the share of the duration spent at the angle (default 0.4).
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Mapping

from .arms import GESTURES, ArmState
from .face import DESCRIBE, EXPRESSIONS, Face, mix, speaking

SWING = {"nod": "pitch", "shake": "yaw"}
HELD = {"turn": "yaw", "look": "pitch", "tilt": "roll"}
EASE = 0.35                                               # seconds to raise / lower a hand
DEFAULT_BLEND = 0.2


@dataclass(frozen=True)
class State:
    face: Face
    yaw: float
    pitch: float
    roll: float
    arms: dict[str, ArmState]


def smooth(x: float) -> float:
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def check(tl: Mapping[str, Any]) -> None:
    """Refuse an unknown name with the choices, so a typo fails early."""
    for b in tl.get("face", []):
        if b["expr"] not in EXPRESSIONS:
            raise ValueError(f"unknown expression {b['expr']!r}; choose from {', '.join(EXPRESSIONS)}")
    for h in tl.get("head", []):
        if h["do"] not in {**SWING, **HELD}:
            raise ValueError(f"unknown head action {h['do']!r}; choose from {', '.join({**SWING, **HELD})}")
    for g in tl.get("hands", []):
        if g["do"] not in GESTURES or g.get("arm", "r") not in ("l", "r", "both"):
            raise ValueError(f"unknown gesture {g['do']!r} / arm {g.get('arm')!r}; choose from {', '.join(GESTURES)} and l / r / both")


def _beats(tl: Mapping[str, Any]) -> list[dict[str, Any]]:
    return sorted(tl.get("face", [{"t": 0, "expr": "neutral"}]), key=lambda b: b["t"])


def _target(b: Mapping[str, Any]) -> Face:
    return mix(EXPRESSIONS["neutral"], EXPRESSIONS[b["expr"]], float(b.get("intensity", 1.0)))


def face_at(tl: Mapping[str, Any], t: float) -> Face:
    beats = _beats(tl)
    cur = Face()
    prev = _target(beats[0])
    for b in beats:
        if b["t"] > t:
            break
        blend = float(b.get("blend", DEFAULT_BLEND))
        k = smooth((t - b["t"]) / blend) if blend > 0 else 1.0
        cur = mix(prev, _target(b), k)
        if k >= 1.0:
            prev = cur
    for s in tl.get("speak", []):
        if s["t"] <= t <= s["t"] + s["dur"]:
            env = smooth((t - s["t"]) / 0.12) * smooth((s["t"] + s["dur"] - t) / 0.12)
            cur = speaking(cur, env * float(s.get("amp", 0.8)) * abs(math.sin(2 * math.pi * float(s.get("rate", 2.2)) * (t - s["t"]))))
    return cur


def _head_value(h: Mapping[str, Any], t: float) -> float:
    u = (t - h["t"]) / h["dur"]
    if not 0.0 <= u <= 1.0:
        return 0.0
    if h["do"] in SWING:
        return float(h.get("amp", 10.0)) * math.sin(2 * math.pi * float(h.get("cycles", 1)) * u)
    hold = float(h.get("hold", 0.4))
    ramp = (1.0 - hold) / 2.0
    env = min(smooth(u / ramp) if ramp > 0 else 1.0, smooth((1 - u) / ramp) if ramp > 0 else 1.0)
    return float(h["to"]) * env


def head_at(tl: Mapping[str, Any], t: float) -> tuple[float, float, float]:
    v = {"yaw": 0.0, "pitch": 0.0, "roll": 0.0}
    for h in tl.get("head", []):
        v[{**SWING, **HELD}[h["do"]]] += _head_value(h, t)
    return v["yaw"], v["pitch"], v["roll"]


def arms_at(tl: Mapping[str, Any], t: float) -> dict[str, ArmState]:
    out: dict[str, ArmState] = {}
    for g in sorted(tl.get("hands", []), key=lambda g: g["t"]):
        e = min(EASE, g["dur"] / 2)
        w = smooth((t - g["t"]) / e) * smooth((g["t"] + g["dur"] - t) / e)
        if w <= 0:
            continue
        for arm in (("l", "r") if g.get("arm", "r") == "both" else (g.get("arm", "r"),)):
            out[arm] = ArmState(g["do"], w, t - g["t"])
    return out


def state_at(tl: Mapping[str, Any], t: float) -> State:
    yaw, pitch, roll = head_at(tl, t)
    return State(face_at(tl, t), yaw, pitch, roll, arms_at(tl, t))


# --- the written script ------------------------------------------------------------------------------------------------------

def _breaks(tl: Mapping[str, Any]) -> list[float]:
    ts = {0.0, float(tl["total"])}
    beats = _beats(tl)
    for b in beats:
        ts |= {float(b["t"]), float(b["t"]) + float(b.get("blend", DEFAULT_BLEND))}
    for key in ("head", "speak", "hands"):
        for e in tl.get(key, []):
            ts |= {float(e["t"]), float(e["t"]) + float(e["dur"])}
    return sorted(t for t in ts if 0.0 <= t <= float(tl["total"]))


def _angle(h: Mapping[str, Any]) -> str:
    to = float(h.get("to", 0.0))
    if h["do"] == "turn":
        return f"head turns to the {'right' if to > 0 else 'left'} of the picture, {abs(to):g} deg"
    if h["do"] == "look":
        return f"head {'lowers' if to > 0 else 'lifts'} {abs(to):g} deg"
    return f"head tilts toward the {'right' if to > 0 else 'left'} shoulder, {abs(to):g} deg"


def _short(expr: str) -> str:
    """The name of an expression: the part of its description before the colon."""
    return DESCRIBE[expr].split(":")[0]


def _detail(expr: str) -> str:
    return DESCRIBE[expr].split(":", 1)[1].strip()


def _segment_body(tl: Mapping[str, Any], t0: float, t1: float) -> str:
    mid = (t0 + t1) / 2
    beats = _beats(tl)
    cur = [b for b in beats if b["t"] <= mid][-1] if any(b["t"] <= mid for b in beats) else beats[0]
    idx = beats.index(cur)
    blend = float(cur.get("blend", DEFAULT_BLEND))
    inten = float(cur.get("intensity", 1.0))
    mild = f" (at {inten * 100:.0f}% strength, subtler than the standard)" if inten < 0.95 else ""
    if idx > 0 and cur["t"] <= mid < cur["t"] + blend:
        pv = beats[idx - 1]["expr"]
        parts = [f"expression eases from '{_short(pv)}' to '{_short(cur['expr'])}' over {blend:g} s: {_detail(cur['expr'])}{mild}"]
    elif t0 > cur["t"] + blend + 1e-6:                      # the same face as the line before: just say it holds
        parts = [f"expression holds '{_short(cur['expr'])}'"]
    else:
        parts = [f"expression '{_short(cur['expr'])}': {_detail(cur['expr'])}{mild}"]
    for h in tl.get("head", []):
        if h["t"] <= mid <= h["t"] + h["dur"]:
            if h["do"] in SWING:
                n, amp = h.get("cycles", 1), h.get("amp", 10)
                parts.append(f"{'nods' if h['do'] == 'nod' else 'shakes the head'} {n:g} time(s), swing +/-{amp:g} deg over {h['dur']:g} s")
            else:
                parts.append(_angle(h))
    for s in tl.get("speak", []):
        if s["t"] <= mid <= s["t"] + s["dur"]:
            parts.append(f"the mouth opens and closes as if talking (about {float(s.get('rate', 2.2)):g} syllables a second)")
    for g in tl.get("hands", []):
        if g["t"] <= mid <= g["t"] + g["dur"]:
            who = {"r": "the character's left hand (right of the picture)",
                   "l": "the character's right hand (left of the picture)",
                   "both": "both hands"}[g.get("arm", "r")]
            parts.append(f"{who} {GESTURES[g['do']]['en']}")
    return "; ".join(parts)


def script_text(tl: Mapping[str, Any]) -> str:
    bs = _breaks(tl)
    segs: list[tuple[float, float, str]] = []
    for a, b in zip(bs, bs[1:]):
        if b - a <= 1e-6:
            continue
        body = _segment_body(tl, a, b)
        if segs and segs[-1][2] == body:
            segs[-1] = (segs[-1][0], b, body)                       # nothing changed: one line for the stretch
        else:
            segs.append((a, b, body))
    out = [f"# Face and head action script ({float(tl['total']):g} s, bust shot, locked-off camera)", "",
           "Camera: locked-off, head-and-shoulders bust, the character centred; a plain flat background, nothing else in frame. The mouth stays closed unless the character is talking.", ""]
    out += [f"- {a:g}-{b:g} s: {e}" for a, b, e in segs]
    return "\n".join(out) + "\n"
