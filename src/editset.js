// Which edits are switched off and which building models are mirrored. custom/edits.json is for everybody, the maker's "Building edits" tab can try its own in this browser.
import { shapeOf, masksOf } from './shapes.js';

export const KEPT = 'driftfall.edits';
const off = new Set(), flipped = new Set(), name = id => id.replace(/2$/, '');   // the two sides of a ramp edit are one edit

export const editOn = (kind, mask) => { const s = shapeOf(kind, mask); return !!s && (s.id === 'full' || !off.has(`${kind}:${name(s.id)}`)); };
/** every edit once: [key, name], by kind */
export function allEdits() {
  return Object.fromEntries(['wall', 'floor', 'ramp', 'roof'].map(k => [k, [...new Map(masksOf(k).map(m => { const s = shapeOf(k, m); return [`${k}:${name(s.id)}`, s.name]; }))]]));
}
export const setOff = list => { off.clear(); for (const k of list) off.add(k); };
export const offList = () => [...off];
export const setMirror = list => { flipped.clear(); for (const k of list) flipped.add(k); };
export const mirrorList = () => [...flipped];
/** the names of the models behind one edit ("wall:half") in one material. a ramp edit has one for each side */
export function piecesOf(key, mat) { const [kind, id] = key.split(':'); return id === 'full' ? [`full_${mat}_${kind}`] : [`ed_${id}_${mat}`, `ed_${id}2_${mat}`]; }

/** a model seen in a mirror, left and right swapped */
export function mirrored(g) {
  const c = g.clone(); for (const n of ['position', 'normal']) { const a = c.attributes[n]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
  const I = c.index ? Array.from(c.index.array) : Array.from({ length: c.attributes.position.count }, (_, i) => i); for (let i = 0; i + 2 < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; c.setIndex(I); c.computeBoundingBox(); c.computeBoundingSphere(); return c;
}
/** swaps the listed models in geo for their mirror images. the stages a piece goes through while it is built turn with it. fitted: pieces from an own file, they face the right way already and have a mirror switch of their own */
export function mirrorPieces(geo, fitted = []) { for (const n of flipped) if (!fitted.includes(n)) for (const m of [n, n + '_1', n + '_2', n + '_3']) if (geo[m]) geo[m] = mirrored(geo[m]); }

export async function loadEdits() {
  const take = o => { if (Array.isArray(o.off)) setOff(o.off); if (Array.isArray(o.mirror)) setMirror(o.mirror); };
  try { const mine = JSON.parse(localStorage.getItem(KEPT)); if (mine) return take(mine); } catch { /* no storage */ }
  try { const r = await fetch(new URL('../custom/edits.json', import.meta.url), { cache: 'no-cache' }); if (r.ok) take(await r.json()); } catch (e) { console.warn('custom/edits.json: ' + e.message); }
}
