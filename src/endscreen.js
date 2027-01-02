// The screen after a match: the place on top, the quests this match moved on the left, what it brought in the lower middle, what to do now on the right.
// No table with numbers. Behind it the match goes on, seen from whoever is being watched.
import { flag, flagOf } from './banners.js';
import { backToEdit } from './studioui.js';
import { COSMETICS, MILESTONES, QUESTS } from './config.js';
import { levelInfo } from './progress.js';
import { rankShow } from './rankshow.js';
import { rankAt, rankSum } from './ranks.js';
import { audio } from './audio.js';
import { season } from './seasons.js';
import { questProgress, save } from './save.js';
import { ICON, esc, h, questIcon } from './dom.js';
import { clamp } from './util.js';
import { report } from './reported.js';

const n0 = n => Math.round(n || 0).toLocaleString('en-US'), COMBAT = new Set(['elim', 'knock', 'heads', 'target', 'round']);
const all = () => [...(season()?.quests || []).filter(q => !save.done[q.id]), ...QUESTS, ...MILESTONES.filter(m => !save.done[m.id])];
/** how far every quest is right now. taken when a match begins, so that its end knows what has moved */
export const questMarks = () => Object.fromEntries(all().map(q => [q.id, questProgress(q)]));
/** what a match paid, in two parts that add up to the whole: fighting, and everything else */
export function split(book) { let fight = 0; for (const [k, , v] of book.lines) if (COMBAT.has(k)) fight += v; fight = Math.round(fight); return { total: book.xp, fight, rest: book.xp - fight }; }

/** the maker tries the rules of an own game */
const testing = ui => !!ui.g.studio && ui.g.role === 'local' && !!ui.app.island?.test;
export function resultScreen(ui, r) {
  const g = ui.g, m = g.mode, i = ui.app.input, b = r.book, me = g.player.team, t0 = performance.now(), watch = !r.won && m.br && g.aliveCount() > 1; i.clear(); i.enabled = false; i.unlock(); ui.hud.classList.add('ended');
  const points = m.ffa ? r.won ? `You win with ${r.score[me]}` : `${esc(r.table?.[0]?.[0] || '')} wins with ${r.table?.[0]?.[1] ?? 0}. You have ${r.score[me]}` : m.versus ? `${r.score[me]} : ${r.score[1 - me]} against ${esc(g.sideName(1 - me))}` : b?.rank ? `${rankAt(b.rank.to).name}, ${rankSum(b.rank.lines) > 0 ? '+' : ''}${rankSum(b.rank.lines)} points` : '', B = (x, t) => `<button data-x="${x}">${t}</button>`;
  const el = ui.res = h('div', `res end${r.won ? ' win' : ' lost'}`, `<h2${ui.ribbon ? ' class="said"' : ''}>${r.won ? 'Victory!' : m.br || m.ffa ? `You placed <b>#${r.place}</b>` : 'Defeat'}${points ? `<small>${points}</small>` : ''}</h2><p class="eyes"></p>
    <aside class="qp">${b ? '<h3>Quest progress:</h3><ul></ul>' : m.made && m.ffa && r.table ? `<h3>Result:</h3><ol class="ranks">${r.table.map(([n, v, t]) => `<li class="${t === me ? 'me' : ''}"><span>${esc(n)}</span><b>${v}</b></li>`).join('')}</ol>` : ''}</aside>
    <section class="gain">${b ? '<p><b data-n="coins">0</b><em>Coins</em> collected</p><p class="all"><b data-n="total">0</b><em>XP</em> Match total</p><p><b data-n="rest">0</b><em>XP</em> Survival</p><p><b data-n="fight">0</b><em>XP</em> Combat</p><p class="unl" hidden></p>' : m.made ? '<p class="dim">A game made by a player: no XP, coins or challenges here.</p>' : g.boosted ? '<p class="dim">Admin powers were on, so this match does not count.</p>' : ''}</section>
    <nav class="todo">${testing(ui) ? B('edit', 'Back to editing') : ''}${B('re', 'Ready up!')}${B('report', 'Report player')}${watch ? B('watch', 'Spectate') : ''}${B('shop', 'Item shop &amp; locker')}${B('out', 'Return to lobby')}</nav><footer>${`<button data-x="${watch ? 'watch' : 'out'}"><kbd>Esc</kbd>Back</button>`}</footer>`); ui.root.append(el);
  const say = el.querySelector('.eyes'), look = () => { if (ui.res !== el) return; const a = g.view, t = a && a !== g.player ? `Spectating: ${a.name}` : ''; if (say.dataset.who !== t) { say.dataset.who = t; say.innerHTML = t && `${flag(flagOf(a.look, a.name))}<span>${esc(t)}</span>`; } ui.wait(look, 300); }; look();
  const list = () => { const u = ui.res === el && el.querySelector('.qp ul'); if (!u) return; const was = ui.marks0 || {}, L = all().map((q, k) => ({ q, k, n: Math.min(questProgress(q), q.goal) })).map(x => ({ ...x, moved: x.n > (was[x.q.id] ?? 0) })).sort((x, y) => y.moved - x.moved || (x.n >= x.q.goal) - (y.n >= y.q.goal) || y.n / y.q.goal - x.n / x.q.goal || x.k - y.k); u.innerHTML = L.slice(0, 8).map(({ q, n, moved }) => `<li class="${moved ? 'moved' : ''}"><i>${questIcon(q)}</i><div><b>${esc(q.text)}</b><span>${n0(n)} / ${n0(q.goal)}</span><u style="--v:${clamp(n / q.goal)}"></u></div></li>`).join(''); };
  const key = e => { if (ui.res !== el) { removeEventListener('keydown', key, true); return; } if (e.code !== 'Escape' || e.repeat || ui.sheet || el.classList.contains('later') || performance.now() - t0 < 900) return; e.preventDefault(); e.stopPropagation(); act(watch ? 'watch' : 'out'); }; addEventListener('keydown', key, true);
  const act = x => {
    audio.ui(x === 're' ? 'ui_play' : 'ui_click'); if (x === 're') ui.app.again(m.id); else if (x === 'edit') backToEdit(ui.app); else if (x === 'out') ui.app.leave(); else if (x === 'shop') ui.app.leave().then(() => ui.app.lobby?.go('shop')); else if (x === 'report') reportSheet(ui, r);
    else { el.remove(); ui.res = null; ui.hud.classList.remove('ended'); ui.hud.classList.add('watching'); const back = h('button', 'btn watchout', 'Return to lobby'); back.onclick = () => ui.app.leave(); ui.hud.append(back); }
  };
  el.onclick = e => { const x = e.target.closest('[data-x]')?.dataset.x; if (x) act(x); };
  /* online the numbers of the quests come a moment after the result */
  const fill = () => { if (ui.res !== el) return; list(); ui.wait(list, 900); ui.wait(list, 2500); if (b) count(ui, el, b); }; if (!b?.rank) { fill(); return; }
  // Arena: first the scene with the badge, then this page
  el.classList.add('later'); const rib = ui.ribbon; if (rib) rib.hidden = true; /* it would cover the badge */ ui.scene = rankShow(el, b.rank, { by: r.won ? '' : r.by, play: (n, rate) => audio.play(n, { fixed: true, rate }), cover: v => { ui.app.covered = v; }, calm: matchMedia('(prefers-reduced-motion: reduce)').matches }); ui.scene.done.then(() => { ui.scene = null; if (rib) rib.hidden = false; el.classList.remove('later'); fill(); });
}
/** the numbers in the lower middle count up; a new level and what it unlocked are named below them */
function count(ui, el, b) {
  const N = { ...split(b), coins: b.coins }, E = [...el.querySelectorAll('[data-n]')], t0 = performance.now(), up = levelInfo(b.after).level > levelInfo(b.before).level, more = [up && `Level ${levelInfo(b.after).level} reached`, b.unlocked.length && `Unlocked: ${b.unlocked.map(([s, id]) => esc(COSMETICS[s][id].name)).join(', ')}`, ui.got && `Found in a chest: ${ui.got.coins ? `${ui.got.coins} coins` : COSMETICS[ui.got.s][ui.got.id].name}`, ui.prize && `DriftFall token: the item shop is free for ${ui.prize} days`].filter(Boolean);
  const f = t => { if (ui.res !== el) return; const u = clamp((t - t0) / 1200), e = 1 - (1 - u) ** 3; for (const q of E) q.textContent = n0(N[q.dataset.n] * e); if (u < 1) { requestAnimationFrame(f); return; } if (more.length) { const q = el.querySelector('.unl'); q.innerHTML = more.join('<br>'); q.hidden = false; } if (up) audio.play('sting_level', { fixed: true, vol: .8 }); else if (b.coins) audio.play('coins', { fixed: true, vol: .6 }); }; requestAnimationFrame(f);
}
/** report a player. there is nobody behind this page who reads reports, and it says so. what it does: see reported.js */
function reportSheet(ui, r) {
  const g = ui.g, C = ui.app.comms, seen = new Set(), L = [g.byId.get(r.byId), g.view, ...g.actors].filter(a => a && a !== g.player && !a.dummy && !seen.has(a.id) && seen.add(a.id)).filter((a, k) => k < 2 || a.human).slice(0, 12); let who = L[0], why = '';
  const el = h('div', 'sheet report'), WHY = ['Cheating', 'Bad name', 'Chat or voice', 'Teaming']; const draw = () => { el.innerHTML = `<h2>Report player</h2>${L.length ? `<h3>Who?</h3><div class="chips">${L.map((a, k) => `<button class="chip${a === who ? ' on' : ''}" data-k="${k}">${esc(a.name)}</button>`).join('')}</div>${who.human ? `<h3>Why?</h3><div class="chips">${WHY.map(w => `<button class="chip${w === why ? ' on' : ''}" data-w="${w}">${w}</button>`).join('')}</div><p class="dim">Nobody reads reports on this page yet. What this does: on your device ${esc(who.name)} is only called “Player” from now on, and you do not hear them or read their chat.</p>` : `<p class="dim">${esc(who.name)} is an AI player. There is nothing to report.</p>`}` : '<p class="dim">There was nobody else in this match.</p>'}<div class="row">${who?.human ? `<button class="btn go" data-x="send"${why ? '' : ' disabled'}>Report</button>` : ''}<button class="btn" data-x="no">Close</button></div>`; }; draw();
  el.onclick = e => { const q = e.target.closest('button')?.dataset; if (!q) return; if (q.k) { who = L[+q.k]; why = ''; audio.ui('ui_pick'); draw(); } else if (q.w) { why = q.w; audio.ui('ui_pick'); draw(); } else if (q.x === 'no') { audio.ui('ui_back'); ui.closeSheet(false); } else if (q.x === 'send') { const n = who.real || who.name, P = ui.app.net.party?.members.find(p => p.name === n && !p.me); report(n); who.name = 'Player'; if (P && !C.muted.has(P.uid)) C.mute(P.uid); audio.ui('ui_on'); ui.closeSheet(false); } };
  ui.open(el, e => { if (e.code === 'Escape') ui.closeSheet(false); });
}
