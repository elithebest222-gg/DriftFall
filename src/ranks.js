// Ranked battle royale: the ladder and what a match does to it. Plain numbers, so the browser and the server use the same file.
// A rank is a number of points. Every step of the ladder is 100 points wide: Bronze I to Champion III are 21 steps, above them is Mythic, which has no end.
import { clamp } from './util.js';

export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Elite', 'Champion', 'Mythic'], ROMAN = ['I', 'II', 'III'];
export const STEP = 100, LAST = (TIERS.length - 1) * 3, TOP = LAST * STEP;
/** points: for places in the better half (win: all of `win`), for each elimination, and what a match costs in each tier */
export const PAY = { win: 50, place: 40, elim: 6, most: 10, fee: [0, 6, 12, 18, 25, 32, 40, 45] };
/** coins for reaching a tier for the first time */
export const TIER_COINS = [0, 100, 200, 300, 400, 500, 700, 1000];

/** points to rank. k: step on the ladder from 0, tier: 0 to 7, div: 1 to 3 (0 for Mythic), into: points inside this step */
export function rankAt(points) { const p = Math.max(0, Math.floor(points) || 0), k = Math.min(LAST, Math.floor(p / STEP)), tier = Math.floor(k / 3), top = k === LAST; return { k, tier, div: top ? 0 : k % 3 + 1, name: top ? TIERS[tier] : `${TIERS[tier]} ${ROMAN[k % 3]}`, into: top ? p - TOP : p % STEP, top }; }
/** how good the AI players are, 0 (easy) to 3 (expert): they grow with the rank */
/** how good the bots of a ranked match are, see skillOf in ai.js: from easy up to a little above hard */
export const rankSkill = points => rankAt(points).k / LAST * 2.4;
export const teamsIn = m => Math.ceil(m.players / m.team);
/** what a match is worth: [[label, points]]. m: entry of MODES */
export function rankLines(points, m, place, kills) {
  const n = teamsIn(m), at = clamp(Math.round(place) || n, 1, n), good = clamp(((n - at) / Math.max(1, n - 1) - .5) * 2), r = rankAt(points), e = clamp(Math.floor(kills) || 0, 0, PAY.most), fee = PAY.fee[r.tier];
  return [[at === 1 ? 'Victory' : `Finished #${at}`, at === 1 ? PAY.win : Math.round(PAY.place * good ** 1.3)], [`${e} elimination${e === 1 ? '' : 's'}`, e * PAY.elim], ...(fee ? [[`${TIERS[r.tier]} entry`, -fee]] : [])];
}
export const rankSum = L => L.reduce((a, l) => a + l[1], 0);
/** books a ranked match in a profile. nobody falls below the first step, and whoever reached Mythic stays there */
export function rankMatch(p, m, place, kills) {
  const R = p.rank, from = R.p, lines = rankLines(from, m, place, kills), to = Math.max(from >= TOP ? TOP : 0, from + rankSum(lines)), had = rankAt(R.top).tier; R.p = to; R.n++; R.top = Math.max(R.top, to); const coins = []; for (let t = had + 1; t <= rankAt(R.top).tier; t++) coins.push(['rank' + t, TIER_COINS[t], `Reached ${TIERS[t]}`]); return { from, to, lines, coins };
}
