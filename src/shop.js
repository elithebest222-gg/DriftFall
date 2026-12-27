// The item shop: twelve items a night. A new selection arrives every night at 8 pm on the player's own clock, the same one for everybody.
import { COSMETICS, priceOf } from './config.js';

export const SHOP_HOUR = 20;
const DAY = 864e5, PER = { sweat: 2, outfit: 2, pickaxe: 2, back: 2, glider: 1, loading: 1, emote: 2 };   // characters: two Sweats and two others every night
export const SHOP = Object.keys(COSMETICS).flatMap(s => Object.keys(COSMETICS[s]).filter(id => priceOf(s, id) > 0).map(id => ({ s, id, d: COSMETICS[s][id] })));
const deckOf = x => x.d.set === 'sweat' ? 'sweat' : x.s;
/** every kind of item has its own shuffled deck. nights deal from the top, so everything has its turn before anything comes back */
const DECK = {}; for (const s in PER) { let r = 7919 * (s.length + s.charCodeAt(0)) >>> 0; const L = DECK[s] = SHOP.filter(x => deckOf(x) === s); for (let i = L.length - 1; i > 0; i--) { r = Math.imul(r ^ (r >>> 15), 2246822519) + 1013 >>> 0; const j = r % (i + 1); [L[i], L[j]] = [L[j], L[i]]; } }
/** number of the night that is on sale: it changes at 8 pm local time, also when the clocks change */
export function nightOf(t = Date.now()) { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY - (d.getHours() < SHOP_HOUR ? 1 : 0); }
/** when the next selection arrives */
export function nextAt(t = Date.now()) { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (d.getHours() < SHOP_HOUR ? 0 : 1), SHOP_HOUR).getTime(); }
export const untilNew = (t = Date.now()) => { const s = Math.max(0, Math.ceil((nextAt(t) - t) / 1000)); return [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':'); };
const deal = (s, night) => { const L = DECK[s], n = Math.min(PER[s], L.length), from = night * n % L.length; return Array.from({ length: n }, (_, i) => L[(from + i) % L.length]); };
/** the selection of one night: { top: two characters, a pickaxe and a back bling, day: eight more } */
export function offers(night = nightOf()) {
  const k = {}; for (const s in PER) k[s] = deal(s, night).sort((a, b) => b.d.rarity - a.d.rarity); const [a, c] = k.sweat, [b, d] = k.outfit, [p, q] = k.pickaxe, [x, y] = k.back; return { top: [a, b, p, x], day: [c, d, q, y, ...k.glider, ...k.loading, ...k.emote].filter(Boolean) };
}
const deckFor = (s, id) => { const x = SHOP.find(x => x.s === s && x.id === id); return x ? deckOf(x) : null; };
const has = (night, k, id) => deal(k, night).some(x => x.id === id);
/** nights until an item is for sale: 0 is tonight. null when the shop never has it */
export function nightsUntil(s, id, night = nightOf()) { const k = deckFor(s, id); if (!k) return null; for (let i = 0; i <= DECK[k].length; i++) if (has(night + i, k, id)) return i; return null; }
/** for the server, which cannot know the player's time zone: on sale anywhere in the world right now? */
export function onSale(s, id, t = Date.now()) { const k = deckFor(s, id); if (!k) return false; const f = h => Math.floor((t / 36e5 + h - SHOP_HOUR) / 24); for (let n = f(-12); n <= f(14); n++) if (has(n, k, id)) return true; return false; }
