"""Storyboard -> SVG layers + captions + an ordered VN MCP plan (standard library only).

  python3 -m engine.build STORYBOARD.json --timing timing.json --out OUT_DIR [--route files|inline] [--scene 1]

Writes OUT_DIR/composites/<shot>.svg (for review), OUT_DIR/layers/*.svg (files route), OUT_DIR/captions.srt,
OUT_DIR/plan.json (calls in order, arguments final) and OUT_DIR/report.md (numbers + warnings).
Without --timing the static pass still works: composites and layers only (for the per-scene approval).
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import sys
from dataclasses import dataclass
from pathlib import Path

from . import motions, props, stickman
from .bbox import bbox
from .svgkit import Canvas, background_svg, box_frame, color, doc, pivot_doc, pivot_frame, set_theme, tight_doc

PACK = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("split_captions", PACK / "tools" / "split_captions.py")
split_captions = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(split_captions)

LEAD = 0.12          # a shot starts this much before its first sentence
HOLD = 0.5           # the last frame stays after the last word
END_GAP = 0.012      # overlays and texts must end before the main track
MIN_KF_GAP = 0.05


@dataclass(frozen=True)
class Shot:
    id: str
    start: float
    dur: float

    @property
    def end(self) -> float:
        return round(self.start + self.dur, 3)


# ---------- timing ----------
def shot_times(sb: dict, timing: dict | None) -> list[Shot]:
    shots = sb["shots"]
    if timing is None:                     # static pass: placeholder 3 s per shot
        return [Shot(s["id"], 3.0 * i, 3.0) for i, s in enumerate(shots)]
    sents = timing["sentences"]
    starts = [0.0 if i == 0 else max(0.0, sents[s["sentences"][0]]["start"] - LEAD) for i, s in enumerate(shots)]
    ends = starts[1:] + [timing["vo_end"] + HOLD]
    durs = [round(e - a, 3) for a, e in zip(starts, ends)]
    out, t = [], 0.0
    for s, d in zip(shots, durs):        # cumulative rounded durations = what VN's main track will hold
        out.append(Shot(s["id"], round(t, 3), d))
        t += d
    return out


# ---------- drawing ----------
def draw_elements(cv: Canvas, elements: list[dict]) -> str:
    out = []
    for el in elements:
        if "figure" in el:
            f = dict(el["figure"])
            if "floor" in f:
                f["y"] = stickman.hip_on_floor(cv, f.pop("floor"), f.get("legs", "stand"), f.get("s", 1.0))
            if "col" in f:
                f["col"] = color(f["col"])
            out.append(stickman.figure(cv, **f))
        else:
            args = {k: v for k, v in el.items() if k != "prop"}
            for k in ("to", "tail"):
                if k in args:
                    args[k] = tuple(args[k])
            if "points" in args:
                args["points"] = [tuple(p) for p in args["points"]]
            out.append(props.draw(cv, el["prop"], **args))
    return "".join(out)


def layer_doc(cv: Canvas, layer: dict) -> tuple[str, dict, tuple[float, float]]:
    """(svg, overlay frame, base position = frame centre) for one element layer.

    Rule 3: the layer's canvas is the element's own bounding box, never the whole video frame. Scale and
    rotation then turn about the element's centre. A layer with "pivot" gets a box centred on that point
    instead (to turn a clock hand about its end, or grow a mountain from its base)."""
    body = draw_elements(cv, layer["elements"])
    if "pivot" in layer:
        pv = cv.px(*layer["pivot"])
        bb = bbox(body)
        need = max(abs(v - c) for v, c in ((bb[0], pv[0]), (bb[2], pv[0]))) * 2, max(abs(v - c) for v, c in ((bb[1], pv[1]), (bb[3], pv[1]))) * 2
        box = tuple(max(n, b * cv.u) for n, b in zip(need, layer.get("box", (0, 0))))
        return pivot_doc(body, pv, box, cv), pivot_frame(cv, pv, box), tuple(layer["pivot"])
    bb = bbox(body)
    fr = box_frame(cv, bb)
    return tight_doc(cv, body, bb), fr, (round(fr["x"] + fr["width"] / 2, 6), round(fr["y"] + fr["height"] / 2, 6))


# ---------- motion ----------
def layer_keyframes(layer: dict, shot: Shot, base: tuple[float, float], end_cap: float, warn: list[str]):
    """Absolute keyframes and sfx cues for one layer (motions applied in time order)."""
    merged: dict[float, dict] = {}
    cues: list[tuple[float, str]] = []
    ox = oy = 0.0
    for spec in sorted(layer.get("motions", []), key=lambda m: m.get("at", 0)):
        m = motions.make(spec)
        t0 = shot.start + float(spec.get("at", 0))
        for k in m.keyframes:
            t = round(min(t0 + k["t"], end_cap - 0.02), 3)
            kf = merged.setdefault(t, {"atSec": t})
            if "dx" in k or "dy" in k:
                kf["x"] = round(base[0] + ox + k.get("dx", 0), 4)
                kf["y"] = round(base[1] + oy + k.get("dy", 0), 4)
            for p in ("opacity", "scale", "rotation", "easing"):
                if p in k:
                    kf[p] = k[p]
        ex, ey = m.end_offset
        ox, oy = ox + ex, oy + ey
        cues += [(round(t0 + t, 3), name) for t, name in m.sfx]
    kfs, last = [], -1.0
    for t in sorted(merged):
        if t - last < MIN_KF_GAP:
            warn.append(f"{shot.id}/{layer['name']}: keyframe at {t} merged into {last} (closer than {MIN_KF_GAP} s)")
            kfs[-1].update({k: v for k, v in merged[t].items() if k != "atSec"})
            continue
        kfs.append(merged[t])
        last = t
    return kfs, cues


# ---------- captions ----------
def caption_cues(timing: dict, mx: int = 14) -> list[tuple[float, float, str]]:
    cues = []
    for s in timing["sentences"]:
        phrases = split_captions.split_sentence(s["text"], mx)
        a, b, pauses = s["start"], s["end"], [tuple(p) for p in s.get("pauses", [])]
        if len(pauses) == len(phrases) - 1:            # measured phrase breaks
            edges = [a] + [x for p in pauses for x in p] + [b]
            cues += [(edges[2 * i], edges[2 * i + 1], ph) for i, ph in enumerate(phrases)]
        else:
            cues += split_captions.distribute(a, b, phrases)
    out = []
    for i, (a, b, t) in enumerate(cues):
        nxt = cues[i + 1][0] if i + 1 < len(cues) else timing["vo_end"] + 0.1
        out.append((round(a, 3), round(min(b + 0.18, nxt - 0.02), 3), t))
    return out


def srt(cues) -> str:
    def ts(x: float) -> str:
        ms = int(round(x * 1000))
        return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
    return "\n".join(f"{i}\n{ts(a)} --> {ts(b)}\n{t}\n" for i, (a, b, t) in enumerate(cues, 1))


# ---------- plan ----------
def build(sb: dict, timing: dict | None, out: Path, route: str = "files", scene: int | None = None,
          style: str | None = None) -> dict:
    th = set_theme(style or sb.get("style", "A1-light"))
    cap_cfg, font = th["caption"], th.get("label_font", "SourceHanSansCN-Bold")
    cv = Canvas(**sb.get("canvas", {"w": 1920, "h": 1080}))
    shots = shot_times(sb, timing)
    pairs = [(s, t) for s, t in zip(sb["shots"], shots) if scene is None or s.get("scene") == scene]
    if scene is not None:                 # a scene on its own (the sample) starts at 0, like vn_plan --scene in pack F
        off = pairs[0][1].start
        pairs = [(s, Shot(t.id, round(t.start - off, 3), t.dur)) for s, t in pairs]
    shots = [t for _, t in pairs]
    total = shots[-1].end
    (out / "composites").mkdir(parents=True, exist_ok=True)
    (out / "layers").mkdir(exist_ok=True)
    warn: list[str] = []
    calls: list[dict] = []
    P = "$projectId"
    keyed, sfx_all, overlay_specs = [], [], []

    for s, sh in pairs:
        comp = draw_elements(cv, s.get("base", [])) + "".join(draw_elements(cv, L["elements"]) for L in s.get("layers", []))
        pattern = background_svg(cv)
        pat_body = pattern.split(">", 1)[1].rsplit("</svg>", 1)[0] if pattern else ""
        (out / "composites" / f"{sh.id}.svg").write_text(doc(cv, pat_body + comp), encoding="utf-8")
        cap = total - END_GAP if sh is shots[-1] else sh.end
        # rule 3: every static object is its own tight overlay too (no full-frame base); main track = white block
        for i, el in enumerate(s.get("base", [])):
            label = el.get("prop") or "figure"
            base_svg, base_frame, _ = layer_doc(cv, {"name": "base", "elements": [el]})
            base_path = out / "layers" / f"{sh.id}_base{i}_{label}.svg"
            base_path.write_text(base_svg, encoding="utf-8")
            dur_b = round(cap - sh.start, 3)
            name = f"base:{sh.id}/{i}-{label}"
            if route == "inline":
                calls.append({"tool": "add_svg", "save": name, "args": {"projectId": P, "atSec": sh.start, "durationSec": dur_b, "frame": base_frame, "svg": base_svg}})
            else:
                overlay_specs.append((name, {"atSec": sh.start, "durationSec": dur_b, "path": str(base_path), "fit": "fit", "frame": base_frame}))
        for L in s.get("layers", []):
            svg_text, frame, base_xy = layer_doc(cv, L)
            lp = out / "layers" / f"{sh.id}_{L['name']}.svg"
            lp.write_text(svg_text, encoding="utf-8")
            name = f"layer:{sh.id}/{L['name']}"
            dur = round(cap - sh.start, 3)
            if route == "inline":
                calls.append({"tool": "add_svg", "save": name, "args": {"projectId": P, "atSec": sh.start, "durationSec": dur, "frame": frame, "svg": svg_text}})
            else:
                overlay_specs.append((name, {"atSec": sh.start, "durationSec": dur, "path": str(lp), "fit": "fit", "frame": frame}))
            kfs, cues = layer_keyframes(L, sh, base_xy, cap, warn)

            if kfs:
                keyed.append({"tool": "set_keyframes", "args": {"projectId": P, "itemId": f"${name}", "keyframes": kfs}})
            sfx_all += cues
        for i, tx in enumerate(s.get("texts", [])):
            name = f"text:{sh.id}/{i}"
            at = round(sh.start + tx.get("at", 0.2), 3)
            dur = round(min(cap, sh.end) - at, 3)
            calls_t = {"tool": "add_text", "save": name, "args": {"projectId": P, "atSec": at, "durationSec": dur, "content": tx["content"], "font": font, "fontSize": tx.get("size", 22), "color": color(tx.get("color", "red")), "x": tx["x"], "y": tx["y"]}}
            overlay_specs.append((name, calls_t))
            rot = tx.get("rotation")
            k0 = {"atSec": at, "opacity": 0, **({"rotation": rot} if rot is not None else {})}
            k1 = {"atSec": round(at + 0.3, 3), "opacity": 1, **({"rotation": rot} if rot is not None else {})}
            keyed.append({"tool": "set_keyframes", "args": {"projectId": P, "itemId": f"${name}", "keyframes": [k0, k1]}})

    # main track first
    bg_hex = color("bg")
    main = [{"color": bg_hex, "durationSec": sh.dur} for _, sh in pairs]     # one block per shot in the theme's background colour = the cuts
    plan = [{"tool": "add_clips", "save": "main", "args": {"projectId": P, "scaleMode": "fit", "clips": main},
             "note": "if the project still has VN's default 3 s blank clip, remove it afterwards"}]
    pattern = background_svg(cv)
    if pattern:                                # the one full-frame SVG: a pattern that really fills the frame (rule 3 exception)
        bgp = out / "layers" / "_background.svg"
        bgp.write_text(pattern, encoding="utf-8")
        a = {"atSec": 0, "durationSec": round(total - END_GAP, 3), "fit": "fit", "frame": {"x": 0, "y": 0, "width": 1, "height": 1}}
        if route == "inline":
            plan.append({"tool": "add_svg", "save": "background", "args": {"projectId": P, **{k: v for k, v in a.items() if k != "fit"}, "svg": pattern}})
        else:
            plan.append({"tool": "add_overlay", "save": ["background"], "args": {"projectId": P, "overlays": [{**a, "path": str(bgp)}]}})
    plan += [c for c in calls if c["tool"] == "add_svg"]
    files_ov = [(n, a) for n, a in overlay_specs if not isinstance(a, dict) or "tool" not in a]
    for i in range(0, len(files_ov), 30):
        chunk = files_ov[i:i + 30]
        plan.append({"tool": "add_overlay", "save": [n for n, _ in chunk], "args": {"projectId": P, "overlays": [a for _, a in chunk]}})
    plan += [a for _, a in overlay_specs if isinstance(a, dict) and a.get("tool") == "add_text"]
    plan += keyed

    if timing is not None and scene is None:
        cues = caption_cues(timing)
        (out / "captions.srt").write_text(srt(cues), encoding="utf-8")
        bad = [c for c in cues if split_captions.size(c[2]) > 14]
        if bad:
            warn.append(f"{len(bad)} caption cues longer than 14 characters")
        plan.append({"tool": "set_keyframes", "for_each": "voiced caption (get_project view=captions, the TTS chunks)",
                     "keyframes": [{"atSec": "<start>", "opacity": 0, "volume": "$gain"}, {"atSec": "<end - 0.05>", "opacity": 0, "volume": "$gain"}],
                     "note": "hide VN's long voiced captions and keep their sound; do this BEFORE import_srt. $gain = 1.0 until loudness is measured"})
        style_args = {k: cap_cfg[k] for k in ("color", "backgroundColor") if cap_cfg.get(k)}
        plan.append({"tool": "import_srt", "save": "captions", "args": {"projectId": P, "srtPaths": [str(out / "captions.srt")], "captionStyle": cap_cfg["style"], "fontSize": cap_cfg["fontSize"], **style_args}})
        plan.append({"tool": "update_text", "args": {"projectId": P, "itemId": "$captions[0]", "font": cap_cfg["font"], "fontSize": cap_cfg["fontSize"], "x": 0.5, "y": cap_cfg["y"], "opacity": 1, **style_args},
                     "note": "captions share one style: this reaches all imported captions (opacity 1 undoes the inherited 0)"})
    for t, kind in sorted(sfx_all):
        if t >= total - END_GAP:
            continue
        e = motions.SFX[kind]
        plan.append({"tool": "add_audio", "args": {"projectId": P, "kind": "sound-effect", "soundEffectId": e["id"], "atSec": t, "volume": e["volume"]}})
    if sum(1 for _, k in sfx_all if k == "bling") > motions.BLING_MAX:
        warn.append(f"more than {motions.BLING_MAX} 'bling' cues: keep the intensity-4 effect for the two biggest reveals")
    mids = [round(sh.start + sh.dur / 2, 2) for _, sh in pairs]
    for i in range(0, len(mids), 12):
        plan.append({"tool": "preview_frames", "args": {"projectId": P, "timesSec": mids[i:i + 12], "maxSize": 640}})

    result = {"title": sb.get("title"), "style": th["id"], "route": route, "canvas": {"w": cv.w, "h": cv.h}, "total_sec": total,
              "shots": [{"id": sh.id, "start": sh.start, "dur": sh.dur} for _, sh in pairs], "warnings": warn, "calls": plan}
    (out / "plan.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / "report.md").write_text(report(result, len(sfx_all)), encoding="utf-8")
    return result


def report(r: dict, n_sfx: int) -> str:
    from collections import Counter
    c = Counter(x["tool"] if isinstance(x.get("tool"), str) else "?" for x in r["calls"])
    lines = [f"# {r['title']} — build report", "", f"style: {r['style']} · route: {r['route']} · canvas {r['canvas']['w']}x{r['canvas']['h']} · {r['total_sec']} s · {len(r['shots'])} shots · {n_sfx} sfx", "",
             "| shot | start | dur |", "|---|---|---|"] + [f"| {s['id']} | {s['start']} | {s['dur']} |" for s in r["shots"]]
    lines += ["", "calls: " + ", ".join(f"{k} ×{v}" for k, v in c.items()), "", "## warnings", ""] + ([f"- {w}" for w in r["warnings"]] or ["- none"])
    return "\n".join(lines) + "\n"


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("storyboard")
    ap.add_argument("--timing")
    ap.add_argument("--out", required=True)
    ap.add_argument("--route", choices=["files", "inline"], default="files")
    ap.add_argument("--scene", type=int)
    ap.add_argument("--style", help="override the storyboard's style (a file name in tokens/themes/)")
    a = ap.parse_args(argv)
    sb = json.load(open(a.storyboard, encoding="utf-8"))
    timing = json.load(open(a.timing, encoding="utf-8")) if a.timing else None
    r = build(sb, timing, Path(a.out).expanduser().resolve(), a.route, a.scene, a.style)
    print(f"{len(r['shots'])} shots, {r['total_sec']} s, {len(r['calls'])} calls, warnings: {len(r['warnings'])} -> {a.out}/plan.json")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
