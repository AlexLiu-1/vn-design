import json,math,sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from metrics import width
from dvlib import EASE,write
HERE=os.path.dirname(os.path.abspath(__file__))
W,H=960,540;END=7.0
def S(em): return round(em/2.53,2)
class P:
    def __init__(s,theme): s.T=theme; s.ov=[]; s.tx=[]; s.kf=[]
    def f(s,x,y,w,h): return {"x":round(x/W,4),"y":round(y/H,4),"width":round(w/W,4),"height":round(h/H,4)}
    def block(s,role,x,y,w,h,t,op=1,grow=None,corner=None,name=None):
        d={"atSec":round(t,2),"durationSec":round(END-t,2),"color":s.T[role] if role in s.T else role,"frame":s.f(x,y,w,h)}
        if op<1:d["opacity"]=op
        s.ov.append(dict(d=d,grow=grow,corner=corner,name=name,role=role)); return len(s.ov)-1
    def text(s,content,fontrole,em,colrole,xc,yc,t,dur=None,name=None):
        font=s.T[fontrole] if fontrole in s.T else fontrole
        d=dict(content=content,font=font,fontSize=S(em),color=s.T[colrole] if colrole in s.T else colrole,x=round(xc/W,4),y=round(yc/H,4),atSec=round(t,2),durationSec=round(dur or END-t,2))
        s.tx.append(dict(d=d,name=name,role=colrole)); return len(s.tx)-1
    def w(s,text,fontrole,em): return width(text,s.T[fontrole],em)
    def lt(s,text,fontrole,em,xl,yc,t,col,name=None,dur=None): # left aligned
        return s.text(text,fontrole,em,col,xl+s.w(text,fontrole,em)/2,yc,t,dur,name)
    def rt(s,text,fontrole,em,xr,yc,t,col,name=None,dur=None):
        return s.text(text,fontrole,em,col,xr-s.w(text,fontrole,em)/2,yc,t,dur,name)
    def emit(s,title):
        print("="*10,title,"theme=",s.T["name"])
        plain=[o for o in s.ov if not o["grow"]]; grown=[o for o in s.ov if o["grow"]]
        print("OVERLAYS_PLAIN",json.dumps([o["d"] for o in plain],separators=(",",":")))
        print("OVERLAYS_GROW",json.dumps([o["d"] for o in grown],separators=(",",":")))
        for i,o in enumerate(grown): print("GROW",i,json.dumps(o["grow"]),"corner",o["corner"])
        for t in s.tx: print("TEXT",json.dumps(t["d"],ensure_ascii=False,separators=(",",":")),("#"+t["name"]) if t["name"] else "")
        for k in s.kf: print("KF",json.dumps(k,ensure_ascii=False,separators=(",",":")))
def grow_kf(g):
    t0,t1,dr=g
    if dr=="R": a={"x":0,"y":.5,"width":.02,"height":1}
    elif dr=="L": a={"x":1,"y":.5,"width":.02,"height":1}
    elif dr=="D": a={"x":.5,"y":0,"width":1,"height":.02}
    return [{"atSec":t0,"mask":a},{"atSec":t1,"easing":"cubic-out","mask":{"x":.5,"y":.5,"width":1,"height":1}}]
def roll(p,vals,fmt,t0,step,fontrole,em,col,xc,yc,final_until=END,kfs=False):
    t=t0
    for i,v in enumerate(vals):
        last=i==len(vals)-1
        p.text(fmt(v),fontrole,em,col,xc,yc,t,(final_until-t) if last else max(step,0.1),name="roll")
        t=round(t+step,2)
# ---------------- DV-02
def dv02(T,topic,data):
    p=P(T); rows=data["rows"]; N=len(rows); THR=data["threshold"]
    ys=[189+46.5*i for i in range(N)]; X0,TW=235,588
    mx=max(v for _,v in rows); MAXV=math.ceil(mx*1.06/2)*2
    hi=[v>=THR for _,v in rows]
    order=[i for i in reversed(range(N)) if not hi[i]]; order2=[i for i in reversed(range(N)) if hi[i]]
    begins={}
    for k,i in enumerate(order): begins[i]=round(0.7+0.15*k,2)
    base=(0.7+0.15*(len(order)-1)+0.6) if order else 0.7
    for k,i in enumerate(order2): begins[i]=round(base+0.2*k,2)
    a=p.lt(topic["titleA"],"fontDisplay",40.5,39,50,0.1,"text"); 
    wa=p.w(topic["titleA"],"fontDisplay",40.5); p.lt(topic["titleB"],"fontDisplay",40.5,39+wa+9.4,50,0.5,"primary")
    p.block("primary",772,40,150,26,3.1); p.text(topic["badge"],"fontHeavy",12,"onPrimary",847,53,3.1)
    for i,y in enumerate(ys): p.block("track",X0,y-9.5,TW,19,0.5)
    for i,(n,v) in enumerate(rows):
        p.block("primary" if hi[i] else "neutral",X0,ys[i]-9.5,round(v/MAXV*TW),19,begins[i],grow=(begins[i],round(begins[i]+1.1,2),"R"),corner=12)
    for i,(n,v) in enumerate(rows):
        t=begins[i]+0.1; c=ys[i]
        p.block("primary" if hi[i] else "badgeNeutral",62,c-10,20,20,t)
        p.text(str(i+1),"fontHeavy",13,"onPrimary" if hi[i] else "textMuted",72,c,t)
        fr="fontStrong" if hi[i] else "fontText"
        p.lt(n,fr,19,94,c+0.5,t,"text" if hi[i] else "textDim")
        p.lt(f"{v}%",fr,20,835,c+1,begins[i]+1.0,"text" if hi[i] else "textDim")
    thx=X0+THR/MAXV*TW
    top=ys[0]-29; bot=ys[-1]+19
    p.block("primary",thx-0.75,top,1.5,bot-top,3.0,0.5); p.text(topic["thresholdLabel"],"fontStrong",11,"text",thx,top-8,3.0)
    return p
# ---------------- DV-03
def dv03(T,topic,data):
    p=P(T); rows=data["rows"]; N=len(rows); CX=480
    ys=[193+54*i for i in range(N)]; SC=300/max(abs(v) for _,v in rows); t0s=[round(1.2+0.8*i,2) for i in range(N)]
    base=ys[-1]+26
    p.block("grid",137,base,686,1.2,0.9,0.25); p.block("primary",374,40,212,19,0.15)
    p.block("#FFFFFF",479.3,142,1.4,base+10-142,0.5,0.85,grow=(0.5,1.4,"D"),name="axis"); p.block("#FFFFFF",476.5,138.5,7,7,0.5,name="dot")
    p.text(topic["tag"],"fontHeavy",11,"onPrimary",480,49.5,0.15); p.text(topic["title"],"fontHeavy",40,"text",480,94,0.0)
    p.lt(topic["left"],"fontHeavy",16,154,131,0.5,"primary"); p.rt(topic["right"],"fontHeavy",16,801,131,0.5,"secondary")
    p.text("‹","fontStrong",32,"primary",86,128,0.5); p.text("›","fontStrong",32,"secondary",868,128,0.5)
    for i,(n,v) in enumerate(rows):
        w=abs(v)*SC; y=ys[i]+1; t=t0s[i]; lab=("+" if v>0 else "−")+f"{abs(v):g}"
        if v>0:
            p.block("secondary",CX,ys[i]-13,w,26,t+0.2,grow=(round(t+0.2,2),round(t+0.8,2),"R"),corner=0)
            p.rt(n,"fontText",22,CX-14,y,t,"text"); p.lt(lab,"fontHeavy",21,CX+w+16,y,t+0.7,"secondary")
        else:
            p.block("primary",CX-w,ys[i]-13,w,26,t+0.2,grow=(round(t+0.2,2),round(t+0.8,2),"L"),corner=0)
            p.lt(n,"fontText",22,CX+14,y,t,"text"); p.rt(lab,"fontHeavy",21,CX-w-16,y,t+0.7,"primary")
    return p
# ---------------- DV-01
def dv01(T,topic,data):
    p=P(T); (dA,vA),(dB,vB)=data["A"],data["B"]; ratio=round(vA/vB)
    wA=p.w(dA,"fontHeavy",111); wB=p.w(dB,"fontHeavy",111)
    left=480-(wA+110+wB)/2; cA=left+wA/2; cB=left+wA+110+wB/2
    sA,sB=0.64,0.56
    p.block("primary",396,47,168,18,0.0); p.text(topic["tag"],"fontHeavy",11,"onPrimary",480,56,0.0)
    p.text(topic["title"],"fontText",32,"text",480,95,0.1)
    nA=p.text(dA,"fontHeavy",111,"text",480,257,0.0,name="numA"); nB=p.text(dB,"fontHeavy",111,"primary",cB,257,2.0,name="numB")
    p.kf.append({"target":"numA","kf":[{"atSec":1.7,"x":round(480/W,4),"y":round(257/H,4),"scale":1},{"atSec":2.3,"x":round(cA/W,4),"y":round(257/H,4),"scale":1,"easing":"cubic"},{"atSec":3.2,"x":round(cA/W,4),"y":round(257/H,4),"scale":1},{"atSec":3.8,"x":round((73+wA*sA/2)/W,4),"y":round(182/H,4),"scale":sA,"easing":"cubic"}]})
    p.kf.append({"target":"numB","kf":[{"atSec":2.0,"x":round(cB/W,4),"y":round(257/H,4),"scale":1},{"atSec":3.2,"x":round(cB/W,4),"y":round(257/H,4),"scale":1},{"atSec":3.8,"x":round((73+wB*sB/2)/W,4),"y":round(327/H,4),"scale":sB,"easing":"cubic"}]})
    p.text(topic["capA"],"fontHeavy",15,"textDim",480,340,0.2,3.0,name="capA")
    p.kf.append({"target":"capA","kf":[{"atSec":1.7,"x":round(480/W,4),"y":round(340/H,4),"opacity":1},{"atSec":2.3,"x":round(cA/W,4),"y":round(340/H,4),"easing":"cubic"},{"atSec":3.0,"x":round(cA/W,4),"y":round(340/H,4),"opacity":1},{"atSec":3.2,"opacity":0}]})
    p.text(topic["capB"],"fontHeavy",15,"primary",cB,340,2.1,1.1,name="capB")
    p.rt(topic["rowA"],"fontText",20,535,192,3.6,"text"); p.rt(topic["rowB"],"fontText",20,541,345,3.6,"text")
    bw=470
    p.block("barLight",73,220,bw,40,3.4,grow=(3.4,4.3,"R"),corner=8,name="bar")
    mini=max(round(vB/vA*bw),10)
    p.block("primary",73,372,mini,38,3.7,grow=(3.7,4.3,"R"),corner=8,name="mini")
    p.block("grid",73,417,bw,1,3.6,0.2)
    for k in range(11): p.block("#FFFFFF",73+bw/10*k,414,1,6,3.6,0.35)
    for k in range(1,10): p.block("divider",73+bw/10*k-1,220,2,40,3.4)
    p.block("primary",640,350,170,24,5.1); p.text(topic["ratioNote"],"fontHeavy",13,"onPrimary",725,362,5.1)
    p.text(topic["ratioSub"],"fontText",21,"text",725,400,5.5)
    seq=[max(1,round(ratio*f)) for f in (0.25,0.45,0.6,0.75,0.9)]+[ratio]; t=3.95
    for i,v in enumerate(seq):
        last=i==len(seq)-1
        p.text(f"{v}×","fontHeavy",147,"primary",725,247,round(t,2),(END-t) if last else 0.12,name="roll")
        t+=0.12
    return p
# ---------------- DV-06
def dv06(T,topic,data):
    p=P(T); items=data["items"]; N=len(items); pre,suf=data["unit"]; tot=sum(v for _,v,_ in items)
    ys=[178+91*i for i in range(N)]
    # ring svg
    CX,CY,R,SW=200,262,112,26; C=2*math.pi*R
    def arc(start,length,color,t0,dur,anim=None):
        a=f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="{color}" stroke-width="{SW}" stroke-dasharray="0 {C:.1f}" stroke-dashoffset="{-start:.1f}" transform="rotate(-90 {CX} {CY})"><animate attributeName="stroke-dasharray" from="0 {C:.1f}" to="{max(length,1):.1f} {C:.1f}" begin="{t0}s" dur="{dur}s" fill="freeze" {EASE}/>'
        if anim: a+=f'<animate attributeName="stroke" from="{color}" to="{anim}" begin="2.3s" dur="0.5s" fill="freeze"/>'
        return a+'</circle>'
    sh=[v/tot for _,v,_ in items]; svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">'+f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="{T["ringTrack"]}" stroke-width="{SW}"/>'
    order=[0]+list(range(2,N))+([1] if N>1 else []); pos=0
    for k,i in enumerate(order):
        col=T["primary"] if i==0 else (T["secondary"] if i==1 else T["seg1"]); an=T["secondaryDim"] if i==1 else None
        svg+=arc(pos*C,sh[i]*C-4,col,[0.95,1.9,2.0,2.1][min(k,3)] if i!=1 else 1.3,1.5 if i==0 else 0.9,an); pos+=sh[i]
    svg+='</svg>'; write(HERE+"/ring_donut.svg",svg)
    p.lt(topic["titleA"],"fontDisplay",40.5,54,86,0.1,"text"); wa=p.w(topic["titleA"],"fontDisplay",40.5); p.lt(topic["titleB"],"fontDisplay",40.5,54+wa+9.4,86,0.5,"primary")
    p.text(topic["center"],"fontText",13,"textDim",CX,CY+36,0.4)
    p.block("surface",377,ys[0]-40,530,80,2.3); p.block("primary",377,ys[0]-40,3,80,2.3)
    for i in range(1,N): p.block("grid",377,ys[i]+44,530,1,1.0+0.2*i,0.15)
    dim=[]
    for i,(n,v,d) in enumerate(items):
        t=1.0+0.2*i;y=ys[i]
        a=p.block("cardIcon",392,y-11,22,22,t); b=p.block("primary",400,y-3,6,6,t); c=p.block("primary" if i==0 else "badgeNeutral",846,y-10,48,20,t+0.3)
        if i==0: p.block("subPill",428,y+8,76,12,t)
        t1=p.lt(n,"fontText",19,428,y-5 if i==0 else y+1,t,"text"); t2=p.rt(f"{pre}{v}{suf}","fontHeavy",31,832,y+1,t+0.1,"text"); t3=p.text(d,"fontHeavy",11,"onPrimary" if i==0 else "textMuted",870,y,t+0.3)
        if i==0: p.text(topic["note"],"fontStrong",8,"primary",466,y+14,t)
        if i>0: dim.append((a,b,c,t1,t2,t3))
    # dim keyframes recorded by overlay/text index
    for a,b,c,t1,t2,t3 in dim:
        p.kf.append({"dim_overlays":[a,b,c],"dim_texts":[t1,t2,t3],"kf":[{"atSec":2.3,"opacity":1},{"atSec":2.8,"opacity":T["dim"]}]})
    fr=[0,0.03,0.1,0.2,0.35,0.55,0.75,0.9,0.97,0.99,1.0]; ts=[0.45,1.0,1.1,1.2,1.3,1.4,1.5,1.6,1.7,1.8,1.9]
    for i,(f_,t) in enumerate(zip(fr,ts)):
        dur=(END-t) if i==len(fr)-1 else (0.55 if i==0 else 0.1)
        v=tot*f_; txt=f"{pre}{v:.1f}{suf}" if i else f"{pre}{max(tot*0.001,0.1):.1f}{suf}"
        p.text(txt,"fontHeavy",38,"text",CX,CY-3,t,dur,name="roll")
    return p
# ---------------- DV-05
def dv05(T,topic,data):
    p=P(T); X0,X1=59,768; N=len(data["focus"])
    def path(vals): return [(X0+(X1-X0)*i/(N-1),66+(-v)*4.2) for i,v in enumerate(vals)]
    Hp=path(data["focus"]); Mp=path(data["ref"])
    d=lambda q:"M"+" L".join(f"{x:.1f} {y:.1f}" for x,y in q)
    L=lambda q:sum(math.hypot(q[i+1][0]-q[i][0],q[i+1][1]-q[i][1]) for i in range(len(q)-1))+4
    ac=T["accent"]; sp=' calcMode="spline" keyTimes="0;1" keySplines="0.4 0.05 0.3 1"'
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{ac}" stop-opacity="0.22"/><stop offset="1" stop-color="{ac}" stop-opacity="0"/></linearGradient><clipPath id="rev"><rect x="40" y="60" width="0" height="380"><animate attributeName="width" from="0" to="780" begin="0.75s" dur="1.8s" fill="freeze"{sp}/></rect></clipPath></defs>'
    svg+=f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="1.3s" dur="1.2s" fill="freeze"/><path d="{d(Hp)} L{X1} 418 L{X0} 418Z" fill="url(#area)" clip-path="url(#rev)"/></g>'
    for nm,q,col,wd,op in (("ref",Mp,T["neutral"],1.6,0.85),("focus",Hp,ac,2.2,1)):
        l=L(q); svg+=f'<path id="{nm}" d="{d(q)}" fill="none" stroke="{col}" stroke-opacity="{op}" stroke-width="{wd}" stroke-linejoin="round" stroke-dasharray="{l:.0f}" stroke-dashoffset="{l:.0f}"><animate attributeName="stroke-dashoffset" from="{l:.0f}" to="0" begin="0.75s" dur="1.8s" fill="freeze"{sp}/></path>'
    write(HERE+"/lines_dv05.svg",svg+'</svg>')
    for y,lab in ((66,"0%"),(232,"−40%"),(402,"−80%")): p.block("grid",59,y,716,1,0.2,0.2)
    p.block("grid",59,418,716,1.2,0.2,0.35)
    p.text("0%","fontText",13,"textDim",338,60,0.2); p.rt("−40%","fontText",13,772,226,0.2,"textDim"); p.rt("−80%","fontText",13,772,396,0.2,"textDim")
    xs=data["x"]; p.lt(xs[0],"fontStrong",14,59,435,0.2,"text"); p.text(xs[1],"fontStrong",14,"text",426,435,0.2); p.rt(xs[2],"fontStrong",14,772,435,0.2,"text")
    ye=Hp[-1][1]; yr=Mp[-1][1]
    p.block("#FFFFFF",X1-3.5,yr-3.5,7,7,2.4); p.block("accent",X1-3.5,ye-3.5,7,7,2.4); p.block("tagDark",786,ye-14,64+ (len(topic["focus"])-6)*9,26,2.4)
    p.lt(topic["ref"],"fontStrong",15,786,yr-2,2.4,"text"); p.text(topic["focus"],"fontStrong",14,"accent",786+(64+(len(topic["focus"])-6)*9)/2,ye-1,2.4)
    p.rt(topic["note"],"fontText",17,898,142,2.6,"text"); p.block("accent",64,310,2,72,2.9); p.lt(topic["cap"],"fontText",14,78,321,2.9,"textDim")
    end=-data["focus"][-1]; seq=[round(end*f) for f in (0.05,0.12,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,0.96,0.99)]
    t=1.2
    for v in seq:
        p.text(f"−{v}%","fontHeavy",91,"accent",0.82*W,88,round(t,2),0.12,name="roll"); t+=0.12
    p.text(f"−{end:g}%","fontHeavy",91,"accent",0.82*W,88,round(t,2),END-t,name="roll")
    pre,suf=topic["capUnit"]; cs=[0,0.33,0.66,0.88,1.0]; ct=[2.9,3.02,3.14,3.26,3.46]
    for i,(f_,tt) in enumerate(zip(cs,ct)):
        v=topic["capEnd"]*f_; p.text(f"{pre}{v:.0f}{suf}","fontHeavy",40,"text",120,365,tt,(END-tt) if i==4 else 0.12,name="roll")
    return p
# ---------------- DV-04
def dv04(T,topic,data):
    p=P(T); per=data["periods"]; ser=data["series"]; M=data["matrix"]; P_=len(per)
    pitch=704/P_; xs=[59+pitch*(i+0.5) for i in range(P_)]; BOT=368; Hh=222; Wd=round(pitch*0.727)
    cols=[T["seg1"],T["seg2"],T["seg3"],T["primary"]]; dimc={T["seg1"]:"#"+"474A47",}
    svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">'; labels=[]
    for i,x in enumerate(xs):
        t0=0.5+i*0.16; y=0; body=''
        for k in range(4):
            v=M[i][k]; h=v/100*Hh; y-=h; c=cols[k]
            body+=f'<rect id="c{i}s{k}" x="{-Wd/2}" y="{y:.1f}" width="{Wd}" height="{h-1.5:.1f}" rx="2" fill="{c}">'
            if i<P_-1:
                dc=T["primaryDim"] if k==3 else {0:T["seg2"],1:T["seg3"],2:T["track"]}[k]
                body+=f'<animate attributeName="fill" from="{c}" to="{dc}" begin="3.5s" dur="0.5s" fill="freeze"/>'
            body+='</rect>'
            if h>=30: labels.append((f"{v}%",x,BOT+y+h/2,t0+0.45,k==3))
        svg+=f'<g transform="translate({x:.1f} {BOT})"><g transform="scale(1 0)"><animateTransform attributeName="transform" type="scale" from="1 0" to="1 1" begin="{t0:.2f}s" dur="0.8s" fill="freeze" {EASE}/>{body}</g></g>'
    write(HERE+"/columns_dv04.svg",svg+'</svg>')
    p.lt(topic["titleA"],"fontDisplay",40.5,54,50,0.1,"text"); wa=p.w(topic["titleA"],"fontDisplay",40.5); p.lt(topic["titleB"],"fontDisplay",40.5,54+wa+9.4,50,0.5,"primary")
    p.block("grid",60,369,720,1.2,0.6,0.3)
    lx=688; dots=["legendDot1","legendDot2","primary","legendDot3"]; order=[0,1,3,2]
    # legend order: US, Japan, highlight, Other => series idx 0,1,3,2
    for j,si in enumerate(order):
        nm=ser[si]; w=max(54,p.w(nm,"fontStrong",11)+30)
        p.block("legendBg",lx,76,w,22,0.3); p.block(dots[j],lx+8.5,83.5,7,7,0.3); p.lt(nm,"fontStrong",11,lx+21,87,0.3,"textDim"); lx+=w+6
    for i,x in enumerate(xs): p.text(per[i],"fontStrong",14,"text",x,BOT+20,0.6+i*0.16)
    for lab,x,y,t,kr in labels: p.text(lab,"fontStrong",13,"onPrimary" if kr else "text",x,y,round(t,2))
    last=per[-1]; hv=M[-1][3]
    p.block("primary",xs[-1]+Wd/2+14,205,1.5,85,3.5)
    cx=xs[-1]+Wd/2+28
    p.lt(ser[3],"fontText",12,cx,218,3.5,"text"); p.lt(f"{hv}%","fontHeavy",42,cx-2,249,3.5,"primary"); p.lt(f"{last} {topic['calloutNote']}","fontText",11,cx,280,3.5,"textMuted")
    return p
BUILD={"dv01":dv01,"dv02":dv02,"dv03":dv03,"dv04":dv04,"dv05":dv05,"dv06":dv06}
if __name__=="__main__":
    chart,theme,ds=sys.argv[1],sys.argv[2],sys.argv[3]
    T=json.load(open(f"{HERE}/theme_{theme}.json",encoding="utf-8")); S_=json.load(open(f"{HERE}/samples/{chart}.json",encoding="utf-8"))[ds]
    BUILD[chart](T,S_["topic"],S_["data"]).emit(f"{chart} {ds}")
