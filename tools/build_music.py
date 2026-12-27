"""Original music and dance loops. usage: build_music.py <outdir> [names...]. Every note is written here and played by the synthesiser in synth.py."""
import sys, os, numpy as np, concurrent.futures as cf
from synth import *
out = sys.argv[1]; os.makedirs(out, exist_ok=True); HALL = ir(2.2, 2.6, 200, 5200, 5, .02); ROOM = ir(.8, 7, 260, 7000, 9, .006)

# ------------------------------------------------------------------ instruments (d in seconds)
_c = {}
def memo(f):
    def g(*a, **k): q = (f.__name__, a, tuple(sorted(k.items()))); _c[q] = _c[q] if q in _c else f(*a, **k); return _c[q]
    return g
@memo
def kick(p=1.): return drive(sweep(.42, 190*p, 46*p, 34, 8.5)*1.3+noise(.012, 1500, 9000, 1)*exp(.012, 260)*.5, 2.2)
@memo
def snare(): return drive(fit(noise(.32, 900, 9500, 2)*exp(.32, 17)*.9, sweep(.2, 330, 185, 40, 22)*.8, noise(.01, 2500, 14000, 3)*exp(.01, 200)*.8), 2)
@memo
def clap(): return fit(*[at(noise(.03, 900, 6500, 4+i)*exp(.03, 90)*.7, i*.011) for i in range(3)], at(noise(.26, 800, 7500, 8)*exp(.26, 19), .032))
@memo
def hat(d=.05, seed=0): return (noise(d+.04, 7200, 16000, 10+seed)*exp(d+.04, 3.2/d)+modes(d+.04, (8300, 9700, 11900), 3/d, seed)*.12)*.55
@memo
def shaker(seed=0): return noise(.1, 4800, 12500, 20+seed)*np.sin(np.pi*np.linspace(0, 1, int(SR*.1)))**3*.5
@memo
def tom(f=95, d=.7): return drive(sweep(d, f*1.9, f, 22, 6.5)*1.2+noise(.05, 300, 3200, 30)*exp(.05, 80)*.8, 1.8)
@memo
def taiko(f=62, d=1.3): return drive(sweep(d, f*2.1, f, 17, 4)*1.3+noise(.09, 120, 1800, 31)*exp(.09, 45)*1.1, 2.3)
@memo
def boom808(n, d, glide=0): t = T(d); f = note(n)*(1+1.2*np.exp(-t*55))*2**(glide/12*np.clip((t-d*.55)/(d*.3), 0, 1)); y = np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*1.1/d)*env(d, .002, .06); return drive(wave(y), 2.6)
@memo
def bass(n, d, hi=900, drv=2): return drive(lpenv(saw(note(n), d, 9, 3, 1), 180, hi, exp(d, 9)), drv)*env(d, .003, .04)+.55*wave(np.sin(2*np.pi*note(n)*T(d)))*env(d, .004, .04)
@memo
def supersaw(n, d, lo=700, hi=5200, k=3., a=.006, r=.12, seed=3): return lpenv(saw(note(n), d, 22, 7, seed), lo, hi, exp(d, k))*env(d, a, r)
@memo
def strings(n, d, a=.18, r=.35, hi=2800): return band(saw(note(n), d, 14, 6, 7, .003), 140, hi)*env(d, a, r)
@memo
def spicc(n, d=.16): return band(saw(note(n), d, 12, 5, 9), 180, 3400)*exp(d, 15)*env(d, .004, .03)+noise(.02, 1200, 5000, 3)*exp(.02, 160)*.12
@memo
def brass(n, d, hi=3400): e = np.minimum(1, T(d)/.05)*np.exp(-np.maximum(0, T(d)-.06)*1.8); return drive(lpenv(saw(note(n), d, 9, 4, 11, .002, -.5), 420, hi, e), 1.5)*env(d, .012, .1)
@memo
def choir(n, d, a=.3, r=.5): s = saw(note(n), d, 18, 6, 13, .006); return (band(s, 420, 760)+.7*band(s, 900, 1250)+.35*band(s, 2300, 3000))*env(d, a, r)*1.6
@memo
def bell(n, d=1.6, br=1.): t = T(d); f = note(n); return wave(np.sin(2*np.pi*f*t+2.2*br*np.exp(-t*7)*np.sin(2*np.pi*f*3.5*t))*np.exp(-t*3.2))+.3*wave(np.sin(2*np.pi*f*2.76*t)*np.exp(-t*6))
@memo
def marimba(n, d=.5): t = T(d); f = note(n); return wave(np.sin(2*np.pi*f*t)*np.exp(-t*11)+.35*np.sin(2*np.pi*f*3.98*t)*np.exp(-t*30))+noise(.008, 1200, 6000, 5)*exp(.008, 300)*.2
@memo
def string_pluck(n, d=1.2, br=.5, seed=2):
    N = int(SR/note(n)); L = int(SR*d); y = np.zeros(L+N+1); y[:N] = band(np.random.default_rng(seed+n).uniform(-1, 1, N), None, 1500+9000*br); g = .996-.0009*max(0, n-55)*.3
    for i in range(N, L, N-1): m = min(N-1, L-i); y[i:i+m] += g*.5*(y[i-N:i-N+m]+y[i-N+1:i-N+1+m])
    return wave(y[:L])*env(d, .001, .1)
@memo
def piano(n, d=1.8): t = T(d); f = note(n); return wave(sum(np.sin(2*np.pi*f*h*(1+.0004*h*h)*t)*np.exp(-t*(1.7+h*.9))/h**1.25 for h in range(1, 9)))*env(d, .002, .1)+noise(.012, 300, 2500, 6)*exp(.012, 200)*.12
@memo
def lead(n, d, vib=.006, hi=3200): return lpenv(saw(note(n), d, 8, 3, 15, vib), 900, hi, exp(d, 2.5))*env(d, .012, .08)
@memo
def ney(n, d): t = T(d); v = 1+.007*np.sin(2*np.pi*5*t)*np.minimum(1, t*3); p = 2*np.pi*np.cumsum(note(n)*v*(1-.03*np.exp(-t*22)))/SR; return wave((np.sin(p)+.3*np.sin(2*p)+.1*np.sin(3*p))*env(d, .05, .09))+band(noise(d, None, None, n), note(n)*.8, note(n)*2.4)*env(d, .03, .08)*.09
@memo
def braam(n, d=2.6): e = np.minimum(1, T(d)/.12)*np.exp(-T(d)*1.1); return drive(lpenv(saw(note(n), d, 20, 6, 17)+saw(note(n+7), d, 20, 4, 18)*.5+saw(note(n-12), d, 8, 2, 19)*.8, 160, 1700, e), 2.8)*env(d, .02, .8)
@memo
def riser(d): t = np.linspace(0, 1, int(SR*d)); return (noise(d, 900, 5000, 41)*(1-t)+noise(d, 3500, 15000, 42)*t)*t**2.2*.6
@memo
def crash(d=2.6): return noise(d, 3200, 15500, 43)*exp(d, 2.1)*.55+modes(d, (4100, 5230, 6870, 8110), 3.2, 44)*.06
@memo
def dum(): return drive(sweep(.4, 170, 78, 30, 9)*1.2+noise(.02, 300, 2500, 50)*exp(.02, 130)*.5, 1.7)
@memo
def tek(s=0): return modes(.12, (410, 980, 1720, 2900), 34, 51+s)*.5+noise(.05, 1800, 8500, 52+s)*exp(.05, 75)*.9

class Song:
    def __init__(s, beats, bpm): s.b = 60/bpm; s.n = int(SR*beats*s.b); s.beats = beats; s.bus = {k: np.zeros((s.n*2+SR*4, 2)) for k in ('drum', 'low', 'mus', 'wet')}; s.kicks = []
    def add(s, beat, x, g=.5, pan=0., bus='mus', wet=0.):
        i = int(beat*s.b*SR); x = np.asarray(x); L = np.stack([x*np.cos((pan+1)*np.pi/4), x*np.sin((pan+1)*np.pi/4)], 1)*1.2*g; j = min(len(x), len(s.bus[bus])-i); s.bus[bus][i:i+j] += L[:j]
        if wet: s.bus['wet'][i:i+j] += L[:j]*wet
    def k(s, beat, g=.95, p=1., duck=True): s.add(beat, kick(p), g, 0, 'drum'); duck and s.kicks.append((beat*s.b, g))
    def d(s, beat, x, g=.5, pan=0., wet=0.): s.add(beat, x, g, pan, 'drum', wet)
    def done(s, name, loop=True, loud=.24, duck=.55, br='128k'):
        w = s.bus['wet']; r = np.stack([fftconvolve(w[:, i], HALL[:, i])[:len(w)] for i in (0, 1)], 1); g = np.ones(len(w))
        for t, a in s.kicks: i = int(t*SR); m = int(.24*SR); q = np.linspace(0, 1, m); g[i:i+m] = np.minimum(g[i:i+m], 1-duck*a*(1-q)**1.6)
        x = s.bus['drum']+(s.bus['low']*.72*(.35+.65*g[:, None]))+(s.bus['mus']+r*1.0)*g[:, None]
        if loop: y = x[:s.n].copy(); e = x[s.n:2*s.n]; y[:len(e)] += e; x = y
        else: x = x[:s.n]; m = int(SR*min(1.5, s.n/SR/3)); x[-m:] *= (np.linspace(1, 0, m)**1.4)[:, None]
        for i in (0, 1): x[:, i] = band(np.concatenate([x[-SR:, i]*loop, x[:, i]]), 28)[SR:]
        
        for i in (0, 1): c = x[:, i]; x[:, i] = c+.55*np.asarray(band(c, 1500, None, 1))+.35*np.asarray(band(c, 5000, None, 1))
        x = x/(np.sqrt((x**2).mean())+1e-9)*loud; x = np.tanh(x*1.6)/1.6; x = x*min(1, .94/np.abs(x).max()); enc(x, f'{out}/{name}.mp3', br); return name

def chords(s, prog, bar, fn):
    for i, c in enumerate(prog): fn(i*bar, c)

# ------------------------------------------------------------------ the pieces
def music_lobby():
    """regular island: heavy half-time hip hop, strings that keep pushing, brass answers. D minor, 86 bpm"""
    s = Song(48, 86); P = [(38, (62, 65, 69)), (34, (62, 65, 70)), (41, (60, 65, 69)), (36, (60, 64, 67))]
    for q in range(12):
        r, c = P[q % 4]; b = q*4; hot = q >= 4
        for i in range(16): s.add(b+i*.25, spicc((c[0], c[1], c[2], c[1]+(12 if i % 8 == 7 else 0))[i % 4]+(0 if q < 8 else 12*(i % 8 == 6))), .26 if hot else .32, (-.35, .1, .4, -.1)[i % 4], wet=.35)
        for n in c: s.add(b, strings(n-12, 4*s.b, .25, .5), .13, (n % 3-1)*.5, wet=.5)
        s.add(b, boom808(r-2 if r > 38 else r, 1.7*s.b), .8, bus='low'); s.add(b+1.75, boom808(r-2 if r > 38 else r, .6*s.b), .62, bus='low'); s.add(b+2.5, boom808((r-2 if r > 38 else r)+(0 if q % 2 else 3), 1.3*s.b, 0 if q % 4 != 3 else 12), .75, bus='low')
        if hot:
            for k, g in ((0, 1), (1.75, .75), (2.5, .85)): s.k(b+k, g)
            s.d(b+2, snare(), .72, wet=.18); s.d(b+2, clap(), .5, wet=.15)
            for i in range(8): s.d(b+i*.5, hat(), .42 if i % 2 else .55, .25)
            if q % 2: [s.d(b+3+i/6, hat(.03), .25+i*.05, .25) for i in range(6)]
            if q % 4 == 3: s.d(b+3.5, hat(.28), .5, .25)
        if q >= 8:
            for k, n, d in ((0, c[2], .45), (.75, c[2], .2), (1, c[1]+12, .7), (3, c[0]+12, .3), (3.5, c[1]+12, .4)): s.add(b+k, brass(n, d*s.b), .3, -.12, wet=.4); s.add(b+k, brass(n-12, d*s.b), .3, .12, wet=.3)
        elif q >= 4: s.add(b+3, brass(c[0], .35*s.b), .3, 0, wet=.5); s.add(b+3.5, brass(c[1], .45*s.b), .32, 0, wet=.5)
        if q % 4 == 0: s.d(b, crash(), .28 if hot else .14, -.2)
    s.add(12, riser(4*s.b), .3); s.add(28, riser(4*s.b), .34); return s.done('music_lobby')
# ---- the lobby playlist: one of these three plays, the next one follows when it is over
def pump(s, beats, dip=.35):
    """a soft kick in time with the beat for the parts without drums, so that the pads keep breathing"""
    for b in beats: s.kicks.append((b*s.b, dip))
def music_lift():
    """Lift Off: the big one. Plucks and strings climb, then a brass hook over a heavy half-time beat. E minor to G major, 92 bpm, 24 bars"""
    s = Song(96, 92); P = [(28, (59, 64, 67, 71)), (36, (60, 64, 67, 72)), (31, (59, 62, 67, 71)), (38, (57, 62, 66, 69))]; Q = [(36, (60, 64, 67, 71)), (38, (57, 62, 66, 69)), (28, (59, 62, 64, 67)), (35, (59, 63, 66, 69))]
    for q in range(24):
        mid = 16 <= q < 20; r, c = (Q if mid else P)[q % 4]; b = q*4; hot = 8 <= q < 16 or q >= 20
        for i in range(16):   # the pluck that never stops: a rising figure with an accent every three steps
            n = c[(0, 1, 2, 3, 2, 1)[i % 6]]+12; s.add(b+i*.25, string_pluck(n, .5, .75), (.3 if i % 3 == 0 else .17)*(1 if hot else 1.25), (-.45, .1, .5, -.1)[i % 4], wet=.35)
        for n in c: s.add(b, strings(n-(0 if hot else 12), 4*s.b, .2, .5, 3600 if hot else 2200), .12, (n % 5-2)*.3, wet=.5)
        if q >= 4: [s.add(b, choir(n, 4*s.b, .3, .6), .13 if hot else .2, (n % 3-1)*.6, wet=.6) for n in c[1:]]
        if q < 4: s.add(b, boom808(r, 3.6*s.b), .42, bus='low')
        elif not hot:
            for k, d, g in ((0, 1.6, .75), (2.5, 1.3, .6)): s.add(b+k, boom808(r, d*s.b), g, bus='low'); s.k(b+k, g)
            s.d(b+2, clap(), .5, wet=.25); [s.d(b+i*.5, hat(.04, i % 2), .36 if i % 2 else .26, .3) for i in range(8)]
        else:
            for k, d, g, o in ((0, .7, .95, 0), (.75, .6, .7, 0), (1.5, .4, .6, 12), (2.5, .8, .85, 0), (3.25, .6, .65, 7 if q % 2 else 0)): s.add(b+k, boom808(r+o, d*s.b*1.3), g*.86, bus='low'); s.k(b+k, g)
            s.d(b+2, snare(), .8, wet=.22); s.d(b+2, clap(), .6, .1, wet=.2); s.d(b+3.75, snare(), .22, -.2)
            for i in range(16): s.d(b+i*.25, hat(.03, i % 3), (.42, .16, .3, .2)[i % 4], .28)
            q % 2 and [s.d(b+3+i/8, hat(.02), .14+i*.035, .4) for i in range(8)]; s.d(b+1.5, hat(.24), .34, .3)
            for k in (0, 1, 2, 3): s.d(b+k, taiko(58, 1.), .3 if k else .55, (-.3, .3)[k % 2], wet=.35)
    H = '76 - . 74 76 - 79 - 79 - 76 - 74 - 71 - 74 - . 71 74 - 79 - 83 - 81 - 79 - 78 - 79 - . 78 79 - 83 - 84 - 83 - 79 - 76 - 83 - . 81 79 - 81 - 83 - 86 - 81 - - -'
    def hook(b, n, d, g=1., o=0): s.add(b, brass(n-12+o, d*.95, 4400), .34*g, -.18, wet=.4); s.add(b, brass(n-24+o, d*.95, 2600), .28*g, .2, wet=.35); s.add(b, lead(n+o, d*.95, .005, 4600), .13*g, .05, wet=.5); s.add(b, bell(n+o, d*2, .7), .11*g, .35, wet=.55)
    for start in (32, 80): tune(s, H, .5, lambda b, n, d: hook(start+b, n, d) if start+b < 96 else 0)
    for start in (0, 16): tune(s, H, .5, lambda b, n, d: s.add(start+b, piano(n, d*2.2), .24 if start else .15, .1, wet=.6) if b < 16 else 0)
    tune(s, '83 - - - 79 - 76 - 74 - - - 78 - 81 - 79 - - - 76 - 74 - 75 - 78 - 81 - 83 -', .5, lambda b, n, d: (s.add(64+b, choir(n, d*1.1, .06, .3), .34, 0, wet=.7), s.add(64+b, bell(n+12, 1.8, .5), .16, .3, wet=.7)))
    for b in (0, 32, 64, 80): s.d(b, crash(), .3 if b else .14, -.2)
    s.d(32, taiko(44, 2), 1, wet=.4); s.d(80, taiko(44, 2), 1, wet=.4); s.add(32, braam(28, 2.2), .2, wet=.5); s.add(80, braam(28, 2.2), .2, wet=.5)
    for b in (28, 76): s.add(b, riser(4*s.b), .32); [s.d(b+2+i*.125, snare(), .1+i*.03, wet=.1) for i in range(16)]
    return s.done('music_lift', loud=.2, duck=.5)
def music_rooftop():
    """Rooftop: a bright bounce with chopped chords and a whistle you can hum. F minor to A flat major, 142 bpm in half time, 28 bars"""
    s = Song(112, 142); P = [(37, (61, 65, 68, 72)), (39, (63, 67, 70, 72)), (29, (60, 63, 65, 68)), (32, (60, 63, 68, 70))]; whistle = lambda n, d: ney(n, d)
    for q in range(28):
        r, c = P[q % 4]; b = q*4; hot = 8 <= q < 16 or q >= 20; soft = q < 4 or 16 <= q < 20
        for k in ((0, 1.5, 3) if q % 2 == 0 else (0, 1.5, 2.5, 3.5)):
            for j, n in enumerate(c): s.add(b+k, supersaw(n, (.62 if hot else .9)*s.b, 500 if soft else 900, 2300 if soft else 6000, 4 if hot else 3), .125 if hot else .1, (j-1.5)*.5, wet=.35); not hot and s.add(b+k, piano(n, 1.4), .13, (1.5-j)*.3, wet=.35)
        if soft: s.add(b, boom808(r, 3.4*s.b), .5, bus='low'); s.add(b+2, clap(), .22, 0, 'drum', .5); pump(s, (b, b+2)); [s.d(b+i*.5, shaker(i % 3), .3 if i % 2 else .18, -.3) for i in range(8)]
        else:
            B = ((0, 1.3, 1), (1.75, .5, .7), (2.75, .5, .7), (3.5, .5, .6)) if q % 2 == 0 else ((0, 1, 1), (1.25, .5, .65), (2.5, 1.2, .8))
            for k, d, g in B: s.add(b+k, boom808(r, d*s.b*1.4, 12 if k == 3.5 else 0), g*.8, bus='low'); s.k(b+k, g*.95)
            s.d(b+2, snare(), .72, wet=.18); s.d(b+2, clap(), .62, .1, wet=.2)
            for i in range(8): s.d(b+i*.5, hat(.03 if i % 4 != 3 else .13, i % 3), .42 if i % 2 == 0 else .27, .25)
            (q % 4 == 1) and [s.d(b+3+i/6, hat(.02, i % 2), .2+i*.03, .35) for i in range(6)]; (q % 4 == 3) and [s.d(b+3+i/4, tom(150-i*18, .3), .32, (i-1.5)/3) for i in range(4)]
        if hot: [s.add(b+i*.5, marimba(c[(0, 2, 1, 3, 2, 3, 1, 2)[i]]+12, .4), .2, (-1)**i*.45, wet=.3) for i in range(8)]
    M = '80 - 84 - 87 - 84 80 82 - - 80 79 - 75 - 77 - 80 - 84 - 82 80 75 - - . 75 77 79 80 80 - 84 - 87 - 84 87 91 - - 89 87 - 82 - 84 - - 80 77 - 80 82 80 - - - . . . .'
    for start, kind in ((0, 0), (32, 1), (64, 0), (80, 1)):
        def play(b, n, d):
            if b >= 32 or (start == 0 and b >= 16) or (start == 64 and b >= 16): return
            if kind: s.add(start+b, whistle(n, d*.95), .34, .05, wet=.45); s.add(start+b, lead(n-12, d*.9, .005, 4200), .17, -.3, wet=.3); s.add(start+b, bell(n, d*1.6, .6), .1, .35, wet=.5)
            else: s.add(start+b, piano(n-12, d*2), .24, .1, wet=.5); s.add(start+b, bell(n, d*2, .4), .1, -.25, wet=.6)
        tune(s, M, .5, play)
    for start in (32, 80): tune(s, '. . . . . . . . . . . . . . 87 91 . . . . . . . . . . . 84 87 84 . . . . . . . . . . . . . . . . 94 91 . . . . . . . . . . 92 89 87 84 . .', .5, lambda b, n, d: s.add(start+b, string_pluck(n, .6, .9), .22, .45, wet=.5) if b < 32 else 0)
    for b in (32, 80): s.d(b, crash(), .32, .2); s.add(b-4, riser(4*s.b), .32); s.d(b-.5, clap(), .5, wet=.4)
    s.d(64, crash(), .2, -.2); return s.done('music_rooftop', loud=.2, duck=.6)
def music_sundown():
    """Sundown: warm and funky for looking around in the locker. Four on the floor, electric piano, a singing bass. D dorian, 112 bpm, 24 bars"""
    s = Song(96, 112); P = [(38, (53, 57, 60, 64)), (43, (53, 57, 59, 62)), (36, (52, 55, 59, 62)), (45, (57, 60, 64, 67))]
    ep = memo(lambda n, d: wave(np.sin(2*np.pi*note(n)*T(d)+1.1*np.exp(-T(d)*5)*np.sin(2*np.pi*note(n)*T(d)))*np.exp(-T(d)*2.2)+.1*np.sin(2*np.pi*note(n)*7*T(d))*np.exp(-T(d)*16))*env(d, .003, .08))
    for q in range(24):
        r, c = P[q % 4]; b = q*4; full = q >= 8 and not 16 <= q < 18; beat = q >= 4 and not 16 <= q < 18
        for k, d in ((0, 1.2), (1.75, .5), (2.5, 1.3)): [s.add(b+k, ep(n, d*s.b*1.6), .19, (j-1.5)*.35, wet=.35) for j, n in enumerate(c)]
        [s.add(b, strings(n+(12 if full else 0), 4*s.b, .4, .6, 2600), .07, (n % 3-1)*.7, wet=.5) for n in c]
        for k, o, d in ((0, 0, .5), (.75, 12, .2), (1.5, 7, .25), (2, 0, .4), (2.75, 11 if r == 36 else 10, .25), (3.25, 12, .25), (3.5, 14 if q % 2 else 5, .3)) if beat else ((0, 0, 2.6), (3, 7, .8)): s.add(b+k, bass(r+o-(12 if r+o > 47 else 0), d*s.b*1.25, 1200, 1.9), .62, bus='low')
        if beat:
            for i in range(4): s.k(b+i, .86); s.d(b+i+.5, hat(.12, i % 2), .36, .25)
            for i in (1, 3): s.d(b+i, clap(), .5, wet=.2); full and s.d(b+i, snare(), .3, wet=.12)
            for i in range(16): s.d(b+i*.25, shaker(i % 3), (.26, .1, .18, .13)[i % 4], -.35)
            q % 4 == 3 and [s.d(b+3.25+i*.25, tom(140-i*16, .25), .28, .2*i-.2) for i in range(3)]
        else: pump(s, (b, b+1, b+2, b+3), .25); [s.d(b+k, tek(1), .1, .3, wet=.3) for k in (1, 3)]
        if full: [s.add(b+i*.25, string_pluck(n, .13, .85), .13, -.5, wet=.15) for i in range(16) if '..x..x.x..x.xx..'[i] == 'x' for n in c[1:]]
    A = '. . 81 - 79 77 76 - 74 - . 72 74 - - . . . 79 - 76 74 71 - 72 - - - 69 - . . . . 77 - 79 - 81 83 86 - 83 - 79 - - . 76 - 79 - 83 - 79 76 76 - 72 - 69 - - -'
    for start in (32, 72): tune(s, A, .5, lambda b, n, d: (s.add(start+b, lead(n, d*.95, .007, 2900), .2, -.1, wet=.4), s.add(start+b, ep(n+12, d*1.6), .1, .3, wet=.5)) if start+b < 96 and (start > 32 or b < 16) else 0)
    tune(s, '86 . 84 . 81 . 79 . 77 . 79 . 81 - - - 83 . 81 . 79 . 77 . 74 . 77 . 79 - - - 84 . 83 . 79 . 76 . 74 . 76 . 79 - - - 83 . 84 . 88 . 86 . 84 . 83 . 81 - - -', .25, lambda b, n, d: [s.add(o+b, marimba(n, .5), .26, .3*(-1)**int(b*4), wet=.45) for o in (16, 64)])
    for k, n, d in ((48, 69, .4), (48.75, 72, .4), (49.5, 74, 1.2), (52, 74, .4), (52.75, 71, .4), (53.5, 67, 1.2), (56, 67, .4), (56.75, 71, .4), (57.5, 76, 1.2), (60, 76, .4), (60.75, 79, .4), (61.5, 81, 1.8)): [s.add(k, brass(n-o, d*s.b, 3600), .2, p, wet=.35) for o, p in ((0, -.3), (5 if n in (74, 79, 81) else 3 if n in (72, 67) else 4, .3), (12, 0))]
    for b in (32, 72): s.d(b, crash(), .24, -.25); s.add(b-4, riser(4*s.b), .22)
    return s.done('music_sundown', loud=.19, duck=.6)
def music_battle():
    """tension bed for the arena modes: ticking hats, a low pulse, distant drums. E minor, 128 bpm"""
    s = Song(64, 128)
    for q in range(16):
        r = (28, 28, 31, 27)[q//4]; b = q*4
        for i in range(8): s.add(b+i*.5, bass(r+(12 if i in (3, 6) else 0), .4*s.b, 1100, 2.8), .34, bus='low')
        for k in (0, 1, 2, 3): s.k(b+k, .8 if q >= 4 else .55)
        for i in range(16): s.d(b+i*.25, hat(.03, i % 3), (.5, .22, .34, .26)[i % 4], .3 if i % 2 else -.3)
        for k, f, g in ((0, 62, .7), (1.5, 62, .5), (2.5, 78, .45), (3.25, 70, .4), (3.5, 62, .5)): q % 2 == 1 and s.d(b+k, taiko(f), g*.7, (f-68)/20, wet=.35)
        q >= 4 and [s.d(b+k, clap(), .42, .1, wet=.25) for k in (1, 3)]
        for i, n in enumerate((52, 55, 59, 62, 59, 55, 54, 55)): q >= 8 and s.add(b+i*.5, supersaw(n+(12 if q >= 12 else 0), .2*s.b*2, 500, 2400, 12), .2, (-1)**i*.5, wet=.4)
        q % 4 == 0 and s.add(b, braam(r+12), .32, 0, wet=.5); q % 4 == 3 and s.add(b, riser(4*s.b), .2)
    return s.done('music_battle', loud=.22)
def music_victory():
    """big drums, brass fanfare and choir. D major after a minor lift, 100 bpm"""
    s = Song(20, 100); s.d(0, crash(), .5, -.2); s.d(0, taiko(48, 1.8), 1.0, wet=.3); s.add(0, boom808(26, 2.2*s.b), .9, bus='low')
    mel = ((0, 69, .45), (.5, 69, .22), (.75, 69, .22), (1, 74, 1.4), (2.5, 72, .45), (3, 74, .45), (3.5, 77, .45), (4, 78, 2.2), (6.5, 76, .45), (7, 74, .45), (7.5, 76, .45), (8, 81, 4.5))
    for k, n, d in mel: [s.add(k, brass(n-o, d*s.b, 4200), g, p, wet=.45) for o, g, p in ((0, .42, -.15), (12, .4, .15), (5 if n in (74, 78, 81) else 4, .22, .3))]
    for k, r, c, d in ((0, 38, (62, 65, 69), 2.4), (2.5, 34, (58, 62, 65), 1.5), (4, 31, (59, 62, 67), 2.4), (6.5, 33, (57, 61, 64), 1.5), (8, 38, (62, 66, 69, 74), 10)):
        for n in c: s.add(k, strings(n, d*s.b, .03, .5, 3800), .2, (n % 5-2)*.25, wet=.5); s.add(k, choir(n, d*s.b, .06, .6), .34, (n % 3-1)*.4, wet=.6)
        s.add(k, boom808(r, min(d, 3)*s.b), .85, bus='low'); s.k(k, 1); s.d(k, taiko(52, 1.6), .8, wet=.3)
    for k in (1, 1.5, 2, 3, 3.5, 5, 5.5, 6, 7, 7.25, 7.5, 7.75): s.d(k, taiko(70, .8), .5+.03*k, (k % 1-.4), wet=.25); s.d(k, snare(), .28, wet=.2)
    for b in range(9, 18): b % 2 == 0 and s.k(b, .9); b % 2 and s.d(b, snare(), .6, wet=.2); b % 2 and s.d(b, clap(), .4); [s.d(b+i*.25, hat(.04), .4 if i % 2 == 0 else .22, .3) for i in range(4)]
    for i, n in enumerate((74, 78, 81, 86)*8): 9 <= 9+i*.25 < 17 and s.add(9+i*.25, bell(n, .7, .6), .13, (-1)**i*.5, wet=.5)
    s.d(8, crash(3), .6, .2); s.add(6, riser(2*s.b), .5); return s.done('music_victory', False, .27)
def music_defeat():
    """slow, low and short: piano over strings, one drum. D minor, 72 bpm"""
    s = Song(10, 72); s.d(0, taiko(44, 2.2), .9, wet=.5); s.add(0, boom808(26, 3*s.b), .6, bus='low')
    for k, c in ((0, (50, 57, 62, 65)), (2.5, (46, 53, 58, 62)), (5, (45, 52, 57, 61)), (7, (38, 50, 57, 62))):
        for n in c: s.add(k, strings(n, 2.7*s.b, .15, .7, 1700), .24, (n % 5-2)*.2, wet=.6); s.add(k, piano(n, 2.4), .24, (n % 3-1)*.3, wet=.5)
    for k, n in ((0, 77), (.75, 76), (1.5, 74), (2.5, 74), (3.25, 72), (4, 70), (5, 69), (6, 73), (7, 74)): s.add(k, piano(n, 2.2), .42, .1, wet=.6)
    s.d(7, taiko(44, 2.2), .7, wet=.5); return s.done('music_defeat', False, .2)
def music_winter():
    """Winterfest: bells and sleigh rhythm over a hard half-time beat. E minor, 78 bpm"""
    s = Song(48, 78); P = [(28, (64, 67, 71)), (36, (64, 67, 72)), (31, (62, 67, 71)), (35, (63, 66, 71))]; M = ((0, 83), (.5, 79), (1, 76), (1.5, 78), (2, 79), (2.75, 78), (3, 76)), ((0, 84), (.5, 79), (1, 76), (1.5, 76), (2, 78), (3, 79)), ((0, 83), (.75, 81), (1, 79), (2, 78), (2.5, 74), (3, 79)), ((0, 78), (.5, 75), (1, 71), (2, 75), (2.5, 78), (3, 83))
    for q in range(12):
        r, c = P[q % 4]; b = q*4; hot = q >= 4
        for k, n in M[q % 4]: s.add(b+k, bell(n, 2.0, .7), .3, .15, wet=.6); q >= 8 and s.add(b+k, bell(n+12, 1.4, .5), .12, -.3, wet=.6)
        for n in c: s.add(b, choir(n, 4*s.b, .3, .6), .28 if hot else .36, (n % 3-1)*.5, wet=.6); s.add(b, strings(n-12, 4*s.b, .2, .5, 2200), .14, (n % 3-1)*-.5, wet=.4)
        for i in range(8): s.d(b+i*.5, modes(.12, (5200, 6900, 8300, 9900), 30, i)*.5+shaker(i % 3), .28 if i % 2 else .4, -.35, wet=.15)
        if hot:
            for k, d, g in ((0, 1.4, .85), (1.5, .45, .6), (2.75, 1.1, .75)): s.add(b+k, boom808(r, d*s.b), g, bus='low'); s.k(b+k, g)
            s.d(b+2, snare(), .72, wet=.3); s.d(b+2, clap(), .45, wet=.2)
            for i in range(16): s.d(b+i*.25, hat(.03, i % 2), .32 if i % 2 == 0 else .16, .3)
            q % 2 and [s.d(b+3.25+i*.125, hat(.02), .2+i*.04, .3) for i in range(6)]
        else: s.add(b, boom808(r, 3.4*s.b), .55, bus='low')
        if q >= 8:
            for k, n, d in ((0, c[0], .3), (1.5, c[2], .4), (2.5, c[1], .3), (3.5, c[2], .35)): s.add(b+k, brass(n-12, d*s.b, 2600), .32, 0, wet=.45)
        q % 4 == 0 and s.d(b, crash(), .22, .2)
    s.add(12, riser(4*s.b), .3); s.add(28, riser(4*s.b), .34); return s.done('music_winter')
def music_breeze():
    """Blossom Days and Heatwave: warm house beat, plucked strings and marimba, still with weight. A minor / C, 112 bpm"""
    s = Song(64, 112); P = [(33, (60, 64, 69)), (29, (60, 65, 69)), (36, (60, 64, 67)), (31, (59, 62, 67))]
    for q in range(16):
        r, c = P[q % 4]; b = q*4; hot = q >= 4
        for k, g in ((0, .3), (.75, .26), (1.5, .3), (2.5, .26), (3, .22), (3.5, .28)): [s.add(b+k+i*.012, string_pluck(n+12*(i == 0), .9, .45), g*.75, (i-1)*.45, wet=.3) for i, n in enumerate(c)]
        for k, n in zip((0, .5, .75, 1.5, 2, 2.75, 3.25), (c[2]+12, c[1]+12, c[2]+12, c[0]+24, c[2]+12, c[1]+12, c[0]+12)): q % 8 >= 4 and s.add(b+k, marimba(n, .5), .42, .3, wet=.35)
        for n in c: s.add(b, strings(n, 4*s.b, .4, .6, 2000), .09, (n % 3-1)*.6, wet=.5)
        if hot:
            for k in range(4): s.k(b+k, .9); s.d(b+k+.5, hat(.12), .38, .2)
            for k in (1, 3): s.d(b+k, clap(), .52, wet=.2)
            for i in range(16): s.d(b+i*.25, shaker(i % 3), .4 if i % 4 == 2 else .22, -.4)
            for k, o in ((0, 0), (.75, 0), (1.5, 12), (2, 0), (2.75, 7), (3.5, 12)): s.add(b+k, bass(r+o, .4*s.b, 1100, 1.8), .55, bus='low')
        else: s.add(b, bass(r, 3.6*s.b, 500, 1.6), .45, bus='low'); [s.d(b+k, tom(110, .4), .3, .3, wet=.3) for k in (1.5, 3.5)]
        if q >= 8 and q % 2 == 0:
            for k, n, d in ((0, 76, .9), (1, 79, .4), (1.5, 76, .4), (2, 74, .9), (3, 72, .9), (4, 74, 1.4), (5.5, 72, .4), (6, 69, 1.6)): s.add(b+k, lead(n, d*s.b, .008, 2600), .2, -.1, wet=.5)
        q % 8 == 0 and s.d(b, crash(), .22, -.2)
    s.add(12, riser(4*s.b), .28); s.add(28, riser(4*s.b), .28); return s.done('music_breeze')
def music_night():
    """Fright Nights, Magma Rising, Starfall: dark cinematic trap with choir and braams. C minor, 74 bpm"""
    s = Song(48, 74); P = [(36, (60, 63, 67)), (32, (60, 63, 68)), (29, (60, 65, 68)), (31, (59, 62, 67))]
    for q in range(12):
        r, c = P[q % 4]; b = q*4; hot = q >= 4
        for n in c: s.add(b, choir(n, 4*s.b, .4, .7), .42, (n % 3-1)*.5, wet=.7); s.add(b, strings(n-12, 4*s.b, .3, .6, 1500), .16, (n % 3-1)*-.5, wet=.5)
        for i, n in enumerate((c[2]+12, c[1]+12, c[0]+12, c[1]+12, c[2]+12, c[0]+24, c[1]+12, c[0]+12)): s.add(b+i*.5, piano(n, 1.2), .24, (-1)**i*.35, wet=.6)
        q % 2 == 0 and s.add(b, braam(r if r < 34 else r-12), .4 if hot else .3, 0, wet=.5)
        if hot:
            for k, d, g in ((0, 1.2, .9), (1.75, .5, .6), (2.5, 1.3, .8)): s.add(b+k, boom808(r-12 if r > 33 else r, d*s.b, -5 if k == 2.5 and q % 4 == 3 else 0), g, bus='low'); s.k(b+k, g)
            s.d(b+2, snare(), .7, wet=.35); s.d(b+2, clap(), .42, wet=.3)
            for i in range(16): s.d(b+i*.25, hat(.028, i % 2), .36 if i % 2 == 0 else .2, .3)
            [s.d(b+1.5+i/12, hat(.02), .14+i*.025, .3) for i in range(6)]
            for k, f in ((3, 80), (3.25, 72), (3.5, 64), (3.75, 58)): q % 4 == 3 and s.d(b+k, taiko(f, 1), .6, (f-68)/16, wet=.4)
        else: s.d(b, taiko(46, 1.8), .6, wet=.5); s.add(b, boom808(r-12 if r > 33 else r, 3*s.b), .5, bus='low')
        if q >= 8:
            for i in range(16): s.add(b+i*.25, spicc((c[0], c[2], c[1]+12, c[2])[i % 4]), .26, (-.4, .4)[i % 2], wet=.35)
    s.add(12, riser(4*s.b), .32); s.add(28, riser(4*s.b), .36); return s.done('music_night')
def music_neon():
    """Neon Nights: synthwave with a driving bass and gated drums. F# minor, 104 bpm"""
    s = Song(64, 104); P = [(30, (61, 66, 69)), (26, (62, 66, 69)), (33, (61, 64, 69)), (28, (59, 64, 68))]
    for q in range(16):
        r, c = P[q % 4]; b = q*4; hot = q >= 4
        for i in range(16): s.add(b+i*.25, bass(r+(12 if i % 4 == 2 else 0), .2*s.b, 1500 if hot else 700, 2.2), .46, bus='low')
        for n in c: s.add(b, supersaw(n, 3.9*s.b, 900, 2600, .8, .05, .4), .13, (n % 3-1)*.7, wet=.4)
        for i, n in enumerate((c[0], c[1], c[2], c[0]+12, c[1]+12, c[0]+12, c[2], c[1])*2): s.add(b+i*.25, supersaw(n+12, .2*s.b, 500, 5200, 16, .003, .04), .15 if hot else .2, (-1)**i*.55, wet=.35)
        if hot:
            for k in ((0, 1, 2, 3) if q >= 8 else (0, 2)): s.k(b+k, .95)
            for k in (1, 3): s.d(b+k, snare(), .72, wet=.55); s.d(b+k, clap(), .4, wet=.3)
            for i in range(8): s.d(b+i*.5, hat(.1 if i % 2 else .04), .45 if i % 2 else .3, .25)
            for k, f in ((3, 130), (3.25, 115), (3.5, 98), (3.75, 84)): q % 4 == 3 and s.d(b+k, tom(f, .5), .6, (f-105)/40, wet=.4)
        if q >= 8:
            L = ((0, 73, 1.4), (1.5, 76, .9), (2.5, 78, 1.4)), ((0, 78, .9), (1, 76, .9), (2, 74, 1.9)), ((0, 73, 1.4), (1.5, 76, .9), (2.5, 81, 1.4)), ((0, 80, 1.9), (2, 76, .9), (3, 75, .9))
            for k, n, d in L[q % 4]: s.add(b+k, lead(n, d*s.b, .007, 4200), .27, 0, wet=.5); s.add(b+k, lead(n-12, d*s.b, .005, 2600), .12, .2, wet=.4)
        q % 8 == 0 and s.d(b, crash(), .26, -.2)
    s.add(12, riser(4*s.b), .32); s.add(28, riser(4*s.b), .32); return s.done('music_neon')
def music_dunes():
    """Golden Sands: hand drums, plucked strings and a reed flute in the double harmonic scale on D, 96 bpm"""
    s = Song(64, 96); P = [(26, (57, 62, 66)), (26, (57, 62, 66)), (27, (58, 63, 67)), (26, (57, 62, 66))]
    for q in range(16):
        r, c = P[q % 4]; b = q*4; hot = q >= 4
        for k, x, g in ((0, dum(), .85), (.5, tek(), .4), (1.25, tek(1), .28), (1.5, dum(), .6), (2, tek(), .55), (2.5, dum(), .7), (3, tek(1), .4), (3.25, tek(), .3), (3.5, tek(1), .45), (3.75, tek(), .28)): s.d(b+k, x, g, .15 if g < .6 else -.1, wet=.25)
        for n in c: s.add(b, strings(n, 4*s.b, .3, .6, 1700), .14, (n % 3-1)*.6, wet=.5)
        R = (62, 63, 66, 67, 69, 67, 66, 63) if q % 4 != 2 else (63, 67, 70, 69, 67, 66, 63, 62)
        for i, n in enumerate(R): s.add(b+i*.5, string_pluck(n, 1.0, .75), .42, -.3, wet=.35); i % 2 and s.add(b+i*.5+.25, string_pluck(n, .5, .7), .22, -.3, wet=.3)
        for i in range(8): s.add(b+i*.5, string_pluck(38, .5, .5), .24 if i % 2 == 0 else .14, .3)
        if hot:
            for k, d, g in ((0, 1.3, .85), (1.5, .8, .6), (2.5, 1.2, .75)): s.add(b+k, boom808(r, d*s.b), g, bus='low'); s.k(b+k, g)
            s.d(b+2, clap(), .5, wet=.3); s.d(b+2, snare(), .4, wet=.2)
            for i in range(8): s.d(b+i*.5+.25, shaker(i % 3), .35, .4)
        else: s.add(b, boom808(r, 3*s.b), .5, bus='low')
        if q >= 8:
            L = ((0, 74, .9), (1, 75, .4), (1.5, 78, .9), (2.5, 79, .4), (3, 78, .9)), ((0, 81, 1.9), (2, 79, .4), (2.5, 78, .4), (3, 75, .9)), ((0, 82, .9), (1, 81, .4), (1.5, 79, .9), (2.5, 78, .4), (3, 75, .9)), ((0, 74, 2.8), (3, 73, .4), (3.5, 74, .4))
            for k, n, d in L[q % 4]: s.add(b+k, ney(n, d*s.b), .4, .1, wet=.6)
        q % 8 == 0 and s.d(b, crash(), .2, -.2)
    s.add(12, riser(4*s.b), .26); return s.done('music_dunes')

# ------------------------------------------------------------------ dances: short loops, same length and tempo as the steps
def e_cruise():
    """for the dance Cruise Control: a slow night drive in E minor, 16 beats at 100 bpm"""
    s = Song(16, 100); C = ((40, (59, 62, 66, 67)), (36, (59, 62, 64, 67)), (33, (57, 60, 64, 67)), (35, (57, 61, 63, 66)))
    for q, (r, c) in enumerate(C):
        b = q*4
        for k, g in ((0, 1), (1.75, .6), (2.5, .9)) if q < 3 else ((0, 1), (.75, .7), (2, .95)): s.k(b+k, g); s.add(b+k, boom808(r-12, .75*s.b), g*.6, bus='low')
        for k, o, d in ((.5, 12, .2), (1.25, 7, .2), (1.5, 10, .2), (3, 12, .3), (3.5, 7, .3)): s.add(b+k, bass(r+o-12, d*s.b*1.5, 1100, 2.4), .5, bus='low')
        for k in (1, 3): s.d(b+k, snare(), .62, wet=.25); s.d(b+k, clap(), .5, .1, wet=.2)
        for i in range(8): s.d(b+i*.5+(.06 if i % 2 else 0), hat(.12 if i == 5 else .035), (.4, .3)[i % 2], .3); s.d(b+i*.5+.25, shaker(i % 3), .2, -.4)
        for n in c: s.add(b, supersaw(n, 3.8*s.b, 700, 1900, .9, .06, .4), .11, (n % 3-1)*.7, wet=.4)
        for k, n, d in (((.5, 78, .4), (1, 79, .4), (1.75, 74, .8), (3, 71, .7)), ((.5, 76, .4), (1, 79, .4), (1.75, 83, .8), (3, 78, .7)), ((.5, 76, .4), (1, 72, .4), (1.75, 74, .4), (2.25, 76, .4), (3, 79, .7)), ((.25, 78, .3), (.75, 75, .3), (2, 71, .4), (2.5, 75, .4), (3, 78, .8)))[q]: s.add(b+k, bell(n, d*s.b*1.8, 1.2), .24, .3, wet=.45); s.add(b+k, lead(n-12, d*s.b, .005, 2600), .14, -.2, wet=.35)
    s.add(12.4, riser(1.35*s.b), .3, 0, wet=.2); s.d(14, crash(), .26, -.2); [s.d(15.5+i/8, tom(150-i*18, .3), .4, (i-1.5)/3, wet=.2) for i in range(4)]   # the spin and the landing
    return s.done('e_cruise', loud=.17, br='96k')
# The songs for the recorded dances (DANCES in build_anims.py). Each has the speed of the steps: seconds of the loop / steps in it
def e_break():
    """Floor Breaker: breakbeat with brass, 20 beats in 10.067 s"""
    s = Song(20, 20*60/(302/30)); R = (41, 41, 44, 46, 39)
    for q, r in enumerate(R):
        b = q*4
        for k, g in ((0, 1), (.5, .7), (2.25, .85), (2.75, .6)) if q % 2 == 0 else ((0, 1), (1.5, .7), (2.5, .95), (3.75, .6)): s.k(b+k, g)
        for k, g in ((1, .95), (1.75, .3), (2.25, .22), (3, .95), (3.75, .35)): s.d(b+k, snare(), g*.9, wet=.12)
        for i in range(8): s.d(b+i*.5, hat(.14 if i == 7 else .035, i % 3), (.42, .3)[i % 2], .3); s.d(b+i*.5+.25, shaker(i % 3), .2, -.4)
        for k, o, d in ((0, 0, .4), (.75, 0, .2), (1, 12, .2), (1.75, 10, .3), (2.5, 7, .3), (3.25, 3, .25), (3.5, 5, .3)): s.add(b+k, bass(r+o-12, d*s.b*1.6, 1700, 3), .72, bus='low')
        for k, d in (((.5, .2), (2, .2), (2.5, .5)), ((1.5, .2), (1.75, .2), (3.5, .4)))[q % 2]: [s.add(b+k, brass(r+n, d*s.b*1.7, 4600), .25, p, wet=.2) for n, p in ((24, -.3), (27, 0), (31, .3), (34, .1))]
        for k, n in ((.25, 82), (1.25, 80), (3, 77)) if q % 2 else ((1.5, 77), (2.25, 80), (3.25, 82)): s.add(b+k, string_pluck(n-12, .3, .8), .4, -.35, wet=.2)
    s.d(0, crash(), .3, -.3); [s.d(19+i/6, tom(170-i*18, .25), .4, (i-2.5)/4) for i in range(6)]; return s.done('e_break', loud=.17, br='96k')
def e_hand():
    """Upside Down: bouncy, everything a bit the wrong way round, 4 beats in 2.4 s"""
    s = Song(16, 100); C = ((45, (69, 72, 76)), (41, (69, 72, 77)), (48, (67, 72, 76)), (43, (67, 71, 74)))
    for q, (r, c) in enumerate(C):
        b = q*4
        for k, g in ((0, 1), (1.5, .75), (2.5, .85)): s.k(b+k, g); s.add(b+k, boom808(r-12, .7*s.b, 5 if k == 2.5 else 0), .62*g, bus='low')
        for k in (1, 3): s.d(b+k, clap(), .75, .1, wet=.2); s.d(b+k, snare(), .4)
        for i in range(16): s.d(b+i*.25, hat(.03, i % 2), (.36, .14, .28, .2)[i % 4], .35-.05*(i % 8))
        for i, k in enumerate((0, .75, 1.5, 2, 2.75, 3.5)): n = (c[2]+12, c[0], c[1]+12, c[0]+12, c[2], c[1])[(i+q) % 6]; s.add(b+k, marimba(n, .5), .55, (-1)**i*.45, wet=.3); s.add(b+k+.125, marimba(n+12, .3), .2, -(-1)**i*.45, wet=.4)
        for k, n in ((.5, c[1]), (2.25, c[2])): x = np.asarray(bell(n+12, .7*s.b, 1.3))[::-1]; s.add(b+k, x, .22, .2, wet=.4)      # bells played backwards
        for n in c: s.add(b+.5, supersaw(n-12, .18, 700, 3600, 14, .003, .04), .2, (n % 3-1)*.6, wet=.2); s.add(b+2, supersaw(n-12, .18, 700, 3600, 14, .003, .04), .2, (n % 3-1)*.6, wet=.2)
    s.add(14.5, riser(1.4*s.b), .28, 0, wet=.2); s.d(0, crash(), .24, .3); return s.done('e_hand', loud=.17, br='96k')
def e_fest():
    """Festival Steps: hand drums, flute and plucked strings, 16 beats in 8.333 s"""
    s = Song(16, 16*60/(250/30)); r = 38
    for b in range(0, 16, 4):
        for k, g in ((0, 1), (1.5, .8), (2, .9), (3.25, .6)): s.d(b+k, dum(), g*.95, -.1, wet=.12); s.add(b+k, boom808(r-12, .4*s.b), .35*g, bus='low')
        for i in range(16):
            if i not in (0, 6, 8, 13): s.d(b+i*.25, tek(i % 3), (.5, .22, .38, .26)[i % 4], .3-.04*(i % 5), wet=.12)
        for i in range(8): s.d(b+i*.5+.25, shaker(i % 3), .22, -.45); s.add(b+i*.5, string_pluck(r+(0, 12, 7, 12)[i % 4], .6, .6), .3, -.35, wet=.2)
        for k in (1, 3): s.d(b+k, clap(), .5, .15, wet=.25)
    for k, n, d in ((0, 74, .75), (.75, 75, .25), (1, 78, .9), (2, 79, .4), (2.5, 78, .4), (3, 75, .9), (4, 74, .4), (4.5, 75, .4), (5, 78, .4), (5.5, 79, .4), (6, 81, 1.8), (8, 82, .7), (8.75, 81, .25), (9, 79, .9), (10, 81, .4), (10.5, 79, .4), (11, 78, .9), (12, 79, .4), (12.5, 78, .4), (13, 75, .4), (13.5, 78, .4), (14, 74, 1.6)):
        s.add(k, ney(n, d*s.b), .34, .12, wet=.45); s.add(k, string_pluck(n, .7, .7), .3, -.2, wet=.25)
    for n in (50, 57): s.add(0, strings(n, 15.6*s.b, .3, .4, 1500), .09, (n-53)/8, wet=.3)
    s.d(0, crash(), .2, .3); return s.done('e_fest', loud=.17, br='96k')
def e_stomp():
    """Big Stomp: big drums and a choir, 4 beats in 2.6 s"""
    s = Song(16, 4*60/2.6)
    for q, r in enumerate((40, 40, 43, 38)):
        b = q*4
        for k, g in ((0, 1), (1, .9), (2, 1), (2.5, .6), (3, .9)): s.d(b+k, taiko(58, 1.1), g*.85, -.1, wet=.25); s.add(b+k, boom808(r-12, .5*s.b), .4*g, bus='low')
        for k in (.5, 1.5, 3.5, 3.75): s.d(b+k, taiko(105, .6), .4, .35, wet=.2)
        for k in (1, 3): s.d(b+k, clap(), .8, .1, wet=.35); s.d(b+k, snare(), .35)
        for i in range(8): s.d(b+i*.5, shaker(i % 3), .28, -.35)
        for k, d in ((0, .8), (1.5, .4), (2, .8)): [s.add(b+k, choir(r+n, d*s.b, .02, .12), .3, p, wet=.4) for n, p in ((12, -.4), (19, .4), (24, 0))]; s.add(b+k, brass(r+12, d*s.b, 2200), .34, 0, wet=.3)
        for k, n in ((3, 27), (3.25, 26), (3.5, 24), (3.75, 22)): s.add(b+k, brass(r+n, .2*s.b, 3800), .22, .25, wet=.3)
    s.add(0, braam(28, 2.2), .25, 0, wet=.3); return s.done('e_stomp', loud=.17, br='96k')
def e_whirl():
    """Whirlwind: turning string figures over a light dance beat, 16 beats in 7.633 s"""
    s = Song(16, 16*60/(229/30)); C = ((45, (57, 60, 64, 69)), (41, (57, 60, 65, 69)), (48, (55, 60, 64, 67)), (43, (55, 59, 62, 67)))
    for q, (r, c) in enumerate(C):
        b = q*4
        for i in range(4): s.k(b+i, .9); s.d(b+i+.5, hat(.13), .42, .25); s.add(b+i+.5, bass(r-12, .4*s.b, 1200, 2.2), .6, bus='low'); s.d(b+i+.25, shaker(i), .2, -.4); s.d(b+i+.75, shaker(i+1), .2, -.4)
        for k in (1, 3): s.d(b+k, clap(), .55, .1, wet=.25)
        for i in range(16): n = c[(0, 1, 2, 3, 2, 1)[i % 6]]+12; s.add(b+i*.25, spicc(n, .15), .4 if i % 4 else .55, .6*np.sin(i*np.pi/8), wet=.3)
        for n in c[:3]: s.add(b, strings(n, 3.9*s.b, .25, .3, 2600), .13, (n % 3-1)*.6, wet=.4)
        for k, n, d in (((0, 88, 1), (1.5, 84, .5), (2, 81, 1.5)), ((0, 84, 1), (1.5, 81, .5), (2, 89, 1.5)), ((0, 88, .5), (.5, 86, .5), (1, 84, 1), (2.5, 79, 1)), ((0, 86, .5), (.5, 83, .5), (1, 79, 1), (2.5, 83, .5), (3, 86, 1)))[q]: s.add(b+k, bell(n, d*s.b*2, .8), .22, -.2, wet=.5); s.add(b+k, strings(n-12, d*s.b, .05, .2, 4200), .16, .2, wet=.4)
    s.add(14, riser(1.9*s.b), .22, 0, wet=.2); s.d(0, crash(), .25, -.3); return s.done('e_whirl', loud=.17, br='96k')
def e_salsa():
    """Salsa Night: piano montuno, clave, congas and trumpets, 28 steps in 9.1 s"""
    s = Song(32, 28*60/9.1); C = ((45, (69, 72, 76)), (50, (69, 74, 77)), (52, (68, 71, 74)), (45, (69, 72, 76)))
    for q in range(4):
        r, c = C[q]; b = q*8; n2 = C[(q+1) % 4][0]
        for k in (1, 2, 4, 5.5, 7): s.d(b+k, modes(.09, (2350, 3900, 5200), 42, 71), .75, .35, wet=.2)                                             # clave
        for h in (0, 4):
            for k, f, g in ((0, 190, .25), (1, 330, .55), (2, 190, .3), (3, 215, .7), (3.5, 215, .6)): s.d(b+h+k, tom(f, .16 if f != 215 else .3), g*.8, -.35, wet=.12)
            s.k(b+h, .5, duck=False); s.d(b+h+2, kick(1.4), .25)
            for i in range(8): s.d(b+h+i*.5, shaker(i % 3), .3 if i % 2 == 0 else .18, -.5); i in (0, 2, 3, 4, 6, 7) and s.d(b+h+i*.5, modes(.07, (540, 845, 1300), 30, 72), .3 if i % 4 == 0 else .16, .2)
            s.add(b+h+1.5, bass(r-12+7, 1.3*s.b, 800, 1.8), .7, bus='low'); s.add(b+h+3, bass((r if h == 0 else n2)-12, 2.2*s.b, 800, 1.8), .8, bus='low')
        for k, n in ((0, 0), (1, 1), (1.5, 2), (2.5, 0), (3.5, 1), (4.5, 2), (5.5, 0), (6, 1), (6.5, 2), (7.5, 0)):
            x = (c[0], c[1], c[2])[n]; s.add(b+k, piano(x, .55*s.b*1.6), .3, -.2, wet=.15); s.add(b+k, piano(x+12, .55*s.b*1.6), .26, .2, wet=.15); n != 1 and s.add(b+k, piano(x-12, .5*s.b*1.6), .2, 0)
        for k, n, d in (((0, 81, 1.4), (2, 79, .8), (3, 77, .8), (4, 76, 2.6)), ((0, 77, .8), (1, 81, .8), (2, 86, 2.4), (5.5, 84, .4), (6, 81, 1.6)), ((0, 83, 1.4), (2, 80, .8), (3, 76, .8), (4, 86, 1.2), (5.5, 83, 1.8)), ((0, 84, .8), (1, 81, .8), (2, 76, 2.2)))[q]: s.add(b+k, brass(n-12, d*s.b, 4800), .24, .15, wet=.25); s.add(b+k, brass([x for x in range(n-11, n) if x % 12 in ((0, 2, 4, 5, 7, 9, 11), (2, 4, 5, 8, 9, 11))[q == 2]][1], d*s.b, 4200), .13, -.25, wet=.25)      # second trumpet a third above
    s.d(0, crash(), .2, .3); [s.d(30+i/3, tom(300-i*14, .2), .4, (i-2.5)/4, wet=.15) for i in range(6)]; return s.done('e_salsa', loud=.17, br='96k')
def e_swing():
    """Roaring Steps: a small jazz band of the twenties, 8 steps in 2.333 s"""
    s = Song(32, 8*60/(70/30)); C = ((48, (64, 67, 72)), (45, (64, 67, 73)), (50, (66, 69, 72)), (43, (65, 71, 74))); w = 2/3
    for q in range(8):
        r, c = C[q//2] if q < 6 else ((48, (64, 67, 72)), (43, (65, 71, 74)))[q-6]; b = q*4
        for k, o in ((0, 0), (2, -5)): s.add(b+k, piano(r+o-12, .8*s.b*1.5), .5, -.15, bus='low'); s.add(b+k, bass(r+o-12, .7*s.b, 600, 1.4), .5, bus='low'); s.k(b+k, .55, duck=False)
        for k in (1, 3): [s.add(b+k, piano(n, .4*s.b*1.6), .24, .2, wet=.12) for n in c]; [s.add(b+k, string_pluck(n-12, .16, .9), .22, -.4) for n in c]; s.d(b+k, noise(.12, 1500, 7500, 73)*exp(.12, 30), .3)
        for k in (0, 1, 1+w, 2, 3, 3+w): s.d(b+k, hat(.09, 1), .32 if k % 1 == 0 else .2, .35)
    for b0, L in ((0, ((0, 76, .6), (w, 77, .3), (1, 79, .9), (2+w, 84, .3), (3, 81, .9), (4+w, 79, .3), (5, 76, 1.6))), (8, ((0, 73, .6), (w, 74, .3), (1, 76, .9), (2+w, 81, .3), (3, 79, .9), (4+w, 76, .3), (5, 73, 1.6))), (16, ((0, 78, .6), (w, 79, .3), (1, 81, .9), (2+w, 84, .3), (3, 86, .9), (4, 83, .6), (4+w, 81, .3), (5, 79, .6), (5+w, 77, .3), (6, 74, 1))), (24, ((0, 76, .6), (w, 77, .3), (1, 78, .6), (1+w, 79, .3), (2, 84, 1.2), (4, 83, .6), (4+w, 81, .3), (5, 79, .6), (6, 74, .5), (6+w, 77, .3), (7, 79, .5)))):
        for k, n, d in L: s.add(b0+k, brass(n-12, d*s.b, 3600), .3, .15, wet=.2); s.add(b0+k+(.02 if k else 0), lead(n, d*s.b, .009, 2400), .14, -.3, wet=.25)
    s.d(0, crash(1.2), .18, .3); s.d(31, crash(.5), .16, -.3); return s.done('e_swing', loud=.17, br='96k')
def e_slide():
    """Backslide: smooth night funk, 4 steps in 2 s"""
    s = Song(16, 120); C = ((38, (65, 69, 72, 76)), (43, (65, 69, 71, 76)), (36, (64, 67, 71, 74)), (45, (64, 67, 73, 77)))
    for q, (r, c) in enumerate(C):
        b = q*4
        for k, g in ((0, 1), (1.75, .5), (2, .9), (3.5, .5)): s.k(b+k, g)
        for k in (1, 3): s.d(b+k, snare(), .7, wet=.22); s.d(b+k, clap(), .45, .1, wet=.2)
        for i in range(16): s.d(b+i*.25, hat(.1 if i == 14 else .028, i % 3), (.36, .14, .3, .2)[i % 4], .3); i % 4 == 2 and s.d(b+i*.25, shaker(1), .25, -.4)
        for k, o, d in ((0, 0, .6), (1, 12, .2), (1.5, 7, .25), (2.25, 9 if q == 2 else 10, .25), (2.75, 12, .3), (3.5, 7, .4)): s.add(b+k, bass(r+o, d*s.b*1.5, 1300, 2.2), .6, bus='low')
        for n in c:
            s.add(b, supersaw(n, 3.6*s.b, 500, 1500, .8, .1, .4), .1, (n % 3-1)*.7, wet=.4)
            for k in (.5, 2.5, 3.25): s.add(b+k, string_pluck(n, .16, .9), .22, -.35, wet=.2); s.add(b+k, supersaw(n, .12, 900, 4200, 16, .003, .03), .1, .35, wet=.2)
        for k, n, d in (((.5, 81, .5), (1, 84, .5), (1.75, 83, 1)), ((.5, 81, .5), (1, 79, .5), (1.75, 76, 1.4)), ((.5, 79, .5), (1, 83, .5), (1.75, 86, 1)), ((.5, 85, .5), (1, 81, .5), (1.75, 79, .5), (2.5, 76, 1)))[q]: s.add(b+k, lead(n-12, d*s.b, .006, 2800), .2, .1, wet=.4); s.add(b+k, bell(n, d*s.b*2, .9), .12, -.2, wet=.5)
    s.add(14.5, riser(1.4*s.b), .2, 0, wet=.2); s.d(0, crash(), .2, .3); return s.done('e_slide', loud=.17, br='96k')
def hits(s, txt, step, play):
    """a pattern that repeats through the whole song: one letter per step, '.' rests, 1-9 how loud"""
    txt = txt.replace(' ', '')
    for i in range(int(round(s.beats/step))):
        c = txt[i % len(txt)]
        if c != '.': play(i*step, int(c)/9 if c.isdigit() else 1.)
def tune(s, txt, step, play, base=0):
    """a melody: midi numbers, '.' rests, '-' holds the note before. play(beat, note, seconds)"""
    L = txt.split()
    for i, c in enumerate(L):
        if c in '.-': continue
        k = 1
        while i+k < len(L) and L[i+k] == '-': k += 1
        play(i*step, int(c)+base, k*step*s.b)
def e_pump():
    """Side Pump: fast house in A minor, 32 beats, eight for every 3.167 s"""
    s = Song(32, 8*60/(95/30)); P = ((45, (60, 64, 69)), (41, (60, 65, 69)), (36, (60, 64, 67)), (43, (59, 62, 67)))
    for q, (r, c) in enumerate(P):
        b = q*8
        for i in range(8): s.k(b+i); s.d(b+i+.5, hat(.13), .42, .2); s.add(b+i+.5, bass(r-12+(12 if i % 4 == 3 else 0), .42*s.b, 1500, 2.6), .78, bus='low'); i % 2 and s.d(b+i, clap(), .6, wet=.15)
        for k in (0, .75, 1.5, 2.5, 3.25, 4, 4.75, 5.5, 6.5, 7): [s.add(b+k, supersaw(n+12, .3*s.b, 900, 5200, 8), .13, (n % 3-1)*.6, wet=.2) for n in c]
    tune(s, '. . 76 . 76 . 79 . 76 - 72 . 74 - . . . . 77 . 77 . 81 . 77 - 76 . 72 - . . . . 79 . 79 . 84 . 83 - 79 . 76 - . . 74 . 79 . 83 . 86 - - . 83 - 79 . 80 - ', .5, lambda b, n, d: (s.add(b, lead(n, d*.9, .004, 4200), .2, -.1, wet=.35), s.add(b, string_pluck(n, .5, .8), .22, .3, wet=.3)))
    s.add(28, riser(4*s.b), .26, 0, wet=.2); s.d(0, crash(), .28, -.3); return s.done('e_pump', loud=.17, br='96k')
def e_twist():
    """Old School Twist: rock and roll with a walking bass, 32 beats, eight for every 3 s"""
    s = Song(32, 160); P = (48, 48, 53, 48, 55, 53, 48, 55)
    for q, r in enumerate(P):
        b = q*4
        for i, o in enumerate((0, 4, 7, 9)): s.add(b+i, bass(r+o-12, .85*s.b, 900, 1.8), .8, bus='low')
        for i in range(4): s.k(b+i, .8, duck=False) if i % 2 == 0 else s.d(b+i, snare(), .72, wet=.2); s.d(b+i, hat(.07), .4, .3); s.d(b+i+.66, hat(), .28, .3)
        for i in range(8): [s.add(b+i*.5+(.08 if i % 2 else 0), piano(n, .32*s.b), .2 if i % 2 else .13, -.3) for n in (r+12, r+16, r+19+(2 if i % 4 > 1 else 0))]
    tune(s, '67 . 70 72 . 72 70 . 67 - . . . . . . 67 . 70 72 . 75 72 . 70 - 67 . . . . . 74 . 74 77 . 74 71 . 72 . 72 75 . 72 69 . 67 . 70 72 . 75 76 - 79 - 77 - 74 - 71 -', .5, lambda b, n, d: (s.add(b, brass(n, d*.85, 3000), .3, .15, wet=.25), s.add(b, brass(n-12, d*.85, 1800), .2, .3, wet=.2)))
    s.d(0, crash(1.4), .22, .3); [s.d(31+i/4, tom(170-i*20, .25), .4, (i-1.5)/3) for i in range(4)]; return s.done('e_twist', loud=.17, br='96k')
def e_toon():
    """Toon Time: ragtime for a cartoon, 16 beats, eight for every 4.433 s"""
    s = Song(16, 8*60/(133/30)); P = ((53, (65, 69, 72)), (50, (66, 69, 72)), (55, (65, 67, 71)), (48, (64, 67, 70)))
    for q, (r, c) in enumerate(P):
        b = q*4
        for i in range(4): s.add(b+i, brass((r, r-5)[i // 2 % 2]-12, .4*s.b, 900), .5, 0, bus='low') if i % 2 == 0 else [s.add(b+i, piano(n, .3), .2, -.25) for n in c]
        for i in range(8): s.d(b+i*.5+(.1 if i % 2 else 0), tek(i % 2), .3 if i % 2 == 0 else .2, .4); i % 4 == 2 and s.d(b+i*.5, snare(), .22, wet=.1)
    tune(s, '77 76 77 81 . 84 - . 82 81 78 74 . 72 - . 74 . 79 77 . 74 71 . 72 73 74 76 . 79 - . 77 76 77 81 . 84 - 86 84 . 81 78 . 74 - . 79 . 77 74 . 71 67 . 76 . 72 . 77 - . .', .25, lambda b, n, d: (s.add(b, piano(n, d*2), .3, .1, wet=.15), s.add(b, marimba(n+12), .22, .35, wet=.2)))
    s.d(15.5, crash(.5), .16, -.3); return s.done('e_toon', loud=.17, br='96k')
def e_boogie():
    """Boogie Down: disco funk in D minor, 16 beats, four for every 2.3 s"""
    s = Song(16, 4*60/2.3); P = ((38, (60, 65, 69)), (43, (59, 65, 69)), (38, (60, 65, 69)), (45, (61, 67, 70)))
    for q, (r, c) in enumerate(P):
        b = q*4
        for i in range(4): s.k(b+i, .95); s.d(b+i+.5, hat(.16), .45, .25); i % 2 and (s.d(b+i, snare(), .5, wet=.15), s.d(b+i, clap(), .45, .1, wet=.15))
        for k, o in ((0, 0), (.5, 12), (.75, 12), (1.25, 10), (1.5, 12), (2, 0), (2.5, 7), (2.75, 10), (3.25, 12), (3.5, 5), (3.75, 7)): s.add(b+k, bass(r+o-12, .3*s.b, 1700, 2.6), .7, bus='low')
        for i in range(16): '..x.x.xx..x.xx.x'[i] == 'x' and [s.add(b+i*.25, string_pluck(n, .14, .9), .2, -.4) for n in c]
        for k, d in ((0, .2), (.75, .4)) if q % 2 == 0 else ((2.5, .2), (3, .2), (3.5, .3)): [s.add(b+k, brass(n+o, d*s.b*1.5, 4800), .19, (n % 3-1)*.4, wet=.2) for n in c for o in (0, 12)]
    tune(s, '. . . . . . 74 77 . 79 . 77 81 - - . . . . . . . 79 77 . 74 . 72 74 - - . . . . . . . 74 77 . 79 . 81 84 - 82 - 81 - 79 - 77 . 76 . 79 - 76 - 73 - - .', .25, lambda b, n, d: s.add(b, strings(n, d*1.1, .03, .1, 5200), .3, .3, wet=.35))
    s.d(0, crash(), .26, -.2); return s.done('e_boogie', loud=.17, br='96k')
def e_barn():
    """Barnyard Bop: a polka with fiddle and accordion, 20 beats, ten for every 6.1 s"""
    s = Song(20, 10*60/6.1); P = (43, 43, 48, 43, 50, 43, 48, 50, 43, 43)
    for q, r in enumerate(P):
        b = q*2; c = (r+12, r+16, r+19)
        for i in range(2): s.add(b+i, bass(r-12 if i == 0 else r-17, .45*s.b, 700, 1.6), .85, bus='low'); s.k(b+i, .6, duck=False); s.d(b+i+.5, snare(), .32, wet=.1); [s.add(b+i+.5, lead(n, .3*s.b, .01, 2400), .13, -.35) for n in c]; [s.d(b+i+k, tek(1), .16, .4) for k in (.25, .75)]
    tune(s, '71 74 79 . 78 79 81 79 74 - 71 . 72 76 79 . 76 72 71 74 79 - 74 . 78 81 86 . 83 81 79 . 74 . 71 . 67 - . . 71 74 79 . 78 79 81 79 83 - 79 . 84 . 83 . 81 79 78 . 81 . 74 . 79 . 83 . 86 - 83 . 79 . 74 . 79 - . .', .25, lambda b, n, d: (s.add(b, lead(n, d*.9, .012, 3600), .24, .2, wet=.2), s.add(b, spicc(n, .2), .26, .3, wet=.2)))
    for b in (4.5, 9.5, 14.5, 19.5): s.d(b, drive(sweep(.12, 520, 1100, 25, 16), 1.6), .34, -.3, wet=.1); s.d(b+.25, drive(sweep(.1, 900, 480, 25, 18), 1.6), .3, -.3, wet=.1)
    return s.done('e_barn', loud=.17, br='96k')
def e_hands():
    """Hands On: a summer party with a dembow beat, 16 beats, eight for every 5.133 s"""
    s = Song(16, 8*60/(154/30)); P = ((45, (57, 60, 64)), (43, (55, 59, 62)), (41, (57, 60, 65)), (40, (56, 59, 64)))
    for q, (r, c) in enumerate(P):
        b = q*4
        for i in range(4): s.k(b+i, .95)
        for k, g in ((.75, .8), (1.5, .9), (2.75, .8), (3.5, .9)): s.d(b+k, snare(), g*.62, wet=.12); s.d(b+k, tek(0), g*.5, .3)
        for i in range(8): s.d(b+i*.5+.25, shaker(i % 3), .4, -.35)
        for k, o in ((0, 0), (.75, 0), (1.5, 7), (2, 0), (2.75, 0), (3.5, 12)): s.add(b+k, boom808(r-12+o if o < 12 else r, .55*s.b), .7, bus='low')
        for i in range(16): s.add(b+i*.25, string_pluck((c[0], c[1], c[2], c[1]+12)[(i*3) % 4]+12, .5, .6), .22, (-.4, .4)[i % 2], wet=.25)
    tune(s, '. . 76 76 . 74 72 74 - . 72 . 69 - . . . . 74 74 . 72 71 72 - . 71 . 67 - . . . . 77 77 . 76 74 76 - . 77 . 81 - . . 80 . 80 . 83 - 80 . 76 . 74 . 71 - . .', .25, lambda b, n, d: (s.add(b, brass(n, d*.9, 3600), .28, .1, wet=.3), s.add(b, marimba(n+12), .26, -.2, wet=.2)))
    s.d(0, crash(), .2, .3); return s.done('e_hands', loud=.17, br='96k')
def e_bear():
    """Polar Bear Boogie: sleigh bells and a heavy tuba, 16 beats, eight for every 4.567 s"""
    s = Song(16, 8*60/(137/30)); P = (41, 38, 46, 48); jing = lambda g, b: s.d(b, noise(.12, 5200, 14000, 77)*exp(.12, 28)+modes(.2, (5200, 6100, 7300, 8800), 24, 5)*.6, g, .3, wet=.1)
    for q, r in enumerate(P):
        b = q*4; c = {41: (65, 69, 72), 38: (62, 65, 69), 46: (62, 65, 70), 48: (64, 67, 70)}[r]
        for i in range(8): jing(.5 if i % 2 == 0 else .28, b+i*.5)
        for i, o in enumerate((0, 7, 12, 7)): s.add(b+i, brass(r-12+o if o < 12 else r, .5*s.b, 700), .6, bus='low')
        s.k(b, .9); s.k(b+2, .8); s.d(b+1, snare(), .5, wet=.2); s.d(b+3, snare(), .5, wet=.2)
        for k in (.5, 1.5, 2.5, 3.5): [s.add(b+k+.08, piano(n, .25), .18, -.3) for n in c]
    tune(s, '77 - 81 . 84 - 81 . 86 - 84 . 81 - . . 77 - 81 . 84 . 86 . 82 - 81 79 77 - . . 82 - 86 . 89 - 86 . 84 - 82 . 81 - 79 - 76 . 79 . 82 - 79 . 81 - 79 . 77 - . .', .25, lambda b, n, d: (s.add(b, bell(n, d*2.4, 1.1), .28, .2, wet=.4), s.add(b, brass(n-12, d*.8, 2600), .2, -.1, wet=.25)))
    return s.done('e_bear', loud=.17, br='96k')
def e_monkey():
    """Monkey Business: jungle marimbas and toms, 32 beats, sixteen for every 7.433 s"""
    s = Song(32, 16*60/(223/30))
    hits(s, '9..6..8.9..69.5.', .5, lambda b, g: s.d(b, taiko(70, .7), g*.7, -.1, wet=.1)); hits(s, '..5.7..5..5.7.68', .5, lambda b, g: s.d(b, tom(150, .3), g*.6, .35, wet=.1)); hits(s, '7363', .25, lambda b, g: s.d(b, shaker(int(b*4) % 3), g*.45, -.4)); hits(s, '..8...8.', .5, lambda b, g: s.d(b, tek(1), g*.4, .2))
    tune(s, ' '.join(['60 67 64 67 60 67 65 67 58 65 62 65 58 65 64 65']*4), .5, lambda b, n, d: (s.add(b, marimba(n), .42, -.25, wet=.15), s.add(b, marimba(n-12), .3, -.25)))
    tune(s, '. . 72 74 76 - 79 . 76 . 74 72 74 - . . . . 72 74 76 - 81 . 79 . 76 74 72 - . . . . 77 77 79 - 81 . 84 . 81 79 76 - . . 74 . 77 . 76 . 74 . 71 . 74 . 72 - . .', .5, lambda b, n, d: (s.add(b, marimba(n+12, .7), .34, .3, wet=.25), s.add(b, ney(n, d*1.1), .22, .1, wet=.3)))
    tune(s, ' '.join(['36 . . 36 . . 43 . 34 . . 34 . . 41 .']*4), .5, lambda b, n, d: s.add(b, bass(n, .5*s.b, 700, 1.8), .8, bus='low')); return s.done('e_monkey', loud=.17, br='96k')
def e_ring():
    """Shadow Boxer: hip hop for the training hall, 16 beats, eight for every 5.933 s"""
    s = Song(16, 8*60/(178/30)); P = ((40, (55, 59, 64)), (40, (55, 59, 64)), (36, (55, 60, 64)), (35, (54, 59, 63)))
    for q, (r, c) in enumerate(P):
        b = q*4
        for k, g in ((0, 1), (.75, .6), (2.25, .8), (2.75, .9)): s.k(b+k, g); s.add(b+k, boom808(r-12+(12 if r < 37 else 0), .8*s.b), g*.72, bus='low')
        for k in (1, 3): s.d(b+k, snare(), .85, wet=.2); s.d(b+k, clap(), .4, .1, wet=.2)
        for i in range(16): s.d(b+i*.25, hat(.03 if i % 8 != 6 else .16), (.42, .2, .32, .24)[i % 4], .3)
        for k, d in ((0, .5), (1.5, .25), (1.75, .5)): [s.add(b+k, brass(n+o, d*s.b*1.3, 3800), .2, (n % 3-1)*.5, wet=.3) for n in c for o in (0, 12)]
        for i in range(8): s.add(b+i*.5, spicc((c[0], c[2], c[1], c[2])[i % 4]+12), .24, (-.4, .4)[i % 2], wet=.25)
    [s.add(k, bell(88, 1.2, 1.6), .3, .2, wet=.35) for k in (0, .33, .66)]; s.d(0, crash(), .24, -.3); return s.done('e_ring', loud=.17, br='96k')
def e_calm():
    """Slow Flow: plucked strings and a bamboo flute, 12 beats for 9.2 s"""
    s = Song(12, 12*60/9.2)
    for q, (r, c) in enumerate(((38, (57, 62, 66)), (43, (55, 59, 62)), (45, (57, 61, 64)))):
        b = q*4; s.add(b, bass(r, 3.6*s.b, 300, 1.2), .5, bus='low'); [s.add(b, strings(n, 4*s.b, .7, .9, 1800), .13, (n % 3-1)*.6, wet=.6) for n in c]; [s.add(b+i*.5, string_pluck((c[0], c[1], c[2], c[1]+12, c[2]+12, c[1]+12, c[2], c[1])[i], 1.6, .35), .34, (-.3, .3)[i % 2], wet=.4) for i in range(8)]
    tune(s, '78 - - 81 83 - 81 78 76 - 74 - - - . . 71 - 74 - 76 - - .', .5, lambda b, n, d: s.add(b, ney(n, d*1.05), .3, .15, wet=.6)); return s.done('e_calm', loud=.13, br='96k')
def e_hero():
    """Hero Time: a fanfare, 16 beats for 6.067 s"""
    s = Song(16, 16*60/(182/30))
    for q, (r, c) in enumerate(((36, (60, 64, 67)), (41, (60, 65, 69)), (44, (60, 63, 68)), (43, (59, 62, 67)))):
        b = q*4; s.d(b, taiko(58), .8, wet=.25); s.d(b+2.5, taiko(66, .8), .5, wet=.2); s.d(b+3, taiko(66, .8), .6, wet=.2); [s.d(b+k, snare(), g, .1, wet=.25) for k, g in ((1, .4), (2, .25), (2.33, .2), (2.66, .25), (3, .45))]
        s.add(b, braam(r, 3*s.b), .22, bus='low'); [s.add(b, strings(n-12, 4*s.b, .05, .2, 3000), .15, (n % 3-1)*.6, wet=.45) for n in c]; [s.add(b+i*.5, spicc((c[0], c[1], c[2], c[1])[i % 4]+12), .3, (-.4, .4)[i % 2], wet=.3) for i in range(8)]
    tune(s, '67 . 67 72 - - 76 . 77 - 76 74 72 - - . 75 . 75 80 - - 84 . 83 - 79 - 86 - - .', .5, lambda b, n, d: [s.add(b, brass(n+o, d*1.05, h), g, p, wet=.45) for o, h, g, p in ((0, 4200, .32, .1), (-12, 2600, .3, -.2), (-5, 2600, .16, .35))])
    s.d(0, crash(), .3, -.3); s.d(8, crash(), .2, .3); return s.done('e_hero', loud=.17, br='96k')
def e_temple():
    """Temple Dance: sitar, flute and hand drums, 16 beats, eight for every 5 s"""
    s = Song(16, 96)
    hits(s, '9..5 7.5. 8.5. 7.57', .25, lambda b, g: s.d(b, dum(), g*.75, -.15, wet=.1)); hits(s, '..6. .4.6 ..64 .646', .25, lambda b, g: s.d(b, tek(int(b*4) % 2), g*.6, .25, wet=.1)); hits(s, '9...', .5, lambda b, g: s.d(b, modes(.7, (3100, 4350, 5200, 6900), 7, 9), .2, .35, wet=.3))
    for b in range(0, 16, 2): s.add(b, string_pluck(38, 2.4, .5), .42, -.35, bus='low'); s.add(b+.5, string_pluck(50, 2, .7), .24, -.3, wet=.2); s.add(b+1, string_pluck(57, 2, .7), .24, .3, wet=.2); s.add(b+1.5, string_pluck(50, 1.4, .7), .2, -.2, wet=.2)
    tune(s, '74 - 75 78 79 - 78 . 81 - 79 78 75 - 74 . 78 79 81 82 81 - 79 . 78 - 75 - 74 - . . 81 - 82 81 86 - 85 . 82 81 79 81 78 - . . 79 78 75 78 79 81 82 81 79 78 75 73 74 - - .', .25, lambda b, n, d: (s.add(b, string_pluck(n, d*2+.3, .9), .4, .1, wet=.3), s.add(b, ney(n, d), .2, -.1, wet=.4))); return s.done('e_temple', loud=.17, br='96k')
def e_ice():
    """Ice Dancer: a music box waltz, once through in 4.067 s"""
    s = Song(9, 9*60/(122/30))
    for q, (r, c) in enumerate(((48, (60, 64, 67)), (43, (59, 62, 65)), (48, (60, 64, 67)))): s.add(q*3, string_pluck(r, 1.4, .3), .5, -.1, wet=.3); [s.add(q*3+k, string_pluck(n, .8, .4), .2, (n % 3-1)*.4, wet=.35) for k in (1, 2) for n in c]
    tune(s, '84 - 88 91 88 - 86 - 89 95 93 - 91 - - 96 - .', .5, lambda b, n, d: s.add(b, bell(n, d*3+.4, .8), .3, .2, wet=.6)); return s.done('e_ice', loop=False, loud=.15, br='96k')
def e_waddle():
    """Penguin Waddle: a small tuba and glockenspiel, 16 beats, eight for every 3.9 s"""
    s = Song(16, 8*60/3.9)
    for q, r in enumerate((43, 48, 50, 43)):
        b = q*4; c = (r+12, r+16, r+19)
        for i in range(4): s.add(b+i, brass(r-12 if i % 2 == 0 else r-5, .35*s.b, 800), .62, bus='low'); s.d(b+i+.5, tek(i % 2), .35, .3); [s.add(b+i+.5, string_pluck(n+(12 if n < 60 else 0), .2, .6), .24, -.3) for n in c]; s.d(b+i, dum(), .5, -.1); [s.d(b+i+k, noise(.12, 5200, 14000, 77)*exp(.12, 28), .22, .4) for k in (0, .5)]
    tune(s, '79 . 83 . 86 . 83 . 81 79 78 79 81 . . . 84 . 88 . 91 . 88 . 86 84 83 84 86 . . . 90 . 86 . 84 . 81 . 83 . 86 . 81 . 78 . 79 . 83 . 86 . 88 86 83 - 79 - . . . .', .25, lambda b, n, d: s.add(b, bell(n, d*2+.3, .7), .34, .15, wet=.35)); return s.done('e_waddle', loud=.17, br='96k')
def e_zombie():
    """Zombie March: a spooky organ with rattling bones, 32 beats, four for every 1.733 s"""
    s = Song(32, 4*60/(52/30)); P = ((38, (62, 65, 69)), (38, (62, 65, 69)), (46, (62, 65, 70)), (45, (61, 64, 69)))*2
    for q, (r, c) in enumerate(P):
        b = q*4; s.k(b); s.k(b+2, .9); s.k(b+2.5, .5); s.d(b+1, snare(), .5, wet=.35); s.d(b+3, snare(), .5, wet=.35); [s.d(b+i*.5, hat(), .26, .3) for i in range(8)]
        for i, o in enumerate((0, 0, 7, 0, 12, 0, 7, 3 if r != 45 else 4)): s.add(b+i*.5, bass(r-12+o, .4*s.b, 800, 2.6), .7, bus='low')
        for k in (.5, 1.5, 2.5, 3.5): [s.add(b+k, saw(note(n), .3*s.b, 6, 2, 3, .008)*env(.3*s.b, .01, .05), .13, (n % 3-1)*.5, wet=.3) for n in c]
        [s.add(b, choir(n, 4*s.b, .2, .5), .1, (n % 3-1)*.7, wet=.6) for n in c]
    tune(s, '86 . 85 . 86 . 81 . 77 - 76 . 74 - . . 86 . 85 . 86 . 89 . 88 - 86 . 81 - . . 82 . 82 . 86 . 82 . 81 . 77 . 74 - . . 76 . 79 . 82 . 79 . 76 . 73 . 69 - . .', .5, lambda b, n, d: (s.add(b, marimba(n, .4), .4, .25, wet=.3), s.add(b, tek(1), .16, .3)))
    s.add(28, sweep(4*s.b, 1200, 500, 1.2, .5), .06, .3, wet=.8); return s.done('e_zombie', loud=.17, br='96k')
def e_spin():
    """Street Spin: electro with a cowbell, 16 beats, eight for every 4.4 s"""
    s = Song(16, 8*60/4.4); cow = lambda: drive(band(saw(562, .22)+saw(845, .22), 500, 5200), 1.5)*exp(.22, 14)
    hits(s, '9..... 8. 7..9 ....', .25, lambda b, g: s.k(b, g)); hits(s, '....9.......9..4', .25, lambda b, g: (s.d(b, clap(), g*.7, wet=.2), s.d(b, snare(), g*.5, wet=.2))); hits(s, '7474 7479 7474 7497', .25, lambda b, g: s.d(b, hat(.12 if g > .95 else .03), g*.45, .3)); hits(s, '6..6..6...6..6.6', .25, lambda b, g: s.d(b, cow(), g*.42, -.3, wet=.1))
    tune(s, '33 . . 33 . . 45 . 33 . 36 . . 38 . 40 33 . . 33 . . 45 . 43 . 40 . . 38 . 36 29 . . 29 . . 41 . 29 . 33 . . 36 . 38 31 . . 31 . . 43 . 31 . 35 . 38 . 40 43', .25, lambda b, n, d: s.add(b, bass(n, .3*s.b, 2400, 3.4), .75, bus='low'))
    tune(s, '. . . . 69 - 72 . . . 76 . 74 - 72 . . . . . 69 - 72 . . . 79 . 76 - - . . . . . 69 - 72 . . . 77 . 76 - 72 . 74 - 71 . 67 - 71 . 74 . 79 . 83 - 79 .', .25, lambda b, n, d: (s.add(b, supersaw(n, d, 1200, 6000, 4), .24, .2, wet=.3), s.add(b, supersaw(n+7, d, 1200, 4000, 5), .1, -.3, wet=.3)))
    s.d(0, crash(), .26, .3); return s.done('e_spin', loud=.17, br='96k')
def e_drill():
    """Jumping Jacks: snare drums, claps and a whistle, 16 beats, two for every 1.1 s"""
    s = Song(16, 2*60/1.1); wh = lambda d: wave(np.sin(2*np.pi*np.cumsum(2350+130*np.sign(np.sin(2*np.pi*34*T(d))))/SR))*env(d, .01, .03)+noise(d, 2000, 5200, 4)*env(d, .01, .03)*.12
    hits(s, '9.', .5, lambda b, g: s.k(b, .9 if b % 2 == 0 else .6)); hits(s, '9 434 6 434 9 463 7 777', .25, lambda b, g: s.d(b, snare(), g*.55, .1, wet=.12)); hits(s, '.9', 1, lambda b, g: s.d(b, clap(), .5, -.2, wet=.15))
    for b, d in ((3, .3), (3.5, .3), (7, .7), (11, .3), (11.5, .3), (15, .22), (15.33, .22), (15.66, .22)): s.d(b, wh(d*s.b), .22, .25, wet=.2)
    tune(s, '43 . 43 50 . 43 . 46 48 . 48 55 . 48 . 46 41 . 41 48 . 41 . 45 43 . 50 . 55 . 53 50', .5, lambda b, n, d: (s.add(b, bass(n-12, .4*s.b, 1300, 2.4), .8, bus='low'), s.add(b, brass(n+12, .3*s.b, 2600), .22, -.1, wet=.15))); return s.done('e_drill', loud=.17, br='96k')

if __name__ == '__main__':
    L = sys.argv[2:] or [k for k in list(globals()) if k[:6] == 'music_' or k[:2] == 'e_']
    with cf.ProcessPoolExecutor(3) as ex:
        for f in [ex.submit(globals()[k]) for k in L]: print(f.result())
