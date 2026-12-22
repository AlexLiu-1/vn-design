# dv18 two-line gap chart, 9:16 portrait (540x960). usage: DV_THEME=orange python3 -I planner9x_dv18.py <out_dir>
import json,os,sys
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from planner_ext import C,T,END
from planner_new import title
from planner_more import smooth
def dv18(topic,data):
    c=C("9x16");c.sweeps=[];c.fades=[];c.mkfs=[];c.okf=[];c.tkf=[];R=data["rent"];W=data["wages"];n=len(R)
    X0,X1,B,TOP,LO,HI=84,428,840,340,80,220;dx=(X1-X0)/(n-1);Y=lambda v:B-(v-LO)*(B-TOP)/(HI-LO)
    M=16;SY=TOP-M  # svg margin so end dots are not clipped
    title(c,topic["titleA"],topic["titleB"],36,112,62)
    c.lt(topic["sub"],"fontStrong",17,36,192,0.3,"textMuted")
    w0=c.w(data["names"][0],"fontStrong",19);w1=c.w(data["names"][1],"fontStrong",19)
    b0=w0+60;b1=w1+60;LY=240
    c.blk("badgeNeutral",36,LY,b0,42,0.4);c.blk("primary",50,LY+19,20,5,0.4);c.lt(data["names"][0],"fontStrong",19,80,LY+22,0.4,"text")
    c.blk("badgeNeutral",36+b0+12,LY,b1,42,0.4);c.blk("neutral",50+b0+12,LY+19,20,5,0.4);c.lt(data["names"][1],"fontStrong",19,80+b0+12,LY+22,0.4,"text")
    for v in (100,150,200):
        c.blk("grid",X0,Y(v),X1-X0,1,0.4,op=0.2);c.rt(str(v),"fontText",15,X0-12,Y(v)-1,0.5,"textMuted")
    c.blk("divider",X0,B,X1-X0,1.5,0.4);c.blk("grid",X0,B-1,X1-X0,1,0.4,op=0.35)
    for j,m in enumerate(data["months"]):c.tx_(m,"fontText",15,"textMuted",X0+j*dx*2,B+28,0.5)
    pr=[(M+i*dx,Y(R[i])-SY) for i in range(n)];pw=[(M+i*dx,Y(W[i])-SY) for i in range(n)]
    fw,fh=X1-X0+2*M,B-SY
    c.svgs.append(dict(name="lines",atSec=0.6,frame=c.fr(X0-M,SY,fw,fh),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {fw} {fh}" width="{fw}" height="{fh}"><path d="{smooth(pw)}" fill="none" stroke="{T["neutral"]}" stroke-width="3.5" stroke-dasharray="9 8" stroke-linecap="round"/><path d="{smooth(pr)}" fill="none" stroke="{T["primary"]}" stroke-width="5.5" stroke-linecap="round"/></svg>'))
    c.sweeps.append(dict(svg=0,t0=0.6,t1=2.6))
    poly="M"+" L".join(f"{x:.1f} {y:.1f}" for x,y in pr)+" L"+" L".join(f"{x:.1f} {y:.1f}" for x,y in reversed(pw))+"Z"
    ex,er,ew=pr[-1][0],pr[-1][1],pw[-1][1]
    c.svgs.append(dict(name="gap",atSec=2.6,frame=c.fr(X0-M,SY,fw,fh),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {fw} {fh}" width="{fw}" height="{fh}"><path d="{poly}" fill="{T["primary"]}" fill-opacity="0.16"/><circle cx="{ex:.1f}" cy="{er:.1f}" r="7" fill="{T["primary"]}"/><circle cx="{ex:.1f}" cy="{ew:.1f}" r="6.5" fill="{T["bg"]}" stroke="{T["neutral"]}" stroke-width="2.5"/></svg>'))
    c.fades.append(dict(svg=1,t0=2.6,t1=3.1))
    c.lt(data["names"][0],"fontHeavy",19,X1+16,Y(R[-1])-3,3.0,"primary");c.lt(data["names"][1],"fontHeavy",19,X1+16,Y(W[-1])+3,3.0,"neutral")
    bx=X0+(n-2)*dx;yr,yw=Y(R[-2]),Y(W[-2]);gap=R[-2]-W[-2]
    c.blk("text",bx-1,yr,2,yw-yr,3.3,grow=(3.3,3.8,"D"));c.blk("text",bx-7,yr-1,14,2,3.3);c.blk("text",bx-7,yw-1,14,2,3.6)
    cy=(yr+yw)/2;bw=c.w(f"+{gap} pts","fontHeavy",24)+34
    c.blk("primary",bx-26-bw,cy-24,bw,48,3.9);c.tx_(f"+{gap} pts","fontHeavy",24,"onPrimary",bx-26-bw/2,cy,3.95)
    return c
if __name__=="__main__":
    out=sys.argv[1] if len(sys.argv)>1 else ".";s=json.load(open(f"{HERE}/samples/dv18.json",encoding="utf-8"))[os.environ.get("DV_SET","A")]
    c=dv18(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    for sv in c.svgs:open(f"{out}/dv18_9x16_{sv['name']}.svg","w",encoding="utf-8").write(sv["svg"].replace("<svg ",'<svg data-vn-reason="undrawable" ',1))
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,sweeps=c.sweeps,fades=c.fades,mkfs=c.mkfs,okf=c.okf,tkf=c.tkf,svgs=[{x:v for x,v in sv.items() if x!="svg"} for sv in c.svgs]),open(f"{out}/dv18_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print(len(c.ov),len(c.tx),len(c.svgs))
