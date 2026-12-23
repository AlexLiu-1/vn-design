# dv10 KPI row + share bar, 9:16 (540x960) re-layout: title stacked, 2x2 KPI grid, legend + share bar.
# usage: DV_THEME=orange python3 -I planner9x_dv10.py <out_dir>   -> <out_dir>/dv10_9x16.json
import json,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from planner_ext import C,T,END
def dv10(topic,data):
    c=C("9x16");items=data["items"];cols=["primary","accent","secondary","neutral"]
    c.lt(topic["titleA"],"fontDisplay",76,36,100,0.1,"text")
    c.lt(topic["titleB"],"fontDisplay",76,36,178,0.3,"primary")
    mx=max(i[3] for i in items);tot=sum(i[3] for i in items);TW=216
    c.blk("divider",36,226,468,1.5,0.4);c.blk("divider",36,482,468,1.5,0.6);c.blk("divider",269,250,1.5,490,0.6,op=0.6)
    for i,(lab,big,unit,share) in enumerate(items):
        x=[36,296][i%2];R=[252,508][i//2];t=0.5+0.25*i;v=int(big)
        c.blk("cardIcon",x,R,42,42,t);c.tx_(lab[0],"fontHeavy",21,"primary",x+21,R+22,t)
        seq=[round(v*q) for q in (0.35,0.7)]+[v];tt=t+0.1
        for j,s in enumerate(seq):
            last=j==2;c.lt(str(s),"fontHeavy",112,x,R+112,round(tt,2),"text",(END-tt) if last else 0.1);tt+=0.1
        if unit:c.lt(unit,"fontHeavy",46,x+c.w(str(v),"fontHeavy",112)+5,R+130,t+0.3,"primary")
        c.lt(lab,"fontText",25,x,R+190,t+0.3,"textDim")
        c.blk("track",x,R+222,TW,6,t+0.3);c.blk(cols[i],x,R+222,round(TW*share/mx),6,t+0.4,grow=(t+0.4,t+1.1,"R"))
    for i,(lab,big,unit,share) in enumerate(items):
        xl=[36,296][i%2];y=[782,816][i//2]
        c.blk(cols[i],xl,y-7,14,14,2.2);c.lt(lab,"fontText",23,xl+24,y,2.2,"textDim")
        c.lt(f"{share}%","fontHeavy",23,xl+24+c.w(lab,"fontText",23)+10,y,2.2,"text")
    x=36;W=468
    for i,(lab,big,unit,share) in enumerate(items):
        w=round(W*share/tot);c.blk(cols[i],x,846,w-2,34,2.3+0.25*i,grow=(2.3+0.25*i,2.9+0.25*i,"R"));x+=w
    return c
if __name__=="__main__":
    out=sys.argv[1] if len(sys.argv)>1 else ".";s=json.load(open(f"{HERE}/samples/dv10.json",encoding="utf-8"))[os.environ.get("DV_SET","A")]
    c=dv10(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,svgs=[]),open(f"{out}/dv10_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print("dv10 9x16",len(c.ov),len(c.tx))
