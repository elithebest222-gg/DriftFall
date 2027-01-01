// The screens of games made by players (Island Studio): in the menu all games (ready ones, own ones, shared ones, and for admins those that wait for approval), in the editor the tools and the rules.
import { CONSUMABLES, DIFFICULTY, RARITY, WEAPONS } from './config.js';
import { h, esc } from './dom.js';
import { audio } from './audio.js';
import { img, rarityVars } from './thumbs.js';
import { BASES, DEVICES, GAMES, GOALS, LADDER, LIMIT, OBJECTS, blank, clean, goalText, modeOf, sizeOf } from './islands.js';
import { FILE_NAME, KIND, LONGEST, fromFile, give, pageGames, toFile, toLink } from './islelink.js';
import { planOf } from './isleplan.js';
import { READY, readyGame } from './readygames.js';
import { available } from './studio.js';

export const SLOTS = 5;
const nice = n => n.replace(/_/g, ' ').replace(/(\d)$/, ' $1').replace(/^./, c => c.toUpperCase());
const btn = (a, id, text, cls = '') => `<button class="btn slim ${cls}" data-i="${a}" data-id="${esc(id)}">${text}</button>`;
const STATE = { pending: 'Waiting for an admin', approved: 'Approved: everybody can play it', rejected: 'Not approved' };

/** play an island. edit: the own draft, alone. test: the own draft with its rules, and there is a way back to the editor. otherwise with the party, if there is one */
export function playIsland(app, data, edit, test = false) {
  const N = app.net, party = N.ready && N.party?.members.length > 1; app.island = { data: clean(data), edit, test };
  if (party && !edit && !test) { if (N.party.leader !== N.uid) { N.say('The party leader starts the island'); return; } N.go('studio'); } else app.play('studio');
}
/** from a test back to the editor */
export const backToEdit = app => { const q = app.drafts.current; if (q) playIsland(app, q.data, true); else app.leave(); };

/** the menu screen. tab: what to show first. sent: a game that came with a link */
export function islandsSheet(lobby, tab = 'mine', sent = null) {
  const app = lobby.app, D = app.drafts, el = h('div', 'sheet read islands'); let remote = { mine: null, approved: null, pending: null }, ours = null, admin = false, note = '', good = '', sure = '', share = '';
  const A = () => app.accounts, online = () => !!(A().cloud && A().me?.online && A().me.in);
  const call = f => A().social(f);
  const load = async what => {
    try {
      if (what === 'approved') remote.approved = A().cloud ? await A().cloud.islands('state', 'approved') : [];
      else if (online()) { if (what === 'mine') { remote.mine = await call((C, s) => C.islands('owner', s.uid, s)); admin = await call((C, s) => C.isAdmin(s)); } else if (what === 'pending') remote.pending = await call((C, s) => C.islands('state', 'pending', s)); }
    } catch (e) { note = e.message; remote[what] = []; } draw();
  };
  /* a party leader decides before a game with two sides whether the friends stand together or split up */
  const squad = d => { const N = app.net, m = d && N.ready && N.party?.members.length > 1 && N.party.leader === N.uid ? modeOf(d) : null; return m?.made && !m.ffa ? N.party.members : null; };
  const go = (a, id, d, cls = 'go') => squad(d) ? btn(a, id, 'Play together', cls) + btn(a, id, 'Against each other', 'vs') : btn(a, id, 'Play', cls);
  const row = (d, by, buttons, extra = '') => `<div class="isle">${d ? `<img src="${planOf(d)}" alt="">` : ''}<b>${esc(d?.name || by)}<small>${d ? esc(goalText(d)) : ''}${d && by ? `<br>${by}` : ''}</small></b><div class="row">${buttons}</div>${extra}</div>`;
  const ready = () => `${(ours || []).map((d, n) => row(d, 'From the makers of this page', go('ours', n, d) + btn('ourscopy', n, 'Copy and change'))).join('')}${READY.map(([id, text]) => row(readyGame(id), text, go('ready', id, readyGame(id)) + btn('readycopy', id, 'Copy and change'))).join('')}`;
  const mine = () => {
    const state = q => remote.mine?.find(r => r.id === q.sent);
    const rows = D.list.map(q => { const r = state(q); return row(q.data, `${BASES[q.data.base][0]} · ${q.data.items.length} things · ${q.data.pieces.length} pieces${r ? ` · ${STATE[r.state] || ''}` : ''}`, btn('edit', q.id, 'Edit', 'go') + go('try', q.id, q.data, '') + btn('share', q.id, 'Share', share === q.id ? 'on' : '') + btn(sure === q.id ? 'del' : 'sure', q.id, sure === q.id ? 'Delete?' : '&times;', 'dark'), share === q.id ? `<div class="row more">${btn('link', q.id, 'Copy a link')}${btn('file', q.id, 'Save as a file')}${online() ? btn('send', q.id, r ? 'Submit again' : 'Submit for everybody') : ''}</div>` : ''); }).join('');
    const sharedOnly = (remote.mine || []).filter(r => !D.list.some(q => q.sent === r.id)).map(r => row(null, r.name, btn('copy', r.id, 'Copy here') + btn('unshare', r.id, 'Take down', 'dark'), `<small>Shared from another device · ${STATE[r.state] || ''}</small>`)).join('');
    return `<div class="row"><span class="lab">Build a new one on</span>${Object.entries(BASES).map(([k, [n]], i) => btn('new', k, n, i ? '' : 'go')).join('')}</div>${rows || '<p class="dim">No game yet. Make one from nothing here, or copy one of the ready games and change it.</p>'}${sharedOnly}<p class="dim">${online() ? `<b>Submit for everybody</b>: an admin has to approve it before others see it. Changing it and sending again needs a new approval. Up to ${SLOTS} shared islands.` : 'A link or a file works for everybody. Log in with an online account to also submit games to the list on this page.'}</p>${online() ? `<p class="dim">Your account ID: <b class="sel">${esc(A().me.id.slice(1))}</b></p>` : ''}
    <div class="row"><label class="btn slim">Open a game file<input type="file" accept=".dfgame,.dfgames,.json" hidden></label>${D.list.length && app.admin ? btn('github', '', 'Download for GitHub') : ''}</div>${D.list.length && app.admin ? `<p class="dim">Upload <b>${FILE_NAME}</b> into the folder <b>custom/games</b> on GitHub. Then all your games from this list are under Ready games for everybody.</p>` : ''}`;
  };
  const parse = r => { if (r.clean !== undefined) return r.clean; try { r.clean = clean(JSON.parse(r.data)); } catch { r.clean = null; } return r.clean; }, need = r => { const d = parse(r); if (!d) throw new Error('This island is damaged'); return d; };
  const others = (list, review) => !list ? '<p class="dim">Loading</p>' : list.map(r => row(parse(r), `${parse(r) ? '' : esc(r.name) + ' '}by ${esc(r.author)}`, (review ? btn('play', r.id, 'Look at it', 'go') : go('play', r.id, parse(r))) + (review ? btn('approve', r.id, 'Approve') + btn('reject', r.id, 'Reject', 'dark') : admin ? btn('reject', r.id, 'Take down', 'dark') : ''))).join('') || `<p class="dim">${review ? 'Nothing is waiting.' : 'No island has been approved yet.'}</p>`;
  const draw = () => {
    if (!el.isConnected && el.childNodes.length) return; const at = el.scrollTop;
    el.innerHTML = `<h2>Games made by players</h2><div class="row tabs">${[...(sent ? [['sent', 'Sent to you']] : []), ['ready', 'Ready games'], ['mine', 'My islands'], ['approved', 'Shared islands'], ...(admin ? [['pending', 'Waiting for approval']] : [])].map(([k, n]) => btn('tab', k, n, tab === k ? 'go' : '')).join('')}</div>${note ? `<p class="err">${esc(note)}</p>` : good ? `<p class="good">${esc(good)}</p>` : ''}<div class="isles">${tab === 'mine' ? mine() : tab === 'ready' ? ready() : tab === 'sent' ? row(sent, `${BASES[sent.base][0]} · ${sent.items.length} things · ${sent.pieces.length} pieces`, go('sentplay', '', sent) + btn('sentcopy', '', 'Keep a copy')) : others(remote[tab], tab === 'pending')}</div><div class="row">${btn('close', '', 'Close')}</div>`; el.scrollTop = at;
  };
  const submit = async q => {
    if (sizeOf(q.data) > LIMIT.bytes) throw new Error('This island is too big to share'); if (!q.data.items.length && !q.data.pieces.length) throw new Error('Build something first');
    const uid = A().me.id.slice(1), taken = new Set((remote.mine || []).map(r => r.id)); let id = q.sent && q.sent.startsWith(uid + '_') ? q.sent : ''; for (let k = 0; !id && k < SLOTS; k++) if (!taken.has(`${uid}_${k}`)) id = `${uid}_${k}`; if (!id) throw new Error(`You already share ${SLOTS} islands. Take one down first`);
    await call(async (C, s, me) => { await C.claim(s, me.name); await C.shareIsland(s, id, me.name, q.data.name, JSON.stringify(q.data)); }); q.sent = id; D.keep(); good = 'Sent. An admin has to approve it'; await load('mine');
  };
  const find = id => [...(remote.approved || []), ...(remote.pending || []), ...(remote.mine || [])].find(r => r.id === id);
  const add = d => { const n = D.add(d); if (!n) throw new Error(`At most ${LIMIT.drafts} islands. Delete one first`); return n; }, play = (d, edit, vs = false) => { if (!edit) squad(d)?.forEach((m, i) => app.net.side(m.uid, vs ? i % 2 : 0)); lobby.close(); playIsland(app, d, edit); }, change = d => play(add(d).data, true);
  el.addEventListener('change', async e => { if (e.target.type !== 'file') return; const f = e.target.files[0]; note = good = ''; try { if (!f) return; if (!KIND.test(f.name) || f.size > 3e6) throw new Error('This is not a file with games'); const L = fromFile(await f.text()); for (const d of L) add(d); good = L.length === 1 ? `${L[0].name} is in your list` : `${L.length} games are in your list`; } catch (x) { note = x.message; } draw(); });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-i]'); if (!b || b.disabled) return; e.stopPropagation(); const a = b.dataset.i, id = b.dataset.id, vs = b.classList.contains('vs'), q = D.find(id), r = find(id); audio.ui(/^(ready|ours|sentplay|try|play)$/.test(a) ? 'ui_play' : 'ui_click'); note = good = ''; if (a !== 'sure') sure = '';
    try {
      if (a === 'close') lobby.close();
      else if (a === 'tab') { tab = id; draw(); if (id in remote) await load(id); }
      else if (a === 'new') change(blank(id));
      else if (a === 'edit') { D.open = q.id; D.keep(); play(q.data, true); }
      else if (a === 'try') play(q.data, false, vs);
      else if (a === 'ready') play(readyGame(id), false, vs); else if (a === 'readycopy') change(readyGame(id));
      else if (a === 'ours') play(ours[+id], false, vs); else if (a === 'ourscopy') change(ours[+id]);
      else if (a === 'sentplay') play(sent, false, vs); else if (a === 'sentcopy') { add(sent); tab = 'mine'; good = `${sent.name} is in your list`; draw(); }
      else if (a === 'sure') { sure = id; draw(); } else if (a === 'del') { D.remove(id); draw(); }
      else if (a === 'share') { share = share === id ? '' : id; draw(); }
      else if (a === 'link') { const u = await toLink(q.data); if (u.length > LONGEST) throw new Error('This game is too big for a link. Save it as a file and send that'); await navigator.clipboard.writeText(u); good = 'Link copied. Whoever opens it can play the game'; draw(); }
      else if (a === 'file') give(toFile([q.data]), (q.data.name.replace(/[^\w -]/g, '').trim() || 'game') + '.dfgame');
      else if (a === 'github') give(toFile(D.list.map(q => q.data)), FILE_NAME);
      else if (a === 'send') { b.disabled = true; await submit(q); }
      else if (a === 'copy') { add(need(r)).sent = r.id; D.keep(); draw(); }
      else if (a === 'unshare') { await call((C, s) => C.dropIsland(s, id)); await load('mine'); }
      else if (a === 'play') play(need(r), false, vs);
      else if (a === 'approve' || a === 'reject') { b.disabled = true; await call((C, s) => C.reviewIsland(s, r, a === 'approve' ? 'approved' : 'rejected')); await load('pending'); await load('approved'); }
    } catch (x) { note = x.code === 'conflict' ? 'The island was changed meanwhile. Look at it again' : x.name === 'NotAllowedError' ? 'The browser does not allow copying here. Save the game as a file instead' : x.message; if (x.code === 'conflict') await load(tab); draw(); }
  });
  draw(); queueMicrotask(() => { load('mine'); load('approved'); pageGames().then(L => { ours = L; if (L.length) draw(); }); }); lobby.modal(el); return el;
}

const YES = [[1, 'Yes'], ['', 'No']], nums = (L, unit = '') => L.map(n => [n, `${n}${unit}`]), GOAL_STEPS = { elims: [3, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100], rounds: [1, 2, 3, 5, 7, 10, 15, 20], zone: [30, 50, 75, 100, 120, 150, 200, 300, 500] };
const HINT = { none: 'No points and no end. Everybody does what they like.', finish: 'Whoever touches a finish has made it. Put checkpoints on the way.', coins: 'Whoever collects every token on the island has won.', elims: 'A point for every elimination. Whoever is out comes back.', rounds: 'Whoever is out waits. The last one standing gets the point, then the next round begins.', zone: 'Stand in a zone alone for a point every second. Place at least one zone, otherwise it is in the middle.', ladder: 'Every elimination gives you the next weapon. Whoever gets one with the last weapon wins.' };
/** the tools of the editor, opened from the inventory */
export function toolsSheet(ui, tab = 'dev') {
  const g = ui.g, S = g.studio, el = h('div', 'sheet isletools');
  const opts = S.opts ||= { channel: 1, weapon: 'ar', item: Object.keys(CONSUMABLES)[0], text: 'Welcome', side: 0 }, select = (k, list, v, a = 'o') => `<select data-${a}="${k}">${list.map(([x, n]) => `<option value="${x}" ${String(x) === String(v) ? 'selected' : ''}>${esc(String(n))}</option>`).join('')}</select>`, pick = (k, list) => select(k, list, opts[k]);
  const rule = (name, k, list, v = S.data.rules[k]) => `<label>${name} ${select(k, list.some(q => String(q[0]) === String(v)) ? list : [...list, [v, v]], typeof v === 'boolean' ? v ? 1 : '' : v, 'r')}</label>`;
  const rules = () => {
    const d = S.data, r = d.rules, G = GAMES[r.win], lad = r.win === 'ladder', most = lad ? 20 : 5;
    return `<label class="name">Name <input data-r="name" maxlength="${LIMIT.name}" value="${esc(d.name)}"></label><div class="goals">${Object.entries(GOALS).map(([k, n]) => `<button class="chip${r.win === k ? ' on' : ''}" data-win="${k}" aria-pressed="${r.win === k}">${n}</button>`).join('')}</div><p class="dim">${HINT[r.win]}</p>
    ${!G ? `<div class="opts">${rule('Players may build', 'build', YES)}</div>` : `<div class="opts">${lad ? '' : rule('Sides', 'sides', [['solo', 'Everybody alone'], ['teams', 'Blue against Red']])}${rule('Players', 'size', nums([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))}${rule('AI players fill up', 'bots', YES)}${r.bots ? rule('AI players are', 'level', [['', 'as good as in the menu'], ...Object.entries(DIFFICULTY)]) : ''}${lad ? '' : rule(r.win === 'rounds' ? 'Rounds to win' : 'Points to win', 'goal', nums(GOAL_STEPS[r.win]))}${rule(r.win === 'rounds' ? 'Longest round' : 'Time', 'time', [[0, 'No limit'], ...nums([1, 2, 3, 4, 5, 6, 8, 10, 15, 20], ' min')])}${r.win === 'rounds' ? '' : rule('Back after', 'back', nums([1, 2, 3, 4, 5, 8, 10, 15], ' s'))}${rule('Shield at the start', 'shield', nums([0, 25, 50, 100]))}${rule('Ammo and materials', 'endless', [[1, 'Endless'], ['', 'Run out']])}${rule('Building', 'build', YES)}${rule('What you built can break', 'solid', [['', 'Yes'], [1, 'No']])}${rule('50 health for an elimination', 'siphon', YES)}</div>
    <h3>${lad ? 'The weapons, in this order' : 'Everybody starts with'} <small>${lad && r.kit.filter(k => WEAPONS[k]).length < 3 ? `pick at least 3, until then: ${LADDER.map(k => WEAPONS[k].name).join(', ')}` : `${r.kit.length} of ${most}${r.kit.length ? '' : '. Nothing: put weapon stands on the island'}`}</small></h3><div class="opts">${rule('Rarity', 'rare', RARITY.map((q, i) => [i, q.name]))}</div><div class="pal">${[...Object.keys(WEAPONS).map(k => ['weapon', k, WEAPONS[k].only ?? r.rare, WEAPONS[k].name]), ...(lad ? [] : Object.keys(CONSUMABLES).map(k => ['item', k, CONSUMABLES[k].rarity, CONSUMABLES[k].name]))].map(([t, k, q, n]) => { const i = r.kit.indexOf(k); return `<button data-kit="${k}" title="${n}" aria-label="${n}" aria-pressed="${i >= 0}" class="${i >= 0 ? 'on' : ''}" style="${rarityVars(q)}">${img(t, k, q)}${i >= 0 ? `<u>${i + 1}</u>` : ''}</button>`; }).join('')}</div>`}
    <p class="dim">${d.items.length} of ${LIMIT.items} things, ${Math.round(sizeOf(S.snapshot()) / LIMIT.bytes * 100)}% full. Everything is saved by itself.</p>`;
  };
  const draw = () => {
    const at = el.scrollTop; el.innerHTML = `<h2>Island tools</h2><div class="row">${[['dev', 'Devices'], ['obj', 'Objects'], ['set', 'Rules of the game']].map(([k, n]) => `<button class="btn slim ${tab === k ? 'go' : ''}" data-t="${k}">${n}</button>`).join('')}<button class="btn slim grn" data-t="test">Test the game</button><button class="btn slim dark" data-t="undo">Take away what is in front</button><button class="btn slim" data-t="close">Back</button></div>
    ${tab === 'dev' ? `<div class="opts"><label>Number of portals, switches and gates ${pick('channel', nums([1, 2, 3, 4, 5, 6, 7, 8, 9]))}</label><label>Start pad for ${pick('side', [[0, 'everybody'], [1, 'Blue'], [2, 'Red']])}</label><label>Weapon ${pick('weapon', Object.entries(WEAPONS).map(([k, w]) => [k, w.name]))}</label><label>Item ${pick('item', Object.entries(CONSUMABLES).map(([k, w]) => [k, w.name]))}</label><label>Sign <input data-o="text" maxlength="40" value="${esc(opts.text)}"></label></div><div class="grid">${Object.entries(DEVICES).map(([k, [n, t, c]]) => `<button data-place="${k}" style="--c:${c}"><b>${n}</b><small>${t}</small></button>`).join('')}</div>`
    : tab === 'obj' ? `<div class="grid small">${OBJECTS.filter(available).map(n => `<button data-place="o:${n}"><b>${nice(n)}</b></button>`).join('')}</div>` : rules()}
    ${tab === 'set' ? '' : '<p class="dim">A thing is put in front of you at the height of your feet, facing your way. While playing: <kbd>.</kbd> places the last one again, <kbd>,</kbd> takes away what is in front. Walls, floors and ramps you build are part of the island.</p>'}`; el.scrollTop = at;
  };
  /** every change goes through clean(), so the editor can only make what everybody else accepts */
  const set = (k, v) => { const r = { ...S.data.rules, [k]: v }; if (k === 'win') { delete r.goal; if (v === 'ladder' || S.data.rules.win === 'ladder') delete r.kit; if (v === 'ladder') r.kit = []; } S.data.rules = clean({ ...blank(), rules: r }).rules; S.save(); draw(); };
  el.addEventListener('change', e => { const k = e.target.dataset.r, v = e.target.value; if (e.target.dataset.o) { opts[e.target.dataset.o] = v; return; } if (!k) return; if (k === 'name') { S.data.name = clean({ ...blank(), name: v }).name; S.save(); } else { const was = blank().rules[k]; set(k, typeof was === 'boolean' ? !!v : typeof was === 'number' ? +v : v); el.querySelector(`[data-r="${k}"]`)?.focus(); } });
  el.addEventListener('input', e => { if (e.target.dataset.o === 'text') opts.text = e.target.value; });
  el.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' && e.code !== 'Escape') e.stopPropagation(); });
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t, p = b.dataset.place, r = S.data.rules; audio.ui('ui_click'); if (b.dataset.win) { set('win', b.dataset.win); return; }
    if (b.dataset.kit) { const k = b.dataset.kit, L = r.kit.includes(k) ? r.kit.filter(q => q !== k) : [...r.kit, k]; if (L.length <= (r.win === 'ladder' ? 20 : 5)) set('kit', L); return; }
    if (p) { ui.closeSheet(); const kind = DEVICES[p]?.[3]; S.place(p, kind ? opts[kind] : 0); } else if (t === 'close') ui.closeSheet(); else if (t === 'undo') { ui.closeSheet(); S.removeNear(); } else if (t === 'test') { el.querySelector('[data-r=name]')?.blur(); S.save(); ui.closeSheet(); playIsland(ui.app, S.data, false, true); } else { tab = t; el.scrollTop = 0; draw(); }
  };
  ui.open(el, e => { if (e.code === 'Escape') ui.closeSheet(); }); draw();
}
