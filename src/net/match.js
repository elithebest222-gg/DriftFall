// One online match. Runs the same Game the browser runs, without a picture, and is the only place where anything is decided:
// clients send which keys they press, this file sends back what happened.
import * as THREE from '../../vendor/three/three.module.js';
import { loadModels, Ghost, Relay } from './ghost.js';
import { Game } from '../game.js';
import { Actor } from '../player.js';
import { ACTS } from '../acts.js';
import { audio } from '../audio.js';
import { MODE, MODE_AT, FLAG, KEY, LOADS, TASKS, packInv, packItem, packRef, openRef, q2, q3 } from './wire.js';
import { EMOTES } from '../config.js';
import { readSeason } from '../seasons.js';
import { standings } from '../cups.js';
import { clamp } from '../util.js';
export { loadModels };

export const TICK = 1 / 30, REWIND = .32, GRACE = 60, BREAK = 25;   // BREAK: seconds between two matches of a tournament
const SENDS = new Set(['select', 'drop', 'swap', 'emote', 'stopuse', 'mode', 'build', 'editing', 'edit', 'give', 'repair', 'trap', 'ping', 'door', 'doors', 'carry']), num = v => typeof v === 'number' && Number.isFinite(v), HISTORY = 16;

export class Match {
  /** o: {id, mode, seed, season, difficulty, people:[{uid, name, team, look, emotes, night}], cup: a tournament that has already begun, see cups.js}. out: {send(uid, text), post(message)} */
  constructor(o, out) {
    this.o = o; this.out = out; this.relay = new Relay(); this.gone = []; this.tick = 0; this.idle = 0; this.closed = false; this.started = false; this.wait = 0; const relay = this.relay, M = this;
    audio.play = (n, p) => relay.sound(n, p); audio.ui = audio.loop = audio.sources = audio.playMusic = audio.silence = () => {};
    const app = {
      headless: true, scene: new THREE.Scene(), renderer: null, cam: null, input: null, quality: {}, ui: relay.all, net: null, makeFx: () => relay.fx, makeChar: (look, a) => new Ghost(look, a, relay), screen: a => a.screen ??= relay.screen(a),
      bump: (a, k, n) => { const s = this.stats[a.uid] ??= {}; s[k] = (s[k] || 0) + n; }, book: (a, rec, coins) => { a.booking = { rec, coins }; return null; },
      shot: (a, it, ends) => { let far = 0; for (let i = 0; i < ends.length; i++) if (i % 4 < 3) ends[i] = q2(ends[i]); void far; relay.add(['s', a.id, it.id, it.rarity || 0, ends], a, 330); },
      projectile: s => { this.nextShot++; relay.add(['j', s.kind, s.a.id, s.id || (s.w ? s.a.inv.current()?.id || 'launcher' : s.what), q2(s.p.x), q2(s.p.y), q2(s.p.z), q2(s.v.x), q2(s.v.y), q2(s.v.z), s.life, s.to?.id || 0], s.p, 330); },
      token: a => this.out.post({ t: 'token', uid: a.uid }), find: (a, kind, r, by, box) => this.out.post({ t: 'find', uid: a.uid, kind, r, by, box }),
      targetDown: i => relay.state(['tg', i]), boxOpened: b => relay.state(['bo', b.id]), itemNew: e => relay.state(['in', ...M.item(e)]), itemRest: e => relay.state(['ir', e.id, q2(e.x), q2(e.y), q2(e.z)]), itemGone: e => relay.state(['ig', e.id]),
      pieceNew: p => relay.state(['b', ...M.piece(p)]), pieceEdit: p => relay.state(['e', p.key, p.mask, p.dir]), pieceHp: p => relay.hp.set(p, true), pieceGate: p => relay.state(['dr', p.key, p.gate.to, !p.gate.to && p.gate.no ? 1 : 0]), pieceMend: p => relay.state(['m', p.key, Math.round(p.hp), p.mat]),
      trapNew: t => relay.state(['tn', ...M.trap(t)]), trapFire: t => relay.state(['tf', t.id]), trapGone: t => relay.state(['tx', t.id]),
      pieceGone: (p, c) => { relay.hp.delete(p); const r = p.isPiece ? p.key : p.id; if (!p.isPiece || p.world) this.gone.push(r); relay.state(['g', r, c ? 1 : 0]); },
      cardNew: c => relay.state(['cn', ...M.card(c)]), cardGone: (c, s) => relay.state(['cg', c.id, s]), vanUsed: v => relay.state(['vu', v.id, q2(v.cool)]),
    };
    this.stats = {}; this.nextShot = 1; relay.onResult = (a, r) => { const { book, ...rest } = r; void book; this.flush(); this.out.post({ t: 'result', uid: a.uid, r: rest, ...a.booking }); };
    const g = this.g = relay.g = new Game(app, o.mode, { role: 'server', id: o.id, seed: o.seed, season: readSeason(o.season), difficulty: o.difficulty, isle: o.isle, cup: o.cup, island: o.island, people: o.people.map(p => ({ ...p, remote: true })) });
    this.humans = g.actors.filter(a => a.human); this.byUid = new Map(this.humans.map(a => [a.uid, a])); for (const a of this.humans) { const p = o.people.find(p => p.uid === a.uid); a.night = p.night; a.hide = p.hide === true; } for (const a of this.humans) a.link = { queue: [], budget: .25, on: false, ready: false, ack: 0, view: 0, quiet: 0, off: 0, rev: -1, seen: new Map(), full: false };
    // the closest person decides how much detail bots and effects deserve
    g.near = (x, z) => { let d = 1e6; for (const a of this.humans) if (a.link.on) d = Math.min(d, Math.hypot(a.x - x, a.z - z)); return d; };
    for (const a of g.actors) { a.slow = ''; a.past = back => past(a, g.time - back); a.hist = []; a.spawn = (...v) => { Actor.prototype.spawn.apply(a, v); a.hist.length = 0; a.slow = ''; relay.state(['sp', a.id, q2(a.x), q2(a.y), q2(a.z), q3(a.yaw), MODE.indexOf(a.mode)]); if (a.link) a.link.queue.length = 0; }; } relay.list.length = 0;
  }
  // ---------------------------------------------------------------- how things are written down
  item(e) { return [e.id, packItem(e.it), q2(e.x), q2(e.y), q2(e.z), q2(e.vx), q2(e.vy), q2(e.vz)]; }
  piece(p) { return [p.kind, p.i, p.L, p.j, p.ax ?? 0, p.dir ?? 0, p.mat, p.mask, p.owner?.id || 0, Math.round(p.hp)]; }
  trap(t) { return [t.id, t.p.key, t.side, t.by?.id || 0, q2(Math.max(0, t.cool))]; }
  card(c) { return [c.id, c.who.id, q2(c.x), q2(c.y), q2(c.z), q2(c.t)]; }
  /** what changes rarely: health state, what is in the hands, emote, interaction */
  slowOf(a) { const it = a.inv.current(), t = a.task; return [a.alive ? 1 : 0, a.downed ? 1 : 0, a.dummy || a.downed || a.load || a.emote || a.mode === 'glide' || a.mode === 'dive' || !a.alive ? '-' : a.building ? 'b' : it ? `${it.type[0]}:${it.id}:${it.rarity || 0}` : 'p', a.emote || 0, a.kills, t ? [TASKS.indexOf(t.kind), packRef(t.ref), t.dur] : 0, a.reviver?.id || 0, a.gone ? 1 : 0, a.away ? 1 : 0, !a.alive && a.backAt ? q2(a.backAt) : 0, a.load ? [LOADS.indexOf(a.load.how), a.load.v.id, a.load.how === 'on' ? 0 : q3(a.load.yaw)] : 0]; }
  flags(a) { const f = FLAG, u = a.use?.pose; return (a.alive ? f.alive : 0) | (a.downed ? f.downed : 0) | (a.grounded ? f.grounded : 0) | (a.crouched ? f.crouched : 0) | (a.sprinting ? f.sprinting : 0) | (a.ads ? f.ads : 0) | (a.clock - a.lastShot < .7 || a.ctl.fire ? f.aim : 0) | (a.building ? f.building : 0) | (u === 'drink' ? f.drink : u === 'wrap' ? f.wrap : 0) | (a.burnT > 0 ? f.burn : 0) | (a.chillT > 0 ? f.chill : 0) | (a.climb ? f.climb : 0) | MODE.indexOf(a.mode) << MODE_AT; }
  /** what a client needs to build the scene, before it reports ready */
  init(a, resume) { const g = this.g; return { t: 'match', island: g.studio?.data, id: g.id, mode: g.mode.id, map: g.world.own?.print, seed: g.seed, season: g.season?.raw || null, difficulty: g.difficulty, you: a.id, resume: !!resume, isle: g.warm, emotes: a.emotes, cup: g.cup ? [g.cup.round, g.cup.of, ...g.cup.now(a.team)] : 0, actors: g.actors.map(b => [b.id, b.name, b.team, b.human ? 1 : b.dummy ? 2 : 0, b.look]) }; }
  /** the complete current state */
  full(a) {
    const g = this.g, b = g.bus, S = []; for (const p of g.world.structures.pieces.values()) if (!p.world || p.edited) S.push(this.piece(p)); const { x0, z0, dx, dz, yaw, s, open } = b || {};
    return { t: 'full', T: q3(g.time), phase: g.phase, count: g.count, go: this.started, score: g.score, made: g.made?.pack(), yaw: q3(a.yaw), bus: b ? { x0, z0, dx, dz, yaw, s, open } : null, storm: g.storm?.pack() || null, boxes: g.loot.boxes.map(q => [g.world.spots.indexOf(q.s), q.opened ? 1 : 0]), items: [...g.loot.items].map(e => this.item(e)), pieces: S, doors: [...g.world.structures.gates].filter(p => p.gate.to).map(p => [p.key, p.gate.to]), traps: [...g.traps.list.values()].map(t => this.trap(t)), gone: this.gone, cards: [...g.team.cards].map(c => this.card(c)), held: g.actors.filter(q => q.card).map(q => [q.id, q.card]), vans: g.world.vans.map(v => q2(v.cool)), slow: g.actors.map(q => [q.id, ...this.slowOf(q)]), at: g.actors.map(q => this.rec(q, a)), me: this.me(a), inv: packInv(a.inv), result: a.result ? 1 : 0, xp: 0, pts: g.cup ? g.cup.now(a.team) : 0 };
  }
  rec(a, viewer) { const show = a.team === viewer.team || (viewer.marks?.get(a.id) || -9) > this.g.time - 5; return [a.id, Math.round(a.x * 100), Math.round(a.y * 100), Math.round(a.z * 100), Math.round(a.yaw * 1000), Math.round(a.pitch * 100), Math.round(a.vx * 20), Math.round(a.vy * 20), Math.round(a.vz * 20), this.flags(a), show ? Math.ceil(a.hp) : 100, show ? Math.ceil(a.sh) : 0]; }
  me(a) { return [q3(a.x), q3(a.y), q3(a.z), q3(a.vx), q3(a.vy), q3(a.vz), MODE.indexOf(a.mode), q2(a.hp), q2(a.sh), a.task ? TASKS.indexOf(a.task.kind) : 0, q2(Math.max(0, a.chillT)), a.burnT > 0 ? 1 : 0, (a.soft ? 1 : 0) | (a.flung ? 2 : 0)]; }

  // ---------------------------------------------------------------- messages from the players
  connect(uid) { const a = this.byUid.get(uid); if (!a || a.gone) return; const L = a.link, back = L.on || L.ready; L.on = true; L.ready = false; L.off = 0; a.away = false; this.send(a, this.init(a, back)); if (a.cupMsg) this.send(a, { ...a.cupMsg, next: Math.max(0, Math.round(this.rest)) || 0 }); }
  disconnect(uid) { const a = this.byUid.get(uid); if (!a) return; a.link.on = a.link.ready = false; a.link.off = 0; a.away = true; a.link.queue.length = 0; }
  leave(uid) { const a = this.byUid.get(uid); if (!a || a.gone) return; this.disconnect(uid); this.quit(a, 'left the match'); this.flush(); }
  quit(a, why) { const g = this.g; if (a.gone) return; a.gone = true; if (!a.result && g.phase !== 'over') { a.alone = true; g.result(a, false, g.lastPlace, null); } if (a.alive) { g.src = null; g.eliminate(a, a.downed ? a.knockedBy : null, why); } g.deserted(a.team); }
  send(a, m) { this.out.send(a.uid, typeof m === 'string' ? m : JSON.stringify(m)); }
  receive(uid, m) {
    const a = this.byUid.get(uid), L = a?.link; if (!L?.on) return; if (m.t === 'next') { a.nextUp = true; return; }
    if (m.t === 'ready') { L.ready = true; L.full = true; L.queue.length = 0; L.rev = -1; L.base = num(m.seq) ? m.seq : 0; L.ack = L.base; return; }
    if (m.t !== 'c' || !Array.isArray(m.c) || m.c.length > 40 || !L.ready) return; if (Number.isInteger(m.v)) L.view = m.v; for (const c of m.c) if (Array.isArray(c) && num(c[0]) && c[0] > L.ack && (!L.queue.length || c[0] > L.queue[L.queue.length - 1][0])) L.queue.push(c); if (L.queue.length > 90) { L.ack = L.queue[L.queue.length - 31][0]; L.queue.splice(0, L.queue.length - 30); }
  }
  /** applies the queued input of one player. nobody gets more simulated time than has really passed */
  drive(a, dt) {
    const L = a.link, g = this.g, c = a.ctl; L.budget = Math.min(.5, L.budget + dt); L.quiet += dt;
    while (L.queue.length && L.budget > 0) {
      const [seq, ms, mx, mz, keys, yaw, pitch, ax, ay, az, view, ref, acts] = L.queue[0]; if (![ms, mx, mz, keys, yaw, pitch, ax, ay, az, view].every(num)) { L.queue.shift(); continue; } const step = clamp(ms / 1000, .001, .05); if (step > L.budget + .001) break; L.queue.shift(); L.budget -= step; L.ack = seq; L.quiet = 0; const m = Math.hypot(mx, mz), k = m > 1 ? 1 / m : 1;
      if (a.alive) { a.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); a.pitch = clamp(pitch, -1.45, 1.42); } a.seq = seq; a.aimAt = [ax, ay, az]; a.rewind = clamp(g.time - view, 0, REWIND); a.pick = openRef(ref, g); g.src = a;
      if (Array.isArray(acts)) for (const v of acts.slice(0, 10)) { if (!Array.isArray(v) || !SENDS.has(v[0]) || v.length > 9 || v.some(q => q !== null && typeof q === 'object')) continue; const r = ACTS[v[0]](g, a, ...v.slice(1)); if (r === false || r === null) L.rev = -1; }
      const held = g.phase === 'ready' ? 0 : k; c.mx = mx * held; c.mz = mz * held; c.sprint = !!(keys & KEY.sprint); c.crouch = !!(keys & KEY.crouch); c.walk = !!(keys & KEY.walk); c.jump ||= !!(keys & KEY.jump); c.fire = !!(keys & KEY.fire) && !a.building; c.fired = !!(keys & KEY.fired) && !a.building; c.aim = !!(keys & KEY.aim); c.reload ||= !!(keys & KEY.reload); c.use = !!(keys & KEY.use); c.used = !!(keys & KEY.used); g.stepActor(a, step); if (g.live && a.link.queue.length > 6) L.budget += .004;   // work off a backlog a little faster
    }
    if (L.quiet > .3) { c.mx = c.mz = 0; c.fire = c.fired = c.aim = c.use = c.used = c.jump = c.reload = c.sprint = false; a.rewind = 0; if (a.emote && EMOTES[a.emote] && !L.on) a.stopEmote(); g.stepActor(a, dt); L.budget = Math.min(L.budget, .3); } a.rewind = 0; g.src = null;
  }

  // ---------------------------------------------------------------- the loop
  step(dt = TICK) {
    const g = this.g, H = this.humans; if (this.closed) return; this.tick++; if (!this.started) { this.wait += dt; const on = H.filter(a => a.link.on); if ((on.length && on.every(a => a.link.ready) && on.length === H.filter(a => !a.gone).length) || this.wait > 25) { this.started = true; this.relay.state(['go']); } this.deliver(); if (this.wait > 40 && !on.length) this.close(); return; }
    const circle = () => g.storm && g.storm.state + g.storm.phase, storm = circle(); for (const a of H) { this.drive(a, dt); if (!a.link.on && !a.gone && (a.link.off += dt) > GRACE) this.quit(a, 'lost the connection'); } g.update(dt);
    for (const a of g.actors) { a.hist.push([g.time, a.x, a.y, a.z, a.downed, a.crouched, a.mode]); if (a.hist.length > HISTORY) a.hist.shift(); if (a.hitT !== a.hitWas) a.hitWas = a.hitT; }
    if (g.phase !== (this.phase ?? 'count')) { this.phase = g.phase; this.relay.state(['ph', g.phase, g.count || 0]); } const score = g.score.join(); if (score !== (this.score ?? '0,0')) { this.score = score; this.relay.state(['sc', ...g.score]); } if (g.made) { const s = g.made.pack(), k = s.slice(1).join(); if (k !== this.made || this.tick % 60 === 0) { this.made = k; this.relay.state(['md', ...s]); } } if (g.storm && (circle() !== storm || this.tick % 150 === 0)) this.relay.state(['sm', g.storm.pack()]); if (g.bus && this.tick % 30 === 0) this.relay.state(['bs', q2(g.bus.s), g.bus.open ? 1 : 0]);
    this.deliver(); if (this.tick % 150 === 0) this.flush();
    const live = H.some(a => a.link.on && !a.gone), wait = H.some(a => !a.gone && !a.link.on && !a.result); if (!live && !wait) this.idle += dt * (H.every(a => a.gone) ? 40 : 8); else if (g.phase === 'over' && !(this.rest < 1e6)) this.idle += dt; else this.idle = 0; if (g.cup) this.cup(dt); if (this.idle > (g.cup ? 90 : 24)) this.close();
  }
  /** a tournament: once nobody who plays is left in the match its table is made and everybody sees it. after a break the next match begins with the same players, see runner.js */
  cup(dt) {
    const g = this.g, C = g.cup, H = this.humans.filter(a => !a.gone); if (this.o.board && !(this.tick % 90)) this.scores(); if (!H.length || this.next) return;
    if (this.rest === undefined) {
      if (g.phase !== 'over' && !H.every(a => a.result)) return; if ((this.calm = (this.calm ?? 2.5) - dt) > 0) return; g.phase = 'over'; const T = C.close(), last = C.round >= C.of; this.rest = last ? 1e9 : BREAK; this.flush();
      for (const a of H) { a.cupMsg = { t: 'cup', table: { ...T, mine: a.team }, next: last ? 0 : BREAK }; this.send(a, a.cupMsg); if (last) this.out.post({ t: 'prize', uid: a.uid, rec: C.record(a) }); } return;
    }
    if (this.rest > 1e6) return; this.rest -= dt; const on = H.filter(a => a.link.on); if (on.length && on.every(a => a.nextUp)) this.rest = Math.min(this.rest, .5); if (this.rest > 0 || !on.length) return;
    this.next = { ...this.o, id: `${String(this.o.id).split('.')[0]}.${C.round + 1}`, seed: Math.floor(Math.random() * 1e9), people: this.o.people.filter(p => H.some(a => a.uid === p.uid)), cup: C.series() };
  }
  /** the leaderboard of the server hears about every change */
  scores() {
    const g = this.g, C = g.cup, S = standings(C.rows(), g.mode), rows = this.humans.filter(a => !a.hide).map(a => { const r = S.find(q => q.t === a.team), live = !a.gone && this.rest === undefined; return { id: a.uid, name: a.name, skin: a.look.outfit, cup: g.mode.event, night: a.night, pts: r.pts, e: r.e, w: r.wins, n: C.round, live }; }), k = JSON.stringify(rows);
    if (k === this.said) return; this.said = k; const t = Date.now(); this.out.post({ t: 'scores', rows: rows.map(r => ({ ...r, t })) });
  }
  close() { if (this.closed) return; this.closed = true; if (this.g.cup && this.o.board) this.scores(); for (const a of this.humans) if (!a.result && !a.gone) this.g.result(a, false, Math.max(2, this.g.lastPlace), null); this.flush(); this.out.post({ t: 'closed' }); }
  flush() { for (const uid in this.stats) { this.out.post({ t: 'stats', uid, stats: this.stats[uid] }); } this.stats = {}; }

  /** one message per player: events nearby, bodies nearby, their own state */
  deliver() {
    const g = this.g, R = this.relay; for (const p of R.hp.keys()) R.add(['h', p.isPiece ? p.key : p.id, Math.round(p.hp)], p.isPiece ? p.o : p, 70); R.hp.clear(); for (const a of g.actors) { const s = JSON.stringify(this.slowOf(a)); if (s !== a.slow) { a.slow = s; R.state(['st', a.id, ...JSON.parse(s)]); } }
    // spawns and body states go first: changing what is in the hands would cut off an animation that started in the same tick
    const rank = e => e.s.startsWith('["sp"') ? 0 : e.s.startsWith('["st"') ? 1 : 2, all = R.list, T = q3(g.time), list = [0, 1, 2].flatMap(k => all.filter(e => rank(e) === k)), now = this.tick, close = g.actors.length < 11 ? 1 : 2; for (const a of this.humans) {
      const L = a.link; if (!L.ready) continue; if (L.full) { L.full = false; this.send(a, this.full(a)); L.rev = a.inv.rev; for (const b of g.actors) L.seen.set(b.id, now); continue; }
      let v = a; if (!a.alive) { const b = g.byId.get(L.view); if (b && (b.team === a.team || !g.actors.some(q => q.alive && q.team === a.team))) v = b; } const E = [], A = [];
      for (const e of list) { if (e.src === a || (e.to && e.to !== a) || (e.at && Math.hypot(e.at.x - v.x, e.at.z - v.z) > e.r)) continue; E.push(e.s); }
      for (const b of g.actors) { if (b === a || b.mode === 'bus') continue; const d = Math.hypot(b.x - v.x, b.z - v.z), sky = b.mode === 'dive' || b.mode === 'glide', mate = b.team === a.team; if (!b.alive && (b.deadT || 0) > 3) continue; if (!mate && d > (sky ? 520 : 300)) continue; const every = d < 70 || b === v ? close : d < 160 ? 4 : 8; if (now - (L.seen.get(b.id) ?? -99) < every) continue; L.seen.set(b.id, now); A.push(this.rec(b, a)); }
      let s = `{"t":"s","T":${T},"n":${L.ack},"m":${JSON.stringify(this.me(a))}`; if (E.length) s += `,"e":[${E.join()}]`; if (A.length) s += `,"a":${JSON.stringify(A)}`; if (L.rev !== a.inv.rev || now % 90 === 0) { L.rev = a.inv.rev; s += `,"i":${JSON.stringify(packInv(a.inv))}`; } this.send(a, s + '}');
    } all.length = 0;
  }
}
/** where a body was at time t: shots are judged against what the shooter saw */
function past(a, t) { const H = a.hist, n = H.length; if (!n || t >= H[n - 1][0]) return a; let i = n - 1; while (i > 0 && H[i][0] > t) i--; const p = H[i], q = H[i + 1] || p, u = q === p ? 0 : clamp((t - p[0]) / (q[0] - p[0])); return { x: p[1] + (q[1] - p[1]) * u, y: p[2] + (q[2] - p[2]) * u, z: p[3] + (q[3] - p[3]) * u, downed: p[4], crouched: p[5], mode: p[6] }; }
