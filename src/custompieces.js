// Your own building pieces: one GLB with every wall, floor, ramp, pyramid and edit shape, named in custom/pieces.json. See custom/README.md.
// Only the look changes: what you can stand on and shoot through stays the game's own.
import * as THREE from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { geo } from './assets.js';
import { mirrored } from './editset.js';

const HOME = new URL('../custom/', import.meta.url), PIECE = /^(full|ed|skirt|leg)_/, FINE = .16, MOST = 6000;
const white = new THREE.Color(1, 1, 1);

/** the picture of a material as something that can be asked for the colour at a place */
function reader(map) {
  const img = map?.image; if (!img) return null; const w = Math.min(512, img.width), h = Math.min(512, img.height), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, col = new THREE.Color();
  map.updateMatrix(); const uv = new THREE.Vector2();
  return (u, v) => { uv.set(u, v).applyMatrix3(map.matrix); const x = Math.min(w - 1, Math.floor((uv.x - Math.floor(uv.x)) * w)), y = Math.min(h - 1, Math.floor((uv.y - Math.floor(uv.y)) * h)), k = (y * w + x) * 4; return col.setRGB(d[k] / 255, d[k + 1] / 255, d[k + 2] / 255, THREE.SRGBColorSpace); };
}

/** one object of the file as a geometry the game can draw. pictures become colours, on triangles cut small enough to keep them */
export function bake(object) {
  object.updateWorldMatrix(true, true); const pos = [], nor = [], colr = [];
  const home = new THREE.Matrix4().makeTranslation(new THREE.Vector3().setFromMatrixPosition(object.matrixWorld).negate());   // where it lies in the file does not matter
  object.traverse(o => {
    if (!o.isMesh) return; const g = o.geometry, M = home.clone().multiply(o.matrixWorld), N = new THREE.Matrix3().getNormalMatrix(M), P = g.attributes.position, U = g.attributes.uv, C = g.attributes.color, I = g.index, count = I ? I.count : P.count;
    if (!g.attributes.normal) g.computeVertexNormals(); const Nn = g.attributes.normal, mats = [o.material].flat(), groups = mats.length > 1 ? g.groups : [{ start: 0, count, materialIndex: 0 }];
    for (const part of groups) {
      const m = mats[part.materialIndex] || mats[0], at = reader(m.map), base = m.color || white;
      const corner = k => { const i = I ? I.getX(k) : k; return { p: new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(M), n: new THREE.Vector3().fromBufferAttribute(Nn, i).applyMatrix3(N).normalize(), u: U ? new THREE.Vector2().fromBufferAttribute(U, i) : new THREE.Vector2(), c: C ? new THREE.Color(C.getX(i), C.getY(i), C.getZ(i)) : white.clone() }; };
      const mid = (a, b) => ({ p: a.p.clone().add(b.p).multiplyScalar(.5), n: a.n.clone().add(b.n).normalize(), u: a.u.clone().add(b.u).multiplyScalar(.5), c: a.c.clone().lerp(b.c, .5) });
      const out = (a, b, c, deep) => {
        const L = [a.p.distanceTo(b.p), b.p.distanceTo(c.p), c.p.distanceTo(a.p)], big = Math.max(...L);
        if (at && big > FINE && deep < 12 && pos.length / 9 < MOST) { const k = L.indexOf(big), [x, y, z] = [[a, b, c], [b, c, a], [c, a, b]][k], h = mid(x, y); out(x, h, z, deep + 1); out(h, y, z, deep + 1); return; }
        for (const v of [a, b, c]) { const col = v.c.clone().multiply(base); if (at) col.multiply(at(v.u.x, v.u.y)); pos.push(v.p.x, v.p.y, v.p.z); nor.push(v.n.x, v.n.y, v.n.z); colr.push(col.r, col.g, col.b, .25 / 16); }   // the fourth: plain paint, no snow on it
      };
      for (let k = part.start; k + 2 < Math.min(count, part.start + part.count); k += 3) out(corner(k), corner(k + 1), corner(k + 2), 0);
    }
  });
  if (!pos.length) return null; const n = pos.length / 3, r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); r.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); r.setAttribute('color', new THREE.Float32BufferAttribute(colr, 4)); r.setIndex(Array.from({ length: n }, (_, i) => i)); r.computeBoundingBox(); r.computeBoundingSphere(); return r;
}

/** puts every object of a loaded file that carries the name of a piece in its place. returns the names */
export function takePieces(scene, only) {
  const done = []; scene.traverse(o => { if (!PIECE.test(o.name) || (only && !only.test(o.name)) || !geo[o.name] || done.includes(o.name)) return; const g = bake(o); if (g) { geo[o.name] = g; done.push(o.name); } }); return done;
}

export const MATS = { wood: 'wood', brick: 'stone', metal: 'metal' };   // the word in pieces.json -> the word in the names of pieces
export const ofMaterial = m => new RegExp(`^(full_${m}_|ed_.+_${m}$|skirt_${m}$|leg_${m}$)`);

/** Individual overrides: each GLB supplies exactly one named piece or edit. */
async function loadIndividual(set, done) {
  // Local Maker uploads must load even when there is no shared pieces.json entry.
  // Use every known game piece name plus any names configured for shared uploads.
  const names = new Set([...Object.keys(geo), ...Object.keys(set?.pieces || {})]);
  for (const name of names) {
    if (!PIECE.test(name) || !geo[name]) continue;
    const mine = await ownModel('piece:' + name).catch(() => null);
    const file = String(set?.pieces?.[name] || '').trim();
    if (!mine && !file) continue;
    try {
      if (!mine && !/^[\\w .()-]+\\.glb$/i.test(file)) throw new Error('filename must be a .glb in the custom folder');
      const gl = new GLTFLoader();
      const model = mine
        ? await gl.parseAsync(mine, '')
        : await gl.loadAsync(new URL(encodeURIComponent(file), HOME).href);
      const got = takePieces(model.scene, new RegExp('^' + name + '$'));
      if (!got.includes(name)) throw new Error('GLB must contain an object named ' + name);
      done.push(name);
    } catch (e) { console.warn('Custom building piece ' + name + ': ' + e.message); }
  }
}

/** the model files somebody picked in the Paint Maker, kept in this browser only. data: an ArrayBuffer, null to remove, nothing to read */
export function ownModel(key, data) {
  return new Promise((ok, no) => {
    const open = indexedDB.open('driftfall.models', 1); open.onupgradeneeded = () => open.result.createObjectStore('glb'); open.onerror = () => no(open.error);
    open.onsuccess = () => { const db = open.result, t = db.transaction('glb', data === undefined ? 'readonly' : 'readwrite'), S = t.objectStore('glb'), q = data === undefined ? S.get(key) : data === null ? S.delete(key) : S.put(data, key); t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; };
  });
}

/** called once after the models of the game are loaded. "file" holds any pieces; "wood", "brick" and "metal" name one file
 *  per material, of which only the pieces of that material are taken. a mistake here never stops the game */
export async function loadPieces() {
  let set; const done = [];
  try { const r = await fetch(new URL('pieces.json', HOME), { cache: 'no-cache' }); set = r.ok ? await r.json() : {}; } catch (e) { console.warn('Custom building pieces: ' + e.message); set = {}; }
  for (const key of ['file', ...Object.keys(MATS)]) {
    const file = String(set[key] || '').trim(), mine = MATS[key] ? await ownModel(key).catch(() => null) : null; if (!file && !mine) continue;
    try {
      if (!mine && !/^[\w .()-]+\.glb$/i.test(file)) throw new Error('"' + key + '" must be the name of a .glb in the custom folder');
      const gl = new GLTFLoader(), model = mine ? await gl.parseAsync(mine, '') : await gl.loadAsync(new URL(encodeURIComponent(file), HOME).href);   // the player's own file wins
      const got = takePieces(model.scene, MATS[key] && ofMaterial(MATS[key]));
      if (!got.length) throw new Error('no object in ' + (mine ? 'your model' : file) + ' has the name of a piece, for example full_' + (MATS[key] || 'wood') + '_wall'); for (const n of [...got]) { const other = n.replace(/^(ed_ramp(half|l|u))_/, '$12_'); if (other !== n && geo[other] && !got.includes(other)) { geo[other] = mirrored(geo[n]); got.push(other); } }   // a ramp edit that is only there for one side
      done.push(...got);
    } catch (e) { console.warn('Custom building pieces: ' + e.message); }
  }
  await loadIndividual(set, done);
  return done;
}
));
      if (!got.includes(name)) throw new Error('GLB must contain an object named ' + name);
      done.push(name);
    } catch (e) { console.warn('Custom building piece ' + name + ': ' + e.message); }
  }
}

/** the model files somebody picked in the Paint Maker, kept in this browser only. data: an ArrayBuffer, null to remove, nothing to read */
export function ownModel(key, data) {
  return new Promise((ok, no) => {
    const open = indexedDB.open('driftfall.models', 1); open.onupgradeneeded = () => open.result.createObjectStore('glb'); open.onerror = () => no(open.error);
    open.onsuccess = () => { const db = open.result, t = db.transaction('glb', data === undefined ? 'readonly' : 'readwrite'), S = t.objectStore('glb'), q = data === undefined ? S.get(key) : data === null ? S.delete(key) : S.put(data, key); t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; };
  });
}

/** called once after the models of the game are loaded. "file" holds any pieces; "wood", "brick" and "metal" name one file
 *  per material, of which only the pieces of that material are taken. a mistake here never stops the game */
export async function loadPieces() {
  let set; const done = [];
  try { const r = await fetch(new URL('pieces.json', HOME), { cache: 'no-cache' }); set = r.ok ? await r.json() : {}; } catch (e) { console.warn('Custom building pieces: ' + e.message); set = {}; }
  for (const key of ['file', ...Object.keys(MATS)]) {
    const file = String(set[key] || '').trim(), mine = MATS[key] ? await ownModel(key).catch(() => null) : null; if (!file && !mine) continue;
    try {
      if (!mine && !/^[\w .()-]+\.glb$/i.test(file)) throw new Error('"' + key + '" must be the name of a .glb in the custom folder');
      const gl = new GLTFLoader(), model = mine ? await gl.parseAsync(mine, '') : await gl.loadAsync(new URL(encodeURIComponent(file), HOME).href);   // the player's own file wins
      const got = takePieces(model.scene, MATS[key] && ofMaterial(MATS[key]));
      if (!got.length) throw new Error('no object in ' + (mine ? 'your model' : file) + ' has the name of a piece, for example full_' + (MATS[key] || 'wood') + '_wall'); for (const n of [...got]) { const other = n.replace(/^(ed_ramp(half|l|u))_/, '$12_'); if (other !== n && geo[other] && !got.includes(other)) { geo[other] = mirrored(geo[n]); got.push(other); } }   // a ramp edit that is only there for one side
      done.push(...got);
    } catch (e) { console.warn('Custom building pieces: ' + e.message); }
  }
  await loadIndividual(set, done);
  return done;
}
));
      if (!got.includes(name)) throw new Error('GLB must contain an object named ' + name);
      done.push(name);
    } catch (e) { console.warn('Custom building piece ' + name + ': ' + e.message); }
  }
}

/** the model files somebody picked in the Paint Maker, kept in this browser only. data: an ArrayBuffer, null to remove, nothing to read */
export function ownModel(key, data) {
  return new Promise((ok, no) => {
    const open = indexedDB.open('driftfall.models', 1); open.onupgradeneeded = () => open.result.createObjectStore('glb'); open.onerror = () => no(open.error);
    open.onsuccess = () => { const db = open.result, t = db.transaction('glb', data === undefined ? 'readonly' : 'readwrite'), S = t.objectStore('glb'), q = data === undefined ? S.get(key) : data === null ? S.delete(key) : S.put(data, key); t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; };
  });
}

/** called once after the models of the game are loaded. "file" holds any pieces; "wood", "brick" and "metal" name one file
 *  per material, of which only the pieces of that material are taken. a mistake here never stops the game */
export async function loadPieces() {
  let set; const done = [];
  try { const r = await fetch(new URL('pieces.json', HOME), { cache: 'no-cache' }); set = r.ok ? await r.json() : {}; } catch (e) { console.warn('Custom building pieces: ' + e.message); set = {}; }
  for (const key of ['file', ...Object.keys(MATS)]) {
    const file = String(set[key] || '').trim(), mine = MATS[key] ? await ownModel(key).catch(() => null) : null; if (!file && !mine) continue;
    try {
      if (!mine && !/^[\w .()-]+\.glb$/i.test(file)) throw new Error('"' + key + '" must be the name of a .glb in the custom folder');
      const gl = new GLTFLoader(), model = mine ? await gl.parseAsync(mine, '') : await gl.loadAsync(new URL(encodeURIComponent(file), HOME).href);   // the player's own file wins
      const got = takePieces(model.scene, MATS[key] && ofMaterial(MATS[key]));
      if (!got.length) throw new Error('no object in ' + (mine ? 'your model' : file) + ' has the name of a piece, for example full_' + (MATS[key] || 'wood') + '_wall'); for (const n of [...got]) { const other = n.replace(/^(ed_ramp(half|l|u))_/, '$12_'); if (other !== n && geo[other] && !got.includes(other)) { geo[other] = mirrored(geo[n]); got.push(other); } }   // a ramp edit that is only there for one side
      done.push(...got);
    } catch (e) { console.warn('Custom building pieces: ' + e.message); }
  }
  await loadIndividual(set, done);
  return done;
}
));
      if (!got.includes(name)) throw new Error('GLB must contain an object named ' + name);
      done.push(name);
    } catch (e) { console.warn('Custom building piece ' + name + ': ' + e.message); }
  }
}

/** the model files somebody picked in the Paint Maker, kept in this browser only. data: an ArrayBuffer, null to remove, nothing to read */
export function ownModel(key, data) {
  return new Promise((ok, no) => {
    const open = indexedDB.open('driftfall.models', 1); open.onupgradeneeded = () => open.result.createObjectStore('glb'); open.onerror = () => no(open.error);
    open.onsuccess = () => { const db = open.result, t = db.transaction('glb', data === undefined ? 'readonly' : 'readwrite'), S = t.objectStore('glb'), q = data === undefined ? S.get(key) : data === null ? S.delete(key) : S.put(data, key); t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; };
  });
}

/** called once after the models of the game are loaded. "file" holds any pieces; "wood", "brick" and "metal" name one file
 *  per material, of which only the pieces of that material are taken. a mistake here never stops the game */
export async function loadPieces() {
  let set; const done = [];
  try { const r = await fetch(new URL('pieces.json', HOME), { cache: 'no-cache' }); set = r.ok ? await r.json() : {}; } catch (e) { console.warn('Custom building pieces: ' + e.message); set = {}; }
  for (const key of ['file', ...Object.keys(MATS)]) {
    const file = String(set[key] || '').trim(), mine = MATS[key] ? await ownModel(key).catch(() => null) : null; if (!file && !mine) continue;
    try {
      if (!mine && !/^[\w .()-]+\.glb$/i.test(file)) throw new Error('"' + key + '" must be the name of a .glb in the custom folder');
      const gl = new GLTFLoader(), model = mine ? await gl.parseAsync(mine, '') : await gl.loadAsync(new URL(encodeURIComponent(file), HOME).href);   // the player's own file wins
      const got = takePieces(model.scene, MATS[key] && ofMaterial(MATS[key]));
      if (!got.length) throw new Error('no object in ' + (mine ? 'your model' : file) + ' has the name of a piece, for example full_' + (MATS[key] || 'wood') + '_wall'); for (const n of [...got]) { const other = n.replace(/^(ed_ramp(half|l|u))_/, '$12_'); if (other !== n && geo[other] && !got.includes(other)) { geo[other] = mirrored(geo[n]); got.push(other); } }   // a ramp edit that is only there for one side
      done.push(...got);
    } catch (e) { console.warn('Custom building pieces: ' + e.message); }
  }
  await loadIndividual(set, done);
  return done;
}
