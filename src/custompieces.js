// Your own building pieces: GLB files with walls, floors, ramps, pyramids and edit shapes, named in custom/pieces.json or picked in the Maker. See custom/README.md.
// Only the look changes: what you can stand on and shoot through comes from shapes.js, for everybody the same. piecefit.js puts the models exactly onto those shapes.
import * as THREE from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { geo } from './assets.js';
import { PACK } from './paintjob.js';
import { cleanTweak, copyOf, fitFile, hintOf, matIn, matsOf, place, rate, readName, recast } from './piecefit.js';

const HOME = new URL('../custom/', import.meta.url), FILE = /^[\w .()-]+\.glb$/i, LAYERS = 8, FIRST = 18;
export const MATS = { wood: 'wood', brick: 'stone', metal: 'metal' }, KEPT = 'driftfall.pieces';   // the word in pieces.json -> the word in the names of pieces
export const ofMaterial = m => new RegExp(`^(full_${m}_|ed_.+_${m}$|skirt_${m}$|leg_${m}$|post_${m}$)`);

// ---------------------------------------------------------------- reading files
/** a file without the pictures the game does not use (bumps, glow, blueprint), which are most of it: they would all be unpacked first */
export function lean(buf) {
  const v = new DataView(buf); if (buf.byteLength < 20 || v.getUint32(0, true) !== 0x46546c67) throw new Error('this is not a .glb file'); const n = v.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n)).replace(/\0+$/, ''));
  for (const m of J.materials || []) { delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; delete m.emissiveFactor; delete m.extensions; if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  for (const m of J.meshes || []) for (const p of m.primitives || []) for (const a in p.attributes) if (!/^(POSITION|NORMAL|TEXCOORD_0|COLOR_0|TEXCOORD_1)$/.test(a)) delete p.attributes[a]; delete J.animations; delete J.skins; for (const q of J.nodes || []) delete q.skin;
  let T = new TextEncoder().encode(JSON.stringify(J)); const pad = (4 - T.length % 4) % 4, rest = new Uint8Array(buf, 20 + n), out = new Uint8Array(20 + T.length + pad + rest.length), w = new DataView(out.buffer); out.fill(32, 20 + T.length, 20 + T.length + pad); out.set(T, 20); out.set(rest, 20 + T.length + pad); w.setUint32(0, 0x46546c67, true); w.setUint32(4, 2, true); w.setUint32(8, out.length, true); w.setUint32(12, T.length + pad, true); w.setUint32(16, 0x4e4f534a, true); return out.buffer;
}
const open = async buf => { const g = await new GLTFLoader().parseAsync(lean(buf), ''); return objectsOf(g.scene, g.parser); };
const I4 = new THREE.Matrix4(), V = new THREE.Vector3(), N3 = new THREE.Matrix3();
/** one mesh as plain numbers, seen from the anchor of its object */
function numbers(o, home) {
  const g = o.geometry, M = home.clone().multiply(o.matrixWorld), P = g.attributes.position, n = P.count; if (!g.attributes.normal) g.computeVertexNormals(); const Q = g.attributes.normal, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); N3.getNormalMatrix(M);
  for (let i = 0; i < n; i++) { V.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, i * 3); V.fromBufferAttribute(Q, i).applyMatrix3(N3).normalize().toArray(nor, i * 3); } const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i); if (M.determinant() < 0) for (let i = 0; i + 2 < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; return { pos, nor, idx, mesh: o };
}
const join = (L, k, W) => { const A = new Float32Array(L.reduce((s, q) => s + q[k].length, 0)); let at = 0; for (const q of L) { A.set(q[k], at); at += q[k].length; } return A; };
const merged = L => { const idx = []; let at = 0; for (const q of L) { for (const i of q.idx) idx.push(i + at); at += q.pos.length / 3; } return { pos: join(L, 'pos'), idx: Uint32Array.from(idx) }; };
/** every object of a file that can be a piece. what hangs under one with a place of its own (a door leaf) is listed with it */
export function objectsOf(scene, parser) {
  scene.updateMatrixWorld(true); const out = [], names = new Set(), own = o => parser?.associations?.get(o)?.nodes !== undefined, meshName = o => { const i = parser?.associations?.get(o)?.meshes; return i === undefined ? '' : parser.json.meshes[i]?.name || ''; };
  const walk = o => {
    const hint = hintOf(o.name) || hintOf(meshName(o)), copy = copyOf(o.name), named = readName(o.name), has = o.isMesh || o.children.some(c => c.isMesh && !own(c)); if (o === scene || (!copy && !hint && !has)) { for (const c of o.children) walk(c); return; }
    const home = new THREE.Matrix4().makeTranslation(V.setFromMatrixPosition(o.matrixWorld).negate()), main = [], kids = [], take = q => { if (q.isMesh) main.push(numbers(q, home)); for (const c of q.children) if (own(c)) { if (readName(c.name) || hintOf(meshName(c))) { walk(c); continue; } c.traverse(z => { if (z.isMesh) kids.push({ name: z.name, ...numbers(z, home) }); }); } else take(c); }; take(o); if (!main.length) { if (!kids.length) return; main.push(...kids.splice(0)); }
    let key = o.name || `object ${out.length + 1}`; while (names.has(key)) key += '+'; names.add(key); const mesh = meshName(main[0].mesh) || meshName(o), tone = named?.mat || matIn(...main.flatMap(q => [q.mesh.material].flat()).map(m => m?.name)) /* what one sees is its paint */ || readName(copy || hint)?.mat || matIn(o.name, mesh), as = recast(hint, tone); out.push({ key, name: named ? o.name : recast(copy, tone) || as, hint: as, tone, mesh, main, kids, ...merged(main) });
  }; walk(scene); return out;
}

// ---------------------------------------------------------------- pictures: every material of every file is one layer of one big picture, so the pieces still go to the graphics chip together
const layers = []; let size = 1024;
function layerOf(map) {
  const img = map?.image; if (!img || typeof document === 'undefined') return -1; const at = layers.findIndex(l => l.img === img); if (at >= 0) return at; if (layers.length >= LAYERS) return -1;
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, size, size); layers.push({ img, data: g.getImageData(0, 0, size, size).data, shine: 0 }); return layers.length - 1;
}
/** hands the pictures to the graphics chip */
function develop() {
  if (!layers.length) return; const n = size * size * 4, D = new Uint8Array(n * layers.length); layers.forEach((l, i) => D.set(l.data, n * i)); const t = new THREE.DataArrayTexture(D, size, size, layers.length); t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  PACK.uPack.value?.dispose(); PACK.uPack.value = t; PACK.uShine.value = Float32Array.from({ length: LAYERS }, (_, i) => layers[i]?.shine || 0);
}
export const setPictureSize = n => { size = n; };

// ---------------------------------------------------------------- making models
const slim = g => { const o = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv', 'color']) { const A = g.attributes[n], k = A.itemSize, B = new Float32Array(A.count * k); for (let i = 0; i < A.count; i++) for (let q = 0; q < k; q++) B[i * k + q] = A.getComponent(i, q); o.setAttribute(n, new THREE.BufferAttribute(B, k)); } return o.setIndex(new THREE.BufferAttribute(Uint16Array.from(g.index.array), 1)); };
/** the triangles of one fit as a model the game can draw */
function build(f, parts) {
  const L = []; for (const q of f.twice ? [f, f.twice] : [f]) {
    const [key, kid] = f.kind === 'gate' && q.key.includes('/') ? q.key.split('/') : [q.key], p = parts.find(x => x.key === key); if (!p) return null;
    for (const g of kid !== undefined ? [p.kids[+kid]] : f.kind === 'wall' ? [...p.main, ...p.kids.filter(k => !k.leaf)] : [...p.main, ...p.kids]) L.push({ g, r: place(q, g.pos, g.nor) });
  }
  if (!L.length) return null; const rail = f.bare && geo[`rails_${f.id}_${f.mat}`]; /* the low walls at a cut edge are there for everybody. a model without them gets those of the game */
  let n = 0, t = 0; for (const { g } of L) { n += g.pos.length / 3; t += g.idx.length; } const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 4), idx = n > 65535 ? new Uint32Array(t) : new Uint16Array(t); let v = 0, i = 0; const C = new THREE.Color(), U = new THREE.Vector2();
  for (const { g, r } of L) {
    const G = g.mesh.geometry, m = g.pos.length / 3; pos.set(r.pos, v * 3); nor.set(r.nor, v * 3); const A = G.attributes.uv, B = G.attributes.color, mats = [g.mesh.material].flat(), all = mats.length > 1 && G.groups.length ? G.groups : [{ start: 0, count: g.idx.length, materialIndex: 0 }];
    for (const s of all) { const M = mats[s.materialIndex] || mats[0], lay = A ? layerOf(M.map) : -1, tone = M.color || C.set('#ffffff'), to = Math.min(g.idx.length, s.start + s.count); if (lay >= 0) layers[lay].shine = Math.max(layers[lay].shine, M.metalness ?? 0); if (lay >= 0) M.map.updateMatrix(); for (let k = s.start; k < to; k++) { const q = g.idx[k], w = v + q; if (lay >= 0) { U.fromBufferAttribute(A, q).applyMatrix3(M.map.matrix); uv[w * 2] = U.x; uv[w * 2 + 1] = U.y; } col[w * 4] = tone.r * (B ? B.getX(q) : 1); col[w * 4 + 1] = tone.g * (B ? B.getY(q) : 1); col[w * 4 + 2] = tone.b * (B ? B.getZ(q) : 1); col[w * 4 + 3] = (lay < 0 ? .25 : FIRST + lay + .25) / 16; } }
    for (let k = 0; k + 2 < g.idx.length; k += 3) { const [a, b, c] = [g.idx[k], g.idx[k + 1], g.idx[k + 2]]; idx[i++] = a + v; idx[i++] = (r.flip ? c : b) + v; idx[i++] = (r.flip ? b : c) + v; } v += m;
  }
  let o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.setAttribute('color', new THREE.BufferAttribute(col, 4)); o.setIndex(new THREE.BufferAttribute(idx, 1)); if (rail) o = mergeGeometries([o, slim(rail)]); o.computeBoundingBox(); o.computeBoundingSphere(); return o;
}
/**
 * The same model with fewer triangles for further away: corners closer together than `cell` that look the same way become one, the outermost of them, so that the outline stays and no gap opens to the next piece.
 * triangles without an area left and those that lie on top of each other go as well
 */
export function lighter(g, cell) {
  const P = g.attributes.position.array, Q = g.attributes.normal.array, count = P.length / 3, seen = new Map(), to = new Uint32Array(count), keep = [], far = [], spot = new Map(), at = []; for (let i = 0; i < count; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = Q[i * 3], b = Q[i * 3 + 1], c = Q[i * 3 + 2], A = Math.abs(a), B = Math.abs(b), C = Math.abs(c), side = A > B && A > C ? a > 0 ? 0 : 1 : B > C ? b > 0 ? 2 : 3 : c > 0 ? 4 : 5, k = (((Math.round(x / cell) + 128) * 256 + Math.round(y / cell) + 128) * 256 + Math.round(z / cell) + 128) * 8 + side, e = Math.abs(x) + Math.abs(y - 1.6) + 2 * Math.abs(z);
    let j = seen.get(k); if (j === undefined) { seen.set(k, j = keep.length); keep.push(i); far.push(e); } else if (e > far[j]) { keep[j] = i; far[j] = e; } to[i] = j;
  }
  keep.forEach((i, j) => { const k = `${P[i * 3].toFixed(3)},${P[i * 3 + 1].toFixed(3)},${P[i * 3 + 2].toFixed(3)}`; if (!spot.has(k)) spot.set(k, spot.size); at[j] = spot.get(k); });
  const idx = [], had = new Set(), I = g.index.array; for (let i = 0; i + 2 < I.length; i += 3) { const a = to[I[i]], b = to[I[i + 1]], c = to[I[i + 2]], u = at[a], v = at[b], w = at[c]; if (u === v || v === w || u === w) continue; const lo = Math.min(u, v, w), hi = Math.max(u, v, w), k = (lo * 65536 + (u + v + w - lo - hi)) * 65536 + hi; if (had.has(k)) continue; had.add(k); idx.push(a, b, c); }
  const r = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv', 'color']) { const A = g.attributes[n], B = new Float32Array(keep.length * A.itemSize); keep.forEach((i, j) => { for (let k = 0; k < A.itemSize; k++) B[j * A.itemSize + k] = A.array[i * A.itemSize + k]; }); r.setAttribute(n, new THREE.BufferAttribute(B, A.itemSize)); } r.setIndex(idx); r.computeBoundingBox(); r.computeBoundingSphere(); return r;
}
const HEAVY = 900;
/** gives the game the model of one fit, with lighter ones for further away when it is heavy */
function hand(f, parts) { const g = build(f, parts); if (!g) return false; g.userData.own = true; geo[f.name] = g; for (const k of ['~1', '~2']) delete geo[f.name + k]; if (g.index.count / 3 > HEAVY) { geo[f.name + '~1'] = lighter(g, .12); geo[f.name + '~2'] = lighter(g, .4); } return true; }
/** the same object with other changes made by hand (the Maker, while somebody is moving it) */
export function remake(f, parts, t) { f.tweak = cleanTweak(t); if (f.twice) f.twice.tweak = f.tweak; rate(f, parts); return hand(f, parts); }
/**
 * Puts the pieces of one file into the game. set: the cleaned pieces.json; o: { only: names that may change, single: the one piece this file is for }.
 * returns { names, fit }: what was replaced, and what piecefit.js found out about the file
 */
export function takePieces(parts, set = {}, o = {}) {
  const ask = {}; for (const [n, t] of Object.entries(set.pieces || {})) if (!t.file && (!o.only || o.only.test(n))) ask[n] = t;
  if (o.single) { const t = set.pieces?.[o.single], one = parts.find(p => p.name === o.single) || (parts.length === 1 ? parts[0] : null); for (const n in ask) delete ask[n]; ask[o.single] = { ...t, from: t?.from || one?.key }; if (!ask[o.single].from) delete ask[o.single].from; }
  const fit = fitFile(parts, { grid: set.grid, pieces: ask, mat: o.single ? readName(o.single)?.mat : o.mat }), names = []; for (const f of Object.values(fit.fits)) {
    if (!geo[f.name] || (o.only && !o.only.test(f.name)) || (o.single && f.name !== o.single && f.other !== o.single)) continue; if (hand(f, parts)) names.push(f.name);
  } return { names, fit };
}

// ---------------------------------------------------------------- settings
/** pieces.json or the copy of the Maker, whatever was written into it */
export function cleanSet(o) {
  const set = { pieces: {} }; for (const k of ['file', ...Object.keys(MATS)]) set[k] = typeof o?.[k] === 'string' ? o[k].trim() : ''; if (Array.isArray(o?.grid) && o.grid.length === 2 && o.grid.every(v => v > 0 && v < 1e5)) set.grid = o.grid.map(Number);
  for (const [n, v] of Object.entries(o?.pieces || {})) { if (!readName(n)) continue; const t = typeof v === 'string' ? { file: v } : v || {}, e = {}; if (typeof t.file === 'string' && t.file.trim()) e.file = t.file.trim(); if (typeof t.from === 'string' && t.from) e.from = t.from.slice(0, 120); if (t.off === true) e.off = true; Object.assign(e, cleanTweak(t)); if (Object.keys(e).length) set.pieces[n] = e; } return set;
}
export const localSet = () => { try { const o = JSON.parse(localStorage.getItem(KEPT)); return o ? cleanSet(o) : null; } catch { return null; } };
export const keepSet = set => { try { if (set) localStorage.setItem(KEPT, JSON.stringify(set)); else localStorage.removeItem(KEPT); return true; } catch { return false; } };
export async function sharedSet() { try { const r = await fetch(new URL('pieces.json', HOME), { cache: 'no-cache' }); return cleanSet(r.ok ? await r.json() : {}); } catch (e) { console.warn('Custom building pieces: ' + e.message); return cleanSet({}); } }

/** the model files somebody picked in the Maker, kept in this browser only. data: an ArrayBuffer, null to remove, nothing to read. key '*': the names of all of them */
export function ownModel(key, data) {
  return new Promise((ok, no) => {
    const open = indexedDB.open('driftfall.models', 1); open.onupgradeneeded = () => open.result.createObjectStore('glb'); open.onerror = () => no(open.error);
    open.onsuccess = () => { const db = open.result, t = db.transaction('glb', data === undefined ? 'readonly' : 'readwrite'), S = t.objectStore('glb'), q = key === '*' ? S.getAllKeys() : data === undefined ? S.get(key) : data === null ? S.delete(key) : S.put(data, key); t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; };
  });
}
const shared = async file => { if (!FILE.test(file)) throw new Error(`"${file}" must be the name of a .glb in the custom folder`); const r = await fetch(new URL(encodeURIComponent(file), HOME), { cache: 'no-cache' /* a new file often has the name of the old one: ask whether it is still the same */ }); if (!r.ok) throw new Error(`custom/${file} is not there`); return r.arrayBuffer(); };
/** what is on the page for everybody at this moment, in a few words: the settings and how big each file is. null: nothing of its own there, or it cannot be asked */
export async function sharedMark() {
  const set = await sharedSet(), L = [...new Set([set.file, ...Object.keys(MATS).map(k => set[k]), ...Object.values(set.pieces).map(p => p.file)])].filter(f => f && FILE.test(f)).sort(); if (!L.length) return null;
  try { return JSON.stringify([set, await Promise.all(L.map(async f => { const r = await fetch(new URL(encodeURIComponent(f), HOME), { headers: { Range: 'bytes=0-0' }, cache: 'no-store' }); await r.body?.cancel().catch(() => {}); return [f, r.status === 206 ? r.headers.get('content-range')?.split('/')[1] : r.ok ? r.headers.get('content-length') : 0]; }))]); } catch { return null; }
}
/** did somebody put other pieces on the page since these were kept in this browser? then those count, for everybody the same. kept before this was written down: also yes */
export async function newerShared() { const m = await sharedMark(); let was = null; try { was = localStorage.getItem(KEPT + '.seen'); } catch { /* no storage */ } return m !== null && m !== was; }
export async function markShared() { const m = await sharedMark(); try { if (m) localStorage.setItem(KEPT + '.seen', m); else localStorage.removeItem(KEPT + '.seen'); } catch { /* no storage */ } }
export const readPack = open;

/**
 * Called once after the models of the game are loaded. "file" holds any pieces; "wood", "brick" and "metal" name one file per material, of which only the pieces of that material are taken (all of them, if the names in it speak of one other material only).
 * After those comes the pack somebody picked in the Maker, then single pieces. What was saved in the Maker counts instead of custom/pieces.json, in that browser, until there are other pieces on the page. A mistake here never stops the game.
 * report(file, result) hears about every file. returns the names of all replaced pieces.
 * draft: what the Maker is trying out and has not kept yet: { set, own: Map of key -> file, files: Map that remembers what was read }
 */
export async function loadPieces(report, draft) {
  const kept = draft ? [] : await ownModel('*').catch(() => []), old = !draft && (localSet() || kept.length) && await newerShared(); if (old) console.info('Custom building pieces: the ones on the page are newer than the ones kept in this browser');
  const mine = draft ? draft.set : old ? null : localSet(), set = mine || await sharedSet(), bare = mine || cleanSet({}), have = new Set(draft ? draft.own.keys() : old ? [] : kept), done = new Set(), files = draft?.files || new Map(), readOwn = draft ? async k => draft.own.get(k) : ownModel; if (draft) layers.length = 0;
  const get = (id, load) => { if (!files.has(id)) files.set(id, load().then(open)); return files.get(id); }, use = async (label, id, load, how, o) => { try { const parts = await get(id, load), r = takePieces(parts, how, o); if (!r.names.length && parts.length && !o.single && !o.mat && !matsOf(parts).length) throw new Error('nothing in it says wood, brick or metal. Write its name behind one of these words in pieces.json instead of "file"'); if (!r.names.length) throw new Error('no object in it looks like a piece or has the name of one, for example full_metal_wall'); r.names.forEach(n => done.add(n)); report?.(label, { ...r, parts }); } catch (e) { console.warn(`Custom building pieces (${label}): ${e.message}`); report?.(label, { names: [], error: e.message }); } };
  const pack = () => use('piecepack', 'own:piecepack', () => readOwn('piecepack'), bare, {}), mats = Object.keys(MATS);
  for (const key of ['file', ...mats.filter(k => !have.has(k)), 'piecepack', ...mats.filter(k => have.has(k))]) { if (key === 'piecepack') { if (have.has(key)) await pack(); continue; } const own = MATS[key] && have.has(key); if (own || set[key]) await use(key, own ? 'own:' + key : set[key], () => own ? readOwn(key) : shared(set[key]), own ? bare : set, MATS[key] ? { only: ofMaterial(MATS[key]), mat: MATS[key] } : {}); }
  for (const n of new Set([...Object.keys(set.pieces).filter(n => set.pieces[n].file), ...[...have].filter(k => String(k).startsWith('piece:')).map(k => k.slice(6))])) { if (!geo[n]) continue; const own = have.has('piece:' + n), file = set.pieces[n]?.file; await use(n, own ? 'own:piece:' + n : file, () => own ? readOwn('piece:' + n) : shared(file), own ? bare : set, { single: n }); }
  develop(); if (!draft) files.clear(); return [...done];
}
/** shows changes at once, without loading everything again (the Maker) */
export const refresh = develop;
