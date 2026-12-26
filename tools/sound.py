"""Makes every sound in the game from scratch. Run: python3 tools/sound.py   (needs numpy and ffmpeg)"""
import numpy as np, os, subprocess, wave
from concurrent.futures import ThreadPoolExecutor
SR = 32000; OUT = os.path.join(os.path.dirname(__file__), '..', 'web', 'audio'); os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(3); T = lambda d: np.arange(int(d*SR))/SR; noise = lambda d: R.standard_normal(int(d*SR))
def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1/SR); g = 1/(1+(lo/np.maximum(f, 1))**6)/(1+(f/hi)**6); return np.fft.irfft(np.fft.rfft(x)*g, len(x))
def env(t, a, d): return np.minimum(1, t/a)*np.exp(-np.maximum(0, t-a)/d)
def verb(x, d=1.6, mix=.35, lo=150, hi=4000):
    n = int(d*SR); ir = band(R.standard_normal(n)*np.exp(-np.arange(n)/SR/(d/5)), lo, hi); ir /= np.sqrt((ir**2).sum()); L = len(x)+n; w = np.fft.irfft(np.fft.rfft(x, L)*np.fft.rfft(ir, L), L); o = np.zeros(L); o[:len(x)] = x; return o+w*mix
def osc(f, kind='sin'):
    p = np.cumsum(np.broadcast_to(f, f.shape))/SR; return np.sin(2*np.pi*p) if kind == 'sin' else 2*(p % 1)-1
def at(L, *parts):
    o = np.zeros(int(L*SR))
    for t0, x in parts: i = int(t0*SR); n = min(len(x), len(o)-i); o[i:i+n] += x[:n]
    return o
S = {}
t = T(1.5); f = 900+700*np.exp(-t*3)+160*np.sin(2*np.pi*23*t)+90*np.sin(2*np.pi*37*t)
S['shriek'] = verb(np.tanh(3*(sum(osc(f*m, 'saw')*a for m, a in ((1, .5), (1.51, .4), (2.03, .3), (.5, .4)))+band(noise(1.5), 1500, 7000)*.9)*np.minimum(1, t/.015)*np.exp(-np.maximum(0, t-.7)/.25))+1.2*np.sin(2*np.pi*(50+60*np.exp(-t*9))*t)*np.exp(-t*3), 1.4, .4)
t = T(.9); f = 620+260*np.sin(np.pi*np.minimum(1, t/.5))-260*t; S['scream'] = verb(band(osc(f*(1+.02*np.sin(2*np.pi*7*t)), 'saw'), 500, 2200)*env(t, .06, .35), 2.6, 1.4, 250, 2200)*.7
t = T(3.6); S['thunder'] = verb(band(noise(3.6), 25, 260)*(np.exp(-t*1.1)*(1+.7*np.sin(2*np.pi*2.3*t)*np.sin(2*np.pi*3.7*t)))+band(noise(3.6), 200, 2400)*np.exp(-t*7)*.5, 2, .6, 30, 700)
t = T(12); w = band(noise(12), 140, 800)*(.5+.35*np.sin(2*np.pi*t/6)+.15*np.sin(2*np.pi*t/4)); h = osc(330+50*np.sin(2*np.pi*t/6)+18*np.sin(2*np.pi*t/3))*(.5+.5*np.sin(2*np.pi*t/12-1.5))*.045; d = sum(np.sin(2*np.pi*round(f0*12)/12*t+k)*a for k, (f0, a) in enumerate(((55, .16), (58.3, .08), (82.4, .06), (110.2, .03))))
w = w+h+d; n = SR; k = np.linspace(0, 1, n); w[:n] = w[:n]*k+w[-n:]*(1-k); S['wind'] = w[:-n]
t = T(1.1)
for i, (a, b) in enumerate(((210, 60), (160, -40))): f = a+b*t+20*np.sin(2*np.pi*3*t); g = (osc(f*.18, 'saw') > .82).astype(float); S[f'creak{i}'] = verb(band(g*(1+noise(1.1)*.3), 300, 2600)*np.sin(np.pi*np.minimum(1, t/1.1))**2, 1.2, .5)
t = T(.45); S['stomp'] = verb(np.sin(2*np.pi*(48+50*np.exp(-t*30))*t)*np.exp(-t*11)+band(noise(.45), 60, 500)*np.exp(-t*22)*.6+at(.45, (.1, band(noise(.2), 900, 3000)*np.exp(-T(.2)*30)*.12)), .8, .35, 50, 900)
t = T(.12); S['step'] = band(noise(.12), 150, 1100)*np.exp(-t*45)
kn = lambda a: (np.sin(2*np.pi*190*T(.25))*np.exp(-T(.25)*32)+np.sin(2*np.pi*430*T(.25))*np.exp(-T(.25)*50)*.6+band(noise(.25), 200, 2500)*np.exp(-T(.25)*70)*.7)*a
S['knock'] = verb(at(1.1, (0, kn(1)), (.24, kn(.85)), (.52, kn(1.1))), 1.8, .8)
t = T(1.6); g = (R.random(160) > .45).repeat(len(t)//160+1)[:len(t)]; S['flicker'] = band((osc(np.full(len(t), 100.), 'saw')+osc(np.full(len(t), 201.), 'saw')*.6)*g*np.exp(-t*1.2), 300, 5000)
S['pick'] = verb(at(.5, (0, np.sin(2*np.pi*660*T(.3))*np.exp(-T(.3)*14)), (.08, np.sin(2*np.pi*990*T(.35))*np.exp(-T(.35)*11))), .6, .2)
S['click'] = at(.08, (0, band(noise(.05), 1500, 7000)*np.exp(-T(.05)*160)), (.03, band(noise(.05), 900, 4000)*np.exp(-T(.05)*200)*.7))
sn = lambda d: band(noise(d), 700, 3800)*np.sin(np.pi*T(d)/d)**.6
S['sniff'] = verb(at(1.2, (0, sn(.22)), (.3, sn(.2)*.9), (.6, sn(.42)*1.1)), .6, .2)
t = T(.6); S['morph'] = verb(osc(420*np.exp(-t*4)+60)*np.exp(-t*4)+band(noise(.6), 400, 3000)*np.exp(-t*7)*.5, 1, .4)
t = T(.8); S['boo'] = verb(np.tanh(2.4*(osc(70+140*np.exp(-t*7), 'saw')+osc(105+190*np.exp(-t*7), 'saw')*.7+band(noise(.8), 200, 2500)*.8))*np.exp(-t*4.5), 1.2, .4)
be = lambda f, d: sum(np.sin(2*np.pi*f*m*T(d))*np.exp(-T(d)*k)*a for m, k, a in ((.5, .8, .6), (1, 1.1, 1), (1.19, 1.6, .7), (1.5, 2.2, .4), (2, 2.6, .5), (2.74, 4, .3)))
S['bell'] = verb(be(196, 4), 2.4, .5)
S['reveal'] = verb(at(2.4, (0, be(98, 2.4)), (0, band(noise(2.4), 60, 400)*np.exp(-T(2.4)*2)*.6)), 2, .6)
S['sunrise'] = verb(sum(at(4, (i*.16, np.sin(2*np.pi*f*T(3))*np.exp(-T(3)*1.3)+.4*np.sin(4*np.pi*f*T(3))*np.exp(-T(3)*2.4))) for i, f in enumerate((262, 330, 392, 523, 659, 784))), 2.4, .5)
S['tick'] = at(.1, (0, np.sin(2*np.pi*1150*T(.09))*np.exp(-T(.09)*60)))
hb = lambda a: np.sin(2*np.pi*(44+30*np.exp(-T(.3)*25))*T(.3))*np.exp(-T(.3)*14)*a
S['heart'] = at(.6, (0, hb(1)), (.2, hb(.7)))
# The gramophone's own tune, for when the real record can't be reached, and the crackle over both
note = lambda m, d, a=1: sum(np.sin(2*np.pi*440*2**((m-69)/12)*h*T(d))*v for h, v in ((1, 1), (2, .5), (3, .3), (4, .12)))*np.exp(-T(d)*1.7)*np.minimum(1, T(d)/.012)*a
B = .46; w = []
for bar, (root, ch, mel) in enumerate(zip((45, 41, 38, 40)*4, ((57, 60, 64), (57, 60, 65), (57, 62, 65), (56, 59, 64))*4, ((76, 0, 72), (77, 76, 72), (74, 0, 77), (76, 71, 68), (69, 71, 72), (72, 0, 69), (74, 72, 71), (71, 0, 68), (76, 77, 76), (81, 0, 77), (77, 74, 69), (68, 71, 76), (72, 71, 69), (65, 69, 72), (71, 69, 68), (69, 0, 0)))):
    t0 = bar*3*B; w += [(t0, note(root, 1.6, .9))]+[(t0+k*B, note(n, .7, .22)) for k in (1, 2) for n in ch]+[(t0+k*B, note(n, 1.5, .62)) for k, n in enumerate(mel) if n]
L = 48*B; x = at(L+2, *w); x[:2*SR] += x[int(L*SR):int(L*SR)+2*SR]; S['waltz'] = band(x[:int(L*SR)], 60, 6000)
n = 6*SR; c = np.zeros(n); i = R.integers(0, n, 130); c[i] = R.standard_normal(130)**3; S['crackle'] = np.fft.irfft(np.fft.rfft(c)/(1+(np.fft.rfftfreq(n, 1/SR)/5000)**4), n)/3+band(noise(6), 300, 4000)*.012
# AJR mode's backup, for when the real song can't be reached: a stomp-and-clap tune of our own
B = 60/112; w = []; kk = np.sin(2*np.pi*(52+110*np.exp(-T(.3)*32))*T(.3))*np.exp(-T(.3)*12)*1.5; cl = band(noise(.18), 900, 5200)*np.exp(-T(.18)*26)*.55
br = lambda m, d: band(sum(osc(np.full(int(d*SR), 440*2**((m-69)/12)*k), 'saw') for k in (1, 1.006)), 80, 2600)*np.minimum(1, T(d)/.01)*np.exp(-T(d)*5)*.2
for bar in range(16):
    t0 = bar*4*B; r = (43, 46, 41, 48)[bar % 4]
    w += [(t0+k*B, kk) for k in (0, 1.5, 2)]+[(t0+k*B, cl) for k in (1, 3, 3.5)]+[(t0+k*B, br(r, .4)*1.6) for k in (0, .75, 1.5, 2.5)]
    if bar % 8 > 1: w += [(t0+k*B, br(r+24+h, .3)) for k, h in ((0, 0), (.5, 7), (1, 4 if r != 48 else 3), (2, 12), (2.75, 7), (3.25, 9))]
L = 64*B; x = at(L+1, *w); x[:SR] += x[int(L*SR):int(L*SR)+SR]; S['stage'] = x[:int(L*SR)]
LOUD = dict(shriek=.98, wind=.5, step=.35, click=.4, tick=.35, creak0=.5, creak1=.5)
def save(k):
    x = S[k]; x = x/np.abs(x).max()*LOUD.get(k, .8)
    if k not in ('wind', 'waltz', 'crackle', 'stage'): n = min(len(x), 800); x[-n:] *= np.linspace(1, 0, n)
    p = f'{OUT}/{k}.wav'
    with wave.open(p, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-b:a', '80k', f'{OUT}/{k}.mp3'], check=True); os.remove(p)
with ThreadPoolExecutor(4) as e: list(e.map(save, S))
print(len(S), 'sounds')
