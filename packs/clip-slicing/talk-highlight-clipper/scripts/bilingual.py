#!/usr/bin/env python3
"""Bilingual (source + translation) caption blocks with cross-language break alignment.

Input: a bilingual SRT from VN cloud recognition (`transcribe_media engine=cloud translateLanguage=zh`):
each cue is the original line, then the translated line, in SOURCE time. Output: clip-relative SRT whose
cues are "original lines first, translation lines below" (default order; configurable), ready for `import_srt`.

Display modes (pack.json -> caption.bilingual):
  A (default, readability first): at most 3 lines. Original = 1 line, translation = 1 or 2 lines
     (or the reverse when `flex_side` = "source"). Never 0+3 / 3+0.
  B (completeness first, must be declared by the product): at most 4 lines, 2 + 2.
Line length: EN <= 42 chars (43-45 WARN, >= 46 FAIL); ZH <= 16 full-width (17-19 WARN, >= 20 FAIL).
Break rules: every single-language forbidden break (caption_split.analyze) applies to BOTH languages; a block boundary
must be allowed on both sides (worst-of-two, a violation on either side is a FAIL).
Blocks are made of whole recognition fragments, so a block boundary never lies inside a translated fragment.

Because fragment translations can be out of order or hold fillers/ellipses, `build` writes a report with the
auto translation of every block and flags; a reviewer (or the agent) may supply `--zh-overrides` {english block text:
translation}. Overrides are re-checked.

Usage:
  python3 -I bilingual.py build --srt cloud.srt --start 169.885 --end 236.62 --out clip.srt [--report blocks.json]
         [--zh-overrides zh.json] [--pack pack.json] [--mode A|B]
  python3 -I bilingual.py check --srt clip.srt [--pack pack.json] [--mode A|B]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import caption_split as cs  # noqa: E402
from _common import load_json, write_srt  # noqa: E402

BI = {"mode": "A", "order": "source_first", "flex_side": "translation",
      "en": {"soft": 42, "fail_at": 46}, "zh": {"soft": 16, "fail_at": 20},
      "max_cps_en": 20.0, "max_cps_zh": 9.0, "min_cue_sec": 0.8}
ZH_FILLER_LEAD = re.compile(r"^(?:(?:嗯|呃|哦|啊|唉|额)+[，,、…\s]*)+")
ZH_FILLER_TAIL = re.compile(r"[，,、\s]*(?:嗯|呃|哦|啊|额)+$")
NEG_EN = re.compile(r"\b(not|never|no|nor|cannot|without|neither)\b|n['’]t\b", re.I)
NEG_ZH = re.compile(r"[不没别未无非勿莫]")


def bi_cfg(pack_path=None, mode=None) -> dict:
    cfg = {**BI}
    if pack_path:
        cfg.update(load_json(pack_path).get("caption", {}).get("bilingual", {}))
    if mode:
        cfg["mode"] = mode
    return cfg


def read_bilingual(path) -> list:
    """Cues with 'en' (first line) and 'zh' (remaining lines joined)."""
    text = Path(path).expanduser().read_text(encoding="utf-8").lstrip("\ufeff").replace("\r\n", "\n")
    out = []
    for block in re.split(r"\n\s*\n", text.strip()):
        lines = block.split("\n")
        ti = next((k for k, l in enumerate(lines) if "-->" in l), None)
        if ti is None:
            continue
        a, b = lines[ti].split("-->")[:2]
        body = [l.strip() for l in lines[ti + 1:] if l.strip()]
        if len(body) < 2:
            continue
        out.append({"start": cs.parse_ts(a), "end": cs.parse_ts(b), "en": body[0], "zh": "".join(body[1:])})
    return out


def clean_fragments(frags: list, start: float, end: float, cfg: dict) -> list:
    out = []
    for f in frags:
        if not (start <= (f["start"] + f["end"]) / 2 <= end):
            continue
        units = cs.tokenize(f["en"])
        kept = []
        for u in units:
            w = cs.core(u["t"])
            if w in cs.FILLERS:
                if kept and cs.trail(kept[-1]["t"]) not in cs.SENT_END | cs.COMMA_END and cs.trail(u["t"]) in cs.SENT_END:
                    kept[-1]["t"] += cs.trail(u["t"])
                continue
            kept.append(u)
        if not kept:
            continue
        en = " ".join(u["t"] for u in kept)
        zh = ZH_FILLER_LEAD.sub("", f["zh"].strip())
        zh = ZH_FILLER_TAIL.sub("", zh).strip()
        flags = []
        if "…" in zh or "..." in zh:
            flags.append("ellipsis in translation (fragment translated without context)")
        out.append({"s": max(start, f["start"]) - start, "e": min(end, f["end"]) - start, "en": en, "zh": zh, "flags": flags})
    return out


def seq_units(frags: list, key: str, zh: bool) -> tuple:
    """Units for a language across all fragments, plus a map fragment index -> last unit index."""
    units, last = [], []
    for k, f in enumerate(frags):
        us = cs.tokenize(f[key])
        n = len(us)
        for j, u in enumerate(us):
            u["s"] = f["s"] + (f["e"] - f["s"]) * j / max(1, n)
            u["e"] = f["s"] + (f["e"] - f["s"]) * (j + 1) / max(1, n)
            u["f"] = k
        if us:
            us[-1]["sp"] = not zh
            units.extend(us)
        last.append(len(units) - 1)
    return units, last


def boundary_info(frags: list) -> list:
    """Per fragment boundary: (forbid reason or '', cost) combining both languages (worst of the two)."""
    en_u, en_last = seq_units(frags, "en", False)
    zh_u, zh_last = seq_units(frags, "zh", True)
    ef, ec, ew, _ = cs.analyze(en_u)
    zf, zc, zw, _ = cs.analyze(zh_u)
    res = []
    for k in range(len(frags) - 1):
        ie, iz = en_last[k], zh_last[k]
        reason, cost = "", 0.0
        if 0 <= ie < len(ef) - 0 and ie < len(ef) - 1:
            if ef[ie]:
                reason = "EN: " + ef[ie]
            cost = max(cost, ec[ie])
        if 0 <= iz < len(zf) - 1:
            if zf[iz]:
                reason = (reason + "; " if reason else "") + "ZH: " + zf[iz]
            cost = max(cost, zc[iz])
        res.append((reason, 1000.0 if reason else cost))
    return res


def zh_lines(text: str, cfg: dict) -> tuple:
    """Split translation into 1 or 2 lines; returns (lines, cost) or None when it cannot fit 2 lines."""
    soft, fail = cfg["zh"]["soft"], cfg["zh"]["fail_at"] - 1
    w = cs.line_measure(text, True)
    if w <= soft:
        return [text], 0.0
    units = cs.tokenize(text)
    for i, u in enumerate(units):
        u["s"] = u["e"] = float(i)
    _, cost, _, _ = cs.analyze(units)
    best = None
    for k in range(1, len(units)):
        a, b = "".join(u["t"] for u in units[:k]), "".join(u["t"] for u in units[k:])
        la, lb = cs.line_measure(a, True), cs.line_measure(b, True)
        if la > fail or lb > fail:
            continue
        c = cost[k - 1] + abs(la - lb) * 0.3 + max(0, max(la, lb) - soft) * 8
        if best is None or c < best[0]:
            best = (c, [a, b])
    if best is None:
        return None
    return best[1], best[0]


def en_lines(text: str, cfg: dict, max_lines: int) -> tuple:
    soft, fail = cfg["en"]["soft"], cfg["en"]["fail_at"] - 1
    w = len(text)
    if w <= fail:
        return [text], max(0, w - soft) * 8.0
    if max_lines < 2:
        return None
    units = cs.tokenize(text)
    for i, u in enumerate(units):
        u["s"] = u["e"] = float(i)
    _, cost, _, _ = cs.analyze(units)
    best = None
    for k in range(1, len(units)):
        a, b = cs.join(units[:k]), cs.join(units[k:])
        if len(a) > fail or len(b) > fail:
            continue
        c = 60.0 + cost[k - 1] + abs(len(a) - len(b)) * 0.2
        if best is None or c < best[0]:
            best = (c, [a, b])
    return (best[1], best[0]) if best else None


def layout(en: str, zh: str, cfg: dict):
    """Lines for one block under mode A/B, or None. Returns (en_lines, zh_lines, cost)."""
    mode = cfg["mode"]
    src_flex = cfg.get("flex_side") == "source"
    if mode == "B":
        e = en_lines(en, cfg, 2)
        z = zh_lines(zh, cfg)
        if not e or not z:
            return None
        return e[0], z[0], e[1] + z[1] + (len(e[0]) + len(z[0]) - 2) * 4.0
    e = en_lines(en, cfg, 2 if src_flex else 1)
    z = zh_lines(zh, cfg)
    if not e or not z:
        return None
    if len(e[0]) + len(z[0]) > 3 or (len(e[0]) == 2 and len(z[0]) == 2):
        return None
    if not src_flex and len(e[0]) == 2:
        return None
    if src_flex and len(z[0]) == 2:
        return None
    extra = 25.0 if len(z[0]) == 2 or len(e[0]) == 2 else 0.0
    return e[0], z[0], e[1] + z[1] + extra


def segment(frags: list, cfg: dict) -> list:
    n = len(frags)
    info = boundary_info(frags)
    INF = 1e15
    best, prev = [INF] * (n + 1), [None] * (n + 1)
    best[0] = 0.0
    for j in range(1, n + 1):
        for i in range(max(0, j - 8), j):
            if best[i] >= INF:
                continue
            en = " ".join(f["en"] for f in frags[i:j])
            zh = "".join(f["zh"] for f in frags[i:j])
            lay = layout(en, zh, cfg)
            if lay is None:
                if j - i == 1:
                    lay = ([en], [zh], 5000.0)
                else:
                    continue
            dur = max(0.05, frags[j - 1]["e"] - frags[i]["s"])
            c = lay[2]
            c += max(0.0, len(en) / dur - cfg["max_cps_en"]) * 3.0 + max(0.0, cs.line_measure(zh, True) / dur - cfg["max_cps_zh"]) * 4.0
            if dur < cfg["min_cue_sec"]:
                c += (cfg["min_cue_sec"] - dur) * 10.0
            if len(en) < 14:
                c += (14 - len(en)) * 1.2
            c += 8.0 + (info[j - 1][1] if j < n else 0.0)
            if best[i] + c < best[j]:
                best[j], prev[j] = best[i] + c, i
    cuts, j = [], n
    while j > 0:
        cuts.append((prev[j], j))
        j = prev[j]
    return cuts[::-1]


def build(frags_raw: list, start: float, end: float, cfg: dict, overrides: dict | None = None) -> tuple:
    """Blocks come from the ENGLISH side (caption_split rules: <= 42 chars, one line, no forbidden breaks), so a block may
    cut inside a recognition fragment; its translation is the override for that English text when given, otherwise the
    translations of the fragments whose middle lies inside the block (flagged for review)."""
    frags = clean_fragments(frags_raw, start, end, cfg)
    overrides = overrides or {}
    en_cues = [{"start": f["s"] + start, "end": f["e"] + start, "text": f["en"]} for f in frags]
    ecfg = {**cs.cfg_from_pack(None), "max_lines": 1}
    units = cs.flatten(en_cues, start, end, ecfg)
    cues, report = [], []
    for i, j, _k in cs.segment(units, ecfg):
        blk = units[i:j]
        en = cs.join(blk)
        s0, e0 = blk[0]["s"], blk[-1]["e"]
        auto = "".join(f["zh"] for f in frags if s0 - 0.02 <= (f["s"] + f["e"]) / 2 <= e0 + 0.02)
        flags = ["auto translation from overlapping fragments: review"] if en not in overrides else []
        flags += [x for f in frags if s0 - 0.02 <= (f["s"] + f["e"]) / 2 <= e0 + 0.02 for x in f["flags"]] if en not in overrides else []
        zh = overrides.get(en, auto)
        lay = layout(en, zh, cfg)
        e_l, z_l = (lay[0], lay[1]) if lay else ([en], [zh])
        lines = (e_l + z_l) if cfg["order"] == "source_first" else (z_l + e_l)
        cues.append({"start": s0, "end": e0, "text": "\n".join(lines)})
        report.append({"index": len(report) + 1, "en": en, "zh_auto": auto, "zh_final": zh,
                       "overridden": en in overrides, "flags": flags, "lines": [len(e_l), len(z_l)]})
    clip_len = end - start
    for k, c in enumerate(cues):
        nxt = cues[k + 1]["start"] if k + 1 < len(cues) else clip_len
        c["end"] = min(max(c["end"], c["start"] + cfg["min_cue_sec"]), max(c["end"], min(nxt, c["end"] + 0.4)), nxt)
    return [c for c in cues if c["end"] > c["start"]], report


def check(cues: list, cfg: dict) -> dict:
    problems, warns = [], []
    en_units, zh_units, en_mark, zh_mark = [], [], {}, {}
    mode = cfg["mode"]
    for n, c in enumerate(cues, 1):
        lines = [l.strip() for l in c["text"].split("\n") if l.strip()]
        en = [l for l in lines if not cs.is_zh_unit(l)]
        zh = [l for l in lines if cs.is_zh_unit(l)]
        if not en or not zh:
            problems.append(f"cue {n}: missing a language (EN lines {len(en)}, ZH lines {len(zh)})")
            continue
        order_ok = (lines[:len(en)] == en) if cfg["order"] == "source_first" else (lines[:len(zh)] == zh)
        if not order_ok:
            problems.append(f"cue {n}: line order is not '{cfg['order']}'")
        total = len(en) + len(zh)
        if mode == "A":
            if total > 3:
                problems.append(f"cue {n}: {total} lines in mode A (max 3)")
            if len(en) > 2 or len(zh) > 2 or (len(en) == 2 and len(zh) == 2):
                problems.append(f"cue {n}: invalid distribution {len(en)}+{len(zh)}")
            if cfg.get("flex_side", "translation") == "translation" and len(en) > 1:
                problems.append(f"cue {n}: original has {len(en)} lines; the flexible line belongs to the translation")
        else:
            if len(en) > 2 or len(zh) > 2:
                problems.append(f"cue {n}: more than 2 lines on one side in mode B")
        for l in en:
            if len(l) >= cfg["en"]["fail_at"]:
                problems.append(f"cue {n}: EN line {len(l)} chars >= {cfg['en']['fail_at']}: {l[:30]}")
            elif len(l) > cfg["en"]["soft"]:
                warns.append(f"cue {n}: EN line {len(l)} chars > {cfg['en']['soft']}")
        for l in zh:
            w = cs.line_measure(l, True)
            if w >= cfg["zh"]["fail_at"]:
                problems.append(f"cue {n}: ZH line {w:.0f} wide >= {cfg['zh']['fail_at']}: {l}")
            elif w > cfg["zh"]["soft"]:
                warns.append(f"cue {n}: ZH line {w:.0f} wide > {cfg['zh']['soft']}")
        dur = c["end"] - c["start"]
        if dur < cfg["min_cue_sec"] - 0.01:
            warns.append(f"cue {n}: duration {dur:.2f}s")
        ent, znt = " ".join(en), "".join(zh)
        if dur > 0 and len(ent) / dur > cfg["max_cps_en"] * 1.3:
            warns.append(f"cue {n}: EN {len(ent) / dur:.0f} cps")
        if dur > 0 and cs.line_measure(znt, True) / dur > cfg["max_cps_zh"] * 1.5:
            warns.append(f"cue {n}: ZH {cs.line_measure(znt, True) / dur:.0f} width/s")
        if NEG_EN.search(ent) and not NEG_ZH.search(znt):
            warns.append(f"cue {n}: negation in EN but none in ZH (check meaning): {ent[:30]} | {znt[:16]}")
        for d in re.findall(r"\d[\d,.]*", ent):
            if d.replace(",", "") not in znt.replace(",", "") and not re.search(r"[一二两三四五六七八九十百千万亿]", znt):
                warns.append(f"cue {n}: number {d} of EN is missing in ZH")
        for key, ls, units, mark in (("EN", en, en_units, en_mark), ("ZH", zh, zh_units, zh_mark)):
            for li, l in enumerate(ls):
                toks = cs.tokenize(l)
                for ti, u in enumerate(toks):
                    u["s"], u["e"] = c["start"], c["end"]
                    units.append(u)
                    if ti == len(toks) - 1:
                        mark[len(units) - 1] = f"cue {n} " + ("line break" if li < len(ls) - 1 else "block end")
    for key, units, mark in (("EN", en_units, en_mark), ("ZH", zh_units, zh_mark)):
        _, _, why, _ = cs.analyze(units)
        for i, r in enumerate(why):
            if r and i in mark:
                problems.append(f"{mark[i]}: forbidden {key} break: {r} ('{units[i]['t']}' | '{units[i + 1]['t']}')")
    return {"problems": problems, "warnings": warns, "stats": {"cues": len(cues)}}


def read_raw(path) -> list:
    return cs.read_srt_raw(path)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build")
    for a_ in ("--srt", "--out"):
        b.add_argument(a_, required=True)
    b.add_argument("--start", type=float, required=True)
    b.add_argument("--end", type=float, required=True)
    b.add_argument("--report")
    b.add_argument("--zh-overrides")
    b.add_argument("--pack")
    b.add_argument("--mode", choices=["A", "B"])
    k = sub.add_parser("check")
    k.add_argument("--srt", required=True)
    k.add_argument("--pack")
    k.add_argument("--mode", choices=["A", "B"])
    a = p.parse_args()
    cfg = bi_cfg(a.pack, a.mode)
    if a.cmd == "build":
        ov = json.loads(Path(a.zh_overrides).read_text(encoding="utf-8")) if a.zh_overrides else {}
        cues, rep = build(read_bilingual(a.srt), a.start, a.end, cfg, ov)
        write_srt(a.out, cues)
        if a.report:
            Path(a.report).write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
        res = check(cues, cfg)
        print(f"{len(cues)} bilingual captions -> {a.out}; flagged blocks: {sum(1 for r in rep if r['flags'])}")
        for x in res["problems"]:
            print("  PROBLEM:", x)
        for x in res["warnings"]:
            print("  warn:", x)
    else:
        res = check(read_raw(a.srt), cfg)
        print(res["stats"])
        for x in res["problems"]:
            print("  FAIL:", x)
        for x in res["warnings"]:
            print("  warn:", x)
        sys.exit(1 if res["problems"] else 0)


if __name__ == "__main__":
    main()
