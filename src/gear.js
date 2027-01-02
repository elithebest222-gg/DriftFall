// Pickaxes and gliders made of somebody's own 3D files: the finished file of the Maker (.dfgear) and how the game shows what is in it. Reading 3D files is done in gearfile.js.
import * as THREE from '../vendor/three/three.module.js';

const enc = new TextEncoder(), dec = new TextDecoder(), PACK = 'DFGEAR01', ONE = 'DFGEAR1M', u8 = b => b instanceof Uint8Array ? b : new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength);
export const KINDS = ['pickaxe', 'glider'], GRIPS = ['bar', 'stick', 'pole'], MOST = 60;

// ---------------------------------------------------------------- the file: eight letters, the length of the text, the text, everything else
export function box(magic, make) {
  const parts = []; let at = 0; const put = b => { b = u8(b); const o = [at, b.length]; parts.push([at, b]); at += b.length + 3 & ~3; return o; }, head = enc.encode(JSON.stringify(make(put))), start = 12 + head.length + 3 & ~3, out = new Uint8Array(start + at);
  out.set(enc.encode(magic)); new DataView(out.buffer).setUint32(8, head.length, true); out.set(head, 12); for (const [o, b] of parts) out.set(b, start + o); return out;
}
export function open(b, magic) {
  const u = u8(b); if (u.length < 12 || dec.decode(u.subarray(0, 8)) !== magic) throw new Error('it is not a finished file of the Maker. Save it again there'); const n = new DataView(u.buffer, u.byteOffset).getUint32(8, true), start = 12 + n + 3 & ~3; if (n > 4e6) throw new Error('it is damaged. Save it again in the Maker'); if (u.length < 12 + n) return { need: start };
  let J; try { J = JSON.parse(dec.decode(u.subarray(12, 12 + n))); } catch { throw new Error('it is damaged. Save it again in the Maker'); } return { J, start, part: o => { if (!Array.isArray(o) || !(o[0] >= 0) || !(o[1] >= 0) || start + o[0] + o[1] > u.length) throw new Error('it is cut off. Upload it again'); return u.slice(start + o[0], start + o[0] + o[1]); } };
}
export const isGear = b => b.byteLength >= 12 && dec.decode(u8(b).subarray(0, 8)) === PACK;
const words = (v, n, d) => typeof v === 'string' && v.trim() ? v.trim().replace(/[<>&"]/g, '').slice(0, n) : d, num = (v, a, b, d) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d;
/** one entry, whoever wrote it. o: how it was turned in the Maker */
export function cleanGear(o = {}) {
  const id = 'my-' + String(o.id || o.name || 'gear').toLowerCase().replace(/^(my[- ])+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28), q = o.o || {}, at = Array.isArray(o.at) && o.at.length === 8 && o.at.every(Number.isFinite) ? o.at : [0, 0, 0, 0, 0, 0, 1, 1];
  return { id: id === 'my-' ? 'my-gear' : id, name: words(o.name, 24, 'My Gear'), kind: KINDS.includes(o.kind) ? o.kind : 'pickaxe', rarity: Math.round(num(o.rarity, 0, 4, 3)), by: words(o.by, 90, ''), grip: GRIPS.includes(o.grip) ? o.grip : 'bar', at, bright: num(o.bright, .4, 4, 1), o: { yaw: num(q.yaw, -360, 360, 0), pitch: num(q.pitch, -360, 360, 0), roll: num(q.roll, -360, 360, 0), size: num(q.size, .2, 5, 1), lift: num(q.lift, -3, 3, 0), hold: GRIPS.includes(q.hold) ? q.hold : '' }, ...(Array.isArray(o.data) ? { data: o.data } : {}) };
}
/** everything in one file. L: [{ ...entry, bytes }] */
export const packGear = L => box(PACK, put => ({ v: 1, gear: L.map(g => ({ ...cleanGear(g), data: put(g.bytes) })) }));
/** the beginning of the file: { need: that many bytes, please } or { gear: entries, start } */
export function headOfGear(b) { const H = open(b, PACK); if (H.need) return H; if (H.J.empty) return { gear: [], empty: true }; if (!Array.isArray(H.J.gear)) throw new Error('it is damaged. Save it again in the Maker'); const seen = new Set(); return { start: H.start, gear: H.J.gear.filter(g => g && typeof g === 'object' && Array.isArray(g.data)).slice(0, MOST).map(cleanGear).filter(g => !seen.has(g.id) && seen.add(g.id)) }; }
/** a whole file taken apart: [{ ...entry, bytes }] */
export function openGear(b) { const H = headOfGear(b); if (H.need) throw new Error('it is cut off. Upload it again'); const P = open(b, PACK); return H.gear.map(({ data, ...g }) => ({ ...g, bytes: P.part(data) })); }

// ---------------------------------------------------------------- one model: corners, triangles for near and far, pictures, and how it moves
const lin = v => v ** 2.2, gam = v => Math.max(0, Math.min(1, v)) ** (1 / 2.2);
/** numbers between the smallest and the largest value of each axis, in two bytes each */
function squeeze(L, size) { const lo = Array(size).fill(1e9), hi = Array(size).fill(-1e9); for (const a of L) for (let i = 0; i < a.length; i++) { const k = i % size; if (a[i] < lo[k]) lo[k] = a[i]; if (a[i] > hi[k]) hi[k] = a[i]; } const w = lo.map((v, k) => Math.max(1e-9, hi[k] - v)); return { lo, w, L: L.map(a => Uint16Array.from(a, (v, i) => Math.round((v - lo[i % size]) / w[i % size] * 65535))) }; }
const swell = (b, lo, w) => { const q = new Uint16Array(b.buffer, b.byteOffset, b.byteLength >> 1), n = lo.length; return Float32Array.from(q, (v, i) => lo[i % n] + v / 65535 * w[i % n]); };
/** M = { pos, nor, uv, col, tone: painted over (things.js), near: [corners of each surface], far, mid, mats: [{ map, glow, glowMap, double, cut }], pics: [{ type, bytes }], frames: [pos], dur } -> bytes */
export const packModel = M => box(ONE, put => {
  const n = M.pos.length / 3, P = squeeze([M.pos, ...M.frames || []], 3), U = M.uv && squeeze([M.uv], 2), I = l => put(n > 65535 ? Uint32Array.from(l) : Uint16Array.from(l));
  return { n, box: [P.lo, P.w], pos: put(P.L[0]), frames: P.L.slice(1).map(put), dur: M.dur || 0, nor: put(Int8Array.from(M.nor, v => Math.round(Math.max(-1, Math.min(1, v)) * 127))), ...(U ? { uvs: [U.lo, U.w], uv: put(U.L[0]) } : {}), ...(M.col ? { col: put(Uint8Array.from(M.col, v => Math.round(gam(v) * 255))) } : {}), near: M.near.map(I), far: M.far.map(I), ...(M.mid ? { mid: M.mid.map(I) } : {}), ...(M.tone ? { tone: put(M.tone) } : {}), mats: M.mats, pics: M.pics.map(p => [p.type, put(p.bytes)]) };
});
export function openModel(b) {
  const { J, need, part } = open(b, ONE); if (need || !J.n) throw new Error('it is damaged. Save it again in the Maker'); const I = o => { const q = part(o); return J.n > 65535 ? new Uint32Array(q.buffer, 0, q.length >> 2) : new Uint16Array(q.buffer, 0, q.length >> 1); }, pos = o => swell(part(o), ...J.box);
  const M = { pos: pos(J.pos), frames: (J.frames || []).map(pos), dur: J.dur || 0, nor: Float32Array.from(new Int8Array(part(J.nor).buffer), v => v / 127), uv: J.uv ? swell(part(J.uv), ...J.uvs) : null, col: J.col ? Float32Array.from(part(J.col), v => lin(v / 255)) : null, near: J.near.map(I), far: J.far.map(I), ...(J.mid ? { mid: J.mid.map(I) } : {}), ...(J.tone ? { tone: part(J.tone) } : {}), mats: J.mats, pics: J.pics.map(([type, o]) => ({ type, bytes: part(o) })) };
  if (M.pos.length !== J.n * 3 || M.frames.some(f => f.length !== M.pos.length) || [...M.near, ...M.far, ...M.mid || []].some(l => l.some(i => i >= J.n)) || (M.tone && M.tone.length !== J.n * 4) || (M.mid && M.mid.length !== M.mats.length) || M.near.length !== M.mats.length || M.far.length !== M.mats.length) throw new Error('it is damaged. Save it again in the Maker'); return M;
}

// ---------------------------------------------------------------- in the game
const picture = async p => { const im = await createImageBitmap(new Blob([p.bytes], { type: /^image\/\w+$/.test(p.type) ? p.type : 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; };
/** puts a model where the hands want it. at: place, turn, size (gearfile.js works them out) */
export async function buildGear(M, g) {
  const [x, y, z, a, b, c, w, k] = g.at, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(a, b, c, w).normalize(), new THREE.Vector3(k, k, k)), move = L => { const q = new THREE.BufferAttribute(L.slice(), 3); q.applyMatrix4(m); return q; }, pos = move(M.pos), nor = new THREE.BufferAttribute(M.nor.slice(), 3); nor.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(m));
  const T = await Promise.all(M.pics.map(picture)), put = { position: pos, normal: nor, uv: new THREE.BufferAttribute(M.uv || new Float32Array(M.pos.length / 3 * 2), 2), color: new THREE.BufferAttribute(M.col || new Float32Array(M.pos.length).fill(1), 3) };
  const body = L => { const G = new THREE.BufferGeometry(); for (const n in put) G.setAttribute(n, put[n]); const all = new (M.pos.length / 3 > 65535 ? Uint32Array : Uint16Array)(L.reduce((s, l) => s + l.length, 0)); let at = 0; L.forEach((l, i) => { all.set(l, at); if (l.length) G.addGroup(at, l.length, i); at += l.length; }); G.setIndex(new THREE.BufferAttribute(all, 1)); G.computeBoundingBox(); G.computeBoundingSphere(); return G; };
  const mats = M.mats.map(q => new THREE.MeshLambertMaterial({ map: T[q.map] || null, vertexColors: true, side: q.double ? THREE.DoubleSide : THREE.FrontSide, alphaTest: q.cut ? .5 : 0, color: new THREE.Color().setScalar(g.bright || 1), ...(q.glow ? { emissive: new THREE.Color().setRGB(...q.glow), emissiveMap: T[q.glowMap] || null } : {}) }));
  const near = body(M.near), far = body(M.far); if (M.frames.length) { const r = near.boundingSphere, p = new THREE.Vector3(); for (const f of M.frames) for (let i = 0; i < f.length; i += 3) r.radius = Math.max(r.radius, p.fromArray(f, i).applyMatrix4(m).distanceTo(r.center)); far.boundingSphere.copy(r); }
  return { near, far, mats, grip: g.grip, frames: M.frames.map(f => move(f).array), dur: M.dur, drop() { near.dispose(); far.dispose(); for (const q of mats) q.dispose(); for (const t of T) { t.dispose(); t.image?.close?.(); } } };
}
/** everything that is made of files: name of the model -> { state, load, make, drop } */
export const GEAR = {};
/** plain: what is in the hand if the file turns out to be broken */
export function addGear(model, plain, get, broken) {
  const E = GEAR[model] = { state: 'new', model: null, users: 0 }, who = new Set(); let job = null;
  E.load = () => job ??= (E.state = 'loading', (async () => { try { E.model = await get(); E.state = 'ready'; } catch (e) { E.state = 'broken'; broken(e); } for (const f of who) f(); who.clear(); })());
  E.drop = () => { if (!E.model || E.users) return; E.model.drop(); E.model = job = null; E.state = 'new'; };
  /** the thing in somebody's hand. until the file is there the hand is empty. whoever puts it away calls gone() */
  E.make = (instead, shadow) => {
    const root = new THREE.Group(), P = { root, points: {}, grip: 'bar' }; root.name = model; let lod = 0, t = Math.random() * 9, own = null, mesh = null, here = true; E.users++;
    const fill = () => { const G = E.model; if (!G) { const q = instead(plain); root.add(...q.root.children); return; } P.grip = G.grip; mesh = P.body = new THREE.Mesh(lod > 0 ? G.far : G.near, G.mats); mesh.castShadow = shadow; mesh.receiveShadow = shadow; mesh.userData.home = new THREE.Vector3(); root.add(mesh); };
    /** far away it has fewer triangles and holds still */
    P.far = l => { if (l === lod) return; lod = l; if (mesh) mesh.geometry = l > 0 ? E.model.far : own || E.model.near; };
    P.tick = dt => { const G = E.model; if (!mesh || !G?.frames.length || lod > 0) return; if (!own) { own = new THREE.BufferGeometry(); for (const k in G.near.attributes) own.setAttribute(k, G.near.attributes[k]); own.setAttribute('position', new THREE.BufferAttribute(new Float32Array(G.frames[0].length), 3).setUsage(THREE.DynamicDrawUsage)); own.setIndex(G.near.index); own.groups = G.near.groups; own.boundingBox = G.near.boundingBox; own.boundingSphere = G.near.boundingSphere; mesh.geometry = own; } t = (t + dt) % G.dur; const n = G.frames.length, q = t / G.dur * n, i = Math.floor(q) % n, f = q - Math.floor(q), a = G.frames[(i + n - 1) % n], b = G.frames[i], c = G.frames[(i + 1) % n], d = G.frames[(i + 2) % n], p = own.attributes.position, o = p.array;
      const f2 = f * f, f3 = f2 * f, A = -.5 * f3 + f2 - .5 * f, B = 1.5 * f3 - 2.5 * f2 + 1, C = -1.5 * f3 + 2 * f2 + .5 * f, D = .5 * f3 - .5 * f2; for (let k = 0; k < o.length; k++) o[k] = a[k] * A + b[k] * B + c[k] * C + d[k] * D; p.needsUpdate = true; };   // a smooth curve through the moments, so a few of them are enough
    P.gone = () => { if (!here) return; here = false; E.users--; who.delete(fill); if (own) { own.setIndex(null); for (const k in own.attributes) if (k !== 'position') own.deleteAttribute(k); own.dispose(); own = null; } };
    if (E.state === 'ready' || E.state === 'broken') fill(); else { who.add(fill); E.load(); } return P;
  }; return E;
}
/** waits for everything that somebody has just picked up, but not longer than that many milliseconds */
export const gearReady = (ms = 6000) => Promise.race([Promise.all(Object.values(GEAR).filter(g => g.state === 'loading').map(g => g.load())), new Promise(r => setTimeout(r, ms))]);
/** forgets what nobody holds until only so many are left. worn: these are needed in a moment */
export function spareGear(most, worn = new Set()) { const L = Object.entries(GEAR).filter(([, g]) => g.model); let n = L.length; for (const [k, g] of L) if (n > most && !g.users && !worn.has(k)) { g.drop(); n--; } }
/** one of everything that is loaded, for getting the graphics card ready before a match */
export function sampleGear() { const G = new THREE.Group(); for (const k in GEAR) if (GEAR[k].model) { const m = new THREE.Mesh(GEAR[k].model.far, GEAR[k].model.mats); m.castShadow = m.receiveShadow = true; G.add(m); } G.visible = false; return G; }
