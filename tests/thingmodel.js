// Made-up 3D models for the tests of the tab "Trees & things": a tree, a rock, a sofa and a fence as .glb, and the same kind of shape as a raw model file (a short text, then corners and triangles).
import { glb } from './gearmodel.js';
const GREEN = [.2, .6, .15], BROWN = [.35, .2, .1], GREY = [.5, .5, .55], RED = [.8, .1, .1];
export const tree = o => glb([['trunk', [0, 2, 0], [.5, 4, .5], BROWN], ['crown', [0, 5.5, 0], [4, 4, 4], GREEN]], o);
export const fence = o => glb([['rail', [0, .5, 0], [3, .1, .1], BROWN], ['low', [0, .25, 0], [3, .1, .1], BROWN], ['post', [0, .5, 0], [.15, 1, .15], BROWN]], o);
/** its back is at +X, so it has to be turned a quarter */
export const sofa = o => glb([['seat', [0, .25, 0], [.9, .5, 2.2], RED], ['back', [.38, .7, 0], [.2, .6, 2.2], RED]], o);
export const rock = o => glb([['stone', [5, 1, 5], [2, 2, 2], GREY]], o);
/** boxes: [[x, y, z of the middle], [size], surface]; in centimetres and with z up, as such files have it */
export function raw(name, boxes, o = {}) {
  const P = [], I = [], sec = new Map(), cut = o.cut || 3; for (const [c, s, m = 0] of boxes) { const T = []; for (let ax = 0; ax < 3; ax++) for (const d of [-1, 1]) { const u = (ax + 1) % 3, v = (ax + 2) % 3, at = P.length; for (let i = 0; i <= cut; i++) for (let j = 0; j <= cut; j++) { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = d / 2; p[u] = i / cut - .5; p[v] = j / cut - .5; n[ax] = d; P.push({ p: p.map((x, k) => (x * s[k] + c[k]) * 100), n }); } for (let i = 0; i < cut; i++) for (let j = 0; j < cut; j++) { const a = at + i * (cut + 1) + j, b = a + cut + 1; T.push(...(d > 0 ? [a, b + 1, b, a, a + 1, b + 1] : [a, b, b + 1, a, b + 1, a + 1])); } } (sec.get(m) || sec.set(m, []).get(m)).push(...T); }
  const S = [...sec].map(([m, T]) => { const from = I.length; I.push(...T); return [m, from, T.length, 1]; }), step = 28, io = P.length * step, J = { path: `/Made/Up/${name}.${name}`, lods: [{ screen: 1, vo: 0, nv: P.length, uvs: 1, half: true, col: true, idx: { o: io, n: I.length, wide: false }, sec: S }], mats: S.map((_, i) => `m${i}`) };
  const head = new TextEncoder().encode(JSON.stringify(J)), start = 4 + head.length + 15 & ~15, b = new Uint8Array(start + io + I.length * 2), D = new DataView(b.buffer); D.setUint32(0, head.length, true); b.set(head, 4); P.forEach((q, i) => { const at = start + i * step; q.p.forEach((v, k) => D.setFloat32(at + k * 4, v, true)); q.n.forEach((v, k) => { b[at + 16 + k] = Math.round((v + 1) * 127.5); }); b.fill(255, at + 24, at + 28); }); I.forEach((v, i) => D.setUint16(start + io + i * 2, v, true)); return b;
}
export const rawTree = name => raw(name, [[[0, 0, 2], [.5, .5, 4], 0], [[0, 0, 5.5], [4, 4, 4], 1]]);
