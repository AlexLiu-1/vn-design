# dv11 stat grid, 9:16 (540x960) portrait build: four stats stacked vertically.
# usage: DV_THEME=orange python3 -I planner9x_dv11.py <out_dir>
import json,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from planner_ext import C,T,END
import re
def ease(u):return 1-(1-u)**3
def rolled(c,s,em,xl,yc,ts,t0,col,steps=8):
    # number rolls 0 -> final with the same cubic-out curve as the bar grow window [t0,t0+0.1*steps]
    m=re.match(r"^(\D*)(\d+)(.*)$",s);pre,v,suf=m.group(1),int(m.group(2)),m.group(3)
    c.lt(pre+"0"+suf,"fontHeavy",em,xl,yc,ts,col,round(t0+0.1-ts,2))
    for j in range(1,steps+1):
        t=round(t0+0.1*j,2);n=v if j==steps else round(v*ease(j/steps))
        c.lt(pre+str(n)+suf,"fontHeavy",em,xl,yc,t,col,(END-t) if j==steps else 0.1)
def dv11(topic,data):
    c=C("9x16");st=data["stats"]
    c.lt(topic["title"],"fontDisplay",68,36,106,0.1,"text")
    bw=190
    c.blk("badgeNeutral",36,158,bw,38,0.5);c.lt(topic["tag"],"fontHeavy",17,54,177,0.55,"text",letterSpacing=1)
    c.blk("primary",36+bw+10,163,50,28,0.5);c.tx_(topic["code"],"fontHeavy",16,"onPrimary",36+bw+35,177,0.55)
    c.blk("divider",36,222,468,1.5,0.4)
    bc=[None,"accent","secondary",None]
    for i,s in enumerate(st):
        y0=252+i*158;t=0.8+0.4*i;x=38
        if i:c.blk("divider",36,y0-14,468,1.5,t)
        c.lt(s[0],"fontText",26,x,y0+12,t,"textDim")
        rolled(c,s[1],96,x,y0+84,t+0.1,t+0.4,"primary" if i==0 else "text")
        if s[2] is None:c.blk("neutral",x,y0+141,56,6,t+0.3)
        else:
            c.blk("track",x,y0+138,464,10,t+0.3);c.blk(bc[i] or "accent",x,y0+138,round(464*s[2]),10,t+0.4,grow=(t+0.4,t+1.2,"R"))
    return c
if __name__=="__main__":
    out=sys.argv[1];s=json.load(open(f"{HERE}/samples/dv11.json",encoding="utf-8"))[os.environ.get("DV_SET","A")]
    c=dv11(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,kfs=[]),open(f"{out}/dv11_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"));print(len(c.ov),len(c.tx))
