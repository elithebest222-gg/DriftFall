// Movements out of Unity: .anim files for people ("humanoid"), on their own or in a .unitypackage. Such a file has no bones. It says how far every muscle is stretched, from -1 to 1,
// and where the middle of the body is. Here a plain person in a T-pose gets those muscles, and what comes out is a skeleton with an animation like from any other file (retarget.js goes on from there).
import * as THREE from 'three';

const V = THREE.Vector3, Q = THREE.Quaternion, RAD = Math.PI / 180, v = (x, y, z) => new V(x, y, z);
/** the person: every bone, what it hangs on, where it is in the T-pose (metres, facing +z, left is +x), and how heavy it is */
const MAN = [['pelvis', null, 0, .97, 0, 12], ['spine_01', 'pelvis', 0, 1.06, 0, 2.5], ['spine_02', 'spine_01', 0, 1.18, 0, 12], ['spine_03', 'spine_02', 0, 1.32, 0, 12], ['neck_01', 'spine_03', 0, 1.51, 0, 1], ['Head', 'neck_01', 0, 1.6, .01, 4],
  ...['l', 'r'].flatMap(s => { const m = s === 'l' ? 1 : -1; return [['clavicle_' + s, 'spine_03', .03 * m, 1.46, 0, .5], ['upperarm_' + s, 'clavicle_' + s, .17 * m, 1.46, 0, 2], ['lowerarm_' + s, 'upperarm_' + s, .44 * m, 1.46, 0, 1.5], ['hand_' + s, 'lowerarm_' + s, .69 * m, 1.46, 0, .5], ['thigh_' + s, 'pelvis', .095 * m, .93, 0, 10], ['calf_' + s, 'thigh_' + s, .095 * m, .5, 0, 4], ['foot_' + s, 'calf_' + s, .095 * m, .08, 0, .8], ['ball_' + s, 'foot_' + s, .095 * m, .015, .13, .2]]; })].map(([name, up, x, y, z, kg]) => ({ name, up, p: v(x, y, z), kg }));
const AT = Object.fromEntries(MAN.map(b => [b.name, b]));
/** what the muscles do: bone -> [the twist along it, how it swings, how it swings], each as [its name, the axis it turns around in the T-pose, degrees at -1, degrees at 1]. a right bone is the mirror image */
const MID = { spine_01: ['Spine', 40, 37, 40], spine_02: ['Chest', 23, 40, 56], spine_03: ['UpperChest', 26, 20, 16], neck_01: ['Neck', 40, 40, 38], Head: ['Head', 43, 41, 44] }, MUSCLES = {};   // name, degrees of the twist, to the side, to the front
for (const b in MID) { const [n, d, e, f] = MID[b], top = b === 'neck_01' || b === 'Head'; MUSCLES[b] = [[`${n} ${top ? 'Turn' : 'Twist'} Left-Right`, [0, -1, 0], d, d], [`${n} ${top ? 'Tilt ' : ''}Left-Right`, [0, 0, 1], e, e], [`${n} ${top ? 'Nod Down-Up' : 'Front-Back'}`, [-1, 0, 0], f, f]]; }
const LIMB = {
  clavicle: [null, ['Shoulder Down-Up', [0, 0, 1], 5, 26], ['Shoulder Front-Back', [0, 1, 0], 14, 15]],
  upperarm: [['Arm Twist In-Out', [-1, 0, 0], 95, 87], ['Arm Down-Up', [0, 0, 1], 64, 97], ['Arm Front-Back', [0, 1, 0], 98, 88]],
  lowerarm: [['Forearm Twist In-Out', [-1, 0, 0], 90, 90], ['Forearm Stretch', [0, 1, 0], 80, 80]],
  hand: [null, ['Hand Down-Up', [0, 0, 1], 72, 81], ['Hand In-Out', [0, 1, 0], 36, 40]],
  thigh: [['Upper Leg Twist In-Out', [0, 1, 0], 60, 60], ['Upper Leg In-Out', [0, 0, 1], 60, 60], ['Upper Leg Front-Back', [1, 0, 0], 90, 50]],
  calf: [['Lower Leg Twist In-Out', [0, 1, 0], 90, 90], ['Lower Leg Stretch', [-1, 0, 0], 80, 80]],
  foot: [null, ['Foot Up-Down', [1, 0, 0], 50, 50], ['Foot Twist In-Out', [0, 0, 1], 30, 30]],
  ball: [null, ['Toes Up-Down', [1, 0, 0], 50, 50]],
};
/** a muscle at 0 is half stretched: that person sits with bent knees and holds the bent arms a bit to the front. this is how far each bone is turned then, seen from the T-pose, in degrees (left side).
 * the second one is how the hand and the foot lie on their bones. measured with movements that were there both with muscles and with real bones */
const ZERO = { spine_01: [[-2, 0, 0]], spine_02: [[10, 0, 0]], spine_03: [[-10, 0, 0]], neck_01: [[-10, 0, 0]], Head: [[10, 0, 0]], clavicle: [[2, 0, -2]], upperarm: [[1, -29, -35]], lowerarm: [[1, -83, 2]], hand: [[0, 0, 0], [18, 3, 8]], thigh: [[-30, 2, 6]], calf: [[84, -8, -2]], foot: [[1, 0, -3], [-7, 1, 0]] };
for (const s of ['l', 'r']) for (const b in LIMB) MUSCLES[b + '_' + s] = LIMB[b].map(m => m && [`${s === 'l' ? 'Left' : 'Right'} ${m[0]}`, s === 'l' ? m[1] : [m[1][0], -m[1][1], -m[1][2]], ...m.slice(2)]);

const A = new V(), T = new Q(), about = (x, y, z) => { const a = Math.hypot(x, y, z); return a > 1e-9 ? new Q().setFromAxisAngle(v(x / a, y / a, z / a), a) : new Q(); }, still = (b, i) => { const a = (ZERO[b] || ZERO[b.slice(0, -2)])?.[i]; if (!a) return null; const m = b.endsWith('_r') ? -1 : 1; return about(a[0] * RAD, a[1] * RAD * m, a[2] * RAD * m); };
const BEFORE = Object.fromEntries(MAN.map(b => [b.name, still(b.name, 0)])), AFTER = Object.fromEntries(MAN.map(b => [b.name, still(b.name, 1)]));
/** how a bone is turned against the one it hangs on when its muscles have these values. the twist comes first, then the swing */
function turned(b, get) {
  const L = MUSCLES[b], far = m => { const x = get(m[0]); return x * (x < 0 ? m[2] : m[3]) * RAD; }; A.set(0, 0, 0); for (const m of [L[1], L[2]]) if (m) { const d = far(m); A.x += m[1][0] * d; A.y += m[1][1] * d; A.z += m[1][2] * d; }
  const out = about(A.x, A.y, A.z); if (BEFORE[b]) out.premultiply(BEFORE[b]); const turn = t => T.setFromAxisAngle(A.set(...t[1]), far(t)), on = /^(hand|foot)/.test(b) && MUSCLES[b.replace('hand', 'lowerarm').replace('foot', 'calf')][0];
  if (on) out.premultiply(turn(on)); else if (L[0] && !/^(lowerarm|calf)/.test(b)) out.multiply(turn(L[0])); return AFTER[b] ? out.multiply(AFTER[b]) : out;   // elbows and knees are hinges: what Unity calls the twist of the forearm and the shin happens in the wrist and the ankle
}

/** where the middle of the body is and which way it faces, for bones at these places */
function middle(P, out) {
  const c = v(0, 0, 0), half = (a, b) => P[a].clone().add(P[b]).multiplyScalar(.5); let kg = 0; for (const b of MAN) { const n = b.name, s = n.slice(-2), to = { pelvis: 'spine_01', spine_01: 'spine_02', spine_02: 'spine_03', spine_03: 'neck_01', neck_01: 'Head', ['clavicle' + s]: 'upperarm' + s, ['upperarm' + s]: 'lowerarm' + s, ['lowerarm' + s]: 'hand' + s, ['thigh' + s]: 'calf' + s, ['calf' + s]: 'foot' + s, ['foot' + s]: 'ball' + s }[n]; c.addScaledVector(to ? half(n, to) : P[n], b.kg); kg += b.kg; } c.divideScalar(kg);
  const x = P.thigh_l.clone().sub(P.thigh_r).add(P.upperarm_l).sub(P.upperarm_r).normalize(), up = half('upperarm_l', 'upperarm_r').sub(half('thigh_l', 'thigh_r')), z = x.clone().cross(up).normalize(); out.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); out.p.copy(c); return out;
}
const TALL = middle(Object.fromEntries(MAN.map(b => [b.name, b.p])), { p: new V(), q: new Q() }).p.y;

/** @param get name of a curve -> its value at this moment, or 0. @returns { loc: turns of the bones against their parents, hip: place of the hips } */
export function pose(get) {
  const loc = {}, W = { pelvis: new Q() }, P = { pelvis: v(0, 0, 0) }; for (const b of MAN) { if (!b.up) continue; loc[b.name] = turned(b.name, get); P[b.name] = b.p.clone().sub(AT[b.up].p).applyQuaternion(W[b.up]).add(P[b.up]); W[b.name] = W[b.up].clone().multiply(loc[b.name]); }
  // the file says where the middle of the body is. Unity counts to the other side: x is the right of the person
  const M = middle(P, { p: new V(), q: new Q() }), q = new Q(get('RootQ.x'), -get('RootQ.y'), -get('RootQ.z'), get('RootQ.w')); if (q.lengthSq() < .01) q.identity(); q.normalize(); loc.pelvis = q.clone().multiply(M.q.invert()); const at = v(-get('RootT.x'), get('RootT.y') || 1, get('RootT.z')), hip = at.clone().multiplyScalar(TALL).sub(M.p.applyQuaternion(loc.pelvis)); for (const s of ['l', 'r']) stand(s, get, loc, hip, at, q); return { loc, hip };
}
/** the file also says where the soles are. near the ground the leg is bent so that the foot is really there: legs of other lengths would slide over it. the foot keeps the way it points, and high up the muscles alone count */
const SOLE = v(.0076, -.0929, -.0168);
function stand(s, get, loc, hip, at, q) {
  const N = s === 'l' ? 'LeftFootT.' : 'RightFootT.', g = v(-get(N + 'x'), get(N + 'y'), get(N + 'z')); if (g.lengthSq() < .01) return; g.applyQuaternion(q).add(at); const up = Math.max(0, Math.min(1, (g.y - .15) / .25)), much = 1 - up * up * (3 - 2 * up); if (!much) return; const [th, ca, fo] = ['thigh_', 'calf_', 'foot_'].map(b => b + s), W = loc.pelvis.clone().multiply(loc[th]), C = W.clone().multiply(loc[ca]), F = C.clone().multiply(loc[fo]);
  const to = g.sub(v(s === 'l' ? SOLE.x : -SOLE.x, SOLE.y, SOLE.z).applyQuaternion(F)).multiplyScalar(TALL), from = AT[th].p.clone().sub(AT.pelvis.p).applyQuaternion(loc.pelvis).add(hip), a = AT[ca].p.clone().sub(AT[th].p), b = AT[fo].p.clone().sub(AT[ca].p), A = a.length(), B = b.length(); a.applyQuaternion(W); b.applyQuaternion(C); to.lerp(from.clone().add(a).add(b), 1 - much); const far = Math.min(A + B - .002, Math.max(Math.abs(A - B) + .05, to.distanceTo(from)));
  const n = b.clone().cross(a), want = Math.acos(Math.max(-1, Math.min(1, (far * far - A * A - B * B) / (2 * A * B)))), now = a.angleTo(b); if (n.lengthSq() < 1e-8) n.set(-1, 0, 0).applyQuaternion(W); n.normalize(); const bend = new Q().setFromAxisAngle(n, now - want); C.premultiply(bend); b.applyQuaternion(bend);
  const swing = new Q().setFromUnitVectors(a.add(b).normalize(), to.sub(from).normalize()); W.premultiply(swing); C.premultiply(swing); loc[th].copy(loc.pelvis).invert().multiply(W); loc[ca].copy(W).invert().multiply(C); loc[fo].copy(C).invert().multiply(F);
}

/** the curves that are used. fingers, eyes and the places of hands and feet are left out */
const USED = new Set(['x', 'y', 'z'].map(k => 'RootT.' + k).concat(['x', 'y', 'z', 'w'].map(k => 'RootQ.' + k), ['LeftFootT.', 'RightFootT.'].flatMap(n => ['x', 'y', 'z'].map(k => n + k)), Object.values(MUSCLES).flatMap(L => L.filter(Boolean).map(m => m[0]))));
const nameIn = text => /^  m_Name: *(.+?) *$/m.exec(text.slice(0, 1200))?.[1].replace(/^(['"])(.*)\1$/, '$2') || '';
/** the text of a .anim file -> { name, from, dur, rate, human, curves: { name: numbers, four for every key: moment, value, slope before it, slope after it } } */
export function readAnim(text, file = '') {
  if (!text.startsWith('%YAML')) throw new Error('it is a Unity file in binary form. In Unity choose Edit, Project Settings, Editor, Asset Serialization: Force Text, and export it again'); if (!/^AnimationClip:/m.test(text.slice(0, 400))) throw new Error('there is no animation in it');
  const curves = {}, part = n => { const a = text.indexOf(`\n  ${n}:\n`); if (a < 0) return [0, 0]; const from = a + n.length + 5, z = text.indexOf('\n  m_', from); return [from, z < 0 ? text.length : z]; }, num = (key, at) => { const a = text.indexOf(key, at) + key.length, z = text.indexOf('\n', a), s = text.slice(a, z); return [s.includes('nfinity') ? Infinity : +s || 0, z]; }; let human = false;
  for (const n of ['m_FloatCurves', 'm_EditorCurves']) { let [at, end] = part(n); while (at < end) { const a = text.indexOf('attribute: ', at); if (a < 0 || a >= end) break; const z = text.indexOf('\n', a), name = text.slice(a + 11, z).trim(); human ||= name === 'RootQ.w' || name === 'Spine Front-Back'; if (USED.has(name) && !curves[name]) { const K = []; for (let k = text.indexOf(' time: ', at); k >= 0 && k < a; k = text.indexOf(' time: ', k)) { for (const key of ['time: ', 'value: ', 'inSlope: ', 'outSlope: ']) { const [x, to] = num(key, k); K.push(x); k = to; } } if (K.length) curves[name] = K.every((x, i) => i % 4 !== 1 || x === K[1]) ? Float32Array.of(0, K[1], 0, 0) : Float32Array.from(K); } at = z; } if (human) break; }
  const tail = text.slice(Math.max(0, text.lastIndexOf('m_AnimationClipSettings'))), of = n => +(new RegExp(`\\b${n}: (\\S+)`).exec(tail)?.[1] ?? NaN), last = Math.max(0, ...Object.values(curves).map(k => k.at(-4))), from = of('m_StartTime') || 0, to = of('m_StopTime') || last;
  return { name: nameIn(text) || file.replace(/\.\w+$/, ''), from, dur: Math.max(1 / 30, to - from), rate: +/^  m_SampleRate: (\S+)/m.exec(text)?.[1] || 30, curves, human };
}
/** the value of a curve at a moment */
export function valueAt(K, x) { const n = K.length; if (n < 8 || x <= K[0]) return K[1]; if (x >= K[n - 4]) return K[n - 3]; let i = 0, j = n / 4 - 1; while (j - i > 1) { const m = i + j >> 1; if (K[m * 4] > x) j = m; else i = m; } i *= 4; j *= 4; const a = K[i + 3], b = K[j + 2]; if (!Number.isFinite(a) || !Number.isFinite(b)) return K[i + 1]; const d = K[j] - K[i], u = (x - K[i]) / d, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * K[i + 1] + (u3 - 2 * u2 + u) * d * a + (3 * u2 - 2 * u3) * K[j + 1] + (u3 - u2) * d * b; }

/** a read .anim file as a skeleton that moves: { root, clip } */
export function asClip(an, root = person()) {
  if (!an.human) throw new Error('it is not for a person. Only "Humanoid" animations of Unity can be used'); const n = Math.max(2, Math.round(an.dur * Math.min(60, Math.max(24, an.rate))) + 1), times = new Float32Array(n), R = {}, P = new Float32Array(n * 3); for (const b of MAN) R[b.name] = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const t = i / (n - 1) * an.dur, { loc, hip } = pose(k => { const K = an.curves[k]; return K ? valueAt(K, an.from + t) : 0; }); times[i] = t; hip.toArray(P, i * 3); for (const b in loc) loc[b].toArray(R[b], i * 4); } for (const b in R) for (let i = 4; i < n * 4; i += 4) if (R[b][i] * R[b][i - 4] + R[b][i + 1] * R[b][i - 3] + R[b][i + 2] * R[b][i - 2] + R[b][i + 3] * R[b][i - 1] < 0) for (let x = 0; x < 4; x++) R[b][i + x] *= -1;
  return { root, clip: new THREE.AnimationClip(an.name, an.dur, [new THREE.VectorKeyframeTrack('pelvis.position', times, P), ...MAN.map(b => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, R[b.name]))]) };
}
/** the bones of the plain person. what is in the right hand goes where the palm goes: a reload needs to know that */
export function person() { const root = new THREE.Group(), B = {}; for (const b of MAN) { const o = B[b.name] = new THREE.Bone(); o.name = b.name; o.position.copy(b.p); if (b.up) { o.position.sub(AT[b.up].p); B[b.up].add(o); } else root.add(o); } const gun = new THREE.Bone(); gun.name = 'weapon_r'; gun.position.set(-.08, -.02, 0); B.hand_r.add(gun); return root; }
