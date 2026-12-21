#!/usr/bin/env python3
"""Estimate per-shot start/duration from VN's 4 voiced chunks, splitting each chunk by character weight.
weight = Han characters + 1 per comma + 2 per sentence end (pauses). Estimates, +/-0.3 s.
Run: python3 shot_times.py  -> prints a table and writes shot_times.json
"""
import json, re
from pathlib import Path

CHUNKS = [(0.0, 13.558), (13.558, 26.724), (26.723, 38.374), (38.374, 51.775)]
# shots in narration order, each = text of its sentences; chunk index = which VN chunk it sits in
SHOTS = [
 ("1.1", 0, "为什么你坐了一小时，却什么都没做完？"), ("1.2", 0, "你以为，是意志力不够。"),
 ("1.3", 0, "其实，是你的大脑被切来切去。"), ("1.4", 0, "每看一眼手机，上一件事就还黏在脑子里。"),
 ("1.5", 1, "这叫注意力残留。"), ("2.1", 1, "手机就算扣在桌上，也可能在分走你的脑力。"),
 ("2.2", 1, "因为大脑要分一部分力气，忍住不去看。"), ("2.3", 1, "所以第一步，不是忍，是移走。"),
 ("2.4", 2, "把手机放到另一个房间。"), ("2.5", 2, "桌上只留一件事要用的东西。"),
 ("3.1", 2, "然后设个计时器，只专注二十五分钟。"), ("3.2", 2, "时间到就休息，别硬撑。"),
 ("3.3", 3, "说到底，专注不是你有多坚强。"), ("3.4", 3, "而是你的环境，有多干净。"),
 ("4.1", 3, "别再训练意志力了，先整理你的桌子。"), ("4.2", 3, "你桌上最让你分心的是什么？评论区告诉我。"),
]
OLD = {"1.1":(0,4),"1.2":(4,3),"1.3":(7,3),"1.4":(10,4),"1.5":(14,3),"2.1":(17,5),"2.2":(22,5),"2.3":(27,3),
       "2.4":(30,3),"2.5":(33,3),"3.1":(36,5),"3.2":(41,3),"3.3":(44,3),"3.4":(47,3),"4.1":(50,4),"4.2":(54,6)}
HOLD = 0.5

def weight(t):
    return len(re.findall(r"[一-鿿]", t)) + t.count("，") + 2 * len(re.findall(r"[。？！]", t))

out, cursor = [], 0.0
for ci, (c0, c1) in enumerate(CHUNKS):
    members = [s for s in SHOTS if s[1] == ci]
    total = sum(weight(s[2]) for s in members)
    t = c0
    for sid, _, text in members:
        d = (c1 - c0) * weight(text) / total
        out.append({"id": sid, "start": round(t, 3), "dur": round(d, 3), "old_start": OLD[sid][0], "old_dur": OLD[sid][1]})
        t += d
out[-1]["dur"] = round(out[-1]["dur"] + HOLD, 3)       # hold the last frame, no fade-out
Path(__file__).with_name("shot_times.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print(f'{"shot":5s}{"start":>8s}{"dur":>7s}{"end":>8s}   (old start/dur)')
for s in out:
    print(f'{s["id"]:5s}{s["start"]:8.2f}{s["dur"]:7.2f}{s["start"]+s["dur"]:8.2f}   ({s["old_start"]}/{s["old_dur"]})')
print("project end:", round(out[-1]["start"] + out[-1]["dur"], 3))
