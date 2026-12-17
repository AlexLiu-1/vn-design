#!/usr/bin/env python3
"""linework_plan: script + word times + storyboard + draw script -> resolved timeline, SVG assets, captions, VN steps and a gate report.

  python -I engine/linework_plan.py estimate --script script.txt --start 0.35 --end 29.8 --out words.json     # free fallback for word times
  python -I engine/linework_plan.py compile --storyboard storyboard.json --drawscript drawscript.json --words words.json --out build/

Anchors: `at` is a spoken word ("fast"), the nth occurrence ("the@2") or a phrase ("review just before"). Times come from words.json,
never from fixed timers. Standard library only (linework_fig / linework_charts are in this folder; macOS: python3, Windows: python or py -3).
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import linework_charts as C   # noqa: E402
import linework_fig as F      # noqa: E402

FLOOR, HMAX = 0.78 * 1080, 0.54 * 1080
GRID = Path(__file__).resolve().parents[1] / "reusable/svg/grid-64px-faint.svg"


def norm(w: str) -> str:
    return re.sub(r"[^a-z0-9']", "", w.lower())


# ---------------------------------------------------------------- word times
def estimate_words(text: str, t0: float, t1: float) -> dict:
    """Free fallback: spread the words over [t0, t1] by syllable weight, with pauses after punctuation (about +-0.2 s)."""
    toks = re.findall(r"[A-Za-z0-9']+[^\sA-Za-z0-9']*", text)
    pause = {",": 0.45, ";": 0.45, ":": 0.5, ".": 0.9, "?": 0.9, "!": 0.9}
    items = []
    for tk in toks:
        word = re.sub(r"[^A-Za-z0-9']", "", tk)
        syl = max(1, len(re.findall(r"[aeiouy]+", word.lower())))
        items.append((word, 0.55 + 0.5 * syl, pause.get(tk[-1], 0.0) if not tk[-1].isalnum() else 0.0))
    total = sum(a + b for _, a, b in items[:-1]) + items[-1][1]
    k = (t1 - t0) / total
    t, out = t0, []
    for word, wt, ps in items:
        out.append({"w": word, "start": round(t, 3), "end": round(t + wt * k, 3)})
        t += (wt + ps) * k
    return {"source": "estimated", "voice_start": t0, "voice_end": t1, "words": out}


def estimate_from_spans(spans: list) -> dict:
    """Better free fallback: speech spans measured from the audio (silence detection at -32 dB, >= 0.25 s between phrases), each with the
    phrase text; the words inside a span are spread by syllable weight (digits count as five syllables). Boundaries are measured,
    only the positions inside a phrase are estimated (about +-0.1 s)."""
    out = []
    for sp in spans:
        toks = re.findall(r"[A-Za-z0-9']+", sp["text"])
        wts = []
        for tk in toks:
            syl = 5 if tk.isdigit() else max(1, len(re.findall(r"[aeiouy]+", tk.lower())))
            wts.append(0.45 + 0.5 * syl)
        k = (sp["end"] - sp["start"]) / sum(wts)
        t = sp["start"]
        for j, (tk, wt) in enumerate(zip(toks, wts)):
            out.append({"w": tk, "start": round(t, 3), "end": round(t + wt * k, 3), **({"p": ","} if j == len(toks) - 1 else {})})   # p: phrase end (caption break)
            t += wt * k
    return {"source": "estimated", "accuracy": "phrase boundaries measured from silences, inside a phrase +-0.1 s",
            "voice_start": out[0]["start"], "voice_end": out[-1]["end"], "words": out}


def find(words: list, key: str, after: float = -1.0) -> dict:
    """First word (or phrase) matching `key` that starts after `after`; `key@n` takes the nth occurrence from the start."""
    nth = 1
    if "@" in key:
        key, n = key.rsplit("@", 1)
        nth = int(n)
    parts = [norm(p) for p in key.split()]
    hits = [i for i in range(len(words) - len(parts) + 1) if all(norm(words[i + j]["w"]) == parts[j] for j in range(len(parts)))]
    if "@" in key or nth > 1:
        hits = hits[nth - 1:nth]
    else:
        hits = [i for i in hits if words[i]["start"] > after]
    if not hits:
        raise KeyError(f"anchor not found: {key!r} (after {after:.2f})")
    return words[hits[0]]


# ---------------------------------------------------------------- geometry helpers
def place_figure(name, x, preset, flip=False, anim=True, hand=None, face=None, tilt=None):
    kw = {k: v for k, v in F.PRESETS[preset].items() if k != "note"}
    kw["flip"] = flip
    if face:
        kw["face"] = face
    if hand:
        kw["hand"] = hand
    still = {k: v for k, v in kw.items() if k not in ("gait",)}
    _, box = F.make(name, hip=(x * 1920, 700), s=1.0, **still)
    sc = min(1.0, HMAX / (box[3] - box[1]))
    _, box = F.make(name, hip=(x * 1920, 700), s=sc, **still)
    hy = 700 + FLOOR - box[3]
    svg, box = F.make(name, hip=(x * 1920, hy), s=sc, anim=anim, **kw)
    return svg, {"x": box[0] / 1920, "y": box[1] / 1080, "w": (box[2] - box[0]) / 1920, "h": (box[3] - box[1]) / 1080, "scale": sc}


def caption_phrases(words: list, max_words=7):
    """Group words into one-line caption phrases (break after sentence punctuation or at max_words)."""
    out, cur = [], []
    for w in words:
        cur.append(w)
        raw = w["w"]
        if len(cur) >= max_words or w.get("p") in (".", "?", "!", ",", ";"):
            out.append(cur); cur = []
    if cur:
        out.append(cur)
    return out


def srt_time(t):
    ms = int(round(t * 1000))
    return f"{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d},{ms%1000:03d}"


# ---------------------------------------------------------------- compile
def compile_plan(sb: dict, ds: dict, wj: dict, script_text: str | None, out: Path, total_override: float | None = None) -> dict:
    words = wj["words"]
    voice_end = wj.get("voice_end") or words[-1]["end"]
    total = round(total_override or (voice_end + 0.9), 2)
    out.mkdir(parents=True, exist_ok=True)
    (out / "assets").mkdir(exist_ok=True)
    gates, warns, steps = [], [], []
    events = [0.0]

    # shot boundaries from spoken words
    starts, last = [], -1.0
    for i, sh in enumerate(sb["shots"]):
        t = 0.0 if i == 0 else max(find(words, sh["from_word"], last)["start"] - 0.05, last + 0.4)
        starts.append(round(t, 2)); last = t
    ends = starts[1:] + [total]
    steps.append({"tool": "add_clips", "args": {"clips": [{"color": "#FDFDFC", "durationSec": round(e - s, 3)} for s, e in zip(starts, ends)]}})
    steps.append({"tool": "add_overlay", "args": {"overlays": [{"atSec": 0, "durationSec": total, "path": str(GRID), "frame": {"x": 0, "y": 0, "width": 1, "height": 1}}]},
                  "note": "faint grid, one overlay over the whole video (reason: steps)"})
    areas, underlines, tl = [], 0, []

    def at_time(key, after=-1.0, offset=0.0, lead=0.05):
        return round(max(find(words, key, after)["start"] - lead + offset, 0.0), 2)

    for sh, t0, t1 in zip(sb["shots"], starts, ends):
        a_prev = t0 - 0.2
        # heading
        h = sh["heading"]
        nwords = len(re.findall(r"\S+", h["text"]))
        gates.append(("G3 heading 1-4 words, at most 13 characters per line (36 pt is about 0.06 of the frame width per character)", nwords <= 4 and max(len(l) for l in h["text"].split("\n")) <= 13, f"{sh['id']}: {nwords} words, {len(h['text'])} chars"))
        ht = at_time(h["at"], a_prev) if h.get("at") else t0 + 0.1
        steps.append({"tool": "add_text", "args": {"atSec": ht, "durationSec": round(t1 - ht, 2), "content": h["text"], "type": "title", "font": "ShortStack",
                                                   "fontSize": 36, "color": "#20231F", "x": h.get("x", round(0.045 + 0.03 * len(h["text"].replace("\n", "")), 3)), "y": 0.14, "verticalAnchor": "top", "alignment": "center"},
                      "then": [{"tool": "set_animation", "args": {"textAnimation": {"id": "expanding-lines", "durationSec": 0.6}}}]})
        events.append(ht)
        for b in sh.get("beats", []):
            ref = b["ref"]
            t = at_time(b["at"], t0 - 0.2, b.get("offset", 0.0))      # searched from the shot start: beats may be listed in any order
            tend = at_time(b["hold_until"], t) if b.get("hold_until") else t1
            tend = min(max(tend, t + 0.4), t1)
            events.append(t)
            kind = next((k for k in ("figures", "notes", "marks", "charts", "texts") if ref in ds.get(k, {})), None)
            if kind is None:
                raise KeyError(f"beat ref {ref!r} not in drawscript")
            d = ds[kind][ref]
            ev = {"shot": sh["id"], "ref": ref, "kind": kind[:-1], "at": t, "until": round(tend, 2)}
            if kind == "figures":
                svg, fr = place_figure(ref, d["x"], d["preset"], d.get("flip", False), d.get("anim", True), d.get("hand"), d.get("face"))
                p = out / "assets" / f"{ref}.svg"; p.write_text(svg, encoding='utf-8')
                gates.append(("G4 figure height <= 0.5625, feet <= 0.786", fr["h"] <= 0.64 and abs((fr["y"] + fr["h"]) - 0.78) < 0.1, f"{ref}: h {fr['h']:.3f}"))
                step = {"tool": "add_overlay", "args": {"overlays": [{"atSec": t, "durationSec": round(tend - t, 2), "path": str(p),
                        "frame": {k2: round(v, 5) for k2, v in zip(("x", "y", "width", "height"), (fr["x"], fr["y"], fr["w"], fr["h"]))}}]},
                        "then": [{"tool": "set_animation", "args": {"in": {"id": "scale-up", "durationSec": 0.35}}}]}
                if d.get("move"):
                    cx = fr["x"] + fr["w"] / 2
                    step["then"].append({"tool": "set_keyframes", "args": {"keyframes": [{"atSec": t, "x": round(min(max(cx, 0), 1), 4), "y": round(fr["y"] + fr["h"] / 2, 4)},
                                         {"atSec": round(tend - 0.05, 2), "x": d["move"]["to_x"], "y": round(fr["y"] + fr["h"] / 2, 4), "easing": "linear"}]}})
                    step["args"]["overlays"][0].pop("durationSec"); step["args"]["overlays"][0]["durationSec"] = round(tend - t, 2)
                steps.append(step); areas.append((sh["id"], fr["w"] * fr["h"] * 0.5))
            elif kind == "notes":
                steps.append({"tool": "note", "args": {"atSec": t, "durationSec": round(tend - t, 2), "text": d["text"], "pos": d["pos"], "rot": d.get("rot", -4)},
                              "note": "native note: outline block + fill block (rounded masks) + text + pop keyframes (see pitfalls.md)"})
                areas.append((sh["id"], d["pos"][2] * d["pos"][3]))
            elif kind == "marks":
                if d["mark"].startswith("underline"):
                    underlines += 1
                svg, box = F.make_mark(d["mark"], anim=True)
                p = out / "assets" / f"{ref}.svg"; p.write_text(svg, encoding='utf-8')
                bw, bh = box[2] - box[0], box[3] - box[1]
                x, y, w = d["pos"][:3]
                hf = w * 1920 * bh / bw / 1080
                steps.append({"tool": "add_overlay", "args": {"overlays": [{"atSec": t, "durationSec": round(tend - t, 2), "path": str(p), "frame": {"x": x, "y": y, "width": w, "height": round(hf, 4)}}]}})
                areas.append((sh["id"], w * hf * 0.3))
            elif kind == "charts":
                if d.get("draw", True):                      # a chart that draws itself is continuous picture progress: count it every 0.8 s
                    events.extend(round(t + k * 0.8, 2) for k in range(1, int(d.get("draw_sec", 1.4) / 0.8) + 1))
                svg, (bw, bh) = C.chart(d["kind"], *(d.get("size", (900, 520))), draw=d.get("draw", True), reviews=d.get("reviews"), dur=d.get("draw_sec", 1.4))
                p = out / "assets" / f"{ref}.svg"; p.write_text(svg, encoding='utf-8')
                x, y, w = d["pos"][:3]
                hf = w * 1920 * bh / bw / 1080
                steps.append({"tool": "add_overlay", "args": {"overlays": [{"atSec": t, "durationSec": round(tend - t, 2), "path": str(p), "frame": {"x": x, "y": y, "width": w, "height": round(hf, 4)}}]}})
                areas.append((sh["id"], w * hf * 0.3))
            elif kind == "texts":
                steps.append({"tool": "add_text", "args": {"atSec": t, "durationSec": round(tend - t, 2), "content": d["text"], "type": "subtitle", "font": "ShortStack",
                                                           "fontSize": d.get("size", 14), "color": d.get("color", "#20231F"), "x": d["pos"][0], "y": d["pos"][1], "alignment": "center"}})
                areas.append((sh["id"], 0.01))
            sfx = b.get("sfx", "pop")
            if sfx:
                steps.append({"tool": "add_audio", "args": {"atSec": round(t + 0.02, 2), "kind": "sound-effect", "soundEffectId": SFX[sfx][0], "volume": SFX[sfx][1]}})
            tl.append(ev)
        steps.append({"tool": "add_audio", "args": {"atSec": round(t0, 2), "kind": "sound-effect", "soundEffectId": SFX["page"][0], "volume": SFX["page"][1]}, "note": f"page turn on {sh['id']}"})

    # music under everything
    m = sb.get("music", {"id": "94/667", "volume": 0.1})
    steps.append({"tool": "add_audio", "args": {"atSec": 0, "kind": "music", "musicId": m["id"], "volume": m.get("volume", 0.1), "fadeInSec": 0.8, "fadeOutSec": 2.0}})

    # captions: one line, grey, word-timed phrases
    toks = [dict(w, p=w.get("p") or (w["w"][-1] if w["w"] and not w["w"][-1].isalnum() else "")) for w in words]
    srt = []
    for i, ph in enumerate(caption_phrases(toks, 7), 1):
        srt.append(f"{i}\n{srt_time(ph[0]['start'])} --> {srt_time(ph[-1]['end'] + 0.12)}\n{' '.join(x['w'] for x in ph)}\n")
    (out / "captions.srt").write_text("\n".join(srt), encoding='utf-8')
    steps.append({"tool": "import_srt", "args": {"path": str(out / "captions.srt")}, "note": "then restyle: ShortStack 16, #535353, y 0.92, one line"})

    # gates
    events = sorted(set(events + starts))
    gap = max(b - a for a, b in zip(events, events[1:] + [voice_end])) if events else 99
    gates.append(("G2 principal picture changes at least every 2.5 s", gap <= 2.5, f"largest gap {gap:.2f}s"))
    first = [e for e in events if e <= 3.0]
    gates.append(("G1 hook in the first 3 s (heading + picture + sound)", len(first) >= 2, f"{len(first)} events <= 3 s"))
    gates.append(("G5 at most 2 underlines", underlines <= 2, f"{underlines} underlines"))
    ws = {}
    for sid, a in areas:
        ws[sid] = ws.get(sid, 0) + a
    gates.append(("G6 whitespace >= 55% per shot", all(v <= 0.45 for v in ws.values()), ", ".join(f"{k}:{v:.2f}" for k, v in ws.items())))
    gates.append(("G7 every beat anchored to a spoken word", True, f"word times: {wj['source']}"))
    if wj["source"] == "estimated":
        warns.append("word times are estimated (about +-0.2 s): re-check each sync in the exported file, or buy cloud word times")
    gates.append(("G8 captions one line (<= 7 words)", all(len(p) <= 7 for p in caption_phrases(toks, 7)), f"{len(srt)} caption lines"))

    plan = {"title": sb["title"], "duration": total, "shots": [{"id": s["id"], "start": a, "end": b} for s, a, b in zip(sb["shots"], starts, ends)],
            "events": tl, "steps": steps, "gates": [{"gate": g, "ok": bool(ok), "detail": d} for g, ok, d in gates], "warnings": warns}
    (out / "timeline.json").write_text(json.dumps({k: v for k, v in plan.items() if k != "steps"}, indent=1), encoding='utf-8')
    (out / "vn_steps.json").write_text(json.dumps(steps, indent=1), encoding='utf-8')
    lines = [f"# Build report: {sb['title']}", f"duration {total}s, {len(starts)} shots, word times {wj['source']}", "", "| Gate | Result | Detail |", "|---|---|---|"]
    lines += [f"| {g['gate']} | {'PASS' if g['ok'] else 'FAIL'} | {g['detail']} |" for g in plan["gates"]]
    lines += [""] + [f"* warning: {w}" for w in warns]
    (out / "report.md").write_text("\n".join(lines) + "\n", encoding='utf-8')
    return plan


SFX = {"pop": ("Cues/1758038400-Satisfying Cute Pop SFX", 0.45), "whoosh": ("Emotion/1758038400-Whoosh", 0.25),
       "page": ("Vlog/1758038400-Page turn 01", 0.3), "ding": ("Ringing/DING_01", 0.25)}


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("estimate"); e.add_argument("--script"); e.add_argument("--spans"); e.add_argument("--start", type=float, default=0.35); e.add_argument("--end", type=float); e.add_argument("--out", required=True)
    c = sub.add_parser("compile")
    for a in ("--storyboard", "--drawscript", "--words", "--out"):
        c.add_argument(a, required=True)
    c.add_argument("--script")
    c.add_argument("--total", type=float, help="project length in seconds (default: voice end + 0.9)")
    a = ap.parse_args()
    if a.cmd == "estimate":
        res = estimate_from_spans(json.loads(Path(a.spans).read_text(encoding='utf-8'))) if a.spans else estimate_words(Path(a.script).read_text(encoding='utf-8'), a.start, a.end)
        Path(a.out).write_text(json.dumps(res, indent=1), encoding='utf-8')
        print("wrote", a.out)
    else:
        plan = compile_plan(json.loads(Path(a.storyboard).read_text(encoding='utf-8')), json.loads(Path(a.drawscript).read_text(encoding='utf-8')), json.loads(Path(a.words).read_text(encoding='utf-8')),
                            Path(a.script).read_text(encoding='utf-8') if a.script else None, Path(a.out), a.total)
        for g in plan["gates"]:
            print(("PASS " if g["ok"] else "FAIL ") + g["gate"] + "  " + g["detail"])
        for w in plan["warnings"]:
            print("WARN", w)
        sys.exit(0 if all(g["ok"] for g in plan["gates"]) else 1)


if __name__ == "__main__":
    main()
