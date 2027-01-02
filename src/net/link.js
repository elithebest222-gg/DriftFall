// The connection to a game server, or without one to other players' browsers (rooms.js): account, party, matchmaking and the message pipe of a running match.
import { save, persist, useProfile, setRemote } from '../save.js';
import { PROTOCOL } from './hub.js';
import { Rooms } from './rooms.js';
import { nightOf } from '../shop.js';
import { carried } from '../progress.js';

/** a server that hands out the page says so in a meta tag; otherwise the address comes from the settings */
export function serverURL() {
  const s = save.settings.server.trim(); if (s) { try { const u = new URL(/^[a-z]+:\/\//i.test(s) ? s : (location.protocol === 'https:' ? 'wss://' : 'ws://') + s); if (u.protocol === 'http:') u.protocol = 'ws:'; if (u.protocol === 'https:') u.protocol = 'wss:'; if (!/^wss?:$/.test(u.protocol)) return ''; if (u.pathname === '/') u.pathname = '/ws'; return u.href; } catch { return ''; } }
  const m = document.querySelector('meta[name="driftfall-server"]'); return m ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${m.content}` : '';
}
export class Link {
  constructor(app) { this.app = app; this.state = 'off'; this.subs = new Set(); this.reset(); this.url = ''; this.error = ''; this.tries = 0; this.calls = new Map(); this.n = 0; setRemote((name, args) => this.call(name, args)); setInterval(() => this.beat(), 2000); }
  reset() { this.party = null; this.queue = null; this.players = 0; this.ping = 0; this.uid = ''; this.notice = ''; }
  get ready() { return this.state === 'on'; }
  /** how many people have the game open right now, this one included. 0: not known (yet) */
  get crowd() { return !this.ready ? 0 : this.rooms ? this.app.board?.crowd || 0 : this.players; }
  listen(f) { this.subs.add(f); return () => this.subs.delete(f); }
  changed() { for (const f of [...this.subs]) f(); }
  // ---------------------------------------------------------------- connecting
  start(url = serverURL()) {
    clearTimeout(this.retry); this.url = url; this.stopSocket(); if (!url && Rooms.possible()) { this.url = 'rooms'; this.want = true; (this.rooms ??= new Rooms(this)).start(); return; } this.rooms?.stop(); this.rooms = null; if (!url) { this.changed(); return; } this.want = true; this.state = 'connecting'; this.error = ''; this.changed(); let s; try { s = this.ws = new WebSocket(url); } catch { this.lost('That server address does not work'); return; }
    s.onopen = () => this.send({ t: 'hello', v: PROTOCOL, token: this.token(), name: save.name, look: save.look, emotes: save.emotes, night: nightOf(), hide: !save.settings.listed, resume: true }); s.onmessage = e => { if (this.ws !== s) return; let m; try { m = JSON.parse(e.data); } catch { return; } this.got(m); }; s.onclose = () => { if (this.ws === s) this.lost(this.state === 'connecting' && !this.tries ? 'The server is not answering' : 'Connection lost'); };
  }
  stopSocket() { const s = this.ws; this.ws = null; if (s) { s.onclose = s.onmessage = s.onopen = null; try { s.close(); } catch { /* already closed */ } } for (const c of this.calls.values()) c(null); this.calls.clear(); }
  lost(why) {
    this.stopSocket(); const was = this.ready || this.app.game?.role === 'client'; this.state = 'error'; this.error = why; this.queue = null; this.party = null; if (was) this.tries = 1; else if (this.tries) this.tries++; if (this.want && this.tries && this.tries < 9) { this.state = 'connecting'; this.retry = setTimeout(() => this.start(this.url), Math.min(6000, 500 * 1.6 ** this.tries)); this.app.netDown?.(true); } else { this.tries = 0; useProfile(null); this.app.netDown?.(false); this.say(why); } this.changed();
  }
  stop() { this.want = false; this.rooms?.stop(); clearTimeout(this.retry); this.tries = 0; this.stopSocket(); this.reset(); this.state = 'off'; this.error = ''; useProfile(null); this.changed(); }
  token() { const k = 'driftfall.token.' + this.url; try { return localStorage.getItem(k) || ''; } catch { return this.tok || ''; } }
  /** a message for the player that has nothing to do with the state of the connection */
  say(text) { this.notice = text; clearTimeout(this.quiet); if (text) { this.app.note?.(text); this.quiet = setTimeout(() => { this.notice = ''; this.changed(); }, 7000); } this.changed(); }
  send(m) { if (this.rooms) { this.rooms.send(m); return; } if (this.ws?.readyState === 1) this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  beat() { if (this.rooms) { this.rooms.beat(); return; } if (this.ready) { this.pt = performance.now(); this.send({ t: 'ping' }); } }
  /** ask the server to change the profile; resolves with its answer */
  call(name, args) { return new Promise(r => { if (!this.ready) { r(null); return; } const id = ++this.n; this.calls.set(id, r); this.send({ t: 'act', id, name, args }); setTimeout(() => { if (this.calls.delete(id)) r(null); }, 6000); }); }
  // ---------------------------------------------------------------- lobby
  sync() { if (this.ready) this.send({ t: 'look', name: save.name, look: save.look, emotes: this.rooms ? carried(save) : save.emotes, fav: save.fav, rank: save.rank.p, night: nightOf(), hide: !save.settings.listed }); }
  squad(op, code) { this.send({ t: 'party', op, code: String(code || '').trim().toUpperCase(), mode: save.mode }); }
  /** red or blue, for the modes with two sides */
  side(uid, side) { this.send({ t: 'party', op: 'side', uid, side }); }
  /** the party sees which mode its leader has in mind */
  mode(mode = save.mode) { if (this.party?.leader === this.uid) this.send({ t: 'party', op: 'mode', mode }); }
  /** looks for other people first; AI players take the places that are left. fill off: nobody else comes into this team */
  go(mode) { this.sync(); this.send({ t: 'queue', mode, fill: save.settings.fill, ...(mode === 'studio' && { island: this.app.island?.data }) }); }
  cancel() { this.send({ t: 'unqueue' }); }
  // ---------------------------------------------------------------- messages
  got(m) {
    switch (m.t) {
      case 'welcome': this.uid = m.uid; this.tok = m.token; try { localStorage.setItem('driftfall.token.' + this.url, m.token); } catch { /* storage blocked: the account lasts for this visit */ } this.state = 'on'; this.tries = 0; this.players = m.players; this.matchId = m.match; useProfile(m.profile); this.sync(); this.app.netDown?.(false); this.changed(); break;
      case 'profile': useProfile(m.profile); persist(); this.changed(); break;
      case 'did': { const f = this.calls.get(m.id); this.calls.delete(m.id); if (m.profile) useProfile(m.profile); f?.(m.r); break; }
      case 'party': this.party = m.party ? { ...m.party, members: m.party.members.map(p => ({ ...p, me: p.uid === this.uid })) } : null; if (this.party && this.party.mode !== save.mode) this.mode(); this.changed(); break;
      case 'queue': this.queue = m.queue; this.changed(); break;
      case 'pong': { this.ping = Math.round(performance.now() - this.pt); if (m.players !== this.players || !this.app.game) { const ch = m.players !== this.players; this.players = m.players; if (ch) { this.app.lobby?.crowd(); this.changed(); } } break; }
      case 'rows': this.app.board.hear(m); break;
      case 'said': this.app.comms.hear(m); break; case 'dance': this.app.lobby?.seen(m); break;
      case 'voice': this.app.comms.hearVoice(m); break;
      case 'note': this.error = m.text; this.say(m.text); break;
      case 'match': this.queue = null; this.matchId = m.id; this.app.joinOnline(m); break;
      default: this.app.game?.net?.(m);
    }
  }
}
