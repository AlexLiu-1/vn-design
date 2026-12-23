"""Foot-slide check: the hip speed that keeps planted feet still, and how far feet still drift.

  python3 -m engine.slide [ACTION ...]        (default: walk run)

For a travelling loop, the ankle and the toe of each foot are "planted" while they are within TOL px of the
ground. The stride (px the hip moves per cycle) is fitted so planted points stay as still as possible in the
world; the largest remaining drift of one planted point is the residual slide.
"""
from __future__ import annotations

import logging
import sys
from dataclasses import dataclass

from .library import Action, Library, sample
from .rig import place

TOL = 2.0
CLEAR = 13.0     # foot_clear used by rig.place for side-view feet
N = 480


@dataclass(frozen=True)
class SlideReport:
    stride: float        # px of hip travel per cycle at scale 1
    max_drift: float     # px, worst planted point (scale 1)


def fit(lib: Library, act: Action) -> SlideReport:
    period = 1.0
    rel: dict[tuple[int, int], list[tuple[float, float, float]]] = {}
    for i in range(N):
        u = i / N * period
        pl = place(sample(act, u), act.view, lib.body, 0.0, 0.0)
        for li, lg in enumerate(pl.legs):
            for pi, p in ((0, lg[2]), (1, lg[3])):
                rel.setdefault((li, pi), []).append((u, p[0], p[1]))
    dt = period / N
    num, den = 0.0, 0
    for rows in rel.values():
        for a, b in zip(rows, rows[1:]):
            if a[2] >= -CLEAR - TOL and b[2] >= -CLEAR - TOL:
                num += -(b[1] - a[1]) / dt
                den += 1
    if den == 0:
        return SlideReport(0.0, 0.0)
    v = num / den                       # px per unit cycle
    worst = 0.0
    for rows in rel.values():
        cur: list[float] = []
        for u, x, y in rows + [(0.0, 0.0, 1e9)]:
            if y >= -CLEAR - TOL:
                cur.append(x + v * u)
            elif cur:
                worst = max(worst, max(cur) - min(cur)) if len(cur) > 3 else worst
                cur = []
    return SlideReport(v, worst)


def stride_px(lib: Library, act: Action) -> float:
    return fit(lib, act).stride


def main(argv: list[str]) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    lib = Library()
    for name in argv or ["walk", "run"]:
        act = lib.action(name)
        r = fit(lib, act)
        speed = r.stride / act.default_sec
        logging.info("%-5s stride %.0f px/cycle (%.2f body heights per cycle), cycle %.2f s -> %.0f px/s, "
                     "worst planted-foot drift %.1f px", name, r.stride, r.stride / 480, act.default_sec, speed, r.max_drift)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
