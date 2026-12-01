#!/usr/bin/env python3
"""Pack-specific QA checks that VN's own preflight does not cover. Read-only: reports, never edits.

  srt      clip SRT: lines per caption, line length (42 EN / 16 ZH), forbidden breaks, reading speed, overlaps
  bilingual bilingual clip SRT: mode A/B line budget, EN 42 / ZH 16 per line, order, forbidden breaks on both sides
  plan     plan.json: duration range, title quote found verbatim in the master SRT, title length
  loudness compare loudness with the target. Pass the numbers from VN analyze_audio (--lufs X --tp Y).
           This script never measures files and never changes audio; it only reports what is needed

Usage:
  python3 -I qa_check.py srt clip.srt --pack pack.json
  python3 -I qa_check.py bilingual clip.bi.srt --pack pack.json [--mode B]
  python3 -I qa_check.py plan plan.json --pack pack.json --srt master.srt
  python3 -I qa_check.py loudness --lufs -16.2 --tp -1.5 --pack pack.json
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import load_json, normalize, read_srt  # noqa: E402
from caption_split import cfg_from_pack, check, read_srt_raw  # noqa: E402
import bilingual  # noqa: E402


def check_srt(a) -> int:
    """Caption rules: lines per caption, line length, forbidden breaks, reading speed, overlaps."""
    cfg = cfg_from_pack(a.pack)
    cues = read_srt_raw(a.srt)
    res = check(cues, cfg)
    problems = list(res["problems"])
    for i, c in enumerate(cues, 1):
        if c["text"].lstrip()[:1] in "，。、；：！？,.!?;:":
            problems.append(f"cue {i}: starts with punctuation: {c['text'][:10]}")
        if i > 1 and c["start"] < cues[i - 2]["end"] - 1e-3:
            problems.append(f"cue {i}: overlaps the previous caption")
    if cues and cues[0]["start"] > 1.5:
        problems.append(f"first caption starts at {cues[0]['start']:.1f}s (the opening has no caption on screen)")
    print(f"captions: {len(cues)} | two-line: {res['stats']['two_line']} | forbidden breaks: "
          f"{res['stats']['forbidden_breaks']} | problems: {len(problems)}")
    for p in problems:
        print("  PROBLEM", p)
    for w in res["warnings"]:
        print("  WARN", w)
    return 1 if problems else 0


def check_bilingual(a) -> int:
    """Bilingual caption rules (mode A/B, line limits, order, worst-of-two forbidden breaks, number/negation parity)."""
    cfg = bilingual.bi_cfg(a.pack, a.mode)
    res = bilingual.check(read_srt_raw(a.srt), cfg)
    print(f"mode {cfg['mode']} | cues: {res['stats']['cues']} | problems: {len(res['problems'])} | warnings: {len(res['warnings'])}")
    for p in res["problems"]:
        print("  PROBLEM", p)
    for w in res["warnings"]:
        print("  WARN", w)
    return 1 if res["problems"] else 0


def check_plan(a) -> int:
    pack = load_json(a.pack)
    d = pack["scoring"]["overrides"]["category"]["duration"]
    all_cues = read_srt(a.srt) if a.srt else []
    master = normalize("".join(c["text"] for c in all_cues)) if a.srt else None
    t = pack["title"]
    problems = []
    for c in load_json(a.plan)["clips"]:
        hi = d["exception_sec"][1] if c.get("exception") else d["max_sec"]
        if not d["min_sec"] <= c["duration_sec"] <= hi:
            problems.append(f"{c['id']}: duration {c['duration_sec']}s outside {d['min_sec']}-{hi}")
        title_call = next((x for x in c["calls"] if x["tool"] == "add_text"), None)
        if title_call:
            rows = title_call["args"]["content"].split("\n")
            lim = [t["row1"]["max_chars"], t["row2"]["max_chars"]]
            for r, m in zip(rows, lim):
                if len(r) > m:
                    problems.append(f"{c['id']}: title row too long ({len(r)}>{m}): {r}")
            fit = pack.get("text_fit", {})
            aspect = next((x["args"].get("aspectRatio") for x in c["calls"] if x["tool"] == "create_project"), "9:16")
            k, size = fit.get("title_k_by_aspect", {}).get(aspect), title_call["args"].get("fontSize", 36)
            if k:
                cap = int(k // size)
                for r in rows:
                    if len(r) > cap:
                        problems.append(f"{c['id']}: title row of {len(r)} chars may overflow at fontSize {size} on {aspect} "
                                        f"(capacity ~{cap}); lower fontSize or shorten: {r}")
            q = c.get("title_quote", "")
            if t["grounded_in_quote"].startswith("required"):
                if not q:
                    problems.append(f"{c['id']}: title has no title_quote")
                elif master is not None and normalize(q) not in master:
                    problems.append(f"{c['id']}: title_quote not found verbatim in transcript: {q[:20]}")
                elif master is not None and "source_start" in c:
                    window = normalize("".join(x["text"] for x in all_cues
                                               if x["start"] >= c["source_start"] - 0.05 and x["end"] <= c["source_end"] + 0.05))
                    if normalize(q) not in window:
                        problems.append(f"{c['id']}: title_quote is not inside the clip (the title promises words the clip does not contain)")
        if c["caption_screens"] == 0 and any(x["tool"] == "import_srt" for x in c["calls"]):
            problems.append(f"{c['id']}: no captions generated")
    print(f"plan problems: {len(problems)}")
    for p in problems:
        print("  PROBLEM", p)
    return 1 if problems else 0


def check_loudness(a) -> int:
    pack = load_json(a.pack)["audio"]
    if a.lufs is None:
        if a.file:
            print("this script does not measure files: run VN analyze_audio(path=<exported file>, include:[\"loudness\"]) "
                  "and pass integratedLufs / truePeakDbtp as --lufs / --tp")
        else:
            print("give --lufs (and --tp), the values reported by VN analyze_audio")
        return 1
    ok_l = abs(a.lufs - pack["target_lufs"]) <= pack["tolerance_lu"]
    ok_p = a.tp is None or a.tp <= pack["true_peak_dbtp_max"]
    print(f"integrated {a.lufs} LUFS (target {pack['target_lufs']} +/-{pack['tolerance_lu']}): {'OK' if ok_l else 'OUT'}")
    if a.tp is not None:
        print(f"true peak {a.tp} dBTP (limit {pack['true_peak_dbtp_max']}): {'OK' if ok_p else 'OUT'}")
    if not (ok_l and ok_p):
        gain = pack["target_lufs"] - a.lufs
        print(f"needs {gain:+.1f} dB; VN cannot raise loudness (clip volume is capped at 1.0, no normalization). "
              f"Report it only; any external re-encode is the user's own decision outside this pack")
    return 0 if (ok_l and ok_p) else 1


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("srt")
    s.add_argument("srt")
    s.add_argument("--pack", required=True)
    bi = sub.add_parser("bilingual")
    bi.add_argument("srt")
    bi.add_argument("--pack", required=True)
    bi.add_argument("--mode", choices=["A", "B"])
    pl = sub.add_parser("plan")
    pl.add_argument("plan")
    pl.add_argument("--pack", required=True)
    pl.add_argument("--srt")
    lo = sub.add_parser("loudness")
    lo.add_argument("file", nargs="?", help="not measured here: use VN analyze_audio and pass --lufs/--tp")
    lo.add_argument("--lufs", type=float, help="integratedLufs from VN analyze_audio")
    lo.add_argument("--tp", type=float, help="truePeakDbtp from VN analyze_audio")
    lo.add_argument("--pack", required=True)
    a = p.parse_args()
    sys.exit({"srt": check_srt, "bilingual": check_bilingual, "plan": check_plan, "loudness": check_loudness}[a.cmd](a))


if __name__ == "__main__":
    main()
