#!/usr/bin/env python3
"""Split narration into SINGLE-LINE caption cues, and check an SRT for cues that would wrap.

Rule of this pack: a caption is one line. A long sentence is never left to wrap; it is split into
semantic phrases, each short enough for one line.

usage:
  python3 split_captions.py "整句旁白。" [--max 14]                 # print the phrases
  python3 split_captions.py "整句旁白。" --times 3.78 5.59           # also distribute the sentence time over the phrases
  python3 split_captions.py --check captions.srt [--max 14]         # flag cues longer than max or with a line break

Length = Han characters + letters/digits, punctuation and spaces not counted. Default max 14
(the sample video used cues of 2-12 characters; the older F pack allows up to 18 for Chinese).
"""
import re
import sys

STRONG = "，、；：,;:"
SOFT = ["但是", "可是", "因为", "所以", "如果", "然后", "而是", "而且", "并且", "就算", "于是", "也可能", "只要", "不是", "或者", "以及"]
PARTICLES = "的了在和是把被让给地得"
NO_BREAK_BEFORE = "话时候后前中里上下们"      # keeps words such as 的话, 的时候, 以后 together
SOFT += ["那么", "那就", "就会"]


def size(s: str) -> int:
    return len(re.findall(r"[一-鿿A-Za-z0-9]", s))


def _candidates(s: str):
    """Positions where a break is allowed: before a connective, or after a particle."""
    out = set()
    for w in SOFT:
        for m in re.finditer(re.escape(w), s):
            if m.start() > 0:
                out.add(m.start())
    for i, ch in enumerate(s[:-1]):
        if ch in PARTICLES and s[i + 1] not in NO_BREAK_BEFORE:
            out.add(i + 1)
    return sorted(out)


def _fit(p: str, mx: int):
    if size(p) <= mx:
        return [p]
    best, gap = None, None
    for pos in _candidates(p):
        a, b = size(p[:pos]), size(p[pos:])
        if a < 3 or b < 3:
            continue
        g = abs(a - b)
        if gap is None or g < gap:
            best, gap = pos, g
    if best is None:                       # no good break: cut in the middle (last resort, report it)
        best = len(p) // 2
    return _fit(p[:best], mx) + _fit(p[best:], mx)


def split_sentence(text: str, mx: int = 14):
    """text may hold several sentences; returns phrases without trailing ， 。 (？ and ！ stay)."""
    phrases = []
    for sent in re.split(r"(?<=[。？！?!])", text.strip()):
        if not sent.strip():
            continue
        for part in re.split(r"(?<=[，、；：,;:])", sent):
            if part.strip():
                phrases += _fit(part.strip(), mx)
    merged = []                            # glue tiny fragments (< 3 characters) to a neighbour when it still fits
    for ph in phrases:
        if merged and size(ph) < 3 and size(merged[-1]) + size(ph) <= mx:
            merged[-1] += ph
        else:
            merged.append(ph)
    return [re.sub(r"[，。、；：,;:]+$", "", p) for p in merged]


def distribute(start: float, end: float, phrases):
    """Spread [start, end] over the phrases by character count (use measured pauses when you have them)."""
    w = [max(size(p), 1) for p in phrases]
    t, out = start, []
    for p, x in zip(phrases, w):
        d = (end - start) * x / sum(w)
        out.append((round(t, 3), round(t + d, 3), p))
        t += d
    return out


def check_srt(path: str, mx: int):
    bad, n = [], 0
    for block in open(path, encoding="utf-8").read().strip().split("\n\n"):
        lines = block.splitlines()
        if len(lines) < 3:
            continue
        n += 1
        text = "\n".join(lines[2:])
        if "\n" in text or size(text) > mx:
            bad.append((lines[0], lines[1], text.replace("\n", "⏎"), size(text)))
    print(f"{n} cues, {len(bad)} would wrap (max {mx})")
    for b in bad:
        print("  #%s %s  %s  (%d chars)" % b)
    return 1 if bad else 0


if __name__ == "__main__":
    a = sys.argv[1:]
    mx = int(a[a.index("--max") + 1]) if "--max" in a else 14
    if "--check" in a:
        sys.exit(check_srt(a[a.index("--check") + 1], mx))
    text = next((x for x in a if not x.startswith("--") and not re.fullmatch(r"[\d.]+", x)), "")
    ph = split_sentence(text, mx)
    if "--times" in a:
        i = a.index("--times")
        for s, e, p in distribute(float(a[i + 1]), float(a[i + 2]), ph):
            print(f"{s:8.3f} {e:8.3f}  {p}")
    else:
        print("\n".join(ph))
