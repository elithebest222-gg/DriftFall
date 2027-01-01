// A small drone picks up whoever is out: it comes down in a blue beam, looks the player over from top to toe and flies off. Three of them at most, one mesh and one beam each.
import * as THREE from '../vendor/three/three.module.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { clamp, smooth } from './util.js';

const LONG = 2.9, HOVER = 2.7, MOST = 3; let shape = null, cone = null;
const part = (g, col, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ry = 0) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.scale(sx, sy, sz); g.rotateY(ry); g.translate(x, y, z); const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
function build() {
  const B = THREE.BoxGeometry, C = THREE.CylinderGeometry, L = [part(new THREE.IcosahedronGeometry(.24, 1), '#f2f5fa', 0, 0, 0, 1.25, .72, 1.25), part(new C(.315, .315, .07, 8), '#27324c'), part(new C(.1, .13, .1, 8), '#1d2740', 0, -.17), part(new C(.075, .075, .05, 8), '#58d8ff', 0, -.225), part(new B(.16, .07, .05), '#58d8ff', 0, .03, .3), part(new B(.03, .2, .03), '#27324c', 0, .25), part(new THREE.OctahedronGeometry(.045), '#ff8a2a', 0, .37)];
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x = Math.sin(a), z = Math.cos(a); L.push(part(new B(.06, .045, .36), '#8d99b3', x * .42, .04, z * .42, 1, 1, 1, a), part(new C(.05, .05, .12, 6), '#27324c', x * .6, .07, z * .6), part(new C(.2, .2, .018, 10), '#bfe9ff', x * .6, .14, z * .6)); }
  shape = mergeGeometries(L); shape.computeVertexNormals(); cone = new C(.09, .82, HOVER, 14, 1, true); cone.translate(0, -HOVER / 2 - .2, 0); const n = cone.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const up = cone.attributes.position.getY(i) > -HOVER / 2, k = up ? .5 : .07; a.set([.08 * k, .42 * k, 1 * k], i * 3); } cone.setAttribute('color', new THREE.BufferAttribute(a, 3));
}
export class Drones {
  constructor(scene) { if (!shape) build(); this.scene = scene; this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); this.light = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, fog: false, toneMapped: false }); this.list = []; }
  /** p: where somebody is out */
  call(p) { let d = this.list.find(q => q.t >= LONG); if (!d) { if (this.list.length >= MOST) d = this.list.reduce((a, b) => b.t > a.t ? b : a); else { d = { g: new THREE.Group(), beam: new THREE.Mesh(cone, this.light) }; d.g.add(new THREE.Mesh(shape, this.mat), d.beam); d.beam.renderOrder = 7; this.scene.add(d.g); this.list.push(d); } } Object.assign(d, { t: 0, x: p.x, y: p.y, z: p.z, turn: Math.random() * 6.28, spark: 0, dim: !!p.local }); d.g.visible = true; }
  update(dt, fx) {
    for (const d of this.list) {
      if (d.t >= LONG) continue; d.t += dt; if (d.t >= LONG) { d.g.visible = false; continue; } const t = d.t, down = smooth(0, .55, t), off = clamp((t - 2.35) / .55), on = smooth(.45, .7, t) * (1 - smooth(2.2, 2.4, t)); d.g.position.set(d.x + Math.sin(d.turn) * (1 - down) * 3 + Math.sin(d.turn + 2) * off * off * 7, d.y + HOVER + (1 - down) * 7 + Math.sin(t * 5) * .05 + off * off * 15, d.z + Math.cos(d.turn) * (1 - down) * 3 + Math.cos(d.turn + 2) * off * off * 7);
      d.g.rotation.set(Math.sin(t * 4) * .05 - off * .35, d.turn + t * 1.1, 0); d.beam.visible = on > .01 && !d.dim; /* the camera of whoever is out stands in the middle of it */ const w = on * (.86 + Math.sin(t * 9) * .14); d.beam.scale.set(w, 1, w); if (on > .4 && (d.spark -= dt) < 0) { d.spark = .045; const a = Math.random() * 6.28, r = Math.random() * .55; fx.add({ x: d.x + Math.cos(a) * r, y: d.y + .1, z: d.z + Math.sin(a) * r, vy: 2.2 + Math.random() * 1.6, tile: 13, size: .08 + Math.random() * .12, life: .9, col: [.35, 1.3, 2.6], add: 1 }); }
    }
  }
  dispose() { for (const d of this.list) d.g.removeFromParent(); this.mat.dispose(); this.light.dispose(); this.list = []; }
}
