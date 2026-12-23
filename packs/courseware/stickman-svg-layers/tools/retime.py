#!/usr/bin/env python3
"""Rescale every element's keyframes from the placeholder shot times to the narration-based times in
shot_times.json. Offsets inside a shot are scaled by new_dur/old_dur. Prints VN payloads as JSON."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
L = str(HERE.parent / "layers") + "/"
T = {s["id"]: s for s in json.loads((HERE / "shot_times.json").read_text(encoding="utf-8"))}
FULL = {"x": 0, "y": 0, "width": 1, "height": 1}
CLOCK = {"x": 0.666667, "y": 0.148148, "width": 0.104167, "height": 0.185185}
TIMER = {"x": 0.65625, "y": 0.166667, "width": 0.125, "height": 0.222222}
BO, EA, CO = "back-out", "ease", "cubic-out"

def k(t, **kw): return dict(atSec=t, **kw)
def osc(t0, step, n, base, amp, key="x"):
    return [k(round(t0 + i * step, 3), **{key: base + (amp if i % 2 else -amp) if i else base}) for i in range(n)]

# (shot, layer file, frame, keyframes with OLD absolute times)
E = [
 ("1.1","s1_1_desk_clock_minute",CLOCK,[k(0,rotation=0),k(3.95,rotation=360,easing="linear")]),
 ("1.1","s1_1_desk_clock_hour",CLOCK,[k(0,rotation=0),k(3.95,rotation=30,easing="linear")]),
 ("1.2","s1_2_battery_battery",FULL,[k(4,opacity=0,y=.45),k(4.35,opacity=1,y=.5,easing=BO)]),
 ("1.2","s1_2_battery_cell",FULL,[k(4,opacity=0),k(4.4,opacity=1),k(5,opacity=.15,easing=EA),k(5.3,opacity=1,easing=EA),k(5.8,opacity=.15,easing=EA),k(6.1,opacity=1,easing=EA)]),
 ("1.3","s1_3_pulled_pull_phone",FULL,[k(7,opacity=0,x=.512,y=.54),k(7.3,opacity=0,x=.512,y=.54),k(7.6,opacity=1,x=.5,y=.5,easing=BO)]),
 ("1.3","s1_3_pulled_pull_chat",FULL,[k(7,opacity=0,x=.488,y=.54),k(7.7,opacity=0,x=.488,y=.54),k(8,opacity=1,x=.5,y=.5,easing=BO)]),
 ("1.3","s1_3_pulled_pull_bell",FULL,[k(7,opacity=0,x=.46,y=.5),k(8.1,opacity=0,x=.46,y=.5),k(8.4,opacity=1,x=.5,y=.5,easing=BO)]),
 ("1.3","s1_3_pulled_pull_window",FULL,[k(7,opacity=0,x=.54,y=.51),k(8.5,opacity=0,x=.54,y=.51),k(8.8,opacity=1,x=.5,y=.5,easing=BO)]),
 ("1.4","s1_4_phone_note_phone",FULL,[k(10,opacity=0,x=.5),k(10.2,opacity=1,x=.5),k(10.35,x=.505),k(10.45,x=.495),k(10.55,x=.505),k(10.65,x=.495),k(10.8,x=.5)]),
 ("1.4","s1_4_phone_note_gaze",FULL,[k(10,opacity=0),k(10.9,opacity=0),k(11.15,opacity=1)]),
 ("1.4","s1_4_phone_note_note",FULL,[k(10,opacity=0,y=.36),k(11.7,opacity=0,y=.36),k(11.8,opacity=1,y=.36),k(12.15,opacity=1,y=.5,easing=BO)]),
 ("1.5","s1_5_note_closeup_note",FULL,[k(14,opacity=0,scale=.5),k(14.35,opacity=1,scale=1,easing=BO)]),
 ("1.5","s1_5_note_closeup_tape",FULL,[k(14,opacity=0,y=.4),k(14.45,opacity=0,y=.4),k(14.55,opacity=1,y=.4),k(14.8,opacity=1,y=.5,easing=BO)]),
 ("2.1","s2_1_phone_drain_phone",FULL,[k(17,opacity=0,y=.45),k(17.4,opacity=1,y=.5,easing=BO)]),
 ("2.1","s2_1_phone_drain_drain",FULL,[k(17,opacity=0),k(18.2,opacity=0),k(18.5,opacity=1),k(19.2,opacity=.35,easing=EA),k(19.9,opacity=1,easing=EA),k(20.6,opacity=.35,easing=EA),k(21.3,opacity=1,easing=EA)]),
 ("2.2","s2_2_hold_back_gaze",FULL,[k(22,opacity=0,x=.5),k(22.3,opacity=1),k(22.6,x=.504),k(22.75,x=.496),k(22.9,x=.504),k(23.05,x=.5),k(23.8,opacity=.3),k(24.3,opacity=1),k(24.8,opacity=.3),k(25.3,opacity=1),k(25.8,opacity=.3),k(26.3,opacity=1)]),
 ("2.3","s2_3_carry_phone_walker",FULL,[k(27.2+.3*i,x=round(.5+.177*i/8,4),y=(.494 if i%2 else .5)) for i in range(9)]),
 ("2.4","s2_4_door_shut_phone",FULL,[k(30,opacity=0,y=.45),k(30.4,opacity=1,y=.5,easing=BO)]),
 ("2.4","s2_4_door_shut_door",FULL,[k(30,opacity=0,x=.62),k(31.6,opacity=0,x=.62),k(31.8,opacity=1,x=.62),k(32.4,x=.5,easing=CO)]),
 ("2.5","s2_5_clean_desk_pen",FULL,osc(33.3,.15,13,.5,.004)),
 ("2.5","s2_5_clean_desk_rays",FULL,[k(33,opacity=0),k(33.8,opacity=0),k(34.1,opacity=1),k(34.6,opacity=.4,easing=EA),k(35.1,opacity=1,easing=EA),k(35.6,opacity=.4,easing=EA)]),
 ("3.1","s3_1_timer_writing_pen",FULL,osc(36.3,.25,17,.5,.004)),
 ("3.1","s3_1_timer_hand",TIMER,[k(36,rotation=0),k(40.95,rotation=300,easing="linear")]),
 ("3.2","s3_2_break_ring_rays",FULL,[k(41,opacity=0,x=.5),k(41.1,opacity=1),k(41.3,x=.504),k(41.4,x=.496),k(41.5,x=.504),k(41.6,x=.496),k(41.7,x=.504),k(41.8,x=.5),k(42.8,opacity=.2,easing=EA)]),
 ("3.3","s3_3_barbell_lifter",FULL,[k(44,x=.5)]+osc(44.2,.15,16,.5,.003)[:-1]+[k(46.45,x=.5)]),
 ("3.3","s3_3_barbell_sweat",FULL,[k(44,opacity=0,y=.46),k(44.4,opacity=0,y=.46),k(44.6,opacity=1),k(45.1,opacity=0,y=.54,easing="ease-in"),k(45.3,opacity=0,y=.46),k(45.5,opacity=1),k(46,opacity=0,y=.54,easing="ease-in")]),
 ("3.3","s3_3_barbell_cross",FULL,[k(44,opacity=0,y=.42),k(45.6,opacity=0,y=.42),k(45.7,opacity=1,y=.42),k(46,y=.5,easing=BO)]),
 ("3.4","s3_4_clean_calm_desk_glow",FULL,[k(47,opacity=0),k(47.3,opacity=0),k(47.8,opacity=1)]),
 ("3.4","s3_4_clean_calm_check",FULL,[k(47,opacity=0,y=.45),k(48,opacity=0,y=.45),k(48.1,opacity=1,y=.45),k(48.4,y=.5,easing=BO)]),
 ("3.4","s3_4_clean_calm_rays",FULL,[k(47,opacity=0),k(48.4,opacity=0),k(48.7,opacity=1),k(49.1,opacity=.4,easing=EA),k(49.5,opacity=1,easing=EA)]),
 ("4.1","s4_1_wipe_desk_barbell",FULL,[k(50,x=.5),k(50.3,x=.5),k(51,x=.42,easing=CO)]),
 ("4.1","s4_1_wipe_desk_cloth",FULL,[k(51.2,x=.5),k(51.45,x=.512),k(51.7,x=.488),k(51.95,x=.512),k(52.2,x=.488),k(52.45,x=.512),k(52.7,x=.488),k(52.95,x=.5)]),
 ("4.1","s4_1_wipe_desk_desk_clean",FULL,[k(50,opacity=0),k(51.2,opacity=0),k(53,opacity=1)]),
 ("4.2","s4_2_hand_over_bubble",FULL,[k(54.3,opacity=0,y=.56),k(54.8,opacity=1,y=.5,easing=BO),k(55.8,y=.494,easing=EA),k(56.8,y=.506,easing=EA),k(57.8,y=.494,easing=EA),k(58.8,y=.506,easing=EA),k(59.5,y=.5,easing=EA)]),
 ("4.2","s4_2_hand_over_dots",FULL,[k(54.3,opacity=0,y=.56),k(54.8,opacity=0,y=.5),k(55.1,opacity=1),k(55.8,y=.494),k(56.3,opacity=.3),k(56.8,opacity=1,y=.506),k(57.3,opacity=.3),k(57.8,opacity=1,y=.494),k(58.8,y=.506),k(59.5,opacity=1,y=.5)]),
]
overlays, kfs = [], []
for shot, f, frame, ks in E:
    s = T[shot]; sc = s["dur"] / s["old_dur"]
    overlays.append({"atSec": s["start"], "durationSec": s["dur"], "path": L + f + ".svg", "fit": "fit", "frame": frame})
    new = []
    for q in ks:
        q = dict(q); q["atSec"] = round(min(s["start"] + (q["atSec"] - s["old_start"]) * sc, s["start"] + s["dur"] - 0.02), 3)
        new.append(q)
    kfs.append(new)
clips = [{"path": L + n, "durationSec": T[i]["dur"]} for i, n in [
 ("1.1","s1_1_desk_base.svg"),("1.2","s1_2_battery_base.svg"),("1.3","s1_3_pulled_base.svg"),("1.4","s1_4_phone_note_base.svg"),("1.5","s1_5_note_closeup_base.svg"),
 ("2.1","s2_1_phone_drain_base.svg"),("2.2","s2_2_hold_back_base.svg"),("2.3","s2_3_carry_phone_base.svg"),("2.4","s2_4_door_shut_base.svg"),("2.5","s2_5_clean_desk_base.svg"),
 ("3.1","s3_1_timer_writing_base.svg"),("3.2","s3_2_break_base.svg"),("3.3","s3_3_barbell_base.svg"),("3.4","s3_4_clean_calm_base.svg"),
 ("4.1","s4_1_wipe_desk_base.svg"),("4.2","s4_2_hand_over_base.svg")]]
(HERE / "retime_payload.json").write_text(json.dumps({"clips": clips, "overlays": overlays, "keyframes": kfs}, ensure_ascii=False), encoding="utf-8")
print(len(clips), "clips,", len(overlays), "overlays; max keyframes per overlay:", max(len(x) for x in kfs))
# sanity: spacing >= 0.05 and inside the overlay
bad = []
for i, (o, ks) in enumerate(zip(overlays, kfs)):
    ts = [q["atSec"] for q in ks]
    if any(b - a < 0.05 for a, b in zip(ts, ts[1:])) or ts[0] < o["atSec"] - 1e-6 or ts[-1] > o["atSec"] + o["durationSec"]:
        bad.append((i, E[i][1], ts))
print("problems:", bad)
