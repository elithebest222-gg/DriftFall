"""Convert CC0 clips and synthesise original gunshots, UI stings and music. usage: build_audio.py <cc0_sounds_dir> <outdir>"""
import sys, subprocess, numpy as np, os, tempfile, concurrent.futures as cf
SR = 44100; src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); rng = np.random.default_rng(11)
PICK = {**{f'step_{k}{i}': f'impact-sounds/footstep_{k}_00{i}' for k in ('grass', 'concrete', 'wood', 'snow') for i in range(4)},
 **{f'casing{i}': f'freesound/casing-{i}' for i in (1, 2, 3)}, 'reload_out': 'opengameart/reload-1', 'reload_in': 'opengameart/reload-2', 'reload_rack': 'opengameart/reload-3', 'reload_shell': 'opengameart/reload-4',
 'hit_wood1': 'impact-sounds/impactWood_heavy_000', 'hit_wood2': 'impact-sounds/impactWood_medium_001', 'hit_stone1': 'impact-sounds/impactMining_000', 'hit_stone2': 'impact-sounds/impactMining_002', 'hit_metal1': 'impact-sounds/impactMetal_medium_000', 'hit_metal2': 'impact-sounds/impactMetal_medium_002', 'hit_glass': 'impact-sounds/impactGlass_heavy_000', 'hit_soft': 'impact-sounds/impactSoft_heavy_000', 'hit_flesh1': 'impact-sounds/impactPunch_medium_000', 'hit_flesh2': 'impact-sounds/impactPunch_medium_002', 'land': 'impact-sounds/impactSoft_heavy_002', 'plank': 'impact-sounds/impactPlank_medium_000', 'plank2': 'impact-sounds/impactPlank_medium_003',
 'break_wood': 'opengameart/wood_chop-1', 'break_wood2': 'opengameart/twig_snap-1', 'swing1': 'opengameart/whoosh-1', 'swing2': 'opengameart/whoosh-2', 'swing3': 'opengameart/whoosh-4', 'explode1': 'sci-fi-sounds/explosionCrunch_000', 'explode2': 'sci-fi-sounds/lowFrequency_explosion_000',
 'chest_open': 'opengameart/unlock-1', 'chest_hum': 'opengameart/magic-2', 'pickup': 'interface-sounds/select_002', 'ammo': 'rpg-audio/handleSmallLeather', 'equip': 'rpg-audio/drawKnife1', 'cloth': 'rpg-audio/cloth1', 'drink': 'opengameart/drink-1', 'bandage': 'rpg-audio/cloth3', 'heal': 'digital-audio/powerUp2',
 'ui_hover': 'interface-sounds/tick_001', 'ui_click': 'interface-sounds/click_002', 'ui_back': 'interface-sounds/back_001', 'ui_open': 'interface-sounds/open_001', 'ui_error': 'interface-sounds/error_004', 'ui_buy': 'interface-sounds/confirmation_002', 'edit_tick': 'interface-sounds/switch_002', 'edit_done': 'interface-sounds/confirmation_001', 'coins': 'rpg-audio/handleCoins',
 'hitmark': 'interface-sounds/tick_002', 'headshot': 'interface-sounds/glass_002', 'elim': 'interface-sounds/confirmation_004', 'shieldbreak': 'impact-sounds/impactGlass_heavy_002', 'shieldhit': 'impact-sounds/impactGlass_light_001', 'bus_horn': 'opengameart/steam_whistle-1', 'glider': 'opengameart/wing_flap-1', 'splash': 'opengameart/splash-1', 'swim': 'opengameart/swim-1', 'dryfire': 'rpg-audio/metalClick',
 'l_wind': 'opengameart/wind-1', 'l_ocean': 'opengameart/ocean_wave-1', 'l_forest': 'opengameart/forest-1', 'bird1': 'opengameart/bird-1', 'bird2': 'opengameart/bird-3', 'gull': 'opengameart/seagull-1', 'l_engine': 'sci-fi-sounds/spaceEngineLow_001', 'l_storm': 'sci-fi-sounds/forceField_002', 'l_fire': 'opengameart/campfire-1'}
def enc(x, name, br='96k'):
    x = np.asarray(x, np.float32); x = x if x.ndim == 2 else x[:, None]; p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', br, f'{out}/{name}.mp3'], input=x.tobytes()); return p.returncode
def dec(p): r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'], capture_output=True); return np.frombuffer(r.stdout, np.float32).copy()
def conv(kv):
    n, f = kv; p = f'{src}/{f}.mp3'
    if not os.path.exists(p): return f'MISSING {f}'
    x = dec(p); th = .012*np.abs(x).max(); nzr = np.nonzero(np.abs(x) > th)[0]; x = x[max(0, nzr[0]-60):nzr[-1]+400]
    if n.startswith('l_'):
        x = x[:SR*9]; k = min(SR, len(x)//4); w = np.linspace(0, 1, k)**.5; b = x[:-k].copy(); b[:k] = b[:k]*w+x[-k:]*w[::-1]; x = b/np.sqrt((b**2).mean()+1e-9)*.1; x = np.clip(x, -.95, .95)
    else: x = x[:int(SR*2.6)]; x = x/np.abs(x).max()*.85; k = min(600, len(x)//4); x[-k:] *= np.linspace(1, 0, k)
    enc(x, n, '64k' if n[:2] in ('l_', 'st') else '80k')
# ---------- synthesis
def lp(x, f): a = 1-np.exp(-2*np.pi*f/SR); from_ = np.empty_like(x); y = 0.; 
def flt(x, lo=None, hi=None):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1/SR); g = np.ones_like(f)
    if lo: g *= 1/(1+(lo/np.maximum(f, 1))**4)
    if hi: g *= 1/(1+(f/hi)**4)
    return np.fft.irfft(X*g, len(x))
def gun(dur, crack, body, thump, tail, bodyhz, cut, seed, sample=None, clicks=()):
    r = np.random.default_rng(seed); n = int(SR*dur); t = np.arange(n)/SR; w = r.standard_normal(n)
    x = crack*flt(w, 2200, 14000)*np.exp(-t*140)+body*flt(w, 180, cut)*np.exp(-t*bodyhz)*1.4; ph = 2*np.pi*np.cumsum(48+130*np.exp(-t*34))/SR; x += thump*np.sin(ph)*np.exp(-t*15)*1.2
    tl = flt(r.standard_normal(n), 120, 1800)*np.exp(-t*4.6)*(1-np.exp(-t*60)); x += tail*tl*.55
    for d, g in ((.043, .22), (.081, .15), (.137, .1)): k = int(d*SR); x[k:] += g*flt(x, 200, 2600)[:-k]
    if sample is not None: s = sample[:n]; x[:len(s)] += .5*s/np.abs(s).max()
    for c, g in clicks: k = int(c*SR); m = int(.012*SR); x[k:k+m] += g*flt(r.standard_normal(m), 1800, 8000)*np.exp(-np.arange(m)/m*5)
    x = np.tanh(x*1.7); x *= np.minimum(1, (n-np.arange(n))/(SR*.08)); return x/np.abs(x).max()*.9
def note(m): return 440*2**((m-69)/12)
def pluck(f, d, br=.5): n = int(SR*d); t = np.arange(n)/SR; return sum(np.sin(2*np.pi*f*k*t+k)*np.exp(-t*(2.5+k*2.2))*br**(k-1) for k in range(1, 7))*np.minimum(1, t*400)
def saw(f, d, cut=2400, det=.006, a=.01, rel=.08):
    n = int(SR*d); t = np.arange(n)/SR; x = 0
    for q in (-det, 0, det): x = x+sum(np.sin(2*np.pi*f*(1+q)*k*t+q*900)/k/(1+(f*k/cut)**2) for k in range(1, 14) if f*k < 9000)
    return x/3*np.minimum(1, t/a)*np.minimum(1, (d-t)/rel)
def brass(f, d): n = int(SR*d); t = np.arange(n)/SR; e = np.minimum(1, t/.05)*np.minimum(1, (d-t)/.12); return sum(np.sin(2*np.pi*f*k*t*(1+.0008*np.sin(33*t)))*e**(1+k*.35)/k**.9 for k in range(1, 9))*.35
def kick(): n = int(SR*.35); t = np.arange(n)/SR; return np.sin(2*np.pi*np.cumsum(44+130*np.exp(-t*38))/SR)*np.exp(-t*9)*1.2+flt(rng.standard_normal(n), 2000)*np.exp(-t*300)*.3
def snare(): n = int(SR*.28); t = np.arange(n)/SR; return flt(rng.standard_normal(n), 900, 9000)*np.exp(-t*17)*.7+np.sin(2*np.pi*190*t)*np.exp(-t*22)*.6
def hat(d=.06): n = int(SR*d); t = np.arange(n)/SR; return flt(rng.standard_normal(n), 7000)*np.exp(-t*70/(d/.06))*.35
def clap(): n = int(SR*.25); t = np.arange(n)/SR; return flt(rng.standard_normal(n), 900, 5000)*(np.exp(-t*20)+sum(np.exp(-np.abs(t-k*.011)*500) for k in range(3)))*.5
class Mix:
    def __init__(s, beats, bpm): s.b = 60/bpm; s.n = int(beats*s.b*SR); s.x = np.zeros((s.n, 2))
    def add(s, beat, y, g=1., pan=0.):
        i = int(beat*s.b*SR); 
        for a in range(0, len(y), s.n): 
            k = (i+a+np.arange(min(s.n, len(y)-a))) % s.n; z = y[a:a+len(k)]*g; s.x[k, 0] += z*(1-max(0, pan)); s.x[k, 1] += z*(1+min(0, pan))
    def verb(s, amt, bus):
        r = np.random.default_rng(5); n = int(SR*1.8); t = np.arange(n)/SR
        for c in (0, 1): ir = flt(r.standard_normal(n), 250, 5200)*np.exp(-t*3.2); X = np.fft.rfft(bus[:, c], s.n)*np.fft.rfft(np.pad(ir, (0, max(0, s.n-n)))[:s.n], s.n); y = np.fft.irfft(X, s.n); s.x[:, c] += amt*y/np.abs(y).max()
    def done(s, name, g=.8, br='112k'): x = np.tanh(s.x/np.abs(s.x).max()*1.6); enc(x/np.abs(x).max()*g, name, br)
def lobby():
    m = Mix(64, 104); ch = [(57, 60, 64, 67), (53, 57, 60, 64), (60, 64, 67, 71), (55, 59, 62, 67)]; mel = [(0, 76, 1), (1.5, 74, .5), (2, 72, 1), (3, 67, 1), (4, 69, 1.5), (6, 72, 1), (7, 74, 1), (8, 76, 1), (9.5, 79, .5), (10, 76, 1), (11, 74, 1), (12, 71, 2), (14.5, 69, .5), (15, 67, 1)]
    for bar in range(16):
        c = ch[bar % 4]; b = bar*4
        for k in c: m.add(b, saw(note(k), 4*m.b, 1100, .005, .25, .4), .07, (k % 3-1)*.5)
        for q, s_ in enumerate((0, .75, 1.5, 2.5, 3)): m.add(b+s_, saw(note(c[0]-24+(12 if q == 3 else 0)), .5*m.b, 700, .002), .32)
        for q in range(8): m.add(b+q*.5, pluck(note(c[(q*3) % 4]+12), .7), .11, .55 if q % 2 else -.55)
    m.verb(.35, m.x.copy())
    for rep in range(1, 4):
        for t, k, d in mel: m.add(rep*16+t, pluck(note(k+(12 if rep == 3 else 0)), .9, .65), .2, .1); m.add(rep*16+t, saw(note(k), d*m.b, 2200, .004), .07, -.1)
    for b in range(64):
        m.add(b, kick(), .62 if b >= 8 else .3); 
        if b % 2: m.add(b, clap() if b < 32 else snare(), .42)
        if b >= 8: m.add(b+.5, hat(.12), .5, .3); m.add(b+.25, hat(), .25, -.3); m.add(b+.75, hat(), .3, -.3)
    m.done('music_lobby', .75)
def battle():
    m = Mix(32, 128); ch = [(50, 57, 62, 65), (46, 53, 58, 62), (53, 60, 65, 69), (48, 55, 60, 64)]
    for bar in range(8):
        c = ch[(bar//1) % 4]; b = bar*4
        for k in c[1:]: m.add(b, brass(note(k+12), 1.4*m.b if bar % 2 else 3.6*m.b), .16, (k % 3-1)*.4)
        for q in range(16): m.add(b+q*.25, saw(note(c[0]-12+(12 if q % 8 == 6 else 0)), .22*m.b, 900+500*(q % 4 == 0), .003, .004, .03), .3)
        for q, k in enumerate((c[3], c[2], c[3]+3, c[3])): m.add(b+q, brass(note(k+12), .9*m.b), .2, .15)
    m.verb(.4, m.x.copy())
    for b in range(32):
        m.add(b, kick(), .8); m.add(b+.75, kick(), .35) if b % 2 else m.add(b+.5, hat(.1), .5)
        if b % 2: m.add(b, snare(), .6)
        for q in range(4): m.add(b+q*.25, hat(), .3 if q % 2 else .18, .3)
    m.done('music_battle', .8)
def victory():
    m = Mix(16, 126); 
    for t, ks, d in ((0, (60, 64, 67), .5), (.5, (60, 64, 67), .25), (.75, (60, 64, 67), .25), (1, (65, 69, 72), 1), (2, (67, 71, 74), 1), (3, (72, 76, 79), 4), (7, (72, 76, 79, 84), 3)):
        for k in ks: m.add(t, brass(note(k), d*m.b), .3); m.add(t, saw(note(k-12), d*m.b, 1600), .16)
        m.add(t, saw(note(ks[0]-24), d*m.b, 500), .4); m.add(t, kick(), .8); m.add(t, snare(), .4)
    for k, n in enumerate((84, 88, 91, 96, 91, 96, 100, 103)): m.add(3+k*.5, pluck(note(n), 1.2, .6), .16, (-1)**k*.5)
    x = m.x.copy(); m.verb(.5, x); m.x[-int(SR*.6):] *= np.linspace(1, 0, int(SR*.6))[:, None]; m.done('music_victory', .85)
def defeat():
    m = Mix(9, 84); 
    for t, ks, d in ((0, (57, 60, 64), 1), (1, (55, 59, 62), 1), (2, (53, 57, 60), 1), (3, (52, 55, 59), 3.5)):
        for k in ks: m.add(t, saw(note(k), d*m.b, 1400, .005, .05, .3), .2); m.add(t, pluck(note(k+12), 1.5), .15)
    m.verb(.5, m.x.copy()); m.x[-int(SR):] *= np.linspace(1, 0, SR)[:, None]; m.done('music_defeat', .7)
def stings():
    m = Mix(3, 120)
    for k, n in enumerate((72, 76, 79, 84)): m.add(k*.16, pluck(note(n), .9, .6), .5)
    m.done('sting_chest', .7, '80k'); m = Mix(2, 120); m.add(0, pluck(note(79), .6), .6); m.add(.25, pluck(note(86), .8), .6); m.done('sting_level', .7, '80k')
    m = Mix(1, 120); m.add(0, brass(note(69), .3), .5); m.done('count', .6, '80k'); m = Mix(2.4, 120); m.add(0, brass(note(57), 1.0)+brass(note(63), 1.0), .5); m.done('storm_alert', .7, '80k')
def guns():
    g = [dec(f'{src}/opengameart/gunshot-{i}.mp3') for i in range(1, 5)]; g = [x[np.argmax(np.abs(x) > .1*np.abs(x).max()):] for x in g]
    for n, a in dict(shot_ar=(.7, 1, .9, .9, .5, 34, 5200, 1, g[0]), shot_burst=(.6, 1.2, .8, .7, .45, 42, 6500, 2, g[1]), shot_smg=(.45, .9, .8, .45, .3, 58, 7500, 3), shot_pump=(1.1, .8, 1.3, 1.3, .9, 17, 3600, 4, g[2], ((.52, .5), (.66, .6))), shot_auto=(.9, .8, 1.2, 1.1, .7, 21, 4200, 5, g[2]), shot_sniper=(1.6, 1.6, 1.1, 1.3, 1.3, 13, 5200, 6, g[3]), shot_pistol=(.5, 1.1, .8, .6, .35, 48, 6200, 7, g[1]), shot_launcher=(.9, .2, .9, 1.6, .6, 12, 900, 8)).items(): enc(gun(*a), n, '80k')
    n = int(SR*.5); t = np.arange(n)/SR; enc(flt(rng.standard_normal(n), 900, 6000)*np.exp(-((t-.12)/.05)**2)*.5, 'whiz', '64k')
if __name__ == '__main__':
    with cf.ProcessPoolExecutor(4) as ex:
        r = [x for x in ex.map(conv, PICK.items(), chunksize=8) if x]; fs = [ex.submit(f) for f in (lobby, battle, victory, defeat, stings, guns)]; [f.result() for f in fs]; print(r)
