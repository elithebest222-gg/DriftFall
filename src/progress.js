// Profile rules shared by the browser and the server: experience, levels, coins with an audited ledger, challenges and unlocks.
// Every function works on a plain profile object, so the same code runs against local storage and against the server's database.
import { COINS, COSMETICS, MILESTONES, MODES, PASS, QUESTS, priceOf, skinFor, starter } from './config.js';
import { PLAIN_FLAG, readFlag } from './banners.js';
import { rankMatch } from './ranks.js';
import { CUP_PAY, cupMode, cupNext, prizeOf } from './cups.js';
import { season, seasonStat, sourceOf } from './seasons.js';
import { nightsUntil, onSale } from './shop.js';
import { FIND, inChests } from './token.js';

export const VERSION = 7;
/** how many sets of the locker can be kept */
export const PRESETS = 12;
export const freshProfile = () => ({
  v: VERSION, name: 'You', pid: '', coins: 600, xp: 0, passClaimed: 0, owned: { outfit: ['ranger'], back: ['none', 'pack'], pickaxe: ['default', 'crowbar'], glider: ['canopy', 'trooper'], emote: ['hello', 'twist', 'jacks', 'curtain'], loading: ['plain'], wrap: ['none'], music: ['none'] },
  look: { outfit: 'ranger', back: 'pack', pickaxe: 'default', glider: 'canopy', loading: 'plain', wrap: 'none', music: 'none', banner: PLAIN_FLAG }, emotes: ['twist', 'hello', 'jacks', 'curtain'], fav: [], stats: {}, questBase: {}, done: {}, best: {}, found: [], free: 0, event: {}, rank: { p: 0, top: 0, n: 0 }, presets: [], ledger: [{ id: 'open', t: 0, type: 'opening', amount: 600, balance: 600, note: 'Welcome gift' }], seen: [],
});

// ---------------------------------------------------------------- levels
export const levelCost = l => Math.min(3000, 1000 + 100 * (l - 1));
export function levelInfo(xp) { let l = 1, r = Math.max(0, Math.floor(xp) || 0); for (;;) { const c = levelCost(l); if (r < c) return { level: l, into: r, need: c }; r -= c; if (c === 3000) { const k = Math.floor(r / 3000); l += k + 1; return { level: l, into: r - k * 3000, need: 3000 }; } l++; } }
export const levelXp = l => { let t = 0; for (let k = 1; k < l; k++) t += levelCost(k); return t; };
export function addXp(p, n) { n = Math.round(n); if (!Number.isFinite(n) || n <= 0 || n > 50000) return 0; const a = levelInfo(p.xp).level; p.xp += n; const b = levelInfo(p.xp).level; return b - a; }

// ---------------------------------------------------------------- coins. a transaction id is only ever accepted once
export function transact(p, id, type, amount, note = '') {
  if (typeof id !== 'string' || !id || !Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 100000) return false; if (p.seen.includes(id) || p.ledger.some(e => e.id === id)) return false; const balance = p.coins + amount; if (balance < 0) return false;
  p.coins = balance; p.ledger.push({ id, t: Date.now(), type, amount, balance, note: String(note).slice(0, 60) }); p.seen.push(id); if (p.seen.length > 600) p.seen.splice(0, p.seen.length - 600); compact(p); return true;
}
/** the oldest entries are folded into one opening balance so the history never grows without limit */
function compact(p) { if (p.ledger.length <= 220) return; const cut = p.ledger.splice(0, 80), last = cut[cut.length - 1]; p.ledger.unshift({ id: 'open', t: last.t, type: 'opening', amount: last.balance, balance: last.balance, note: 'Earlier history' }); }
/** the balance must equal the sum of the ledger; a damaged balance is rebuilt from it */
export function audit(p) { if (!Array.isArray(p.ledger) || !p.ledger.length) { p.ledger = [{ id: 'open', t: Date.now(), type: 'opening', amount: Math.max(0, p.coins | 0), balance: Math.max(0, p.coins | 0), note: 'Opening balance' }]; } let b = 0; for (const e of p.ledger) { b = e.type === 'opening' ? e.amount : b + e.amount; e.balance = b; } const ok = b === p.coins; p.coins = Math.max(0, b); p.seen ??= []; return ok; }

// ---------------------------------------------------------------- ownership
/** what somebody has got. some things of the page itself belong to everybody (stock.js), and so does what a person only tries on in their own browser */
export const owns = (p, slot, id) => { if (p.owned[slot]?.includes(id)) return true; const c = COSMETICS[slot]?.[id]; return !!c?.custom && (c.how?.[0] === 'free' || c.how?.[0] === 'custom'); };
/** every emote somebody can do in a match: first the ones on their wheel, then the others they own. the wheel shows them on further pages */
export const EMOTES_MAX = 64, carried = p => [...new Set([...p.emotes, ...p.owned.emote])].filter(id => Object.hasOwn(COSMETICS.emote, id)).slice(0, EMOTES_MAX);
export function grant(p, slot, id) { if (!COSMETICS[slot]?.[id] || owns(p, slot, id)) return false; (p.owned[slot] ??= []).push(id); if (slot === 'emote' && !p.emotes.includes(id) && p.emotes.length < 8) p.emotes.push(id); return true; }
/** until when the item shop is free for somebody (token.js), 0 if it is not. then nothing is paid, and nothing is written into the book of the coins */
export const freeShop = (p, now = Date.now()) => p.free > now ? p.free : 0, costOf = (p, slot, id) => freeShop(p) ? 0 : priceOf(slot, id);
/** a DriftFall token has been found. once for every match: another one on top of it makes the time longer. @returns until when everything is free now, or 0 */
export function bookToken(p, match, days, now = Date.now()) { const id = 'token:' + match; if (p.seen.includes(id) || !(days > 0 && days <= 60)) return 0; p.seen.push(id); bump(p, 'tokens'); return p.free = Math.max(now, p.free) + Math.round(days * 864e5); }
/** something out of a chest (token.js). once for every match. everybody gets a thing they do not have yet, out of what the item shop sells: of this kind, or of another one if they have them all, and coins if there is nothing left. r: a number from 0 to 1 that picks it. @returns { s, id } or { coins }, or null */
export const FIND_COINS = 200;
export function bookFind(p, match, kind, r) {
  const key = 'find:' + match; if (p.seen.includes(key) || !Object.hasOwn(FIND, kind) || typeof r !== 'number' || !(r >= 0 && r <= 1)) return null; p.seen.push(key); bump(p, 'finds'); const first = FIND[kind], open = s => Object.keys(COSMETICS[s]).filter(id => priceOf(s, id) > 0 && !owns(p, s, id)), s = [first, ...['back', 'pickaxe', 'music', 'wrap', 'loading'].filter(x => x !== first)].find(x => open(x).length);
  if (!s) { transact(p, key + ':coins', 'find', FIND_COINS, 'Found in a chest'); return { coins: FIND_COINS }; } const L = open(s), id = L[Math.min(L.length - 1, Math.floor(r * L.length))]; grant(p, s, id); return { s, id };
}
export function buy(p, slot, id) { const c = COSMETICS[slot]?.[id], cost = c && priceOf(slot, id); if (!c || cost === null || !cost || owns(p, slot, id) || !onSale(slot, id)) return false; if (!freeShop(p) && !transact(p, `buy:${slot}:${id}`, 'purchase', -cost, c.name)) return false; return grant(p, slot, id); }
/** things that unlock by themselves: returns the newly unlocked [slot, id] pairs */
export function unlocks(p) { const out = [], l = levelInfo(p.xp).level; for (const slot in COSMETICS) for (const id in COSMETICS[slot]) { const h = COSMETICS[slot][id].how; if (!h || owns(p, slot, id)) continue; if ((h[0] === 'free') || (h[0] === 'level' && l >= h[1]) || (h[0] === 'stat' && (p.stats[h[1]] || 0) >= h[2])) if (grant(p, slot, id)) out.push([slot, id]); } for (const { item } of PASS.slice(0, p.passClaimed)) if (item && grant(p, ...item)) out.push(item); /* the owner of the page can put new things on levels that have been claimed long ago */ return out; }
const seasonText = (slot, id) => { const s = sourceOf(slot, id); return s ? `${s.name} season: ${s.at} stars` : 'Season reward'; };
const nights = n => n === 0 ? 'tonight' : n === 1 ? 'tomorrow night' : `in ${n} nights`, passAt = (slot, id) => PASS.findIndex(r => r.item?.[0] === slot && r.item[1] === id) + 1;
/** every way to get a thing, for the locker and the shop */
export function howText(slot, id) {
  const c = COSMETICS[slot][id], h = c.how, k = passAt(slot, id), n = nightsUntil(slot, id), cup = cupNext(slot, id), won = cup && (Array.isArray(c.cup) || cup[1] === 0), out = []; if (h?.[0] === 'free') return 'Everybody has it'; if (h?.[0] === 'level') return `Reach level ${h[1]}`; if (h?.[0] === 'stat') return h[3]; if (h?.[0] === 'season') out.push(seasonText(slot, id));
  if (k) out.push(`Battle pass level ${k}`); if (n !== null) out.push(`Item shop ${c.always ? 'every night' : nights(n)}, ${priceOf(slot, id)} coins`); if (cup && (won || !out.length)) out.push(`${out.length ? 'win' : 'Win'} the ${MODES[cupMode(cup[0])].name} ${cup[1] === 0 ? 'today' : cup[1] === 1 ? 'tomorrow' : `in ${cup[1]} days`}`); if (inChests(slot) && priceOf(slot, id) > 0) out.push('find it in a chest'); return out.join(', or: ') || 'Nobody can get this right now';
}

// ---------------------------------------------------------------- counters, challenges and rewards
export function bump(p, stat, n = 1) { if (Number.isFinite(n) && n > 0) p.stats[stat] = (p.stats[stat] || 0) + n; }
export const questProgress = (p, q) => Math.max(0, Math.min(q.goal, Math.floor((p.stats[q.stat] || 0) - (p.questBase[q.id] || 0))));
/** stars and claimed rewards of the season that is on. every season keeps its own, so nothing is lost when it comes back */
export function road(p, id = season()?.id) { if (!id) return { stars: 0, claimed: 0 }; const e = Object.hasOwn(p.event, id) ? p.event[id] : null; return e || (p.event[id] = { stars: 0, claimed: 0 }); }
export function claimQuest(p, id) {
  const q = QUESTS.find(x => x.id === id) || season()?.quests.find(x => x.id === id); if (!q || questProgress(p, q) < q.goal || (q.stars && p.done[id])) return null; const n = p.done[id] = (p.done[id] || 0) + 1; p.questBase[q.id] = p.stats[q.stat] || 0;
  transact(p, `quest:${id}:${n}`, q.stars ? 'event' : 'challenge', q.coins, q.text); const up = addXp(p, q.xp); if (q.stars) road(p).stars += q.stars; return { xp: q.xp, coins: q.coins, stars: q.stars || 0, up };
}
export function claimMilestone(p, id) { const m = MILESTONES.find(x => x.id === id); if (!m || p.done[id] || (p.stats[m.stat] || 0) < m.goal) return null; p.done[id] = 1; transact(p, 'milestone:' + id, 'milestone', m.coins, m.text); return { coins: m.coins, xp: 0 }; }
export const readyQuests = p => QUESTS.filter(q => questProgress(p, q) >= q.goal).length + MILESTONES.filter(m => !p.done[m.id] && (p.stats[m.stat] || 0) >= m.goal).length;
/** [challenges to claim, rewards to claim] of the season */
export const readySeason = p => { const S = season(), w = road(p); return S ? [S.quests.filter(q => !p.done[q.id] && questProgress(p, q) >= q.goal).length, S.track.filter((r, i) => i >= w.claimed && w.stars >= r.at).length] : [0, 0]; };
export const passReady = p => Math.max(0, Math.min(levelInfo(p.xp).level, PASS.length) - p.passClaimed);
const reward = (p, r, id, type) => { if (r.coins) transact(p, id, type, r.coins, 'Reward'); else if (!grant(p, ...r.item)) transact(p, id, type, 200, COSMETICS[r.item[0]][r.item[1]].name + ' already owned'); return r; };
export function claimPass(p) { if (!passReady(p)) return null; const k = p.passClaimed++; return reward(p, PASS[k], 'pass:' + k, 'battle pass'); }
export function claimRoad(p) { const S = season(), w = road(p), r = S?.track[w.claimed]; if (!r || w.stars < r.at) return null; const k = w.claimed++; return reward(p, r, `season:${S.id}:${k}`, 'event'); }

/** what a finished match pays: [[type, amount, note]] */
export const matchCoins = (m, kills, won, place) => m.practice || m.creative ? [] : [['eliminations', Math.min(COINS.max, kills * (m.goal ? COINS.round : COINS.elim)), `${kills} elimination${kills === 1 ? '' : 's'}`], ['victory', won ? m.goal ? COINS.duel : COINS.win : 0, 'Victory'], ['placement', m.br && !won ? COINS.place[Math.min(4, Math.floor((place - 1) / 2))] || 0 : 0, `Finished #${place}`]].map(([k, n, t]) => [k, Math.round(n * (m.pay || 1)), t]);
/** the career page counts per kind of match. top: the two places that count besides the win */
export const LANES = [{ id: 'solo', name: 'Solo', top: [10, 25] }, { id: 'duo', name: 'Duo', top: [5, 12] }, { id: 'trio', name: 'Trio', top: [4, 8] }, { id: 'squad', name: 'Squad', top: [3, 6] }, { id: 'ltm', name: 'LTM' }];
export const laneOf = m => LANES[m?.br && !m.quick && !m.lives && !m.cup && m.team <= 4 ? m.team - 1 : 4];
function laneMatch(p, m) { const l = laneOf(Object.hasOwn(MODES, m.mode) ? MODES[m.mode] : null), b = k => bump(p, `${l.id}.${k}`); b('n'); if (m.won) b('w'); if (m.kills > 0) bump(p, l.id + '.k', Math.min(99, Math.floor(m.kills))); if (l.top && m.place <= l.top[0]) b('a'); if (l.top && m.place <= l.top[1]) b('b'); }

/**
 * Books a finished match once. m: {id, mode, br, place, won, kills, teams, xp: [[kind, count, amount]], stats, season: its id}
 * Returns what the reward screen shows, or null when this match was booked before.
 */
export function bookMatch(p, m, coins) {
  const id = 'match:' + m.id; if (p.seen.includes(id)) return null; p.seen.push(id); const before = p.xp, xp = Math.round(m.xp.reduce((a, e) => a + e[2], 0)); addXp(p, xp); bump(p, 'matches'); if (m.won) bump(p, 'wins'); laneMatch(p, m); if (MODES[m.mode]?.quick) { bump(p, 'blitz'); if (m.won) bump(p, 'blitzwins'); } const S = m.season && season()?.id === m.season ? season() : null; if (S) bump(p, seasonStat(S, 'play'));
  const M = Object.hasOwn(MODES, m.mode) ? MODES[m.mode] : null, rank = M?.ranked ? rankMatch(p, M, m.won ? 1 : Math.max(2, m.place), m.kills) : null; if (rank) { bump(p, 'ranked'); coins = [...coins, ...rank.coins]; }
  if (m.br && m.place <= 10) { bump(p, 'top10'); if (S) bump(p, seasonStat(S, 'top')); } for (const e of coins) if (e[1] > 0) transact(p, `${id}:${e[0]}`, e[0], Math.round(e[1]), e[2]); const b = p.best[m.mode]; if (!b || m.place < b.place || (m.place === b.place && m.kills > b.kills)) p.best[m.mode] = { place: m.place, kills: m.kills };
  return { xp, before, after: p.xp, coins: coins.reduce((a, e) => a + Math.max(0, Math.round(e[1])), 0), lines: m.xp, coinLines: coins.filter(e => e[1] > 0), unlocked: unlocks(p), rank: rank && { from: rank.from, to: rank.to, lines: rank.lines } };
}

/**
 * Books a finished tournament once. c: {id, cup, night, place, points, teams}. The winner gets the prize of that day, once a day for each cup; winning again, or a prize
 * that is in the locker already, pays coins. Returns {place, points, teams, item: [slot, id] or null, coins}, or null when it was booked before
 */
export function bookCup(p, c) {
  const id = 'cup:' + c.id, key = 'cup.' + c.cup; if (!MODES[cupMode(c.cup)]?.cup || p.seen.includes(id)) return null; p.seen.push(id); bump(p, 'cups'); let item = null, coins = 0;
  if (c.place === 1) { bump(p, 'cupwins'); if ((p.done[key] || 0) < c.night) { p.done[key] = c.night; const x = prizeOf(c.cup, c.night); if (grant(p, ...x)) item = x; else coins = CUP_PAY.twice; } else coins = CUP_PAY.again; } else if (c.place <= 3) coins = CUP_PAY.medal; else if (c.place <= c.teams / 3) coins = CUP_PAY.good;
  if (coins) transact(p, id + ':prize', 'tournament', coins, `${MODES[cupMode(c.cup)].name}: #${c.place}`); return { place: c.place, points: c.points, teams: c.teams, item, coins };
}
/** has the prize of this day been won in this cup? */
export const cupWon = (p, cup, night) => (p.done['cup.' + cup] || 0) >= night;

/** version 4 took the hairstyles and the first emotes out, version 5 the characters that came with the game, version 6 its loading screens. what was bought is paid back once, what was earned is replaced by something new or by coins */
const GONE = { emote: { hype: 200, fistpump: 200, salute: 150, point: 150, bow: 250, stretch: 150, phone: 200, shuffle: 500, disco: 500, pump: 500, windmill: 500, chicken: 500, zombie: 400, twirl: 500, wavearms: 800, robot: 800, airguitar: 800, parade: 800, conga: 800 }, hair: { copper: 150, platinum: 150, bubblegum: 250, aqua: 250, violet: 350 },
  outfit: { skater: 400, striker: 400, blaze: 800, sentry: 800, volt: 1200, onyx: 1200, brine: 1200, clutch: 400, ninety: 400, offside: 800, fullsend: 800, scrim: 800, prefire: 1200, nodelay: 1200, finals: 1500, apex: 1500, slipstream: 1200, tailspin: 800, flick: 800, ghosted: 1200, noscope: 400, afterimage: 1500, mossback: 1200, blackfeather: 1500, reefborn: 1200, popcorn: 800, rolled: 800, bathtime: 800, racer: 800, chef: 800, gumshoe: 800, bamboo: 800, lasso: 800, viking: 1200, honey: 1200, pitstop: 1200, encore: 1200, proxy: 1200, fathom: 1200, origami: 1500, hexley: 1500, maximo: 1500 },
  loading: { builds: 200, rush: 200, launch: 300, storm: 300, snow: 300, night: 400, dance: 400 } };
const EARNED = { 300: 'hoops pixel robot astro cactus toast duck ironclad frost summit flurry jingle snapjack dasher glacia totality wobble petal bunny lagoon shark hollow jackson synth arcadia cinder golem zorp nebula nomad pharaoh', 500: 'standard podium topone extratime lastcircle sweep undefeated zerohour foxfire wyrmguard radiance barebones neonronin horizon lonewolf thunderclap overclock kingmaker hazardpay' };
const SWAP = { 'emote:hype': 'emote:boxer', 'emote:pump': 'emote:boogie', 'emote:robot': 'emote:barnyard', 'emote:airguitar': 'emote:streetspin', 'emote:champion': 'emote:hero', 'emote:shiver': 'emote:penguin', 'emote:snowball': 'emote:bear', 'emote:jinglestep': 'emote:icedance' };
const EXTRA = { hair: 'copper aqua violet', loading: 'builds launch night sixty sweat crown' };
function payBack(d) {
  const had = (slot, id) => Array.isArray(d.owned[slot]) && d.owned[slot].includes(id), bought = k => d.seen.includes('buy:' + k) || d.ledger.some(e => e.id === 'buy:' + k);
  for (const slot in GONE) for (const id in GONE[slot]) if (had(slot, id) && bought(slot + ':' + id)) transact(d, `refund:${slot}:${id}`, 'refund', GONE[slot][id], slot === 'hair' ? 'Hairstyle paid back' : slot === 'outfit' ? 'Old skin paid back' : slot === 'loading' ? 'Loading screen paid back' : 'Old emote paid back');
  for (const n in EARNED) for (const id of EARNED[n].split(' ')) if (had('outfit', id)) transact(d, `refund:outfit:${id}`, 'refund', +n, 'Coins for an old skin');
  for (const slot in EXTRA) for (const id of EXTRA[slot].split(' ')) if (had(slot, id) && !bought(slot + ':' + id)) transact(d, `refund:${slot}:${id}`, 'refund', 200, slot === 'hair' ? 'Coins for an old hairstyle' : 'Coins for an old loading screen');
  for (const k in SWAP) { const [slot, id] = k.split(':'); if (had(slot, id) && !bought(k)) grant(d, ...SWAP[k].split(':')); }
}
/** things from the custom folder are only known once their files are read (custom.js), so their names stay as they are until then */
const OWN = /^my-[\w-]{1,40}$/, kept = (slot, id) => typeof id === 'string' && OWN.test(id) && !COSMETICS[slot]?.[id];

/** up to version 6 everything of the page itself was free. since then it is sold, and everybody keeps what they had on, on their wheel or among their favourites */
function keepOld(d) { const give = (slot, id) => { if (Array.isArray(d.owned[slot]) && OWN.test(id) && !d.owned[slot].includes(id)) d.owned[slot].push(id); }; for (const slot in d.look) give(slot, d.look[slot]); for (const id of d.emotes) give('emote', id); for (const x of d.fav) if (typeof x === 'string') give(...x.split(':')); }

/** saved sets: only names, and only as many as there are places */
const sets = l => l.filter(p => p && typeof p === 'object' && p.look && typeof p.look === 'object').slice(0, PRESETS).map(p => { const id = v => typeof v === 'string' && /^[\w-]{1,44}$/.test(v); return { look: Object.fromEntries(Object.keys(freshProfile().look).filter(s => id(p.look[s])).map(s => [s, p.look[s]])), emotes: (Array.isArray(p.emotes) ? p.emotes : []).filter(id).slice(0, 8) }; });
/** brings any older or damaged profile into the current shape without losing progress */
export function migrate(s) {
  const d = freshProfile(); if (!s || typeof s !== 'object') return d; const old = !(s.v >= 2); for (const k in d) { if (s[k] === undefined || typeof s[k] !== typeof d[k] || Array.isArray(s[k]) !== Array.isArray(d[k])) continue; d[k] = d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) ? { ...d[k], ...s[k] } : s[k]; } d.v = VERSION; if (!/^[\w-]{6,40}$/.test(d.pid)) d.pid = ''; if (s.winter?.stars && !d.event.winterfest) d.event.winterfest = { stars: s.winter.stars | 0, claimed: s.winter.claimed | 0 };
  if (old) { const l = Math.floor((s.xp || 0) / 1000) + 1, f = (s.xp || 0) % 1000 / 1000; d.xp = Math.round(levelXp(l) + f * levelCost(l)); d.ledger = [{ id: 'open', t: Date.now(), type: 'opening', amount: d.coins | 0, balance: d.coins | 0, note: 'Balance from the previous version' }]; }
  if (!(s.v >= VERSION)) { d.seen = d.seen.filter(x => typeof x === 'string'); audit(d); payBack(d); delete d.look.hair; } if (!(s.v >= 7)) keepOld(d); for (const slot in d.owned) if (!COSMETICS[slot]) delete d.owned[slot];
  for (const slot in COSMETICS) { d.owned[slot] = [...new Set([...(freshProfile().owned[slot] || []), ...(d.owned[slot] || [])])].filter(id => typeof id === 'string' && (Object.hasOwn(COSMETICS[slot], id) || kept(slot, id))).slice(0, 1000); } for (const slot in d.look) if (!(slot in freshProfile().look)) delete d.look[slot]; else if (slot === 'banner') d.look.banner = readFlag(d.look.banner) ? d.look.banner : PLAIN_FLAG; else if (!owns(d, slot, d.look[slot]) && !kept(slot, d.look[slot])) d.look[slot] = freshProfile().look[slot]; if (!kept('outfit', d.look.outfit)) d.look.outfit = worn(d); d.emotes = d.emotes.filter(id => owns(d, 'emote', id) || kept('emote', id)).slice(0, 8); if (!d.emotes.length) d.emotes = freshProfile().emotes; d.presets = sets(d.presets); d.free = Math.max(0, Math.min(1e14, Math.floor(d.free) || 0)); d.coins = Math.max(0, d.coins | 0); d.xp = Math.max(0, d.xp | 0); { const r = d.rank, i = v => Math.max(0, Math.min(1e6, Math.floor(v) || 0)); d.rank = { p: i(r.p), top: Math.max(i(r.p), i(r.top)), n: i(r.n) }; } audit(d); return d;
}

/** the character somebody has on: one of their own, or the one everybody has */
const worn = p => { const id = skinFor(p.look.outfit); return owns(p, 'outfit', id) ? id : starter(); };
/** the custom files have been read: whatever is not in them any more is taken off */
export function trim(p) { const f = freshProfile(); for (const slot in f.look) if (slot === 'banner') p.look.banner = readFlag(p.look.banner) ? p.look.banner : PLAIN_FLAG; else if (!COSMETICS[slot][p.look[slot]] || slot !== 'outfit' && !owns(p, slot, p.look[slot])) p.look[slot] = f.look[slot]; p.look.outfit = worn(p); p.emotes = p.emotes.filter(id => COSMETICS.emote[id] && owns(p, 'emote', id)); if (!p.emotes.length) p.emotes = f.emotes; return p; }

/**
 * Joins what was played on two devices since they last agreed. base: what both started from (null = a new profile), mine: this device, theirs: the online copy.
 * What was earned on both sides is added up, things are owned if either side has them, and a payment is only ever booked once.
 */
export function merge(base, mine, theirs) {
  const b = migrate(base), m = migrate(mine), t = tidy(theirs), more = (x, y, z) => (z || 0) + Math.max(0, (x || 0) - (y || 0)), eq = (x, y) => JSON.stringify(x) === JSON.stringify(y), S = season();
  t.xp = more(m.xp, b.xp, t.xp); for (const k in m.stats) t.stats[k] = more(m.stats[k], b.stats[k], t.stats[k]); t.passClaimed = Math.max(t.passClaimed, m.passClaimed);
  for (const k in m.questBase) { const q = QUESTS.find(x => x.id === k), B = b.questBase[k] || 0; if (m.questBase[k] === B) continue; t.questBase[k] = (t.questBase[k] || 0) === B || !q ? m.questBase[k] : Math.max(t.questBase[k], m.questBase[k] + t.questBase[k] - (b.stats[q.stat] || 0)); }
  for (const id in m.event) { const M = m.event[id], B = b.event[id] || {}, T = t.event[id] ??= { stars: 0, claimed: 0 }, twice = S?.id === id ? S.quests.reduce((n, q) => n + (m.done[q.id] && t.done[q.id] && !b.done[q.id] ? q.stars : 0), 0) : 0; T.stars = Math.max(T.stars, more(M.stars, B.stars, T.stars) - twice); T.claimed = Math.max(T.claimed || 0, M.claimed || 0); }
  for (const k in m.done) t.done[k] = Math.max(t.done[k] || 0, m.done[k]); for (const k in m.best) { const x = m.best[k], y = t.best[k]; if (!y || x.place < y.place || (x.place === y.place && x.kills > y.kills)) t.best[k] = x; }
  const mineOnly = new Set(); for (const slot in m.owned) for (const id of m.owned[slot]) if (!owns(t, slot, id)) { (t.owned[slot] ??= []).push(id); mineOnly.add(`buy:${slot}:${id}`); } t.found = [...new Set([...t.found, ...m.found])]; for (const k of ['name', 'look', 'emotes', 'fav', 'presets']) if (!eq(m[k], b[k])) t[k] = m[k];
  t.pid ||= m.pid; t.free = Math.max(t.free, m.free); t.rank = { p: Math.max(0, t.rank.p + m.rank.p - b.rank.p), top: Math.max(t.rank.top, m.rank.top), n: more(m.rank.n, b.rank.n, t.rank.n) }; t.rank.top = Math.max(t.rank.top, t.rank.p);
  // coins: income first, then what was bought. something that is no longer affordable, because the coins were spent on the other device, goes back to the shop
  const old = new Set([...b.seen, ...b.ledger.map(e => e.id)]), had = new Set([...t.seen, ...t.ledger.map(e => e.id)]), L = m.ledger.filter(e => e.type !== 'opening' && !old.has(e.id)), rest = m.coins - b.coins - L.reduce((n, e) => n + e.amount, 0), book = (e, at) => { if (!transact(t, e.id, e.type, e.amount, e.note)) return false; if (at) t.ledger.at(-1).t = at; return true; };
  if (rest) book({ id: 'merge:' + Date.now().toString(36), type: 'merge', amount: rest, note: 'From another device' }); for (const e of L.filter(e => !had.has(e.id)).sort((x, y) => (x.amount < 0) - (y.amount < 0))) if (!book(e, e.t) && mineOnly.has(e.id)) { const [, slot, id] = e.id.split(':'); t.owned[slot] = t.owned[slot].filter(x => x !== id); }
  for (const id of m.seen) if (!had.has(id) && !old.has(id) && !t.seen.includes(id)) t.seen.push(id); if (t.seen.length > 600) t.seen.splice(0, t.seen.length - 600); const r = migrate(t); unlocks(r); return r;
}
/** a profile that came from outside (a save code, the online copy): nothing but numbers where numbers belong, and names of things that exist */
export function tidy(s) {
  const p = migrate(s && { ...s, ledger: Array.isArray(s.ledger) ? s.ledger.filter(e => e && typeof e === 'object' && Number.isInteger(e.amount)) : [] }), num = v => Number.isFinite(v) ? Math.max(0, Math.min(4e12, v)) : 0, nums = o => Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[\w:.-]{1,40}$/.test(k) && k !== '__proto__' && Number.isFinite(v)).slice(0, 400).map(([k, v]) => [k, num(v)])), txt = (v, n) => String(v ?? '').slice(0, n), W = Object.fromEntries;
  for (const k of ['stats', 'questBase', 'done']) p[k] = nums(p[k]); p.best = W(Object.entries(p.best).filter(([k, v]) => Object.hasOwn(MODES, k) && v && typeof v === 'object').map(([k, v]) => [k, { place: Math.max(1, num(v.place) | 0), kills: num(v.kills) | 0 }])); p.event = W(Object.entries(p.event).filter(([k, v]) => /^[\w-]{1,40}$/.test(k) && k !== '__proto__' && v && typeof v === 'object').slice(0, 60).map(([k, v]) => [k, { stars: num(v.stars) | 0, claimed: num(v.claimed) | 0 }]));
  p.passClaimed = Math.min(100, Math.floor(num(p.passClaimed))); /* the pass can be longer than usual (stock.js), and its length is only known once the files are read */ p.name = txt(p.name, 16).replace(/[^\p{L}\p{N} _.\-]/gu, '').trim() || 'You'; p.fav = p.fav.filter(x => typeof x === 'string' && COSMETICS[x.split(':')[0]]?.[x.split(':')[1]]).slice(0, 200); p.found = p.found.filter(x => typeof x === 'string' && x.length < 40).slice(0, 200); p.seen = p.seen.filter(x => typeof x === 'string' && x.length < 200).slice(-600);
  p.ledger = p.ledger.map(e => ({ id: txt(e.id, 200), t: num(e.t), type: txt(e.type, 20), amount: e.amount, balance: 0, note: txt(e.note, 60) })); audit(p); return p;
}
/** a short text with the whole profile in it, to carry it to another browser. the history of coins and matches stays behind */
export const pack = p => { const { ledger, seen, pid, ...o } = migrate(p); return JSON.stringify(o); };
export function unpack(text) { const o = JSON.parse(text); if (!o || typeof o !== 'object' || !(o.v >= 2) || !Number.isFinite(o.xp) || !Number.isFinite(o.coins)) throw new Error('not a profile'); const p = tidy({ ...o, ledger: [], seen: [] }); unlocks(p); return p; }
