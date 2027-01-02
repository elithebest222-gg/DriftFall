// The page with all game modes: one large picture on top, cards in rows below it. The card the mouse or the keyboard is on fills the top.
import { DIFFICULTY, MODES } from './config.js';
import { MAPS } from './ownmap.js';
import { READY } from './readygames.js';
import { save } from './save.js';
import { ICON, esc } from './dom.js';
import { KINDS, kindOf, ownKinds, pictureOf, queues, seats, withRank } from './pages.js';

const MADE = [['mine', 'Build your own', 'build', 'Make your own game', 'Build the island, choose the rules, play it with friends and share it.'], ['ready', 'By Driftfall', 'play', 'Ready games', 'Games that are finished. Play them, or copy one and change it.'], ['approved', 'By players', 'pals', 'Games by others', 'Games that other players made for this page.']];
const by = m => m.own ? esc(MAPS[m.own].plan.by || 'This page') : 'Driftfall', place = k => { const b = save.best[k]; return b ? b.place === 1 ? 'You have won this one' : `Your best place: #${b.place}` : ''; };
/** what the top says about a card: a mode, or one of the three pages for games by players */
export function topOf(L, key) {
  const x = MADE.find(m => m[0] === key); if (x) return `<div class="dpic made ${key}"><i>${ICON[x[2]]}</i></div><div class="dtx"><small>${x[1]}</small><h2>${x[3]}</h2><p class="tags"><b>Creative</b>${key === 'ready' ? `<b>${READY.length} games</b>` : ''}</p><p>${x[4]}</p></div>`;
  const k = MODES[key] ? key : 'solo', m = MODES[k], N = L.app.net;
  return `<div class="dpic" style="background-image:url(${pictureOf(k)})"></div><div class="dtx"><small>${esc(kindOf(k)?.[0] || 'Tournament')} - <em>${by(m)}</em></small><h2>${esc(m.name)}</h2><p class="tags"><b class="by">${m.ranked ? 'Arena' : N.ready ? m.friends ? 'With friends' : 'Online' : m.friends ? 'Free play' : 'With AI'}</b><b>${m.players} max players</b>${m.br ? `<b>${m.team > 1 ? `Teams of ${m.team}` : 'Free for all'}</b>` : ''}</p><p>${esc(m.sub)}.</p>${place(k) ? `<p class="bst">${ICON.cup}${place(k)}</p>` : ''}</div>`;
}
/** the top follows the card that is pointed at, without drawing the page again */
export function lookAt(L, b) { const e = L.el.querySelector('.dtop'), key = b?.closest?.('.disc .mode') && (b.dataset.m || b.dataset.go); if (!e || !key || e.dataset.of === key) return; e.dataset.of = key; e.innerHTML = topOf(L, key); }

export function discoverPage(L) {
  /* in a party the leader chooses: the others see what it is, and can look around */
  const N = L.app.net, P = N.party, lead = !P || P.leader === N.uid, now = !lead && Object.hasOwn(MODES, P.mode) ? P.mode : save.mode, lock = lead ? '' : ' disabled', on = lead ? withRank(now) : now, card = q => { const k = withRank(q, lead ? undefined : !!MODES[now].ranked), m = MODES[k]; return `<button data-m="${k}"${lock} class="mode${on === k ? ' on' : ''}" style="--pic:url(${pictureOf(k)})" title="${esc(m.sub)}">${m.fresh || m.ranked ? `<em>${m.ranked ? 'Arena' : 'New'}</em>` : ''}<b>${esc(m.name)}</b><small>${ICON.pals}${seats(m)}</small></button>`; };
  const row = ([n, l], i) => `<div class="drow r${i}"><div class="dh"><h3>${esc(n)}</h3>${l.some(k => MODES['r_' + k]) && !MODES[l[0]].own ? queues(now, lock) + (lead ? '' : '<span>The leader of your party chooses</span>') : ''}${MODES[l[0]].own && MAPS[MODES[l[0]].own].plan.text ? `<span>${esc(MAPS[MODES[l[0]].own].plan.text)}</span>` : ''}</div><div class="modes">${l.map(card).join('')}</div></div>`;
  return `<section class="pane disc"><nav class="dnav"><b class="on">Discover</b>${[['mine', 'Create'], ['ready', 'Ready games'], ['approved', 'By players']].map(([k, t]) => `<button data-a="islands" data-go="${k}">${t}</button>`).join('')}<span class="chips"><u>AI players</u>${Object.entries(DIFFICULTY).map(([k, n]) => `<button class="chip${save.settings.difficulty === k ? ' on' : ''}" data-diff="${k}" aria-pressed="${save.settings.difficulty === k}">${n}</button>`).join('')}</span><button class="btn slim" data-tab="play">${ICON.left}Back</button></nav>
    <div class="dtop" data-of="${on}">${topOf(L, on)}</div><div class="sc drows">${KINDS.map(row).join('')}<div class="drow r4"><div class="dh"><h3>Made by players</h3></div><div class="modes">${MADE.map(([k, , i, n]) => `<button class="mode made ${k}" data-a="islands" data-go="${k}"><i>${ICON[i]}</i><b>${n}</b></button>`).join('')}</div></div>${ownKinds().map(r => row(r, 9)).join('')}</div></section>`;
}
