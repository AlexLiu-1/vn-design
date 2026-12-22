# dv16 Top-k probability list, 9:16 (540x960). usage: DV_THEME=orange python3 -I planner9x_dv16.py <out_dir>
import json,sys,os
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from planner_ext import C,T,END
def dv16(topic,data):
    c=C("9x16");rows=data["rows"];c.sweeps=[];c.fades=[]
    wA=c.w("Next word after","fontText",20);wP=c.w(topic["phrase"],"fontDisplay",34)
    tot=18+24+10+wA+14+wP+34+8;x0=270-tot/2
    c.blk("badgeNeutral",x0,26,tot,56,0.1);c.blk("primary",x0+18,43,26,26,0.2)
    c.lt("Next word after","fontText",20,x0+52,55,0.2,"textMuted")
    px=x0+52+wA+14;c.blk("primary",px,36,wP+34,46,0.3);c.lt(topic["phrase"],"fontDisplay",34,px+17,60,0.3,"onPrimary")
    c.blk("card",36,100,468,780,0.4);c.lt(topic["title"],"fontHeavy",28,60,146,0.5,"text")
    c.blk("badgeNeutral",380,128,104,36,0.5);c.tx_(topic["tag"],"fontStrong",15,"textMuted",432,146,0.55)
    c.blk("divider",60,190,420,2,0.5)
    c.blk("surface",44,208,452,138,0.8)
    mx=100
    for i,(w,v) in enumerate(rows):
        yc=268+160*i;t=0.8+0.2*i;hot=i==0
        c.blk("primary" if hot else "cardIcon",60,yc-20,38,38,t);c.tx_(str(i+1),"fontHeavy",21,"onPrimary" if hot else "textMuted",79,yc-1,t)
        c.lt(w,"fontHeavy",44 if hot else 38,112,yc-2,t,"text" if hot else "textDim")
        c.blk("track",60,yc+52,420,8,t)
        c.blk("primary" if hot else "seg1",60,yc+52,max(6,round(420*v/mx)),8,t+0.2,grow=(t+0.2,t+1.0,"R"))
        if hot:
            tt=1.2
            for q in (0.35,0.7):c.rt(f"{round(v*q)}%","fontHeavy",58,478,yc-2,tt,"text",0.1);tt+=0.1
            c.rt(f"{v}%","fontHeavy",58,478,yc-2,tt,"text")
        else:c.rt(f"{v}%","fontHeavy",46,478,yc-2,t+0.6,"textDim")
    c.blk("primary",44,208,6,138,2.5)
    wv=c.w(f"{rows[0][1]}%","fontHeavy",58);cx=478-wv/2;cy=266
    c.svgs.append(dict(name="ring",atSec=2.5,frame=c.fr(cx-wv/2-12,cy-44,wv+24,88),svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {wv+24:.0f} 88" width="{wv+24:.0f}" height="88"><ellipse cx="{(wv+24)/2:.1f}" cy="44" rx="{wv/2+8:.1f}" ry="40" fill="none" stroke="{T["primary"]}" stroke-width="3"/></svg>'))
    c.fades.append(dict(svg=0,t0=2.5,t1=2.9))
    c.tx_(topic["note"],"fontStrong",21,"textMuted",270,846,3.0)
    return c
if __name__=="__main__":
    out=sys.argv[1];s=json.load(open(f"{HERE}/samples/dv16.json",encoding="utf-8"))["A"];c=dv16(s["topic"],s["data"]);os.makedirs(out,exist_ok=True)
    for sv in c.svgs:open(f"{out}/dv16_9x16_{sv['name']}.svg","w",encoding="utf-8").write(sv["svg"].replace("<svg ",'<svg data-vn-reason="undrawable" ',1))
    json.dump(dict(ov=c.ov,tx=c.tx,grows=c.grows,sweeps=c.sweeps,fades=c.fades,svgs=[{x:v for x,v in sv.items() if x!="svg"} for sv in c.svgs]),open(f"{out}/dv16_9x16.json","w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
    print(len(c.ov),len(c.tx),len(c.svgs))
