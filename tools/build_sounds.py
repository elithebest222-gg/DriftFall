"""Original shooter sound effects: weapons, hits, items, menu. usage: build_sounds.py <outdir> [names...]
Weapons are layered the way film guns are: a click, a crack, a body, a sub hit, the bolt and the echo of the island."""
import sys, os, numpy as np
from synth import *
out = sys.argv[1]; only = set(sys.argv[2:]); os.makedirs(out, exist_ok=True)
def save(n, x, k=.92, br='96k', tail=.03):
    if only and n not in only: return
    enc(norm(fade(x-np.mean(x, axis=0), tail), k), f'{out}/{n}.mp3', br)

# ------------------------------------------------------------------ weapons
def shot(d, crack, body, sub, tail, seed, drv=2.6, f0=170, f1=46, subk=15, bodyk=30, crk=75, cut=1500, bolt=None, taps=((.07, .3), (.12, .22), (.19, .15), (.28, .1)), tk=5.5, dbl=0):
    click = noise(.006, 3000, 15000, seed)*exp(.006, 420); c = noise(.16, 900, 9000, seed+1)*exp(.16, crk)+.7*noise(.16, 2200, 12000, seed+2)*exp(.16, crk*2.2)
    b = noise(.5, 160, cut, seed+3)*exp(.5, bodyk)*1.5+.6*noise(.5, 90, 420, seed+4)*exp(.5, bodyk*.6)*1.6; s = sweep(.7, f0, f1, 32, subk)+.5*sweep(.7, f0*2.1, f1*2, 45, subk*1.9)
    hit = fit(click*crack*.8, c*crack, b*body, s*sub)
    if dbl: hit = fit(hit, at(fit(c*crack*.7, b*body*.8), dbl))
    x = fat(hit, drv*.42, 70); dry = x.copy(); far = band(dry, 140, 1500)
    e = noise(d, 110, 1300, seed+6)*exp(d, tk)*(1-np.exp(-T(d)*45))+.6*noise(d, 60, 260, seed+7)*exp(d, tk*.8)*(1-np.exp(-T(d)*30)); x = fit(x, tail*1.25*e, *[at(far*g*tail*1.3, t) for t, g in taps])
    if bolt: t, g = bolt; x = fit(x, at(clack(seed), t)*g, at(clack(seed+9)*.7, t+.035)*g)
    return x[:int(SR*d)]
def clack(seed, f=2100): return modes(.09, [f, f*1.43, f*1.91, f*2.7, f*3.3], 75, seed)*.5+noise(.03, 1400, 9000, seed)*exp(.03, 160)
def slide(seed, d=.09): n = noise(d, 1300, 7500, seed); t = np.linspace(0, 1, len(n)); return n*np.sin(np.pi*t)**1.5*(1+.5*np.sin(t*90))

save('shot_ar', shot(.75, 1.0, 1.15, 1.05, .55, 101, 3.0, 185, 50, 17, 34, 80, 1700, (.058, .16)))
save('shot_burst', shot(.62, 1.15, 1.0, .85, .45, 111, 2.8, 210, 58, 20, 40, 95, 2100, (.05, .18)))
save('shot_smg', shot(.42, 1.1, .95, .62, .3, 121, 2.6, 230, 66, 27, 52, 120, 2600, (.036, .2), taps=((.06, .22), (.1, .14)), tk=9))
save('shot_pistol', shot(.6, 1.2, 1.0, .8, .42, 131, 2.8, 220, 56, 20, 42, 88, 2000, (.062, .22)))
save('shot_auto', shot(1.1, 1.1, 1.6, 1.3, .9, 141, 5.0, 155, 40, 8, 12, 50, 1600, (.1, .22), dbl=.006, tk=4.4))
save('shot_pump', fit(shot(1.6, 1.15, 1.9, 1.5, 1.2, 151, 6.5, 150, 36, 5.2, 7.5, 40, 1500, dbl=.009, tk=2.7), at(slide(152)*.30, .34), at(clack(153, 1500)*.34, .40), at(slide(154)*.26, .50), at(clack(155, 1750)*.38, .56)))
save('shot_sniper', shot(2.2, 1.6, 1.5, 1.4, 1.3, 161, 5.4, 205, 34, 5.5, 10, 55, 2000, (.2, .1), taps=((.11, .5), (.21, .38), (.34, .28), (.52, .2), (.75, .13)), tk=2.3))
t = T(.9); save('shot_launcher', fit(drive(sweep(.9, 260, 52, 14, 6)*1.2+noise(.9, 120, 900, 171)*exp(.9, 13), 2.4), noise(.9, 500, 5200, 172)*np.exp(-((t-.13)/.12)**2)*.5, clack(173, 900)*.5))
def shards(d, n, seed, lo, hi, k, t0=0.): r = np.random.default_rng(seed); return fit(np.zeros(int(SR*d)), *[at(modes(.22, [f, f*1.52, f*2.21], k, seed+i)*r.uniform(.15, .8), t) for i in range(n) for t, f in [(t0+d*.62*r.random()**1.9, r.uniform(lo, hi))]])[:int(SR*d)]
# the second set: six for everybody, five that only exist as legendary
save('shot_revolver', shot(1.1, 1.5, 1.5, 1.35, .8, 601, 4.6, 200, 44, 10, 17, 62, 1900, (.16, .12), tk=4.2))
save('shot_dmr', shot(1.2, 1.55, 1.15, 1.15, .85, 611, 3.8, 230, 48, 12, 24, 72, 2300, (.075, .24), taps=((.09, .42), (.17, .3), (.27, .2), (.41, .13)), tk=3.8))
save('shot_lmg', fit(shot(.6, .95, 1.35, 1.2, .42, 621, 3.6, 165, 44, 15, 27, 70, 1400, (.05, .24), tk=7), at(modes(.08, [2900, 3700, 4600], 60, 627)*.1, .06)))
save('shot_double', fit(shot(1.8, 1.3, 2.2, 1.8, 1.3, 631, 7.5, 140, 32, 4.6, 6.4, 34, 1400, dbl=.014, tk=2.4), at(sweep(.5, 95, 30, 9, 6)*.7, .01)))
t = T(.3); save('shot_quiet', fit(noise(.3, 300, 3400, 641)*exp(.3, 34)*1.0, sweep(.2, 260, 90, 34, 30)*.75, at(clack(642, 1900)*.5, .028), at(clack(643, 1400)*.35, .055)), .62)
save('shot_bow', fit(sweep(.35, 340, 120, 20, 13)*.55, modes(.35, [148, 297, 451, 702], 15, 651)*.8, noise(.05, 700, 5200, 652)*exp(.05, 85)*.9, at(noise(.25, 900, 6200, 653)*np.sin(np.pi*np.linspace(0, 1, int(SR*.25)))**2*.35, .02), at(clack(654, 1200)*.45, .012)), .8)
def zap(d, seed, k, lo=70, hi=9000):
    t = T(d); r = np.random.default_rng(seed); g = np.repeat(r.random(int(d*190)+2), int(SR/190)+1)[:len(t)]; return drive((np.sign(np.sin(2*np.pi*np.cumsum(118+60*g)/SR))*.6+noise(d, 900, hi, seed+1)*1.3)*(g > .38)*(.35+g)*exp(d, k), 1.8)
save('shot_rail', fit(shot(1.9, 1.7, 1.2, 1.5, 1.1, 661, 5, 240, 34, 5.5, 13, 60, 2600, taps=((.12, .4), (.24, .28), (.4, .18)), tk=2.4)*.8, band(zap(1.1, 664, 4.4), 200, 9500)*.5, sweep(.7, 2400, 90, 9, 7)*.35, at(band(zap(.7, 667, 7), 900, 9000)*.22, .3)))
t = T(1.4); save('shot_ember', fit(shot(1.4, .9, 1.9, 1.5, .8, 671, 6, 145, 36, 6, 8, 40, 1200, tk=3.2)*.85, band(noise(1.4, 90, 2200, 674)*np.exp(-((t-.12)/.2)**2)*1.5, 90, 2400)*.75, noise(1.4, 250, 1600, 677)*exp(1.4, 4.2)*.35, at(slide(678)*.24, .34), at(clack(679, 1500)*.32, .42)))
save('shot_frost', fit(shot(.7, 1.1, .85, .8, .4, 681, 2.6, 260, 70, 22, 40, 90, 2600, (.05, .14), tk=7)*.9, modes(.6, [2790, 4180, 5630, 7440], 14, 684)*.17, shards(.5, 9, 685, 4200, 10500, 60, .01)*.2))
save('shot_solar', fit(shot(.85, 1.15, 1.2, 1.15, .6, 691, 3.4, 205, 52, 15, 30, 78, 1900, (.056, .16))*.92, at(modes(.7, [1046, 1568, 2093, 3136], 8, 694)*.15, .004)))
t = T(.9); save('shot_gale', fit(drive(sweep(.9, 300, 58, 11, 7)*1.2, 2.2), noise(.9, 260, 3800, 701)*np.exp(-((t-.09)/.09)**2)*.95, band(noise(.9, 200, 1500, 702)*exp(.9, 6), 180, 1500)*.5, at(clack(703, 1000)*.4, .02)))
t = T(1.2); save('gust', fit(drive(sweep(1.2, 150, 38, 9, 5)*1.3, 2), noise(1.2, 220, 4200, 711)*np.exp(-((t-.1)/.13)**2)*1.1, band(noise(1.2, 160, 1300, 712)*exp(1.2, 3.6), 140, 1300)*.7))
# the third set: nine for everybody, three that only exist as legendary
save('shot_heavy', fit(shot(.95, 1.1, 1.6, 1.45, .7, 801, 4.2, 160, 40, 11, 20, 58, 1450, (.09, .24), tk=5), at(modes(.12, [1450, 2050, 3300], 44, 803)*.1, .07)))
save('shot_twin', shot(.5, 1.3, .85, .7, .36, 811, 2.6, 250, 64, 24, 50, 105, 2500, (.045, .24), taps=((.06, .26), (.11, .16)), tk=7.5))
save('shot_wasp', fit(shot(.34, 1.2, .8, .5, .24, 821, 2.8, 270, 80, 34, 66, 140, 3200, (.028, .26), taps=((.05, .2),), tk=11), modes(.05, [3900, 5200], 90, 823)*.08))
save('shot_spin', fit(shot(.36, .85, 1.2, .95, .3, 831, 3.2, 175, 52, 24, 44, 95, 1500, taps=((.05, .2), (.09, .13)), tk=10), noise(.12, 1200, 5200, 833)*exp(.12, 30)*.25))
save('shot_hunt', shot(1.9, 1.75, 1.35, 1.25, 1.15, 841, 4.8, 215, 38, 7, 13, 64, 2200, taps=((.13, .48), (.25, .34), (.42, .24), (.66, .16)), tk=2.7))
save('shot_semi', shot(1.5, 1.6, 1.4, 1.3, .95, 851, 4.6, 195, 38, 8, 15, 62, 1900, (.11, .24), taps=((.1, .42), (.19, .3), (.31, .2), (.48, .13)), tk=3.3))
save('shot_lever', fit(shot(1.1, 1.45, 1.35, 1.2, .8, 861, 4.2, 210, 44, 11, 19, 66, 2000, tk=4.1), at(clack(862, 1500)*.32, .13), at(slide(863, .06)*.18, .18), at(clack(864, 1850)*.36, .3)))
t = T(.7); save('shot_nade', fit(drive(sweep(.7, 210, 60, 20, 11)*1.35, 2.2), noise(.7, 160, 1500, 871)*exp(.7, 22)*1.1, modes(.35, [212, 340, 530], 17, 872)*.45, at(clack(873, 1100)*.4, .03), noise(.7, 300, 1600, 874)*exp(.7, 7)*.18))
save('shot_charge', fit(shot(1.7, 1.2, 2.0, 1.7, 1.2, 881, 7, 165, 34, 5, 7, 38, 1450, dbl=.011, tk=2.7), sweep(.5, 1300, 120, 12, 9)*.3, at(slide(882)*.28, .42), at(clack(883, 1500)*.34, .48), at(slide(884)*.24, .58), at(clack(885, 1750)*.36, .64)))
def tone(d, f): return np.sin(2*np.pi*np.cumsum(f)/SR)
t = T(1.1); save('shot_pull', fit(drive(tone(1.1, 70+190*np.exp(-t*7))*np.exp(-t*4)*1.3+tone(1.1, 141+380*np.exp(-t*7))*np.exp(-t*5.5)*.6, 2), tone(1.1, 900*np.exp(-t*3.2)+90)*np.exp(-t*5)*.3, noise(1.1, 200, 3000, 891)*np.exp(-((t-.05)/.06)**2)*.7, at(clack(892, 800)*.4, .015)))
t = T(1.9); w = np.clip(t/.25, 0, 1)*np.clip((1.9-t)/.45, 0, 1); save('sink', fit(drive((tone(1.9, 46+34*t)+.6*tone(1.9, 93+66*t)*(1+.6*np.sin(2*np.pi*(5+7*t)*t)))*w*1.1, 1.8), band(noise(1.9, 200, 2600, 895), 200, 2600)*w*(.4+.6*(t/1.9))*(1+.5*np.sin(2*np.pi*(6+6*t)*t))*.5, tone(1.9, 300+500*(t/1.9)**2)*w*.12), .85, tail=.1)
save('shot_bounce', fit(shot(.75, 1.05, .9, .85, .45, 901, 2.6, 240, 62, 20, 38, 90, 2500, (.05, .12), tk=6.5)*.88, modes(.7, [1318, 1976, 2637, 3951, 5274], 9, 904)*.2))
t = T(.45); save('ping', fit(modes(.45, [2093, 3136, 4699, 6271], 13, 907)*.6, sweep(.12, 3200, 1500, 30, 26)*.25, noise(.03, 3000, 11000, 908)*exp(.03, 150)*.5), .7)
t = T(.75); save('shot_swarm', fit(drive(sweep(.75, 320, 90, 18, 9)*.8, 1.8), noise(.75, 700, 6500, 911)*np.exp(-((t-.1)/.12)**2)*.9, noise(.75, 300, 2600, 912)*exp(.75, 6)*.4, at(clack(913, 1700)*.35, .0)))
# a minigun gets going, and a shotgun loads up while the button is held
t = T(.95); k = np.clip(t/.8, 0, 1); save('spin_up', fit((np.sign(tone(.95, 40+190*k**1.4))*.18+tone(.95, 80+380*k**1.4)*.35+tone(.95, 160+760*k**1.4)*.16)*np.clip(t/.1, 0, 1), noise(.95, 900, 5200, 921)*(.05+.22*k)*(1+.7*np.sign(tone(.95, 20+95*k)))), .6, tail=.12)
t = T(1.0); k = t/1.; save('charge', fit((tone(1., 110+330*k**1.3)*.4+tone(1., 221+662*k**1.3)*.22+tone(1., 443+1325*k**1.3)*.1)*(.25+.75*k)*np.clip(t/.05, 0, 1), noise(1., 1200, 7000, 931)*(.02+.12*k**2), at(modes(.2, [1320, 1980, 2640], 20, 932)*.4, .93)), .62, tail=.04)
# a shockwave: a dull thump, a glassy ring that falls, and a lot of air. a launch pad: a spring that lets go and the wind after it
t = T(1.5); save('shock', fit(drive(sweep(1.5, 190, 32, 10, 4.2)*1.5, 2.4), sweep(1.1, 1500, 170, 5, 6)*.32+sweep(1.1, 2260, 240, 5, 7)*.2, noise(1.5, 200, 5200, 741)*np.exp(-((t-.07)/.09)**2)*1.1, band(noise(1.5, 140, 1500, 742)*exp(1.5, 3), 120, 1500)*.75, at(modes(.9, [523, 784, 1174, 1760], 7, 743)*.14, .02)))
t = T(1.1); y = np.sin(2*np.pi*np.cumsum(120+430*(1-np.exp(-t*7))+34*np.sin(2*np.pi*17*t)*np.exp(-t*4))/SR)*np.exp(-t*5.5); save('pad', fit(drive(y*1.1+.4*np.sin(2*np.pi*np.cumsum(240+860*(1-np.exp(-t*7)))/SR)*np.exp(-t*7), 1.6)*.8, clack(751, 700)*.7, sweep(.4, 150, 50, 18, 12)*.9, noise(1.1, 300, 5200, 752)*np.exp(-((t-.16)/.13)**2)*.8, band(noise(1.1, 220, 1900, 753)*exp(1.1, 3.4), 200, 1900)*.4), .9)
# doors in edited walls
save('door_open', fit(clack(721, 900)*.55, at(clack(722, 620)*.5, .05), at(band(modes(.35, [310, 465, 690, 930], 10, 723), 200, 1900)*.22*np.linspace(.4, 1, int(SR*.35))**2, .05), at(noise(.22, 180, 900, 724)*np.sin(np.pi*np.linspace(0, 1, int(SR*.22)))**2*.4, .05)), .6)
save('door_shut', fit(drive(sweep(.25, 170, 62, 24, 20), 1.6)*.9, noise(.2, 160, 1400, 731)*exp(.2, 34)*.8, at(clack(732, 780)*.6, .012), at(clack(733, 1100)*.35, .06)), .65)
# what is left of a shot after a few hundred metres: no crack, only the boom rolling over the hills
def far(d, f, seed, k): return fit(drive(sweep(d, f*2.4, f, 18, k)+.9*noise(d, 80, 620, seed)*exp(d, k*1.15), 1.8), *[at(noise(d*.7, 90, 480, seed+i)*exp(d*.7, k*1.1)*g, t) for i, (t, g) in enumerate(((.16, .34), (.33, .24), (.55, .16)))])
save('far_light', far(1.0, 62, 181, 9), .8); save('far_heavy', far(1.7, 44, 187, 4.6), .9)
def boom(d, seed, k): t = T(d); y = drive(sweep(d, 130, 30, 9, k)*1.4+noise(d, 60, 900, seed)*exp(d, k*1.25)*1.8+noise(d, 900, 7000, seed+1)*exp(d, k*5), 4.2); r = np.random.default_rng(seed); deb = np.zeros(len(t)); \
    [deb.__setitem__(slice(i, i+m), deb[i:i+m]+noise(.05, 700, 5000, seed+3+q)[:m]*exp(.05, 90)[:m]*r.uniform(.1, .35)) for q in range(16) for i in [int(SR*r.uniform(.22, d*.75))] for m in [min(int(SR*.05), len(t)-i)]]; return y+deb*.6+noise(d, 50, 300, seed+2)*exp(d, k*.7)*.35
save('explode1', boom(2.0, 201, 3.4)); save('explode2', boom(2.4, 231, 2.8))
save('dryfire', fit(clack(241, 1700)*.8, at(clack(242, 1300)*.4, .05)), .6)
t = T(.4); save('whiz', noise(.4, 700, 6500, 251)*np.exp(-((t-.09)/.05)**2)+.5*np.sin(2*np.pi*np.cumsum(2600*np.exp(-t*6)+300)/SR)*np.exp(-((t-.09)/.035)**2)+at(noise(.2, 2500, 12000, 252)*exp(.2, 90)*.8, .07), .8)
save('reload_out', fit(clack(261, 1300)*.7, at(slide(262, .13)*.6, .06), at(clack(263, 900)*.5, .2), at(band(modes(.12, [420, 640, 980], 45, 264), 200, 3000)*.35, .21)), .8)
save('reload_in', fit(slide(271, .1)*.45, at(clack(272, 1150)*1.0, .1), at(sweep(.12, 220, 110, 40, 45)*.7, .1), at(slide(273, .08)*.5, .42), at(clack(274, 1900)*.95, .5), at(sweep(.1, 260, 130, 40, 50)*.5, .5)), .85)
save('reload_rack', fit(slide(281, .07)*.6, at(clack(282, 1700), .05), at(slide(283, .06)*.5, .13), at(clack(284, 2000)*1.1, .19), at(sweep(.1, 240, 120, 40, 50)*.55, .19)), .85)
save('reload_shell', fit(slide(291, .07)*.5, at(clack(292, 1500)*.8, .06), at(sweep(.1, 260, 140, 40, 55)*.7, .06)), .8)
save('equip', fit(noise(.16, 250, 2400, 301)*np.sin(np.pi*np.linspace(0, 1, int(SR*.16)))**2*.55, at(clack(302, 1350)*.75, .11), at(clack(303, 1900)*.9, .2), at(sweep(.12, 230, 110, 38, 42)*.7, .2)), .85)
save('pickup', fit(noise(.09, 300, 2600, 311)*exp(.09, 40)*.6, at(clack(312, 1500)*.8, .035), at(sweep(.12, 300, 150, 40, 40)*.8, .035), at(clack(313, 2300)*.4, .085)), .8)
save('ammo', fit(*[at(modes(.1, [f, f*1.6, f*2.3], 70, 320+i)*g, t) for i, (t, f, g) in enumerate(((0, 2400, .6), (.035, 3100, .5), (.06, 2700, .4), (.1, 3500, .35), (.14, 2900, .25)))], noise(.12, 250, 1800, 326)*exp(.12, 30)*.7), .7)

# ------------------------------------------------------------------ hits
save('hitmark', fat(fit(noise(.02, 1800, 9000, 401)*exp(.02, 260)*1.2, sweep(.1, 720, 210, 80, 60)*.35, sweep(.1, 190, 90, 40, 34)*.8, noise(.07, 350, 2400, 402)*exp(.07, 62)*1.7), .9, 30), .9)
save('headshot', fit(drive(fit(noise(.03, 1500, 11000, 411)*exp(.03, 190)*1.4, sweep(.16, 210, 70, 30, 24)*1.1, noise(.07, 300, 2600, 412)*exp(.07, 60)*1.4), 3.4), at(modes(.42, [2350, 3520, 4980, 6900], 13, 413)*.42, .006)), .92)
save('elim', fit(drive(fit(sweep(.75, 150, 40, 14, 6.5)*1.4, noise(.2, 200, 3200, 421)*exp(.2, 26)*1.2, noise(.03, 2500, 12000, 422)*exp(.03, 170)), 3), at(modes(.7, [1180, 1770, 2660, 3990, 5300], 7.5, 423)*.33, .03), at(fit(saw(note(45), .42, 14, 3, 1), saw(note(52), .42, 14, 3, 2))*env(.42, .01, .3)*.0+band(saw(note(45), .42, 14, 3, 1)+saw(note(52), .42, 14, 3, 2), 80, 1300)*env(.42, .008, .34)*.33, .05)))
save('shieldhit', fit(noise(.03, 2500, 12000, 431)*exp(.03, 170)*.8, modes(.2, [1900, 2870, 4300, 6100], 26, 432)*.55, sweep(.12, 520, 170, 30, 30)*.7), .85)
save('shieldbreak', drive(fit(noise(.09, 1500, 13000, 441)*exp(.09, 38)*1.5, shards(1.1, 130, 442, 2100, 9500, 55)*.42, noise(1.2, 3800, 15000, 443)*exp(1.2, 5.5)*.55, at(noise(.2, 900, 7000, 444)*exp(.2, 24)*.9, .07), sweep(1.2, 160, 34, 9, 4.6)*1.25, noise(.4, 140, 900, 445)*exp(.4, 11)*1.1), 1.7))
save('knock', drive(fit(sweep(.9, 120, 36, 12, 5.5)*1.4, noise(.25, 120, 1500, 451)*exp(.25, 22)*1.3, at(band(saw(note(38), .7, 18, 3, 3), 60, 900)*env(.7, .02, .6)*.55, .05), at(sweep(.5, 330, 120, 6, 6)*.4, .09)), 2.4))
save('mate_down', fit(drive(sweep(.6, 160, 55, 10, 7), 2)*.9, at(band(saw(note(57), .28, 12, 3, 1), 150, 2600)*env(.28, .01, .1)*.45, .02), at(band(saw(note(51), .6, 12, 3, 2), 150, 2200)*env(.6, .01, .45)*.5, .24)))
save('land', fit(drive(sweep(.25, 130, 48, 22, 18), 1.6), noise(.22, 150, 1500, 461)*exp(.22, 28)*.8), .8); save('land_hard', fit(drive(sweep(.5, 140, 38, 14, 9)*1.3, 2.2), noise(.45, 110, 1800, 462)*exp(.45, 15)*.9, at(modes(.12, [820, 1330], 40, 2)*.2, .02)))

# ------------------------------------------------------------------ healing, chests, team
def pad(N, d, lo, hi, a=.12, r=.5, seed=0): return band(sum(saw(note(n), d, 16, 5, seed+i, .002) for i, n in enumerate(N)), lo, hi)*env(d, a, r)/len(N)**.5
def shimmer(d, N, seed, k=5, n=22): r = np.random.default_rng(seed); return fit(np.zeros(int(SR*d)), *[at(np.sin(2*np.pi*note(N[i % len(N)]+12*r.integers(0, 2))*T(.5))*exp(.5, 7)*r.uniform(.2, .7), d*.75*i/n) for i in range(n)])[:int(SR*d)]
save('heal', fit(pad((57, 64, 69, 73), .95, 180, 3200, .14, .6, 1)*.6, shimmer(.95, (81, 85, 88, 93), 501)*.16, noise(.95, 2500, 9000, 502)*np.sin(np.pi*np.linspace(0, 1, int(SR*.95)))**3*.14, sweep(.95, 70, 92, 3, 2.2)*.6), .8)
save('revive_done', reverb(fit(sweep(2.4, 120, 42, 6, 2.0)*1.1, pad((50, 57, 62, 66, 69), 2.2, 120, 3600, .03, 1.5, 4)*.62, shimmer(2.2, (86, 90, 93, 98), 511, n=26)*.15, noise(.3, 3000, 13000, 512)*exp(.3, 13)*.3), ir(1.4, 3.4), .3)[:int(SR*2.8)], .9, '112k', .5)
save('reboot_done', reverb(fit(drive(sweep(2.4, 160, 34, 7, 2.1)*1.3, 2), at(pad((45, 52, 57, 61, 64), 1.9, 90, 4200, .02, 1.4, 8)*.7, .02), noise(.5, 1500, 12000, 521)*exp(.5, 9)*.5, at(modes(1.6, [880, 1320, 1980, 2640], 3.4, 522)*.18, .02)), ir(1.6, 3), .32)[:int(SR*3.0)], .9, '112k', .6)
save('chest_open', fit(clack(531, 900)*.9, at(sweep(.2, 170, 80, 30, 24), .0), at(band(saw(95, .3, 30, 2, 2), 300, 1900)*env(.3, .05, .1)*np.linspace(.2, 1, int(SR*.3))*.16, .05), at(pad((62, 69, 74, 78), 1.0, 250, 4600, .06, .8, 5)*.42, .22), at(shimmer(1.0, (86, 90, 93), 532)*.13, .24), at(sweep(.5, 120, 60, 12, 8)*.8, .22)), .88)
save('chest_hum', pad((74, 81, 86), 2.3, 500, 5200, .8, 1.1, 9)*.5+shimmer(2.3, (93, 98, 102), 533, n=18)*.22, .7)
save('sting_chest', reverb(fit(drive(sweep(1.2, 130, 45, 9, 4)*1.2, 1.8)*.8, pad((50, 57, 62, 66, 69), 1.2, 110, 3800, .012, .9, 11)*.75, shimmer(1.2, (81, 86, 90), 541)*.12), ir(1.0, 4.5), .25)[:int(SR*1.7)], .85)
save('sting_level', reverb(fit(drive(sweep(1.6, 150, 40, 9, 3)*1.3, 2.2), *[at(pad(N, d, 100, 4200, .01, r, 20+i)*.75, t) for i, (N, d, r, t) in enumerate((((50, 57, 62), .16, .08, 0), ((50, 57, 62), .16, .08, .17), ((53, 60, 65, 69, 72), 1.2, .9, .34)))], at(noise(.7, 4000, 14000, 551)*exp(.7, 6)*.22, .34), at(drive(sweep(1.0, 140, 38, 9, 4), 2)*.8, .34)), ir(1.2, 4), .25)[:int(SR*2.0)], .9, tail=.3)
save('xp', fit(np.sin(2*np.pi*note(76)*T(.16))*exp(.16, 26)*.5, at(np.sin(2*np.pi*note(83)*T(.3))*exp(.3, 15)*.5, .05), sweep(.12, 210, 110, 30, 30)*.6), .55, '64k')
save('card', fit(modes(.7, [1480, 2220, 3330], 6, 561)*.3, drive(sweep(.5, 140, 55, 14, 8), 1.6)*.8, at(pad((57, 64, 69), .7, 200, 3800, .02, .5, 13)*.5, .05)), .85)
save('coins', fit(*[at(modes(.22, [f, f*1.5, f*2.4], 24, 570+i)*g, t) for i, (t, f, g) in enumerate(((0, 2900, .7), (.05, 3400, .7), (.09, 3050, .5), (.15, 3700, .6), (.2, 3300, .35)))], sweep(.16, 180, 90, 30, 24)*.7), .75)

# ------------------------------------------------------------------ announcements
def horn(N, d, seed, hi=1500, a=.05, r=.4): x = band(drive(sum(saw(note(n), d, 13, 4, seed+i, .0015) for i, n in enumerate(N))/len(N)**.5, 1.8), 45, hi); return x*env(d, a, r)
save('storm_alert', reverb(fit(drive(sweep(2.0, 90, 31, 3, 1.3)*1.4, 2)*.9, horn((26, 33, 38, 45), 1.7, 601, 900, .03, 1.1)*.7, *[at(horn((62, 65), .3, 610+i, 2400, .03, .12)*.32, .25+i*.42) for i in range(3)], noise(1.8, 60, 500, 602)*exp(1.8, 1.7)*.4), ir(1.6, 2.8, 100, 3500), .3)[:int(SR*2.4)], .92, '112k', .5)
save('bus_horn', reverb(fit(horn((46, 50, 53, 58), .42, 621, 2600, .02, .08), at(horn((46, 50, 53, 58), 1.15, 625, 2600, .02, .3), .52), at(sweep(.4, 90, 58, 10, 6)*.6, 0), at(sweep(.6, 90, 58, 10, 4)*.6, .52)), ir(1.4, 3.4), .25)[:int(SR*2.2)], .85, tail=.3)
save('count', fit(drive(sweep(.4, 180, 62, 22, 11), 1.8), np.sin(2*np.pi*note(69)*T(.22))*exp(.22, 16)*.45, noise(.012, 2000, 9000, 631)*exp(.012, 300)*.6), .85)
t = T(1.5); save('glider', fit(noise(1.5, 90, 1100, 641)*(1.3*np.exp(-((t-.09)/.05)**2)+.4*np.exp(-t*2.2)*(1-np.exp(-t*20))), sweep(.4, 120, 48, 16, 9)*1.1, at(noise(.3, 1200, 7000, 642)*exp(.3, 20)*.45, .07)), .85)

# ------------------------------------------------------------------ menu: short, dark and dry
save('ui_hover', fit(noise(.012, 1500, 6000, 701)*exp(.012, 320)*.7, sweep(.04, 520, 330, 60, 90)*.6), .55, '64k')
save('ui_click', fit(noise(.014, 1800, 9000, 711)*exp(.014, 260), sweep(.1, 420, 120, 60, 38)*.95, modes(.06, [1700, 2600], 75, 712)*.35), .85, '64k')
save('ui_back', fit(noise(.012, 1200, 6000, 721)*exp(.012, 260)*.8, sweep(.13, 300, 90, 40, 28)), .8, '64k')
t = T(.24); save('ui_open', fit(noise(.24, 500, 5200, 731)*np.sin(np.pi*np.linspace(0, 1, len(t)))**2*.4, sweep(.24, 90, 210, 9, 9)*.9, at(clack(732, 2200)*.28, .11)), .75, '64k')
save('ui_error', fit(*[at(drive(saw(note(38), .11, 10, 2, i)+saw(note(39), .11, 10, 2, i+3), 1.4)*env(.11, .003, .04)*.6, k) for i, k in enumerate((0, .14))]), .7, '64k')
save('ui_buy', reverb(fit(drive(sweep(.8, 150, 48, 14, 6)*1.2, 2), clack(741, 1900)*.6, at(pad((57, 61, 64, 69), .75, 160, 4200, .01, .55, 17)*.6, .05), at(modes(.6, [2640, 3960, 5280], 9, 742)*.2, .05)), ir(.8, 6), .18)[:int(SR*1.1)], .88)
t = T(1.9); rise = noise(.3, 700, 9000, 751)*np.linspace(0, 1, int(SR*.3))**2.2*env(.3, .01, .02); save('ui_play', reverb(fit(clack(750, 1300)*.75, noise(.02, 1500, 9000, 755)*exp(.02, 200)*.7, rise*.5, at(drive(sweep(1.4, 185, 38, 11, 3.6)*1.6, 2.8), .24), at(noise(.35, 260, 6000, 752)*exp(.35, 15)*.8, .24), at(horn((45, 52, 57, 61, 64), 1.1, 753, 2900, .008, .8)*.7, .25), at(horn((50, 57, 62, 66, 69), .95, 756, 3400, .008, .75)*.55, .40), at(noise(1.0, 5500, 15000, 754)*exp(1.0, 5)*.16, .25)), ir(1.2, 4), .24)[:int(SR*1.9)], .92, '112k', .4)
save('ui_tab', fit(noise(.09, 700, 5200, 781)*np.sin(np.pi*np.linspace(0, 1, int(SR*.09)))**2*.45, sweep(.09, 210, 330, 30, 26)*.8, at(clack(782, 2600)*.34, .045)), .75, '64k')
save('ui_pick', fit(noise(.012, 2000, 10000, 783)*exp(.012, 280)*.9, sweep(.12, 520, 190, 55, 34)*.9, at(modes(.14, [1480, 2220], 30, 784)*.3, .012)), .8, '64k')
save('ui_step', fit(noise(.01, 2200, 9000, 785)*exp(.01, 320)*.8, sweep(.06, 640, 300, 70, 58)*.8), .7, '64k')
save('ui_on', fit(noise(.012, 1800, 8000, 786)*exp(.012, 280)*.7, sweep(.08, 330, 420, 40, 36)*.8, at(fit(sweep(.12, 520, 640, 40, 26)*.8, modes(.12, [1760, 2640], 32, 787)*.24), .07)), .78, '64k')
save('ui_off', fit(noise(.012, 1800, 8000, 788)*exp(.012, 280)*.7, sweep(.08, 640, 520, 40, 36)*.7, at(sweep(.13, 420, 250, 30, 26)*.85, .07)), .74, '64k')
save('ui_equip', reverb(fit(noise(.16, 500, 4200, 789)*np.sin(np.pi*np.linspace(0, 1, int(SR*.16)))**2*.5, at(clack(790, 1700)*.8, .11), at(drive(sweep(.3, 230, 80, 22, 12)*1.0, 1.8), .11), at(modes(.4, [1175, 1760, 2349], 11, 791)*.3, .13)), ir(.5, 8), .14)[:int(SR*.65)], .85, '80k', .1)
save('edit_tick', fit(noise(.01, 1800, 8000, 761)*exp(.01, 300)*.8, sweep(.06, 700, 380, 50, 60)*.7), .7, '64k')
save('edit_done', fit(clack(771, 1500)*.7, sweep(.22, 240, 95, 26, 18)*1.0, at(modes(.2, [1320, 1980], 20, 772)*.28, .03)), .8, '64k')

# ------------------------------------------------------------------ the scene after a ranked match (rankshow.js)
save('rank_in', reverb(fit(at(drive(sweep(1.1, 150, 36, 10, 4)*1.5, 2.4), .3), noise(.42, 300, 6500, 901)*np.linspace(0, 1, int(SR*.42))**2.4*.55, at(clack(902, 700)*.5, .3), at(pad((38, 45, 50), 1.1, 80, 1500, .02, .8, 903)*.55, .3)), ir(1.1, 4), .24)[:int(SR*1.7)], .88, '96k', .3)
t = T(2.4); up = np.clip(t/2.2, 0, 1); f = 180*2**(up*2.0); save('rank_fill', reverb(fit(band(np.sin(2*np.pi*np.cumsum(f)/SR)+.45*np.sin(2*np.pi*np.cumsum(f*1.5)/SR)+.3*np.sin(2*np.pi*np.cumsum(f*2.01)/SR), 120, 5200)*(.18+.5*up**1.6)*(.72+.28*np.sin(2*np.pi*np.cumsum(7+11*up)/SR))*env(2.4, .12, .16), noise(2.4, 2500, 12000, 911)*up**3*.3*env(2.4, .1, .1), *[at(modes(.16, [2100+i*95, 3150+i*140], 32, 920+i)*(.05+.014*i), .16+i*.17) for i in range(12)]), ir(.8, 5), .18)[:int(SR*2.6)], .6, '96k', .15)
save('rank_crack', reverb(fit(*[at(noise(.05, 1800, 15000, 930+i)*exp(.05, 90)*g, tt) for i, (tt, g) in enumerate(((0, 1), (.05, .7), (.11, .9), (.15, .6), (.23, 1), (.27, .8), (.33, 1.1)))], at(modes(.5, [1900, 2730, 3900, 5200, 6900], 14, 941)*.6, .02), at(drive(sweep(1.4, 190, 32, 9, 3.4)*1.7, 3), .4), at(noise(.8, 500, 14000, 942)*exp(.8, 7)*.9, .4)), ir(1.3, 3.4), .28)[:int(SR*1.9)], .94, '112k', .4)
save('rank_up', reverb(fit(drive(sweep(2.2, 120, 32, 7, 2.2)*1.3, 2.2), pad((38, 45, 50, 57, 62, 66), 3.0, 90, 4600, .03, 2.2, 951)*.8, *[at(modes(1.4, [440*2**((n-69)/12)*k for k in (1, 2, 3.01)], 3.6, 960+i)*.24, .1+i*.11) for i, n in enumerate((74, 78, 81, 86, 90, 93))], shimmer(2.6, (86, 90, 93, 98), 971)*.16, noise(1.6, 4500, 14000, 972)*exp(1.6, 3.2)*.16), ir(1.9, 2.8), .32)[:int(SR*3.6)], .92, '112k', .8)
save('rank_down', reverb(fit(drive(sweep(1.4, 210, 40, 5, 3.2)*1.1, 1.9), *[at(pad(N, .5, 90, 1700, .02, .35, 980+i)*.6, tt) for i, (N, tt) in enumerate((((57, 60, 64), 0), ((55, 58, 62), .22), ((50, 53, 57), .46)))]), ir(1.0, 4.2), .24)[:int(SR*1.8)], .8, '96k', .4)
