import numpy as np, math
from PIL import Image, ImageDraw, ImageFont
rng=np.random.default_rng(7); W,H=480,222; FY=86
A=np.zeros((H,W,3)); G=np.tile(np.arange(H)[:,None],(1,W)).astype(float); E=np.zeros((H,W,3))
Hh=np.zeros((H,W)) # height above ground
yy,xx=np.mgrid[0:H,0:W].astype(float)
def hx(s): return np.array([int(s[i:i+2],16) for i in (0,2,4)],float)
def ramp(*c): return np.array([hx(x) for x in c])
def noise(sx,sy,seed=0):
    r=np.random.default_rng(seed); g=r.random((int(H/sy)+3,int(W/sx)+3))
    u=xx/sx; v=yy/sy; i=v.astype(int); j=u.astype(int); fu=u-j; fv=v-i
    fu=fu*fu*(3-2*fu); fv=fv*fv*(3-2*fv)
    return (g[i,j]*(1-fu)+g[i,j+1]*fu)*(1-fv)+(g[i+1,j]*(1-fu)+g[i+1,j+1]*fu)*fv
N1=noise(9,2,1)*.6+noise(3,1,2)*.4; N2=noise(5,5,3)*.5+noise(2,2,4)*.5; N3=noise(2,7,5)*.6+noise(1.5,3,6)*.4
def put(m,col,g=None):
    A[m]=col[m] if isinstance(col,np.ndarray) and col.ndim==3 else col
    E[m]=0
    if g is not None: G[m]=g; Hh[m]=np.maximum(0,g-yy[m])
def rmp(R,v): return R[np.clip((v*len(R)).astype(int),0,len(R)-1)]
def rect(x0,y0,x1,y1): return (xx>=x0)&(xx<x1)&(yy>=y0)&(yy<y1)
def poly(p):
    im=Image.new('1',(W,H)); ImageDraw.Draw(im).polygon([tuple(q) for q in p],fill=1); return np.array(im)
def sweep(pts,R,g,seed=0,amb=.12,tex=N2,tw=.45,ridge=0,L=(-.65,-.55,.55)):
    """tapered tube chain shaded like a solid"""
    Z=np.full((H,W),-1.); S=np.zeros((H,W)); t0=0
    for (x0,y0,r0),(x1,y1,r1) in zip(pts,pts[1:]):
        dx,dy=x1-x0,y1-y0; l=dx*dx+dy*dy+1e-6; ln=l**.5
        t=np.clip(((xx-x0)*dx+(yy-y0)*dy)/l,0,1); r=r0+(r1-r0)*t
        ox,oy=xx-(x0+dx*t),yy-(y0+dy*t); d2=ox*ox+oy*oy; z=np.sqrt(np.maximum(0,r*r-d2))
        m=(d2<r*r)&(z>Z); rr=np.maximum(r,.5)
        s=(ox*L[0]+oy*L[1]+z*L[2])/rr
        if ridge:
            along=t0+t*ln; side=(ox*-dy+oy*dx)/ln/rr
            s=s*.8+.34*np.sin(along/ridge+side*2.2+3*N2)+.2*np.sin(side*7+along*.12)
        Z[m]=z[m]; S[m]=s[m]; t0+=ln
    m=Z>=0; put(m,rmp(R,np.clip(amb+S*.62+(tex-.5)*tw+.12,0,.999)),g); return m
FL=ramp('17040a','35091a','560f1c','7e1b25','a63338','d05a58','f09a8c')
BK=ramp('060509','0c0a10','15121a','221d26','342c35','51454c','7d6d6d')
WD=ramp('1e100c','2f1a12','46281a','633a24','825031','a56d43')
BR=ramp('4a3208','8a6218','c79a34','f0d275')
# wall
wp=ramp('16261f','1d3228','254033')
put(yy<FY,rmp(wp,np.clip(N3*.9,0,.99)),FY)
d=(np.abs((xx%16)-8)/8+np.abs((yy%20)-10)/10); put((yy<FY)&(d<.62)&(d>.36),hx('35564a'),FY); put((yy<FY)&(d<.16),hx('5d6b45'),FY)
put(rect(0,0,W,5),rmp(WD,N1*.7),FY); put(rect(0,5,W,6),hx('120a08'),FY)
put(rect(0,62,W,FY),rmp(WD,N3*.62),FY); put(rect(0,62,W,64),hx('9a663e'),FY); put(rect(0,82,W,FY),hx('57331f'),FY)
for x in range(4,W,26):
    put(rect(x,67,x+20,79),hx('1e100c'),FY); put(rect(x+1,68,x+20,79),rmp(WD,N3*.5+.1),FY); put(rect(x+1,78,x+20,79),hx('825031'),FY)
# floor planks
y=FY;k=0
while y<H:
    h=4+int((y-FY)/22); m=rect(0,y,W,y+h); tone=rng.random()*.16
    put(m,rmp(WD,np.clip(N1*.62+.22+tone,0,.99))); put(rect(0,y,W,y+1),hx('1a0e0a'))
    x=int(rng.integers(0,70))
    while x<W: put(rect(x,y,x+1,y+h),hx('1a0e0a')); put(rect(x+1,y+1,x+2,y+h),hx('8f5a37')); x+=int(rng.integers(45,100))
    y+=h
# rug
def rug(i): return poly([(150+i*1.6,112+i),(388-i*1.6,112+i),(424-i*1.8,186-i),(112+i*1.8,186-i)])
RG=ramp('131a30','1c2745','28365c','3a4a75')
put(rug(0),hx('a87f38')); put(rug(2),rmp(RG,N1*.8+.1)); put(rug(6),hx('a87f38')); put(rug(7),hx('5a1c26')); put(rug(12),hx('a87f38')); put(rug(13),rmp(RG,N1*.7))
dd=np.abs((xx-268)/60)+np.abs((yy-149)/19); q=rug(13); put(q&(dd<1),hx('5a1c26')); put(q&(np.abs(dd-1)<.07),hx('a87f38')); put(q&(np.abs(dd-.55)<.1),hx('a87f38'))
e2=(np.abs(((xx+yy)%14)-7)<1.2); put(q&(dd>1.25)&e2,hx('3f5080'))
# rug wear
put(rug(0)&(N1>.76),hx('3c2a20'))
def shelf(x0,x1,y0):
    put(rect(x0,y0,x1,FY+3),rmp(WD,N3*.5+.2),FY+3); put(rect(x0-2,y0-2,x1+2,y0+1),hx('825031'),FY+3)
    yy0=y0+4
    while yy0+15<FY+3:
        put(rect(x0+3,yy0,x1-3,yy0+14),hx('0c0707'),FY+3); x=x0+3
        while x<x1-5:
            w=int(rng.integers(2,5)); h=int(rng.integers(8,13))
            if rng.random()<.87:
                c=hx(['6e2424','2c4a3c','2c3a5e','7a5a2a','4a2a4a','5a4636','857350'][rng.integers(7)])
                put(rect(x,yy0+14-h,min(x+w,x1-3),yy0+14),c,FY+3); put(rect(x,yy0+14-h,x+1,yy0+14),c*1.35,FY+3)
                put(rect(x,yy0+16-h,min(x+w,x1-3),yy0+17-h),hx('b8924a'),FY+3)
            x+=w
        yy0+=17
shelf(14,66,12); shelf(70,122,12)
# window with storm
win=(rect(170,20,210,62))|(((xx-190)/20)**2+((yy-20)/13)**2<1)
fr=(rect(167,20,213,65))|(((xx-190)/23)**2+((yy-20)/16)**2<1)
put(fr&(yy<65),hx('4a2c1c'),FY); put(win,hx('2a3d5c'),FY); E[win]=rmp(ramp('0e1a30','16294a','234068','3a5d88'),np.clip(noise(16,5,9)*.7+yy/140,0,.99))[win]
bolt=[(196,8),(191,20),(197,27),(188,41),(192,48),(186,61)]
im=Image.new('1',(W,H)); dr=ImageDraw.Draw(im); dr.line(bolt,fill=1); dr.line([(197,27),(204,36),(202,42)],fill=1); b=np.array(im)&win; E[b]=hx('e8f4ff')
bars=win&(((xx-190)**2<1.5)|((yy-34)**2<1)|((yy-48)**2<1)); E[bars]=0; put(bars,hx('2f1a12'),FY)
for s in(-1,1):
    cx=190+s*25; w=9-3*np.sin(np.clip((yy-4)/62,0,1)*3.1); m=(np.abs(xx-cx)<w)&(yy>4)&(yy<80); put(m,rmp(ramp('1f0810','3a0f1a','571826','7a2734'),np.clip(.5+.45*np.sin(xx*1.3+yy*.03),0,.99)),FY)
# door, broken open (right)
put(rect(398,14,446,FY),hx('633a24'),FY); put(rect(402,18,442,FY),hx('040306'),FY)
put(rect(402,18,414,FY),rmp(WD,N3*.6+.25),FY); put(rect(404,23,412,46)|rect(404,52,412,80),hx('46281a'),FY); put(rect(411,48,413,51),hx('f0d275'),FY)
def frame(x0,y0,x1,y1):
    put(rect(x0,y0,x1,y1),hx('8a6218'),FY); put(rect(x0+1,y0+1,x1-1,y1-1),hx('d3a742'),FY); put(rect(x0+3,y0+3,x1-3,y1-3),rmp(ramp('1a1210','2a1c16','38261c'),N2),FY)
    cx=(x0+x1)/2; inn=rect(x0+3,y0+3,x1-3,y1-3)
    put(inn&(((xx-cx)/9)**2+((yy-y1+2)/11)**2<1),hx('3a2a44'),FY); put(((xx-cx)/4.5)**2+((yy-y0-15)/6)**2<1,hx('b09070'),FY); put(((xx-cx)/5.5)**2+((yy-y0-10)/3.5)**2<1,hx('30241e'),FY); put(rect(cx-3,y0+14,cx-1,y0+16)|rect(cx+1,y0+14,cx+3,y0+16),hx('0a0505'),FY)
frame(356,14,388,52)
def root(p,g,rd): return sweep(p,FL,g,ridge=rd,amb=.16,tw=.5)
OCC=[]
def occ(x0,y0,x1,y1): OCC.append((x0,y0,x1,y1))
def shadow(cx,cy,rx,ry):
    m=((xx-cx)/rx)**2+((yy-cy)/ry)**2<1; m&=(G==yy); A[m]*=.42
# clock
def clock(x,g):
    put(rect(x,g-72,x+18,g),rmp(WD,N3*.6+.05),g); put(rect(x-2,g-74,x+20,g-71)|rect(x-2,g-4,x+20,g)|rect(x+5,g-78,x+13,g-74),hx('825031'),g)
    put(((xx-x-8.5)**2+(yy-g+61)**2)<49,hx('8a6218'),g); put(((xx-x-8.5)**2+(yy-g+61)**2)<34,hx('e6dcb8'),g); put(rect(x+8,g-65,x+9,g-60)|rect(x+8,g-61,x+12,g-60),hx('1a0e0a'),g)
    put(rect(x+5,g-49,x+13,g-10),hx('0c0707'),g); put(rect(x+8,g-49,x+9,g-22),hx('8a6218'),g); put(((xx-x-8.5)**2+(yy-g+21)**2)<9,hx('f0d275'),g)
clock(250,FY+6)
# plant
def plant(x,g,s=1.):
    shadow(x,g,13*s,4*s)
    for i in range(17):
        a=-math.pi/2+(i-8)*.21+rng.normal()*.08; L=(20+rng.random()*12)*s
        for t in np.linspace(0,1,int(L*1.6)):
            px=x+math.cos(a)*L*t; py=g-15*s+math.sin(a)*L*t+15*s*t*t*abs(math.cos(a)); w=max(.7,2.6*s*math.sin(math.pi*min(1,t*.9+.08)))
            m=((xx-px)**2+(yy-py)**2)<w*w; put(m,hx(['1c3d22','2a5a2e','3f7a38','6a9c48'][min(3,int((i%3)+ (t>.6)))]),g)
    for r in range(int(15*s)): 
        w=(6+(1-r/(15*s))*0+ r*0.0)*s+(15*s-r)*.18; put((np.abs(xx-x)<w)&(np.abs(yy-(g-15*s+r))<.6),rmp(ramp('4a2016','6e3222','96482e','b9643e'),np.clip(.7-(xx-x)/20/s*.8,0,.99)),g)
    put((np.abs(xx-x)<10*s)&(np.abs(yy-(g-15*s))<1.6),hx('b9643e'),g)
plant(138,FY+14); occ(130,FY+11,146,FY+16)
# armchair
def chair(x,g):
    shadow(x+20,g,30,6); C=ramp('2a0f14','44161e','62222b','86343a','a85450')
    put(rect(x,g-44,x+38,g-6),rmp(C,np.clip(.35+N2*.4,0,.99)),g-6); put(((xx-x-19)/19)**2+((yy-g+43)/8)**2<1,hx('86343a'),g-6)
    for bx in(9,19,29):
        for by in(38,28): put(rect(x+bx,g-by,x+bx+1,g-by+1),hx('d3a742'),g-6)
    put(rect(x+4,g-20,x+34,g-3),rmp(C,N2*.4+.5),g); put(rect(x+4,g-11,x+34,g-10),hx('2a0f14'),g)
    for ax in(-4,33): put(rect(x+ax,g-26,x+ax+9,g-1),rmp(C,N2*.4+.3),g); put(rect(x+ax,g-27,x+ax+9,g-23),hx('a85450'),g)
    put(rect(x-3,g-1,x,g+3)|rect(x+38,g-1,x+41,g+3),hx('2f1a12'),g)
chair(40,140); plant(462,FY+14); chair(398,136); occ(36,130,82,141)
# side table with candle
shadow(222,124,13,4)
# ---------- monster
mg=152; X=300
PL=ramp('050307','0a060c','110912','190d1b','241327','36203a','54385a'); AN=ramp('0a0509','140912','200e1b','2e1626','40223a')
SK=ramp('1c1422','35283d','55455e','78667f','9a88a0')
def fur(x,y,dx,dy,n,sp,g):
    for i in range(n):
        a=x+dx*i/n; b=y+dy*i/n; sweep([(a,b,1.3),(a+sp*(2+rng.random()*3),b+1+rng.random()*3,.5)],PL,g,amb=.1)
shadow(X,mg-1,36,7)
# legs: bent back, bird claws
sweep([(X+7,mg-32,6),(X+13,mg-21,4.5),(X+9,mg-10,3),(X+11,mg-3,2.4)],PL,mg-3)
sweep([(X-5,mg-32,6),(X-11,mg-21,4.5),(X-6,mg-10,3),(X-8,mg-2,2.4)],PL,mg)
for fx,g in((X+11,mg-3),(X-8,mg)):
    for d in(-7,-1,5): sweep([(fx,g-2,1.8),(fx+d,g+1,.7)],PL,g+1)
# far arm, knuckles on the floor
sweep([(X+17,mg-54,8),(X+26,mg-38,5.5),(X+25,mg-20,4),(X+28,mg-8,3.2)],PL,mg-4); fur(X+27,mg-48,5,26,8,1,mg-4)
for d in(-5,0,5): sweep([(X+28,mg-8,1.7),(X+28+d,mg-4,1.3),(X+27+d,mg-1,.6)],PL,mg-4)
# torso
sweep([(X+1,mg-33,8),(X,mg-44,11),(X-1,mg-54,17)],PL,mg,tex=N3,tw=.5); sweep([(X-14,mg-57,9),(X+15,mg-57,9.5)],PL,mg,tex=N3,tw=.5)
for k in range(3):
    for d in(-1,1): sweep([(X-2+d*3,mg-49+k*4,1.2),(X-2+d*(9-k),mg-50+k*4,.9)],ramp('190d1b','2e1a32','46304c','5c4462'),mg,amb=.2)
fur(X-6,mg-66,28,8,9,1,mg)
# antlers
def antler(d,g):
    b=(X-4+d*7,mg-73)
    p=lambda *q:[(b[0]+d*x,b[1]-y,r) for x,y,r in q]
    for q in([(0,0,2.8),(9,6,2.4),(19,8,2),(27,14,1.5),(29,23,1.1),(34,27,.7)],[(9,6,1.8),(12,14,1.4),(9,21,.7)],[(17,8,1.7),(18,17,1.3),(23,24,1),(21,30,.6)],[(23,10,1.3),(32,10,1),(37,15,.6)]): sweep(p(*q),AN,g,amb=.3)
    for x,l in((13,9),(20,13),(25,7)): sweep(p((x,6,.8),(x,6-l,.6)),AN,g,amb=.1)
antler(1,mg-1); antler(-1,mg)
# near arm reaching low toward the player
sweep([(X-17,mg-56,8.5),(X-28,mg-42,6),(X-34,mg-26,4.4),(X-39,mg-17,3.4)],PL,mg+1); fur(X-24,mg-52,-10,28,8,-1,mg+1)
for a,b,c,e in((-6,-1,-11,3),(-5,3,-8,9),(-1,5,-2,11),(4,3,5,8)): sweep([(X-39,mg-17,2),(X-39+a,mg-17+b,1.4),(X-39+c,mg-17+e,.6)],PL,mg+1)
# head: tilted long skull
sweep([(X-3,mg-70,9),(X-8,mg-64,8)],PL,mg+2)
sweep([(X-6,mg-69,7),(X-12,mg-62,6),(X-18,mg-54,4.2)],SK,mg+2,amb=.12,tex=N3,tw=.55)
for k in range(3): sweep([(X-3-k*1.0+k*3,mg-73+k*2,.7),(X-15+k*3,mg-57+k*1,.6)],ramp('201022'),mg+2)
put(((xx-X+13.5)/3)**2+((yy-mg+66)/3)**2<1,hx('08040a'),mg+2); put(((xx-X+4.5)/3)**2+((yy-mg+65)/3)**2<1,hx('08040a'),mg+2)
sweep([(X-21,mg-50,1.6),(X-14,mg-49,1.8),(X-7,mg-54,1.6)],ramp('08040a'),mg+2)
for k in range(5): put(rect(X-21+k*3,mg-51-(k>2)*(k-2),X-20+k*3,mg-48-(k>2)*(k-2)),hx('d8cbb8'),mg+2)
for ex,ey in((X-14,mg-66),(X-5,mg-65)): E[((xx-ex)**2+(yy-ey)**2)<1.6]=hx('ff6a50')
occ(X-14,mg-6,X+16,mg+1)
# ---------- people (hand placed pixels), facing right / away
def person(x,g,coat,coat2,hair,skin,leg,dress=False,arm=True,hat=None,look=1):
    shadow(x,g,10,3); f=lambda x0,y0,x1,y1,c:put(rect(x+(x0 if look>0 else 1-x1),g+y0,x+(x1 if look>0 else 1-x0),g+y1),hx(c),g)
    if dress:
        for r in range(20): w=3.5+r*.24; put((np.abs(xx-x)<w)&(yy==g-21+r),hx(coat if (r+3)%5 else coat2),g)
        put((np.abs(xx-x+2.5)<1)&(yy>g-19)&(yy<g-2),hx(coat2),g); f(-3,-1,-1,1,'160c0c'); f(2,-1,4,1,'160c0c')
    else:
        f(-4,-13,0,0,leg); f(1,-13,4,0,leg); f(-4,-2,1,0,'0c0808'); f(1,-2,6,0,'0c0808')
        f(-5,-17,5,-8,coat); f(-5,-17,-3,-8,coat2); f(0,-14,1,-8,'0c0808')
    f(-5,-30,5,-17,coat); f(-5,-30,-3,-17,coat2); f(-6,-29,-4,-15,coat2); f(-6,-15,-4,-13,skin); f(3,-29,4,-19,coat2)
    if arm: f(3,-27,10,-24,coat); f(3,-24,9,-23,coat2); f(10,-27,12,-24,skin); f(12,-27,16,-24,'8a8a90'); f(16,-28,18,-23,'d8d8c8')
    f(-1,-31,2,-29,skin); f(-3,-38,4,-31,skin); f(-4,-40,3,-36,hair); f(-4,-38,-1,-32,hair); f(3,-36,4,-35,'0c0808'); f(4,-35,5,-33,skin)
    if hat: f(-6,-40,6,-38,hat); f(-4,-44,4,-40,hat); f(-4,-41,4,-40,'a83040')
    if dress: f(-5,-37,-2,-27,hair)
person(168,166,'7a2530','54161f','1a1210','c99a78','2a2430')
person(128,196,'2f7a72','1f544f','c07a34','d8aa88','000000',dress=True,arm=False)
# foreground: desk
g=214; put(poly([(214,184),(330,184),(340,197),(206,197)]),rmp(WD,N1*.5+.42),g); put(rect(206,197,340,200),hx('a56d43'),g); put(rect(210,200,336,222),rmp(WD,N3*.6+.05),g)
for x in(216,258,300): put(rect(x,204,x+32,217),hx('1e100c'),g); put(rect(x+1,205,x+31,216),rmp(WD,N3*.5+.2),g); put(rect(x+14,209,x+18,211),hx('d3a742'),g)
put(poly([(244,187),(266,186),(270,193),(246,194)]),hx('cdbf98'),g); put(rect(250,189,264,190)|rect(251,191,262,192),hx('6a5a48'),g)
put(rect(310,190,318,192)|rect(313,180,315,190),hx('c79a34'),g); put(rect(312,170,316,181),hx('e6dcb8'),g)
# battery pickup on rug
shadow(206,178,6,2); put(rect(202,172,210,177),hx('3f8a3a'),178); put(rect(202,172,204,177),hx('d3a742'),178); put(rect(210,173,212,176),hx('d8d8c8'),178)
# claw prints
for i in range(6):
    cx,cy=368-i*4,166+i*8-(i%2)*4
    for a in(-3,0,3): m=((xx-cx-a)**2/1.2+(yy-cy-(a==0)*-2)**2/3<1)&(G==yy); A[m]=hx('1c110d')
# ---------- lighting in floor space
def vis(lx,ly,skip=()):
    V=np.ones((H,W))
    for i in range(1,40):
        t=i/40; px=lx+(xx-lx)*t; py=ly+(G-ly)*t
        for o in OCC:
            m=(px>o[0])&(px<o[2])&(py>o[1])&(py<o[3])&~((G>=o[1])&(G<=o[3]+3)&(xx>o[0]-70)&(xx<o[2]+30)); V[m]=0
    return V
Lt=np.zeros((H,W,3)); Lt+=hx('3a4a70')/255*.62
def beam(lx,ly,ang,half,rng_,col,p):
    dx=xx-lx; dy=(G-ly)*1.7; r=np.hypot(dx,dy)+1; a=np.abs((np.arctan2(dy,dx)-ang+np.pi)%(2*np.pi)-np.pi)
    c=np.clip((half-a)/.10,0,1)*np.clip(1.25-r/rng_,0,1)*p; c=c*(.55+.45*np.clip(1.4-a/half,0,1)) 
    top=np.clip(1-(Hh-30-r*.42)/28,0.12,1); return (c*top*vis(lx,ly))[...,None]*col
warm=np.array([1.,.86,.62])
Lt+=beam(184,164,-.13,.42,285,warm,1.75)
def glow(x,g,h,R,col,p):
    d=np.hypot(xx-x,(G-g)*1.5); d=np.hypot(d,(Hh-h)*.8); return (np.clip(1-d/R,0,1)**2*p)[...,None]*np.array(col)
Lt+=glow(176,168,18,60,(1,.86,.66),1.7); Lt+=glow(128,197,18,46,(.75,.85,1),1.7); Lt+=glow(206,178,2,20,(.7,1,.6),1.3); Lt+=glow(314,214,42,90,(1,.62,.3),1.1); Lt+=glow(290,154,86,34,(.9,.3,.5),.5)+glow(300,154,55,62,(.75,.6,.95),1.0); Lt+=glow(420,92,30,60,(1,.75,.45),.7)
# moonlight pool
mp=poly([(174,90),(214,90),(174,150),(110,150)])&(G==yy); Lt[mp]+=np.array([.30,.42,.62])*(.9-(yy[mp]-90)/110)[:,None]
j=(N1-.5)*.16; lum=Lt.max(2)+1e-6; ql=np.floor((np.clip(lum+j*np.clip(lum*2,0,1),0,1.6))*9+.5)/9; Lt*= (np.maximum(ql,.07)/lum)[...,None]
O=np.clip(A*Lt,0,255)
tx0,ty0=186,141; dx=xx-tx0; dy=yy-ty0; rr=np.hypot(dx,dy)+1; aa=np.abs(np.arctan2(dy,dx)-.10)
hz=np.clip((.30-aa)/.08,0,1)*np.clip(1-rr/150,0,1)*(dx>0); hz=np.floor(hz*6+.4)/6; O+=hz[...,None]*np.array([64,54,36.]); O[(rr<3.2)]=hx('fff2c8'); O=np.clip(O,0,255); em=E.sum(2)>0; O[em]=np.maximum(O[em],E[em]*.95)
# eye bloom + candle flame
for fx,fy,c in((314,167,'ffd27a'),):
    m=((xx-fx)/1.6)**2+((yy-fy)/3.4)**2<1; O[m]=hx(c); O[((xx-fx)**2+(yy-fy-1)**2)<1.5]=hx('fff6d8')
# rim light on people so they read
np.save('/tmp/o.npy',O) if False else None
# palette crush
O=np.round(O/6)*6
im=Image.fromarray(np.clip(O,0,255).astype('uint8')).resize((W*4,H*4),0).convert('RGBA')
# ---------- controls
F='/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'
lay=Image.new('RGBA',(W,H)); d=ImageDraw.Draw(lay)
d.ellipse((18,146,78,206),fill=(255,255,255,18),outline=(255,255,255,90)); d.ellipse((42,158,68,184),fill=(255,255,255,80),outline=(255,255,255,150))
d.ellipse((420,160,464,204),fill=(240,190,90,40),outline=(240,200,120,150)); d.polygon([(434,178),(440,178),(450,173),(450,191),(440,186),(434,186)],fill=(255,225,160,210))
d.rectangle((14,12,50,24),fill=(0,0,0,150),outline=(230,220,190,220)); d.rectangle((51,15,53,21),fill=(230,220,190,220)); d.rectangle((16,14,28,22),fill=(214,90,50,255))
im.alpha_composite(lay.resize((W*4,H*4),0))
d=ImageDraw.Draw(im)
try: f=ImageFont.truetype(F,44); f2=ImageFont.truetype(F,24)
except OSError: f=ImageFont.load_default(44); f2=ImageFont.load_default(24)
def tx(x,y,s,f,c):
    w=d.textlength(s,font=f); d.text((x-w/2+3,y+3),s,font=f,fill=(0,0,0,255)); d.text((x-w/2,y),s,font=f,fill=c)
d.rounded_rectangle((W*2-140+0,8,W*2+140,106),14,fill=(8,6,10,215)); tx(W*2,14,'1:47',f,(240,226,190)); tx(W*2,66,'UNTIL SUNRISE',f2,(190,176,150)); tx(W*4-150,36,'5 ALIVE',f2,(240,226,190))
im.convert('RGB').save('/home/user/spook-mockup/library-mockup.png')
