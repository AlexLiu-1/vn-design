"""Action and expression preview: one animated SVG per scene (four actions side by side, or a grid of faces).

  python gen_action_preview.py <out_dir>        (macOS: python3; Windows: python or py -3)

Writes <out_dir>/preview/*.svg and <out_dir>/preview/scenes.json (title, caption, file, seconds). Each SVG is a full-frame 1920x1080
overlay: add it in VN with frame {x: 0, y: 0, width: 1, height: 1}. The titles and captions are VN text on top, not part of the drawing.
"""
import json
import re
import sys
from pathlib import Path

PACK = Path(__file__).resolve().parents[2]            # works wherever the pack is installed, on macOS and Windows
sys.path.insert(0, str(PACK / "engine"))
import linework_actions as A  # noqa: E402
import linework_fig as F      # noqa: E402

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else ".") / "preview"
OUT.mkdir(parents=True, exist_ok=True)
FLOOR = 0.78 * 1080
W, H = 1920, 1080


def body_of(svg):
    inner = svg[svg.index(">") + 1:svg.rindex("</svg>")]            # <g transform="translate(tx ty)">...</g>
    m = re.match(r'<g transform="translate\(([-\d.]+) ([-\d.]+)\)">', inner)
    return inner[m.end():inner.rindex("</g>")], float(m.group(1)), float(m.group(2))


def frame(parts):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" data-vn-reason="group" viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
            + "".join(parts) + "</svg>\n")


def action_scene(names, s=0.78):
    parts, n = [], len(names)
    for i, nm in enumerate(names):
        cx = W * (i + 0.5) / n
        y = FLOOR - 300 * F.BK * s                                  # hip height that puts the standing foot on the floor line
        svg, box = A.render(nm, x=cx, y=y, s=s, anim=True, compact=True)
        body, tx, ty = body_of(svg)
        parts.append(f"<g>{body}</g>")                              # the drawing is already in page coordinates
    return frame(parts)


def face_scene(faces, cols):
    parts = []
    rows = (len(faces) + cols - 1) // cols
    cw, ch = W / cols, (H * 0.8) / rows
    for i, f in enumerate(faces):
        svg, box = F.svg_doc(F.head_only("face-" + f, f), "group")
        body, tx, ty = body_of(svg)
        w, h = box[2] - box[0], box[3] - box[1]
        sc = min(cw * 0.92 / w, ch * 0.92 / h)
        ox = (i % cols) * cw + (cw - w * sc) / 2
        oy = H * 0.12 + (i // cols) * ch + (ch - h * sc) / 2
        parts.append(f'<g transform="translate({ox:.1f} {oy:.1f}) scale({sc:.4f}) translate({tx:.1f} {ty:.1f})">{body}</g>')
    return frame(parts)


GROUPS = [
    ("Social", ["bow", "clap", "nod_yes", "shake_no"]), ("Social", ["beckon", "refuse", "shush", "shout"]),
    ("Social, work", ["talk", "write_notes", "phone", "read_book"]), ("Work, effort", ["teach_point", "search", "eat", "pickup"]),
    ("Effort", ["jump", "throw", "catch", "kick"]), ("Effort", ["lift", "pull_rope", "climb", "stretch"]),
    ("Everyday", ["dance", "trip", "faint", "sleep_sit"]), ("Everyday, gaits", ["shiver", "sneeze", "sneak", "jog"]),
    ("Gaits", ["shuffle", "march", "skip"]),
]
scenes = []
half = (len(F.FACES) + 1) // 2
for k, fl in enumerate((F.FACES[:half], F.FACES[half:])):
    name = f"scene-faces-{k + 1}.svg"
    (OUT / name).write_text(face_scene(fl, 7), encoding="utf-8")
    scenes.append({"file": name, "seconds": 2.6, "title": f"EXPRESSIONS {k + 1}/2", "caption": " · ".join(fl)})
for k, (title, names) in enumerate(GROUPS):
    name = f"scene-actions-{k + 1}.svg"
    (OUT / name).write_text(action_scene(names), encoding="utf-8")
    scenes.append({"file": name, "seconds": 3.6, "title": title.upper(), "caption": " · ".join(n.replace("_", " ") for n in names)})
(OUT / "scenes.json").write_text(json.dumps(scenes, indent=1), encoding="utf-8")
print(json.dumps({"scenes": len(scenes), "seconds": round(sum(s["seconds"] for s in scenes), 1)}))
