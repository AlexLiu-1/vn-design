"""Custom colour themes for the DataChart Motion Kit (the preset palettes are the skill's: `vn-design palette list`).

  python3 -I make_theme.py --bg 101211 --accent D1FA65 [--name my-brand] [--out DIR]

Writes theme_<name>.json and the four themed backgrounds (grid + glow, 16:9 and 9:16) to DIR
(default: this folder). Then build with the theme name, e.g.
  DV_THEME=my-brand python3 -I planner_new.py dv10 out/
or skip this step and pass  custom:<bg>:<accent>  as the theme name; planners derive it on the fly.
"""
import argparse, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import themes

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bg", help="background colour, hex")
    ap.add_argument("--accent", help="accent colour, hex")
    ap.add_argument("--name", help="theme name for custom colours")
    ap.add_argument("--out", default=HERE, help="output folder")
    a = ap.parse_args()
    if a.bg and a.accent:
        name = re.sub(r"[^a-z0-9-]", "-", (a.name or "custom-%s-%s" % (a.bg.lstrip("#"), a.accent.lstrip("#"))).lower())
        T = themes.derive(a.bg, a.accent, name)
    else: ap.error("give --bg and --accent")
    os.makedirs(a.out, exist_ok=True)
    with open(os.path.join(a.out, "theme_%s.json" % T["name"]), "w", encoding="utf-8") as f: json.dump(T, f, indent=1)
    for fn, svg in themes.backgrounds(T).items():
        with open(os.path.join(a.out, fn), "w", encoding="utf-8") as f: f.write(svg)
    print("wrote theme_%s.json + 4 backgrounds to %s" % (T["name"], a.out))
main()
