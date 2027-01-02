// The battle pass and the reward road of a season share one page: where you are on the left, the chosen reward in the middle and on the right, all rewards in a row along the bottom.
import { COLLECTIONS, COSMETICS, PASS, RARITY } from './config.js';
import { save, passReady, road } from './save.js';
import { levelInfo } from './progress.js';
import { pic, rarityVars } from './thumbs.js';
import { ICON } from './dom.js';
import { ONE } from './lockerview.js';
import { clamp } from './util.js';

const n0 = n => Math.floor(n || 0).toLocaleString('en'), bar = (k, t) => `<div class="prog"><i style="width:${(clamp(k) * 100).toFixed(1)}%"></i><b>${t}</b></div>`;
/** how many rewards fit into the row on this screen */
const fits = () => { const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; return Math.max(4, Math.floor((innerWidth / rem - 6.2) / 7.5)); };
const start = (i, n, len) => clamp(i - Math.floor(n / 2), 0, Math.max(0, len - n));

/** o: small, name, line, box (html), claim (action), ready, T: rewards with their state, label and num of one of them, take: what the button says */
function page(L, o) {
  const T = o.T, st = L.roads[L.tab] ??= {}, first = T.findIndex(x => x.state !== 'claimed'), sel = st.sel = clamp(st.sel ?? (first < 0 ? T.length - 1 : first), 0, T.length - 1), x = T[sel], d = x.item && COSMETICS[x.item[0]][x.item[1]], n = Math.min(fits(), T.length), from = st.from = clamp(st.from ?? start(sel, n, T.length), 0, T.length - n), slide = L.slide || 0; L.slide = 0; L.fits = n;
  const say = { claimed: `${ICON.check}Claimed`, next: 'Ready to claim', locked: `${ICON.lock}${o.label(x)}` }[x.state], name = d ? d.name : `${n0(x.coins)} coins`;
  const info = `<aside class="info bpr" style="${rarityVars(d ? d.rarity : 4)}"><p class="sk">${d ? `<b>${RARITY[d.rarity].name}</b> | ${ONE[x.item[0]]}` : '<b>Coins</b> | for the item shop'}</p><h2>${name}</h2>${d?.set ? `<b>${COLLECTIONS[d.set]}</b>` : ''}${d?.desc ? `<p class="de">${d.desc}</p>` : ''}<span class="st ${x.state}">${say}</span>`;
  if (L.gaze && d) return `<button class="btn slim back" data-a="ungaze">${ICON.left}Back</button>${info}</aside>`;
  return `<section class="pane road bpl"><small>${o.small}</small><h1>${o.name}</h1><b class="ln">${o.line}</b>${o.box}</section>
    ${info}${d ? x.state === 'claimed' ? `<button class="btn vw" data-wear="${x.item.join(':')}">Show in the locker</button>` : '<button class="btn vw" data-a="gaze">View reward</button>' : ''}<button class="btn go" data-a="${o.claim}" ${o.ready ? '' : 'disabled'}>${o.ready ? `Claim ${o.take(T[first])}` : 'All claimed'}</button></aside>
    <div class="strip"><button class="sa" data-page="-1" ${from ? '' : 'disabled'} aria-label="Earlier rewards">${ICON.left}</button><div class="cells${slide ? ' go' : ''}" style="--n:${n};--f:${slide}">${T.slice(from, from + n).map((c, i) => { const k = from + i, e = c.item && COSMETICS[c.item[0]][c.item[1]]; return `<button class="tier k-${c.item?.[0] || 'gold'} ${c.state}${k === sel ? ' cur' : ''}" style="${rarityVars(e ? e.rarity : 1)}" data-tier="${k}" aria-label="${o.label(c)}: ${e ? e.name : c.coins + ' coins'}"><span class="art">${e ? pic(c.item[0], c.item[1], e.rarity) : `<i class="coin"></i><b>${n0(c.coins)}</b>`}</span>${c.state === 'claimed' ? `<u class="ck">${ICON.check}</u>` : c.state === 'next' ? '<u class="go">!</u>' : ''}<span class="n">${o.num(c)}</span></button>`; }).join('')}</div><button class="sa" data-page="1" ${from + n < T.length ? '' : 'disabled'} aria-label="Later rewards">${ICON.right}</button></div>`;
}

export function passPage(L) {
  const q = levelInfo(save.xp), n = save.passClaimed;
  return page(L, { small: 'Battle pass', name: 'Season 1', line: `${ICON.gift}${PASS.length} rewards, all free`, claim: 'claim', ready: passReady(), T: PASS.map((p, i) => ({ ...p, at: i + 1, state: i < n ? 'claimed' : i < q.level ? 'next' : 'locked' })), label: x => `Level ${x.at}`, num: x => x.at, take: x => `level ${x.at}`,
    box: `<div class="bxp"><span><b>Level ${q.level}</b>${n0(q.need - q.into)} XP to level ${q.level + 1}</span>${bar(q.into / q.need, `${n0(q.into)} / ${n0(q.need)}`)}</div><button class="btn" data-tab="quests">${ICON.bolt}Earn XP</button>` });
}
export function roadPage(L) {
  const Q = L.season, w = road(), K = Q.track, T = K.map((p, i) => ({ ...p, state: i < w.claimed ? 'claimed' : w.stars >= p.at ? 'next' : 'locked' })), nx = K[w.claimed], from = w.claimed ? K[w.claimed - 1].at : 0, open = Q.quests.filter(q => !save.done[q.id]).length;
  return page(L, { small: 'Reward road', name: Q.name, line: Q.text + (Q.xpBoost > 1 ? `. ${Math.round(Q.xpBoost * 100 - 100)}% more XP` : ''), claim: 'wclaim', ready: T.filter(x => x.state === 'next').length, T, label: x => `${x.at} stars`, num: x => x.at, take: () => 'reward',
    box: `<div class="bxp"><span><b>${w.stars} stars</b>${nx ? w.stars >= nx.at ? 'A reward is waiting' : `${nx.at - w.stars} to the next reward` : 'Every reward is yours'}</span>${bar(nx ? (w.stars - from) / Math.max(1, nx.at - from) : 1, nx ? `${Math.min(w.stars, nx.at)} / ${nx.at}` : 'Complete')}</div><button class="btn" data-a="wquests">${ICON.bolt}${open ? `${open} challenges` : 'Challenges'}</button>` });
}
/** the row moves by o rewards */
export function slideTo(L, o, len) { const st = L.roads[L.tab] ??= {}, n = L.fits || fits(), a = st.from || 0, b = clamp(a + o, 0, Math.max(0, len - n)); L.slide = clamp(b - a, -n, n); st.from = b; }
/** one reward is chosen: the row puts it into the middle where it can */
export function pickTier(L, i, len) { const st = L.roads[L.tab] ??= {}, n = L.fits || fits(), a = st.from ?? start(i, n, len); st.sel = i; st.from = start(i, n, len); L.slide = clamp(st.from - a, -n, n); }
