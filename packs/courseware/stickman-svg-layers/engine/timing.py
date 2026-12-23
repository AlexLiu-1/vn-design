"""Sentence and pause times for the narration.

measured: map analyze_audio silences (threshold -38 dB, min 0.2 s on an audio-only export) to sentence
boundaries and comma pauses. estimated: split the narration span by character weight (up to ~1 s off;
placeholder only).

CLI:
  python3 -m engine.timing STORYBOARD.json --silences SILENCES.json --vo-end 51.775 -o timing.json
  python3 -m engine.timing STORYBOARD.json --estimate --vo-end 55 -o timing.json
SILENCES.json: the analyze_audio `silence` list ([{"startSec":..,"endSec":..}] or [[start, end], ...]).
"""
from __future__ import annotations

import argparse
import json
import re
import sys

COMMA = "，、；：,;:"
END = "。？！?!"


def han(s: str) -> int:
    return len(re.findall(r"[一-鿿A-Za-z0-9]", s))


def _weight(s: str) -> float:
    return han(s) + sum(1 for c in s if c in COMMA) + 2 * sum(1 for c in s if c in END)


def _comma_fracs(s: str) -> list[float]:
    """Relative position (0..1) of each comma inside a sentence, by character weight."""
    out, acc, total = [], 0.0, max(_weight(s), 1)
    for ch in s:
        acc += _weight(ch)
        if ch in COMMA:
            out.append(acc / total)
    return out


def estimate(sentences: list[str], vo_end: float) -> dict:
    total = sum(_weight(s) for s in sentences)
    t, out = 0.0, []
    for s in sentences:
        d = vo_end * _weight(s) / total
        out.append({"text": s, "start": round(t, 3), "end": round(t + d * 0.92, 3), "pauses": []})
        t += d
    return {"method": "estimated", "vo_end": vo_end, "sentences": out, "unmatched": []}


def _norm(silences) -> list[tuple[float, float]]:
    out = []
    for s in silences:
        a, b = (s["startSec"], s["endSec"]) if isinstance(s, dict) else (s[0], s[1])
        out.append((float(a), float(b)))
    return sorted(out)


def from_silences(sentences: list[str], silences, vo_end: float, window: float = 2.0) -> dict:
    """Assign silences to the n-1 sentence boundaries (in order, nearest to the estimate, longer gaps
    preferred), then to comma pauses inside each sentence."""
    sil = [s for s in _norm(silences) if s[0] > 0.05 and s[1] < vo_end - 0.05]
    used: set[int] = set()
    bounds, last = [], 0.0
    w = [_weight(s) for s in sentences]
    for i in range(len(sentences) - 1):
        # re-anchor after every assigned boundary, so speed differences do not pile up
        e = last + (vo_end - last) * w[i] / sum(w[i:])
        best, cost = None, None
        for j, (a, b) in enumerate(sil):
            if j in used or a <= last or abs((a + b) / 2 - e) > window:
                continue
            c = abs((a + b) / 2 - e) - 0.6 * min(b - a, 1.0)
            if cost is None or c < cost:
                best, cost = j, c
        if best is None:
            bounds.append((e, e))
        else:
            used.add(best)
            bounds.append(sil[best])
            last = sil[best][1]
    out, unmatched = [], []
    for i, s in enumerate(sentences):
        start = 0.0 if i == 0 else bounds[i - 1][1]
        end = vo_end if i == len(sentences) - 1 else bounds[i][0]
        if i < len(sentences) - 1 and bounds[i][0] == bounds[i][1]:
            unmatched.append(f"sentence boundary after #{i + 1} (estimated)")
        inside = [k for k, (a, b) in enumerate(sil) if k not in used and a > start + 0.05 and b < end - 0.05]
        pauses = []
        for f in _comma_fracs(s):
            e = start + (end - start) * f
            cand = [k for k in inside if k not in used]
            if not cand:
                unmatched.append(f"comma in #{i + 1} (estimated)")
                continue
            k = min(cand, key=lambda k: abs((sil[k][0] + sil[k][1]) / 2 - e))
            if abs((sil[k][0] + sil[k][1]) / 2 - e) > 1.2:
                unmatched.append(f"comma in #{i + 1} (estimated)")
                continue
            used.add(k)
            pauses.append([round(sil[k][0], 3), round(sil[k][1], 3)])
        out.append({"text": s, "start": round(start, 3), "end": round(end, 3), "pauses": sorted(pauses)})
    return {"method": "measured", "vo_end": vo_end, "sentences": out, "unmatched": unmatched}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("storyboard")
    ap.add_argument("--silences")
    ap.add_argument("--estimate", action="store_true")
    ap.add_argument("--vo-end", type=float, required=True)
    ap.add_argument("-o", "--out", required=True)
    a = ap.parse_args(argv)
    sb = json.load(open(a.storyboard, encoding="utf-8"))
    sents = sb["narration"]
    if a.estimate:
        t = estimate(sents, a.vo_end)
    else:
        t = from_silences(sents, json.load(open(a.silences, encoding="utf-8")), a.vo_end)
    json.dump(t, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{t['method']}: {len(sents)} sentences, unmatched: {t['unmatched'] or 'none'}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
