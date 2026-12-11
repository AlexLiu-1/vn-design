#!/usr/bin/env python3
"""Particle-sphere SVG for scene 4 (reconstruction of the author's generator).

A halo, two orbit ellipses that draw themselves, and N particles on a rotating sphere
that gather into the centre at the end. SMIL animation, 1.6 s, 1080x1920, transparent.
Place it with add_overlay at the scene start, full frame, durationSec 1.6.
Writes one SVG file; no network.

  python3 gen_particle_sphere.py --out particle-sphere.svg [--radius 430] [--cy 780]
"""
import argparse, math, random

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--radius", type=float, default=430)
ap.add_argument("--cx", type=float, default=540)
ap.add_argument("--cy", type=float, default=780)
ap.add_argument("--n", type=int, default=170)
ap.add_argument("--dur", type=float, default=1.6)
ap.add_argument("--samples", type=int, default=17)
ap.add_argument("--seed", type=int, default=7)
a = ap.parse_args()
random.seed(a.seed)
INK, ORANGE, PAPER = "#11110F", "#F44F21", "#F7F4EC"
K = a.samples
times = [i/(K-1) for i in range(K)]
keytimes = ";".join(f"{t:.4f}" for t in times)

def sphere_point(i, n):
    y = 1 - 2*(i + .5)/n
    r = math.sqrt(1 - y*y)
    th = i*math.pi*(3 - math.sqrt(5))
    return r*math.cos(th), y, r*math.sin(th)

def gather(t):  # 0 until 0.62 of the timeline, then 1 at 0.95
    return min(1, max(0, (t - .62)/.33))**2

parts = []
parts.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">')
parts.append(f'<defs><radialGradient id="g"><stop offset="0" stop-color="{ORANGE}" stop-opacity="0.45"/>'
             f'<stop offset="0.6" stop-color="#8C3A1F" stop-opacity="0.18"/><stop offset="1" stop-color="{INK}" stop-opacity="0"/></radialGradient></defs>')
parts.append(f'<circle cx="{a.cx}" cy="{a.cy}" r="{a.radius}" fill="url(#g)" opacity="0"><animate attributeName="opacity" '
             f'values="0;0;1;1;0" keyTimes="0;0.25;0.35;0.75;0.95" dur="{a.dur}s" fill="freeze"/></circle>')
for sign in (-28, 28):
    parts.append(f'<ellipse cx="{a.cx}" cy="{a.cy}" rx="{a.radius*0.7:.0f}" ry="{a.radius*0.24:.0f}" fill="none" stroke="{PAPER}" '
                 f'stroke-opacity="0.75" stroke-width="3" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" '
                 f'transform="rotate({sign} {a.cx} {a.cy})"><animate attributeName="stroke-dashoffset" values="1;1;0;0" '
                 f'keyTimes="0;0.0625;0.3125;1" dur="{a.dur}s" fill="freeze"/><animate attributeName="stroke-opacity" '
                 f'values="0.75;0.75;0" keyTimes="0;0.62;0.78" dur="{a.dur}s" fill="freeze"/></ellipse>')
for i in range(a.n):
    x, y, z = sphere_point(i, a.n)
    rr = random.uniform(3.5, 8)
    col = PAPER if random.random() < .38 else ORANGE
    xs, ys = [], []
    for t in times:
        ang = t*math.pi*1.2
        xr = x*math.cos(ang) + z*math.sin(ang)
        k = 1 - gather(t)
        xs.append(a.cx + xr*a.radius*k)
        ys.append(a.cy + y*a.radius*k*0.92)
    parts.append(f'<circle r="{rr:.1f}" fill="{col}" opacity="0.95" cx="{xs[0]:.1f}" cy="{ys[0]:.1f}">'
                 f'<animate attributeName="cx" values="{";".join(f"{v:.1f}" for v in xs)}" keyTimes="{keytimes}" dur="{a.dur}s" fill="freeze"/>'
                 f'<animate attributeName="cy" values="{";".join(f"{v:.1f}" for v in ys)}" keyTimes="{keytimes}" dur="{a.dur}s" fill="freeze"/>'
                 f'<animate attributeName="opacity" values="0;0.95;0.95;0" keyTimes="0;0.1;0.9;1" dur="{a.dur}s" fill="freeze"/></circle>')
parts.append('</svg>')
open(a.out, "w").write("".join(parts))
print("wrote", a.out)
