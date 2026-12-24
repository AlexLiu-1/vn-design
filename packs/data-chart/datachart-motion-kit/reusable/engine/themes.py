"""Theme loader shared by every planner.

A theme name can be:
  orange | ocean                 a shipped theme_<name>.json file
  custom:<bg>:<accent>           your own pair, hex with or without '#', e.g. custom:101211:D1FA65
Everything except the background and accent colour is derived, so any pair works.
"""
import json, os, colorsys
HERE = os.path.dirname(os.path.abspath(__file__))
BASE = "orange"

def _rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def _hex(c):
    return "#%02X%02X%02X" % tuple(max(0, min(255, round(v))) for v in c)
def mix(a, b, t):
    """t=0 -> a, t=1 -> b"""
    A, B = _rgb(a), _rgb(b)
    return _hex([A[i] + (B[i] - A[i]) * t for i in range(3)])
def lum(h):
    def f(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (f(v) for v in _rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)
def hue(h):
    r, g, b = (v / 255 for v in _rgb(h))
    return colorsys.rgb_to_hls(r, g, b)[0] * 360
def norm(h):
    h = h.strip().lstrip("#").upper()
    if len(h) == 3: h = "".join(c * 2 for c in h)
    if len(h) != 6 or any(c not in "0123456789ABCDEF" for c in h):
        raise ValueError("not a hex colour: " + h)
    return "#" + h

def derive(bg, accent, name="custom"):
    """Full role set from a background colour and an accent colour."""
    bg, acc = norm(bg), norm(accent)
    with open(os.path.join(HERE, "theme_%s.json" % BASE), encoding="utf-8") as f:
        T = json.load(f)                      # fonts and the few constants come from the base theme
    light = lum(bg) > 0.4
    ink = mix(bg, "#000000", 0.90) if light else "#FFFFFF"   # strongest text / line colour
    far = "#000000" if light else "#FFFFFF"                   # direction in which surfaces move away from bg
    def lift(t): return mix(bg, far, t)                       # bg nudged toward contrast
    cands = ["#C62828", "#B85C00", "#B0124A", "#7A1F1F", "#2A0A06"] if light else ["#FF6B6B", "#FFB020", "#FF4D8D", "#FF8FA3", "#FFFFFF", "#2A0A06"]
    def clash(c):   # an alert colour too close to the accent hue would read as "primary"
        d = abs(hue(c) - hue(acc)); d = min(d, 360 - d)
        return d < 28 and max(_rgb(acc)) - min(_rgb(acc)) > 40
    ok = [c for c in cands if not clash(c) and contrast(c, bg) >= 3.5]
    alert = ok[0] if ok else max([c for c in cands if not clash(c)] or cands, key=lambda c: contrast(c, bg))
    on_primary = mix(bg, "#000000", 0.55) if lum(acc) > 0.3 else "#FFFFFF"
    if contrast(on_primary, acc) < 4.5:
        on_primary = "#000000" if lum(acc) > 0.18 else "#FFFFFF"
    soft = mix(acc, bg, 0.35) if light else mix(acc, "#FFFFFF", 0.35)   # lighter/softer accent for highlights
    T.update({
        "name": "custom" if name == "custom" else name,
        "bg": bg, "primary": acc,
        "primaryDim": mix(acc, bg, 0.30),
        "secondary": ink if light else mix("#FFFFFF", bg, 0.05),
        "secondaryDim": mix(ink if light else "#FFFFFF", bg, 0.45),
        "accent": soft, "grid": soft,
        "neutral": mix(ink, bg, 0.30 if not light else 0.42),
        "track": lift(0.05), "ringTrack": lift(0.07), "legendBg": lift(0.05), "card": lift(0.075),
        "skeleton": lift(0.11), "badgeNeutral": lift(0.09), "divider": mix(bg, "#000000", 0.4 if not light else 0.1),
        "surface": mix(bg, acc, 0.12), "glow": mix(bg, acc, 0.14 if not light else 0.10), "cardIcon": mix(bg, acc, 0.10),
        "tagDark": mix(bg, acc, 0.14), "subPill": mix(bg, acc, 0.25 if not light else 0.16),
        "rose3": mix(bg, acc, 0.45 if not light else 0.55), "rose4": mix(bg, acc, 0.30 if not light else 0.38), "rose5": mix(bg, acc, 0.18 if not light else 0.22),
        "text": ink, "textDim": mix(ink, bg, 0.10), "textMuted": mix(ink, bg, 0.40 if not light else 0.32),
        "onPrimary": on_primary, "barLight": ink if light else mix("#FFFFFF", bg, 0.05),
        "seg1": lift(0.38), "seg2": lift(0.21), "seg3": lift(0.12),
        "legendDot1": lift(0.60), "legendDot2": lift(0.38), "legendDot3": lift(0.23),
        "stickerShadow": mix(acc, "#000000", 0.25),
        "alert": alert, "alertBg": mix(bg, alert, 0.22),
        "line": ink, "mode": "light" if light else "dark",
    })
    return T

def load(name):
    """Resolve a theme name (see module docstring) to a role dict."""
    name = (name or BASE).strip()
    p = os.path.join(HERE, "theme_%s.json" % name)
    if os.path.exists(p):
        with open(p, encoding="utf-8") as f: T = json.load(f)
    elif name.lower().startswith("custom:"):
        parts = name.split(":")
        if len(parts) != 3: raise SystemExit("custom theme format is custom:<bg>:<accent>, e.g. custom:101211:D1FA65")
        T = derive(parts[1], parts[2], "custom-%s-%s" % (norm(parts[1])[1:].lower(), norm(parts[2])[1:].lower()))
    else:
        raise SystemExit("unknown theme '%s'. Use orange, ocean, or custom:<bg>:<accent> (the preset palettes are the skill's: vn-design palette list)" % name)
    T.setdefault("line", "#FFFFFF"); T.setdefault("alertBg", "#3A2420")
    return T

# ---- backgrounds -------------------------------------------------------------
_BG_SWAP = [("#0E0B08", "bg"), ("#2A1608", "glow"), ("#FF9A4D", "grid"), ("#FF7A1A", "primary"), ("#FFFFFF", "line")]
def backgrounds(T):
    """{filename: svg text} for the four themed backgrounds (grid and glow, 16:9 and 9:16),
    made by recolouring the orange templates that ship with the engine."""
    out = {}
    tag = T.get("name", "custom")
    # in the vn-design repository the background pictures live in backgrounds/, outside reusable/
    tpl = os.path.normpath(os.path.join(HERE, "..", "..", "backgrounds"))
    if not os.path.exists(os.path.join(tpl, "bg_grid_orange.svg")): tpl = HERE
    for src, dst in (("bg_grid_orange.svg", "bg_grid_%s.svg"), ("bg_glow_orange.svg", "bg_glow_%s.svg"),
                     ("bg9_grid_orange.svg", "bg9_grid_%s.svg"), ("bg9_glow_orange.svg", "bg9_glow_%s.svg")):
        with open(os.path.join(tpl, src), encoding="utf-8") as f: s = f.read()
        # swap through placeholders so one colour can never be replaced twice
        for i, (old, _) in enumerate(_BG_SWAP): s = s.replace(old, "@@%d@@" % i).replace(old.lower(), "@@%d@@" % i)
        for i, (_, key) in enumerate(_BG_SWAP): s = s.replace("@@%d@@" % i, T[key])
        out[dst % tag] = s
    return out
