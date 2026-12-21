#!/usr/bin/env python3
"""Split a launch-video script into narration, on-screen text and visual cues (standard library only).

A typical script mixes three kinds of lines:
  [ ... ]            a visual cue / stage direction (a scene starts at every cue line)
  "quoted line"      text that appears on screen (chat messages, UI labels): NOT spoken
  anything else      narration (spoken) - goes to TTS and to the captions
Inline [..] inside a narration line is removed from the narration and kept as a cue of that scene.

usage:
  python3 -I split_script.py SCRIPT.txt --out OUTDIR
writes OUTDIR/narration.txt (one sentence group per line, blank line between scenes: feed it to the Script node),
OUTDIR/scenes.json (id, cue, narration lines, on-screen lines), OUTDIR/summary.md (counts, word total, time estimate).
Words are counted for English; the estimate uses 2.2 words/s (measured: 231 words incl. 0.5 s pauses = 106 s).
"""
import json, os, re, sys

def main():
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    path = sys.argv[1]; out = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else '.'
    os.makedirs(out, exist_ok=True)
    lines = [l.rstrip() for l in open(path, encoding='utf-8').read().splitlines()]
    scenes, cur, title = [], None, None
    def new(cue):
        s = {'id': len(scenes) + 1, 'cue': cue, 'narration': [], 'on_screen': []}; scenes.append(s); return s
    for ln in lines:
        t = ln.strip()
        if not t: continue
        if title is None and not t.startswith('[') and not t.startswith('"') and len(t) < 90 and not t.endswith(('.', '?', '!')):
            title = t; continue
        if t.startswith('[') and t.endswith(']'):
            cur = new(t[1:-1].strip()); continue
        if cur is None: cur = new('')
        # on-screen lines: whole line is quoted (straight or curly quotes), possibly several quoted items
        if re.fullmatch(r'["“].*["”]', t) and t.count('"') + t.count('“') + t.count('”') >= 2 and not t.rstrip('"”').endswith(' ') and '"' not in t[1:-1] and '“' not in t[1:-1]:
            cur['on_screen'].append(t.strip('"“”')); continue
        cues = re.findall(r'\[([^\]]+)\]', t)
        t2 = re.sub(r'\s*\[[^\]]+\]\s*', ' ', t).strip()
        for c in cues: cur['cue'] = (cur['cue'] + ' | ' + c).strip(' |')
        if t2: cur['narration'].append(t2)
    words = sum(len(re.findall(r"[A-Za-z0-9']+", l)) for s in scenes for l in s['narration'])
    chars = sum(len(re.sub(r'\s', '', l)) for s in scenes for l in s['narration'])
    narr = '\n\n'.join('\n'.join(s['narration']) for s in scenes if s['narration']) + '\n'
    open(os.path.join(out, 'narration.txt'), 'w', encoding='utf-8').write(narr)
    json.dump({'title': title, 'scenes': scenes}, open(os.path.join(out, 'scenes.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    secs = words / 2.2
    md = [f'# {title or "script"}', '', f'- scenes: {len(scenes)}', f'- narration lines: {sum(len(s["narration"]) for s in scenes)}',
          f'- narration words: {words} (characters without spaces: {chars})',
          f'- estimated narration time: about {secs:.0f} s (English, 2.2 words/s incl. pauses); Chinese: about {chars / 4.5:.0f} s at 4.5 characters/s',
          f'- on-screen text items: {sum(len(s["on_screen"]) for s in scenes)} (not spoken: make them in the editor)', '',
          '| scene | cue | narration | on screen |', '|---|---|---|---|']
    for s in scenes:
        md.append(f'| {s["id"]} | {s["cue"][:60]} | {len(s["narration"])} | {len(s["on_screen"])} |')
    open(os.path.join(out, 'summary.md'), 'w', encoding='utf-8').write('\n'.join(md) + '\n')
    print('\n'.join(md[:8]))

if __name__ == '__main__': main()
