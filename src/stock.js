// What people get where: in the item shop, in the battle pass, by winning a cup, or as a present for everybody.
// Everything out of the folder "custom" is sold by itself. custom/shop.json changes that for single things, and says how many of each kind are on sale a night.
// Browsers, servers and match workers read the same file, so they all agree on the price of a thing.
import { COSMETICS, MODES, OUTFITS, PASS, wardrobe } from './config.js';
import { screenOf } from './loading.js';
import { restock } from './shop.js';

/** what a thing costs when nobody has written a price, by rarity */
const PRICE = [200, 300, 500, 800, 1200], CHEAP = [100, 200, 300, 400, 500];
export const usualPrice = (slot, d) => d.price || (['loading', 'wrap', 'music'].includes(slot) ? CHEAP : PRICE)[d.rarity];
/** the kinds as people write them */
export const KIND = { outfit: 'skin', pickaxe: 'pickaxe', back: 'back', glider: 'glider', emote: 'emote', loading: 'screen', wrap: 'wrap', music: 'music' };
const SAID = { skin: 'outfit', character: 'outfit', outfit: 'outfit', pickaxe: 'pickaxe', back: 'back', 'back bling': 'back', backbling: 'back', glider: 'glider', emote: 'emote', dance: 'emote', screen: 'loading', loading: 'loading', 'loading screen': 'loading', wrap: 'wrap', 'gun wrap': 'wrap', music: 'music', 'music track': 'music', track: 'music', song: 'music' };
/** what happens to a thing of the folder that has no entry: it is in the shop, it can be a prize in the cups, and so many skins are put into the battle pass */
export const REST = { shop: true, pass: 8, cup: true };
export const LEVELS = 100, HIGH = 100000, CUP_NAMES = Object.fromEntries(Object.values(MODES).filter(m => m.cup).map(m => [m.event, m.name]));
/** the kinds that are handed out in cups by themselves. an entry can put anything there */
const PRIZES = ['outfit', 'pickaxe', 'glider'], BASE = PASS.map(x => ({ ...x }));
/** the things of the game as they came, so that an entry that is taken out again leaves nothing behind */
const CAME = new Map(); for (const s in COSMETICS) for (const id in COSMETICS[s]) { const c = COSMETICS[s][id]; if (!c.custom) CAME.set(c, { how: c.how, price: c.price }); }

export const slug = t => String(t ?? '').toLowerCase().replace(/^my[- ]/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28);
const word = v => typeof v === 'string' ? v.trim().toLowerCase() : v, short = v => String(v ?? '').replace(/[<>&"]/g, '').slice(0, 30);
/** the thing an entry is about: [slot, id]. one's own go before those of the game */
function find(o) {
  const kind = SAID[word(o.kind)], want = slug(o.id || o.name), out = []; if (!want) return out; for (const own of [true, false]) for (const s in COSMETICS) { if (kind && kind !== s) continue; for (const id in COSMETICS[s]) { const c = COSMETICS[s][id]; if (!!c.custom === own && (slug(id) === want || slug(c.name) === want)) out.push([s, id, slug(id) === want]); } } return out.sort((a, b) => b[2] - a[2]);
}
/** which cup is meant: its short name or the one on the poster */
const cupNamed = v => { const w = slug(v).replace(/-cup$/, ''); return Object.keys(CUP_NAMES).find(k => k === w || slug(CUP_NAMES[k]).replace(/-cup$/, '') === w) || null; };

/** J: what is in custom/shop.json. say: tells the owner of the page what cannot be used */
export function stock(J, say = () => {}) {
  for (const [c, was] of CAME) { delete c.cup; delete c.always; c.price = was.price; if (was.how) c.how = was.how; else delete c.how; } PASS.splice(0, PASS.length, ...BASE.map(x => ({ ...x }))); J = J && typeof J === 'object' ? J : {};
  const rest = { ...REST }, R = J.rest && typeof J.rest === 'object' ? J.rest : {}; for (const k of ['shop', 'cup']) if (typeof R[k] === 'boolean') rest[k] = R[k]; else if (R[k] !== undefined) say(`"rest": "${k}" is true or false`); if (R.pass === false) rest.pass = 0; else if (Number.isInteger(R.pass) && R.pass >= 0 && R.pass <= LEVELS) rest.pass = R.pass; else if (R.pass !== undefined) say(`"rest": "pass" is how many skins go into the battle pass by themselves, from 0 to ${LEVELS}`);
  const rows = new Map(), per = {}; if (J.night && typeof J.night === 'object') for (const k in J.night) { const s = SAID[word(k)], n = J.night[k]; if (!s) say(`"night": the game has no kind "${short(k)}". Use: ${Object.values(KIND).join(', ')}`); else if (Number.isInteger(n) && n >= 0 && n <= 12) per[s] = n; else say(`"night": "${short(k)}" is a number from 0 to 12`); }
  if (J.items !== undefined && !Array.isArray(J.items)) say('"items" has to be a list'); for (const o of Array.isArray(J.items) ? J.items.slice(0, 600) : []) {
    if (!o || typeof o !== 'object' || o.on !== true) continue; const name = short(o.id || o.name), hits = find(o); if (!name) { say('an entry has no "id"'); continue; } if (!hits.length) { say(`there is no "${name}" in the game. Write the "id" from the list it is in, for example the one in skins.json`); continue; }
    const [slot, id] = hits[0], key = slot + ':' + id, c = COSMETICS[slot][id], r = {}; if (hits.length > 1 && hits[1][2] === hits[0][2] && !!COSMETICS[hits[1][0]][hits[1][1]].custom === !!c.custom) say(`"${name}" is there twice, as ${KIND[slot]} and as ${KIND[hits[1][0]]}. Add "kind": "${KIND[slot]}" so that it is clear which one`); if (rows.has(key)) { say(`"${name}" has two entries, only the first one is used`); continue; }
    if (o.free === true) r.free = true; if (o.always === true) r.always = true; const p = typeof o.shop === 'string' && o.shop.trim() ? +o.shop : o.shop; if (p === true || p === false) r.shop = p; else if (Number.isInteger(p) && p > 0 && p <= HIGH) r.shop = p; else if (p !== undefined) say(`"${name}": "shop" is the price, a whole number from 1 to ${HIGH}, or false`);
    const l = typeof o.pass === 'string' && o.pass.trim() ? +o.pass : o.pass; if (l === false || l === 0) r.pass = 0; else if (Number.isInteger(l) && l > 0 && l <= LEVELS) r.pass = l; else if (l !== undefined) say(`"${name}": "pass" is the level of the battle pass, from 1 to ${LEVELS}, or false`);
    if (o.cup === true || o.cup === false) r.cup = o.cup; else if (o.cup !== undefined) { const L = (Array.isArray(o.cup) ? o.cup : [o.cup]).map(v => [v, cupNamed(v)]), bad = L.find(x => !x[1]); if (bad) say(`"${name}": there is no cup "${short(bad[0])}". Use true or one of: ${Object.keys(CUP_NAMES).join(', ')}`); if (L.some(x => x[1])) r.cup = L.map(x => x[1]).filter(Boolean); }
    rows.set(key, r);
  }
  // somebody has to be there to begin with, and the picture that everybody sees belongs to everybody
  const at = s => (id => rows.get(s + ':' + id) || {}), W = wardrobe().filter(id => OUTFITS[id].custom && !OUTFITS[id].mine), given = new Set(['loading:' + screenOf('plain')]); if (!W.some(id => at('outfit')(id).free)) { const first = W.find(id => !rows.has('outfit:' + id)) || W[0]; if (first) given.add('outfit:' + first); }
  for (const s in COSMETICS) for (const id in COSMETICS[s]) {
    const c = COSMETICS[s][id], key = s + ':' + id, r = rows.get(key); if (c.mine) { c.how = ['free']; continue; } if (!c.custom && !r) continue; const q = r || {}, free = q.free || given.has(key);
    if (free) { c.how = ['free']; c.cup = q.cup && q.cup !== true ? q.cup : false; delete c.always; continue; } const sold = q.shop ?? (q.always ? true : c.custom ? rest.shop : undefined);
    if (sold !== undefined) { if (sold) c.how = ['shop', sold === true ? usualPrice(s, c) : sold]; else if (c.custom || !c.how) c.how = ['gone']; } const cup = q.cup ?? (c.custom ? rest.cup && PRIZES.includes(s) : undefined); if (cup === undefined) delete c.cup; else c.cup = cup; if (q.always && c.how?.[0] === 'shop') c.always = true; else delete c.always;
  }
  // the battle pass: first the levels somebody has chosen, then some skins on levels that only had coins
  const own = new Set(), put = (i, x) => { PASS[i] = { item: x }; own.add(i); }, far = n => { while (PASS.length < n) PASS.push({ coins: (PASS.length + 1) % 5 ? 150 : 300 }); }, left = [], isFree = ([s, id]) => COSMETICS[s][id].how?.[0] === 'free';
  for (const [key, r] of [...rows].filter(x => x[1].pass).sort((a, b) => a[1].pass - b[1].pass)) { const x = key.split(':'), i = r.pass - 1; if (isFree(x)) continue; far(r.pass); for (let k = 0; k < PASS.length; k++) if (k !== i && PASS[k].item?.join(':') === key) PASS[k] = { coins: 200 }; if (own.has(i)) { left.push([i, x]); continue; } const old = PASS[i].item; if (old && old.join(':') !== key) left.push([i, old]); put(i, x); }
  for (const [i, x] of left) { let k = PASS.findIndex((y, n) => n > i && !y.item); if (k < 0) { k = PASS.length; far(k + 1); } put(k, x); }
  const L = W.filter(id => at('outfit')(id).pass === undefined && at('outfit')(id).shop !== false && !Array.isArray(at('outfit')(id).cup) && !isFree(['outfit', id])).slice(0, rest.pass), coins = PASS.map((x, i) => x.item ? -1 : i).filter(i => i >= 0); L.forEach((id, k) => { if (L.length <= coins.length) put(coins[Math.floor(k * coins.length / L.length)], ['outfit', id]); else { const i = coins[k] ?? PASS.length; far(i + 1); put(i, ['outfit', id]); } });
  restock(per); return { rest, per, rows };
}
