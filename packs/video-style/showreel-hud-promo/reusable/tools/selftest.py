#!/usr/bin/env python3
"""Runs each generator once and checks its output is well formed. No network, writes only to a temp dir."""
import json, subprocess, sys, tempfile, os, xml.dom.minidom
here = os.path.dirname(os.path.abspath(__file__))
def run(*args):
    return subprocess.run([sys.executable, "-I", *args], capture_output=True, text=True, check=True, cwd=here).stdout
d = json.loads(run("gen_line_chart.py")); assert len(d["segments"]) > 20 and len(d["area_mask_points"]) >= 15
c = json.loads(run("gen_card_keyframes.py")); assert len(c) == 25
for k, v in c.items():
    assert all(0 <= f.get("x", .5) <= 1 for f in v), k
    ts = [f["atSec"] for f in v]; assert all(b - a >= .05 for a, b in zip(ts, ts[1:])), k
for side in ("left", "right"):
    t = json.loads(run("gen_ticker_keyframes.py", "--dir", side)); assert len(t) == 10
g = json.loads(run("gen_tear_masks.py")); assert 12 <= len(g["mask_top"]) <= 64 and len(g["mask_bottom"]) >= 12
for k in ("keyframes_top", "keyframes_bottom"):
    assert all(0 <= f["x"] <= 1 and 0 <= f["y"] <= 1 for f in g[k]), k
with tempfile.TemporaryDirectory() as tmp:
    out = os.path.join(tmp, "p.svg"); run("gen_particle_sphere.py", "--out", out); xml.dom.minidom.parse(out)
print("selftest ok")
