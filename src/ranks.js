// Arena: three leagues with ten divisions, and what a match does to the points. Plain numbers, so the browser and the server use the same file.
// Eliminations and the last few places give points. From the second league on every match costs a bus fare, and it grows with the division.
import { clamp } from './util.js';

export const LEAGUES = ['Open League', 'Contender League', 'Champion League'], ROMAN = ['I', 'II', 'III', 'IV'];
/** where each division begins: [league, points] */
export const DIVISIONS = [[0, 0], [0, 500], [0, 1000], [0, 1500], [1, 2000], [1, 3000], [1, 5000], [2, 7500], [2, 10000], [2, 14000]];
export const LAST = DIVISIONS.length - 1, TOP = DIVISIONS[LAST][1];
/** points. elim: for each elimination of your own, by the size of the teams. near: the share of the teams that is left, and what it is worth to be one of them. fare: for each division */
export const PAY = { elim: [0, 20, 10, 7, 5], near: [[.25, 60], [.15, 30], [.05, 30]], win: 60, fare: [0, 0, 0, 0, 20, 30, 40, 50, 60, 70] };
/** coins for reaching a division for the first time */
export const DIVISION_COINS = [0, 100, 150, 200, 300, 350, 400, 500, 600, 700];

/** points to division. k: 0 to 9, league: 0 to 2, div: 1 to 4, into: points inside this division, size: how many it has (the last one has no end) */
export function rankAt(points) { const p = Math.max(0, Math.floor(points) || 0); let k = LAST; while (DIVISIONS[k][1] > p) k--; const [league, from] = DIVISIONS[k], div = k - DIVISIONS.findIndex(d => d[0] === league) + 1, top = k === LAST; return { k, league, div, name: `${LEAGUES[league]} ${ROMAN[div - 1]}`, points: p, from, into: p - from, size: top ? Infinity : DIVISIONS[k + 1][1] - from, part: top ? 1 : (p - from) / (DIVISIONS[k + 1][1] - from), top }; }
/** how good the bots of an Arena match are, see skillOf in ai.js: from easy up to a little above hard */
export const rankSkill = points => rankAt(points).k / LAST * 2.4;
export const teamsIn = m => Math.ceil(m.players / m.team);
/** the places that are worth something, the farthest first: [[place, points]] */
export const goals = m => [...PAY.near.map(([k, v]) => [Math.max(2, Math.round(teamsIn(m) * k)), v]), [1, PAY.win]];
/** what a match is worth: [[label, points, kind]]. m: entry of MODES, left: how many teams were still in when this one went out, or are right now */
export function rankLines(points, m, left, kills) {
  const n = teamsIn(m), at = clamp(Math.round(left) || n, 1, n), e = clamp(Math.floor(kills) || 0, 0, m.players - 1), fare = PAY.fare[rankAt(points).k];
  return [...(fare ? [['Bus fare', -fare, 'fare']] : []), ...(e ? [[`${e} elimination${e === 1 ? '' : 's'}`, e * PAY.elim[m.team], 'elim']] : []), ...goals(m).filter(g => at <= g[0]).map(([k, v]) => [k === 1 ? 'Victory' : `Top ${k}`, v, k === 1 ? 'win' : 'top'])];
}
export const rankSum = L => L.reduce((a, l) => a + l[1], 0);
/** books an Arena match in a profile. points can go down inside a league, but nobody falls out of it */
export function rankMatch(p, m, place, kills) {
  const R = p.rank, from = R.p, lines = rankLines(from, m, place, kills), floor = DIVISIONS.find(d => d[0] === rankAt(from).league)[1], to = Math.max(floor, from + rankSum(lines)), had = rankAt(R.top).k; R.p = to; R.n++; R.top = Math.max(R.top, to); const coins = []; for (let t = had + 1; t <= rankAt(R.top).k; t++) coins.push(['rank' + t, DIVISION_COINS[t], `Reached ${rankAt(DIVISIONS[t][1]).name}`]); return { from, to, lines, coins };
}
