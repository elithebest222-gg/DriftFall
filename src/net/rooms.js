// Online play without a server, seen from one player. This page always talks to a hub: its own, or that of the friend whose party it joined ("home").
// When matchmaking sends the group to somebody else's match, a second connection ("field") is open until that match is over.
import { MODES, XP } from '../config.js';
import { bookCup, bookMatch, bump as count, carried, matchCoins, unlocks } from '../progress.js';
import { CUPS } from '../cups.js';
import { nightOf } from '../shop.js';
import { foundThing, foundToken, save, persist } from '../save.js';
import { season } from '../seasons.js';
import { myName } from './board.js';
import { HostHub } from './host.js';
import { PROTOCOL, newCode } from './hub.js';
import { Mesh } from './mesh.js';

const KEEP = 'driftfall.match', STATS = new Set(['distance', 'places', 'headshots', 'elims', 'reboots', 'revives', 'builds', 'edits', 'chests', 'harvest', 'targets']), counts = k => STATS.has(k) || !!season()?.quests.some(q => q.stat === k), int = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v) || 0));
export class Rooms {
  static possible() { return !!globalThis.RTCPeerConnection && /^https?:$/.test(location.protocol); }
  constructor(link) { this.L = link; this.app = link.app; this.tokens = {}; this.home = this.field = this.play = null; this.run = null; }
  get code() { return this.mesh?.code || ''; }
  /** people who are playing a match that runs on this page */
  get guests() { return this.hub?.guests || 0; }
  async start() {
    this.stop(true); const run = this.run = {}, L = this.L, mesh = this.mesh = new Mesh(); L.state = 'connecting'; L.error = ''; L.changed();
    try { await mesh.start(); } catch (e) { mesh.stop(); if (this.run !== run) return; console.warn('online play', e.message); L.state = 'error'; L.error = 'Online play is not reachable. Offline play works'; L.say(L.error); return; } if (this.run !== run) { mesh.stop(); return; }
    this.hub = new HostHub(mesh, { season: () => season()?.raw || null, others: () => L.crowd ? L.crowd - 1 : null }); this.own(); let k = null; try { k = JSON.parse(sessionStorage.getItem(KEEP)); } catch { /* nothing to go back to */ } if (k && Date.now() - k.at < 55000) this.comeBack(k);
  }
  /** leaving: the page is closing or being reloaded, so the way back into a match is kept */
  stop(leaving) { this.run = null; if (leaving) clearInterval(this.keeper); else this.forget(); for (const l of [this.home, this.field]) if (l) { l.done = true; l.close(); } this.home = this.field = this.play = null; this.hub?.stop(); this.hub = null; const m = this.mesh; this.mesh = null; if (m) setTimeout(() => m.stop(), 400); }

  // ---------------------------------------------------------------- lines to a hub
  local() { const hub = this.hub, l = { code: null, open: true, at: performance.now(), send: m => queueMicrotask(() => { if (l.open) end.message(JSON.stringify(m)); }), close: () => { if (!l.open) return; l.open = false; end.closed(); l.lost?.(); } }, end = hub.accept({ local: true, get open() { return l.open; }, load: 0, send: s => queueMicrotask(() => { if (l.open) l.hear?.(JSON.parse(s)); }), close: () => l.close(), kill: () => l.close() }); return l; }
  remote(code, w) { const l = { code, at: performance.now(), get open() { return w.open; }, send: m => w.send(JSON.stringify(m)), close: () => w.close() }; w.onmessage = s => { l.at = performance.now(); let m; try { m = JSON.parse(s); } catch { return; } if (m && typeof m.t === 'string') l.hear?.(m); }; w.onclose = () => l.lost?.(); return l; }
  hello(l, extra) { const k = l.code || 'own'; l.token = this.tokens[k] ??= newCode(24); l.send({ t: 'hello', v: PROTOCOL, token: l.token, name: this.name, look: save.look, rank: save.rank.p, night: nightOf(), emotes: carried(save), ...extra }); }
  get name() { return myName(); }
  attach(l) { l.hear = m => this.hear(l, m); l.lost = () => this.dropped(l); return l; }
  /** back to this page's own hub, without a party */
  own(text) { const old = this.home; if (old && old !== this.play) { old.done = true; old.close(); } else if (old) this.field = old; this.home = this.attach(this.local()); this.L.party = null; this.hello(this.home); if (text) this.L.say(text); this.L.changed(); }
  /** a friend's code: only when their party has taken us does the old one end */
  async join(code) {
    const L = this.L, run = this.run; code = String(code || '').trim().toUpperCase(); if (!code) return; if (code === this.code) { L.say('That is your own code. Give it to a friend'); return; } if (code === this.home?.code) return; if (this.play || L.queue) return; L.say('Joining');
    let w; try { w = await this.mesh.reach(code); } catch (e) { if (this.run === run) L.say(e.message === 'gone' ? 'No party has that code' : 'Could not connect to that party'); return; } if (this.run !== run) { w.kill(); return; } const l = this.remote(code, w), held = []; let t = 0;
    const fail = text => { clearTimeout(t); l.hear = l.lost = null; l.close(); L.say(text); }; t = setTimeout(() => fail('That party did not answer'), 8000); l.lost = () => fail('Could not connect to that party');
    l.hear = m => { held.push(m); if (m.t === 'note') fail(String(m.text).slice(0, 120)); else if (m.t === 'party' && m.party) { clearTimeout(t); const old = this.home; if (old) { old.done = true; old.close(); } this.home = this.attach(l); L.say(''); for (const q of held) l.hear(q); } }; this.hello(l, { join: code });
  }

  // ---------------------------------------------------------------- what the lobby and a match send
  send(m) {
    const h = this.home; if (!h) return; switch (m.t) {
      case 'c': case 'ready': case 'next': this.play?.send(m); break;
      case 'leave': { const l = this.play; if (!l) break; l.send(m); this.forget(); this.play = null; if (l === this.field) this.endField(); break; }
      case 'unqueue': if (this.field) this.field.send(m); else if (this.going) { this.going = null; this.L.queue = null; h.send({ t: 'back' }); this.L.changed(); } else h.send(m); break;
      case 'party': if (m.op === 'join') this.join(m.code); else if (m.op === 'leave' && h.code) { h.send(m); this.own(); } else h.send(m); break;
      case 'look': h.send({ ...m, name: this.name }); break;
      default: h.send(m);
    }
  }
  beat() { const t = performance.now(); for (const l of new Set([this.home, this.field])) { if (!l?.code) continue; if (l.open && t - l.at > 9000 && !document.hidden) { l.close(); l.lost?.(); } else { l.pt = t; l.send({ t: 'ping' }); } } }

  // ---------------------------------------------------------------- what arrives. a host is another player's browser, so nothing it says is trusted with the profile
  hear(l, m, late) {
    const L = this.L, main = l === this.home; if (!main && l !== this.field && !late) return; switch (m.t) {
      case 'welcome': l.uid = m.uid; if (main) { L.uid = m.uid; L.state = 'on'; L.players = 1; L.changed(); } break;
      case 'pong': if (l === (this.play || this.field || this.home)) { const p = Math.round(performance.now() - l.pt); if (p !== L.ping) { L.ping = p; if (!this.app.game) L.changed(); } } break;
      case 'party': case 'dance': case 'said': case 'voice': if (main) L.got(m); break;
      case 'queue': if (l === this.field && !m.queue && !this.play) this.endField(); L.got(m); break;
      case 'match': { const M = Object.hasOwn(MODES, m.mode) && MODES[m.mode]; if (!M?.online || !Array.isArray(m.actors) || m.actors.length > 110 || !Number.isFinite(m.seed) || typeof m.id !== 'string') break; this.play = l; if (l.code) this.keep(l); L.state = 'on'; L.got(m); break; }
      case 'move': if (main) this.toField(m); break;
      case 'alone': if (!l.code) { L.queue = null; this.app.play(MODES[m.mode]?.online ? m.mode : 'solo'); } break;
      case 'home': if (main && l.code) this.own(String(m.text || '').slice(0, 120)); break;
      case 'bye': this.gone(l); break;
      case 'note': L.say(String(m.text || '').slice(0, 160)); break;
      case 'stats': if (m.stats && typeof m.stats === 'object') { for (const k in m.stats) if (counts(k)) count(save, k, Math.min(5000, +m.stats[k] || 0)); persist(); } break;
      case 'end': if (l === this.play) this.app.game?.net?.({ t: 'end', r: { ...m.r, book: this.book(m.rec) } }); break;
      case 'prize': { const book = this.prize(m.rec); if (l === this.play) this.app.game?.net?.({ t: 'prize', book }); L.changed(); break; }
      case 'token': if (l === this.play && this.app.game) { foundToken('p:' + String(this.app.game.id).slice(0, 60)); L.changed(); } break;   // once for every match, and for as many days as this page says
      case 'find': if (l === this.play && this.app.game) { const f = foundThing('p:' + String(this.app.game.id).slice(0, 60), m.kind, m.r); if (f) this.app.game.net?.({ t: 'find', f, by: m.by, box: m.box }); L.changed(); } break;
      case 'booked': this.book(m.rec); L.changed(); break;
      case 'closed': if (l === this.play) { this.forget(); this.play = null; this.app.game?.net?.(m); if (l === this.field) this.endField(); L.matchId = null; } break;
      case 's': case 'full': case 'cup': if (l === this.play) this.app.game?.net?.(m); break;
    }
  }
  /** closing the page in the middle of a ranked match counts as the place at that moment, like leaving it */
  walkOut(g) { const p = g.player; if (g.role !== 'client' || !p || g.over) return; this.book({ id: `${g.id}:${this.play?.uid ?? this.L.uid}`, mode: g.mode.id, place: g.lastPlace, won: false, kills: p.kills, season: g.season?.id, xp: [] }); }
  /** rewards of a hosted match, worked out here from the record: only possible values count */
  book(rec) {
    if (!rec || typeof rec !== 'object' || !MODES[rec.mode]?.online || typeof rec.id !== 'string') return null; const M = MODES[rec.mode], place = int(rec.place, 1, M.br ? 100 : 2), won = rec.won === true && place === 1 && (M.br || !!M.versus), kills = int(rec.kills, 0, M.br && !M.lives ? M.players - 1 : 60), xp = []; let left = 8000;
    for (const e of Array.isArray(rec.xp) ? rec.xp.slice(0, 30) : []) { if (!Array.isArray(e) || !Object.hasOwn(XP, e[0])) continue; const n = int(e[1], 0, 200), v = Math.min(left, int(e[2], 0, n * XP[e[0]][0] * 2)); left -= v; if (v > 0) xp.push([e[0], n, v]); }
    const r = bookMatch(save, { id: 'p:' + rec.id.slice(0, 60), mode: rec.mode, br: !!M.br, place, won, kills, season: M.br && typeof rec.season === 'string' ? rec.season : null, xp }, matchCoins(M, kills, won, place)); unlocks(save); persist(); return r;
  }

  /** a finished tournament: the character comes from this page's own calendar, today's or, if the cup went on past 8 pm, yesterday's */
  prize(rec) { const n = nightOf(); if (!rec || typeof rec !== 'object' || !CUPS.includes(rec.cup) || typeof rec.id !== 'string') return null; const r = bookCup(save, { id: 'p:' + rec.id.slice(0, 60), cup: rec.cup, night: int(rec.night, n - 1, n), place: int(rec.place, 1, 40), points: int(rec.points, 0, 9999), teams: int(rec.teams, 1, 40) }); persist(); return r; }

  // ---------------------------------------------------------------- somebody else's match
  async toField({ code, mode, ticket }) {
    const L = this.L, go = this.going = {}, run = this.run; L.queue = { mode, n: L.queue?.n || 1, left: 0 }; L.changed(); let w; try { w = await this.mesh.reach(String(code)); } catch { w = null; } if (this.run !== run || this.going !== go) { w?.kill(); return; } this.going = null;
    if (!w) { L.queue = null; this.home.send({ t: 'back' }); L.say('That player could not be reached. Starting with bots'); if (!this.home.code) this.home.send({ t: 'queue', mode, fill: save.settings.fill, bots: true }); return; } this.field = this.attach(this.remote(code, w)); this.hello(this.field, { ticket });
  }
  endField() { const f = this.field; this.field = null; if (!f) return; f.done = true; f.hear = m => { if (m.t === 'booked' || m.t === 'stats') this.hear(f, m, true); }; setTimeout(() => f.close(), 1800); this.home?.send({ t: 'back' }); }
  /** the way back into a running match, also after the page was reloaded */
  keep(l) { try { sessionStorage.setItem(KEEP, JSON.stringify({ code: l.code, token: l.token, at: Date.now() })); } catch { /* storage blocked */ } clearInterval(this.keeper); this.keeper = setInterval(() => { if (this.play === l && l.open) this.keep(l); }, 15000); }
  forget() { clearInterval(this.keeper); try { sessionStorage.removeItem(KEEP); } catch { /* storage blocked */ } }
  async comeBack(k) { this.tokens[k.code] = k.token; const run = this.run; let w; try { w = await this.mesh.reach(k.code, 8000); } catch { this.forget(); return; } if (this.run !== run || this.field) { w.kill(); return; } const l = this.field = this.attach(this.remote(k.code, w)); this.hello(l); setTimeout(() => { if (this.field === l && this.play !== l) { this.forget(); this.endField(); } }, 5000); }
  /** the connection broke. a match is worth forty seconds of trying again, a party two attempts */
  async dropped(l) {
    if (l.done || (l !== this.home && l !== this.field)) return; const L = this.L, run = this.run, busy = l === this.play, code = l.code, until = performance.now() + (busy ? 40000 : 12000); if (!busy && l === this.field) { L.queue = null; this.endField(); L.say('The connection to the host was lost'); return; }
    l.done = true; if (busy) { L.state = 'connecting'; L.changed(); this.app.netDown?.(true); } let w = null, gone = 0;   // gone: since when the broker says that nobody has that address any more
    while (this.run === run && performance.now() < until && (busy ? this.play === l : this.home === l)) { try { w = await this.mesh.reach(code, 7000); break; } catch (e) { const t = performance.now(); if (e.message !== 'gone') gone = 0; else if (t - (gone ||= t) > 8000) break; await new Promise(r => setTimeout(r, 1200)); } } if (this.run !== run || (busy ? this.play !== l : this.home !== l)) { w?.kill(); return; } if (!w) { this.gone(l); return; }
    const n = this.attach(this.remote(code, w)); if (l === this.home) this.home = n; if (l === this.field) this.field = n; if (busy) { this.play = n; setTimeout(() => { if (this.play === n && L.state !== 'on') this.gone(n); }, 8000); const f = n.hear; n.hear = m => { if (m.t === 'welcome') { L.state = 'on'; L.matchId = m.match; this.app.netDown?.(false); if (!m.match) this.play = null; } f(m); }; } this.hello(n, l === this.home || n === this.home ? { join: code } : {});
  }
  /** the host is not coming back */
  gone(l) {
    const L = this.L, busy = l === this.play, game = this.app.game; l.done = true; this.forget(); if (busy) this.play = null; if (l === this.field) this.endField(); L.state = 'on'; L.queue = null; if (l === this.home) this.own(busy ? '' : 'The party is gone: its leader closed the page');
    if (busy && game?.role === 'client') { L.matchId = null; if (!game.over) { L.say('The host left, so this match is over'); this.app.ui.offline(''); this.app.leave(); } } L.changed();
  }
}
