#!/usr/bin/env python3
"""Map script sentences to speech segments of a TTS narration and place them on a timeline.

Why: local speech recognition only returns coarse chunks. The silence list of the narration
(VN analyze_audio, include=["silence"], silenceMinSec 0.4, threshold -40 dB) is a better guide:
the pauses between sentences show up as silences, so speech segments ~ sentences.

usage:
  python3 -I audio_segments.py INPUT.json [--offset-start SEC]
INPUT.json:
  {"duration": 106.266,
   "silences": [{"startSec": 1.58, "endSec": 2.449}, ...],
   "scenes": [{"id": "s1", "sentences": ["Something moved in your driveway.", ...], "gap_before": 0.0}, ...]}
Output (stdout, JSON): per scene the source range to trim, timeline start, and per sentence a time estimate.
Sentences are matched to speech segments in order when the counts agree; otherwise the scene's
speech span is split by character count and flagged "estimated".
Run with -I (standard library only).
"""
import json, sys

def speech_segments(silences, duration, min_len=0.25):
    segs, t = [], 0.0
    for s in sorted(silences, key=lambda x: x["startSec"]):
        if s["startSec"] - t >= min_len: segs.append((round(t, 3), round(s["startSec"], 3)))
        t = s["endSec"]
    if duration - t >= min_len: segs.append((round(t, 3), round(duration, 3)))
    return segs

def main(path, pad=0.1):
    d = json.load(open(path, encoding="utf-8"))
    segs = speech_segments(d["silences"], d["duration"])
    out, i, tl = [], 0, 0.0
    for sc in d["scenes"]:
        n = len(sc["sentences"])
        matched = segs[i:i + n]
        mode = "matched"
        if len(matched) != n:
            # take segments until the next scene's first sentence cannot be known: fall back to proportional split
            mode = "estimated"
            if not matched: raise SystemExit(f"scene {sc['id']}: no speech segments left")
            span0, span1 = matched[0][0], matched[-1][1]
            chars = [max(len(s), 1) for s in sc["sentences"]]
            tot, acc, matched = sum(chars), 0, []
            for c in chars:
                a = span0 + (span1 - span0) * acc / tot; acc += c
                matched.append((round(a, 3), round(span0 + (span1 - span0) * acc / tot - 0.12, 3)))
            i += len(segs[i:])  # consumed what was left; caller should review
        else:
            i += n
        src0, src1 = max(matched[0][0] - 0.4, 0), min(matched[-1][1] + 0.35, d["duration"])
        tl += sc.get("gap_before", 0.0)
        tl_start = round(tl, 3)
        out.append({"scene": sc["id"], "mode": mode, "trimStartSec": round(src0, 3), "trimEndSec": round(src1, 3),
                    "atSec": tl_start, "timeline_offset": round(tl_start - src0, 3),
                    "sentences": [{"text": t, "start": round(a + tl_start - src0, 2), "end": round(b + tl_start - src0, 2)}
                                  for t, (a, b) in zip(sc["sentences"], matched)]})
        tl += (src1 - src0) + 0.3
    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)

if __name__ == "__main__":
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    main(sys.argv[1])
