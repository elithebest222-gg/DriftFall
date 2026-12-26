// Everything a tournament shows: the page with the posters, the rules, the table of the players and the points badge during a match. The rules themselves are in cups.js.
import { COSMETICS, DIFFICULTY, MODES, RARITY } from './config.js';
import { CUPS, CUP_LEVEL, CUP_PAY, cupMode, cupOf, prizeOf, standings } from './cups.js';
import { cupWon } from './progress.js';
import { medal } from './badges.js';
import { nightOf, untilNew } from './shop.js';
import { openCup, owns, persist, save } from './save.js';
import { audio } from './audio.js';
import { img } from './thumbs.js';
import { ICON, coin, esc, h, put } from './dom.js';
import { clamp } from './util.js';

const nameOf = x => COSMETICS[x[0]][x[1]].name, num = n => (Math.round(n * 10) / 10).toString(), plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** the reasons for points in a cup: [text, points, metal of the badge] */
const reasons = m => [['Each elimination', m.point, 0], ...m.steps.map(([n, p]) => n === 1 ? ['Victory', p, 2] : [`Reach the top ${n}`, p, n > 3 && m.steps[0][0] === n && m.steps.length > 2 ? 0 : 1])];
const rowsOf = (m, cls = '') => `<ul class="ptl ${cls}">${reasons(m).map(([t, n, k]) => `<li>${medal(k)}<span>${t}</span><b>+${n}</b></li>`).join('')}</ul>`;

// ---------------------------------------------------------------- the page
/** one cup as a poster. later: tomorrow's, still locked */
function poster(L, k, night, later) {
  const m = MODES[cupMode(k)], x = prizeOf(k, night), won = !later && cupWon(save, k, night), key = k + (later ? '+' : ''), go = !later && openCup(cupMode(k));
  return `<button class="cupp ${k}${(L.cup || 'solo') === key ? ' on' : ''}${later ? ' far' : ''}" data-cup="${key}" aria-label="${m.name}${later ? ', opens tomorrow' : ''}"><i class="fac"></i>${img('body', x[1])}<em>${later ? `${ICON.lock}In 1 day` : won ? `${ICON.check}Won today` : go ? `Match ${go.round + 1} of ${go.of}` : 'Open now'}</em><span class="nm"><b>${MODES[k].name}</b><b>Cup</b></span><span class="pz"><small>${owns(...x) ? 'In your locker' : 'Win'}</small>${nameOf(x)}</span></button>`;
}
export function cupPage(L) {
  const N = L.app.net, sel = L.cup ||= cupOf(save.mode) || 'solo', k = sel.replace('+', ''), later = sel.endsWith('+'), night = nightOf(), m = MODES[cupMode(k)], x = prizeOf(k, night + (later ? 1 : 0)), P = N.party, many = N.ready && P?.members.length > 1, lead = !many || P.leader === N.uid, go = !later && !many && openCup(cupMode(k)), last = save.cup.last, Q = N.queue;
  const play = Q ? `<button class="btn go play wait" data-a="cancel"><b>${Q.left > 0 ? `Starting in ${Q.left}` : 'Finding players'}</b><small>${plural(Q.n, 'player')} so far. Click to cancel</small></button>` : later ? `<button class="btn go play" disabled>${ICON.lock}Opens tomorrow</button>` : !lead ? '<button class="btn go play" disabled>The leader starts</button>' : `<button class="btn go play" data-a="cupplay">${ICON.play}${go ? `Match ${go.round + 1} of ${go.of}` : 'Play'}</button>`;
  return `<section class="box pane full comp"><div class="hd"><h2 class="ttl">Compete <em>win free skins</em></h2><span class="tm">${ICON.clock}New cups in <b id="clock">${untilNew()}</b></span><span class="two">${last ? `<button class="btn slim" data-a="cuptable">${ICON.cup}Leaderboard</button>` : ''}<button class="btn slim" data-tab="play">${ICON.left}Back</button></span></div>
    <div class="cups">${CUPS.map(c => poster(L, c, night, false)).join('')}${CUPS.map(c => poster(L, c, night + 1, true)).join('')}</div>
    <div class="cupb"><div class="ci"><h3>${m.name}</h3><p>${m.cup} matches, ${m.team > 1 ? `${Math.ceil(m.players / m.team)} teams of ${m.team}` : `${m.players} players`}. Finish #1 and <b>${nameOf(x)}</b> is yours${owns(...x) ? ` (already in your locker: ${coin}${CUP_PAY.twice})` : ''}.</p>${go ? `<p class="dim">You are in the middle of this cup. <button class="lnk" data-a="cupnew">Start over</button></p>` : ''}</div>${rowsOf(m)}<div class="cb">${play}<div class="two"><button class="btn" data-a="cupinfo">${ICON.info}Event details</button><button class="btn grn" data-a="party">${ICON.pals}Party${L.mates.length ? ` ${L.mates.length + 1}/4` : ''}</button></div>${N.ready && !many && !go && !later ? `<button class="sw${save.settings.fill ? ' on' : ''}" data-a="fill" role="switch" aria-checked="${!!save.settings.fill}" title="Off: only you and AI players"><i></i>Play against other people</button>` : ''}</div></div></section>`;
}
/** the rules of one cup, for the sheet behind Event details */
export function cupInfo(sel) {
  const k = sel.replace('+', ''), later = sel.endsWith('+'), m = MODES[cupMode(k)], night = nightOf() + (later ? 1 : 0), x = prizeOf(k, night), d = COSMETICS.outfit[x[1]], n = Math.ceil(m.players / m.team), good = Math.floor(n / 3), pay = c => `${coin}${c}`;
  return [m.name, `<div class="cinfo"><figure style="--c:${RARITY[d.rarity].color};--d:${RARITY[d.rarity].dark}">${img('body', x[1])}<figcaption><b>${d.name}</b>${d.desc}</figcaption></figure><div><h3>How you get points</h3>${rowsOf(m, 'big')}<p>${m.cup} matches with the same ${m.team > 1 ? 'teams' : 'players'}. The points of all matches are added up${m.team > 1 ? ', and your whole team collects together' : ''}. Whoever leads the table at the end has won.</p>
    <h3>Prizes</h3><ul class="pzl"><li><b>#1</b><span>${d.name}${owns(...x) ? `, or ${pay(CUP_PAY.twice)} because you have it` : ''}</span></li><li><b>#2, #3</b><span>${pay(CUP_PAY.medal)}</span></li>${good > 3 ? `<li><b>up to #${good}</b><span>${pay(CUP_PAY.good)}</span></li>` : ''}</ul></div></div>
    <p>Every cup gives away one character a day, and every day it is a different one. The day changes at 8 pm. You can play a cup as often as you like. After winning it, another victory on the same day pays ${CUP_PAY.again} coins.</p><p>Leaving a match counts as the place you had at that moment. AI players are ${DIFFICULTY[CUP_LEVEL].toLowerCase()} for everybody. These points only exist in tournaments, not in Battle Royale or Reload.</p>`];
}

// ---------------------------------------------------------------- the table
/** eliminations against placement as a ring, with the total in the middle */
function ring(r) {
  const R = 42, U = 2 * Math.PI * R, all = r.kp + r.p, a = all ? r.kp / all : 0, gap = a > 0 && a < 1 ? 3 : 0, arc = (from, part, c, t) => part > 0 ? `<circle r="${R}" fill="none" stroke="${c}" stroke-width="13" stroke-dasharray="${Math.max(.1, part * U - gap).toFixed(1)} ${U.toFixed(1)}" transform="rotate(${(from * 360 - 90 + gap / U * 180).toFixed(1)})"><title>${t}</title></circle>` : '';
  return `<svg class="cring" viewBox="-50 -50 100 100" role="img" aria-label="${r.kp} points for eliminations, ${r.p} for placement">${all ? '' : `<circle r="${R}" fill="none" stroke="#2a4389" stroke-width="13"/>`}${arc(0, a, '#c98500', `Eliminations: ${plural(r.kp, 'point')}`)}${arc(a, 1 - a, '#3987e5', `Placement: ${plural(r.p, 'point')}`)}<text y="6" text-anchor="middle">${r.pts}</text><text class="s" y="19" text-anchor="middle">points</text></svg>`;
}
/** the players on the left, best first; the numbers of the chosen one on the right */
export function tableHTML(T, sel = T.mine) {
  const m = MODES[T.mode], S = standings(T.teams, m), me = S.find(r => r.t === T.mine), q = S.find(r => r.t === sel) || me || S[0], pc = v => q.pts ? Math.round(v / q.pts * 100) + '%' : '0%', line = (c, t, v) => `<li><i style="background:${c}"></i><span>${t}<b>${v} pts</b></span><em>${pc(v)}</em></li>`, avg = v => num(q.n ? v / q.n : 0);
  return `<div class="cupt"><ol class="cl" tabindex="-1">${S.map(r => `<li><button class="${r === me ? 'self' : ''}${r === q ? ' on' : ''}" data-t="${r.t}"><em>#${r.rank}</em><b>${esc(r.names)}${r === me && r.names !== 'You' ? '<u>You</u>' : ''}</b><strong>${r.pts}</strong></button></li>`).join('')}</ol>
    <div class="cs"><h3>${q === me ? 'Your numbers' : esc(q.names)}</h3><dl><div><dt>Matches</dt><dd>${q.n} / ${T.of}</dd></div><div><dt>Victories</dt><dd>${q.wins}</dd></div><div><dt>Avg. eliminations</dt><dd>${avg(q.e)}</dd></div><div><dt>Avg. place</dt><dd>${q.n ? '#' + num(q.place) : '-'}</dd></div><div><dt>Avg. points</dt><dd>${avg(q.pts)}</dd></div></dl><div class="cd">${ring(q)}<ul>${line('#c98500', 'Eliminations', q.kp)}${line('#3987e5', 'Placement', q.p)}</ul></div><p class="cyou">${q === me ? 'You' : 'Place'}: <b>#${q.rank}</b> of ${S.length}${m.team > 1 ? ' teams' : ''}, top ${Math.max(1, Math.round(q.rank / S.length * 100))}%</p></div></div>`;
}
/** rows can be clicked, and the own one is in sight */
function wire(el, T) { const box = el.querySelector('.cupt'), see = () => { const b = el.querySelector('.cl .on'), l = el.querySelector('.cl'); if (b && l) l.scrollTop = b.offsetTop - l.clientHeight / 2; }; if (!box) return; box.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; e.stopPropagation(); audio.ui('ui_click'); const top = el.querySelector('.cl').scrollTop, d = h('div', '', tableHTML(T, +b.dataset.t)).firstChild; el.querySelector('.cupt').replaceWith(d); wire(el, T); el.querySelector('.cl').scrollTop = top; }; if (!el.seen) { el.seen = true; see(); } }
/** the last table, from the lobby */
export function cupSheet(L) { const T = save.cup.last; if (!T) return; const el = h('div', 'sheet cupst', `<h2>${MODES[T.mode].name}</h2><p class="sub">${T.round < T.of ? `After match ${T.round} of ${T.of}` : 'Final result'}</p>${tableHTML(T)}<div class="row"><button class="btn go">Close</button></div>`); el.querySelector('.row button').onclick = () => { audio.ui('ui_back'); L.close(); }; L.modal(el); wire(el, T); }

// ---------------------------------------------------------------- during a match
/** the badge that counts the points, next to the map */
export function cupHud(ui, g) {
  const C = g.cup, [pts, rank] = C.now ? C.now(g.player.team) : [C.pts, C.rank], e = ui.cupEl = h('div', 'cuph', `<i>${medal(2)}</i><b>${pts}</b><span>Points<small></small></span>`); ui.tr.append(e, ui.cupBox = h('div', 'cupr')); ui.cupN = ui.cupTo = pts; ui.cupRank = rank; place(ui, g);
}
const place = (ui, g) => put(ui.cupEl.lastChild.lastChild, `Match ${g.cup.round} of ${g.cup.of}, #${ui.cupRank}`);
/** what: why there are more points now ('elim', 'top', 'win'), n: how many, k: for 'top' how many teams were left */
export function cupPoints(ui, total, rank, what, n, k) {
  const g = ui.g; if (!ui.cupEl || !g?.cup) return; ui.cupTo = clamp(+total || 0, 0, 999); ui.cupRank = clamp(+rank || 1, 1, 99); place(ui, g); n = +n || 0; if (!what || !n) { ui.cupN = ui.cupTo; put(ui.cupEl.children[1], String(ui.cupTo)); return; }
  const text = what === 'win' ? 'Victory' : what === 'top' ? `Top ${+k || 1}` : g.mode.team > 1 ? 'Team elimination' : 'Elimination', r = h('div', what === 'win' ? 'win' : '', `${medal(what === 'win' ? 2 : what === 'top' ? 1 : 0)}<span>${text}</span><b>+${n}</b>`); ui.cupBox.prepend(r); while (ui.cupBox.children.length > 4) ui.cupBox.lastChild.remove(); ui.wait(() => r.classList.add('off'), what === 'elim' ? 3200 : 5000); ui.wait(() => r.remove(), what === 'elim' ? 3600 : 5400);
  audio.play('coins', { fixed: true, vol: .55, rate: what === 'elim' ? 1.15 : .9, gap: .05 }); ui.cupEl.classList.remove('hit'); void ui.cupEl.offsetWidth; ui.cupEl.classList.add('hit'); clearInterval(ui.cupT); ui.cupT = setInterval(() => { if (!ui.cupEl || ui.cupN >= ui.cupTo) { clearInterval(ui.cupT); return; } put(ui.cupEl.children[1], String(++ui.cupN)); }, Math.max(40, 420 / Math.max(1, ui.cupTo - ui.cupN)));
}
/** after the own match: how it went, then the table as soon as everybody is done, the prize after the last match */
export function cupScreen(ui, r) {
  const g = ui.g, app = ui.app, m = g.mode, on = g.role === 'client', i = app.input; i.clear(); i.enabled = false; i.unlock(); ui.hud.classList.remove('watching'); ui.hud.classList.add('ended'); ui.hud.querySelector('.watchout')?.remove(); ui.res?.remove(); const el = ui.res = h('div', 'res cupres'), C = g.cup, b = r.book; ui.cupR = r; ui.root.append(el); let ready = false;
  const T = () => g.table || r.cup, prize = () => g.prize || r.prize, draw = () => {
    const t = T(), z = prize(), last = C.round >= C.of, own = t && standings(t.teams, m).find(q => q.t === t.mine), row = t?.teams.find(q => q[0] === t.mine)?.[2].at(-1), won = last && own?.rank === 1, skin = z?.item, x = row && [['Eliminations', row[1], row[1] * m.point], [`Placement: #${row[0]}`, '', row[2]]];
    el.classList.toggle('win', !!won); el.innerHTML = `<div class="in sheet"><div class="ch"><div><h2>${last && t ? won ? 'Champion' : `#${own?.rank}` : r.won ? 'Victory' : `#${r.place}`}</h2><p class="sub">${last && t ? `${m.name}: final result` : `${m.name}, match ${C.round} of ${C.of}`}${r.by && !r.won ? `. Eliminated by ${esc(r.by)}` : ''}</p></div>${x ? `<ul class="now">${x.map(([a, n, p]) => `<li>${a}${n !== '' ? ` ×${n}` : ''}<b>+${p}</b></li>`).join('')}</ul>` : ''}</div>
      ${z ? `<div class="won${skin ? ' skin' : ''}">${skin ? `<div class="burst">${'<i></i>'.repeat(12)}</div>${img('body', skin[1])}<div><b>${esc(nameOf(skin))}</b><span>${esc(COSMETICS.outfit[skin[1]].desc)}</span><button class="btn go" data-x="wear">Wear it now</button></div>` : z.coins ? `<p>${medal(z.place === 1 ? 2 : z.place < 4 ? 1 : 0)}<span>Place ${z.place} pays</span><b>${coin}${z.coins}</b></p>` : `<p><span>No prize this time. The cup is open again right away.</span></p>`}</div>` : ''}
      ${t ? tableHTML(t) : `<div class="hold"><b>${ICON.spin || ICON.clock}The others are still playing</b><p>${last ? 'The table and the prizes come as soon as the last player is out. Stay here until then.' : `The table comes as soon as the last player is out, and match ${C.round + 1} starts after it. Stay here to keep your points.`}</p></div>`}
      ${b ? `<p class="earned">${b.xp ? `<span>+${b.xp} XP</span>` : ''}${b.coins ? `<span>${coin}+${b.coins}</span>` : ''}${b.unlocked.length ? `<span>Unlocked: ${b.unlocked.map(([s, id]) => esc(COSMETICS[s][id].name)).join(', ')}</span>` : ''}</p>` : ''}
      <div class="row">${last ? t ? '<button class="btn go" data-x="re">Play again</button>' : '' : !on ? `<button class="btn go" data-x="re">Match ${C.round + 1} of ${C.of}</button>` : t ? `<button class="btn go" data-x="next" ${ready ? 'disabled' : ''}>${ready ? 'Waiting for the others' : `Ready for match ${C.round + 1}`}</button>` : ''}<button class="btn" data-x="out">${on && !last ? 'Leave the cup' : 'Lobby'}</button>${!t && g.aliveCount() > 1 ? '<button class="btn" data-x="watch">Keep watching</button>' : ''}${on && t && !last ? '<span class="soon" data-n></span>' : ''}</div></div>`; if (t) { el.seen = false; wire(el, t); } clock();
  };
  const clock = () => { const n = el.querySelector('[data-n]'); if (n) put(n, `It starts by itself in ${Math.max(0, Math.ceil(((g.nextAt || 0) - performance.now()) / 1000))} s`); }, beat = setInterval(() => { if (!el.isConnected) clearInterval(beat); else clock(); }, 250);
  el.onclick = e => {
    const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return; audio.ui('ui_click'); if (x === 're') app.again(m.id); else if (x === 'out') app.leave(); else if (x === 'next') { ready = true; app.net.send({ t: 'next' }); draw(); }
    else if (x === 'wear') { const [s, id] = prize().item; if (owns(s, id)) { save.look[s] = id; persist(); app.net.sync(); audio.play('cloth', { fixed: true }); } const q = e.target.closest('button'); q.textContent = 'You are wearing it'; q.disabled = true; }
    else { el.remove(); ui.res = null; ui.hud.classList.remove('ended'); ui.hud.classList.add('watching'); const back = h('button', 'btn watchout', 'Leave the cup'); back.onclick = () => app.leave(); ui.hud.append(back); }
  };
  ui.cupDraw = () => { if (el.isConnected) draw(); else if (ui.hud && ui.g === g) cupScreen(ui, r); }; draw(); if (prize()?.item) audio.play('sting_level', { fixed: true, vol: .9 });
}
