"""Pickaxe sounds: real CC0 chops, mining hits and clangs, tightened and given weight with a little synthesis. usage: build_pickaxe.py <cc0_sounds_dir> <outdir>, after build_audio.py
Every hit is short (you swing twice a second), starts at once and has most of its body between 200 and 2500 Hz, where small speakers can play it."""
import sys, os, subprocess, numpy as np
from synth import *
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
def rec(f, d=.3, k=10, lo=70, hi=None, rate=1.):
    """a recording from its first loud moment on, faded out by hand, at a level of 1"""
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{src}/{f}.mp3', '-f', 'f32le', '-ac', '1', '-ar', str(int(SR/rate)), '-'], capture_output=True, check=True); x = np.frombuffer(p.stdout, np.float32).astype(float)
    i = max(0, int(np.argmax(np.abs(x) > .25*np.abs(x).max()))-40); x = x[i:i+int(SR*d)]; x = np.pad(x, (0, int(SR*d)-len(x))); x[:30] *= np.linspace(0, 1, 30); return fade(wave(norm(band(x, lo, hi)*exp(d, k), 1)), .05)
def loud(x, ms=90): n = int(SR*ms/1000); return rms(band(np.pad(x, (0, max(0, n-len(x)))), 250, 6000)[:n])
def save(n, x, level, br='96k'):
    """same loudness for all takes of one kind, never clipped"""
    x = wave(x-np.mean(x)); x = x/loud(x)*level; pk = np.abs(x).max(); x = np.where(np.abs(x) > .7, np.sign(x)*(.7+.25*np.tanh((np.abs(x)-.7)/.25)), x) if pk > .7 else x; enc(fade(x, .04), f'{out}/{n}.mp3', br)
C, M, H = 'opengameart/wood_chop-', 'impact-sounds/impactMining_00', 'impact-sounds/impactMetal_heavy_00'
def thud(f, seed, d=.2): return fade(drive(sweep(d, f*2.1, f, 60, 30), 1.5)+noise(d, 120, 700, seed)*exp(d, 48)*.55, .1)
def steel(seed, f=2350, d=.22, k=34): return fade(modes(d, [f, f*1.47, f*2.09, f*2.83], k, seed), .08)
def chips(seed, n=9, d=.2, lo=900, hi=5200, k=17):
    """splinters or grit flying off: many small ones close behind the hit, fewer and softer later"""
    r = np.random.default_rng(seed); return fit(np.zeros(int(SR*d)), *[at(noise(.016, lo, hi, seed+i)*env(.016, .002, .013)*r.uniform(.25, .6)*np.exp(-t*k), t) for i in range(n) for t in [.012+d*.62*r.random()**1.8]])[:int(SR*d)]

# wood and trees: the bite of the blade, the knock of the log, a few splinters and only a hint of steel
for i, (a, ka, b, kb, f, r) in enumerate(((4, 17, 5, 14, 118, 1.), (2, 20, 3, 13, 108, .94), (4, 19, 1, 16, 126, 1.09))):
    save(f'pick_wood{i+1}', fit(rec(f'{C}{a}', .28, ka, 90, 7500, r)*.8, rec(f'{C}{b}', .28, kb, 90, 5200, r)*.85, thud(f, 810+i)*.62, fade(modes(.18, [395*r, 640*r, 985*r, 1420*r], 36, 820+i), .06)*.62, steel(830+i, 2350*r)*.045, chips(840+i)*.8), .2)
# stone and bricks: the tink everybody knows, then grit
for i, (m, r) in enumerate(((0, 1.), (1, .95), (3, 1.06))):
    save(f'pick_stone{i+1}', fit(rec(f'{M}{m}', .34, 9, 90, 9000, r)*.8, steel(850+i, 2620*r, .3, 21)*.34, noise(.05, 1400, 9000, 860+i)*exp(.05, 95)*.55, fade(modes(.2, [520*r, 910*r, 1370*r], 42, 865+i), .06)*.4, thud(132*r, 870+i)*.4, chips(880+i, 14, .24, 1500, 7000)*.8), .17)
# metal: a clang with a short ring
for i, (m, r) in enumerate(((0, 1.), (1, .92))):
    save(f'pick_metal{i+1}', fit(rec(f'{H}{m}', .4, 7, 110, None, r)*.8, modes(.42, [612*r, 1188*r, 1876*r, 2790*r, 4120*r], 12, 890+i)*.42, noise(.02, 1800, 9000, 895+i)*exp(.02, 210)*.6, thud(125*r, 897+i)*.4), .16)
# grass, sand, snow, bushes: a dull dig
for i, (r, k) in enumerate(((1., 24), (.9, 21))): save(f'pick_soft{i+1}', fit(rec('opengameart/dig-1', .26, k, 160, 4200, r*.8)*.5, thud(92*r, 900+i)*.9, noise(.12, 300, 1900, 905+i)*exp(.12, 38)*.6), .1)
# the glowing spot: a short bright tick of steel on top of the hit, no chime
save('pick_weak', fit(steel(910, 2480, .22, 27)*.5, noise(.012, 2200, 9000, 911)*exp(.012, 380)*.6), .12)
# wood giving way: the crack without the hiss and the second knock that follow it in the recording
save('break_wood', fit(rec(f'{C}1', .6, 7, 60, 9000), thud(96, 930, .3)*.6, chips(931, 30, .5, 600, 4600, 5)*1.5), .14)
save('break_wood2', fit(rec(f'{C}1', .6, 7, 60, 9000, .86)*.8, at(rec(f'{C}5', .3, 12, 90, 7000, .9)*.7, .055), thud(88, 935, .3)*.6, chips(936, 32, .5, 520, 4200, 5)*1.5), .14)
def swish(d, top, f0, f1, seed, q=1.5):
    """air pushed aside: noise through one filter that opens and closes again with the swing. short, so that swings never pile up into a hiss"""
    n = noise(d, 120, 6000, seed); t = np.linspace(0, 1, len(n)); e = np.where(t < top, np.sin(np.pi/2*np.minimum(1, t/top))**2.4, np.cos(np.pi/2*np.clip((t-top)/(1-top), 0, 1))**2.2); f = f0+(f1-f0)*e; lo = bp = 0.; y = np.empty(len(n))
    for i, v in enumerate(n): g = 2*np.sin(np.pi*f[i]/SR); lo += g*bp; bp += g*(v-lo-bp/q); y[i] = bp
    return band(y*e, 150, 2600)
for i, (d, top, f1) in enumerate(((.25, .56, 980), (.23, .6, 1120), (.27, .54, 860))): save(f'swing{i+1}', swish(d, top, 260, f1, 920+i), .07)
