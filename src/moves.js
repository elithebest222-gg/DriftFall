// The movement set of the test version (test.html): running, crouching, jumping and so on in eight directions. Whoever tests can drop in files of their own;
// every move without a file is made here, out of numbers: a puppet is posed (hips, chest, hands, soles) and its joints are worked out. Only loaded with ?test or on test.html.
import * as THREE from 'three';
import { anims } from './assets.js';
import { makeRig } from './models/body.js';
import { forgetMoves } from './animation.js';

const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t, PI = Math.PI;
/** the eight directions, counted to the left: ahead, ahead left, left ... */
export const DIRS = ['n', 'nw', 'w', 'sw', 's', 'se', 'e', 'ne'], ANGLE = Object.fromEntries(DIRS.map((d, i) => [d, i > 4 ? (i - 8) * PI / 4 : i * PI / 4]));
/** left foot in the middle of its step at this moment of every cycle, so that all of them fit together */
const BEAT = .05;

/** which moves there are. re: how a file for it is called, kind: cycle (steps), loop or once, half: only the arms and chest of it are used */
export const SLOTS = [
  ['stand', 'Standing', 'loop', /stand|idle/i], ...DIRS.map(d => ['jog_' + d, 'Jog ' + d.toUpperCase(), 'cycle', new RegExp(`(jog|run)[a-z_ -]*[_ -]${d}([_ .-]|$)`, 'i')]),
  ['sprint', 'Sprint', 'cycle', /sprint/i], ['sprint_ar', 'Sprint, rifle', 'cycle', /sprint.*(ar|rifle)(?![a-z])/i], ['sprint_shotgun', 'Sprint, shotgun', 'cycle', /sprint.*shotgun/i], ['sprint_pistol', 'Sprint, pistol', 'cycle', /sprint.*(pistol|smg)/i],
  ['jump', 'Jump', 'once', /ju?mp(ing)?(up)?[_ -]?(ar|up|start)?/i], ['jump_fall', 'Jump to fall', 'once', /ju?mp?(ing)?[_ -]?to[_ -]?fall/i], ['fall', 'Falling', 'loop', /fall/i], ['land', 'Landing', 'once', /land/i],
  ['crouch', 'Crouching', 'loop', /crouch[_ -]?(idle|stand)/i], ...DIRS.map(d => ['crouch_' + d, 'Crouch ' + d.toUpperCase(), 'cycle', new RegExp(`crouch[a-z_ -]*[_ -]${d}([_ .-]|$)`, 'i')]), ...DIRS.map(d => ['walk_' + d, 'Walk ' + d.toUpperCase(), 'cycle', new RegExp(`walk[a-z_ -]*[_ -]${d}([_ .-]|$)`, 'i')]),
  ['plan', 'Blueprint in hand', 'loop', /(blueprint|build)[a-z]*[_ -]?(idle|hold|loop)/i], ['plan_equip', 'Blueprint out', 'once', /(blueprint|build).*equip/i], ['plan_place', 'Placing a piece', 'once', /(blueprint|build).*place/i], ['plan_edit', 'Editing', 'loop', /(blueprint|build).*edit(?!.*(check|confirm))/i], ['plan_confirm', 'Edit done', 'once', /(blueprint|build).*edit.*(check|confirm)/i],
  ['step', 'Turning', 'cycle', /turn/i], ['slide', 'Slide', 'loop', /slid/i], ['chop', 'Pickaxe', 'once', /chop|swing|pickaxe|harvest/i], ['dive', 'Skydiving', 'loop', /skydiv|freefall|div(e|ing)(?![_ -]?down)/i], ['dive_down', 'Diving down', 'loop', /dive[_ -]?down/i], ['glide', 'Gliding', 'loop', /glid|parachut/i], ['downed', 'Knocked', 'loop', /downed|dbno|knock/i], ['crawl', 'Crawling', 'cycle', /crawl/i],
].map(([id, name, kind, re]) => ({ id, name, kind, re, air: /^(jump|fall|dive|glide)/.test(id) }));
/** the move a file is meant for. the more exact name wins: "sprinting_ar" is not just "sprint" */
export const slotOf = file => { const n = file.replace(/\.\w+$/, ''); const hit = SLOTS.filter(s => s.re.test(n)); return (hit.find(s => /_/.test(s.id)) || hit.at(-1))?.id || null; };
/** only the upper body does it, the legs go on */
export const UPPER = /^(plan|chop)/;
/** a file can hold several movements, or another one than its name says. inside: the names of the clips in it. @returns [which clip, the slot it is for] */
export function pick(file, inside) {
  const id = slotOf(file), kin = inside.map(n => slotOf(n.split('|').pop())), at = kin.indexOf(id); if (!id || at >= 0 || !id.startsWith('plan')) return [at, id]; const k = kin.findLastIndex(s => s?.startsWith('plan')); return k < 0 ? [-1, id] : [k, kin[k]];
}

// ---------------------------------------------------------------- the puppet
const eul = (e = [0, 0, 0]) => new Q().setFromEuler(new THREE.Euler(e[0], e[1], e[2] || 0, 'YXZ')), v3 = a => new V(a[0], a[1], a[2]);
const frame = (a, b) => { const x = a.clone().normalize(), z = b.clone().addScaledVector(x, -b.dot(x)).normalize(); return new Q().setFromRotationMatrix(new M().makeBasis(x, new V().crossVectors(z, x), z)); };
const turn = (a0, b0, a, b) => frame(a, b).multiply(frame(a0, b0).invert());
/** where the knee or elbow is. pole: the side it points to */
function joint(S, E, l1, l2, pole) { const d = E.clone().sub(S), D = clamp(d.length(), .05, (l1 + l2) * .9985); d.normalize(); const c = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return { K: S.clone().addScaledVector(d, c * l1).addScaledVector(p, Math.sqrt(1 - c * c) * l1), E: S.clone().addScaledVector(d, D), side: p }; }
const Z = new V(0, 0, 1), DOWN = new V(0, -1, 0);

export class Puppet {
  constructor(sex) {
    const bones = makeRig(sex), T = this.T = {}; bones[0].updateMatrixWorld(true); this.sex = sex; this.bones = bones; for (const b of bones) { const p = new V(), q = new Q(); b.matrixWorld.decompose(p, q, new V()); T[b.name] = { p, q, par: b.parent?.isBone ? b.parent.name : null }; }
    this.names = anims[sex].bones; this.idle = anims[sex].clips.idle.rot; this.rootQ = new Q().fromArray(this.idle.root || bones[0].quaternion.toArray()); this.rootInv = this.rootQ.clone().invert(); const L = (a, b) => T[a].p.distanceTo(T[b].p); this.leg = [L('thigh_l', 'calf_l'), L('calf_l', 'foot_l')]; this.arm = [L('upperarm_l', 'lowerarm_l'), L('lowerarm_l', 'hand_l')]; this.k = (this.leg[0] + this.leg[1]) / .886; const d = (a, b) => T[b].p.clone().sub(T[a].p).normalize(); this.way = {}; for (const s of ['_l', '_r']) for (const [a, b] of [['thigh', 'calf'], ['calf', 'foot'], ['upperarm', 'lowerarm'], ['lowerarm', 'hand']]) this.way[a + s] = d(a + s, b + s);
  }
  /** P: { hip: place of the hips, pel, chest, head: [forward, left, tilt], fl fr: soles [x, y, z], pl pr: heels up, yl yr: feet turned out, hl hr: hands seen from between the shoulders, el er: elbows point there, wl wr: { t: thumb, p: palm }, world: hands on the ground, air: feet hang on the hips } */
  solve(P) {
    const T = this.T, k = this.k, D = {}, X = {}, hip = v3(P.hip); hip.y *= k; const pel = eul(P.pel), chest = eul(P.chest), head = eul(P.head); D.pelvis = pel; X.pelvis = hip; const put = (b, a) => { X[b] = T[b].p.clone().sub(T[a].p).applyQuaternion(D[a]).add(X[a]); };
    // legs first: hips that are too high for the feet come down
    const feet = {}; for (const s of 'lr') {
      const m = s === 'l' ? 1 : -1, yaw = P['y' + s] || 0, up = P['p' + s] || 0; let f = eul([up, yaw, 0]), ball = v3(P['f' + s]); ball.y = (ball.y - .015) * k + T.ball_l.p.y; let flat = eul([Math.min(up, up * (P.air ? .8 : sm(.03, .12, P['f' + s][1]))), yaw, 0]); if (P.air) { f = pel.clone().multiply(f); flat = pel.clone().multiply(flat); ball = ball.sub(T.pelvis.p).applyQuaternion(pel).add(hip); }
      const ankle = T['foot_' + s].p.clone().sub(T['ball_' + s].p).applyQuaternion(f).add(ball), ky = P['k' + s] ?? mix(P.pel?.[1] || 0, yaw, .6) + m * .1; let pole = new V(Math.sin(ky), 0, Math.cos(ky)); if (P.air) pole.applyQuaternion(pel); if (P.pole) pole = v3(P.pole); feet[s] = { f, flat, ankle, pole };
    }
    if (!P.air) for (let i = 0; i < 4; i++) for (const s of 'lr') { put('thigh_' + s, 'pelvis'); const d = feet[s].ankle.clone().sub(X['thigh_' + s]), most = (this.leg[0] + this.leg[1]) * .992, flat = Math.hypot(d.x, d.z); if (d.length() > most) hip.y -= Math.max(0, -d.y - Math.sqrt(Math.max(.01, most * most - flat * flat))); }
    for (const s of 'lr') { put('thigh_' + s, 'pelvis'); const F = feet[s], { K, E, side } = joint(X['thigh_' + s], F.ankle, ...this.leg, F.pole), a = K.clone().sub(X['thigh_' + s]).normalize(), c = E.clone().sub(K).normalize(), n = new V().crossVectors(a, side).normalize(); D['thigh_' + s] = turn(this.way['thigh_' + s], Z, a, side); D['calf_' + s] = turn(this.way['calf_' + s], Z, c, n.cross(c)); D['foot_' + s] = F.f; D['ball_' + s] = F.flat; X['calf_' + s] = K; X['foot_' + s] = E; }
    for (const [b, t, a] of [['spine_01', .3, 'pelvis'], ['spine_02', .65, 'spine_01'], ['spine_03', 1, 'spine_02']]) { D[b] = pel.clone().slerp(chest, t); put(b, a); } D.neck_01 = chest.clone().slerp(head, .5); D.Head = head; put('neck_01', 'spine_03'); put('Head', 'neck_01');
    for (const s of 'lr') {
      const m = s === 'l' ? 1 : -1, rise = (P['s' + s] || 0) * m; D['clavicle_' + s] = chest.clone().multiply(eul([0, 0, rise])); put('clavicle_' + s, 'spine_03'); put('upperarm_' + s, 'clavicle_' + s);
    }
    const C = X.upperarm_l.clone().add(X.upperarm_r).multiplyScalar(.5); for (const s of 'lr') {
      const m = s === 'l' ? 1 : -1, h = P['h' + s] || [m * .2, -.45, .08], S = X['upperarm_' + s], H = P.world ? v3(h) : v3(h).multiplyScalar((this.arm[0] + this.arm[1]) / .494).applyQuaternion(chest).add(C), pole = v3(P['e' + s] || [m * .7, -1, -.4]); if (!P.world) pole.applyQuaternion(chest); const { K, E, side } = joint(S, H, ...this.arm, pole), a = K.clone().sub(S).normalize(), f = E.clone().sub(K).normalize(), b = side.clone().negate(), n = new V().crossVectors(a, b).normalize(); D['upperarm_' + s] = turn(this.way['upperarm_' + s], Z, a, b); D['lowerarm_' + s] = turn(this.way['lowerarm_' + s], Z, f, n.cross(f)); X['lowerarm_' + s] = K; X['hand_' + s] = E;
      const w = P['w' + s]; if (w) { const t = v3(w.t), p = v3(w.p); if (!P.world) { t.applyQuaternion(chest); p.applyQuaternion(chest); } t.normalize(); D['hand_' + s] = turn(Z, DOWN, t, p); } else D['hand_' + s] = D['lowerarm_' + s].clone();
    }
    D.root = new Q(); return { D, hip, X };
  }
  /** poses over time -> a clip as the game has them */
  clip(dur, pose, o = {}) {
    const n = Math.max(2, Math.round(dur * (o.fps || 48)) + 1), rot = {}, pelvis = new Float32Array(n * 3), W = {}, T = this.T; for (const b of this.names) rot[b] = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const { D, hip } = this.solve(pose(i / (n - 1))); for (const b of this.bones) { const u = b.name, par = T[u].par, l = D[u] && u !== 'root' ? null : this.idle[u] ? new Q().fromArray(this.idle[u]) : b.quaternion; W[u] = l ? (par ? W[par].clone().multiply(l) : l.clone()) : D[u].clone().multiply(T[u].q); if (rot[u]) (par ? W[par].clone().invert().multiply(W[u]) : W[u].clone()).normalize().toArray(rot[u], i * 4); } hip.sub(T.root.p).applyQuaternion(this.rootInv).toArray(pelvis, i * 3); }
    for (const b of this.names) smoothSigns(rot[b]); return { dur, frames: n, loop: o.loop !== false, times: Float32Array.from({ length: n }, (_, i) => i / (n - 1) * dur), rot, pelvis };
  }
  /** a moment of a clip: turns and places of all bones */
  read(c, i) { const T = this.T, W = {}, X = {}; for (const b of this.bones) { const u = b.name, par = T[u].par, r = c.rot[u], l = r ? new Q().fromArray(r, r.length > 4 ? i * 4 : 0) : b.quaternion; W[u] = par ? W[par].clone().multiply(l) : l.clone(); X[u] = u === 'pelvis' ? new V().fromArray(c.pelvis, i * 3).applyQuaternion(this.rootQ).add(T.root.p) : par ? b.position.clone().applyQuaternion(W[par]).add(X[par]) : T[u].p.clone(); } return { W, X }; }
}
function smoothSigns(v) { for (let i = 4; i < v.length; i += 4) if (v[i] * v[i - 4] + v[i + 1] * v[i - 3] + v[i + 2] * v[i - 2] + v[i + 3] * v[i - 1] < 0) for (let x = 0; x < 4; x++) v[i + x] *= -1; }

// ---------------------------------------------------------------- steps
/** one foot. u: 0..1 of the cycle from the moment it lands. @returns [way along the step, height, heel up] */
function sole(u, o) {
  const A = o.v * o.T * o.D, D = o.D; if (u < D) { const t = u / D, off = sm(o.back ? .8 : .52, 1, t) * (o.back ? .12 : o.push), on = 1 - sm(0, o.back ? .3 : .16, t); return [A * (.5 - t), 0, off + on * (o.back ? .42 : o.strike)]; }
  const s = (u - D) / (1 - D), m = -o.v * o.T * (1 - D) * o.follow, s2 = s * s, s3 = s2 * s, z = (2 * s3 - 3 * s2 + 1) * -A / 2 + (s3 - 2 * s2 + s) * m + (3 * s2 - 2 * s3) * A / 2 + (s3 - s2) * m, h = o.H * Math.sin(PI * s ** (o.back ? 1 : .82)) ** 1.25;
  const p = o.back ? mix(.12, .42, sm(.2, 1, s)) + .25 * Math.sin(PI * s) : mix(o.push, o.strike, sm(.12, .85, s)) + o.kick * Math.sin(PI * clamp(s * 1.35)); return [z, h, p];
}
/** walking and running. o: { a: direction, T: seconds, v: metres per second, D: part of the time a foot stands, H: height of the feet, y: hips, wide, lean, arms(phase) } */
function gait(o) {
  o = { D: .55, H: .1, push: .55, strike: -.22, kick: .35, follow: .75, wide: .1, lean: .1, bob: .02, sway: .02, twist: .12, chest: 0, hz: 0, ...o }; const back = Math.abs(o.a) > 1.75; o.back = back; const g = back ? (o.a > 0 ? o.a - PI : o.a + PI) : o.a, sn = Math.sin(g), cs = Math.cos(g), dir = back ? -1 : 1, py = g * (o.hips ?? .62), fy = g * .78;
  return ph => {
    const l = (ph - BEAT + o.D / 2 + 2) % 1, r = (l + .5) % 1, P = {}; let mid = 0; for (const [s, u, m] of [['l', l, 1], ['r', r, -1]]) { const [z, h, p] = sole(u, o), fw = z * dir, side = m * o.wide * (1 + (h / o.H) * .15); P['f' + s] = [side * cs + fw * sn, .015 + h, fw * cs - side * sn + o.hz * .5]; P['p' + s] = p; P['y' + s] = fy + m * .1; mid += side * (u < o.D ? 1 : 0); }
    const c = Math.cos(2 * PI * (ph - BEAT)), s = Math.sin(2 * PI * (ph - BEAT)), c2 = Math.cos(4 * PI * (ph - BEAT) + (o.late ?? .5)); void mid;
    P.hip = [o.sway * c * cs, o.y - o.bob * c2, -.04 - o.sway * c * sn + o.hz]; const tw = o.twist * s * dir; P.pel = [o.lean * .75 * Math.cos(g) * dir * (back ? .5 : 1) + (back ? o.lean * .9 : 0), py + tw, -.05 * c - sn * .04]; P.chest = [o.lean * 1.5 + (back ? -.04 : 0) + .02 * c2, o.chest - tw * .8, .02 * c]; P.head = [o.look ?? o.lean * .35, 0, 0]; Object.assign(P, o.arms(ph, c, s)); return P;
  };
}
/** hands up in front of the chest, ready for anything */
const guard = (k = 1, low = 0) => (ph, c, s) => ({ hl: [.17, -.27 - low + .015 * c, .3 + .035 * s * k], hr: [-.2, -.31 - low - .015 * c, .24 - .035 * s * k], el: [.9, -1, -.35], er: [-.9, -1, -.45] });
/** arms swing against the legs. one: the right hand carries something */
const pump = (k = 1, one = 0) => (ph, c, s) => { const l = .5 - .5 * Math.sin(2 * PI * (ph - BEAT) + .35), r = 1 - l, h = (m, t, q) => [m * mix(.3, .13, t), mix(-.44, -.2, t) * (1 - .1 * q), mix(-.2, .34, t) * k + .04]; return { hl: h(1, l, 0), hr: one ? [-.24 + .03 * r, mix(-.4, -.27, r), mix(.02, .26, r)] : h(-1, r, 0), el: [.45, -.5, -1], er: [-.45, -.5, -1] }; };
/** walking relaxed */
const swing = (ph, c, s) => { const l = .5 - .5 * Math.sin(2 * PI * (ph - BEAT) + .3), h = (m, t) => [m * .23, -.44 + .06 * t, mix(-.08, .2, t)]; return { hl: h(1, l), hr: h(-1, 1 - l), el: [.5, -.6, -1], er: [-.5, -.6, -1] }; };

// ---------------------------------------------------------------- poses over time
const blend = (a, b, t) => typeof a === 'number' ? mix(a, b, t) : Array.isArray(a) ? a.map((x, i) => mix(x, b[i], t)) : a && typeof a === 'object' ? Object.fromEntries(Object.keys(a).map(k => [k, blend(a[k], b[k] ?? a[k], t)])) : t < .5 ? a : b;
/** L: [[moment 0..1, pose], ...]. every pose keeps what it does not say itself */
function keys(L) { let last = {}; const K = L.map(([t, p]) => [t, last = { ...last, ...p }]); for (const [, p] of K) for (const k in last) p[k] ??= last[k]; return u => { let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const [a, A] = K[i], [b, B] = K[i + 1]; return blend(A, B, sm(a, b, u)); }; }
const wave = (u, n = 1, at = 0) => Math.sin(2 * PI * (u * n + at));
const STAND = { hip: [.01, .925, -.045], pel: [.02, .28, 0], chest: [.05, .05, 0], head: [0, 0, 0], fl: [.17, .015, .17], fr: [-.16, .015, -.05], pl: 0, pr: 0, yl: .2, yr: -.55, hl: [.27, -.45, .1], hr: [-.27, -.45, .08], el: [.7, -.4, -1], er: [-.7, -.4, -1] };
const LOW = { hip: [0, .56, -.07], pel: [.3, .2, 0], chest: [.4, 0, 0], head: [.02, 0, 0], fl: [.17, .015, .3], fr: [-.17, .015, -.2], pl: 0, pr: .75, yl: .12, yr: -.3 };

/** the blueprint lies on the left hand, the pencil waits in the right one */
const PLAN = { ...STAND, chest: [.06, -.04, 0], head: [.08, .03, 0], hl: [.12, -.14, .4], hr: [-.33, -.12, .2], el: [.9, -1, -.1], er: [-1, -.8, -.4], wl: { t: [1, .25, .1], p: [-.1, .8, -.55] }, wr: { t: [.35, .7, .6], p: [.85, -.1, -.3] } };

const POSES = {
  stand: [4, u => ({ ...STAND, hip: [.01 + .006 * wave(u), .925 - .004 * wave(u, 1, .2), -.045], chest: [.05 + .018 * wave(u, 1, .1), .05 + .02 * wave(u, 1, .4), 0], head: [.01 * wave(u, 1, .3), .05 * wave(u, 1, .6), 0], hl: [.27, -.45 + .006 * wave(u, 1, .1), .1], hr: [-.27, -.45 + .006 * wave(u, 1, .1), .08], sl: .02 * wave(u, 1, .1), sr: .02 * wave(u, 1, .1) }), { fps: 24 }],
  crouch: [3.2, u => ({ ...LOW, hip: [.005 * wave(u), .56 - .005 * wave(u, 1, .2), -.07], chest: [.4 + .018 * wave(u, 1, .1), .02 * wave(u, 1, .4), 0], ...guard(0, .02)(0, wave(u, 1, .1), 0) }), { fps: 24 }],
  jump: [.5, keys([[0, { air: false, hip: [0, .8, -.05], pel: [.22, .1, 0], chest: [.28, 0, 0], head: [-.05, 0, 0], fl: [.13, .015, .12], fr: [-.13, .015, -.12], pl: 0, pr: .3, yl: .1, yr: -.15, hl: [.3, -.42, -.05], hr: [-.3, -.42, -.05], el: [.7, -.4, -1], er: [-.7, -.4, -1] }], [.3, { hip: [0, .96, -.02], pel: [.05, .05, 0], chest: [0, 0, 0], fl: [.12, .1, .1], fr: [-.12, .02, -.22], pl: .5, pr: .95, hl: [.3, -.12, .3], hr: [-.3, -.14, .3], el: [.9, -.8, -.4], er: [-.9, -.8, -.4] }], [1, { hip: [0, .92, 0], pel: [.12, .02, 0], chest: [.12, 0, 0], fl: [.14, .36, .3], fr: [-.13, .1, -.16], pl: .25, pr: .8, hl: [.36, -.1, .26], hr: [-.36, -.12, .24] }]]), { loop: false }],
  jump_fall: [.7, keys([[0, { air: false, hip: [0, .92, 0], pel: [.12, .02, 0], chest: [.12, 0, 0], head: [0, 0, 0], fl: [.14, .36, .3], fr: [-.13, .1, -.16], pl: .25, pr: .8, yl: .1, yr: -.15, hl: [.36, -.1, .26], hr: [-.36, -.12, .24], el: [.9, -.8, -.4], er: [-.9, -.8, -.4] }], [1, { hip: [0, .88, 0], pel: [.3, .05, 0], chest: [.34, 0, 0], head: [.1, 0, 0], fl: [.18, .26, .16], fr: [-.18, .2, -.3], pl: .5, pr: .95, hl: [.46, .02, .16], hr: [-.46, 0, .14], el: [.8, .1, -1], er: [-.8, .1, -1] }]]), { loop: false }],
  fall: [1.6, u => ({ hip: [.01 * wave(u), .88, 0], pel: [.3 + .03 * wave(u), .05 + .05 * wave(u, 1, .3), .03 * wave(u)], chest: [.34 + .03 * wave(u, 1, .4), .04 * wave(u, 1, .7), .04 * wave(u, 1, .2)], head: [.1, 0, 0], fl: [.18, .26 + .05 * wave(u, 1, .1), .16 + .06 * wave(u, 1, .35)], fr: [-.18, .2 + .05 * wave(u, 1, .6), -.3 + .06 * wave(u, 1, .85)], pl: .5 + .1 * wave(u), pr: .95 + .1 * wave(u, 1, .5), yl: .1, yr: -.15, hl: [.46 + .02 * wave(u, 2), .02 + .05 * wave(u, 1, .2), .16 + .05 * wave(u, 1, .45)], hr: [-.46, .05 * wave(u, 1, .7), .14 + .05 * wave(u, 1, .95)], el: [.8, .1, -1], er: [-.8, .1, -1] }), { fps: 30 }],
  land: [.55, keys([[0, { hip: [0, .8, -.03], pel: [.18, .1, 0], chest: [.22, .05, 0], head: [.05, 0, 0], fl: [.16, .015, .16], fr: [-.16, .015, -.08], pl: 0, pr: .25, yl: .15, yr: -.35, hl: [.42, -.15, .2], hr: [-.42, -.15, .18], el: [.8, -.2, -1], er: [-.8, -.2, -1] }], [.26, { hip: [0, .6, -.1], pel: [.42, .1, 0], chest: [.55, 0, 0], head: [.1, 0, 0], pr: .55, hl: [.38, -.4, .24], hr: [-.38, -.4, .2] }], [1, { ...STAND }]]), { loop: false }],
  slide: [1.2, u => ({ hip: [0, .34 + .006 * wave(u, 3), -.18], pel: [-.42, .5, .06], chest: [.02 + .015 * wave(u, 2), .1, .03 * wave(u)], head: [.05, 0, 0], fl: [.1, .07 + .012 * wave(u, 3, .2), .78], fr: [-.2, .02, .2], pl: -.55, pr: .1, yl: .15, yr: -.5, kl: .5, kr: -.35, hl: [.42, -.42 + .012 * wave(u, 2), -.1], hr: [-.26, -.3, .24], el: [.6, .1, -1], er: [-.9, -1, -.4] }), { fps: 30 }],
  dive: [2, u => ({ air: true, hip: [0, .93, 0], pel: [1.3 + .04 * wave(u), .06 * wave(u, 1, .2), .07 * wave(u, 1, .5)], chest: [1.12 + .05 * wave(u, 1, .3), .05 * wave(u, 1, .6), .06 * wave(u, 1, .7)], head: [.45, 0, 0], fl: [.26, .34 + .05 * wave(u, 2, .1), -.36], fr: [-.26, .36 + .05 * wave(u, 2, .6), -.34], pl: 1, pr: 1, yl: .2, yr: -.2, kl: .35, kr: -.35, hl: [.55, .12 + .04 * wave(u, 2, .2), .06 + .04 * wave(u, 1, .1)], hr: [-.55, .12 + .04 * wave(u, 2, .7), .06 + .04 * wave(u, 1, .6)], el: [1, .1, -.5], er: [-1, .1, -.5] }), { fps: 30 }],
  dive_down: [1.2, u => ({ air: true, hip: [0, .95, 0], pel: [2.15 + .02 * wave(u, 2), .05 * wave(u), 0], chest: [2.2 + .02 * wave(u, 2, .2), .04 * wave(u, 1, .4), .03 * wave(u)], head: [1.75, 0, 0], fl: [.09, -.09 + .02 * wave(u, 3), -.06], fr: [-.09, -.05 + .02 * wave(u, 3, .5), -.13], pl: 1.05, pr: 1.05, yl: 0, yr: 0, hl: [.3 + .012 * wave(u, 4), -.42, -.2], hr: [-.3, -.42 + .012 * wave(u, 4, .3), -.2], el: [.8, -.3, -1], er: [-.8, -.3, -1] }), { fps: 30 }],
  glide: [2.4, u => ({ air: true, hip: [0, .95, 0], pel: [.1 + .05 * wave(u), .05 * wave(u, 1, .3), .03 * wave(u, 1, .1)], chest: [.02 + .02 * wave(u, 1, .2), 0, .02 * wave(u)], head: [.12, 0, 0], fl: [.12, .11 + .03 * wave(u, 1, .2), .13 + .06 * wave(u, 1, .1)], fr: [-.12, .05 + .03 * wave(u, 1, .7), -.14 + .06 * wave(u, 1, .45)], pl: .55, pr: .75, yl: .1, yr: -.1, hl: [.27, .42, .06], hr: [-.27, .42, .06], el: [.8, -.4, -.5], er: [-.8, -.4, -.5] }), { fps: 30 }],
  plan: [3, u => ({ ...PLAN, hip: [.01 + .005 * wave(u), .925 - .004 * wave(u, 1, .2), -.045], chest: [.06 + .015 * wave(u, 1, .1), -.04 + .015 * wave(u, 1, .4), 0], hl: [.12, -.14 + .008 * wave(u, 1, .15), .4], hr: [-.33, -.12 + .01 * wave(u, 1, .3), .2 + .01 * wave(u, 1, .1)] }), { fps: 24 }],
  plan_equip: [.55, keys([[0, { ...PLAN, chest: [.14, .12, 0], hl: [.26, -.46, .06], hr: [-.27, -.46, .02] }], [.55, { chest: [.05, -.08, 0], hl: [.05, -.02, .45], hr: [-.2, -.22, .26] }], [1, { ...PLAN }]]), { loop: false }],
  plan_place: [.42, keys([[0, { ...PLAN }], [.3, { chest: [.12, .22, 0], hl: [.18, -.1, .34], hr: [-.12, .06, .5], wr: { t: [.2, .3, 1], p: [.9, -.3, -.1] } }], [.5, { chest: [.13, .26, 0], hl: [.18, -.1, .34], hr: [-.08, .02, .52], wr: { t: [.25, .1, 1], p: [.9, -.35, -.1] } }], [1, { ...PLAN }]]), { loop: false }],
  plan_edit: [1.6, u => ({ ...PLAN, chest: [.1, .03 * wave(u), 0], head: [.16, .03 * wave(u, 1, .1), 0], hl: [.13, -.12, .37], hr: [-.1 + .045 * Math.cos(2 * PI * u * 2), -.03 + .03 * wave(u, 3), .4 + .02 * wave(u, 2)] }), {}],
  plan_confirm: [.6, keys([[0, { ...PLAN, hr: [-.24, .02, .34] }], [.3, { chest: [.1, .06, 0], hr: [-.14, -.1, .4] }], [.62, { chest: [.03, -.12, 0], hr: [-.4, .14, .36] }], [1, { ...PLAN, hr: [-.24, .02, .34] }]]), { loop: false }],
  chop: [.9, keys([[0, { hip: [0, .87, -.04], pel: [.08, .1, 0], chest: [.12, -.1, 0], head: [.05, 0, 0], fl: [.17, .015, .2], fr: [-.17, .015, -.12], pl: 0, pr: .3, yl: .1, yr: -.4, hl: [.03, -.28, .34], hr: [-.17, -.2, .3], el: [.9, -.9, 0], er: [-1, -.8, -.2], wr: { t: [.15, .85, .5], p: [1, 0, -.1] } }], [.26, { hip: [-.03, .88, -.09], pel: [0, -.3, .03], chest: [-.1, -.85, .06], hl: [-.12, .02, .32], hr: [-.34, .12, .06], el: [.7, -.9, .3], er: [-1, .1, -.6], wr: { t: [-.35, .7, -.65], p: [.9, .1, -.4] } }], [.44, { hip: [.02, .8, .02], pel: [.2, .3, 0], chest: [.42, .3, -.04], pr: .6, hl: [.05, -.2, .42], hr: [-.08, -.14, .46], el: [.8, -1, 0], er: [-1, -.4, -.2], wr: { t: [.1, .05, 1], p: [1, -.25, 0] } }], [.62, { hip: [.03, .79, .02], pel: [.2, .45, 0], chest: [.4, .75, -.06], hl: [.24, -.38, .28], hr: [.06, -.36, .38], wr: { t: [.65, -.6, .5], p: [.7, .6, -.2] } }], [1, { hip: [0, .87, -.04], pel: [.08, .1, 0], chest: [.12, -.1, 0], pr: .3, hl: [.03, -.28, .34], hr: [-.17, -.2, .3], el: [.9, -.9, 0], er: [-1, -.8, -.2], wr: { t: [.15, .85, .5], p: [1, 0, -.1] } }]]), { loop: false }],
};
/** on hands and knees. move: 0 rests, 1 crawls */
const four = move => u => { const f = at => { const t = (u + at) % 1, D = .6, A = .42; return !move ? [0, 0] : t < D ? [A * (.5 - t / D), 0] : [A * (-.5 + sm(D, 1, t)), .07 * Math.sin(PI * (t - D) / (1 - D))]; }, [a, ah] = f(.25), [b, bh] = f(.75), w = wave(u); return { hip: [.02 * w * move, .47 + (move ? .008 * wave(u, 2) : .008 * w), -.32], pel: [1.18, 0, .05 * w * move], chest: [1.28 + (move ? 0 : .03 * w), .1 * w * move, 0], head: [.35 + (move ? 0 : .08 * w), 0, 0], fl: [.13, .1 + bh, -.86 + b * .8], fr: [-.13, .1 + ah, -.86 + a * .8], pl: 1.45, pr: 1.45, yl: 0, yr: 0, pole: [0, -1, .35], world: true, hl: [.22, .05 + ah, .3 + a], hr: [-.22, .05 + bh, .3 + b], el: [.4, .1, -1], er: [-.4, .1, -1], wl: { t: [-1, 0, .3], p: [0, -1, 0] }, wr: { t: [1, 0, .3], p: [0, -1, 0] } }; };

/** every move without a file, for one body. @returns { id: clip } */
export function madeMoves(sex) {
  const P = new Puppet(sex), out = {}, k = P.k, add = (id, [dur, pose, o]) => { out[id] = P.clip(dur, pose, o); }, steps = (id, o) => { add(id, [o.T, gait(o), o]); Object.assign(out[id], { speed: o.v, beat: BEAT }); void k; };
  for (const id in POSES) add(id, POSES[id]); for (const d of DIRS) {
    const a = ANGLE[d], back = Math.abs(a) > 1.75, side = Math.abs(Math.abs(a) - PI / 2) < .1; steps('jog_' + d, { a, T: .74, v: back ? 2.7 : side ? 3.3 : 3.5, D: back ? .42 : .34, H: back ? .13 : .2, y: .9, wide: .075, lean: .13, bob: .035, sway: .015, twist: .16, push: .8, kick: .55, arms: guard(1) });
    steps('walk_' + d, { a, T: .95, v: back ? 1.35 : 1.65, D: back ? .6 : .57, H: .09, y: .915, wide: .085, lean: .04, bob: .015, sway: .025, twist: .1, arms: swing, late: 0 }); steps('crouch_' + d, { a, T: 1.1, v: back ? 1.4 : 1.7, D: .58, H: .11, y: .63, wide: .13, lean: .3, bob: .015, sway: .025, twist: .1, look: .02, arms: guard(.5, .02) });
  }
  const run = { a: 0, T: .58, v: 5.5, D: .28, H: .27, y: .87, wide: .05, lean: .32, bob: .03, sway: .012, twist: .26, push: 1, kick: .75, strike: -.12, follow: .6, look: .08 }; steps('sprint', { ...run, arms: pump(1) }); steps('sprint_pistol', { ...run, arms: pump(1, 1) });
  const carry = (l, r, t) => (ph, c, s) => ({ hl: [l[0] + .03 * s, l[1] + .012 * c, l[2] + .03 * s], hr: [r[0] + .03 * s, r[1] + .012 * c, r[2] + .02 * s], el: [.8, -1, -.3], er: [-1, -.6, -.5], wr: { t: [t[0], t[1] + .06 * c, t[2] + .05 * s], p: [.75, -.1, .5] } }); steps('sprint_ar', { ...run, arms: carry([.18, -.24, .3], [-.13, -.31, .16], [.1, 1, .25]) }); steps('sprint_shotgun', { ...run, arms: carry([.14, -.2, .34], [-.15, -.33, .14], [.1, 1, .3]) });
  steps('step', { a: 0, T: .8, v: .02, D: .6, H: .06, y: .905, wide: .12, lean: .05, bob: .008, sway: .025, twist: .02, push: .4, strike: 0, kick: .1, arms: swing }); add('downed', [2.6, four(0), { fps: 24 }]); add('crawl', [1.1, four(1), {}]); Object.assign(out.crawl, { speed: .42 / .6 / 1.1, beat: 0 }); return out;
}

// ---------------------------------------------------------------- moves from files
/** finds out how fast a step goes over the ground, which way, and when the left foot stands in the middle of it. then every cycle is turned to the same beat */
export function gauge(c, sex) {
  const P = new Puppet(sex), n = c.frames - 1, S = { l: [], r: [] }; for (let i = 0; i < n; i++) { const { X } = P.read(c, i); for (const s of 'lr') S[s].push([X['ball_' + s], X['foot_' + s]]); } const dt = c.dur / n, low = s => Math.min(...S[s].map(q => q[0].y)), sum = new V(), list = []; let beat = 0; for (const s of 'lr') {
    const lo = low(s), on = S[s].map(q => q[0].y < lo + .022 && q[1].y < lo + .2); let x = 0, y = 0; on.forEach((v, i) => { if (!v) return; x += Math.cos(2 * PI * i / n); y += Math.sin(2 * PI * i / n); const j = (i + 1) % n; if (on[j]) list.push(S[s][j][0].clone().sub(S[s][i][0]).setY(0).divideScalar(-dt)); }); if (s === 'l') beat = (Math.atan2(y, x) / (2 * PI) + 1) % 1;
  }
  list.sort((a, b) => a.length() - b.length()); const core = list.slice(Math.floor(list.length * .35), Math.ceil(list.length * .9)); for (const v of core) sum.add(v); sum.divideScalar(core.length || 1); return { speed: sum.length(), dir: Math.atan2(sum.x, sum.z), beat };
}
/** the same moves n frames later */
function shift(c, by) { const n = c.frames - 1, k = ((Math.round(by * n) % n) + n) % n, roll = (v, w) => { const o = new Float32Array(v.length); for (let i = 0; i <= n; i++) { const j = (i + k) % n; for (let x = 0; x < w; x++) o[i * w + x] = v[j * w + x]; } return o; }; for (const b in c.rot) if (c.rot[b].length > 4) { c.rot[b] = roll(c.rot[b], 4); smoothSigns(c.rot[b]); } c.pelvis = roll(c.pelvis, 3); return c; }
/** left becomes right */
export function mirrored(c, sex) {
  const P = new Puppet(sex), n = c.frames, rot = {}, pelvis = new Float32Array(c.pelvis.length), other = b => b.replace(/_(l|r)$/, (_, s) => s === 'l' ? '_r' : '_l'); for (const b of P.names) rot[b] = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const { W, X } = P.read(c, i), N = {}; for (const b of P.bones) { const u = b.name, o = other(u), par = P.T[u].par, d = W[o].clone().multiply(P.T[o].q.clone().invert()); N[u] = u === 'root' ? W.root.clone() : new Q(d.x, -d.y, -d.z, d.w).multiply(P.T[u].q); if (rot[u]) (par ? N[par].clone().invert().multiply(N[u]) : N[u].clone()).normalize().toArray(rot[u], i * 4); } const h = X.pelvis; h.x *= -1; h.sub(P.T.root.p).applyQuaternion(P.rootInv).toArray(pelvis, i * 3); }
  for (const b of P.names) smoothSigns(rot[b]); return { ...c, rot, pelvis, times: c.times.slice() };
}
/** the ends of a loop that do not meet are drawn together */
function close(c) { const n = c.frames, e = Math.min(24, n >> 2), A = new Q(), B = new Q(); let gap = 0; for (const b in c.rot) gap = Math.max(gap, A.fromArray(c.rot[b], 0).angleTo(B.fromArray(c.rot[b], (n - 1) * 4))); if (gap < .03) return c; for (let j = 0; j < e; j++) { const i = n - e + j, w = sm(0, 1, (j + 1) / e); for (const b in c.rot) { A.fromArray(c.rot[b], i * 4); B.fromArray(c.rot[b], 0); A.slerp(B, w).toArray(c.rot[b], i * 4); } for (let x = 0; x < 3; x++) c.pelvis[i * 3 + x] += (c.pelvis[x] - c.pelvis[i * 3 + x]) * w; } for (const b in c.rot) smoothSigns(c.rot[b]); return c; }
/** a clip out of a file (retarget.js) gets ready for its place */
export function settle(id, c, sex) { const S = SLOTS.find(s => s.id === id); c = { ...c }; if (S.kind === 'loop') close(c); if (S.kind === 'cycle') { const g = gauge(c, sex); shift(c, g.beat - BEAT); Object.assign(c, { speed: Math.max(.05, g.speed), dir: g.dir, beat: BEAT }); } c.loop = S.kind !== 'once'; c.own = true; return c; }

const MADE = {}, HALF = /^(clavicle|upperarm|lowerarm|hand)/, PAIR = { e: 'w', w: 'e', ne: 'nw', nw: 'ne', se: 'sw', sw: 'se' };
/** clip a with the arms of clip b */
function lend(a, b) { const n = a.frames, rot = { ...a.rot }; for (const k in rot) if (HALF.test(k)) { const v = rot[k] = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let x = 0; x < 4; x++) v[i * 4 + x] = b.rot[k][Math.round(i / (n - 1) * (b.frames - 1)) * 4 + x]; } return { ...a, rot }; }
/** the same gesture, starting from another pose: clip c moves away from its moment at, so does the answer from moment i of clip b */
function from(b, i, c, at) { const n = c.frames, rot = {}, A = new Q(), B = new Q(), D = new Q(), pelvis = new Float32Array(n * 3); for (const k in c.rot) { const s = b.rot[k], v = c.rot[k], o = rot[k] = new Float32Array(n * 4); if (!s) { o.set(v.length > 4 ? v : Array.from(o, (_, x) => v[x % 4])); continue; } A.fromArray(s, s.length > 4 ? i * 4 : 0); B.fromArray(v, v.length > 4 ? at * 4 : 0).invert(); for (let f = 0; f < n; f++) D.fromArray(v, v.length > 4 ? f * 4 : 0).premultiply(B).premultiply(A).normalize().toArray(o, f * 4); } for (let f = 0; f < n; f++) for (let x = 0; x < 3; x++) pelvis[f * 3 + x] = b.pelvis[i * 3 + x]; return { ...c, rot, pelvis }; }
/** puts the whole set into the game: files where there are some, own moves everywhere else. files: { m: { slot: clip }, f: {...} } */
export function install(files = {}) {
  for (const sex of ['m', 'f']) {
    const made = MADE[sex] ??= madeMoves(sex), F = files[sex] || {}, all = { ...made, ...F };
    // one side is there, the other is not: the same steps the other way round
    for (const id in F) { const m = /^(jog|walk|crouch)_(\w+)$/.exec(id), o = m && PAIR[m[2]] && `${m[1]}_${PAIR[m[2]]}`; if (o && !F[o]) all[o] = { ...settle(o, mirrored(F[id], sex), sex), own: 'half' }; }
    // a sprint without the right arms takes them from here
    if (F.sprint) for (const id of ['sprint_ar', 'sprint_shotgun', 'sprint_pistol']) if (!F[id]) all[id] = { ...lend(F.sprint, made[id]), own: 'half' };
    // files are made for somebody with a rifle: with the pickaxe or empty hands the arms swing
    for (const id in F) if (/^(jog|walk|crouch)_/.test(id)) all[id + '_free'] = lend(F[id], made[id]); for (const id in all) if (all[id].own === 'half' && /^(jog|walk|crouch)_\w+$/.test(id) && !/free/.test(id)) all[id + '_free'] = lend(all[id], made[id]);
    // the blueprint: what is missing starts out of the pose in which the files hold it
    const E = F.plan_equip, K = F.plan_confirm || F.plan_edit, hold = F.plan ? [F.plan, 0] : E ? [E, E.frames - 1] : K ? [K, 0] : null; if (hold) for (const id of ['plan', 'plan_equip', 'plan_place', 'plan_edit', 'plan_confirm']) if (!F[id]) all[id] = { ...from(...(/edit|confirm/.test(id) && K ? [K, 0] : hold), made[id], id === 'plan_equip' ? made[id].frames - 1 : 0), own: 'half' };
    { const P = new Puppet(sex); all.plan = { ...all.plan, pel: P.read(all.plan, 0).W.pelvis.multiply(P.T.pelvis.q.clone().invert()) }; }
    const C = anims[sex].clips; for (const id in C) if (id.startsWith('t:')) delete C[id]; for (const id in all) C['t:' + id] = { ...all[id], steps: [0] }; anims[sex].moves = true;
  }
  forgetMoves(); return anims;
}
