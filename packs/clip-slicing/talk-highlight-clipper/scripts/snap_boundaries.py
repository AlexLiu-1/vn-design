#!/usr/bin/env python3
"""Snap candidate start/end to sentence boundaries and real pauses.

Order of work (no model involved):
  1. merge cues into sentence units (end punctuation, a long gap, or a real silence from silences.json)
  2. start: move to the start of the sentence it falls in (within max_lead), drop leading filler
  3. end: finish the sentence (within max_tail) or fall back to the previous one;
     drop a trailing question only when a speaker-turn pause precedes it
  4. place the cut inside a real pause if a silence list is given, else a small pad
Word-level timing does not exist; everything is sentence-level => APPROXIMATE.

Optional per-candidate fields start_text / end_text (verbatim first and last row the model meant) are compared
with the snapped cues; a mismatch (typically an off-by-one row) sets boundary_complete=false.

Usage:
  python3 -I snap_boundaries.py --srt master.srt --candidates candidates.json --pack pack.json
         [--silences silences.json] [--out snapped.json]
silences.json: [{"start": 12.3, "end": 13.1}, ...]  absolute seconds (from VN analyze_audio, which can also be saved as-is)
"""
from __future__ import annotations

import argparse
import difflib
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import build_sentences, is_question, load_json, load_silences, normalize, read_srt, sentence_mode, write_json  # noqa: E402

# A pause-backed cue boundary wins over the nearest cue boundary only if it is at most this many seconds farther.
# (2.0 pulled an end into the next sentence on real data; 0.5 keeps the cut where the model put it.)
PAUSE_BONUS = 0.5
# Filler-only sentences that may be dropped at a clip start. Chinese: hmm/ah/uh/oh, "right", "OK", "that/this",
# "so/then", greetings ("hello everyone", "welcome ..."), "so let us ...". English equivalents: um/uh/ah/oh,
# yeah/okay/right/so/well, hello everyone, welcome ..., "let us ...".
FILLER = re.compile(r"^(嗯+|啊+|呃+|哦+|对+|好+|好的|行|那个|这个|就是|然后|所以|OK|ok|哈喽|大家好|欢迎(收看|来到)?.{0,6}|那我们|um+|uh+|ah+|oh+|yeah|okay|right|so|well|hi|hello( everyone)?|welcome( to)?.{0,12}|let'?s)[，,。.!！\s]*$", re.I)


def snap_one(c: dict, sents: list, b: dict, silences: list, min_sec: float, source_dur) -> dict:
    log, s0, e0 = [], c["start"], c["end"]
    lead, tail = b["max_lead_sec"], b["max_tail_sec"]
    if not sents:
        return {**c, "snap_log": ["no sentences"], "boundary_complete": False}

    # ---- start ----
    si = next((i for i, s in enumerate(sents) if s["end"] > s0), None)
    if si is None:
        return {**c, "snap_log": ["start beyond transcript"], "boundary_complete": False}
    s = sents[si]
    ok_start = True
    if s["start"] < s0 - 1e-6:  # start falls inside a sentence
        if s0 - s["start"] <= lead:
            log.append(f"start moved back to sentence start ({s0:.2f}->{s['start']:.2f})")
        elif si + 1 < len(sents) and sents[si + 1]["start"] - s0 <= lead:
            si += 1
            log.append(f"start moved to next sentence ({s0:.2f}->{sents[si]['start']:.2f})")
        else:
            ok_start = False
            log.append("start is mid-sentence and no sentence start within max_lead")
    elif s["start"] - s0 > lead:
        ok_start = False
        log.append("no sentence starts near candidate start")
    first = si

    # ---- end ----
    ei = max((i for i, x in enumerate(sents) if x["start"] < e0), default=None)
    if ei is None or ei < first:
        return {**c, "snap_log": log + ["end before first sentence"], "boundary_complete": False}
    last = ei
    ok_end = True
    if sents[last]["end"] > e0 + 1e-6:  # end falls inside a sentence
        if sents[last]["end"] - e0 <= tail:
            log.append(f"end extended to sentence end ({e0:.2f}->{sents[last]['end']:.2f})")
        elif last - 1 >= first:
            last -= 1
            log.append(f"end pulled back to previous sentence end ({e0:.2f}->{sents[last]['end']:.2f})")
        else:
            ok_end = False
            log.append("end is mid-sentence and cannot be fixed")
    # trailing next question
    if b.get("drop_trailing_question") and last > first and is_question(sents[last]["text"]):
        gap = sents[last]["start"] - sents[last - 1]["end"]
        if gap >= b["turn_gap_sec"]:
            log.append(f"dropped trailing question after {gap:.2f}s pause: {sents[last]['text'][:20]}")
            last -= 1
        else:
            log.append("trailing question kept (no speaker-turn pause); check by hand")
    # leading filler
    if b.get("drop_leading_filler"):
        while first < last and FILLER.match(sents[first]["text"].strip()):
            log.append(f"dropped leading filler: {sents[first]['text'].strip()[:12]}")
            first += 1

    start = sents[first]["start"] - b["lead_pad_sec"]
    if first > 0:
        start = max(start, sents[first - 1]["end"] + 0.02)
    end = sents[last]["end"]
    nxt = sents[last + 1]["start"] if last + 1 < len(sents) else None
    cut = None
    for sl in silences:  # real pause that starts right after the sentence end
        if end - 0.2 <= sl["start"] <= end + 0.8:
            cut = sl["start"] + min(b["tail_pad_sec"], max(0.05, (sl["end"] - sl["start"]) / 2))
            log.append(f"end placed inside silence {sl['start']:.2f}-{sl['end']:.2f}")
            break
    if cut is None:
        cut = end + b["tail_pad_sec"]
    if nxt is not None:
        cut = min(cut, nxt - 0.05)
    end = max(cut, sents[last]["end"])
    if source_dur:
        end = min(end, source_dur)
    start = max(0.0, start)
    dur = end - start
    if dur < min_sec:
        log.append(f"after snapping duration {dur:.1f}s is below the minimum")
    return {**c, "start": round(start, 3), "end": round(end, 3), "original_start": s0, "original_end": e0,
            "snap_log": log, "boundary_complete": bool(ok_start and ok_end),
            "first_sentence": sents[first]["text"].strip()[:40], "last_sentence": sents[last]["text"].strip()[-40:]}


def similar(a: str, b: str, floor: float = 0.6) -> bool:
    """Loose match: names are often spelled differently by ASR and by the model's quote."""
    return difflib.SequenceMatcher(None, a, b).ratio() >= floor


def snap_fine(c: dict, cues: list, coarse: list, b: dict, silences: list, min_sec: float, source_dur) -> dict:
    """Snapping when the transcript has no usable punctuation (pause / cue mode).

    Cut points are cue boundaries (the finest unit we have). A boundary that coincides with a detected
    pause (a coarse unit edge) is preferred. Whether the first/last unit is a COMPLETE sentence cannot be
    computed here: boundary_complete keeps the model's judgement, and the log says which ends are pause-backed.
    """
    log, s0, e0 = [], c["start"], c["end"]
    lead, tail = b["max_lead_sec"], b["max_tail_sec"]
    sp = {round(x["start"], 3) for x in coarse}
    ep = {round(x["end"], 3) for x in coarse}
    cs = [(abs(q["start"] - s0) - (PAUSE_BONUS if round(q["start"], 3) in sp else 0.0), i)
          for i, q in enumerate(cues) if abs(q["start"] - s0) <= lead]
    ce = [(abs(q["end"] - e0) - (PAUSE_BONUS if round(q["end"], 3) in ep else 0.0), i)
          for i, q in enumerate(cues) if abs(q["end"] - e0) <= tail]
    if not cs or not ce:
        return {**c, "snap_log": ["no cue boundary near start/end"], "boundary_complete": False}
    first, last = min(cs)[1], min(ce)[1]
    if last < first:
        return {**c, "snap_log": ["end before start after snapping"], "boundary_complete": False}
    if b.get("drop_leading_filler"):
        while first < last and FILLER.match(cues[first]["text"].strip()):
            log.append(f"dropped leading filler: {cues[first]['text'].strip()[:12]}")
            first += 1
    start_pause = round(cues[first]["start"], 3) in sp
    end_pause = round(cues[last]["end"], 3) in ep
    log.append(f"start {s0:.2f}->{cues[first]['start']:.2f} ({'on a pause' if start_pause else 'NOT on a detected pause'})")
    log.append(f"end {e0:.2f}->{cues[last]['end']:.2f} ({'on a pause' if end_pause else 'NOT on a detected pause'})")
    start = cues[first]["start"]
    if first > 0:
        gap = cues[first]["start"] - cues[first - 1]["end"]
        if gap > 0.05:
            start = max(start - b["lead_pad_sec"], cues[first - 1]["end"] + 0.02)
    # Some transcripts only have whole-second cue times (seen on a second real file): then a cue edge can be up to
    # a second away from the real speech edge, and the detected silences are the only sub-second evidence.
    res = 1.0 if all(abs(q["start"] - round(q["start"])) < 1e-6 and abs(q["end"] - round(q["end"])) < 1e-6 for q in cues) else 0.0
    if res:
        onset = [sl for sl in silences if abs(sl["end"] - cues[first]["start"]) <= res and sl["end"] - sl["start"] >= 0.15]
        if onset:
            sl = min(onset, key=lambda x: abs(x["end"] - cues[first]["start"]))
            start = max(0.0, sl["end"] - b["lead_pad_sec"])
            log.append(f"start refined to the speech onset after silence {sl['start']:.2f}-{sl['end']:.2f} (cue times are whole seconds)")
    end = cues[last]["end"]
    nxt = cues[last + 1]["start"] if last + 1 < len(cues) else None
    cut = None
    slack = max(0.2, res)
    near = [sl for sl in silences if end - slack <= sl["start"] <= end + (slack if res else 0.8)]
    if near:
        sl = min(near, key=lambda x: abs(x["start"] - end)) if res else near[0]
        cut = sl["start"] + min(b["tail_pad_sec"], max(0.05, (sl["end"] - sl["start"]) / 2))
        log.append(f"end placed inside silence {sl['start']:.2f}-{sl['end']:.2f}")
    if cut is None:
        cut = end + (b["tail_pad_sec"] if (nxt is None or nxt - end > 0.4) else 0.0)
    if nxt is not None and nxt - end > 0.05:
        cut = min(cut, nxt - 0.05)
    end = max(cut, cues[last]["end"] - res)
    if source_dur:
        end = min(end, source_dur)
    start = max(0.0, start)
    if end - start < min_sec:
        log.append(f"after snapping duration {end - start:.1f}s is below the minimum")
    if not (start_pause and end_pause):
        log.append("CHECK: confirm by reading that the first and last unit are complete sentences")
    agent_ok = bool((c.get("flags") or {}).get("boundary_complete", False))
    return {**c, "start": round(start, 3), "end": round(end, 3), "original_start": s0, "original_end": e0,
            "snap_log": log, "boundary_complete": agent_ok,
            "first_sentence": cues[first]["text"].strip()[:40], "last_sentence": cues[last]["text"].strip()[-40:]}


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--srt", required=True)
    p.add_argument("--candidates", required=True)
    p.add_argument("--pack", required=True)
    p.add_argument("--silences")
    p.add_argument("--out")
    a = p.parse_args()
    pack = load_json(a.pack)
    b = pack["boundary"]
    min_sec = pack["scoring"]["overrides"]["category"]["duration"]["min_sec"]
    cues = read_srt(a.srt)
    sil = load_silences(a.silences) if a.silences else []
    mode = sentence_mode(cues, sil)
    sents = build_sentences(cues, b["sentence_gap_sec"], sil, b.get("pause_min_sec", 0.35))
    print(f"sentence mode: {mode} ({len(sents)} units from {len(cues)} cues)")
    if mode != "punctuation":
        print("  WARNING: transcript has no usable punctuation; unit ends are pauses, not verified sentence ends.")
        print("           Judge completeness of each clip's last unit by reading it (see qa-checklist #4).")
    data = load_json(a.candidates)
    out = []
    for c in data["candidates"]:
        if mode == "punctuation":
            r = snap_one(c, sents, b, sil, min_sec, data.get("source_duration"))
        else:
            r = snap_fine(c, cues, sents, b, sil, min_sec, data.get("source_duration"))
        r.setdefault("flags", {})
        r["flags"]["boundary_complete"] = r.pop("boundary_complete")
        # Off-by-one guard: the model quotes the first/last row it meant to use; the snapped cue must match.
        st, en = normalize(c.get("start_text", "")), normalize(c.get("end_text", ""))
        if st and not similar(normalize(r.get("first_sentence", ""))[:10], st[:10]):
            r["snap_log"].append(f"START MISMATCH: model meant '{c['start_text'][:14]}' but the clip starts at '{r.get('first_sentence', '')[:14]}'")
            r["flags"]["boundary_complete"] = False
        if en and not similar(normalize(r.get("last_sentence", ""))[-10:], en[-10:]):
            r["snap_log"].append(f"END MISMATCH: model meant '...{c['end_text'][-14:]}' but the clip ends '...{r.get('last_sentence', '')[-14:]}'")
            r["flags"]["boundary_complete"] = False
        po = normalize(c.get("payoff_quote", ""))
        if po:  # the line the title/viewer comes for must be INSIDE the snapped clip
            inside = normalize("".join(q["text"] for q in cues if q["start"] >= r["start"] - 0.05 and q["end"] <= r["end"] + 0.05))
            if po not in inside:
                r["snap_log"].append(f"PAYOFF MISSING: '{c['payoff_quote'][:16]}...' is not inside the snapped clip")
                r["flags"]["boundary_complete"] = False
        elif pack["boundary"].get("payoff_required", True):
            r["snap_log"].append("NO payoff_quote: cannot check that the payoff is inside the clip")
        out.append(r)
    data["candidates"] = out
    data["snap_note"] = f"unit mode: {mode}; approximate; boundary_complete only means both ends sit on a unit boundary"
    if a.out:
        write_json(a.out, data)
    for r in out:
        print(f"{r.get('id')}: {r.get('original_start', r['start']):.1f}-{r.get('original_end', r['end']):.1f} -> "
              f"{r['start']:.1f}-{r['end']:.1f} complete={r['flags']['boundary_complete']}")
        for line in r["snap_log"]:
            print(f"    - {line}")
        if r.get("first_sentence"):
            print(f"    first: {r['first_sentence']} | last: ...{r['last_sentence'][-24:]}")


if __name__ == "__main__":
    main()
