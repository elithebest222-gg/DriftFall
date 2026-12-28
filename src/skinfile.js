// Puts a character from a 3D file on our skeleton, whoever it was made for: GLB, VRM or FBX with bones. Afterwards it runs, holds weapons and dances like every other skin.
// The model keeps the pose it was made in, its shoulders, hips and arms: our skeleton goes into that pose and gets that build, so nothing is bent that was not bent before.
// It is made small enough for a Chromebook: fewer triangles, smaller pictures, nothing the game does not show.
import * as THREE from 'three';
import { makeRig } from './models/body.js';
import { pair } from './retarget.js';
import { MASK, open3d, write3d } from './files3d.js';

/** what a skin may have: triangles up close and from far away, size of a picture, number of pictures */
export const LIMIT = { near: 14000, far: 2000, px: 1024, maps: 5 };
const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const at = m => new V().setFromMatrixPosition(m), SIDES = ['_l', '_r'], FINGER = /^(thumb|index|middle|ring|pinky)_0(\d)_(l|r)$/;
/** how much a bone of the file belongs to the lower jaw: 1 for the jaw itself, the lower lip, the teeth and the tongue below, some for what lies between it and the cheeks. nobody has to talk, so a file without a jaw is fine as well (guess) */
const CORNER = /lip_?corner/i, SOFT = /under_?chin|jawline|cheek_?lower/i, JAW = /jaw|lip_?lower|lower_?lip|mouth_?lower|teeth_?lower|lower_?teeth|tongue|(^|[^a-z])chin/i;
const NEXT = b => { const m = FINGER.exec(b); return m ? m[2] === '3' ? null : `${m[1]}_0${+m[2] + 1}_${m[3]}` : ({ upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot' })[b.slice(0, -2)] + b.slice(-2); };
const rests = {}; function rig(sex) { if (rests[sex]) return rests[sex]; const bones = makeRig(sex), id = {}, T = {}, R = {}, up = {}; bones[0].updateMatrixWorld(true); bones.forEach((b, i) => { id[b.name] = i; T[b.name] = at(b.matrixWorld); R[b.name] = new Q().setFromRotationMatrix(b.matrixWorld); up[b.name] = b.parent?.name; }); return rests[sex] = { id, T, R, up }; }
/** our bones the way a body was put on them. J: [{ p, q }] place and turn of every bone in the one above it, nothing: our own rest pose */
function posed(sex, J) { const bones = makeRig(sex); if (J) bones.forEach((b, i) => { b.position.copy(J[i].p); b.quaternion.copy(J[i].q); }); bones[0].updateMatrixWorld(true); return bones; }
const bound = (sex, J) => { const B = posed(sex, J); return { joints: B.map(b => ({ p: b.position.clone(), q: b.quaternion.clone() })), inv: B.map(b => b.matrixWorld.clone().invert()), at: Object.fromEntries(B.map(b => [b.name, at(b.matrixWorld)])) }; };

/** some programs (Sketchfab) leave the rest position of bones empty that move nothing, often the head or the thighs next to their twist bones. where those are comes from the bones around them */
const blank = q => { const e = q.elements; return Math.abs(q.determinant()) < 1e-12 || [1, 2, 4, 6, 8, 9, 12, 13, 14].every(i => Math.abs(e[i]) < 1e-7); };
/** every bone of the file in the pose in which the skin was put on it, all in one frame */
function joints(root, skins, map) {
  root.updateMatrixWorld(true); const inOf = m => { const L = m.skeleton.bones.map((b, i) => [b, m.skeleton.boneInverses[i]]), good = L.filter(([, q]) => !blank(q)); return new Map((good.length ? good : L).map(([b, q]) => [b, q.clone().invert()])); }, all = skins.map(m => [m, inOf(m)]), core = new Set(Object.values(map)); all.sort((a, b) => [...b[1].keys()].filter(k => core.has(k)).length - [...a[1].keys()].filter(k => core.has(k)).length);
  const ref = new Map(all[0][1]), get = b => { if (ref.has(b)) return ref.get(b); let a = b.parent; while (a && !ref.has(a)) a = a.parent; a ||= [...ref.keys()].find(k => core.has(k)) || [...ref.keys()][0]; const m = ref.get(a).clone().multiply(a.matrixWorld.clone().invert()).multiply(b.matrixWorld); ref.set(b, m); return m; };
  // parts that were put on in other units are brought into the frame of the biggest part
  const frame = new Map(); for (const [m, J] of all) { const b = [...J.keys()].find(k => ref.has(k)) || [...J.keys()][0]; frame.set(m, get(b).clone().multiply(J.get(b).clone().invert()).multiply(m.bindMatrix)); } return { get, frame };
}
/** how well the proportions fit: the body that has to be stretched the least */
function strain(x, T) { let e = 0; const L = (a, b) => x[a] && x[b] ? Math.abs(Math.log(Math.max(1e-4, x[a].distanceTo(x[b])) / T[a].distanceTo(T[b]))) : 0; for (const [a, b] of [['upperarm_l', 'upperarm_r'], ['upperarm_l', 'upperarm_r'], ['thigh_l', 'thigh_r'], ['upperarm_l', 'lowerarm_l'], ['lowerarm_l', 'hand_l'], ['thigh_l', 'calf_l'], ['calf_l', 'foot_l']]) e += L(a, b); return e; }

/** where our joints go for this model: shoulders and hips as broad as its own, arms and neck as long. the rest stays, so that every movement still fits */
function build(x, T) {
  const o = {}, H = T.thigh_l.clone().add(T.thigh_r).multiplyScalar(.5), xN = x.neck_01 || x.upperarm_l.clone().add(x.upperarm_r).multiplyScalar(.5), up = (T.neck_01.y - H.y) / Math.max(.05, xN.y), lean = (T.neck_01.z - H.z - xN.z) / Math.max(.05, xN.y), about = (p, q, a, b, c) => new V(clamp(p.x, q.x - a, q.x + a), clamp(p.y, q.y - b, q.y + b), clamp(p.z, q.z - c, q.z + c)), on = p => new V(p.x, H.y + p.y * up, H.z + p.z + lean * p.y);
  for (const b in T) o[b] = T[b].clone(); if (x.Head && x.neck_01) { const d = about(x.Head.clone().sub(x.neck_01).add(T.neck_01), T.Head, .03, .05, .05).sub(T.Head); for (const b in o) if (/^head/i.test(b)) o[b].add(d); }
  for (const s of SIDES) {
    const shift = (re, d) => { for (const b in o) if (b.endsWith(s) && re.test(b)) o[b].add(d); }, u = 'upperarm' + s, l = 'lowerarm' + s, h = 'hand' + s; shift(/^(thigh|calf|foot|ball)/, new V(clamp(x['thigh' + s].x, T['thigh' + s].x - .05, T['thigh' + s].x + .05) - T['thigh' + s].x, 0, 0)); if (x['clavicle' + s]) o['clavicle' + s] = about(on(x['clavicle' + s]), T['clavicle' + s], .05, .08, .11);
    const long = (a, b) => { const d = T[b].clone().sub(T[a]); return x[a] && x[b] ? d.multiplyScalar(clamp(x[a].distanceTo(x[b]) / d.length(), .8, 1.25)) : d; }; o[u] = about(on(x[u]), T[u], .06, .06, .06); o[l] = o[u].clone().add(long(u, l)); const w = o[l].clone().add(long(l, h)); shift(/^(hand|thumb|index|middle|ring|pinky)/, w.sub(T[h]));
  }
  return o;
}
/** the way from the pose and proportions of the file to ours: for every bone a function that moves a point, and its turn */
function plan(x, T, low) {
  const move = {}, turn = {}, H = T.thigh_l.clone().add(T.thigh_r).multiplyScalar(.5), N = T.neck_01, xN = x.neck_01 || x.upperarm_l.clone().add(x.upperarm_r).multiplyScalar(.5), up = (N.y - H.y) / Math.max(.05, xN.y), lean = (N.z - H.z - xN.z) / Math.max(.05, xN.y), foot = x.foot_l || x.calf_l, legs = (H.y - (x.foot_l ? T.foot_l : T.calf_l).y) / Math.max(.05, -foot.y), wide = clamp(T.thigh_l.x / Math.max(.01, x.thigh_l.x), .85, 1.2), broad = clamp(T.upperarm_l.x / Math.max(.01, x.upperarm_l.x), .85, 1.25);
  move.spine = p => p.y > 0 ? new V(p.x * mix(wide, broad, sm(0, xN.y, p.y)), H.y + p.y * up, H.z + p.z + lean * p.y) : new V(p.x * wide, H.y + p.y * legs, H.z + p.z); turn.spine = new Q();
  if (x.Head) { const a = x.neck_01 || xN, dy = Math.max(.02, x.Head.y - a.y), k = clamp((T.Head.y - N.y) / dy, .3, 2.5), z = (T.Head.z - N.z - (x.Head.z - a.z)) / dy; move.neck_01 = p => new V(p.x, N.y + (p.y - a.y) * k, N.z + p.z - a.z + z * (p.y - a.y)); move.Head = p => p.clone().sub(x.Head).add(T.Head); } else move.neck_01 = move.Head = p => p.clone().sub(xN).add(N); turn.neck_01 = turn.Head = new Q();
  const limb = (b, R, k = 1) => { const a = x[b], o = T[b], n = NEXT(b), d = n && T[n] ? T[n].clone().sub(o).normalize() : new V(); turn[b] = R; move[b] = p => { const q = p.clone().sub(a).applyQuaternion(R); return q.addScaledVector(d, q.dot(d) * (k - 1)).add(o); }; };
  const chain = (list, R0) => { let R = R0; for (const b of list) { if (!x[b]) continue; const n = NEXT(b); let k = 1; if (n && x[n] && T[n]) { const have = x[n].clone().sub(x[b]), want = T[n].clone().sub(T[b]), now = have.clone().applyQuaternion(R).normalize(); k = clamp(want.length() / Math.max(1e-4, have.length()), .2, 5); R = new Q().setFromUnitVectors(now, want.clone().normalize()).multiply(R); } limb(b, R.clone(), k); } return R; };
  for (const s of SIDES) {
    const d = s === '_l' ? 1 : -1, sh = x['upperarm' + s], cl = x['clavicle' + s], from = cl ? Math.abs(cl.x) : Math.abs(sh.x) * .3, off = T['upperarm' + s].clone().sub(move.spine(sh)); move['clavicle' + s] = p => move.spine(p).addScaledVector(off, sm(from, Math.max(from + .02, Math.abs(sh.x)), p.x * d)); turn['clavicle' + s] = new Q();
    let R = chain(['upperarm' + s, 'lowerarm' + s], new Q()); const h = 'hand' + s;
    if (x[h]) {
      // the palm: where the fingers point and which way it is wide
      const tip = ['middle_01', 'index_01', 'ring_01'].find(f => x[f + s]), A = ['index_01', 'middle_01'].find(f => x[f + s]), B = ['pinky_01', 'ring_01'].find(f => x[f + s]);
      if (tip) { const f0 = x[tip + s].clone().sub(x[h]).normalize(), f1 = T[tip + s].clone().sub(T[h]).normalize(); if (A && B) { const w0 = x[A + s].clone().sub(x[B + s]), w1 = T[A + s].clone().sub(T[B + s]), basis = (f, w) => { const y = f.clone().cross(w).normalize(); return new Q().setFromRotationMatrix(new M().makeBasis(f, y, f.clone().cross(y))); }; R = basis(f1, w1).multiply(basis(f0, w0).invert()); } else R = new Q().setFromUnitVectors(f0.applyQuaternion(R), f1).multiply(R); }
      limb(h, R); for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) chain([1, 2, 3].map(i => `${f}_0${i}${s}`), R);
    }
    chain(['thigh' + s, 'calf' + s], new Q());
    // the sole stays flat on the ground: the foot is only turned forward, and what is under the ankle fits exactly
    const f = 'foot' + s; if (x[f]) { const a = x[f], o = T[f], b = x['ball' + s], g = b ? b.clone().sub(a).setY(0) : null, w = T['ball' + s].clone().sub(o).setY(0), yaw = g && g.length() > .02 ? Math.atan2(w.x, w.z) - Math.atan2(g.x, g.z) : 0, Y = new Q().setFromAxisAngle(new V(0, 1, 0), Math.abs(yaw) < 1.2 ? yaw : 0), long = g && g.length() > .02 ? clamp(w.length() / g.length(), .75, 1.35) : 1, down = low[f] < a.y - .005 ? clamp(o.y / (a.y - low[f]), .3, 3) : 1; turn[f] = turn['ball' + s] = Y; move[f] = move['ball' + s] = p => { const q = p.clone().sub(a).applyQuaternion(Y); q.z *= long; if (q.y < 0) q.y *= down; return q.add(o); }; }
  }
  return { move, turn, H };
}

// ---------------------------------------------------------------- pictures
/** makes pictures smaller on the graphics card. a canvas would lose the colours wherever a file keeps something else than transparency in the alpha */
class Press {
  constructor() {
    const c = this.c = document.createElement('canvas'), g = this.g = c.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false }); if (!g) throw new Error('the graphics card is not ready. Reload the page'); const S = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); return o; }, P = g.createProgram();
    g.attachShader(P, S(g.VERTEX_SHADER, '#version 300 es\nout vec2 u;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;u=p;gl_Position=vec4(p*2.-1.,0.,1.);}')); g.attachShader(P, S(g.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;in vec2 u;uniform sampler2D t;out vec4 o;void main(){o=texture(t,u);}')); g.linkProgram(P); g.useProgram(P);
  }
  run(tex, px) {
    const g = this.g, im = tex.image; if (!im || tex.isCompressedTexture || !(im.width > 0)) return null; const pixels = tex.magFilter === THREE.NearestFilter, k = pixels ? 1 : Math.min(1, px / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k)), t = g.createTexture(); this.c.width = w; this.c.height = h; g.bindTexture(g.TEXTURE_2D, t);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); try { if (im.data) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, im.width, im.height, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(im.data.buffer, im.data.byteOffset, im.data.byteLength)); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); } catch { g.deleteTexture(t); return null; }
    g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, pixels ? g.NEAREST : g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, pixels ? g.NEAREST : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); g.viewport(0, 0, w, h); g.drawArrays(g.TRIANGLES, 0, 3); const data = new Uint8Array(w * h * 4); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, data); g.deleteTexture(t); im.close?.(); return { data, w, h, pixels };
  }
  end() { this.g.getExtension('WEBGL_lose_context')?.loseContext(); }
}
/** eyebrows and lashes share their part of a mask with the eyes. they are the long flat pieces */
function brows(k, tris, isle, raw) {
  const d = k.pic.data, B = new Map(); for (const t of tris) { if (!t.every(c => { const p = pixel(k.pic, c.u, c.t); return d[p] > 110 && d[p + 2] < 90; })) continue; const b = isle(t[0]); if (!B.has(b)) B.set(b, { x: [9, -9], y: [9, -9], T: [] }); const e = B.get(b); for (const c of t) { const p = raw[c.v].p; for (const a of 'xy') { e[a][0] = Math.min(e[a][0], p[a]); e[a][1] = Math.max(e[a][1], p[a]); } } e.T.push(t); }
  return new Set([...B.values()].filter(e => e.x[1] - e.x[0] > (e.y[1] - e.y[0]) * 1.7).flatMap(e => e.T));
}
/** the eyeballs of a head: two round pieces of the same size, side by side. @returns [{ T: triangles, c: centre, r }] */
function eyeballs(tris, raw) {
  const boss = new Map(), top = v => { while (boss.get(v) !== v) { boss.set(v, boss.get(boss.get(v))); v = boss.get(v); } return v; }, key = c => { const p = raw[c.v].p; return `${Math.round(p.x * 5e3)} ${Math.round(p.y * 5e3)} ${Math.round(p.z * 5e3)}`; }, B = new Map(), all = new THREE.Box3(); for (const t of tris) { const K = t.map(key); for (const k of K) if (!boss.has(k)) boss.set(k, k); boss.set(top(K[1]), top(K[0])); boss.set(top(K[2]), top(K[0])); }
  for (const t of tris) { const k = top(key(t[0])); if (!B.has(k)) B.set(k, { T: [], b: new THREE.Box3() }); const e = B.get(k); e.T.push(t); for (const c of t) { e.b.expandByPoint(raw[c.v].p); all.expandByPoint(raw[c.v].p); } }
  const tall = all.max.y - all.min.y, L = [...B.values()].filter(e => { const s = e.s = e.b.getSize(new V()); return e.T.length > 30 && Math.max(s.x, s.y) < Math.min(s.x, s.y) * 1.3 && s.z > s.x * .45 && s.z < s.x * 1.4 && s.x > tall * .03 && s.x < tall * .2; }).map(e => { const c = e.b.getCenter(new V()), r = (e.s.x + e.s.y) / 4; c.z = e.b.max.z - r; return { T: e.T, c, r }; });
  for (const a of L) for (const b of L) if (a.c.x > b.c.x && Math.abs(a.c.y - b.c.y) < a.r && Math.abs(a.c.z - b.c.z) < a.r && Math.abs(a.r - b.r) < a.r * .25 && a.c.x - b.c.x > a.r * 2) return [a, b]; return [];
}
/** draws eyes that look straight ahead: white, a coloured ring that is darker at its edge, and the pupil */
function gaze(pic, eyes, color) {
  const { w, h, data } = pic, C = new THREE.Color(color).convertLinearToSRGB().toArray().map(v => v * 255), white = [226, 224, 220], p = new V(); for (const { T, c, r } of eyes) for (const t of T) {
    const P = t.map(k => t.raw[k.v].p), x = t.map(k => k.u * w), y = t.map(k => k.t * h), area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(area) < 1e-6) continue;
    for (let q = Math.floor(Math.min(...y)) - 1; q <= Math.ceil(Math.max(...y)); q++) for (let o = Math.floor(Math.min(...x)) - 1; o <= Math.ceil(Math.max(...x)); o++) {
      const X = o + .5, Y = q + .5, a = ((x[1] - X) * (y[2] - Y) - (x[2] - X) * (y[1] - Y)) / area, b = ((x[2] - X) * (y[0] - Y) - (x[0] - X) * (y[2] - Y)) / area, g = 1 - a - b, soft = -.7 / Math.sqrt(Math.abs(area)) - .02; if (Math.min(a, b, g) < soft) continue;
      p.set(0, 0, 0).addScaledVector(P[0], a).addScaledVector(P[1], b).addScaledVector(P[2], g).sub(c).normalize(); const d = Math.acos(clamp(p.z, -1, 1)), ring = 1 - sm(.5, .56, d), hole = 1 - sm(.2, .25, d), edge = .55 + .45 * (1 - sm(.36, .54, d)) + .25 * sm(.1, -.45, p.y), i = (((q % h + h) % h) * w + (o % w + w) % w) * 4, lid = 1 - .35 * sm(.1, .75, p.y); for (let j = 0; j < 3; j++) data[i + j] = clamp(mix(mix(white[j] * lid, C[j] * edge, ring), 12, hole), 0, 255);
    }
  }
}
/** which cloth is where in the picture of a part: a number of CLOTH for every pixel. the pieces that hang together in the picture were sewn from the same cloth, so they get one colour */
const CLOTH = ['', 'top', 'sleeves', 'legs', 'leather', 'hair', 'pale', 'ink', 'hair'], SCALP = 8;
function cloths(k, corners, raw, kind) {
  const { w, h, data } = k.pic, map = new Uint8Array(w * h), boss = new Map(), top = v => { while (boss.get(v) !== v) { boss.set(v, boss.get(boss.get(v))); v = boss.get(v); } return v; }, names = new Map(), key = c => { let n = names.get(c); if (n === undefined) { const p = raw[c.v].p; names.set(c, n = `${Math.round(p.x * 2e3)} ${Math.round(p.y * 2e3)} ${Math.round(p.z * 2e3)} ${Math.round(c.u * 2048)} ${Math.round(c.t * 2048)}`); } return n; }, tris = []; for (let i = 0; i + 2 < corners.length; i += 3) if (corners[i].k === k) tris.push([corners[i], corners[i + 1], corners[i + 2]]);
  for (const t of tris) { for (const c of t) if (!boss.has(key(c))) boss.set(key(c), key(c)); boss.set(top(key(t[1])), top(key(t[0]))); boss.set(top(key(t[2])), top(key(t[0]))); }
  const isle = c => top(key(c)), brow = kind === 'head' ? brows(k, tris, isle, raw) : null, of = new Map(), sort = t => { const S = { a: 0, l: 0, t: 0, n: 0 }; let y = 0; for (const c of t) { const v = raw[c.v]; y += v.p.y / 3; for (const b in v.w) S[/^(clavicle|upperarm|neck|Head)/.test(b) ? 'n' : /^(thigh|calf)/.test(b) ? 'l' : /^spine/.test(b) ? 't' : 'a'] += v.w[b] / 3; } return { S, y }; };
  if (!kind) for (const t of tris) { const { S, y } = sort(t), b = isle(t[0]); if (!of.has(b)) of.set(b, { V: [0, 0, 0, 0, 0], n: 0, arm: 0, bare: 0 }); const e = of.get(b); e.n++; e.arm += S.n; e.bare += t.reduce((s, c) => s + data[pixel(k.pic, c.u, c.t) + 2], 0) / 765; e.V[S.a > .5 ? 4 : S.l > .3 || S.t > .5 && y < .03 ? 3 : 1]++; }
  // short hair is only a shadow on the head: from the ears up, wherever the mask is dark there
  let nape = 1e9; if (kind === 'head') { let a = 1e9, b = -1e9; for (const t of tris) for (const c of t) { const y = raw[c.v].p.y; a = Math.min(a, y); b = Math.max(b, y); } nape = b - (b - a) * .5; }
  const one = t => { if (kind === 'hair') return 5; if (kind === 'head') return brow.has(t) ? 5 : t.reduce((s, c) => s + raw[c.v].p.y, 0) / 3 > nape && t.every(c => data[pixel(k.pic, c.u, c.t) + 2] > 200) ? SCALP : 6; const e = of.get(isle(t[0])); if (e.bare / e.n > .5) return 7; const m = e.V.indexOf(Math.max(...e.V)); if (e.V[m] > e.n * .6) return m === 1 && e.arm / e.n > .22 ? 2 : m; const { S, y } = sort(t); return S.a > .5 ? 4 : S.l > .3 || S.t > .5 && y < .03 ? 3 : 1; };
  for (const t of tris) {
    const n = one(t), x = t.map(c => c.u * w), y = t.map(c => c.t * h), area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]), x0 = Math.floor(Math.min(...x)), x1 = Math.ceil(Math.max(...x)), y0 = Math.floor(Math.min(...y)), y1 = Math.ceil(Math.max(...y)); if (Math.abs(area) < 1e-6 || x1 - x0 > w * 1.5 || y1 - y0 > h * 1.5) continue;
    for (let r = y0; r < y1; r++) for (let q = x0; q < x1; q++) { let i = 0; for (; i < 3; i++) { const a = i, b = (i + 1) % 3; if (((x[b] - x[a]) * (r + .5 - y[a]) - (y[b] - y[a]) * (q + .5 - x[a])) * Math.sign(area) < -1e-3) break; } if (i === 3) map[((r % h + h) % h) * w + (q % w + w) % w] = n; }
  }
  // a little over the edges, or the seams would shine through
  for (let round = 0; round < 5; round++) { const was = map.slice(); for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) { const i = r * w + q; if (!was[i]) map[i] = q && was[i - 1] || q < w - 1 && was[i + 1] || r && was[i - w] || r < h - 1 && was[i + w] || 0; } } return map;
}
/** small gaps in a map are closed: as far as the filled places reach, r pixels over them, and back again */
function closed(map, w, h, r) {
  let a = map; for (const [f, side] of [[Math.max, 1], [Math.max, 0], [Math.min, 1], [Math.min, 0]]) { const b = new Uint8Array(a.length), s = side ? 1 : w, n = side ? w : h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, p = side ? x : y; let v = a[i]; for (let k = -Math.min(r, p); k <= r && p + k < n; k++) v = f(v, a[i + k * s]); b[i] = v; } a = b; } return a;
}
/** colours for a body that came without its colour picture. games often keep a mask next to it: shadows in red, folds and seams in green, bare skin in blue. with the tone of the face, a colour for every cloth, and leather and metal where the surface is smooth, that is a person again.
 * @returns false if the picture is something else */
const DYE = { top: '#5d7391', legs: '#7a705d', leather: '#4b3626', metal: '#9aa0a8' }, HAIRY = /hair|brow|lash|beard|fur/i, FACIAL = /head|face/i;
const dyeable = pic => { const d = pic.data, n = d.length / 4; let soft = 0; for (let i = 0; i < n; i++) { const b = d[i * 4 + 2]; if (b > 50 && b < 205) soft++; } return soft <= n * .12; };
function natural(pic, rough, tone, dye, map) {
  const d = pic.data, n = d.length / 4; let sum = 0; for (let i = 0; i < n; i++) sum += d[i * 4 + 1];
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, out = v => { v = clamp(v, 0, 1); return Math.round((v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) * 255); }, C = CLOTH.map(k => new THREE.Color(dye[k] || dye.top).toArray()), skin = tone.map(lin), hide = new THREE.Color(dye.leather).toArray(), steel = new THREE.Color(dye.metal).toArray(), mean = sum / n / 255, at = i => pixel(rough, (i % pic.w + .5) / pic.w, ((i / pic.w | 0) + .5) / pic.h);
  // a shirt is matt. what is much smoother on it are straps and ties
  let matt = 0; if (rough) { const L = []; for (let i = 0; i < n; i += 7) if (map[i] === 2 && d[i * 4 + 2] < 80) L.push(rough.data[at(i) + 1] / 255); if (L.length > 50) matt = L.sort((a, b) => a - b)[L.length >> 1]; }
  let strap = null; if (matt) { strap = new Uint8Array(n); for (let i = 0; i < n; i++) if (map[i] === 2) strap[i] = 255 * (1 - sm(matt - .24, matt - .14, rough.data[at(i) + 1] / 255)); strap = closed(strap, pic.w, pic.h, 3); }
  for (let i = 0; i < n; i++) {
    const o = i * 4, cloth = C[map[i]], dark = d[o] / 255, fold = d[o + 1] / 255, bare = sm(.3, .7, d[o + 2] / 255), r = rough ? at(i) : 0, R = rough ? rough.data[r + 1] / 255 : 1, smooth = map[i] === 5 ? 0 : Math.max(1 - sm(.36, .62, R), strap && map[i] === 2 ? strap[i] / 255 : 0), metal = rough && map[i] < 5 | map[i] === 7 ? sm(.4, .7, rough.data[r + 2] / 255) : 0, a = clamp(.62 + (fold - mean) * 1.35, .22, 1.5) * (.62 + .38 * dark), b = clamp(1 + (fold - .5) * .55, .7, 1.25), g = clamp(.5 + (fold - mean) * 1.7, 0, 1), shine = sm(.66, .95, g) * .3, stubble = map[i] === SCALP ? .94 * (1 - sm(.14, .4, dark)) : 0;   // metal: dark in the folds, almost white where the light hits it
    for (let j = 0; j < 3; j++) { const c = mix(mix(cloth[j], hide[j], smooth) * a * 1.35, mix(steel[j] * mix(.3, 1.2, g) * mix(.7, 1, dark), Math.sqrt(steel[j]), shine), metal); d[o + j] = out(mix(c, mix(skin[j] * b, C[SCALP][j] * mix(.8, 1.1, g), stubble), bare)); }
  }
}
const wrap = v => v - Math.floor(v), pixel = (m, u, v) => (Math.min(m.h - 1, Math.floor(wrap(v) * m.h)) * m.w + Math.min(m.w - 1, Math.floor(wrap(u) * m.w))) * 4;
const texture = m => { const t = new THREE.DataTexture(m.data, m.w, m.h, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = m.pixels ? THREE.NearestFilter : THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };

/** reads the file and fits it. o: { sex: 'm' or 'f' (what fits best if left out), bright, dir, files, paint: { name of a material: another picture for it } }. @returns { sex, near, far, materials, info, looks } */
export async function readSkinFile(buf, name, o = {}) { const F = await open3d(buf, name, o); return supple(!o.whole && F.made && F.made === (o.sex || F.made) && await ready(F, o) || await fit(F, o)); }

export const simplifier = async () => { const { MeshoptSimplifier: S } = await import('../vendor/meshopt/meshopt_simplifier.js'); await S.ready; return S; };
/** lets the game draw a picture now and then while a big file is worked on */
function breather() { let t = performance.now(), n = 0; return () => (++n & 255) || performance.now() - t < 9 ? null : new Promise(r => setTimeout(r)).then(() => { t = performance.now(); }); }
/** fewer triangles, group by group */
export function less(S, L, most, far, pos, attr) {
  const sum = L.reduce((s, l) => s + l.length / 3, 0); if (sum <= most) return L.map(l => Uint32Array.from(l));
  return L.map(l => { l = Uint32Array.from(l); if (l.length < 60) return l; const n = attr.length / pos.length * 3, want = Math.floor(l.length * most / sum / 3) * 3, r = S.simplifyWithAttributes(l, pos, 3, attr, n, [.35, .35, .35, .5, .5, .8].slice(0, n), null, want, far ? .2 : .06, far ? ['Prune'] : ['LockBorder'])[0], some = q => q.length > want * .25; /* a head out of loose pieces must not be simplified to nothing */ if (r.length <= want * 1.5 && some(r)) return r; const q = S.simplifyWithAttributes(l, pos, 3, attr, n, Array(n).fill(.1), null, want, .3, ['Permissive', 'Prune'])[0]; if (some(q) && (q.length <= want * 1.6 || !far)) return q; const z = S.simplifySloppy(l, pos, 3, null, want, 1)[0]; return some(z) ? z : [r, q, S.simplify(l, pos, 3, want, .5, [])[0], l].find(some); });
}
/** one body up close, one for far away, with the same corners */
function bodies(put, lists) { return lists.map(L => { const geo = new THREE.BufferGeometry(), n = put.position.count, all = new (n > 65535 ? Uint32Array : Uint16Array)(L.reduce((s, l) => s + l.length, 0)); for (const k in put) geo.setAttribute(k, put[k]); let a = 0; L.forEach((l, i) => { all.set(l, a); if (l.length) geo.addGroup(a, l.length, i); a += l.length; }); geo.setIndex(new THREE.BufferAttribute(all, 1)); geo.computeBoundingBox(); geo.boundingSphere = new THREE.Sphere(new V(0, 1, 0), 1.9); return geo; }); }
/** is a picture black nearly everywhere? */
function night(im) { try { const c = document.createElement('canvas'), n = c.width = c.height = 48, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 24) k++; return k > n * n * .93; } catch { return false; } }
const dyed = (l, bright, tinted) => new THREE.MeshLambertMaterial({ name: l.name, map: l.map, vertexColors: tinted, side: l.double ? THREE.DoubleSide : THREE.FrontSide, alphaTest: l.cut ? .5 : 0, ...(l.glow ? { emissive: l.glow.clone(), emissiveMap: l.glowMap } : {}), color: new THREE.Color(bright, bright, bright) }), lit = o => clamp(o.bright || 1, .4, 3);
/** from sixty metres on a body is a few dots tall. there its pictures are painted onto its corners, and it is drawn in one go instead of one time for each picture. adds: small, plainly */
function afar(s) {
  const G = s.far, I = G.index.array, uv = G.attributes.uv, was = G.attributes.color, n = G.attributes.position.count, C = new Float32Array(n * 3), W = new Float32Array(n), keep = [], c = new THREE.Color(), t = new THREE.Color();
  const read = q => { const im = q?.image; if (!im) return null; if (im.data) return { d: im.data, w: im.width, h: im.height }; const v = document.createElement('canvas'), w = v.width = Math.min(256, im.width), h = v.height = Math.min(256, im.height), x = v.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); return { d: x.getImageData(0, 0, w, h).data, w, h }; };
  for (const { start, count, materialIndex } of G.groups) {
    const m = s.materials[materialIndex], P = read(m.map), g = m.emissive?.getHex() && !m.emissiveMap ? m.emissive : null; for (let i = start; i < start + count; i += 3) {
      const T = [I[i], I[i + 1], I[i + 2]]; let see = 4; c.setRGB(1, 1, 1); if (P && uv) { c.setRGB(0, 0, 0); see = 0; for (let k = 0; k < 4; k++) { let u = 0, v = 0; T.forEach((q, j) => { const f = k === 3 ? 1 / 3 : j === k ? .7 : .15; u += uv.getX(q) * f; v += uv.getY(q) * f; }); const o = (Math.min(P.h - 1, Math.floor((v - Math.floor(v)) * P.h)) * P.w + Math.min(P.w - 1, Math.floor((u - Math.floor(u)) * P.w))) * 4; if (m.alphaTest && P.d[o + 3] < 128) continue; see++; c.add(t.setRGB(P.d[o] / 255, P.d[o + 1] / 255, P.d[o + 2] / 255, THREE.SRGBColorSpace)); } if (see) c.multiplyScalar(1 / see); }
      if (see < 2) continue; if (was && m.vertexColors) c.multiply(t.setRGB(...[0, 1, 2].map(k => T.reduce((a, q) => a + was.getComponent(q, k), 0) / 3))); if (g) c.add(g); keep.push(...T); for (const q of T) { C[q * 3] += c.r; C[q * 3 + 1] += c.g; C[q * 3 + 2] += c.b; W[q]++; }
    }
  }
  for (let i = 0; i < n; i++) if (W[i]) for (let k = 0; k < 3; k++) C[i * 3 + k] /= W[i]; const D = s.small = new THREE.BufferGeometry(); for (const k in G.attributes) if (k !== 'uv' && k !== 'color') D.setAttribute(k, G.attributes[k]); D.setAttribute('color', new THREE.BufferAttribute(C, 3)); D.setIndex(new THREE.BufferAttribute(new I.constructor(keep), 1)); D.boundingBox = G.boundingBox; D.boundingSphere = G.boundingSphere;
  s.plainly = new THREE.MeshLambertMaterial({ name: 'far', vertexColors: true, side: s.materials.some(m => m.side === THREE.DoubleSide) ? THREE.DoubleSide : THREE.FrontSide, color: s.materials[0].color.clone() }); return s;
}
/** a normal takes three bytes of four in our own files, and the fourth says how much a corner belongs to the jaw */
const spare = a => { if (!a.isInterleavedBufferAttribute || a.data.stride !== 4 || a.data.array.BYTES_PER_ELEMENT !== 1) return null; const d = a.data.array, out = new Uint8Array(a.count); for (let i = 0; i < out.length; i++) out[i] = Math.max(0, d[i * 4 + a.offset + 3]) * 2; return out; };
/** the small file of the Maker already fits: it is only unpacked. @returns null if somebody has changed it since */
async function ready(F, o) {
  const M = []; F.root.traverse(m => { if (m.isSkinnedMesh) M.push(m); }); const names = makeRig(F.made).map(b => b.name), A = M[0]?.geometry.attributes; if (!A || M.some(m => m.geometry.attributes.position !== A.position || !m.geometry.index) || !A.normal || !A.skinIndex || names.some((n, i) => (M[0].skeleton.bones[i]?.userData.name || M[0].skeleton.bones[i]?.name) !== n)) return null;
  const S = await simplifier(), n = A.position.count, pos = new Float32Array(n * 3), attr = new Float32Array(n * 5); for (let i = 0; i < n; i++) { pos[i * 3] = A.position.getX(i); pos[i * 3 + 1] = A.position.getY(i); pos[i * 3 + 2] = A.position.getZ(i); attr[i * 5] = A.normal.getX(i); attr[i * 5 + 1] = A.normal.getY(i); attr[i * 5 + 2] = A.normal.getZ(i); if (A.uv) { attr[i * 5 + 3] = A.uv.getX(i); attr[i * 5 + 4] = A.uv.getY(i); } }
  const near = M.map(m => Uint32Array.from(m.geometry.index.array)), put = { position: A.position, normal: A.normal, ...(A.uv ? { uv: A.uv } : {}), ...(A.color ? { color: A.color } : {}), skinIndex: A.skinIndex, skinWeight: A.skinWeight }, [G, D] = bodies(put, [near, less(S, near, LIMIT.far, true, pos, attr)]), tex = t => { if (t) t.anisotropy = 4; return t || null; }; if (G.index.count / 3 > LIMIT.near * 1.7) return null;
  const materials = M.map(({ material: m }) => dyed({ name: m.name, map: tex(m.map), double: m.side === THREE.DoubleSide, cut: m.alphaTest > 0, glow: m.emissive?.getHex() ? m.emissive : null, glowMap: tex(m.emissiveMap) }, lit(o), !!A.color)); return afar({ sex: F.made, ...bound(F.made, M[0].skeleton.bones.map(b => ({ p: b.position, q: b.quaternion }))), near: G, far: D, materials, looks: null, jaws: spare(A.normal), info: { was: G.index.count / 3, tris: G.index.count / 3, far: D.index.count / 3, parts: M.length, tall: G.boundingBox.max.y, odd: [], paintable: [] } });
}

export async function fit(F, o = {}) {
  let { root } = F, map = F.human, guess = false; if (!map) { let n = 0; root.traverse(b => { if (b.isBone) n++; }); if (n) map = pair(root); else { ({ root, map } = (await import('./bones.js')).giveBones(root)); guess = true; } } const miss = ['pelvis', 'upperarm_l', 'upperarm_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r'].filter(b => !map[b]); if (miss.length) throw new Error('its skeleton is not a person I know (missing: ' + miss.join(', ') + ')');
  // what belongs to the character: everything on its bones. ground, lights, coarse copies for far away and collision boxes do not
  const parts = [], bony = m => { for (let p = m.parent; p; p = p.parent) if (p.isBone) return p; return null; }, seen = m => { for (let p = m; p; p = p.parent) if (!p.visible) return false; return true; }; root.traverse(m => { if (m.isMesh && m.geometry.attributes.position && seen(m) && !/^(ucx|ubx|usp|ucp)_/i.test(m.name) && (m.isSkinnedMesh || bony(m))) parts.push(m); });
  const fine = parts.some(m => /lod[ _.-]?0/i.test(m.name)) ? parts.filter(m => !/lod[ _.-]?[1-9]/i.test(m.name)) : parts, skins = fine.filter(m => m.isSkinnedMesh); if (!skins.length) throw new Error('no part of the model is connected to its bones'); const { get, frame } = joints(root, skins, map);
  // up, left and forward in the file, and one unit for both
  const P = {}; for (const b in map) P[b] = at(get(map[b])); const mid = P.thigh_l.clone().add(P.thigh_r).multiplyScalar(.5), top = P.Head || P.neck_01 || P.upperarm_l.clone().add(P.upperarm_r).multiplyScalar(.5), u0 = top.clone().sub(mid), ax = ['x', 'y', 'z'].reduce((a, b) => Math.abs(u0[b]) > Math.abs(u0[a]) ? b : a), up = new V(); up[ax] = Math.sign(u0[ax]) || 1; const l0 = P.thigh_l.clone().sub(P.thigh_r), left = l0.addScaledVector(up, -l0.dot(up)).normalize(), turned = new M().makeBasis(left, up, left.clone().cross(up)).invert();
  const X = sex => { const { T } = rig(sex), a = P.foot_l && P.foot_r ? 'foot' : 'calf', t = P.Head ? 'Head' : P.neck_01 ? 'neck_01' : null, h = b => P[b].clone().applyMatrix4(turned).y, tall = (t ? h(t) : (h('upperarm_l') + h('upperarm_r')) / 2) - (h(a + '_l') + h(a + '_r')) / 2, s = (T[t || 'upperarm_l'].y - T[a + '_l'].y) / tall, m = new M().makeScale(s, s, s).multiply(turned).multiply(new M().makeTranslation(-mid.x, -mid.y, -mid.z)), x = {}; for (const b in P) x[b] = P[b].clone().applyMatrix4(m); return { m, x, T }; };
  let sex = o.sex || F.made; if (sex !== 'm' && sex !== 'f') sex = strain(X('m').x, rig('m').T) <= strain(X('f').x, rig('f').T) ? 'm' : 'f'; const { m: into, x, T: usual0 } = X(sex), { id, R: still, up: above } = rig(sex), T = build(x, usual0), own = new Map(Object.entries(map).map(([k, b]) => [b, k])); if (!Object.values(x).every(p => Number.isFinite(p.x + p.y + p.z))) throw new Error('its skeleton is broken');
  /** the bone of ours that a bone of the file follows */
  const boss = new Map(), core = Object.keys(x).filter(b => !FINGER.test(b)), follow = b => { if (boss.has(b)) return boss.get(b); let p = b; while (p && !own.has(p)) p = p.parent; let k = p && own.get(p); if (!k) { const q = at(get(b)).applyMatrix4(into); k = core.reduce((a, c) => x[c].distanceTo(q) < x[a].distanceTo(q) ? c : a); } k = k.replace(/^(pelvis|spine_0\d)$/, 'spine'); boss.set(b, k); return k; };
  const jawed = new Map(), jawOf = b => { if (!b || follow(b) !== 'Head') return 0; let v = jawed.get(b); if (v === undefined) jawed.set(b, v = own.has(b) ? 0 : CORNER.test(b.name) ? .4 : SOFT.test(b.name) ? .5 : JAW.test(b.name) ? 1 : jawOf(b.parent)); return v; };

  // every corner of every triangle, once
  const press = new Press(), pics = new Map(), kinds = [], odd = new Set(), maps = {}, paint = {}, corners = [], n3 = new M(), low = { foot_l: 9, foot_r: 9 }, raw = [], spots = new Map(), twice = new Set(); let had = 0;
  const sent = new Map(); for (const k in o.paint || {}) { const f = o.paint[k]; if (!sent.has(f)) { const t = new THREE.Texture(await createImageBitmap(f, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = !!F.fbx; sent.set(f, t); } paint[k] = sent.get(f); }
  // one part may only have the mask while another part has the colours of the same picture
  const bare = n => String(n || '').replace(/\.\w+$/, '').replace(/[_. -]\w{1,4}$/, '').toLowerCase(), colours = new Map(); for (const m of fine) for (const q of [m.material].flat()) if (q?.map?.image && /[_. -](d|c|color|diffuse|basecolor|albedo)(\.\w+)?$/i.test(q.map.name)) colours.set(bare(q.map.name), q.map);
  const kindOf = mat => {
    const map0 = paint[mat.name] || (mat.map?.image ? MASK.test(mat.map.name) && colours.get(bare(mat.map.name)) || mat.map : null), glow = mat.emissive && mat.emissive.r + mat.emissive.g + mat.emissive.b > .02 && (mat.emissiveMap?.image || !map0 || mat.emissive.getHex() !== 0xffffff) ? mat.emissive : null, gm = glow && mat.emissiveMap?.image ? mat.emissiveMap : null, key = [map0?.source.uuid || '', gm?.source.uuid || '', glow ? glow.getHexString() : '', mat.side, mat.transparent || mat.alphaTest > 0].join(); let k = kinds.find(q => q.key === key);
    if (!k) kinds.push(k = { key, map: map0, glowMap: gm, glow, double: mat.side !== THREE.FrontSide, soft: mat.transparent || mat.alphaTest > 0, name: mat.name, tris: 0, mask: !paint[mat.name] && !!map0 && MASK.test(map0.name), rough: mat.metalnessMap?.image ? mat.metalnessMap : null }); if (map0 && /[_. -](m|masks?|orm|mra|rma|mrao|n|normal)(\.\w+)?$/i.test(map0.name)) odd.add(mat.name); if (mat.map?.name) maps[mat.name] = mat.map.name; return k;
  };
  for (const m of fine) {
    const g = m.geometry, A = g.attributes, idx = g.index, n = idx ? idx.count : A.position.count, mats = Array.isArray(m.material) ? m.material : [m.material], groups = Array.isArray(m.material) && g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }]; if (!A.normal) g.computeVertexNormals();
    const skin = m.isSkinnedMesh, to = new M().multiplyMatrices(into, skin ? frame.get(m) : get(bony(m)).clone().multiply(bony(m).matrixWorld.clone().invert()).multiply(m.matrixWorld)), flip = to.determinant() < 0; n3.copy(to).invert().transpose(); const who = skin ? m.skeleton.bones.map(follow) : [follow(bony(m))], chew = skin ? m.skeleton.bones.map(jawOf) : [jawOf(bony(m))], sets = skin ? [[A.skinIndex, A.skinWeight], [A.joints_1, A.weights_1]].filter(s => s[0] && s[1]) : [], done = new Map(), breathe = breather();
    const vert = i => {
      if (done.has(i)) return done.get(i); const p = new V().fromBufferAttribute(A.position, i).applyMatrix4(to), q = new V().fromBufferAttribute(A.normal || g.attributes.normal, i).applyMatrix3(new THREE.Matrix3().setFromMatrix4(n3)).normalize(), w = {}; let jaw = 0; if (!skin) { w[who[0]] = 1; jaw = chew[0]; } else for (const [J, W] of sets) for (const c of 'xyzw') { const v = W[`get${c.toUpperCase()}`](i); if (v > .004) { const o = J[`get${c.toUpperCase()}`](i), b = who[o]; if (b) { w[b] = (w[b] || 0) + v; jaw += v * chew[o]; } } }
      let sum = 0, big = null; for (const b in w) { sum += w[b]; if (!big || w[b] > w[big]) big = b; } if (!sum) { big = 'spine'; w.spine = sum = 1; } for (const b in w) w[b] /= sum; const f = big.replace('ball', 'foot'); if (f in low) low[f] = Math.min(low[f], p.y); const s = `${Math.round(p.x * 5e3)},${Math.round(p.y * 5e3)},${Math.round(p.z * 5e3)}`; if (!spots.has(s)) spots.set(s, spots.size); raw.push({ p, n: q, w, s: spots.get(s), j: w.Head ? Math.min(1, jaw / sum / w.Head) : 0 }); done.set(i, raw.length - 1); return raw.length - 1;
    };
    for (const G of groups) {
      const mat = mats[G.materialIndex || 0] || mats[0]; if (!mat || mat.visible === false || (mat.transparent && mat.opacity < .35 && !mat.map)) continue; const k = kindOf(mat), uvs = A[k.map?.channel ? `uv${k.map.channel}` : 'uv'] || A.uv, C = !k.map && mat.vertexColors && A.color ? A.color : null, tint = o.fbx || F.fbx && k.map ? new THREE.Color(1, 1, 1) : mat.color || new THREE.Color(1, 1, 1), uv = new THREE.Vector2(); k.map?.updateMatrix?.();
      for (let t = G.start; t + 2 < Math.min(n, G.start + G.count); t += 3) { await breathe(); had++; const three = (flip ? [0, 2, 1] : [0, 1, 2]).map(c => idx ? idx.getX(t + c) : t + c);
        // some files have a part twice in the same place, hair above all: once is enough
        { const q = three.map(i => raw[vert(i)].s); if (k.double) q.sort((a, b) => a - b); else while (q[0] > q[1] || q[0] > q[2]) q.push(q.shift()); const d = `${kinds.indexOf(k)}:${q}`; if (twice.has(d)) continue; twice.add(d); }
        k.tris++; for (const i of three) { let a = 0, b = 0; if (uvs) { uv.fromBufferAttribute(uvs, i); if (k.map) uv.applyMatrix3(k.map.matrix); a = uv.x; b = k.map?.flipY || k.glowMap?.flipY ? 1 - uv.y : uv.y; } corners.push({ v: vert(i), k, u: a, t: b, c: C ? [C.getX(i) * tint.r, C.getY(i) * tint.g, C.getZ(i) * tint.b] : [tint.r, tint.g, tint.b] }); } }
    }
  }
  // some programs write what glows as a second body over the first one, black all over with a few bright dots: without it, or the skin is black
  { const dark = kinds.filter(k => k.map && !k.glow && k.tris > 60 && night(k.map.image)), key = i => [0, 1, 2].map(c => raw[corners[i + c].v].s).sort((a, b) => a - b).join(), under = new Set(); if (dark.length && dark.length < kinds.length) { for (let i = 0; i < corners.length; i += 3) if (!dark.includes(corners[i].k)) under.add(key(i)); for (const k of dark) { let same = 0; for (let i = 0; i < corners.length; i += 3) if (corners[i].k === k && under.has(key(i))) same++; if (same < k.tris * .6) continue; const L = corners.filter(c => c.k !== k); corners.length = 0; for (const c of L) corners.push(c); kinds.splice(kinds.indexOf(k), 1); } } }
  if (corners.length < 90) throw new Error('there is hardly anything to see in it');

  // the biggest pictures stay pictures, what is left over is painted onto the corners
  const order = kinds.filter(k => k.map).sort((a, b) => b.tris - a.tris), shrink = (t, px) => { if (!pics.has(t.source.uuid)) pics.set(t.source.uuid, press.run(t, px)); return pics.get(t.source.uuid); }; order.forEach((k, i) => { k.pic = shrink(k.map, i < 2 ? LIMIT.px : LIMIT.px / 2); k.flat = !k.pic || i >= LIMIT.maps; if (k.glowMap) k.glowPic = shrink(k.glowMap, LIMIT.px / 2); });
  const wants = new Set();
  // a mask instead of colours: the clothes get the colours of o.dye, bare skin that of the face
  const dye = { ...DYE, ...o.dye }, masks = order.filter(k => k.mask && k.pic); if (masks.length) {
    // the usual colour of a part that has a real picture
    const usual = (k, part) => { const S = [[], [], []]; for (let i = 0; i < corners.length; i += part) if (corners[i].k === k) { const p = pixel(k.pic, corners[i].u, corners[i].t); for (let j = 0; j < 3; j++) S[j].push(k.pic.data[p + j]); } return S[0].length > 20 ? S.map(l => l.sort((a, b) => a - b)[l.length >> 1]) : null; }, called = k => k.name + ' ' + k.map.name, real = f => order.find(k => !k.mask && k.pic && f(called(k))), hex = l => '#' + l.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
    const face = real(n => FACIAL.test(n) && !HAIRY.test(n)), locks = real(n => HAIRY.test(n)), tone = dye.skin ? new THREE.Color(dye.skin).convertLinearToSRGB().toArray().map(v => v * 255) : face && usual(face, 5) || [196, 146, 118], strands = dye.hair || hex(locks && usual(locks, 3) || [74, 52, 38]);
    for (const k of masks) {
      if (!dyeable(k.pic)) continue; const mane = HAIRY.test(called(k)), head = !mane && FACIAL.test(called(k)); k.dyed = true; if (!mane && !head) for (const w of ['top', 'sleeves', 'legs', 'leather', 'metal']) wants.add(w); if ((mane || head) && !locks) wants.add('hair'); if (!mane && !face) wants.add('skin');
      natural(k.pic, !mane && k.rough ? press.run(k.rough, 1024) : null, tone, { ink: '#2b2623', pale: '#e6e0d6', ...dye, hair: strands }, cloths(k, corners, raw, mane ? 'hair' : head ? 'head' : ''));
      if (head) { const T = []; for (let i = 0; i + 2 < corners.length; i += 3) if (corners[i].k === k) { const t = [corners[i], corners[i + 1], corners[i + 2]]; t.raw = raw; T.push(t); } const E = eyeballs(T, raw); if (E.length) { gaze(k.pic, E, dye.eyes || '#6b4a2a'); wants.add('eyes'); } }
    }
  } press.end();
  for (const k of order) if (k.soft && k.pic && !k.dyed) {
    // some files keep something else in the alpha: if hardly anything of a part were visible, it is not transparency
    let see = 0, sum = 0, n = 0; for (let i = 0; i < corners.length; i += 3) { if (corners[i].k !== k) continue; const [a, b, c] = [corners[i], corners[i + 1], corners[i + 2]], v = k.pic.data[pixel(k.pic, (a.u + b.u + c.u) / 3, (a.t + b.t + c.t) / 3) + 3]; n++; sum += v; if (v >= 128) see++; } const small = n < corners.length / 3 * .06; if (see / n < .3 && small && sum / n > 3) k.gone = true; else k.cut = see / n >= .3 && see < n * .995;
  }
  for (const k of order) if (k.pic && !k.cut) for (let i = 3; i < k.pic.data.length; i += 4) k.pic.data[i] = 255;
  for (const k of kinds) if (k.glowPic) for (let i = 3; i < k.glowPic.data.length; i += 4) k.glowPic.data[i] = 255;
  // a glow without colours only says where and how much: it shines in the colour that is there
  for (const k of kinds) if (k.glowPic && k.pic) { const { data: d, w, h } = k.glowPic; let grey = true; for (let i = 0; i < d.length && grey; i += 4) grey = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 12; if (!grey) continue; const data = d.slice(); for (let i = 0; i < d.length; i += 4) if (d[i] > 2) { const n = i / 4, p = pixel(k.pic, (n % w + .5) / w, ((n / w | 0) + .5) / h); for (let j = 0; j < 3; j++) data[i + j] = d[i + j] * k.pic.data[p + j] / 255; } k.glowPic = { ...k.glowPic, data }; }
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, looks = [], slot = new Map(); for (const c of corners) { const k = c.k; if (k.flat && k.pic) { const i = pixel(k.pic, c.u, c.t); c.c = [0, 1, 2].map(j => c.c[j] * lin(k.pic.data[i + j])); } }
  for (const k of [...kinds].sort((a, b) => b.tris - a.tris)) { if (k.gone) continue; const flat = !k.pic || k.flat, key = flat ? `flat${k.double}${k.glow ? k.glow.getHexString() : ''}` : k.key; let i = looks.findIndex(l => l.key === key); if (i < 0) { looks.push({ key, name: k.name || 'skin', double: k.double, cut: !flat && !!k.cut, pic: flat ? null : k.pic, glow: k.glow, glowPic: flat ? null : k.glowPic }); i = looks.length - 1; } slot.set(k, i); }

  // into our pose
  const { move, turn, H } = plan(x, T, low), spine = [['pelvis', 0], ['spine_01', T.spine_01.y], ['spine_02', T.spine_02.y], ['spine_03', T.spine_03.y]], hipY = T.thigh_l.y;
  // our skeleton goes into the pose of the file: there a corner hangs on several bones without being pulled about, whatever the arms do in our own rest pose
  const J = [], back = {}; { const A = {}, Z = {}; for (const b in id) { const a = above[b], t = turn[b] || (a && Z[a]) || new Q(), q = t.clone().invert().multiply(still[b]), p = a ? T[b].clone().sub(T[a]).applyQuaternion(still[a].clone().invert()) : T[b].clone(); Z[b] = t; A[b] = { q, p: a ? p.clone().applyQuaternion(A[a].q).add(A[a].p) : p.clone() }; J[id[b]] = { p, q: a ? A[a].q.clone().invert().multiply(q) : q.clone() }; const o = A[b].p, r = t.clone().invert(); back[b] = v => v.sub(T[b]).applyQuaternion(r).add(o); } }
  const fits = bound(sex, J), air = breather(); for (const v of raw) {
    await air(); const p = new V(), W = {}, o = move.spine(v.p); for (const b in v.w) p.addScaledVector(b === 'spine' ? o : back[b](move[b](v.p)), v.w[b]); v.p = p;
    for (const b in v.w) { if (b !== 'spine') { W[b] = (W[b] || 0) + v.w[b]; continue; } let a = 'pelvis', c = 'pelvis', t = 0; for (let i = 3; i > 0; i--) { t = sm(spine[i][1] - .06, spine[i][1] + .06, o.y); if (t > 0) { a = spine[i - 1][0]; c = spine[i][0]; break; } } let hip = v.w[b]; const skirt = a === 'pelvis' && t === 0 ? sm(hipY - .02, hipY - .36, o.y) * .72 * (1 - sm(.2, .34, H.z - o.z)) : 0; if (skirt > 0) for (const [s, d] of [['_l', 1], ['_r', -1]]) { const k = v.w[b] * skirt * sm(-.09, .09, o.x * d); W['thigh' + s] = (W['thigh' + s] || 0) + k; hip -= k; } W[a] = (W[a] || 0) + hip * (1 - t); W[c] = (W[c] || 0) + hip * t; }
    const L = Object.entries(W).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = L.reduce((s, e) => s + e[1], 0); v.b = [0, 0, 0, 0]; v.s = [0, 0, 0, 0]; let rest = 255; L.forEach(([b, w], i) => { v.b[i] = id[b]; v.s[i] = i === L.length - 1 ? rest : Math.min(rest, Math.round(w / sum * 255)); rest -= v.s[i]; });
  }

  // equal corners become one, then as many triangles go as a Chromebook does not want to see
  const lists = looks.map(() => []), same = new Map(), U = { p: [], n: [], uv: [], c: [], b: [], s: [], j: [] }; let tinted = false; for (let i = 0; i < corners.length; i += 3) {
    await air(); if (corners[i].k.gone) continue; const g = slot.get(corners[i].k), L = looks[g], tri = []; for (let j = 0; j < 3; j++) { const c = corners[i + j], v = raw[c.v], uv = L.pic || L.glowPic ? [c.u, c.t] : [0, 0], key = `${g} ${Math.round(v.p.x * 1e4)} ${Math.round(v.p.y * 1e4)} ${Math.round(v.p.z * 1e4)} ${Math.round(v.n.x * 24)} ${Math.round(v.n.y * 24)} ${Math.round(v.n.z * 24)} ${Math.round(uv[0] * 4096)} ${Math.round(uv[1] * 4096)} ${Math.round(c.c[0] * 99)} ${Math.round(c.c[1] * 99)} ${Math.round(c.c[2] * 99)} ${Math.round(v.j * 12)}`; let k = same.get(key); if (k === undefined) { same.set(key, k = U.p.length / 3); U.p.push(v.p.x, v.p.y, v.p.z); U.n.push(v.n.x, v.n.y, v.n.z); U.uv.push(...uv); U.c.push(...c.c); U.b.push(...v.b); U.s.push(...v.s); U.j.push(Math.round(v.j * 255)); if (c.c.some(z => z < .985)) tinted = true; } tri.push(k); } if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) lists[g].push(...tri);
  }
  const S = await simplifier(), N = U.p.length / 3, pos = new Float32Array(U.p), attr = new Float32Array(N * 6); for (let i = 0; i < N; i++) { attr.set(U.n.slice(i * 3, i * 3 + 3), i * 6); attr[i * 6 + 3] = U.uv[i * 2]; attr[i * 6 + 4] = U.uv[i * 2 + 1]; attr[i * 6 + 5] = U.j[i] / 255; }
  const near = less(S, lists, LIMIT.near, false, pos, attr), far = less(S, near, LIMIT.far, true, pos, attr), use = new Int32Array(N).fill(-1); let used = 0; for (const l of near) for (const i of l) if (use[i] < 0) use[i] = used++; const pick = (A, k, T) => { const out = new T(used * k); for (let i = 0; i < N; i++) if (use[i] >= 0) for (let j = 0; j < k; j++) out[use[i] * k + j] = A[i * k + j]; return out; };
  const put = { position: new THREE.BufferAttribute(pick(U.p, 3, Float32Array), 3), normal: new THREE.BufferAttribute(pick(U.n, 3, Float32Array), 3), uv: new THREE.BufferAttribute(pick(U.uv, 2, Float32Array), 2), ...(tinted ? { color: new THREE.BufferAttribute(pick(U.c, 3, Float32Array), 3) } : {}), skinIndex: new THREE.BufferAttribute(pick(U.b, 4, Uint8Array), 4), skinWeight: new THREE.BufferAttribute(pick(U.s, 4, Uint8Array), 4, true) };
  const [G, D] = bodies(put, [near, far].map(L => L.map(l => l.map(v => use[v])))), box = G.boundingBox; if (!(box.max.y > .8 && box.max.y < 4)) throw new Error('its bones and its body do not belong together');
  const made = new Map(), tex = p => { if (!p) return null; if (!made.has(p)) made.set(p, texture(p)); return made.get(p); }, materials = looks.map(l => dyed({ ...l, map: tex(l.pic), glowMap: tex(l.glowPic) }, lit(o), tinted));
  return afar({ sex, ...fits, near: G, far: D, materials, looks, jaws: pick(U.j, 1, Uint8Array), info: { was: had, tris: G.index.count / 3, far: D.index.count / 3, parts: materials.length, tall: box.max.y, odd: [...odd], guess, maps, dyes: [...wants], paintable: [...new Set(kinds.map(k => k.name).filter(Boolean))] } });
}

// ---------------------------------------------------------------- soft joints
// skin that hangs on two bones gets thin where they bend or turn against each other. so a body from a file has twelve more bones, which only go part of the way (animation.js moves them):
// the shoulder, the elbow, the wrist and the knee at half of the bend, and the turning of an arm is spread over its whole length
export const HELP = ['shoulder', 'upper', 'elbow', 'fore', 'wrist', 'knee'].flatMap(n => SIDES.map(s => n + s)).concat('jaw');
/** a head without a jaw: where would its mouth be? about a fifth of the way up from the chin, which is the lowest thing that looks forward in the middle of the face. everything from there down can move. @returns 0..255 for every corner, or null for a head without a face */
function guess(suit) {
  const { near: G, at: T } = suit, P = G.attributes.position, J = G.attributes.skinIndex, W = G.attributes.skinWeight, H = rig(suit.sex).id.Head, n = P.count, own = [], v = new V(), at = i => v.fromBufferAttribute(P, i).sub(T.Head), out = new Uint8Array(n); for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) if (J.getComponent(i, k) === H) w += W.getComponent(i, k); if (w > .6) own.push(i); } if (own.length < 60) return null;
  let top = 0, wide = 0, face = 0, chin = 9; for (const i of own) { at(i); top = Math.max(top, v.y); if (Math.abs(v.y) < .06) { if (Math.abs(v.x) < .03) face = Math.max(face, v.z); if (v.z > 0) wide = Math.max(wide, Math.abs(v.x)); } } if (face < .05 || wide < .04) return null;
  for (const i of own) { at(i); if (Math.abs(v.x) < wide * .3 && v.z > face * .55) chin = Math.min(chin, v.y); } const tall = clamp((top - chin) * .2, .034, .075), mouth = chin + tall;
  for (const i of own) { at(i); out[i] = Math.round(255 * (1 - sm(mouth - tall * .1, mouth + tall * .04, v.y)) * sm(face * .1, face * .62, v.z) * (1 - sm(wide * .5, wide * 1.05, Math.abs(v.x)))); } return out;
}
/** the jaw turns about a line from ear to ear and opens as far as it is deep */
function hinge(suit, jaws) { const P = suit.near.attributes.position, box = new THREE.Box3(), v = new V(); let n = 0; for (let i = 0; i < P.count; i++) if (jaws[i] > 150) { box.expandByPoint(v.fromBufferAttribute(P, i)); n++; } if (n < 8) return null; const deep = box.max.z - box.min.z, tall = box.max.y - box.min.y, p = new V((box.min.x + box.max.x) / 2, box.max.y, Math.min(box.min.z, box.max.z - .05)); return { p, turn: clamp(clamp(tall * .42, .012, .034) / Math.max(.05, deep), .08, .5) }; }
/** the same body for the skeleton with the helpers. they come after the usual bones, in the order of HELP */
export function supple(suit) {
  if (suit.soft) return suit; suit.soft = true; let jaws = suit.jaws; const real = jaws?.some(v => v > 100); if (!real) jaws = guess(suit); suit.mouth = jaws && hinge(suit, jaws); if (suit.mouth && !real) suit.mouth.turn *= .75; const { id } = rig(suit.sex), T = suit.at, first = Object.keys(id).length, A = suit.near.attributes, P = A.position, J = A.skinIndex, W = A.skinWeight, n = P.count, S = new Uint8Array(n * 4), U = new Uint8Array(n * 4), p = new V(), d = new V();
  const of = {}; HELP.forEach((h, i) => { of[h] = first + i; }); const name = Object.keys(id), along = (a, b) => { d.copy(T[b]).sub(T[a]); return (p.dot(d) - T[a].dot(d)) / d.lengthSq(); };
  // halfway: from the bone before to the one after, over the helper in the middle
  const half = (w, a, b, h) => { const s = (w[a] || 0) + (w[b] || 0); if (!w[a] || !w[b]) return; const r = w[b] / s; w[h] = s * (1 - Math.abs(2 * r - 1)); w[a] = s * Math.max(0, 1 - 2 * r); w[b] = s * Math.max(0, 2 * r - 1); };
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(P, i); const w = {}; for (let k = 0; k < 4; k++) { const v = W.getComponent(i, k); if (v > 0) { const b = name[J.getComponent(i, k)]; w[b] = (w[b] || 0) + v; } }
    if (suit.mouth && jaws[i] && w.Head) { w.jaw = w.Head * jaws[i] / 255; w.Head -= w.jaw; }
    for (const s of SIDES) {
      const u = 'upperarm' + s, l = 'lowerarm' + s, h = 'hand' + s; half(w, 'calf' + s, 'thigh' + s, 'knee' + s);
      half(w, l, h, 'wrist' + s); half(w, u, l, 'elbow' + s); if (w[l]) { const t = sm(.1, .7, along(l, h)); w['fore' + s] = w[l] * t; w[l] *= 1 - t; }
      if (w[u]) { const t = 1 - sm(.12, .7, along(u, l)), rest = Object.keys(w).filter(b => /^(clavicle|spine|neck|pelvis)/.test(b)), o = rest.reduce((a, b) => a + w[b], 0), v = w[u] * t; w['upper' + s] = v; w[u] -= v; if (o > 0 && v > 0) { const r = v / (o + v), m = (o + v) * (1 - Math.abs(2 * r - 1)), k = Math.max(0, 1 - 2 * r) * (o + v) / o; w['shoulder' + s] = m; w['upper' + s] = (o + v) * Math.max(0, 2 * r - 1); for (const b of rest) w[b] *= k; } }
    }
    const L = Object.entries(w).filter(e => e[1] > .002).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = L.reduce((a, e) => a + e[1], 0) || 1; let left = 255; L.forEach(([b, v], k) => { S[i * 4 + k] = of[b] ?? id[b]; const x = k === L.length - 1 ? left : Math.min(left, Math.round(v / sum * 255)); U[i * 4 + k] = x; left -= x; });
  }
  suit.plain = { skinIndex: J, skinWeight: W }; const a = new THREE.BufferAttribute(S, 4), b = new THREE.BufferAttribute(U, 4, true); for (const g of [suit.near, suit.far, suit.small]) { g.setAttribute('skinIndex', a); g.setAttribute('skinWeight', b); } return suit;
}

/** the fitted character as one small file */
export async function packSkin(suit, name) {
  const images = [], at = new Map(), add = async p => { if (!p) return -1; if (at.has(p)) return at.get(p); const c = document.createElement('canvas'); c.width = p.w; c.height = p.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), 0, 0); const b = await new Promise(r => c.toBlob(r, p.pixels ? 'image/png' : 'image/webp', .88)); images.push({ type: b.type, pixels: p.pixels, bytes: new Uint8Array(await b.arrayBuffer()) }); at.set(p, images.length - 1); return images.length - 1; }, materials = [];
  for (const l of suit.looks) materials.push({ name: l.name, double: l.double, cut: l.cut, map: await add(l.pic), glow: l.glow ? l.glow.toArray().map(v => Math.min(1, v)) : null, glowMap: await add(l.glowPic) }); const g = suit.near.clone(); for (const k in suit.plain) g.setAttribute(k, suit.plain[k]); return write3d({ name, sex: suit.sex, jaws: suit.jaws, bones: posed(suit.sex, suit.joints), geometry: g, materials, images });
}
export function dropSkin(s) { s.near.dispose(); s.far.dispose(); s.small.dispose(); s.plainly.dispose(); for (const m of s.materials) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); } }
