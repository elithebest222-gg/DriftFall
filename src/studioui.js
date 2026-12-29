// The two screens of Island Studio: in the menu the islands (own, shared, and for admins those that wait for approval), in the editor the tools.
import { CONSUMABLES, WEAPONS } from './config.js';
import { save } from './save.js';
import { h, esc } from './dom.js';
import { audio } from './audio.js';
import { DEVICES, GOALS, LIMIT, OBJECTS, blank, clean, sizeOf } from './islands.js';
import { available } from './studio.js';

export const SLOTS = 5;
const nice = n => n.replace(/_/g, ' ').replace(/(\d)$/, ' $1').replace(/^./, c => c.toUpperCase());
const btn = (a, id, text, cls = '') => `<button class="btn slim ${cls}" data-i="${a}" data-id="${esc(id)}">${text}</button>`;
const STATE = { pending: 'Waiting for an admin', approved: 'Approved: everybody can play it', rejected: 'Not approved' };

/** play an island. edit: the own draft, alone. otherwise with the party, if there is one */
export function playIsland(app, data, edit) {
  const N = app.net, party = N.ready && N.party?.members.length > 1; app.island = { data: clean(data), edit };
  if (party && !edit) { if (N.party.leader !== N.uid) { N.say('The party leader starts the island'); return; } N.go('studio'); } else app.play('studio');
}

/** the menu screen */
export function islandsSheet(lobby) {
  const app = lobby.app, D = app.drafts, el = h('div', 'sheet read islands'); let tab = 'mine', remote = { mine: null, approved: null, pending: null }, admin = false, note = '', sure = '';
  const A = () => app.accounts, online = () => !!(A().cloud && A().me?.online && A().me.in);
  const call = f => A().social(f);
  const load = async what => {
    try {
      if (what === 'approved') remote.approved = A().cloud ? await A().cloud.islands('state', 'approved') : [];
      else if (online()) { if (what === 'mine') { remote.mine = await call((C, s) => C.islands('owner', s.uid, s)); admin = await call((C, s) => C.isAdmin(s)); } else if (what === 'pending') remote.pending = await call((C, s) => C.islands('state', 'pending', s)); }
    } catch (e) { note = e.message; remote[what] = []; } draw();
  };
  const mine = () => {
    const sent = q => remote.mine?.find(r => r.id === q.sent);
    const rows = D.list.map(q => { const r = sent(q); return `<div class="isle"><b>${esc(q.data.name)}<small>${q.data.base === 'deck' ? 'Own deck' : 'On the big island'} · ${q.data.items.length} things · ${q.data.pieces.length} pieces${r ? ` · ${STATE[r.state] || ''}` : ''}</small></b>${btn('edit', q.id, 'Edit', 'go')}${btn('try', q.id, 'Play')}${online() ? btn('send', q.id, r ? 'Send again' : 'Submit') : ''}${btn(sure === q.id ? 'del' : 'sure', q.id, sure === q.id ? 'Delete?' : '&times;', 'dark')}</div>`; }).join('');
    const sharedOnly = (remote.mine || []).filter(r => !D.list.some(q => q.sent === r.id)).map(r => `<div class="isle"><b>${esc(r.name)}<small>Shared from another device · ${STATE[r.state] || ''}</small></b>${btn('copy', r.id, 'Copy here')}${btn('unshare', r.id, 'Take down', 'dark')}</div>`).join('');
    return `<div class="row">${btn('new', 'deck', 'New island on a deck', 'go')}${btn('new', 'island', 'New on the big island')}</div>${rows || '<p class="dim">No island yet. Make one, build on it, then submit it.</p>'}${sharedOnly}<p class="dim">${online() ? `To share an island, submit it. An admin has to approve it before others see it. Changing it and sending again needs a new approval. Up to ${SLOTS} shared islands.` : 'Log in with an online account to submit islands.'}</p>${online() ? `<p class="dim">Your account ID: <b class="sel">${esc(A().me.id.slice(1))}</b></p>` : ''}`;
  };
  const others = (list, review) => !list ? '<p class="dim">Loading</p>' : list.map(r => `<div class="isle"><b>${esc(r.name)}<small>by ${esc(r.author)}</small></b>${btn('play', r.id, review ? 'Look at it' : 'Play', 'go')}${review ? btn('approve', r.id, 'Approve') + btn('reject', r.id, 'Reject', 'dark') : admin ? btn('reject', r.id, 'Take down', 'dark') : ''}</div>`).join('') || `<p class="dim">${review ? 'Nothing is waiting.' : 'No island has been approved yet.'}</p>`;
  const draw = () => {
    if (!el.isConnected && el.childNodes.length) return;
    el.innerHTML = `<h2>Island Studio</h2><div class="row tabs">${[['mine', 'My islands'], ['approved', 'Shared islands'], ...(admin ? [['pending', 'Waiting for approval']] : [])].map(([k, n]) => btn('tab', k, n, tab === k ? 'go' : '')).join('')}</div>${note ? `<p class="err">${esc(note)}</p>` : ''}<div class="isles">${tab === 'mine' ? mine() : others(remote[tab], tab === 'pending')}</div><div class="row">${btn('close', '', 'Close')}</div>`;
  };
  const submit = async q => {
    if (sizeOf(q.data) > LIMIT.bytes) throw new Error('This island is too big to share'); if (!q.data.items.length && !q.data.pieces.length) throw new Error('Build something first');
    const uid = A().me.id.slice(1), taken = new Set((remote.mine || []).map(r => r.id)); let id = q.sent && q.sent.startsWith(uid + '_') ? q.sent : ''; for (let k = 0; !id && k < SLOTS; k++) if (!taken.has(`${uid}_${k}`)) id = `${uid}_${k}`; if (!id) throw new Error(`You already share ${SLOTS} islands. Take one down first`);
    await call(async (C, s, me) => { await C.claim(s, me.name); await C.shareIsland(s, id, me.name, q.data.name, JSON.stringify(q.data)); }); q.sent = id; D.keep(); note = 'Sent. An admin has to approve it'; await load('mine');
  };
  const find = id => [...(remote.approved || []), ...(remote.pending || []), ...(remote.mine || [])].find(r => r.id === id);
  const parse = r => { let d; try { d = clean(JSON.parse(r.data)); } catch { d = null; } if (!d) throw new Error('This island is damaged'); return d; };
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-i]'); if (!b || b.disabled) return; e.stopPropagation(); const a = b.dataset.i, id = b.dataset.id, q = D.find(id), r = find(id); audio.ui('ui_click'); note = ''; if (a !== 'sure') sure = '';
    try {
      if (a === 'close') lobby.close();
      else if (a === 'tab') { tab = id; draw(); await load(id === 'mine' ? 'mine' : id); }
      else if (a === 'new') { const n = D.add(blank(id)); if (!n) throw new Error(`At most ${LIMIT.drafts} islands. Delete one first`); lobby.close(); playIsland(app, n.data, true); }
      else if (a === 'edit') { D.open = q.id; D.keep(); lobby.close(); playIsland(app, q.data, true); }
      else if (a === 'try') { lobby.close(); playIsland(app, q.data, false); }
      else if (a === 'sure') { sure = id; draw(); } else if (a === 'del') { D.remove(id); draw(); }
      else if (a === 'send') { b.disabled = true; await submit(q); }
      else if (a === 'copy') { D.add(parse(r)).sent = r.id; D.keep(); draw(); }
      else if (a === 'unshare') { await call((C, s) => C.dropIsland(s, id)); await load('mine'); }
      else if (a === 'play') { const d = parse(r); lobby.close(); playIsland(app, d, false); }
      else if (a === 'approve' || a === 'reject') { b.disabled = true; await call((C, s) => C.reviewIsland(s, r, a === 'approve' ? 'approved' : 'rejected')); await load('pending'); await load('approved'); }
    } catch (x) { note = x.code === 'conflict' ? 'The island was changed meanwhile. Look at it again' : x.message; if (x.code === 'conflict') await load(tab); draw(); }
  });
  draw(); queueMicrotask(() => { load('mine'); load('approved'); }); lobby.modal(el); return el;
}

/** the tools of the editor, opened from the inventory */
export function toolsSheet(ui) {
  const g = ui.g, S = g.studio, el = h('div', 'sheet isletools'); let tab = 'dev';
  const opts = { channel: 1, weapon: 'ar', item: Object.keys(CONSUMABLES)[0], text: 'Welcome' }, pick = (k, list) => `<select data-o="${k}">${list.map(([v, n]) => `<option value="${v}" ${opts[k] == v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const draw = () => {
    const d = S.data; el.innerHTML = `<h2>Island tools</h2><div class="row">${[['dev', 'Devices'], ['obj', 'Objects'], ['set', 'Island']].map(([k, n]) => `<button class="btn slim ${tab === k ? 'go' : ''}" data-t="${k}">${n}</button>`).join('')}<button class="btn slim dark" data-t="undo">Take away what is in front</button><button class="btn slim" data-t="close">Back</button></div>
    ${tab === 'dev' ? `<div class="opts"><label>Portal number ${pick('channel', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => [n, n]))}</label><label>Weapon ${pick('weapon', Object.entries(WEAPONS).map(([k, w]) => [k, w.name]))}</label><label>Item ${pick('item', Object.entries(CONSUMABLES).map(([k, w]) => [k, w.name]))}</label><label>Sign <input data-o="text" maxlength="40" value="${esc(opts.text)}"></label></div><div class="grid">${Object.entries(DEVICES).map(([k, [n, t, c]]) => `<button data-place="${k}" style="--c:${c}"><b>${n}</b><small>${t}</small></button>`).join('')}</div>`
    : tab === 'obj' ? `<div class="grid small">${OBJECTS.filter(available).map(n => `<button data-place="o:${n}"><b>${nice(n)}</b></button>`).join('')}</div>`
    : `<div class="opts"><label>Name <input data-o="name" maxlength="${LIMIT.name}" value="${esc(d.name)}"></label><label>Goal <select data-o="win">${Object.entries(GOALS).map(([k, n]) => `<option value="${k}" ${d.rules.win === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Players may build <select data-o="build"><option value="1" ${d.rules.build ? 'selected' : ''}>Yes</option><option value="" ${d.rules.build ? '' : 'selected'}>No</option></select></label></div><p class="dim">${d.items.length} of ${LIMIT.items} things, ${Math.round(sizeOf(S.snapshot()) / LIMIT.bytes * 100)}% full. Everything is saved by itself.</p>`}
    <p class="dim">A thing is put in front of you at the height of your feet, facing your way. While playing: <kbd>.</kbd> places the last one again, <kbd>,</kbd> takes away what is in front. Walls, floors and ramps you build are part of the island.</p>`;
  };
  el.addEventListener('change', e => { const k = e.target.dataset.o, v = e.target.value; if (!k) return; if (k === 'name') S.data.name = clean({ ...blank(), name: v }).name; else if (k === 'win') S.data.rules.win = v; else if (k === 'build') S.data.rules.build = !!v; else { opts[k] = v; return; } S.save(); });
  el.addEventListener('input', e => { if (e.target.dataset.o === 'text') opts.text = e.target.value; });
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t, p = b.dataset.place; audio.ui('ui_click'); if (p) { ui.closeSheet(); const kind = DEVICES[p]?.[3]; S.place(p, kind ? opts[kind] : 0); } else if (t === 'close') ui.closeSheet(); else if (t === 'undo') { ui.closeSheet(); S.removeNear(); } else { tab = t; draw(); } };
  ui.open(el, e => { if (e.code === 'Escape') ui.closeSheet(); }); draw();
}
