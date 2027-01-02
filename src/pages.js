// What every page of the menu looks like. Each function gets the lobby and returns HTML; lobby.js owns the scene behind it and what the buttons do.
import { keyLabel } from './input.js';
import { COLLECTIONS, COSMETICS, DIFFICULTY, FRIENDS, MILESTONES, MODES, PASS, QUESTS, RARITY, SIDES, TEAM_COLORS, priceOf } from './config.js';
import { save, owns, online, openCup, questProgress, readyQuests, readySeason, passReady, road } from './save.js';
import { howText, levelInfo } from './progress.js';
import { nightOf, nightsUntil, offers, untilNew, isNew, mixed } from './shop.js';
import { img, pic, rarityVars, picBig } from './thumbs.js';
import { ICON, coin, esc, MAKER, PARTNER, questIcon } from './dom.js';
import { badge } from './badges.js';
import { LAST, PAY, ROMAN, STEP, TIERS, TOP, rankAt } from './ranks.js';
import { clamp } from './util.js';
import { cupPage } from './cupview.js';
import { GEAR, ONE, listOf, lockerPage } from './lockerview.js';
import { passPage, roadPage } from './passview.js';
import { CUP_LEVEL, cupOf, prizeOf } from './cups.js';
import { MAPS, ownModes } from './ownmap.js';
import { READY } from './readygames.js';
import { SAYS } from './comms.js';

export const VERSION = '4.69.0';
const TABS = [['play', 'Play'], ['pass', 'Battle pass'], ['road', 'Reward road'], ['quests', 'Quests'], ['compete', 'Compete'], ['locker', 'Locker'], ['shop', 'Item shop'], ['profile', 'Career']];
/** modes that share a card on the home screen: the arrows step through them */
export const KINDS = [['Crosswater: the new island', ['cwsquads', 'cwsolo', 'cwduos', 'cwtrios']], ['Battle royale', ['solo', 'duos', 'trios', 'squads', 'homestead', 'reload', 'blitz']], ['Versus', ['redblue', 'arena', 'boxfight']], ['Training', ['practice', 'creative']]], ownKinds = () => Object.keys(MAPS).map(id => [MAPS[id].plan.name, ownModes().filter(k => MODES[k].own === id)]).filter(k => k[1].length), kindOf = m => MODES[m]?.own ? ownKinds().find(k => k[1].includes(m)) : KINDS.find(k => k[1].includes(baseOf(m))) || KINDS[1];
/** the plain mode behind a ranked one, and the one a card stands for right now */
export const baseOf = m => MODES[m]?.base || m, withRank = (m, on = save.settings.ranked) => { if (MODES[m]?.cup) return m; const b = baseOf(m); return on && MODES['r_' + b] ? 'r_' + b : b; };
/** does Play go through the network? practice and creative only do with somebody else in the party */
export const withOthers = L => { const N = L.app.net, m = MODES[save.mode]; return !!(N.ready && m?.online && (!m.friends || N.party?.members.length > 1) && !(m.cup && openCup(save.mode) && !(N.party?.members.length > 1))); };   // a cup that was begun alone is finished alone
const seats = m => m.br ? `1-${m.players}` : m.versus ? m.team > 1 ? `${m.team}v${m.team}` : '1v1, 2v2' : '1-4';
const prizeName = cup => { const [s, id] = prizeOf(cup); return COSMETICS[s][id].name; };
const n0 = n => Math.floor(n || 0).toLocaleString('en'), fav = (s, id) => save.fav.includes(s + ':' + id), star = ICON.star;
/** the name on this screen: online guests who never chose one get a number */
export const nick = L => save.name === 'You' ? L.app.net.rooms?.alias || 'You' : save.name;
const bar = (k, t = '') => `<div class="prog"><i style="width:${(clamp(k) * 100).toFixed(1)}%"></i>${t && `<b>${t}</b>`}</div>`, money = n => `${coin}${n0(n)}`;
/** the picture of a mode. a map of one's own shows its own picture, if it has one */
const shot = m => { const M = MODES[m], own = M?.own && MAPS[M.own]?.image; return `style="background-image:url(${own || new URL(`../assets/ui/${M?.own ? M.kind : baseOf(m)}.webp`, import.meta.url).href})"`; }, hex = (n, t = 'Level') => `<span class="hex"><i><small>${t}</small><b>${n}</b></i></span>`, title = (a, b = '') => `<h2 class="ttl">${a}${b && ` <em>${b}</em>`}</h2>`, box = (cls, html) => `<section class="box ${cls}">${html}</section>`;

// ---------------------------------------------------------------- ranked
const into = r => r.top ? `${n0(r.into)} points` : `${r.into} / ${STEP}`;
/** Normal or Ranked: the two ways to play battle royale */
const queues = (mode = save.mode, lock = '') => { const on = !!MODES[mode]?.ranked || (!MODES['r_' + mode] && save.settings.ranked); return `<div class="seg" role="group" aria-label="Normal or ranked"><button class="${on ? '' : 'on'}" data-ranked="0"${lock} aria-pressed="${!on}">Normal</button><button class="${on ? 'on' : ''}" data-ranked="1"${lock} aria-pressed="${on}">${ICON.cup}Ranked</button></div>`; };
const rankTag = () => { const r = rankAt(save.rank.p); return `<button class="rk" data-a="ranks" title="All ranks">${badge(r.k)}<span><b>${r.name}</b>${bar(r.top ? 1 : r.into / STEP)}<small>${into(r)}</small></span></button>`; };
/** every rank with its badge, lowest on the left, and how the points work */
export function ranksHTML() {
  const me = rankAt(save.rank.p), cell = k => { const r = rankAt(k * STEP); return `<div class="rc${k === me.k ? ' on' : ''}${k > me.k ? ' far' : ''}" ${k === me.k ? 'aria-current="true"' : ''}>${badge(k)}<small>${r.top ? 'Top' : ROMAN[r.div - 1]}</small></div>`; };
  return `<div class="ranks"><div class="rme">${badge(me.k)}<div><b>${me.name}</b><small>${into(me)}${me.top ? '' : ` to ${rankAt((me.k + 1) * STEP).name}`}</small>${bar(me.top ? 1 : me.into / STEP)}</div><dl><div><dt>Best</dt><dd>${rankAt(save.rank.top).name}</dd></div><div><dt>Ranked matches</dt><dd>${n0(save.rank.n)}</dd></div></dl></div>
    <div class="rgrid">${TIERS.map((t, i) => `<div class="rt"><b>${t}</b>${(i * 3 === LAST ? [LAST] : [i * 3 + 2, i * 3 + 1, i * 3]).map(cell).join('')}</div>`).join('')}</div>
    <ul><li>Victory <b>+${PAY.win}</b></li><li>Upper half <b>up to +${PAY.place}</b></li><li>Each elimination <b>+${PAY.elim}</b><small>up to ${PAY.most}</small></li><li>Entry, by rank <b>${PAY.fee[0]} to -${PAY.fee.at(-1)}</b></li></ul><p>One rank for Solo, Duos, Trios and Squads. ${STEP} points lift you one step, and AI players get better with your rank. Leaving early counts as the place you had.</p></div>`;
}

// ---------------------------------------------------------------- shop
const card = (x, cls = '') => { const own = owns(x.s, x.id); return `<button class="offer ${cls}${own ? ' own' : ''}" style="${rarityVars(x.d.rarity)}" data-look="${x.s}:${x.id}" aria-label="${x.d.name}, ${ONE[x.s]}, ${RARITY[x.d.rarity].name}, ${own ? 'owned' : `${priceOf(x.s, x.id)} coins`}">${!own && isNew(x.s, x.id) ? '<em class="new">New!</em>' : ''}<span class="art">${(cls === 'xl' ? picBig : pic)(x.s, x.id, x.d.rarity)}</span><span class="inf"><b>${x.d.name}</b><small>${ONE[x.s]}</small></span><span class="pr">${own ? `Owned${ICON.check}` : money(priceOf(x.s, x.id))}</span></button>`; };

// ---------------------------------------------------------------- the frame around every page
export function frame(L) {
  const N = L.app.net, badge = { pass: passReady(), quests: readyQuests() + readySeason()[0], road: readySeason()[1] }, F = (a, b, c = '') => `<span>${a} <b class="${c}">${b}</b></span>`;
  return `<header class="top"><button class="soc" data-a="party" aria-label="Social: party, voice and chat" title="Social">${ICON.pals}<b>${L.mates.length + 1}</b></button><nav class="rail" aria-label="Menu">${TABS.filter(t => L.season || t[0] !== 'road').map(([k, n]) => `<button class="tab${L.tab === k ? ' on' : ''}" data-tab="${k}" aria-label="${n}"><span>${n}</span>${badge[k] ? `<i>${badge[k]}</i>` : ''}</button>`).join('')}</nav>
    <div class="purse"><button class="cash" data-tab="quests" title="Earn coins">${coin}${n0(save.coins)}</button><button class="gear" data-a="menu" aria-label="Menu">${ICON.menu}</button></div></header>
    ${L[L.tab + 'Page']?.() ?? PAGES[L.tab](L)}
    <footer class="foot"><div>${N.rooms ? (N.rooms.guests ? F('Hosting', `${N.rooms.guests} player${N.rooms.guests > 1 ? 's' : ''}`, 'y') : '') : N.ready ? F('Online', N.players) : ''}${F('Party', `${L.mates.length + 1} / 4`)}${N.ready ? F('Ping', N.ping, N.ping > 120 ? 'y' : '') : ''}${F('Connection', N.ready ? 'yes' : N.state === 'connecting' ? 'trying' : 'offline', N.ready ? '' : 'y')}${F('AI', MODES[save.mode]?.ranked ? 'by rank' : DIFFICULTY[MODES[save.mode]?.cup ? CUP_LEVEL : save.settings.difficulty], 'y')}${F('Version', VERSION)}</div><span><button data-a="dance"><kbd>B</kbd>Emote</button><button data-a="party">Party</button></span></footer>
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
    const tag = (at, name, col, st, crown) => `<div class="namep" data-at="${at}"><i style="--t:${col}">${crown ? ICON.crown : ''}${ICON.shield}</i><b>${esc(name)}<u class="spk">${SAYS}</u></b><small class="${st[0]}">${st[1]}</small></div>`, next = PASS[now], S = L.season;
    return `<aside class="lp"><h2>${S ? S.name : 'Driftfall'}</h2><button class="me" data-tab="profile" aria-label="Profile"><span class="lv">Level ${q.level}</span>${bar(q.into / q.need)}<small>${n0(q.into)} / ${n0(q.need)} XP</small><span class="av">${next?.item ? pic(...next.item, COSMETICS[next.item[0]][next.item[1]].rarity) : next ? coin : ICON.check}</span></button>
        ${S ? `<button class="seas" data-tab="road"><h3>Reward road</h3><small>${star}${road().stars} stars</small></button>` : ''}<button class="punch" data-tab="pass"><h3>Battle pass</h3><small>${passReady() ? `${passReady()} to collect` : `${now} of ${PASS.length}`}</small><span>${PASS.slice(from, from + 10).map((r, k) => `<i class="${from + k < now ? 'got' : from + k < now + passReady() ? 'can' : ''}">${from + k < now ? ICON.check : r.item ? `${r.item[0] === 'outfit' ? `<s>${ICON.user}</s>` : ''}${pic(...r.item, COSMETICS[r.item[0]][r.item[1]].rarity)}` : `<u>${r.coins}</u>`}</i>`).join('')}</span></button>
        <button class="mis" data-tab="quests"><h3>XP missions</h3><small>${goals.kind}</small>${goals.list.map(x => `<span><b>${x.q.text}</b>${bar(x.n / x.q.goal)}<em>${n0(Math.min(x.n, x.q.goal))} / ${n0(x.q.goal)}</em></span>`).join('')}</button></aside>
      ${acctChip(L)}
      ${tag('hero', nick(L), colour(0, mine), state, lead)}${L.mates.map((c, i) => tag(i, c.friend.name, colour(i + 1, c.friend.side), N.ready ? ['go', c.friend.lead ? 'party leader' : 'in the party'] : ['go', 'AI teammate'], c.friend.lead)).join('')}
      ${[0, 1, 2].map(i => L.mates.length > i ? '' : `<button class="free" data-at="f${i}" data-a="party" aria-label="Invite a friend">${ICON.plus}</button>`).join('')}
      <button class="region ${N.state}" data-a="network">${N.ready ? N.rooms ? 'Online: direct' : 'Online: server' : N.state === 'connecting' ? 'Connecting' : 'Offline'}</button>
      <div class="base">${MAKER}${PARTNER}<button class="film" data-a="trailer">${ICON.play}Trailer</button></div>
      <section class="launch"><h2>${m.ranked ? MODES[m.base].name : m.name}</h2><div class="opt">${m.ranked ? rankTag() : m.cup ? `<span>${openCup(on) ? `Match ${openCup(on).round + 1} of ${m.cup}` : `Win ${prizeName(cupOf(on))}`}</span>` : withOthers(L) && (m.br || !many) ? `<button class="fill" data-a="fill" role="switch" aria-checked="${!!save.settings.fill}" title="Don't fill: only your party and AI players">${save.settings.fill ? 'Fill' : "Don't fill"}</button>` : `<span>${best && m.br ? `Best #${best.place}` : sub}</span>`}</div>
        <button class="mode" data-tab="modes" title="${lead ? 'Choose a mode' : 'Chosen by the leader'}">${lead ? 'Change' : 'Modes'}</button>
        ${N.queue ? `<button class="play wait" data-a="cancel"><b>${N.queue.left > 0 ? `Starting in ${N.queue.left}` : 'Finding players'}</b><small>${N.queue.n} player${N.queue.n === 1 ? '' : 's'} so far. Click to cancel</small></button>` : `<button class="play" data-a="play"><b>Play!</b></button>`}</section>`;
  },
  compete: cupPage,
  modes(L) {
    const N = L.app.net, c = q => { const k = withRank(q), m = MODES[k]; return `<button data-m="${k}" class="mode${save.mode === k ? ' on' : ''}" ${shot(k)}><em>${m.ranked ? 'Ranked' : m.fresh ? 'New' : N.ready ? m.friends ? 'With friends' : 'Online' : m.friends ? 'Free play' : 'With AI'}</em><small>${ICON.pals}${seats(m)}</small><b>${m.name}</b><span>${m.sub}</span></button>`; };
    const row = ([n, l]) => `<div class="sub two2"><h3 class="sub">${n}</h3>${MODES[l[0]].own ? `<span class="lab">${esc(MAPS[MODES[l[0]].own].plan.text || 'Custom map')}</span>` : l.some(k => MODES['r_' + k]) ? queues() : ''}</div><div class="modes${MODES[l[0]].own ? '' : l.length > 6 ? ' seven' : l.length > 5 ? ' six' : l.length > 4 ? ' five' : ''}">${l.map(c).join('')}</div>`;
    return box('pane full', `<div class="hd">${title('Game modes')}<div class="chips"><span class="lab">AI players</span>${Object.entries(DIFFICULTY).map(([k, n]) => `<button class="chip${save.settings.difficulty === k ? ' on' : ''}" data-diff="${k}">${n}</button>`).join('')}<button class="btn slim" data-tab="play">${ICON.left}Back</button></div></div><div class="sc">${KINDS.map(row).join('')}<div class="sub two2"><h3 class="sub">Made by players</h3><span class="lab">Build your own game mode, play it, and share it</span></div><div class="modes">${[['mine', 'Yours', 'Make your own game', 'Build the island, pick the rules', 'build'], ['ready', `${READY.length} games`, 'Ready games', 'Play them, or copy and change them', 'play'], ['approved', 'Shared', 'Games by others', 'Made by players of this page', 'pals']].map(([k, e, n, t, i]) => `<button class="mode made ${k}" data-a="islands" data-go="${k}"><em>${e}</em><i>${ICON[i]}</i><b>${n}</b><span>${t}</span></button>`).join('')}</div>${ownKinds().map(row).join('')}</div>`);
  },

  pass: passPage, road: roadPage, locker: lockerPage,
  quests(L) {
    const W = L.season, t = L.qtab === 'season' && !W ? 'challenges' : L.qtab, l = t === 'season' ? W.quests : [...QUESTS].sort((a, b) => questProgress(b) / b.goal - questProgress(a) / a.goal), n = f => f.filter(q => !save.done[q.id] || !q.stars).filter(q => questProgress(q) >= q.goal && !(q.stars && save.done[q.id])).length, mr = MILESTONES.filter(m => !save.done[m.id] && (save.stats[m.stat] || 0) >= m.goal).length;
    const row = (q, have, done, btn, pay) => `<div class="quest${done ? ' done' : have >= q.goal ? ' ready' : ''}"><i>${questIcon(q)}</i><b>${q.text}</b><small>${n0(have)} / ${n0(q.goal)}</small>${bar(done ? 1 : have / q.goal)}<span class="pay">${pay}</span><button class="btn slim go" ${btn} ${!done && have >= q.goal ? '' : 'disabled'}>${done ? 'Done' : 'Claim'}</button></div>`;
    return box('pane list', `<div class="hd">${title('Quests')}<small class="tm">${t === 'milestones' ? 'Paid once' : t === 'season' ? 'Stars for the reward road' : 'Start over once claimed'}</small></div><div class="chips tabs">${[['challenges', 'Challenges', n(QUESTS)], ...(W ? [['season', W.name, n(W.quests)]] : []), ['milestones', 'Milestones', mr]].map(([k, s, r]) => `<button class="chip${t === k ? ' on' : ''}" data-q="${k}">${s}${r ? `<i>${r}</i>` : ''}</button>`).join('')}</div><div class="sc">${t === 'milestones' ? MILESTONES.map(m => row(m, Math.min(m.goal, save.stats[m.stat] || 0), save.done[m.id], `data-mile="${m.id}"`, `<em>${coin}${m.coins}</em>`)).join('') : l.map(q => row(q, questProgress(q), q.stars && save.done[q.id], `data-quest="${q.id}"`, `<em>+${n0(q.xp)} XP</em><em>${q.stars ? `<i class="snow">${star}</i>${q.stars} ` : ''}${coin}${q.coins}</em>`)).join('')}</div>`);
  },

  // -------------------------------------------------------------- shop
  shop(L) {
    if (L.look1) { const { s, id } = L.look1, d = COSMETICS[s][id], cost = priceOf(s, id), own = owns(s, id), short = cost - save.coins, wait = nightsUntil(s, id); return `<button class="btn slim back" data-a="unlook">${ICON.left}Shop</button><div class="info"><span class="rar" style="--c:${RARITY[d.rarity].color}">${RARITY[d.rarity].name}</span><h2>${d.name}</h2><b>${ONE[s]}${d.set ? ` · ${COLLECTIONS[d.set]}` : ''}</b>${d.desc ? `<p>${d.desc}</p>` : ''}${own ? `<span class="st claimed">${ICON.check}In your locker</span><button class="btn" data-a="tolocker">${ICON.bag}Locker</button>` : wait ? `<p class="how">${ICON.lock}${howText(s, id)}</p>` : `<button class="btn go" data-a="buy" ${short > 0 ? 'disabled' : ''}>${money(cost)}<span>Buy</span></button>${short > 0 ? `<p>${n0(short)} coins to go. Eliminations, wins and quests pay coins.</p><button class="btn" data-tab="quests">${ICON.bolt}Earn coins</button>` : ''}`}</div>`; }
    const night = nightOf(), O = offers(night), N = offers(night + 1), soon = [...N.top, ...N.day].slice(0, 8);
    const day = mixed(O.day), head = (t, k = '') => `<h2 class="sh"><span>${t}</span><i></i>${k}</h2>`, left = `${ICON.clock}<b id="clock">${untilNew()}</b>`;
    return `<section class="pane shop"><div class="sc"><div class="stand"><div>${head('Featured items', left)}<div class="big4">${O.top.map(x => card(x, 'xl')).join('')}</div></div><div>${head('Daily items')}<div class="day6">${day.slice(0, 6).map(x => card(x)).join('')}</div></div></div>
      <p class="fair">Everything here only changes how you look and gives no advantage. New items come every night at 8 pm. Coins are only ever earned by playing.${L.app.admin ? ` <a class="btn slim" href="maker.html#shop" target="_blank" rel="noopener">${ICON.gear}Change the shop</a>` : ''}</p>
      ${day.length > 6 ? `${head('More tonight')}<div class="more">${day.slice(6).map(x => card(x, x.s === 'loading' ? 'wide' : '')).join('')}</div>` : ''}${head('Next at 8 pm')}<div class="more">${soon.map(x => `<div class="offer soon" style="${rarityVars(x.d.rarity)}">${pic(x.s, x.id, x.d.rarity)}<span class="inf"><small>${ONE[x.s]}</small></span></div>`).join('')}</div></div></section>`;
  },
  profile(L) {
    const s = save.stats, q = levelInfo(save.xp), m = Math.max(1, s.matches || 0), S = [['Matches', s.matches], ['Wins', s.wins], ['Eliminations', s.elims], ['Per match', ((s.elims || 0) / m).toFixed(1)], ['Headshots', s.headshots], ['Revives', s.revives], ['Reboots', s.reboots], ['Chests', s.chests], ['Pieces built', s.builds], ['Tournaments', s.cups], ['Cups won', s.cupwins], ['On foot', `${((s.distance || 0) / 1000).toFixed(1)} km`]], things = GEAR.flatMap(s => listOf(s).map(k => owns(s, k))), own = things.filter(Boolean).length;
    return box('pane list prof', `<div class="hd">${title(esc(save.name === 'You' ? 'Profile' : save.name))}<span class="two"><button class="btn slim go" data-a="account">${ICON.lock}${L.app.accounts.me ? 'Account' : 'Save in an account'}</button><button class="btn slim" data-tab="play">${ICON.left}Back</button></span></div>${hex(q.level)}<div class="xpi"><b>${n0(q.into)} of ${n0(q.need)} XP</b><small>${n0(save.xp)} XP in total, ${own} of ${things.length} things in the locker. ${online() ? 'Stored on the server' : L.app.accounts.me ? esc(L.app.accounts.status[0]) : 'Stored in this browser'}.</small>${bar(q.into / q.need)}</div><div class="sc"><div class="rkp">${rankTag()}<small>Best rank ${rankAt(save.rank.top).name}, ${n0(save.rank.n)} ranked match${save.rank.n === 1 ? '' : 'es'}</small></div><dl class="stats">${S.map(([a, b]) => `<div><dt>${a}</dt><dd>${typeof b === 'string' ? b : n0(b)}</dd></div>`).join('')}</dl><h3 class="sub">Coins: ${n0(save.coins)}</h3><table class="ledger">${save.ledger.slice(-40).reverse().map(e => `<tr><td>${esc(e.note || e.type)}</td><td>${new Date(e.t || Date.now()).toLocaleDateString()}</td><td class="${e.amount < 0 ? 'neg' : ''}">${e.amount > 0 ? '+' : ''}${e.amount}</td><td>${n0(e.balance)}</td></tr>`).join('')}</table></div>`);
  },
};
