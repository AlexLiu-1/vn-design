#!/usr/bin/env python3
"""How trustworthy are the cue times and the text of this transcript?  (read-only, stdlib)

Why: VN's transcribe_media output differs a lot between files (see docs/vn-issues-and-workarounds.md #1/#2):
  - no sentence punctuation at all (928/928 cues), cues touching each other
  - whole-second cue times for part of a file, 2-3 s lumps for another part
  - a sentence cut at a part boundary and a few repeated lines after it
  - hard-burned or broadcast tags at the very end ("...Exclusive") that are not speech
This script measures that in one pass and prints a grade plus what to do about it, so the Agent does not find out
one clip at a time (a clip start 0.9 s early in a real run).

Usage:
  python3 -I transcript_health.py --srt master.srt [--out health.json] [--part-boundaries 1200 2400]
"""
from __future__ import annotations

import argparse
import re
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import normalize, punct_ratio, read_srt, write_json  # noqa: E402

# Broadcast / subtitle-group tags that are not speech. Chinese: 字幕组 = subtitle group, 独播 = exclusive broadcast,
# 版权所有 = all rights reserved. English: exclusive, subtitle(s), www., .com
TAG = re.compile(r"(exclusive|subtitles?|字幕组|独播|版权所有|www\.|\.com)", re.I)


def is_whole(x: float) -> bool:
    return abs(x - round(x)) < 1e-6


def analyse(cues: list, boundaries: list) -> dict:
    n = len(cues)
    dur = max(c["end"] for c in cues)
    lens = [c["end"] - c["start"] for c in cues]
    gaps = [cues[i + 1]["start"] - cues[i]["end"] for i in range(n - 1)]
    whole = sum(1 for c in cues if is_whole(c["start"]) and is_whole(c["end"])) / n
    lump = sum(1 for x in lens if x >= 2.5) / n
    # where do times degrade?  5-minute buckets
    buckets = []
    for b in range(0, int(dur) + 1, 300):
        cs = [c for c in cues if b <= c["start"] < b + 300]
        if len(cs) >= 5:
            buckets.append({"from": b, "whole_ratio": round(sum(1 for c in cs if is_whole(c["start"]) and is_whole(c["end"])) / len(cs), 2),
                            "median_cue": round(statistics.median(c["end"] - c["start"] for c in cs), 2)})
    # repeated lines (a part boundary re-says the previous sentence)
    dups, seen = [], {}
    for c in cues:
        t = normalize(c["text"])
        if len(t) >= 6:
            if t in seen and c["start"] - seen[t] < 60:
                dups.append({"at": round(c["start"], 1), "text": c["text"][:20]})
            seen[t] = c["start"]
    # lines that look like broadcast/watermark tags near the end
    tags = [{"at": round(c["start"], 1), "text": c["text"][:40]} for c in cues[-6:] if TAG.search(c["text"])]
    # cues that sit on a part boundary (cut sentence)
    cut = []
    for b in boundaries:
        near = [c for c in cues if abs(c["start"] - b) < 0.6]
        if near:
            cut.append({"boundary": b, "first_cue_after": near[0]["text"][:20], "dur": round(near[0]["end"] - near[0]["start"], 2)})
    punct = punct_ratio(cues)
    notes = []
    if punct < 0.05:
        notes.append("no sentence punctuation: sentence ends can only come from pauses; judge first/last unit by reading")
    if whole >= 0.5:
        notes.append(f"{whole:.0%} of cues have whole-second times: a cue edge can be ~1 s off the real speech edge; "
                     "use silences to place cuts and CHECK each clip's first frame against its start_text")
    elif max((x["whole_ratio"] for x in buckets), default=0) >= 0.9:
        bad = [x["from"] for x in buckets if x["whole_ratio"] >= 0.9]
        notes.append(f"whole-second times in the part(s) starting at {', '.join(str(b) for b in bad[:4])} s: cuts there are less exact")
    if lump >= 0.15:
        notes.append(f"{lump:.0%} of cues are 2.5 s or longer: coarse cues, expect +-1 s on cut points")
    if dups:
        notes.append(f"{len(dups)} repeated line(s) within 60 s (usually right after a part boundary): ignore the duplicate when picking")
    if tags:
        notes.append("broadcast/watermark-like line(s) near the end are not content: leave them in `skipped`")
    if cut:
        notes.append("a part boundary falls on a cue start: the sentence there may be cut; do not start/end a clip on it")
    coarse = whole >= 0.5 or lump >= 0.3
    grade = "C" if coarse else ("B" if punct < 0.05 else "A")
    return {"cues": n, "duration_sec": round(dur, 1), "punct_ratio": round(punct, 3), "whole_second_ratio": round(whole, 3),
            "long_cue_ratio": round(lump, 3), "median_cue_sec": round(statistics.median(lens), 2),
            "gaps_ge_0_5s": sum(1 for g in gaps if g >= 0.5), "buckets": buckets, "repeated_lines": dups[:8],
            "tag_lines": tags, "boundary_cues": cut, "grade": grade, "notes": notes,
            "grade_meaning": {"A": "punctuated, fine times", "B": "no punctuation but times are fine-grained",
                              "C": "no punctuation AND coarse times: verify every cut by frame"}}


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--srt", required=True)
    p.add_argument("--out")
    p.add_argument("--part-boundaries", nargs="*", type=float, default=[], help="source seconds where transcription parts were split")
    a = p.parse_args()
    cues = read_srt(a.srt)
    if not cues:
        sys.exit("empty SRT")
    r = analyse(cues, a.part_boundaries)
    if a.out:
        write_json(a.out, r)
    print(f"GRADE {r['grade']} ({r['grade_meaning'][r['grade']]}) | cues {r['cues']} | punct {r['punct_ratio']:.0%} | "
          f"whole-second {r['whole_second_ratio']:.0%} | long cues {r['long_cue_ratio']:.0%} | median cue {r['median_cue_sec']}s")
    for n in r["notes"]:
        print("  WARN", n)
    if r["repeated_lines"]:
        print("  repeated:", "; ".join(f"{d['at']}s {d['text']}" for d in r["repeated_lines"][:4]))
    if r["tag_lines"]:
        print("  tag-like:", "; ".join(f"{d['at']}s {d['text']}" for d in r["tag_lines"]))


if __name__ == "__main__":
    main()
