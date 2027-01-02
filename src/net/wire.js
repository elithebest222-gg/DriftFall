// The vocabulary shared by the server and the client of an online match: which calls may be relayed, how things are written down.
import { WEAPONS, CONSUMABLES, AMMO, MATERIALS, TRAPS, COSMETICS } from '../config.js';
import { readFlag } from '../banners.js';

export const MODE = ['ground', 'swim', 'dive', 'glide', 'bus'];
/** screen calls the server may trigger on a client. anything else is ignored on both ends */
export const UI_CALLS = new Set(['count', 'tick', 'depart', 'doors', 'storm', 'music', 'quake', 'banner', 'toast', 'deny', 'feed', 'hit', 'hurt', 'elim', 'knocked', 'mate', 'out', 'back', 'place', 'xp', 'piece', 'gain', 'picked', 'healed', 'landed', 'jumped', 'target', 'pts', 'pinged', 'token', 'isle']);
/** effects that matter to everybody nearby -> how far they are worth sending */
export const FX_CALLS = { land: 45, splash: 70, shred: 90, body: 140, shieldPop: 140, elim: 160, impact: 60, hole: 45, buildPuff: 80, explosion: 330, beam: 260, gust: 180, shock: 330, pad: 160 };
export const FLAG = { alive: 1, downed: 2, grounded: 4, crouched: 8, sprinting: 32, ads: 64, aim: 128, building: 256, drink: 512, wrap: 1024, burn: 1 << 14, chill: 1 << 15, climb: 1 << 16 }, MODE_AT = 11;
export const KEY = { sprint: 1, crouch: 2, walk: 4, jump: 8, fire: 16, fired: 32, aim: 64, reload: 128, use: 256, used: 512 };
/** carrying a teammate: how far it is */
export const LOADS = ['up', 'on', 'down'];
export const TASKS = [null, 'box', 'card', 'revive', 'reboot'];
export const q2 = v => Math.round(v * 100) / 100, q3 = v => Math.round(v * 1000) / 1000, q4 = v => Math.round(v * 1e4) / 1e4;

const PLAIN = { outfit: 'ranger', back: 'none', pickaxe: 'default', glider: 'canopy', wrap: 'none' }, int = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v) || 0));
/** a look or name written by somebody else's machine: only things that exist, only harmless characters */
export const cleanLook = l => { const o = Object.fromEntries(Object.entries(PLAIN).map(([s, d]) => [s, typeof l?.[s] === 'string' && Object.hasOwn(COSMETICS[s], l[s]) ? l[s] : d])); if (readFlag(l?.banner)) o.banner = l.banner; return o; };
/** names that nobody should have to read, written shifted by 13 letters. the first are found anywhere in a name, the others only as a word of their own */
const RUDE = 'shpx fuvg ovgpu phag avttre avttn snttbg juber fyhg cravf intvan chffl qvyqb cbea uvgyre anmv encvfg nffubyr ergneq pbpxfhpx oybjwbo wvmm cnrqb crqbcuvy', WORDS = 'nff nefr qvpx pbpx snt phz frk frkl gvg gvgf encr xxx nany ubr jnax jnaxre obbo obbof uragnv xlf', plain = t => t.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)).split(' '), rude = plain(RUDE), words = new Set(plain(WORDS)), LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };
export function isRude(n) { const low = String(n).normalize('NFKD').toLowerCase().replace(/[^a-z0-9 _.\-]/g, ''), leet = low.replace(/[a-z0-9]+/g, w => /[a-z]/.test(w) ? w.replace(/[0134578]/g, c => LEET[c]) : w); return [low, leet].some(s => { const all = s.replace(/[^a-z]/g, ''); return rude.some(w => all.includes(w)) || s.split(/[^a-z]+/).some(w => words.has(w)) || words.has(all); }); }
export const cleanName = n => { const t = String(n ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16); return t && !isRude(t) ? t : 'Player'; };
/** what somebody writes to their party: one line, no links, no telephone numbers, and rude words become stars. every word is looked at by itself, so "was hit" stays */
export function cleanText(s) {
  const t = String(s ?? '').slice(0, 400).normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}\p{P}\p{S}\p{Zs}\u200d]/gu, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\S*(?:https?:|www\.|\/\/)\S*|\b[\w-]+\.(?:com|net|org|gg|io|xyz|ru|co|me|tv|link|shop|app|dev|info|site|online)\b\S*/gi, '(link)').replace(/(?:\d[\s().-]*){7,}/g, '*** ').replace(/\b(?:\p{L}[\s._-]+){2,}\p{L}\b/gu, w => isRude(w) ? '***' : w).replace(/[^\s]+/g, w => isRude(w) ? '***' : w);
  return [...t.replace(/\s+/g, ' ').trim()].slice(0, 120).join('');
}
/** the end of a match as numbers, whatever was sent */
export function cleanResult(r) { const T = r?.tally || {}, t = {}; for (const k of ['damage', 'shots', 'hits', 'headshots', 'builds', 'chests', 'revives', 'reboots', 'harvest', 'distance', 'assists', 'taken', 'spent', 'broke']) t[k] = +T[k] || 0; const O = r?.out, s = (v, n) => v ? String(v).slice(0, n) : null; return { won: r?.won === true, place: int(r?.place, 1, 100), by: r?.by ? String(r.by).slice(0, 24) : null, byId: r?.byId, out: O && typeof O === 'object' ? { id: O.id, name: s(O.name, 24), kills: int(O.kills, 0, 99), what: s(O.what, 24) || '', rar: O.rar == null ? null : int(O.rar, 0, 4), why: s(O.why, 40) } : null, kills: int(r?.kills, 0, 99), tally: t, time: int(r?.time, 0, 36000), score: Array.isArray(r?.score) ? r.score.slice(0, 16).map(n => int(n, 0, 999)) : [0, 0], table: Array.isArray(r?.table) ? r.table.slice(0, 16).filter(Array.isArray).map(q => [String(q[0]).slice(0, 24), int(q[1], 0, 999), int(q[2], 0, 99)]) : null, book: r?.book || null }; }

export const packItem = it => !it ? 0 : it.type === 'weapon' ? ['w', it.id, it.rarity || 0, it.mag] : [it.type[0], it.id, it.n];
const TYPE = { i: ['item', CONSUMABLES], a: ['ammo', AMMO], m: ['mat', MATERIALS], t: ['trap', TRAPS] };
export function openItem(v) { if (!v) return null; if (v[0] === 'w') return WEAPONS[v[1]] ? { type: 'weapon', id: v[1], rarity: int(v[2], 0, 4), mag: int(v[3], 0, 999) } : null; const t = TYPE[v[0]]; return t && t[1][v[1]] ? { type: t[0], id: v[1], n: int(v[2], 0, 9999) } : null; }
export const packInv = v => [v.sel, v.slots.map(packItem), Object.keys(AMMO).map(k => v.ammo[k]), Object.keys(MATERIALS).map(k => v.mats[k]), v.traps];

/** arguments of a relayed call: people, pieces and props become references, everything else plain rounded data */
export function pack(v, deep = 0) {
  if (v === null || v === undefined) return null; if (typeof v === 'number') return Number.isFinite(v) ? q3(v) : 0; if (typeof v !== 'object') return typeof v === 'function' ? null : v; if (v.ctl) return { $a: v.id }; if (v.isPiece) return { $p: v.key }; if (v.isProp) return { $o: v.id }; if (Array.isArray(v)) return v.map(x => pack(x, deep + 1));
  if ('x' in v && 'z' in v) { const o = { x: q2(v.x), y: q2(v.y || 0), z: q2(v.z) }; if (v.ref) o.ref = pack(v.ref); return o; } const o = {}; if (deep < 3) for (const k in v) o[k] = pack(v[k], deep + 1); return o;
}
export function unpack(v, g) {
  if (v === null || typeof v !== 'object') return v; if (Array.isArray(v)) return v.map(x => unpack(x, g)); if (v.$a !== undefined) return g.byId.get(v.$a) || null; if (v.$p !== undefined) return g.world.structures.pieces.get(v.$p) || null; if (v.$o !== undefined) return g.world.props.byId.get(v.$o) || null; const o = {}; for (const k in v) o[k] = unpack(v[k], g); return o;
}
/** what a player is pointing at while holding the interact key */
export const packRef = f => !f ? 0 : f.isBox ? 'b' + f.id : f.isCard ? 'c' + f.id : f.isVan ? 'v' + f.id : f.ctl ? 'a' + f.id : f.it ? 'i' + f.id : 0;
export function openRef(s, g) { if (typeof s !== 'string' || s.length > 12) return null; const n = +s.slice(1); switch (s[0]) { case 'b': return g.loot.boxes[n] || null; case 'c': for (const c of g.team.cards) if (c.id === n) return c; return null; case 'v': return g.world.vans[n] || null; case 'a': return g.byId.get(n) || null; case 'i': return g.loot.byId.get(n) || null; default: return null; } }
