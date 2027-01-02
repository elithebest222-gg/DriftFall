// The client end of an online match. The player's own body answers at once (prediction) and is corrected when the server disagrees;
// everybody else is shown a moment in the past, between two known positions. Nothing in here can change health, items or rewards.
import { shownName } from '../reported.js';
import { Vector3 } from '../../vendor/three/three.module.js';
import { Game } from '../game.js';
import { ACTS } from '../acts.js';
import { AMMO, BODY, CARRY, EMOTES, MATERIALS, TRAPS, WEAPONS } from '../config.js';
import { carry, flashOf, kickOf } from '../weapons.js';
import { audio } from '../audio.js';
import { Bus } from '../bus.js';
import { Storm } from '../storm.js';
import { readSeason } from '../seasons.js';
import { cleanCup } from '../cups.js';
import { persist, save } from '../save.js';
import { cleanLook, cleanResult, FX_CALLS, FLAG, KEY, LOADS, MODE, MODE_AT, TASKS, UI_CALLS, openItem, packRef, q3, q4, unpack } from './wire.js';
import { clamp, lerp, rng, wrap } from '../util.js';

const AM = Object.keys(AMMO), MT = Object.keys(MATERIALS), now = () => performance.now() / 1000, sameItem = (a, b) => a && b && a.type === b.type && a.id === b.id && (a.rarity || 0) === (b.rarity || 0);
export class NetGame extends Game {
  constructor(app, init, world) { super(app, init.mode, { role: 'client', id: init.id, seed: init.seed, season: readSeason(init.season), difficulty: init.difficulty, island: init.island, world, init }); }

  // ---------------------------------------------------------------- setting the scene
  populate(o) {
    const I = this.init = o.init, S = this.world.structures; S.passive = true; this.link = this.app.net; this.seq = 0; this.acts = []; this.log = []; this.out = []; this.outT = 0; this.carry = 0; this.guess = new Map(); this.synced = false; this.off = null; this.offs = []; this.delay = .12; this.base = null; this.lateInv = null; this.lastSnap = now(); this.stat_ = { snaps: 0, fixes: 0, snapsBack: 0, reverts: 0, bytes: 0 };
    for (const [id, name, team, human, look] of I.actors) { const me = id === I.you, a = this.join({ id, name: me ? String(name).slice(0, 24) : shownName(String(name).slice(0, 24)), real: me ? undefined : String(name).slice(0, 24), team, human: human === 1, dummy: human === 2, look: me ? this.app.worn?.(cleanLook(look)) || cleanLook(look) : cleanLook(look), local: me, remote: !me, emotes: me ? I.emotes : [], uid: 'p' + id }); a.buf = []; if (me) this.player = this.view = a; }
    if (this.mode.cup) { const [round, of, pts, rank] = (Array.isArray(I.cup) ? I.cup : []).map(v => Math.max(0, Math.round(+v) || 0)); this.cup = { round: round || 1, of: of || this.mode.cup, pts: pts || 0, rank: rank || 1 }; }
  }
  start() {
    const m = this.mode; this.ui.begin?.(this); this.go = false; if (!m.br) { this.phase = m.goal ? 'ready' : 'play'; this.count = 3.4; this.seats(); for (const a of this.actors) a.spawn(...a.home); if (m.goal) this.board(); audio.playMusic(m.goal ? 'music_battle' : null, { vol: .55 }); return; }
    if (m.drop) { this.storm = new Storm(this, rng(1)); this.phase = 'ready'; this.count = 3.4; for (const a of this.actors) { a.spawn(0, 90, 0, 0, 'glide'); a.char.setGlider(a.look.glider || 'canopy'); } audio.playMusic('music_battle', { vol: .5 }); return; }   // the first message says where everybody hangs
    const R = rng(1); this.storm = new Storm(this, R); this.bus = new Bus(this, R); this.phase = 'count'; this.count = m.wait || 6.5; for (const a of this.actors) a.spawn(this.bus.x, this.bus.y, this.bus.z, this.bus.yaw, 'bus'); audio.playMusic(null); if (this.init.isle && this.world.isle) { const I = this.world.isle; this.phase = 'isle'; this.count = 30; this.park(); this.player.spawn(...I.seats[0]); this.view = this.player; }
  }
  /** tell the server that this machine is ready for the state of the match */
  ready() { this.synced = false; this.log.length = this.out.length = this.acts.length = 0; this.link.send({ t: 'ready', seq: this.seq }); this.ui.banner?.('Waiting for the others', 'The match starts when everyone has loaded', 'info'); }
  rejoin() { this.ready(); }
  leaving() { this.link.send({ t: 'leave' }); }
  // rewards, damage and discoveries only ever come from the server
  onLanded() {} onHealed() {} visit() {}

  // ---------------------------------------------------------------- frame
  update(dt) {
    dt = Math.min(dt, .1); this.frame++; if (this.off !== null) { const t = now() + this.off, e = t - this.time; this.time += dt; if (Math.abs(e) > .4) this.time = t; else this.time += e * Math.min(1, dt * 3); } else this.time += dt;
    this.flow(dt); this.control?.update(dt); this.own(dt); for (const a of this.actors) if (a.remote) this.replay(a, dt); this.world.clock = this.time + (this.link.ping || 0) / 1000; this.combat.tick(dt); this.studio?.update(dt); this.made?.update(dt); this.loot.update(dt, this.lv.x, this.lv.z); this.team.update(dt); this.traps.update(dt); if (this.show) this.show.update(dt); else { this.world.structures.update(dt); this.world.props.update(dt); this.world.aims(dt); } if (this.over) this.over.t += dt;
  }
  flow(dt) {
    if (this.phase === 'isle') { if (this.go) this.count = Math.max(0, this.count - dt); return; }
    if (this.phase === 'count') { if (this.go) this.count = Math.max(0, this.count - dt); this.bus?.update(this.go ? dt * .4 : 0); } else if (this.bus) { this.bus.update(dt); if (this.bus.done) { this.bus.dispose(); this.bus = null; } } if (this.phase !== 'count' && this.phase !== 'ready' && this.storm) this.storm.update(dt);
  }

  // ---------------------------------------------------------------- the player's own body
  act(a, name, ...args) { if (a !== this.player || !this.synced) return false; const p = name === 'edit' ? this.world.structures.pieces.get(args[0]) : null, was = p?.mask, way = p?.dir, r = ACTS[name](this, a, ...args); if (r === false || r === null || r === -1) return r; this.acts.push([name, ...args]); const seq = this.seq + 1; if (name === 'build') this.guess.set('+' + r.key, { seq, p: r }); else if (p) this.guess.set('/' + p.key, { seq, p, mask: this.guess.get('/' + p.key)?.mask ?? was, dir: this.guess.get('/' + p.key)?.dir ?? way }); return r; }
  own(dt) {
    const p = this.player, c = p.ctl; if (!this.synced || !this.go) { c.mx = c.mz = 0; c.fired = c.jump = c.used = false; return; } if (this.phase === 'ready') c.mx = c.mz = 0; this.carry += dt * 1000; let ms = Math.floor(this.carry); this.carry -= ms; if (ms < 1) return; const parts = Math.ceil(ms / 34), r = this.rig; c.mx = q3(c.mx); c.mz = q3(c.mz); p.yaw = q4(p.yaw); p.pitch = q4(p.pitch);
    if (this.toldDoors !== !!p.autoDoor) this.acts.push(['doors', this.toldDoors = !!p.autoDoor]); const at = r && this.show ? this.cameraLine(p) : [p.x, p.eye(), p.z];
    for (let k = 0; k < parts; k++) {
      const step = Math.ceil(ms / (parts - k)), first = !k; ms -= step; const keys = (c.sprint ? KEY.sprint : 0) | (c.crouch ? KEY.crouch : 0) | (c.walk ? KEY.walk : 0) | (c.jump ? KEY.jump : 0) | (c.fire ? KEY.fire : 0) | (c.fired ? KEY.fired : 0) | (c.aim ? KEY.aim : 0) | (c.reload ? KEY.reload : 0) | (c.use ? KEY.use : 0) | (c.used ? KEY.used : 0);
      const seq = ++this.seq, cmd = [seq, step, c.mx, c.mz, keys, p.yaw, p.pitch, q3(at[0]), q3(at[1]), q3(at[2]), q3(this.time - this.delay), c.use || c.used ? packRef(p.task ? p.task.ref : p.focus) : 0, first && this.acts.length ? this.acts.splice(0, 10) : 0]; p.seq = seq; p.aimAt = [cmd[7], cmd[8], cmd[9]]; const t0 = p.task; this.stepActor(p, step / 1000); if (p.task && p.task !== t0) p.task.seq = seq;
      const e = { seq, dt: step / 1000, x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, mode: p.mode, fly: (p.soft ? 1 : 0) | (p.flung ? 2 : 0), inv: this.invDelta(p.inv) }; this.log.push(e); if (this.log.length > 240) this.log.shift(); this.out.push(cmd);
    }
    this.outT += dt; if (this.outT > .03 || this.out[this.out.length - 1][12]) { this.outT = 0; this.link.send({ t: 'c', c: this.out, v: this.view?.id || 0 }); this.out = []; }
  }
  /** where the crosshair ray leaves the camera, moved forward to the player's shoulder */
  cameraLine(p) { const r = this.rig, q = r.cam.position, c = Math.cos(p.pitch), x = Math.sin(p.yaw) * c, y = Math.sin(p.pitch), z = Math.cos(p.yaw) * c, b = Math.max(0, (p.x - q.x) * x + (p.z - q.z) * z + (p.y + 1.26 - q.y) * y) + .1; return [q.x + x * b, q.y + y * b, q.z + z * b]; }
  // inventory: the server owns it. uses that it has not seen yet are kept as differences and put on top of its answer
  invNow(v) { return { sel: v.sel, ids: v.slots.map(s => s && s.type + s.id + (s.rarity || 0)), n: v.slots.map(s => !s ? 0 : s.type === 'weapon' ? s.mag : s.n), am: AM.map(k => v.ammo[k]), mt: MT.map(k => v.mats[k]) }; }
  invDelta(v) {
    if (v.rev === this.baseRev) return null; const a = this.base || this.invNow(v), b = this.base = this.invNow(v); this.baseRev = v.rev; const d = {}; if (a.sel !== b.sel) d.sel = b.sel; if (a.ids.some((k, i) => k !== b.ids[i])) d.hard = true; for (const k of ['n', 'am', 'mt']) if (a[k].some((q, i) => q !== b[k][i])) d[k] = b[k].map((q, i) => q - a[k][i]); return d;
  }
  takeInv(m, ack) {
    const wait = this.log.filter(e => e.seq > ack && e.inv); if (wait.some(e => e.inv.hard)) { this.lateInv = m; return; } this.lateInv = null; const p = this.player, v = p.inv, held = v.current(), [sel, slots, am, mt, traps] = m;
    slots.forEach((s, i) => { const it = openItem(s), old = v.slots[i]; if (sameItem(it, old)) Object.assign(old, it); else v.slots[i] = it; }); AM.forEach((k, i) => { v.ammo[k] = am[i]; }); MT.forEach((k, i) => { v.mats[k] = mt[i]; }); v.traps = traps || 0; v.sel = sel;
    for (const { inv: d } of wait) { if (d.sel !== undefined && (d.sel < 0 || v.slots[d.sel])) v.sel = d.sel; d.n?.forEach((q, i) => { const s = v.slots[i]; if (s && q) s[s.type === 'weapon' ? 'mag' : 'n'] += q; }); d.am?.forEach((q, i) => { v.ammo[AM[i]] += q; }); d.mt?.forEach((q, i) => { v.mats[MT[i]] += q; }); }
    v.rev++; this.base = this.invNow(v); this.baseRev = v.rev; if (v.current() !== held && p.alive && !p.downed && (p.mode === 'ground' || p.mode === 'swim')) { p.reloadT = 0; p.use = null; p.burst = 0; if (!p.building && !p.emote) p.refit(); }
  }
  /** the server's view of this player after it processed input number ack */
  settle(ack, m) {
    const p = this.player; while (this.log.length && this.log[0].seq < ack) this.log.shift(); const e = this.log[0]?.seq === ack ? this.log[0] : null, [x, y, z, vx, vy, vz, mi, hp, sh, tk, cold, fire, fly] = m, mode = MODE[mi]; if (hp + sh < p.hp + p.sh - .5 && !p.downed) p.lastHurt = this.time; p.hp = hp; p.sh = sh; p.chillT = cold; for (const q of this.log) if (q !== e) p.chillT = Math.max(0, p.chillT - q.dt); p.burnT = fire ? .5 : 0;
    if (this.lateInv) this.takeInv(this.lateInv, ack); if (this.guess.size) this.review(ack); if (p.task && !tk && p.task.seq + 8 <= ack) this.team.stop(p); if (!p.alive) { p.x = x; p.y = y; p.z = z; return; } if (p.load && !p.load.sure && (p.load.late = (p.load.late || 0) + 1) > 50) this.team.letGo(p); /* the server does not know about it */ if (p.borne) { this.log.length = 0; return; } if (!e && this.log.length) return; if (mode === 'bus' && p.mode === 'bus') return;
    const was = e || p; if (mode !== was.mode) { this.setMode(p, mode); for (const q of this.log) q.mode = mode; }
    const thrown = fly & ~(e ? e.fly : 0); if (thrown && !p.grounded || thrown & 2) { p.soft ||= !!(thrown & 1); p.flung ||= !!(thrown & 2); }
    const dx = x - was.x, dy = y - was.y, dz = z - was.z, d = Math.hypot(dx, dy, dz), dv = Math.hypot(vx - was.vx, vy - was.vy, vz - was.vz); if (d < .04 && dv < .6) return; const far = d > 3 || !e; this.stat_[far ? 'snapsBack' : 'fixes']++;
    const move = q => { if (far) { q.x = x; q.y = y; q.z = z; } else { q.x += dx; q.y += dy; q.z += dz; } if (dv >= .6 || far) { q.vx += vx - was.vx; q.vy += vy - was.vy; q.vz += vz - was.vz; } }; const rest = this.log.slice(); if (far && was === e) { const o = { ...e }; for (const q of rest) { q.x += x - o.x; q.y += y - o.y; q.z += z - o.z; q.vx = vx; q.vy = vy; q.vz = vz; } p.x += x - o.x; p.y += y - o.y; p.z += z - o.z; p.vx = vx; p.vy = vy; p.vz = vz; } else { const w = { ...was }; void w; move(p); for (const q of rest) if (q !== was) move(q); if (e) { e.x = x; e.y = y; e.z = z; e.vx = vx; e.vy = vy; e.vz = vz; } }
    if (dv >= .6 && vy > 1) { p.grounded = false; p.climb = null; }
  }
  /** builds and edits the server did not confirm are taken back */
  review(ack) { const S = this.world.structures; for (const [k, g] of [...this.guess]) { if (g.seq > ack) continue; this.guess.delete(k); this.stat_.reverts++; if (g.p.dead) continue; if (g.mask) S.edit(g.p, g.mask, g.dir); else { this.quiet = true; S.destroy(g.p, null, true); this.quiet = false; } } }
  setMode(a, mode) { const old = a.mode; if (old === mode) return; a.mode = mode; const c = a.char; if (mode === 'glide') { c.equip(null); c.setGlider(a.look.glider || 'canopy'); } else if (old === 'glide') c.setGlider(null); if (mode === 'dive') { c.equip(null); c.group.visible = true; a.grounded = false; a.jumpLock = a.clock + .45; } if ((mode === 'ground' || mode === 'swim') && (old === 'glide' || old === 'dive') && a.local) { a.airT = 0; a.refit(); } if (old === 'bus') a.buf.length = 0; }

  // ---------------------------------------------------------------- everybody else
  replay(a, dt) {
    a.clock += dt; if (a.mode === 'bus') return; const B = a.buf, t = this.time - this.delay; if (a.task) a.task.t = Math.min(a.task.dur, a.task.t + dt); if (a.load) a.load.t += dt; if (!B.length) { a.hidden = true; return; } while (B.length > 1 && B[1].t <= t) B.shift(); const p = B[0], q = B[1]; let f = p;
    if (q && t >= p.t && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 9) { const u = clamp((t - p.t) / (q.t - p.t)); a.x = lerp(p.x, q.x, u); a.y = lerp(p.y, q.y, u); a.z = lerp(p.z, q.z, u); a.yaw = p.yaw + wrap(q.yaw - p.yaw) * u; a.pitch = lerp(p.pitch, q.pitch, u); a.vx = lerp(p.vx, q.vx, u); a.vy = lerp(p.vy, q.vy, u); a.vz = lerp(p.vz, q.vz, u); if (u > .5) f = q; }
    else { const e = clamp(t - p.t, 0, .25), k = t - p.t > .5 ? 0 : 1; a.x = p.x + p.vx * e; a.z = p.z + p.vz * e; a.y = p.y + (p.flags & FLAG.grounded ? 0 : p.vy * e); a.yaw = p.yaw; a.pitch = p.pitch; a.vx = p.vx * k; a.vy = p.vy; a.vz = p.vz * k; }
    a.hidden = a.alive && t - B[B.length - 1].t > 2; if (!a.alive) a.deadT += dt; this.setFlags(a, f.flags); a.sync(dt);
  }
  setFlags(a, f) {
    const F = FLAG, m = MODE[f >> MODE_AT & 7]; if (m !== a.mode) this.setMode(a, m); a.grounded = !!(f & F.grounded); a.airT = a.grounded ? 0 : 1; a.crouched = !!(f & F.crouched); a.sprinting = !!(f & F.sprinting); a.ads = !!(f & F.ads); a.aimPose = !!(f & F.aim); a.use = f & F.drink ? DRINK : f & F.wrap ? WRAP : null; a.burnT = f & F.burn ? .3 : 0; a.chillT = f & F.chill ? .3 : 0; if (!!(f & F.climb) !== !!a.climb) a.watchClimb(!a.climb); a.h = a.downed ? .8 : a.crouched ? 1.12 : 1.62;
  }
  record(r, t) { const a = this.byId.get(r[0]); if (!a || !a.remote) return; if (a.mode === 'bus') { this.setMode(a, MODE[r[9] >> MODE_AT & 7]); } a.hp = r[10]; a.sh = r[11]; const B = a.buf; B.push({ t, x: r[1] / 100, y: r[2] / 100, z: r[3] / 100, yaw: r[4] / 1000, pitch: r[5] / 100, vx: r[6] / 20, vy: r[7] / 20, vz: r[8] / 20, flags: r[9] }); if (B.length > 24) B.splice(0, B.length - 24); if (B.length > 1 && t - B[B.length - 2].t > 1.2) B.splice(0, B.length - 1); }
  /** the parts of a body that change rarely. full: joining a running match, so nothing that led here was seen */
  slow(a, [alive, downed, hold, emote, kills, task, rev, gone, away, back, load], full) {
    a.kills = kills; a.backAt = back || 0; a.gone = !!gone; a.away = !!away; a.reviver = rev ? this.byId.get(rev) : null; if (!alive && a.alive) { if (a === this.player) this.team.stop(a); a.buf.length > 3 && a.buf.splice(0, a.buf.length - 3); a.die(); if (full) a.deadT = 9; }
    if (!!downed !== a.downed && a.alive) { a.downed = !!downed; if (a.downed) { if (a.local) { this.team.stop(a); a.cancel(); a.building = false; a.crouched = false; this.builder?.stop(); a.lastHurt = this.time; } a.char.setGlider(null); a.char.equip(null); } else if (a.local) a.refit(); }
    this.loads(a, load); if (a.local) return;
    if (a.hands !== hold) { a.hands = hold; const v = a.inv, c = a.char; a.building = hold === 'b'; v.slots[0] = null; v.sel = -1; if (hold === '-') c.equip(null); else if (hold === 'b' || hold === 'p') a.refit(); else { const [t, id, r] = hold.split(':'), it = openItem(t === 'w' ? ['w', id, +r, 1] : [t, id, 1]); if (it) { v.slots[0] = it; v.sel = 0; } a.refit(); } }
    const E = EMOTES[emote]; if ((a.emote || 0) !== emote) { a.emote = emote || null; a.char.s.emote = E && !E.move ? emote : null; } if (E && a.char.one.up?.name !== E.clip) a.char.play(E.clip, { loop: !!E.loop, fade: .18, half: E.move ? 'up' : undefined });
    if (task) { if (!a.task || a.task.kind !== TASKS[task[0]] || a.task.code !== task[1]) a.task = { kind: TASKS[task[0]], code: task[1], ref: this.find(task[1]) || a, t: 0, dur: task[2], x: a.x, z: a.z, at: this.time }; } else a.task = null;
  }
  /** who carries whom. the player's own steps are ahead of the server: it only starts or ends what they do not know yet */
  loads(a, m) {
    const T = this.team, L = a.load, v = m && this.byId.get(m[1]), how = m && LOADS[m[0]]; if (!v || !how || !v.alive) { if (L && (!a.local || L.sure)) T.letGo(a); return; }
    if (a.local) { if (L) { L.sure = true; if (how === 'down' && L.how === 'on') { L.how = how; L.t = 0; L.yaw = m[2]; } } else if (!(this.time - a.putAt < 1.5)) { T.pair(a, v, how, m[2] || a.yaw, CARRY.lies * BODY); a.load.sure = true; a.refit(); } return; }
    if (L?.v === v) { if (L.how !== how) { L.how = how; L.t = 0; L.yaw = m[2]; } } else { T.letGo(a); if (v.borne) T.letGo(v.borne); T.pair(a, v, how, m[2] || a.yaw); }
  }
  find(code) { const n = +String(code).slice(1); switch (code?.[0]) { case 'b': return this.loot.boxes[n]; case 'a': return this.byId.get(n); case 'v': return this.world.vans[n]; default: return null; } }

  // ---------------------------------------------------------------- messages
  net(m) {
    if (m.t === 's') { if (!this.synced) return; this.clock(m.T); this.stat_.snaps++; this.lastSnap = now(); if (m.e) for (const e of m.e) this.event(e); if (m.a) for (const r of m.a) this.record(r, m.T); if (m.i) { while (this.log.length && this.log[0].seq < m.n) this.log.shift(); this.takeInv(m.i, m.n); } this.settle(m.n, m.m); }
    else if (m.t === 'full') this.full(m); else if (m.t === 'end') { if (!this.over) this.ui.result(cleanResult(m.r)); } else if (m.t === 'find') this.ui.find?.(m.f, String(m.by || '').slice(0, 24), m.box); else if (m.t === 'cup') this.cupOver(m); else if (m.t === 'prize') { this.prize = m.book || null; this.ui.cupTable?.(); } else if (m.t === 'closed') { this.closed = true; if (!this.over && !this.app.busy) { this.ui.toast?.('The match has ended'); this.app.leave?.(); } }
  }
  /** the table of a tournament after one of its matches. next: seconds until the following one */
  /** points and place in the cup, as the match says */
  points(v) { if (this.cup) { this.cup.pts = Math.max(0, Math.round(+v[0]) || 0); this.cup.rank = Math.max(1, Math.round(+v[1]) || 1); } }
  cupOver(m) { const T = cleanCup(m.table); if (!T || !this.mode.cup) return; this.table = T; this.nextAt = m.next > 0 ? performance.now() + Math.min(120, +m.next) * 1000 : 0; save.cup.last = T; persist(); this.app.board?.table(T); const r = T.teams.find(q => q[0] === T.mine)?.[2].at(-1); if (!this.over) this.ui.result(cleanResult({ won: r?.[0] === 1, place: r?.[0], kills: this.player.kills })); this.ui.cupTable?.(); }
  /** the server's clock as seen from here: the quickest message of the last seconds is the best estimate */
  clock(T) { const o = T - now(), L = this.offs; L.push(o); if (L.length > 60) L.shift(); const best = Math.max(...L); this.off = best; let late = 0; for (const q of L) late = Math.max(late, best - q); this.delay += (clamp(.075 + late * .9, .1, .28) - this.delay) * .03; }
  full(m) {
    const S = this.world.structures, L = this.loot, p = this.player; this.offs.length = 0; this.clock(m.T); this.time = m.T; this.quiet = true; this.go = m.go; if (this.phase === 'isle' && m.phase !== 'isle') this.takenOff(); this.phase = m.phase; this.count = m.count; if (m.phase === 'isle') this.park(); this.guess.clear(); this.log.length = this.acts.length = this.out.length = 0;
    if (m.bus && this.bus) { Object.assign(this.bus, m.bus); this.bus.place(0); } else if (this.bus) { this.bus.dispose(); this.bus = null; } if (this.storm && m.storm) Object.assign(this.storm, m.storm); if (m.score) this.scored(m.score); if (m.made) this.made?.open(m.made); if (this.cup && Array.isArray(m.pts)) { this.points(m.pts); this.ui.pts?.(this.cup.pts, this.cup.rank); }
    if (!L.boxes.length) for (const [i] of m.boxes) L.box(this.world.spots[i]); m.boxes.forEach(([, o], i) => { const b = L.boxes[i]; if (o && !b.opened) { b.opened = true; L.opening.push(b); } }); const keep = new Set(m.items.map(i => i[0])); for (const e of [...L.items]) if (!keep.has(e.id)) L.remove(e); for (const i of m.items) this.item(i);
    const have = new Set(m.pieces.map(([k, i, l, j, ax]) => S.constructor.key(k, i, l, j, ax))); for (const q of [...S.pieces.values()]) if (!q.world && !have.has(q.key)) S.destroy(q, null, true); for (const r of m.gone) this.vanish(r); for (const q of m.pieces) this.piece(q, true); S.anim.length = 0; for (const q of S.gates) q.gate.srv = 0; for (const [k, to] of m.doors || []) this.gate(k, to); this.toldDoors = null; this.traps.clear(); for (const t of m.traps || []) this.trap(t);
    for (const c of [...this.team.cards]) this.team.removeCard(c, null); for (const c of m.cards) this.card(c); for (const [id, s] of m.held) { const a = this.byId.get(id); if (a) a.card = s; } m.vans.forEach((c, i) => { this.world.vans[i].cool = c; });
    for (const r of m.at) this.record(r, m.T); const [x, y, z, vx, vy, vz, mode, hp, sh] = m.me; if (p.alive) { const md = MODE[mode]; if (md === 'bus') p.mode = 'bus'; else if (p.mode === 'bus') this.setMode(p, md); Object.assign(p, { x, y, z, vx, vy, vz, hp, sh }); if (this.rig) this.rig.snap = true; } for (const [id, ...s] of m.slow) this.slow(this.byId.get(id), s, true); this.takeInv(m.inv, 1e12); this.quiet = false; this.synced = true; if (p.mode !== 'bus' && p.alive) p.refit();
    if (this.rig && !this.placed) { this.placed = true; this.rig.yaw = this.bus?.yaw ?? m.yaw ?? 0; } if (this.go && this.ui.bannerEl) this.ui.bannerEl.classList.remove('on');
  }
  /** the bus has left the start island */
  takenOff() { this.unpark(); this.builder?.stop(); this.guess.clear(); this.combat.clear(); }
  scored(s) { if (!this.mode.goal) return; this.score = this.score.map((n, i) => +s[i] || 0); this.ui.score?.(this.score); this.board(); }
  item([id, it, x, y, z, vx, vy, vz]) { const e = this.loot.byId.get(id), v = openItem(it); if (!v) return; if (e) { e.it = v; e.x = x; e.y = y; e.z = z; return; } this.loot.drop(v, x, y, z, vx, vy, vz, id); }
  piece([kind, i, L, j, ax, dir, mat, mask, by, hp], still) { const S = this.world.structures, k = S.constructor.key(kind, i, L, j, ax), old = S.pieces.get(k); if (old?.world) { if (old.mask !== mask || !old.edited) S.edit(old, mask); return; } this.guess.delete('+' + k); if (old && this.guess.has('/' + k)) mask = old.mask; const p = S.put({ kind, i, L, j, ax, dir, mat, mask, owner: this.byId.get(by) || null, hp, t: still ? 9 : 0 }); if (p && !still && this.phase !== 'count') S.shove(p, p.owner); }
  card([id, who, x, y, z, t]) { const v = this.byId.get(who), c = { isCard: true, id, team: v.team, who: v, x, y, z, t }; v.card = 'ground'; v.cardRef = c; this.team.cards.add(c); }
  /** the server says how a door is. hand: somebody has just shut it, so it stays shut for everybody at it */
  gate(key, to, hand) { const q = this.world.structures.pieces.get(key)?.gate; if (!q) return; q.srv = Math.sign(+to) || 0; if (hand && !q.srv) { q.no = this.world.structures.keep(); q.noT = 0; } }
  trap([id, key, side, by, cool]) { const p = this.world.structures.pieces.get(key); if (p) this.traps.add(p, side < 0 ? -1 : 1, this.byId.get(by) || null, id, cool); }
  /** a piece (key) or prop (number) no longer exists */
  vanish(r, c) { if (typeof r === 'number') { const p = this.world.props.byId.get(r); if (p) this.world.props.destroy(p, null, !!c); } else { this.guess.delete('+' + r); this.guess.delete('/' + r); const p = this.world.structures.pieces.get(r); if (p) this.world.structures.destroy(p, null, !!c); } }

  event(e) {
    const a = this.byId.get(e[1]); switch (e[0]) {
      case 'a': audio.play(e[1], { at: { x: e[2], y: e[3], z: e[4] }, vol: e[5], range: e[6], rate: e[7] || undefined, echo: !!e[8], gap: e[9] || 0 }); break;
      case 'f': if (e[1] in FX_CALLS) this.fx[e[1]]?.(...e.slice(2).map(v => unpack(v, this))); break;
      case 'u': if (e[1] === 'pts') this.points(e.slice(2)); if (UI_CALLS.has(e[1])) this.ui[e[1]]?.(...e.slice(2).map(v => unpack(v, this))); break;
      case 'c': if (a) { const o = e[3] || {}; a.char.play(e[2], { ...o, half: o.half || undefined }); } break;
      case 'x': a?.char.stop(e[2] || undefined); break;
      case 'r': if (a && WEAPONS[e[3]]) a.char.startReload(e[2], WEAPONS[e[3]]); break;
      case 's': if (a) this.shot(a, e[2], e[3], e[4]); break;
      case 'j': this.flying(e); break;
      case 'st': if (a) this.slow(a, e.slice(2)); break;
      case 'sp': if (a) { a.buf.length = 0; a.spawn(e[2], e[3], e[4], e[5], MODE[e[6]]); a.hands = null; a.hidden = false; a.card = null; if (MODE[e[6]] === 'glide') a.char.setGlider(a.look.glider || 'canopy'); if (a.local) { this.log.length = 0; this.over = null; this.view = a; if (this.rig) { this.rig.snap = true; this.rig.yaw = e[5]; if (!this.mode.br || MODE[e[6]] === 'bus') { this.rig.pitch = 0; this.builder.stop(); } } } } break;
      case 'b': this.piece(e.slice(1)); break;
      case 'e': { const p = this.world.structures.pieces.get(e[1]); this.guess.delete('/' + e[1]); if (p) this.world.structures.edit(p, e[2], e[3] ?? p.dir); break; }
      case 'h': { const p = typeof e[1] === 'number' ? this.world.props.byId.get(e[1]) : this.world.structures.pieces.get(e[1]); if (p) { p.hp = e[2]; if (p.isPiece) { p.hitT = .3; if (!this.world.structures.anim.includes(p)) this.world.structures.anim.push(p); } else { p.wt = .3; if (!this.world.props.wob.includes(p)) this.world.props.wob.push(p); } } break; }
      case 'dr': this.gate(e[1], e[2], e[3]); break;
      case 'm': { const p = this.world.structures.pieces.get(e[1]); if (p && MATERIALS[e[3]]) this.world.structures.mend(p, e[2], e[3]); break; }
      case 'tn': this.trap(e.slice(1)); break;
      case 'tf': { const t = this.traps.byId(e[1]); if (t) { t.shot = 0; t.cool = TRAPS.spikes.reload; } break; }
      case 'tx': { const t = this.traps.byId(e[1]); if (t) this.traps.drop(t.p); break; }
      case 'g': this.vanish(e[1], e[2]); break;
      case 'in': this.item(e.slice(1)); break;
      case 'ir': { const i = this.loot.byId.get(e[1]); if (i) { i.x = e[2]; i.y = e[3]; i.z = e[4]; i.vx = i.vy = i.vz = 0; i.rest = true; } break; }
      case 'ig': { const i = this.loot.byId.get(e[1]); if (i) this.loot.remove(i); break; }
      case 'bo': { const b = this.loot.boxes[e[1]]; if (b && !b.opened) { b.opened = true; this.loot.opening.push(b); } break; }
      case 'cn': this.card(e.slice(1)); break;
      case 'cg': for (const c of this.team.cards) if (c.id === e[1]) { this.team.removeCard(c, e[2]); break; } break;
      case 'vu': this.world.vans[e[1]].cool = e[2]; break;
      case 'ph': if (this.phase === 'isle' && e[1] !== 'isle') this.takenOff(); this.phase = e[1]; this.count = e[2]; break;
      case 'go': this.go = true; this.ui.bannerEl?.classList.remove('on'); if (!this.mode.br) this.ui.intro?.(this.mode); break;
      case 'sc': this.scored(e.slice(1)); break;
      case 'md': this.made?.open(e.slice(1)); break;
      case 'tg': { const p = this.world.targets?.[e[1]]; if (p) this.world.hitTarget(p); break; }
      case 'sm': if (this.storm) Object.assign(this.storm, e[1]); break;
      case 'bs': if (this.bus) { this.bus.s += (e[1] - this.bus.s) * (Math.abs(e[1] - this.bus.s) > 12 ? 1 : .3); this.bus.open = !!e[2]; } break;
    }
  }
  /** somebody else fired: ends = flat list x, y, z, kind (9 person, 1 world, 0 nothing) */
  shot(a, id, rarity, ends) {
    const w = WEAPONS[id]; if (!w) return; a.shotAt = this.time; a.lastShot = a.clock; a.char.kick(kickOf(w)); audio.play(w.snd, { at: { x: a.x, y: a.y + 1.2, z: a.z }, vol: 1.5, echo: true, range: carry(w), rate: 1 }); const vis = a.char.group.visible, v = vis && a.char.gun ? a.char.muzzle(M) : null, m = v ? { x: v.x, y: v.y, z: v.z } : { x: a.x + Math.sin(a.yaw) * .7, y: a.eye() - .12, z: a.z + Math.cos(a.yaw) * .7 };
    if (vis) this.fx.muzzle(m, Math.sin(a.yaw), Math.sin(a.pitch), Math.cos(a.yaw), flashOf(w), w.flash); const c = Math.cos(a.pitch); if (!w.projectile) this.combat.whiz(a, Math.sin(a.yaw) * c, Math.sin(a.pitch), Math.cos(a.yaw) * c);
    for (let i = 0; i < ends.length; i += 4) { const x = ends[i], y = ends[i + 1], z = ends[i + 2], k = ends[i + 3]; if (w.bounce && i) { m.x = ends[i - 4]; m.y = ends[i - 3]; m.z = ends[i - 2]; } if (w.pierce ? i + 4 >= ends.length : !w.pellets || i % 8 === 0) this.combat.trail(w, m, { x, y, z }, k); if (k !== 1 || i > 12 || this.near(x, z) > 70) continue; const dx = x - m.x, dy = y - m.y, dz = z - m.z, d = Math.hypot(dx, dy, dz) || 1, h = this.world.physics.ray(x - dx / d * .6, y - dy / d * .6, z - dz / d * .6, dx / d, dy / d, dz / d, 1.2); if (h) this.combat.hitWorld(a, h, 0, true); }
  }
  /** grenades, rockets and sniper bullets in flight. they only hurt on the server, here they are just seen */
  flying([, kind, by, id, x, y, z, vx, vy, vz, life, to]) { this.combat.show(kind, this.byId.get(by), id, x, y, z, vx, vy, vz, life, to); }
  get lag() { return now() - this.lastSnap; }
}
const DRINK = { pose: 'drink' }, WRAP = { pose: 'wrap' }, M = new Vector3();
