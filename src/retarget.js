// Puts a dance from an animation file on our characters, whoever it was made for: FBX (Mixamo), GLB or BVH (motion capture). Only loaded when custom/emotes.json asks for a file.
import * as THREE from 'three';
import { makeRig } from './models/body.js';
import { anims } from './assets.js';
import { open3d } from './files3d.js';

const FPS = 30, V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, Y = new V(0, 1, 0), LONGEST = 40;
/** the bones of both skeletons in one language: 'thigh_l' and so on */
const PART = [['clavicle', /^(clavicle|collar(bone)?)\d*$/], ['shoulder', /^(shoulder|shldr)(bend)?\d*$/], ['lowerarm', /^(forearm|lowerarm|elbow)(bend)?\d*$/], ['upperarm', /^(arm|upperarm|uparm)(bend)?\d*$/], ['hand', /^(hand|wrist)$/], ['thigh', /^(upleg|upperleg|thigh|hip)(bend)?$/], ['calf', /^(leg|lowerleg|calf|shin|knee)$/], ['foot', /^(foot|ankle)$/], ['ball', /^(toebase|toes?|ball)0?$/]];
const FINGERS = { thumb: 'thumb', index: 'index', mid: 'middle', middle: 'middle', ring: 'ring', pinky: 'pinky', little: 'pinky', finger0: 'thumb', finger1: 'index', finger2: 'middle', finger3: 'ring', finger4: 'pinky' };
/** 'arm left shoulder 2', 'leg right knee', 'root hips': how the files of one posing program call them */
const POSER = { 'shoulder 1': 'clavicle', 'shoulder 2': 'upperarm', elbow: 'lowerarm', wrist: 'hand', thigh: 'thigh', knee: 'calf', ankle: 'foot', toes: 'ball' }, WHOLE = { 'root hips': 'pelvis', 'head neck lower': 'neck', 'head neck upper': 'Head' };
function poser(raw) { const t = raw.toLowerCase().replace(/[ _.-]+/g, ' ').trim(), m = /^(arm|leg) (left|right) (.+)$/.exec(t); if (!m) return WHOLE[t] || null; const s = '_' + m[2][0], f = /^finger ([1-5]) ?([abc])$/.exec(m[3]); return f ? `${['thumb', 'index', 'middle', 'ring', 'pinky'][f[1] - 1]}_0${'abc'.indexOf(f[2]) + 1}${s}` : POSER[m[3]] ? POSER[m[3]] + s : null; }
function nameOf(raw) {
  const known = poser(raw); if (known) return known;
  const tidy = raw.replace(/^.*[:|]/, '').replace(/^mixamorig\d*/i, '').replace(/^(j_bip_c|j_bip|bip\d*|def|org|jnt|bone|cc_base)[ _.-]+/i, '').replace(/\.\d{3}$/, ''); let m, side = null;
  if (/thumb|index|mid|ring|pinky|little|finger/i.test(tidy)) { if (/meta|twist|tip|end|nub|leaf/i.test(tidy)) return null; const [s, r] = sideOf(tidy); if (!s) return null; if ((m = /^finger([0-4])([12]?)$/.exec(r))) return `${FINGERS['finger' + m[1]]}_0${+m[2] + 1}_${s}`; return (m = /^(?:hand|f)?(thumb|index|middle|mid|ring|pinky|little)(?:finger)?(?:0*([123])|0)$/.exec(r)) ? `${FINGERS[m[1]]}_0${m[2] || 0}_${s}` : null; }
  const [sd, rest] = sideOf(tidy.replace(/[ _.-]?0*1$/, '')); side = sd; if (side) { const p = PART.find(q => q[1].test(rest)); return p ? `${p[0]}_${side}` : null; }
  return /^(hips?|pelvis)$/.test(rest) ? 'pelvis' : /^head$/.test(rest) ? 'Head' : /^neck(twist|lower|upper)?\d*$/.test(rest) ? 'neck' : /^(spine|chest|upperchest|torso|abdomen|lowerback|waist)(base|lower|mid|middle|upper|top)?\d*$/.test(rest) ? 'spine' : null;
}
/** 'LeftArm', 'arm.L', 'L_Arm' and 'lArm' -> ['l', 'arm'] */
function sideOf(s) {
  const l = s.toLowerCase(); let m, side = null, rest = l;
  if ((m = /^(left|right)[ _.-]?(.+)$/.exec(l)) || (m = /^(.+?)[ _.-]?(left|right)$/.exec(l))) { side = /^(left|right)$/.test(m[1]) ? m[1] : m[2]; rest = side === m[1] ? m[2] : m[1]; } else if ((m = /^([lr])[ _.-](.+)$/.exec(l)) || (m = /^(.+?)[ _.-]([lr])$/.exec(l))) { side = m[1].length === 1 ? m[1] : m[2]; rest = m[1].length === 1 ? m[2] : m[1]; } else if ((m = /^([lr])([A-Z].+)$/.exec(s))) { side = m[1]; rest = m[2].toLowerCase(); }
  return [side && side[0], rest.replace(/[ _.-]/g, '')];
}
/** which bone of the file moves which of ours. the back can have any number of bones: they are spread over our three */
export function pair(root) {
  const map = {}, all = []; let spine = [], neck = null; const called = o => o.userData.name || o.userData.originalName || o.name; root.traverse(o => { if (!o.isMesh && !o.isLight && !o.isCamera && called(o)) all.push(o); });
  // some websites number every bone: 'LeftArm_012'
  const bones = all.filter(o => o.isBone), plain = new Map(all.map(o => [o, called(o)])); for (let k = 0; k < 3; k++) { /* ... and files that went through two of them twice: 'thigh_l_0228_371' */ if (bones.length < 10 || new Set(bones.map(o => /_(\d+)$/.exec(plain.get(o))?.[1]).filter(Boolean)).size <= bones.length * .7) break; for (const o of all) plain.set(o, plain.get(o).replace(/_\d+$/, '')); }
  for (const o of all) { const n = nameOf(plain.get(o)); if (!n) continue; if (n === 'spine') spine.push(o); else if (n === 'neck') neck ||= o; else map[n] ||= o; } const under = (o, top) => { for (let p = o; p; p = p.parent) if (p === top) return true; return false; };
  // only what lies between hip and head is the back, a plate of armour is not
  const top = map.Head || neck; if (top && spine.some(b => under(top, b))) spine = spine.filter(b => under(top, b)); if (!map.pelvis && spine.length > 2) map.pelvis = spine.shift(); if (!map.Head && !neck && spine.length === 6) { map.Head = spine[5]; neck = spine[3]; spine.length = 3; } if (neck) map.neck_01 = neck;
  // fingers that are counted from 0. if there is a 3 as well, the 0 is the bone inside the palm
  for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const s of ['_l', '_r']) { const k = i => `${f}_0${i}${s}`, o = map[k(0)]; delete map[k(0)]; if (o && !map[k(3)]) { for (const i of [3, 2]) if (map[k(i - 1)]) map[k(i)] = map[k(i - 1)]; map[k(1)] = o; } }
  for (const s of ['_l', '_r']) { const o = map['shoulder' + s]; delete map['shoulder' + s]; if (o) { if (!map['upperarm' + s]) map['upperarm' + s] = o; else map['clavicle' + s] ||= o; } }
  if (spine.length) { map.spine_03 = spine.at(-1); if (spine.length > 1) map.spine_01 = spine[0]; if (spine.length > 2) map.spine_02 = spine[Math.floor((spine.length - 1) / 2)]; }
  const miss = ['pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'].filter(k => !map[k]); if (miss.length) throw new Error((bones.length ? 'its skeleton is not a person I know' : 'it has no skeleton') + ' (missing: ' + miss.join(', ').replace(/_l/g, ' left').replace(/_r/g, ' right') + ')'); return map;
}
export async function readFile(buf, name) {
  const { root, clips } = await open3d(buf, name, { moves: true });
  if (!clips?.length) throw new Error('there is no animation in it'); return { root, clips, clip: clips.reduce((a, b) => b.duration * b.tracks.length > a.duration * a.tracks.length ? b : a) };
}
const pos = o => new V().setFromMatrixPosition(o.matrixWorld), rot = o => { const q = new Q(); o.matrixWorld.decompose(new V(), q, new V()); return q; };
/** where the bones are while nobody moves: from the skin if there is one, because exported files often start in the first pose of the dance */
function restOf(root, map) {
  root.updateMatrixWorld(true); const W = {}, bind = new Map(); root.traverse(o => { if (o.isSkinnedMesh) o.skeleton.bones.forEach((b, i) => { if (!bind.has(b)) bind.set(b, o.bindMatrix.clone().multiply(o.skeleton.boneInverses[i].clone().invert())); }); });
  const read = C => { for (const k in map) { const m = C ? C.clone().multiply(bind.get(map[k])) : map[k].matrixWorld, p = new V(), q = new Q(); m.decompose(p, q, new V()); W[k] = { p, q }; } return W; }; if (!Object.values(map).every(b => bind.has(b))) return read();
  // the skin may be written in other units or turned against the bones: take the frame in which it looks most like the bones
  const marks = () => { const a = map.neck_01 ? 'neck_01' : 'upperarm_l', u = W[a].p.clone().sub(W.pelvis.p), l = W.thigh_l.p.clone().sub(W.thigh_r.p); return [W.thigh_l.p.distanceTo(W.calf_l.p), u.normalize(), l.normalize()]; }; read(); const [d0, u0, l0] = marks(); let top = map.pelvis; while (top.parent?.isBone) top = top.parent; let best = null, least = 1e9;
  const frames = [new M(), top.parent?.matrixWorld]; root.traverse(o => { if (o.isSkinnedMesh) frames.push(o.matrixWorld); }); for (const C of frames) { if (!C) continue; read(C); const [d, u, l] = marks(), e = Math.abs(Math.log(Math.max(1e-6, d) / Math.max(1e-6, d0))) * 3 + u.angleTo(u0) + l.angleTo(l0) * .6; if (e < least - 1e-3) { least = e; best = C; } } return read(best);
}
const NEXT = b => ({ clavicle: 'upperarm', upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot', foot: 'ball' })[b.slice(0, -2)];

/** a weapon that a file moves as well: how it is turned (seen from the first moment, in which it points ahead), where it is seen from between the shoulders, and where both hands are, seen from the weapon */
function holds(gun, map, F, first) { const r = F.clone().multiply(rot(gun)), r0 = first ? first.r : r.clone().invert(), q = r.clone().multiply(r0), g = pos(gun), b = q.clone().invert(), see = p => p.sub(g).applyQuaternion(F).applyQuaternion(b); return { r: r0, q, s: g.clone().sub(pos(map.upperarm_l).add(pos(map.upperarm_r)).multiplyScalar(.5)).applyQuaternion(F), hand: [see(pos(map.hand_r)), see(pos(map.hand_l))] }; }
/** -> gun: for every picture the place of the right hand's grip, the turn of the weapon, and whether the right and the left hand are on it. mag: which hand changes the magazine, and from when to when (0 to 1) */
function grips(L, from, to, end) {
  const n = L.length, k = to / from, gun = new Float32Array(n * 9), rest = L[end ? n - 1 : 0].hand, off = (i, h) => L[i].hand[h].distanceTo(rest[h]) / from, spot = rest[0].clone().add(new V(0, -.1, .25).multiplyScalar(from)), away = h => Math.max(...L.map((_, i) => off(i, h))), side = away(1) > away(0) ? 1 : 0, d = L.map(s => s.hand[side].distanceTo(spot) / from);
  L.forEach((s, i) => { rest[0].clone().applyQuaternion(s.q).add(s.s).multiplyScalar(k).toArray(gun, i * 9); s.q.toArray(gun, i * 9 + 3); for (const h of [0, 1]) { const t = Math.min(1, Math.max(0, (off(i, h) - .05) / .1)); gun[i * 9 + 7 + h] = 1 - t * t * (3 - 2 * t); } }); for (let i = 1; i < n; i++) { let c = 0; for (let x = 3; x < 7; x++) c += gun[i * 9 + x] * gun[i * 9 - 9 + x]; if (c < 0) for (let x = 3; x < 7; x++) gun[i * 9 + x] *= -1; }
  let far = 0; for (let i = 0; i < n * .75; i++) if (d[i] > d[far]) far = i; let a = 0, b = n - 1; for (let i = 0; i <= far; i++) if (d[i] <= d[a]) a = i; const near = Math.min(...d.slice(far)); for (let i = far; i < n; i++) if (d[i] < near + .04) { b = i; break; } return { gun, mag: !end && away(side) > .3 && a < far && b > far ? [side, a / (n - 1), b / (n - 1)] : null };
}

/** o: { from, to: seconds of the file, speed, loop, turn: degrees, move: 'ground' or 'air' for steps instead of a dance: they keep their direction, their place and their beat }. @returns { m, f }: one clip for each body, in the layout of assets.js */
export function retarget({ root, clip }, o = {}) {
  const map = pair(root); for (const k in map) if (/^(thumb|index|middle|ring|pinky)_/.test(k)) delete map[k]; const R0 = restOf(root, map), from = Math.min(o.from || 0, clip.duration), to = Math.min(o.to || clip.duration, clip.duration), speed = o.speed || 1, len = Math.min(LONGEST, (to > from ? to : clip.duration) - (to > from ? from : 0)), start = to > from ? from : 0, n = Math.max(2, Math.round(len / speed * (o.move ? 48 : FPS)) + 1), dur = len / speed;
  // which way is up and forward in the file
  const up0 = (R0.neck_01 || R0.Head || R0.spine_03 || R0.upperarm_l).p.clone().sub(R0.pelvis.p), ax = ['x', 'y', 'z'].reduce((a, b) => Math.abs(up0[b]) > Math.abs(up0[a]) ? b : a), up = new V(); up[ax] = Math.sign(up0[ax]); const left = R0.thigh_l.p.clone().sub(R0.thigh_r.p).addScaledVector(up, -R0.thigh_l.p.clone().sub(R0.thigh_r.p).dot(up)).normalize(), fwd = left.clone().cross(up), F = new Q().setFromRotationMatrix(new M().makeBasis(left, up, fwd)).invert();
  // the whole dance in the file, as turns away from the resting pose
  const mix = new THREE.AnimationMixer(root); mix.clipAction(clip).play(); const D = {}, P = [], keys = Object.keys(map), Fi = F.clone().invert(), inv = {}; for (const k of keys) { D[k] = []; inv[k] = R0[k].q.clone().invert(); } const gun = o.gun && map.hand_l && map.hand_r && root.getObjectByName('weapon_r'), held = []; let ahead = null; if (gun && o.gun === 'end') { mix.setTime(Math.min(clip.duration - 1e-4, start + len)); root.updateMatrixWorld(true); ahead = holds(gun, map, F); }
  for (let i = 0; i < n; i++) { mix.setTime(Math.min(clip.duration - 1e-4, start + i / (n - 1) * len)); root.updateMatrixWorld(true); for (const k of keys) D[k].push(F.clone().multiply(rot(map[k])).multiply(inv[k]).multiply(Fi)); P.push(pos(map.pelvis).applyQuaternion(F)); if (gun) held.push(holds(gun, map, F, ahead || held[0])); } mix.stopAllAction();   // back to how it was: the next animation of the file starts from there
  // it starts facing the camera
  const face = new V(); if (!o.move) for (let i = 0; i < Math.min(n, 8); i++) face.add(new V(0, 0, 1).applyQuaternion(D.pelvis[i]).setY(0)); const yaw = new Q().setFromAxisAngle(Y, (o.move ? 0 : -Math.atan2(face.x, face.z)) + (o.turn || 0) * Math.PI / 180); for (const k of keys) for (const q of D[k]) q.premultiply(yaw); for (const p of P) p.applyQuaternion(yaw);
  // it stays on the spot: no walking away, and never more than a big step from the middle
  const a = P[0].clone(), z = P[n - 1].clone(), mid = new V(), base = o.move && R0.pelvis.p.clone().applyQuaternion(F); if (base) { const go = Math.hypot(z.x - a.x, z.z - a.z) > .25 * base.y; P.forEach((p, i) => { const t = go ? i / (n - 1) : 0; p.x -= base.x + (z.x - a.x) * t; p.z -= base.z + (z.z - a.z) * t; }); } else P.forEach((p, i) => { const t = i / (n - 1); p.x -= a.x + (z.x - a.x) * t; p.z -= a.z + (z.z - a.z) * t; mid.add(p); }); mid.multiplyScalar(base ? 0 : 1 / n); let far = 0; for (const p of P) { p.x -= mid.x; p.z -= mid.z; far = Math.max(far, Math.hypot(p.x, p.z)); }
  const legS = R0.thigh_l.p.distanceTo(R0.calf_l.p) + (R0.foot_l ? R0.calf_l.p.distanceTo(R0.foot_l.p) : 0), out = {};
  for (const sex of ['m', 'f']) {
    const bones = makeRig(sex), id = {}, idle = anims[sex].clips.idle; bones[0].updateMatrixWorld(true); bones.forEach(b => { id[b.name] = b; }); const T0 = {}; for (const b of bones) T0[b.name] = { p: pos(b), q: rot(b) };
    const legT = T0.thigh_l.p.distanceTo(T0.calf_l.p) + (R0.foot_l ? T0.calf_l.p.distanceTo(T0.foot_l.p) : 0), k = legT / Math.max(1e-6, legS), squeeze = o.move ? 1 : Math.min(1, .8 / Math.max(1e-6, far * k)), fix = {};
    // arms that rest pointing down in the file rest pointing sideways here: this is the turn between the two
    for (const b of keys) { const c = NEXT(b), q = new Q(); if (c) { const s = c + b.slice(-2); if (map[s]) { const ds = R0[s].p.clone().sub(R0[b].p).applyQuaternion(F).normalize(), dt = T0[s].p.clone().sub(T0[b].p).normalize(); q.setFromUnitVectors(dt, ds); } } fix[b] = q; } for (const s of 'lr') { if (fix['hand_' + s]) fix['hand_' + s].copy(fix['lowerarm_' + s]); if (fix['ball_' + s] && fix['foot_' + s]) fix['ball_' + s].copy(fix['foot_' + s]); }
    const names = anims[sex].bones, tr = {}, W = {}, Pw = {}, pelvis = new Float32Array(n * 3), low = []; for (const b of names) tr[b] = new Float32Array(n * 4); const rootQ = new Q().fromArray(idle.rot.root || bones[0].quaternion.toArray()), rootInv = rootQ.clone().invert(), body = [];
    for (let i = 0; i < n; i++) {
      let least = 9; const hip = new V(P[i].x * k * squeeze, P[i].y * k, P[i].z * k * squeeze); body.push(hip);
      for (const b of bones) {
        const u = b.name, par = b.parent?.isBone ? b.parent.name : null, loc = names.includes(u) ? new Q().fromArray(idle.rot[u]) : b.quaternion; W[u] ||= new Q(); Pw[u] ||= new V();
        if (map[u]) W[u].copy(D[u][i]).multiply(fix[u]).multiply(T0[u].q); else if (par) W[u].copy(W[par]).multiply(loc); else W[u].copy(loc);
        if (u === 'pelvis') Pw[u].copy(hip); else if (par) Pw[u].copy(b.position).applyQuaternion(W[par]).add(Pw[par]); if (tr[u]) { const q = par ? W[par].clone().invert().multiply(W[u]) : W[u].clone(); q.normalize().toArray(tr[u], i * 4); }
      }
      for (const [u, r] of [['foot_l', T0.foot_l.p.y], ['foot_r', T0.foot_l.p.y], ['ball_l', T0.ball_l.p.y], ['ball_r', T0.ball_l.p.y], ['hand_l', .05], ['hand_r', .05], ['Head', .02], ['pelvis', .12], ['calf_l', .06], ['calf_r', .06]]) least = Math.min(least, Pw[u].y - r); low.push(least);
    }
    // the lowest moments touch the floor
    const floor = o.move === 'air' ? 0 : [...low].sort((x, y) => x - y)[Math.floor(n * .04)]; for (let i = 0; i < n; i++) { const p = body[i]; if (o.move !== 'air') p.y -= floor + Math.min(0, low[i] - floor) * .6; p.sub(T0.root.p).applyQuaternion(rootInv).toArray(pelvis, i * 3); }
    // the last moments lead back to the first
    if (o.loop !== false && !o.move && n > 24) { const e = 9, A = new Q(), B = new Q(); for (let j = 0; j < e; j++) { const i = n - e + j, t = (j + 1) / e, w = t * t * (3 - 2 * t); for (const b of names) { A.fromArray(tr[b], i * 4); B.fromArray(tr[b], 0); A.slerp(B, w).toArray(tr[b], i * 4); } for (let x = 0; x < 3; x++) pelvis[i * 3 + x] += (pelvis[x] - pelvis[i * 3 + x]) * w; } }
    for (const b of names) { const v = tr[b]; for (let i = 1; i < n; i++) if (v[i * 4] * v[i * 4 - 4] + v[i * 4 + 1] * v[i * 4 - 3] + v[i * 4 + 2] * v[i * 4 - 2] + v[i * 4 + 3] * v[i * 4 - 1] < 0) for (let x = 0; x < 4; x++) v[i * 4 + x] *= -1; }
    const arm = T => T.upperarm_r.p.distanceTo(T.lowerarm_r.p) + T.lowerarm_r.p.distanceTo(T.hand_r.p);
    out[sex] = { ...(gun ? grips(held, arm(R0), arm(T0), !!ahead) : {}), dur, frames: n, loop: o.loop !== false, times: Float32Array.from({ length: n }, (_, i) => i / (n - 1) * dur), rot: tr, pelvis };
  }
  return out;
}
/** moves that are in the game already: one dance at another speed, or several one after the other */
export function medley(list, o = {}) {
  const speed = o.speed || 1, out = {}; for (const sex of ['m', 'f']) {
    const pack = anims[sex], L = list.map(c => pack.clips[c]), n = L.reduce((s, c) => s + c.frames, 0) - (L.length - 1), rot = {}, pelvis = new Float32Array(n * 3), times = new Float32Array(n); let at = 0, t = 0;
    L.forEach((c, j) => { const skip = j ? 1 : 0; for (let f = skip; f < c.frames; f++) { times[at + f - skip] = (t + c.times[f]) / speed; for (let x = 0; x < 3; x++) pelvis[(at + f - skip) * 3 + x] = c.pelvis[f * 3 + x]; } for (const b of pack.bones) { const v = rot[b] ||= new Float32Array(n * 4), s = c.rot[b]; for (let f = skip; f < c.frames; f++) for (let x = 0; x < 4; x++) v[(at + f - skip) * 4 + x] = s[s.length > 4 ? f * 4 + x : x]; } at += c.frames - skip; t += c.dur; });
    // soft joints between two dances
    let cut = 0; const A = new Q(), B = new Q(), e = 8; for (let j = 1; j < L.length; j++) { cut += L[j - 1].frames - (j > 1 ? 1 : 0); for (let i = 0; i < e && cut + i < n; i++) { const w = 1 - (i + 1) / (e + 1), k = w * w * (3 - 2 * w); for (const b of pack.bones) { A.fromArray(rot[b], (cut + i) * 4); B.fromArray(rot[b], (cut - 1) * 4); A.slerp(B, k).toArray(rot[b], (cut + i) * 4); } for (let x = 0; x < 3; x++) pelvis[(cut + i) * 3 + x] += (pelvis[(cut - 1) * 3 + x] - pelvis[(cut + i) * 3 + x]) * k; } }
    out[sex] = { dur: t / speed, frames: n, loop: true, times, rot, pelvis };
  }
  return out;
}
