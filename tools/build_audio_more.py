"""Sounds added in the overhaul. Everything here is synthesised from scratch, so it is original work.  usage: build_audio_more.py <cc0_sounds_dir> <outdir>"""
import os, sys, concurrent.futures as cf, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_audio import SR, Mix, brass, clap, enc, flt, kick, note, pluck, saw, snare
def T(d): return np.arange(int(SR*d))/SR
def noise(d, lo, hi, seed=1): return flt(np.random.default_rng(seed).standard_normal(int(SR*d)), lo, hi)
def norm(x, g=.85): x = np.asarray(x); x = x/np.abs(x).max()*g; k = min(500, len(x)//4); x[-k:] *= np.linspace(1, 0, k); return x
def fit(*xs): n = max(map(len, xs)); return sum(np.pad(x, (0, n-len(x))) for x in xs)
def at(x, t): return np.concatenate([np.zeros(int(SR*t)), x])
def ring(d, fs, dec, seed=0): t = T(d); r = np.random.default_rng(seed); return sum(np.sin(2*np.pi*f*t+r.random()*6)*np.exp(-t*dec*(1+k*.35))/(k+1)**.6 for k, f in enumerate(fs))
def thump(d, f0, f1, dec): t = T(d); return np.sin(2*np.pi*np.cumsum(f1+(f0-f1)*np.exp(-t*28))/SR)*np.exp(-t*dec)
def bell(f, d=.9): t = T(d); return sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t*q) for r, a, q in ((1, 1, 4), (2.01, .5, 6), (3.02, .3, 9), (5.4, .18, 15)))*np.minimum(1, t*900)
def jingle(): return noise(.16, 6500, 15000, 7)*np.exp(-T(.16)*26)*.6+ring(.16, (7300, 8900, 10400), 24, 3)*.16
def shaker(): return noise(.08, 5000, 12000, 9)*np.sin(np.pi*np.linspace(0, 1, int(SR*.08)))**2*.5
def effects():
    for i in range(4):
        s = 40+i; n = int(SR*.2); t = T(.2); r = np.random.default_rng(s)
        enc(norm(thump(.2, 120+i*9, 62, 30)*.8+flt(r.standard_normal(n)*(r.random(n) > .965)*6, 500, 4200)*np.exp(-t*17)), f'step_dirt{i}', '64k')
        e = np.exp(-((t-.05)/.045)**2); enc(norm(flt(r.standard_normal(n), 1400+i*120, 6500)*e+thump(.2, 90, 50, 40)*.35, .7), f'step_sand{i}', '64k')
        enc(norm(ring(.3, (412+i*17, 1130+i*31, 1890, 2740+i*20), 21, s)*.7+thump(.3, 150, 80, 34)*.8+noise(.3, 2500, 9000, s)*np.exp(-T(.3)*90)*.5), f'step_metal{i}', '64k')
    enc(norm(fit(thump(.3, 160, 70, 22), noise(.3, 300, 2600, 2)*np.exp(-T(.3)*38), at(noise(.12, 900, 5000, 3)*np.exp(-T(.12)*45)*.4, .06))), 'place_stone')
    enc(norm(fit(ring(.5, (318, 790, 1420, 2210, 3300), 10, 5), thump(.5, 170, 80, 26)*1.2, at(ring(.2, (2600, 3900), 30, 6)*.5, .05))), 'place_metal')
    r = np.random.default_rng(8); g = [at(noise(.18, 250, 3200, 60+k)*np.exp(-T(.18)*(26+k*3)), float(q))*float(a) for k, (q, a) in enumerate(zip(np.sort(r.random(11))*.45, r.uniform(.3, 1, 11)))]
    enc(norm(fit(thump(.8, 130, 42, 8), noise(.8, 160, 2400, 9)*np.exp(-T(.8)*9), *g)), 'break_stone'); g = [at(ring(.4, (f, f*2.31, f*3.7), 9, k), k*.055)*.6 for k, f in enumerate((430, 610, 355, 780, 520))]; enc(norm(fit(thump(.9, 150, 50, 12), noise(.9, 900, 7000, 10)*np.exp(-T(.9)*16)*.7, *g)), 'break_metal')
    enc(norm(fit(thump(.7, 190, 46, 7)*1.2, noise(.7, 200, 1800, 11)*np.exp(-T(.7)*18), saw(note(58), .5, 900, .01, .01, .3)*.35, at(saw(note(52), .45, 700, .01, .01, .3)*.35, .14))), 'knock')
    enc(norm(fit(bell(note(76), .5), at(bell(note(83), .8), .09), at(shaker(), .02))), 'card'); enc(norm(fit(*[at(bell(note(k), 1.0), i*.075) for i, k in enumerate((67, 72, 76, 79, 84))], saw(note(60), .8, 1500, .004, .05, .4)*.5)), 'revive_done')
    t = T(2.4); sw = np.sin(2*np.pi*np.cumsum(90+900*(t/1.1).clip(0, 1)**2)/SR)*np.minimum(1, t/.9)*np.exp(-np.maximum(0, t-1.05)*7); enc(norm(fit(sw*.6, at(fit(*[brass(note(k), 1.2) for k in (60, 67, 72, 76)]), 1.0), at(thump(.9, 180, 38, 5)*1.4, 1.0), at(noise(1.2, 1500, 9000, 12)*np.exp(-T(1.2)*4)*.4, 1.0))), 'reboot_done', '96k')
    t = T(.55); enc(norm(fit(noise(.55, 700, 9000, 13)*(np.exp(-((t-.05)/.03)**2)+.8*np.exp(-((t-.16)/.07)**2)), at(noise(.35, 200, 1400, 14)*np.exp(-T(.35)*9)*.8, .14))), 'chute_cut'); enc(norm(fit(thump(.5, 150, 38, 12)*1.4, noise(.5, 120, 1600, 15)*np.exp(-T(.5)*20), at(ring(.12, (820, 1330), 40, 2)*.2, .02))), 'land_hard')
    enc(norm(fit(saw(note(69), .22, 1500, .004, .01, .1), at(saw(note(63), .4, 1300, .004, .01, .25), .17))), 'mate_down'); enc(norm(fit(pluck(note(88), .25, .5), at(pluck(note(93), .4, .5), .06)), .6), 'xp', '64k'); enc(norm(fit(*[at(saw(note(k), .5-.08*i, 2600, .004, .005, .25), i*.07) for i, k in enumerate((60, 67, 72, 79))], thump(.6, 160, 45, 10)*1.2, at(noise(.4, 3000, 12000, 16)*np.exp(-T(.4)*11)*.3, .2))), 'ui_play', '96k')
    m = Mix(4, 120)
    for k in range(8): m.add(k*.5, pluck(note((64, 67, 71, 74)[k % 4]), .5, .4), .5); m.add(k*.5, thump(.2, 90, 60, 18), .5 if k % 2 == 0 else .2)
    m.done('revive_loop', .5, '80k'); m = Mix(4, 120)
    for k in range(16): m.add(k*.25, saw(note(48+k % 4*7), .11, 1300+k*60, .004, .003, .04), .4); m.add(k*.25, shaker(), .3)
    m.add(0, saw(note(36), 2.0, 420, .008, .1, .1), .5); m.done('reboot_loop', .5, '80k')
def actions():
    """traps, repairing and markers"""
    enc(norm(fit(ring(.12, (1900, 3150, 4700), 42, 71)*.7, thump(.12, 420, 210, 46)*.6, at(ring(.1, (2500, 3900), 55, 72)*.8, .07))), 'trap_click', '64k')
    e = T(.5); enc(norm(fit(ring(.5, (640, 1410, 2230, 3620, 5200), 13, 73)*.9, thump(.5, 240, 62, 17)*1.3, noise(.5, 1800, 11000, 74)*np.exp(-e*34)*1.1, at(ring(.3, (980, 1720, 2950), 20, 75)*.45, .055))), 'trap_fire')
    enc(norm(fit(thump(.3, 190, 85, 24), ring(.3, (520, 1180, 1960), 22, 76)*.6, at(ring(.14, (1500, 2600), 40, 77)*.7, .09), at(noise(.1, 1500, 7000, 78)*np.exp(-T(.1)*55)*.5, .09))), 'trap_set', '64k')
    enc(norm(fit(*[at(fit(thump(.16, 330-k*30, 170, 34)*.9, ring(.16, (880+k*70, 2050, 3300), 34, 80+k)*.45, noise(.16, 900, 5200, 84+k)*np.exp(-T(.16)*60)*.5), k*.11) for k in range(2)])), 'repair', '64k')
    enc(norm(fit(bell(note(81), .28), at(bell(note(88), .45), .07)), .7), 'mark', '64k')
    enc(norm(fit(*[at(saw(note(k), .16, 2100, .003, .01, .08), i*.11) for i, k in enumerate((76, 70, 76))], at(bell(note(82), .3)*.35, .22)), .7), 'mark_foe', '64k')
    enc(norm(fit(bell(note(84), .16)*.7, at(bell(note(76), .28), .06)), .5), 'mark_off', '64k')
def voices():
    """a greeting, a cheering crowd and a fanfare for the emotes that happen once. the songs of the dances are in build_music.py"""
    def voice(f, d, form, seed=1, vib=5): t = T(d); ff = f(t)*(1+.012*np.sin(2*np.pi*vib*t)); s = sum(np.sin(k*2*np.pi*np.cumsum(ff)/SR)/k*sum(np.exp(-((k*ff-c)/w)**2)*a for c, w, a in form) for k in range(1, 26)); return s*np.minimum(1, t/.02)*np.minimum(1, (d-t)/.06)
    AH, EH = ((750, 220, 1), (1250, 260, .7), (2600, 400, .25)), ((520, 180, 1), (1850, 300, .8), (2550, 400, .3))
    enc(norm(fit(voice(lambda t: 210+70*np.exp(-((t-.09)/.07)**2)-60*t, .34, EH))), 'e_hey', '64k')
    crowd = fit(*[at(voice(lambda t, f=f: f*(1+.25*np.sin(np.pi*(t/1.1).clip(0, 1))), 1.2, AH, k, 4+k*.6), .04*k)*.5 for k, f in enumerate((180, 215, 245, 290, 330, 390))], noise(1.4, 900, 4200, 31)*np.sin(np.pi*np.linspace(0, 1, int(SR*1.4)))*.5); m = Mix(4, 120); m.add(0, crowd, .6); m.add(2, crowd[::1], .5); [m.add(k*.25, clap(), .16+.1*(k % 2), (-1)**k*.5) for k in range(16)]; m.done('e_cheer', .55, '80k')
    enc(norm(fit(at(fit(*[brass(note(k), .18) for k in (67, 71, 74)]), 0), at(fit(*[brass(note(k), 1.0) for k in (72, 76, 79, 84)]), .2), at(snare(), .2))), 'e_tada', '80k')
def winter():
    """original menu tune for the winter event: bells and soft strings over a slow swing"""
    m = Mix(64, 96); ch = [(48, 60, 64, 67), (45, 60, 64, 69), (53, 60, 65, 69), (55, 59, 62, 67), (52, 59, 64, 67), (45, 57, 60, 64), (50, 57, 62, 65), (55, 59, 62, 65)]
    mel = [(0, 79, 1.5), (1.5, 76, .5), (2, 79, 1), (3, 84, 1), (4, 81, 2), (6, 79, 1), (7, 76, 1), (8, 77, 1.5), (9.5, 76, .5), (10, 74, 1), (11, 77, 1), (12, 74, 3), (16, 79, 1.5), (17.5, 83, .5), (18, 84, 1), (19, 79, 1), (20, 76, 2), (22, 72, 1), (23, 76, 1), (24, 74, 1.5), (25.5, 77, .5), (26, 81, 1), (27, 77, 1), (28, 79, 3)]
    for bar in range(16):
        c = ch[bar % 8]; b = bar*4; [m.add(b, saw(note(k), 4*m.b, 1000, .004, .5, .6), .08, (i-1.5)*.4) for i, k in enumerate(c)]; [m.add(b+q, pluck(note(c[0]-12 if q == 0 else c[0]-5), 1.1, .4), .35) for q in (0, 2)]
        for q in range(8): m.add(b+q*.5+(.08 if q % 2 else 0), pluck(note(c[1+(q*2) % 3]+12), .8), .1, .5 if q % 2 else -.5)
        if bar >= 2: [m.add(b+q, jingle(), .34 if q % 2 == 0 else .22, .2) for q in range(4)]
        if bar >= 8: [m.add(b+q, kick(), .32) for q in (0, 2)]; [m.add(b+q, shaker(), .3) for q in (1, 3)]
    for rep in (0, 1): [m.add(rep*32+t, bell(note(k+(0 if rep == 0 else 12*(t >= 16))), 1.6), .3) for t, k, d in mel]
    m.verb(.55, m.x.copy()); m.done('music_winter', .75)
if __name__ == '__main__':
    with cf.ProcessPoolExecutor(3) as ex: [f.result() for f in [ex.submit(f) for f in (effects, actions, voices, winter)]]
