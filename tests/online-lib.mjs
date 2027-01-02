// Headless players for the online tests: the real client (src/net/client.js) without a picture, talking to a real server over a real socket.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { loadModels, Ghost } = await import('../src/net/ghost.js'), { NetGame } = await import('../src/net/client.js'), { PROTOCOL } = await import('../src/net/hub.js'), THREE = await import('../vendor/three/three.module.js'), { freshProfile } = await import('../src/progress.js'); await loadModels();
const WebSocket = createRequire(import.meta.url)('../vendor/ws/index.js'), ROOT = fileURLToPath(new URL('..', import.meta.url)); export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function until(f, ms = 8000, step = 15) { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) return null; await sleep(step); } }

export async function server(port, env = {}) {
  const data = env.DATA_DIR || mkdtempSync(join(tmpdir(), 'driftfall-')), log = [], p = spawn(process.execPath, ['server/index.mjs'], { cwd: ROOT, env: { ...process.env, PORT: port, HOST: '127.0.0.1', DATA_DIR: data, QUEUE_SECONDS: 2, ISLE_SECONDS: 0, ...env } }); p.stdout.on('data', d => log.push(String(d))); p.stderr.on('data', d => log.push('ERR ' + d)); const S = { url: `ws://127.0.0.1:${port}/ws`, http: `http://127.0.0.1:${port}`, data, log, get errors() { return log.filter(l => l.startsWith('ERR')); }, async stop(keep) { p.kill('SIGTERM'); await new Promise(r => { p.once('exit', r); setTimeout(r, 3000); }); if (!keep && !env.DATA_DIR) rmSync(data, { recursive: true, force: true }); } };
  if (!await until(() => log.join('').includes('server ready'), 15000)) throw new Error('The server did not start: ' + log.join('')); return S;
}
/** lag: one-way delay in ms, added in both directions */
export { PROTOCOL };
export class Player {
  constructor(name, { lag = 0, jitter = 0, outfit = 'ranger' } = {}) { this.name = name; this.lagMs = lag; this.jitter = jitter; this.look = { ...freshProfile().look, outfit }; this.got = []; this.ui = []; this.sounds = 0; this.game = null; this.token = ''; this.drive = null; this.due = [0, 0]; }
  later(k, f) { if (!this.lagMs) { f(); return; } const t = Math.max(this.due[k], Date.now() + this.lagMs + Math.random() * this.jitter); this.due[k] = t; setTimeout(f, t - Date.now()); }
  async connect(url) { this.url = url; const w = this.ws = new WebSocket(url); await new Promise((ok, no) => { w.once('open', ok); w.once('error', no); }); this.welcomed = null; w.on('message', d => { const s = String(d); this.later(0, () => { if (this.ws === w) this.hear(JSON.parse(s), s.length); }); }); w.on('close', (c, r) => { this.closed = [c, String(r)]; }); this.send({ t: 'hello', v: PROTOCOL, token: this.token, name: this.name, look: this.look, emotes: ['wave', 'groove'] }); if (!await until(() => this.welcomed, 6000)) throw new Error(this.name + ': no welcome'); return this; }
  send(m) { const w = this.ws, s = typeof m === 'string' ? m : JSON.stringify(m); this.later(1, () => { if (w.readyState === 1) w.send(s); }); }
  hear(m, n) {
    this.bytes = (this.bytes || 0) + n; switch (m.t) { case 'welcome': this.welcomed = m; this.uid = m.uid; this.token = m.token; this.profile = m.profile; break; case 'profile': this.profile = m.profile; break; case 'did': this.profile = m.profile; this.did = m; break; case 'party': this.party = m.party; break; case 'queue': this.queue = m.queue; break; case 'pong': this.players = m.players; break; case 'note': this.got.push(m.text); break;
      case 'match': if (this.game?.id === m.id) this.game.ready(); else this.join(m); break; case 'end': this.end = m.r; this.game?.net(m); break; case 'closed': this.shut = true; this.game?.net(m); break; default: this.game?.net(m); }
  }
  join(m) { const P = this, ui = new Proxy({}, { get: (_, n) => n === 'result' ? r => P.game.ended(r) : n === 'bannerEl' ? undefined : (...a) => { P.ui.push([n, ...a]); } }), none = new Proxy({ scale: 1 }, { get: (t, n) => n in t ? t[n] : () => {} }), relay = { add() {} }; this.app = { headless: true, scene: new THREE.Scene(), quality: {}, input: null, renderer: null, cam: null, ui, net: this, makeFx: () => none, makeChar: (l, a) => new Ghost(l, a, relay), leave: () => { this.left = true; } }; this.game = new NetGame(this.app, m, null); this.game.control = { update: dt => { if (this.game.synced) this.drive?.(this.game, this.game.player, this.game.player.ctl, dt); } }; this.game.ready(); this.t = performance.now(); clearInterval(this.timer); if (!this.sim) this.timer = setInterval(() => this.frame(), 16); }
  frame() { const n = performance.now(), dt = (n - this.t) / 1000; this.t = n; const g = this.game; if (!g) return; const c = g.player.ctl; c.mx = c.mz = 0; c.fire = c.sprint = c.use = c.aim = c.crouch = c.walk = false; g.update(dt); }
  get me() { return this.game.player; }
  /** the same person as another player sees them */
  sees(o) { return this.game.byId.get(o.me.id); }
  heard(n) { return this.ui.filter(u => u[0] === n); }
  drop() { this.ws.terminate(); }
  stop() { clearInterval(this.timer); this.ws?.close(); }
}
/** server and players in one process on a clock of their own: long matches in seconds, with the delay of a real connection, and the test can arrange things on the server side */
export class Sim {
  static async create(o = {}) { const { Match, TICK } = await import('../src/net/match.js'), { audio } = await import('../src/audio.js'), { START } = await import('../src/config.js'); START.isle = o.isle ?? 0; const S = new Sim(Match, TICK, audio, o); S.run(3, () => S.P.every(p => p.game?.synced)); return S; }
  constructor(Match, TICK, audio, { mode = 'squads', players = [{}, {}], season = null, difficulty = 'easy', seed = 7, id = 'sim' } = {}) {
    this.TICK = TICK; this.t = 1e6; performance.now = () => this.t; this.wire = []; this.n = 0; this.posts = []; this.P = players.map((o, i) => { const p = new Player(o.name || 'P' + (i + 1), o); p.uid = 'u' + i; p.sim = this; p.send = m => this.later(p, JSON.parse(JSON.stringify(m)), 1); return p; });
    const out = { send: (uid, s) => { const p = this.P.find(q => q.uid === uid); p.bytes = (p.bytes || 0) + s.length; this.later(p, s, 0); }, post: m => { this.posts.push(m); if (m.t === 'result') { const p = this.P.find(q => q.uid === m.uid); this.later(p, JSON.stringify({ t: 'end', r: { ...m.r, book: null } }), 0); } } }; this.M = new Match({ id, mode, seed, season, difficulty, people: this.P.map((p, i) => ({ uid: p.uid, name: p.name, team: players[i].team ?? 0, look: p.look, emotes: ['hello', 'twist', 'jacks'], night: players[i].night })) }, out); this.g = this.M.g; this.next = this.t; const relay = audio.play; audio.play = () => {}; this.tick = () => { const was = audio.play; audio.play = relay; try { this.M.step(); if (this.M.next) { this.M = new Match(this.M.next, out); this.g = this.M.g; for (const p of this.P) if (!p.cut && !p.quit) this.M.connect(p.uid); } } finally { audio.play = was; } }; for (const p of this.P) this.M.connect(p.uid);   // one process, two pairs of ears
  }
  later(p, m, up) { const at = Math.max(p.due[up], this.t + p.lagMs + Math.random() * p.jitter); p.due[up] = at; this.wire.push({ at, n: this.n++, p, m, up }); }
  /** run for a number of seconds, or until f says so */
  run(sec, f) {
    const end = this.t + sec * 1000; while (this.t < end) { this.t += 1000 / 60; const now = this.wire.filter(w => w.at <= this.t).sort((a, b) => a.at - b.at || a.n - b.n); if (now.length) this.wire = this.wire.filter(w => w.at > this.t); for (const w of now) { if (w.p.cut) continue; if (w.up) this.M.receive(w.p.uid, w.m); else w.p.hear(JSON.parse(w.m), 0); } while (this.t >= this.next) { this.next += this.TICK * 1000; this.tick(); } for (const p of this.P) if (p.game && !p.cut) p.frame(); if (f?.()) return true; } return !f;
  }
  /** the authoritative body of player k */
  on(k) { return this.M.byUid.get(this.P[k].uid); }
  /** past the bus: puts everybody on the ground at given places. at = [[x, z, yaw], ...]; bots are sent far away */
  land(at) { const g = this.g; this.run(20, () => g.phase === 'play' && this.P.every(p => p.game?.phase === 'play')); g.bus.done = true; g.actors.forEach(a => { if (a.bot) { a.spawn(300 + a.id * 3, 150, -300, 0, 'dive'); } }); at.forEach(([x, z, yaw = 0], k) => { const a = this.on(k); a.spawn(x, g.world.physics.ground(x, z, 200, 0) + .02, z, yaw); a.places.add('x'); }); this.run(.6); }
  hold() { for (const b of this.g.bots) b.update = () => {}; }
}
/** a debugging socket for sending things no honest client would */
export function raw(url) { return new Promise((ok, no) => { const w = new WebSocket(url), got = []; w.on('message', d => got.push(JSON.parse(String(d)))); w.on('open', () => ok({ w, got, send: m => w.send(typeof m === 'string' ? m : JSON.stringify(m)), closed: () => w.readyState > 1 })); w.on('error', no); }); }
export class Check { constructor() { this.n = 0; this.bad = []; } ok(v, t, more = '') { this.n++; console.log(`  ${v ? 'ok  ' : 'FAIL'} ${t}${v || !more ? '' : '  -> ' + more}`); if (!v) this.bad.push(t); return !!v; } done() { console.log(this.bad.length ? `\n${this.bad.length} of ${this.n} failed:\n  ${this.bad.join('\n  ')}` : `\nall ${this.n} online checks passed`); process.exit(this.bad.length ? 1 : 0); } }
