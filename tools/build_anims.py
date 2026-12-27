"""Retarget Quaternius UAL1/UAL2 (CC0) clips onto our character skeletons offline and add original emotes.
usage: build_anims.py UAL1.glb UAL2.glb src/models/rigs.js out_dir dances_dir
dances_dir holds the recordings named in DANCES (read by mocap.py), as 85_05.bvh and so on, from github.com/una-dinosauria/cmu-mocap (data/085/85_05.bvh).
Writes anim_m.bin / anim_f.bin: u32 header length, JSON header, then int16 quaternions [clip][frame][bone][xyzw] and f32 pelvis positions."""
import json, os, struct, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import mocap
FPS = 30
def load(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+n]); bn = b[20+n+8:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0)+a.get('byteOffset', 0)
        k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]; t = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5122: '<i2'}[a['componentType']]
        assert not v.get('byteStride') or v['byteStride'] == k*np.dtype(t).itemsize
        return np.frombuffer(bn, t, a['count']*k, o).reshape(a['count'], k).astype(float)
    return j, acc
def qm(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz], -1)
qc = lambda q: q*np.array([-1, -1, -1, 1.])
def qr(q, v): t = 2*np.cross(q[..., :3], v); return v+q[..., 3:]*t+np.cross(q[..., :3], t)
def ax(a, ang): ang = np.asarray(ang, float); s = np.sin(ang/2)[..., None]; return np.concatenate([np.array(a, float)*s, np.cos(ang/2)[..., None]], -1)
nz = lambda q: q/np.linalg.norm(q, axis=-1, keepdims=True)
class Rig:
    def __init__(s, path):
        s.j, s.acc = load(path); N = s.j['nodes']; par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}; jt = s.j['skins'][0]['joints']
        s.names = [N[i]['name'] for i in jt]; ix = {n: k for k, n in enumerate(jt)}; s.node = {N[i]['name']: i for i in jt}
        order = []; 
        def walk(i):
            if i in ix: order.append(i)
            for c in N[i].get('children', []): walk(c)
        [walk(i) for i in range(len(N)) if i not in par]
        s.bones = [N[i]['name'] for i in order]; b = {i: k for k, i in enumerate(order)}
        s.par = [b.get(par.get(i), -1) for i in order]; s.q = np.array([N[i].get('rotation', [0, 0, 0, 1]) for i in order], float); s.t = np.array([N[i].get('translation', [0, 0, 0]) for i in order], float)
        s.wq, s.wp = s.fk(s.q[None], s.t[None]); s.wq = s.wq[0]; s.wp = s.wp[0]
    def fk(s, q, t):
        n = max(len(q), len(t)); W = np.zeros((n, len(s.par), 4)); P = np.zeros((n, len(s.par), 3))
        for k, p in enumerate(s.par):
            if p < 0: W[:, k] = q[:, k]; P[:, k] = t[:, k]
            else: W[:, k] = qm(W[:, p], q[:, k]); P[:, k] = P[:, p]+qr(W[:, p], t[:, k])
        return W, P
    def clip(s, name):
        a = next(a for a in s.j['animations'] if a['name'] == name); T = max(s.acc(x['input'])[-1, 0] for x in a['samplers']); n = max(2, int(round(T*FPS))+1); ts = np.linspace(0, T, n)
        q = np.repeat(s.q[None], n, 0); t = np.repeat(s.t[None], n, 0); inv = {s.node[b]: k for k, b in enumerate(s.bones)}
        for c in a['channels']:
            k = inv.get(c['target']['node']); 
            if k is None: continue
            x = a['samplers'][c['sampler']]; ti = s.acc(x['input'])[:, 0]; v = s.acc(x['output']); i = np.clip(np.searchsorted(ti, ts, 'right')-1, 0, max(0, len(ti)-2)); i2 = np.minimum(i+1, len(ti)-1); f = np.where(ti[i2] > ti[i], (ts-ti[i])/np.maximum(ti[i2]-ti[i], 1e-9), 0)[:, None]; f = np.clip(f, 0, 1)
            A, B = v[i], v[i2]
            if c['target']['path'] == 'rotation': B = np.where((A*B).sum(1, keepdims=True) < 0, -B, B); q[:, k] = nz(A*(1-f)+B*f)
            elif c['target']['path'] == 'translation': t[:, k] = A*(1-f)+B*f
        return T, q, t
class RestRig(Rig):
    """our own skeleton, read from src/models/rigs.js"""
    def __init__(s, path, sex):
        src = open(path).read(); d = json.loads(src[src.index('{'):src.rindex('}')+1])[sex]; s.bones = s.names = [r[0] for r in d]; s.par = [r[1] for r in d]
        s.t = np.array([r[2:5] for r in d], float); s.q = np.array([r[5:9] for r in d], float); s.wq, s.wp = s.fk(s.q[None], s.t[None]); s.wq = s.wq[0]; s.wp = s.wp[0]
CLIPS = {1: dict(Idle_Loop='idle', Walk_Loop='walk', Jog_Fwd_Loop='run', Sprint_Loop='sprint', Crouch_Idle_Loop='crouch', Crouch_Fwd_Loop='crouchwalk', Jump_Start='jump', Jump_Loop='fall', Jump_Land='land', Roll='roll', Death01='death',
                 Hit_Chest='hit', Hit_Head='hithead', Interact='interact', Idle_Talking_Loop='talk', Swim_Fwd_Loop='swim', Swim_Idle_Loop='swimidle', Pistol_Idle_Loop='pistolidle', Pistol_Reload='reload', Sword_Attack='swing2', Sitting_Idle_Loop='sit', Driving_Loop='drive', Spell_Simple_Shoot='spell', Fixing_Kneeling='revive', PickUp_Table='pickup'),
         2: dict(Slide_Start='slidestart', Slide_Loop='slide', Slide_Exit='slideexit', TreeChopping_Loop='chop', Chest_Open='chestopen', Consume='consume', OverhandThrow='throw', ClimbUp_1m='mantle', NinjaJump_Start='djump', NinjaJump_Idle_Loop='dfall', NinjaJump_Land='dland', Yes='yes', LayToIdle='getup', Hit_Knockback='knock')}
# recorded dances: name = (recording, from, to in seconds, options of mocap.dance)
DANCES = dict(handstand=('85_05', 4.85, 7.25, dict(beats=4)), festival=('94_05', 17.05, 25.4, dict(beats=16)), whirl=('55_01', 7.3, 14.95, dict(still=45, beats=16)), stomp=('55_25', 2.5, 5.1, dict(beats=4)), charleston=('93_08', .9, 3.233, dict(beats=8)), backslide=('90_32', 3.667, 5.667, dict(still=14, turn=-60, beats=4)), salsa=('60_12', 1.167, 10.267, dict(beats=28)), breaks=('85_12', 23.4, 33.467, dict(still=40, beats=20)), backflip=('87_04', .3, 1.75, dict(loop=False, still=4)),
    pumpstep=('15_04', 135.0, 138.15, dict(beats=8)), twist=('15_04', 110.9, 113.9, dict(beats=8)), cartoon=('120_05', 4.4, 8.85, dict(still=30, beats=4)), boogie=('141_12', 1.0, 3.3, dict(beats=2)), barnyard=('143_34', .1, 6.2, dict(beats=5)), handy=('143_35', 1.2, 6.35, dict(drift=(4.6, 5.5))), jacks=('13_29', 2.317, 3.417, dict(beats=2)), bear=('55_12', 3.4, 7.95, dict(beats=2)), monkey=('28_15', 7.5, 14.95, {}),
    boxer=('13_17', 6.45, 12.4, dict(still=60)), taichi=('12_04', 41.15, 50.35, dict(still=60)), hero=('54_16', 3.75, 9.8, {}), temple=('94_10', 5.6, 10.6, dict(still=40)), curtain=('113_02', .5, 3.1, dict(loop=False)), hello=('141_16', 0.02, 2.0, dict(loop=False)), cartwheel=('90_02', 2.3, 4.7, dict(loop=False, still=8)), sideflip=('90_08', 1.2, 2.6, dict(loop=False, still=6)),
    penguin=('54_03', 4.3, 8.2, dict(still=40)), icedance=('05_11', .05, 4.1, dict(loop=False, still=20, turn=180)), zombiemarch=('20_08', .02, 1.77, dict(still=20, beats=2)), streetspin=('85_12', 18.4, 22.8, dict(still=30)))
def main():
    U = {1: Rig(sys.argv[1]), 2: Rig(sys.argv[2])}
    for sex in 'mf':
        T = RestRig(sys.argv[3], sex); hdr = dict(fps=FPS, bones=T.bones, clips=[]); Q = []; P = []; ip = T.bones.index('pelvis'); off = 0; size = [0]; still = []
        rootq = T.wq[T.par[ip]]; rootp = T.wp[T.par[ip]]
        def emit(name, W, pel, loop, dur, meta=None):
            """W world rotations, pel world pelvis position -> local tracks"""
            nonlocal off
            n = len(W); L = np.zeros_like(W)
            for k, p in enumerate(T.par): L[:, k] = qm(qc(W[:, p]), W[:, k]) if p >= 0 else W[:, k]
            for f in range(1, n): L[f] = np.where((L[f]*L[f-1]).sum(-1, keepdims=True) < 0, -L[f], L[f])
            L = np.round(np.clip(nz(L), -1, 1)*32767).astype('<i2')
            if name == 'idle': still.append(L[0])
            same = [] if name == 'idle' else [k for k in range(len(T.par)) if min(np.abs(L[:, k].astype(int)-still[0][k]).max(), np.abs(L[:, k].astype(int)+still[0][k]).max()) <= 1]; b = [k for k in range(len(T.par)) if k not in same]         # bones that stay as they are in idle (fingers, mostly) are left out
            Q.append(L[:, b].tobytes()); meta = dict(meta or {}, **(dict(b=b) if same else {})); at = size[0]; size[0] += len(b)*n*4; pp = qr(np.broadcast_to(qc(rootq), (n, 4)), pel-rootp); P.append(pp.astype('<f4'))
            hdr['clips'].append(dict(name=name, dur=round(float(dur), 4), frames=n, off=off, at=at, loop=loop, **meta)); off += n
        store = {}
        for u, names in CLIPS.items():
            R = U[u]; mp = [R.bones.index(b) for b in T.bones]; rp = R.bones.index('pelvis'); sc = T.wp[ip][1]/R.wp[rp][1]
            for src, name in names.items():
                try: dur, q, t = R.clip(src)
                except StopIteration: print('missing', src); continue
                W, X = R.fk(q, t); D = qm(W, qc(R.wq)[None]); Wt = nz(qm(D[:, mp], T.wq[None])); 
                if T.par[ip] >= 0: Wt[:, T.par[ip]] = rootq                                     # no root motion on the root bone
                pel = X[:, rp]*sc; loop = 'Loop' in src; meta = {}
                if name in ('walk', 'run', 'sprint', 'crouchwalk', 'slide', 'roll'): pel[:, [0, 2]] -= pel[:, [0, 2]].mean(0)*(name != 'roll')
                tt = np.repeat(T.t[None], len(q), 0); L = np.zeros_like(Wt)
                for k, p in enumerate(T.par): L[:, k] = qm(qc(Wt[:, p]), Wt[:, k]) if p >= 0 else Wt[:, k]
                tt[:, ip] = qr(np.broadcast_to(qc(rootq), (len(q), 4)), pel-rootp); _, Y = T.fk(L, tt)
                # ground the clip: lowest toe/heel over the clip touches rest height
                fl = [T.bones.index(b) for b in ('ball_l', 'ball_r')]; rest = T.wp[fl[0]][1]
                if name in ('idle', 'walk', 'run', 'sprint', 'crouch', 'crouchwalk', 'talk', 'chop', 'chestopen', 'consume', 'throw', 'interact', 'land', 'slide', 'yes', 'revive', 'pickup'):
                    lo = np.percentile(Y[:, fl, 1].min(1), 10); pel[:, 1] += rest-lo; Y[:, :, 1] += rest-lo
                if name in ('walk', 'run', 'sprint', 'crouchwalk'):
                    v = []                                                                  # natural ground speed = toe speed while planted
                    for b in fl:
                        y = Y[:, b, 1]; z = Y[:, b, 2]; dz = np.gradient(z, dur/(len(z)-1)); st = y < y.min()+.35*(y.max()-y.min()); m = st & (dz < 0); v += list(-dz[m])
                    meta['speed'] = dict(walk=1.02, run=6.1, sprint=8.3, crouchwalk=.9)[name]           # measured from the planted-toe velocity profile
                    con = [round(float(np.argmin(np.where(np.gradient(Y[:, b, 2]) < 0, Y[:, b, 1], 9))/(len(q)-1)), 3) for b in fl]; meta['steps'] = con
                store[name] = (dur, Wt, pel); emit(name, Wt, pel, loop, dur, meta)
        # ------- original moves authored on top of the idle pose (world-space bone offsets, legs solved with IK)
        d0, WI, PI = store['idle']; B = {b: k for k, b in enumerate(T.bones)}; kids = {k: [c for c, p in enumerate(T.par) if p == k] for k in range(len(T.par))}
        def sub(k): return [k]+[x for c in kids[k] for x in sub(c)]
        def emote(name, dur, fn, bob=None, feet=None, ik=True, loop=True, meta=None, base='idle', turn=None):
            """fn(a, t): [(bone, axis, degrees)], bob: pelvis (dx, dy, dz, jump), feet: per foot (x, y, z, pitch) offsets, turn: the whole body about its own axis in degrees, a = 0..2pi, t = 0..1"""
            WI, PI = store[base][1:]
            n = int(dur*FPS)+1; t = np.linspace(0, 1, n); W = np.repeat(WI[:1], n, 0).copy(); pel = np.repeat(PI[:1], n, 0).copy(); base_ = W[0].copy()
            X0 = pos(W[:1], pel[:1])[0]
            for bone, axis, ang in fn(t*2*np.pi, t):
                r = ax(axis, np.radians(np.broadcast_to(ang, t.shape))); 
                for k in sub(B[bone]): W[:, k] = qm(r, W[:, k])
            jump = np.zeros(n)
            if bob is not None:
                dx, dy, dz, jump = [np.broadcast_to(np.asarray(v, float), t.shape) for v in bob(t*2*np.pi, t)]; pel += np.stack([dx, dy+jump, dz], 1)
            for s_ in 'lr' if ik else '':                                                  # keep feet planted (two-bone IK)
                h, k, f = B['thigh_'+s_], B['calf_'+s_], B['foot_'+s_]; X = pos(W, pel); goal = np.repeat(X0[f][None], n, 0).copy(); goal[:, 1] += jump; H = X[:, h]; ft = [np.broadcast_to(np.asarray(v, float), t.shape) for v in feet(t*2*np.pi, t)[s_]] if feet else None
                if ft: goal += np.stack(ft[:3], 1)
                l1 = np.linalg.norm(X0[k]-X0[h]); l2 = np.linalg.norm(X0[f]-X0[k]); d = goal-H; D = np.clip(np.linalg.norm(d, axis=1), .1, (l1+l2)*.9995); u = d/np.linalg.norm(d, axis=1, keepdims=True)
                ca = (l1*l1+D*D-l2*l2)/(2*l1*D); fw = np.array([0, 0, 1.])+np.array([.25 if s_ == 'l' else -.25, 0, 0]); w = fw-u*(u@fw)[:, None]; w /= np.linalg.norm(w, axis=1, keepdims=True)
                K = H+u*(ca*l1)[:, None]+w*(np.sqrt(np.clip(1-ca*ca, 0, 1))*l1)[:, None]
                for bone, a, b in ((h, K-H, X[:, k]-X[:, h]), (k, goal-K, None)):
                    if b is None: X = pos(W, pel); b = X[:, f]-X[:, k]
                    q = between(b, a)
                    for z in sub(bone): W[:, z] = qm(q, W[:, z])
                fr = W[:, f]; 
                pit = ax((1, 0, 0), np.radians(ft[3])) if ft else None
                for z in sub(f): W[:, z] = qm(qm(np.broadcast_to(base_[f], fr.shape) if pit is None else qm(pit, np.broadcast_to(base_[f], fr.shape)), qc(fr)), W[:, z])
            if turn is not None:
                q = ax((0, 1, 0), np.radians(np.broadcast_to(turn(t), t.shape))); m = PI[0]*np.array([1, 0, 1]); pel = m+qr(q, pel-m)
                for k in sub(ip): W[:, k] = qm(q, W[:, k])
            if loop: W[-1] = W[0]; pel[-1] = pel[0]
            emit(name, nz(W), pel, loop, dur, meta)
        def pos(W, pel):
            X = np.zeros((len(W), len(T.par), 3))
            for k, p in enumerate(T.par): X[:, k] = pel if k == ip else (T.wp[k] if p < 0 else X[:, p]+qr(W[:, p], T.t[k]))
            return X
        def between(a, b):
            a = a/np.linalg.norm(a, axis=1, keepdims=True); b = b/np.linalg.norm(b, axis=1, keepdims=True); c = np.cross(a, b); w = 1+(a*b).sum(1, keepdims=True); return nz(np.concatenate([c, w], 1))
        X_, Y_, Z_ = (1, 0, 0), (0, 1, 0), (0, 0, 1); s, c = np.sin, np.cos; sq = lambda v: np.tanh(3*v); step = lambda v, k=6: np.tanh(k*np.sin(v))
        # left arm is +X, right arm is -X, facing +Z.  Idle arms hang down.

        UL, UR, LL, LR, HD, P0, S1, S2, S3 = 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'Head', 'pelvis', 'spine_01', 'spine_02', 'spine_03'; both = lambda ax_, l, r=None: [(UL, ax_, l), (UR, ax_, -l if r is None else r)]
        ss = lambda a_, b_, t: (lambda x: x*x*(3-2*x))(np.clip((t-a_)/(b_-a_), 0, 1)); hill = lambda t, a_, b_, c_, d_: ss(a_, b_, t)*(1-ss(c_, d_, t))
        # ---- gameplay
        quad = lambda a, amp: [(P0, X_, 74+2*s(2*a)), (P0, Z_, 5*amp*s(a)), ('thigh_l', X_, -70+26*amp*s(a)), ('thigh_r', X_, -70-26*amp*s(a)), ('calf_l', X_, 84), ('calf_r', X_, 84), (UL, X_, -70-24*amp*s(a)), (UR, X_, -70+24*amp*s(a)), (LL, X_, -12), (LR, X_, -12), (HD, X_, -50-3*s(a))]
        emote('crawl', 1.1, lambda a, t: quad(a, 1.), lambda a, t: (.02*s(a), -.47+.012*c(2*a), 0, 0), ik=False, meta=dict(speed=.85, steps=[0, .5])); emote('downed', 2.6, lambda a, t: quad(a*0, 0)+[(S2, X_, 4*s(a)), (HD, X_, 16+5*s(a)), (S1, Z_, 3*s(a))], lambda a, t: (0, -.475+.01*s(a), 0, 0), ik=False)
        emote('build', .5, lambda a, t: [(S2, Y_, -16*hill(t, 0, .3, .4, 1)), (UR, X_, -92*hill(t, 0, .28, .5, 1)), (LR, X_, -46*hill(t, 0, .2, .35, .7)+24*hill(t, .3, .45, .55, .9)), (UR, Z_, 14*hill(t, 0, .3, .5, 1)), (HD, X_, 3)], loop=False)
        emote('trace', 1.2, lambda a, t: [(UR, X_, -76+10*s(a)), (UR, Z_, 10*c(a)), (LR, X_, -14), (UL, X_, -30), (LL, X_, -62), (LL, Y_, -30)])
        emote('cardpick', .8, lambda a, t: [(S1, X_, 38*hill(t, 0, .35, .5, 1)), (UR, X_, -62*hill(t, 0, .35, .5, 1)), (HD, X_, 12*hill(t, 0, .3, .5, 1))], lambda a, t: (0, -.26*hill(t, 0, .4, .5, 1), 0, 0), loop=False)
        emote('reboot', 1.0, lambda a, t: [(S1, X_, 10), (UL, X_, -74+4*s(2*a)), (UR, X_, -74-4*s(2*a)), (LL, X_, -16-9*s(3*a)), (LR, X_, -16+9*s(3*a)), (HD, X_, 10)], lambda a, t: (0, -.05, 0, 0))
        # cruise control: 16 beats at 100 bpm in four parts. at the wheel, changing gears, a wave through both arms, a spin and a point
        X1 = {k: pos(WI[:1], PI[:1])[0][B['foot_'+k]][[0, 2]] for k in 'lr'}
        def cruise():
            D = 9.6; bt = lambda t: t*16; part = lambda t, a_, b_, r_=.45: hill(bt(t), a_-r_, a_+r_*.4, b_-r_, b_+r_*.4)+hill(bt(t)-16, a_-r_, a_+r_*.4, b_-r_, b_+r_*.4)
            def key(t, *K):
                """eased from key to key: (beat, value)"""
                b = bt(t); y = np.full(len(b), float(K[0][1]))
                for (b0, v0), (b1, v1) in zip(K, K[1:]): y += (v1-v0)*ss(b0, b1, b)
                return y
            hop = lambda t, *L: sum(hill(bt(t), a_, (a_+b_)/2, (a_+b_)/2, b_) for a_, b_ in L); beat = lambda t, sh=0.: c(2*np.pi*(bt(t)-sh))
            def body(a, t):
                A, G, V, Z = part(t, 0, 4), part(t, 4, 8), part(t, 8, 12), part(t, 12, 16); b = bt(t); st = A*key(t, (0, 0), (.6, 1), (1.4, 1), (2.6, -1), (3.4, -1), (4, 0)); gear = G*key(t, (4, 0), (4.6, 0), (4.9, 1), (5.6, 1), (5.9, -1), (6.6, -1), (6.9, 1), (7.6, 1), (8, 0))
                w1 = V*(np.exp(-((b-8.5)/.55)**2)+np.exp(-((b-11.6)/.55)**2)); w = lambda d: V*(np.exp(-((b-8.6-d)/.42)**2)+np.exp(-((b-11.9+d)/.42)**2)); tuck = hill(b, 12.35, 12.7, 13.5, 13.85); aim = hill(b, 13.75, 14.05, 15.35, 15.95); wind = hill(b, 11.9, 12.3, 12.35, 12.8)
                return [(P0, Y_, 10*st+20*G-14*aim), (P0, Z_, -5*st-6*G*s(np.pi*b)), (S1, X_, 5*A-13*G+3*V+9*aim-2.5*beat(t)*(A+Z)), (S1, Z_, -7*st+6*G*s(np.pi*b)+7*(w(0)-w(2.4))), (S2, Y_, 12*st-8*G+9*gear-26*wind+20*aim), (S3, X_, 5*V*beat(t, .5)),
                        ('clavicle_l', Z_, 13*w(.5)), ('clavicle_r', Z_, -13*w(1.9)),
                        (UL, Z_, 6*A+10*G+V*(76-10*w(0)+26*w(.55))+16*aim), (UR, Z_, -(6*A+6*G+V*(76-10*w(2.4)+26*w(1.85))+4*aim)),
                        (UL, X_, -(40+15*st)*A-60*G-40*tuck+18*aim), (UR, X_, -(40-15*st)*A-(4+17*gear)*G-40*tuck-86*aim),
                        (LL, Z_, V*(-6+44*w(.25)-26*w(.8))), (LR, Z_, -V*(-6+44*w(2.15)-26*w(1.6))),
                        (LL, X_, -(34-6*st)*A-(12+6*beat(t))*G-66*tuck-50*aim), (LR, X_, -(34+6*st)*A-(44-14*gear)*G-66*tuck+13*aim), (LL, Y_, -20*A-14*G-52*tuck-8*aim), (LR, Y_, 20*A+4*G+52*tuck),
                        ('hand_l', Z_, V*(30*w(-.1)-24*w(.6))-24*st), ('hand_r', Z_, -V*(30*w(2.5)-24*w(1.8))-24*st), ('hand_l', X_, 34*G),
                        (HD, X_, (4+5*beat(t, .06))*(A+G)-8*aim*beat(t, .5)-6*V), (HD, Y_, 14*st-26*G*key(t, (4, 0), (5.7, 0), (6, 1), (7.4, 1), (7.8, 0))+26*V*key(t, (8, 1), (8.4, 1), (10, -1), (10.5, -1), (11.9, 1), (12, 1))-12*aim), (HD, Z_, 6*st)]
            def hips(a, t):
                b = bt(t); low = hill(b, 13.7, 14, 15.3, 15.9)
                return .035*part(t, 4, 8)*s(np.pi*b)+key(t, (0, 0), (.6, .17), (1.6, .17), (2.6, -.03), (3.6, 0), (4.4, -.05), (7.6, -.05), (8.4, .05), (10.2, -.05), (11.9, .03), (12.4, 0), (16, 0)), -.055+.03*-beat(t, .02)-.075*low-.05*hill(b, 11.9, 12.3, 12.4, 12.7)+.05*hill(b, 12.5, 12.9, 13.3, 13.7), -.05*part(t, 4, 8)+.05*low, 0
            def feet(a, t):
                b = bt(t); up = hill(b, 12.45, 12.75, 13.45, 13.75); tap = part(t, 4, 8, .3)*np.clip(beat(t, .5), 0, 1); wide = hill(b, 13.6, 13.95, 15.4, 15.95); hl, hr = hop(t, (0, .6), (3, 3.6), (13.6, 14), (15.4, 15.95)), hop(t, (1, 1.6), (2, 2.6), (13.6, 14), (15.4, 15.95))
                return dict(l=(key(t, (0, 0), (.6, .22), (3, .22), (3.6, 0), (16, 0))+.10*wide, .06*hl+.065*up, .10*part(t, 4, 8)+.05*wide, 26*up-20*tap), r=(key(t, (0, 0), (1, 0), (1.6, .14), (2, .14), (2.6, -.06), (3.6, 0), (16, 0))-.10*wide, .06*hr+.065*up, -.04*part(t, 4, 8)-.05*wide, 26*up))
            near = lambda t: hill(bt(t), 12.3, 12.7, 13.45, 13.75)
            def close(a, t):
                F = feet(a, t); u = near(t); return {k: (v[0]-u*X1[k][0]*.45, v[1], v[2]-u*(X1[k][1]-(X1['l'][1]+X1['r'][1])/2)*.75, v[3]) for k, v in F.items()}                              # on the toes, one foot next to the other
            emote('cruise', D, body, hips, close, turn=lambda t: 360*ss(12.4, 13.75, bt(t)))
        cruise()
        for name, (rec, a, b, o) in DANCES.items():
            W, pel, dur = mocap.dance(T, WI[0], f'{sys.argv[5]}/{rec}.bvh', a, b, dict(qm=qm, qc=qc, qr=qr, nz=nz, ax=ax, between=between), **o); emit(name, W, pel, o.get('loop', True), dur)
        p = np.concatenate(P); qb = b''.join(Q); hdr['size'] = len(qb)//2; js = json.dumps(hdr, separators=(',', ':')).encode(); js += b' '*((4-len(js) % 4) % 4); hd = struct.pack('<I', len(js))
        open(f'{sys.argv[4]}/anim_{sex}.bin', 'wb').write(hd+js+qb+b'\0'*((4-len(qb) % 4) % 4)+p.tobytes()); print(sex, p.shape, [(c['name'], c['dur'], c.get('speed')) for c in hdr['clips']])
main()
