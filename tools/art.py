"""Draws every picture in the game. Run: python3 tools/art.py   (needs numpy and Pillow)
Rooms go to web/art/room0..8.png (color of walls and floor, unlit); everything that stands up goes to one atlas."""
import numpy as np, math, json, os, sys
from PIL import Image, ImageDraw
OUT = os.path.join(os.path.dirname(__file__), '..', 'web', 'art'); os.makedirs(OUT, exist_ok=True)
def hx(s): return np.array([int(s[i:i+2], 16) for i in (0, 2, 4)], float)
def ramp(*c): return np.array([hx(x) for x in c])
def rmp(R, v): return R[np.clip((np.clip(v, 0, .999)*len(R)).astype(int), 0, len(R)-1)]
class Cv:
    def __init__(s, w, h, seed=1):
        s.w, s.h = w, h; s.A = np.zeros((h, w, 3)); s.M = np.zeros((h, w), bool); s.y, s.x = np.mgrid[0:h, 0:w].astype(float); s.rng = np.random.default_rng(seed)
        n = s.noise; s.N1 = n(9, 2, 1)*.6+n(3, 1, 2)*.4; s.N2 = n(5, 5, 3)*.5+n(2, 2, 4)*.5; s.N3 = n(2, 7, 5)*.6+n(1.5, 3, 6)*.4
    def noise(s, sx, sy, seed):
        g = np.random.default_rng(seed).random((int(s.h/sy)+3, int(s.w/sx)+3)); u, v = s.x/sx, s.y/sy; i, j = v.astype(int), u.astype(int); fu, fv = u-j, v-i
        fu, fv = fu*fu*(3-2*fu), fv*fv*(3-2*fv)
        return (g[i, j]*(1-fu)+g[i, j+1]*fu)*(1-fv)+(g[i+1, j]*(1-fu)+g[i+1, j+1]*fu)*fv
    def put(s, m, c):
        if isinstance(c, str): c = hx(c)
        s.A[m] = c[m] if c.ndim == 3 else c; s.M[m] = True
    def rect(s, x0, y0, x1, y1): return (s.x >= x0) & (s.x < x1) & (s.y >= y0) & (s.y < y1)
    def box(s, x0, y0, x1, y1, c): s.put(s.rect(x0, y0, x1, y1), c)
    def ell(s, cx, cy, rx, ry): return ((s.x-cx)/rx)**2+((s.y-cy)/ry)**2 < 1
    def oval(s, cx, cy, rx, ry, c): s.put(s.ell(cx, cy, rx, ry), c)
    def poly(s, p):
        im = Image.new('1', (s.w, s.h)); ImageDraw.Draw(im).polygon([tuple(q) for q in p], fill=1); return np.array(im)
    def tube(s, pts, R, amb=.12, tex=None, tw=.45, L=(-.55, -.6, .55)):
        tex = s.N2 if tex is None else tex; Z = np.full((s.h, s.w), -1.); S = np.zeros((s.h, s.w))
        for (x0, y0, r0), (x1, y1, r1) in zip(pts, pts[1:]):
            dx, dy = x1-x0, y1-y0; l = dx*dx+dy*dy+1e-6; t = np.clip(((s.x-x0)*dx+(s.y-y0)*dy)/l, 0, 1); r = r0+(r1-r0)*t
            ox, oy = s.x-(x0+dx*t), s.y-(y0+dy*t); d2 = ox*ox+oy*oy; z = np.sqrt(np.maximum(0, r*r-d2)); m = (d2 < r*r) & (z > Z)
            S[m] = ((ox*L[0]+oy*L[1]+z*L[2])/np.maximum(r, .5))[m]; Z[m] = z[m]
        s.put(Z >= 0, rmp(R, amb+S*.62+(tex-.5)*tw+.12))
    def rgba(s): return np.dstack([np.clip(s.A, 0, 255), s.M*255.]).astype('uint8')
WD = ramp('1e100c', '2f1a12', '46281a', '633a24', '825031', 'a56d43'); BR = ramp('4a3208', '8a6218', 'c79a34', 'f0d275')
RED = ramp('2a0f14', '44161e', '62222b', '86343a', 'a85450'); GRN = ramp('12281a', '1c3d22', '2a5a2e', '3f7a38', '6a9c48')
STN = ramp('2a2a30', '3e3e46', '56565e', '74747a', '96969a', 'b8b8b4'); STL = ramp('1c2028', '343a46', '566070', '828e9c', 'b4c0c8', 'e0e8ea')
# ------------------------------------------------------------ furniture: feet at (cx, base)
F = {}
def furn(name, w, h, base=5):
    def deco(fn):
        c = Cv(w+16, h+base+8, seed=len(F)+3); fn(c, (w+16)/2, h+8.); F[name] = (c, (w+16)//2, h+8); return fn
    return deco
def leafy(c, x, g, s=1., n=17, pot=True):
    for i in range(n):
        a = -math.pi/2+(i-(n-1)/2)*(3.5/n)+c.rng.normal()*.08; L = (19+c.rng.random()*11)*s
        for t in np.linspace(0, 1, int(L*1.6)):
            px = x+math.cos(a)*L*t; py = g-14*s+math.sin(a)*L*t+15*s*t*t*abs(math.cos(a)); w = max(.7, 2.5*s*math.sin(math.pi*min(1, t*.9+.08)))
            c.put((c.x-px)**2+(c.y-py)**2 < w*w, GRN[min(4, 1+int((i % 3)+(t > .6)))])
    if pot:
        for r in range(int(14*s)): c.put((np.abs(c.x-x) < 6*s+(14*s-r)*.18) & (np.abs(c.y-(g-14*s+r)) < .6), rmp(ramp('4a2016', '6e3222', '96482e', 'b9643e'), .7-(c.x-x)/20/s*.8))
        c.put((np.abs(c.x-x) < 9.5*s) & (np.abs(c.y-(g-14*s)) < 1.6), 'b9643e')
@furn('plant', 62, 44)
def _(c, x, g): leafy(c, x, g)
@furn('armchair', 46, 52)
def _(c, x, g):
    x -= 19; c.box(x-3, g-2, x, g+1, '2f1a12'); c.box(x+38, g-2, x+41, g+1, '2f1a12')
    c.put(c.rect(x, g-46, x+38, g-7), rmp(RED, .35+c.N2*.4)); c.oval(x+19, g-44, 19, 8, '86343a')
    for bx in (9, 19, 29):
        for by in (39, 29): c.box(x+bx, g-by, x+bx+1, g-by+1, 'd3a742')
    c.put(c.rect(x+4, g-21, x+34, g-3), rmp(RED, c.N2*.4+.5)); c.box(x+4, g-12, x+34, g-11, '2a0f14')
    for ax in (-4, 33): c.put(c.rect(x+ax, g-27, x+ax+9, g-1), rmp(RED, c.N2*.4+.3)); c.box(x+ax, g-28, x+ax+9, g-24, 'a85450')
@furn('clock', 24, 80)
def _(c, x, g):
    x -= 9; c.put(c.rect(x, g-72, x+18, g), rmp(WD, c.N3*.6+.15)); c.box(x-2, g-74, x+20, g-71, '825031'); c.box(x-2, g-4, x+20, g, '825031'); c.box(x+5, g-78, x+13, g-74, '825031')
    c.oval(x+8.5, g-61, 7, 7, '8a6218'); c.oval(x+8.5, g-61, 5.8, 5.8, 'e6dcb8'); c.box(x+8, g-65, x+9, g-60, '1a0e0a'); c.box(x+8, g-61, x+12, g-60, '1a0e0a')
    c.box(x+5, g-49, x+13, g-10, '0c0707'); c.box(x+8, g-49, x+9, g-22, '8a6218'); c.oval(x+8.5, g-21, 3, 3, 'f0d275')
@furn('armor', 34, 62)
def _(c, x, g):
    c.put(c.rect(x-9, g-4, x+9, g), rmp(WD, c.N1*.6+.2)); c.box(x-9, g-4, x+9, g-3, '825031')
    for d in (-1, 1): c.tube([(x+d*3.5, g-22, 3.4), (x+d*4, g-12, 2.6), (x+d*4, g-5, 2.4)], STL); c.tube([(x+d*4, g-5, 2.2), (x+d*6, g-4.5, 1.6)], STL); c.tube([(x+d*8.5, g-42, 4), (x+d*9.5, g-32, 2.6), (x+d*7, g-24, 2.4)], STL)
    c.tube([(x, g-39, 8), (x, g-30, 6.4), (x, g-24, 5)], STL, tw=.2); c.box(x-6, g-26, x+6, g-25, '1c2028'); c.box(x-.5, g-44, x+.5, g-27, 'e0e8ea')
    c.tube([(x, g-52, 5.5), (x, g-48, 5)], STL, tw=.2); c.box(x-4, g-53, x+4, g-51, '060608'); c.box(x-.5, g-52, x+.5, g-46, '343a46'); c.tube([(x, g-57, 1.6), (x-5, g-60, 1.8), (x-7, g-54, .8)], RED, amb=.4)
    c.box(x+12, g-56, x+13.5, g-1, '6a4a2a'); c.put(c.poly([(x+13, g-62), (x+16, g-54), (x+13, g-50), (x+10, g-54)]), 'b4c0c8')
@furn('lamp', 30, 58)
def _(c, x, g):
    c.oval(x, g-1.5, 7, 2.5, '8a6218'); c.box(x-1, g-40, x+1, g-2, 'c79a34'); c.box(x-1, g-40, x, g-2, 'f0d275')
    sh = c.poly([(x-7, g-56), (x+7, g-56), (x+13, g-38), (x-13, g-38)]); c.put(sh, rmp(ramp('6a5434', '94784c', 'b89c68', 'd6be8c'), .55+.35*np.sin((c.x-x)*1.5)-(c.x-x)*.015)); c.put(sh & (c.y > g-40), '7a2734')
@furn('sidetable', 32, 38)
def _(c, x, g):
    for d in (-11, 9): c.box(x+d, g-18, x+d+2, g, '46281a')
    for d in (-8, 6): c.box(x+d, g-20, x+d+2, g-5, '2f1a12')
    c.put(c.rect(x-12, g-20, x+12, g-14), rmp(WD, c.N3*.5+.25)); c.box(x-1, g-18, x+1, g-16, 'd3a742'); c.put(c.rect(x-13, g-25, x+13, g-20), rmp(WD, c.N1*.4+.55)); c.box(x-13, g-20, x+13, g-19, '1e100c')
    c.tube([(x+4, g-26, 3), (x+4, g-29, 3.4), (x+4, g-33, 1.4)], ramp('1c2c4a', '2c4470', '486aa0', '88a4c8')); c.box(x-9, g-25, x-2, g-23, 'cdbf98')
def books(c, x0, x1, y0, y1, rows):
    c.put(c.rect(x0, y0, x1, y1), rmp(WD, c.N3*.5+.2)); c.box(x0-2, y0-2, x1+2, y0+1, '825031'); y = y0+4
    for _ in range(rows):
        c.box(x0+3, y, x1-3, y+14, '0c0707'); x = x0+3
        while x < x1-5:
            w, h = int(c.rng.integers(2, 5)), int(c.rng.integers(8, 13))
            if c.rng.random() < .87:
                k = hx(['6e2424', '2c4a3c', '2c3a5e', '7a5a2a', '4a2a4a', '5a4636', '857350'][c.rng.integers(7)]); e = min(x+w, x1-3); c.put(c.rect(x, y+14-h, e, y+14), k); c.put(c.rect(x, y+14-h, x+1, y+14), k*1.35); c.box(x, y+16-h, e, y+17-h, 'b8924a')
            x += w
        y += 17
@furn('shelf', 56, 84)
def _(c, x, g): books(c, x-26, x+26, g-80, g, 4); c.box(x-26, g-7, x+26, g, '2f1a12')
@furn('desk', 126, 44)
def _(c, x, g):
    c.put(c.poly([(x-58, g-32), (x+58, g-32), (x+62, g-20), (x-62, g-20)]), rmp(WD, c.N1*.5+.42)); c.put(c.rect(x-62, g-20, x+62, g-17), 'a56d43'); c.put(c.rect(x-59, g-17, x+59, g), rmp(WD, c.N3*.6+.05))
    for d in (-56, -17, 22): c.box(x+d, g-15, x+d+34, g-3, '1e100c'); c.put(c.rect(x+d+1, g-14, x+d+33, g-4), rmp(WD, c.N3*.5+.2)); c.box(x+d+15, g-10, x+d+19, g-8, 'd3a742')
    c.put(c.poly([(x-34, g-30), (x-14, g-31), (x-10, g-24), (x-32, g-23)]), 'cdbf98'); c.box(x-30, g-28, x-17, g-27, '6a5a48'); c.box(x-29, g-26, x-16, g-25, '6a5a48')
    c.box(x+34, g-27, x+44, g-25, 'c79a34'); c.box(x+38, g-29, x+40, g-26, 'c79a34'); c.box(x+37, g-41, x+41, g-29, 'e6dcb8'); c.box(x+6, g-29, x+14, g-24, '1c2c4a')
@furn('sofa', 74, 42)
def _(c, x, g):
    R = ramp('12202a', '1c3240', '28475a', '3c6478', '5c8698'); c.box(x-31, g-3, x-28, g+1, '2f1a12'); c.box(x+28, g-3, x+31, g+1, '2f1a12')
    c.put(c.rect(x-31, g-36, x+31, g-8), rmp(R, .3+c.N2*.4)); c.oval(x, g-35, 31, 5, '3c6478')
    for d in (-28, 1): c.put(c.rect(x+d, g-19, x+d+27, g-2), rmp(R, .5+c.N2*.35)); c.box(x+d, g-10, x+d+27, g-9, '12202a')
    for d in (-35, 27): c.put(c.rect(x+d, g-24, x+d+8, g-1), rmp(R, .3+c.N2*.4)); c.box(x+d, g-25, x+d+8, g-21, '5c8698')
@furn('piano', 90, 56)
def _(c, x, g):
    B = ramp('08070a', '121016', '201c26', '342e3c', '5a5264')
    for d in (-36, 34): c.box(x+d, g-16, x+d+3, g, '0c0a0e')
    c.put(c.poly([(x-42, g-34), (x-20, g-42), (x+38, g-42), (x+42, g-30), (x+42, g-16), (x-42, g-16)]), rmp(B, c.N1*.5+.15)); c.put(c.poly([(x-36, g-36), (x-16, g-54), (x+36, g-52), (x+36, g-40)]), rmp(B, c.N1*.5+.42))
    c.box(x-42, g-24, x+42, g-19, '342e3c'); c.box(x-38, g-23, x+30, g-19, 'e0d8c8')
    for i in range(16): c.box(x-37+i*4.2, g-23, x-35+i*4.2, g-21, '08070a')
    c.box(x-6, g-35, x+8, g-26, 'cdbf98'); c.box(x-4, g-33, x+6, g-32, '6a5a48'); c.box(x-4, g-30, x+6, g-29, '6a5a48')
@furn('harp', 38, 66)
def _(c, x, g):
    for i in range(9): c.box(x-9+i*2.6, g-50+i*3.6, x-8.4+i*2.6, g-8-i*.6, 'd8d0b0')
    c.tube([(x-13, g-4, 2.6), (x-14, g-34, 2.4), (x-12, g-58, 3)], BR); c.tube([(x-12, g-58, 3), (x-2, g-50, 2.2), (x+8, g-54, 2.4), (x+16, g-46, 2.2)], BR); c.tube([(x+16, g-46, 2.4), (x+8, g-22, 3), (x-8, g-4, 3)], BR); c.box(x-15, g-4, x+4, g, '8a6218')
@furn('candles', 26, 54)
def _(c, x, g):
    c.oval(x, g-1.5, 6, 2.4, '4a3208'); c.box(x-1, g-40, x+1, g-2, 'c79a34'); c.tube([(x-9, g-42, 1.2), (x-6, g-36, 1.2), (x, g-34, 1.2), (x+6, g-36, 1.2), (x+9, g-42, 1.2)], BR, amb=.4)
    for d, t in ((-9, 43), (0, 41), (9, 43)): c.box(x+d-1.5, g-t-8+(d == 0)*0, x+d+1.5, g-t+2, 'e6dcb8')
@furn('planter', 66, 44)
def _(c, x, g):
    for d in (-22, 0, 22): leafy(c, x+d, g-1, .9, 13, False)
    c.put(c.rect(x-31, g-13, x+31, g), rmp(STN, c.N2*.5+.2)); c.box(x-32, g-15, x+32, g-12, '96969a')
@furn('fountain', 70, 50)
def _(c, x, g):
    c.put(c.ell(x, g-10, 33, 10), rmp(STN, c.N2*.5+.15)); c.put(c.ell(x, g-13, 33, 9), '96969a'); c.put(c.ell(x, g-13, 29, 7), rmp(ramp('0c1c2c', '14304a', '24506e', '5a90a8'), c.N1)); c.tube([(x, g-12, 4), (x, g-26, 3)], STN); c.put(c.ell(x, g-28, 14, 4), '96969a'); c.put(c.ell(x, g-29, 11, 2.6), '24506e'); c.tube([(x, g-30, 2.4), (x, g-40, 3.4), (x-1, g-45, 2.6)], STN)
    for d in (-12, 12): c.box(x+d, g-27, x+d+1, g-14, '88b8c8')
@furn('globe', 28, 38)
def _(c, x, g):
    c.box(x-1, g-10, x+1, g-2, '825031'); c.oval(x, g-1.5, 7, 2.2, '633a24'); c.tube([(x, g-21, 9.5), (x, g-20.9, 9.5)], ramp('14263a', '20405e', '386488', '6c98b0'), tw=.1); c.put(c.ell(x, g-21, 9.5, 9.5) & (c.N2 > .56), '7a7a42'); c.tube([(x-8, g-29, .8), (x+3, g-32, .8), (x+11, g-23, .8), (x+6, g-11, .8)], BR, amb=.5)
@furn('gramophone', 44, 58)
def _(c, x, g):
    c.put(c.rect(x-12, g-20, x+12, g), rmp(WD, c.N3*.5+.3)); c.box(x-13, g-22, x+13, g-19, '825031'); c.box(x-9, g-16, x+9, g-4, '3a2015'); c.box(x-8, g-15, x+8, g-5, '633a24'); c.box(x-13, g-2, x+13, g, '3a2015')
    c.oval(x, g-23, 11, 3, '0c0c10'); c.oval(x, g-23, 7, 1.8, '24242c'); c.oval(x, g-23, 2.6, 1, 'b3392f')
    c.tube([(x+10, g-24, 1.6), (x+12, g-31, 1.8), (x+8, g-36, 2.6), (x+2, g-39, 5), (x-5, g-42, 10)], BR, tw=.2); c.oval(x-7, g-42.5, 8.6, 9.6, 'd3a742'); c.oval(x-7.6, g-42.5, 7.2, 8.2, '6a4512'); c.oval(x-7, g-42, 4.4, 5, '2a1808'); c.box(x+12, g-13, x+17, g-11, 'd3a742'); c.box(x+16, g-13, x+18, g-7, 'd3a742')
@furn('statue', 34, 70)
def _(c, x, g):
    c.put(c.rect(x-10, g-14, x+10, g), rmp(STN, c.N2*.4+.25)); c.box(x-11, g-16, x+11, g-13, 'b8b8b4'); c.box(x-11, g-2, x+11, g, '74747a')
    c.tube([(x, g-18, 8), (x-1, g-32, 6), (x, g-46, 5.5)], STN, tw=.3); c.tube([(x-5, g-46, 3), (x-9, g-36, 2.4), (x-2, g-32, 2)], STN); c.tube([(x+5, g-46, 3), (x+9, g-54, 2.2), (x+7, g-63, 1.8)], STN); c.tube([(x, g-56, 4.6), (x, g-54, 4.2)], STN); c.box(x-2, g-56, x-1, g-55, '2a2a30'); c.box(x+1, g-56, x+2, g-55, '2a2a30')
@furn('case', 52, 66)
def _(c, x, g):
    c.put(c.rect(x-23, g-60, x+23, g), rmp(WD, c.N3*.5+.2)); c.box(x-25, g-62, x+25, g-59, '825031'); c.box(x-20, g-56, x+20, g-14, '0c1016')
    for y in (g-36, g-15): c.box(x-20, y, x+20, y+2, '825031')
    for px, py, s in ((-12, g-36, 1), (1, g-36, 1.25), (13, g-36, .9), (-10, g-15, 1.1), (6, g-15, 1)): c.put(c.poly([(x+px-4*s, py-11*s), (x+px+4*s, py-11*s), (x+px+1.4*s, py-4*s), (x+px-1.4*s, py-4*s)]), 'f0d275'); c.box(x+px-1, py-4*s, x+px+1, py, 'c79a34'); c.box(x+px-3, py-2, x+px+3, py, '8a6218')
    c.box(x-.5, g-56, x+.5, g-14, '633a24'); c.put(c.rect(x-20, g-56, x+20, g-14) & (np.abs(((c.x-x)+(c.y-g)) % 26-13) < 1), '3a4a58')
@furn('stove', 48, 64)
def _(c, x, g):
    I = ramp('0c0c10', '18181e', '282830', '3c3c46', '5c5c66'); c.put(c.rect(x-21, g-30, x+21, g), rmp(I, c.N2*.4+.25)); c.put(c.rect(x-22, g-36, x+22, g-29), rmp(I, c.N1*.3+.6)); c.box(x-16, g-23, x+4, g-7, '060608'); c.box(x-15, g-15, x+3, g-14, '5c5c66'); c.box(x+8, g-23, x+17, g-16, '060608'); c.box(x+8, g-12, x+17, g-6, '060608'); c.box(x+8, g-64, x+16, g-36, '18181e'); c.box(x+8, g-64, x+10, g-36, '3c3c46'); c.tube([(x-9, g-39, 6), (x-9, g-41, 6)], STL); c.box(x-16, g-46, x-2, g-44, 'b4c0c8')
@furn('counter', 96, 46)
def _(c, x, g):
    c.put(c.rect(x-44, g-24, x+44, g), rmp(ramp('2a3a34', '3a4e46', '4c645a', '64806f'), c.N3*.5+.2)); c.put(c.rect(x-46, g-32, x+46, g-23), rmp(ramp('6a625a', '8a8278', 'aaa296', 'c4bcae'), c.N1*.6+.2)); c.box(x-46, g-24, x+46, g-22, '4a443e')
    for d in (-42, -14, 14): c.box(x+d, g-19, x+d+26, g-3, '1c2824'); c.box(x+d+1, g-18, x+d+25, g-4, '4c645a'); c.box(x+d+12, g-12, x+d+14, g-10, 'd3a742')
    c.oval(x-24, g-30, 9, 3, 'b9643e'); c.oval(x-24, g-32, 6, 3, '3f7a38'); c.tube([(x+20, g-34, 4), (x+20, g-37, 4)], BR); c.box(x+32, g-31, x+42, g-29, 'e0e8ea')
@furn('crate', 28, 30)
def _(c, x, g):
    c.put(c.rect(x-12, g-18, x+12, g), rmp(WD, c.N1*.5+.4)); c.put(c.rect(x-12, g-25, x+12, g-18), rmp(WD, c.N1*.4+.6)); c.box(x-12, g-18, x+12, g-16, '46281a'); c.box(x-12, g-2, x+12, g, '46281a'); c.box(x-12, g-18, x-10, g, '46281a'); c.box(x+10, g-18, x+12, g, '46281a'); c.put(c.rect(x-10, g-16, x+10, g-2) & (np.abs((c.x-x)*.7+(c.y-g+9)) < 1.4), '46281a')
@furn('barrel', 24, 34)
def _(c, x, g):
    c.put((np.abs(c.x-x) < 10-((c.y-g+13)/13)**2*2) & (c.y > g-26) & (c.y < g), rmp(WD, .5+.25*np.sin((c.x-x)*1.6)-(c.x-x)*.02)); c.oval(x, g-26, 8, 3, 'a56d43'); c.oval(x, g-26, 6, 2, '633a24')
    for y in (21, 6): c.put((np.abs(c.x-x) < 9.7) & (np.abs(c.y-g+y) < 1.2), '5c5c66')
@furn('table', 158, 50)
def _(c, x, g):
    for d in (-68, 64): c.box(x+d, g-18, x+d+5, g, '46281a')
    c.put(c.poly([(x-70, g-36), (x+70, g-36), (x+76, g-19), (x-76, g-19)]), rmp(WD, c.N1*.5+.42)); c.box(x-76, g-19, x+76, g-15, '46281a'); c.put(c.poly([(x-60, g-31), (x+60, g-31), (x+63, g-23), (x-63, g-23)]), 'c8bea6')
    for d in (-46, -16, 16, 46): c.oval(x+d, g-27, 8, 2.6, 'f0ece0'); c.oval(x+d, g-27, 5, 1.5, 'b8b0a0'); c.box(x+d+10, g-33, x+d+12, g-28, '88a4c8')
    c.tube([(x, g-40, 1), (x, g-28, 1.4)], BR, amb=.4); c.tube([(x-9, g-42, 1), (x, g-37, 1), (x+9, g-42, 1)], BR, amb=.4)
    for d in (-9, 0, 9): c.box(x+d-1, g-49+(d == 0), x+d+1, g-42, 'e6dcb8')
@furn('chair', 20, 38)
def _(c, x, g):
    for d in (-7, 5): c.box(x+d, g-15, x+d+2, g, '46281a')
    c.put(c.rect(x-7, g-36, x+7, g-15), rmp(WD, c.N3*.4+.25)); c.box(x-5, g-33, x+5, g-18, '62222b'); c.box(x-7, g-37, x+7, g-35, '825031'); c.put(c.rect(x-8, g-18, x+8, g-13), rmp(RED, c.N2*.4+.4))
S = {}
def spr(name, c, ax, ay, **k): S[name] = (c, ax, ay, k)
for k, (c, ax, ay) in F.items(): spr(k, c, ax, ay)
# ------------------------------------------------------------ small things
c = Cv(8, 11); c.oval(2.5, 8.5, 2.5, 2, 'f0d275'); c.box(4, 1, 5, 9, 'f0d275'); c.box(4, 1, 8, 3, 'f0d275'); spr('note', c, 4, 9)
c = Cv(14, 10); c.box(1, 2, 10, 8, '3f8a3a'); c.box(1, 2, 10, 4, '6cc060'); c.box(1, 2, 3, 8, 'd3a742'); c.box(10, 3, 12, 7, 'e0e8ea'); spr('battery', c, 6, 8)
for i, (dx, h) in enumerate(((0, 6), (.6, 7), (-.6, 6.5))):
    c = Cv(7, 10); c.put(((c.x-3-dx*(8-c.y)/8)/1.9)**2+((c.y-6)/h*1.8)**2 < 1, 'ffb347'); c.oval(3, 7, 1.2, 2, 'fff6d8'); spr(f'flame{i}', c, 3, 9)
# ------------------------------------------------------------ people
P = dict(
 percy=dict(coat='24222c', lite='3e3a4a', leg='16141c', hair='8a8a92', skin='d8aa88', shirt='e0dcd4', tie='7a2734', bald=1),
 ottilie=dict(coat='2f7a72', lite='55a89c', leg='1f544f', hair='c07a34', skin='e0b494', dress=1, long=1, gem='f0d275'),
 brine=dict(coat='28407a', lite='4664a8', leg='c8c4b8', hair='e6e6e0', skin='c98a68', beard='e6e6e0', hat='f0ece0', brim='1a2440', tie='f0d275'),
 basil=dict(coat='dcd8cc', lite='ffffff', leg='4a4e58', hair='3a241a', skin='b98058', hat='f4f0e8', brim='c8c4b8', tall=1, tash='3a241a', tie='a83040'),
 fennel=dict(coat='4a7a34', lite='78a850', leg='5a4030', hair='7a4a24', skin='8a5a3c', hat='d8b45c', brim='d8b45c', wide=1, tie='e6dcb8', long=1),
 quill=dict(coat='7a5aa8', lite='a888d0', leg='30283c', hair='1c1820', skin='e0b494', glass=1, tie='e0dcd4', shirt='e0dcd4'),
 vane=dict(coat='b02c44', lite='e05a6c', leg='7a1a2e', hair='14101a', skin='a8704c', dress=1, bob=1, gem='f4f0e8'),
 mort=dict(coat='d07a2c', lite='f0a458', leg='6a4a34', hair='5a4636', skin='d8a080', wide_body=1, tash='5a4636', tie='3f7a38'))
def person(p, face, fr):
    c = Cv(40, 58); x, g = 20, 54; b = lambda x0, y0, x1, y1, k: c.box(x+x0, g+y0, x+x1, g+y1, k); step = (0, 1, -1)[fr]; bob = 1 if fr else 0; W = 1 if p.get('wide_body') else 0
    dk = '%02x%02x%02x' % tuple(int(v*.62) for v in hx(p['coat'])); hr = p['hair']; hd = '%02x%02x%02x' % tuple(int(v*.7) for v in hx(hr))
    if p.get('dress'):
        for o in ((-3, 1) if not step else (-4, 2)): b(o, -2, o+2, 0+(step > 0)*(o > 0)*0, '160c0c')
        for r in range(21): c.put((np.abs(c.x-x+.5-step*r*.05) < 3.6+r*.23) & (c.y == g-22+r), p['coat'] if r % 6 else p['lite'])
        c.put((np.abs(c.x-x-2.5) < 1) & (c.y > g-20) & (c.y < g-2), dk); c.put((np.abs(c.x-x+3.5) < .6) & (c.y > g-20) & (c.y < g-2), p['lite'])
    elif face == 's':
        for i, k in ((1, dk if 0 else p['leg']), (-1, p['leg'])):
            o = step*i*3; b(o-2, -13, o+2, -1, k); b(o-2, -2, o+4, 0, '0c0808')
            if i > 0: b(o-2, -13, o-1, -1, '0c0808')
    else:
        l, r = (2 if step > 0 else 0), (2 if step < 0 else 0); b(-4-W, -13, 0, -1-l, p['leg']); b(1, -13, 5+W, -1-r, p['leg']); b(-4-W, -2-l, 0, -l, '0c0808'); b(1, -2-r, 5+W, -r, '0c0808'); b(0, -13, 1, -3, '0c0808')
    y = -bob; B = lambda x0, y0, x1, y1, k: b(x0, y0+y, x1, y1+y, k)
    if not p.get('dress'): B(-5-W, -18, 5+W, -10, p['coat']); B(-5-W, -18, -3-W, -10, dk)
    B(-5-W, -30, 5+W, -17, p['coat']); B(-5-W, -30, -3-W, -17, dk); B(3+W, -30, 5+W, -18, p['lite'] if face != 'b' else p['coat']); B(-4, -31, 4, -29, p['coat'])
    if face == 'f':
        if p.get('shirt'): B(-2, -30, 2, -20, p['shirt'])
        if p.get('tie'): B(-1, -29, 1, -26, p['tie'])
        if p.get('gem'): B(-1, -28, 1, -27, p['gem'])
        if not p.get('dress'): B(0, -20, 1, -11, dk)
        B(-7-W, -29, -5-W, -17, dk); B(-7-W, -17, -5-W, -15, p['skin']); B(5+W, -29, 7+W, -20, p['lite']); B(4+W, -20, 7+W, -17, p['skin']); B(4+W, -18, 7+W, -14, 'b0b0b4')
    elif face == 'b': B(-7-W, -29, -5-W, -17, dk); B(-7-W, -17, -5-W, -15, p['skin']); B(5+W, -29, 7+W, -18, p['lite'])
    else:
        B(2, -28, 9, -25, p['lite']); B(2, -25, 8, -24, dk); B(9, -28, 11, -24, p['skin']); B(11, -28, 15, -25, 'b0b0b4'); B(15, -29, 17, -24, 'd8d8c8')
        if p.get('tie'): B(3, -30, 5, -28, p['tie'])
    B(-1, -32, 2, -30, p['skin']); B(-4, -39, 4, -32, p['skin']); B(-3, -40, 3, -31, p['skin'])
    if face == 'b':
        if not p.get('bald'): B(-4, -41, 4, -33, hr); B(-4, -41, -2, -33, hd)
        else: B(-4, -37, 4, -33, hr)
        if p.get('long'): B(-4, -41, 4, -26, hr); B(-4, -36, -2, -26, hd)
        if p.get('bob'): B(-5, -41, 5, -31, hr)
    elif face == 'f':
        if not p.get('bald'): B(-4, -42, 4, -38, hr); B(-4, -40, -3, -35, hd); B(3, -40, 4, -35, hr)
        else: B(-5, -38, -4, -34, hr); B(4, -38, 5, -34, hr)
        if p.get('long'): B(-5, -40, -3, -27, hd); B(3, -40, 5, -27, hr)
        if p.get('bob'): B(-5, -41, -3, -31, hr); B(3, -41, 5, -31, hr); B(-4, -42, 4, -37, hr)
        B(-2, -36, -1, -34, '0c0808'); B(1, -36, 2, -34, '0c0808'); B(-1, -32, 1, -31, '8a4a3c')
        if p.get('glass'): B(-3, -36, -1, -34, 'd8e8f0'); B(1, -36, 3, -34, 'd8e8f0'); B(-1, -36, 1, -35, '0c0808')
        if p.get('beard'): B(-4, -34, 4, -30, p['beard']); B(-3, -30, 3, -28, p['beard']); B(-1, -33, 1, -32, '8a4a3c')
        if p.get('tash'): B(-3, -34, 3, -32, p['tash'])
    else:
        if not p.get('bald'): B(-4, -42, 3, -38, hr); B(-5, -41, -2, -34, hr); B(-5, -41, -4, -34, hd)
        else: B(-5, -38, -2, -34, hr)
        if p.get('long'): B(-6, -40, -3, -26, hr); B(-6, -40, -5, -26, hd)
        if p.get('bob'): B(-5, -42, 3, -37, hr); B(-6, -41, -1, -31, hr)
        B(2, -36, 3, -34, '0c0808'); B(4, -35, 5, -33, p['skin'])
        if p.get('glass'): B(1, -36, 4, -34, 'd8e8f0'); B(-3, -36, 1, -35, '0c0808')
        if p.get('beard'): B(-1, -34, 4, -30, p['beard']); B(0, -30, 4, -28, p['beard'])
        if p.get('tash'): B(1, -34, 5, -32, p['tash'])
    if p.get('hat'):
        w = 9 if p.get('wide') else 6; B(-w, -41, w, -39, p['brim']); h = 52 if p.get('tall') else 45
        B(-4, -h, 4, -41, p['hat'])
        if p.get('tall'): B(-6, -h, 6, -46, p['hat']); B(-6, -47, 6, -46, 'c8c4b8')
        if p.get('brim') == '1a2440': B(-5, -46, 5, -41, p['hat']); B(-5, -42, 5, -41, 'f0d275')
        if p.get('wide'): B(-4, -42, 4, -41, 'a83040')
    # dark outline so people read against dark floors
    m = c.M; o = np.zeros_like(m); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]; c.put(o & ~m, '08060a'); return c
for n, p in P.items():
    for f in 'sfb':
        for i in range(3): spr(f'{n}_{f}{i}', person(p, f, i), 20, 54)
# ------------------------------------------------------------ AJR mode: the band, as cartoons
BP = dict(
 jack=dict(coat='c8902c', lite='f0c050', leg='28304a', hair='5a3820', skin='e4b896', shirt='f4f0e8', cap=1),
 adam=dict(coat='30508c', lite='5480c4', leg='1c1c26', hair='3a2418', skin='dcae8a', beard='4a2e1c', shirt='d8d4cc', bass=1),
 ryan=dict(coat='3a7a54', lite='62ac7c', leg='4a3a30', hair='6a4426', skin='e4b896', shirt='f0d275', glass=1, uke=1))
def bandman(p, face, fr):
    """Out of their minds: arms flung about, leaning into it, head jerking to one side then the other."""
    q = person({k: v for k, v in p.items() if k != 'glass'}, face, fr); c = Cv(92, 72); x, g = 46, 67; bob = 1 if fr else 0; y = g-bob; side = face == 's'
    if side: q.M[24:31, 25:] = False; q.M[24:29, 22:25] = True; q.A[24:29, 22:25] = hx(p['coat'])
    else: q.M[23:41, :15] = False; q.M[23:41, 25:] = False
    jerk = (0, -2, 2)[fr]
    for r in range(58):  # lean the body, throw the head
        up = 54-r; o = round((up-12)*.2) if side and up > 12 else 0; o += jerk if up > 31 else 0; X = x-20+o
        c.A[9+4+r, X:X+40] = q.A[r]; c.M[9+4+r, X:X+40] = q.M[r]
    lean = lambda h: round((h-12)*.2) if side and h > 12 else 0
    def limb(pts, k, r):
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            for t in np.linspace(0, 1, 24): c.put((c.x-(x+x0+(x1-x0)*t))**2+(c.y-(y+y0+(y1-y0)*t))**2 < r*r, k)
    def arm(pts, k, spread):
        limb(pts, k, 2.3); hx0, hy0 = pts[-1]; limb([(hx0, hy0), (hx0+.1, hy0)], p['skin'], 2.5); a = math.atan2(hy0-pts[-2][1], hx0-pts[-2][0])
        for d in (-.95, -.35, .3, .95): limb([(hx0, hy0), (hx0+math.cos(a+d)*spread, hy0+math.sin(a+d)*spread)], p['skin'], .9)
        return a
    dk = '%02x%02x%02x' % tuple(int(v*.62) for v in hx(p['coat'])); L = lean(28)
    def tool(at, a):  # whatever they were holding, now a weapon
        hx0, hy0 = at; e = lambda n: (hx0+math.cos(a)*n, hy0+math.sin(a)*n)
        if p.get('uke'): limb([at, e(9)], '3a2418', 1.4); limb([e(12), e(13)], 'b87838', 4.6); limb([e(17), e(18)], 'b87838', 3.6); limb([e(13), e(13.2)], '1c1410', 1.5)
        elif p.get('cap'): limb([at, e(5)], '707078', 1.5); limb([e(7), e(7.2)], 'd8d8c8', 2.8)
    if p.get('bass'):  # the bass bangs about on their back
        neck = [(-6+L, -20), (-17+L//2, -46)] if side else [(6, -14), (17, -48)]; M = c.M.copy(); A = c.A.copy(); limb(neck, '3a2418', 1.5); limb([neck[1], (neck[1][0]+.1, neck[1][1]-2)], 'a83040', 2.8); limb([neck[0], (neck[0][0]+.5, neck[0][1]+4)], 'a83040', 6.5 if face != 'f' else 5)
        if face != 'b': c.A[M] = A[M]
    if side:
        far = [(3+L, -27), (12+L, -31+fr*2), (20+L, (-40, -33, -44)[fr])]; near = [(1+L, -26), (10+L, (-22, -30, -20)[fr]), (20+L, (-28, -41, -23)[fr])]
        arm(far, dk, 6); a = arm(near, p['lite'], 6.5); tool(near[-1], a-.5) if not p.get('bass') else None
    else:
        hi, lo = [(5, -27), (14, -33), (17, -48)], [(5, -27), (15, -26), (25, -32)]; l, r = ((hi, hi), (hi, lo), (lo, hi))[fr]
        a = arm([(-u, v) for u, v in l], dk, 6.5); b = arm(r, p['lite'], 6.5); tool(r[-1], b) if not p.get('bass') else None
    hxx = x+lean(36)+jerk; b = lambda x0, y0, x1, y1, k: c.box(hxx+x0, y+y0, hxx+x1, y+y1, k)
    if p.get('cap'):  # trapper hat, flaps flying
        b(-6, -46, 6, -39, '6a3a24'); b(-5, -48, 5, -45, '7e4a30'); b(-6, -40, 6, -37 if face != 'b' else -34, 'd8c4a0')
        for d in ((1, -1) if not side else (-1,)): limb([(hxx-x+d*6, -38), (hxx-x+d*(9+fr), (-31, -36, -33)[fr])], '6a3a24', 2.2); limb([(hxx-x+d*(9+fr), (-31, -36, -33)[fr])]*2, 'd8c4a0', 1.8)
    else:  # hair standing on end
        big = p.get('uke')
        for i in range(11): a = math.pi*(.96+1.08*i/10); n = (9 if big else 7)+(i*7+fr*3) % 4; limb([(hxx-x+math.cos(a)*4-side, -39+math.sin(a)*3), (hxx-x+math.cos(a)*n-side, -39+math.sin(a)*n)], (p['hair'], '8a5c36' if big else '4c3020')[i % 2], 1.9 if big else 1.4)
    if face == 'f': b(-3, -34, 3, -30, '1a0408'); b(-3, -34, 3, -33, 'fffaf0'); b(-2, -31, 2, -30, 'c84858')
    if side: b(1, -34, 5, -30, '1a0408'); b(1, -34, 5, -33, 'fffaf0')
    if p.get('glass') and face != 'b':
        for k in ((-4, 0) if face == 'f' else (1,)): b(k, -39, k+5-(face == 'f'), -34, '1c1410')
    m = c.M; o = np.zeros_like(m); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]; c.put(o & ~m, '08060a'); return c, hxx-x, bob
for n, p in BP.items():
    for f in 'sfb':
        for i in range(3): spr(f'{n}_{f}{i}', bandman(p, f, i)[0], 46, 67)
for f, xs in (('s', (2,)), ('f', (-4, 1))):  # wide eyes that shine in the dark, one bigger than the other
    for i in range(3):
        _, hd, bob = bandman(BP['jack'], f, i); c = Cv(24, 8)
        for n, k in enumerate(xs): c.box(12+hd+k-(hd if hd > 8 else 0), 2-(n == 0), 15+hd+k-(hd if hd > 8 else 0), 5, 'fffbe0'); c.box(13+hd+k-(hd if hd > 8 else 0), 3, 14+hd+k-(hd if hd > 8 else 0), 4, 'd02030')
        spr(f'bandeyes_{f}{i}', c, 12-(hd if hd > 8 else 0), 40+bob)
def bandface(n, p, bg):
    c = Cv(320, 222, seed=9); T = c.tube; X = 160; r = np.hypot((c.x-X)/1.2, c.y-120); a = np.arctan2(c.y-120, c.x-X); c.put(c.y >= 0, '060408')
    c.put((np.sin(a*14) > 0) & (r > 40), rmp(ramp('0a0610', bg[0], bg[1]), np.clip(r/230+c.N2*.15-.1, 0, 1)))
    sk = ramp('3a1c18', '7a4634', 'b87858', 'e0a884', 'f4ccaa', 'ffe4c8'); hr = ramp('140a08', '2a1610', p['hair'], '9a6a40')
    T([(X, 190, 34), (X, 260, 50)], sk); T([(X-120, 250, 50), (X, 236, 34), (X+120, 250, 50)], ramp('0a0a10', p['coat'], p['lite']))
    if not p.get('cap'):
        for i in range(26): q = math.pi*(.93+1.14*i/25); R = 84+(i % 3)*9; T([(X+math.cos(q)*R, 88+math.sin(q)*R*.82, 21 if p.get('uke') else 14)]*2, hr, tex=c.N3, tw=.5)
    for d in (1, -1): T([(X+d*80, 98, 13), (X+d*78, 116, 9)], sk, amb=.05)
    T([(X, 74, 72), (X, 110, 74), (X, 146, 62)], sk, amb=.2, tw=.16)
    if p.get('beard'):
        for i in range(60): q = math.pi*(-.06+1.12*i/59); T([(X+math.cos(q)*68, 128+math.sin(q)*64, 11)]*2, hr, tex=c.N3, tw=.6)
    if p.get('cap'):
        fur = ramp('6a5038', 'a88a64', 'd8c4a0', 'f4e8cc'); hat = ramp('24100a', '4a2616', '6a3a24', '8e5636')
        T([(X-46, 26, 44), (X, 12, 50), (X+46, 26, 44)], hat)
        for d in (1, -1): T([(X+d*84, 56, 20), (X+d*92, 130, 22), (X+d*84, 168, 15)], hat); T([(X+d*82, 60, 13), (X+d*84, 160, 12)], fur, tex=c.N3, tw=.8)
        for i in range(24): T([(X-88+i*7.6, 44-math.sin(i/23*math.pi)*10, 14)]*2, fur, tex=c.N3, tw=.8)
    else:
        for row in range(3):
            for i in range(13): u = i/12*2-1; T([(X+u*(40+row*12), 2+row*13+u*u*18, 17)]*2, hr, tex=c.N3, tw=.5)
        for i in range(15): u = i/14*2-1; T([(X+u*66, 36+u*u*20, 16 if p.get('uke') else 11)]*2, hr, tex=c.N3, tw=.5)
    for d in (1, -1):
        e = X+d*33; c.oval(e, 92, 27, 25, '2a100c'); c.oval(e, 92, 24, 22, 'fffbf0')
        for k in range(7): q = k*.9+d; T([(e+math.cos(q)*22, 92+math.sin(q)*20, .9), (e+math.cos(q+.25)*13, 92+math.sin(q+.25)*12, .6)], ramp('d04040', 'd04040'))
        c.oval(e-d*4, 94, 7, 7, '3a6a8a'); c.oval(e-d*4, 94, 3.4, 3.4, '050305'); c.oval(e-d*4-2, 91, 1.6, 1.6, 'ffffff')
        T([(X+d*14, 66, 5), (X+d*40, 56, 5.5), (X+d*58, 66, 3)], hr, tex=c.N3)
        if p.get('glass'): c.put(c.ell(e, 92, 31, 29) & ~c.ell(e, 92, 27, 25), '1c1410')
    if p.get('glass'): c.box(X-4, 88, X+4, 92, '1c1410')
    T([(X, 98, 7), (X-1, 118, 10)], sk, amb=.25)
    k = c.y-(136-((c.x-X)/58)**2*16); mo = (k > 0) & c.ell(X, 138, 62, 58); c.put(c.ell(X, 138, 66, 62) & (k > -4), '7a2a2a'); c.put(mo, '1a0408'); c.put(mo & c.ell(X, 194, 34, 22), 'c84858')
    for i in range(-7, 7):
        z = (c.x >= X+i*8.4) & (c.x < X+i*8.4+7.4); c.put(mo & z & (k < 17), 'fff8e4'); c.put(mo & z & (k >= 14) & (k < 17), 'd0c4a8')
        c.put(mo & z & (((c.x-X)/60)**2+((c.y-138)/45)**2 > 1), 'f0e6cc')
    for d in (1, -1):  # both hands coming for you
        P0 = (X+d*132, 168)
        T([(X+d*176, 262, 30), (P0[0], P0[1]+14, 21)], ramp('0a0a10', p['coat'], p['lite'])); T([P0+(27,), (P0[0]-d*2, P0[1]-10, 24)], sk, amb=.2, tw=.2)
        for fx, fy, r in ((-44, -26, 9), (-30, -62, 9), (-4, -74, 9.5), (20, -60, 8.5)): kx, ky = P0[0]+d*fx*.62, P0[1]+fy*.62; T([(P0[0]+d*fx*.3, P0[1]+fy*.3, r+2), (kx, ky, r+1), (P0[0]+d*(fx-7), P0[1]+fy, r-2.5)], sk, amb=.24, tw=.2); c.oval(P0[0]+d*(fx-7), P0[1]+fy-2, 3.6, 4.4, 'f4dcc4')
    Image.fromarray(np.clip(c.A, 0, 255).astype('uint8')).quantize(96, dither=0).save(f'{OUT}/face_{n}.png', optimize=True)
for (n, p), bg in zip(BP.items(), (('5a1030', 'c02860'), ('102a6a', '2a64d0'), ('6a4a08', 'e0a820'))): bandface(n, p, bg)
# ------------------------------------------------------------ the Spook
PL = ramp('050307', '0a060c', '110912', '190d1b', '241327', '36203a', '54385a'); AN = ramp('0a0509', '140912', '200e1b', '2e1626', '40223a'); SK = ramp('1c1422', '35283d', '55455e', '78667f', '9a88a0')
BLK = ramp('08040a', '08040a')
def spook(back, fr):
    c = Cv(110, 120, seed=7); X, g = 58, 112; st = (0, 1, -1)[fr]; bob = abs(st); T = c.tube; rng = np.random.default_rng(11)
    def fur(x, y, dx, dy, n, sp):
        for i in range(n): a, b = x+dx*i/n, y+dy*i/n; T([(a, b, 1.3), (a+sp*(2+rng.random()*3), b+1+rng.random()*3, .5)], PL, amb=.1)
    y = g-bob
    for d, s in ((1, st), (-1, -st)):
        up = 3 if s > 0 else 0; T([(X+d*6, y-32, 6), (X+d*12+s*2, g-21-up, 4.5), (X+d*7+s*3, g-10-up, 3), (X+d*9+s*4, g-2-up, 2.4)], PL)
        for t in (-6, 0, 6): T([(X+d*9+s*4, g-2-up, 1.8), (X+d*9+s*4+t, g+1-up, .7)], PL)
    def arm(d, reach):
        r = reach*4; T([(X+d*17, y-55, 8.4), (X+d*27, y-40, 5.8), (X+d*29-r*.4, y-23, 4.2), (X+d*32-r, y-10, 3.3)], PL); fur(X+d*25, y-50, d*6, 28, 8, d)
        for a, e in ((-6, 6), (-2, 9), (3, 9), (7, 5)): T([(X+d*32-r, y-10, 1.9), (X+d*32-r+a, y-10+e*.6, 1.3), (X+d*32-r+a*1.2, y-10+e, .6)], PL)
    arm(1, -st)
    T([(X+1, y-33, 8), (X, y-44, 11), (X-1, y-54, 17)], PL, tex=c.N3, tw=.5); T([(X-14, y-57, 9), (X+15, y-57, 9.5)], PL, tex=c.N3, tw=.5)
    if not back:
        for k in range(3):
            for d in (-1, 1): T([(X-2+d*3, y-49+k*4, 1.2), (X-2+d*(9-k), y-50+k*4, .9)], ramp('190d1b', '2e1a32', '46304c', '5c4462'), amb=.2)
    else: fur(X-3, y-62, 2, 34, 9, 1); fur(X+2, y-62, -2, 34, 9, -1)
    fur(X-16, y-66, 34, 6, 10, 1)
    for d in (1, -1):
        bx, by = X-4+d*7+(4 if back else 0), y-73; q = lambda *p: [(bx+d*a, by-b, r) for a, b, r in p]
        for w in ([(0, 0, 2.8), (9, 6, 2.4), (19, 8, 2), (27, 14, 1.5), (29, 23, 1.1), (34, 27, .7)], [(9, 6, 1.8), (12, 14, 1.4), (9, 21, .7)], [(17, 8, 1.7), (18, 17, 1.3), (23, 24, 1), (21, 30, .6)], [(23, 10, 1.3), (32, 10, 1), (37, 15, .6)]): T(q(*w), AN, amb=.3)
        for a, l in ((13, 9), (20, 13), (25, 7)): T(q((a, 6, .8), (a, 6-l, .6)), AN, amb=.1)
    arm(-1, st)
    if back: T([(X, y-70, 9), (X, y-62, 9)], PL); fur(X-8, y-74, 16, 4, 7, 1); return c
    T([(X-3, y-70, 9), (X-8, y-64, 8)], PL); T([(X-6, y-69, 7), (X-12, y-62, 6), (X-18, y-54, 4.2)], SK, tex=c.N3, tw=.55)
    for k in range(3): T([(X-3+k*2, y-73+k*2, .7), (X-15+k*3, y-57+k, .6)], ramp('201022', '201022'))
    c.oval(X-13.5, y-66, 3, 3, '08040a'); c.oval(X-4.5, y-65, 3, 3, '08040a'); T([(X-21, y-50, 1.6), (X-14, y-49, 1.8), (X-7, y-54, 1.6)], BLK)
    for k in range(5): e = (k > 2)*(k-2); c.box(X-21+k*3, y-51-e, X-20+k*3, y-48-e, 'd8cbb8')
    return c
for i in range(3): spr(f'spook_s{i}', spook(False, i), 58, 112); spr(f'spook_b{i}', spook(True, i), 58, 112)
c = Cv(18, 8)
for ex, ey in ((3, 3), (12, 4)): c.put((c.x-ex)**2+(c.y-ey)**2 < 2, 'ff6a50'); c.put((c.x-ex)**2+(c.y-ey)**2 < .5, 'ffd0a0')
spr('eyes', c, 17-0, 112-41+0)  # placed by scene.js from the head position
# ------------------------------------------------------------ the face that fills your screen
c = Cv(320, 222, seed=5); T = c.tube; c.put(c.y >= 0, '050307'); V = ((c.x-160)/190)**2+((c.y-110)/130)**2; c.put(V < 1, rmp(ramp('050307', '0a060e', '120a18', '1c0f24'), 1-V+c.N2*.2-.2))
for d in (1, -1):
    q = lambda *p: [(160+d*a, b, r) for a, b, r in p]
    for w in ([(34, 60, 10), (70, 36, 9), (104, 28, 7), (136, 4, 5), (142, -10, 4)], [(70, 36, 7), (80, 8, 5), (70, -10, 3)], [(104, 28, 6), (142, 40, 4), (168, 26, 2)], [(52, 48, 5), (40, 18, 4), (48, -8, 2)]): T(q(*w), AN, amb=.4)
T([(160, 90, 74), (160, 150, 66), (160, 226, 90)], PL, tex=c.N3, tw=.7)
for i in range(70):
    a = c.rng.random()*math.pi*2; x, y = 160+math.cos(a)*76, 116+math.sin(a)*84; T([(x, y, 3), (x+math.cos(a)*(10+c.rng.random()*16), y+math.sin(a)*14+5, .7)], PL)
FS = ramp('1c1422', '35283d', '55455e', '78667f', '9a88a0', 'c0b0c2'); T([(160, 66, 50), (160, 92, 46), (160, 126, 34), (160, 146, 27)], FS, tex=c.N3, tw=.6, amb=.16)
for d in (1, -1): T([(160+d*46, 92, 9), (160+d*36, 112, 9), (160+d*26, 132, 7)], FS, tex=c.N3, tw=.5); T([(160+d*6, 70, 5), (160+d*30, 60, 7), (160+d*48, 70, 5)], FS, tex=c.N3)
for d in (1, -1): c.put(c.ell(160+d*24, 84, 15, 14), '040205'); c.oval(160+d*22, 86, 5, 5, 'a02818'); c.oval(160+d*22, 86, 3, 3, 'ff6a40'); c.oval(160+d*21, 85, 1.3, 1.3, 'ffe8c0'); c.put(c.poly([(160+d*2, 112), (160+d*9, 126), (160+d*3, 124)]), '040205')
for pts in ([(150, 24), (154, 44), (148, 60), (152, 66)], [(186, 36), (178, 50), (182, 58)], [(128, 52), (134, 62)]):
    for a, b in zip(pts, pts[1:]): T([(a[0], a[1], 1), (b[0], b[1], .8)], ramp('1c1422', '1c1422'))
mo = c.ell(160, 176, 46, 40) & (c.y > 142); c.put(mo, '040204'); c.put(c.ell(160, 188, 30, 24), '12060e')
T([(116, 160, 6), (124, 196, 8), (160, 214, 9), (196, 196, 8), (204, 160, 6)], FS, tex=c.N3, tw=.6)
for i in range(9): x = 124+i*9; l = 16+(i*7 % 5)*3; T([(x, 146+abs(i-4)*1.0, 4), (x+(i-4)*.3, 146+l*.6, 3), (x+(i-4)*.5, 146+l, .7)], ramp('6a5a4c', 'a09078', 'cfc2a4', 'ece2c8'), amb=.3, tw=.3)
for i in range(7): x = 133+i*9; l = 14+(i*5 % 4)*3; T([(x, 206-abs(i-3)*2.4, 3.6), (x, 206-abs(i-3)*2.4-l, .7)], ramp('6a5a4c', 'a09078', 'cfc2a4', 'ece2c8'), amb=.25, tw=.3)
Image.fromarray(np.clip(c.A, 0, 255).astype('uint8')).quantize(96, dither=0).save(f'{OUT}/face.png', optimize=True)
# a ghost's shape is made from the person sprites by the renderer
# ------------------------------------------------------------ rooms
PAD, RW, H, FY = 80, 640, 222, 86
ROOMS = [dict(wall='g', floor='wood', rug=(268, 149, 118, 37, '28365c', '5a1c26')), dict(wall='p', floor='wood', rug=(210, 160, 96, 30, '4a2440', 'a87f38')), dict(wall='glass', floor='stone'), dict(wall='r', floor='wood', rug=(250, 160, 90, 28, '2c4a3c', '7a5a2a')), dict(wall='g', floor='check', rug=(240, 156, 70, 50, '6a1e2a', 'a87f38')), dict(wall='gold', floor='parquet'), dict(wall='r', floor='wood', rug=(230, 164, 110, 32, '5a3a20', '2c4a3c')), dict(wall='tile', floor='check2'), dict(wall='b', floor='wood', rug=(250, 160, 130, 38, '5a1c26', '28365c'))]
WALLS = dict(g=('16261f', '1d3228', '254033', '35564a', '5d6b45'), p=('241a2c', '30223a', '3c2c48', '5a4468', '7a6a58'), r=('2c1418', '3a1a20', '48222a', '6a363c', '8a6a3c'), b=('16202e', '1e2c3e', '283a50', '3c5470', '7a7a5a'), gold=('342a18', '443720', '544428', '7a6438', 'a88a4c'))
def room(i, d, meta):
    c = Cv(RW, H, seed=40+i); X = lambda x: x+PAD; rng = np.random.default_rng(90+i)
    if d['wall'] in WALLS:
        a, b, e, m, k = WALLS[d['wall']]; c.put(c.y < FY, rmp(ramp(a, b, e), c.N3*.9)); D = np.abs((c.x % 16)-8)/8+np.abs((c.y % 20)-10)/10; c.put((c.y < FY) & (D < .62) & (D > .36), m); c.put((c.y < FY) & (D < .16), k)
    elif d['wall'] == 'tile':
        c.put(c.y < FY, rmp(ramp('3c4a4a', '4a5a58', '5a6c68', '6c807a'), c.N2*.8+.1)); c.put((c.y < FY) & ((c.x % 12 < 1) | (c.y % 10 < 1)), '2a3434')
        for x in range(316, 420, 18): c.tube([(X(x), 18, 1), (X(x), 26, 1)], STL); c.oval(X(x), 32, 5+(x % 3), 6, 'b9643e' if x % 4 else '828e9c')
        c.box(X(308), 16, X(416), 18, '343a46')
    else:
        c.put(c.y < FY, '10241f'); c.put((c.y < 62), rmp(ramp('0c1a24', '122634', '183244'), c.noise(20, 8, 9)))
        for x in range(0, RW, 30): c.box(x, 0, x+3, 64, '3c5a4c')
        for y in (20, 42): c.box(0, y, RW, y+2, '3c5a4c')
    c.put(c.rect(0, 0, RW, 5), rmp(WD, c.N1*.7)); c.box(0, 5, RW, 6, '120a08')
    c.put(c.rect(0, 62, RW, FY), rmp(WD if d['wall'] not in ('tile', 'glass') else STN, c.N3*.62)); c.box(0, 62, RW, 64, '9a663e'); c.box(0, 82, RW, FY, '57331f')
    for x in range(4, RW, 26): c.box(x, 67, x+20, 79, '1e100c'); c.put(c.rect(x+1, 68, x+20, 79), rmp(WD, c.N3*.5+.1)); c.box(x+1, 78, x+20, 79, '825031')
    f = d['floor']; fl = c.y >= FY
    if f in ('wood', 'parquet'):
        y = FY
        while y < H:
            h = 4+int((y-FY)/22); t = rng.random()*.16; c.put(c.rect(0, y, RW, y+h), rmp(WD, c.N1*.62+.22+t+(.1 if f == 'parquet' else 0))); c.box(0, y, RW, y+1, '1a0e0a'); x = int(rng.integers(0, 70))
            while x < RW: c.box(x, y, x+1, y+h, '1a0e0a'); c.box(x+1, y+1, x+2, y+h, '8f5a37'); x += int(rng.integers(20, 40) if f == 'parquet' else rng.integers(45, 100))
            y += h
    else:
        dep = np.maximum(c.y-FY, 0); v = np.sqrt(dep/136)*0+dep/136; row = np.floor(np.power(v, .85)*(8 if f == 'stone' else 7)); cx = (c.x-RW/2)/(.82+.24*v); col = np.floor(cx/(34 if f == 'stone' else 30)+(row % 2)*(.5 if f == 'stone' else 0)); q = (row+col) % 2 == 0
        if f == 'stone': c.put(fl, rmp(STN, c.N2*.5+.12+((row*7+col*13) % 5)*.03))
        elif f == 'check': c.put(fl & q, rmp(ramp('1c1c22', '26262e', '32323c'), c.N1)); c.put(fl & ~q, rmp(ramp('8a8478', 'a09a8c', 'b4ae9e'), c.N1))
        else: c.put(fl & q, rmp(ramp('3a4a48', '465a56', '546a64'), c.N1)); c.put(fl & ~q, rmp(ramp('8a8678', '9c988a', 'aeaa9a'), c.N1))
        e = np.zeros_like(q); e[1:] |= row[1:] != row[:-1]; e[:, 1:] |= col[:, 1:] != col[:, :-1]; c.put(fl & e, '141216')
    if 'rug' in d:
        cx, cy, w, h, k1, k2 = d['rug']; cx = X(cx); R = lambda i: c.poly([(cx-w+i*1.6, cy-h+i), (cx+w-i*1.6, cy-h+i), (cx+w*1.3-i*1.8, cy+h-i), (cx-w*1.3+i*1.8, cy+h-i)]); K = hx(k1); rr = np.array([K*.55, K*.8, K, K*1.35])
        c.put(R(0), 'a87f38'); c.put(R(2), rmp(rr, c.N1*.8+.1)); c.put(R(6), 'a87f38'); c.put(R(7), k2); c.put(R(12), 'a87f38'); q = R(13); c.put(q, rmp(rr, c.N1*.7)); D = np.abs((c.x-cx)/(w*.5))+np.abs((c.y-cy)/(h*.5)); c.put(q & (D > 1.25) & (np.abs(((c.x+c.y) % 14)-7) < 1.2), K*1.5); c.put(q & (D < 1), k2); c.put(q & (np.abs(D-1) < .07), 'a87f38'); c.put(q & (np.abs(D-.55) < .1), 'a87f38'); c.put(R(0) & (c.N1 > .78), '3c2a20')
    # side walls, seen nearly edge-on
    for sgn, side in ((-1, 'w'), (1, 'e')):
        edge = lambda y: (X(28)-(y-FY)*.09) if sgn < 0 else (X(452)+(y-FY)*.09)
        out = (c.x < edge(c.y)) if sgn < 0 else (c.x > edge(c.y)); dist = np.abs(c.x-edge(c.y)); c.put(out & fl, '0a0708'); c.put(out & fl & (dist < 9), rmp(WD, c.N3*.4+.05)); c.put(out & fl & (dist < 2), '6a4028'); ow = (c.y < FY) & ((c.x < X(28)) if sgn < 0 else (c.x > X(452))); c.put(ow, '0a0708'); c.put(ow & (dist < 9), rmp(WD, c.N3*.4+.05)); c.put((c.y < FY) & (np.abs(c.x-(edge(FY))) < 2), '57331f')
        if any(q['side'] == side for q in meta['doors']):
            m = out & (c.y > 134) & (c.y < 163); c.put(m & (dist < 46), rmp(ramp('3a1a1c', '4e2226', '642c30'), c.N1)); c.put(m & (dist < 46) & ((c.y < 136) | (c.y > 161)), 'a87f38'); c.put(m & (dist >= 30), '060405')
            for y in (131, 164): c.put(out & (dist < 12) & (c.y >= y-34 if y == 131 else c.y >= y-4) & (c.y < y+3), rmp(WD, c.N3*.4+.45))
            c.put(out & (dist < 12) & (c.y > 95) & (c.y < 99), 'a56d43'); c.put(out & (dist > 2) & (dist < 11) & (c.y >= 99) & (c.y < 134), '060405')
    for q in meta['doors']:
        x = X(q['x'])
        if q['side'] == 'n':
            c.box(x-21, 14, x+21, FY, '825031'); c.box(x-19, 16, x+19, FY, '46281a'); c.box(x-16, 19, x+16, FY, '050305'); c.put(c.rect(x-16, 19, x-7, FY), rmp(WD, c.N3*.6+.25)); c.box(x-14, 24, x-9, 46, '46281a'); c.box(x-14, 52, x-9, 79, '46281a'); c.box(x-9, 49, x-7, 52, 'f0d275'); c.put(c.poly([(x-16, FY), (x+16, FY), (x+18, FY+12), (x-18, FY+12)]), rmp(ramp('3a1a1c', '4e2226', '642c30'), c.N1)); c.put(c.poly([(x-18, FY+11), (x+18, FY+11), (x+18, FY+13), (x-18, FY+13)]), 'a87f38')
        if q['side'] == 's':
            c.put(c.poly([(x-18, 200), (x+18, 200), (x+21, H), (x-21, H)]), rmp(ramp('3a1a1c', '4e2226', '642c30'), c.N1)); c.box(x-18, 200, x+18, 202, 'a87f38')
            for d2 in (-1, 1): c.box(x+d2*24-3, 206, x+d2*24+3, H, '825031'); c.box(x+d2*24-3, 206, x+d2*24+3, 208, 'c79a34')
        if q['side'] == 'trap':
            y = q['y']; c.put(c.poly([(x-15, y-6), (x+15, y-6), (x+18, y+7), (x-18, y+7)]), 'c79a34'); c.put(c.poly([(x-13, y-4), (x+13, y-4), (x+15, y+5), (x-15, y+5)]), '040304')
            for k in (-1, 2): c.box(x-6, y+k, x+6, y+k+1, '633a24')
            c.box(x-7, y-3, x-6, y+5, '633a24'); c.box(x+6, y-3, x+7, y+5, '633a24'); c.put(c.poly([(x-14, y-20), (x+14, y-20), (x+15, y-6), (x-15, y-6)]), rmp(ramp('241c22','3a3038','544852'), c.N1)); c.oval(x, y-14, 2.4, 1.6, 'f0d275')
    for x in meta['windows']:
        x = X(x); c.put((c.rect(x-23, 20, x+23, 65)) | (c.ell(x, 20, 23, 16) & (c.y < 21)), '4a2c1c')
        if d['wall'] != 'glass':
            for s in (-1, 1): cx = x+s*25; w = 9-3*np.sin(np.clip((c.y-4)/62, 0, 1)*3.1); c.put((np.abs(c.x-cx) < w) & (c.y > 4) & (c.y < 80), rmp(ramp('1f0810', '3a0f1a', '571826', '7a2734'), .5+.45*np.sin(c.x*1.3+c.y*.03)))
    # pictures where the wall is bare
    busy = [(w-38, w+38) for w in meta['windows']]+[(q['x']-24, q['x']+24) for q in meta['doors'] if q['side'] == 'n']+[(a-b/2-4, a+b/2+4) for a, b, h in meta['tall']]
    if d['wall'] in WALLS:
        x = 48
        while x < 430:
            if all(x+15 < a or x-15 > b for a, b in busy):
                q = X(x); c.box(q-15, 14, q+15, 48, '8a6218'); c.box(q-14, 15, q+14, 47, 'd3a742'); c.put(c.rect(q-12, 17, q+12, 45), rmp(ramp('1a1210', '2a1c16', '38261c'), c.N2)); inn = c.rect(q-12, 17, q+12, 45); c.put(inn & c.ell(q, 46, 8, 9), ['3a2a44', '28405a', '5a2428'][x % 3]); c.oval(q, 30, 4, 5, 'b09070'); c.oval(q, 26, 4.6, 3, '30241e'); c.box(q-2, 29, q-1, 30, '0a0505'); c.box(q+1, 29, q+2, 30, '0a0505'); x += 60
            else: x += 4
    Image.fromarray(np.clip(c.A, 0, 255).astype('uint8')).quantize(255, dither=0).save(f'{OUT}/room{i}.png', optimize=True)
g = Cv(42, 50); m = (g.rect(1, 13, 41, 50)) | (g.ell(21, 13, 20, 12) & (g.y < 14)); g.put(m, rmp(ramp('0e1a30', '16294a', '234068', '3a5d88'), g.noise(16, 5, 9)*.7+g.y/140)); g.put(m & ((np.abs(g.x-21) < 1.3) | (np.abs(g.y-22) < 1) | (np.abs(g.y-36) < 1)), '2f1a12'); spr('glass', g, 21, 50)
g2 = Cv(42, 50); g2.A = np.clip(g.A*2.2+40, 0, 255); g2.M = g.M.copy(); g2.put(m & ((np.abs(g.x-21) < 1.3) | (np.abs(g.y-22) < 1) | (np.abs(g.y-36) < 1)), '2f1a12')
im = Image.new('1', (42, 50)); dr = ImageDraw.Draw(im); dr.line([(28, 2), (22, 12), (30, 20), (18, 32), (24, 38), (14, 49)], fill=1); dr.line([(30, 20), (37, 28), (34, 36)], fill=1); g2.put(np.array(im) & g.M, 'f4faff'); spr('glass_flash', g2, 21, 50)
meta = json.load(open(sys.argv[1]))
for i, d in enumerate(ROOMS): room(i, d, meta[i])
# the front door of the mansion, shut and open, and the lanterns that unlock it
for nm in ('door_shut', 'door_open'):
    c = Cv(56, 70); c.box(0, 4, 56, 70, '46281a'); c.box(2, 6, 54, 70, '825031'); c.box(5, 9, 51, 70, '1e100c'); c.box(0, 2, 56, 6, 'a56d43'); c.box(18, 0, 38, 3, 'c79a34')
    if nm == 'door_shut':
        for x0 in (6, 29):
            c.put(c.rect(x0, 10, x0+21, 70), rmp(WD, c.N3*.55+.35))
            for y0, y1 in ((14, 36), (41, 65)): c.box(x0+3, y0, x0+18, y1, '2f1a12'); c.put(c.rect(x0+4, y0+1, x0+17, y1-1), rmp(WD, c.N3*.5+.25))
        c.box(27, 10, 29, 70, '1e100c'); c.box(20, 37, 36, 43, '566070'); c.box(20, 37, 36, 38, '828e9c'); c.box(25, 34, 31, 47, 'c79a34'); c.box(26, 35, 30, 36, 'f0d275'); c.box(27, 39, 29, 43, '1e100c')
    else:
        c.put(c.rect(12, 10, 44, 70), rmp(ramp('5878a8', '80a4cc', 'a8c8e4', 'd4e8f4'), 1-c.y/85+c.N1*.15)); c.oval(34, 21, 5, 5, 'f4faff'); c.put(c.rect(12, 54, 44, 70), rmp(ramp('1c3040', '2a4658', '3c5c6c'), c.N1)); c.put(c.poly([(24, 54), (31, 54), (41, 70), (15, 70)]), '9ab4bc')
        for a, b in (((5, 9), (12, 14)), ((51, 9), (44, 14))): c.put(c.poly([a, b, (b[0], 66), (a[0], 70)]), rmp(WD, c.N3*.5+.4))
    spr(nm, c, 28, 70)
for nm, glass in (('lantern_off', '1c2830'), ('lantern_on', 'ffd878')):
    c = Cv(16, 28); c.box(6, 0, 10, 1, 'c79a34'); c.box(5, 1, 6, 5, 'c79a34'); c.box(10, 1, 11, 5, 'c79a34'); c.box(4, 5, 12, 7, 'f0d275'); c.box(2, 7, 14, 9, 'c79a34'); c.box(3, 9, 13, 24, '4a3208'); c.box(4, 9, 12, 24, glass); c.box(4, 9, 5, 24, '8a6218'); c.box(11, 9, 12, 24, '8a6218'); c.box(1, 24, 15, 27, 'c79a34'); c.box(1, 24, 15, 25, 'f0d275')
    if nm == 'lantern_on': c.oval(8, 18, 3, 4.5, 'fff4c8')
    else: c.box(6, 11, 7, 18, '4a6068'); c.box(7, 21, 9, 24, 'e0dcd4')
    spr(nm, c, 8, 27)
# ------------------------------------------------------------ atlas: simple shelves
names = sorted(S, key=lambda n: -S[n][0].h); AW = 1024; x = y = sh = 0; pos = {}
for n in names:
    c = S[n][0]
    if x+c.w+1 > AW: x = 0; y += sh+1; sh = 0
    pos[n] = (x, y); x += c.w+1; sh = max(sh, c.h)
AH = y+sh; at = np.zeros((AH, AW, 4), 'uint8'); J = {}
for n in names:
    c, ax, ay, _ = S[n]; x, y = pos[n]; at[y:y+c.h, x:x+c.w] = c.rgba(); J[n] = [x, y, c.w, c.h, int(ax), int(ay)]
Image.fromarray(at).save(f'{OUT}/atlas.png', optimize=True)
json.dump(dict(w=AW, h=int(AH), s=J), open(os.path.join(os.path.dirname(__file__), '..', 'src', 'gfx', 'atlas.json'), 'w'), separators=(',', ':'))
print('atlas', AW, AH, len(J), 'sprites')
face = Image.open(f'{OUT}/face.png').convert('RGB'); face.crop((60, 12, 260, 212)).resize((512, 512), 0).save(f'{OUT}/icon.png', optimize=True); face.crop((0, 27, 320, 195)).resize((1200, 630), 0).save(f'{OUT}/share.png', optimize=True)
