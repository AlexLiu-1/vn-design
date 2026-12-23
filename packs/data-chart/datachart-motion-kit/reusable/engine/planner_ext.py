# Extra charts dv07 (rose donut), dv08 (highlight card), dv09 (flow fan-out) for 16x9 and 9x16.
# usage: python3 -I planner_ext.py <dv07|dv08|dv09> <16x9|9x16> [out_dir]
import json,math,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from metrics import width
THEME=os.environ.get("DV_THEME","orange");T=json.load(open(HERE+f"/theme_{THEME}.json",encoding="utf-8"));END=7.0
class C:
    def __init__(s,asp):
        s.asp=asp;s.W,s.H=(960,540) if asp=="16x9" else (540,960)
        s.k=1/2.53 if asp=="16x9" else 1/(2.53*540/960)
        s.ov=[];s.tx=[];s.svgs=[];s.grows=[]
    def S(s,em):return round(em*s.k,2)
    def fr(s,x,y,w,h):return {"x":round(x/s.W,4),"y":round(y/s.H,4),"width":round(w/s.W,4),"height":round(h/s.H,4)}
    def w(s,t,f,em,ls=0):return width(t,T[f],em)+len(t)*ls*0.27*em
    def tx_(s,c,f,em,col,xc,yc,t,dur=None,**kw):
        d=dict(content=c,font=T[f],fontSize=s.S(em),color=T[col] if col in T else col,x=round(xc/s.W,4),y=round(yc/s.H,4),atSec=round(t,2),durationSec=round(dur or END-t,2));d.update(kw);s.tx.append(d)
    def lt(s,c,f,em,xl,yc,t,col,dur=None,**kw):s.tx_(c,f,em,col,xl+s.w(c,f,em,kw.get("letterSpacing",0))/2,yc,t,dur,**kw)
    def rt(s,c,f,em,xr,yc,t,col,dur=None,**kw):s.tx_(c,f,em,col,xr-s.w(c,f,em)/2,yc,t,dur,**kw)
    def blk(s,col,x,y,w,h,t,op=None,rot=None,grow=None):
        d={"atSec":round(t,2),"durationSec":round(END-t,2),"color":T[col] if col in T else col,"frame":s.fr(x,y,w,h)}
        if op:d["opacity"]=op
        if rot:d["rotation"]=rot
        s.ov.append(d)
        if grow:s.grows.append(dict(index=len(s.ov)-1,dir=grow[2],t0=grow[0],t1=grow[1]))
    def svg(s,name,t,x,y,w,h,body,vb=None):
        vb=vb or f"0 0 {w} {h}"
        s.svgs.append(dict(name=name,atSec=t,frame=s.fr(x,y,w,h),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{w}" height="{h}">{body}</svg>'))
    def roll(s,v,fmt,t0,f,em,col,xl,yc):
        seq=[round(v*q) for q in (0.2,0.4,0.6,0.8,0.93)]+[v];t=t0
        for i,x in enumerate(seq):
            last=i==len(seq)-1;s.lt(fmt(x),f,em,xl,yc,t,col,(END-t) if last else 0.1);t=round(t+0.1,2)
def arc(a0,a1,ri,ro):
    def p(a,r):a=math.radians(a);return (r*math.sin(a),-r*math.cos(a))
    x0,y0=p(a0,ro);x1,y1=p(a1,ro);x2,y2=p(a1,ri);x3,y3=p(a0,ri)
    return f"M{x0:.2f} {y0:.2f}A{ro} {ro} 0 0 1 {x1:.2f} {y1:.2f}L{x2:.2f} {y2:.2f}A{ri} {ri} 0 0 0 {x3:.2f} {y3:.2f}Z"
def dv07(asp,topic,data):
    c=C(asp);rows=data["rows"];mx=max(v for _,v in rows);v9=asp=="9x16"
    if not v9:
        CX,CY,k=656,245,1.0;tem=43;tx0=37;ty=(157,205);dv=(37,250,270);ne=52;ny=293;noteR=307;noteY=309;bar=(37,325,270,5);lab=(14,22);nbase=0
    else:
        CX,CY,k=270,500,0.8;tem=50;tx0=36;ty=(120,182);dv=(36,735,468);ne=84;ny=812;noteR=504;noteY=826;bar=(36,872,468,8);lab=(19,31)
    c.lt(topic["titleA"],"fontDisplay",tem,tx0,ty[0],0.1,"text")
    c.lt(topic["titleB1"],"fontDisplay",tem,tx0,ty[1],0.3,"text")
    c.lt(topic["titleB2"],"fontDisplay",tem,tx0+c.w(topic["titleB1"],"fontDisplay",tem)+tem*0.2,ty[1],0.3,"primary")
    c.blk("divider",dv[0],dv[1],dv[2],1.5,0.8)
    c.blk("track",bar[0],bar[1],bar[2],bar[3],2.4)
    c.blk("primary",bar[0],bar[1],round(bar[2]*data["headline"]/100),bar[3],2.6,grow=(2.6,3.4,"R"))
    c.roll(data["headline"],lambda x:f"{x}%",2.4,"fontHeavy",ne,"primary",tx0,ny)
    c.rt(topic["headlineNote"],"fontStrong",lab[0]+1,noteR,noteY,2.4,"text")
    cols=["primary","primaryDim","rose3","rose4","rose5"];RI=68;g=[f'<circle r="176" fill="none" stroke="{T["grid"]}" stroke-opacity="0.25" stroke-dasharray="3 5"/>']
    for i,(n,v) in enumerate(rows):
        a0=i*72-36+1.3;a1=i*72+36-1.3;ro=RI+v/mx*88;b=0.9+0.38*i
        g.append(f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="{b:.2f}s" dur="0.2s" fill="freeze"/><g><animateTransform attributeName="transform" type="scale" from="0.45" to="1" begin="{b:.2f}s" dur="0.55s" fill="freeze" calcMode="spline" keySplines="0.2 0.9 0.3 1" keyTimes="0;1"/><path d="{arc(a0,a1,RI,ro)}" fill="{T[cols[i]] if cols[i] in T else cols[i]}"/></g></g>')
        th=math.radians(i*72);rr=(ro+14)*k;P=(CX+rr*math.sin(th),CY-rr*math.cos(th));s_=math.sin(th);yc=P[1]-math.cos(th)*lab[1]*0.9
        hot=i<2;nc="textDim" if hot else "textMuted";vc="text" if hot else "textMuted";t=b+0.35
        if s_>0.3:c.lt(n,"fontText",lab[0],P[0],yc-lab[1]*.5,t,nc);c.lt(f"{v}%","fontHeavy",lab[1],P[0],yc+lab[1]*.5,t,vc)
        elif s_<-0.3:c.rt(n,"fontText",lab[0],P[0],yc-lab[1]*.5,t,nc);c.rt(f"{v}%","fontHeavy",lab[1],P[0],yc+lab[1]*.5,t,vc)
        else:c.tx_(n,"fontText",lab[0],nc,P[0],yc-lab[1]*.5,t);c.tx_(f"{v}%","fontHeavy",lab[1],vc,P[0],yc+lab[1]*.5,t)
    R=200*k
    c.svgs.append(dict(name="rose",atSec=0.0,frame=c.fr(CX-R,CY-R,2*R,2*R),svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 400 400" width="400" height="400">'+"".join(g)+f'<circle r="64" fill="{T["bg"]}"/></svg>'))
    c.centre=dict(atSec=0.1,frame=c.fr(CX-58*k,CY-58*k,116*k,116*k))
    c.svgs.append(dict(name="ring",atSec=0.5,frame=c.fr(CX-62*k,CY-62*k,124*k,124*k),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 124 124" width="124" height="124"><circle cx="62" cy="62" r="60" fill="none" stroke="{T["primary"]}" stroke-width="2.5"/></svg>'))
    return c
def dv08(asp,topic,data):
    c=C(asp);v9=asp=="9x16";l1,l2=data["line1"],data["line2"]
    if not v9:
        card=(35,87,566,313);tag=(67,130,22);tem=11;hl=(76,(241,286),30);sk=[(67,171,420),(67,191,343),(67,325,392),(67,345,248)];skh=9
        st=(640,138,277,160);bigem=118;pill=(714,312,132,32);pem=15;bigc=(778,218)
    else:
        card=(30,230,480,330);tag=(60,268,30);tem=15;hl=(66,(420,474),31);sk=[(60,330,380),(60,356,310),(60,522,360),(60,548,230)];skh=12
        st=(70,630,400,200);bigem=165;pill=(190,868,168,44);pem=21;bigc=(270,732)
    c.blk("card",*card,0.1)
    c.blk("cardIcon",tag[0],tag[1],tag[2],tag[2],0.4)
    c.lt(topic["tag"],"fontStrong",tem,tag[0]+tag[2]+10,tag[1]+tag[2]/2+1,0.4,"textMuted",letterSpacing=1)
    for i,(x,y,w) in enumerate(sk):c.blk("skeleton",x,y-skh/2,w,skh,0.5+0.1*i)
    for l,yc in zip((l1,l2),hl[1]):
        c.lt(l,"fontStrong",hl[2],hl[0],yc,0.3,"textMuted",0.9)
        c.lt(l,"fontStrong",hl[2],hl[0],yc,1.2,"onPrimary",backgroundColor=T["primary"])
    c.blk("stickerShadow",st[0]+2,st[1]+8,st[2],st[3],1.3,rot=-3);c.blk("primary",*st,1.3,rot=-3)
    c.tx_(data["big"],"fontHeavy",bigem,"onPrimary",bigc[0],bigc[1],1.45)
    c.blk("badgeNeutral",*pill,2.3)
    ic=pill[3]*0.62
    c.svg("arrow",2.3,pill[0]+pill[3]*0.2,pill[1]+(pill[3]-ic)/2,ic,ic,f'<circle cx="10" cy="10" r="10" fill="{T["primary"]}"/><path d="M10 15V6M6 9.5L10 5.5l4 4" fill="none" stroke="{T["onPrimary"]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',vb="0 0 20 20")
    c.lt(data["note"],"fontStrong",pem,pill[0]+pill[3]*0.2+ic+8,pill[1]+pill[3]/2+1,2.35,"text")
    ts=tag[2]*0.64
    c.svg("icon",0.4,tag[0]+(tag[2]-ts)/2,tag[1]+(tag[2]-ts)/2,ts,ts,f'<rect x="2" y="1.5" width="10" height="11" rx="1.5" fill="none" stroke="{T["primary"]}" stroke-width="1.4"/><path d="M5 9.5h4" stroke="{T["primary"]}" stroke-width="1.4" stroke-linecap="round"/>',vb="0 0 14 14")
    return c
def glyph(n,cx,cy,s):
    st=f'fill="none" stroke="{T["primary"]}" stroke-width="{1.5*s:.2f}" stroke-linecap="round" stroke-linejoin="round"'
    if n=="play":return f'<path d="M{cx-3*s} {cy-4*s}L{cx+4*s} {cy}L{cx-3*s} {cy+4*s}Z" {st}/>'
    if n=="bolt":return f'<path d="M{cx+1*s} {cy-5*s}L{cx-3*s} {cy+1*s}H{cx+1*s}L{cx-1*s} {cy+5*s}L{cx+4*s} {cy-1*s}H{cx}Z" {st}/>'
    if n=="mic":return f'<rect x="{cx-2.5*s}" y="{cy-5*s}" width="{5*s}" height="{7*s}" rx="{2.5*s}" {st}/><path d="M{cx-5*s} {cy+1*s}a{5*s} {5*s} 0 0 0 {10*s} 0M{cx} {cy+6*s}v{2*s}" {st}/>'
    return f'<path d="M{cx-5*s} {cy-4*s}h{10*s}a{1.5*s} {1.5*s} 0 0 1 {1.5*s} {1.5*s}v{5*s}a{1.5*s} {1.5*s} 0 0 1 {-1.5*s} {1.5*s}h{-6*s}l{-3*s} {2.5*s}v{-2.5*s}a{1.5*s} {1.5*s} 0 0 1 {-1.5*s} {-1.5*s}v{-5*s}a{1.5*s} {1.5*s} 0 0 1 {1.5*s} {-1.5*s}z" {st}/>'
def dv09(asp,topic,data):
    c=C(asp);rows=data["rows"];v9=asp=="9x16"
    if not v9:
        src=(46,190,252,107);ic=(62,226,34);tg=(107,227,9);sn=(107,251,28);ys=[131,205,280,355];SX,SY=298,242;RX=592;TX=643;tile=28;lem=20;CKx=891;DV=(592,913);s=1;ckr=10
        crv=lambda y:(SX,SY,RX-SX,y-SY,"R")
    else:
        src=(60,150,420,110);ic=(82,184,46);tg=(144,196,13);sn=(144,238,42);ys=[420,550,680,810];SX,SY=88,260;RX=172;TX=236;tile=44;lem=31;CKx=486;DV=(160,504);s=1.5;ckr=15
        crv=lambda y:(SX,SY,RX-SX,y-SY,"D")
    c.blk("card",*src,0.2);c.blk("primary",src[0],src[1],3,src[3],0.25);c.blk("primary",*ic[:2],ic[2],ic[2],0.4)
    c.lt(topic["tag"],"fontHeavy",tg[2],tg[0],tg[1],0.5,"primary",letterSpacing=1)
    c.lt(topic["source"],"fontDisplay",sn[2],sn[0],sn[1],0.5,"text")
    cx,cy=ic[0]+ic[2]/2,ic[1]+ic[2]/2;ss=ic[2]/34
    body=[f'<g opacity="0"><animate attributeName="opacity" to="1" begin="0.4s" dur="0.2s" fill="freeze"/>{glyph("mic",cx,cy,1.4*ss).replace(T["primary"],T["onPrimary"])}</g>']
    for i,(n,gl) in enumerate(rows):
        y=ys[i];t=0.9+0.8*i;sx,sy,dx,dy,d=crv(y)
        if d=="R":path=f"M0 0 C{dx*.55:.0f} 0 {dx*.45:.0f} {dy} {dx} {dy}";w,h=dx+4,max(abs(dy),1)+4;oy=min(sy,sy+dy);y0=oy;p0=(0,sy-oy);path=f"M0 {sy-oy} C{dx*.55:.0f} {sy-oy} {dx*.45:.0f} {y-oy} {dx} {y-oy}"
        else:path=f"M2 2 C2 {dy*.62:.0f} {dx*.22:.0f} {dy} {dx} {dy}";w,h=dx+4,dy+4;y0=sy
        c.svgs.append(dict(name=f"curve{i}",atSec=round(t,2),frame=c.fr(sx,y0,w,h),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><path d="{path}" fill="none" stroke="{T["primary"]}" stroke-width="{1.8*s:.1f}" stroke-linecap="round"/></svg>',dir=d,t0=round(t,2),t1=round(t+0.7,2)))
        c.lt(n,"fontStrong",lem,TX,y,t+0.45,"text")
        c.blk("divider",DV[0],y+tile*1.1,DV[1]-DV[0],1.5 if v9 else 1,t+0.45)
        tx0=RX+(13 if not v9 else -2)
        c.blk("cardIcon",TX-tile-10 if not v9 else RX-2,y-tile/2,tile,tile,t+0.4)
        gx=(TX-tile-10 if not v9 else RX-2)+tile/2
        body.append(f'<g opacity="0"><animate attributeName="opacity" to="1" begin="{t+0.4:.2f}s" dur="0.2s" fill="freeze"/>{glyph(gl,gx,y,s*tile/28)}</g>')
        body.append(f'<g opacity="0" transform="translate({CKx} {y})"><animate attributeName="opacity" to="1" begin="{t+1.0:.2f}s" dur="0.15s" fill="freeze"/><circle r="{ckr}" fill="{T["primary"]}"><animate attributeName="r" from="3" to="{ckr}" begin="{t+1.0:.2f}s" dur="0.3s" fill="freeze" calcMode="spline" keySplines="0.2 0.9 0.3 1" keyTimes="0;1"/></circle><path d="M{-4*ckr/10} {0.5*ckr/10}l{3*ckr/10} {3*ckr/10} {5*ckr/10} {-6*ckr/10}" fill="none" stroke="{T["onPrimary"]}" stroke-width="{2*ckr/10}" stroke-linecap="round" stroke-linejoin="round"/></g>')
    c.svgs.append(dict(name="icons",atSec=0.0,frame=c.fr(0,0,c.W,c.H),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {c.W} {c.H}" width="{c.W}" height="{c.H}">'+"".join(body)+'</svg>'))
    return c
F={"dv07":dv07,"dv08":dv08,"dv09":dv09}
def reason(name):return "group" if name=="icons" else "undrawable"  # the icons file holds several icons; the rest (ring, sectors, arrow, curves) VN cannot draw
if __name__=="__main__":
    k,asp=sys.argv[1],sys.argv[2];out=sys.argv[3] if len(sys.argv)>3 else "."
    s=json.load(open(f"{HERE}/samples/{k}.json",encoding="utf-8"))[os.environ.get("DV_SET","A")];c=F[k](asp,s["topic"],s["data"])
    os.makedirs(out,exist_ok=True)
    for sv in c.svgs:open(f"{out}/{k}_{asp}_{sv['name']}.svg","w",encoding="utf-8").write(sv["svg"].replace("<svg ",f'<svg data-vn-reason="{reason(sv["name"])}" ',1))  # why this is an SVG and not a VN item (vn-design svg audit)
    r=dict(ov=c.ov,tx=c.tx,grows=c.grows,svgs=[{x:v for x,v in sv.items() if x!="svg"} for sv in c.svgs],centre=getattr(c,"centre",None))
    json.dump(r,open(f"{out}/{k}_{asp}.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"));print(k,asp,len(c.ov),len(c.tx),len(c.svgs))
