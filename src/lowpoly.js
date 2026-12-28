// Small modelling kit: builds flat-shaded, vertex-coloured meshes from boxes, prisms, blobs and extrusions.
// Vertex colour alpha keeps the surface type used by materials.js: (id + (tintable ? .5 : 0)) / 16.
import * as THREE from '../vendor/three/three.module.js';
import { rng } from './util.js';

export const MAT = { plain: 0, cloth: 1, leather: 2, leaf: 3, metal: 4, rubber: 5, planks: 6, brick: 7, concrete: 8, shingle: 9, corrugated: 10, tiles: 11, glow: 12, glass: 13, wood: 14, hex: 15 };
const C = new THREE.Color(), lin = {}, HSL = {};
/** colour string -> [r, g, b, alpha code]; "tint" marks faces that take the instance colour */
export function col(hex, mat = 'plain', tint = false) { const k = hex + mat + tint; if (!lin[k]) { C.set(hex); lin[k] = [C.r, C.g, C.b, ((typeof mat === 'number' ? mat : MAT[mat]) + (tint ? .5 : 0)) / 16]; } return lin[k]; }
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k, c[3]];
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3]];
const E = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), I = new THREE.Matrix4();
const v = new THREE.Vector3();

export class Lowpoly {
  constructor(seed = 1) { this.pos = []; this.col = []; this.m = new THREE.Matrix4(); this.stack = []; this.R = rng(seed); this.jit = 0; this.sg = []; this.soften = []; this.cur = 0; }
  /** everything fn draws gets round shading: k 1 completely smooth, lower keeps some of the edges */
  soft(k, fn) { const was = this.cur; this.soften.push(k); this.cur = this.soften.length; fn(this); this.cur = was; return this; }
  /** run fn with everything it draws moved, turned and scaled */
  at(x, y, z, o, fn) { if (typeof o === 'function') { fn = o; o = {}; } this.stack.push(this.m.clone()); const s = o.s ?? 1; I.compose(P.set(x, y, z), Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), Array.isArray(s) ? S.set(...s) : S.set(s, s, s)); this.m.multiply(I); fn(this); this.m.copy(this.stack.pop()); return this; }
  vert(p) { v.set(p[0], p[1], p[2]).applyMatrix4(this.m); this.pos.push(v.x, v.y, v.z); }
  tri(a, b, c, k) { if (typeof k === 'function') k = k((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3); if (this.jit) k = shade(k, 1 + (this.R() - .5) * this.jit); this.vert(a); this.vert(b); this.vert(c); this.sg.push(this.cur); for (let i = 0; i < 3; i++) this.col.push(k[0], k[1], k[2], k[3]); return this; }
  quad(a, b, c, d, k) { if (typeof k === 'function') k = k((a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4); if (this.jit) k = shade(k, 1 + (this.R() - .5) * this.jit); const j = this.jit; this.jit = 0; this.tri(a, b, c, k).tri(a, c, d, k); this.jit = j; return this; }
  /** hexahedron from two rectangles: bottom (w0 x d0) at y0 and top (w1 x d1) at y1, the top shifted by (sx, sz) */
  frus(y0, y1, w0, d0, w1, d1, k, { sx = 0, sz = 0, x = 0, z = 0, cap = 3 } = {}) {
    const a = [[-w0, y0, -d0], [w0, y0, -d0], [w0, y0, d0], [-w0, y0, d0]].map(p => [p[0] / 2 + x, p[1], p[2] / 2 + z]), b = [[-w1, y1, -d1], [w1, y1, -d1], [w1, y1, d1], [-w1, y1, d1]].map(p => [p[0] / 2 + x + sx, p[1], p[2] / 2 + z + sz]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(a[j], a[i], b[i], b[j], k); } if (cap & 2) this.quad(b[3], b[2], b[1], b[0], k); if (cap & 1) this.quad(a[0], a[1], a[2], a[3], k); return this;
  }
  box(x, y, z, w, h, d, k, o = {}) { if (o.rx || o.ry || o.rz) return this.at(x, y, z, o, () => this.frus(-h / 2, h / 2, w, d, w * (o.tx ?? 1), d * (o.tz ?? 1), k, { sx: o.sx, sz: o.sz })); return this.frus(y - h / 2, y + h / 2, w, d, w * (o.tx ?? 1), d * (o.tz ?? 1), k, { x, z, sx: o.sx, sz: o.sz }); }
  /** stacked rings along Y. rings = [[y, rx, rz?, dx?, dz?], ...] */
  rings(R, n, k, { cap = 3, turn = 0, arc = Math.PI * 2 } = {}) {
    const pt = (r, i) => { const a = turn + i / n * arc; return [Math.sin(a) * r[1] + (r[3] || 0), r[0], Math.cos(a) * (r[2] ?? r[1]) + (r[4] || 0)]; }, kk = (q) => Array.isArray(k?.[0]) ? k[Math.min(q, k.length - 1)] : k;
    for (let q = 0; q < R.length - 1; q++) for (let i = 0; i < n; i++) { const a = pt(R[q], i), b = pt(R[q], i + 1), c = pt(R[q + 1], i + 1), d = pt(R[q + 1], i); if (R[q + 1][1] < 1e-4) this.tri(a, b, c, kk(q)); else if (R[q][1] < 1e-4) this.tri(a, c, d, kk(q)); else this.quad(a, b, c, d, kk(q)); }
    const full = arc > 6.28, top = R[R.length - 1], bot = R[0]; if (full && cap & 2 && top[1] > 1e-4) for (let i = 1; i < n - 1; i++) this.tri(pt(top, 0), pt(top, i), pt(top, i + 1), kk(R.length - 2)); if (full && cap & 1 && bot[1] > 1e-4) for (let i = 1; i < n - 1; i++) this.tri(pt(bot, 0), pt(bot, i + 1), pt(bot, i), kk(0)); return this;
  }
  cyl(x, y, z, r, h, n, k, o = {}) { return this.at(x, y, z, o, () => this.rings([[-h / 2, r], [h / 2, o.r2 ?? r]], n, k, { turn: o.turn ?? Math.PI / n })); }
  cone(x, y, z, r, h, n, k, o = {}) { return this.at(x, y, z, o, () => this.rings([[0, r], [h, 0]], n, k, { cap: o.cap ?? 1, turn: o.turn ?? 0 })); }
  /** faceted blob */
  blob(x, y, z, r, k, { detail = 1, sy = 1, sx = 1, sz = 1, bump = .12, flat = null } = {}) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, seen = new Map(), at = i => { const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; let q = seen.get(key); if (!q) { const b = 1 + (this.R() - .5) * 2 * bump; q = [x + p.getX(i) * r * sx * b, y + Math.max(flat ?? -9, p.getY(i)) * r * sy * b, z + p.getZ(i) * r * sz * b]; seen.set(key, q); } return q; };
    for (let i = 0; i < p.count; i += 3) this.tri(at(i), at(i + 1), at(i + 2), k); g.dispose(); return this;
  }
  /** polygon in the XY plane pushed out along Z */
  extrude(pts, d, k, z = 0) { const n = pts.length, f = pts.map(p => [p[0], p[1], z + d / 2]), b = pts.map(p => [p[0], p[1], z - d / 2]); const T = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []), cw = THREE.ShapeUtils.area(pts.map(p => new THREE.Vector2(p[0], p[1]))) < 0; for (const [i, j, l] of T) { const q = cw ? [j, i, l] : [i, j, l]; const e = (f[q[1]][0] - f[q[0]][0]) * (f[q[2]][1] - f[q[0]][1]) - (f[q[1]][1] - f[q[0]][1]) * (f[q[2]][0] - f[q[0]][0]) > 0 ? q : [q[1], q[0], q[2]]; this.tri(f[e[0]], f[e[1]], f[e[2]], k); this.tri(b[e[1]], b[e[0]], b[e[2]], k); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (cw) this.quad(f[i], f[j], b[j], b[i], k); else this.quad(b[i], b[j], f[j], f[i], k); } return this; }
  /** tapered beam between two points */
  beam(a, b, r0, r1, n, k, o = {}) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); this.stack.push(this.m.clone()); I.compose(P.set(...a), Q.setFromUnitVectors(S.set(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)); this.m.multiply(I); this.rings([[0, r0], [L, r1]], n, k, { turn: o.turn ?? Math.PI / n, cap: o.cap ?? 3 }); this.m.copy(this.stack.pop()); return this; }
  get tris() { return this.pos.length / 9; }
  /** finished geometry with face normals, box-projected uvs in metres and a trivial index */
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3, pos = new Float32Array(this.pos), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < n; i += 3) { a.fromArray(pos, i * 3); b.fromArray(pos, i * 3 + 3); c.fromArray(pos, i * 3 + 6); b.sub(a); c.sub(a); b.cross(c).normalize(); const X = Math.abs(b.x), Y = Math.abs(b.y), Z = Math.abs(b.z); for (let q = i; q < i + 3; q++) { nor[q * 3] = b.x; nor[q * 3 + 1] = b.y; nor[q * 3 + 2] = b.z; const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2]; uv[q * 2] = X > Y && X > Z ? z : x; uv[q * 2 + 1] = Y >= X && Y >= Z ? z : y; } }
    if (this.soften.length) { const sum = new Map(), key = (q, s) => `${s}|${Math.round(pos[q * 3] * 500)},${Math.round(pos[q * 3 + 1] * 500)},${Math.round(pos[q * 3 + 2] * 500)}`; for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i += 3) { const s = this.sg[i / 3]; if (!s) continue; for (let q = i; q < i + 3; q++) { const k = key(q, s); let e = sum.get(k); if (!pass) { if (!e) sum.set(k, e = [0, 0, 0]); for (let w = 0; w < 3; w++) e[w] += nor[q * 3 + w]; continue; } const L = Math.hypot(...e) || 1, m = this.soften[s - 1]; a.set(nor[q * 3] * (1 - m) + e[0] / L * m, nor[q * 3 + 1] * (1 - m) + e[1] / L * m, nor[q * 3 + 2] * (1 - m) + e[2] / L * m).normalize(); if (a.lengthSq() > .5) { nor[q * 3] = a.x; nor[q * 3 + 1] = a.y; nor[q * 3 + 2] = a.z; } } } }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.col), 4)); const ix = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
/** shapes given by their centre and size, which suits props better than the raw builder */
export const kit = l => ({
  at: (...a) => l.at(...a), box: (...a) => l.box(...a), quad: (...a) => l.quad(...a), tri: (...a) => l.tri(...a),
  cyl: (x, y, z, top, bottom, h, n, k) => l.cyl(x, y, z, bottom, h, n, k, { r2: top }), cone: (x, y, z, r, h, n, k) => l.cone(x, y - h / 2, z, r, h, n, k),
  blob: (x, y, z, a, b, c, detail, k) => l.blob(x, y, z, 1, k, { detail, sx: a, sy: b, sz: c, bump: .05 }), beam: (x, y, z, u, v, w, r, k) => l.beam([x, y, z], [u, v, w], r, r, 5, k),
});
export const model = (seed, fn) => { const l = new Lowpoly(seed); fn(l); return l.geometry(); };
void HSL;
