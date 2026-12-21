"""Render the two end-page overlays (animated WebP with alpha) of the steps-motion-voiceover pack.

Usage: python render_end.py <font folder> <output folder> [<check folder>]

<font folder> must hold Inter-Bold.ttf and Inter-Medium.ttf. The output files are
bookmark-draw-fill.webp and comment-pill-typing-posted.webp (plus bookmark_last.png).
With <check folder>, contact sheets (chk_bm.png, chk_st.png) are written there too.
The sample words drawn into the overlays ("VN", "Full setup guide", "Add a comment...",
"Post", "Posted") are in the code below: change them for another topic.
"""
import math, random, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
if len(sys.argv) not in (3, 4):
    sys.exit(__doc__)
D=sys.argv[1].rstrip("/\\")+"/"
OUT=sys.argv[2].rstrip("/\\")+"/"
CHECK=sys.argv[3].rstrip("/\\")+"/" if len(sys.argv)==4 else None
TERRA=(212,104,72); INK=(30,26,23)
F=lambda n,s: ImageFont.truetype(D+n,s)
random.seed(7)
def ease_out(t): return 1-(1-t)**3
def clamp(t): return max(0.0,min(1.0,t))
FPS=30

# ---------- bookmark (480x480 canvas, 2.76 s) ----------
def bookmark_frames(total=2.76):
    W=H=480; cx,cy=240,240; w,h=160,245; x0,y0=cx-w//2,cy-h//2
    n=12  # notch depth
    pts=[(x0,y0),(x0+w,y0),(x0+w,y0+h),(cx,y0+h-62),(x0,y0+h),(x0,y0)]
    segs=[]; L=0
    for a,b in zip(pts,pts[1:]):
        l=math.dist(a,b); segs.append((a,b,l)); L+=l
    def partial(p):
        target=L*p; out=[pts[0]]; acc=0
        for a,b,l in segs:
            if acc+l<=target: out.append(b); acc+=l
            else:
                t=(target-acc)/l; out.append((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)); break
        return out
    shape=Image.new("L",(W,H),0); ImageDraw.Draw(shape).polygon(pts[:-1],fill=255)
    parts=[(random.uniform(0,2*math.pi),random.uniform(120,190),random.uniform(3,7)) for _ in range(14)]
    frames=[]
    for i in range(int(total*FPS)):
        t=i/FPS; im=Image.new("RGBA",(W,H),(0,0,0,0)); d=ImageDraw.Draw(im)
        draw_p=clamp((t-0.1)/0.40); fill_p=clamp((t-0.5)/0.18); solid=clamp((t-0.68)/0.08)
        if fill_p>0:
            fy=y0+h-(h*ease_out(fill_p))
            fl=Image.new("RGBA",(W,H),TERRA+(255,)); mask=Image.new("L",(W,H),0)
            ImageDraw.Draw(mask).rectangle([0,fy,W,H],fill=255)
            from PIL import ImageChops
            mask=ImageChops.multiply(mask,shape); im.paste(fl,(0,0),mask)
        col=tuple(int(INK[k]+(TERRA[k]-INK[k])*solid) for k in range(3))
        if draw_p>0:
            pl=partial(draw_p)
            d.line(pl,fill=col+(255,),width=14,joint="curve")
            for p in (pl[0],pl[-1]): d.ellipse([p[0]-7,p[1]-7,p[0]+7,p[1]+7],fill=col+(255,))
        if solid>=1:  # solid fill when finished
            im.paste(Image.new("RGBA",(W,H),TERRA+(255,)),(0,0),shape)
        if 0.72<t<0.95: # top highlight
            a=int(255*(1-abs((t-0.83)/0.12)))
            d.line([(x0+14,y0+14),(x0+w-14,y0+14)],fill=(255,255,255,max(0,min(255,a))),width=6)
        if t>0.72: # particles
            pt=clamp((t-0.72)/0.6)
            for ang,dist,r in parts:
                rr=r*(1-pt*0.6); px=cx+math.cos(ang)*(100+dist*ease_out(pt)); py=cy+math.sin(ang)*(120+dist*ease_out(pt))
                al=int(255*(1-pt)); d.ellipse([px-rr,py-rr,px+rr,py+rr],fill=TERRA+(al,))
        frames.append(im)
    return frames

# ---------- comment stack (1080x960 canvas, 3.0 s) ----------
def rrect(d,box,r,fill): d.rounded_rectangle(box,radius=r,fill=fill)
def stack_frames(total=3.0):
    W,H=1080,960; frames=[]
    pill_c=(540,211); pw,ph=420,200
    row_c=(540,422); rw,rh=590,72
    card_c=(540,547); 
    dots=[(random.uniform(0,2*math.pi),random.uniform(190,330),random.uniform(3,6)) for _ in range(16)]
    conf=[(random.uniform(-1.2,0.4),random.uniform(30,110),random.choice([(220,60,70),(240,140,150),(240,180,60),(90,170,110)])) for _ in range(14)]
    big=F("Inter-Bold.ttf",150); small=F("Inter-Medium.ttf",24); smallb=F("Inter-Bold.ttf",24); cardf=F("Inter-Bold.ttf",27)
    for i in range(int(total*FPS)):
        t=i/FPS; im=Image.new("RGBA",(W,H),(0,0,0,0))
        # pill pop
        pp=clamp((t-0.0)/0.45)
        if pp>0:
            if pp<0.6: sc=0.25+(1.12-0.25)*ease_out(pp/0.6)
            else: sc=1.12-0.12*ease_out((pp-0.6)/0.4)
            op=clamp(pp/0.3)
            w2,h2=int(pw*sc),int(ph*sc)
            layer=Image.new("RGBA",(w2+160,h2+160),(0,0,0,0)); ld=ImageDraw.Draw(layer)
            sh=Image.new("RGBA",layer.size,(0,0,0,0)); ImageDraw.Draw(sh).rounded_rectangle([80,80+int(16*sc),80+w2,80+h2+int(16*sc)],radius=int(46*sc),fill=(212,104,72,120))
            sh=sh.filter(ImageFilter.GaussianBlur(26)); layer=Image.alpha_composite(layer,sh); ld=ImageDraw.Draw(layer)
            rrect(ld,[80,80,80+w2,80+h2],int(46*sc),TERRA+(255,))
            # text
            fnt=F("Inter-Bold.ttf",int(150*sc)); tb=ld.textbbox((0,0),"VN",font=fnt)
            tx=80+(w2-(tb[2]-tb[0]))//2-tb[0]; ty=80+(h2-(tb[3]-tb[1]))//2-tb[1]
            ld.text((tx,ty),"VN",font=fnt,fill=(255,255,255,255))
            # shine sweeps
            for s0 in (1.05,2.3):
                sp=clamp((t-s0)/0.4)
                if 0<sp<1:
                    band=Image.new("RGBA",layer.size,(0,0,0,0)); bd=ImageDraw.Draw(band)
                    bx=int(80-120+(w2+240)*sp)
                    bd.polygon([(bx,80),(bx+70,80),(bx+30,80+h2),(bx-40,80+h2)],fill=(255,255,255,120))
                    band=band.filter(ImageFilter.GaussianBlur(10))
                    m=Image.new("L",layer.size,0); ImageDraw.Draw(m).rounded_rectangle([80,80,80+w2,80+h2],radius=int(46*sc),fill=255)
                    from PIL import ImageChops
                    a=ImageChops.multiply(band.split()[3],m); band.putalpha(a); layer=Image.alpha_composite(layer,band)
            if op<1:
                a=layer.split()[3].point(lambda v:int(v*op)); layer.putalpha(a)
            im.alpha_composite(layer,(pill_c[0]-layer.size[0]//2,pill_c[1]-layer.size[1]//2))
            d=ImageDraw.Draw(im)
            if t>0.2:
                pt=clamp((t-0.2)/0.9)
                for ang,dist,r in dots:
                    px=pill_c[0]+math.cos(ang)*(210+dist*0.3*pt); py=pill_c[1]+math.sin(ang)*(110+dist*0.3*pt)
                    al=int(200*(1-pt)); d.ellipse([px-r,py-r,px+r,py+r],fill=TERRA+(al,))
        # comment row
        rp=clamp((t-0.45)/0.25)
        if rp>0:
            layer=Image.new("RGBA",(rw+80,rh+80),(0,0,0,0)); ld=ImageDraw.Draw(layer)
            sh=Image.new("RGBA",layer.size,(0,0,0,0)); ImageDraw.Draw(sh).rounded_rectangle([40,48,40+rw,48+rh],radius=36,fill=(80,50,40,60)); sh=sh.filter(ImageFilter.GaussianBlur(14)); layer=Image.alpha_composite(layer,sh); ld=ImageDraw.Draw(layer)
            rrect(ld,[40,40,40+rw,40+rh],36,(255,255,255,255))
            ld.ellipse([40+14,40+12,40+14+48,40+12+48],fill=(222,138,116,255))
            typed="" if t<0.85 else ("V" if t<1.1 else "VN")
            if typed: ld.text((40+80,40+rh//2),typed,font=smallb,fill=INK+(255,),anchor="lm")
            else: ld.text((40+80,40+rh//2),"Add a comment…",font=small,fill=(160,152,148,255),anchor="lm")
            if t<1.35:
                ld.text((40+rw-24,40+rh//2),"Post",font=smallb if t>=1.1 else small,fill=(TERRA if t>=1.1 else (190,184,180))+(255,),anchor="rm")
            else:
                ld.ellipse([40+rw-150,40+rh//2-14,40+rw-122,40+rh//2+14],fill=(52,160,92,255))
                ld.line([(40+rw-144,40+rh//2),(40+rw-138,40+rh//2+6),(40+rw-128,40+rh//2-6)],fill=(255,255,255,255),width=4)
                ld.text((40+rw-24,40+rh//2),"Posted",font=smallb,fill=(52,160,92,255),anchor="rm")
            op=rp; layer.putalpha(layer.split()[3].point(lambda v:int(v*op)))
            im.alpha_composite(layer,(row_c[0]-layer.size[0]//2,row_c[1]-layer.size[1]//2+int(14*(1-rp))))
            d=ImageDraw.Draw(im)
            if t>1.35:
                cp=clamp((t-1.35)/0.6)
                for dx,dy,col in conf:
                    px=row_c[0]+rw//2-110+dx*140*ease_out(cp); py=row_c[1]-dy*ease_out(cp)+40*cp*cp
                    d.rectangle([px-4,py-4,px+4,py+4],fill=col+(int(255*(1-cp)),))
        # card
        cp2=clamp((t-1.9)/0.3)
        if cp2>0:
            layer=Image.new("RGBA",(rw+80,rh+80),(0,0,0,0))
            sh=Image.new("RGBA",layer.size,(0,0,0,0)); ImageDraw.Draw(sh).rounded_rectangle([40,48,40+rw,48+rh],radius=24,fill=(80,50,40,60)); sh=sh.filter(ImageFilter.GaussianBlur(14)); layer=Image.alpha_composite(layer,sh); ld=ImageDraw.Draw(layer)
            rrect(ld,[40,40,40+rw,40+rh],24,(255,255,255,255))
            ld.polygon([(40+34,40+14),(40+22,40+rh//2+4),(40+32,40+rh//2+4),(40+26,40+rh-14),(40+44,40+rh//2-6),(40+34,40+rh//2-6),(40+40,40+14)],fill=TERRA+(255,))
            ld.text((40+70,40+rh//2),"Full setup guide",font=cardf,fill=INK+(255,),anchor="lm")
            op=cp2; layer.putalpha(layer.split()[3].point(lambda v:int(v*op)))
            im.alpha_composite(layer,(card_c[0]-layer.size[0]//2,card_c[1]-layer.size[1]//2+int(18*(1-cp2))))
        frames.append(im)
    return frames

def save(frames,name):
    frames[0].save(OUT+name,save_all=True,append_images=frames[1:],duration=int(1000/FPS),loop=0,quality=90,alpha_quality=100,method=4)
bm=bookmark_frames(); save(bm,"bookmark-draw-fill.webp"); bm[-1].save(OUT+"bookmark_last.png")
st=stack_frames(); save(st,"comment-pill-typing-posted.webp")
# contact sheets to check
def sheet(fr,idx,name,scale):
    sel=[fr[i] for i in idx]; w,h=sel[0].size; w2,h2=int(w*scale),int(h*scale)
    bgc=Image.new("RGBA",(w2*len(sel),h2),(240,234,229,255))
    for k,f in enumerate(sel):
        bgc.alpha_composite(f.resize((w2,h2)),(k*w2,0))
    bgc.convert("RGB").save(CHECK+name)
if CHECK:
    sheet(bm,[3,8,13,17,20,22,26,32,40,60],"chk_bm.png",0.4)
    sheet(st,[3,9,14,20,28,36,44,60,75,88],"chk_st.png",0.25)
print(len(bm),len(st))
