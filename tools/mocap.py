"""Puts recorded dances on our characters: motion capture from the Carnegie Mellon University library (mocap.cs.cmu.edu, free to use, see CREDITS.md),
read from the BVH files of github.com/una-dinosauria/cmu-mocap. Used by build_anims.py."""
import os, numpy as np
FPS = 30
MAP = dict(pelvis='Hips', spine_01='LowerBack', spine_02='Spine', spine_03='Spine1', neck_01='Neck', Head='Head', **{f'{a}_{s}': S+b for s, S in (('l', 'Left'), ('r', 'Right')) for a, b in dict(clavicle='Shoulder', upperarm='Arm', lowerarm='ForeArm', hand='Hand', thigh='UpLeg', calf='Leg', foot='Foot', ball='ToeBase').items()})
NEXT = {f'{a}_{s}': f'{b}_{s}' for s in 'lr' for a, b in (('upperarm', 'lowerarm'), ('lowerarm', 'hand'), ('thigh', 'calf'), ('calf', 'foot'))}

def load(path):
    L = open(path).read().split('\n'); names, par, off, ch, st, i = [], [], [], [], [], 0
    while not L[i].startswith('MOTION'):
        w = L[i].split(); i += 1
        if not w: continue
        if w[0] in ('ROOT', 'JOINT', 'End'): names.append(w[1] if w[0] != 'End' else names[st[-1]]+'_end'); par.append(st[-1] if st else -1); off.append([0, 0, 0]); ch.append([]); cur = len(names)-1
        elif w[0] == '{': st.append(cur)
        elif w[0] == '}': st.pop(); cur = st[-1] if st else -1
        elif w[0] == 'OFFSET': off[cur] = [float(v) for v in w[1:4]]
        elif w[0] == 'CHANNELS': ch[cur] = w[2:]
    n = int(L[i+1].split()[1]); return names, par, np.array(off, float), ch, np.array([[float(v) for v in l.split()] for l in L[i+3:i+3+n]])
def fk(B, F):
    """world rotations and positions of the recorded joints in the frames F (120 per second)"""
    names, par, off, ch, D = B; D = D[F]; n = len(D); R = np.zeros((n, len(names), 3, 3)); P = np.zeros((n, len(names), 3)); k = 0
    for j, c in enumerate(ch):
        M = np.repeat(np.eye(3)[None], n, 0); t = np.repeat(off[j][None], n, 0)
        for q in c:
            v = D[:, k]; k += 1; x = 'XYZ'.index(q[0])
            if 'pos' in q: t[:, x] = v; continue
            a = np.radians(v); m = np.zeros((n, 3, 3)); y, z = (x+1) % 3, (x+2) % 3; m[:, x, x] = 1; m[:, y, y] = m[:, z, z] = np.cos(a); m[:, y, z] = -np.sin(a); m[:, z, y] = np.sin(a); M = M@m
        p = par[j]; R[:, j] = M if p < 0 else R[:, p]@M; P[:, j] = t if p < 0 else P[:, p]+np.einsum('nab,nb->na', R[:, p], t)
    return R, P
def quat(R):
    """rotation matrices -> quaternions, without a branch that could go wrong near half a turn"""
    m = R; K = np.empty(m.shape[:-2]+(4, 4)); t = [m[..., i, i] for i in range(3)]
    K[..., 0, 0] = t[0]-t[1]-t[2]; K[..., 1, 1] = t[1]-t[0]-t[2]; K[..., 2, 2] = t[2]-t[0]-t[1]; K[..., 3, 3] = t[0]+t[1]+t[2]
    for i, j, v in ((0, 1, m[..., 0, 1]+m[..., 1, 0]), (0, 2, m[..., 0, 2]+m[..., 2, 0]), (1, 2, m[..., 1, 2]+m[..., 2, 1]), (0, 3, m[..., 2, 1]-m[..., 1, 2]), (1, 3, m[..., 0, 2]-m[..., 2, 0]), (2, 3, m[..., 1, 0]-m[..., 0, 1])): K[..., i, j] = K[..., j, i] = v
    w, v = np.linalg.eigh(K); return v[..., :, -1]
def smooth(y, s):
    """gaussian, s in frames"""
    r = int(3*s)+1; g = np.exp(-(np.arange(-r, r+1)/s)**2/2); g /= g.sum(); y = np.asarray(y, float); e = np.concatenate([np.repeat(y[:1], r, 0), y, np.repeat(y[-1:], r, 0)]); return np.apply_along_axis(lambda v: np.convolve(v, g, 'valid'), 0, e)

def clean(Q, bones, qm, qc):
    """takes the mistakes of the recording out. Q: turns of the bones against their first frame, 120 a second. The cameras sometimes lost a leg: a foot that points backwards or a knee
    that bends the wrong way is replaced by the movement between the last and the next good moment, single wild frames are dropped, the rest is smoothed a little"""
    up = dict(spine_01='pelvis', spine_02='spine_01', spine_03='spine_02', neck_01='spine_03', Head='neck_01', **{f'{a}_{s}': b if b in bones else f'{b}_{s}' for s in 'lr' for a, b in dict(clavicle='spine_03', upperarm='clavicle', lowerarm='upperarm', hand='lowerarm', thigh='pelvis', calf='thigh', foot='calf', ball='foot').items()})
    I = {b: i for i, b in enumerate(bones)}; L = {b: qm(qc(Q[:, I[up[b]]]), Q[:, I[b]]) if b in up else Q[:, I[b]].copy() for b in bones}; n = len(Q); bad = {b: np.zeros(n, bool) for b in bones}
    ang = lambda q: 2*np.degrees(np.arccos(np.clip(np.abs(q[..., 3]), 0, 1))); bend = lambda q: 2*np.degrees(np.arctan2(q[:, 0]*np.where(q[:, 3] < 0, -1, 1), np.abs(q[:, 3])))
    for s in 'lr':
        k = bend(L['calf_'+s]) < -14; bad['thigh_'+s] |= k; bad['calf_'+s] |= k; bad['foot_'+s] |= k | (ang(L['foot_'+s]) > 68); bad['ball_'+s] |= bad['foot_'+s] | (ang(L['ball_'+s]) > 42)
    out = {}
    for b in bones:
        q, w = L[b], bad[b]; w = np.convolve(w, np.ones(9), 'same') > 0; ok = np.where(~w)[0]
        if len(ok) and len(ok) < n:
            a = ok[np.clip(np.searchsorted(ok, np.arange(n), 'right')-1, 0, None)]; c = ok[np.clip(np.searchsorted(ok, np.arange(n)), None, len(ok)-1)]; t = np.where(c > a, (np.arange(n)-a)/np.maximum(1, c-a), 0)[:, None]; t = t*t*(3-2*t)
            x, y = q[a], q[c]; y = np.where((x*y).sum(-1, keepdims=True) < 0, -y, y); q = x*(1-t)+y*t; q /= np.linalg.norm(q, axis=-1, keepdims=True)
        W = q[np.clip(np.arange(n)[:, None]+np.arange(-6, 7), 0, n-1)]; q = W[np.arange(n), np.abs(np.einsum('nik,njk->nij', W, W)).sum(-1).argmax(-1)]           # the most typical turn of 13 neighbours
        for i in range(1, n):
            if (q[i]*q[i-1]).sum() < 0: q[i] = -q[i]
        q = smooth(q, 3); q /= np.linalg.norm(q, axis=-1, keepdims=True); out[b] = qm(out[up[b]], q) if b in up else q
    return np.stack([out[b] for b in bones], 1), {b: v for b, v in bad.items() if v.any()}
def dance(T, idle, path, a, b, m, loop=True, fade=.4, still=0, speed=1., turn=0., look=None, beats=0, drift=None):
    """T: our skeleton. idle: world rotations it stands with, for the fingers. a, b: seconds of the recording. still: takes out the way it travels, over so many frames. look: seconds in which the dancer faces the viewer.
    drift: seconds in which a dancer who ends up facing another way is turned back, otherwise little by little over the whole loop.
    beats: steps in one loop, the body is lowest on the beat, so that music of the same speed fits. m: the maths of build_anims
    returns world rotations [frame][bone], pelvis positions, length in seconds"""
    qm, qc, nz, ax, between, fkT = m['qm'], m['qc'], m['nz'], m['ax'], m['between'], T.fk; S = load(path); ix = {n: i for i, n in enumerate(S[0])}; top = len(S[4])-1; pre = fade if loop else 0
    n = int(round((b-a)/speed*FPS))+1; f = (a+np.arange(-int(pre*FPS), n)/FPS*speed)*120; f0 = np.clip(np.floor(f).astype(int), 1, top); f1 = np.minimum(f0+1, top); u = (f-np.floor(f))[:, None]
    R0, P0 = fk(S, np.array([0])); R0, P0 = R0[0], P0[0]; g0, g1 = max(1, f0[0]-60), min(top, f0[-1]+60); Ra, Pa = fk(S, np.arange(g0, g1+1)); bones = [k for k in T.bones if k in MAP]; J = [ix[MAP[k]] for k in bones]; f0, f1 = f0-g0, np.minimum(f1, g1)-g0; X = Pa[f0, 0]*(1-u)+Pa[f1, 0]*u
    Q = quat(np.einsum('njab,jcb->njac', Ra[:, J], R0[J]))
    Q, lost = clean(Q, bones, qm, qc); A, C = Q[f0], Q[f1]; Q = nz(A*(1-u[:, None])+np.where((A*C).sum(-1, keepdims=True) < 0, -C, C)*u[:, None]); Ra = Ra[f0]
    if lost: print('  ', os.path.basename(path), 'repaired frames', {b: int(v.sum()) for b, v in lost.items()})
    lost = {b: smooth(v[f0]*1., 1.5) for b, v in lost.items()}
    # the way the hips face: forward at the start (or over the seconds in look), and the same at both ends of a loop
    fw = Ra[:, 0]@R0[0].T@np.array([0, 0, 1.]); h = np.unwrap(np.arctan2(fw[:, 0], fw[:, 2])); z = int(pre*FPS); w = slice(z, None) if look is None else slice(z+int((look[0]-a)/speed*FPS), z+int((look[1]-a)/speed*FPS)+1)
    lin = np.arange(-z, n)/(n-1); off = h[-1]-h[z] if loop else 0; off -= 2*np.pi*np.round(off/(2*np.pi)); back = lin if drift is None else np.clip((a+np.arange(-z, n)/FPS*speed-drift[0])/(drift[1]-drift[0]), 0, 1); h = h-off*back; hq = ax((0, 1, 0), np.radians(turn)-np.median(h[w])-off*back); Q = qm(hq[:, None], Q)
    B = {k: i for i, k in enumerate(T.bones)}; d = lambda p, i, j: (p[j]-p[i])/np.linalg.norm(p[j]-p[i]); W = np.zeros((len(Q), len(T.bones), 4)); IL = {k: qm(qc(idle[T.par[k]]), idle[k]) for k in range(len(T.bones)) if T.par[k] >= 0}
    for k, name in enumerate(T.bones):
        if name in MAP:
            rest = T.wq[k]
            if name in NEXT: c = NEXT[name]; rest = qm(between(d(T.wp, k, B[c])[None], d(P0, ix[MAP[name]], ix[MAP[c]])[None])[0], rest)          # our limbs stretched out like the dancer's in the first frame
            if name.startswith('hand'): al = 'lowerarm'+name[4:]; rest = qm(between(d(T.wp, B[al], k)[None], d(P0, ix[MAP[al]], ix[MAP[name]])[None])[0], rest)
            W[:, k] = qm(Q[:, bones.index(name)], np.broadcast_to(rest, (len(Q), 4)))
        else: W[:, k] = T.wq[k] if T.par[k] < 0 or name == 'root' else qm(W[:, T.par[k]], np.broadcast_to(IL[k], (len(Q), 4)))
    leg = lambda p, q: sum(np.linalg.norm(p[q[i]]-p[q[i+1]]) for i in (0, 1)); sc = leg(T.wp, [B['thigh_l'], B['calf_l'], B['foot_l']])/leg(P0, [ix['LeftUpLeg'], ix['LeftLeg'], ix['LeftFoot']]); X = X*sc; c, s = np.cos(2*np.arctan2(hq[:, 1], hq[:, 3])), np.sin(2*np.arctan2(hq[:, 1], hq[:, 3]))
    ip = B['pelvis']; X[:, [0, 2]] -= X[z:, [0, 2]].mean(0)
    if still: X[:, [0, 2]] -= smooth(X[:, [0, 2]], still)
    elif loop: X[:, [0, 2]] -= (X[-1, [0, 2]]-X[z, [0, 2]])*(lin[:, None]-.5)
    X = np.stack([c*X[:, 0]+s*X[:, 2], X[:, 1], c*X[:, 2]-s*X[:, 0]], 1); X[:, [0, 2]] += T.wp[ip][[0, 2]]
    def pos(W, X):
        P = np.zeros((len(W), len(T.par), 3))
        for k, p in enumerate(T.par): P[:, k] = X if k == ip else (T.wp[k] if p < 0 else P[:, p]+m['qr'](W[:, p], T.t[k]))
        return P
    # the floor: feet stand on it, and whatever else would go through it (hands, knees, back) lifts the body
    P = pos(W, X); low = [(B[k], T.wp[B[k]][1]) for k in ('ball_l', 'ball_r', 'foot_l', 'foot_r')]; gap = np.min([P[:, k, 1]-y for k, y in low], 0); X[:, 1] -= np.percentile(gap[z:], 12); P[:, :, 1] -= np.percentile(gap[z:], 12)
    for f in 'lr':                                                                                          # a repaired foot that stands on the floor stands flat
        w = lost.get('foot_'+f); k, j = B['foot_'+f], B['ball_'+f]
        if w is None: continue
        t, e = P[:, j]-P[:, k], T.wp[j]-T.wp[k]; h = P[:, B['calf_'+f]]-P[:, B['thigh_'+f]]+.15*m['qr'](Q[:, bones.index('pelvis')], np.array([0, 0, 1.])); h[:, 1] = 0; g = h/np.linalg.norm(h, axis=1, keepdims=True)*np.hypot(e[0], e[2]); g[:, 1] = e[1]; w = np.clip(w*np.clip(1.6-(P[:, k, 1]-T.wp[k][1])/.12, 0, 1), 0, 1)[:, None]
        c = between(t/np.linalg.norm(t, axis=1, keepdims=True), g/np.linalg.norm(g, axis=1, keepdims=True)); c = nz(np.array([0, 0, 0, 1.])*(1-w)+c*w); W[:, k] = qm(c, W[:, k]); W[:, j] = qm(c, W[:, j])
    P = pos(W, X); low += [(B[k], r) for k, r in (('hand_l', .05), ('hand_r', .05), ('calf_l', .07), ('calf_r', .07), ('lowerarm_l', .05), ('lowerarm_r', .05), ('Head', .16), ('pelvis', .13), ('spine_03', .13), ('clavicle_l', .1))]
    up = np.max([y-P[:, k, 1] for k, y in low]+[np.zeros(len(P))], 0); X[:, 1] += np.maximum(smooth(up, 2.2), up)
    if loop:
        e = np.linspace(0, 1, z+1)[1:]; e = e*e*(3-2*e); A, C = W[-z:], W[:z]; C = np.where((A*C).sum(-1, keepdims=True) < 0, -C, C); W[-z:] = nz(A*(1-e[:, None, None])+C*e[:, None, None]); X[-z:] = X[-z:]*(1-e[:, None])+X[:z]*e[:, None]; W, X = W[z:], X[z:]; W[-1] = W[0]; X[-1] = X[0]
        if beats:
            c = np.exp(-2j*np.pi*beats*np.arange(n-1)/(n-1)); k = int(round(((np.pi-np.angle((X[:-1, 1]*c).sum()))/(2*np.pi*beats) % (1/beats))*(n-1))); W, X = (np.concatenate([np.roll(v[:-1], -k, 0), v[k:k+1]]) for v in (W, X))
    return nz(W), X, (n-1)/FPS
def ends(path, a, b, short, long, step=4):
    """the best place to cut a loop: two moments between a and b with the same pose and the same movement"""
    S = load(path); F = np.arange(max(8, int(a*120)), min(len(S[4])-9, int(b*120)), step); R, P = fk(S, F); fw = R[:, 0]@np.array([0, 0, 1.]); h = -np.arctan2(fw[:, 0], fw[:, 2]); c, s = np.cos(h)[:, None], np.sin(h)[:, None]; Q = P-P[:, :1]*np.array([1, 0, 1]); Q = np.stack([c*Q[..., 0]+s*Q[..., 2], Q[..., 1], c*Q[..., 2]-s*Q[..., 0]], -1)*.056
    V = np.gradient(Q, axis=0)*120/step; Z = np.concatenate([Q, V*.12], -1).reshape(len(Q), -1); D = np.sqrt(((Z[:, None]-Z[None])**2).sum(-1)/Q.shape[1]); t = F/120; L = t[None]-t[:, None]; D[(L < short) | (L > long)] = 9; o = np.argsort(D, axis=None)[:4000]; out = []
    for k in o:
        i, j = np.unravel_index(k, D.shape)
        if all(abs(t[i]-x)+abs(t[j]-y) > .3 for x, y, _ in out): out.append((round(float(t[i]), 3), round(float(t[j]), 3), round(float(D[i, j]), 3)))
        if len(out) > 5: break
    return out
