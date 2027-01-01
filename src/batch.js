// One BatchedMesh holds every static model that shares a material, so the whole island is a couple of draw calls.
import * as THREE from '../vendor/three/three.module.js';
import { need } from './assets.js';

const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), CH = 40;
export const matrixAt = (x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx) => M.compose(P.set(x, y, z), Qt.setFromAxisAngle(UP, yaw), S.set(sx, sy, sz));

/** Decides what is in the picture. A BatchedMesh would look at every single model of the island each frame; this looks at groups of them first, the closest groups first, so whatever stands in front also hides the rest from the graphics chip. */
const F = new THREE.Frustum(), PV = new THREE.Matrix4(), PL = new Float64Array(24);
export function cullable(mesh, groups) {
  let last = new Float64Array(16), n = -1; const bytes = mesh.geometry.getIndex().array.BYTES_PER_ELEMENT, info = mesh._geometryInfo, state = { dirty: true, ball: new Float32Array(0), part: new Int32Array(0) };
  /** what has to be known about one model, side by side in memory */
  state.put = (I, max) => { if (state.part.length < max * 2) { const b = new Float32Array(max * 4), p = new Int32Array(max * 2); b.set(state.ball); p.set(state.part); state.ball = b; state.part = p; } const g = info[I.g], k = I.id; state.ball[k * 4] = I.sx; state.ball[k * 4 + 1] = I.sy; state.ball[k * 4 + 2] = I.sz; state.ball[k * 4 + 3] = I.sr; state.part[k * 2] = g.start * bytes; state.part[k * 2 + 1] = g.count; state.dirty = true; };
  mesh.onBeforeRender = (renderer, scene, cam) => {
    PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const e = PV.elements; let same = !state.dirty; for (let i = 0; same && i < 16; i++) if (e[i] !== last[i]) same = false; if (same) return; for (let i = 0; i < 16; i++) last[i] = e[i]; state.dirty = false;
    F.setFromProjectionMatrix(PV, cam.coordinateSystem, cam.reversedDepth); F.planes.forEach((p, i) => { PL[i * 4] = p.normal.x; PL[i * 4 + 1] = p.normal.y; PL[i * 4 + 2] = p.normal.z; PL[i * 4 + 3] = p.constant; });
    const starts = mesh._multiDrawStarts, counts = mesh._multiDrawCounts, tex = mesh._indirectTexture, ids = tex.image.data, B = state.ball, P = state.part; let k = 0;
    for (const c of groups()) {
      if (c.far || !c.items.length) continue; let out = false, cut = false; for (let i = 0; i < 24; i += 4) { const d = PL[i] * c.sx + PL[i + 1] * c.sy + PL[i + 2] * c.sz + PL[i + 3]; if (d < -c.sr) { out = true; break; } if (d < c.sr) cut = true; } if (out) continue;
      if (!c.list) { c.list = []; for (const I of c.items) if (I.vis) c.list.push(I.id); } const L = c.list;
      for (let q = 0; q < L.length; q++) {
        const id = L[q]; if (cut) { const b = id * 4, x = B[b], y = B[b + 1], z = B[b + 2], r = -B[b + 3]; let gone = false; for (let i = 0; i < 24; i += 4) if (PL[i] * x + PL[i + 1] * y + PL[i + 2] * z + PL[i + 3] < r) { gone = true; break; } if (gone) continue; }
        starts[k] = P[id * 2]; counts[k] = P[id * 2 + 1]; ids[k++] = id;
      }
    }
    if (k || n) tex.needsUpdate = true; n = k; mesh._multiDrawCount = k; mesh._multiDrawBytesPerElement = bytes; mesh._visibilityChanged = false;
  };
  return state;
}
/** the ball around a group of models */
export function around(c, I) { const dx = I.sx - c.sx, dy = I.sy - c.sy, dz = I.sz - c.sz, d = Math.hypot(dx, dy, dz) + I.sr; if (c.sr < 0) { c.sx = I.sx; c.sy = I.sy; c.sz = I.sz; c.sr = I.sr; } else if (d > c.sr) { const r = (c.sr + d) / 2, k = d - I.sr > 1e-6 ? (r - c.sr) / (d - I.sr) : 0; c.sx += dx * k; c.sy += dy * k; c.sz += dz * k; c.sr = r + .001; } }

export class Batch {
  constructor(names, max, material, scene, { shadow = true } = {}) {
    let v = 0, n = 0; for (const k of names) { const g = need(k); v += g.attributes.position.count; n += g.index.count; }
    const b = this.mesh = new THREE.BatchedMesh(max, v, n, material); b.sortObjects = false; b.frustumCulled = false; b.castShadow = shadow; b.receiveShadow = true; b.matrixAutoUpdate = false;
    this.ids = {}; this.balls = []; for (const k of names) { const g = need(k), c = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv', 'color']) c.setAttribute(a, g.attributes[a]); c.setIndex(g.index); const id = this.ids[k] = b.addGeometry(c); c.computeBoundingSphere(); this.balls[id] = c.boundingSphere; }
    /* models that come with lighter versions of themselves change to them further away */ this.auto = {}; for (const k of names) if (this.ids[k + '~1'] !== undefined) this.auto[k] = [k, k + '~1', k + '~2'].map(n => this.ids[n] ?? this.ids[k + '~1']);
    this.chunks = new Map(); this.near = []; this.info = []; this.max = max; this.count = 0; this.px = 1e9; this.pz = 1e9; this.cull = cullable(b, () => this.near.length === this.chunks.size ? this.near : this.sorted()); scene.add(b);
  }
  sorted() { for (const c of this.chunks.values()) c.d = Math.hypot(c.x - this.px, c.z - this.pz); return this.near = [...this.chunks.values()].sort((a, b) => a.d - b.d); }
  /** returns an instance id. range = distance at which the instance stops being drawn */
  add(name, matrix, { tint, range = 420, lods } = {}) {
    const g = this.ids[name]; if (g === undefined) throw new Error('Batch has no geometry ' + name); if (this.count >= this.max) { this.max = Math.ceil(this.max * 1.25); this.mesh.setInstanceCount(this.max); }
    const id = this.mesh.addInstance(g); this.count++; this.mesh.setMatrixAt(id, matrix); this.mesh.setColorAt(id, C.set(tint ?? '#ffffff')); this.mesh._colorsTexture.image.data[id * 4 + 3] = 1; const x = matrix.elements[12], z = matrix.elements[14], key = Math.floor(x / CH) * 4096 + Math.floor(z / CH);
    let c = this.chunks.get(key); if (!c) this.chunks.set(key, c = { x: (Math.floor(x / CH) + .5) * CH, z: (Math.floor(z / CH) + .5) * CH, items: [], sx: 0, sy: 0, sz: 0, sr: -1, maxR: 0 }); const I = this.info[id] = { id, c, g, k: c.items.length, range, vis: true, lods: lods?.map(n => this.ids[n]) || this.auto[name], soon: !lods && !!this.auto[name], lod: 0, x, z, tint, name, sx: 0, sy: 0, sz: 0, sr: 0 }; c.items.push(I); c.list = null; if (range > c.maxR) c.maxR = range; this.ball(I, matrix); this.show(I, id); return id;
  }
  ball(I, m) { const b = this.balls[I.g], e = m.elements; P.copy(b.center).applyMatrix4(m); I.sx = P.x; I.sy = P.y; I.sz = P.z; I.sr = b.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10])); around(I.c, I); this.cull.put(I, this.max); }
  show(I, id) { const d = Math.max(0, Math.hypot(I.x - this.px, I.z - this.pz)); this.pick(I, id, this.px > 1e8 ? 0 : d, this.px > 1e8 ? 1 : this.scale || 1); if (I.vis) I.c.far = false; }
  pick(I, id, d, k) { const v = !I.hid && d < I.range * k; if (v !== I.vis) { I.vis = v; I.c.list = null; this.cull.dirty = true; } if (v && I.lods) { const l = d < (I.soon ? this.l0 * .3 : this.l0) ? 0 : d < (I.soon ? this.l1 * .3 : this.l1) ? 1 : 2; if (l !== I.lod) { I.lod = l; I.g = I.lods[l]; this.mesh.setGeometryIdAt(id, I.g); this.cull.put(I, this.max); } } }
  /** takes one instance out of the picture for a while (the piece that is being edited) */
  hide(id, on) { const I = this.info[id]; if (I && !!I.hid !== on) { I.hid = on; this.show(I, id); } }
  remove(id) { const I = this.info[id]; if (!I) return; const L = I.c.items, o = L.pop(); if (o !== I) { L[I.k] = o; o.k = I.k; } I.c.list = null; this.info[id] = null; this.mesh.deleteInstance(id); this.count--; this.cull.dirty = true; }
  set(id, matrix) { this.mesh.setMatrixAt(id, matrix); const I = this.info[id]; if (I) this.ball(I, matrix); }
  /** multiplies the colour of one instance: 1, 1, 1 is normal. pale: 0 to 1, how much of it is still a blueprint (pale blue boards). it travels in the fourth number of the colour */
  glow(id, r, g, b, pale = 0) { const I = this.info[id]; if (!I) return; C.set(I.tint ?? '#ffffff'); C.r *= r; C.g *= g; C.b *= b; this.mesh.setColorAt(id, C); this.mesh._colorsTexture.image.data[id * 4 + 3] = 1 + pale; }
  /** another shape at the same place */
  shape(id, name) { const I = this.info[id]; if (!I || I.name === name) return; I.name = name; I.g = this.ids[name]; I.lods = this.auto[name]; I.soon = !!I.lods; I.lod = 0; this.mesh.setGeometryIdAt(id, I.g); this.mesh.getMatrixAt(id, M); this.ball(I, M); }
  l0 = 45; l1 = 120;
  /** refresh visibility/LOD when the viewer moved. scale multiplies every range (quality setting) */
  update(x, z, scale = 1, force) {
    if (!force && Math.hypot(x - this.px, z - this.pz) < 6 && scale === this.scale) return; this.px = x; this.pz = z; this.scale = scale; this.l0 = 45 * scale; this.l1 = 120 * scale;
    for (const c of this.sorted()) { const far = c.d > c.maxR * scale + 30; if (c.far === true && far) continue; for (const I of c.items) this.pick(I, I.id, Math.hypot(I.x - x, I.z - z), scale); if (far !== c.far) { c.far = far; this.cull.dirty = true; } }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mesh.geometry.dispose(); }
}
