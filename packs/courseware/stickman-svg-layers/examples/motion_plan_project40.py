# Example (project 40): keyframes for TIGHT-canvas layers. x/y are absolute centres = frame centre + offset.
# Frames, ids and shot times are from that video; adapt them. Writes motion_kf.json in the current folder.
import json
SH = {"1.1":(0,3.839),"1.2":(3.839,1.923),"1.3":(5.762,2.409),"1.4":(8.171,3.105),"2.1":(11.276,3.549),"2.2":(14.825,4.243),
      "2.3":(19.068,2.162),"2.4":(21.23,1.976),"2.5":(23.206,2.669),"3.1":(25.875,3.436),"3.2":(29.311,3.08),"3.3":(32.391,2.685),
      "3.4":(35.076,2.352),"3.5":(37.428,2.623),"4.1":(40.051,4.288),"4.2":(44.339,3.756)}
FR = {  # id: (x, y, w, h) of the overlay frame (fractions)
 "72faeb09":(0.2875,0.103704,0.05,0.152778),"42a87a70":(0.683854,0.215741,0.048958,0.053704),
 "0a98fc2f":(0.229687,0.510185,0.133333,0.292593),"a81f06df":(0.197396,0.480556,0.126042,0.14537),"d600a8ad":(0.367708,0.175926,0.577083,0.625926),
 "971dc6a4":(0.610938,0.191667,0.080208,0.172222),"0a913b8c":(0.580208,0.142593,0.141667,0.142593),
 "d07d09c9":(0.342708,0.134259,0.314583,0.668519),"743f9913":(0.342187,0.64537,0.315625,0.158333),"ee30b4bd":(0.360938,0.359259,0.278125,0.3),
 "d2a1e2df":(0.431771,0.456481,0.084375,0.068519),"fdee371b":(0.564063,0.202778,0.101042,0.201852),
 "fd0f1f92":(0.391667,0.705556,0.102083,0.098148),"34af92ee":(0.281771,0.223148,0.086458,0.57963),
 "f9fdaa6e":(0.510417,0.180556,0.075521,0.101852),"40097969":(0.499479,0.112963,0.118229,0.096296),
 "04ec4526":(0.59375,0.203704,0.114583,0.203704),"bce2be29":(0.59375,0.203704,0.114583,0.203704),
 "209e439c":(0.360938,0.10463,0.184375,0.207407),"abcd927d":(0.303125,0.287963,0.060937,0.112963),
 "34ccfb8b":(0.631771,0.317593,0.298958,0.485185),"14f9312d":(0.408333,0.151852,0.06875,0.122222),
 "6cc9253f":(0.308854,0.223148,0.121875,0.57963),"2f8797a3":(0.257292,0.401852,0.053125,0.251852),
 "ae35eb13":(0.391667,0.705556,0.102083,0.098148),"91833722":(0.485417,0.622222,0.102083,0.181481),"0466d5e8":(0.579167,0.538889,0.102083,0.264815),
 "a36a8722":(0.672917,0.455556,0.102083,0.348148),"1d51bcd0":(0.766667,0.372222,0.102083,0.431481),
 "d4036dba":(0.413021,0.178704,0.330208,0.309259),"89731e67":(0.553646,0.280556,0.101042,0.031481)}
C = {k:(v[0]+v[2]/2, v[1]+v[3]/2) for k,v in FR.items()}
BASE = 860/1080
out = {}
def kf(item, shot, t, **kw):
    out.setdefault(item, []).append(dict(atSec=round(SH[shot][0]+t,3), **kw))
def pos(item, dx=0, dy=0):
    cx, cy = C[item]; return {"x": round(cx+dx,4), "y": round(cy+dy,4)}
def drop(item, shot, t0, dur=0.35, dy=0.05):
    kf(item, shot, 0, opacity=0, **pos(item,0,-dy)); 
    if t0>0.06: kf(item, shot, t0, opacity=0, **pos(item,0,-dy))
    kf(item, shot, t0+dur, opacity=1, easing="back-out", **pos(item))
def fade(item, shot, t0, dur=0.3):
    kf(item, shot, 0, opacity=0)
    if t0>0.06: kf(item, shot, t0, opacity=0)
    kf(item, shot, t0+dur, opacity=1)
def pulse(item, shot, t0, t1, step, lo=0.3):
    t, hi = t0, False
    while t <= t1:
        kf(item, shot, round(t,3), opacity=(1 if hi else lo), easing="ease"); hi = not hi; t += step
def jitter(item, shot, t0, t1, step, amp, axis="x"):
    cx, cy = C[item]; t, s = t0, 1
    while t <= t1:
        d = amp*s
        kf(item, shot, round(t,3), **({"x": round(cx+d,4)} if axis=="x" else {"y": round(cy+d,4)})); s=-s; t += step
    kf(item, shot, round(t1+step,3), **({"x": round(cx,4)} if axis=="x" else {"y": round(cy,4)}))
def grow(item, shot, t0, t1, s0, s1, base_off):
    cx, cy = C[item]
    kf(item, shot, 0, scale=s0, x=round(cx,4), y=round(BASE-base_off*s0,4))
    kf(item, shot, t0, scale=s0, x=round(cx,4), y=round(BASE-base_off*s0,4))
    kf(item, shot, t1, scale=s1, easing="ease-out", x=round(cx,4), y=round(BASE-base_off*s1,4))
# 1.1
drop("72faeb09","1.1",0.35)
for i,(t,r) in enumerate([(0.9,-6),(1.3,6),(1.7,-6),(2.1,6),(2.5,0)]): kf("42a87a70","1.1",t,rotation=r,easing="ease")
# 1.3
jitter("0a98fc2f","1.3",0.3,2.1,0.12,0.004)
pulse("a81f06df","1.3",0.2,2.2,0.25); pulse("d600a8ad","1.3",0.2,2.2,0.5,lo=0.35)
# 1.4
jitter("971dc6a4","1.4",0.5,1.7,0.1,0,"x")  # placeholder replaced below
out.pop("971dc6a4")
for t,r in [(0.5,-10),(0.62,10),(0.74,-10),(0.86,10),(0.98,-8),(1.1,8),(1.22,-5),(1.34,5),(1.46,0)]: kf("971dc6a4","1.4",t,rotation=r)
pulse("0a913b8c","1.4",0.6,2.6,0.35,lo=0.25)
# 2.1
grow("d07d09c9","2.1",0.2,2.9,0.55,1.0,BASE-(FR["d07d09c9"][1]+FR["d07d09c9"][3]/2))
# 2.2
fade("ee30b4bd","2.2",0.7,0.5); fade("743f9913","2.2",2.2,0.5)
# 2.3
drop("d2a1e2df","2.3",0.2,0.4,0.07); drop("fdee371b","2.3",0.3,0.4,0.05)
# 2.4
fade("fd0f1f92","2.4",0.15,0.4)
cx,cy=C["34af92ee"]; kf("34af92ee","2.4",0,x=round(cx,4)); kf("34af92ee","2.4",0.2,x=round(cx,4)); kf("34af92ee","2.4",1.6,x=round(cx+0.03,4),easing="ease")
# 2.5
drop("f9fdaa6e","2.5",0.5,0.35,0.04); fade("40097969","2.5",0.9,0.3); pulse("40097969","2.5",1.3,2.4,0.4,lo=0.4)
# 3.1 clock hands
kf("04ec4526","3.1",0,rotation=0); kf("04ec4526","3.1",3.4,rotation=360,easing="linear")
kf("bce2be29","3.1",0,rotation=0); kf("bce2be29","3.1",3.4,rotation=30,easing="linear")
# 3.2
cx,cy=C["209e439c"]
kf("209e439c","3.2",0,opacity=0,scale=0.6); kf("209e439c","3.2",0.2,opacity=0,scale=0.6); kf("209e439c","3.2",0.6,opacity=1,scale=1,easing="back-out")
fade("abcd927d","3.2",0.4,0.3); pulse("abcd927d","3.2",1.0,2.8,0.4,lo=0.35)
# 3.3
grow("34ccfb8b","3.3",0.1,2.4,0.5,1.0,BASE-(FR["34ccfb8b"][1]+FR["34ccfb8b"][3]/2))
# 3.4
drop("14f9312d","3.4",0.2,0.3,0.05)
# 3.5
cx,cy=C["6cc9253f"]; kf("6cc9253f","3.5",0,x=round(cx,4)); kf("6cc9253f","3.5",0.3,x=round(cx,4)); kf("6cc9253f","3.5",2.3,x=round(cx+0.04,4),easing="ease")
fade("2f8797a3","3.5",0.5,0.3); pulse("2f8797a3","3.5",1.0,2.5,0.4,lo=0.4)
# 4.1 steps light up one by one
for item,t in zip(["ae35eb13","91833722","0466d5e8","a36a8722","1d51bcd0"],[0.3,0.95,1.6,2.25,2.9]): fade(item,"4.1",t,0.3)
# 4.2
for item in ("d4036dba","89731e67"):
    cx,cy=C[item]
    kf(item,"4.2",0,opacity=0,x=round(cx,4),y=round(cy+0.06,4)); kf(item,"4.2",0.3,opacity=0,x=round(cx,4),y=round(cy+0.06,4)); kf(item,"4.2",0.7,opacity=1,easing="back-out",x=round(cx,4),y=round(cy,4))
    for t,d in [(1.4,-0.006),(2.2,0.006),(3.0,-0.006),(3.6,0.0)]: kf(item,"4.2",t,y=round(cy+d,4),easing="ease")
pulse_dots = [(1.0,0.3),(1.7,1),(2.5,0.3),(3.3,1)]
# dots opacity pulses: reuse separate pass merged into same item (new times)
for t,o in pulse_dots: kf("89731e67","4.2",t,opacity=o)
# texts
TXT = {"AAA5B17E":("1.2",0.15,0.4,0.30),"4D1DE0DC":("1.4",0.6,0.9,0.271),"E20E25BB":("2.3",0.5,0.8,0.315),"182ACBDF":("3.2",0.5,0.8,0.2)}
# sort and dedupe keyframes (a later duplicate time overrides)
res = {}
for item, ks in out.items():
    d = {}
    for k in sorted(ks, key=lambda k: k["atSec"]):
        d.setdefault(k["atSec"], {}).update(k)
    res[item] = [d[t] for t in sorted(d)]
# enforce >= 0.05 spacing
for item, ks in res.items():
    for a,b in zip(ks, ks[1:]):
        assert b["atSec"]-a["atSec"] >= 0.05-1e-9, (item, a["atSec"], b["atSec"])
json.dump(res, open("motion_kf.json", "w", encoding="utf-8"), ensure_ascii=False)
print(len(res), "items;", sum(len(v) for v in res.values()), "keyframes")
