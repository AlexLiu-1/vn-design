# DV-12 9:16: leaderboard cards with swap animation (portrait re-layout of planner_new.dv12)
import json,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
import planner_ext as pe
from planner_ext import C,END
def dv12_9(topic,data):
    c=C("9x16");a,b=data["items"];dy=360;kfs=[];X,CW,CH=36,468,300;YU,YL=190,550;R=X+CW-30
    ta,tb=topic["titleA"]+" ",topic["titleB"];em=52;gap=14;tw=c.w(ta+tb,"fontDisplay",em)+gap
    c.lt(ta,"fontDisplay",em,270-tw/2,110,0.1,"text");c.lt(tb,"fontDisplay",em,270-tw/2+c.w(ta,"fontDisplay",em)+gap,110,0.2,"primary")
    def move(o0,sign):
        for i in range(o0[0],len(c.ov)):
            f=c.ov[i]["frame"];x=f["x"]+f["width"]/2;y=f["y"]+f["height"]/2
            kfs.append(dict(kind="ov",index=i,kf=[{"atSec":1.9,"x":round(x,4),"y":round(y+sign*dy/c.H,4)},{"atSec":2.6,"x":round(x,4),"y":round(y,4),"easing":"cubic"}]))
        for i in range(o0[1],len(c.tx)):
            d=c.tx[i];kfs.append(dict(kind="tx",index=i,kf=[{"atSec":1.9,"x":d["x"],"y":round(d["y"]+sign*dy/c.H,4)},{"atSec":2.6,"x":d["x"],"y":d["y"],"easing":"cubic"}]))
    def card(y,it,hot,t):
        c.blk("card",X,y,CW,CH,t)
        if hot:c.blk("primary",X,y,6,CH,t+0.2)
        c.blk("cardIcon",X+30,y+34,84,84,t);c.tx_(it["name"][0],"fontHeavy",42,"primary" if hot else "textMuted",X+72,y+76,t)
        c.lt(it["name"],"fontHeavy",46 if hot else 42,X+138,y+60,t,"text" if hot else "textMuted")
        c.lt(it["sub"],"fontText",26,X+138,y+104,t,"textMuted")
        col="primary" if hot else "textMuted";u=it["unit"]
        c.rt(u,"fontHeavy",56,R,y+CH-78,t,col);return c.w(u,"fontHeavy",56)+4
    VE=112;PE=56
    o0=(len(c.ov),len(c.tx));cyb=YL+CH-82
    wt=card(YL,b,False,0.3);fb=f"{b['value']:.1f}"
    c.rt(fb,"fontHeavy",VE,R-wt,cyb+4,0.3,"textMuted");c.rt(b["prefix"],"fontHeavy",PE,R-wt-c.w(fb,"fontHeavy",VE)-4,cyb+8,0.3,"textMuted")
    move(o0,-1)
    o1=(len(c.ov),len(c.tx));cya=YU+CH-82
    wt=card(YU,a,True,0.7)
    rs=len(c.tx);v=a["value"];fw=c.w(f"{v:.1f}","fontHeavy",VE);t=1.1
    for j,q in enumerate((0.2,0.4,0.6,0.8,0.93,1)):
        last=j==5;c.rt(f"{v*q:.1f}","fontHeavy",VE,R-wt,(cya+4+dy) if not last else cya+4,round(t,2),"primary",(END-t) if last else 0.1);t+=0.1
    c.rt(a["prefix"],"fontHeavy",PE,R-wt-fw-4,cya+8,1.1,"primary")
    move(o1,+1)
    roll_idx=set(range(rs,rs+5))
    kfs=[k for k in kfs if not (k["kind"]=="tx" and k["index"] in roll_idx)]
    bw=round(c.w(data["badge"],"fontHeavy",26)+44)
    c.blk("primary",R-bw+26,YU-26,bw,52,2.7);c.tx_(data["badge"],"fontHeavy",26,"onPrimary",R-bw/2+26,YU,2.75)
    c.kfs=kfs;return c
if __name__=="__main__":
    out=sys.argv[1];s=json.load(open(f"{HERE}/samples/dv12.json",encoding="utf-8"))[os.environ.get("DV_SET","A")]
    c=dv12_9(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,kfs=c.kfs,svgs=[]),open(f"{out}/dv12_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"));print(len(c.ov),len(c.tx))
