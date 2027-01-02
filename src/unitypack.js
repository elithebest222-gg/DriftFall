// A whole Unity package (.unitypackage) with movements in it: what moves a person is taken out, and the best one is found for everything the game does.
// A package can hold hundreds of them. Most are variants for other weapons, starts, stops and turns. Only the Maker and test.html load this, in the browser of whoever has the package.
import { readAnim, asClip } from './unityanim.js';
import { SLOTS, gunOf, settle } from './moves.js';
import { retarget } from './retarget.js';
import { partOf, sortOut } from './tracks.js';
import { sift } from './sift.js';

const dec = new TextDecoder();
export const isPack = name => /\.unitypackage$/i.test(name);
/** everything in a .unitypackage that moves a person. it is unpacked bit by bit, because all of it at once would be too much for a small computer. tell: is told how much is done, 0 to 1.
 * @returns { list: [{ title: its place in the package without the ending, an: what readAnim makes of it }], other: how many animations could not be used, why: the reason } */
export async function readPack(file, tell) {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer()); if (head[0] !== 31 || head[1] !== 139) throw new Error('it is not a Unity package'); let seen = 0;
  const count = new TransformStream({ transform(c, o) { seen += c.length; o.enqueue(c); } }), R = file.stream().pipeThrough(count).pipeThrough(new DecompressionStream('gzip')).getReader(), list = [], open = {}; let parts = [], have = 0, done = false, other = 0, why = '', last = 0;
  const need = async n => { while (have < n && !done) { const r = await R.read().catch(() => { throw new Error('it is cut off or damaged. Save or download it again'); }); if (r.done) done = true; else { parts.push(r.value); have += r.value.length; } } return have >= n; };
  const take = n => { const out = new Uint8Array(n); let at = 0; while (at < n) { const p = parts[0], k = Math.min(p.length, n - at); out.set(k === p.length ? p : p.subarray(0, k), at); at += k; if (k === p.length) parts.shift(); else parts[0] = p.subarray(k); } have -= n; return out; }, drop = async n => { while (n > 0 && await need(1)) { const p = parts[0], k = Math.min(p.length, n); if (k === p.length) parts.shift(); else parts[0] = p.subarray(k); have -= k; n -= k; } };
  const word = (b, a, n) => { const z = b.indexOf(0, a); return dec.decode(b.subarray(a, z < 0 || z > a + n ? a + n : z)).trim(); };
  const finish = (id, o) => { if (!o.path || !o.data) return; delete open[id]; if (!/\.anim$/i.test(o.path)) return; try { const an = readAnim(dec.decode(o.data), o.path.split('/').pop()); if (!an.human) throw new Error('it is not for a person'); list.push({ title: o.path.replace(/\.anim$/i, ''), an }); } catch (e) { other++; why ||= e.message; } };
  while (await need(512)) {
    const b = take(512), name = word(b, 0, 100).replace(/^\.\//, ''); if (!name) break; const size = parseInt(word(b, 124, 12), 8) || 0, pad = (512 - size % 512) % 512, [id, kind] = name.split('/'), plain = b[156] === 48 || b[156] === 0;
    if (plain && size < 1 << 26 && (kind === 'asset' || kind === 'pathname')) { if (!await need(size)) throw new Error('it is cut off or damaged. Save or download it again'); const d = take(size), o = open[id] ||= {}; if (kind === 'pathname') o.path = dec.decode(d).split('\n')[0].trim(); else o.data = d[0] === 37 || size < 1e6 ? d : new Uint8Array(0); await drop(pad); finish(id, o); } else await drop(size + pad);
    if (tell && performance.now() - last > 150) { last = performance.now(); tell(Math.min(1, seen / file.size)); await new Promise(r => setTimeout(r)); }
  }
  return { list, other, why };
}
/** one movement (an: readAnim) as the game needs it for a slot. @returns { C: { m, f }, no: why it does not fit there, or '' } */
export function made(an, id, name = an.name) {
  const part = partOf(name, id); if (part) an = { ...an, from: (an.from || 0) + part[0] * an.dur, dur: (part[1] - part[0]) * an.dur };
  const S = SLOTS.find(s => s.id === id), { root, clip } = asClip(an), R = retarget({ root, clip }, { move: S.air ? 'air' : 'ground', gun: gunOf(id) }), q = { files: { m: { [id]: settle(id, R.m, 'm') }, f: { [id]: settle(id, R.f, 'f') } }, names: {} }, C = { m: q.files.m[id], f: q.files.f[id] }; return { C, no: (sift(q)[0] || '').replace(/^"[^"]*" (is something else|cannot be used): /, '').replace(/\. It is (left out|used for "[^"]*" now)$/, '') };
}
/** running, walking and crouching: the directions belong together, or the body jumps into another posture at every turn. so the set with the most of the missing directions goes first, and what fits best by its name decides between sets that have as many */
function inSets(all, have) {
  const set = f => short(f.title).replace(/([_ -])(ne|nw|se|sw|[nesw])(?=[_ -]|$)/i, '$1*'); for (const kind of ['jog', 'walk', 'crouch']) { const ids = Object.keys(all).filter(id => id.startsWith(kind + '_') && !have(id)), worth = {}; for (const id of ids) for (const n of new Set(all[id].map(set))) worth[n] = (worth[n] || 0) + 1; for (const id of ids) all[id].sort((a, b) => worth[set(b)] - worth[set(a)] || b.fit - a.fit); }
  return all;
}
/** the best movement of a package for everything that is not there yet. have(id): there is one already. @returns { got: { slot: { C, title } }, had: [slot] } */
export async function choose(list, have, tell) {
  const all = inSets(sortOut(list, true), have), got = {}, had = []; let i = 0; for (const id in all) { await tell?.(++i, Object.keys(all).length); if (have(id)) { had.push(id); continue; } for (const f of all[id].slice(0, 4)) try { const { C, no } = made(f.an, id, short(f.title)); if (no) continue; got[id] = { C, title: f.title }; break; } catch (e) { console.warn(f.title, e.message); } }
  return { got, had };
}
export const short = title => title.split('/').pop();
