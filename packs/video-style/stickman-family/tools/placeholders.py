#!/usr/bin/env python3
"""Placeholder register for a video build (standard library only).

Every text, number, name or icon the agent invented as a stand-in is registered when it is built, and signed off
before publishing. State lives in one JSON file next to the project (placeholders.json).

usage:
  python3 -I placeholders.py FILE add "<where>" "<text or asset>" [--scene N] [--owner "who decides"] [--kind text|number|name|icon|image]
  python3 -I placeholders.py FILE list [--open]
  python3 -I placeholders.py FILE resolve ID "<final value or note>"
  python3 -I placeholders.py FILE check        # exit 1 while anything is still open
  python3 -I placeholders.py FILE md           # markdown table for the handoff note
"""
import json, os, sys, datetime

def load(p): return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {'items': []}
def save(p, d): json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

def main():
    a = sys.argv
    if len(a) < 3: raise SystemExit(__doc__)
    p, cmd = a[1], a[2]; d = load(p); opt = lambda k, dflt='': a[a.index(k) + 1] if k in a else dflt
    if cmd == 'add':
        i = max([x['id'] for x in d['items']] + [0]) + 1
        d['items'].append({'id': i, 'where': a[3], 'value': a[4], 'scene': opt('--scene'), 'owner': opt('--owner', 'user'),
                           'kind': opt('--kind', 'text'), 'status': 'open', 'added': datetime.date.today().isoformat()})
        save(p, d); print(f'#{i} added')
    elif cmd in ('list', 'md'):
        items = [x for x in d['items'] if cmd == 'md' or '--open' not in a or x['status'] == 'open']
        if cmd == 'md':
            print('| # | 场景 | 位置 | 占位内容 | 谁来定 | 状态 |\n|---|---|---|---|---|---|')
            for x in items: print(f"| {x['id']} | {x['scene']} | {x['where']} | {x['value']} | {x['owner']} | {x['status']} |")
        else:
            for x in items: print(f"#{x['id']} [{x['status']}] scene {x['scene']} {x['where']}: {x['value']}  (owner: {x['owner']})")
    elif cmd == 'resolve':
        for x in d['items']:
            if x['id'] == int(a[3]): x['status'] = 'done'; x['final'] = a[4]; save(p, d); print(f'#{x["id"]} resolved'); break
        else: raise SystemExit('no such id')
    elif cmd == 'check':
        o = [x for x in d['items'] if x['status'] == 'open']
        print(f'{len(o)} open of {len(d["items"])}')
        for x in o: print(f"  #{x['id']} scene {x['scene']} {x['where']}: {x['value']}")
        sys.exit(1 if o else 0)
    else: raise SystemExit(__doc__)

if __name__ == '__main__': main()
