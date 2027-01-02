// Tournaments. A cup is three matches with the same players: every elimination and every good place is worth points, the points of all matches are added up,
// and whoever leads the table at the end wins the prize of the day. All cups are open every day; like the item shop their prizes change at 8 pm.
// Plain numbers and one small class that a match (game.js) carries along, so the browser, a hosting browser and the server use the same file.
import { BOT_LEVEL, COSMETICS, MODES, priceOf } from './config.js';
import { SHOP, nightOf } from './shop.js';

/** what the cups are called in a profile, in the order of the page: first the ones for one player, then the teams */
export const CUPS = Object.values(MODES).filter(m => m.cup).map(m => m.event), cupMode = k => 'c_' + k, cupOf = mode => MODES[mode]?.event || null;
/** coins: for winning again after tonight's prize is won, for a prize that is already in the locker, for second and third, for the best third of the table */
export const CUP_PAY = { again: 150, twice: 500, medal: 100, good: 50 };
/** how good the AI players are, the same for everybody */
export const CUP_LEVEL = BOT_LEVEL;

// ---------------------------------------------------------------- the prize of the day
/** what is handed out: the things of the page itself (skins, pickaxes, gliders), and while there are only a few of them also the better pickaxes, back blings and gliders of the item shop. every cup gives away another one for free, and tomorrow they all move on. things that belong to one cup take turns there */
let POOL = [], MINE = {}, from = null; const DAYS = new Map(), turn = (k, n) => (k % n + n) % n; function decks() {
  if (from === SHOP) return; from = SHOP; DAYS.clear(); const all = Object.keys(COSMETICS).flatMap(s => Object.keys(COSMETICS[s]).map(id => [s, id, COSMETICS[s][id]])), own = all.filter(x => x[2].cup === true), game = all.filter(([s, id, d]) => d.cup === undefined && !d.custom && ['pickaxe', 'back', 'glider'].includes(s) && d.rarity > 1 && priceOf(s, id) > 0);
  POOL = own.length >= 2 * CUPS.length ? own : [...game, ...own]; if (POOL.length < CUPS.length) POOL = [...POOL, ...all.filter(x => ['pickaxe', 'back', 'glider'].includes(x[0]) && x[2].rarity > 1 && !x[2].custom && !POOL.includes(x))]; POOL = POOL.map(x => [x[0], x[1]]); { let r = 40503; for (let i = POOL.length - 1; i > 0; i--) { r = Math.imul(r ^ (r >>> 15), 2246822519) + 1013 >>> 0; const j = r % (i + 1); [POOL[i], POOL[j]] = [POOL[j], POOL[i]]; } } MINE = {}; for (const [s, id, d] of all) if (Array.isArray(d.cup)) for (const k of d.cup) (MINE[k] ??= []).push([s, id]);
}
/** all prizes of one day. no thing is in two cups on the same day: if it belongs to several, they have it by turns */
function dayOf(night) {
  decks(); let T = DAYS.get(night); if (T) return T; T = {}; const used = new Set(), W = CUPS.filter(c => MINE[c]); for (let i = 0; i < W.length; i++) { const c = W[turn(i + night, W.length)], L = MINE[c], x = L.map((_, j) => L[turn(night + j, L.length)]).find(x => !used.has(x.join(':'))); if (x) { T[c] = x; used.add(x.join(':')); } } CUPS.forEach((c, i) => { T[c] ??= POOL[turn(night * CUPS.length + i, POOL.length)]; }); if (DAYS.size > 400) DAYS.clear(); DAYS.set(night, T); return T;
}
export const prizeOf = (cup, night = nightOf()) => dayOf(night)[cup];
/** the cup that gives this away tonight, or null */
export const cupWith = (slot, id, night = nightOf()) => CUPS.find(c => { const x = prizeOf(c, night); return x[0] === slot && x[1] === id; }) || null;
/** when it is a prize the next time: [cup, nights from now], or null */
export function cupNext(slot, id, night = nightOf()) { decks(); const n = Math.max(1, Math.ceil(POOL.length / CUPS.length) + 1, ...Object.values(MINE).map(L => L.length * CUPS.length)); if (!COSMETICS[slot]?.[id] || !POOL.some(x => x[1] === id && x[0] === slot) && !Object.values(MINE).some(L => L.some(x => x[1] === id && x[0] === slot))) return null; for (let i = 0; i <= n; i++) { const c = cupWith(slot, id, night + i); if (c) return [c, i]; } return null; }

// ---------------------------------------------------------------- the table
/** what a place is worth on its own: a victory has passed every step on the way */
export const worth = (m, place) => m.steps.reduce((a, [n, p]) => a + (place <= n ? p : 0), 0);
/** one row of a table is [team, names, matches, how many of them are real people], a match is [place, eliminations, points for the place] */
export const sumOf = ([t, names, R, real = 0], m) => { const e = R.reduce((a, r) => a + r[1], 0), p = R.reduce((a, r) => a + r[2], 0), n = R.length; return { t, names, real, n, e, p, kp: e * m.point, pts: e * m.point + p, wins: R.filter(r => r[0] === 1).length, place: n ? R.reduce((a, r) => a + r[0], 0) / n : 0 }; };
/** more points first; then victories, eliminations and the better average place decide */
const better = (a, b) => b.pts - a.pts || b.wins - a.wins || b.e - a.e || a.place - b.place || a.t - b.t;
/** the whole table, best first, with everything the screens show */
export const standings = (teams, m) => teams.map(r => sumOf(r, m)).sort(better).map((r, i) => ({ ...r, rank: i + 1 }));
const int = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v) || 0));
/** a table that comes from somewhere else (another player's browser, storage): only numbers where numbers belong */
export function cleanCup(o) {
  if (!o || typeof o !== 'object' || !MODES[o.mode]?.cup || !Array.isArray(o.teams)) return null; const m = MODES[o.mode], teams = o.teams.slice(0, 100).filter(Array.isArray).map(([t, names, R, real]) => [int(t, 0, 99), String(names ?? '').slice(0, 90), (Array.isArray(R) ? R : []).slice(0, m.cup).filter(Array.isArray).map(r => [int(r[0], 1, 100), int(r[1], 0, 99), worth(m, int(r[0], 1, 100))]), int(real, 0, 4)]); if (!teams.length) return null;
  return { id: String(o.id || '').slice(0, 60), mode: o.mode, round: int(o.round, 1, m.cup), of: m.cup, night: int(o.night, 0, 1e6), mine: int(o.mine, 0, 99), teams };
}
/** the cup that waits on this device for its next match, together with the AI players in it */
export function cleanSeries(o, who = '') { const c = cleanCup(o); if (!c || c.round >= c.of || (o.who || '') !== who || !Array.isArray(o.cast)) return null; return { ...c, who, cast: o.cast.slice(0, 100).filter(b => Array.isArray(b) && b[2] && typeof b[2] === 'object').map(b => [String(b[0]).slice(0, 24), int(b[1], 0, 99), Object.fromEntries(Object.entries(b[2]).filter(([s, id]) => typeof id === 'string' && COSMETICS[s] && Object.hasOwn(COSMETICS[s], id)))]) }; }

// ---------------------------------------------------------------- one match of a cup
export class Cup {
  /** o: the series so far, {id, night, round (matches played), teams} */
  constructor(g, o = null) { this.g = g; this.id = o?.id || g.id; this.night = o?.night ?? nightOf(); this.round = (o?.round || 0) + 1; this.of = g.mode.cup; this.before = new Map((o?.teams || []).map(r => [r[0], r[2]])); this.T = new Map(); this.steps = g.mode.steps.map(s => ({ n: s[0], pts: s[1], done: false })); this.closed = false; }
  /** everybody is there: one entry per team. e: eliminations, p: points for the place so far, at: the place, once it is known */
  begin() { for (const a of this.g.actors) { let T = this.T.get(a.team); if (!T) this.T.set(a.team, T = { t: a.team, names: [], real: 0, R: this.before.get(a.team) || [], e: 0, p: 0, at: 0 }); T.names.push(a.name); if (a.human) T.real++; } for (const a of this.g.actors) if (a.human) a.cupAt = this.at(a.team); }
  /** the table as it stands: finished matches, and what has happened in this one */
  rows() { const left = this.done ? 0 : this.g.teamsLeft().size; return [...this.T.values()].map(T => [T.t, T.names.join(', '), !this.done && (T.e || T.p || T.at) ? [...T.R, [T.at || left, T.e, T.p]] : T.R, T.real]); }
  /** points and place in the cup right now */
  now(team) { const r = standings(this.rows(), this.g.mode).find(r => r.t === team); return [r?.pts || 0, r?.rank || 1]; }
  at(team) { return this.now(team)[1]; }
  /** tells everybody whose points or place changed. what: 'elim', 'top' or 'win' with the points it was worth */
  news(teams, what, n, k = 0) {
    if (this.closed) return; const S = standings(this.rows(), this.g.mode), by = new Map(S.map(r => [r.t, r])); for (const a of this.g.actors) { if (!a.human || a.gone) continue; const r = by.get(a.team), mine = teams.has(a.team); if (mine) this.g.to(a).pts(r.pts, r.rank, what, n, k); else if (a.cupAt !== r.rank) this.g.to(a).pts(r.pts, r.rank); a.cupAt = r.rank; }
  }
  elim(by) { const T = this.T.get(by.team); if (!T || this.done) return; T.e++; this.news(new Set([by.team]), 'elim', this.g.mode.point); }
  /** so many teams are left: whoever is one of them has reached the next step */
  reach(left) { for (const s of this.steps) if (!s.done && s.n > 1 && left.size <= s.n) { s.done = true; for (const t of left) this.T.get(t).p += s.pts; this.news(left, 'top', s.pts, s.n); } }
  out(team, place) { const T = this.T.get(team); if (T && !T.at) T.at = place; }
  win(team) { const T = this.T.get(team), s = this.steps.find(s => s.n === 1); if (!T || T.at) return; T.at = 1; T.p += s.pts; this.news(new Set([team]), 'win', s.pts); }
  /**
   * The match is over for the last human in it. The AI teams that are still standing play the rest out as a quick draw: whoever is stronger right now has the better chances.
   * team: gave up while still standing, which counts as the place at that moment
   */
  close(team = -1) {
    if (this.done) return this.table(); const g = this.g, open = () => [...this.T.values()].filter(T => !T.at), n = T => g.actors.filter(a => a.team === T.t && (a.alive || a.backAt)).length || 1, force = T => { let s = .3; for (const a of g.actors) if (a.team === T.t && a.alive) s += .5 + (a.hp + a.sh) / 200 + a.kills * .1; return s * (.45 + Math.random()); };
    if (team >= 0 && this.T.get(team) && !this.T.get(team).at) { this.out(team, open().length); this.reach(new Set(open().map(T => T.t))); } this.closed = true; const L = open().map(T => [force(T), T]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    while (L.length > 1) { const T = L.shift(); T.at = L.length + 1; for (let k = n(T); k > 0; k--) if (Math.random() < .8) L[Math.floor(Math.random() ** .7 * L.length)].e++; this.reach(new Set(L.map(q => q.t))); } if (L.length) this.win(L[0].t); for (const T of this.T.values()) T.R = [...T.R, [T.at, T.e, T.p]]; this.done = true; return this.table();
  }
  table(mine = this.g.player?.team ?? 0) { return { id: this.id, mode: this.g.mode.id, round: this.round, of: this.of, night: this.night, mine, teams: this.rows() }; }
  /** what the next match needs: the table and the same AI players */
  series(who = '') { return { ...this.table(), who, cast: this.g.actors.filter(a => a.bot).map(a => [a.name, a.team, { ...a.look }]) }; }
  /** the final result of one player, to be booked (progress.js) */
  record(a) { const S = standings(this.table().teams, this.g.mode), r = S.find(r => r.t === a.team); return { id: `${this.id}:${a.uid}`, cup: this.g.mode.event, night: a.night ?? this.night, place: r.rank, points: r.pts, teams: S.length }; }
}
