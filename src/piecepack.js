// Writes building pieces into a small .glb: only what the game reads, corners as whole numbers, pictures no bigger than the game shows them. Used by the Maker.
import * as THREE from '../vendor/three/three.module.js';

const SIDE = 1024, pad4 = n => n + 3 & ~3;
/** a picture of a material as a JPEG, or as a PNG when one can see through it */
async function shot(img) {
  const k = Math.min(1, SIDE / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); return { mimeType: b.type, bytes: new Uint8Array(await b.arrayBuffer()) };
}
/**
 * parts: what readPack gives, or [{ key, geometry }] for models of the game itself (they are painted with plain colours).
 * The names of the objects stay, and so do the names of their meshes: both say which piece it is.
 */
export async function packPieces(parts) {
  const J = { asset: { version: '2.0', generator: 'DRIFTFALL Maker' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] }, chunks = []; let at = 0;
  const view = (a, extra = {}) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); J.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length, ...extra }); chunks.push([at, b]); at = pad4(at + b.length); return J.bufferViews.length - 1; };
  const acc = (a, type, componentType, count, o = {}, v = {}) => J.accessors.push({ bufferView: view(a, v), componentType, count, type, ...o }) - 1;
  const solid = parts.map(p => p.geometry ? { key: p.key, main: [plain(p.geometry)], kids: [] } : p); let most = 1e-6; for (const p of solid) for (const q of [...p.main, ...p.kids]) for (const v of q.pos) most = Math.max(most, Math.abs(v)); const S = most / 32760, mats = new Map();
  /** the material of a mesh: its colour, its picture and how shiny it is */
  async function paint(M) {
    if (mats.has(M)) return mats.get(M); const m = { name: M?.name || 'paint', doubleSided: !!M && M.side === THREE.DoubleSide, pbrMetallicRoughness: { metallicFactor: M?.metalness ?? 0, roughnessFactor: M?.roughness ?? .8 } }, c = M?.color; if (c && c.getHex() !== 0xffffff) m.pbrMetallicRoughness.baseColorFactor = [c.r, c.g, c.b, 1]; const n = J.materials.push(m) - 1; mats.set(M, n);
    if (M?.map?.image) { let t = mats.get(M.map.image); if (t === undefined) { const q = await shot(M.map.image); (J.images ??= []).push({ mimeType: q.mimeType, bufferView: view(q.bytes) }); J.samplers ??= [{ wrapS: 10497, wrapT: 10497 }]; t = (J.textures ??= []).push({ source: J.images.length - 1, sampler: 0 }) - 1; mats.set(M.map.image, t); } m.pbrMetallicRoughness.baseColorTexture = { index: t }; } return n;
  }
  async function mesh(name, L) {
    const primitives = []; for (const q of L) {
      const G = q.mesh.geometry, A = G.attributes.uv, B = G.attributes.color, M = [q.mesh.material].flat(), n = q.pos.length / 3, P = new Int16Array(n * 4), N = new Int8Array(n * 4), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = P[i * 4 + k] = Math.round(q.pos[i * 3 + k] / S); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; N[i * 4 + k] = Math.round(q.nor[i * 3 + k] * 127); }
      const attributes = { POSITION: acc(P, 'VEC3', 5122, n, { min: lo, max: hi }, { byteStride: 8, target: 34962 }), NORMAL: acc(N, 'VEC3', 5120, n, { normalized: true }, { byteStride: 4, target: 34962 }) };
      if (A && M.some(m => m?.map)) { let small = true; for (let i = 0; i < n && small; i++) small = A.getX(i) >= 0 && A.getX(i) <= 1 && A.getY(i) >= 0 && A.getY(i) <= 1; const U = new (small ? Uint16Array : Float32Array)(n * 2), k = small ? 65535 : 1; for (let i = 0; i < n; i++) { U[i * 2] = A.getX(i) * k; U[i * 2 + 1] = A.getY(i) * k; } attributes.TEXCOORD_0 = acc(U, 'VEC2', small ? 5123 : 5126, n, small ? { normalized: true } : {}, { target: 34962 }); }
      if (B) { let white = true; for (let i = 0; i < n && white; i++) white = B.getX(i) > .995 && B.getY(i) > .995 && B.getZ(i) > .995; if (!white) { const C = new Uint8Array(n * 4).fill(255); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) C[i * 4 + k] = Math.round(Math.min(1, B.getComponent(i, k)) * 255); attributes.COLOR_0 = acc(C, 'VEC4', 5121, n, { normalized: true }, { target: 34962 }); } }
      const groups = M.length > 1 && G.groups.length ? G.groups : [{ start: 0, count: q.idx.length, materialIndex: 0 }]; for (const g of groups) { const I = q.idx.subarray(g.start, Math.min(q.idx.length, g.start + g.count)), wide = n > 65535, a = wide ? Uint32Array.from(I) : Uint16Array.from(I); primitives.push({ attributes, indices: acc(a, 'SCALAR', wide ? 5125 : 5123, a.length, {}, { target: 34963 }), material: await paint(M[g.materialIndex] || M[0]) }); }
    } return J.meshes.push({ name, primitives }) - 1;
  }
  const meshName = q => q.mesh.userData?.name || q.mesh.name; let x = 0;
  for (const p of solid) {
    const node = { name: p.key.replace(/\++$/, ''), mesh: await mesh(p.mesh || meshName(p.main[0]) || p.key, p.main), scale: [S, S, S], translation: [x++ % 8 * most * 2.4, 0, Math.floor((x - 1) / 8) * most * 2.4] }; J.scenes[0].nodes.push(J.nodes.push(node) - 1);
    if (p.kids.length) { node.children = []; for (const k of p.kids) node.children.push(J.nodes.push({ name: k.name || 'part', mesh: await mesh(k.name || 'part', [k]) }) - 1); }
  }
  J.buffers[0].byteLength = at; const head = new TextEncoder().encode(JSON.stringify(J)), h = pad4(head.length), out = new Uint8Array(28 + h + at), D = new DataView(out.buffer); D.setUint32(0, 0x46546c67, true); D.setUint32(4, 2, true); D.setUint32(8, out.length, true); D.setUint32(12, h, true); D.setUint32(16, 0x4e4f534a, true); out.fill(32, 20, 20 + h); out.set(head, 20); D.setUint32(20 + h, at, true); D.setUint32(24 + h, 0x004e4942, true); for (const [o, b] of chunks) out.set(b, 28 + h + o); return out.buffer;
}
/** a model of the game with the colours of its corners */
function plain(g) { const n = g.attributes.position.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = g.attributes.position.getComponent(i, k); nor[i * 3 + k] = g.attributes.normal.getComponent(i, k); } return { pos, nor, idx: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i), mesh: { name: '', material: null, geometry: { attributes: { color: g.attributes.color }, groups: [] } } }; }
