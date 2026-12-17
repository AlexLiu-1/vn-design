"""Animated sample figures (SMIL: blink, head rock, arm swing) at spec size: feet on y=0.78, height <= 0.54 of the frame.
Scale and floor are fixed on the still figure; the animated SVG is padded so swinging parts are not clipped."""
import sys, json
from pathlib import Path
PACK = Path(__file__).resolve().parents[2]            # works wherever the pack is installed, on macOS and Windows
sys.path.insert(0, str(PACK / "engine"))
import linework_fig as F
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else ".")   # output folder: python <script> <out_dir>
(OUT / "svg5").mkdir(parents=True, exist_ok=True)
FLOOR, HMAX = 0.78*1080, 0.54*1080
specs = {"f1_celebrate": (0.70, "celebrate"), "f2_worried": (0.70, "worried-head"), "f3_lookup": (0.30, "look-up-wow"),
         "f4_give": (0.30, "give-note"), "f5_step": (0.50, "step-forward"), "f6_cheer": (0.80, "cheer-laugh")}
out = {}
for name, (x, preset) in specs.items():
    kw = {k: v for k, v in F.PRESETS[preset].items() if k != "note"}
    _, box = F.make(name, hip=(x*1920, 700), s=1.0, **kw)
    sc = min(1.0, HMAX/(box[3]-box[1]))
    _, box = F.make(name, hip=(x*1920, 700), s=sc, **kw)
    hy = 700 + FLOOR - box[3]
    svg, box = F.make(name, hip=(x*1920, hy), s=sc, anim=True, **kw)
    (OUT / "svg5" / (name + ".svg")).write_text(svg, encoding="utf-8")
    x0, y0, x1, y1 = box
    out[name] = {"x": round(x0/1920, 5), "y": round(y0/1080, 5), "width": round((x1-x0)/1920, 5), "height": round((y1-y0)/1080, 5), "scale": round(sc, 3)}
with open(OUT / "frames5.json", "w", encoding="utf-8") as fh:
    json.dump(out, fh, indent=1)
print(json.dumps(out))
