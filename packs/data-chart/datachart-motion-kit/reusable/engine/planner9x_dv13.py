# dv13 grouped columns, 9:16 (540x960) portrait build.
# usage: DV_THEME=orange python3 -I planner9x_dv13.py <out_dir>
import json,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
import planner_ext as pe
from planner_ext import C,T,END
def dv13(topic,data):
    c=C("9x16");g=data["groups"];s=data["series"]
    c.lt(topic["titleA"],"fontDisplay",60,36,105,0.1,"text")
    c.lt(topic["titleB"],"fontDisplay",60,36,180,0.3,"primary")
    bw=round(c.w(topic["badge"],"fontHeavy",24)+40)
    c.blk("primary",36,246,bw,52,2.8);c.tx_(topic["badge"],"fontHeavy",24,"onPrimary",36+bw/2,272,2.85)
    c.blk("seg2",36,341,20,9,0.4);c.lt(s[0],"fontText",22,64,346,0.4,"textDim")
    x2=64+c.w(s[0],"fontText",22)+36
    c.blk("primary",x2,341,20,9,0.4);c.lt(s[1],"fontText",22,x2+28,346,0.4,"textDim")
    base=830;H=395
    c.blk("grid",36,base-H-8,468,1,0.5,op=0.25);c.blk("grid",36,base,468,2,0.5,op=0.5)
    cx=[114,270,426]
    for i,gr in enumerate(g):
        t=0.8+0.55*i;m=max(gr["a"],gr["b"]);ha=round(H*gr["a"]/m);hb=round(H*gr["b"]/m)
        c.blk("seg2",cx[i]-70,base-ha,66,ha,t,grow=(t,t+0.7,"U"));c.blk("primary",cx[i]+4,base-hb,66,hb,t+0.1,grow=(t+0.1,t+0.8,"U"))
        c.tx_(gr["fa"],"fontHeavy",31,"textMuted",cx[i]-37,base-ha-24,t+0.7);c.tx_(gr["fb"],"fontHeavy",31,"primary",cx[i]+37,base-hb-24,t+0.8)
        c.tx_(gr["label"],"fontText",19,"text",cx[i],base+42,t)
    return c
if __name__=="__main__":
    out=sys.argv[1];s=json.load(open(f"{HERE}/samples/dv13.json",encoding="utf-8"))[os.environ.get("DV_SET","A")]
    c=dv13(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,kfs=[],svgs=[]),open(f"{out}/dv13_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print(len(c.ov),len(c.tx))
