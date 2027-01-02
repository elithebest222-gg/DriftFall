// The page "Career": who you are on the left, what you have done on the right, per kind of match.
import { save, online } from './save.js';
import { LANES, levelInfo } from './progress.js';
import { season } from './seasons.js';
import { flag, flagName } from './banners.js';
import { badge } from './badges.js';
import { STEP, rankAt } from './ranks.js';
import { ICON, coin, esc } from './dom.js';
import { clamp } from './util.js';

const n0 = n => Math.floor(n || 0).toLocaleString('en'), bar = k => `<div class="prog"><i style="width:${(clamp(k) * 100).toFixed(1)}%"></i></div>`, block = (head, html, cls = '') => `<section class="cb1 ${cls}">${head ? `<h3>${head}</h3>` : ''}${html}</section>`, line = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
/** the day of the last match in the book */
const last = () => { const e = save.ledger.findLast(x => String(x.id).startsWith('match:')); return e?.t ? new Date(e.t).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' }) : save.stats.matches ? 'A while ago' : 'Never'; };

export function careerPage(L) {
  const s = save.stats, q = levelInfo(save.xp), A = L.app.accounts, r = rankAt(save.rank.p), S = season(), at = LANES.some(l => l.id === L.lane) ? L.lane : 'all', lane = LANES.find(l => l.id === at), v = k => at === 'all' ? { n: s.matches, w: s.wins, k: s.elims, a: s.top10 }[k] : s[`${at}.${k}`], big = [['Wins', v('w')], ...at === 'all' ? [['Top 10', v('a')]] : lane.top ? [[`Top ${lane.top[0]}`, v('a')], [`Top ${lane.top[1]}`, v('b')]] : []];
  const rows = [['Eliminations', n0(v('k'))], ['Matches played', n0(v('n'))], ['Eliminations per match', ((v('k') || 0) / Math.max(1, v('n') || 0)).toFixed(1)], ...at === 'all' ? [['Revives', n0(s.revives)], ['Chests opened', n0(s.chests)], ['Pieces built', n0(s.builds)], ['Cups won', n0(s.cupwins)], ['On foot', `${((s.distance || 0) / 1000).toFixed(1)} km`]] : []];
  return `<section class="pane car"><h1>You</h1><div class="cl1">
      ${block('', `${flag(save.look.banner)}<div><small>Stats last recorded</small><b>${last()}</b><button class="btn" data-wear="banner:${save.look.banner}" title="${flagName(save.look.banner)}">Change flag<i>${flag(save.look.banner)}</i></button></div>`, 'who1')}
      ${block('Account', `<dl>${line('Name', esc(save.name === 'You' ? 'No name yet' : save.name))}${line('Account level', `<b class="lvl">${q.level}</b>`)}</dl>${bar(q.into / q.need)}<p>${n0(q.into)} of ${n0(q.need)} XP. ${online() ? 'Stored on the server' : A.me ? esc(A.status[0]) : 'Stored in this browser only'}.</p><button class="btn slim" data-a="account">${ICON.lock}${A.me ? 'Account' : 'Save in an account'}</button>`)}
      ${block(S ? esc(S.name) : 'Season 1', `<dl>${line('Battle pass', `${save.passClaimed} collected`)}${line('Match XP boost', `${Math.round(((S?.xpBoost || 1) - 1) * 100)}%`)}</dl><button class="btn slim" data-a="ledger">${coin}Coin history</button>`)}</div>
    <div class="cr1"><nav>${[{ id: 'all', name: 'All' }, ...LANES.filter(l => l.id !== 'all')].map(l => `<button class="${at === l.id ? 'on' : ''}" data-lane="${l.id}" aria-pressed="${at === l.id}">${l.name}</button>`).join('')}</nav>
      <div class="big1">${big.map(([t, n]) => `<div><b>${n0(n)}</b><span>${t}</span></div>`).join('')}</div>${rows.map(([t, n]) => `<p class="ro"><span>${t}</span><b>${n}</b></p>`).join('')}${at === 'all' ? '' : `<small class="since">${at === 'ltm' ? 'Reload, Blitz, cups, versus and games by players. ' : ''}Counted per mode since version 4.70. Older matches are only in All.</small>`}
      <button class="rk1" data-a="ranks" title="All ranks">${badge(r.k)}<span><small>Ranked</small><b>${r.name}</b>${bar(r.top ? 1 : r.into / STEP)}</span><em>Best: ${rankAt(save.rank.top).name}<br>${n0(save.rank.n)} ranked match${save.rank.n === 1 ? '' : 'es'}</em></button></div></section>`;
}
/** where the coins came from and went */
export const ledgerHTML = () => `<table class="ledger">${save.ledger.slice(-60).reverse().map(e => `<tr><td>${esc(e.note || e.type)}</td><td>${new Date(e.t || Date.now()).toLocaleDateString()}</td><td class="${e.amount < 0 ? 'neg' : ''}">${e.amount > 0 ? '+' : ''}${e.amount}</td><td>${n0(e.balance)}</td></tr>`).join('')}</table>`;
