"""Motion-preview shot figures (animated): walker, runner (flipped), and four hand gestures. Feet on y=0.78, height <= 0.54."""
import sys, json
from pathlib import Path
PACK = Path(__file__).resolve().parents[2]            # works wherever the pack is installed, on macOS and Windows
sys.path.insert(0, str(PACK / "engine"))
import linework_fig as F
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else ".")   # output folder: python <script> <out_dir>
(OUT / "svg7").mkdir(parents=True, exist_ok=True)
FLOOR, HMAX = 0.78*1080, 0.54*1080
specs = {"g1_walk": (0.14, "walk-happy", False), "g2_run": (0.93, "run-excited", True), "g3_wave": (0.2, "wave-hello", False),
         "g4_point": (0.4, "point-at", False), "g5_thumb": (0.6, "thumbs-up", False), "g6_fist": (0.8, "fist-pump", False)}
out = {}
for name, (x, preset, flip) in specs.items():
    kw = {k: v for k, v in F.PRESETS[preset].items() if k != "note"}
    kw["flip"] = flip
    still = {k: v for k, v in kw.items() if k != "gait"}
    _, box = F.make(name, hip=(x*1920, 700), s=1.0, **still)
    sc = min(1.0, HMAX/(box[3]-box[1]))
    _, box = F.make(name, hip=(x*1920, 700), s=sc, **still)
    hy = 700 + FLOOR - box[3]
    svg, box = F.make(name, hip=(x*1920, hy), s=sc, anim=True, **kw)
    (OUT / "svg7" / (name + ".svg")).write_text(svg, encoding="utf-8")
    x0, y0, x1, y1 = box
    out[name] = {"x": round(x0/1920, 5), "y": round(y0/1080, 5), "width": round((x1-x0)/1920, 5), "height": round((y1-y0)/1080, 5), "scale": round(sc, 3),
                 "cx": round((x0+x1)/2/1920, 5)}
with open(OUT / "frames7.json", "w", encoding="utf-8") as fh:
    json.dump(out, fh, indent=1)
print(json.dumps(out))
