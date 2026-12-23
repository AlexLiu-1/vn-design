#!/usr/bin/env python3
"""vn_plan.py — turn a shot table into a ready-to-run VN MCP call plan.

It does NOT talk to VN. It computes every number (page times, caption chunks and
times, title positions, progress bar, count-roll keyframes) and writes:
  plan.json      ordered MCP calls with final arguments (ids from earlier calls are named $...)
  captions.srt   caption chunks (1-3 words) timed from the narration segments
  report.md      the numbers, plus checks (warnings never stop the build)

Usage:
  python3 -I vn_plan.py build SHOT_TABLE.json --profile PROFILE.json --out OUT_DIR [--font-dir DIR] [--scene ID]
--scene builds only that scene (the 20 s sample = the first scene); without it the whole film is planned.
Run with -I (isolated). Needs only the Python standard library; Pillow is optional
(used for exact font widths when --font-dir is given, otherwise widths are estimated).
"""
import argparse
import json
import math
import os
import sys


# ---------------------------------------------------------------- fonts
DEFAULT_FONT_DIRS = [
    "/Applications/VN.app/Contents/Resources/FlowFontResources.bundle/FontResources",  # fonts VN itself ships
    "/Applications/VN.app/Contents/Resources/FrontRowEditorResourceFont.bundle",
]


class Fonts:
    def __init__(self, profile, font_dir):
        self.source = "estimated"
        if not font_dir:
            font_dir = os.environ.get("VN_FONT_DIR") or next((d for d in DEFAULT_FONT_DIRS if os.path.isdir(d)), None)
        self.profile, self.dir, self.cache, self.ok = profile, font_dir, {}, False
        try:
            from PIL import ImageFont  # noqa: F401
            self.ok = bool(font_dir)
            if self.ok:
                self.source = font_dir
        except Exception:
            self.ok = False

    def width_px(self, text, key, size_units):
        px = size_units * self.profile["px_per_size_unit"]
        if self.ok:
            from PIL import ImageFont
            fn = self.profile["fonts"]["files"].get(key)
            path = os.path.join(self.dir, fn) if fn else None
            if path and os.path.exists(path):
                f = self.cache.get(path) or ImageFont.truetype(path, 100)
                self.cache[path] = f
                return f.getlength(text) * px / 100.0
        return 0.52 * px * len(text)  # estimate; the report says so

    @property
    def exact(self):
        return self.ok


# ---------------------------------------------------------------- captions
def chunks(text, max_words, max_chars):
    words = text.split()
    n = len(words)
    k = max(1, math.ceil(n / max_words))
    while True:
        base, extra = divmod(n, k)
        sizes = [base + (1 if i < extra else 0) for i in range(k)]
        out, i = [], 0
        for s in sizes:
            out.append(" ".join(words[i:i + s]))
            i += s
        if max(len(c) for c in out) <= max_chars or k >= n:
            return out
        k += 1


def ts(t):
    h, m, s = int(t // 3600), int(t % 3600 // 60), t % 60
    return f"{h:02d}:{m:02d}:{int(s):02d},{int(round((s - int(s)) * 1000)):03d}"


def build_captions(segments, cap):
    lines, rows, n = [], [], 0
    for seg in segments:
        a, b, text = seg["start"], seg["end"], seg["text"]
        end = b - cap["tail_silence"] if (b - a) > 1.5 else b - 0.1
        cs = chunks(text, cap["max_words"], cap["max_chars"])
        wts = [len(c) + 1 for c in cs]
        tot, cur = sum(wts), a
        for c, w in zip(cs, wts):
            d = (end - a) * w / tot
            n += 1
            lines += [str(n), f"{ts(cur)} --> {ts(cur + d)}", c, ""]
            rows.append({"n": n, "start": round(cur, 3), "end": round(cur + d, 3), "text": c})
            cur += d
    return "\n".join(lines), rows


# ---------------------------------------------------------------- layout
def left_x(fonts, prof, text, key, size, letter_spacing=0, extra=0.0):
    W = prof["_W"]
    w = fonts.width_px(text, key, size) + letter_spacing * prof["px_per_size_unit"] * max(0, len(text) - 1) * 0.0
    return round((prof["margin_x"] * W + w / 2) / W + extra, 4), round(w / W, 4)


def select_scene(table, scene):
    """Keep only the shots of one scene (e.g. the 20 s sample) and shift everything to start at 0."""
    sel = [s for s in table["shots"] if s.get("scene") == scene]
    if not sel:
        raise SystemExit(f"no shots with scene == {scene!r}")
    t0, t1 = sel[0]["start"], sel[-1]["end"]
    shift = lambda v: round(v - t0, 3)
    out = json.loads(json.dumps(table))
    out["title"] = f"{table['title']} [{scene}]"
    out["shots"] = []
    for s in sel:
        s = json.loads(json.dumps(s))
        s["start"], s["end"] = shift(s["start"]), shift(s["end"])
        if s.get("count_at") is not None:
            s["count_at"] = shift(s["count_at"])
        for o in s.get("overlays", []):
            for k in ("start", "end"):
                if k in o:
                    o[k] = shift(o[k])
        out["shots"].append(s)
    segs = [dict(g, start=shift(g["start"]), end=shift(g["end"])) for g in table["narration"]["segments"] if g["start"] >= t0 - 1e-6 and g["end"] <= t1 + 1e-6]
    out["narration"] = dict(table["narration"], segments=segs, trim_start=round(t0, 3), duration=round(t1 - t0, 3))
    return out


def check_assets(table, warn):
    lib = table.get("assets", {})
    known = {f"{kind[:-1] if kind.endswith('s') else kind}:{a['id']}" for kind, items in lib.items() for a in items}
    for kind, items in lib.items():
        for a in items:
            if a.get("path") and "${" not in a["path"] and not os.path.exists(a["path"]):
                warn.append(f"asset {kind}:{a['id']} file not found: {a['path']}")
    for s in table["shots"]:
        for ref in s.get("uses", []):
            if ref not in known:
                warn.append(f"shot {s['id']} uses {ref!r} which is not in the assets library (make element assets before the storyboard)")
    if table.get("require_assets") and not known:
        warn.append("no element assets (characters, scenes, props) listed: the flow makes them before the storyboard")


def build(table, prof, fonts, out, scene=None):
    warn0 = []
    check_assets(table, warn0)
    if scene:
        table = select_scene(table, scene)
    W, H = table.get("canvas", [1080, 1920])
    prof["_W"] = W
    shots = table["shots"]
    total = shots[-1]["end"]
    warn, calls = list(warn0), []
    pid = "$projectId"
    safe_end = round(total - 0.012, 3)  # VN rounds the main track to frames; an item ending later is refused
    clamp = lambda at, dur: round(min(dur, safe_end - at), 3) if at + dur > safe_end else dur

    # ---- main track
    clips = []
    for s in shots:
        m = s.get("media", {"type": "bg"})
        path = table["background_image"] if m.get("type") == "bg" else m["path"]
        c = {"path": path, "durationSec": round(s["end"] - s["start"], 3)}
        if m.get("crop"):
            c["crop"] = m["crop"]
        clips.append(c)
    calls.append({"tool": "create_project", "save_as": "project",
                  "args": {"title": table["title"], "aspectRatio": table.get("aspect", "9:16"), "scaleMode": "fit", "clips": clips},
                  "note": "result.projectId -> $projectId; changedItemIds are the clips in order -> $clip[0..]"})
    calls.append({"tool": "set_background", "args": {"projectId": pid, "type": "color", "color": prof["background"]}})
    if table.get("narration", {}).get("path"):
        aargs = {"projectId": pid, "path": table["narration"]["path"], "atSec": 0, "kind": "music"}
        if table["narration"].get("trim_start") is not None:
            aargs["trimStartSec"] = table["narration"]["trim_start"]
            aargs["durationSec"] = table["narration"]["duration"]
        calls.append({"tool": "add_audio", "args": aargs, "note": "narration as an audio item; keep volume 1"})

    # ---- overlays (progress bar + user overlays), max 30 per call
    overlays = []
    steps = [s for s in shots if s.get("kind") == "step"]
    if steps and "progress" in prof:
        pr, n = prof["progress"], len(steps)
        left = prof["margin_x"]
        segw = round((1 - 2 * left - (n - 1) * pr["gap"]) / n, 4)
        t0, t1 = steps[0]["start"], steps[-1]["end"]
        for i in range(n):
            x = round(left + i * (segw + pr["gap"]), 4)
            overlays.append({"atSec": round(t0, 3), "durationSec": round(t1 - t0, 3), "color": prof["colors"]["bar_off"],
                             "frame": {"x": x, "y": pr["y"], "width": segw, "height": pr["h"]}})
        for i, s in enumerate(steps):
            x = round(left + i * (segw + pr["gap"]), 4)
            overlays.append({"atSec": round(s["start"], 3), "durationSec": round(t1 - s["start"], 3), "color": prof["colors"]["accent"],
                             "frame": {"x": x, "y": pr["y"], "width": segw, "height": pr["h"]}})
    for s in shots:
        for o in s.get("overlays", []):
            a = round(o.get("start", s["start"]), 3)
            b = round(o.get("end", s["end"]), 3)
            ov = {"atSec": a, "durationSec": clamp(a, round(b - a, 3)), "path": o["path"], "frame": o["frame"]}
            fit = o.get("fit") or ("fit" if o["path"].lower().endswith(".svg") else None)  # SVGs: fit shows all of it; the default fill trims top/bottom to the frame's aspect
            if fit:
                ov["fit"] = fit
            if b > total + 1e-6:
                warn.append(f"overlay {o['path']} ends at {b} after the main track ({total})")
            overlays.append(ov)
    for i in range(0, len(overlays), 30):
        calls.append({"tool": "add_overlay", "args": {"projectId": pid, "overlays": overlays[i:i + 30]}})

    # ---- texts: step label, titles, count roll
    texts, kf_calls = [], []
    cfont = prof["fonts"]
    col = prof["colors"]
    has_titles = "serif" in cfont
    if not has_titles and any(x.get("title") or x.get("title_inline") or x.get("count_to") for x in shots):
        warn.append("profile has no serif font: titles, inline titles and count rolls are skipped (captions and layout still planned)")
    for s in shots:
        a, d = round(s["start"], 3), round(s["end"] - s["start"], 3)
        if s.get("kind") == "step" and "step_label" in prof and has_titles:
            sl = prof["step_label"]
            label = f"STEP {s['step']}"
            x, wfrac = left_x(fonts, prof, label, sl["font"], sl["size"], sl["letter_spacing"], sl.get("x_correction", 0))
            texts.append({"name": f"label-{s['id']}", "args": {"projectId": pid, "atSec": a, "durationSec": d, "content": label,
                          "font": cfont[sl["font"]], "fontSize": sl["size"], "color": col["accent"], "alignment": "left",
                          "x": x, "y": sl["y"], "letterSpacing": sl["letter_spacing"]}})
        if s.get("title") and has_titles:
            ys = s.get("title_y", prof.get("title", {}).get("y", [0.175, 0.24]))
            size = s.get("title_size", prof.get("title", {}).get("size", 40))
            for i, line in enumerate(s["title"]):
                accent = line.startswith("*") and line.endswith("*")
                t = line.strip("*")
                key = "serif_italic" if accent else "serif"
                x, wfrac = left_x(fonts, prof, t, key, size)
                if s.get("title_align") == "center":
                    x = 0.5
                if wfrac > 1 - 2 * prof["margin_x"]:
                    warn.append(f"title '{t}' is {wfrac:.2f} of the frame width: it will pass the margin")
                args = {"projectId": pid, "atSec": a, "durationSec": d, "content": t, "font": cfont[key], "fontSize": size,
                        "color": col["accent"] if accent else col["ink"], "alignment": "center" if s.get("title_align") == "center" else "left", "x": x, "y": ys[min(i, len(ys) - 1)]}
                if accent:
                    args["italic"] = True
                texts.append({"name": f"title-{s['id']}-{i + 1}", "args": args})
        if s.get("title_inline") and has_titles:  # one centred line made of several pieces, e.g. ["So", "*easy.*"]
            size = s.get("title_inline_size", 52)
            y = s.get("title_inline_y", 0.3)
            pieces = []
            for it in s["title_inline"]:
                accent = it.startswith("*") and it.endswith("*")
                tx = it.strip("*")
                key = "serif_italic" if accent else "serif"
                pieces.append((tx, key, accent, fonts.width_px(tx, key, size)))
            space = fonts.width_px(" ", "serif", size)
            totw = sum(p[3] for p in pieces) + space * (len(pieces) - 1)
            cur = (W - totw) / 2
            for i, (tx, key, accent, w) in enumerate(pieces):
                args = {"projectId": pid, "atSec": a, "durationSec": d, "content": tx, "font": cfont[key], "fontSize": size,
                        "color": col["accent"] if accent else col["ink"], "alignment": "center", "x": round((cur + w / 2) / W, 4), "y": y}
                if accent:
                    args["italic"] = True
                texts.append({"name": f"inline-{s['id']}-{i + 1}", "args": args})
                cur += w + space
        if s.get("count_to") and "count_roll" in prof and has_titles:
            cr, N, t0 = prof["count_roll"], s["count_to"], s["count_at"]
            for k in range(1, N + 1):
                st = round(t0 + (k - 1) * cr["digit_stagger"], 3)
                last = k == N
                life = round(s["end"] - st, 3) if last else cr["digit_life"]
                nm = f"digit-{s['id']}-{k}"
                texts.append({"name": nm, "args": {"projectId": pid, "atSec": st, "durationSec": life, "content": str(k),
                              "font": cfont["serif"], "fontSize": cr["size"], "color": col["accent"], "alignment": "center",
                              "x": 0.5, "y": cr["y_mid"]}})
                if last:
                    kfs = [{"atSec": st, "y": cr["y_in"], "opacity": 0},
                           {"atSec": round(st + cr["ease_in_time"], 3), "y": cr["y_mid"], "opacity": 1, "easing": "ease-out"}]
                else:
                    h = cr["digit_life"] / 2
                    kfs = [{"atSec": st, "y": cr["y_in"], "opacity": 0},
                           {"atSec": round(st + h, 3), "y": cr["y_mid"], "opacity": 1, "easing": "ease-out"},
                           {"atSec": round(st + 2 * h, 3), "y": cr["y_out"], "opacity": 0, "easing": "ease-in"}]
                kf_calls.append({"tool": "set_keyframes", "args": {"projectId": pid, "itemId": "$text[" + nm + "]", "replace": True, "keyframes": kfs}})
            texts.append({"name": f"only-{s['id']}", "args": {"projectId": pid, "atSec": round(t0, 3), "durationSec": round(s["end"] - t0, 3),
                          "content": "only", "font": cfont["sans_medium"], "fontSize": 11, "color": col["grey"], "alignment": "center",
                          "x": 0.5, "y": cr["only_y"]}})
            texts.append({"name": f"steps-{s['id']}", "args": {"projectId": pid, "atSec": round(t0 + cr["steps_delay"], 3),
                          "durationSec": round(s["end"] - t0 - cr["steps_delay"], 3), "content": s.get("count_label", "steps"),
                          "font": cfont["sans_bold"], "fontSize": 14, "color": col["ink"], "alignment": "center",
                          "x": 0.5, "y": cr["steps_y"]}})
    for t in texts:
        t["args"]["durationSec"] = clamp(t["args"]["atSec"], t["args"]["durationSec"])
        calls.append({"tool": "add_text", "save_as": f"text[{t['name']}]", "args": t["args"]})
    calls += kf_calls

    # ---- captions
    segs = table["narration"]["segments"]
    cap = prof["captions"]
    srt, rows = build_captions(segs, cap)
    srt_path = os.path.join(out, "captions.srt")
    open(srt_path, "w", encoding="utf-8").write(srt)
    iargs = {"projectId": pid, "srtPaths": [srt_path], "fontSize": cap["size"], "alignment": "center"}
    if cap.get("style_id"):
        iargs["captionStyle"] = cap["style_id"]  # a VN caption_style id (search_resources kind caption_style)
    if cap.get("override_style", True):
        iargs.update({"color": col[cap["color"]], "strokeColor": "none", "shadowColor": "none", "backgroundColor": "none"})
    calls.append({"tool": "import_srt", "args": iargs,
                  "note": "the .srt must be inside a folder VN can read (Movies / its inbox): copy it before the call; ids -> $caption[0..]"})
    uargs = {"projectId": pid, "itemId": "$caption[0]", "fontSize": cap["size"], "x": cap["x"], "y": cap["y"]}
    if cap.get("override_style", True):
        uargs.update({"font": cfont[cap["font"]], "color": col[cap["color"]]})
    calls.append({"tool": "update_text", "args": uargs,
                  "note": "one call restyles ALL captions; set x again after any font change"})
    if cap.get("animation") and not (cap.get("style_id") and not cap.get("override_style", True)):
        calls.append({"tool": "set_animation", "args": {"projectId": pid, "itemId": "$caption[0]", "textAnimation": {"id": cap["animation"]}}})
        if cap.get("active_word_color"):
            calls.append({"tool": "update_text", "args": {"projectId": pid, "itemId": "$caption[0]", "activeWordColor": col.get(cap["active_word_color"], cap["active_word_color"])},
                          "note": "VN 1.8.0+: colour of the word being spoken (active-word animations only); reaches all captions"})

    # ---- transitions
    tr = prof.get("transition", {})
    if tr.get("type") and tr["type"] != "none":
        for i in range(len(shots) - 1):
            calls.append({"tool": "set_transition", "args": {"projectId": pid, "itemId": f"$clip[{i}]", "type": tr["type"], "durationSec": tr["duration"]}})

    # ---- checks and preview times
    prev = 0
    for s in shots:
        if abs(s["start"] - prev) > 0.011:
            warn.append(f"shot {s['id']} starts at {s['start']} but the previous ends at {prev}")
        prev = s["end"]
    for r in rows:
        if len(r["text"]) > cap["max_chars"]:
            warn.append(f"caption {r['n']} '{r['text']}' is longer than {cap['max_chars']} characters")
    if not fonts.exact:
        warn.append("VN's font files were not found (is /Applications/VN.app installed?): title widths are ESTIMATES; pass --font-dir or set VN_FONT_DIR")
    times = sorted({round((s["start"] + s["end"]) / 2, 2) for s in shots})[:12]
    calls.append({"tool": "preview_frames", "args": {"projectId": pid, "timesSec": times, "maxSize": 420},
                  "note": "look at every frame before reporting; compare with the shot table"})

    plan = {"vn_version_tested": "1.7.0", "profile": prof["name"], "profile_verified": prof.get("verified"), "calls": calls}
    json.dump(plan, open(os.path.join(out, "plan.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    rep = [f"# VN plan report — {table['title']}", "", f"- profile: {prof['name']} ({prof.get('verified')})",
           f"- total length: {total}s; shots: {len(shots)}; captions: {len(rows)}; MCP calls: {len(calls)}",
           f"- font metrics: {'exact, from ' + fonts.source if fonts.exact else 'estimated'}", "", "## Shots", "| id | start | end |", "|---|---|---|"]
    rep += [f"| {s['id']} | {s['start']} | {s['end']} |" for s in shots]
    rep += ["", "## Titles (x is the centre of the text box, left aligned at the margin)"]
    for t in texts:
        a = t["args"]
        rep.append(f"- {t['name']}: '{a['content']}' x={a['x']} y={a['y']} at {a['atSec']}s for {a['durationSec']}s")
    rep += ["", "## Warnings"] + ([f"- {w}" for w in warn] or ["- none"])
    open(os.path.join(out, "report.md"), "w", encoding="utf-8").write("\n".join(rep) + "\n")
    return plan, warn


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["build"])
    ap.add_argument("table")
    ap.add_argument("--profile", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--font-dir")
    ap.add_argument("--scene", help="build only this scene (for the 20 s sample: the first scene); times are shifted to start at 0")
    ap.add_argument("--var", action="append", default=[], help="NAME=VALUE, replaces ${NAME} in the shot table (e.g. INBOX=~/Movies/VN/MCP/inbox)")
    a = ap.parse_args()
    raw = open(a.table, encoding="utf-8").read()
    for kv in a.var:
        k, v = kv.split("=", 1)
        raw = raw.replace("${" + k + "}", v)
    table = json.loads(raw)
    prof = json.load(open(a.profile, encoding="utf-8"))
    os.makedirs(a.out, exist_ok=True)
    plan, warn = build(table, prof, Fonts(prof, a.font_dir), a.out, a.scene)
    print(f"{len(plan['calls'])} calls, {len(warn)} warnings -> {a.out}")
    for w in warn:
        print("  warning:", w)


if __name__ == "__main__":
    sys.exit(main())
