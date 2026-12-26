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
def e_funk():
    s = Song(16, 108)
    for b in range(0, 16, 4):
        r = (40, 40, 45, 43)[b//4]
        for k, o, d in ((0, 0, .4), (.75, 0, .2), (1.5, 10, .2), (1.75, 12, .2), (2.5, 0, .3), (3.25, 7, .2), (3.5, 10, .3)): s.add(b+k, bass(r+o-12, d*s.b*1.6, 1500, 2.6), .7, bus='low')
        for k, g in ((0, 1), (.75, .6), (2.5, .9)): s.k(b+k, g)
        for k in (1, 3): s.d(b+k, snare(), .75, wet=.15); s.d(b+k, clap(), .5)
        for i in range(16): s.d(b+i*.25, hat(.03 if i % 4 != 2 else .1), (.42, .2, .5, .24)[i % 4], .3)
        for k, d in ((.5, .16), (1.25, .16), (2, .3), (3.5, .16)): [s.add(b+k, brass(r+n, d*s.b*1.7, 4200), .26, p, wet=.2) for n, p in ((24, -.3), (28 if r != 45 else 27, 0), (31, .3))]
    return s.done('e_funk', loud=.17, br='96k')
def e_disco():
    s = Song(16, 118)
    for b in range(16):
        r = (33, 29, 31, 28)[b//4]; c = ((57, 60, 64), (57, 60, 65), (59, 62, 67), (56, 59, 64))[b//4]; s.k(b, .95); s.d(b+.5, hat(.16), .5, .25); [s.d(b+q*.25, hat(.03), .25, -.25) for q in (1, 3)]
        if b % 2: s.d(b, snare(), .5, wet=.15); s.d(b, clap(), .55, wet=.15)
        for q in range(4): s.add(b+q*.25, bass(r+(12 if q % 2 else 0), .22*s.b*1.3, 1300, 2), .55, bus='low')
        for n in c: s.add(b+.5, supersaw(n, .3*s.b, 700, 4200, 9), .2, (n % 3-1)*.6, wet=.35)
        for k, n in (((0, c[2]+12), (.75, c[1]+12)) if b % 2 == 0 else ((.25, c[0]+12), (.5, c[1]+12))): s.add(b+k, strings(n, .5*s.b, .02, .1, 4200), .28, .2, wet=.5)
    return s.done('e_disco', loud=.17, br='96k')
def e_beat():
    s = Song(8, 92)
    for k, d, n, g in ((0, .7, 33, 1), (.75, .5, 33, .7), (2.5, 1.1, 36, .9), (4, .7, 31, 1), (4.75, .5, 31, .7), (6.25, .3, 28, .8), (6.5, 1.0, 28, .9)): s.k(k, g); s.add(k, boom808(n, d*s.b), g*.85, bus='low')
    for k in (1, 3, 5, 7): s.d(k, snare(), .75, wet=.15); s.d(k, clap(), .5)
    for i in range(32): s.d(i*.25, hat(.028), .42 if i % 2 == 0 else .2, .3)
    [s.d(7.5+i/12, hat(.02), .3, .3) for i in range(6)]; [s.d(3.5+i/8, hat(.02), .28, .3) for i in range(4)]
    for k, n, d in ((0, 69, .4), (.5, 72, .4), (1.5, 69, .3), (2, 67, .3), (2.5, 64, .8), (4, 67, .4), (4.5, 71, .4), (5.5, 67, .3), (6, 64, .3), (6.5, 62, .8)): s.add(k, bell(n+12, .8, 1.4), .2, .25, wet=.25); s.add(k, brass(n-12, d*s.b, 2800), .26, -.15, wet=.2)
    return s.done('e_beat', loud=.17, br='96k')
def e_chicken():
    s = Song(8, 124)
    for b in range(8):
        s.k(b, .9); s.add(b, bass((36, 36, 41, 43)[b//2]-12, .3*s.b, 900), .6, bus='low'); s.add(b+.5, bass((43, 43, 48, 47)[b//2]-12, .3*s.b, 900), .5, bus='low'); s.d(b+.5, snare(), .4); s.d(b+.5, clap(), .35); [s.d(b+q*.25, shaker(q % 3), .35, .3) for q in range(4)]
        for q, n in ((0, (67, 67, 69, 64)[b % 4]), (.25, (67, 71, 69, 62)[b % 4]), (.5, (74, 71, 66, 62)[b % 4])): s.add(b+q, brass(n, .13*s.b*1.6, 5200), .4, -.1, wet=.15); s.add(b+q, brass(n-12, .13*s.b*1.6, 2600), .25, .2)
    return s.done('e_chicken', loud=.17, br='96k')
def e_robot():
    s = Song(8, 112)
    for b in range(8):
        s.k(b, 1); s.add(b, boom808((28, 28, 31, 26)[b//2], .8*s.b), .6, bus='low')
        for q in range(4): n = (52, 64, 59, 71)[(q+b) % 4]; s.add(b+q*.25, supersaw(n, .2*s.b, 400, 5200, 18, .002, .03, seed=q), .3, (-1)**q*.4, wet=.15); s.add(b+q*.25, bass(n-24, .2*s.b, 2600, 3.2), .4, bus='low')
        if b % 2: s.d(b, snare(), .8, wet=.3); s.d(b, clap(), .45)
        for q in range(4): s.d(b+q*.25, hat(.03), .35 if q % 2 == 0 else .2, .3)
    return s.done('e_robot', loud=.17, br='96k')
def e_guitar():
    s = Song(8, 126); D = lambda n, d: drive(wave(band(drive(saw(note(n), d, 7, 3, 1)+saw(note(n+7), d, 7, 3, 2)+saw(note(n+12), d, 7, 2, 3)*.7, 6), 130, 4600)), 1.6)*env(d, .003, .05)
    for b, k, d in ((0, 40, .8), (1, 40, .3), (1.5, 43, .4), (2, 45, .9), (3.5, 43, .4), (4, 40, .8), (5, 40, .3), (5.5, 46, .4), (6, 45, .8), (7, 43, .8)): s.add(b, D(k, d*s.b), .34, -.4, wet=.15); s.add(b, D(k, d*s.b)[::1]*.98, .34, .4, wet=.15); s.add(b, bass(k-12, d*s.b, 900, 2.6), .6, bus='low')
    for k, n, d in ((2, 76, .4), (2.5, 79, .4), (3, 81, .9), (6, 83, .4), (6.5, 81, .4), (7, 79, .9)): s.add(k, D(n-7, d*s.b), .22, .1, wet=.4)
    for b in range(8): s.k(b, .95) if b % 2 == 0 else (s.d(b, snare(), .95, wet=.2)); b % 4 == 3 and s.k(b+.5, .8); [s.d(b+q*.5, hat(.12), .4, .3) for q in range(2)]
    s.d(0, crash(), .3, -.3); return s.done('e_guitar', loud=.17, br='96k')

if __name__ == '__main__':
    L = sys.argv[2:] or [k for k in list(globals()) if k[:6] == 'music_' or k[:2] == 'e_']
    with cf.ProcessPoolExecutor(3) as ex:
        for f in [ex.submit(globals()[k]) for k in L]: print(f.result())
