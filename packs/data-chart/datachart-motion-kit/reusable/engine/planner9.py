# 9:16 planner. Layout is written in REFERENCE pixels (480x854) and scaled to the 540x960 canvas.
import json,math,sys,os
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
import planner as pl
from metrics import width
from dvlib import EASE,write
pl.W,pl.H=540,960
K=540/480
def S(em): return round(em*K/(2.53*540/960),2)   # VN font size from reference-px em
pl.S=S
class P9(pl.P):
    def block(s,role,x,y,w,h,t,op=1,grow=None,corner=None,name=None):
        return super().block(role,x*K,y*K,w*K,h*K,t,op,grow,corner,name)
    def text(s,content,fontrole,em,colrole,xc,yc,t,dur=None,name=None):
        font=s.T[fontrole] if fontrole in s.T else fontrole
        d=dict(content=content,font=font,fontSize=S(em),color=s.T[colrole] if colrole in s.T else colrole,x=round(xc*K/540,4),y=round(yc*K/960,4),atSec=round(t,2),durationSec=round(dur or pl.END-t,2))
        s.tx.append(dict(d=d,name=name,role=colrole)); return len(s.tx)-1
def head9(T,extra=""):
    import random
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 854" width="480" height="854"><defs><pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="{T["grid"]}" stroke-opacity="0.085" stroke-width="1"/></pattern>{extra}</defs><rect width="480" height="854" fill="{T["bg"]}"/><rect width="480" height="854" fill="url(#grid)"/>'
    pts=[(64,128),(256,224),(384,96),(416,420),(96,500),(352,640),(224,720),(40,300)]
    for i,(x,y) in enumerate(pts): s+=f'<circle cx="{x}" cy="{y}" r="2" fill="{T["grid"]}" opacity="0"><animate attributeName="opacity" values="0;0.5;0" dur="2.4s" begin="{0.3+i*0.45:.2f}s" repeatCount="indefinite"/></circle>'
    return s
BG=os.path.normpath(os.path.join(HERE,"..","..","backgrounds"))  # the background pictures are not parts to reuse: they live outside reusable/
def bg_files(T,tag):
    os.makedirs(BG,exist_ok=True)
    write(f"{BG}/bg9_grid_{tag}.svg",head9(T)+"</svg>")
    g=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 854" width="480" height="854"><defs><radialGradient id="bgr" cx="0.5" cy="0.25" r="0.9"><stop offset="0" stop-color="{T["glow"]}"/><stop offset="1" stop-color="{T["bg"]}"/></radialGradient></defs><rect width="480" height="854" fill="url(#bgr)"/><g fill="none" stroke="{T["line"]}" stroke-opacity="0.16" stroke-width="1.3"><path d="M-20 80 C 60 20 140 90 110 170 C 90 230 30 250 -20 230"/><path d="M-20 100 C 50 55 120 100 95 165 C 75 215 30 235 -20 215"/><path d="M500 790 C 420 840 350 790 380 730 C 400 690 450 680 500 690"/><path d="M500 770 C 430 815 360 775 385 728 C 405 696 450 690 500 702"/></g></svg>'
    write(f"{BG}/bg9_glow_{tag}.svg",g)
# ---- DV-02
def dv02(T,topic,data):
    p=P9(T); rows=data["rows"]; N=len(rows); THR=data["threshold"]
    mx=max(v for _,v in rows); MAXV=math.ceil(mx*1.06/2)*2; X0,TW=37,350
    ny=[275+69.5*i for i in range(N)]; by=[y+28 for y in ny]
    hi=[v>=THR for _,v in rows]
    order=[i for i in reversed(range(N)) if not hi[i]]; order2=[i for i in reversed(range(N)) if hi[i]]
    bg={}
    for k,i in enumerate(order): bg[i]=round(0.7+0.15*k,2)
    base=(0.7+0.15*(len(order)-1)+0.6) if order else 0.7
    for k,i in enumerate(order2): bg[i]=round(base+0.2*k,2)
    wa=p.w(topic["titleA"],"fontDisplay",31.5)
    p.lt(topic["titleA"],"fontDisplay",31.5,23,161,0.1,"text"); p.lt(topic["titleB"],"fontDisplay",31.5,23+wa+7.5,161,0.5,"primary")
    p.block("primary",23,190,127,25,3.1); p.text(topic["badge"],"fontHeavy",12,"onPrimary",23+63.5,202.5,3.1)
    for i in range(N): p.block("track",X0,by[i]-8,TW,16,0.5)
    for i,(n,v) in enumerate(rows):
        p.block("primary" if hi[i] else "neutral",X0,by[i]-8,round(v/MAXV*TW),16,bg[i],grow=(bg[i],round(bg[i]+1.1,2),"R"),corner=12)
    for i,(n,v) in enumerate(rows):
        t=bg[i]+0.1;c=ny[i]
        p.block("primary" if hi[i] else "badgeNeutral",X0,c-10,20,20,t); p.text(str(i+1),"fontHeavy",11,"onPrimary" if hi[i] else "textMuted",X0+10,c,t)
        fr="fontStrong" if hi[i] else "fontText"
        p.lt(n,fr,17.5,64,c,t,"text" if hi[i] else "textDim"); p.lt(f"{v}%",fr,18.3,406,by[i],bg[i]+1.0,"text" if hi[i] else "textDim")
    thx=X0+THR/MAXV*TW; top=ny[0]-20; bot=by[-1]+18
    p.block("primary",thx-0.75,top,1.5,bot-top,3.0,0.5); p.text(topic["thresholdLabel"],"fontStrong",11,"text",thx,top-12,3.0)
    return p
# ---- DV-03
def dv03(T,topic,data):
    p=P9(T); rows=data["rows"]; N=len(rows); CX=240; ys=[258+85.3*i for i in range(N)]
    SC=134/max(abs(v) for _,v in rows) if False else 6.95*19.2/max(abs(v) for _,v in rows); t0s=[round(1.2+0.8*i,2) for i in range(N)]; base=ys[-1]+49
    p.block("grid",107,base,267,1.2,0.9,0.25); p.block("primary",143,85,194,23,0.15)
    p.block("line",CX-0.7,203,1.4,base+4-203,0.5,0.85,grow=(0.5,1.4,"D"),name="axis"); p.block("line",CX-3.5,199.5,7,7,0.5,name="dot")
    p.text(topic["tag"],"fontHeavy",11.5,"onPrimary",CX,96.5,0.15); tem=min(30.5,30.5*440/p.w(topic["title"],"fontHeavy",30.5)); p.text(topic["title"],"fontHeavy",tem,"text",CX,138,0.0)
    p.lt(topic["left"],"fontHeavy",15.5,96,186,0.5,"primary"); p.rt(topic["right"],"fontHeavy",15.5,384,186,0.5,"secondary")
    p.text("‹","fontStrong",26,"primary",62,184,0.5); p.text("›","fontStrong",26,"secondary",418,184,0.5)
    for i,(n,v) in enumerate(rows):
        w=abs(v)*SC;y=ys[i]+1;t=t0s[i];lab=("+" if v>0 else "−")+f"{abs(v):g}"
        if v>0:
            p.block("secondary",CX,ys[i]-17,w,34,t+0.2,grow=(round(t+0.2,2),round(t+0.8,2),"R"),corner=0)
            p.rt(n,"fontText",19,CX-15,y,t,"text"); p.lt(lab,"fontHeavy",18.8,CX+w+11,y,t+0.7,"secondary")
        else:
            p.block("primary",CX-w,ys[i]-17,w,34,t+0.2,grow=(round(t+0.2,2),round(t+0.8,2),"L"),corner=0)
            p.lt(n,"fontText",19,CX+15,y,t,"text"); p.rt(lab,"fontHeavy",18.8,CX-w-11,y,t+0.7,"primary")
    return p
# ---- DV-04
def dv04(T,topic,data):
    p=P9(T); per=data["periods"]; ser=data["series"]; M=data["matrix"]; n=len(per)
    pitch=413/n; xs=[34+pitch*(i+0.5) for i in range(n)]; BOT=497; Hh=284; Wd=round(pitch*0.737)
    cols=[T["seg1"],T["seg2"],T["seg3"],T["primary"]]
    svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 854" width="480" height="854">'; labels=[]
    for i,x in enumerate(xs):
        t0=0.5+i*0.16;y=0;body=''
        for k in range(4):
            v=M[i][k];h=v/100*Hh;y-=h;c=cols[k]
            body+=f'<rect id="c{i}s{k}" x="{-Wd/2}" y="{y:.1f}" width="{Wd}" height="{h-1.5:.1f}" rx="2" fill="{c}">'
            if i<n-1:
                dc=T["primaryDim"] if k==3 else {0:T["seg2"],1:T["seg3"],2:T["track"]}[k]
                body+=f'<animate attributeName="fill" from="{c}" to="{dc}" begin="3.5s" dur="0.5s" fill="freeze"/>'
            body+='</rect>'
            if h>=26: labels.append((f"{v}%",x,BOT+y+h/2,t0+0.45,k==3))
        svg+=f'<g transform="translate({x:.1f} {BOT})"><g transform="scale(1 0)"><animateTransform attributeName="transform" type="scale" from="1 0" to="1 1" begin="{t0:.2f}s" dur="0.8s" fill="freeze" {EASE}/>{body}</g></g>'
    write(HERE+"/columns9_dv04.svg",svg+'</svg>')
    wa=p.w(topic["titleA"],"fontDisplay",30)
    p.lt(topic["titleA"],"fontDisplay",30,23,139,0.1,"text"); p.lt(topic["titleB"],"fontDisplay",30,23+wa+7,139,0.5,"primary")
    p.block("grid",35,BOT+1,413,1.2,0.6,0.3)
    lx=23;dots=["legendDot1","legendDot2","primary","legendDot3"]
    for j,si in enumerate([0,1,3,2]):
        nm=ser[si];w=p.w(nm,"fontStrong",10)+30
        p.block("legendBg",lx,166,w,20,0.3);p.block(dots[j],lx+8,173.5,6,6,0.3);p.lt(nm,"fontStrong",10,lx+19,176,0.3,"textDim");lx+=w+6
    for i,x in enumerate(xs): p.text(("'"+per[i][-2:]) if len(per[i])==4 and per[i].isdigit() else per[i],"fontStrong",11.5,"text",x,BOT+14,0.6+i*0.16)
    for lab,x,y,t,kr in labels: p.text(lab,"fontStrong",10.5,"onPrimary" if kr else "text",x,y,round(t,2))
    hv=M[-1][3]; items=[(ser[3],"fontText",17,"text"),(f"{hv}%","fontHeavy",55,"primary"),(f"{per[-1]} {topic['calloutNote']}","fontText",14,"textMuted")]
    tw=sum(p.w(a,b,c) for a,b,c,_ in items)+2*16; x=240-tw/2
    p.block("grid",34,545,412,1,3.4,0.25)
    for (a,b,c,col),yy in zip(items,(596,583,597)):
        p.lt(a,b,c,x,yy,3.5,col); x+=p.w(a,b,c)+16
    return p
# ---- DV-05
def dv05(T,topic,data):
    p=P9(T); X0,X1=36,362; N=len(data["focus"]); y0=205; sc=5.475
    path=lambda vals:[(X0+(X1-X0)*i/(N-1),y0+(-v)*sc) for i,v in enumerate(vals)]
    Hp=path(data["focus"]);Mp=path(data["ref"]); d=lambda q:"M"+" L".join(f"{x:.1f} {y:.1f}" for x,y in q)
    L=lambda q:sum(math.hypot(q[i+1][0]-q[i][0],q[i+1][1]-q[i][1]) for i in range(len(q)-1))+4
    ac=T["accent"]; sp=' calcMode="spline" keyTimes="0;1" keySplines="0.4 0.05 0.3 1"'
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 854" width="480" height="854"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{ac}" stop-opacity="0.22"/><stop offset="1" stop-color="{ac}" stop-opacity="0"/></linearGradient><clipPath id="rev"><rect x="20" y="190" width="0" height="480"><animate attributeName="width" from="0" to="440" begin="0.75s" dur="1.8s" fill="freeze"{sp}/></rect></clipPath></defs>'
    svg+=f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="1.3s" dur="1.2s" fill="freeze"/><path d="{d(Hp)} L{X1} 650 L{X0} 650Z" fill="url(#area)" clip-path="url(#rev)"/></g>'
    for nm,q,col,wd,op in (("ref",Mp,T["neutral"],1.5,0.85),("focus",Hp,ac,2.1,1)):
        l=L(q);svg+=f'<path id="{nm}" d="{d(q)}" fill="none" stroke="{col}" stroke-opacity="{op}" stroke-width="{wd}" stroke-linejoin="round" stroke-dasharray="{l:.0f}" stroke-dashoffset="{l:.0f}"><animate attributeName="stroke-dashoffset" from="{l:.0f}" to="0" begin="0.75s" dur="1.8s" fill="freeze"{sp}/></path>'
    write(HERE+"/lines9_dv05.svg",svg+'</svg>')
    for yy in (y0,y0+40*sc,y0+80*sc): p.block("grid",X0,yy,X1-X0,1,0.2,0.2)
    p.block("grid",X0,650,X1-X0,1.2,0.2,0.35)
    p.rt("0%","fontText",12,360,y0-10,0.2,"textDim"); p.rt("−40%","fontText",12,360,y0+40*sc-10,0.2,"textDim"); p.rt("−80%","fontText",12,360,y0+80*sc-10,0.2,"textDim")
    xs=data["x"]; p.lt(xs[0],"fontStrong",12.5,36,663,0.2,"text"); p.text(xs[1],"fontStrong",12.5,"text",199,663,0.2); p.rt(xs[2],"fontStrong",12.5,361,663,0.2,"text")
    ye=Hp[-1][1];yr=Mp[-1][1]; tw=max(56,p.w(topic["focus"],"fontStrong",12.5)+16)
    p.block("line",X1-3.5,yr-3.5,7,7,2.4);p.block("accent",X1-3.5,ye-3.5,7,7,2.4);p.block("tagDark",372,ye-11,tw,22,2.4)
    p.lt(topic["ref"],"fontStrong",12.5,378,yr,2.4,"text"); p.text(topic["focus"],"fontStrong",12.5,"accent",372+tw/2,ye,2.4)
    p.lt(topic["note"],"fontText",14.7,36,153,2.6,"text"); p.block("accent",39,575,2,62,2.9); p.lt(topic["cap"],"fontText",12.5,52,589,2.9,"textDim")
    end=-data["focus"][-1]; seq=[round(end*f) for f in (0.05,0.12,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,0.96,0.99)]
    fin=f"−{end:g}%"; wbig=p.w(fin,"fontHeavy",64); cx=45+wbig/2; t=1.2
    for v in seq: p.text(f"−{v}%","fontHeavy",64,"accent",cx,110,round(t,2),0.12,name="roll"); t+=0.12
    p.text(fin,"fontHeavy",64,"accent",cx,110,round(t,2),pl.END-t,name="roll")
    pre,suf=topic["capUnit"]; wc=p.w(f"{pre}{topic['capEnd']}{suf}","fontHeavy",30)
    for i,(f_,tt) in enumerate(zip([0,0.33,0.66,0.88,1.0],[2.9,3.02,3.14,3.26,3.46])):
        p.text(f"{pre}{topic['capEnd']*f_:.0f}{suf}","fontHeavy",30,"text",52+wc/2,613,tt,(pl.END-tt) if i==4 else 0.12,name="roll")
    return p
# ---- DV-06
def dv06(T,topic,data):
    p=P9(T); items=data["items"]; N=len(items); pre,suf=data["unit"]; tot=sum(v for _,v,_ in items)
    ys=[464+72.5*i for i in range(N)]; CX,CY,R,SW=240,288,99,22; C=2*math.pi*R
    def arc(start,length,color,t0,dur,anim=None):
        a=f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="{color}" stroke-width="{SW}" stroke-dasharray="0 {C:.1f}" stroke-dashoffset="{-start:.1f}" transform="rotate(-90 {CX} {CY})"><animate attributeName="stroke-dasharray" from="0 {C:.1f}" to="{max(length,1):.1f} {C:.1f}" begin="{t0}s" dur="{dur}s" fill="freeze" {EASE}/>'
        if anim:a+=f'<animate attributeName="stroke" from="{color}" to="{anim}" begin="2.3s" dur="0.5s" fill="freeze"/>'
        return a+'</circle>'
    sh=[v/tot for _,v,_ in items]; svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 854" width="480" height="854">'+f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="{T["ringTrack"]}" stroke-width="{SW}"/>'
    order=[0]+list(range(2,N))+([1] if N>1 else []);pos=0
    for k,i in enumerate(order):
        col=T["primary"] if i==0 else (T["secondary"] if i==1 else T["seg1"]);an=T["secondaryDim"] if i==1 else None
        svg+=arc(pos*C,sh[i]*C-4,col,[0.95,1.9,2.0,2.1][min(k,3)] if i!=1 else 1.3,1.5 if i==0 else 0.9,an);pos+=sh[i]
    write(HERE+"/ring9_donut.svg",svg+'</svg>')
    wa=p.w(topic["titleA"],"fontDisplay",30.9);wb=p.w(topic["titleB"],"fontDisplay",30.9);x0=240-(wa+7.2+wb)/2
    p.lt(topic["titleA"],"fontDisplay",30.9,x0,131,0.1,"text");p.lt(topic["titleB"],"fontDisplay",30.9,x0+wa+7.2,131,0.5,"primary")
    p.text(topic["center"],"fontText",12,"textDim",CX,306,0.4)
    p.block("surface",20,ys[0]-33.5,440,67,2.3);p.block("primary",20,ys[0]-33.5,3,67,2.3)
    for i in range(1,N): p.block("grid",20,ys[i]+36,440,1,1.0+0.2*i,0.15)
    dim=[]
    for i,(n,v,d) in enumerate(items):
        t=1.0+0.2*i;y=ys[i]
        a=p.block("cardIcon",41,y-11,22,22,t);b=p.block("primary",48,y-3,7,7,t);c=p.block("primary" if i==0 else "badgeNeutral",404,y-11,47,22,t+0.3)
        if i==0:p.block("subPill",65,y+8,72,12,t)
        t1=p.lt(n,"fontText",16,65,y-9 if i==0 else y,t,"text");t2=p.rt(f"{pre}{v}{suf}","fontHeavy",22,393,y,t+0.1,"text");t3=p.text(d,"fontHeavy",10.5,"onPrimary" if i==0 else "textMuted",427.5,y,t+0.3)
        if i==0:p.text(topic["note"],"fontStrong",8,"primary",101,y+14,t)
        if i>0:dim.append((a,b,c,t1,t2,t3))
    for a,b,c,t1,t2,t3 in dim:p.kf.append({"dim_overlays":[a,b,c],"dim_texts":[t1,t2,t3],"kf":[{"atSec":2.3,"opacity":1},{"atSec":2.8,"opacity":T["dim"]}]})
    fr=[0,0.03,0.1,0.2,0.35,0.55,0.75,0.9,0.97,0.99,1.0];ts=[0.45,1.0,1.1,1.2,1.3,1.4,1.5,1.6,1.7,1.8,1.9]
    fin=f"{pre}{tot:.1f}{suf}";
    for i,(f_,t) in enumerate(zip(fr,ts)):
        dur=(pl.END-t) if i==len(fr)-1 else (0.55 if i==0 else 0.1);txt=f"{pre}{tot*f_:.1f}{suf}" if i else f"{pre}{max(tot*0.001,0.1):.1f}{suf}"
        p.text(txt,"fontHeavy",34,"text",CX,CY-8,t,dur,name="roll")
    return p
# ---- DV-01
def dv01(T,topic,data):
    p=P9(T);(dA,vA),(dB,vB)=data["A"],data["B"];ratio=round(vA/vB);EM=108
    wA=p.w(dA,"fontHeavy",EM);wB=p.w(dB,"fontHeavy",EM);s=0.454
    p.block("primary",148,92,184,24,0.0);p.text(topic["tag"],"fontHeavy",13.5,"onPrimary",240,104,0.0)
    tem=min(28.5,28.5*440/p.w(topic["title"],"fontText",28.5)); p.text(topic["title"],"fontText",tem,"text",240,141,0.1)
    nA=p.text(dA,"fontHeavy",EM,"text",240,338,0.0,name="numA");nB=p.text(dB,"fontHeavy",EM,"primary",240,440,2.0,name="numB")
    fx=lambda x:round(x*K/540,4);fy=lambda y:round(y*K/960,4)
    p.kf.append({"target":"numA","kf":[{"atSec":1.4,"x":fx(240),"y":fy(338),"scale":1},{"atSec":2.0,"x":fx(240),"y":fy(262),"scale":1,"easing":"cubic"},{"atSec":3.2,"x":fx(240),"y":fy(262),"scale":1},{"atSec":3.8,"x":fx(42+wA*s/2),"y":fy(205),"scale":s,"easing":"cubic"}]})
    p.kf.append({"target":"numB","kf":[{"atSec":2.0,"x":fx(240),"y":fy(440),"scale":1},{"atSec":3.2,"x":fx(240),"y":fy(440),"scale":1},{"atSec":3.8,"x":fx(42+wB*s/2),"y":fy(335),"scale":s,"easing":"cubic"}]})
    p.text(topic["capA"],"fontHeavy",14,"textDim",240,401,0.2,3.0,name="capA")
    p.kf.append({"target":"capA","kf":[{"atSec":1.4,"x":fx(240),"y":fy(401),"opacity":1},{"atSec":2.0,"x":fx(240),"y":fy(336),"easing":"cubic"},{"atSec":3.0,"x":fx(240),"y":fy(336),"opacity":1},{"atSec":3.2,"opacity":0}]})
    p.text(topic["capB"],"fontHeavy",14,"primary",240,514,2.1,1.1,name="capB")
    p.rt(topic["rowA"],"fontText",17.5,438,223,3.6,"text");p.rt(topic["rowB"],"fontText",17.2,438,351,3.6,"text")
    bx,bw=40,398
    p.block("barLight",bx,238,bw,34,3.4,grow=(3.4,4.3,"R"),corner=8,name="bar");p.block("primary",bx,368,max(round(vB/vA*bw),10),33,3.7,grow=(3.7,4.3,"R"),corner=8,name="mini")
    for yy in (283,410):
        p.block("grid",bx,yy+3,bw,1,3.6,0.2)
        for k in (0,2,4,6,8,11): p.block("line",bx+bw/11*k,yy,1,6,3.6,0.35)
    for k in range(1,12): p.block("divider",bx+bw/12*k-1,238,2,34,3.4)
    p.block("primary",125,590,230,30,5.1);p.text(topic["ratioNote"],"fontHeavy",16.5,"onPrimary",240,605,5.1);p.text(topic["ratioSub"],"fontText",23,"text",240,640,5.5)
    seq=[max(1,round(ratio*f)) for f in (0.25,0.45,0.6,0.75,0.9)]+[ratio];t=3.95
    for i,v in enumerate(seq):
        last=i==len(seq)-1;p.text(f"{v}×","fontHeavy",134,"primary",240,500,round(t,2),(pl.END-t) if last else 0.12,name="roll");t+=0.12
    return p
BUILD={"dv01":dv01,"dv02":dv02,"dv03":dv03,"dv04":dv04,"dv05":dv05,"dv06":dv06}
if __name__=="__main__":
    chart,theme,ds=sys.argv[1:4]
    import themes; T=themes.load(theme);S_=json.load(open(f"{HERE}/samples/{chart}.json",encoding="utf-8"))[ds]
    import re; bg_files(T,re.sub(r"[^a-z0-9-]","-",theme.lower())); BUILD[chart](T,S_["topic"],S_["data"]).emit(f"{chart} 9:16 {ds}")
