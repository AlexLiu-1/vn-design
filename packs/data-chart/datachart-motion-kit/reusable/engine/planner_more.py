# Charts dv16-dv20 (16:9): top-k probability list, stacked area, two-line gap chart, paired columns with drop arrows, highlight columns.
# usage: DV_THEME=orange python3 -I planner_more.py <dv16..dv20> [out_dir]
# Output json adds: sweeps (svg index -> mask sweep left to right, t0,t1) and fades (svg index -> opacity 0->1, t0,t1).
import json,math,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from planner_ext import C,T,END
from planner_new import title
def smooth(pts):
    # Catmull-Rom -> cubic bezier path through pts
    d=f"M{pts[0][0]:.1f} {pts[0][1]:.1f}"
    for i in range(len(pts)-1):
        p0=pts[max(i-1,0)];p1=pts[i];p2=pts[i+1];p3=pts[min(i+2,len(pts)-1)]
        c1=(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6);c2=(p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6)
        d+=f"C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}"
    return d
def dv16(topic,data):
    c=C("16x9");rows=data["rows"];c.sweeps=[];c.fades=[]
    wA=c.w("Next word after","fontText",14);wP=c.w(topic["phrase"],"fontDisplay",22)
    tot=14+16+8+wA+12+wP+26+6;x0=480-tot/2
    c.blk("badgeNeutral",x0,36,tot,36,0.1);c.blk("primary",x0+14,46,16,16,0.2)
    c.lt("Next word after","fontText",14,x0+38,54,0.2,"textMuted")
    px=x0+38+wA+12;c.blk("primary",px,41,wP+26,26,0.3);c.lt(topic["phrase"],"fontDisplay",22,px+13,54,0.3,"onPrimary")
    c.blk("card",215,100,530,350,0.4);c.lt(topic["title"],"fontHeavy",15,239,128,0.5,"text")
    c.blk("badgeNeutral",640,116,92,22,0.5);c.tx_(topic["tag"],"fontStrong",11,"textMuted",686,127,0.55)
    c.blk("divider",239,148,482,1.5,0.5)
    c.blk("surface",223,164,514,52,0.8)
    mx=100
    for i,(w,v) in enumerate(rows):
        yc=190+68*i;t=0.8+0.2*i;hot=i==0
        c.blk("primary" if hot else "cardIcon",239,yc-9,18,18,t);c.tx_(str(i+1),"fontHeavy",11,"onPrimary" if hot else "textMuted",248,yc,t)
        c.lt(w,"fontHeavy",22 if hot else 20,270,yc-2,t,"text" if hot else "textDim")
        c.blk("track",239,yc+22,482,2,t)
        c.blk("primary" if hot else "seg1",239,yc+22,max(3,round(482*v/mx)),2,t+0.2,grow=(t+0.2,t+1.0,"R"))
        if hot:
            tt=1.2
            for q in (0.35,0.7):c.rt(f"{round(v*q)}%","fontHeavy",24,718,yc-2,tt,"text",0.1);tt+=0.1
            c.rt(f"{v}%","fontHeavy",24,718,yc-2,tt,"text")
        else:c.rt(f"{v}%","fontHeavy",24,718,yc-2,t+0.6,"textDim")
    c.blk("primary",215,164,3,52,2.5)
    wv=c.w(f"{rows[0][1]}%","fontHeavy",24);cx=718-wv/2
    c.svgs.append(dict(name="ring",atSec=2.5,frame=c.fr(cx-wv/2-14,188-24,wv+28,48),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {wv+28:.0f} 48" width="{wv+28:.0f}" height="48"><ellipse cx="{(wv+28)/2:.1f}" cy="24" rx="{wv/2+11:.1f}" ry="20" fill="none" stroke="{T["primary"]}" stroke-width="2.4"/></svg>'))
    c.fades.append(dict(svg=0,t0=2.5,t1=2.9))
    c.rt(topic["note"],"fontStrong",11,718,434,3.0,"textMuted")
    return c
def dv17(topic,data):
    c=C("16x9");c.sweeps=[];c.fades=[];S=data["series"];names=data["names"];n=len(S[0])
    X0,X1,B,TOP,MX=70,760,440,170,data["ymax"];dx=(X1-X0)/(n-1);sc=(B-TOP)/MX
    title(c,topic["titleA"],topic["titleB"],60,85,40)
    c.blk("badgeNeutral",712,66,178,30,0.4);c.blk("primary",724,73,16,16,0.4)
    tot=[sum(s[i] for s in S) for i in range(n)]
    for k,f in enumerate((0.25,0.65)):c.rt(f"{round(tot[-1]*f)}K","fontHeavy",15,820,81,0.5+0.9*k,"text",0.9 if k==0 else 0.9)
    c.rt(f"{tot[-1]}K","fontHeavy",15,820,81,2.3,"text");c.rt("total","fontText",13,876,82,0.4,"textMuted")
    c.blk("divider",X0,B,X1-X0,1.5,0.4);c.blk("grid",X0,B-1,X1-X0,1,0.4,op=0.35)
    for j,m in enumerate(data["months"]):c.tx_(m,"fontText",12,"textMuted",X0+j*dx*3,B+19,0.5)
    cum=[[0]*n]
    for s in S:cum.append([cum[-1][i]+s[i] for i in range(n)])
    cols=[T["seg2"],T["seg1"],T["primary"]];g=[]
    for k in range(3):
        top=[(X0+i*dx-X0,B-cum[k+1][i]*sc-150+ (B-B)) for i in range(n)]
        top=[(x,y-(150-150)) for x,y in top]
        # svg frame starts at y=150, x=70: local y = abs-150
        loc=[(i*dx,B-cum[k+1][i]*sc-150) for i in range(n)];base=[(i*dx,B-cum[k][i]*sc-150) for i in range(n)]
        d=smooth(loc)+f"L{base[-1][0]:.1f} {base[-1][1]:.1f}"+"".join(f"L{x:.1f} {y:.1f}" for x,y in reversed(base[:-1]))+"Z"
        g.append(f'<path d="{d}" fill="{cols[k]}"/><path d="{smooth(loc)}" fill="none" stroke="{T["bg"]}" stroke-width="1.5"/>')
    c.svgs.append(dict(name="area",atSec=0.6,frame=c.fr(X0,150,X1-X0,B-150),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {X1-X0} {B-150}" width="{X1-X0}" height="{B-150}">'+"".join(g)+'</svg>'))
    c.sweeps.append(dict(svg=0,t0=0.6,t1=2.4))
    # legend (top series first)
    ly=[196,262,328]
    for r,k in enumerate((2,1,0)):
        t=2.4+0.15*r;hot=r==0;y=ly[r]
        c.blk("primary" if hot else "seg1",800,y-26,10,2,t);c.lt(names[k],"fontStrong",12,816,y-25,t,"textDim" if hot else "textMuted")
        c.lt(f"{S[k][-1]}K","fontHeavy",36 if hot else 30,800,y+2,t,"primary" if hot else "text")
        if hot:c.blk("primary",800,y+26,98,1.5,t+0.2)
    i=data["noteIdx"];ax=X0+i*dx;ay=B-cum[3][i]*sc;wn=c.w(data["note"],"fontStrong",12)+22
    c.blk("card",ax-wn/2,ay-70,wn,24,2.5);c.tx_(data["note"],"fontStrong",12,"text",ax,ay-58,2.55)
    c.blk("text",ax-0.75,ay-46,1.5,36,2.6,grow=(2.6,2.8,"D"));c.blk("text",ax-3,ay-10,6,6,2.8)
    return c
def dv18(topic,data):
    c=C("16x9");c.sweeps=[];c.fades=[];c.mkfs=[];c.okf=[];c.tkf=[];R=data["rent"];W=data["wages"];n=len(R)
    X0,X1,B,TOP,LO,HI=100,790,440,170,80,220;dx=(X1-X0)/(n-1);Y=lambda v:B-(v-LO)*(B-TOP)/(HI-LO)
    title(c,topic["titleA"],topic["titleB"],60,85,40)
    c.lt(topic["sub"],"fontStrong",11,60,112,0.3,"textMuted",letterSpacing=1)
    c.blk("badgeNeutral",692,66,84,26,0.4);c.blk("primary",702,78,14,3,0.4);c.lt(data["names"][0],"fontStrong",13,724,79,0.4,"text")
    c.blk("badgeNeutral",784,66,110,26,0.4);c.blk("neutral",794,78,14,3,0.4);c.lt(data["names"][1],"fontStrong",13,816,79,0.4,"text")
    for v in (100,150,200):
        c.blk("grid",X0,Y(v),X1-X0,1,0.4,op=0.2);c.rt(str(v),"fontText",12,88,Y(v)-1,0.5,"textMuted")
    c.blk("divider",X0,B,X1-X0,1.5,0.4);c.blk("grid",X0,B-1,X1-X0,1,0.4,op=0.35)
    for j,m in enumerate(data["months"]):c.tx_(m,"fontText",12,"textMuted",X0+j*dx*2,B+19,0.5)
    pr=[(i*dx,Y(R[i])-150) for i in range(n)];pw=[(i*dx,Y(W[i])-150) for i in range(n)]
    c.svgs.append(dict(name="lines",atSec=0.6,frame=c.fr(X0,150,X1-X0,B-150),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {X1-X0} {B-150}" width="{X1-X0}" height="{B-150}"><path d="{smooth(pw)}" fill="none" stroke="{T["neutral"]}" stroke-width="2.5" stroke-dasharray="7 6" stroke-linecap="round"/><path d="{smooth(pr)}" fill="none" stroke="{T["primary"]}" stroke-width="3.5" stroke-linecap="round"/></svg>'))
    c.sweeps.append(dict(svg=0,t0=0.6,t1=2.6))
    poly="M"+" L".join(f"{x:.1f} {y:.1f}" for x,y in pr)+" L"+" L".join(f"{x:.1f} {y:.1f}" for x,y in reversed(pw))+"Z"
    ex,er,ew=X1-X0,pr[-1][1],pw[-1][1]
    c.svgs.append(dict(name="gap",atSec=2.6,frame=c.fr(X0,150,X1-X0,B-150),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {X1-X0} {B-150}" width="{X1-X0}" height="{B-150}"><path d="{poly}" fill="{T["primary"]}" fill-opacity="0.16"/><circle cx="{ex}" cy="{er:.1f}" r="5.5" fill="{T["primary"]}"/><circle cx="{ex}" cy="{ew:.1f}" r="5" fill="{T["bg"]}" stroke="{T["neutral"]}" stroke-width="2"/></svg>'))
    c.fades.append(dict(svg=1,t0=2.6,t1=3.1))
    c.lt(data["names"][0],"fontHeavy",15,X1+14,Y(R[-1])-1,3.0,"primary");c.lt(data["names"][1],"fontHeavy",15,X1+14,Y(W[-1])-1,3.0,"neutral")
    bx=X0+(n-2)*dx;yr,yw=Y(R[-2]),Y(W[-2]);gap=R[-2]-W[-2]
    c.blk("text",bx-0.75,yr,1.5,yw-yr,3.3,grow=(3.3,3.8,"D"));c.blk("text",bx-6,yr-1,12,2,3.3);c.blk("text",bx-6,yw-1,12,2,3.6)
    cy=(yr+yw)/2;bw=c.w(f"+{gap} pts","fontHeavy",16)+26
    c.blk("primary",bx-22-bw,cy-16,bw,32,3.9);c.tx_(f"+{gap} pts","fontHeavy",16,"onPrimary",bx-22-bw/2,cy,3.95)
    return c
def dv19(topic,data):
    # Paired columns: list-price columns stay full height, paid columns grow then drop, red arrows and % pills follow.
    c=C("16x9");c.sweeps=[];c.fades=[];c.mkfs=[];c.okf=[];c.tkf=[];yrs=data["years"];dr=data["drops"]
    CX=[172,377,582,787];B,TOP=470,160;H=B-TOP;MU={"x":0.5,"y":1,"width":1,"height":0.02};MF={"x":0.5,"y":0.5,"width":1,"height":1}
    wt=c.w(topic["tag"],"fontHeavy",11)+26;c.blk("primary",36,28,wt,24,0.2);c.tx_(topic["tag"],"fontHeavy",11,"onPrimary",36+wt/2,40,0.25)
    title(c,topic["titleA"],topic["titleB"],36,88,40)
    n1,n2=data["names"];w2=c.w(n2,"fontStrong",13);w1=c.w(n1,"fontStrong",13);x=900-w2-9-6
    c.blk("primary",x,62,9,9,0.4);c.lt(n2,"fontStrong",13,x+15,66,0.4,"text")
    x2=x-24-w1-15;c.blk("seg2",x2,62,9,9,0.4);c.lt(n1,"fontStrong",13,x2+15,66,0.4,"text")
    c.blk("divider",70,B,820,1.5,0.4);c.blk("grid",70,B-1,820,1,0.4,op=0.35)
    for i,cx in enumerate(CX):
        t=0.5+0.1*i;c.blk("seg2",cx-70,TOP,66,H,t,grow=(t,t+0.6,"U"))
        f=1-dr[i]/100;d0=1.9+0.15*i
        c.blk("primary",cx+4,TOP,66,H,t+0.05);c.mkfs.append(dict(ov=len(c.ov)-1,kf=[dict(atSec=t+0.05,mask=MU),dict(atSec=t+0.65,mask=MF,easing="cubic-out"),dict(atSec=d0,mask=MF),dict(atSec=d0+0.7,mask=dict(x=0.5,y=round(1-f/2,4),width=1,height=round(f,4)),easing="cubic-out")]))
        c.tx_(yrs[i],"fontText",13,"textMuted",cx,B+22,t)
    g=[]
    for i,cx in enumerate(CX):
        f=1-dr[i]/100;ty=B-H*f-150;x=cx+37
        g.append(f'<line x1="{cx-70}" y1="10" x2="{cx+70}" y2="10" stroke="{T["alert"]}" stroke-width="1.5"/><line x1="{x}" y1="10" x2="{x}" y2="{ty-12:.1f}" stroke="{T["alert"]}" stroke-width="1.8"/><polygon points="{x-7},{ty-14:.1f} {x+7},{ty-14:.1f} {x},{ty-3:.1f}" fill="{T["alert"]}"/>')
    c.svgs.append(dict(name="arrows",atSec=2.9,frame=c.fr(0,150,960,330),svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 330" width="960" height="330">'+"".join(g)+'</svg>'))
    c.mkfs.append(dict(svg=0,kf=[dict(atSec=2.9,mask=dict(x=0.5,y=0,width=1,height=0.02)),dict(atSec=3.4,mask=MF,easing="cubic-out")]))
    for i,cx in enumerate(CX):
        f=1-dr[i]/100;ym=(TOP+B-H*f)/2-2;t=3.4+0.1*i;lab=f"\u2212{dr[i]}%";wl=c.w(lab,"fontHeavy",16)+22
        c.blk(T["alertBg"],cx+37+8,ym-15,wl,30,t);c.tx_(lab,"fontHeavy",16,"alert",cx+37+8+wl/2,ym,t+0.05)
    return c
def dv20(topic,data):
    # Three columns on dim tracks; one value corrects (17 -> 19), then the others dim and the winner's label gets a pill.
    c=C("16x9");c.sweeps=[];c.fades=[];c.mkfs=[];c.okf=[];c.tkf=[];cats=data["cats"];hi=data["hi"]
    X=[120,386,652];W=226;B=470;TOPT=140;sc=(B-TOPT)/data["ymax"];cols=["neutral","primary","accent"]
    MU={"x":0.5,"y":1,"width":1,"height":0.02};MF={"x":0.5,"y":0.5,"width":1,"height":1}
    title(c,topic["titleA"],topic["titleB"],36,70,38)
    for v in (0,10,20):c.rt(f"{v}%","fontText",11,108,B-v*sc,0.5,"textMuted")
    for i,(nm,v0,v1) in enumerate(cats):
        t=0.4+0.15*i;c.blk("skeleton",X[i],TOPT,W,B-TOPT,t,op=0.7)
    c.blk("divider",100,B,790,1.5,0.4);c.blk("grid",100,B-1,790,1,0.4,op=0.35)
    pill_i=None
    for i,(nm,v0,v1) in enumerate(cats):
        t=0.9+0.2*i;h1=v1*sc;cx=X[i]+W/2;c.blk(cols[i],X[i],B-h1,W,h1,t)
        kf=[dict(atSec=t,mask=MU)]
        if v0==v1:kf.append(dict(atSec=t+0.7,mask=MF,easing="cubic-out"))
        else:
            r=v0/v1;kf+= [dict(atSec=2.0,mask=dict(x=0.5,y=round(1-r/2,4),width=1,height=round(r,4)),easing="cubic-out"),dict(atSec=2.5,mask=MF,easing="ease")]
        c.mkfs.append(dict(ov=len(c.ov)-1,kf=kf));bar_i=len(c.ov)-1
        if i!=hi:c.okf.append(dict(ov=bar_i,kf=[dict(atSec=3.6,opacity=1),dict(atSec=4.0,opacity=0.4)]))
        tcol="primary" if i==hi else "textDim"
        if v0==v1:
            c.tx_(f"{v1}%","fontHeavy",22,tcol,cx,B-h1-18,t+0.6);ti=len(c.tx)-1
        else:
            # label follows the bar top while it climbs 2.0 -> 2.5 s: v0 -> v0+1 -> v1 as separate texts with y keyframes
            y0=(B-v0*sc-18)/c.H;y1=(B-h1-18)/c.H;yy=lambda t:round(y0+(y1-y0)*(t-2.0)/0.5,4)
            c.tx_(f"{v0}%","fontHeavy",22,tcol,cx,B-v0*sc-18,t+0.6,2.2-(t+0.6));ti=len(c.tx)-1;c.tkf.append(dict(tx=ti,kf=[dict(atSec=2.0,y=yy(2.0)),dict(atSec=2.19,y=yy(2.19))],pos=True))
            c.tx_(f"{v0+1}%","fontHeavy",22,tcol,cx,B-v0*sc-18,2.2,0.15);c.tkf.append(dict(tx=len(c.tx)-1,kf=[dict(atSec=2.2,y=yy(2.2)),dict(atSec=2.34,y=yy(2.34))],pos=True))
            c.tx_(f"{v1}%","fontHeavy",22,tcol,cx,B-h1-18,2.35);ti2=len(c.tx)-1;c.tkf.append(dict(tx=ti2,kf=[dict(atSec=2.35,y=yy(2.35)),dict(atSec=2.5,y=yy(2.5))],pos=True))
            if i!=hi:c.tkf.append(dict(tx=ti2,kf=[dict(atSec=3.6,opacity=1),dict(atSec=4.0,opacity=0.45)]))
        if v0==v1 and i!=hi:c.tkf.append(dict(tx=ti,kf=[dict(atSec=3.6,opacity=1),dict(atSec=4.0,opacity=0.45)]))
        if i==hi:
            wl=c.w(nm,"fontStrong",15)+26;c.blk("primary",cx-wl/2,B+14,wl,24,3.6,op=1);c.mkfs.append(dict(ov=len(c.ov)-1,kf=[dict(atSec=3.6,mask=dict(x=0.5,y=0.5,width=0.02,height=1)),dict(atSec=4.0,mask=MF,easing="cubic-out")]))
        c.tx_(nm,"fontStrong",15,"text",cx,B+26,t+0.3);ci=len(c.tx)-1
        if i==hi:c.tkf.append(dict(tx=ci,kf=[dict(atSec=3.6,color=T["text"]),dict(atSec=4.0,color=T["onPrimary"])]))
        else:c.tkf.append(dict(tx=ci,kf=[dict(atSec=3.6,opacity=1),dict(atSec=4.0,opacity=0.45)]))
    return c
F={"dv16":dv16,"dv17":dv17,"dv18":dv18,"dv19":dv19,"dv20":dv20}
if __name__=="__main__":
    k=sys.argv[1];out=sys.argv[2] if len(sys.argv)>2 else ".";s=json.load(open(f"{HERE}/samples/{k}.json",encoding="utf-8"))[os.environ.get("DV_SET","A")]
    c=F[k](s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    for sv in c.svgs:open(f"{out}/{k}_{sv['name']}.svg","w",encoding="utf-8").write(sv["svg"].replace("<svg ",'<svg data-vn-reason="undrawable" ',1))
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,sweeps=c.sweeps,fades=c.fades,mkfs=getattr(c,"mkfs",[]),okf=getattr(c,"okf",[]),tkf=getattr(c,"tkf",[]),svgs=[{x:v for x,v in sv.items() if x!="svg"} for sv in c.svgs]),open(f"{out}/{k}.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print(k,len(c.ov),len(c.tx),len(c.svgs))
