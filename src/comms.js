// Talking to the friends in the party: written (chat) and spoken (an open microphone, or a key to hold). In the lobby and in every match, also when friends play on different sides.
// Only people who came in with the party code hear or read each other, strangers in the same match never do.
import { save } from './save.js';
import { TEAM_COLORS } from './config.js';
import { cleanText } from './net/wire.js';
import { Mic, Voice, canTalk, gateOf, mouth } from './net/voice.js';
import { keyLabel } from './input.js';
import { audio } from './audio.js';
import { esc, h, htm, vis } from './dom.js';

export const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a3.500 3.500 0 0 1 3.500 3.500v6a3.500 3.500 0 0 1-7 0v-6A3.500 3.500 0 0 1 12 2zM5 10.500h2v1a5 5 0 0 0 10 0v-1h2v1a7 7 0 0 1-6 6.900V22h-2v-3.600a7 7 0 0 1-6-6.900z"/></svg>', EAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 3a9 9 0 0 0-9 9v7a2 2 0 0 0 2 2h3v-8H5.500v-1a6.500 6.500 0 0 1 13 0v1H16v8h3a2 2 0 0 0 2-2v-7a9 9 0 0 0-9-9z"/></svg>';
/** the same sign, crossed out */
const cross = s => s.replace('</svg>', '<path class="cut" d="M3.500 3.500l17 17" fill="none" stroke-width="5.500"/><path class="bar" d="M3.500 3.500l17 17" fill="none" stroke-width="2.600" stroke-linecap="round"/></svg>');
export const NOMIC = cross(MIC), NOEAR = cross(EAR), SAYS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M2 8.500h4.500L13 3v18l-6.500-5.500H2z"/><path d="M16 8.500q2 3.500 0 7M19 5.500q4 6.500 0 13" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round"/></svg>';
const STAY = 11000, KEEP = 40, HEARD = 420, NOBODY = 'Chat and voice are for friends in your party. In the lobby: Party, then share the code';
export class Comms {
  constructor(app) {
    this.app = app; this.lines = []; this.muted = new Set(); this.vols = new Map(); this.voices = new Map(); this.typing = false; this.live = this.held = this.deaf = this.testing = false; this.fresh = 0; this.faced = new Set(); this.sent = 0;   // live: the open microphone is on. it starts switched off on every visit
    this.mic = new Mic(d => this.speak(d)); this.mic.gone = () => { this.live = this.held = false; this.note('The microphone was unplugged or switched off'); this.draw(); };
    const b = this.box = h('div', 'comms', `<div class="talkers"></div><div class="chatlog" role="log" aria-live="polite"></div><form class="chatin" autocomplete="off"><input type="text" id="say" maxlength="120" placeholder="Write to your party" aria-label="Message to your party" autocomplete="off" spellcheck="false"><button class="btn slim" aria-label="Send">Send</button></form>`); [this.who, this.log, this.form] = b.children; this.input = this.form.firstChild; document.body.append(b);
    this.form.addEventListener('submit', e => { e.preventDefault(); this.say(this.input.value); this.input.value = ''; if (app.game) this.close(); }); this.input.addEventListener('blur', () => { if (this.typing) this.close(false); });
    this.input.addEventListener('keydown', e => { if (e.code === 'Escape') { e.preventDefault(); this.input.value = ''; app.game ? this.close() : this.input.blur(); } if (e.repeat && e.code === 'Enter') e.preventDefault(); e.stopPropagation(); }); this.input.addEventListener('keyup', e => e.stopPropagation());
    // the lobby has no game loop that reads the keys
    const lobby = e => !app.game && !app.busy && app.lobby && !app.lobby.sheet && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey; addEventListener('keydown', e => { if (e.repeat || !lobby(e)) return; if (app.input.is(e.code, 'talk')) { if (this.friends) this.press(true); } else if (app.input.is(e.code, 'chat') && e.target.tagName !== 'BUTTON' && this.friends) { e.preventDefault(); this.draw(); this.input.focus(); } });
    addEventListener('keyup', e => { if (!app.game && app.input.is(e.code, 'talk')) this.press(false); }); addEventListener('blur', () => this.press(false)); app.net.listen(() => this.draw()); setInterval(() => this.tick(), 200); this.draw();
  }
  get party() { return this.app.net.party?.members || []; }
  /** is there anybody to talk to? */
  get friends() { return this.party.length > 1; }
  member(uid) { const i = this.party.findIndex(m => m.uid === uid); return i < 0 ? null : { ...this.party[i], color: TEAM_COLORS[i % 4] }; }
  note(t) { this.app.game ? this.app.ui.toast(t) : this.app.net.say(t); }

  // ---------------------------------------------------------------- written
  /** in a match: called for every frame before anything else reads the keys. true: they belong to the chat */
  keys(i) { if (this.typing) return true; if (this.handsfree) { if (i.hit('talk')) this.toggle(); } else this.press(i.down('talk')); if (i.hit('chat')) this.open(); return this.typing; }
  open() {
    if (!save.settings.chat) { this.note('The chat is switched off: Settings, Audio'); return; } if (!this.friends) { this.note(NOBODY); return; } const i = this.app.input; this.press(false); this.typing = true; i.clear(); i.enabled = false; this.draw(); this.input.value = ''; this.input.focus();
  }
  /** resume: the keys go back to the game */
  close(resume = true) { if (!this.typing) return; this.typing = false; this.input.blur(); this.draw(); const { input: i, ui, game } = this.app; if (game && !ui.modal && !this.app.busy) { i.clear(); i.enabled = true; if (resume) i.lock(); } }
  say(t) { const text = cleanText(t); if (!text) return; if (!this.friends) { this.note(NOBODY); return; } this.app.net.send({ t: 'say', text }); this.add(this.app.net.uid, text); }
  add(uid, text) { const m = this.member(uid); if (!m) return; this.lines.push({ name: m.me ? 'You' : m.name, color: m.color, text, at: performance.now() }); if (this.lines.length > KEEP) this.lines.shift(); if (!m.me) this.fresh++; this.draw(); this.app.social?.renew(); }
  /** a friend has written. what comes from another browser is cleaned once more here */
  hear(m) { if (!save.settings.chat || this.muted.has(m.uid) || m.uid === this.app.net.uid) return; const text = cleanText(m.text); if (!text || !this.member(m.uid)) return; this.add(m.uid, text); audio.play('mark_off', { fixed: true, vol: .5 }); }

  // ---------------------------------------------------------------- spoken
  /** open: the microphone stays on and hears by itself when somebody speaks. otherwise a key has to be held */
  get handsfree() { return save.settings.talkMode === 'open'; }
  /** what the microphone should do right now: 0 nothing, 1 send everything, 2 send while somebody speaks */
  get wish() { if (this.testing) return 2; if (!save.settings.voice || this.deaf || !this.friends) return 0; return this.handsfree ? this.live ? 2 : 0 : this.held ? 1 : 0; }
  /** are others hearing something right now? */
  get talking() { return !this.testing && (this.mic.mode === 1 || (this.mic.mode === 2 && this.mic.speaking)); }
  /** the talk key goes down or up */
  press(down) { if (down === !!this.down) return; this.down = down; if (this.handsfree) { if (down) this.toggle(); return; } this.hold(down); }
  hold(on) { if (on === this.held) return; if (!on) { this.held = false; audio.ui('ui_off'); this.renew(); this.draw(); return; } if (this.refused || !this.able()) return; this.held = true; audio.ui('ui_on'); this.renew(true); this.draw(); }
  /** why it does not work, if it does not. early: also before anybody else is in the party */
  able(early) {
    const no = t => { this.refused = true; setTimeout(() => { this.refused = false; }, 1500); audio.ui('ui_error'); this.note(t); return false; }; if (!save.settings.voice) return no('Voice is switched off: Settings, Audio'); if (!this.friends && !early) return no(NOBODY); return canTalk() || no('This browser cannot send your voice. Chrome can');
  }
  /** the open microphone on or off. early: from the social panel, where it can be switched on before a friend comes */
  toggle(early) { if (this.live) { this.live = false; audio.ui('ui_off'); this.renew(); this.draw(); return; } if (!this.able(early)) return; this.deaf = false; this.live = true; audio.ui('ui_on'); this.renew(true, early); this.draw(); }
  /** hear nobody. then nobody hears you either, and afterwards everything is as it was */
  deafen(on = !this.deaf) { if (on === this.deaf) return; this.deaf = on; audio.ui(on ? 'ui_off' : 'ui_on'); if (on) { this.was = this.live; this.live = this.held = false; for (const v of this.voices.values()) v.close(); this.voices.clear(); } else if (this.was) this.live = true; this.renew(); this.draw(); }
  /** hear yourself, to find out whether the microphone works. nobody else hears it */
  test(on) { if (on === this.testing || (on && !canTalk())) return; this.testing = on; if (!on) { this.echo?.close(); this.echo = null; } this.renew(on); }
  /** brings the microphone in line with what is wanted. asked: somebody has just pressed something, so a question may be asked */
  async renew(asked, early) {
    const S = save.settings, M = this.mic; if (this.handsfree) this.held = false; else this.live = false; M.tune(gateOf(S.micGate)); if (M.device !== S.micId) { M.device = S.micId; if (M.stream) M.close(); } const w = this.wish; if (M.mode !== w) M.set(w); if (M.stream || M.opening || this.asking || !(w || (early && this.live))) return;
    this.asking = true; const s = await Mic.asked(); this.asking = false; if (!this.wish && !(early && this.live)) return; if (s === 'granted' || this.allowed) M.open().then(() => { this.allowed = true; M.idle(); }, e => this.failed(e)); else if (s === 'denied') this.failed({ name: 'NotAllowedError' }); else if (asked) this.ask(); else { this.live = false; this.draw(); }
  }
  failed(e) { if (e.message === 'stopped') return; this.live = this.held = this.testing = false; this.mic.set(0); this.draw(); audio.ui('ui_error'); this.note(e.name === 'NotAllowedError' ? 'The microphone is not allowed. The sign left of the address of the page changes that' : e.name === 'NotFoundError' ? 'No microphone found' : 'The microphone does not work right now'); this.app.social?.renew(); }
  /** the first time: the question of the browser can only be answered with a free mouse */
  ask() {
    const A = this.app, open = this.handsfree, live = this.live || this.testing, trial = this.testing, back = A.social?.at; this.live = this.held = this.testing = false; this.mic.set(0); this.draw();
    const el = h('div', 'sheet read micq', `<h2>Talk with your party?</h2><p>Your browser is going to ask for the microphone. Only the friends in your party hear you, ${open ? `and only while your microphone is on. <kbd>${esc(keyLabel('talk'))}</kbd> switches it on and off, and a sign shows that it is on` : `and only while you hold <kbd>${esc(keyLabel('talk'))}</kbd>`}. Nothing is recorded.</p><p class="err" hidden></p><div class="row"><button class="btn go" data-v="yes">Use the microphone</button><button class="btn" data-v="no">Not now</button></div>`), shut = () => { A.game ? A.ui.closeSheet() : A.lobby?.close(); if (back) A.social.open(back); };
    if (A.game) A.ui.open(el, e => { if (e.code === 'Escape') shut(); }); else A.lobby?.modal(el); el.addEventListener('click', async e => { const v = e.target.dataset.v; if (!v) return; audio.ui('ui_click'); if (v === 'no') { shut(); return; } e.target.disabled = true; try { await this.mic.open(); this.allowed = true; if (!el.isConnected) { this.mic.close(); return; } this.live = open && live && !trial; shut(); this.testing = trial; this.renew(); this.draw(); if (!trial) this.note(open ? 'Your microphone is on' : `Ready. Hold ${keyLabel('talk')} to talk`); this.mic.idle(); } catch (x) { e.target.disabled = false; const p = el.querySelector('.err'); p.hidden = false; p.textContent = x.name === 'NotFoundError' ? 'No microphone found.' : 'The browser said no. The sign left of the address of the page changes that.'; } });
  }
  /** who hears it: the whole party, or only those on the same team of this match. null: everybody */
  get team() { const me = this.party.find(m => m.me)?.at; return save.settings.talkTo !== 'team' || !this.app.game || !me ? null : this.party.filter(m => !m.me && m.at?.id === me.id && m.at.t === me.t).map(m => m.uid); }
  speak(d) { if (this.testing) { (this.echo ??= new Voice()).hear(d, Math.max(.5, save.settings.voiceVol)); return; } if (!this.friends) return; const to = this.team; if (!to || to.length) this.app.net.send({ t: 'voice', d, ...(to && { to }) }); }
  hearVoice(m) { if (!save.settings.voice || this.deaf || this.muted.has(m.uid) || m.uid === this.app.net.uid || typeof m.d !== 'string' || !this.member(m.uid)) return; let v = this.voices.get(m.uid); if (!v) this.voices.set(m.uid, v = new Voice()); const quiet = performance.now() - v.last > HEARD; v.hear(m.d, save.settings.voiceVol * (this.vols.get(m.uid) ?? 1)); if (quiet) this.draw(); }
  /** is this friend talking right now? */
  talks(uid) { const v = this.voices.get(uid); return !!v && performance.now() - v.last < HEARD; }
  /** switch one friend off and on again */
  mute(uid) { if (!this.muted.delete(uid)) { this.muted.add(uid); this.voices.get(uid)?.close(); this.voices.delete(uid); } this.draw(); }
  volume(uid, v) { this.vols.set(uid, v); const V = this.voices.get(uid); if (V?.gain) V.gain.gain.value = save.settings.voiceVol * v; }

  // ---------------------------------------------------------------- what the others see of it
  /** the party hears whether the microphone is on, and who this is in the match, so that the right character moves its mouth */
  tellState() {
    const me = this.party.find(m => m.me), g = this.app.game, now = performance.now(); if (!me || !this.friends || now - this.sent < 450) return; const mic = !save.settings.voice || !canTalk() || this.deaf ? 0 : this.handsfree ? this.live ? 1 : 0 : 2, at = g?.role === 'client' && g.player ? { id: g.id, a: g.player.id, t: g.player.team } : null;
    if (me.mic === mic && !!me.deaf === this.deaf && JSON.stringify(me.at || null) === JSON.stringify(at)) return; this.sent = now; this.app.net.send({ t: 'party', op: 'me', mic, deaf: this.deaf, at });
  }
  /** once per picture: whoever talks moves the mouth */
  faces() {
    const A = this.app, g = A.game, L = A.lobby, put = (c, v) => { if (c?.s) { c.s.talk = v; this.faced.add(c.s); } }; if (this.faced.size) { for (const s of this.faced) s.talk = 0; this.faced.clear(); } const own = this.testing || this.talking ? mouth(this.mic.level) : 0;
    if (own) put(g ? g.player?.char : L?.hero, own); for (const [uid, v] of this.voices) { const x = mouth(v.level); if (!x) continue; if (!g) { put(L?.mates.find(c => c.friend.id === uid), x); continue; } const at = this.party.find(m => m.uid === uid)?.at; if (at?.id === g.id) put(g.byId.get(at.a)?.char, x); }
  }
  /** the player of a friend in this match, for the sign beside their name */
  actorTalks(a) { const g = this.app.game; if (a === g?.player) return this.talking; for (const m of this.party) if (!m.me && m.at?.a === a.id && m.at.id === g?.id) return this.talks(m.uid); return false; }

  // ---------------------------------------------------------------- on the screen
  tick() { for (const [uid, v] of this.voices) if (!this.member(uid)) { v.close(); this.voices.delete(uid); } this.renew(); this.tellState(); this.draw(); this.app.social?.tick(); }
  draw() {
    const A = this.app, game = !!A.game, now = performance.now(), L = A.lobby, home = !game && this.friends && L?.tab === 'play' && !L.sheet && !A.busy, on = game || home; vis(this.box, on); this.box.classList.toggle('home', home); if (!on) { A.uiRoot.classList.remove('chatting'); return; } const all = this.typing || (home && document.activeElement === this.input), live = save.settings.chat && (this.typing || !game || !A.ui.modal) ? this.lines.filter(l => all || now - l.at < STAY).slice(all ? -8 : -5) : [];
    htm(this.log, live.map(l => `<p${!all && now - l.at > STAY - 900 ? ' class="old"' : ''}><b style="color:${l.color}">${esc(l.name)}</b> ${esc(l.text)}</p>`).join('')); vis(this.form, this.typing || (home && save.settings.chat)); A.uiRoot.classList.toggle('chatting', game && (this.typing || live.length > 0));
    const T = [], S = save.settings, meter = `<i style="--v:${Math.min(1, this.mic.level * 7).toFixed(2)}"></i>`; if (S.voice && this.friends) { if (this.held) T.push(`<span class="on">${MIC}You${meter}</span>`); else if (this.handsfree && this.live) T.push(`<span class="${this.mic.speaking ? 'on' : 'idle'}">${MIC}${this.mic.speaking ? 'You' : 'Mic on'}${meter}</span>`); else if (home) T.push(`<span class="off">${this.deaf ? NOEAR : NOMIC}${this.deaf ? 'You hear nobody' : this.handsfree ? `Muted <kbd>${esc(keyLabel('talk'))}</kbd>` : `Hold <kbd>${esc(keyLabel('talk'))}</kbd> to talk`}</span>`); }
    for (const [uid, v] of this.voices) if (now - v.last < HEARD) { const m = this.member(uid); if (m) T.push(`<span style="--m:${m.color}">${MIC}${esc(m.name)}</span>`); } htm(this.who, T.join(''));
  }
}
