// The leaderboard of the tournaments: real people, their names and the points they have today.
// GitHub Pages cannot store anything, so the players' browsers keep the list together. Everybody has a copy. While somebody looks at it or plays a cup, their browser meets the
// others at one well-known address: the first one there keeps the list and passes every change on, and when that browser closes, the next one takes over.
// The same meeting place counts who is there: every open game stays connected to it, and the number stands at the bottom of the menu. It is a number, no names.
// With login.json filled in, the results of logged-in players are also kept online (cloud.js), so they are there when nobody else is. A game server keeps the list by itself.
import { MODES } from '../config.js';
import { standings, worth } from '../cups.js';
import { nightOf } from '../shop.js';
import { persist, save } from '../save.js';
import { newCode } from './hub.js';
import { Wire } from './mesh.js';
import { Board, whole } from './scores.js';
import { cleanName } from './wire.js';

/** how many browsers one other serves at a time. whoever finds no seat comes back now and then and is counted as well. AWAY: how often, in seconds */
export const SEATS = 50, AWAY = 50;
const KEY = 'driftfall.board', PLACE = 'board';
/** the number under which this profile stands in the list. it says nothing about the person */
export const myId = () => { if (!save.pid) { save.pid = newCode(12); persist(); } return save.pid; };
/** what others see: the chosen name, or a stand-in that stays the same */
export function myName() { if (save.name !== 'You') return cleanName(save.name); let h = 7; for (const c of myId()) h = h * 31 + c.charCodeAt(0) >>> 0; return 'Drifter ' + (1000 + h % 9000); }

/** the list in a browser, with its connection to the others */
export class WorldBoard {
  constructor(app) {
    this.app = app; let old = []; try { old = JSON.parse(localStorage.getItem(KEY)) || []; } catch { /* nothing kept, or storage blocked */ } this.board = new Board(old); this.state = 'off'; this.people = 0; this.last = 0; this.seats = SEATS; this.away = new Map(); this.wires = new Set(); this.wire = this.sign = this.mesh = this.run = null; this.until = this.next = this.tries = this.asked = 0; this.busy = false;
    setInterval(() => this.tick(), 1000); addEventListener('pagehide', () => this.drop());
  }
  get listed() { return save.settings.listed; }
  get server() { return !!this.app.net.ws; }
  /** which entry is the player's own */
  get me() { return this.server ? this.app.net.uid : save.pid; }
  /** how many people have the game open. while the connection changes hands the last number stays for a moment. 0: not known */
  get crowd() { return this.state === 'on' ? this.people : Date.now() - this.last < 45000 ? this.people : 0; }
  /** somebody looks at the list or plays for it: get the newest results */
  need() { this.until = Date.now() + 60000; if (!this.wire && !this.sign && !this.busy && Date.now() >= this.next) this.tick(); this.online(); }
  changed() { this.app.lobby?.scores(); this.app.lobby?.crowd(); }
  store() { clearTimeout(this.timer); this.timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(this.board.rows)); } catch { /* storage blocked: the list lasts for this visit */ } }, 400); }
  /** news from anywhere. returns what was new */
  take(rows) { const out = this.board.put(rows); if (out.length) { this.store(); this.changed(); } return out; }

  // ---------------------------------------------------------------- the others
  tick() {
    const N = this.app.net, now = Date.now(); this.app.lobby?.crowd(); if (this.run && now - this.run.at > 240000) this.post(this.run, true); if (this.server) { this.state = N.ready ? this.people ? 'on' : 'connecting' : 'off'; if ((now < this.until || this.run) && N.ready && now > this.asked) { this.asked = now + 25000; N.send({ t: 'board' }); } return; }
    const mesh = N.rooms?.mesh || null; if (mesh !== this.mesh) { this.drop(); this.mesh = mesh; this.next = 0; } if (!mesh?.peer || !N.ready) { this.set(N.state === 'connecting' ? 'connecting' : 'off'); return; }
    if (this.sign) { for (const w of [...this.wires]) if (now - w.heard > 40000) w.kill(); this.heads(); return; }
    if (this.wire) { if (now - this.wire.heard > 16000) { this.wire.kill(); return; } if (now > this.wire.ping) { this.wire.ping = now + 5000; this.wire.send('{"t":"ping"}'); } return; }
    if (!this.busy && now >= this.next) this.connect(mesh);
  }
  set(state, people = this.people) { if (state === 'on') this.last = Date.now(); if (state === this.state && people === this.people) return; this.state = state; this.people = people; this.changed(); }
  async connect(mesh) {
    this.busy = true; this.set('connecting'); const ours = () => this.mesh === mesh && !mesh.dead; let ok = false; try {
      let w = null; try { w = await mesh.reach(PLACE, 8000); } catch (e) { if (e.message !== 'gone') throw e; } if (!ours()) { w?.kill(); return; }
      if (w) { this.join(w); ok = true; } else { const sign = await mesh.claim(PLACE); if (!ours()) { sign?.destroy(); return; } if (sign) this.keep(sign); ok = !!sign; }
    } catch { /* tried again below */ } finally { this.busy = false; if (ours() && !ok) { this.set('error'); this.later(); } }
  }
  /** not all at once when the browser that kept the list has gone */
  later(wait = Math.min(45000, 1500 * 1.8 ** this.tries++)) { this.next = Date.now() + wait * (.5 + Math.random()); }
  /** the own entries stay here if the player does not want to be on the list */
  mail(rows = this.board.rows) { const me = save.pid; return JSON.stringify({ t: 'rows', rows: this.listed ? rows : rows.filter(r => r.id !== me), n: this.people }); }
  join(w) {
    this.wire = w; w.heard = Date.now(); w.ping = 0; let full = 0; w.onmessage = s => { w.heard = Date.now(); const m = this.read(s); if (!m) return; this.tries = 0; if (m.full) full = whole(m.wait, 1, 3600) ? m.wait : AWAY; if (Array.isArray(m.rows)) this.take(m.rows); this.set('on', whole(m.n, 1, 999) ? m.n : this.people || 2); };
    w.onclose = () => { if (this.wire !== w) return; this.wire = null; if (full) { this.last = Date.now() + full * 1500; this.later(full * 1000); return; } this.set('connecting'); this.later(900); }; w.send(this.mail());
  }
  read(s) { try { const m = JSON.parse(s); return m && typeof m === 'object' ? m : null; } catch { return null; } }
  /** this browser keeps the list: everybody else connects here */
  keep(sign) {
    this.sign = sign; this.tries = 0; this.away.clear(); this.set('on', 1);
    sign.on('connection', c => { const w = new Wire(c); w.heard = Date.now(); let left = 60, at = w.heard; c.on('open', () => {
      if (this.sign !== sign) { w.kill(); return; } if (this.wires.size >= this.seats) { const wait = Math.max(AWAY, this.away.size); this.away.set(c.peer, Date.now() + wait * 1500 + 20000); this.heads(); w.send(JSON.stringify({ t: 'rows', rows: this.board.rows, n: this.people, full: true, wait })); setTimeout(() => w.kill(), 2500); return; }
      this.wires.add(w); this.away.delete(c.peer); w.onclose = () => { if (this.wires.delete(w) && this.sign === sign) this.heads(); };
      w.onmessage = s => { const now = Date.now(); left = Math.min(60, left + (now - at) * .004); at = w.heard = now; if (--left < 0 || s.length > 4e5) { w.kill(); return; } const m = this.read(s); if (m?.t === 'ping') w.send('{"t":"n","n":' + this.people + '}'); else if (m?.t === 'rows') { const out = this.take(m.rows); if (!w.met) { w.met = true; w.send(this.mail()); this.heads(); } if (out.length) this.tell(this.mail(out), w); } };
    }); });
    let tries = 0; sign.on('open', () => { tries = 0; }); sign.on('disconnected', () => { setTimeout(() => { if (this.sign === sign && sign.disconnected && !sign.destroyed) try { sign.reconnect(); } catch { /* tried again at the next drop */ } }, Math.min(20000, 700 * 1.8 ** tries++)); });
    sign.on('error', e => { if (e.type === 'unavailable-id' && this.sign === sign) { this.drop(); this.next = Date.now() + 1000; } }); sign.on('close', () => { if (this.sign === sign) { this.drop(); this.later(); } });   // the address went to somebody else while this browser was away
  }
  /** everybody with a seat, those who come back now and then, and this browser itself */
  heads() { const now = Date.now(); for (const [k, t] of this.away) if (now > t) this.away.delete(k); const n = 1 + this.away.size + [...this.wires].filter(w => w.met).length; if (n !== this.people || this.state !== 'on') { this.set('on', n); this.tell('{"t":"n","n":' + n + '}'); } }
  tell(s, but = null) { for (const w of this.wires) if (w !== but) w.send(s); }
  drop() { const { wire, sign, wires } = this; this.wire = this.sign = null; this.wires = new Set(); if (wire) wire.kill(); for (const w of wires) w.kill(); sign?.destroy(); if (this.state !== 'off') this.set('off'); }
  /** from a game server */
  hear(m) { if (Array.isArray(m.rows)) this.take(m.rows); this.set('on', whole(m.n, 1, 1e6) ? m.n : 1); }

  // ---------------------------------------------------------------- the own points
  /** a match of a cup begins. what the matches before it brought is in the last table */
  begin(g) {
    const C = g.cup, before = C.round > 1 && save.cup.last?.mode === g.mode.id ? standings(save.cup.last.teams, g.mode).find(r => r.t === save.cup.last.mine) : null, night = Math.abs((C.night ?? nightOf()) - nightOf()) > 1 ? nightOf() : C.night ?? nightOf();
    this.run = { g, m: g.mode, night, n: C.round, e: before?.e || 0, w: before?.wins || 0 }; this.count(g, C.now ? C.now(g.player.team)[0] : C.pts);
  }
  /** the points have changed. what: 'elim', 'top' or 'win' */
  count(g, pts, what) { const r = this.run; if (!r || r.g !== g) return; this.need(); if (what === 'elim') r.e++; else if (what === 'win') r.w++; r.pts = pts; const { m, n } = r; r.e = Math.max(r.e, Math.ceil((pts - n * worth(m, 1)) / m.point)); r.e = Math.min(r.e, Math.floor((pts - r.w * worth(m, 1)) / m.point)); this.post(r, true); }
  /** the table after a match has the final numbers */
  table(T) { const m = MODES[T.mode], q = standings(T.teams, m).find(r => r.t === T.mine), r = this.run; this.run = null; if (!q?.n) return; this.need(); this.post({ m, night: r && Math.abs(r.night - nightOf()) < 2 ? r.night : nightOf(), n: q.n, e: q.e, w: q.wins, pts: q.pts }, false); this.upload(); }
  /** out of the match before there was a table */
  leave() { const r = this.run; this.run = null; if (r) { this.post(r, false); this.upload(); } }
  post({ m, night, n, e, w, pts }, live) { if (this.run) this.run.at = Date.now(); if (this.server) return; const out = this.take([{ id: myId(), name: myName(), skin: save.look.outfit, cup: m.event, night, n, e, w, pts, live, t: Date.now() }]); if (out.length && this.listed) this.pass(out); }
  /** news for the others. the browser that keeps the list tells everybody else */
  pass(rows) { const s = this.mail(rows); if (this.sign) this.tell(s); else this.wire?.send(s); }
  /** the player wants to be on the list again */
  relist() { this.app.net.sync(); if (!this.server) this.pass(this.board.rows.filter(r => r.id === save.pid)); }
  /** a new name or new looks */
  renew() { if (this.server || !save.pid) return; const t = Date.now(), out = this.take(this.board.rows.filter(r => r.id === save.pid && r.night >= nightOf()).map(r => ({ ...r, name: myName(), skin: save.look.outfit, t }))); if (out.length && this.listed) this.pass(out); }

  // ---------------------------------------------------------------- the copy online, if there is one
  async online() { const C = this.app.accounts?.cloud, now = Date.now(); if (!C || this.server || now < (this.look || 0)) return; this.look = now + 180000; try { const out = this.take(await C.scores()); if (out.length) this.pass(out); } catch (e) { this.look = Date.now() + 6e5; console.warn('leaderboard', e.message); } }
  upload() { const A = this.app.accounts, n = nightOf(), mine = this.board.rows.filter(r => r.id === save.pid && r.night === n); if (A?.cloud && A.me?.online && this.listed && mine.length && !this.server) A.score(n, mine.reduce((a, r) => a + r.pts, 0), mine); }
}
