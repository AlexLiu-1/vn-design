# Charts dv10-dv15 (16:9), replicated from a second reference batch: KPI row + share bar, stat grid,
# leaderboard cards, grouped columns, paired comparison bars, radar.
# usage: DV_THEME=orange python3 -I planner_new.py <dv10..dv15> [out_dir]
import json,math,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
import planner_ext as pe
from planner_ext import C,T,END,arc
def title(c,A,B,x,yc,em,t=0.1,col="primary"):
    c.lt(A,"fontDisplay",em,x,yc,t,"text");c.lt(B,"fontDisplay",em,x+c.w(A,"fontDisplay",em)+em*0.28,yc,t+0.2,col)
def dv10(topic,data):
    c=C("16x9");items=data["items"];X=[75,290,505,718];cols=["primary","accent","secondary","neutral"]
    title(c,topic["titleA"],topic["titleB"],60,108,40)
    mx=max(i[3] for i in items);tot=sum(i[3] for i in items)
    for k in (272,486,700):c.blk("divider",k,147,1.5,178,0.6)
    for i,(lab,big,unit,share) in enumerate(items):
        x=X[i];t=0.5+0.25*i;v=int(big)
        c.blk("cardIcon",x,165,28,28,t);c.tx_(lab[0],"fontHeavy",14,"primary",x+14,179,t)
        seq=[round(v*q) for q in (0.35,0.7)]+[v];tt=t+0.1
        for j,s in enumerate(seq):
            last=j==2;c.lt(str(s),"fontHeavy",72,x,240,round(tt,2),"text",(END-tt) if last else 0.1);tt+=0.1
        if unit:c.lt(unit,"fontHeavy",30,x+c.w(str(v),"fontHeavy",72)+4,251,t+0.3,"primary")
        c.lt(lab,"fontText",15,x,283,t+0.3,"textDim")
        c.blk("track",x,309,168,3,t+0.3);c.blk(cols[i],x,309,round(168*share/mx),3,t+0.4,grow=(t+0.4,t+1.1,"R"))
    xl=75
    for i,(lab,big,unit,share) in enumerate(items):
        c.blk(cols[i],xl,356,8,8,2.2);txt=f"{lab}";c.lt(txt,"fontText",13,xl+14,360,2.2,"textDim")
        w1=c.w(txt,"fontText",13);c.lt(f"{share}%","fontHeavy",13,xl+14+w1+7,360,2.2,"text");xl+=14+w1+7+c.w(f"{share}%","fontHeavy",13)+26
    x=75;W=810
    for i,(lab,big,unit,share) in enumerate(items):
        w=round(W*share/tot);c.blk(cols[i],x,378,w-2,14,2.3+0.25*i,grow=(2.3+0.25*i,2.9+0.25*i,"R"));x+=w
    return c
def dv11(topic,data):
    c=C("16x9");st=data["stats"]
    c.lt(topic["title"],"fontDisplay",44,72,75,0.1,"text")
    c.blk("badgeNeutral",736,60,152,28,0.5);c.lt(topic["tag"],"fontHeavy",12,750,74,0.55,"text",letterSpacing=1)
    c.blk("primary",846,64,36,20,0.5);c.tx_(topic["code"],"fontHeavy",12,"onPrimary",864,74,0.55)
    c.blk("divider",72,125,401,1.5,0.4);c.blk("divider",487,125,401,1.5,0.4)
    cells=[(80,162,215,271),(495,162,215,271),(80,322,372,431),(495,322,372,431)];bc=[None,"accent","secondary",None]
    for i,s in enumerate(st):
        x,ly,ny,by=cells[i];t=0.8+0.4*i
        c.lt(s[0],"fontText",17,x,ly,t,"textDim")
        # number rolls 0 -> final over the bar's grow window [t+0.4,t+1.2], same cubic-out curve as the bar
        import re;m=re.match(r"^(\D*)(\d+)(.*)$",s[1]);pre,v,suf=m.group(1),int(m.group(2)),m.group(3);ncol="primary" if i==0 else "text"
        c.lt(pre+"0"+suf,"fontHeavy",66,x,ny,t+0.1,ncol,round(0.4,2))
        for j in range(1,9):
            tj=round(t+0.4+0.1*j,2);nv=v if j==8 else round(v*(1-(1-j/8)**3))
            c.lt(pre+str(nv)+suf,"fontHeavy",66,x,ny,tj,ncol,(END-tj) if j==8 else 0.1)
        if s[2] is None:c.blk("neutral",x,by-1.5,34,3,t+0.3)
        else:
            c.blk("track",x,by-2.5,385,5,t+0.3);c.blk(bc[i] or "accent",x,by-2.5,round(385*s[2]),5,t+0.4,grow=(t+0.4,t+1.2,"R"))
    return c
def dv12(topic,data):
    # Leader card starts in the lower slot, its value rolls past the runner-up, then the two cards swap places.
    c=C("16x9");a,b=data["items"];dy=139;kfs=[]
    c.tx_(topic["titleA"]+" ","fontDisplay",40,"text",480-c.w(topic["titleB"],"fontDisplay",40)/2-6,103,0.1)
    c.lt(topic["titleB"],"fontDisplay",40,480-c.w(topic["titleA"]+" "+topic["titleB"],"fontDisplay",40)/2+c.w(topic["titleA"]+" ","fontDisplay",40),103,0.2,"primary")
    def move(o0,t0,sign):
        for i in range(o0[0],len(c.ov)):
            f=c.ov[i]["frame"];x=f["x"]+f["width"]/2;y=f["y"]+f["height"]/2
            kfs.append(dict(kind="ov",index=i,kf=[{"atSec":1.9,"x":round(x,4),"y":round(y+sign*dy/c.H,4)},{"atSec":2.6,"x":round(x,4),"y":round(y,4),"easing":"cubic"}]))
        for i in range(o0[1],len(c.tx)):
            d=c.tx[i];kfs.append(dict(kind="tx",index=i,kf=[{"atSec":1.9,"x":d["x"],"y":round(d["y"]+sign*dy/c.H,4)},{"atSec":2.6,"x":d["x"],"y":d["y"],"easing":"cubic"}]))
    def card(x,y,w,h,it,hot,t,em,right):
        c.blk("card",x,y,w,h,t)
        if hot:c.blk("primary",x,y,3,h,t+0.2)
        c.blk("cardIcon",x+29,y+h/2-19,38,38,t);c.tx_(it["name"][0],"fontHeavy",18,"primary" if hot else "textMuted",x+48,y+h/2,t)
        c.lt(it["name"],"fontHeavy",26 if hot else 24,x+78,y+h/2-9,t,"text" if hot else "textMuted")
        c.lt(it["sub"],"fontText",13,x+78,y+h/2+12,t,"textMuted")
        col="primary" if hot else "textMuted";T_=it["unit"]
        c.rt(T_,"fontHeavy",36,right,y+h/2+2,t,col);return c.w(T_,"fontHeavy",36)+4
    o0=(len(c.ov),len(c.tx))
    wt=card(193,291,616,112,b,False,0.3,24,781)
    c.rt(f"{b['value']:.1f}","fontHeavy",62,781-wt,291+56+2,0.3,"textMuted");c.rt(b["prefix"],"fontHeavy",32,781-wt-c.w(f"{b['value']:.1f}","fontHeavy",62)-4,291+56+4,0.3,"textMuted")
    move(o0,0.3,-1)
    o1=(len(c.ov),len(c.tx))
    wt=card(142,152,635,115,a,True,0.7,26,748)
    rs=len(c.tx);v=a["value"];fw=c.w(f"{v:.1f}","fontHeavy",62);t=1.1;ylow=(152+57+2+dy)
    for j,q in enumerate((0.2,0.4,0.6,0.8,0.93,1)):
        last=j==5;c.rt(f"{v*q:.1f}","fontHeavy",62,748-wt,ylow if not last else 152+57+2,round(t,2),"primary",(END-t) if last else 0.1);t+=0.1
    c.rt(a["prefix"],"fontHeavy",32,748-wt-fw-4,152+57+4,1.1,"primary")
    move(o1,0.7,+1)
    # the six roll items (all but the last) stay in the lower slot: drop their keyframes
    roll_idx=set(range(rs,rs+5))
    kfs=[k for k in kfs if not (k["kind"]=="tx" and k["index"] in roll_idx)]
    c.blk("primary",689,138,66,28,2.7);c.tx_(data["badge"],"fontHeavy",14,"onPrimary",722,152,2.75)
    c.kfs=kfs
    return c
def dv13(topic,data):
    c=C("16x9");g=data["groups"];s=data["series"]
    title(c,topic["titleA"],topic["titleB"],80,85,40)
    c.blk("seg2",80,119,14,5,0.4);c.lt(s[0],"fontText",14,100,121,0.4,"textDim");c.blk("primary",158,119,14,5,0.4);c.lt(s[1],"fontText",14,178,121,0.4,"textDim")
    c.blk("primary",753,98,125,34,2.8);c.tx_(topic["badge"],"fontHeavy",15,"onPrimary",815,115,2.85)
    c.blk("grid",100,197,760,1,0.5,op=0.25);c.blk("grid",100,372,760,1.5,0.5,op=0.5)
    cx=[218,480,741]
    for i,gr in enumerate(g):
        t=0.8+0.55*i;m=max(gr["a"],gr["b"]);ha=round(141*gr["a"]/m);hb=round(141*gr["b"]/m)
        c.blk("seg2",cx[i]-109,372-ha,104,ha,t,grow=(t,t+0.7,"U"));c.blk("primary",cx[i]+5,372-hb,104,hb,t+0.1,grow=(t+0.1,t+0.8,"U"))
        c.tx_(gr["fa"],"fontHeavy",19,"textMuted",cx[i]-57,372-ha-16,t+0.7);c.tx_(gr["fb"],"fontHeavy",19,"primary",cx[i]+57,372-hb-16,t+0.8)
        c.tx_(gr["label"],"fontText",17,"text",cx[i],397,t)
    return c
def dv14(topic,data):
    c=C("16x9");ms=data["metrics"]
    title(c,topic["titleA"],topic["titleB"],36,133,40)
    c.blk("neutral",778,140,9,9,0.6);c.lt(data["names"][0],"fontStrong",13,793,143,0.6,"text");c.blk("primary",856,140,9,9,0.6);c.lt(data["names"][1],"fontStrong",13,871,143,0.6,"text")
    for i,m in enumerate(ms):
        s=0.9+2.1*i;y0=188+108*i;mx=max(m["a"],m["b"]);u=m["unit"]
        c.lt(m["label"],"fontHeavy",21,43,y0+16,s,"text")
        for k,(v,col,dy) in enumerate(((m["a"],"neutral",0),(m["b"],"primary",36))):
            y=y0+dy;g0=s+0.3+0.7*k;c.blk("skeleton",233,y,568,26,s+0.2)
            c.blk(col,233,y,round(568*v/mx),26,g0,grow=(g0,g0+0.6,"R"))
            tt=g0+0.65
            if u=="%":c.rt(f"{v}%","fontHeavy",28,917,y+13,tt,"text")
            else:
                wu=c.w(u,"fontStrong",13);c.rt(u,"fontStrong",13,917,y+17,tt,"textMuted");c.rt(str(v),"fontHeavy",28,917-wu-5,y+13,tt,"text")
        tp=s+1.95
        c.blk("primary",43,y0+40,max(52,round(c.w(m["delta"],"fontHeavy",12)+14)),20,tp);c.lt(m["delta"],"fontHeavy",12,50,y0+50,tp,"onPrimary")
    return c
def dv15(topic,data):
    c=C("16x9");ax=data["axes"];N=len(ax);CX,CY,R=625,255,125
    c.blk("badgeNeutral",36,160,118,24,0.3);c.lt(topic["tag"],"fontStrong",12,58,172,0.35,"text")
    title(c,topic["titleA"],topic["titleB"],36,222,44)
    lo=min(range(N),key=lambda i:ax[i][1])
    c.blk("card",35,262,262,65,3.8);c.blk("alert",35,262,3,65,3.8)
    c.lt("LOWEST SCORE","fontHeavy",12,48,277,3.9,"alert",letterSpacing=1);c.lt(ax[lo][0],"fontStrong",18,48,305,3.9,"text")
    c.rt("/5","fontStrong",13,285,310,3.9,"textMuted");c.rt(f"{ax[lo][1]:.1f}","fontHeavy",24,285-c.w("/5","fontStrong",13)-2,303,3.9,"alert")
    c.blk("divider",320,435,602,1.5,0.5)
    def pt(i,r):a=math.radians(-90+360*i/N);return CX+r*math.cos(a),CY+r*math.sin(a)
    g=[]
    for k in (0.2,0.4,0.6,0.8,1.0):g.append('<polygon points="'+" ".join(f"{pt(i,R*k)[0]-CX+150:.1f},{pt(i,R*k)[1]-CY+150:.1f}" for i in range(N))+f'" fill="none" stroke="{T["grid"]}" stroke-opacity="{0.35 if k==1 else 0.18}" stroke-width="1"/>')
    for i in range(N):x,y=pt(i,R);g.append(f'<line x1="150" y1="150" x2="{x-CX+150:.1f}" y2="{y-CY+150:.1f}" stroke="{T["grid"]}" stroke-opacity="0.18"/>')
    vp=[pt(i,R*ax[i][1]/5) for i in range(N)]
    poly=" ".join(f"{x-CX+150:.1f},{y-CY+150:.1f}" for x,y in vp)
    g.append(f'<g transform="translate(150 150)"><g transform="scale(0.05)"><animateTransform attributeName="transform" type="scale" from="0.05" to="1" begin="0.5s" dur="0.9s" fill="freeze" calcMode="spline" keySplines="0.2 0.9 0.3 1" keyTimes="0;1"/><polygon points="{" ".join(f"{x-CX:.1f},{y-CY:.1f}" for x,y in vp)}" fill="{T["primary"]}" fill-opacity="0.22" stroke="{T["primary"]}" stroke-width="2.2" stroke-linejoin="round"/></g></g>')
    x,y=vp[lo];g.append(f'<g opacity="0"><animate attributeName="opacity" to="1" begin="1.9s" dur="0.3s" fill="freeze"/><circle cx="{x-CX+150:.1f}" cy="{y-CY+150:.1f}" r="19" fill="none" stroke="{T["alert"]}" stroke-width="2.4"/></g>')
    for i,(x,y) in enumerate(vp):
        col=T["alert"] if i==lo else T["primary"]
        g.append(f'<g opacity="0"><animate attributeName="opacity" to="1" begin="{1.3+0.1*i:.1f}s" dur="0.2s" fill="freeze"/><rect x="{x-CX+150-15:.1f}" y="{y-CY+150-10:.1f}" width="30" height="20" rx="5" fill="{col}"/></g>')
    c.svgs.append(dict(name="radar",atSec=1.7,frame=c.fr(CX-150,CY-150,300,300),svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300">'+"".join(g)+'</svg>'))
    for i,(n,v) in enumerate(ax):
        x,y=pt(i,R*v/5);lx,ly=pt(i,R+36)
        c.tx_(f"{v:.1f}","fontHeavy",13,"onPrimary",x,y,3.0+0.1*i)
        c.tx_(n,"fontStrong",19,"alert" if i==lo else "text",lx,ly,0.5+0.15*i)
    return c
F={"dv10":dv10,"dv11":dv11,"dv12":dv12,"dv13":dv13,"dv14":dv14,"dv15":dv15}
if __name__=="__main__":
    k=sys.argv[1];out=sys.argv[2] if len(sys.argv)>2 else ".";s=json.load(open(f"{HERE}/samples/{k}.json",encoding="utf-8"))[os.environ.get("DV_SET","A")]
    c=F[k](s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    for sv in c.svgs:open(f"{out}/{k}_{sv['name']}.svg","w",encoding="utf-8").write(sv["svg"].replace("<svg ",'<svg data-vn-reason="undrawable" ',1))
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,kfs=getattr(c,"kfs",[]),svgs=[{x:v for x,v in sv.items() if x!="svg"} for sv in c.svgs]),open(f"{out}/{k}.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print(k,len(c.ov),len(c.tx),len(c.svgs))
