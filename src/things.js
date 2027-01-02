// The things of a map made of somebody's own 3D files: trees, bushes, rocks, furniture, cars and more. The finished file of the Maker (.dfassets) and how the game puts the models where its own ones were.
// Only the look changes. What a thing can be bumped into, how much it takes and what it gives stays as it was, so everybody in a match plays on the same map.
import * as THREE from '../vendor/three/three.module.js';
import { box, open, openModel, packModel } from './gear.js';
import { THING } from './paintjob.js';

const MAGIC = 'DFASSET1', dec = new TextDecoder(), NODE = typeof document === 'undefined'; export const THINGS = 'assets/my-assets.dfassets', LAYERS = 40;
/** what is used right now: name of the thing in the game -> entry, and the shapes of the game that wait meanwhile */
export const used = new Map(); const was = new Map();
const num = (v, a, b, d) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d, words = (v, n, d) => typeof v === 'string' && v.trim() ? v.trim().replace(/[<>&"]/g, '').slice(0, n) : d;
export const isThings = b => b.byteLength >= 12 && dec.decode(new Uint8Array(b.buffer || b, b.byteOffset || 0, 8)) === MAGIC;
/** one entry, whoever wrote it. at: place, turn and size. o: what was set in the Maker. raw: it was taken out of another game, so it stays in the browser of whoever did that */
export function cleanThing(t = {}) {
  const o = t.o || {}, at = Array.isArray(t.at) && t.at.length === 7 && t.at.every(Number.isFinite) ? t.at : [0, 0, 0, 0, 1, 1, 1], paint = {}; if (o.paint && typeof o.paint === 'object') for (const k of Object.keys(o.paint).slice(0, 12)) if (/^\d+$/.test(k) && /^#[0-9a-f]{6}(:\d+)?$/i.test(o.paint[k])) paint[k] = o.paint[k];
  return { role: /^[a-z]\w{1,20}$/.test(t.role) ? t.role : '', name: words(t.name, 40, 'Model'), raw: !!t.raw, at, o: { size: num(o.size, .3, 3, 1), yaw: num(o.yaw, -360, 360, 0), lift: num(o.lift, -3, 3, 0), tone: o.tone === 'file' ? 'file' : 'game', paint } };
}
/** everything in one file. L: [{ ...entry, bytes }] */
export const packThings = L => box(MAGIC, put => ({ v: 1, things: L.map(t => ({ ...cleanThing(t), data: put(t.bytes) })) }));
/** a whole file taken apart: [{ ...entry, bytes }] */
export function openThings(b) {
  const P = open(b, MAGIC); if (P.need) throw new Error('it is cut off. Upload it again'); if (P.J.empty) return []; if (!Array.isArray(P.J.things)) throw new Error('it is damaged. Save it again in the Maker'); const seen = new Set();
  return P.J.things.slice(0, 400).filter(t => t && typeof t === 'object' && Array.isArray(t.data)).map(t => ({ ...cleanThing(t), bytes: P.part(t.data) })).filter(t => t.role && !seen.has(t.role) && seen.add(t.role));
}
export { openModel, packModel };

// ---------------------------------------------------------------- pictures: each one is a layer of one big picture, so all things still go to the graphics chip together
const layers = []; let stale = false;
async function layerOf(p) {
  const key = `${p.bytes.length}:${p.bytes.subarray(0, 4096).join()}`, at = layers.findIndex(l => l.key === key); if (at >= 0) return at; if (layers.length >= LAYERS) return -1;
  const im = await createImageBitmap(new Blob([p.bytes], { type: /^image\/\w+$/.test(p.type) ? p.type : 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); stale = true; return layers.push({ key, im }) - 1;
}
/** hands the pictures to the graphics chip */
function develop() {
  if (!stale) return; stale = false; const s = layers.length > 12 ? 256 : 512, n = s * s * 4, D = new Uint8Array(n * layers.length), c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; let cut = false;
  layers.forEach((l, i) => { x.clearRect(0, 0, s, s); x.drawImage(l.im, 0, 0, s, s); const d = x.getImageData(0, 0, s, s).data; D.set(d, n * i); for (let k = 3; !cut && k < n; k += 4) if (d[k] < 128) cut = true; });
  const t = new THREE.DataArrayTexture(D, s, s, layers.length); t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; THING.uThing.value?.dispose(); THING.uThing.value = t; THING.cut = cut;
}

// ---------------------------------------------------------------- shapes
const FLAG = [0, .25, .375, 0], lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
/** where the corners of a model really go */
export const matrixOf = at => new THREE.Matrix4().compose(new THREE.Vector3(at[0], at[1], at[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), at[3]), new THREE.Vector3(at[4], at[5], at[6]));
/** one of the three versions of a model (near, mid, far) the way the map draws it. L: the layer of each of its pictures */
function shape(M, lists, at, L) {
  const m = matrixOf(at), nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(), P = [], N = [], U = [], C = [], I = [], tone = M.tone;
  lists.forEach((l, i) => {
    const q = M.mats[i] || {}, layer = q.map >= 0 ? L[q.map] : -1, to = new Map(), put = (k, back) => { const key = back ? ~k : k; let n = to.get(key); if (n !== undefined) return n; to.set(key, n = P.length / 3); v.fromArray(M.pos, k * 3).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromArray(M.nor, k * 3).applyMatrix3(nm).normalize(); if (back) v.negate(); N.push(v.x, v.y, v.z); U.push(M.uv ? M.uv[k * 2] : 0, M.uv ? M.uv[k * 2 + 1] : 0); const c = tone ? tone[k * 4 + 3] : 0; for (let e = 0; e < 3; e++) C.push(tone ? lin(tone[k * 4 + e] / 255) : M.col ? M.col[k * 3 + e] : 1); C.push(((layer >= 0 ? 64 + layer : c & 15) + (c & 16 ? .5 : 0) + FLAG[c >> 5 & 3]) / 16); return n; };
    for (let k = 0; k + 2 < l.length; k += 3) { I.push(put(l[k]), put(l[k + 1]), put(l[k + 2])); if (q.double) I.push(put(l[k], true), put(l[k + 2], true), put(l[k + 1], true)); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N), 3)); g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(U), 2)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(C), 4)); g.setIndex(new THREE.BufferAttribute(P.length / 3 > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1)); g.computeBoundingSphere(); return g;
}
/** the names under which the game keeps the shapes of a thing, near ones first */
export const namesOf = (geo, role) => geo[role + '_0'] || was.has(role + '_0') ? [0, 1, 2].map(n => `${role}_${n}`) : [role, role + '~1', role + '~2'];
/** the game's own shape, also while another one is there */
export const ownShape = (geo, role) => { const n = namesOf(geo, role)[0]; return was.get(n) || geo[n]; };
/** how many triangles the game's own shape has: close by, a few steps away, far away */
export const weightOf = (geo, role) => { const N = namesOf(geo, role).map(n => ((was.has(n) ? was.get(n) : geo[n])?.index.count || 0) / 3); return [N[0], N[1] || N[0] * .5, N[2] || N[0] * .2]; };
/** puts one model in the place of a thing. M: its opened model */
export async function putThing(geo, t, M = openModel(t.bytes)) {
  const own = ownShape(geo, t.role); if (!own) throw new Error('the game has nothing of that kind'); const L = []; for (const p of M.pics) L.push(await layerOf(p)); const N = namesOf(geo, t.role), lists = [M.near, M.mid || M.far, M.far]; takeOut(geo, t.role);
  N.forEach((n, i) => { was.set(n, geo[n] || null); const g = geo[n] = shape(M, lists[i], t.at, L); g.boundingBox = own.boundingBox.clone(); g.userData.own = true; }); used.set(t.role, t);   // the box stays the one of the game: that is what people bump into
}
/** the game's own shape comes back */
export function takeOut(geo, role) { if (!used.has(role)) return; for (const n of namesOf(geo, role)) { geo[n]?.dispose(); const g = was.get(n); if (g) geo[n] = g; else delete geo[n]; was.delete(n); } used.delete(role); }
export { develop };

/** at the start of the game: the file of the page, and what is kept in this browser. say: what went wrong */
export async function loadThings(geo, say = console.warn) {
  if (NODE) return; const L = new Map(), all = []; let mine = null;
  const page = async () => { const r = await fetch(new URL('../custom/' + THINGS, import.meta.url), { cache: 'no-cache' }); if (!r.ok) return; const b = new Uint8Array(await r.arrayBuffer()), A = openThings(b), raw = A.filter(t => t.raw); if (raw.length) say(`custom/${THINGS}: ${raw.length} models in it are out of another game. They can only be tried in one's own browser, so the page does not use them`); for (const t of A) if (!t.raw) L.set(t.role, t); };
  try { await page(); } catch (e) { say(`custom/${THINGS} cannot be used: ${e.message}`); } try { mine = await (await import('./keep.js')).kept('things'); if (mine) for (const t of openThings(mine)) L.set(t.role, t); } catch (e) { say(`The models in this browser cannot be used: ${e.message}`); }
  for (const t of L.values()) if (ownShape(geo, t.role)) try { await putThing(geo, t); all.push(t.role); } catch (e) { say(`"${t.name}" cannot be used: ${e.message}`); } try { develop(); } catch (e) { say(`The pictures of the models cannot be shown: ${e.message}`); } return all;
}
