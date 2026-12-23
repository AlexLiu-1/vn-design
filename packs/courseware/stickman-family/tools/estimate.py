#!/usr/bin/env python3
"""Credit estimate for a stickman video before anything runs (standard library only).

usage:
  python3 -I estimate.py --words 230 --scenes 9 [--sample-grid 1] [--scene-image 0] [--prop 0] [--video 0]
Measured on 2026-11-27 (medium quality, 2K): Storyboard 3.7 per run whatever the panel count; character sheet 1K ~1.4;
TTS ~0.13 per English word (231 words ~ 30; the node preview shows ~1 and is NOT the price); scene image ~1.4; prop ~2.3.
Video nodes are not estimated: ask for a quote (74-90 each at 480p in the template) and keep them off by default.
Prints a low-high range (TTS +/-25 %, everything else +/-10 %) - quote the range, not a single number.
"""
import sys
a = sys.argv
g = lambda k, d: float(a[a.index(k) + 1]) if k in a else d
words, scenes = g('--words', 0), g('--scenes', 0)
rows = [('TTS (whole narration)', words * 0.13, 0.25), ('character sheet', 1.4, 0.1),
        ('Storyboard, first scene sample (3x3 or 2x2)', 3.7 * g('--sample-grid', 1), 0.1),
        ('Storyboard, one per remaining scene', 3.7 * scenes, 0.1),
        ('scene image(s)', 1.4 * g('--scene-image', 0), 0.1), ('prop image(s)', 2.3 * g('--prop', 0), 0.1)]
lo = hi = 0
print(f'{"item":46s} {"est":>7s} {"range":>14s}')
for n, v, r in rows:
    if v <= 0: continue
    lo += v * (1 - r); hi += v * (1 + r); print(f'{n:46s} {v:7.1f} {v*(1-r):6.1f}-{v*(1+r):6.1f}')
print(f'{"TOTAL":46s} {lo/2+hi/2:7.1f} {lo:6.1f}-{hi:6.1f}  credits (video nodes excluded)')
