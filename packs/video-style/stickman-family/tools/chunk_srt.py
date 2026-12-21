#!/usr/bin/env python3
"""Split long caption cues into short single-line cues (standard library only).

Why: a caption that does not fit on one line is cut off at the bottom of the frame, and VN's word highlight
is estimated per cue. Short cues fix both.

usage:
  python3 -I chunk_srt.py IN.srt OUT.srt [--max-chars 36] [--max-words 7] [--lang en|zh] [--min-dur 0.45]
Defaults: en = 36 characters / 7 words per line; zh = 18 characters per line (max-chars 18, no word limit).
Split points: after , ; : . ? ! and dashes first; otherwise the most balanced word (or character) boundary.
If the pieces would be shorter than 0.8 s, lines may grow by up to 12 characters before splitting further.
Time inside a cue is shared by character count, so the pieces stay in step with the speech. Gaps between cues are kept.
"""
import re, sys

TS = re.compile(r'(\d+):(\d+):(\d+)[,.](\d+)')

def t2s(s):
    h, m, sec, ms = TS.match(s.strip()).groups(); return int(h) * 3600 + int(m) * 60 + int(sec) + int(ms.ljust(3, '0')[:3]) / 1000

def s2t(x):
    x = max(x, 0); ms = int(round(x * 1000)); h, r = divmod(ms, 3600000); m, r = divmod(r, 60000); s, ms = divmod(r, 1000)
    return f'{h:02d}:{m:02d}:{s:02d},{ms:03d}'

def parse(text):
    cues = []
    for blk in re.split(r'\n\s*\n', text.strip()):
        lines = [l for l in blk.splitlines() if l.strip()]
        if len(lines) < 2: continue
        i = 1 if re.fullmatch(r'\d+', lines[0].strip()) else 0
        a, b = lines[i].split('-->')
        cues.append((t2s(a), t2s(b), ' '.join(l.strip() for l in lines[i + 1:])))
    return cues

def too_long(txt, maxc, maxw, zh):
    return len(txt) > maxc or (not zh and len(txt.split()) > maxw)

def best_split(txt, zh):
    """index to split txt into two pieces; prefer punctuation near the middle, else a balanced boundary."""
    n = len(txt); mid = n / 2
    punct = [m.end() for m in re.finditer(r'[,;:.?!，；：。？！、—–]\s*', txt) if 0.25 * n <= m.end() <= 0.75 * n]
    if punct: return min(punct, key=lambda i: abs(i - mid))
    if zh: return n // 2
    spaces = [m.start() + 1 for m in re.finditer(r'\s', txt.strip())]
    return min(spaces, key=lambda i: abs(i - mid)) if spaces else n // 2

def split(txt, maxc, maxw, zh):
    txt = txt.strip()
    if not too_long(txt, maxc, maxw, zh): return [txt]
    i = best_split(txt, zh)
    a, b = txt[:i].strip(), txt[i:].strip()
    if not a or not b: return [txt]
    return split(a, maxc, maxw, zh) + split(b, maxc, maxw, zh)

def main():
    if len(sys.argv) < 3: raise SystemExit(__doc__)
    a = sys.argv; opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    zh = opt('--lang', 'en') == 'zh'
    maxc = int(opt('--max-chars', 18 if zh else 36)); maxw = int(opt('--max-words', 7)); mind = float(opt('--min-dur', 0.45))
    out, n = [], 0
    for s, e, txt in parse(open(a[1], encoding="utf-8").read()):
        for extra in (0, 6, 12):   # pieces shorter than ~0.8 s read badly: allow slightly longer lines before splitting more
            parts = split(txt, maxc + extra, maxw + (0 if zh else extra // 4), zh)
            if len(parts) == 1 or (e - s) / len(parts) >= 0.8: break
        w = [max(len(p), 1) for p in parts]; tot = sum(w); t = s
        for p, wi in zip(parts, w):
            d = (e - s) * wi / tot
            n += 1; out.append(f'{n}\n{s2t(t)} --> {s2t(t + max(d, 0) )}\n{p}\n'); t += d
    open(a[2], 'w', encoding='utf-8').write('\n'.join(out))
    print(f'{n} cues written to {a[2]}')

if __name__ == '__main__': main()
