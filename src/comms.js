// Talking to the friends in the party: written (chat) and spoken (hold a key). In the lobby and in every match, also when friends play on different sides.
// Only people who came in with the party code hear or read each other, strangers in the same match never do.
import { save } from './save.js';
import { TEAM_COLORS } from './config.js';
import { cleanText } from './net/wire.js';
import { Mic, Voice, canTalk } from './net/voice.js';
import { keyLabel } from './input.js';
import { audio } from './audio.js';
import { esc, h, htm, vis } from './dom.js';

const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a3.500 3.500 0 0 1 3.500 3.500v6a3.500 3.500 0 0 1-7 0v-6A3.500 3.500 0 0 1 12 2zM5 10.500h2v1a5 5 0 0 0 10 0v-1h2v1a7 7 0 0 1-6 6.900V22h-2v-3.600a7 7 0 0 1-6-6.900z"/></svg>', STAY = 11000, KEEP = 40, NOBODY = 'Chat and voice are for friends in your party. In the lobby: Party, then share the code';
export class Comms {
  constructor(app) {
    this.app = app; this.lines = []; this.muted = new Set(); this.voices = new Map(); this.typing = false; this.talking = false; this.mic = new Mic(d => { if (this.friends) app.net.send({ t: 'voice', d }); });
    const b = this.box = h('div', 'comms', `<div class="talkers"></div><div class="chatlog" role="log" aria-live="polite"></div><form class="chatin" autocomplete="off"><input type="text" id="say" maxlength="120" placeholder="Write to your party" aria-label="Message to your party" autocomplete="off" spellcheck="false"><button class="btn slim" aria-label="Send">Send</button></form>`); [this.who, this.log, this.form] = b.children; this.input = this.form.firstChild; document.body.append(b);
    this.form.addEventListener('submit', e => { e.preventDefault(); this.say(this.input.value); this.input.value = ''; if (app.game) this.close(); }); this.input.addEventListener('blur', () => { if (this.typing) this.close(false); });
    this.input.addEventListener('keydown', e => { if (e.code === 'Escape') { e.preventDefault(); this.input.value = ''; app.game ? this.close() : this.input.blur(); } if (e.repeat && e.code === 'Enter') e.preventDefault(); e.stopPropagation(); }); this.input.addEventListener('keyup', e => e.stopPropagation());
    // the lobby has no game loop that reads the keys
    const lobby = e => !app.game && !app.busy && app.lobby && !app.lobby.sheet && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey; addEventListener('keydown', e => { if (e.repeat || !lobby(e)) return; if (app.input.is(e.code, 'talk')) { if (this.friends) this.talk(true); } else if (app.input.is(e.code, 'chat') && e.target.tagName !== 'BUTTON' && this.friends) { e.preventDefault(); this.draw(); this.input.focus(); } });
    addEventListener('keyup', e => { if (!app.game && app.input.is(e.code, 'talk')) this.talk(false); }); addEventListener('blur', () => this.talk(false)); app.net.listen(() => this.draw()); setInterval(() => this.tick(), 200); this.draw();
  }
  get party() { return this.app.net.party?.members || []; }
  /** is there anybody to talk to? */
  get friends() { return this.party.length > 1; }
  member(uid) { const i = this.party.findIndex(m => m.uid === uid); return i < 0 ? null : { ...this.party[i], color: TEAM_COLORS[i % 4] }; }
  note(t) { this.app.game ? this.app.ui.toast(t) : this.app.net.say(t); }

  // ---------------------------------------------------------------- written
  /** in a match: called for every frame before anything else reads the keys. true: they belong to the chat */
  keys(i) { if (this.typing) return true; this.talk(i.down('talk')); if (i.hit('chat')) this.open(); return this.typing; }
  open() {
    if (!save.settings.chat) { this.note('The chat is switched off: Settings, Audio'); return; } if (!this.friends) { this.note(NOBODY); return; } const i = this.app.input; this.talk(false); this.typing = true; i.clear(); i.enabled = false; this.draw(); this.input.value = ''; this.input.focus();
  }
  /** resume: the keys go back to the game */
  close(resume = true) { if (!this.typing) return; this.typing = false; this.input.blur(); this.draw(); const { input: i, ui, game } = this.app; if (game && !ui.modal && !this.app.busy) { i.clear(); i.enabled = true; if (resume) i.lock(); } }
  say(t) { const text = cleanText(t); if (!text) return; if (!this.friends) { this.note(NOBODY); return; } this.app.net.send({ t: 'say', text }); this.add(this.app.net.uid, text); }
  add(uid, text) { const m = this.member(uid); if (!m) return; this.lines.push({ name: m.me ? 'You' : m.name, color: m.color, text, at: performance.now() }); if (this.lines.length > KEEP) this.lines.shift(); this.draw(); }
  /** a friend has written. what comes from another browser is cleaned once more here */
  hear(m) { if (!save.settings.chat || this.muted.has(m.uid) || m.uid === this.app.net.uid) return; const text = cleanText(m.text); if (!text || !this.member(m.uid)) return; this.add(m.uid, text); audio.play('mark_off', { fixed: true, vol: .5 }); }

  // ---------------------------------------------------------------- spoken
  talk(on) {
    if (on === this.talking) return; if (!on) { this.talking = false; this.mic.talk(false); audio.ui('ui_off'); this.draw(); return; } if (this.refused) return;
    const no = t => { this.refused = true; setTimeout(() => { this.refused = false; }, 1500); audio.ui('ui_error'); this.note(t); }; if (!save.settings.voice) { no('Voice is switched off: Settings, Audio'); return; } if (!this.friends) { no(NOBODY); return; } if (!canTalk()) { no('This browser cannot send your voice. Chrome can'); return; }
    this.talking = true; this.mic.talk(true); audio.ui('ui_on'); this.draw(); if (this.mic.stream) return; Mic.asked().then(s => { if (s === 'granted') this.mic.open().catch(e => this.failed(e)); else { this.talking = false; this.mic.talk(false); this.draw(); if (s === 'denied') this.failed({ name: 'NotAllowedError' }); else this.ask(); } });
  }
  failed(e) { if (e.message === 'stopped') return; this.talking = false; this.mic.talk(false); this.draw(); audio.ui('ui_error'); this.note(e.name === 'NotAllowedError' ? 'The microphone is not allowed. The sign left of the address of the page changes that' : e.name === 'NotFoundError' ? 'No microphone found' : 'The microphone does not work right now'); }
  /** the first time: the question of the browser can only be answered with a free mouse */
  ask() {
    const A = this.app, el = h('div', 'sheet read micq', `<h2>Talk with your party?</h2><p>Your browser is going to ask for the microphone. Only the friends in your party hear you, and only while you hold <kbd>${esc(keyLabel('talk'))}</kbd>. Nothing is recorded.</p><p class="err" hidden></p><div class="row"><button class="btn go" data-v="yes">Use the microphone</button><button class="btn" data-v="no">Not now</button></div>`), shut = () => { A.game ? A.ui.closeSheet() : A.lobby?.close(); };
    if (A.game) A.ui.open(el, e => { if (e.code === 'Escape') shut(); }); else A.lobby?.modal(el); el.addEventListener('click', async e => { const v = e.target.dataset.v; if (!v) return; audio.ui('ui_click'); if (v === 'no') { shut(); return; } e.target.disabled = true; try { await this.mic.open(); this.mic.talk(false); if (!el.isConnected) return; shut(); this.note(`Ready. Hold ${keyLabel('talk')} to talk`); } catch (x) { e.target.disabled = false; const p = el.querySelector('.err'); p.hidden = false; p.textContent = x.name === 'NotFoundError' ? 'No microphone found.' : 'The browser said no. The sign left of the address of the page changes that.'; } });
  }
  hearVoice(m) { if (!save.settings.voice || this.muted.has(m.uid) || m.uid === this.app.net.uid || typeof m.d !== 'string' || !this.member(m.uid)) return; let v = this.voices.get(m.uid); if (!v) this.voices.set(m.uid, v = new Voice()); const quiet = performance.now() - v.last > 500; v.hear(m.d, save.settings.voiceVol); if (quiet) this.draw(); }
  /** switch one friend off and on again */
  mute(uid) { if (!this.muted.delete(uid)) this.muted.add(uid); this.draw(); }

  // ---------------------------------------------------------------- on the screen
  tick() { for (const [uid, v] of this.voices) if (!this.member(uid)) { v.close(); this.voices.delete(uid); } this.draw(); }
  draw() {
    const A = this.app, game = !!A.game, now = performance.now(), L = A.lobby, home = !game && this.friends && L?.tab === 'play' && !L.sheet && !A.busy, on = game || home; vis(this.box, on); this.box.classList.toggle('home', home); if (!on) { A.uiRoot.classList.remove('chatting'); return; } const all = this.typing || (home && document.activeElement === this.input), live = save.settings.chat && (this.typing || !game || !A.ui.modal) ? this.lines.filter(l => all || now - l.at < STAY).slice(all ? -8 : -5) : [];
    htm(this.log, live.map(l => `<p${!all && now - l.at > STAY - 900 ? ' class="old"' : ''}><b style="color:${l.color}">${esc(l.name)}</b> ${esc(l.text)}</p>`).join('')); vis(this.form, this.typing || (home && save.settings.chat)); A.uiRoot.classList.toggle('chatting', game && (this.typing || live.length > 0));
    const T = []; if (this.talking) T.push(`<span class="on">${MIC}You<i style="--v:${Math.min(1, this.mic.level * 7).toFixed(2)}"></i></span>`); for (const [uid, v] of this.voices) if (now - v.last < 500) { const m = this.member(uid); if (m) T.push(`<span style="--m:${m.color}">${MIC}${esc(m.name)}</span>`); } htm(this.who, T.join(''));
  }
}
