// The item shop. A new selection arrives every night at 8 pm on the player's own clock, the same one for everybody. What is for sale and for how much is decided in stock.js.
import { COSMETICS, priceOf } from './config.js';

export const SHOP_HOUR = 20;
/** how many of each kind are on sale a night, if custom/shop.json does not say it. that file is the better place to change it: a typing mistake there breaks nothing */
const DAY = 864e5, PER = { skin: 4, pickaxe: 3, back: 3, glider: 2, emote: 4, screen: 1, wrap: 2, music: 1 }, KINDS = ['outfit', 'pickaxe', 'back', 'glider', 'emote', 'loading', 'wrap', 'music'];
/** everything that can be bought, and what is there every night */
export let SHOP = [], ALWAYS = [];
/** every kind of item has its own shuffled deck. nights deal from the top, so everything has its turn before anything comes back. what the owner of the page has added gets a deck of its own next to the things of the game: [[things, how many a night], ...] */
const DECK = {}, shuffle = (L, r) => { for (let i = L.length - 1; i > 0; i--) { r = Math.imul(r ^ (r >>> 15), 2246822519) + 1013 >>> 0; const j = r % (i + 1); [L[i], L[j]] = [L[j], L[i]]; } return L; };
/** prices or things have changed. per: how many of each kind a night */
export function restock(per = {}) {
  SHOP = KINDS.flatMap(s => Object.keys(COSMETICS[s]).filter(id => priceOf(s, id) > 0).map(id => ({ s, id, d: COSMETICS[s][id] }))); ALWAYS = SHOP.filter(x => x.d.always);
  for (const s of KINDS) { const n = per[s] ?? PER[{ outfit: 'skin', loading: 'screen' }[s] || s] ?? 0, L = SHOP.filter(x => x.s === s && !x.d.always), own = L.filter(x => x.d.custom), old = L.filter(x => !x.d.custom), seed = 7919 * (s.length + s.charCodeAt(0)) >>> 0, k = old.length && n > 1 ? Math.min(Math.max(1, n >> 1), own.length >> 1) : 0; DECK[s] = k ? [[shuffle(own, seed), k], [shuffle(old, seed), n - k]] : [[shuffle(L, seed), n]]; }
}
/** number of the night that is on sale: it changes at 8 pm local time, also when the clocks change */
export function nightOf(t = Date.now()) { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY - (d.getHours() < SHOP_HOUR ? 1 : 0); }
/** when the next selection arrives */
export function nextAt(t = Date.now()) { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (d.getHours() < SHOP_HOUR ? 0 : 1), SHOP_HOUR).getTime(); }
export const untilNew = (t = Date.now()) => { const s = Math.max(0, Math.ceil((nextAt(t) - t) / 1000)); return [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':'); };
const deal = (s, night) => DECK[s].flatMap(([L, per]) => { const n = Math.min(per, L.length), from = night * n % L.length; return Array.from({ length: n }, (_, i) => L[(from + i) % L.length]); });
/** the selection of one night: { top: four big ones, skins first and then the best of every other kind, day: all the others } */
export function offers(night = nightOf()) {
  const k = {}; for (const s of KINDS) k[s] = [...ALWAYS.filter(x => x.s === s), ...deal(s, night)].sort((a, b) => !!b.d.always - !!a.d.always || b.d.rarity - a.d.rarity); const top = k.outfit.slice(0, 4); for (const s of KINDS.slice(1)) if (top.length < 4 && k[s][0]) top.push(k[s][0]); return { top, day: KINDS.flatMap(s => k[s]).filter(x => !top.includes(x)) };
}
const inShop = (s, id) => SHOP.find(x => x.s === s && x.id === id) || null, has = (night, x) => !!x.d.always || deal(x.s, night).some(y => y.id === x.id);
/** has it not been in the shop for a week? */
export const isNew = (s, id, night = nightOf()) => { const x = inShop(s, id); return !!x && !x.d.always && ![1, 2, 3, 4, 5, 6, 7].some(k => has(night - k, x)); };
/** one of every kind first, then the next ones: so that the first few of a list are not all the same */
export const mixed = L => { const n = {}; return L.map(x => [n[x.s] = (n[x.s] || 0) + 1, x]).sort((a, b) => a[0] - b[0]).map(q => q[1]); };
/** nights until an item is for sale: 0 is tonight. null when the shop never has it */
export function nightsUntil(s, id, night = nightOf()) { const x = inShop(s, id); if (!x) return null; const most = Math.max(...DECK[s].map(d => d[0].length)); for (let i = 0; i <= most; i++) if (has(night + i, x)) return i; return null; }
/** for the server, which cannot know the player's time zone: on sale anywhere in the world right now? */
export function onSale(s, id, t = Date.now()) { const x = inShop(s, id); if (!x) return false; const f = h => Math.floor((t / 36e5 + h - SHOP_HOUR) / 24); for (let n = f(-12); n <= f(14); n++) if (has(n, x)) return true; return false; }
restock();
