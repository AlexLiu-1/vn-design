#!/usr/bin/env python3
"""Phrase-level single-line captions from shot_times.json (estimated times, +/-0.3 s).
Run: python3 make_srt.py [times.json] -> ../captions.srt"""
import json, re, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
T = {s["id"]: s for s in json.loads((HERE / (sys.argv[1] if len(sys.argv) > 1 else "shot_times.json")).read_text(encoding="utf-8"))}
VO_END = 51.775
PHRASES = {  # shot -> phrases (trailing ，。 are dropped on screen; ？ stays)
 "1.1": ["为什么你坐了一小时，", "却什么都没做完？"], "1.2": ["你以为，", "是意志力不够。"], "1.3": ["其实，", "是你的大脑被切来切去。"],
 "1.4": ["每看一眼手机，", "上一件事就还黏在脑子里。"], "1.5": ["这叫注意力残留。"],
 "2.1": ["手机就算扣在桌上，", "也可能在分走你的脑力。"], "2.2": ["因为大脑要分一部分力气，", "忍住不去看。"],
 "2.3": ["所以第一步，", "不是忍，是移走。"], "2.4": ["把手机放到另一个房间。"], "2.5": ["桌上只留一件事要用的东西。"],
 "3.1": ["然后设个计时器，", "只专注二十五分钟。"], "3.2": ["时间到就休息，", "别硬撑。"], "3.3": ["说到底，", "专注不是你有多坚强。"],
 "3.4": ["而是你的环境，", "有多干净。"], "4.1": ["别再训练意志力了，", "先整理你的桌子。"], "4.2": ["你桌上最让你分心的是什么？", "评论区告诉我。"],
}
def w(t): return len(re.findall(r"[一-鿿]", t)) + 1
def ts(x):
    x = max(0, x); h, r = divmod(x, 3600); m, s = divmod(r, 60)
    return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s - int(s)) * 1000)):03d}".replace(",1000", ",999")
lines, n = [], 0
for sid, ph in PHRASES.items():
    s = T[sid]; end = s["start"] + s["dur"] - (0.5 if sid == "4.2" else 0)
    tot = sum(w(p) for p in ph); t = s["start"]
    for i, p in enumerate(ph):
        d = (end - s["start"]) * w(p) / tot
        e = end if i == len(ph) - 1 else t + d
        n += 1
        lines.append(f"{n}\n{ts(t)} --> {ts(min(e, VO_END if sid == '4.2' else e))}\n{re.sub(r'[，。]+$', '', p)}\n")
        t += d
out = HERE.parent / "captions.srt"
out.write_text("\n".join(lines), encoding="utf-8")
print(out, n, "captions"); print("".join(lines[:9]))
