// Arena points during a match: the badge of the division under the map, and a line for everything that gives or costs points.
// Only a display: what counts is booked at the end, by the server or by the book on this computer (rankMatch in ranks.js).
import { badge } from './badges.js';
import { gained } from './cupview.js';
import { h, put } from './dom.js';
import { PAY, goals, rankAt, rankLines, rankSum } from './ranks.js';
import { save } from './save.js';

const n0 = n => Math.round(n).toLocaleString('en-US');
export function arenaHud(ui, g) {
  const from = save.rank.p, r = rankAt(from), e = h('div', 'cuph ar', `<i>${badge(r.k)}</i><b>${n0(from)}</b><small>${r.name}</small>`); ui.tr.append(e, ui.cupBox = h('div', 'cupr')); ui.arena = { e, from, k: r.k, fare: PAY.fare[r.k], paid: false, kills: 0, goals: goals(g.mode), sum: 0 };
}
/** a few times a second: has something happened that is worth points? */
export function arenaTick(ui, g) {
  const A = ui.arena, p = g.player; if (!A || A.end) return; if (p.result || g.phase === 'over') { A.end = true; const on = g.teamsLeft(); if (on.size !== 1 || !on.has(p.team)) return; } const say = (text, n, cls = '', long = true) => gained(ui, badge(A.k), text, n, cls, long);
  if (!A.paid) { if (g.bus && p.mode === 'bus') return; A.paid = true; A.total = g.teamsLeft().size; if (A.fare) say('Bus fare', -A.fare, 'fare'); }
  if (!p.alive && !g.teamsLeft().has(p.team)) return; if (p.kills > A.kills) { say('Elimination', (p.kills - A.kills) * PAY.elim[g.mode.team], '', false); A.kills = p.kills; }
  const left = g.teamsLeft().size; while (A.goals.length && left <= A.goals[0][0] && A.total > A.goals[0][0]) { const [at, n] = A.goals.shift(); say(at === 1 ? 'Victory' : `Top ${at}`, n, at === 1 ? 'win' : ''); }
  const now = Math.max(0, A.from + rankSum(rankLines(A.from, g.mode, left, p.kills))); if (now === A.now) return; A.now = now; const r = rankAt(now); put(A.e.children[1], n0(now)); put(A.e.lastChild, r.name); if (r.k !== A.k) { A.k = r.k; A.e.firstChild.innerHTML = badge(r.k); }
}
