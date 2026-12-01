"""Element motion presets -> VN keyframes, each with a default sound effect.

A preset returns a Motion: keyframes with times RELATIVE to the motion start and values as deltas
(dx, dy in canvas fractions; opacity; scale; rotation in degrees), plus sound-effect cues.
The builder adds the shot start + `at`, the layer's base position, and the offset left by earlier motions.
Only elements move: there is no preset for whole-frame entrances, exits or transitions.
"""
from __future__ import annotations

from dataclasses import dataclass, field

# VN preset sound effects (free in VN 1.8.0; ids from search_resources 2026-11-27)
SFX = {
    "pop": {"id": "Cues/1758038400-Satisfying Cute Pop SFX", "volume": 0.4, "dur": 0.13},
    "whoosh": {"id": "Emotion/1758038400-Whoosh", "volume": 0.35, "dur": 0.43},
    "bling": {"id": "Ringing/Bling", "volume": 0.4, "dur": 0.92},
}
BLING_MAX = 2   # intensity-4 effect: at most twice per video


@dataclass
class Motion:
    keyframes: list[dict] = field(default_factory=list)   # {"t", "dx"?, "dy"?, "opacity"?, "scale"?, "rotation"?, "easing"?}
    sfx: list[tuple[float, str]] = field(default_factory=list)   # (t, "pop" | "whoosh" | "bling")

    @property
    def end_offset(self) -> tuple[float, float]:
        dx = dy = 0.0
        for k in self.keyframes:
            dx, dy = k.get("dx", dx), k.get("dy", dy)
        return dx, dy


def _k(t: float, **v) -> dict:
    return {"t": round(t, 3), **v}


def drop_in(dy=0.05, dur=0.3, sfx="pop", **_):
    """Falls into place from above and fades in (battery, phone, cross, check)."""
    return Motion([_k(0, opacity=0, dy=-dy), _k(dur, opacity=1, dy=0, easing="back-out")], [(dur, sfx)] if sfx else [])


def pop_from(dx=0.0, dy=0.04, dur=0.3, sfx="pop", **_):
    """Slides back to its place from an offset while fading in (icons popping out of a head)."""
    return Motion([_k(0, opacity=0, dx=dx, dy=dy), _k(dur, opacity=1, dx=0, dy=0, easing="back-out")], [(dur, sfx)] if sfx else [])


def fade_in(dur=0.3, sfx=None, **_):
    return Motion([_k(0, opacity=0), _k(dur, opacity=1)], [(0, sfx)] if sfx else [])


def fade_out(dur=0.3, **_):
    return Motion([_k(0, opacity=1), _k(dur, opacity=0)])


def scale_pop(start=0.5, dur=0.3, sfx="bling", **_):
    """Grows from `start` to full size with a bounce (best for elements at the canvas centre or pivot layers)."""
    return Motion([_k(0, opacity=0, scale=start), _k(dur, opacity=1, scale=1, easing="back-out")], [(0, sfx)] if sfx else [])


def slide_in(dx=0.12, dy=0.0, dur=0.5, sfx="whoosh", **_):
    """Appears offset and slides into place (door panel)."""
    return Motion([_k(0, opacity=0, dx=dx, dy=dy), _k(0.08, opacity=1, dx=dx, dy=dy), _k(dur, dx=0, dy=0, easing="cubic-out")],
                  [(0, sfx)] if sfx else [])


def slide_to(dx=-0.08, dy=0.0, dur=0.6, sfx="whoosh", **_):
    """Moves from its place by (dx, dy) and stays there (barbell pushed aside)."""
    return Motion([_k(0, dx=0, dy=0), _k(dur, dx=dx, dy=dy, easing="cubic-out")], [(0, sfx)] if sfx else [])


def jiggle(amp=0.004, step=0.12, count=6, axis="x", **_):
    """Quick side-to-side shake that ends where it started (buzzing phone, writing pen)."""
    key = "dx" if axis == "x" else "dy"
    ks = [_k(0, **{key: 0})]
    for i in range(1, count + 1):
        ks.append(_k(i * step, **{key: amp if i % 2 else -amp}))
    ks.append(_k((count + 1) * step, **{key: 0}))
    return Motion(ks)


def tremble(amp=0.003, step=0.15, dur=2.0, **_):
    """Continuous small shake for `dur` seconds (straining, scared)."""
    n = max(2, int(dur / step))
    return jiggle(amp=amp, step=step, count=n - 1)


def blink(low=0.15, period=0.5, count=2, **_):
    """Opacity dips `count` times and comes back (low battery, warning lines)."""
    ks = [_k(0, opacity=1)]
    for i in range(count):
        ks += [_k(i * period + period / 2, opacity=low, easing="ease"), _k((i + 1) * period, opacity=1, easing="ease")]
    return Motion(ks)


def breathe(low=0.4, period=1.0, count=2, **_):
    return blink(low=low, period=period, count=count)


def walk(dx=0.18, steps=8, step=0.3, bob=0.006, **_):
    """Moves right by dx with a step bob (flip the figure and use a negative dx to walk left)."""
    ks = [_k(i * step, dx=round(dx * i / steps, 4), dy=(-bob if i % 2 else 0)) for i in range(steps + 1)]
    return Motion(ks)


def rotate(deg=360, dur=3.0, **_):
    """Turns about the layer centre: use a pivot layer (clock and timer hands)."""
    return Motion([_k(0, rotation=0), _k(dur, rotation=deg, easing="linear")])


def grow(to=1.2, dur=1.2, sfx=None, **_):
    """Scales from 1 to `to` about the layer centre: use a pivot layer placed at the base of the object."""
    return Motion([_k(0, scale=1), _k(dur, scale=to, easing="ease")], [(0, sfx)] if sfx else [])


def drip(dy=0.08, dur=0.5, count=2, gap=0.2, **_):
    """Falls and fades, `count` times (sweat drops)."""
    ks, t = [], 0.0
    for _i in range(count):
        ks += [_k(t, opacity=0, dy=0), _k(t + 0.15, opacity=1), _k(t + dur, opacity=0, dy=dy, easing="ease-in")]
        t += dur + gap
    return Motion(ks)


PRESETS = {f.__name__: f for f in (drop_in, pop_from, fade_in, fade_out, scale_pop, slide_in, slide_to, jiggle,
                                    tremble, blink, breathe, walk, rotate, grow, drip)}


def make(spec: dict) -> Motion:
    """spec = {"preset": name, "at": seconds, ...params}; unknown params are ignored by the preset."""
    name = spec["preset"]
    if name not in PRESETS:
        raise KeyError(f"unknown motion '{name}'; known: {', '.join(sorted(PRESETS))}")
    params = {k: v for k, v in spec.items() if k not in ("preset", "at")}
    return PRESETS[name](**params)
