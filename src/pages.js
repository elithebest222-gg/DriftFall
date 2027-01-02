// What every page of the menu looks like. Each function gets the lobby and returns HTML; lobby.js owns the scene behind it and what the buttons do.
import { keyLabel } from './input.js';
import { COLLECTIONS, COSMETICS, FRIENDS, MILESTONES, MODES, PASS, QUESTS, RARITY, SIDES, TEAM_COLORS, priceOf } from './config.js';
import { costOf, freeShop, save, owns, online, openCup, questProgress, readyQuests, readySeason, passReady, road } from './save.js';
import { howText, levelInfo } from './progress.js';
import { findsIn, lasts, tokenRules } from './token.js';
import { nightOf, nightsUntil, offers, untilNew, isNew, mixed } from './shop.js';
import { img, pic, rarityVars, picBig } from './thumbs.js';
import { ICON, coin, esc, MAKER, PARTNER, questIcon } from './dom.js';
import { badge } from './badges.js';
import { DIVISIONS, LEAGUES, PAY, ROMAN, goals, rankAt } from './ranks.js';
import { clamp } from './util.js';
import { cupPage } from './cupview.js';
import { GEAR, ONE, listOf, lockerPage } from './lockerview.js';
import { flag, flagOf } from './banners.js';
import { careerPage } from './careerview.js';
import { discoverPage } from './discover.js';
import { passPage, roadPage } from './passview.js';
import { cupOf, prizeOf } from './cups.js';
import { MAPS, ownModes } from './ownmap.js';
import { SAYS } from './comms.js';

export const VERSION = '4.82.0';
const TABS = [['play', 'Play'], ['pass', 'Battle pass'], ['road', 'Reward road'], ['quests', 'Quests'], ['compete', 'Compete'], ['locker', 'Locker'], ['shop', 'Item shop'], ['profile', 'Career']];
/** modes that share a card on the home screen: the arrows step through them */
export const KINDS = [['Crosswater: the new island', ['cwsquads', 'cwsolo', 'cwduos', 'cwtrios']], ['Battle royale', ['solo', 'duos', 'trios', 'squads', 'homestead', 'reload', 'blitz']], ['Versus', ['redblue', 'arena', 'boxfight']], ['Training', ['practice', 'creative']]], ownKinds = () => Object.keys(MAPS).map(id => [MAPS[id].plan.name, ownModes().filter(k => MODES[k].own === id)]).filter(k => k[1].length), kindOf = m => MODES[m]?.own ? ownKinds().find(k => k[1].includes(m)) : KINDS.find(k => k[1].includes(baseOf(m))) || KINDS[1];
/** the plain mode behind a ranked one, and the one a card stands for right now */
export const baseOf = m => MODES[m]?.base || m, withRank = (m, on = save.settings.ranked) => { if (MODES[m]?.cup) return m; const b = baseOf(m); return on && MODES['r_' + b] ? 'r_' + b : b; };
/** does Play go through the network? practice and creative only do with somebody else in the party */
export const withOthers = L => { const N = L.app.net, m = MODES[save.mode]; return !!(N.ready && m?.online && (!m.friends || N.party?.members.length > 1) && !(m.cup && openCup(save.mode) && !(N.party?.members.length > 1))); };   // a cup that was begun alone is finished alone
export const seats = m => m.br ? `1-${m.players}` : m.versus ? m.team > 1 ? `${m.team}v${m.team}` : '1v1, 2v2' : '1-4';
const prizeName = cup => { const [s, id] = prizeOf(cup); return COSMETICS[s][id].name; };
const n0 = n => Math.floor(n || 0).toLocaleString('en'), fav = (s, id) => save.fav.includes(s + ':' + id), star = ICON.star;
/** the name on this screen: online guests who never chose one get a number */
export const nick = L => save.name === 'You' ? L.app.net.rooms?.alias || 'You' : save.name;
const bar = (k, t = '') => `<div class="prog"><i style="width:${(clamp(k) * 100).toFixed(1)}%"></i>${t && `<b>${t}</b>`}</div>`, money = n => `${coin}${n0(n)}`;
/** the picture of a mode. a map of one's own shows its own picture, if it has one */
/** the picture of a mode */
export const pictureOf = m => { const M = MODES[m], own = M?.own && MAPS[M.own]?.image; return own || new URL(`../assets/ui/${M?.own ? M.kind : baseOf(m)}.webp`, import.meta.url).href; };
const hex = (n, t = 'Level') => `<span class="hex"><i><small>${t}</small><b>${n}</b></i></span>`, title = (a, b = '') => `<h2 class="ttl">${a}${b && ` <em>${b}</em>`}</h2>`, box = (cls, html) => `<section class="box ${cls}">${html}</section>`;

// ---------------------------------------------------------------- arena
const into = r => r.top ? `${n0(r.points)} points` : `${n0(r.points)} / ${n0(r.from + r.size)}`;
/** Normal or Arena: the two ways to play battle royale */
export const queues = (mode = save.mode, lock = '') => { const on = !!MODES[mode]?.ranked || (!MODES['r_' + mode] && save.settings.ranked); return `<div class="seg" role="group" aria-label="Normal or Arena"><button class="${on ? '' : 'on'}" data-ranked="0"${lock} aria-pressed="${!on}">Normal</button><button class="${on ? 'on' : ''}" data-ranked="1"${lock} aria-pressed="${on}">${ICON.cup}Arena</button></div>`; };
const rankTag = () => { const r = rankAt(save.rank.p); return `<button class="rk" data-a="ranks" title="All divisions">${badge(r.k)}<span><b>${r.name}</b>${bar(r.part)}<small>${into(r)}</small></span></button>`; };
/** every league with its divisions, and how the points work */
export function ranksHTML() {
  const me = rankAt(save.rank.p), cell = (d, k) => { const r = rankAt(d[1]); return `<div class="rc${k === me.k ? ' on' : ''}${k > me.k ? ' far' : ''}" ${k === me.k ? 'aria-current="true"' : ''}>${badge(k)}<b>Division ${ROMAN[r.div - 1]}</b><small>${n0(d[1])}${r.top ? '+' : ''}</small><em>${PAY.fare[k] ? `Bus fare ${PAY.fare[k]}` : 'No bus fare'}</em></div>`; }, M = ['solo', 'duos', 'trios', 'squads'].map(k => MODES[k]), G = M.map(goals);
  return `<div class="ranks"><div class="rme">${badge(me.k)}<div><b>${me.name}</b><small>${n0(me.points)} points${me.top ? '' : `, ${rankAt(me.from + me.size).name} from ${n0(me.from + me.size)}`}</small>${bar(me.part)}</div><dl><div><dt>Best</dt><dd>${rankAt(save.rank.top).name}</dd></div><div><dt>Arena matches</dt><dd>${n0(save.rank.n)}</dd></div></dl></div>
    <div class="rgrid">${LEAGUES.map((t, i) => `<section class="l${i}"><h3>${t}</h3><div>${DIVISIONS.map((d, k) => d[0] === i ? cell(d, k) : '').join('')}</div></section>`).join('')}</div>
    <table class="rpay"><tr><th></th>${M.map(m => `<th>${m.name}</th>`).join('')}<th>Points</th></tr><tr><td>Each elimination</td>${M.map(m => `<td>+${PAY.elim[m.team]}</td>`).join('')}<td></td></tr>${G[0].map((g, i) => `<tr><td>${g[0] === 1 ? 'Victory' : 'Reaching the'}</td>${G.map(L => `<td>${L[i][0] === 1 ? '#1' : `Top ${L[i][0]}`}</td>`).join('')}<td><b>+${g[1]}</b></td></tr>`).join('')}</table><p>All points add up. The bus fare is taken from every match, and nobody falls out of a league once it is reached. One score for Solo, Duos, Trios and Squads, and AI players get better with your division. Leaving early counts as the place you had.</p></div>`;
}

// ---------------------------------------------------------------- shop
/** what stands on a thing: the coins, or that it is free because of a DriftFall token */
const price = (s, id) => freeShop() ? `<s>${n0(priceOf(s, id))}</s><b class="gratis">Free</b>` : money(priceOf(s, id));
const card = (x, cls = '') => { const own = owns(x.s, x.id); return `<button class="offer ${cls}${own ? ' own' : ''}" style="${rarityVars(x.d.rarity)}" data-look="${x.s}:${x.id}" aria-label="${x.d.name}, ${ONE[x.s]}, ${RARITY[x.d.rarity].name}, ${own ? 'owned' : freeShop() ? 'free' : `${priceOf(x.s, x.id)} coins`}">${!own && isNew(x.s, x.id) ? '<em class="new">New!</em>' : ''}<span class="art">${(cls === 'xl' ? picBig : pic)(x.s, x.id, x.d.rarity)}</span><span class="inf"><b>${x.d.name}</b><small>${ONE[x.s]}</small></span><span class="pr">${own ? `Owned${ICON.check}` : price(x.s, x.id)}</span></button>`; };

// ---------------------------------------------------------------- the frame around every page
/** the number of real people who have the game open, counted by the browsers themselves (net/board.js) or by the game server */
export const crowdState = N => N.crowd ? 'on' : N.state === 'connecting' || N.ready ? 'wait' : 'off', crowdText = N => N.crowd ? `${n0(N.crowd)} player${N.crowd === 1 ? '' : 's'} online` : N.ready || N.state === 'connecting' ? 'Counting players' : 'You are offline';
export function frame(L) {
  const N = L.app.net, badge = { pass: passReady(), quests: readyQuests() + readySeason()[0], road: readySeason()[1], shop: freeShop() ? 'Free' : 0 }, F = (a, b, c = '') => `<span>${a} <b class="${c}">${b}</b></span>`;
  return `<header class="top"><button class="soc" data-a="party" aria-label="Social: party, voice and chat" title="Social">${ICON.pals}<b>${L.mates.length + 1}</b></button><nav class="rail" aria-label="Menu">${TABS.filter(t => L.season || t[0] !== 'road').map(([k, n]) => `<button class="tab${L.tab === k ? ' on' : ''}" data-tab="${k}" aria-label="${n}"><span>${n}</span>${badge[k] ? `<i>${badge[k]}</i>` : ''}</button>`).join('')}</nav>
    <div class="purse"><button class="cash" data-tab="quests" title="Earn coins">${coin}${n0(save.coins)}</button><button class="gear" data-a="menu" aria-label="Menu">${ICON.menu}</button></div></header>
    ${L[L.tab + 'Page']?.() ?? PAGES[L.tab](L)}
    <footer class="foot"><div><span class="pop" data-k="${crowdState(N)}" title="How many people have the game open right now"><i></i><b>${crowdText(N)}</b></span>${N.rooms?.guests ? F('Hosting', `${N.rooms.guests} player${N.rooms.guests > 1 ? 's' : ''}`, 'y') : ''}${F('Party', `${L.mates.length + 1} / 4`)}${N.ready ? F('Ping', N.ping, N.ping > 120 ? 'y' : '') : ''}${F('Connection', N.ready ? 'yes' : N.state === 'connecting' ? 'trying' : 'offline', N.ready ? '' : 'y')}${F('Version', VERSION)}</div><span><button data-a="dance"><kbd>B</kbd>Emote</button><button data-a="party">Party</button></span></footer>
    ${N.notice ? `<p class="notice" role="status">${esc(N.notice)}</p>` : ''}`;
}

/** whose progress this is and whether it is safe: opens the account window */
const acctChip = L => { const A = L.app.accounts, me = A.me, [t, k] = A.status; return `<button class="acct ${online() ? 'ok' : k}" data-a="account">${ICON[!me ? 'lock' : k === 'ok' ? 'check' : k === 'wait' ? 'spin' : 'info']}<span>${me ? `<b>${esc(me.name)}${L.app.admin ? ' <em>Admin</em>' : ''}</b>${esc(t)}` : online() ? `<b>Account</b>${esc(t)}` : '<b>Save your progress</b>Create an account or log in'}</span></button>`; };

/** the three goals on the left of the home screen: what the season asks for first, otherwise the challenges that are closest to done */
const missions = L => { const all = (L.season?.quests || []).filter(q => !save.done[q.id]).map(q => ({ q, n: questProgress(q) })), own = QUESTS.map(q => ({ q, n: questProgress(q) })), list = [...all, ...own].filter(x => x.n < x.q.goal).sort((a, b) => (b.q.kind ? 1 : 0) - (a.q.kind ? 1 : 0) || b.n / b.q.goal - a.n / a.q.goal); return { kind: all.length ? L.season.name : 'Challenges', list: list.slice(0, 3) }; };
const PAGES = {
  // -------------------------------------------------------------- home
  play(L) {
    const N = L.app.net, q = levelInfo(save.xp), P = N.party, lead = !P || P.leader === N.uid, on = !lead && Object.hasOwn(MODES, P.mode) ? P.mode : save.mode, m = MODES[on] || MODES.solo, [group, list] = kindOf(on), kind = m.cup ? 'Tournament' : group, lock = lead ? '' : ' disabled', best = save.best[on], sub = m.quick ? 'One minute' : m.lives ? `Back in ${m.respawn} seconds` : m.br ? m.team > 1 ? `Teams of ${m.team}` : 'Free for all' : m.sub.split(',')[0], now = save.passClaimed, from = Math.max(0, Math.min(now, PASS.length - 10)), goals = missions(L), many = N.ready && P?.members.length > 1, colour = (i, side) => many && m.versus ? SIDES[side ? 1 : 0].color : TEAM_COLORS[i], mine = P?.members.find(x => x.me)?.side;
    const state = N.queue ? ['go', 'finding players'] : P?.members.length > 1 && !lead ? ['', 'waiting for the leader'] : ['go', P?.members.length > 1 ? 'party leader' : 'ready'];
    const tag = (at, name, col, st, crown, fl) => `<div class="namep" data-at="${at}"><i style="--t:${col}">${crown ? ICON.crown : ''}${flag(fl)}</i><b>${esc(name)}<u class="spk">${SAYS}</u></b><small class="${st[0]}">${st[1]}</small></div>`, next = PASS[now], S = L.season;
    return `<aside class="lp"><h2>${S ? S.name : 'Driftfall'}</h2><button class="me" data-tab="profile" aria-label="Profile"><span class="lv">Level ${q.level}</span>${bar(q.into / q.need)}<small>${n0(q.into)} / ${n0(q.need)} XP</small><span class="av">${next?.item ? pic(...next.item, COSMETICS[next.item[0]][next.item[1]].rarity) : next ? coin : ICON.check}</span></button>
        ${S ? `<button class="seas" data-tab="road"><h3>Reward road</h3><small>${star}${road().stars} stars</small></button>` : ''}<button class="punch" data-tab="pass"><h3>Battle pass</h3><small>${passReady() ? `${passReady()} to collect` : `${now} of ${PASS.length}`}</small><span>${PASS.slice(from, from + 10).map((r, k) => `<i class="${from + k < now ? 'got' : from + k < now + passReady() ? 'can' : ''}">${from + k < now ? ICON.check : r.item ? `${r.item[0] === 'outfit' ? `<s>${ICON.user}</s>` : ''}${pic(...r.item, COSMETICS[r.item[0]][r.item[1]].rarity)}` : `<u>${r.coins}</u>`}</i>`).join('')}</span></button>
        <button class="mis" data-tab="quests"><h3>XP missions</h3><small>${goals.kind}</small>${goals.list.map(x => `<span><b>${x.q.text}</b>${bar(x.n / x.q.goal)}<em>${n0(Math.min(x.n, x.q.goal))} / ${n0(x.q.goal)}</em></span>`).join('')}</button></aside>
      ${acctChip(L)}
      ${tag('hero', nick(L), colour(0, mine), state, lead, save.look.banner)}${L.mates.map((c, i) => tag(i, c.friend.name, colour(i + 1, c.friend.side), N.ready ? ['go', c.friend.lead ? 'party leader' : 'in the party'] : ['go', 'AI teammate'], c.friend.lead, flagOf(c.friend.look, c.friend.name))).join('')}
      ${[0, 1, 2].map(i => L.mates.length > i ? '' : `<button class="free" data-at="f${i}" data-a="party" aria-label="Invite a friend">${ICON.plus}</button>`).join('')}
      <button class="region ${N.state}" data-a="network">${N.ready ? N.rooms ? 'Online: direct' : 'Online: server' : N.state === 'connecting' ? 'Connecting' : 'Offline'}</button>
      <div class="base">${MAKER}${PARTNER}<button class="film" data-a="trailer">${ICON.play}Trailer</button></div>
      <section class="launch"><h2>${m.ranked ? `<small>Arena</small> ${MODES[m.base].name}` : m.name}</h2><div class="opt">${m.ranked ? rankTag() : m.cup ? `<span>${openCup(on) ? `Match ${openCup(on).round + 1} of ${m.cup}` : `Win ${prizeName(cupOf(on))}`}</span>` : m.br && m.team > 1 ? `<button class="fill" data-a="fill" role="switch" aria-checked="${!!save.settings.fill}" title="Don't fill: nobody else comes into your team">${save.settings.fill ? 'Fill' : "Don't fill"}</button>` : `<span>${best && m.br ? `Best #${best.place}` : sub}</span>`}</div>
        <button class="mode" data-tab="modes" title="${lead ? 'Choose a mode' : 'Chosen by the leader'}">${lead ? 'Change' : 'Modes'}</button>
        ${N.queue ? `<button class="play wait" data-a="cancel"><b>${N.queue.left > 0 ? `Starting in ${N.queue.left}` : 'Finding players'}</b><small>${N.queue.n} player${N.queue.n === 1 ? '' : 's'} so far. Click to cancel</small></button>` : `<button class="play" data-a="play"><b>Play!</b></button>`}</section>`;
  },
  compete: cupPage,
  modes: discoverPage,

  pass: passPage, road: roadPage, locker: lockerPage,
  quests(L) {
    const W = L.season, t = L.qtab === 'season' && !W ? 'challenges' : L.qtab, l = t === 'season' ? W.quests : [...QUESTS].sort((a, b) => questProgress(b) / b.goal - questProgress(a) / a.goal), n = f => f.filter(q => !save.done[q.id] || !q.stars).filter(q => questProgress(q) >= q.goal && !(q.stars && save.done[q.id])).length, mr = MILESTONES.filter(m => !save.done[m.id] && (save.stats[m.stat] || 0) >= m.goal).length;
    const row = (q, have, done, btn, pay) => `<div class="quest${done ? ' done' : have >= q.goal ? ' ready' : ''}"><i>${questIcon(q)}</i><b>${q.text}</b><small>${n0(have)} / ${n0(q.goal)}</small>${bar(done ? 1 : have / q.goal)}<span class="pay">${pay}</span><button class="btn slim go" ${btn} ${!done && have >= q.goal ? '' : 'disabled'}>${done ? 'Done' : 'Claim'}</button></div>`;
    return box('pane list', `<div class="hd">${title('Quests')}<small class="tm">${t === 'milestones' ? 'Paid once' : t === 'season' ? 'Stars for the reward road' : 'Start over once claimed'}</small></div><div class="chips tabs">${[['challenges', 'Challenges', n(QUESTS)], ...(W ? [['season', W.name, n(W.quests)]] : []), ['milestones', 'Milestones', mr]].map(([k, s, r]) => `<button class="chip${t === k ? ' on' : ''}" data-q="${k}">${s}${r ? `<i>${r}</i>` : ''}</button>`).join('')}</div><div class="sc">${t === 'milestones' ? MILESTONES.map(m => row(m, Math.min(m.goal, save.stats[m.stat] || 0), save.done[m.id], `data-mile="${m.id}"`, `<em>${coin}${m.coins}</em>`)).join('') : l.map(q => row(q, questProgress(q), q.stars && save.done[q.id], `data-quest="${q.id}"`, `<em>+${n0(q.xp)} XP</em><em>${q.stars ? `<i class="snow">${star}</i>${q.stars} ` : ''}${coin}${q.coins}</em>`)).join('')}</div>`);
  },

  // -------------------------------------------------------------- shop
  shop(L) {
    if (L.look1) { const { s, id } = L.look1, d = COSMETICS[s][id], cost = costOf(s, id), own = owns(s, id), short = cost - save.coins, wait = nightsUntil(s, id); return `<button class="btn slim back" data-a="unlook">${ICON.left}Shop</button><div class="info"><span class="rar" style="--c:${RARITY[d.rarity].color}">${RARITY[d.rarity].name}</span><h2>${d.name}</h2><b>${ONE[s]}${d.set ? ` · ${COLLECTIONS[d.set]}` : ''}</b>${d.desc ? `<p>${d.desc}</p>` : ''}${own ? `<span class="st claimed">${ICON.check}In your locker</span><button class="btn" data-a="tolocker">${ICON.bag}Locker</button>` : wait ? `<p class="how">${ICON.lock}${howText(s, id)}</p>` : `<button class="btn go" data-a="buy" ${short > 0 ? 'disabled' : ''}>${cost ? `${money(cost)}<span>Buy</span>` : `${price(s, id)}<span>Get it</span>`}</button>${short > 0 ? `<p>${n0(short)} coins to go. Eliminations, wins and quests pay coins.</p><button class="btn" data-tab="quests">${ICON.bolt}Earn coins</button>` : ''}`}</div>`; }
    const night = nightOf(), O = offers(night), N = offers(night + 1), soon = [...N.top, ...N.day].slice(0, 8);
    const day = mixed(O.day), head = (t, k = '') => `<h2 class="sh"><span>${t}</span><i></i>${k}</h2>`, left = `${ICON.clock}<b id="clock">${untilNew()}</b>`;
    const T = tokenRules(), until = freeShop();
    return `<section class="pane shop"><div class="sc">${until ? `<p class="allfree" role="status">${ICON.token}<span><b>Everything here is free for you</b>Your DriftFall token counts for another ${lasts(until - Date.now())}. What you take is yours for good.</span></p>` : ''}<div class="stand"><div>${head('Featured items', left)}<div class="big4">${O.top.map(x => card(x, 'xl')).join('')}</div></div><div>${head('Daily items')}<div class="day6">${day.slice(0, 6).map(x => card(x)).join('')}</div></div></div>
      <p class="fair">Everything here only changes how you look and gives no advantage. New items come every night at 8 pm. Coins are only ever earned by playing.${T.on ? ` Very rarely, in one of ${n0(T.oneIn)} chests, there is a DriftFall token: whoever finds it gets the whole shop for free for ${T.days} days, and the team with them.` : ''}${findsIn() ? ` About one chest in ${n0(findsIn())} has something to wear in it, which is yours for free: a back bling, a pickaxe, a music track, a loading screen or a wrap.` : ''}${L.app.admin ? ` <a class="btn slim" href="maker.html#shop" target="_blank" rel="noopener">${ICON.gear}Change the shop</a>` : ''}</p>
      ${day.length > 6 ? `${head('More tonight')}<div class="more">${day.slice(6).map(x => card(x, x.s === 'loading' ? 'wide' : '')).join('')}</div>` : ''}${head('Next at 8 pm')}<div class="more">${soon.map(x => `<div class="offer soon" style="${rarityVars(x.d.rarity)}">${pic(x.s, x.id, x.d.rarity)}<span class="inf"><small>${ONE[x.s]}</small></span></div>`).join('')}</div></div></section>`;
  },
  profile: careerPage,
};
