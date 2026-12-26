// One BatchedMesh holds every static model that shares a material, so the whole island is a couple of draw calls.
import * as THREE from '../vendor/three/three.module.js';
import { need } from './assets.js';

const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), CH = 40;
export const matrixAt = (x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx) => M.compose(P.set(x, y, z), Qt.setFromAxisAngle(UP, yaw), S.set(sx, sy, sz));

export class Batch {
  constructor(names, max, material, scene, { shadow = true } = {}) {
    let v = 0, n = 0; for (const k of names) { const g = need(k); v += g.attributes.position.count; n += g.index.count; }
    const b = this.mesh = new THREE.BatchedMesh(max, v, n, material); b.sortObjects = false; b.frustumCulled = false; b.castShadow = shadow; b.receiveShadow = true; b.matrixAutoUpdate = false;
    this.ids = {}; for (const k of names) { const g = need(k), c = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv', 'color']) c.setAttribute(a, g.attributes[a]); c.setIndex(g.index); this.ids[k] = b.addGeometry(c); }
    this.chunks = new Map(); this.info = []; this.max = max; this.count = 0; this.px = 1e9; this.pz = 1e9; this.dirty = false; scene.add(b);
  }
  /** returns an instance id. range = distance at which the instance stops being drawn */
  add(name, matrix, { tint, range = 420, lods } = {}) {
    const g = this.ids[name]; if (g === undefined) throw new Error('Batch has no geometry ' + name); if (this.count >= this.max) { this.max = Math.ceil(this.max * 1.25); this.mesh.setInstanceCount(this.max); }
    const id = this.mesh.addInstance(g); this.count++; this.mesh.setMatrixAt(id, matrix); this.mesh.setColorAt(id, C.set(tint ?? '#ffffff')); const x = matrix.elements[12], z = matrix.elements[14], key = Math.floor(x / CH) * 4096 + Math.floor(z / CH);
    let c = this.chunks.get(key); if (!c) this.chunks.set(key, c = { x: (Math.floor(x / CH) + .5) * CH, z: (Math.floor(z / CH) + .5) * CH, ids: new Set() }); c.ids.add(id); const I = this.info[id] = { c, range, vis: true, lods: lods?.map(n => this.ids[n]), lod: 0, x, z, tint, name }; this.show(I, id); return id;
  }
  show(I, id) { const d = Math.max(0, Math.hypot(I.x - this.px, I.z - this.pz)); const v = this.px > 1e8 || d < I.range; if (v !== I.vis) { I.vis = v; this.mesh.setVisibleAt(id, v); } if (v && I.lods) { const l = d < this.l0 ? 0 : d < this.l1 ? 1 : 2; if (l !== I.lod) { I.lod = l; this.mesh.setGeometryIdAt(id, I.lods[l]); } } }
  remove(id) { const I = this.info[id]; if (!I) return; I.c.ids.delete(id); this.info[id] = null; this.mesh.deleteInstance(id); this.count--; }
  set(id, matrix) { this.mesh.setMatrixAt(id, matrix); }
  /** multiplies the colour of one instance: 1, 1, 1 is normal */
  glow(id, r, g, b) { const I = this.info[id]; if (!I) return; C.set(I.tint ?? '#ffffff'); C.r *= r; C.g *= g; C.b *= b; this.mesh.setColorAt(id, C); }
  /** another shape at the same place */
  shape(id, name) { const I = this.info[id]; if (!I || I.name === name) return; I.name = name; this.mesh.setGeometryIdAt(id, this.ids[name]); }
  l0 = 45; l1 = 120;
  /** refresh visibility/LOD when the viewer moved. scale multiplies every range (quality setting) */
  update(x, z, scale = 1, force) {
    if (!force && Math.hypot(x - this.px, z - this.pz) < 6 && scale === this.scale) return; this.px = x; this.pz = z; this.scale = scale; this.l0 = 45 * scale; this.l1 = 120 * scale;
    for (const c of this.chunks.values()) { const d = Math.hypot(c.x - x, c.z - z); if (c.far === true && d > c.maxR * scale + 30) continue; let mr = 0; for (const id of c.ids) { const I = this.info[id]; mr = Math.max(mr, I.range); const q = Math.hypot(I.x - x, I.z - z), v = q < I.range * scale; if (v !== I.vis) { I.vis = v; this.mesh.setVisibleAt(id, v); } if (v && I.lods) { const l = q < this.l0 ? 0 : q < this.l1 ? 1 : 2; if (l !== I.lod) { I.lod = l; this.mesh.setGeometryIdAt(id, I.lods[l]); } } } c.maxR = mr; c.far = d > mr * scale + 30; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mesh.geometry.dispose(); }
}
