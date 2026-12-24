# dv19 paired columns with drop arrows, 9:16 (540x960) version.
# usage: DV_THEME=orange python3 -I planner9x_dv19.py <out_dir>   -> <out_dir>/dv19_9x16.json (+ svg)
import json,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from planner_ext import C,T,END
from planner_new import title
def dv19(topic,data):
    c=C("9x16");c.sweeps=[];c.fades=[];c.mkfs=[];c.okf=[];c.tkf=[];yrs=data["years"];dr=data["drops"]
    CX=[70,188,306,424];B,TOP=845,325;H=B-TOP;MU={"x":0.5,"y":1,"width":1,"height":0.02};MF={"x":0.5,"y":0.5,"width":1,"height":1}
    CW=32
    wt=c.w(topic["tag"],"fontHeavy",15)+32;c.blk("primary",36,70,wt,34,0.2);c.tx_(topic["tag"],"fontHeavy",15,"onPrimary",36+wt/2,87,0.25)
    title(c,topic["titleA"],"","fontDisplay" and 36,118,52) if False else None
    c.lt(topic["titleA"],"fontDisplay",62,36,150,0.1,"text")
    c.lt(topic["titleB"],"fontDisplay",62,36,222,0.3,"primary")
    n1,n2=data["names"];w1=c.w(n1,"fontStrong",16);w2=c.w(n2,"fontStrong",16)
    c.blk("seg2",36,276,12,12,0.4);c.lt(n1,"fontStrong",16,56,282,0.4,"text")
    x2=56+w1+30;c.blk("primary",x2,276,12,12,0.4);c.lt(n2,"fontStrong",16,x2+20,282,0.4,"text")
    c.blk("divider",30,B,480,1.5,0.4);c.blk("grid",30,B-1,480,1,0.4,op=0.35)
    for i,cx in enumerate(CX):
        t=0.5+0.1*i;c.blk("seg2",cx-CW-3,TOP,CW,H,t,grow=(t,t+0.6,"U"))
        f=1-dr[i]/100;d0=1.9+0.15*i
        c.blk("primary",cx+3,TOP,CW,H,t+0.05);c.mkfs.append(dict(ov=len(c.ov)-1,kf=[dict(atSec=t+0.05,mask=MU),dict(atSec=t+0.65,mask=MF,easing="cubic-out"),dict(atSec=d0,mask=MF),dict(atSec=d0+0.7,mask=dict(x=0.5,y=round(1-f/2,4),width=1,height=round(f,4)),easing="cubic-out")]))
        c.tx_(yrs[i],"fontText",17,"textMuted",cx,B+30,t)
    y0=TOP-10;g=[]
    for i,cx in enumerate(CX):
        f=1-dr[i]/100;ty=B-H*f-y0;x=cx+3+CW/2
        g.append(f'<line x1="{cx-CW-3}" y1="10" x2="{cx+CW+3}" y2="10" stroke="{T["alert"]}" stroke-width="1.5"/><line x1="{x}" y1="10" x2="{x}" y2="{ty-12:.1f}" stroke="{T["alert"]}" stroke-width="1.8"/><polygon points="{x-6},{ty-13:.1f} {x+6},{ty-13:.1f} {x},{ty-3:.1f}" fill="{T["alert"]}"/>')
    c.svgs.append(dict(name="arrows",atSec=2.9,frame=c.fr(0,y0,540,B-y0),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 {B-y0}" width="540" height="{B-y0}">'+"".join(g)+'</svg>'))
    c.mkfs.append(dict(svg=0,kf=[dict(atSec=2.9,mask=dict(x=0.5,y=0,width=1,height=0.02)),dict(atSec=3.4,mask=MF,easing="cubic-out")]))
    for i,cx in enumerate(CX):
        f=1-dr[i]/100;ym=(TOP+B-H*f)/2-2;t=3.4+0.1*i;lab=f"\u2212{dr[i]}%";wl=c.w(lab,"fontHeavy",13)+10;px=cx+3+CW/2+6
        c.blk(T["alertBg"],px,ym-13,wl,26,t);c.tx_(lab,"fontHeavy",13,"alert",px+wl/2,ym,t+0.05)
    return c
if __name__=="__main__":
    out=sys.argv[1] if len(sys.argv)>1 else ".";s=json.load(open(f"{HERE}/samples/dv19.json",encoding="utf-8"))[os.environ.get("DV_SET","A")]
    c=dv19(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    for sv in c.svgs:open(f"{out}/dv19_9x16_{sv['name']}.svg","w",encoding="utf-8").write(sv["svg"].replace("<svg ",'<svg data-vn-reason="undrawable" ',1))
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,sweeps=c.sweeps,fades=c.fades,mkfs=c.mkfs,okf=c.okf,tkf=c.tkf,svgs=[{x:v for x,v in sv.items() if x!="svg"} for sv in c.svgs]),open(f"{out}/dv19_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print(len(c.ov),len(c.tx),len(c.svgs))
