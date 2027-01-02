// The Social panel at the right edge, in the lobby and in a match: who is in the party, the microphone, chat, joining friends and everything about the voice.
import { FRIENDS, MODES, SIDES, TEAM_COLORS, skinNo } from './config.js';
import { save, persist } from './save.js';
import { nick } from './pages.js';
import { flag, flagOf } from './banners.js';
import { img } from './thumbs.js';
import { keyLabel } from './input.js';
import { rankAt } from './ranks.js';
import { audio } from './audio.js';
import { EAR, MIC, NOEAR, NOMIC, SAYS } from './comms.js';
import { canTalk, gateOf } from './net/voice.js';
import { ICON, esc, h } from './dom.js';

const BUBBLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 3h13a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9l-5 4v-4H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path fill="currentColor" d="M20 8.500h1a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2v3.500L16.500 19H11l3-3h4a2 2 0 0 0 2-2z"/></svg>';
const BUDDY = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="4.500" fill="currentColor"/><path fill="currentColor" d="M1 22c0-6 3.500-9 8-9s8 3 8 9z"/><path d="M19 6v8M15 10h8" stroke="currentColor" stroke-width="2.600"/></svg>';
const TABS = [['social', 'Social', ICON.pals], ['friends', 'Friends', BUDDY], ['chat', 'Chat', BUBBLE], ['join', 'Join a friend', ICON.plus], ['voice', 'Voice settings', ICON.tune]], big = v => Math.min(1, v * 7);
export class Social {
  constructor(app) { this.app = app; this.at = null; this.el = null; this.more = null; this.mics = []; app.net.listen(() => this.renew()); }
  get comms() { return this.app.comms; }
  open(tab = 'social') {
    const A = this.app, g = A.game, el = h('div', 'drawer social'); if (g) A.ui.open(el, e => this.key(e)); else { if (!A.lobby) return; A.lobby.modal(el, 'side').redraw = () => this.renew(); } if (g) A.ui.sheet.classList.add('side'); this.el = el; this.tab(tab);
    el.addEventListener('click', e => this.click(e)); el.addEventListener('input', e => this.slide(e.target)); el.addEventListener('change', e => { if (e.target.dataset.set === 'micId') { save.settings.micId = e.target.value; persist(); this.comms.renew(); } });
    el.addEventListener('submit', e => { e.preventDefault(); const i = el.querySelector('#sayit'); this.comms.say(i.value); i.value = ''; });
    el.addEventListener('keydown', e => { if (e.target.id === 'code' && e.key === 'Enter') A.lobby?.act('join'); if (e.target.id === 'fname' && e.key === 'Enter') this.addFriend(); if (g && e.target.tagName !== 'INPUT') return; e.stopPropagation(); this.key(e); }); el.addEventListener('keyup', e => { if (A.input.is(e.code, 'talk')) this.comms.press(false); }); el.tabIndex = -1; el.focus({ preventScroll: true });
  }
  close() { this.app.game ? this.app.ui.closeSheet() : this.app.lobby?.close(); }
  /** the panel has the keys while it is open: escape closes it, the talk key talks */
  key(e) { if (e.code === 'Escape') { e.preventDefault(); this.close(); } else if (!e.repeat && !/^(INPUT|SELECT)$/.test(e.target?.tagName || '') && this.app.input.is(e.code, 'talk')) this.comms.press(true); }
  tab(t) { this.at = t; if (t === 'voice') this.list(); if (this.comms.testing) this.comms.test(false); this.was = ''; this.renew(); if (t === 'chat') this.el.querySelector('#sayit')?.focus(); }
  async list() { try { this.mics = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.label && d.deviceId); } catch { this.mics = []; } this.renew(); }

  // ---------------------------------------------------------------- what it looks like
  html() {
    const c = this.comms, t = this.at, N = this.app.net, many = N.party?.members.length > 1;
    return `<nav class="stabs"><span class="me2">${img('outfit', save.look.outfit)}<i class="dot"></i></span>${TABS.map(([k, n, i]) => `<button data-s="${k}" class="${t === k ? 'on' : ''}" aria-label="${n}" title="${n}">${i}${k === 'chat' && c.fresh ? `<i>${Math.min(9, c.fresh)}</i>` : ''}${k === 'friends' && this.app.friends.news ? `<i>${Math.min(9, this.app.friends.news)}</i>` : ''}</button>`).join('')}${many && !this.app.game ? `<button data-a="unparty" aria-label="Leave the party" title="Leave the party">${ICON.exit}</button>` : ''}<button data-s="shut" aria-label="Close" title="Close">${ICON.x}</button></nav><h2>${TABS.find(q => q[0] === t)[1]}</h2>${this[t + 'Tab']()}`;
  }
  /** the big buttons for the microphone and the ears */
  buttons() {
    const c = this.comms, S = save.settings, free = c.handsfree, on = S.voice && !c.deaf && (free ? c.live : c.held), n = c.party.length - 1, me = c.party.find(m => m.me)?.at, side = me ? c.party.filter(m => !m.me && m.at?.id === me.id && m.at.t === me.t).length : 0, pals = k => k > 0 ? `${k} friend${k > 1 ? 's' : ''}` : 'Just you', key = `<kbd>${esc(keyLabel('talk'))}</kbd>`, card = (k, name, sub) => `<button data-s="to" data-v="${k}" class="${S.talkTo === k ? 'on' : ''}" aria-pressed="${S.talkTo === k}"><b>${name}</b><small>${sub}</small></button>`;
    return `<div class="chan">${card('party', 'Party chat', pals(n))}${card('team', 'Team chat', me ? pals(side) : 'Not in a game yet')}</div><div class="vbtn"><button data-s="mic" class="bigmic ${on ? 'on' : 'cut'}" aria-pressed="${!!on}" aria-label="${on ? 'Switch the microphone off' : 'Switch the microphone on'}">${on ? MIC : NOMIC}</button><button data-s="deaf" class="${c.deaf ? 'cut' : ''}" aria-pressed="${c.deaf}" aria-label="${c.deaf ? 'Hear your friends again' : 'Hear nobody'}">${c.deaf ? NOEAR : EAR}</button><button data-s="voice" aria-label="Voice settings">•••</button></div>
      <p class="vst">${!canTalk() ? 'This browser cannot send your voice. Chrome can' : !S.voice ? 'Voice is switched off. The microphone button switches it on' : c.deaf ? 'You hear nobody, and nobody hears you' : free ? c.live ? `Open mic: just talk. ${key} mutes you` : `You are muted. Click the microphone or press ${key}` : `Hold ${key} to talk`}</p>`;
  }
  row(m, i, more = '', extra = '') { const c = this.comms, on = m.mic === 1 || (m.mic === 2 && m.says); return `<div class="p" data-uid="${esc(m.uid)}"><span class="me2" style="--t:${m.color}">${img('outfit', m.outfit)}${m.ai ? '' : '<i class="dot"></i>'}</span><b>${m.look ? flag(flagOf(m.look, m.name)) : ''}${esc(m.name)}${m.lead ? ICON.crown : ''}${m.me ? '<em>YOU</em>' : ''}<small>${m.sub}</small></b>${more}${m.ai ? '' : `<u class="says">${SAYS}</u><${m.me ? 'span' : 'button data-s="more"'} class="mc ${m.off || !on && m.mic !== 2 ? 'cut' : ''}" aria-label="${m.off ? 'Muted by you' : m.mic ? 'Microphone on' : 'Microphone off'}">${m.deaf ? NOEAR : m.off || !m.mic ? NOMIC : MIC}</${m.me ? 'span' : 'button'}>`}</div>${extra}`; }
  socialTab() {
    const A = this.app, N = A.net, P = N.party, c = this.comms, S = save.settings, L = A.lobby, M = MODES[P?.mode], many = N.ready && P?.members.length > 1, boss = P?.leader === N.uid, where = m => m.at || m.busy ? 'In a match' : M ? `In the lobby · ${M.name}` : 'In the lobby', mine = P?.members.find(m => m.me);
    const side = (uid, on, may) => A.game || !many || !M?.versus ? '' : `<span class="sides">${SIDES.map((s, t) => `<button data-a="side" data-uid="${esc(uid)}" data-to="${t}" class="${on === t ? 'on' : ''}" style="--t:${s.color}" ${may ? '' : 'disabled'} aria-pressed="${on === t}">${s.name}</button>`).join('')}</span>`;
    const me = this.row({ uid: N.uid || 'me', name: L ? nick(L) : save.name, outfit: save.look.outfit, look: save.look, me: true, color: TEAM_COLORS[0], lead: many && boss, sub: A.game ? esc(A.game.mode.name) : MODES[save.mode]?.name || '', mic: !S.voice || c.deaf ? 0 : c.handsfree ? +c.live : 2, deaf: c.deaf }, 0, side(N.uid, mine?.side, true));
    const others = (P?.members || []).map((m, i) => m.me ? '' : this.row({ ...m, outfit: m.look.outfit, color: TEAM_COLORS[i % 4], lead: m.leader, off: c.muted.has(m.uid), sub: where(m) + (M?.ranked ? ` · ${rankAt(m.rank).name}` : '') }, i, side(m.uid, m.side, boss), this.more === m.uid ? `<div class="mix"><button class="btn slim dark" data-s="mute" data-uid="${esc(m.uid)}">${c.muted.has(m.uid) ? 'Hear again' : 'Mute'}</button><input type="range" min="0" max="2" step=".1" value="${c.vols.get(m.uid) ?? 1}" data-vol="${esc(m.uid)}" id="vol" aria-label="Volume of ${esc(m.name)}"></div>` : '')).join('');
    const ai = N.ready || A.game ? '' : save.party.map(id => FRIENDS.findIndex(f => f.id === id)).filter(i => i >= 0).map((i, k) => this.row({ uid: FRIENDS[i].id, name: FRIENDS[i].name, outfit: skinNo(i), ai: true, color: TEAM_COLORS[k + 1], sub: 'AI teammate' }, k + 1, `<button class="btn slim dark" data-friend="${FRIENDS[i].id}">Remove</button>`)).join('');
    const what = !many || A.game ? '' : `<p class="what"><b>${M ? M.name : 'No mode yet'}</b>${!M ? 'The leader picks a mode' : M.versus ? 'Pick a side each. Friends on different sides play against each other, AI players fill the rest' : M.friends ? 'Everybody plays together and nobody can hurt a friend' : P.members.length > M.team ? `Too many for one team of ${M.team}, so you are split up inside the same match` : 'You play as one team'}</p>`;
    const party = A.game ? '' : N.ready ? P?.code ? `<p class="code"><small>Your party code</small><b>${P.code}</b><button class="btn slim" data-a="copy">Copy</button></p>` : '<button class="btn grn" data-a="mkparty">Create a party</button><p class="dim">You get a code. Friends type it in on the same page, then you can talk.</p>' : `<h3 class="sub">AI teammates</h3><div class="ai">${FRIENDS.filter(f => !save.party.includes(f.id)).map(f => `<button data-friend="${f.id}" title="${f.note}" ${save.party.length >= 3 ? 'disabled' : ''}>${img('outfit', skinNo(FRIENDS.indexOf(f)))}<span>${f.name}</span></button>`).join('')}</div><p class="dim">They join you in Duos, Trios, Squads and Red vs Blue. Go online to play and talk with friends.</p>`;
    const come = A.game || !N.ready || many ? '' : `<h3 class="sub">Join a friend</h3>${this.field()}`;
    return `${this.buttons()}<div class="squad">${me}</div>${what}<details class="grp" open><summary>${ai ? 'Teammates' : 'In your party'} <i>${ai ? save.party.length : Math.max(0, c.party.length - 1)}</i></summary><div class="squad">${others || ai || '<p class="dim">Nobody yet.</p>'}</div></details>${party}${come}`;
  }
  friendsTab() {
    const A = this.app, N = A.net, F = A.friends, why = F.blocked;
    if (why) return `<p class="dim">${{ setup: 'Friends need online accounts, and this page has none set up (ACCOUNTS.md).', guest: 'Log in or make an account to add friends. They are saved with your account.', local: 'This account is only kept in this browser. Save it online to add friends.', gone: 'Log in again to see your friends.' }[why]}</p>${why === 'setup' ? '' : '<button class="btn grn" data-a="account">Account</button>'}`;
    const btn = (op, uid, text, cls = 'dark') => `<button class="btn slim ${cls}" data-s="fr" data-v="${op}" data-uid2="${esc(uid)}">${text}</button>`, row = (f, sub, more) => `<div class="p"><span class="me2">${img('outfit', F.status(f.uid).outfit || 'default')}</span><b>${esc(f.name)}<small>${sub}</small></b>${more}</div>`;
    const asks = F.asks.map(f => row(f, 'Wants to be your friend', btn('accept', f.uid, 'Accept', 'go') + btn('remove', f.uid, 'No'))).join('');
    const list = [...F.list].sort((a, b) => !!F.status(b.uid).on - !!F.status(a.uid).on || a.name.localeCompare(b.name)).map(f => {
      if (f.state === 'sent') return row(f, 'Request not answered yet', btn('remove', f.uid, 'Cancel'));
      const s = F.status(f.uid), inv = F.invited(f.uid), mine = s.party && s.party === N.party?.code, here = !A.game && N.ready;
      return row(f, inv ? 'Invites you' : mine ? 'In your party' : s.on ? s.busy ? 'In a match' : 'Online' : s.on === false ? 'Offline' : 'Friend', `${here && inv ? btn('join', f.uid, 'Accept', 'go') : here && s.on && !mine ? btn('invite', f.uid, 'Invite', 'go') + btn('join', f.uid, 'Join') : ''}${btn(this.gone === f.uid ? 'remove' : 'sure', f.uid, this.gone === f.uid ? 'Remove?' : '&times;')}`);
    }).join('');
    return `<div class="join"><input type="text" id="fname" maxlength="14" placeholder="Account name" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Account name of the player to add"><button class="btn go" data-s="fr" data-v="add">Add</button></div><p class="dim">Your name is <b>${esc(A.accounts.me.name)}</b>.</p>${F.error ? `<p class="dim">${esc(F.error)}</p>` : ''}${asks ? `<h3 class="sub">Requests</h3><div class="squad">${asks}</div>` : ''}<h3 class="sub">Your friends</h3><div class="squad">${list || `<p class="dim">${F.all ? 'Nobody yet.' : 'Loading'}</p>`}</div>`;
  }
  async addFriend() { const i = this.el?.querySelector('#fname'); if (!i?.value.trim()) return; const v = i.value; i.value = ''; if (!await this.app.friends.add(v)) { const j = this.el?.querySelector('#fname'); if (j && !j.value) j.value = v; } }
  friend(op, uid) {
    const F = this.app.friends; audio.ui(op === 'remove' ? 'ui_off' : 'ui_click'); this.gone = op === 'sure' ? uid : '';
    if (op === 'add') this.addFriend(); else if (op !== 'sure') F[op](uid);
  }
  chatTab() { const c = this.comms; c.fresh = 0; return `<div class="chatbox">${c.lines.length ? c.lines.map(l => `<p><b style="color:${l.color}">${esc(l.name)}</b> ${esc(l.text)}</p>`).join('') : `<p class="dim">${c.friends ? 'Nothing written yet.' : 'The chat is for friends in your party.'}</p>`}</div>${save.settings.chat ? c.friends ? '<form class="join"><input type="text" id="sayit" maxlength="120" placeholder="Write to your party" autocomplete="off" spellcheck="false" aria-label="Message to your party"><button class="btn go">Send</button></form>' : '' : '<p class="dim">The chat is switched off: Settings, Audio.</p>'}`; }
  /** where the code of a friend is typed in */
  field() { return '<div class="join"><input type="text" id="code" maxlength="6" placeholder="Code" autocomplete="off" spellcheck="false" aria-label="Party code"><button class="btn go" data-a="join">Join</button></div>'; }
  joinTab() {
    const A = this.app, N = A.net, P = N.party; if (A.game) return '<p class="dim">You can join a friend from the lobby.</p>'; if (!N.ready) return `<p class="dim">You are offline.</p><button class="btn grn" data-a="net">Go online</button>`;
    return `<p class="dim">Type the party code of your friend.</p>${this.field()}<h3 class="sub">Or let them come to you</h3>${P?.code ? `<p class="code"><small>Your party code</small><b>${P.code}</b><button class="btn slim" data-a="copy">Copy</button></p>` : '<button class="btn grn" data-a="mkparty">Create a party</button>'}<p class="dim">Friends open the same page, press Party and type this code. The leader picks any mode and starts the match.</p>`;
  }
  voiceTab() {
    const S = save.settings, c = this.comms, seg = (k, o) => `<div class="seg" role="group">${o.map(([v, n]) => `<button data-s="set" data-k="${k}" data-v="${v}" class="${S[k] === v ? 'on' : ''}" aria-pressed="${S[k] === v}">${n}</button>`).join('')}</div>`, bar = (k, n, a, b, s) => `<label class="lb">${n}<input type="range" id="r_${k}" min="${a}" max="${b}" step="${s}" value="${S[k]}" data-set="${k}"></label>`;
    return `${this.buttons()}<div class="lb">Microphone</div>${seg('talkMode', [['open', 'Open mic'], ['hold', 'Hold a key']])}<p class="dim">${c.handsfree ? 'Nothing to hold: switch the microphone on once and talk. It only sends while you speak.' : `It only listens while you hold ${esc(keyLabel('talk'))}.`}</p>
      ${c.handsfree ? `${bar('micGate', 'Speak louder than the white line', 0, 1, .05)}<div class="meter"><i></i><u></u></div>` : '<div class="meter"><i></i></div>'}<button class="btn ${c.testing ? 'bad' : ''}" data-s="test">${c.testing ? 'Stop the test' : 'Hear yourself'}</button><p class="dim">${c.testing ? 'Say something. Only you hear it.' : 'Tests the microphone. Nobody else hears it. Headphones work best.'}</p>
      <label class="lb">Which microphone<select data-set="micId" id="micsel"><option value="">Standard</option>${this.mics.map(m => `<option value="${esc(m.deviceId)}" ${m.deviceId === S.micId ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></label>${bar('voiceVol', 'How loud your friends are', 0, 2, .1)}<div class="lb">Voice chat</div>${seg('voice', [[true, 'On'], [false, 'Off']]).replaceAll('data-k="voice"', 'data-k="voice" data-flag')}<p class="dim">Only friends in your party can hear you. Nothing is recorded. Your computers are connected directly.</p>`;
  }

  // ---------------------------------------------------------------- keeping it up to date
  /** draws it again if something is different. what somebody is typing stays, and a slider that is being moved is left alone */
  renew() {
    const el = this.el; if (!el) return; if (!el.isConnected) { this.el = null; this.at = null; if (this.comms.testing) this.comms.test(false); return; } if (document.activeElement?.type === 'range' && el.contains(document.activeElement) && this.sliding > performance.now()) return; const t = this.html(); if (t === this.was) return; this.was = t;
    const old = el.contains(document.activeElement) && document.activeElement, id = old?.id, sel = old?.selectionStart, inner = old && !id, top = el.scrollTop, keep = [...el.querySelectorAll('input[type=text]')].map(i => [i.id, i.value]), shut = el.querySelector('details') && !el.querySelector('details').open; el.innerHTML = t; for (const [k, v] of keep) { const i = v && el.querySelector('#' + k); if (i) i.value = v; } if (shut) el.querySelector('details')?.removeAttribute('open'); if (id) { const i = el.querySelector('#' + id); i?.focus({ preventScroll: true }); if (i?.type === 'text') i.setSelectionRange(sel, sel); } else if (inner) el.focus({ preventScroll: true }); el.scrollTop = top; const b = el.querySelector('.chatbox'); if (b) b.scrollTop = 1e6; this.tick();
  }
  /** five times a second: who talks, and how loud the microphone is */
  tick() {
    const el = this.el; if (!el) return; if (!el.isConnected) { this.renew(); return; } if (this.at === 'friends') this.app.friends.watch(); this.renew(); const c = this.comms, uid = this.app.net.uid || 'me'; for (const r of el.querySelectorAll('.p[data-uid]')) { const on = r.dataset.uid === uid ? c.talking : c.talks(r.dataset.uid); if (r.classList.contains('says') !== on) r.classList.toggle('says', on); }
    const b = el.querySelector('.bigmic'), m = el.querySelector('.meter'), v = big(c.mic.level); b?.style.setProperty('--v', v.toFixed(2)); b?.classList.toggle('hot', c.talking); if (m) { m.style.setProperty('--v', v.toFixed(3)); m.style.setProperty('--g', big(gateOf(save.settings.micGate)).toFixed(3)); }
  }
  slide(i) { const d = i.dataset; this.sliding = performance.now() + 700; if (d.vol) this.comms.volume(d.vol, +i.value); else if (i.type === 'range' && d.set) { save.settings[d.set] = +i.value; persist(); this.comms.renew(); } }
  click(e) {
    const b = e.target.closest('button'), d = b?.dataset, A = this.app, c = this.comms, S = save.settings; if (!b || b.disabled) return; if (d.s === undefined) { if (A.lobby && (d.a || d.friend)) { A.lobby.click(e); this.renew(); } return; }
    if (d.s === 'shut') { audio.ui('ui_back'); this.close(); return; } if (TABS.some(t => t[0] === d.s)) { audio.ui('ui_tab'); this.tab(d.s); return; }
    if (d.s === 'mic') { if (!S.voice) { S.voice = true; persist(); } if (!c.handsfree) { S.talkMode = 'open'; persist(); } c.toggle(true); } else if (d.s === 'deaf') c.deafen(); else if (d.s === 'test') { audio.ui('ui_click'); c.test(!c.testing); } else if (d.s === 'to') { audio.ui('ui_pick'); S.talkTo = d.v; persist(); }
    else if (d.s === 'set') { audio.ui('ui_pick'); S[d.k] = d.flag === undefined ? d.v : d.v === 'true'; if (d.k === 'talkMode') { c.live = c.held = false; } persist(); c.renew(); } else if (d.s === 'more') { audio.ui('ui_click'); const u = b.closest('[data-uid]').dataset.uid; this.more = this.more === u ? null : u; } else if (d.s === 'mute') { audio.ui('ui_click'); c.mute(d.uid); } else if (d.s === 'fr') this.friend(d.v, d.uid2);
    if (this.el?.isConnected) this.renew(); c.draw();
  }
}
