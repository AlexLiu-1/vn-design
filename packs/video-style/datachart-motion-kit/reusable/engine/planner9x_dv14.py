# dv14 Paired comparison bars - 9:16 (540x960) layout.
# usage: DV_THEME=orange python3 -I planner9x_dv14.py <out_dir>
import json,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from planner_ext import C,T,END
def dv14(topic,data):
    c=C("9x16");ms=data["metrics"]
    c.lt(topic["titleA"],"fontDisplay",66,36,104,0.1,"text")
    c.lt(topic["titleB"],"fontDisplay",66,36,178,0.3,"primary")
    c.blk("neutral",36,250,16,16,0.6);c.lt(data["names"][0],"fontStrong",24,60,259,0.6,"text")
    x2=60+c.w(data["names"][0],"fontStrong",24)+36
    c.blk("primary",x2,250,16,16,0.6);c.lt(data["names"][1],"fontStrong",24,x2+24,259,0.6,"text")
    BX,BW,VR,BH=36,330,504,60
    for i,m in enumerate(ms):
        y0=300+300*i;s=0.9+2.1*i;mx=max(m["a"],m["b"]);u=m["unit"]
        if i:c.blk("divider",36,y0-16,468,1.5,s)
        c.lt(m["label"],"fontHeavy",42,36,y0+22,s,"text")
        for k,(v,col) in enumerate(((m["a"],"neutral"),(m["b"],"primary"))):
            y=y0+72+k*(BH+18);g0=s+0.3+0.7*k
            c.blk("skeleton",BX,y,BW,BH,s+0.2)
            c.blk(col,BX,y,round(BW*v/mx),BH,g0,grow=(g0,g0+0.6,"R"))
            tt=g0+0.65
            if u=="%":c.rt(f"{v}%","fontHeavy",54,VR,y+BH/2,tt,"text")
            else:
                wu=c.w(u,"fontStrong",24);c.rt(u,"fontStrong",24,VR,y+BH/2+8,tt,"textMuted");c.rt(str(v),"fontHeavy",54,VR-wu-7,y+BH/2,tt,"text")
        tp=s+1.95;py=y0+72+2*BH+18+22
        pw=max(96,round(c.w(m["delta"],"fontHeavy",22)+28))
        c.blk("primary",36,py,pw,42,tp);c.lt(m["delta"],"fontHeavy",22,36+14,py+22,tp,"onPrimary")
    return c
if __name__=="__main__":
    out=sys.argv[1] if len(sys.argv)>1 else ".";s=json.load(open(f"{HERE}/samples/dv14.json",encoding="utf-8"))[os.environ.get("DV_SET","A")]
    c=dv14(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,kfs=[],svgs=[]),open(f"{out}/dv14_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print(len(c.ov),len(c.tx))
