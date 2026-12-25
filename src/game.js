// The rules of one match. The same class runs in three roles:
//   local   offline play: rules, bots and picture in the browser
//   server  online play: rules and bots in Node without a picture (see server/match.mjs)
//   client  online play: picture and prediction only, the server decides (see net/client.js)
// Anything that changes health, items, builds, experience or coins checks `this.auth`.
import * as THREE from 'three';
import { MODES, WEAPONS, EMOTES, BOT_NAMES, FRIENDS, OUTFITS, HAIRS, BACKBLING, PICKAXES, GLIDERS, AMMO, XP, COINS, WINTER, TEAM_COLORS } from './config.js';
import { World } from './world.js';
import { Actor } from './player.js';
import { Combat } from './weapons.js';
import { Loot, weaponItem, useItem } from './loot.js';
import { Storm } from './storm.js';
import { Bus } from './bus.js';
import { Bot } from './ai.js';
import { Nav } from './nav.js';
import { Teamplay } from './teamplay.js';
import { ACTS } from './acts.js';
import { audio } from './audio.js';
import { bookMatch } from './progress.js';
import { save, bump, persist, winterOn } from './save.js';
import { rng } from './util.js';

const keys = o => Object.keys(o), pick = a => a[Math.floor(Math.random() * a.length)];
export const randomLook = () => ({ outfit: pick(keys(OUTFITS)), hair: Math.random() < .5 ? 'default' : pick(keys(HAIRS)), back: Math.random() < .35 ? 'none' : pick(keys(BACKBLING)), pickaxe: pick(keys(PICKAXES)), glider: pick(keys(GLIDERS)) });
/** stands in for the screen of an actor that has none (bots) */
export const NOBODY = new Proxy({}, { get: () => () => {} });

export class Game {
  constructor(app, modeId, o = {}) {
    this.app = app; this.role = o.role || 'local'; this.auth = this.role !== 'client'; this.server = this.role === 'server'; this.headless = !!app.headless; this.id = o.id || `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`; Object.assign(this, { renderer: app.renderer, scene: app.scene, cam: app.cam, input: app.input, ui: app.ui, quality: app.quality });
    this.mode = { id: modeId, ...MODES[modeId] }; this.time = 0; this.frame = 0; this.over = null; this.paused = false; this.actors = []; this.bots = []; this.byId = new Map(); this.score = [0, 0]; this.player = null; this.view = null; this.difficulty = o.difficulty || save.settings.difficulty; this.winter = o.winter ?? winterOn(); this.seed = o.seed ?? (Math.random() * 1e9 | 0); const R = this.R = rng(this.seed); this.lv = new THREE.Vector3(1e6, 0, 1e6);
    const w = this.world = o.world || new World(this.renderer, this.scene, this.mode.map, this.quality, { winter: this.winter, headless: this.headless }); w.actors = this.actors; w.navDirty = () => { this.navV = (this.navV || 0) + 1; }; w.onPieceHit = (p, n, by, at) => this.pieceHit(p, n, by, at); w.onPieceBreak = (p, by, c) => this.pieceBroke(p, by, c);
    this.fx = app.makeFx(this); this.combat = new Combat(this); this.nav = new Nav(w); this.navBudget = 2; this.shots = 0; this.loot = new Loot(this, R); this.team = new Teamplay(this); this.populate(o); if (this.player) app.attach?.(this); this.start();
  }
  /** which screen shows something to this actor: the local interface, a remote player, or nobody */
  to(a) { return a?.local ? this.ui : a?.human && this.server ? this.app.screen(a) : NOBODY; }
  get all() { return this.ui; }
  get stats() { return this.player.tally; }
  near(x, z) { return Math.hypot(x - this.lv.x, z - this.lv.z); }
  act(a, name, ...args) { return ACTS[name](this, a, ...args); }

  // ================================================================ who plays
  join(o) { const a = new Actor(this, o); this.actors.push(a); this.byId.set(a.id, a); a.slot = this.actors.filter(b => b.team === a.team).length - 1; a.color = TEAM_COLORS[a.slot % 4]; return a; }
  bot(o, b = {}) { const a = this.join(o); a.bot = new Bot(this, a, { difficulty: this.difficulty, ...b }); this.bots.push(a.bot); return a; }
  populate(o) {
    const m = this.mode, names = [...BOT_NAMES].sort(() => Math.random() - .5), T = m.team; let n = 0; const people = o.people || [{ name: save.name, team: 0, look: { ...save.look }, emotes: save.emotes, local: true, uid: 'me' }]; for (const p of people) { const a = this.join({ ...p, human: true }); if (a.local) this.player = this.view = a; }
    if (m.br) {
      const teams = Math.ceil(m.players / T), mates = this.server ? [] : save.party.map(id => FRIENDS.find(f => f.id === id)).filter(Boolean).slice(0, T - 1);
      for (let t = 0; t < teams; t++) { let lead = this.actors.find(a => a.team === t && a.human) || null; for (let k = this.actors.filter(a => a.team === t).length; k < T && this.actors.length < m.players; k++) { const f = t === 0 ? mates[k - 1] : null, a = this.bot({ name: f?.name || names[n++ % names.length], team: t, look: { ...randomLook(), ...(f ? { outfit: f.outfit } : {}) } }, { leader: lead, mate: !!lead?.human }); lead ??= a; } }
      const spots = this.world.spots.filter(s => s.kind === 'chest'), P = this.world.places; for (const b of this.bots) if (!b.leader) { const s = Math.random() < .6 ? pick(spots) : null, q = pick(P); b.dropAt(s ? s.x + (Math.random() - .5) * 8 : q.x + (Math.random() - .5) * q.r, s ? s.z + (Math.random() - .5) * 8 : q.z + (Math.random() - .5) * q.r); }
    } else if (m.goal) this.bot({ name: pick(names), team: 1, look: randomLook() }, { duel: true }); else if (m.practice) this.world.dummies.forEach((d, i) => { const a = this.join({ name: 'Dummy ' + (i + 1), team: 9, dummy: true, look: { outfit: ['ironclad', 'cactus', 'robot', 'toast'][i], hair: 'default', back: 'none' } }); a.home = d; });
  }
  kit(a) { const v = a.inv; v.clear(); [weaponItem('pump', 3), weaponItem('ar', 4), weaponItem('smg', 2), weaponItem('sniper', 3), useItem('mini', 6)].forEach((it, i) => { v.slots[i] = it; }); v.mats = { wood: 500, stone: 500, metal: 500 }; for (const k in AMMO) v.ammo[k] = AMMO[k].max; }
  start() {
    const m = this.mode, w = this.world, ui = this.ui, p = this.player; ui.begin?.(this);
    if (m.br) { this.loot.stock(w.spots); this.storm = new Storm(this, this.R); this.bus = new Bus(this, this.R); for (const a of this.actors) a.spawn(this.bus.x, this.bus.y, this.bus.z, this.bus.yaw, 'bus'); this.phase = 'count'; this.count = 6.5; audio.playMusic(null); }
    else if (m.goal) { this.phase = 'round'; this.board(); this.round(true); audio.playMusic('music_battle', { vol: .55 }); }
    else { this.phase = 'play'; const s = m.creative ? { x: 52, z: 118 } : null; const st = s ? [s.x, w.physics.ground(s.x, s.z, 40, 0) + .05, s.z, Math.PI] : w.starts[0]; this.home = st; p.spawn(...st); this.kit(p); p.sh = 100; p.select(1); if (this.rig) this.rig.yaw = st[3]; this.loot.stock(w.spots); if (m.practice) this.rack(); for (const a of this.actors) if (a.dummy) a.spawn(...a.home, 0); audio.playMusic(null); ui.intro(m); }
  }
  rack() { const r = this.world.rack; keys(WEAPONS).forEach((id, i) => { const e = this.loot.drop(weaponItem(id, Math.min(4, 1 + i % 4)), r.x - 6 + i * 1.8, r.y, r.z); e.rackAt = [e.x, r.y, e.z]; e.rack = id; }); }
  board() { this.world.showScore?.(['You', this.actors[1].name], this.score, this.mode.goal); }
  round(first) {
    const w = this.world; for (const p of [...w.structures.pieces.values()]) if (!p.world) w.structures.destroy(p, null, true); w.structures.falling = []; for (const e of [...this.loot.items]) this.loot.remove(e); const flip = this.score[0] + this.score[1] & 1; this.actors.forEach((a, i) => { const s = w.starts[(i + flip) % 2]; a.spawn(...s); this.kit(a); a.sh = 100; a.select(1); if (a.local) { const r = this.rig; r.yaw = s[3]; r.pitch = 0; r.snap = true; } else if (a.bot) { a.bot.ay = s[3]; a.bot.foe = null; a.bot.goal = null; } }); this.builder?.stop(); this.phase = 'ready'; this.count = first ? 3.4 : 2.2;
  }

  // ================================================================ frame
  update(dt) {
    if (this.paused) { this.show?.render(0); return; } dt = Math.min(dt, .05); this.time += dt; this.frame++; this.navBudget = this.server ? 3 : 2; this.flow(dt); this.control?.update(dt); this.step(dt);
    this.combat.tick(dt); this.loot.update(dt, this.lv.x, this.lv.z); this.team.update(dt); if (this.auth) this.respawns(dt); if (this.show) this.show.update(dt); else this.world.structures.update(dt), this.world.props.update(dt); if (this.over) this.over.t += dt;
  }
  /** countdowns, the bus and the storm */
  flow(dt) {
    if (this.phase === 'count') { const c0 = Math.ceil(this.count); this.count -= dt; const c = Math.ceil(this.count); if (c !== c0 && c > 0 && c <= 5) this.all.tick(c); this.bus.update(dt * .4); if (this.count <= 0) { this.phase = 'play'; this.all.depart(); } }
    else if (this.bus) { this.bus.update(dt); if (this.bus.done) { this.bus.dispose(); this.bus = null; } }
    if (this.phase === 'ready') { const c0 = Math.ceil(this.count); this.count -= dt; const c = Math.ceil(this.count); if (c !== c0) this.all.tick(Math.max(0, c)); if (this.count <= 0) { this.phase = 'play'; this.all.count(0, 'FIGHT'); } }
    if (this.phase === 'play' && this.storm && (!this.bus || this.bus.frac > .9)) this.storm.update(dt);
  }
  get live() { return this.phase === 'play' || this.phase === 'over'; }
  step(dt) { const live = this.live; for (const b of this.bots) if (live || b.a.mode === 'bus') b.update(dt); else { const c = b.a.ctl; c.mx = c.mz = 0; c.fire = c.fired = false; } for (const a of this.actors) if (!a.remote) this.stepActor(a, dt, live); }
  /** one tick of one body: the only place where input turns into movement, shots and interactions */
  stepActor(a, dt, live = this.live) {
    const x = a.x, z = a.z, was = this.src; this.src = a; a.clock += dt; a.update(dt); if (live) { this.combat.update(a, dt); if (a.human || a.bot) this.team.interact(a, dt); } a.ctl.fired = a.ctl.used = false; this.src = was;
    if (a.human && this.auth && a.alive && a.mode === 'ground') { const d = Math.hypot(a.x - x, a.z - z); if (d < 1 && a.grounded) { a.tally.distance += d; if (this.winter && this.world.isIce?.(a.x, a.y, a.z)) a.tally.ice = (a.tally.ice || 0) + d; } if ((a.placeT = (a.placeT || 0) - dt) < 0) { a.placeT = .5; this.visit(a); } }
  }
  visit(a) { if (!this.mode.br) return; const p = this.world.placeAt(a.x, a.z); if (!p) return; if (!a.places.has(p.name)) { a.places.add(p.name); this.to(a).place(p.name); if (a.places.size > 1 || a.grounded) { this.award(a, 'place'); this.stat(a, 'places'); } } }

  // ================================================================ rewards. only the authority hands them out, never the player's own machine in an online match
  /** add to a persistent counter used by challenges */
  stat(a, stat, n = 1) { if (!this.auth || !a?.human) return; if (this.server) this.app.bump(a, stat, n); else bump(stat, n); }
  tally(a, k, n = 1) { if (a?.tally) a.tally[k] = (a.tally[k] || 0) + n; }
  award(a, kind, n = 1) {
    if (!this.auth || !a?.human || this.mode.creative || a.result) return; const [unit, label] = XP[kind], L = a.xpLog.get(kind) || [kind, 0, 0], CAP = { collect: 40, build: 100, target: 60, heads: 15, ammo: 20 }; const k = Math.min(n, (CAP[kind] ?? 1e9) - L[1]); if (k <= 0) return; let v = unit * k; if (this.mode.goal && kind === 'elim') v = 60; if (this.winter) v = Math.round(v * WINTER.xpBoost); L[1] += k; L[2] += v; a.xpLog.set(kind, L); this.to(a).xp(kind, v, label);
  }

  // ================================================================ damage and elimination
  hurt(v, n, by, o = {}) {
    if (!this.auth || !v.alive || this.phase === 'over' || this.phase === 'ready' || (by && by !== v && by.team === v.team)) return; if (v.human && this.mode.creative && (o.fall || !by)) return; if (v.safeT > this.time) return; const was = this.src; this.src = null;
    if (by?.bot && v.bot && by !== v) n *= this.mode.br ? .5 : 1; n = Math.max(1, Math.round(n)); let left = n, sh = 0; if (!o.storm && !o.fall && !v.downed) { sh = Math.min(v.sh, left); v.sh -= sh; left -= sh; } const hp = Math.min(v.hp, left), out = v.hp - hp <= 0; v.hp -= hp; v.lastHurt = this.time; if (by) v.hurtBy = by; if (by && by !== v) { if (this.server && by.human) (by.marks ||= new Map()).set(v.id, this.time); by.dmgDone += sh + hp; this.tally(by, 'damage', sh + hp); } if (v.emote) v.stopEmote(); const at = o.at || { x: v.x, y: v.y + 1.2, z: v.z };
    if (!o.storm) { this.fx.body(at, sh > 0 && hp <= 0, !!o.head); if (sh > 0 && v.sh <= 0) { this.fx.shieldPop({ x: v.x, y: v.y + 1, z: v.z }); audio.play('shieldbreak', { at: v, vol: .9, range: 60 }); } if (!v.downed && !(v.char.lod >= 1)) v.char.play(o.head ? 'hithead' : 'hit', { half: 'up', speed: 1.6, fade: .05, to: .7 }); }
    if (by?.human && v !== by) { this.to(by).hit({ x: at.x, y: at.y, z: at.z }, n, sh > 0, !!o.head, out, v); if (o.head && !v.dummy) { this.tally(by, 'headshots'); this.stat(by, 'headshots'); this.award(by, 'heads'); } } if (v.human) this.to(v).hurt(by, n, sh > 0, { storm: !!o.storm, fall: !!o.fall });
    if (v.hp <= 0) { const why = o.storm ? 'was lost to the storm' : o.fall ? 'fell too far' : null; if (this.team.canKnock(v)) this.team.knock(v, by, why, o); else this.eliminate(v, v.downed ? v.knockedBy || by : by, why, o); } this.src = was;
  }
  eliminate(v, by, why, o = {}) {
    if (!this.auth || !v.alive) return; const was = this.src; this.src = null; v.hp = 0; v.die(); const m = this.mode; this.fx.elim(v); audio.play('elim', { at: v, vol: .8, range: 90 }); if (by && by !== v) by.kills++; if (!v.dummy) this.all.feed(by === v ? null : by, v, why || (by === v ? 'was their own worst enemy' : null), { weapon: o.weapon, head: !!o.head }); const list = m.infinite ? [] : v.inv.contents(); if (list.length) this.loot.spill(list, v); v.inv.slots.fill(null); v.inv.sel = -1; v.inv.touch();
    if (by?.human && v !== by && !v.dummy) { this.award(by, 'elim'); this.stat(by, 'elims'); if (this.winter) this.stat(by, 'welims'); this.to(by).elim(v, by.kills); if (m.br && !by.downed) by.sh = Math.min(100, by.sh + 15); }
    if (v.dummy) v.back = 2.6; else if (m.goal) this.point(v.team === 0 ? 1 : 0); else if (m.br) this.afterElim(v, by); else if (v.human) v.back = m.respawn; this.src = was;
  }
  point(s) { this.score[s]++; this.phase = 'point'; this.count = 1.9; this.ui.score(this.score); this.board(); if (s === 0) this.award(this.player, 'round'); if (this.score[s] >= this.mode.goal) { this.finish(this.actors[s]); return; } this.ui.banner(s === 0 ? 'Point to you' : `Point to ${this.actors[1].name}`, `${this.score[0]} : ${this.score[1]}`, s === 0 ? 'good' : 'bad'); }
  teamsLeft() { return new Set(this.actors.filter(a => a.alive).map(a => a.team)); }
  afterElim(v, by) {
    const left = this.teamsLeft(); if (!left.has(v.team)) { v.placed = left.size + 1; for (const a of this.actors) if (a.team === v.team && a.human && !a.result) this.result(a, false, left.size + 1, by); } else { this.team.dropCard(v); if (v.human) this.to(v).out(); }
    if (left.size === 1 && this.phase !== 'over') this.finish(this.actors.find(a => a.alive)); else if (left.size === 10 && !this.ten) { this.ten = true; this.all.music('music_battle', .5); }
  }
  /** one side won the match */
  finish(w) { if (this.phase === 'over') return; const place = this.mode.br ? 1 : 1; for (const a of this.actors) { if (!a.human || a.result) continue; if (a.team === w.team) this.result(a, true, place, null); else this.result(a, false, 2, w); } if (!this.player || this.player.result?.won) for (const a of this.actors) if (a.alive && a.team === w.team && a.bot) this.combat.queue(.6 + a.slot * .15, () => a.alive && a.startEmote(pick(['hype', 'champion', 'fistpump']))); this.phase = 'over'; this.winner = w.team; }
  /** settles one player's match: booked exactly once, whether they win, lose or leave early */
  result(a, won, place, by) {
    if (a.result) return a.result; const m = this.mode, solo = m.goal; if (won) this.award(a, 'win'); if (m.br && place <= 10 && !won) this.award(a, 'top'); const kills = a.kills, c = [['eliminations', Math.min(COINS.max, kills * (m.goal ? COINS.round : COINS.elim)), `${kills} eliminations`], ['victory', won ? solo ? COINS.duel : COINS.win : 0, 'Victory'], ['placement', m.br && !won ? COINS.place[Math.min(4, Math.floor((place - 1) / 2))] || 0 : 0, `Finished #${place}`]]; if (m.practice || m.creative) c.length = 0;
    const T = a.tally; this.stat(a, 'distance', T.distance); if (T.ice) this.stat(a, 'ice', T.ice); const rec = { id: `${this.id}:${a.uid}`, mode: m.id, br: !!m.br, place, won, kills, winter: this.winter && !!m.br, xp: [...a.xpLog.values()] }; a.result = { won, place, by: by ? by.name : null, byId: by?.id, kills, tally: { ...T, shots: a.stats.shots, hits: a.stats.hits }, time: Math.round(this.time), score: [...this.score] }; if (!m.practice && !m.creative || rec.xp.length) { a.result.book = this.server ? this.app.book(a, rec, c) : bookMatch(save, rec, c); if (!this.server) persist(); } this.to(a).result(a.result); return a.result;
  }
  /** what happens on this screen when the local player's match ends */
  ended(r) { if (this.over) return; const p = this.player, by = this.byId.get(r.byId); this.over = { ...r, t: 0 }; if (this.role === 'local') this.phase = 'over'; this.builder?.stop(); if (r.won) { const dance = () => { if (p.alive && !p.downed && !p.emote && !this.act(p, 'emote', pick(p.emotes.filter(e => EMOTES[e].loop && EMOTES[e].cat !== 'idle')) || pick(p.emotes)) && this.over.t < 6) this.combat.queue(.3, dance); }; this.combat.queue(.5, dance); this.view = p.alive ? p : this.actors.find(a => a.alive && a.team === p.team) || p; } else this.view = by?.alive ? by : this.actors.find(a => a.alive && !a.dummy && a !== p) || p; audio.playMusic(r.won ? 'music_victory' : 'music_defeat', { loop: false, vol: r.won ? 1 : .9 }); }
  /** the local player walks away before the end */
  quit() { const p = this.player; if (this.role !== 'local' || !p || p.result || this.mode.creative) return; const L = this.mode.br ? this.teamsLeft().size : 2; this.quiet = true; const ui = this.ui; this.ui = NOBODY; p.local = true; this.result(p, false, Math.max(1, L)); this.ui = ui; }
  respawns(dt) {
    const m = this.mode; if (this.phase === 'point') { this.count -= dt; if (this.count <= 0) this.round(false); return; } for (const a of this.actors) if (!a.alive && a.back !== undefined) { a.back -= dt; if (a.back <= 0) { a.back = undefined; if (a.dummy) a.spawn(...a.home, 0); else { a.spawn(...this.home); this.kit(a); a.sh = 100; a.select(1); if (a.local) { this.rig.snap = true; this.rig.yaw = this.home[3]; } } } } if (m.practice && (this.rkT = (this.rkT || 0) - dt) < 0) { this.rkT = 2; for (const id in WEAPONS) if (![...this.loot.items].some(e => e.rack === id)) { const i = keys(WEAPONS).indexOf(id), r = this.world.rack, e = this.loot.drop(weaponItem(id, Math.min(4, 1 + i % 4)), r.x - 6 + i * 1.8, r.y, r.z); e.rack = id; } }
  }

  // ================================================================ building and harvesting
  buildFx(p, mat) { if (this.near(p.o.x, p.o.z) < 90 || this.server) { this.fx.buildPuff(p.o, mat); const at = { x: p.o.x, y: p.o.y + 1, z: p.o.z }; audio.play(mat === 'wood' ? 'plank' + (Math.random() < .5 ? '' : '2') : mat === 'stone' ? 'place_stone' : 'place_metal', { at, vol: .8, range: 50 }); } }
  editFx(p) { audio.play('edit_done', { at: { x: p.o.x, y: p.o.y + 1, z: p.o.z }, vol: .8, range: 40 }); this.fx.buildPuff(p.o, p.mat); }
  isWeak(a, h) { const w = a.weak; return a.human && w && w.t > 0 && w.ref === h.col.ref && Math.hypot(h.x - w.x, h.y - w.y, h.z - w.z) < .5; }
  harvest(a, mat, n, h) {
    if (!this.auth) return; a.inv.add({ type: 'mat', id: mat, n }); if (!a.human) return; this.tally(a, 'harvest', n); this.stat(a, 'harvest', n); const r = h.col.ref, t = Math.random() * 6.28, q = .32; a.weak = { ref: r, t: 5, fx: 0, x: h.x + (-h.nz) * Math.cos(t) * q + h.nx * .06, y: Math.max(a.y + .5, Math.min(a.y + 1.7, h.y + Math.sin(t) * q)), z: h.z + h.nx * Math.cos(t) * q + h.nz * .06 }; this.to(a).gain(mat, n, a.weak);
  }
  pieceHit(p, n, by) { if (by?.human) this.to(by).piece(p); if (this.server) this.app.pieceHp(p); }
  pieceBroke(p, by, collapse) {
    if (this.server) this.app.pieceGone(p, collapse); const o = p.isPiece ? p.o : { x: p.x, y: p.y, z: p.z }, mat = p.mat || 'wood', d = this.near(o.x, o.z); if (!this.server) this.fx.clearHoles(p); if (by?.human) this.to(by).piece(p); if (this.quiet || (d > 130 && !this.server)) return; const small = p.isProp && !p.big; if (!this.server) { if (!collapse || Math.random() < .5) this.fx.breakPiece(o, mat, small ? .5 : collapse ? .6 : 1); audio.play(mat === 'wood' ? 'break_wood' + (Math.random() < .5 ? '' : '2') : mat === 'stone' ? 'break_stone' : 'break_metal', { at: o, vol: .9, range: 80, gap: .05 }); }
    if (this.auth && p.isProp && (p.n === 'gaspump' || p.n.startsWith('car_'))) this.combat.queue(.08, () => this.combat.explode({ x: o.x, y: o.y + .8, z: o.z }, p.n === 'gaspump' ? 5.5 : 4.2, 60, 160, by, 'Explosion')); if (p.n === 'snowman') this.found(by, 'snowman');
  }
  found(a, kind) { if (kind === 'snowman' && a?.human) { this.award(a, 'snowman'); this.stat(a, 'snowmen'); } }

  // ================================================================ things other systems report
  onTarget(a, ref, at) { if (!a?.human) return; this.stat(a, 'targets'); this.award(a, 'target'); this.to(a).target(at); }
  onPickup(a, it, n) { if (!a.human) return; this.to(a).picked(it, n); if (it.type === 'weapon' && it.rarity >= 3) this.award(a, 'rare'); else if (it.type !== 'mat') this.award(a, 'collect'); }
  onOpened(a, b) { if (!a?.human) return; if (b.kind === 'chest') { this.tally(a, 'chests'); this.stat(a, 'chests'); this.award(a, 'chest'); if (this.winter) this.stat(a, 'gifts'); } else this.award(a, 'ammo'); }
  onHealed(a) { this.to(a).healed(); }
  onLanded(a) { this.to(a).landed(this.world.placeAt(a.x, a.z)?.name || null); if (this.mode.br && !a.landedOnce) { a.landedOnce = true; this.award(a, 'land'); } }
  onJumped(a) { this.to(a).jumped(a.yaw); }
  onCircle(k) { if (k > 0) for (const a of this.actors) if (a.human && a.alive) this.award(a, 'circle'); }
  onEmote(a) { if (this.winter && a.human && this.world.tree && Math.hypot(a.x - this.world.tree.x, a.z - this.world.tree.z) < 14) this.stat(a, 'treedance'); }
  aliveCount() { let n = 0; for (const a of this.actors) if (a.alive && !a.dummy) n++; return n; }
  dispose() { this.quiet = true; this.quit(); audio.silence(); this.combat.dispose(); this.loot.dispose(); this.team.dispose(); this.builder?.dispose(); this.fx.dispose(); this.storm?.dispose(); this.bus?.dispose(); this.show?.dispose(); for (const a of this.actors) a.dispose(); this.world.dispose(); this.actors.length = 0; this.bots.length = 0; }
}
