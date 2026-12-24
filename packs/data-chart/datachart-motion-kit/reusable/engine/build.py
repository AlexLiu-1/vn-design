#!/usr/bin/env python3
"""python3 -I build.py <16x9|9x16> <dv01..dv20> <theme> <dataset: A|B> [out_dir] [--offset SEC]

theme = orange | ocean | custom:<bg>:<accent>   (e.g. custom:101211:D1FA65; `vn-design plan --palette <id>` gives the argument for a preset)
Prints the VN build plan (dv01-dv06) or writes it as JSON + SVG layers into out_dir (dv07-dv20, default ./out).
--offset SEC puts the chart on a later page of one project: every start time (atSec, GROW start and end, t0/t1 of the
JSON charts) is shifted by SEC, so all times in the output are timeline seconds (what set_keyframes and add_* take).
Durations are not changed, and the SVG files are not either (their own animations run from the SVG overlay's start).
Confirmation order for a new video: 1) aspect 2) theme colours 3) topic 4) data.
"""
import sys, subprocess, os, re, json, glob
h = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
offset = 0.0
if "--offset" in args:
    i = args.index("--offset")
    try: offset = float(args[i + 1])
    except (IndexError, ValueError): print(__doc__); sys.exit(1)
    del args[i:i + 2]
if len(args) not in (4, 5): print(__doc__); sys.exit(1)
ratio, chart, theme, ds = args[:4]
out = args[4] if len(args) == 5 else "out"
n = int(chart[2:]); py = [sys.executable, "-I"]
env = dict(os.environ, DV_THEME=theme, DV_SET=ds)
if ratio not in ("16x9", "9x16") or not 1 <= n <= 20: print(__doc__); sys.exit(1)
if n <= 6: cmd = py + [os.path.join(h, {"16x9": "planner.py", "9x16": "planner9.py"}[ratio]), chart, theme, ds]
elif n <= 9: cmd = py + [os.path.join(h, "planner_ext.py"), chart, ratio, out]
elif ratio == "9x16": cmd = py + [os.path.join(h, "planner9x_%s.py" % chart), out]
elif n <= 15: cmd = py + [os.path.join(h, "planner_new.py"), chart, out]
else: cmd = py + [os.path.join(h, "planner_more.py"), chart, out]
if n > 6: os.makedirs(out, exist_ok=True)

TIME_KEYS = ("atSec", "t0", "t1")
def r3(v): return round(v + offset, 3)
def shift(o):
    """The start times of a JSON value moved by the offset (durations stay)."""
    if isinstance(o, dict): return {k: (r3(v) if k in TIME_KEYS and isinstance(v, (int, float)) and not isinstance(v, bool) else shift(v)) for k, v in o.items()}
    if isinstance(o, list): return [shift(x) for x in o]
    return o
def shift_line(line):
    m = re.match(r"^(OVERLAYS_PLAIN|OVERLAYS_GROW|TEXT|KF) (.*)$", line)
    if m:
        body = m.group(2); tail = ""
        if m.group(1) == "TEXT":
            k = body.rfind("} "); body, tail = (body[:k + 1], body[k + 1:]) if k >= 0 else (body, "")
        return "%s %s%s" % (m.group(1), json.dumps(shift(json.loads(body)), ensure_ascii=False, separators=(",", ":")), tail)
    m = re.match(r'^(GROW \d+ )\[([-0-9.]+), ([-0-9.]+), ("[A-Z]")\](.*)$', line)
    if m: return '%s[%s, %s, %s]%s' % (m.group(1), r3(float(m.group(2))), r3(float(m.group(3))), m.group(4), m.group(5))
    return line

def mark_grows(d):
    """The JSON charts list their overlays in add order (`ov`) and their growing bars by index (`grows`). Put each bar's
    growth on its own overlay (`ov[i].grow = {dir, t0, t1, corner}`), so the overlays can be added in one list, in order,
    and the ones to mask are told by themselves; `grows` stays (with `corner`) for older readers."""
    for g in d.get("grows", []):
        g.setdefault("corner", 12)
        ov = d["ov"][g["index"]]
        ov["grow"] = {"dir": g["dir"], "t0": g["t0"], "t1": g["t1"], "corner": g["corner"]}
    d["_doc"] = ("ov is in add order: add every entry of ov in this order (up to 30 per add_overlay call); the item ids come back in the same order. "
                 "An entry with `grow` also needs set_mask rectangle (cornerRadius = grow.corner) and mask keyframes from grow.t0 to grow.t1 "
                 "(timeline seconds; direction R: x 0 to .5 and width .02 to 1, L: x 1 to .5, U/D: y and height). All start times are timeline seconds.")
    return d

if n <= 6:
    if offset == 0: sys.exit(subprocess.call(cmd, env=env))
    r = subprocess.run(cmd, env=env, capture_output=True, text=True)
    sys.stderr.write(r.stderr)
    for line in r.stdout.splitlines(): print(shift_line(line))
    sys.exit(r.returncode)
code = subprocess.call(cmd, env=env)
if code == 0:
    for f in sorted(set(glob.glob(os.path.join(out, "%s*.json" % chart)) + glob.glob(os.path.join(out, "%s_*.json" % chart)))):
        with open(f, encoding="utf-8") as fh: d = json.load(fh)
        if offset: d = shift(d)
        d = mark_grows(d) if isinstance(d, dict) and "ov" in d else d
        with open(f, "w", encoding="utf-8") as fh: json.dump(d, fh, ensure_ascii=False, separators=(",", ":"))
    if offset: print("times shifted by %s s" % offset)
sys.exit(code)
