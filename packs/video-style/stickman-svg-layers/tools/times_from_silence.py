#!/usr/bin/env python3
"""Shot times + one-line captions from MEASURED speech (generic version of measured_times.py).

For the hand-drawn routes (A/B). It expects sentences whose start/end are already measured. To map raw
silences to sentences, use the canonical implementation engine/timing.py (python3 -m engine.timing);
on project 40 both gave identical sentence starts for all 17 sentences (checked 2026-11-27).

Input JSON (see the example in the pack's reusable/data/):
{
  "lead": 0.12,          # a shot starts this much before its sentence
  "hold": 0.5,           # last frame holds after the narration
  "vo_end": 47.595,      # end of the voice-over (VN's last voiced caption end)
  "max_chars": 14,       # one-line caption limit (rule 2)
  "silences": [[3.201, 3.959], ...],                    # analyze_audio silence, -38 dB, >= 0.2 s
  "sentences": [{"shot": "1.1", "text": "...", "start": 0.0, "end": 3.201}, ...]
}
A shot may hold several sentences (same "shot" id). Phrases come from split_captions.split_sentence;
inside a sentence, measured pauses are used as phrase breaks when their count matches, otherwise
the sentence time is shared by character count.
Writes shot_times.json and captions.srt next to the input. Run: python3 times_from_silence.py timing.json
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from split_captions import size, split_sentence  # noqa: E402


def ts(x):
    ms = int(round(max(x, 0) * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def main(path):
    cfg = json.loads(Path(path).read_text(encoding="utf-8"))
    lead, hold, vo_end, mx = cfg.get("lead", 0.12), cfg.get("hold", 0.5), cfg["vo_end"], cfg.get("max_chars", 14)
    sil, sents = cfg["silences"], cfg["sentences"]
    # shots
    starts = {}
    for s in sents:
        starts.setdefault(s["shot"], 0.0 if not starts else round(s["start"] - lead, 3))
    ids = list(starts)
    shots = []
    for i, sid in enumerate(ids):
        e = starts[ids[i + 1]] if i + 1 < len(ids) else round(vo_end + hold, 3)
        shots.append({"id": sid, "start": starts[sid], "dur": round(e - starts[sid], 3)})
    # captions
    cues, warn = [], []
    for s in sents:
        ph = split_sentence(s["text"], mx)
        inner = [g for g in sil if s["start"] + 0.05 < g[0] and g[1] < s["end"] - 0.05]
        if len(ph) > 1 and len(inner) == len(ph) - 1:
            bounds = [s["start"]] + [x for g in inner for x in g] + [s["end"]]
            spans = [(bounds[2 * k], bounds[2 * k + 1]) for k in range(len(ph))]
        else:
            if len(ph) > 1 and inner:
                warn.append(f'{s["shot"]}: {len(inner)} pauses for {len(ph)} phrases, shared by characters')
            w = [max(size(p), 1) for p in ph]
            t, spans = s["start"], []
            for x in w:
                d = (s["end"] - s["start"]) * x / sum(w)
                spans.append((t, t + d)); t += d
        cues += [(a, b, p) for (a, b), p in zip(spans, ph)]
    out = []
    for i, (a, b, t) in enumerate(cues):
        nxt = cues[i + 1][0] if i + 1 < len(cues) else vo_end + 0.1
        b = min(b + 0.18, nxt - 0.02)
        out.append(f"{i + 1}\n{ts(a)} --> {ts(min(b, vo_end + 0.1))}\n{t}\n")
    base = Path(path).resolve().parent
    (base / "shot_times.json").write_text(json.dumps(shots, ensure_ascii=False, indent=1), encoding="utf-8")
    (base / "captions.srt").write_text("\n".join(out), encoding="utf-8")
    for s in shots:
        print(f'{s["id"]:5s} {s["start"]:7.3f}  dur {s["dur"]:.3f}')
    print(len(out), "captions;", "longest", max(size(c[2]) for c in cues), "chars")
    for w in warn:
        print("note:", w)


if __name__ == "__main__":
    main(sys.argv[1])
