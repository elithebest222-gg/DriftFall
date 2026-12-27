// Writes a movement the way src/tracks.js reads it: the skeleton as text, the turns and places of the bones behind it. Made out of the game's own movements, for the tests.
import { makeRig } from '/src/models/body.js';
/** o: { path, clip, sex, additive, weapon: a bone for a weapon that never moves, few: only this many bones } */
export function tracksFile(o) {
  const all = makeRig(o.sex || 'm').slice(0, o.few || 999), at = new Map(all.map((b, i) => [b, i])), r = x => +x.toFixed(7), bones = all.map(b => [b.name, b.parent && at.has(b.parent) ? at.get(b.parent) : -1, [b.position.x, -b.position.y, b.position.z, -b.quaternion.x, b.quaternion.y, -b.quaternion.z, b.quaternion.w, 1, 1, 1].map(r)]);
  const C = o.clip, n = C.frames, tracks = [], parts = []; let size = 0; const put = a => { const s = size; parts.push([s, new Uint8Array(a.buffer)]); size += a.byteLength + 7 & ~7; return s; };
  all.forEach((b, i) => { const v = C.rot[b.name], hip = b.name === 'pelvis'; if (!v && !hip) return; const q = v || b.quaternion.toArray(), k = q.length / 4, p = hip ? C.pelvis : b.position.toArray(), m = p.length / 3; tracks.push([i, put(Int16Array.from(q, (x, j) => Math.round(x * 32767) * (j % 2 ? 1 : -1))), k, put(Float32Array.from(p, (x, j) => j % 3 === 1 ? -x : x)), m]); });
  if (o.weapon) bones.push(['weapon_r', 0, [...o.weapon, 0, 0, 0, 1, 1, 1, 1]]);
  const head = new TextEncoder().encode(JSON.stringify({ path: `${o.path}.${o.path.split('/').pop()}`, bones, retarget: bones.map(() => 0), seqs: [{ name: 'a', len: C.dur, frames: n, additive: o.additive || null, start: 0, rate: 1, tracks }] })), start = 4 + head.length + 15 & ~15, out = new Uint8Array(start + size); new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4); for (const [s, b] of parts) out.set(b, start + s); return out;
}
