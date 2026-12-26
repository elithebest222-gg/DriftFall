// Profile rules shared by the browser and the server: experience, levels, coins with an audited ledger, challenges and unlocks.
// Every function works on a plain profile object, so the same code runs against local storage and against the server's database.
import { COINS, COSMETICS, MILESTONES, MODES, PASS, QUESTS, priceOf } from './config.js';
import { rankMatch } from './ranks.js';
import { season, seasonStat, sourceOf } from './seasons.js';
import { nightsUntil, onSale } from './shop.js';

export const VERSION = 3;
export const freshProfile = () => ({
  v: VERSION, name: 'You', coins: 600, xp: 0, passClaimed: 0, owned: { outfit: ['ranger', 'nova', 'scout'], hair: ['default', 'midnight'], back: ['none', 'pack'], pickaxe: ['default'], glider: ['canopy'], emote: ['wave', 'groove', 'clap', 'shrug', 'foldarms'] },
  look: { outfit: 'ranger', hair: 'default', back: 'pack', pickaxe: 'default', glider: 'canopy' }, emotes: ['wave', 'groove', 'clap', 'shrug', 'foldarms'], fav: [], stats: {}, questBase: {}, done: {}, best: {}, found: [], event: {}, rank: { p: 0, top: 0, n: 0 }, ledger: [{ id: 'open', t: 0, type: 'opening', amount: 600, balance: 600, note: 'Welcome gift' }], seen: [],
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
export const owns = (p, slot, id) => !!p.owned[slot]?.includes(id);
export function grant(p, slot, id) { if (!COSMETICS[slot]?.[id] || owns(p, slot, id)) return false; (p.owned[slot] ??= []).push(id); if (slot === 'emote' && !p.emotes.includes(id) && p.emotes.length < 8) p.emotes.push(id); return true; }
export function buy(p, slot, id) { const c = COSMETICS[slot]?.[id], cost = c && priceOf(slot, id); if (!c || cost === null || !cost || owns(p, slot, id) || !onSale(slot, id)) return false; if (!transact(p, `buy:${slot}:${id}`, 'purchase', -cost, c.name)) return false; return grant(p, slot, id); }
/** things that unlock by themselves: returns the newly unlocked [slot, id] pairs */
export function unlocks(p) { const out = [], l = levelInfo(p.xp).level; for (const slot in COSMETICS) for (const id in COSMETICS[slot]) { const h = COSMETICS[slot][id].how; if (!h || owns(p, slot, id)) continue; if ((h[0] === 'free') || (h[0] === 'level' && l >= h[1]) || (h[0] === 'stat' && (p.stats[h[1]] || 0) >= h[2])) if (grant(p, slot, id)) out.push([slot, id]); } return out; }
const seasonText = (slot, id) => { const s = sourceOf(slot, id); return s ? `${s.name} season: ${s.at} stars` : 'Season reward'; };
const shopText = (slot, id) => { const n = nightsUntil(slot, id); return `Item shop ${n === null ? '' : n === 0 ? 'tonight' : n === 1 ? 'tomorrow night' : `in ${n} nights`}, ${priceOf(slot, id)} coins`; };
export function howText(slot, id) { const c = COSMETICS[slot][id], h = c.how; if (h) return h[0] === 'shop' ? shopText(slot, id) : h[0] === 'pass' ? `Battle pass level ${PASS.findIndex(r => r.item?.[0] === slot && r.item[1] === id) + 1}` : h[0] === 'level' ? `Reach level ${h[1]}` : h[0] === 'stat' ? h[3] : h[0] === 'season' ? seasonText(slot, id) : 'Unlocked'; const k = PASS.findIndex(r => r.item?.[0] === slot && r.item[1] === id); return k >= 0 ? `Battle pass level ${k + 1}, or: ${shopText(slot, id)}` : shopText(slot, id); }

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
export const matchCoins = (m, kills, won, place) => m.practice || m.creative ? [] : [['eliminations', Math.min(COINS.max, kills * (m.goal ? COINS.round : COINS.elim)), `${kills} eliminations`], ['victory', won ? m.goal ? COINS.duel : COINS.win : 0, 'Victory'], ['placement', m.br && !won ? COINS.place[Math.min(4, Math.floor((place - 1) / 2))] || 0 : 0, `Finished #${place}`]];
/**
 * Books a finished match once. m: {id, mode, br, place, won, kills, teams, xp: [[kind, count, amount]], stats, season: its id}
 * Returns what the reward screen shows, or null when this match was booked before.
 */
export function bookMatch(p, m, coins) {
  const id = 'match:' + m.id; if (p.seen.includes(id)) return null; p.seen.push(id); const before = p.xp, xp = Math.round(m.xp.reduce((a, e) => a + e[2], 0)); addXp(p, xp); bump(p, 'matches'); if (m.won) bump(p, 'wins'); const S = m.season && season()?.id === m.season ? season() : null; if (S) bump(p, seasonStat(S, 'play'));
  const M = Object.hasOwn(MODES, m.mode) ? MODES[m.mode] : null, rank = M?.ranked ? rankMatch(p, M, m.won ? 1 : Math.max(2, m.place), m.kills) : null; if (rank) { bump(p, 'ranked'); coins = [...coins, ...rank.coins]; }
  if (m.br && m.place <= 10) { bump(p, 'top10'); if (S) bump(p, seasonStat(S, 'top')); } for (const e of coins) if (e[1] > 0) transact(p, `${id}:${e[0]}`, e[0], Math.round(e[1]), e[2]); const b = p.best[m.mode]; if (!b || m.place < b.place || (m.place === b.place && m.kills > b.kills)) p.best[m.mode] = { place: m.place, kills: m.kills };
  return { xp, before, after: p.xp, coins: coins.reduce((a, e) => a + Math.max(0, Math.round(e[1])), 0), lines: m.xp, coinLines: coins.filter(e => e[1] > 0), unlocked: unlocks(p), rank: rank && { from: rank.from, to: rank.to, lines: rank.lines } };
}

/** brings any older or damaged profile into the current shape without losing progress */
export function migrate(s) {
  const d = freshProfile(); if (!s || typeof s !== 'object') return d; const old = !(s.v >= 2); for (const k in d) { if (s[k] === undefined || typeof s[k] !== typeof d[k] || Array.isArray(s[k]) !== Array.isArray(d[k])) continue; d[k] = d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) ? { ...d[k], ...s[k] } : s[k]; } d.v = VERSION; if (s.winter?.stars && !d.event.winterfest) d.event.winterfest = { stars: s.winter.stars | 0, claimed: s.winter.claimed | 0 };
  if (old) { const l = Math.floor((s.xp || 0) / 1000) + 1, f = (s.xp || 0) % 1000 / 1000; d.xp = Math.round(levelXp(l) + f * levelCost(l)); d.ledger = [{ id: 'open', t: Date.now(), type: 'opening', amount: d.coins | 0, balance: d.coins | 0, note: 'Balance from the previous version' }]; }
  for (const slot in COSMETICS) { d.owned[slot] = [...new Set([...(freshProfile().owned[slot] || []), ...(d.owned[slot] || [])])].filter(id => COSMETICS[slot][id]); } for (const slot in d.look) if (!COSMETICS[slot]?.[d.look[slot]] || !owns(d, slot, d.look[slot])) d.look[slot] = freshProfile().look[slot]; d.emotes = d.emotes.filter(id => owns(d, 'emote', id)).slice(0, 8); if (!d.emotes.length) d.emotes = ['wave', 'groove']; d.coins = Math.max(0, d.coins | 0); d.xp = Math.max(0, d.xp | 0); { const r = d.rank, i = v => Math.max(0, Math.min(1e6, Math.floor(v) || 0)); d.rank = { p: i(r.p), top: Math.max(i(r.p), i(r.top)), n: i(r.n) }; } audit(d); return d;
}
