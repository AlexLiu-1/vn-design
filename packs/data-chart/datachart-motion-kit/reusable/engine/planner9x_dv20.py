# DV-20 highlight columns, 9:16 build. usage: DV_THEME=orange python3 -I planner9x_dv20.py <out_dir>
import json,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from planner_ext import C,T,END
def dv20(topic,data):
    c=C("9x16");c.sweeps=[];c.fades=[];c.mkfs=[];c.okf=[];c.tkf=[];cats=data["cats"];hi=data["hi"]
    X=[76,232,388];W=116;B=820;TOPT=170;sc=(B-TOPT)/data["ymax"];cols=["neutral","primary","accent"]
    MU={"x":0.5,"y":1,"width":1,"height":0.02};MF={"x":0.5,"y":0.5,"width":1,"height":1}
    em=46;c.lt(topic["titleA"],"fontDisplay",em,36,85,0.1,"text")
    c.lt(topic["titleB"],"fontDisplay",em,36+c.w(topic["titleA"],"fontDisplay",em)+em*0.28,85,0.3,"primary")
    for v in (0,10,20):c.rt(f"{v}%","fontText",16,64,B-v*sc,0.5,"textMuted")
    for i,(nm,v0,v1) in enumerate(cats):c.blk("skeleton",X[i],TOPT,W,B-TOPT,0.4+0.15*i,op=0.7)
    c.blk("divider",70,B,434,2,0.4);c.blk("grid",70,B-1,434,1,0.4,op=0.35)
    LY=32;LE=36
    for i,(nm,v0,v1) in enumerate(cats):
        t=0.9+0.2*i;h1=v1*sc;cx=X[i]+W/2;c.blk(cols[i],X[i],B-h1,W,h1,t)
        kf=[dict(atSec=t,mask=MU)];bar_i=len(c.ov)-1
        if v0==v1:kf.append(dict(atSec=t+0.7,mask=MF,easing="cubic-out"))
        else:
            r=v0/v1;kf+=[dict(atSec=2.0,mask=dict(x=0.5,y=round(1-r/2,4),width=1,height=round(r,4)),easing="cubic-out"),dict(atSec=2.5,mask=MF,easing="ease")]
        c.mkfs.append(dict(ov=bar_i,kf=kf))
        if i!=hi:c.okf.append(dict(ov=bar_i,kf=[dict(atSec=3.6,opacity=1),dict(atSec=4.0,opacity=0.4)]))
        tcol="primary" if i==hi else "textDim"
        if v0==v1:
            c.tx_(f"{v1}%","fontHeavy",LE,tcol,cx,B-h1-LY,t+0.6);ti=len(c.tx)-1
            if i!=hi:c.tkf.append(dict(tx=ti,kf=[dict(atSec=3.6,opacity=1),dict(atSec=4.0,opacity=0.45)]))
        else:
            y0=(B-v0*sc-LY)/c.H;y1=(B-h1-LY)/c.H;yy=lambda t:round(y0+(y1-y0)*(t-2.0)/0.5,4)
            c.tx_(f"{v0}%","fontHeavy",LE,tcol,cx,B-v0*sc-LY,t+0.6,2.2-(t+0.6));ti=len(c.tx)-1;c.tkf.append(dict(tx=ti,kf=[dict(atSec=2.0,y=yy(2.0)),dict(atSec=2.19,y=yy(2.19))],pos=True))
            c.tx_(f"{v0+1}%","fontHeavy",LE,tcol,cx,B-v0*sc-LY,2.2,0.15);c.tkf.append(dict(tx=len(c.tx)-1,kf=[dict(atSec=2.2,y=yy(2.2)),dict(atSec=2.34,y=yy(2.34))],pos=True))
            c.tx_(f"{v1}%","fontHeavy",LE,tcol,cx,B-h1-LY,2.35);ti2=len(c.tx)-1;c.tkf.append(dict(tx=ti2,kf=[dict(atSec=2.35,y=yy(2.35)),dict(atSec=2.5,y=yy(2.5))],pos=True))
            if i!=hi:c.tkf.append(dict(tx=ti2,kf=[dict(atSec=3.6,opacity=1),dict(atSec=4.0,opacity=0.45)]))
        if i==hi:
            wl=c.w(nm,"fontStrong",26)+36;c.blk("primary",cx-wl/2,B+22,wl,44,3.6,op=1);c.mkfs.append(dict(ov=len(c.ov)-1,kf=[dict(atSec=3.6,mask=dict(x=0.5,y=0.5,width=0.02,height=1)),dict(atSec=4.0,mask=MF,easing="cubic-out")]))
        c.tx_(nm,"fontStrong",26,"text",cx,B+44,t+0.3);ci=len(c.tx)-1
        if i==hi:c.tkf.append(dict(tx=ci,kf=[dict(atSec=3.6,color="#FFFFFF"),dict(atSec=4.0,color=T["onPrimary"])]))
        else:c.tkf.append(dict(tx=ci,kf=[dict(atSec=3.6,opacity=1),dict(atSec=4.0,opacity=0.45)]))
    return c
if __name__=="__main__":
    out=sys.argv[1];s=json.load(open(f"{HERE}/samples/dv20.json",encoding="utf-8"))["A"];c=dv20(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,sweeps=[],fades=[],mkfs=c.mkfs,okf=c.okf,tkf=c.tkf,svgs=[]),open(f"{out}/dv20_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print(len(c.ov),len(c.tx))
