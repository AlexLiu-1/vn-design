# dv15 radar with weak-spot callout, 9:16 portrait.
# usage: DV_THEME=orange python3 -I planner9x_dv15.py <out_dir>
import json,math,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from planner_ext import C,T,END
def dv15(topic,data):
    c=C("9x16");ax=data["axes"];N=len(ax);CX,CY,R=270,490,160;V=400;M=V/2
    tw=c.w(topic["tag"],"fontStrong",17,0.35)
    c.blk("badgeNeutral",36,72,tw+40,40,0.3);c.lt(topic["tag"],"fontStrong",17,56,92,0.35,"text",letterSpacing=0.35)
    A,B=topic["titleA"],topic["titleB"];em=74
    c.lt(A,"fontDisplay",em,36,178,0.1,"text");c.lt(B,"fontDisplay",em,36+c.w(A,"fontDisplay",em)+em*0.28,178,0.3,"primary")
    lo=min(range(N),key=lambda i:ax[i][1])
    c.blk("card",36,720,468,160,3.8);c.blk("alert",36,720,6,160,3.8)
    c.lt("LOWEST SCORE","fontHeavy",18,64,758,3.9,"alert",letterSpacing=1);c.lt(ax[lo][0],"fontStrong",46,64,830,3.9,"text")
    c.rt("/5","fontStrong",30,498,845,3.9,"textMuted");c.rt(f"{ax[lo][1]:.1f}","fontHeavy",76,498-c.w("/5","fontStrong",30)-4,820,3.9,"alert")
    def pt(i,r):a=math.radians(-90+360*i/N);return CX+r*math.cos(a),CY+r*math.sin(a)
    g=[]
    for k in (0.2,0.4,0.6,0.8,1.0):g.append('<polygon points="'+" ".join(f"{pt(i,R*k)[0]-CX+M:.1f},{pt(i,R*k)[1]-CY+M:.1f}" for i in range(N))+f'" fill="none" stroke="{T["grid"]}" stroke-opacity="{0.35 if k==1 else 0.18}" stroke-width="2"/>')
    for i in range(N):x,y=pt(i,R);g.append(f'<line x1="{M}" y1="{M}" x2="{x-CX+M:.1f}" y2="{y-CY+M:.1f}" stroke="{T["grid"]}" stroke-opacity="0.18" stroke-width="2"/>')
    vp=[pt(i,R*ax[i][1]/5) for i in range(N)]
    g.append(f'<g transform="translate({M} {M})"><g transform="scale(0.05)"><animateTransform attributeName="transform" type="scale" from="0.05" to="1" begin="0.5s" dur="0.9s" fill="freeze" calcMode="spline" keySplines="0.2 0.9 0.3 1" keyTimes="0;1"/><polygon points="{" ".join(f"{x-CX:.1f},{y-CY:.1f}" for x,y in vp)}" fill="{T["primary"]}" fill-opacity="0.22" stroke="{T["primary"]}" stroke-width="4" stroke-linejoin="round"/></g></g>')
    x,y=vp[lo];g.append(f'<g opacity="0"><animate attributeName="opacity" to="1" begin="1.9s" dur="0.3s" fill="freeze"/><circle cx="{x-CX+M:.1f}" cy="{y-CY+M:.1f}" r="34" fill="none" stroke="{T["alert"]}" stroke-width="4"/></g>')
    for i,(x,y) in enumerate(vp):
        col=T["alert"] if i==lo else T["primary"]
        g.append(f'<g opacity="0"><animate attributeName="opacity" to="1" begin="{1.3+0.1*i:.1f}s" dur="0.2s" fill="freeze"/><rect x="{x-CX+M-24:.1f}" y="{y-CY+M-16:.1f}" width="48" height="32" rx="8" fill="{col}"/></g>')
    c.svgs.append(dict(name="radar",atSec=1.7,frame=c.fr(CX-M,CY-M,V,V),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {V} {V}" width="{V}" height="{V}">'+"".join(g)+'</svg>'))
    c.fades=[dict(svg="radar",t0=1.7,t1=2.0)]
    for i,(n,v) in enumerate(ax):
        x,y=pt(i,R*v/5);lx,ly=pt(i,R+38)
        c.tx_(f"{v:.1f}","fontHeavy",19,"onPrimary",x,y,3.0+0.1*i)
        c.tx_(n,"fontStrong",27,"alert" if i==lo else "text",lx,ly,0.5+0.15*i)
    return c
if __name__=="__main__":
    out=sys.argv[1];s=json.load(open(f"{HERE}/samples/dv15.json",encoding="utf-8"))[os.environ.get("DV_SET","A")]
    c=dv15(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    for sv in c.svgs:open(f"{out}/dv15_9x16_{sv['name']}.svg","w",encoding="utf-8").write(sv["svg"].replace("<svg ",'<svg data-vn-reason="undrawable" ',1))
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,fades=c.fades,svgs=[{x:v for x,v in sv.items() if x!="svg"} for sv in c.svgs]),open(f"{out}/dv15_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print(len(c.ov),len(c.tx),len(c.svgs))
