// One match from countdown to victory: owns the world, actors, rules and the frame order.
import * as THREE from 'three';
import { MODES, WEAPONS, MATERIALS, BOT_NAMES, FRIENDS, OUTFITS, HAIRS, BACKBLING, PICKAXES, GLIDERS, EMOTES, RARITY, AMMO } from './config.js';
import { World } from './world.js';
import { Actor } from './player.js';
import { Combat } from './weapons.js';
import { Effects } from './effects.js';
import { Loot, weaponItem, useItem } from './loot.js';
import { Storm } from './storm.js';
import { Bus } from './bus.js';
import { Builder } from './builder.js';
import { Bot } from './ai.js';
import { Nav } from './nav.js';
import { CameraRig } from './camera.js';
import { audio } from './audio.js';
import { U } from './materials.js';
import { save, bump, persist } from './save.js';
import { keyLabel } from './input.js';
import { rng, clamp, damp, wrap, lerp } from './util.js';

const V = THREE.Vector3, D = new V(), keys = o => Object.keys(o), pick = a => a[Math.floor(Math.random() * a.length)];
const randomLook = () => ({ outfit: pick(keys(OUTFITS)), hair: Math.random() < .5 ? 'default' : pick(keys(HAIRS)), back: Math.random() < .35 ? 'none' : pick(keys(BACKBLING)), pickaxe: pick(keys(PICKAXES)), glider: pick(keys(GLIDERS)) });

export class Game {
  constructor(app, modeId, o = {}) {
    Object.assign(this, { renderer: app.renderer, scene: app.scene, cam: app.cam, input: app.input, ui: app.ui, quality: app.quality }); this.mode = { id: modeId, ...MODES[modeId] }; this.time = 0; this.frame = 0; this.over = null; this.paused = false; this.actors = []; this.bots = []; this.score = [0, 0]; this.elims = 0; const seed = o.seed ?? (Math.random() * 1e9 | 0), R = this.R = rng(seed);
    const w = this.world = o.world || new World(this.renderer, this.scene, this.mode.map, this.quality); w.actors = this.actors; w.navDirty = () => { this.navV = (this.navV || 0) + 1; }; w.onPieceHit = (p, n, by, at) => this.pieceHit(p, n, by, at); w.onPieceBreak = (p, by, c) => this.pieceBroke(p, by, c);
    this.fx = new Effects(this.scene, this.quality); this.combat = new Combat(this); this.nav = new Nav(w); this.navBudget = 2; this.rig = new CameraRig(this.cam); this.weak = null; this.shown = new Set();
    const p = this.player = this.join({ name: save.name, team: 0, human: true, look: { ...save.look } }); this.builder = new Builder(this, p); this.loot = new Loot(this, R); this.populate(); this.lv = new V(); this.view = p; this.focusT = 0; this.stats = { chests: 0, builds: 0, harvest: 0, headshots: 0, distance: 0, damage: 0 }; this.start();
  }
  join(o) { const a = new Actor(this, o); this.actors.push(a); return a; }
  bot(o, b = {}) { const a = this.join(o); a.bot = new Bot(this, a, b); this.bots.push(a.bot); return a; }
  populate() {
    const m = this.mode, names = [...BOT_NAMES].sort(() => Math.random() - .5), p = this.player; let n = 0; if (m.br) {
      const mates = save.party.map(id => FRIENDS.find(f => f.id === id)).filter(Boolean).slice(0, m.team - 1); for (let k = 1; k < m.team; k++) { const f = mates[k - 1]; this.bot({ name: f?.name || names[n++], team: 0, look: { ...randomLook(), ...(f ? { outfit: f.outfit } : {}) } }, { leader: p, skill: .72 }); }
      const teams = Math.ceil((m.players - m.team) / m.team); for (let t = 1; t <= teams; t++) { let lead = null; for (let k = 0; k < m.team && this.actors.length < m.players; k++) { const a = this.bot({ name: names[n++ % names.length], team: t, look: randomLook() }, { leader: lead }); lead ??= a; } }
      const spots = this.world.spots.filter(s => s.kind === 'chest'), P = this.world.places; for (const b of this.bots) if (!b.leader) { const s = Math.random() < .6 ? pick(spots) : null, q = pick(P); b.dropAt(s ? s.x + (Math.random() - .5) * 8 : q.x + (Math.random() - .5) * q.r, s ? s.z + (Math.random() - .5) * 8 : q.z + (Math.random() - .5) * q.r); }
    } else if (m.goal) this.bot({ name: pick(names), team: 1, look: randomLook() }, { duel: true, skill: .62 }); else if (m.practice) this.world.dummies.forEach((d, i) => { const a = this.join({ name: 'Dummy ' + (i + 1), team: 9, dummy: true, look: { outfit: ['ironclad', 'frost', 'onyx', 'pixel'][i], hair: 'default', back: 'none' } }); a.home = d; });
  }
  kit(a) { const v = a.inv; v.clear(); [weaponItem('pump', 3), weaponItem('ar', 4), weaponItem('smg', 2), weaponItem('sniper', 3), useItem('mini', 6)].forEach((it, i) => { v.slots[i] = it; }); v.mats = { wood: 500, stone: 500, metal: 500 }; for (const k in AMMO) v.ammo[k] = AMMO[k].max; }
  start() {
    const m = this.mode, w = this.world, ui = this.ui; ui.begin(this); if (m.br) { this.loot.stock(w.spots); this.storm = new Storm(this, this.R); this.bus = new Bus(this, this.R); for (const a of this.actors) a.spawn(this.bus.x, this.bus.y, this.bus.z, this.bus.yaw, 'bus'); this.phase = 'count'; this.count = 6.5; audio.playMusic(null); }
    else if (m.goal) { this.phase = 'round'; this.board(); this.round(true); audio.playMusic('music_battle', { vol: .55 }); }
    else { this.phase = 'play'; const s = m.creative ? { x: 52, z: 118 } : null; const st = s ? [s.x, w.physics.ground(s.x, s.z, 40, 0) + .05, s.z, Math.PI] : w.starts[0]; this.home = st; this.player.spawn(...st); this.kit(this.player); this.player.sh = 100; this.player.select(1); this.rig.yaw = st[3]; this.loot.stock(w.spots); if (m.practice) this.rack(); for (const a of this.actors) if (a.dummy) a.spawn(...a.home, 0); audio.playMusic(null); ui.banner(m.name, m.creative ? 'Endless materials. Press ' + keyLabel('inv') + ' for the item menu' : 'Targets ahead, dummies behind, build yard on your right', 'info'); }
  }
  rack() { const r = this.world.rack; keys(WEAPONS).forEach((id, i) => { const e = this.loot.drop(weaponItem(id, Math.min(4, 1 + i % 4)), r.x - 6 + i * 1.8, r.y, r.z); e.rackAt = [e.x, r.y, e.z]; e.rack = id; }); }
  board() { this.world.showScore?.(['You', this.actors[1].name], this.score, this.mode.goal); }
  round(first) {
    const w = this.world; for (const p of [...w.structures.pieces.values()]) if (!p.world) w.structures.destroy(p, null, true); w.structures.falling = []; for (const e of [...this.loot.items]) this.loot.remove(e); const flip = this.score[0] + this.score[1] & 1; this.actors.forEach((a, i) => { const s = w.starts[(i + flip) % 2]; a.spawn(...s); this.kit(a); a.sh = 100; a.select(1); if (a.human) { this.rig.yaw = s[3]; this.rig.pitch = 0; this.rig.snap = true; } else { a.bot.ay = s[3]; a.bot.foe = null; a.bot.goal = null; } }); this.builder.stop(); this.phase = 'ready'; this.count = first ? 3.4 : 2.2;
  }
  near(x, z) { return Math.hypot(x - this.lv.x, z - this.lv.z); }

  // ================================================================ frame
  update(dt) {
    if (this.paused) { this.render(0); return; } dt = Math.min(dt, .05); this.time += dt; this.frame++; const m = this.mode, p = this.player; this.navBudget = 2;
    if (this.phase === 'count') { const c0 = Math.ceil(this.count); this.count -= dt; const c = Math.ceil(this.count); if (c !== c0 && c > 0 && c <= 5) { audio.play('count', { vol: .7, fixed: true }); this.ui.count(c); } this.bus.update(dt * .4); if (this.count <= 0) { this.phase = 'play'; this.ui.count(0); audio.play('bus_horn', { vol: .7, fixed: true }); this.rig.yaw = this.bus.yaw; this.rig.pitch = -.32; } }
    else if (this.bus) { this.bus.update(dt); if (this.bus.done) { this.bus.dispose(); this.bus = null; } }
    if (this.phase === 'ready') { const c0 = Math.ceil(this.count); this.count -= dt; const c = Math.ceil(this.count); if (c !== c0) { if (c > 0) audio.play('count', { vol: .6, fixed: true }); this.ui.count(Math.max(0, c)); } if (this.count <= 0) { this.phase = 'play'; this.ui.count(0, 'FIGHT'); } }
    if (this.phase === 'play' && this.storm && (!this.bus || this.bus.frac > .9)) this.storm.update(dt);
    this.control(dt); const live = this.phase === 'play' || this.phase === 'over'; for (const b of this.bots) if (live || b.a.mode === 'bus') b.update(dt); else { const c = b.a.ctl; c.mx = c.mz = 0; c.fire = c.fired = false; }
    const x0 = p.x, z0 = p.z; for (const a of this.actors) { a.update(dt); if (live) this.combat.update(a, dt); a.ctl.fired = false; } if (p.alive && p.grounded && p.mode === 'ground') { const d = Math.hypot(p.x - x0, p.z - z0); if (d < 1) this.stats.distance += d; }
    this.combat.tick(dt); this.loot.update(dt, this.lv.x, this.lv.z); this.respawns(dt); this.weakSpot(dt); this.fx.ambient(dt, this.cam.position, this.world); this.fx.update(dt); this.render(dt); this.sounds(dt); if (this.over) this.over.t += dt; void m;
  }
  control(dt) {
    const p = this.player, i = this.input, c = p.ctl, g = this.rig; if (this.phase !== 'over' && !this.ui.modal) { const it = p.inv.current(); g.look(i.dx, i.dy, p.ads); void it; } if (!p.alive || this.ui.modal) { c.mx = c.mz = 0; c.fire = c.aim = c.sprint = c.fired = c.jump = false; if (!p.alive) { c.crouch = false; return; } }
    else {
      const f = (i.down('fwd') ? 1 : 0) - (i.down('back') ? 1 : 0), r = (i.down('right') ? 1 : 0) - (i.down('left') ? 1 : 0), L = Math.hypot(f, r) || 1, s = Math.sin(g.yaw), k = Math.cos(g.yaw), frozen = this.phase === 'ready'; c.mx = frozen ? 0 : (f * s - r * k) / L; c.mz = frozen ? 0 : (f * k + r * s) / L; c.sprint = i.down('sprint'); c.walk = i.down('walk');
      if (i.hit('crouch')) { this.cT = this.time; this.cOn = !this.cOn; } if (!i.down('crouch') && this.cOn && (save.settings.holdCrouch || this.cHeld)) this.cOn = false; this.cHeld = i.down('crouch') && this.time - (this.cT || 0) > .28; if (i.hit('jump')) { c.jump = true; this.cOn = false; } if (c.sprint && f > 0 && !p.sliding && p.crouched && i.hit('sprint')) this.cOn = false; c.crouch = !!this.cOn; if (p.slideEnd) this.cOn = false;
      const free = !p.building && !this.builder.ed && !frozen; c.fire = free && i.mouse[0]; c.fired = c.fired || (free && i.medge[0]); c.aim = free && i.mouse[2]; if (!p.building && i.hit('reload')) c.reload = true;
      if (p.mode === 'ground' || p.mode === 'swim') { for (let q = 0; q < 5; q++) if (i.hit('slot' + (q + 1))) { this.builder.stop(); if (p.inv.sel === q) p.select(-1); else p.select(q); } if (i.hit('pickaxe')) { this.builder.stop(); p.select(-1); } if (i.wheel && !p.building) { if (p.inv.cycle(i.wheel > 0 ? 1 : -1)) p.switched(); } else if (i.wheel && p.building) { const K = ['wall', 'floor', 'ramp', 'roof']; this.builder.start(K[(K.indexOf(this.builder.kind) + (i.wheel > 0 ? 1 : 3)) % 4]); } if (i.hit('drop') && p.inv.sel >= 0) { const it = p.inv.remove(p.inv.sel); if (it) { this.loot.toss(p, it); p.switched(); } } if (p.use && (c.fired && p.use.t > .3 || p.sprinting && c.jump)) { p.use = null; p.char.s.use = null; } }
      if (!frozen) this.builder.update(dt, i); this.interact(dt, i);
    }
    if (p.alive && this.phase !== 'over') { p.yaw = g.yaw; p.pitch = g.pitch; }
  }
  interact(dt, i) {
    const p = this.player; if (p.mode !== 'ground') { this.focus = null; this.hold = 0; return; } this.focusT -= dt; if (this.focusT <= 0) { this.focusT = .06; this.rig.dir(D); const l = Math.hypot(D.x, D.z) || 1; this.focus = this.loot.focus(p, D.x / l, D.z / l); } const f = this.focus; if (!f || f.gone || f.opened) { this.hold = 0; this.focus = null; return; }
    if (f.isBox) { if (i.down('use')) { this.hold = (this.hold || 0) + dt; if (this.hold > .42) { this.hold = 0; p.char.play('interact', { half: 'up', speed: 1.8, fade: .08 }); this.loot.openBox(f, p); this.focus = null; } } else this.hold = 0; } else if (i.hit('use')) { if (!this.loot.take(p, f, true)) { this.ui.toast(p.inv.sel < 0 ? 'Inventory full: select a slot to swap' : 'No room for that'); audio.ui('ui_error'); } this.focus = null; this.focusT = 0; }
  }
  weakSpot(dt) { const w = this.weak; if (!w) return; w.t -= dt; if (w.t <= 0 || w.ref.dead || this.player.inv.sel !== -1) { this.weak = null; return; } w.fx -= dt; if (w.fx < 0) { w.fx = .05; this.fx.add({ x: w.x, y: w.y, z: w.z, tile: 5, size: .34 + Math.sin(this.time * 14) * .05, life: .09, col: [.6, 1.7, 2.4], add: 1, rot: 0 }); this.fx.add({ x: w.x, y: w.y, z: w.z, tile: 13, size: .2, life: .09, col: [2, 2, 2], add: 1, rot: this.time * 4 }); } }
  isWeak(a, h) { const w = this.weak; return a.human && w && w.ref === h.col.ref && Math.hypot(h.x - w.x, h.y - w.y, h.z - w.z) < .42; }

  // ================================================================ events
  hurt(v, n, by, o = {}) {
    if (!v.alive || this.phase === 'over' || this.phase === 'ready' || (by && by !== v && by.team === v.team) || (v.emoteSafe)) return; if (v.human && this.mode.creative && (o.fall || !by)) return; if (by?.bot && v.bot && by !== v) n *= this.mode.br ? .5 : 1; n = Math.max(1, Math.round(n)); let left = n, sh = 0; if (!o.storm && !o.fall) { sh = Math.min(v.sh, left); v.sh -= sh; left -= sh; } const hp = Math.min(v.hp, left); v.hp -= hp; v.lastHurt = this.time; if (by) v.hurtBy = by; if (by && by !== v) { by.dmgDone += sh + hp; } v.char.stopEmote?.(); if (v.emote) v.stopEmote(); const at = o.at || { x: v.x, y: v.y + 1.2, z: v.z };
    if (!o.storm && this.near(v.x, v.z) < 130) { this.fx.body(at, sh > 0 && hp <= 0, o.head); if (sh > 0 && v.sh <= 0) { this.fx.shieldPop({ x: v.x, y: v.y + 1.1, z: v.z }); audio.play('shieldbreak', { at: v, vol: .9, range: 60 }); } if (!v.busyHit && v.char.lod < 1) v.char.play(o.head ? 'hithead' : 'hit', { half: 'up', speed: 1.6, fade: .05, to: .7 }); }
    if (by?.human && v !== by) { this.stats.damage += sh + hp; this.ui.hit(at, n, sh > 0, o.head, v.hp <= 0); audio.play(o.head ? 'headshot' : 'hitmark', { fixed: true, vol: o.head ? .7 : .55, gap: .03 }); if (o.head) { this.stats.headshots++; bump('headshots'); } } if (v.human) { this.ui.hurt(by, n, sh > 0, o); audio.play(sh > 0 ? 'shieldhit' : 'hit_flesh' + (1 + (Math.random() * 2 | 0)), { fixed: true, vol: o.storm ? .3 : .7, gap: .05 }); if (!o.storm) this.rig.bump(.25 + n * .006); }
    if (v.hp <= 0) { if (v.dummy) { v.hp = 0; } this.eliminate(v, by, o.storm ? 'was lost to the storm' : o.fall ? 'fell too far' : null, o); }
  }
  eliminate(v, by, why, o = {}) {
    if (!v.alive) return; v.hp = 0; v.die(); const m = this.mode; this.fx.elim(v); audio.play('elim', { at: v, vol: .8, range: 90 }); if (by && by !== v) { by.kills++; } if (!v.dummy) this.ui.feed(by === v ? null : by, v, why || (by === v ? 'was their own worst enemy' : null), o); const list = m.infinite ? [] : v.inv.contents(); if (list.length) this.loot.spill(list, v); v.inv.slots.fill(null); v.inv.sel = -1;
    if (by?.human && v !== by && !v.dummy) { bump('elims'); this.ui.elim(v, o); audio.play('elim', { fixed: true, vol: .9 }); if (m.br) { by.sh = Math.min(100, by.sh + 15); } }
    if (m.goal) { const s = v.team === 0 ? 1 : 0; this.score[s]++; this.phase = 'point'; this.count = 1.9; this.ui.score(this.score); this.board(); if (this.score[s] >= m.goal) { this.finish(s === 0, s === 0 ? 1 : 2); return; } this.ui.banner(s === 0 ? 'Point to you' : `Point to ${this.actors[1].name}`, `${this.score[0]} : ${this.score[1]}`, s === 0 ? 'good' : 'bad'); return; }
    if (m.br) { const teams = new Set(this.actors.filter(a => a.alive).map(a => a.team)); if (v.team === 0 && !teams.has(0)) { this.finish(false, teams.size + 1, by); } else if (teams.size === 1 && teams.has(0)) this.finish(true, 1); else if (v.human) { this.ui.banner('You were eliminated', 'Your team is still in it. Spectating', 'bad'); this.view = this.actors.find(a => a.alive && a.team === 0); } if (teams.size === 10 && !this.ten) { this.ten = true; audio.playMusic('music_battle', { vol: .5 }); } }
    else if (v.human) { v.back = m.respawn; } if (v.dummy) v.back = 2.6;
  }
  finish(won, place, by) {
    if (this.over) return; const p = this.player, s = this.stats, m = this.mode; this.over = { won, place, by, t: 0 }; this.phase = 'over'; this.builder.stop(); const xp = m.br ? 120 + p.kills * 70 + Math.max(0, 31 - place) * 14 + (won ? 500 : 0) + s.chests * 15 : 60 + this.score[0] * 45 + (won ? 150 : 0), coins = m.br ? 15 + p.kills * 12 + Math.max(0, 16 - place) * 4 + (won ? 120 : 0) : this.score[0] * 6 + (won ? 30 : 0);
    save.xp += xp; save.coins += coins; bump('matches'); if (won) { bump('wins'); } if (m.br && place <= 10) bump('top10'); const b = save.best[m.id]; if (!b || place < b.place || (place === b.place && p.kills > b.kills)) save.best[m.id] = { place, kills: p.kills }; this.bank(); persist(); this.over.xp = xp; this.over.coins = coins;
    if (won) { audio.playMusic('music_victory', { loop: false, vol: 1 }); this.combat.queue(.5, () => { if (p.alive) p.startEmote(EMOTES[pick(save.emotes)]?.clip || 'hype'); for (const a of this.actors) if (a.alive && a !== p && a.team === 0) a.startEmote('hype'); }); this.view = p.alive ? p : this.actors.find(a => a.alive); } else { audio.playMusic('music_defeat', { loop: false, vol: .9 }); this.view = by?.alive ? by : this.actors.find(a => a.alive && a.bot) || p; } this.ui.finish(this.over);
  }
  bank() { const s = this.stats; for (const [k, v] of [['distance', s.distance]]) { const n = v - (this['b_' + k] || 0); if (n > 1) { bump(k, n); this['b_' + k] = v; } } }
  respawns(dt) {
    const m = this.mode; if (this.phase === 'point') { this.count -= dt; if (this.count <= 0) this.round(false); return; } for (const a of this.actors) if (!a.alive && a.back !== undefined) { a.back -= dt; if (a.back <= 0) { a.back = undefined; if (a.dummy) a.spawn(...a.home, 0); else { a.spawn(...this.home); this.kit(a); a.sh = 100; a.select(1); this.rig.snap = true; this.rig.yaw = this.home[3]; } } } if (m.practice && (this.rkT = (this.rkT || 0) - dt) < 0) { this.rkT = 2; for (const id in WEAPONS) if (![...this.loot.items].some(e => e.rack === id)) { const i = keys(WEAPONS).indexOf(id), r = this.world.rack, e = this.loot.drop(weaponItem(id, Math.min(4, 1 + i % 4)), r.x - 6 + i * 1.8, r.y, r.z); e.rack = id; } }
  }
  build(a, s, mat) { const p = this.world.structures.place(s.kind, s.i, s.L, s.j, s.ax, s.dir, mat, a); if (!p) return null; if (this.near(p.o.x, p.o.z) < 90) { this.fx.buildPuff(p.o, mat); audio.play(mat === 'wood' ? 'plank' + (Math.random() < .5 ? '' : '2') : mat === 'stone' ? 'hit_stone1' : 'hit_metal2', { at: { x: p.o.x, y: p.o.y + 1, z: p.o.z }, vol: a.human ? .8 : .7, range: 50 }); } if (a.human) { this.stats.builds++; bump('builds'); } return p; }
  edit(a, p, mask) { if (p.dead || !this.world.structures.edit(p, mask)) return false; audio.play('edit_done', { at: { x: p.o.x, y: p.o.y + 1, z: p.o.z }, vol: .8, range: 40 }); this.fx.buildPuff(p.o, p.mat); if (a.human) bump('edits'); return true; }
  harvest(a, mat, n, h) { a.inv.add({ type: 'mat', id: mat, n }); if (a.human) { this.stats.harvest += n; bump('harvest', n); this.ui.gain(mat, n); const r = h.col.ref, t = Math.random() * 6.28, q = .32; this.weak = { ref: r, t: 5, fx: 0, x: h.x + (-h.nz) * Math.cos(t) * q + h.nx * .06, y: Math.max(this.player.y + .5, Math.min(this.player.y + 1.9, h.y + Math.sin(t) * q)), z: h.z + h.nx * Math.cos(t) * q + h.nz * .06 }; } }
  stat(k, n = 1) { bump(k, n); }
  onTarget(a, ref, at) { if (!a?.human) return; bump('targets'); this.tg = (this.tg || 0) + 1; this.ui.hit(at, 'HIT', false, true); audio.play('coins', { vol: .5, fixed: true }); this.fx.sparkle(at.x, at.y, at.z, [2.2, 1.6, .4], 14); }
  onPickup(a, it, n) { if (a.human) this.ui.picked(it, n); }
  onOpened(a, b) { if (a?.human && b.kind === 'chest') { this.stats.chests++; bump('chests'); } }
  onHealed(a) { if (a.human) this.ui.healed?.(); }
  onLanded(a) { if (a.human) { this.rig.snap = false; if (this.mode.br) this.ui.banner(this.world.placeAt(a.x, a.z)?.name || 'Boots on the ground', 'Find a weapon', 'info'); } }
  onJumped(a) { if (a.human) { this.rig.yaw = a.yaw; this.rig.pitch = -.5; } }
  pieceHit(p, n, by, at) { if (by?.human) this.ui.piece(p); void n; void at; }
  pieceBroke(p, by, collapse) { const o = p.isPiece ? p.o : { x: p.x, y: p.y, z: p.z }, mat = p.mat || 'wood', d = this.near(o.x, o.z); this.fx.clearHoles(p); if (by?.human) this.ui.piece(p); if (this.quiet || d > 130) return; const small = p.isProp && !p.big; if (!collapse || Math.random() < .5) this.fx.breakPiece(o, mat, small ? .5 : collapse ? .6 : 1); audio.play(mat === 'wood' ? 'break_wood' + (Math.random() < .5 ? '' : '2') : mat === 'stone' ? 'hit_stone2' : 'hit_metal1', { at: o, vol: .9, range: 80, gap: .05 }); if (p.isProp && (p.n === 'gaspump' || p.n.startsWith('car_'))) this.combat.queue(.08, () => this.combat.explode({ x: o.x, y: o.y + .8, z: o.z }, p.n === 'gaspump' ? 5.5 : 4.2, 60, 160, by, 'Explosion')); }

  // ================================================================ presentation
  render(dt) {
    const p = this.player, g = this.rig, ph = this.world.physics; let fx = p.x, fy = p.y, fz = p.z, cine = false; const v = this.view?.alive || this.over ? this.view : p;
    if (this.phase === 'count') { const b = this.bus, u = clamp(1 - this.count / 6.5), a = b.yaw + lerp(2.5, 3.6, u * u * (3 - 2 * u)), d = lerp(30, 21, u); g.shot([b.x + Math.sin(a) * d, b.y + lerp(-7, 7, u), b.z + Math.cos(a) * d], [b.x + b.dx * 4, b.y + 3.6, b.z + b.dz * 4], 58, dt); fx = b.x; fz = b.z; fy = 0; cine = true; }
    else if (p.mode === 'bus' && this.bus) { const b = this.bus; g.orbit(b.x, b.y, b.z, 17, 5, dt); fx = b.x; fz = b.z; fy = 0; }
    else if (this.over && this.over.won) { g.yaw = wrap(g.yaw + dt * .22); g.pitch = damp(g.pitch, -.12, 2, dt); g.orbit(v.x, v.y, v.z, 4.4, 1.15, dt, ph); fx = v.x; fy = v.y; fz = v.z; }
    else if (!p.alive) { const q = p.deadT < 2.2 || !v?.alive ? p : v; if (q !== p && q.bot) g.yaw = wrap(g.yaw + dt * .1); g.orbit(q.x, q.y, q.z, q === p ? 4.6 : 5.2, 1.4, dt, ph); fx = q.x; fy = q.y; fz = q.z; }
    else { const it = p.inv.current(), w = it?.type === 'weapon' && !p.building ? WEAPONS[it.id] : null; g.follow(p, dt, { ads: p.ads, zoom: w?.zoom, scope: w?.scope, building: p.building, glide: p.mode === 'glide' || p.mode === 'dive', sprint: p.sprinting, physics: ph }); }
    this.lv.set(fx, fy, fz); this.viewY = fy; U.player.value.set(fx, fy, fz); const cp = this.cam.position; audio.L.x = cp.x; audio.L.y = cp.y; audio.L.z = cp.z; audio.L.yaw = g.yaw; const cf = D.set(Math.sin(g.yaw), 0, Math.cos(g.yaw)), scoped = p.ads && g.ads > .55 && WEAPONS[p.inv.current()?.id]?.scope; this.scoped = !!scoped;
    for (const a of this.actors) { const G = a.char.group; if (a.mode === 'bus') { G.visible = false; continue; } const dx = a.x - cp.x, dz = a.z - cp.z, d = Math.hypot(dx, dz, a.y - cp.y), sky = a.mode === 'dive' || a.mode === 'glide', gone = !a.alive && a.deadT > 3.2; let vis = !gone && d < (sky ? 520 : 210); const behind = dx * cf.x + dz * cf.z < -4 && d > 14; if (a === p && !cine) vis = vis && !(p.alive && (g.near || scoped)); if (vis !== G.visible) G.visible = vis; if (!vis && a !== p) { a.char.phase = Math.random(); continue; } a.char.setLOD(d < 24 ? 0 : d < 62 ? 1 : 2); a.acc = (a.acc || 0) + dt; const ev = a === p || d < 32 && !behind ? 1 : behind ? 6 : d < 90 ? 2 : 4; if ((this.frame + a.id) % ev === 0 || !dt) { a.animate(a.acc); a.acc = 0; } if (!a.alive && a.deadT > 2.4) G.position.y -= (a.deadT - 2.4) * .6; }
    this.world.update(dt, this.cam, this.lv); this.ui.frame(this, dt);
  }
  sounds(dt) {
    this.ambS = (this.ambS || 0) - dt; if (this.ambS > 0) return; this.ambS = .3; const p = this.lv, w = this.world, bus = this.player.mode === 'bus', air = this.player.mode === 'dive' || this.player.mode === 'glide'; audio.loop('l_engine', bus ? .7 : this.bus ? clamp(1 - this.near(this.bus.x, this.bus.z) / 160) * .5 : 0); if (!w.field) return; const land = w.heightAt(p.x, p.z), shore = clamp(1 - Math.abs(land) / 14) * (Math.hypot(p.x, p.z) > 180 ? 1 : .35); audio.loop('l_wind', air ? (this.player.mode === 'dive' ? 1.5 : .8) : clamp(p.y / 60) * .7 + .12, air ? 1.35 : 1); audio.loop('l_ocean', bus || air ? 0 : shore * .8); audio.loop('l_forest', bus || air || p.y < 2 ? 0 : .5); audio.loop('l_storm', this.storm ? clamp(1 + this.storm.outside(p.x, p.z) / 45) * .9 : 0);
    if (Math.random() < .035 && !bus) audio.play(shore > .5 ? 'gull' : Math.random() < .5 ? 'bird1' : 'bird2', { at: { x: p.x + (Math.random() - .5) * 40, y: p.y + 8, z: p.z + (Math.random() - .5) * 40 }, vol: 1.4, range: 70 });
  }
  aliveCount() { let n = 0; for (const a of this.actors) if (a.alive && !a.dummy) n++; return n; }
  dispose() { this.quiet = true; this.bank(); audio.silence(); this.combat.dispose(); this.loot.dispose(); this.builder.dispose(); this.fx.dispose(); this.storm?.dispose(); this.bus?.dispose(); for (const a of this.actors) a.dispose(); this.world.dispose(); this.actors.length = 0; this.bots.length = 0; }
}
void MATERIALS; void RARITY;
