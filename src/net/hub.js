// Everything around the matches: who is here, parties, matchmaking, starting and ending matches.
// The Node server (server/index.mjs) and a browser that hosts for its friends (host.js) run this same file.
import { clean, modeOf } from '../islands.js';
import { BOT_LEVEL, MODES, START } from '../config.js';
import { rankSkill } from '../ranks.js';
import { CUP_LEVEL } from '../cups.js';
import { nightOf } from '../shop.js';
import { carried } from '../progress.js';
import { cleanText } from './wire.js';

export const PROTOCOL = 22, ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const bytes = n => crypto.getRandomValues(new Uint8Array(n)), hex = n => [...bytes(n)].map(b => b.toString(16).padStart(2, '0')).join('');
export const newCode = (n = 5) => [...bytes(n)].map(b => ABC[b % ABC.length]).join('');

export class Person {
  constructor(acc, sock) { this.acc = acc; this.uid = acc.uid; this.sock = sock; this.party = null; this.queue = null; this.match = null; this.out = false; this.side = 0; this.hide = false; this.watch = 0; this.mic = 0; this.deaf = false; this.at = null; this.day(); }
  /** which day it is where this person sits (it changes at 8 pm there): decides what a tournament gives them */
  day(n) { const t = nightOf(); this.night = Number.isInteger(n) && Math.abs(n - t) < 2 ? n : t; }
  get name() { return this.acc.profile.name; }
  /** rank points: from the account on a server, what a guest says about themselves in a browser that hosts (it only sets how good the AI players are) */
  get rank() { return this.acc.profile.rank?.p || 0; }
  send(m) { const s = this.sock; if (!s?.open) return; if (s.load > 2e6) { s.kill(); return; } s.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  note(text) { this.send({ t: 'note', text }); }
}
/** the rules of a queue. a game made by a player brings its own, and has room for everybody who comes along */
const rulesOf = (Q, n = 0) => { const d = Q.groups[0]?.island; if (!d) return MODES[Q.mode]; const m = modeOf(d); return { ...m, players: Math.max(m.players, n) }; };
/**
 * o: store (accounts, see server/store.mjs), thread() -> {post, kill, onmessage, onerror, onexit}, wait (seconds in the queue), limit (matches at once), seats (most people in one match), season() -> entry of seasons.json, log(...)
 * A connection is {open, load (bytes not sent yet), send(text), close(code, why), kill()}
 */
export class Hub {
  constructor(o) { Object.assign(this, { wait: 15, limit: 8, seats: Infinity, season: () => null, log: () => {} }, o); this.online = new Map(); this.board = this.store.board || null; this.parties = new Map(); this.queues = new Map(); this.matches = new Map(); this.spare = null; this.stopping = false; this.timer = setInterval(() => this.tick(), 1000); this.timer.unref?.(); }

  // ================================================================ people
  /** a new connection. returns what to call when something arrives and when it closes */
  accept(sock) {
    let me = null, tokens = 400, at = Date.now(); const late = setTimeout(() => sock.close(4000, 'No hello'), 8000); sock.heard = at;
    return {
      message: s => {
        const now = sock.heard = Date.now(); tokens = Math.min(400, tokens + (now - at) * .16); at = now; if (--tokens < 0) { sock.close(4008, 'Too many messages'); return; } if (typeof s !== 'string' || s.length > 48 * 1024) return;
        if (me?.match && s.startsWith('{"t":"c"')) { me.match.thread.post({ t: 'in', uid: me.uid, s }); return; } let m; try { m = JSON.parse(s); } catch { return; } if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
        if (!me) { if (m.t !== 'hello') return; clearTimeout(late); if (m.v !== PROTOCOL) { sock.send(JSON.stringify({ t: 'note', text: 'This page and the server are different versions. Reload the page' })); sock.close(4001, 'Version'); return; } me = this.arrive(sock, m); return; }
        try { this.heard(me, m, s); } catch (e) { console.error('message', m.t, e); }
      },
      closed: () => { clearTimeout(late); if (me && me.sock === sock) this.away(me); },
    };
  }
  arrive(sock, m) {
    const [acc, token] = this.store.open(m.token); this.store.dress(acc, m); let p = this.online.get(acc.uid); if (p) { const old = p.sock; p.sock = sock; if (old && old !== sock) { try { old.send(JSON.stringify({ t: 'note', text: 'You connected from somewhere else' })); } catch { /* already closed */ } old.close(4002, 'Replaced'); } } else { p = new Person(acc, sock); this.online.set(acc.uid, p); } p.day(m.night); p.hide = m.hide === true;
    p.match = null; for (const M of this.matches.values()) if (M.people.has(p.uid) && !M.left.has(p.uid)) p.match = M; p.send({ t: 'welcome', uid: p.uid, token, profile: acc.profile, players: this.online.size, match: p.match?.id || null }); if (p.party) this.tell(p.party); if (p.match?.up) p.match.thread.post({ t: 'join', uid: p.uid }); return p;
  }
  away(p) { p.sock = null; this.unqueue(p); if (p.party) this.leaveParty(p); this.online.delete(p.uid); if (p.match) p.match.thread.post({ t: 'off', uid: p.uid }); }
  heard(p, m, s) {
    switch (m.t) {
      case 'ping': p.send(`{"t":"pong","players":${this.online.size}}`); break;
      case 'look': p.day(m.night); p.hide = m.hide === true; if (!p.match) { this.store.dress(p.acc, m); if (p.party) this.tell(p.party); } break;
      case 'board': if (this.board) { const now = Date.now(), all = now > p.watch; p.watch = now + 40000; p.send({ t: 'rows', n: this.online.size, rows: all ? this.board.rows : [] }); } break;
      case 'act': { const r = this.store.act(p.acc, m.name, m.args); p.send({ t: 'did', id: Number(m.id) || 0, r, profile: p.acc.profile }); break; }
      case 'party': this.party(p, m); break;
      case 'say': this.say(p, m); break;
      case 'voice': this.voice(p, m); break;
      case 'queue': this.enqueue(p, m); break;
      case 'unqueue': this.unqueue(p); break;
      case 'ready': case 'next': p.match?.thread.post({ t: 'in', uid: p.uid, s }); break;
      case 'leave': if (p.match) { p.match.left.add(p.uid); p.match.thread.post({ t: 'leave', uid: p.uid }); p.match = null; if (p.party) this.tell(p.party); } break;
    }
  }

  // ================================================================ parties
  code() { let c; do c = newCode(); while (this.parties.has(c)); return c; }
  show(P) { return { t: 'party', party: { code: P.code, leader: P.list[0].uid, mode: P.mode || null, members: P.list.map((m, i) => ({ uid: m.uid, name: m.name, look: m.acc.profile.look, rank: m.rank, side: m.side, leader: !i, busy: !!m.match || m.out, mic: m.mic, deaf: m.deaf, at: m.at })) } }; }
  tell(P) { const s = this.show(P); for (const m of P.list) m.send(s); }
  leaveParty(p) { const P = p.party; if (!P) return; this.unqueue(p); p.party = null; P.list.splice(P.list.indexOf(p), 1); p.send({ t: 'party', party: null }); if (P.list.length) this.tell(P); else this.parties.delete(P.code); }
  party(p, m) {
    if (m.op === 'leave') { this.leaveParty(p); return; } if (m.op === 'me') { this.state(p, m); return; } if (m.op === 'dance') { if (p.party && typeof m.id === 'string' && /^[\w-]{1,48}$/.test(m.id) && this.often(p, 'steps', 4, 1200)) for (const q of p.party.list) if (q !== p && !q.match) q.send({ t: 'dance', uid: p.uid, id: m.id }); return; } if (p.match) return; if (m.op === 'create') { if (p.party) return; const P = { code: this.code(), list: [p], mode: null }; p.side = 0; if (Object.hasOwn(MODES, m.mode)) P.mode = m.mode; this.parties.set(P.code, P); p.party = P; this.tell(P); return; }
    if (m.op === 'join') { const P = this.parties.get(String(m.code || '').toUpperCase().slice(0, 8)); if (!P) { p.note('No party has that code'); return; } if (P === p.party) return; if (P.list.length >= 4) { p.note('That party is full'); return; } if (P.list[0].queue) { p.note('That party is already looking for a match'); return; } this.leaveParty(p); this.unqueue(p); p.side = P.list.filter(q => q.side).length * 2 < P.list.length ? 1 : 0; P.list.push(p); p.party = P; this.tell(P); return; }
    const P = p.party; if (!P) return; if (m.op === 'side') { const q = P.list.find(x => x.uid === m.uid); if (!q || (q !== p && P.list[0] !== p) || (m.side !== 0 && m.side !== 1)) return; q.side = m.side; this.tell(P); }   // everybody picks their own side, the leader anybody's
    else if (m.op === 'mode' && P.list[0] === p && Object.hasOwn(MODES, m.mode) && P.mode !== m.mode) { P.mode = m.mode; this.tell(P); }
  }

  /** what the others in the party see of somebody: is the microphone on, do they hear the party, and who are they in which match (their character moves its mouth, and only the team can be spoken to) */
  state(p, m) {
    const w = n => typeof n === 'string' && /^[\w-]{1,24}$/.test(n), a = m.at, at = a && typeof a === 'object' && w(a.id) && Number.isInteger(a.a) && a.a >= 0 && a.a < 1e6 && Number.isInteger(a.t) && a.t >= 0 && a.t < 200 ? { id: a.id, a: a.a, t: a.t } : null, mic = m.mic === 1 || m.mic === 2 ? m.mic : 0, deaf = m.deaf === true;
    if (JSON.stringify([mic, deaf, at]) === JSON.stringify([p.mic, p.deaf, p.at]) || !this.often(p, 'mood', 12, 400)) return; p.mic = mic; p.deaf = deaf; p.at = at; if (p.party) this.tell(p.party);
  }
  /** somebody may do something n times at once and then every ms */
  often(p, k, n, ms) { const B = p[k] ||= { n, at: Date.now() }, now = Date.now(); B.n = Math.min(n, B.n + (now - B.at) / ms); B.at = now; if (B.n < 1) return false; B.n--; return true; }
  /** written to the party, and to nobody else */
  say(p, m) { const P = p.party; if (!P || P.list.length < 2) return; const text = cleanText(m.text); if (!text) return; if (!this.often(p, 'words', 5, 1100)) { p.note('Not so fast: that was not sent'); return; } for (const q of P.list) if (q !== p) q.send({ t: 'said', uid: p.uid, text }); }
  /** a piece of a voice for the party. whoever has a slow connection misses it instead of getting it late */
  voice(p, m) { const P = p.party; if (!P || P.list.length < 2 || typeof m.d !== 'string' || m.d.length > 4000 || !/^[\w+/=.]+$/.test(m.d) || !this.often(p, 'air', 40, 38)) return; const s = JSON.stringify({ t: 'voice', uid: p.uid, d: m.d }), to = Array.isArray(m.to) ? m.to : null; for (const q of P.list) if (q !== p && !q.deaf && (!to || to.includes(q.uid)) && q.sock?.open && !(q.sock.load > 2e5)) q.send(s); }

  // ================================================================ matchmaking
  /** one queue per mode. the first group starts the clock; when it runs out the match starts and bots take the empty places */
  enqueue(p, m) {
    const M = Object.hasOwn(MODES, m.mode) ? MODES[m.mode] : null; if (!M?.online || p.match || p.queue) return; const P = p.party, list = P ? P.list : [p]; if (P && P.list[0] !== p) { p.note('The party leader starts the match'); return; } if (M.friends && list.length < 2) { p.note(`${M.name}: nobody else is in your party yet`); return; }
    if (list.some(q => q.match || q.out)) { p.note('Someone in the party is still in a match'); return; } if (this.matches.size >= this.limit) { p.note('All matches are full right now. Try again in a minute'); return; } this.line(m.mode, [...list], m.fill === false, m.bots === true || (!M.br && list.length > 1) ? p.uid : '', M.studio ? clean(m.island) : null);   // friends who want to play against each other get a match of their own
  }
  /** puts a group into the queue of a mode. lone: nobody else comes into their team. alone: a queue of their own that nobody else can join, so bots fill the match */
  line(mode, list, lone = false, alone = '', island = null) { let Q = this.queues.get(mode + alone); if (!Q) Q = this.open(mode, alone); const M = MODES[mode], G = { list, island, lone: lone === true && !!M.br && M.team > 1 && !M.ranked && !M.cup }; Q.groups.push(G); for (const q of list) q.queue = Q; this.news(Q); return G; }
  open(mode, alone = '') { const Q = { key: mode + alone, mode, alone: !!alone, groups: [], until: Date.now() + (alone ? 1 : this.wait) * 1000 }; this.queues.set(Q.key, Q); return Q; }
  shut(Q) { if (this.queues.get(Q.key) === Q) this.queues.delete(Q.key); }
  unqueue(p) { const Q = p.queue; if (!Q) return; const i = Q.groups.findIndex(G => G.list.includes(p)); if (i >= 0) for (const q of Q.groups.splice(i, 1)[0].list) { q.queue = null; q.send({ t: 'queue', queue: null }); } if (!Q.groups.length) this.shut(Q); else this.news(Q); }
  count(Q) { return Q.groups.reduce((a, G) => a + G.list.length, 0); }
  news(Q) { const n = this.count(Q), left = Math.max(0, Math.ceil((Q.until - Date.now()) / 1000)), s = { t: 'queue', queue: { mode: Q.mode, n, left: Q.hold ? 0 : left, max: rulesOf(Q).players } }; for (const G of Q.groups) for (const p of G.list) p.send(s); return [n, left]; }
  tick() { for (const Q of [...this.queues.values()]) { const [n, left] = this.news(Q); if (Q.hold || !n) continue; if (left <= 0 || n >= Math.min(this.seats, rulesOf(Q).players)) { this.shut(Q); this.launch(Q); } } }
  launch(Q) {
    const m = rulesOf(Q, this.count(Q)), teams = Array.from({ length: m.versus ? 2 : Math.ceil(m.players / m.team) }, () => []), groups = [...Q.groups].sort((a, b) => b.list.length - a.list.length), rest = [], most = Q.alone ? Infinity : Math.min(this.seats, m.players); let n = 0; for (const G of groups) { if (n + G.list.length > most || !this.place(m, teams, G.list, Q.alone, G.lone)) rest.push(G); else n += G.list.length; }
    if (rest.length) { const R = this.open(Q.mode); R.groups = rest; for (const G of rest) for (const p of G.list) p.queue = R; } const people = []; teams.forEach((t, i) => { for (const p of t) people.push({ uid: p.uid, name: p.name, team: i, lone: !!t.lone, look: { ...p.acc.profile.look }, emotes: p.acc.profile.owned ? carried(p.acc.profile) : [...p.acc.profile.emotes], night: p.night, hide: p.hide }); }); if (!people.length) return;
    const id = hex(8), thread = this.spare || this.fresh(), M = { id, mode: Q.mode, thread, people: new Set(people.map(p => p.uid)), left: new Set(), up: false }; this.spare = null; this.matches.set(id, M); for (const G of groups) if (!rest.includes(G)) for (const p of G.list) { p.queue = null; p.match = M; }
    thread.match = M; thread.post({ t: 'begin', o: { id, mode: Q.mode, seed: Math.floor(Math.random() * 1e9), season: this.season(), difficulty: m.ranked ? rankSkill(people.reduce((a, q) => a + (this.online.get(q.uid)?.rank || 0), 0) / people.length) : m.cup ? CUP_LEVEL : BOT_LEVEL, people, isle: this.isle ?? START.isle, board: !!this.board, island: groups[0].island } }); this.log(`match ${id} ${Q.mode}: ${people.length} players`); this.launched(M);
  }
  /** finds teams for a group. a party that is too big for one team becomes several, so friends always share the match. lone: a team that nobody else may join */
  place(m, teams, list, alone, lone = false) {
    if (m.versus) { for (const p of list) (alone ? teams[p.side] : teams[teams[1].length < teams[0].length ? 1 : 0]).push(p); return true; } const did = [];
    for (let i = 0; i < list.length; i += m.team) { const L = list.slice(i, i + m.team), T = !lone && teams.filter(t => t.length && !t.lone && t.length + L.length <= m.team).sort((a, b) => b.length - a.length)[0] || teams.find(t => !t.length); if (!T) { for (const [t, n] of did) { t.splice(-n); t.lone = false; } return false; } T.push(...L); T.lone = lone; did.push([T, L.length]); } return true;
  }
  /** a match has begun */
  launched() {}

  // ================================================================ matches
  fresh() { const w = this.thread(); w.onmessage = m => this.from(w, m); w.onerror = e => { console.error('match thread', e); this.end(w.match, 'The match stopped because of an error'); if (this.spare === w) this.spare = null; }; w.onexit = () => { if (this.spare === w) this.spare = null; this.end(w.match); }; return w; }
  /** a thread with everything loaded waits for the next match, so nobody waits for a cold start */
  warm() { if (!this.spare && !this.stopping && this.matches.size < this.limit) this.spare = this.fresh(); }
  from(w, m) {
    const M = w.match; if (!M) { if (m.t === 'crash') w.onerror(m.error); return; } switch (m.t) {
      case 'send': for (const [uid, s] of m.m) { const p = this.online.get(uid); if (p?.match === M) p.send(s); } break;
      case 'up': M.up = true; for (const uid of M.people) if (this.online.get(uid)?.match === M) w.post({ t: 'join', uid }); break;
      case 'stats': this.stats(m.uid, m.stats); break;
      case 'result': this.result(M, m); break;
      case 'scores': this.scores(m.rows); break;
      case 'prize': this.prize(M, m); break;
      case 'token': this.token(M, m); break;
      case 'find': this.find(M, m); break;
      case 'crash': console.error('match', M.id, m.error); this.end(M, 'The match stopped because of an error'); break;
      case 'closed': this.end(M); break;
    }
  }
  stats(uid, s) { this.store.stats(uid, s); }
  result(M, m) { const book = m.rec && this.store.book(m.uid, m.rec, m.coins), p = this.online.get(m.uid); if (!p) return; if (p.match === M) p.send({ t: 'end', r: { ...m.r, book } }); this.profile(p); }
  /** points of a tournament, for everybody who is looking at the leaderboard */
  scores(rows) { const out = this.board?.put(rows); if (!out?.length) return; this.store.touch(); const now = Date.now(), s = JSON.stringify({ t: 'rows', n: this.online.size, rows: out }); for (const p of this.online.values()) if (now < p.watch) p.send(s); }
  /** a tournament is over: what one of its players has won */
  prize(M, m) { const book = this.store.cup(m.uid, m.rec), p = this.online.get(m.uid); if (!p) return; p.send({ t: 'prize', book }); this.profile(p); }
  /** somebody, or a teammate, has found something in a chest: a thing to wear, or a DriftFall token */
  find(M, m) { const f = this.store.find(m.uid, M.id, m.kind, m.r), p = this.online.get(m.uid); if (!f || !p) return; this.profile(p); if (p.match === M) p.send({ t: 'find', f, by: m.by, box: m.box }); }
  token(M, m) { if (!this.store.token(m.uid, M.id)) return; const p = this.online.get(m.uid); if (p) this.profile(p); }
  profile(p) { p.send({ t: 'profile', profile: p.acc.profile }); }
  end(M, why) { if (!M || !this.matches.delete(M.id)) return; for (const uid of M.people) { const p = this.online.get(uid); if (p?.match !== M) continue; p.match = null; p.send({ t: 'closed' }); if (why) p.note(why); this.profile(p); if (p.party) this.tell(p.party); } M.thread.match = null; setTimeout(() => M.thread.kill(), 300); this.log(`match ${M.id} ended`); }
  stop() { this.stopping = true; clearInterval(this.timer); }
}
