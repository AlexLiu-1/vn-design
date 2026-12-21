#!/usr/bin/env python3
"""Check a VN project's audio items for overlapping narration (or any two items of the same kind).

Why: once, a narration item was recorded with its source out-point at the end of the file, so it played over
four later scenes. The picture preview cannot show this; the item list can.

usage:
  python3 -I check_audio_items.py ITEMS.txt [--name-prefix narration]
ITEMS.txt = the text printed by the VN MCP:  get_project view=items include=["audio"]
(each line like:  94211fb4a2 "" 73–84.1 a1 ... name=narration-clyde-full ...)
Exit code 1 and a list when two matching items overlap by more than 0.02 s.
"""
import re, sys

LINE = re.compile(r'^\s*([0-9a-f]{8,})\s+"[^"]*"\s+([0-9.]+)[–-]([0-9.]+)\s+(.*)$')

def parse(text, prefix):
    items = []
    for ln in text.splitlines():
        m = LINE.match(ln)
        if not m: continue
        name = re.search(r'name=("[^"]+"|\S+)', m.group(4))
        name = name.group(1).strip('"') if name else ''
        if prefix and not name.startswith(prefix): continue
        items.append((float(m.group(2)), float(m.group(3)), m.group(1)[:8], name))
    return sorted(items)

def main():
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    prefix = 'narration'
    if '--name-prefix' in sys.argv: prefix = sys.argv[sys.argv.index('--name-prefix') + 1]
    items = parse(open(sys.argv[1], encoding="utf-8").read(), prefix)
    print(f'{len(items)} items match "{prefix}"')
    bad = 0
    for i, (a0, a1, ia, _) in enumerate(items):
        for (b0, b1, ib, _) in items[i + 1:]:
            if b0 < a1 - 0.02:
                bad += 1; print(f'OVERLAP {ia} {a0}-{a1}  vs  {ib} {b0}-{b1}  ({min(a1, b1) - b0:.2f} s)')
    if not bad: print('no overlaps')
    sys.exit(1 if bad else 0)

if __name__ == '__main__': main()
