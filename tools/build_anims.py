"""Retarget Quaternius UAL1/UAL2 (CC0) clips onto our character skeletons offline and add original emotes.
usage: build_anims.py UAL1.glb UAL2.glb char_male.glb char_female.glb out_dir
Writes anim_m.bin / anim_f.bin: u32 header length, JSON header, then int16 quaternions [clip][frame][bone][xyzw] and f32 pelvis positions."""
import json, struct, sys, numpy as np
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
CLIPS = {1: dict(Idle_Loop='idle', Walk_Loop='walk', Jog_Fwd_Loop='run', Sprint_Loop='sprint', Crouch_Idle_Loop='crouch', Crouch_Fwd_Loop='crouchwalk', Jump_Start='jump', Jump_Loop='fall', Jump_Land='land', Roll='roll', Dance_Loop='groove', Death01='death',
                 Hit_Chest='hit', Hit_Head='hithead', Interact='interact', Idle_Talking_Loop='talk', Swim_Fwd_Loop='swim', Swim_Idle_Loop='swimidle', Pistol_Idle_Loop='pistolidle', Pistol_Reload='reload', Sword_Attack='swing2', Sitting_Idle_Loop='sit', Driving_Loop='drive', Spell_Simple_Shoot='spell'),
         2: dict(Slide_Start='slidestart', Slide_Loop='slide', Slide_Exit='slideexit', TreeChopping_Loop='chop', Chest_Open='chestopen', Consume='consume', OverhandThrow='throw', NinjaJump_Start='djump', NinjaJump_Idle_Loop='dfall', NinjaJump_Land='dland', Idle_FoldArms_Loop='foldarms', Yes='yes', LayToIdle='getup', Hit_Knockback='knock')}
def main():
    U = {1: Rig(sys.argv[1]), 2: Rig(sys.argv[2])}
    for sex, path in (('m', sys.argv[3]), ('f', sys.argv[4])):
        T = Rig(path); hdr = dict(fps=FPS, bones=T.bones, clips=[]); Q = []; P = []; ip = T.bones.index('pelvis'); off = 0
        rootq = T.wq[T.par[ip]]; rootp = T.wp[T.par[ip]]
        def emit(name, W, pel, loop, dur, meta=None):
            """W world rotations, pel world pelvis position -> local tracks"""
            nonlocal off
            n = len(W); L = np.zeros_like(W)
            for k, p in enumerate(T.par): L[:, k] = qm(qc(W[:, p]), W[:, k]) if p >= 0 else W[:, k]
            for f in range(1, n): L[f] = np.where((L[f]*L[f-1]).sum(-1, keepdims=True) < 0, -L[f], L[f])
            Q.append(np.round(np.clip(nz(L), -1, 1)*32767).astype('<i2')); pp = qr(np.broadcast_to(qc(rootq), (n, 4)), pel-rootp); P.append(pp.astype('<f4'))
            hdr['clips'].append(dict(name=name, dur=round(float(dur), 4), frames=n, off=off, loop=loop, **(meta or {}))); off += n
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
                if name in ('idle', 'walk', 'run', 'sprint', 'crouch', 'crouchwalk', 'groove', 'talk', 'foldarms', 'chop', 'chestopen', 'consume', 'throw', 'interact', 'land', 'slide', 'yes'):
                    lo = np.percentile(Y[:, fl, 1].min(1), 10); pel[:, 1] += rest-lo; Y[:, :, 1] += rest-lo
                if name in ('walk', 'run', 'sprint', 'crouchwalk'):
                    v = []                                                                  # natural ground speed = toe speed while planted
                    for b in fl:
                        y = Y[:, b, 1]; z = Y[:, b, 2]; dz = np.gradient(z, dur/(len(z)-1)); st = y < y.min()+.35*(y.max()-y.min()); m = st & (dz < 0); v += list(-dz[m])
                    meta['speed'] = dict(walk=1.02, run=6.1, sprint=8.3, crouchwalk=.9)[name]           # measured from the planted-toe velocity profile
                    con = [round(float(np.argmin(np.where(np.gradient(Y[:, b, 2]) < 0, Y[:, b, 1], 9))/(len(q)-1)), 3) for b in fl]; meta['steps'] = con
                store[name] = (dur, Wt, pel); emit(name, Wt, pel, loop, dur, meta)
        # ------- original emotes authored on top of the idle pose (world-space bone offsets, legs solved with IK)
        d0, WI, PI = store['idle']; B = {b: k for k, b in enumerate(T.bones)}; kids = {k: [c for c, p in enumerate(T.par) if p == k] for k in range(len(T.par))}
        def sub(k): return [k]+[x for c in kids[k] for x in sub(c)]
        def emote(name, dur, fn, bob=None):
            n = int(dur*FPS)+1; t = np.linspace(0, 1, n); W = np.repeat(WI[:1], n, 0).copy(); pel = np.repeat(PI[:1], n, 0).copy(); base = W[0].copy()
            X0 = pos(W[:1], pel[:1])[0]
            for bone, axis, ang in fn(t*2*np.pi, t):
                r = ax(axis, np.radians(np.broadcast_to(ang, t.shape))); 
                for k in sub(B[bone]): W[:, k] = qm(r, W[:, k])
            jump = np.zeros(n)
            if bob is not None:
                dx, dy, dz, jump = [np.broadcast_to(np.asarray(v, float), t.shape) for v in bob(t*2*np.pi, t)]; pel += np.stack([dx, dy+jump, dz], 1)
            for s_ in 'lr':                                                                # keep feet planted (two-bone IK)
                h, k, f = B['thigh_'+s_], B['calf_'+s_], B['foot_'+s_]; X = pos(W, pel); goal = np.repeat(X0[f][None], n, 0).copy(); goal[:, 1] += jump; H = X[:, h]
                l1 = np.linalg.norm(X0[k]-X0[h]); l2 = np.linalg.norm(X0[f]-X0[k]); d = goal-H; D = np.clip(np.linalg.norm(d, axis=1), .1, (l1+l2)*.9995); u = d/np.linalg.norm(d, axis=1, keepdims=True)
                ca = (l1*l1+D*D-l2*l2)/(2*l1*D); fw = np.array([0, 0, 1.])+np.array([.25 if s_ == 'l' else -.25, 0, 0]); w = fw-u*(u@fw)[:, None]; w /= np.linalg.norm(w, axis=1, keepdims=True)
                K = H+u*(ca*l1)[:, None]+w*(np.sqrt(np.clip(1-ca*ca, 0, 1))*l1)[:, None]
                for bone, a, b in ((h, K-H, X[:, k]-X[:, h]), (k, goal-K, None)):
                    if b is None: X = pos(W, pel); b = X[:, f]-X[:, k]
                    q = between(b, a)
                    for z in sub(bone): W[:, z] = qm(q, W[:, z])
                fr = W[:, f]; 
                for z in sub(f): W[:, z] = qm(qm(np.broadcast_to(base[f], fr.shape), qc(fr)), W[:, z])
            W[-1] = W[0]; pel[-1] = pel[0]; emit(name, nz(W), pel, True, dur)
        def pos(W, pel):
            X = np.zeros((len(W), len(T.par), 3))
            for k, p in enumerate(T.par): X[:, k] = pel if k == ip else (T.wp[k] if p < 0 else X[:, p]+qr(W[:, p], T.t[k]))
            return X
        def between(a, b):
            a = a/np.linalg.norm(a, axis=1, keepdims=True); b = b/np.linalg.norm(b, axis=1, keepdims=True); c = np.cross(a, b); w = 1+(a*b).sum(1, keepdims=True); return nz(np.concatenate([c, w], 1))
        X_, Y_, Z_ = (1, 0, 0), (0, 1, 0), (0, 0, 1); s, c = np.sin, np.cos; sq = lambda v: np.tanh(3*v); step = lambda v, k=6: np.tanh(k*np.sin(v))
        # left arm is +X, right arm is -X, facing +Z.  Idle arms hang down.
        emote('wave', 1.6, lambda a, t: [('spine_02', Y_, 6*s(a)), ('spine_02', Z_, 4*s(a)), ('upperarm_r', Z_, -118+6*s(a)), ('lowerarm_r', Z_, 24*s(2*a)-22), ('Head', Z_, -5*s(a)), ('upperarm_l', Z_, 8)], lambda a, t: (.03*s(a), -.015+.01*c(2*a), 0, 0))
        emote('hype', 1.0, lambda a, t: [('spine_01', X_, 8*c(a)), ('upperarm_r', Z_, -140+18*c(a)), ('upperarm_l', Z_, 140-18*c(a)), ('lowerarm_r', Z_, 35-25*c(a)), ('lowerarm_l', Z_, -35+25*c(a)), ('Head', X_, -10+8*c(a))], lambda a, t: (0, -.07*(c(a)+1)/2, 0, .28*np.clip(-c(a), 0, 1)**.8))
        emote('robot', 2.4, lambda a, t: [('spine_02', Y_, 28*step(a)), ('Head', Y_, -36*step(a+.7)), ('upperarm_r', X_, -45-45*step(a)), ('lowerarm_r', X_, -48+42*step(2*a)), ('upperarm_l', X_, -45+45*step(a)), ('lowerarm_l', X_, -48-42*step(2*a)), ('upperarm_l', Z_, 14), ('upperarm_r', Z_, -14)], lambda a, t: (.05*step(a), -.04-.02*np.abs(step(2*a)), 0, 0))
        emote('disco', 1.2, lambda a, t: [('pelvis', Y_, 14*s(a)), ('spine_01', Z_, -10*s(a)), ('spine_02', Y_, -16*s(a)), ('upperarm_r', X_, -70-65*s(a)), ('upperarm_r', Z_, -30-22*s(a)), ('upperarm_l', X_, -18+14*s(a)), ('lowerarm_l', X_, -70), ('lowerarm_l', Y_, -40), ('Head', Y_, 18*s(a)), ('Head', X_, -8*s(a))], lambda a, t: (.07*s(a), -.045+.03*c(2*a), 0, 0))
        emote('pump', .9, lambda a, t: [('spine_01', X_, 14+8*s(a)), ('upperarm_r', X_, -80-22*s(a)), ('upperarm_l', X_, -80-22*s(a+np.pi)), ('lowerarm_r', X_, -70+30*s(a)), ('lowerarm_l', X_, -70+30*s(a+np.pi)), ('upperarm_l', Z_, 18), ('upperarm_r', Z_, -18), ('spine_03', Y_, 12*s(a)), ('Head', X_, -12)], lambda a, t: (.03*s(a), -.09+.035*c(2*a), 0, 0))
        q = np.concatenate(Q); p = np.concatenate(P); js = json.dumps(hdr).encode(); js += b' '*((4-len(js) % 4) % 4); qb = q.tobytes(); hd = struct.pack('<I', len(js))
        open(f'{sys.argv[5]}/anim_{sex}.bin', 'wb').write(hd+js+qb+b'\0'*((4-len(qb) % 4) % 4)+p.tobytes()); print(sex, q.shape, [(c['name'], c['dur'], c.get('speed')) for c in hdr['clips']])
main()
