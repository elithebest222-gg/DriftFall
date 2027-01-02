// One body in the match. The human player and every bot drive the same Actor through `ctl`, so they obey identical rules.
import { Inventory } from './inventory.js';
import { audio } from './audio.js';
import { BODY, CARRY, EMOTES, TEAMPLAY, fallDamage } from './config.js';
import { clamp, damp, dampAngle, lerp, smooth, wrap } from './util.js';
import { PAD } from './pads.js';

export const SPEED = { walk: 2.1, run: 5.2, sprint: 5.5, build: 4.5, crouch: 2.7, aim: 3.3, swim: 4.3, use: 2.6 }, GRAV = 19, JUMP = 7.1, STAND = 1.62, LOW = 1.12, REACH = 1.78;
let nextId = 1;

export class Actor {
  /** human: controlled by a person. local: the person at this screen. remote: moved by the network instead of the simulation */
  constructor(game, o) {
    this.g = game; this.id = o.id ?? nextId++; this.uid = o.uid || 'bot' + this.id; this.name = o.name; this.team = o.team; this.human = !!o.human; this.local = !!o.local; this.remote = !!o.remote; this.look = o.look; this.emotes = o.emotes || []; this.dummy = !!o.dummy; this.inv = new Inventory(!!game.mode.infinite, game.mode.cap); this.char = game.app.makeChar(o.look, this); this.char.group.visible = false; game.scene.add(this.char.group); this.char.s.ground = mp => this.footGround(mp);
    this.tally = { chests: 0, builds: 0, harvest: 0, headshots: 0, distance: 0, damage: 0, taken: 0, assists: 0, broke: 0, spent: 0, revives: 0, reboots: 0, knocks: 0 }; this.xpLog = new Map(); this.places = new Set(); this.weak = null; this.task = null; this.focus = null;
    this.clock = 0; this.shotAt = -99; this.aimAt = null; this.pick = undefined; this.x = this.z = 0; this.y = 0; this.vx = this.vy = this.vz = 0; this.r = .32; this.h = STAND; this.yaw = 0; this.pitch = 0; this.hp = 100; this.sh = 0; this.alive = true; this.mode = 'ground'; this.grounded = true; this.kills = 0; this.dmgDone = 0; this.stats = { shots: 0, hits: 0 }; this.footYaw = 0; this.reset(); this.floor = {};
    this.ctl = { mx: 0, mz: 0, sprint: false, crouch: false, walk: false, jump: false, fire: false, fired: false, aim: false, reload: false, use: false, used: false };
  }
  reset() { this.cool = 0; this.bloom = 0; this.reloadT = 0; this.use = null; this.crouched = false; this.building = false; this.editing = null; this.emote = null; this.ads = false; this.lastHurt = -99; this.lastShot = -99; this.airT = 0; this.stepPh = 0; this.burst = 0; this.equipT = 0; this.swingHit = null; this.wetT = 0; this.jumpBuf = 0; this.coyote = 0; this.downed = false; this.reviver = null; this.knockedBy = null; this.cut = false; this.task = null; this.fallV = 0; this.burnT = this.chillT = 0; this.burnBy = null; this.soft = this.flung = false; this.climb = null; this.padT = this.climbT = -9; this.load = this.borne = null; /* load: whom they carry, borne: who carries them, see teamplay.js */ this.rest = null; }
  spawn(x, y, z, yaw = 0, mode = 'ground') {
    this.g.team?.letGo(this); if (this.borne) this.g.team.letGo(this.borne);
    Object.assign(this, { x, y, z, vx: 0, vy: 0, vz: 0, yaw, footYaw: yaw, pitch: 0, hp: 100, sh: 0, alive: true, mode, grounded: mode === 'ground', h: STAND, deadT: 0 }); this.reset(); this.lift = this.slipX = this.slipZ = 0; this.floor.ref = null; const s = this.char.s; Object.assign(s, { dead: false, emote: null, glide: false, skydive: false, swim: false, down: false, twist: 0, stepping: false }); this.char.one = { lo: null, up: null }; this.char.group.visible = mode !== 'bus'; this.char.setGlider(null); this.refit(); this.sync(0);
  }
  eye() { return this.y + (this.downed && !this.borne ? .5 : this.crouched ? .95 : 1.43) * (BODY / .9); }
  get holding() { return this.building ? { type: 'build' } : this.inv.current(); }
  /** put the right thing in the hands */
  refit() { const it = this.inv.current(), c = this.char; if (this.dummy || this.downed || this.load) { c.equip(null); return; } if (this.building) c.equip({ type: 'build', id: '' }); else if (!it) c.equip({ type: 'pickaxe', id: this.look.pickaxe || 'default' }); else c.equip({ type: it.type, id: it.id, rarity: it.rarity }); }
  select(i) { if (!this.inv.select(i)) return false; this.switched(); return true; }
  switched() { const quick = this.building || this.clock - this.leftBuild < .05 ? .1 : .22; /* from a piece back to a gun goes fast: wall, then shoot */ this.cancel(); this.building = false; this.equipT = quick; this.cool = Math.min(.5, Math.max(this.cool, quick)); this.refit(); this.sound('equip', .5); const it = this.inv.current(); if (it?.type === 'weapon' && !it.mag) this.wantReload = true; }
  /** stop anything in progress */
  cancel() { this.use = null; this.char.s.use = null; this.reloadT = 0; this.char.reload = null; this.burst = 0; this.ads = false; this.emote = null; this.char.s.emote = null; this.swingHit = null; if (this.char.one.up?.name === 'chop' || this.char.one.up?.loop) this.char.stop(); }
  sound(n, vol = 1, o = {}) { audio.play(n, this.local ? { vol, ...o } : { at: this, vol, ...o }); }
  footGround(mp) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = this.x + (mp.x * c + mp.z * s) * BODY, z = this.z + (mp.z * c - mp.x * s) * BODY; return (this.g.world.physics.ground(x, z, this.y, .45, .02) - this.y) / BODY; }
  /** emotes that travel only take the upper body, so the legs keep walking */
  startEmote(id) { const e = EMOTES[id]; if (!e || !this.grounded || !this.alive || this.downed || this.mode !== 'ground' || this.task) return false; this.cancel(); this.building = false; this.emote = id; this.emoteT = e.loop ? 1e9 : this.char.meta(e.clip).dur; this.char.equip(null); this.char.s.emote = e.move ? null : id; this.char.play(e.clip, { loop: !!e.loop, fade: .18, half: e.move ? 'up' : undefined }); return true; }
  stopEmote() { if (!this.emote) return; this.emote = null; this.char.s.emote = null; this.char.stop(); this.refit(); }

  update(dt) {
    if (this.mode === 'bus') return; if (this.mode === 'glide' && this.g.phase === 'ready') { this.sync(dt); return; } /* Blitz: hangs in the air until it starts */ const c = this.ctl; if (this.chillT > 0) this.chillT -= dt; if (this.downed && this.emote) this.stopEmote(); if (!this.alive) { this.deadT += dt; if (!this.grounded) { this.vy -= GRAV * dt; this.vx = damp(this.vx, 0, 2, dt); this.vz = damp(this.vz, 0, 2, dt); this.g.world.physics.move(this, dt); } this.sync(dt); return; }
    if (this.borne) { const a = this.borne; this.vx = this.vy = this.vz = 0; this.mode = 'ground'; this.grounded = true; this.airT = 0; this.crouched = this.sprinting = false; this.climb = null; if (a.load?.how !== 'up') { this.x = a.x; this.y = a.y; this.z = a.z; } this.sync(dt); return; }   // on the shoulders of a teammate
    if (this.mode === 'dive' || this.mode === 'glide') this.fall(dt, c); else if (this.mode === 'swim') this.swim(dt, c); else this.walk(dt, c);
    if (!this.grounded && this.mode === 'ground' && this.vy < -4) { const w = this.g.world, h = w.heightAt(this.x, this.z); if (h > this.y + 1 && w.physics.ground(this.x, this.z, this.y, .5) < -500) { this.y = h; this.vy = 0; this.grounded = true; } }   // inside a hill with nothing below: back up to the grass
    if (this.y < -30) this.g.eliminate(this, null, 'fell off the map'); c.jump = false; this.sync(dt);
  }
  /** thrown into the air by a launch pad or a shockwave: no control for a moment, and no damage from the landing */
  throwUp(vx, vy, vz, flung = true) { if (this.emote) this.stopEmote(); this.g.team?.letGo(this); this.vx = vx; this.vz = vz; this.vy = Math.max(this.vy, vy); this.grounded = this.crouched = false; this.climb = null; this.coyote = this.jumpBuf = 0; this.airT = Math.max(this.airT, .1); this.soft = true; this.flung = flung; }
  /** the edge that can be reached with the hands in this direction: where the feet end up, or null */
  ledge(ux, uz, reach, low = .3) {
    const ph = this.g.world.physics, F = {}; for (const d of [.5, .68, .88]) {
      const x = this.x + ux * d, z = this.z + uz * d, y = ph.ground(x, z, this.y + reach, 0, .1, F); if (y < this.y + low || y > this.y + reach || ph.ceiling(x, z, y + .1) < y + 1.2 || ph.ceiling(this.x, this.z, this.y + .9) < y + 1) continue;
      if (F.ref ? F.ny < .8 : Math.abs(ph.height(x + ux * .6, z + uz * .6) - y) > .4) continue;   // a steep hillside is not a ledge
      const p = { x, y: y + .02, z, r: .28, h: 1.1 }; ph.resolve(p, .35); if (Math.hypot(p.x - x, p.z - z) > .3 || !ph.clear(this.x, y + .5, this.z, p.x, y + .5, p.z)) continue; return { x: p.x, y, z: p.z };
    } return null;
  }
  /** pulling up onto a ledge: first straight up, then forward over the edge. the way is fixed from the start, so both ends of an online match agree about it */
  startClimb(t, ux, uz) { const rise = t.y - this.y, dur = .3 + clamp((rise - .6) / 1.3) * .2, m = this.char.meta('mantle'); this.climb = { t: 0, dur, x0: this.x, y0: this.y, z0: this.z, ...t, ux, uz }; this.climbT = this.clock; this.vx = this.vy = this.vz = 0; this.crouched = false; this.use = null; this.char.play('mantle', { speed: m.dur / dur, fade: .07 }); this.sound('cloth', .8); this.foot(.6); }
  climbing(dt, c) {
    const k = this.climb; k.t += dt; const u = Math.min(1, k.t / k.dur), up = smooth(0, .66, u), on = smooth(.45, 1, u); this.x = k.x0 + (k.x - k.x0) * on; this.z = k.z0 + (k.z - k.z0) * on; this.y = k.y0 + (k.y - k.y0) * up; this.airT = .2; this.grounded = false; this.h = LOW; if (u < 1) return;
    this.climb = null; this.y = k.y; this.vy = 0; this.grounded = true; this.airT = 0; this.jumpBuf = 0; this.soft = this.flung = false; const m = Math.min(1, Math.hypot(c.mx, c.mz)); this.vx = c.mx * 3.6; this.vz = c.mz * 3.6; void m; this.g.world.physics.ground(this.x, this.z, this.y, .1, .24, this.floor); this.crouched = !this.g.world.physics.canStand(this, STAND); this.foot(.8);
  }
  /** online: somebody else is seen climbing. only the look of it is worked out here */
  watchClimb(on) { if (!on) { this.climb = null; return; } const ux = Math.sin(this.yaw), uz = Math.cos(this.yaw), t = this.ledge(ux, uz, 2.1, .1) || { x: this.x + ux * .6, y: this.y + 1, z: this.z + uz * .6 }; this.climb = { t: 0, dur: .45, x0: this.x, y0: this.y, z0: this.z, ...t, ux, uz }; }
  walk(dt, c) {
    if (this.climb) { if (this.downed) this.climb = null; else { this.climbing(dt, c); return; } }
    const ph = this.g.world.physics, m = Math.min(1, Math.hypot(c.mx, c.mz)); const em = this.emote && EMOTES[this.emote]; if (em) { this.emoteT -= dt; if (this.emoteT <= 0 || c.jump || c.fire || c.aim || (m > .1 && !em.move)) this.stopEmote(); }
    const K = this.load; if (K) this.g.team.bear(this, dt); const sp = Math.hypot(this.vx, this.vz); let vmax = SPEED.run, k = 16; const fwd = m > .1 ? Math.cos(wrap(Math.atan2(c.mx, c.mz) - this.yaw)) : 0; this.sprinting = false;
    this.crouched = this.grounded && (c.crouch && !this.load || (this.crouched && !ph.canStand(this, STAND))); const it = this.holding, aiming = this.ads && it?.type === 'weapon';
    if (this.downed) { vmax = TEAMPLAY.crawl * (this.reviver ? .15 : 1); this.crouched = false; } else if (this.task && this.task.kind !== 'box') vmax = .5; else if (this.load) vmax = this.load.how === 'on' ? CARRY.speed : 0; else if (this.emote) vmax = SPEED.walk; else if (this.crouched) vmax = SPEED.crouch; else if (this.use) vmax = SPEED.use; else if (aiming) vmax = SPEED.aim; else if (c.walk) vmax = SPEED.walk; else if (c.sprint && fwd > .5 && m > .1 && !c.fire && this.clock - this.lastShot > .25) { this.sprinting = true; vmax = SPEED.sprint; } if (this.building && vmax > SPEED.build) vmax = SPEED.build; /* with the plans in hand: time for one square after the other */
    if (fwd < -.3) vmax *= .84; if (this.chillT > 0) { vmax *= .6; this.sprinting = false; } const tx = c.mx * vmax, tz = c.mz * vmax, a = this.grounded ? (m > .1 ? k : 14) : this.flung ? .6 : 3.4; this.vx = damp(this.vx, this.grounded || m > .1 ? tx : this.vx, a, dt); this.vz = damp(this.vz, this.grounded || m > .1 ? tz : this.vz, a, dt);
    if (this.load?.how === 'up' && this.load.t < CARRY.near) { const L = this.load, far = (L.d - CARRY.lies * BODY) / CARRY.near; this.vx = Math.sin(L.yaw) * far; this.vz = Math.cos(L.yaw) * far; }   // a step closer, or back
    if (c.jump && !this.downed && !(this.load && this.load.how !== 'on')) this.jumpBuf = .13; this.jumpBuf -= dt; this.coyote = this.grounded ? .1 : this.coyote - dt;
    if (this.jumpBuf > 0 && this.coyote > 0 && (!this.crouched || ph.canStand(this, STAND))) { this.vy = JUMP; this.grounded = false; this.coyote = this.jumpBuf = 0; this.crouched = false; this.char.play('jump', { half: 'lo', speed: 1.6, fade: .07, to: .8 }); this.sound('cloth', .4); this.foot(.7); this.g.fx.step(this.x, this.y, this.z, this.surf(), 1.4); }
    this.h = this.downed ? .8 : this.crouched ? LOW : STAND; this.vy = Math.max(-58, this.vy - GRAV * dt); const drop0 = this.y, x0 = this.x, z0 = this.z, land = ph.move(this, dt), jx = x0 - this.x, jz = z0 - this.z; if (Math.hypot(jx, jz) > sp * dt + .2 || this.y > drop0 + .7) { this.slipX += jx; this.slipZ += jz; this.lift += drop0 - this.y; } /* a piece was closed around the body: it is already beside it, the eye follows */
    // jumping at something with a reachable edge: a low one is hopped over, a higher one is climbed. walls of full height stay out of reach
    if (!this.grounded && this.blocked && m > .3 && this.vy < 4.5 && this.vy > -9 && !this.downed && !this.load && this.clock - this.climbT > .3) { const ux = c.mx / m, uz = c.mz / m, t = this.ledge(ux, uz, this.building ? 1.1 : REACH); if (t && t.y - this.y > .75) { this.startClimb(t, ux, uz); return; } if (t) { this.climbT = this.clock; this.vy = Math.sqrt(2 * GRAV * (t.y - this.y + .16)); this.vx = ux * 2.5; this.vz = uz * 2.5; this.sound('cloth', .6); } }
    this.airT = this.grounded ? 0 : this.airT + dt; if (land > 3) this.landed(land); if (this.grounded) { this.soft = this.flung = false; this.onPad(); } void drop0;
    // long falls can be saved with the parachute
    if (!this.grounded && c.jump && this.airT > .35 && this.vy < -7 && !this.downed && !this.load && this.canGlide() && this.altitude() > 9) { this.cancel(); if (this.building) { this.building = false; } this.deploy(); return; }
    const w = this.g.world; if (w.field && this.y < -.95 && w.heightAt(this.x, this.z) < -1.05) { this.g.team?.letGo(this); this.mode = 'swim'; this.crouched = false; if (this.vy < -3) { this.g.fx.splash(this.x, this.z, 1.6); this.sound('splash'); } this.vy *= .2; }
  }
  /** standing on a launch pad */
  onPad() {
    const P = this.g.world.pads; if (!P || this.downed || this.load || this.clock - this.padT < PAD.wait) return; for (const p of P) if (Math.abs(this.x - p.x) < PAD.r && Math.abs(this.z - p.z) < PAD.r && Math.abs(this.y - p.y) < .3 && Math.hypot(this.x - p.x, this.z - p.z) < PAD.r) {
      this.padT = this.clock; this.throwUp(this.vx, PAD.up, this.vz, false); this.char.play('jump', { half: 'lo', speed: 1.4, fade: .06, to: .8 }); this.sound('pad', 1.1, { range: 90 }); this.g.fx.pad(p.x, p.y, p.z); if (this.local) this.g.ui?.pad?.(this.canGlide()); return;
    }
  }
  altitude() { const g = this.g.world.physics.ground(this.x, this.z, this.y, 0, .1); return this.y - Math.max(g, 0); }
  canGlide() { return !!this.g.mode.br || !!this.g.mode.creative; }
  /** touching the ground at v m/s. the damage comes from the same function on the client and the server */
  landed(v) {
    const s = this.surf(), k = clamp((v - 3) / 12), n = this.soft ? 0 : fallDamage(v), hard = v > 13 && !this.load; this.g.fx.land(this.x, this.y, this.z, s, .35 + k * .9); this.sound(n ? 'land_hard' : 'land', .3 + k * .7); this.foot(1); if (!this.downed) this.char.play('land', { half: 'lo', speed: 1.7, fade: .06, to: .7 }); if (this.local) { this.g.rig?.bump(hard || n ? k * .7 + (n ? .5 : 0) : k * .25); this.g.rig?.land(k); }
    if (n && !this.g.mode.practice) this.g.hurt(this, n, null, { fall: true });
  }
  deploy() { this.mode = 'glide'; this.char.setGlider(this.look.glider || 'canopy'); this.sound('glider', .9); this.vy = Math.max(this.vy * .35, -14); this.crouched = false; this.cut = false; if (this.char.gun || this.char.hold) this.char.equip(null); }
  /** skydiving and gliding, steered with the movement keys only. jump opens the parachute, jump again cuts it: the fall speeds up at once and it can be opened again */
  fall(dt, c) {
    if (this.clock < (this.jumpLock || 0)) c.jump = false;   // the key press that left the bus must not open the parachute as well
    const ph = this.g.world.physics, glide = this.mode === 'glide', alt = this.altitude(), m = Math.min(1, Math.hypot(c.mx, c.mz)), dive = !glide && this.pitch < -.5 && m > .1; const vh = glide ? 12.5 : dive ? 15 : 21, vy = glide ? -6.2 : dive ? -56 : -34, ux = m > .1 ? c.mx : 0, uz = m > .1 ? c.mz : 0;   // no key, no travel: the parachute then comes straight down
    this.vx = damp(this.vx, ux * vh, glide ? 1.8 : 1.3, dt); this.vz = damp(this.vz, uz * vh, glide ? 1.8 : 1.3, dt); this.vy = damp(this.vy, vy, glide ? 2.6 : 1.1, dt); this.h = STAND; this.grounded = false; this.airT += dt;   // without the air time the model takes this for standing on the ground and runs in the air
    if (!glide && ((alt < 62 && !this.cut) || (c.jump && alt < 200))) this.deploy(); else if (glide && c.jump && alt > 3) { this.mode = 'dive'; this.cut = true; this.char.setGlider(null); this.vy = Math.min(this.vy, -11); this.sound('chute_cut', 1); this.g.fx.shred?.(this.x, this.y + 2.4, this.z); }
    const drop = -this.vy; ph.move(this, dt); if (this.grounded || this.y <= -.95) { const wet = !this.grounded; this.mode = 'ground'; this.airT = 0; this.char.setGlider(null); this.vy = 0; this.cut = false; this.refit(); if (this.grounded) this.landed(glide ? 6 : drop); else if (wet) { this.g.fx.splash(this.x, this.z, 1.8); this.sound('splash'); } if (this.alive) this.g.onLanded?.(this); }
  }
  swim(dt, c) {
    const w = this.g.world, ph = w.physics; this.h = 1.3; const m = Math.hypot(c.mx, c.mz), v = SPEED.swim * (this.downed ? .3 : c.sprint ? 1.25 : 1); this.vx = damp(this.vx, c.mx * v, 4, dt); this.vz = damp(this.vz, c.mz * v, 4, dt); const top = -1.18 + Math.sin(this.g.time * 2.2 + this.id) * .05; this.vy = 0; const bed = w.heightAt(this.x, this.z); this.y = damp(this.y, Math.max(top, bed), 5, dt); const y = this.y; this.grounded = false; ph.move(this, dt); this.y = Math.max(y, bed); this.vy = 0; this.crouched = false; if (this.emote) this.stopEmote();
    this.wetT -= dt * (1 + m * 1.5); if (this.wetT < 0) { this.wetT = .9; if (m > .2) { this.sound('swim', .6); this.g.fx.splash(this.x + Math.sin(this.yaw) * .4, this.z + Math.cos(this.yaw) * .4, .35); } } this.airT = 0;
    const s = ph.ground(this.x, this.z, this.y + .75, .3, .2); if (s > this.y + .1 && s < this.y + 1.1 && s > -1.02) { this.y = s; this.mode = 'ground'; this.grounded = true; } else if (bed > -1.0) { this.mode = 'ground'; this.y = bed; this.grounded = true; } else if (c.jump) { const t = ph.ground(this.x + Math.sin(this.yaw) * .7, this.z + Math.cos(this.yaw) * .7, this.y + 3, 0, .2); this.vy = t > this.y + .5 ? 9.2 : 6; this.mode = 'ground'; this.y += .3; this.grounded = false; this.g.fx.splash(this.x, this.z, .8); this.sound('splash', .5); }
  }
  surf() { const r = this.floor.ref; return this.g.world.surface(this.x, this.y, this.z, r?.mat ? r : null); }
  foot(k) { let s = this.surf(); const set = { wood: 'wood', grass: 'grass', dirt: 'dirt', snow: 'snow', sand: 'sand', concrete: 'concrete', stone: 'concrete', metal: 'metal', water: 'swim', ice: 'concrete', soft: 'grass' }[s] || 'concrete'; const quiet = this.crouched ? .28 : this.sprinting ? 1 : this.ctl.walk ? .35 : .7; audio.play(set === 'swim' ? 'swim' : `step_${set}${Math.random() * 4 | 0}`, this.local ? { vol: .42 * k * quiet } : { at: this, vol: 1.1 * k * quiet, range: 34 }); return s; }

  /** copy the simulation into the character model */
  sync(dt) {
    const c = this.char, s = c.s, G = c.group; this.float = damp(this.float || 0, this.mode === 'swim' ? 1.18 : 0, this.mode === 'swim' ? 7 : 14, dt || 1); if (this.lift) { this.lift = damp(this.lift, 0, 16, dt); if (Math.abs(this.lift) < .01) this.lift = 0; } if (this.slipX || this.slipZ) { this.slipX = damp(this.slipX, 0, 14, dt); this.slipZ = damp(this.slipZ, 0, 14, dt); if (Math.hypot(this.slipX, this.slipZ) < .01) this.slipX = this.slipZ = 0; } G.position.set(this.x + (this.slipX || 0), this.y + this.float + (this.lift || 0), this.z + (this.slipZ || 0)); const v = Math.hypot(this.vx, this.vz), moving = v > .4 && this.mode === 'ground' && this.grounded; if (this.blocked && moving) this.realV = damp(this.realV ?? v, dt ? Math.hypot(this.x - this.lx, this.z - this.lz) / dt : 0, 10, dt); else this.realV = v; this.lx = this.x; this.lz = this.z;
    if (moving || !this.grounded || this.mode !== 'ground') { this.footYaw = this.yaw + clamp(c.hip || 0, -1.2, 1.2); s.stepping = false; s.twist = 0; }
    else { const t = wrap(this.footYaw - this.yaw), it = this.ads ? .5 : .85; if (Math.abs(t) > it) s.stepping = true; if (s.stepping) { this.footYaw = dampAngle(this.footYaw, this.yaw, 7, dt); if (Math.abs(wrap(this.footYaw - this.yaw)) < .08) s.stepping = false; } if (Math.abs(t) > 1.2) this.footYaw = this.yaw + Math.sign(t) * 1.2; s.twist = wrap(this.footYaw - this.yaw); }
    if (this.emote || this.downed || this.task || this.load) this.footYaw = this.yaw; const it = this.holding, gun = it?.type === 'weapon', K = this.climb; if (K) { if (this.remote) K.t += dt; this.bodyYaw = dampAngle(this.bodyYaw ?? this.yaw, Math.atan2(K.ux, K.uz), 26, dt); G.rotation.y = this.bodyYaw; const u = Math.min(1, K.t / K.dur); s.climb = { w: smooth(0, .12, u) * (1 - smooth(.6, .92, u)), y: K.y - this.y, z: .36 - Math.hypot(this.x - K.x0, this.z - K.z0) }; } else s.climb = null; if (this.load || this.turnT > 0) { const L = this.load; if (!L) this.turnT -= dt; G.rotation.y = this.bodyYaw = dampAngle(this.bodyYaw ?? this.yaw, L && L.how !== 'on' ? L.yaw : this.yaw, 14, dt); if (L) this.turnT = .4; } else if (!K) G.rotation.y = this.mode === 'dive' ? (this.bodyYaw = dampAngle(this.bodyYaw ?? this.yaw, this.yaw, 12, dt)) : (this.bodyYaw = this.yaw);
    if (this.rest) { const r = this.rest, k = smooth(.12, .42, r.t += dt); G.position.set(lerp(r.x, G.position.x, k), lerp(r.y, G.position.y, k), lerp(r.z, G.position.z, k)); G.rotation.y = r.yaw + wrap(G.rotation.y - r.yaw) * k; if (k >= 1 || this.borne) this.rest = null; }   // just put down: from where that was seen to where they lie
    this.carries(); s.speed = Math.min(v, (this.realV ?? v) + .3) / BODY; s.dir = v > .3 ? wrap(Math.atan2(this.vx, this.vz) - this.yaw) : 0; s.crouch = this.crouched; s.grounded = this.grounded || this.airT < .09; s.vy = this.vy; s.swim = this.mode === 'swim'; s.down = this.downed; s.glide = this.mode === 'glide'; s.skydive = this.mode === 'dive'; s.pitch = this.mode === 'ground' ? this.pitch : 0; s.sprint = this.sprinting; s.ads = this.ads && gun; s.aim = gun && !this.reloadT && (this.ads || this.ctl.fire || this.clock - this.lastShot < .7 || this.aimPose); s.dead = !this.alive; s.use = this.use ? this.use.pose : null;
    const yr = dt ? wrap(this.yaw - (this.pyaw ?? this.yaw)) / dt : 0; this.pyaw = this.yaw; s.lean = damp(s.lean, this.mode === 'glide' || this.mode === 'dive' ? clamp(-yr * .4 + Math.sin(s.dir) * .5, -1, 1) : moving ? clamp(yr * .12 * v / 6, -1, 1) : 0, 7, dt); this.footsteps(moving, v);
  }
  /** what carrying looks like, for whoever does it. it only follows the state, so it is the same offline and online */
  carries() {
    const how = this.load?.how || null, c = this.char; c.s.carries = how === 'on'; if (how === this.bears) return; const was = this.bears; this.bears = how; if (this.g.headless || !was && !how) return;
    if (how === 'up') { c.equip(null); c.play('carry_up', { speed: c.meta('t:carry_up').dur / CARRY.lift, fade: .12, hold: true }); } else if (how === 'down') c.play('carry_down', { speed: c.meta('t:carry_down').dur / CARRY.drop, fade: .1, out: .2, hold: true }); else for (const h of ['lo', 'up']) if (/^carry/.test(c.one[h]?.name)) c.stop(h);   // not the gun that is being taken out again
  }
  /** on the shoulders of somebody: the body is put where that one is seen. called once everybody has moved */
  seat() {
    const a = this.borne, L = a?.load, c = this.char, how = L?.how || null, G = c.group; if (!how) { if (this.rode) { this.rode = null; c.ride(null); } return; }
    if (this.rode !== how) { if (!this.rode) L.from = [G.position.x, G.position.y, G.position.z, G.rotation.y]; this.rode = how; c.ride(how, CARRY[how === 'up' ? 'lift' : 'drop']); }
    const A = a.char.group, y = A.rotation.y; G.position.copy(A.position); G.rotation.y = y; if (how === 'up') { const k = smooth(0, CARRY.near, L.t), f = L.from, s = CARRY.lies * A.scale.x, q = L.yaw; G.position.set(lerp(f[0], A.position.x + Math.sin(q) * s, k), lerp(f[1], A.position.y, k), lerp(f[2], A.position.z + Math.cos(q) * s, k)); G.rotation.y = f[3] + wrap(q + Math.PI - f[3]) * k; }
    // two steps of the one below are once through the movement above
    const p = a.char.phase, M = a.char.pack.clips, j = M['t:jog_n'], r = c.pack.clips['t:carried']; if (p < (this.beat ?? p) - .5) this.odd = !this.odd; this.beat = p; if (j && r) c.s.sway = ((p + (this.odd ? 1 : 0) + j.steps[0] + (r.late || 0)) / 2 % 1 + 1) % 1;
  }
  footsteps(moving, v) { const p = this.char.phase, a = this.stepPh; this.stepPh = p; if (!moving || this.char.lod > 1 || this.g.headless) return; if ((a < .5) !== (p < .5)) { const s = this.foot(this.downed ? .3 : 1); if (this.sprinting || v > 5) this.g.fx.step(this.x, this.y, this.z, s, this.sprinting ? 1 : .6); } }
  animate(dt) { this.char.update(dt); }
  die() { this.g.team?.letGo(this); if (this.borne) this.g.team.letGo(this.borne); this.alive = false; this.downed = false; this.task = null; this.deadT = 0; this.cancel(); this.building = false; this.editing = null; this.mode = 'ground'; this.char.setGlider(null); this.char.equip(null); this.char.s.dead = true; this.char.s.emote = null; this.char.play('death', { hold: true, fade: .1, speed: 1.25 }); }
  dispose() { this.char.dispose(); }
}
