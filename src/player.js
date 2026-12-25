// One body in the match. The human player and every bot drive the same Actor through `ctl`, so they obey identical rules.
import * as THREE from 'three';
import { Character } from './animation.js';
import { Inventory } from './inventory.js';
import { audio } from './audio.js';
import { BODY, WEAPONS } from './config.js';
import { clamp, damp, dampAngle, wrap, toward, lerp } from './util.js';

export const SPEED = { walk: 2.1, run: 5.7, sprint: 8.1, crouch: 2.7, aim: 3.3, swim: 4.3, use: 2.6 }, GRAV = 19, JUMP = 7.1, STAND = 1.62, LOW = 1.12;
let nextId = 1;

export class Actor {
  constructor(game, o) {
    this.g = game; this.id = nextId++; this.name = o.name; this.team = o.team; this.human = !!o.human; this.look = o.look; this.dummy = !!o.dummy; this.inv = new Inventory(!!game.mode.infinite); this.char = new Character(o.look); this.char.group.visible = false; game.scene.add(this.char.group); this.char.s.ground = mp => this.footGround(mp);
    this.x = this.z = 0; this.y = 0; this.vx = this.vy = this.vz = 0; this.r = .32; this.h = STAND; this.yaw = 0; this.pitch = 0; this.hp = 100; this.sh = 0; this.alive = true; this.mode = 'ground'; this.grounded = true; this.kills = 0; this.dmgDone = 0; this.stats = { shots: 0, hits: 0 }; this.footYaw = 0; this.reset(); this.floor = {};
    this.ctl = { mx: 0, mz: 0, sprint: false, crouch: false, walk: false, jump: false, fire: false, fired: false, aim: false, reload: false };
  }
  reset() { this.cool = 0; this.bloom = 0; this.reloadT = 0; this.use = null; this.slideT = 0; this.sliding = false; this.crouched = false; this.building = false; this.editing = null; this.emote = null; this.ads = false; this.lastHurt = -99; this.lastShot = -99; this.airT = 0; this.stepPh = 0; this.burst = 0; this.equipT = 0; this.swingHit = null; this.wetT = 0; this.jumpBuf = 0; this.coyote = 0; this.queued = null; }
  spawn(x, y, z, yaw = 0, mode = 'ground') {
    Object.assign(this, { x, y, z, vx: 0, vy: 0, vz: 0, yaw, footYaw: yaw, pitch: 0, hp: 100, sh: 0, alive: true, mode, grounded: mode === 'ground', h: STAND, deadT: 0 }); this.reset(); this.floor.ref = null; const s = this.char.s; Object.assign(s, { dead: false, emote: null, glide: false, skydive: false, slide: false, swim: false, twist: 0, stepping: false }); this.char.one = { lo: null, up: null }; this.char.group.visible = mode !== 'bus'; this.char.setGlider(null); this.refit(); this.sync(0);
  }
  eye() { return this.y + (this.crouched ? .95 : this.sliding ? .78 : 1.43); }
  get holding() { return this.building ? { type: 'build' } : this.inv.current(); }
  /** put the right thing in the hands */
  refit() { const it = this.inv.current(), c = this.char; if (this.dummy) { c.equip(null); return; } if (this.building) c.equip({ type: 'build', id: '' }); else if (!it) c.equip({ type: 'pickaxe', id: this.look.pickaxe || 'default' }); else c.equip({ type: it.type, id: it.id, rarity: it.rarity }); }
  select(i) { if (!this.inv.select(i)) return false; this.switched(); return true; }
  switched() { this.cancel(); this.building = false; this.equipT = .28; this.cool = Math.max(this.cool, .28); this.refit(); this.sound('equip', .5); const it = this.inv.current(); if (it?.type === 'weapon' && !it.mag) this.wantReload = true; }
  /** stop anything in progress */
  cancel() { this.use = null; this.char.s.use = null; this.reloadT = 0; this.char.reload = null; this.burst = 0; this.ads = false; this.emote = null; this.char.s.emote = null; this.swingHit = null; if (this.char.one.up?.name === 'chop' || this.char.one.up?.loop) this.char.stop(); }
  sound(n, vol = 1, o = {}) { audio.play(n, this.human ? { vol, ...o } : { at: this, vol, ...o }); }
  footGround(mp) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = this.x + (mp.x * c + mp.z * s) * BODY, z = this.z + (mp.z * c - mp.x * s) * BODY; return (this.g.world.physics.ground(x, z, this.y, .45, .02) - this.y) / BODY; }
  startEmote(clip) { if (!this.grounded || !this.alive || this.mode !== 'ground') return; this.cancel(); this.building = false; this.emote = clip; this.char.equip(null); this.char.s.emote = clip; this.char.play(clip, { loop: clip !== 'wave', fade: .18 }); }
  stopEmote() { if (!this.emote) return; this.emote = null; this.char.s.emote = null; this.char.stop(); this.refit(); }

  update(dt) {
    if (this.mode === 'bus') return; const c = this.ctl; if (!this.alive) { this.deadT += dt; if (!this.grounded) { this.vy -= GRAV * dt; this.vx = damp(this.vx, 0, 2, dt); this.vz = damp(this.vz, 0, 2, dt); this.g.world.physics.move(this, dt); } this.sync(dt); return; }
    if (this.mode === 'dive' || this.mode === 'glide') this.fall(dt, c); else if (this.mode === 'swim') this.swim(dt, c); else this.walk(dt, c);
    if (this.y < -30) this.g.eliminate(this, null, 'fell off the map'); c.jump = false; this.sync(dt);
  }
  walk(dt, c) {
    const ph = this.g.world.physics, m = Math.min(1, Math.hypot(c.mx, c.mz)); if (this.emote && (m > .1 || c.jump || c.fire)) this.stopEmote(); if (this.emote && this.char.one.up?.name !== this.emote) this.stopEmote();
    const sp = Math.hypot(this.vx, this.vz); let vmax = SPEED.run, k = 13; const fwd = m > .1 ? Math.cos(wrap(Math.atan2(c.mx, c.mz) - this.yaw)) : 0; this.sprinting = false;
    if (c.crouch && !this.wasCrouch && this.sprintT > .15 && this.grounded && sp > 6.4 && !this.sliding) { this.sliding = true; this.slideT = 0; const q = Math.max(sp, 10.6) / sp; this.vx *= q; this.vz *= q; this.sound('cloth', .7); this.char.play('slidestart', { half: 'lo', speed: 1.7, fade: .08 }); this.slideFx = 0; } this.wasCrouch = c.crouch;
    if (this.sliding) {
      // slopes feed the slide, friction ends it
      const e = .6, g1 = ph.ground(this.x + this.vx / sp * e, this.z + this.vz / sp * e, this.y, .8, .1), dh = this.grounded ? clamp((this.y - g1) / e, -1, 1) : 0; this.slideT += dt; const drag = (4.4 + this.slideT * 3.2 - dh * 16) * dt, v = clamp(sp - drag, 0, 14); this.vx *= v / (sp || 1); this.vz *= v / (sp || 1); if (m > .1) { this.vx += c.mx * 5 * dt; this.vz += c.mz * 5 * dt; } this.slideFx -= dt; if (this.slideFx <= 0 && this.grounded) { this.slideFx = .06; this.g.fx.step(this.x, this.y, this.z, this.surf(), 1.3); }
      if (v < 3.2 || !c.crouch || !this.grounded && this.airT > .25) { this.sliding = false; if (this.grounded) this.char.play('slideexit', { half: 'lo', speed: 1.8, fade: .1 }); }
    } else {
      this.crouched = this.grounded && (c.crouch || (this.crouched && !ph.canStand(this, STAND))); const it = this.holding, aiming = this.ads && it?.type === 'weapon';
      if (this.crouched) vmax = SPEED.crouch; else if (this.use) vmax = SPEED.use; else if (aiming) vmax = SPEED.aim; else if (c.walk) vmax = SPEED.walk; else if (c.sprint && fwd > .5 && m > .1 && !c.fire && this.g.time - this.lastShot > .25) { vmax = SPEED.sprint; this.sprinting = true; }
      if (fwd < -.3) vmax *= .84; const tx = c.mx * vmax, tz = c.mz * vmax, a = this.grounded ? (m > .1 ? k : 11) : 2.6; this.vx = damp(this.vx, this.grounded || m > .1 ? tx : this.vx, a, dt); this.vz = damp(this.vz, this.grounded || m > .1 ? tz : this.vz, a, dt);
    }
    this.sprintT = this.sprinting ? (this.sprintT || 0) + dt : Math.max(0, Math.min(.3, this.sprintT || 0) - dt * 2);
    if (c.jump) this.jumpBuf = .13; this.jumpBuf -= dt; this.coyote = this.grounded ? .1 : this.coyote - dt;
    if (this.jumpBuf > 0 && this.coyote > 0 && (!this.crouched || ph.canStand(this, STAND))) { this.vy = JUMP; this.grounded = false; this.coyote = this.jumpBuf = 0; this.sliding = false; this.crouched = false; this.char.play('jump', { half: 'lo', speed: 1.6, fade: .07, to: .8 }); this.sound('cloth', .4); this.foot(.7); }
    this.h = this.crouched ? LOW : this.sliding ? 1.0 : STAND; this.vy -= GRAV * dt; const drop0 = this.y, land = ph.move(this, dt);
    // pull up over ledges when jumping at them
    if (!this.grounded && this.blocked && m > .3 && this.vy < 4 && this.vy > -7) { const ux = c.mx / m, uz = c.mz / m, top = ph.ground(this.x + ux * .62, this.z + uz * .62, this.y + 1.45, 0, .1); if (top > this.y + .3 && top < this.y + 1.5 && ph.ceiling(this.x + ux * .62, this.z + uz * .62, top + .1) > top + 1.3) { this.vy = Math.sqrt(2 * GRAV * (top - this.y + .16)); this.vx = ux * 2.5; this.vz = uz * 2.5; if (this.g.time - (this.mantleT || 0) > .5) { this.mantleT = this.g.time; this.sound('cloth', .6); } } }
    this.airT = this.grounded ? 0 : this.airT + dt; if (land > 3) this.landed(land); void drop0;
    const w = this.g.world; if (w.field && this.y < -.95 && w.heightAt(this.x, this.z) < -1.05) { this.mode = 'swim'; this.sliding = this.crouched = false; if (this.vy < -3) { this.g.fx.splash(this.x, this.z, 1.6); this.sound('splash'); } this.vy *= .2; }
  }
  landed(v) {
    const s = this.surf(), k = clamp((v - 3) / 12); this.g.fx.land(this.x, this.y, this.z, s, .35 + k * .9); this.sound('land', .3 + k * .7); this.foot(1); if (!this.sliding) this.char.play(v > 13 ? 'roll' : 'land', { half: v > 13 ? undefined : 'lo', speed: v > 13 ? 1.5 : 1.7, fade: .06, to: v > 13 ? 1 : .7 }); if (this.human) this.g.rig?.bump(k * .7);
    if (v > 17.5 && !this.g.mode.practice) this.g.hurt(this, (v - 17.5) * 8.5, null, { fall: true });
  }
  fall(dt, c) {
    const ph = this.g.world.physics, glide = this.mode === 'glide', g = ph.ground(this.x, this.z, this.y, 0, .1), alt = this.y - Math.max(g, 0), m = Math.min(1, Math.hypot(c.mx, c.mz)), dive = !glide && this.pitch < -.5 && m > .1; const vh = glide ? 12.5 : dive ? 15 : 21, vy = glide ? -6.2 : dive ? -56 : -34, ux = m > .1 ? c.mx : glide ? Math.sin(this.yaw) * .55 : 0, uz = m > .1 ? c.mz : glide ? Math.cos(this.yaw) * .55 : 0;
    this.vx = damp(this.vx, ux * vh, glide ? 1.8 : 1.3, dt); this.vz = damp(this.vz, uz * vh, glide ? 1.8 : 1.3, dt); this.vy = damp(this.vy, vy, glide ? 2.6 : 1.1, dt); this.h = STAND; this.grounded = false;
    if (!glide && (alt < 62 || (c.jump && alt < 180))) { this.mode = 'glide'; this.char.setGlider(this.look.glider || 'canopy'); this.sound('glider', .9); this.vy *= .35; } else if (glide && c.jump && alt > 75) { this.mode = 'dive'; this.char.setGlider(null); }
    ph.move(this, dt); if (this.grounded || this.y <= -.95) { this.mode = 'ground'; this.char.setGlider(null); this.vy = 0; if (this.grounded) { this.landed(6); } this.refit(); this.g.onLanded?.(this); }
  }
  swim(dt, c) {
    const w = this.g.world, ph = w.physics; this.h = 1.3; const m = Math.hypot(c.mx, c.mz), v = SPEED.swim * (c.sprint ? 1.25 : 1); this.vx = damp(this.vx, c.mx * v, 4, dt); this.vz = damp(this.vz, c.mz * v, 4, dt); const top = -1.18 + Math.sin(this.g.time * 2.2 + this.id) * .05; this.vy = 0; const bed = w.heightAt(this.x, this.z); this.y = damp(this.y, Math.max(top, bed), 5, dt); const y = this.y; this.grounded = false; ph.move(this, dt); this.y = Math.max(y, bed); this.vy = 0; this.crouched = this.sliding = false;
    this.wetT -= dt * (1 + m * 1.5); if (this.wetT < 0) { this.wetT = .9; if (m > .2) { this.sound('swim', .6); this.g.fx.splash(this.x + Math.sin(this.yaw) * .4, this.z + Math.cos(this.yaw) * .4, .35); } } this.airT = 0;
    const s = ph.ground(this.x, this.z, this.y + .75, .3, .2); if (s > this.y + .1 && s < this.y + 1.1 && s > -1.02) { this.y = s; this.mode = 'ground'; this.grounded = true; } else if (bed > -1.0) { this.mode = 'ground'; this.y = bed; this.grounded = true; } else if (c.jump) { const t = ph.ground(this.x + Math.sin(this.yaw) * .7, this.z + Math.cos(this.yaw) * .7, this.y + 3, 0, .2); this.vy = t > this.y + .5 ? 9.2 : 6; this.mode = 'ground'; this.y += .3; this.grounded = false; this.g.fx.splash(this.x, this.z, .8); this.sound('splash', .5); }
  }
  surf() { const r = this.floor.ref; return this.g.world.surface(this.x, this.y, this.z, r?.mat ? r : null); }
  foot(k) { let s = this.surf(); const set = { wood: 'wood', grass: 'grass', dirt: 'grass', snow: 'snow', sand: 'snow', concrete: 'concrete', stone: 'concrete', metal: 'concrete', water: 'swim', soft: 'grass' }[s] || 'concrete'; const quiet = this.crouched ? .28 : this.sprinting ? 1 : this.ctl.walk ? .35 : .7; audio.play(set === 'swim' ? 'swim' : `step_${set}${Math.random() * 4 | 0}`, this.human ? { vol: .42 * k * quiet } : { at: this, vol: 1.1 * k * quiet, range: 34 }); return s; }

  /** copy the simulation into the character model */
  sync(dt) {
    const c = this.char, s = c.s, G = c.group; this.float = damp(this.float || 0, this.mode === 'swim' ? 1.5 : 0, this.mode === 'swim' ? 7 : 14, dt || 1); G.position.set(this.x, this.y + this.float, this.z); const v = Math.hypot(this.vx, this.vz), moving = v > .4 && this.mode === 'ground' && this.grounded; if (this.blocked && moving) this.realV = damp(this.realV ?? v, dt ? Math.hypot(this.x - this.lx, this.z - this.lz) / dt : 0, 10, dt); else this.realV = v; this.lx = this.x; this.lz = this.z;
    if (moving || !this.grounded || this.mode !== 'ground' || this.sliding) { this.footYaw = this.yaw + clamp(c.hip || 0, -1.2, 1.2); s.stepping = false; s.twist = 0; }
    else { const t = wrap(this.footYaw - this.yaw), it = this.ads ? .5 : .85; if (Math.abs(t) > it) s.stepping = true; if (s.stepping) { this.footYaw = dampAngle(this.footYaw, this.yaw, 7, dt); if (Math.abs(wrap(this.footYaw - this.yaw)) < .08) s.stepping = false; } if (Math.abs(t) > 1.2) this.footYaw = this.yaw + Math.sign(t) * 1.2; s.twist = wrap(this.footYaw - this.yaw); }
    if (this.emote) this.footYaw = this.yaw; const it = this.holding, gun = it?.type === 'weapon'; G.rotation.y = this.sliding || this.mode === 'dive' ? (this.bodyYaw = dampAngle(this.bodyYaw ?? this.yaw, this.sliding ? Math.atan2(this.vx, this.vz) : this.yaw, 12, dt)) : (this.bodyYaw = this.yaw);
    s.speed = Math.min(v, (this.realV ?? v) + .3) / BODY; s.dir = v > .3 ? wrap(Math.atan2(this.vx, this.vz) - this.yaw) : 0; s.crouch = this.crouched; s.grounded = this.grounded || this.airT < .09; s.vy = this.vy; s.slide = this.sliding; s.swim = this.mode === 'swim'; s.glide = this.mode === 'glide'; s.skydive = this.mode === 'dive'; s.pitch = this.mode === 'ground' ? this.pitch : 0; s.sprint = this.sprinting; s.ads = this.ads && gun; s.aim = gun && !this.reloadT && (this.ads || this.ctl.fire || this.g.time - this.lastShot < .7 || this.aimPose); s.dead = !this.alive; s.use = this.use ? this.use.pose : null;
    const yr = dt ? wrap(this.yaw - (this.pyaw ?? this.yaw)) / dt : 0; this.pyaw = this.yaw; s.lean = damp(s.lean, this.mode === 'glide' ? clamp(-yr * .4 + Math.sin(s.dir) * .5, -1, 1) : moving ? clamp(yr * .12 * v / 6, -1, 1) : 0, 7, dt); this.footsteps(moving, v);
  }
  footsteps(moving, v) { const p = this.char.phase, a = this.stepPh; this.stepPh = p; if (!moving || this.sliding || this.char.lod > 1) return; if ((a < .5) !== (p < .5)) { const s = this.foot(1); if (this.sprinting || v > 5) this.g.fx.step(this.x, this.y, this.z, s, this.sprinting ? 1 : .6); } }
  animate(dt) { this.char.update(dt); if (this.gliderClosing) { /* handled by setGlider */ } }
  die() { this.alive = false; this.deadT = 0; this.cancel(); this.building = false; this.editing = null; this.mode = 'ground'; this.char.setGlider(null); this.char.equip(null); this.char.s.dead = true; this.char.s.emote = null; this.char.play('death', { hold: true, fade: .1, speed: 1.25 }); }
  dispose() { this.char.dispose(); }
}
void THREE; void WEAPONS; void toward; void lerp;
