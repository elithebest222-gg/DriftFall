// Everything a tournament shows: the page with the posters, the rules, the table of the players and the points badge during a match. The rules themselves are in cups.js.
import { COSMETICS, MODES, RARITY } from './config.js';
import { CUPS, CUP_PAY, cupMode, cupOf, prizeOf, standings } from './cups.js';
import { cupWon } from './progress.js';
import { medal } from './badges.js';
import { nightOf, untilNew } from './shop.js';
import { openCup, owns, persist, save } from './save.js';
import { myName } from './net/board.js';
import { audio } from './audio.js';
import { img, pic, picBig } from './thumbs.js';
import { ICON, coin, esc, h, put } from './dom.js';
import { clamp } from './util.js';

const KIND = { pickaxe: 'Pickaxe', back: 'Back bling', glider: 'Glider', outfit: 'Skin', emote: 'Emote', loading: 'Loading screen', wrap: 'Wrap', music: 'Music track' };
const nameOf = x => COSMETICS[x[0]][x[1]].name, num = n => (Math.round(n * 10) / 10).toString(), plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** the reasons for points in a cup: [text, points, metal of the badge] */
const reasons = m => [['Elimination', m.point, 0], ...m.steps.map(([n, p]) => n === 1 ? ['Victory', p, 2] : [`Top ${n}`, p, n > 3 && m.steps[0][0] === n && m.steps.length > 2 ? 0 : 1])];
const rowsOf = (m, cls = '') => `<ul class="ptl ${cls}">${reasons(m).map(([t, n, k]) => `<li>${medal(k)}<span>${t}</span><b>+${n}</b></li>`).join('')}</ul>`;

// ---------------------------------------------------------------- the page
const TEAMS = ['Solo', 'Duos', 'Trios', 'Squads'], size = m => TEAMS[m.team - 1];
/** four colours per cup: dark, strong, accent, light. the people on a poster are printed in them */
const INK = { solo: ['#2a1a78', '#5a35e0', '#ff8a1f', '#ffe04a'], blitz: ['#5a1206', '#c22b12', '#ffb21f', '#ffec7a'], sniper: ['#0c3b2e', '#157a55', '#a6d63a', '#f0fbb0'], shotgun: ['#3d1150', '#9a249f', '#ff4d6d', '#ffc08a'], gold: ['#6b3a00', '#c27a00', '#ffd23f', '#fff2b0'], nobuild: ['#123a5e', '#2a6f9e', '#ff7a45', '#eef4fa'], duos: ['#063b78', '#0b78d8', '#12bfa6', '#a8f8e0'], trios: ['#3a2296', '#4a62e0', '#59c1ff', '#f4f25a'], squads: ['#0d4327', '#1c8a45', '#ffc02e', '#fff08a'], reload: ['#4a0f2e', '#b3193f', '#ff5a36', '#ffd08a'] };
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), vars = k => INK[k].map((c, i) => `--p${i + 1}:${c}`).join(';');
/** a picture in two printing inks: dark parts in the first, light parts in the last */
const inks = k => { const L = [INK[k][0], INK[k][1], INK[k][3], INK[k][3], INK[k][3]].map(hex); return `<filter id="ink-${k}" color-interpolation-filters="sRGB"><feColorMatrix values=".3 .5 .2 0 0 .3 .5 .2 0 0 .3 .5 .2 0 0 0 0 0 1 0"/><feComponentTransfer>${['R', 'G', 'B'].map((c, i) => `<feFunc${c} type="table" tableValues="${L.map(q => q[i].toFixed(2)).join(' ')}"/>`).join('')}</feComponentTransfer></filter>`; };
/** who stands on the poster: the prize, and behind it others out of the prizes of that day when the cup is played in teams */
const cast = (k, night) => { const x = prizeOf(k, night), n = MODES[cupMode(k)].team, i = CUPS.indexOf(k); return x[0] !== 'outfit' ? [x] : [x, ...CUPS.slice(i + 1).concat(CUPS.slice(0, i)).map(c => prizeOf(c, night)).filter(q => q[0] === 'outfit' && q[1] !== x[1]).slice(0, n - 1)]; };
/** one cup as a poster. later: tomorrow's, still locked. o: how many places beside the middle one */
function poster(L, k, night, later, o = 0) {
  const m = MODES[cupMode(k)], x = prizeOf(k, night), won = !later && cupWon(save, k, night), key = k + (later ? '+' : ''), go = !later && openCup(cupMode(k)), P = cast(k, night), on = !o;
  return `<button class="cupp ${k}${on ? ' on' : ''}${later ? ' far' : ''}" style="${vars(k)};--o:${o};--s:${Math.sign(o)}" data-cup="${key}" aria-label="${m.name}, prize: ${nameOf(x)}${later ? ', opens tomorrow' : ''}"><span class="art"><i class="fac"></i><span class="who n${P.length} ${x[0]}" style="filter:url(#ink-${k})">${P.map(q => picBig(...q, COSMETICS[q[0]][q[1]].rarity)).reverse().join('')}</span></span>${later ? `<i class="lk">${ICON.lock}</i>` : '<em class="lv">Live!</em>'}${won || go ? `<em class="st">${won ? `${ICON.check}Won today` : `Match ${go.round + 1} of ${go.of}`}</em>` : ''}<span class="nm"><b>${m.title}</b><b>${m.title === size(m) ? 'Cup' : `${size(m)} cup`}</b></span><span class="pz${owns(...x) ? ' own' : ''}">${later ? 'Tomorrow' : 'Today'} · ${owns(...x) ? ICON.check : ''}${nameOf(x)}</span></button>`;
}
const ROW = [...CUPS, ...CUPS.map(k => k + '+')];
/** the cup that is n places further on in the row */
export const cupStep = (key, n) => ROW[(Math.max(0, ROW.indexOf(key)) + n + ROW.length) % ROW.length];
export function cupPage(L) {
  const sel = L.cup ||= cupOf(save.mode) || 'solo'; if (L.cupx) return cupMore(L, sel); const night = nightOf(), dir = L.cupDir || 0, i = ROW.indexOf(sel), near = [-3, -2, -1, 0, 1, 2, 3].map(o => [cupStep(sel, o), o]); L.cupDir = 0;
  return `<section class="pane comp row5"><svg width="0" height="0" aria-hidden="true">${[...new Set(near.map(([k]) => k.replace('+', '')))].map(inks).join('')}</svg><div class="cups${dir ? ' go' : ''}" style="--f:${dir}">${near.map(([k, o]) => poster(L, k.replace('+', ''), night + (k.endsWith('+') ? 1 : 0), k.endsWith('+'), o)).join('')}</div>
    <button class="arr l" data-cups="-1" aria-label="Cup before">${ICON.left}</button><button class="arr r" data-cups="1" aria-label="Next cup">${ICON.right}</button><button class="evd" data-a="cupmore">Event details</button>
    <div class="cleft"><span class="day" role="group" aria-label="Day"><button class="${i < CUPS.length ? 'on' : ''}" data-cup="${sel.replace('+', '')}">Today</button><button class="${i < CUPS.length ? '' : 'on'}" data-cup="${sel.replace('+', '')}+">Tomorrow</button></span>${save.cup.last ? `<button class="btn slim" data-a="cuptable">${ICON.cup}Last cup</button>` : ''}</div><div class="creg"><small>New prizes in</small><b id="clock">${untilNew()}</b></div></section>`;
}
/** what is behind Event details: the rules, the prize, the leaderboard, and Play */
function cupMore(L, sel) {
  const N = L.app.net, k = sel.replace('+', ''), later = sel.endsWith('+'), night = nightOf() + (later ? 1 : 0), m = MODES[cupMode(k)], x = prizeOf(k, night), d = COSMETICS[x[0]][x[1]], P = N.party, many = N.ready && P?.members.length > 1, lead = !many || P.leader === N.uid, won = !later && cupWon(save, k, night), go = !later && !many && openCup(cupMode(k)), Q = N.queue, rule = m.event !== m.base && m.title !== size(m) ? `${m.sub}. ` : '';
  const play = Q ? `<button class="btn go play wait" data-a="cancel"><b>${Q.left > 0 ? `Starting in ${Q.left}` : 'Finding players'}</b><small>${plural(Q.n, 'player')} so far. Click to cancel</small></button>` : later ? `<button class="btn go play" disabled>${ICON.lock}Tomorrow</button>` : !lead ? '<button class="btn go play" disabled>The leader starts</button>' : `<button class="btn go play" data-a="cupplay">${go ? `Match ${go.round + 1} of ${go.of}` : 'Play!'}</button>`;
  return `<section class="pane comp more1" style="${vars(k)}"><div class="hd"><button class="btn slim" data-a="cupless">${ICON.left}All cups</button><h2 class="ttl">${m.name} <em>${later ? 'tomorrow' : 'today'}</em></h2><span class="tm">${ICON.clock}New prizes in <b id="clock">${untilNew()}</b></span>${save.cup.last ? `<button class="btn slim" data-a="cuptable">${ICON.cup}Last cup</button>` : ''}</div>
    <div class="cupg"><figure class="cprize"><i class="fac"></i>${won ? `<em class="st">${ICON.check}Won today</em>` : ''}${picBig(...x, d.rarity)}<figcaption><small>#1 wins</small><b>${d.name}</b><span>${KIND[x[0]]}${owns(...x) ? `, already yours: ${coin}${CUP_PAY.twice}` : ''}</span></figcaption></figure>
    <div class="cupb"><div class="ci"><h3>The rules</h3><p>${rule}${m.cup} matches, ${m.team > 1 ? `${Math.ceil(m.players / m.team)} teams of ${m.team}` : `${m.players} players`}. Whoever leads the table at the end wins <b>${nameOf(x)}</b>.${go ? ' <button class="lnk" data-a="cupnew">Start this cup over</button>' : ''}</p><h3>Points</h3>${rowsOf(m)}<button class="lnk" data-a="cupinfo">All rules and prizes</button></div><div class="cb">${N.ready && !many && !go && !later ? `<button class="sw${save.settings.fill ? ' on' : ''}" data-a="fill" role="switch" aria-checked="${!!save.settings.fill}" title="Off: only you and AI players"><i></i>Play against other people</button>` : ''}<button class="btn grn" data-a="party">${ICON.pals}Party${L.mates.length ? ` ${L.mates.length + 1}/4` : ''}</button>${play}</div></div>
    <aside class="wb" aria-label="Leaderboard">${boardHTML(L)}</aside></div></section>`;
}

// ---------------------------------------------------------------- the leaderboard: real people and their points today, see net/board.js
const SHOWN = 60;
/** what somebody did: "6 eliminations, 1 victory" and where they are now */
const deeds = r => `${plural(r.e, 'elimination')}${r.w ? `, ${r.w === 1 ? '1 victory' : `${r.w} victories`}` : ''}${r.cups > 1 ? `, ${r.cups} cups` : ''}`;
function boardHTML(L) {
  const B = L.app.board, N = L.app.net, k = L.cup.replace('+', ''), all = L.wall, rows = B.board.list(all ? null : k), me = B.me, seen = L.wseen ||= new Map(), row = r => { const was = seen.get(r.id + all), up = was !== undefined && r.pts > was; seen.set(r.id + all, r.pts); const own = r.id === me; return `<li class="${own ? 'self' : ''}${up ? ' up' : ''}"><em>${r.rank < 4 ? `<i class="m${r.rank}">${r.rank}</i>` : r.rank}</em><span class="wa">${img('outfit', r.skin)}</span><span class="wn"><b>${esc(r.name)}${own ? '<u>You</u>' : ''}</b><small>${r.live ? `<s></s>${all ? `${MODES[cupMode(r.live.cup)].title}, match` : 'Match'} ${r.live.n} of ${MODES[cupMode(r.live.cup)].cup}` : deeds(r)}</small></span><strong>${r.pts}</strong></li>`; };
  if (L.wfor !== k + all) { L.wfor = k + all; seen.clear(); } const mine = rows.find(r => r.id === me), top = rows.slice(0, SHOWN), out = mine && mine.rank > 7 ? mine : null, state = B.state === 'on' ? ['on', B.people > 1 ? `Live, ${B.people} online` : 'Live'] : B.state === 'connecting' ? ['wait', 'Connecting'] : B.state === 'error' ? ['bad', 'No connection'] : ['', save.settings.online ? 'Offline' : 'Online play is off'];
  const foot = !B.listed ? '<p>Only you see your points.</p><button class="lnk" data-a="listme">Show me on the list</button>' : save.name === 'You' ? `<p>Others see you as <b>${esc(B.server && N.uid ? mine?.name || 'Drifter' : myName())}</b></p><button class="lnk" data-a="myname">Choose your name</button>` : '';
  return `<header><h3>${ICON.cup}Leaderboard</h3><span class="wl ${state[0]}"><s></s>${state[1]}</span></header><nav><button class="${all ? '' : 'on'}" data-wb="cup">${MODES[cupMode(k)].name}</button><button class="${all ? 'on' : ''}" data-wb="all">All cups</button></nav>
    ${top.length ? `<ol>${top.map(row).join('')}</ol>${out ? `<ol class="own">${row(out)}</ol>` : ''}` : `<div class="wnone">${medal(2)}<b>Nobody has points ${all ? 'in a tournament' : 'in this cup'} yet today</b><p>Play a match and be the first name up here.</p></div>`}${foot ? `<footer>${foot}</footer>` : ''}`;
}
/** new points came in: only the list is drawn again, and it stays where it was scrolled to */
export function boardDraw(L) { const e = L.el.querySelector('.wb'); if (!e) return; const top = e.querySelector('ol')?.scrollTop || 0; e.innerHTML = boardHTML(L); const l = e.querySelector('ol'); if (l) l.scrollTop = top; }
/** one line for the end of a cup: where the player stands among the real people */
function worldLine(app, m) { const B = app.board, L = B?.board.list(m.event) || [], q = L.find(r => r.id === B.me); return q ? `<p class="cyou wline">${ICON.cup}Leaderboard today: <b>#${q.rank}</b> of ${plural(L.length, 'real player')} with your best cup, ${q.pts} points</p>` : ''; }
/** the rules of one cup, for the sheet behind Event details */
export function cupInfo(sel) {
  const k = sel.replace('+', ''), later = sel.endsWith('+'), m = MODES[cupMode(k)], night = nightOf() + (later ? 1 : 0), x = prizeOf(k, night), d = COSMETICS[x[0]][x[1]], n = Math.ceil(m.players / m.team), good = Math.floor(n / 3), pay = c => `${coin}${c}`;
  return [m.name, `<p class="dim">${m.sub}.${m.guns || m.gold || m.nobuild ? ` Everybody starts with ${m.shield} shield.` : ''}</p><div class="cinfo"><figure style="--c:${RARITY[d.rarity].color};--d:${RARITY[d.rarity].dark}">${pic(...x, d.rarity)}<figcaption><b>${d.name}</b>${KIND[x[0]]}</figcaption></figure><div><h3>How you get points</h3>${rowsOf(m, 'big')}<p>${m.cup} matches with the same ${m.team > 1 ? 'teams' : 'players'}. The points of all matches are added up${m.team > 1 ? ', and your whole team collects together' : ''}. Whoever leads the table at the end has won.</p>
    <h3>Prizes</h3><ul class="pzl"><li><b>#1</b><span>${d.name}${owns(...x) ? `, or ${pay(CUP_PAY.twice)} because you have it` : ''}</span></li><li><b>#2, #3</b><span>${pay(CUP_PAY.medal)}</span></li>${good > 3 ? `<li><b>up to #${good}</b><span>${pay(CUP_PAY.good)}</span></li>` : ''}</ul></div></div>
    <p>Every cup gives away one thing a day: a skin, a pickaxe, a glider or something else out of the item shop. The day changes at 8 pm, and then there are new prizes. You can play a cup as often as you like. After winning it, another victory on the same day pays ${CUP_PAY.again} coins.</p><p>Leaving a match counts as the place you had at that moment. AI players take the places that are left and are the same for everybody. These points only exist in tournaments, not in Battle Royale or Reload.</p><p>The leaderboard shows the real people who play the cups today with their best result, AI players are not on it. The prize goes to whoever leads the table of their own three matches.</p>`];
}

// ---------------------------------------------------------------- the table
/** eliminations against placement as a ring, with the total in the middle */
function ring(r) {
  const R = 42, U = 2 * Math.PI * R, all = r.kp + r.p, a = all ? r.kp / all : 0, gap = a > 0 && a < 1 ? 3 : 0, arc = (from, part, c, t) => part > 0 ? `<circle r="${R}" fill="none" stroke="${c}" stroke-width="13" stroke-dasharray="${Math.max(.1, part * U - gap).toFixed(1)} ${U.toFixed(1)}" transform="rotate(${(from * 360 - 90 + gap / U * 180).toFixed(1)})"><title>${t}</title></circle>` : '';
  return `<svg class="cring" viewBox="-50 -50 100 100" role="img" aria-label="${r.kp} points for eliminations, ${r.p} for placement">${all ? '' : `<circle r="${R}" fill="none" stroke="#2a4389" stroke-width="13"/>`}${arc(0, a, '#c98500', `Eliminations: ${plural(r.kp, 'point')}`)}${arc(a, 1 - a, '#3987e5', `Placement: ${plural(r.p, 'point')}`)}<text y="6" text-anchor="middle">${r.pts}</text><text class="s" y="19" text-anchor="middle">points</text></svg>`;
}
/** the players on the left, best first; the numbers of the chosen one on the right */
export function tableHTML(T, sel = T.mine) {
  const m = MODES[T.mode], S = standings(T.teams, m), me = S.find(r => r.t === T.mine), q = S.find(r => r.t === sel) || me || S[0], pc = v => q.pts ? Math.round(v / q.pts * 100) + '%' : '0%', line = (c, t, v) => `<li><i style="background:${c}"></i><span>${t}<b>${v} pts</b></span><em>${pc(v)}</em></li>`, avg = v => num(q.n ? v / q.n : 0), ppl = S.filter(r => r.real).length > 1;
  return `<div class="cupt"><ol class="cl" tabindex="-1">${S.map(r => `<li><button class="${r === me ? 'self' : ''}${r === q ? ' on' : ''}" data-t="${r.t}"><em>#${r.rank}</em><b>${esc(r.names)}${r === me ? r.names !== 'You' ? '<u>You</u>' : '' : r.real ? `<u class="realp">${ICON.man}${m.team > 1 && r.real < m.team ? r.real : 'Player'}</u>` : ppl ? '<u class="botp">AI</u>' : ''}</b><strong>${r.pts}</strong></button></li>`).join('')}</ol>
    <div class="cs"><h3>${q === me ? 'Your numbers' : esc(q.names)}</h3><dl><div><dt>Matches</dt><dd>${q.n} / ${T.of}</dd></div><div><dt>Victories</dt><dd>${q.wins}</dd></div><div><dt>Avg. eliminations</dt><dd>${avg(q.e)}</dd></div><div><dt>Avg. place</dt><dd>${q.n ? '#' + num(q.place) : '-'}</dd></div><div><dt>Avg. points</dt><dd>${avg(q.pts)}</dd></div></dl><div class="cd">${ring(q)}<ul>${line('#c98500', 'Eliminations', q.kp)}${line('#3987e5', 'Placement', q.p)}</ul></div><p class="cyou">${q === me ? 'You' : 'Place'}: <b>#${q.rank}</b> of ${S.length}${m.team > 1 ? ' teams' : ''}, top ${Math.max(1, Math.round(q.rank / S.length * 100))}%</p></div></div>`;
}
/** rows can be clicked, and the own one is in sight */
function wire(el, T) { const box = el.querySelector('.cupt'), see = () => { const b = el.querySelector('.cl .on'), l = el.querySelector('.cl'); if (b && l) l.scrollTop = b.offsetTop - l.clientHeight / 2; }; if (!box) return; box.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; e.stopPropagation(); audio.ui('ui_click'); const top = el.querySelector('.cl').scrollTop, d = h('div', '', tableHTML(T, +b.dataset.t)).firstChild; el.querySelector('.cupt').replaceWith(d); wire(el, T); el.querySelector('.cl').scrollTop = top; }; if (!el.seen) { el.seen = true; see(); } }
/** the last table, from the lobby */
export function cupSheet(L) { const T = save.cup.last; if (!T) return; const el = h('div', 'sheet cupst', `<h2>${MODES[T.mode].name}</h2><p class="sub">${T.round < T.of ? `After match ${T.round} of ${T.of}` : 'Final result'}</p>${tableHTML(T)}<div class="row"><button class="btn go">Close</button></div>`); el.querySelector('.row button').onclick = () => { audio.ui('ui_back'); L.close(); }; L.modal(el); wire(el, T); }

// ---------------------------------------------------------------- during a match
/** the badge that counts the points, next to the map */
export function cupHud(ui, g) {
  const C = g.cup, [pts, rank] = C.now ? C.now(g.player.team) : [C.pts, C.rank], e = ui.cupEl = h('div', 'cuph', `<i>${medal(2)}</i><b>${pts}</b><span>Points<small></small></span>`); ui.tr.append(e, ui.cupBox = h('div', 'cupr')); ui.cupN = ui.cupTo = pts; ui.cupRank = rank; place(ui, g); ui.app.board.begin(g);
}
const place = (ui, g) => put(ui.cupEl.lastChild.lastChild, `Match ${g.cup.round} of ${g.cup.of}, #${ui.cupRank}`);
/** a line next to the map that says what the points were for, with the sound and the bump of the badge. icon: SVG, cls: 'win' for the golden one, long: it stays a little longer */
export function gained(ui, icon, text, n, cls = '', long) {
  const r = h('div', cls, `${icon}<span>${text}</span><b>${n < 0 ? '' : '+'}${n}</b>`), e = ui.cupEl || ui.arena?.e; ui.cupBox.prepend(r); while (ui.cupBox.children.length > 4) ui.cupBox.lastChild.remove(); ui.wait(() => r.classList.add('off'), long ? 5000 : 3200); ui.wait(() => r.remove(), long ? 5400 : 3600);
  audio.play('coins', { fixed: true, vol: .55, rate: long ? .9 : 1.15, gap: .05 }); e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit');
}
/** what: why there are more points now ('elim', 'top', 'win'), n: how many, k: for 'top' how many teams were left */
export function cupPoints(ui, total, rank, what, n, k) {
  const g = ui.g; if (!ui.cupEl || !g?.cup) return; const old = ui.cupTo; ui.cupTo = clamp(+total || 0, 0, 9999); if ((what && n) || old !== ui.cupTo) ui.app.board.count(g, ui.cupTo, what); ui.cupRank = clamp(+rank || 1, 1, 99); place(ui, g); n = +n || 0; if (!what || !n) { ui.cupN = ui.cupTo; put(ui.cupEl.children[1], String(ui.cupTo)); return; }
  gained(ui, medal(what === 'win' ? 2 : what === 'top' ? 1 : 0), what === 'win' ? 'Victory' : what === 'top' ? `Top ${+k || 1}` : g.mode.team > 1 ? 'Team elimination' : 'Elimination', n, what === 'win' ? 'win' : '', what !== 'elim'); clearInterval(ui.cupT); const by = Math.max(1, Math.ceil((ui.cupTo - ui.cupN) / 14)); ui.cupT = setInterval(() => { if (!ui.cupEl || ui.cupN >= ui.cupTo) { clearInterval(ui.cupT); return; } ui.cupN = Math.min(ui.cupTo, ui.cupN + by); put(ui.cupEl.children[1], String(ui.cupN)); }, 40);
}
/** after the own match: how it went, then the table as soon as everybody is done, the prize after the last match */
export function cupScreen(ui, r) {
  const g = ui.g, app = ui.app, m = g.mode, on = g.role === 'client', i = app.input; i.clear(); i.enabled = false; i.unlock(); ui.hud.classList.remove('watching'); ui.hud.classList.add('ended'); ui.hud.querySelector('.watchout')?.remove(); ui.res?.remove(); ui.ribbon?.remove(); ui.ribbon = null; const el = ui.res = h('div', 'res cupres'), C = g.cup, b = r.book; ui.cupR = r; ui.root.append(el); let ready = false;
  const T = () => g.table || r.cup, prize = () => g.prize || r.prize, draw = () => {
    const t = T(), z = prize(), last = C.round >= C.of, own = t && standings(t.teams, m).find(q => q.t === t.mine), row = t?.teams.find(q => q[0] === t.mine)?.[2].at(-1), won = last && own?.rank === 1, skin = z?.item, x = row && [['Eliminations', row[1], row[1] * m.point], [`Placement: #${row[0]}`, '', row[2]]];
    el.classList.toggle('win', !!won); el.innerHTML = `<div class="in sheet"><div class="ch"><div><h2>${last && t ? won ? 'Champion' : `#${own?.rank}` : r.won ? 'Victory' : `#${r.place}`}</h2><p class="sub">${last && t ? `${m.name}: final result` : `${m.name}, match ${C.round} of ${C.of}`}${r.by && !r.won ? `. Eliminated by ${esc(r.by)}` : ''}</p></div>${x ? `<ul class="now">${x.map(([a, n, p]) => `<li>${a}${n !== '' ? ` ×${n}` : ''}<b>+${p}</b></li>`).join('')}</ul>` : ''}</div>
      ${z ? `<div class="won${skin ? ' skin' : ''}">${skin ? `<div class="burst">${'<i></i>'.repeat(12)}</div>${pic(...skin, COSMETICS[skin[0]][skin[1]].rarity)}<div><b>${esc(nameOf(skin))}</b><span>${KIND[skin[0]]}</span>${skin[0] === 'emote' ? '' : `<button class="btn go" data-x="wear">${skin[0] === 'loading' ? 'Use it now' : 'Wear it now'}</button>`}</div>` : z.coins ? `<p>${medal(z.place === 1 ? 2 : z.place < 4 ? 1 : 0)}<span>Place ${z.place} pays</span><b>${coin}${z.coins}</b></p>` : `<p><span>No prize this time. The cup is open again right away.</span></p>`}</div>` : ''}
      ${t ? worldLine(app, m) + tableHTML(t) : `<div class="hold"><b>${ICON.spin || ICON.clock}The others are still playing</b><p>${last ? 'The table and the prizes come as soon as the last player is out. Stay here until then.' : `The table comes as soon as the last player is out, and match ${C.round + 1} starts after it. Stay here to keep your points.`}</p></div>`}
      ${b ? `<p class="earned">${b.xp ? `<span>+${b.xp} XP</span>` : ''}${b.coins ? `<span>${coin}+${b.coins}</span>` : ''}${b.unlocked.length ? `<span>Unlocked: ${b.unlocked.map(([s, id]) => esc(COSMETICS[s][id].name)).join(', ')}</span>` : ''}</p>` : ''}
      <div class="row">${last ? t ? '<button class="btn go" data-x="re">Play again</button>' : '' : !on ? `<button class="btn go" data-x="re">Match ${C.round + 1} of ${C.of}</button>` : t ? `<button class="btn go" data-x="next" ${ready ? 'disabled' : ''}>${ready ? 'Waiting for the others' : `Ready for match ${C.round + 1}`}</button>` : ''}<button class="btn" data-x="out">${on && !last ? 'Leave the cup' : 'Lobby'}</button>${!t && g.aliveCount() > 1 ? '<button class="btn" data-x="watch">Keep watching</button>' : ''}${on && t && !last ? '<span class="soon" data-n></span>' : ''}</div></div>`; if (t) { el.seen = false; wire(el, t); } clock();
  };
  const clock = () => { const n = el.querySelector('[data-n]'); if (n) put(n, `It starts by itself in ${Math.max(0, Math.ceil(((g.nextAt || 0) - performance.now()) / 1000))} s`); }, beat = setInterval(() => { if (!el.isConnected) clearInterval(beat); else clock(); }, 250);
  el.onclick = e => {
    const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return; audio.ui(x === 're' || x === 'next' ? 'ui_play' : 'ui_click'); if (x === 're') app.again(m.id); else if (x === 'out') app.leave(); else if (x === 'next') { ready = true; app.net.send({ t: 'next' }); draw(); }
    else if (x === 'wear') { const [s, id] = prize().item; if (owns(s, id)) { save.look[s] = id; persist(); app.net.sync(); audio.play('cloth', { fixed: true }); } const q = e.target.closest('button'); q.textContent = 'You are wearing it'; q.disabled = true; }
    else { el.remove(); ui.res = null; ui.hud.classList.remove('ended'); ui.hud.classList.add('watching'); const back = h('button', 'btn watchout', 'Leave the cup'); back.onclick = () => app.leave(); ui.hud.append(back); }
  };
  ui.cupDraw = () => { if (el.isConnected) draw(); else if (ui.hud && ui.g === g) cupScreen(ui, r); }; draw(); if (prize()?.item) audio.play('sting_level', { fixed: true, vol: .9 });
}
