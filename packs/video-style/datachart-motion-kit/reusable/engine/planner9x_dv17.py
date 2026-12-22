# dv17 stacked area chart, 9:16 (540x960) build.  usage: DV_THEME=orange python3 -I planner9x_dv17.py <out_dir>
import json,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from planner_ext import C,T,END
from planner_more import smooth
def dv17(topic,data):
    c=C("9x16");c.sweeps=[];c.fades=[];S=data["series"];names=data["names"];n=len(S[0])
    X0,X1,B,TOP,MX,SY=44,496,770,310,data["ymax"],280;dx=(X1-X0)/(n-1);sc=(B-TOP)/MX
    c.lt(topic["titleA"],"fontDisplay",44,36,96,0.1,"text")
    c.lt(topic["titleB"],"fontDisplay",44,36,152,0.3,"primary")
    tot=[sum(s[i] for s in S) for i in range(n)]
    c.blk("badgeNeutral",36,202,190,36,0.4);c.blk("primary",48,212,16,16,0.4)
    for k,f in enumerate((0.25,0.65)):c.lt(f"{round(tot[-1]*f)}K","fontHeavy",20,76,221,0.5+0.9*k,"text",0.9)
    c.lt(f"{tot[-1]}K","fontHeavy",20,76,221,2.3,"text");c.lt("total","fontText",15,132,222,0.4,"textMuted")
    c.blk("divider",X0,B,X1-X0,1.5,0.4);c.blk("grid",X0,B-1,X1-X0,1,0.4,op=0.35)
    for j,m in enumerate(data["months"]):c.tx_(m,"fontText",14,"textMuted",X0+j*dx*3,B+24,0.5)
    cum=[[0]*n]
    for s in S:cum.append([cum[-1][i]+s[i] for i in range(n)])
    cols=[T["seg2"],T["seg1"],T["primary"]];g=[]
    for k in range(3):
        loc=[(i*dx,B-cum[k+1][i]*sc-SY) for i in range(n)];base=[(i*dx,B-cum[k][i]*sc-SY) for i in range(n)]
        d=smooth(loc)+f"L{base[-1][0]:.1f} {base[-1][1]:.1f}"+"".join(f"L{x:.1f} {y:.1f}" for x,y in reversed(base[:-1]))+"Z"
        g.append(f'<path d="{d}" fill="{cols[k]}"/><path d="{smooth(loc)}" fill="none" stroke="{T["bg"]}" stroke-width="1.5"/>')
    w,h=X1-X0,B-SY
    c.svgs.append(dict(name="area",atSec=0.6,frame=c.fr(X0,SY,w,h),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">'+"".join(g)+'</svg>'))
    c.sweeps.append(dict(svg=0,t0=0.6,t1=2.4))
    # legend: three columns under the chart, top series first
    LX=[36,196,356]
    for r,k in enumerate((2,1,0)):
        t=2.4+0.15*r;hot=r==0;x=LX[r]
        c.blk("primary" if hot else "seg1",x,828,12,3,t);c.lt(names[k],"fontStrong",16,x+20,828,t,"textDim" if hot else "textMuted")
        c.lt(f"{S[k][-1]}K","fontHeavy",40 if hot else 34,x,868,t,"primary" if hot else "text")
        if hot:c.blk("primary",x,896,110,1.5,t+0.2)
    i=data["noteIdx"];ax=X0+i*dx;ay=B-cum[3][i]*sc;wn=c.w(data["note"],"fontStrong",15)+28
    c.blk("card",ax-wn/2,ay-92,wn,30,2.5);c.tx_(data["note"],"fontStrong",15,"text",ax,ay-77,2.55)
    c.blk("text",ax-0.75,ay-62,1.5,50,2.6,grow=(2.6,2.8,"D"));c.blk("text",ax-4,ay-12,8,8,2.8)
    return c
if __name__=="__main__":
    out=sys.argv[1] if len(sys.argv)>1 else ".";s=json.load(open(f"{HERE}/samples/dv17.json",encoding="utf-8"))["A"]
    c=dv17(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    for sv in c.svgs:open(f"{out}/dv17_9x16_{sv['name']}.svg","w",encoding="utf-8").write(sv["svg"].replace("<svg ",'<svg data-vn-reason="undrawable" ',1))
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,sweeps=c.sweeps,fades=c.fades,svgs=[{x:v for x,v in sv.items() if x!="svg"} for sv in c.svgs]),open(f"{out}/dv17_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print(len(c.ov),len(c.tx),len(c.svgs))
