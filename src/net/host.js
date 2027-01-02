// The hub of a browser that hosts: parties and matches for the people connected to this page, and matchmaking without a server.
// How strangers meet: every mode has a few well-known addresses. The first person who presses Play takes one and becomes the host of the
// next match; whoever comes later finds the address taken, asks there for a place and connects to the host.
import { Hub, newCode } from './hub.js';
import { Wire } from './mesh.js';
import { COSMETICS, MODES } from '../config.js';
import { cleanLook, cleanName } from './wire.js';
import { EMOTES_MAX } from '../progress.js';

const SLOTS = 4, SEATS = 12, LATE = 40000;
/** the people on this page's hub, for as long as it is open. what they own is their own browser's business: only looks and names are kept here */
class Guests {
  constructor() { this.map = new Map(); }
  open(token) { const t = typeof token === 'string' && token.length > 20 && token.length < 100 ? token : newCode(24); let a = this.map.get(t); if (!a) this.map.set(t, a = { uid: newCode(12), profile: { name: 'Drifter', look: cleanLook({}), emotes: ['hello'] } }); return [a, t]; }
  dress(a, m) { const p = a.profile; if (Number.isFinite(m.rank)) p.rank = { p: Math.max(0, Math.min(1e6, Math.floor(m.rank))) }; if (m.name !== undefined) p.name = cleanName(m.name); if (m.look && typeof m.look === 'object') p.look = cleanLook(m.look); if (Array.isArray(m.emotes)) { const e = [...new Set(m.emotes.filter(x => typeof x === 'string' && Object.hasOwn(COSMETICS.emote, x)))].slice(0, EMOTES_MAX); if (e.length) p.emotes = e; } }
  act() { return null; } stats() {} book() { return null; }
}
export class HostHub extends Hub {
  constructor(mesh, o = {}) { super({ store: new Guests(), seats: SEATS, limit: 2, wait: 12, others: () => null, thread, ...o }); this.mesh = mesh; this.owner = null; this.wires = new Set(); mesh.onwire = w => this.plug(w); }
  plug(w) { if (this.stopping || this.wires.size >= 40) { w.kill(); return; } this.wires.add(w); const c = this.accept(w); w.onmessage = c.message; w.onclose = () => { this.wires.delete(w); c.closed(); }; }
  arrive(sock, m) { const p = super.arrive(sock, m); if (sock.local) this.owner = p; if (m.ticket && !p.match) this.ticket(p, m.ticket); else if (typeof m.join === 'string' && !p.party) this.party(p, { op: 'join', code: m.join }); return p; }
  heard(p, m, s) { if (m.t === 'back') { p.out = false; if (p.party) this.tell(p.party); } else super.heard(p, m, s); }
  // ---------------------------------------------------------------- the one party of this page
  code() { return this.mesh.code; }
  party(p, m) { if (m.op === 'create' && p !== this.owner) return; super.party(p, m); }
  leaveParty(p) { const P = p.party, rest = P && p === this.owner ? P.list.filter(q => q !== p) : []; for (const q of rest) { this.unqueue(q); q.party = null; P.list.splice(P.list.indexOf(q), 1); q.send({ t: 'home', text: 'The leader closed the party' }); } super.leaveParty(p); }
  // ---------------------------------------------------------------- matchmaking
  open(mode, alone) { const Q = super.open(mode, alone); Q.book = new Map(); Q.born = Date.now(); if (alone) return Q; Q.hold = true; Q.until = Infinity; queueMicrotask(() => this.seek(Q)); return Q; }
  shut(Q) { super.shut(Q); Q.sign?.destroy(); Q.sign = null; }
  /** is somebody already gathering players for this mode? join them, otherwise become that somebody */
  async seek(Q) {
    const here = () => !this.stopping && this.queues.get(Q.key) === Q; try {
      for (let k = 1; k <= SLOTS && here(); k++) {
        const name = `q-${Q.mode}-${k}`, sign = await this.mesh.claim(name); if (!here()) { sign?.destroy(); return; } if (sign) { this.keep(Q, sign); return; } if (Q.groups.length > 1) continue;
        const n = this.count(Q), id = newCode(12), a = await this.mesh.ask(name, { t: 'room', n, id }).catch(() => null); if (!here()) return; if (typeof a?.host === 'string' && a.host !== this.mesh.code && this.count(Q) === n) { this.move(Q, a.host, id); return; }
      }
    } catch (e) { console.warn('matchmaking', e.message); } if (here()) { Q.hold = false; Q.until = Date.now() + 3000; }
  }
  /** this page gathers the players: others ask here for a place */
  keep(Q, sign) {
    const o = this.others(); Q.sign = sign; Q.hold = false; Q.until = Date.now() + this.wait * (o > 0 ? 1.6 : o === 0 ? .5 : 1) * 1000; /* other people have the game open: give them more time to come, so that fewer places go to AI players. nobody else is there: nothing to wait for */ if (this.count(Q) > 1) this.warm(); sign.on('error', () => {}); this.news(Q);
    sign.on('connection', c => { const w = new Wire(c); c.on('open', () => { w.onmessage = s => { let m; try { m = JSON.parse(s); } catch { return; } if (m?.t !== 'room') return; const ok = this.queues.get(Q.key) === Q && this.room(Q, m); w.send(JSON.stringify(ok ? { t: 'host', host: this.mesh.code } : { t: 'full' })); setTimeout(() => w.kill(), 2000); }; }); });
  }
  room(Q, { n, id }) { let held = 0; for (const B of Q.book.values()) held += B.n; if (!Number.isInteger(n) || n < 1 || n > (MODES[Q.mode].br ? 4 : 1) || typeof id !== 'string' || id.length > 20 || Q.book.has(id) || this.count(Q) + held + n > Math.min(this.seats, MODES[Q.mode].players) || Date.now() - Q.born > LATE) return false; Q.book.set(id, { n, until: Date.now() + 9000, list: [] }); Q.until = Math.max(Q.until, Date.now() + 5000); this.warm(); return true; }
  /** somebody arrives to take the place they asked for */
  ticket(p, t) { for (const Q of this.queues.values()) { const B = Q.book.get(t?.id); if (!B) continue; B.lone ??= t.lone === true; B.list.push(p); if (B.list.length >= B.n) this.seat(Q, t.id); else p.send({ t: 'queue', queue: { mode: Q.mode, n: this.count(Q), left: 0, max: MODES[Q.mode].players } }); return; } p.note('That match has already started. Press Play again'); p.send({ t: 'queue', queue: null }); }
  seat(Q, id) { const B = Q.book.get(id), list = B.list.filter(p => p.sock?.open && !p.queue && !p.match); Q.book.delete(id); if (list.length) this.line(Q.mode, list, B.lone); }
  /** the whole group goes to the match of somebody else */
  move(Q, code, id) { const G = Q.groups[0]; this.shut(Q); for (const p of G.list) { p.queue = null; p.out = true; p.send({ t: 'move', code, mode: Q.mode, ticket: { id, lone: G.lone } }); } if (G.list[0].party) this.tell(G.list[0].party); }
  tick() {
    const now = Date.now(); for (const Q of this.queues.values()) { for (const [id, B] of [...Q.book]) if (now > B.until) this.seat(Q, id); if (Q.book.size && Q.until - now < 1000) Q.until = now + 1000; if (!this.count(Q) && !Q.book.size) this.shut(Q); } super.tick();
    for (const w of [...this.wires]) if (now - (w.heard || now) > 20000) w.kill();
  }
  launch(Q) { const L = Q.groups.flatMap(G => G.list); if (L.length > 1 || L[0] !== this.owner) { super.launch(Q); return; } this.spare?.kill(); this.spare = null; L[0].queue = null; L[0].send({ t: 'queue', queue: null }); L[0].send({ t: 'alone', mode: Q.mode }); }   // nobody else came: an offline match does the same with half the work
  // ---------------------------------------------------------------- results: everybody books their own
  stats(uid, stats) { this.online.get(uid)?.send({ t: 'stats', stats }); }
  result(M, m) { const p = this.online.get(m.uid); if (!p) return; if (p.match === M) p.send({ t: 'end', r: m.r, rec: m.rec }); else p.send({ t: 'booked', rec: m.rec }); }
  prize(M, m) { this.online.get(m.uid)?.send({ t: 'prize', rec: m.rec }); }
  token(M, m) { this.online.get(m.uid)?.send({ t: 'token' }); }
  find(M, m) { this.online.get(m.uid)?.send({ t: 'find', kind: m.kind, r: m.r, by: m.by, box: m.box }); }
  profile() {}
  /** other people who depend on this page staying open */
  get guests() { let n = 0; for (const M of this.matches.values()) for (const uid of M.people) if (uid !== this.owner?.uid && this.online.get(uid)?.match === M) n++; return n; }
  stop() { if (this.stopping) return; super.stop(); for (const p of this.online.values()) if (p !== this.owner) p.send({ t: 'bye' }); for (const Q of [...this.queues.values()]) this.shut(Q); for (const M of this.matches.values()) M.thread.kill(); this.matches.clear(); this.spare?.kill(); this.spare = null; for (const w of [...this.wires]) w.close(); }
}
function thread() { const w = new Worker(new URL('./thread.js', import.meta.url), { type: 'module' }), T = { post: m => w.postMessage(m), kill: () => w.terminate() }; w.onmessage = e => T.onmessage(e.data); w.onerror = e => T.onerror(e.message || e); return T; }
