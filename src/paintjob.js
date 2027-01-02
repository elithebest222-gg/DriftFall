// Own pictures from the Paint Maker (paint.html): building materials, traps, jump pads and item icons.
// They come from custom/paint.json (everybody sees them) or from this browser (only you), which wins.
import * as THREE from '../vendor/three/three.module.js';

export const MADE = 'driftfall.paint', SURFACES = ['wood', 'stone', 'metal'];
export const OWN = { uOwn0: { value: null }, uOwn1: { value: null }, uOwn2: { value: null } };
export const paint = { icons: {}, tex: {} };
/** the pictures of own 3D models (custompieces.js): one layer for each material, and how much each of them shines like metal */
export const PACK = { uPack: { value: null }, uShine: { value: new Float32Array(8) } };
/** the pictures of own trees, furniture and so on (things.js), one layer each. cut: parts of them can be seen through */
export const THING = { uThing: { value: null }, cut: false };

const HOME = new URL('../custom/', import.meta.url), FILE = /^[\w .()-]+\.(png|jpg|jpeg|webp)$/i;
const load = url => new THREE.TextureLoader().loadAsync(url).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; });

export async function loadPaint() {
  const want = {};
  try {
    const r = await fetch(new URL('paint.json', HOME), { cache: 'no-cache' }), o = r.ok ? await r.json() : {};
    const url = f => typeof f === 'string' && FILE.test(f.trim()) ? new URL(encodeURIComponent(f.trim()), HOME).href : null;
    for (const k of [...SURFACES, 'trap', 'pad']) if (url(o[k])) want[k] = url(o[k]);
    for (const k in o.icons || {}) if (url(o.icons[k])) want['icon:' + k] = url(o.icons[k]);
  } catch (e) { console.warn('custom/paint.json: ' + e.message); }
  try { const mine = JSON.parse(localStorage.getItem(MADE) || '{}'); for (const k in mine) if (String(mine[k]).startsWith('data:image/')) want[k] = mine[k]; } catch { /* no storage */ }
  await Promise.all(Object.entries(want).map(async ([k, url]) => {
    if (k.startsWith('icon:')) { paint.icons[k.slice(5)] = url; return; }
    try { paint.tex[k] = await load(url); const i = SURFACES.indexOf(k); if (i >= 0) OWN['uOwn' + i].value = paint.tex[k]; } catch { console.warn('Paint: the picture for ' + k + ' could not be loaded'); }
  }));
}

/** tells the pieces of a painted material to show their picture: layers 15, 16 and 17 of the painted material. skip: pieces that came from an own GLB */
export function paintPieces(geo, skip = []) {
  SURFACES.forEach((m, i) => {
    if (!paint.tex[m]) return; const mine = new RegExp(`^(full_${m}_(wall|floor|ramp|roof)$|ed_.+_${m}$|skirt_${m}$|leg_${m}$|post_${m}$)`);
    for (const n in geo) if (mine.test(n) && !skip.includes(n)) { const c = geo[n].attributes.color; for (let k = 0; k < c.count; k++) c.setXYZW(k, 1, 1, 1, (15 + i + .25) / 16); c.needsUpdate = true; }
  });
}

/** a flat picture laid on a trap or a jump pad */
export function sticker(kind, size) {
  const t = paint.tex[kind]; if (!t) return null; sticker[kind] ??= { g: (kind === 'pad' ? new THREE.CircleGeometry(size / 2, 32) : new THREE.PlaneGeometry(size, size)).rotateX(-Math.PI / 2), m: new THREE.MeshLambertMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }) };
  return new THREE.Mesh(sticker[kind].g, sticker[kind].m);
}
