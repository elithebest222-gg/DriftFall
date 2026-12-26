// Low-poly people. A Body is a Lowpoly builder that also records bone weights, plus a library of clothes, hair, hats and faces.
// Everything is drawn in the T-pose of the skeleton in rigs.js, so one set of animations fits every character.
import * as THREE from '../../vendor/three/three.module.js';
import { Lowpoly, col, shade } from '../lowpoly.js';
import { RIGS } from './rigs.js';

const sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const c = (hex, mat = 'cloth') => col(hex, mat);
const rest = {};
/** bones of a fresh skeleton in rest pose */
export function makeRig(sex) {
  const bones = RIGS[sex].map(r => { const b = new THREE.Bone(); b.name = r[0]; b.position.set(r[2], r[3], r[4]); b.quaternion.set(r[5], r[6], r[7], r[8]); return b; }); RIGS[sex].forEach((r, i) => { if (r[1] >= 0) bones[r[1]].add(bones[i]); }); return bones;
}
function restOf(sex) { if (rest[sex]) return rest[sex]; const b = makeRig(sex), o = { id: {}, p: {} }; b[0].updateMatrixWorld(true); b.forEach((x, i) => { o.id[x.name] = i; o.p[x.name] = new THREE.Vector3().setFromMatrixPosition(x.matrixWorld).toArray(); }); return rest[sex] = o; }

export class Body extends Lowpoly {
  constructor(sex, seed = 1) { super(seed); this.rig = restOf(sex); this.sex = sex; this.si = []; this.sw = []; this.w = null; this.on('pelvis'); const p = this.rig.p; this.B = p; this.sh = p.upperarm_l[0]; this.shY = p.upperarm_l[1]; this.hipY = p.pelvis[1]; this.neckY = p.neck_01[1]; this.headY = p.Head[1]; }
  vert(p) { super.vert(p); const n = this.pos.length, [a, b, t] = this.w(this.pos[n - 3], this.pos[n - 2], this.pos[n - 1]); this.si.push(a, b, 0, 0); this.sw.push(1 - t, t, 0, 0); }
  /** following geometry is rigidly attached to one bone */
  on(bone) { const i = this.rig.id[bone]; if (i === undefined) throw new Error('No bone ' + bone); this.w = () => [i, i, 0]; return this; }
  /** weights blend between bones along an axis; list = [[bone, coordinate where it takes over], ...] */
  along(axis, list, soft = .05) { const L = list.map(([b, v]) => [this.rig.id[b], v]); this.w = (x, y, z) => { const v = axis === 'y' ? y : axis === 'x' ? Math.abs(x) : z; for (let i = L.length - 1; i > 0; i--) { const t = sm(L[i][1] - soft, L[i][1] + soft, v); if (t > 0) return [L[i - 1][0], L[i][0], t]; } return [L[0][0], L[0][0], 0]; }; return this; }
  spineW() { const p = this.B; return this.along('y', [['pelvis', 0], ['spine_01', p.spine_01[1]], ['spine_02', p.spine_02[1]], ['spine_03', p.spine_03[1]]], .06); }
  armW(s) { const p = this.B; return this.along('x', [['spine_03', 0], ['upperarm_' + s, this.sh - .015], ['lowerarm_' + s, p.lowerarm_l[0]], ['hand_' + s, p.hand_l[0]]], .045); }
  legW(s) { const p = this.B; return this.along('y', [['foot_' + s, 0], ['calf_' + s, p.foot_l[1] + .02], ['thigh_' + s, p.calf_l[1]], ['pelvis', p.thigh_l[1] + .01]], .05); }
  skirtW() { const p = this.B, id = this.rig.id, h = p.thigh_l[1]; this.w = (x, y) => { const d = sm(h, h - .34, y) * .72; return x >= 0 ? [id.pelvis, id.thigh_l, d * sm(-.05, .09, x)] : [id.pelvis, id.thigh_r, d * sm(-.05, .09, -x)]; }; return this; }
  /** tube with a chamfered rectangle section along Y. R = [[y, rx, rz, dx, dz], ...]; k = colour | per segment | fn(segment, side 0 front 2 left 4 back 6 right) */
  loft(R, k, { ch = .42, cap = 3, skip = -1 } = {}) {
    const ring = r => { const [y, rx, rz = rx, dx = 0, dz = 0] = r, fx = rx * (1 - ch), fz = rz * (1 - ch); return [[-fx, rz], [fx, rz], [rx, fz], [rx, -fz], [fx, -rz], [-fx, -rz], [-rx, -fz], [-rx, fz]].map(p => [p[0] + dx, y, p[1] + dz]); }, kk = (q, i) => typeof k === 'function' ? k(q, i) : Array.isArray(k[0]) ? k[Math.min(q, k.length - 1)] : k;
    const P = R.map(ring); for (let q = 0; q < P.length - 1; q++) for (let i = 0; i < 8; i++) { if (i === skip) continue; const j = (i + 1) % 8; this.quad(P[q][i], P[q][j], P[q + 1][j], P[q + 1][i], kk(q, i)); }
    if (cap & 2) { const t = P[P.length - 1]; for (let i = 1; i < 7; i++) this.tri(t[0], t[i], t[i + 1], kk(P.length - 2, 0)); } if (cap & 1) { const b = P[0]; for (let i = 1; i < 7; i++) this.tri(b[0], b[i + 1], b[i], kk(0, 0)); } return this;
  }
  geometry() { const g = super.geometry(), n = this.pos.length / 3; g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(this.sw), 4)); if (this.si.length !== n * 4) throw new Error('Weights do not match'); return g; }
  // ------------------------------------------------------------------ frames
  head(fn) { this.on('Head'); const p = this.B.Head; return this.at(0, p[1], p[2] + .022, fn); }
  chest(fn) { this.on('spine_03'); return this.at(0, this.B.spine_03[1], -.008, fn); }
  /** both sides: fn(bone suffix, sign) */
  both(fn) { fn('l', 1); fn('r', -1); return this; }
}

// -------------------------------------------------------------------- body
/** k: colour or fn(segment 0 hips .. 6 collar, side). b: overall thickness, belly: extra front */
export function torso(l, k, { b = 1, belly = 0, hem = 0 } = {}) {
  l.spineW(); const p = l.B, w = l.sh, h = l.hipY, f = l.sex === 'f', W = f ? .152 : .176, y3 = p.spine_03[1]; const R = [[h - .1 - hem, .138, .1, 0, -.03], [h, f ? .148 : .148, .115, 0, -.03], [p.spine_01[1] + .01, f ? .122 : .138, .1 + belly * .5, 0, -.018 + belly * .4], [p.spine_02[1] + .02, f ? .13 : .152, .108 + belly, 0, -.01 + belly * .7], [y3 + .03, W, .122 + belly * .4, 0, -.006], [l.shY + .012, Math.max(w - .01, W * .9), .1, 0, -.03], [l.neckY - .008, .085, .072, 0, -.036]];
  for (const r of R) { r[1] *= b; r[2] *= b; } l.loft(R, k); return l;
}
/** sleeves. k: colour or fn(t 0 shoulder .. 1 wrist); short: fraction covered, the rest is skin */
export function arms(l, k, skin, { r = 1, cut = 1, cuff = 0 } = {}) {
  const p = l.B, x0 = l.sh - .05, x1 = p.lowerarm_l[0], x2 = p.hand_l[0] + .012, cx = x0 + (x2 - x0) * cut; l.both((s, d) => {
    l.armW(s); const st = [[x0, .064, .068], [x0 + .07, .062, .066], [(x0 + x1) / 2 + .02, .05, .054], [x1, .044, .048], [(x1 + x2) / 2, .042, .045], [x2, .031, .034]], seg = []; const at = x => { for (let i = 0; i < st.length - 1; i++) if (x <= st[i + 1][0] + 1e-6) { const t = (x - st[i][0]) / (st[i + 1][0] - st[i][0]); return [x, st[i][1] + (st[i + 1][1] - st[i][1]) * t, st[i][2] + (st[i + 1][2] - st[i][2]) * t]; } return st[st.length - 1]; };
    const run = (a, b, m, kk) => { const X = [a, ...st.map(q => q[0]).filter(x => x > a + .012 && x < b - .012), b]; l.at(0, l.shY, p.upperarm_l[2] + .004, { rz: -d * Math.PI / 2 }, () => l.loft(X.map(x => { const q = at(x); return [q[0], q[1] * m, q[2] * m]; }), typeof kk === 'function' ? (i) => kk(((X[i] + X[i + 1]) / 2 - x0) / (x2 - x0)) : kk)); }; void seg;
    if (cut < 1) { run(cx - .03, x2, 1, skin); run(x0, cx, 1.18 * r, k); } else run(x0, x2, r, k); if (cuff) run(x2 - .05, x2 - .004, r * 1.32, cuff);
  }); return l;
}
/** mitten with a separate trigger finger and thumb, so grips still read */
export function hands(l, k, { r = 1, cuff = 0 } = {}) {
  const p = l.B; l.both((s, d) => {
    const P = n => p[`${n}_l`], X = (n, dx = 0, dy = 0, dz = 0) => [(P(n)[0] + dx) * d, P(n)[1] + dy, P(n)[2] + dz], h = P('hand'), m = P('middle_01'), ry = d > 0 ? 0 : 0; void ry;
    l.on('hand_' + s); l.at((h[0] + m[0]) / 2 * d, h[1] - .004, (m[2] + P('ring_01')[2]) / 2 + .008, { rz: -d * Math.PI / 2 }, () => l.loft([[-.052, .021 * r, .032 * r], [-.01, .024 * r, .046 * r], [.045, .02 * r, .046 * r]], k, { ch: .35 })); if (cuff) l.at(h[0] * d, h[1], h[2] + .002, { rz: -d * Math.PI / 2 }, () => l.loft([[-.05, .05 * r, .054 * r], [.012, .042 * r, .046 * r]], cuff));
    for (const [f, z, rr] of [['index', 0, .0145], ['middle', -.024, .0265]]) for (let i = 1; i < 4; i++) { const a = P(`${f}_0${i}`), e = i < 3 ? P(`${f}_0${i + 1}`) : [a[0] + .03, a[1], a[2]]; l.on(`${f}_0${i}_${s}`); const q = 1 - i * .06, mx = (a[0] + e[0]) / 2 * d; l.box(mx, a[1], a[2] + z * (f === 'middle' ? 1 : 0), Math.abs(e[0] - a[0]) + .012, .029 * q * r, rr * 2 * q * r, k); }
    for (let i = 1; i < 4; i++) { const a = X('thumb_0' + i), e = i < 3 ? X('thumb_0' + (i + 1)) : (() => { const u = X('thumb_02'), v = X('thumb_03'); return v.map((q, j) => q + (q - u[j]) * .9); })(); l.on(`thumb_0${i}_${s}`); l.beam(a, e, .0165 * r, .0145 * r, 4, k); }
  }); return l;
}
/** trousers: k colour or fn(t 0 ankle .. 1 hip, side); cut: hem height as fraction of the leg, below it skin or socks */
export function legs(l, k, { r = 1, cut = 0, low = null, flare = 1, side = null } = {}) {
  const p = l.B, x = p.thigh_l[0], top = l.hipY - .015, an = p.foot_l[1] - .01, kn = p.calf_l[1], z = -.045; l.both((s, d) => {
    l.legW(s); const st = [[an, .044 * flare, .05 * flare, -.03], [an + .13, .052, .06, -.03], [kn - .06, .056, .062, -.008], [kn + .03, .06, .067, 0], [(kn + top) / 2, .075, .084, 0], [top, .092, .1, 0]]; const at = y => { for (let i = 0; i < st.length - 1; i++) if (y <= st[i + 1][0] + 1e-6) { const t = (y - st[i][0]) / (st[i + 1][0] - st[i][0]); return [y, ...[1, 2, 3].map(q => st[i][q] + (st[i + 1][q] - st[i][q]) * t)]; } return st[5]; };
    const run = (a, b, m, kk) => { const Y = [a, ...st.map(q => q[0]).filter(y => y > a + .015 && y < b - .015), b], R = Y.map(y => { const q = at(y), u = Math.min(1, (y - an) / (top - an)); const inn = Math.max(0, q[1] * m - x * .97); return [y, q[1] * m - inn * .5, q[2] * m, (x * (.96 + .04 * u) + inn * .5) * d, z + q[3] * .5]; }); l.loft(R, (i, sd) => { const t = ((Y[i] + Y[i + 1]) / 2 - an) / (top - an), out = d > 0 ? sd === 2 : sd === 6; if (side && out) return side; return typeof kk === 'function' ? kk(t, d > 0 ? sd : (8 - sd) % 8) : kk; }); };
    const cy = an + (top - an) * cut; if (cut > 0) { run(an, cy + .03, 1, low); run(cy, top, r * 1.12, k); } else run(an, top, r, k);
  }); return l;
}
/** k body, s sole, h boot height above the ankle, t toe colour */
export function shoes(l, k, s, { h = 0, t = k, r = 1, cuff = 0, lace = 0 } = {}) {
  const p = l.B, x = p.thigh_l[0], fz = p.foot_l[2], bz = p.ball_l[2], y = p.foot_l[1]; l.both((sd, d) => {
    const X = x * d, w = .098 * r; l.on('foot_' + sd); l.box(X, .016, (fz + bz) / 2 - .035, w + .014, .032, bz - fz + .07, s); l.frus(.03, y + .022, w, .145 * r, w * .92, .115 * r, k, { x: X, z: fz + .01 }); l.frus(.03, .1, w, bz - fz - .01, w * .8, .06, k, { x: X, z: (fz + bz) / 2 + .02, sz: -.045 }); if (lace) for (let i = 0; i < 2; i++) l.box(X, .098 + i * .012 - .006, fz + .098 - i * .035, w * .72, .012, .016, lace, { rx: .5 });
    l.on('ball_' + sd); l.box(X, .016, bz + .042, w + .014, .032, .105, s, { tx: .9 }); l.frus(.03, .078, w, .1, w * .74, .045, t, { x: X, z: bz + .04, sz: -.02 });
    if (h) { l.legW(sd); const R = [[y - .02, .062 * r, .07 * r, X, fz + .02], [y + h * .5, .066 * r, .074 * r, X, fz + .024], [y + h, .074 * r, .082 * r, X, fz + .03]]; l.loft(R, k); if (cuff) l.loft([[y + h - .025, .08 * r, .088 * r, X, fz + .03], [y + h + .02, .082 * r, .09 * r, X, fz + .031]], cuff); }
  }); return l;
}
/** flared cloth from the waist: skirt, coat tails, tunic */
export function skirt(l, k, len = .3, flare = 1.35, { b = 1, split = false } = {}) { l.skirtW(); const h = l.hipY + .04, R = [[h - len, .16 * flare * b, .125 * flare * b, 0, -.03], [h - len * .5, .158 * (1 + (flare - 1) * .55) * b, .124 * (1 + (flare - 1) * .55) * b, 0, -.03], [h, .156 * b, .122 * b, 0, -.028]]; return l.loft(R, k, split ? { cap: 0, skip: 0 } : {}); }
export function belt(l, k, buckle, { b = 1, h = .045 } = {}) { l.on('pelvis'); const y = l.hipY + .055; l.loft([[y, .148 * b, .119 * b, 0, -.028], [y + h, .146 * b, .117 * b, 0, -.027]], k); if (buckle) l.box(0, y + h / 2, .094 * b, .06, h + .012, .02, buckle); return l; }
/** pocket boxes around the belt */
export function pouches(l, k, list) { l.on('pelvis'); for (const [x, z, w = .07, h = .08] of list) { const sx = Math.abs(x) > .13; l.box(x, l.hipY + .035, z, sx ? .045 : w, h, sx ? w : .045, k); l.box(x + (sx ? Math.sign(x) * .004 : 0), l.hipY + .035 + h * .32, z + (sx ? 0 : Math.sign(z) * .004), sx ? .048 : w + .008, h * .36, sx ? w + .008 : .048, shade(k, .8)); } return l; }
export function neck(l, skin) { const p = l.B; l.along('y', [['spine_03', 0], ['neck_01', p.neck_01[1] - .01], ['Head', p.Head[1] + .01]], .03); return l.loft([[p.neck_01[1] - .035, .058, .058, 0, -.04], [p.Head[1] + .03, .05, .054, 0, -.022]], skin); }
/** raised collar ring */
export function collar(l, k, { r = 1, h = .06, y = 0, open = false } = {}) { l.on('spine_03'); const Y = l.neckY - .035 + y; if (open) { for (const d of [-1, 1]) l.box(.048 * d, Y + .012, .062, .07, .06, .02, k, { rz: d * .55, rx: -.35 }); l.box(0, Y + .02, -.105, .15, .055, .025, k, { rx: .15 }); return l; } return l.loft([[Y, .098 * r, .09 * r, 0, -.036], [Y + h, .088 * r, .084 * r, 0, -.034]], k), l; }
export function scarf(l, k, k2 = k, { tail = 1 } = {}) { l.on('spine_03'); const y = l.neckY; l.loft([[y - .045, .108, .104, 0, -.03], [y, .118, .116, 0, -.026], [y + .045, .1, .1, 0, -.026]], [k, k2]); if (tail) { l.box(.055, y - .13, .108, .075, .2, .03, k, { rz: .12, rx: -.08 }); l.box(.066, y - .235, .112, .078, .03, .032, k2, { rz: .12, rx: -.08 }); } return l; }
export function cape(l, k, trim = null, len = .75) { const p = l.B; l.along('y', [['thigh_l', -9], ['pelvis', l.hipY - .25], ['spine_02', p.spine_02[1]], ['spine_03', p.spine_03[1]]], .12); const Y = l.neckY - .02, id = l.rig.id; l.w = (x, y) => { const t = sm(l.hipY + .15, p.spine_03[1], y); return [id.pelvis, id.spine_03, t]; }; const ys = [Y, Y - len * .38, Y - len], ws = [.12, .2, .26], zs = [-.115, -.17, -.24]; for (let i = 0; i < 2; i++) for (let q = 0; q < 3; q++) { const f = u => (u / 3 - .5) * 2, P = (r, u, o) => [f(u) * ws[r], ys[r] - (r === 2 && (u === 1 || u === 2) ? -.03 : 0), zs[r] + (u === 0 || u === 3 ? .035 : 0) + o], kk = trim && i === 1 ? k : k; l.quad(P(i, q, 0), P(i, q + 1, 0), P(i + 1, q + 1, 0), P(i + 1, q, 0), shade(kk, q === 1 ? 1 : .92)); l.quad(P(i, q + 1, .02), P(i, q, .02), P(i + 1, q, .02), P(i + 1, q + 1, .02), shade(k, .7)); } if (trim) l.loft([[Y - .015, .125, .11, 0, -.035], [Y + .03, .115, .1, 0, -.035]], trim); return l; }
export function kneepads(l, k) { const p = l.B; l.both((s, d) => { l.on('calf_' + s); l.box(p.calf_l[0] * d, p.calf_l[1] - .005, .034, .095, .105, .035, k, { tx: .8 }); }); return l; }
export function shoulderpads(l, k, k2, { s = 1 } = {}) { l.both((b, d) => { l.on('upperarm_' + b); l.at((l.sh + .02) * d, l.shY + .03, l.B.upperarm_l[2] + .004, { rz: -d * .35 }, () => { l.loft([[-.045 * s, .1 * s, .098 * s], [.01, .1 * s, .098 * s], [.062 * s, .055 * s, .06 * s]], [k2 || k, k]); }); }); return l; }
export function bracers(l, k, k2) { const p = l.B; l.both((s, d) => { l.on('lowerarm_' + s); l.at((p.lowerarm_l[0] + p.hand_l[0]) / 2 * d + .02 * d, l.shY, p.lowerarm_l[2] + .004, { rz: -d * Math.PI / 2 }, () => l.loft([[-.085, .056, .06], [.075, .048, .05]], k)); if (k2) l.box((p.lowerarm_l[0] + .13) * d, l.shY + .052, p.lowerarm_l[2] + .004, .11, .018, .05, k2); }); return l; }
/** chest details in the chest frame: straps crossing from shoulder to hip */
export function straps(l, k, { cross = false } = {}) { l.spineW(); const y0 = l.B.spine_01[1], y1 = l.shY + .02; for (const d of [-1, 1]) { l.beam([.105 * d, y0, .1], [(cross ? -.09 : .095) * d, y1 - .05, .118], .024, .022, 4, k, { turn: 0 }); l.beam([(cross ? -.09 : .095) * d, y1 - .055, .115], [(cross ? -.085 : .09) * d, y1 + .02, -.03], .022, .022, 4, k, { turn: 0 }); if (cross) break; } return l; }

// -------------------------------------------------------------------- faces, hair, hats (head frame: 0 = jaw line, face looks along +z)
const FACE = [[-.034, .062, .066, 0, .024], [.004, .092, .1, 0, .014], [.075, .116, .122, 0, .006], [.165, .121, .13, 0, 0], [.235, .108, .118, 0, -.004], [.278, .066, .076, 0, -.006]];
export function face(l, skin, { eye = '#2a1d1a', brow = '#3a2418', mouth = 'smile', lash = false, beard = null, nose = true, ears = true } = {}) {
  const dark = shade(skin, .82), W = c('#ffffff', 'plain'), E = c(eye, 'plain'), M = c('#7a2f33', 'plain'); l.head(() => {
    l.loft(FACE, skin, { ch: .38 }); for (const d of [-1, 1]) {
      l.box(.047 * d, .118, .126, .04, .046, .012, W); l.box(.044 * d, .116, .1305, .025, .036, .01, E); l.box(.038 * d, .125, .1345, .009, .011, .006, W); if (brow) l.box(.048 * d, .156, .128, .05, .013, .016, c(brow, 'plain'), { rz: -d * .1 }); if (lash) l.box(.05 * d, .143, .1285, .052, .008, .016, E, { rz: -d * .1 }); if (ears) l.box(.121 * d, .1, -.004, .022, .052, .036, dark, { rz: -d * .12 });
    }
    if (nose) l.frus(.068, .118, .034, .036, .018, .012, dark, { z: .128, sz: -.004 }); if (mouth === 'smile') { l.box(0, .03, .1155, .034, .009, .012, M); for (const d of [-1, 1]) l.box(.023 * d, .0345, .1145, .016, .009, .012, M, { rz: d * .55 }); } else if (mouth === 'grin') { l.at(0, .031, 0, () => l.extrude([[-.032, .012], [.032, .012], [.02, -.011], [-.02, -.011]], .012, M, .1165)); l.box(0, .0385, .1185, .05, .008, .008, W); } else if (mouth === 'flat') l.box(0, .03, .1155, .034, .009, .012, M);
    if (beard) { const b = c(beard); l.loft([[-.075, .04, .035, 0, .06], [-.02, .084, .086, 0, .034], [.03, .103, .112, 0, .012], [.06, .121, .06, 0, -.015]], b, { ch: .38 }); l.box(0, .053, .13, .085, .022, .026, b, { tx: .8 }); l.box(0, .03, .13, .044, .012, .012, M); }
  }); return l;
}
/** hair colours are tintable: the locker's hair dyes replace them */
const hk = (v = 1) => { const q = col('#ffffff', 'cloth', true); return [q[0] * v, q[1] * v, q[2] * v, q[3]]; };
export const HAIR = {
  cap(l) { l.loft([[.13, .126, .06, 0, -.07], [.2, .13, .1, 0, -.035], [.25, .126, .134, 0, -.004], [.296, .078, .09, 0, -.012]], (q, i) => hk(i === 4 || q === 0 ? .8 : 1), { ch: .38 }); },
  short(l) { HAIR.cap(l); l.box(.02, .262, .09, .19, .07, .085, hk(1.08), { rx: -.2, tx: .8 }); l.box(-.075, .285, .03, .07, .05, .13, hk(.95), { rz: .2 }); l.box(.07, .295, .01, .08, .045, .15, hk(1.02), { rz: -.15 }); for (const d of [-1, 1]) l.box(.119 * d, .16, .03, .02, .09, .05, hk(.85)); },
  spiky(l) { HAIR.cap(l); const S = [[0, .29, .07, .5, 0], [-.07, .28, .06, .4, .5], [.07, .28, .06, .4, -.5], [0, .3, -.02, -.1, 0], [-.08, .28, -.03, -.2, .6], [.08, .28, -.03, -.2, -.6], [0, .27, -.1, -.9, 0], [-.07, .22, -.11, -1.2, .4], [.07, .22, -.11, -1.2, -.4]]; for (const [x, y, z, rx, rz] of S) l.cone(x, y, z, .05, .12, 4, hk(1.05), { rx, rz }); },
  pony(l) { HAIR.cap(l); l.box(.04, .25, .105, .16, .06, .05, hk(1.05), { rz: -.25, rx: -.25 }); l.box(0, .22, -.145, .06, .06, .05, hk(.7)); l.rings([[-.12, .012, .012, 0, -.2], [-.02, .045, .04, 0, -.205], [.1, .055, .05, 0, -.19], [.2, .04, .035, 0, -.165], [.25, .015, .015, 0, -.15]], 6, hk(1)); },
  bob(l) { HAIR.cap(l); l.loft([[-.02, .142, .062, 0, -.075], [.1, .146, .078, 0, -.062], [.235, .132, .1, 0, -.035]], (q, i) => hk(i % 2 ? .9 : 1), { ch: .4 }); for (const d of [-1, 1]) l.box(.128 * d, .08, .045, .032, .2, .06, hk(.95), { rz: d * .06 }); l.box(0, .235, .118, .2, .055, .04, hk(1.06), { rx: -.12, tx: .85 }); },
  long(l) { HAIR.bob(l); l.loft([[-.25, .1, .03, 0, -.12], [-.1, .13, .045, 0, -.11], [.06, .142, .06, 0, -.085]], (q, i) => hk(i % 2 ? .85 : .97), { ch: .4 }); },
  bun(l) { HAIR.cap(l); l.box(-.03, .25, .105, .17, .06, .05, hk(1.05), { rz: .2, rx: -.25 }); l.blob(0, .335, -.05, .068, hk(1), { detail: 0, bump: 0 }); l.rings([[.275, .05, .05, 0, -.04], [.295, .05, .05, 0, -.045]], 6, hk(.65)); },
  buns(l) { HAIR.cap(l); l.box(0, .24, .112, .19, .055, .045, hk(1.05), { rx: -.15, tx: .9 }); for (const d of [-1, 1]) l.blob(.098 * d, .302, -.02, .06, hk(1), { detail: 0, bump: 0 }); },
  /** tied up high, nothing in the face. tip: another colour for the end of the tail */
  highpony(l, tip) { HAIR.cap(l); l.box(.035, .262, .1, .15, .045, .05, hk(1.06), { rz: -.18, rx: -.3 }); l.rings([[.27, .042, .042, 0, -.105], [.3, .046, .046, 0, -.125]], 6, hk(.6)); const T = [[.33, .028, .026, 0, -.15], [.315, .05, .046, 0, -.175], [.22, .056, .05, 0, -.21], [.09, .05, .044, 0, -.225], [-.04, .036, .032, 0, -.22], [-.12, .012, .012, 0, -.205]]; l.rings(T.slice(0, 4).reverse(), 6, hk(1)); l.rings(T.slice(3).reverse(), 6, tip || hk(.92)); for (const d of [-1, 1]) l.box(.119 * d, .15, .045, .014, .1, .026, hk(.95)); },
  /** short sides, more on top */
  fade(l) { l.loft([[.12, .1235, .06, 0, -.07], [.2, .1255, .1, 0, -.035], [.245, .122, .13, 0, -.004]], hk(.62), { ch: .38 }); l.loft([[.238, .112, .124, 0, -.002], [.29, .104, .112, 0, .002], [.325, .07, .08, 0, .004]], (q, i) => hk(i % 2 ? .92 : 1.05), { ch: .4 }); l.box(-.03, .295, .085, .12, .045, .06, hk(1.1), { rx: -.35, rz: .12 }); },
  /** combed to one side */
  swept(l) { HAIR.cap(l); l.box(-.02, .275, .09, .21, .055, .085, hk(1.08), { rz: .16, rx: -.2, tx: .85 }); l.box(-.085, .245, .115, .07, .09, .035, hk(1.02), { rz: .5 }); l.box(.02, .315, .0, .17, .04, .17, hk(1), { rz: .1, tx: .8, tz: .85 }); for (const d of [-1, 1]) l.box(.119 * d, .165, .028, .02, .09, .05, hk(.85)); },
  afro(l) { l.blob(0, .22, -.035, .2, hk(1), { detail: 1, bump: .07, sy: .9, sz: .95 }); },
  mohawk(l) { l.loft([[.13, .124, .06, 0, -.07], [.25, .118, .126, 0, -.004], [.285, .07, .08, 0, -.012]], hk(.55), { ch: .38 }); for (let i = 0; i < 5; i++) l.box(0, .3 - Math.abs(i - 1.6) * .012, .09 - i * .052, .034, .115 - i * .008, .058, hk(i & 1 ? .92 : 1.08), { rx: .18 - i * .2, tx: .5 }); },
  braids(l) { HAIR.cap(l); l.box(0, .245, .11, .19, .05, .045, hk(1.05), { rx: -.15, tx: .85 }); for (const d of [-1, 1]) { for (let i = 0; i < 4; i++) l.blob(.128 * d, .06 - i * .062, -.01 + i * .006, .036 - i * .003, hk(i & 1 ? .9 : 1.05), { detail: 0, bump: 0 }); } },
};
export const HAT = {
  beanie(l, k, k2, pom) { l.loft([[.165, .137, .142, 0, -.004], [.225, .14, .146, 0, -.005]], k2, { ch: .38 }); l.loft([[.22, .133, .138, 0, -.006], [.29, .11, .115, 0, -.012], [.335, .05, .055, 0, -.016]], k, { ch: .38 }); if (pom) l.blob(0, .37, -.016, .048, pom, { detail: 0, bump: .1 }); },
  cap(l, k, k2, back = false) { l.loft([[.195, .131, .137, 0, -.004], [.27, .122, .128, 0, -.008], [.315, .07, .075, 0, -.01]], k, { ch: .38 }); const s = back ? -1 : 1; l.box(0, .205, .185 * s, .18, .02, .13, k2, { rx: .12 * s, tz: .92 }); l.box(0, .322, -.01, .03, .016, .03, k2); },
  brim(l, k, band, { r = .25, h = .13 } = {}) { l.loft([[.205, r, r * .96, 0, -.006], [.222, r, r * .96, 0, -.006]], k, { ch: .3 }); l.loft([[.215, .136, .142, 0, -.006], [.255, .134, .14, 0, -.006], [.215 + h, .1, .106, 0, -.008]], [band, k], { ch: .38 }); },
  helmet(l, k, k2) { l.loft([[.13, .146, .15, 0, -.008], [.21, .15, .156, 0, -.008], [.29, .118, .126, 0, -.01], [.33, .05, .055, 0, -.01]], (q, i) => q === 0 && (i === 0 || i === 1 || i === 7) ? k2 : k, { ch: .38 }); for (const d of [-1, 1]) l.box(.145 * d, .09, -.01, .03, .1, .09, k2); },
  hood(l, k, fur, { peak = 0 } = {}) { // open at the front: a shell with a rim around the face
    const R = [[-.05, .125, .1, -.055], [.06, .152, .13, -.05], [.18, .157, .138, -.048], [.27, .132, .115, -.05], [.325 + peak, .055, .05, -.075 - peak * .4]]; const P = R.map(([y, rx, rz, dz]) => [[rx * .93, y, .085], [rx, y, dz], [rx * .6, y, dz - rz], [-rx * .6, y, dz - rz], [-rx, y, dz], [-rx * .93, y, .085]]); for (let q = 0; q < 4; q++) for (let i = 0; i < 5; i++) l.quad(P[q][i + 1], P[q][i], P[q + 1][i], P[q + 1][i + 1], (q + i) % 2 ? k : shade(k, .94)); const t = P[4]; for (let i = 1; i < 5; i++) l.tri(t[0], t[i], t[i + 1], k); l.box(0, .295, .06, .25, .05, .07, k, { rx: .2, tx: .8 });
    const F = fur || shade(k, .8), s = fur ? .034 : .02; for (const d of [-1, 1]) { l.beam([.105 * d, -.05, .08], [.142 * d, .08, .098], s, s, 5, F); l.beam([.142 * d, .08, .098], [.13 * d, .24, .1], s, s, 5, F); l.beam([.13 * d, .24, .1], [0, .315, .098], s, s, 5, F); } l.beam([-.105, -.05, .08], [.105, -.05, .08], s, s, 5, F);
  },
  goggles(l, k, glass, y = .215, z = 0) { l.loft([[y - .012, .13 + z, .135 + z, 0, 0], [y + .018, .129 + z, .134 + z, 0, 0]], k, { ch: .38 }); for (const d of [-1, 1]) { l.box(.05 * d, y + .003, .137 + z, .085, .062, .03, k, { rz: 0 }); l.box(.05 * d, y + .003, .1535 + z, .065, .043, .006, glass); } },
  visor(l, k, glass) { l.box(0, .125, .112, .215, .075, .062, k); l.box(0, .125, .1445, .19, .05, .01, glass); for (const d of [-1, 1]) l.box(.127 * d, .125, .03, .022, .05, .16, k); },
  phones(l, k, k2, ears) { for (const d of [-1, 1]) { l.at(.14 * d, .105, 0, { rz: -d * Math.PI / 2 }, () => l.rings([[-.02, .058], [.028, .05]], 8, k2)); l.beam([.142 * d, .13, 0], [.128 * d, .28, 0], .018, .018, 4, k); l.beam([.128 * d, .28, 0], [0, .335, 0], .018, .018, 4, k); if (ears) l.at(.08 * d, .315, 0, { rz: -d * .32 }, () => { l.extrude([[-.045, 0], [.045, 0], [0, .1]], .03, k2); l.extrude([[-.024, .012], [.024, .012], [0, .068]], .036, ears); }); } },
  santa(l, k, w) { l.loft([[.17, .146, .15, 0, -.004], [.225, .148, .153, 0, -.005]], w, { ch: .38 }); l.loft([[.215, .134, .14, 0, -.006], [.31, .095, .1, .01, -.02], [.4, .05, .055, .05, -.05]], k, { ch: .38 }); l.beam([.05, .395, -.05], [.15, .36, -.08], .046, .022, 5, k); l.blob(.17, .335, -.085, .042, w, { detail: 0, bump: .08 }); },
  antlers(l, k) { for (const d of [-1, 1]) { l.beam([.06 * d, .27, -.02], [.12 * d, .4, -.03], .017, .014, 5, k); l.beam([.12 * d, .4, -.03], [.11 * d, .52, -.01], .014, .008, 5, k); l.beam([.09 * d, .335, -.025], [.18 * d, .4, 0], .013, .007, 5, k); l.beam([.12 * d, .42, -.028], [.19 * d, .5, -.02], .012, .006, 5, k); } },
  mask(l, k) { l.loft([[-.045, .072, .078, 0, .022], [.0, .1, .11, 0, .014], [.082, .124, .132, 0, .006]], k, { ch: .38 }); },
  headband(l, k, tail) { l.loft([[.178, .13, .137, 0, -.002], [.212, .129, .136, 0, -.003]], k, { ch: .38 }); if (tail) for (const d of [-1, 1]) l.box(.02 * d, .13, -.17, .035, .15, .014, k, { rx: .25, rz: d * .2 }); },
  crown(l, k, gem) { l.loft([[.24, .11, .115], [.285, .118, .123]], k, { ch: .38 }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .39; l.cone(Math.sin(a) * .106, .28, Math.cos(a) * .11, .034, .07, 4, i & 1 ? k : gem || k); } },
};
