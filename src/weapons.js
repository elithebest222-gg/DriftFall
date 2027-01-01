// Shooting, melee, throwables, projectiles, explosions, reloading and healing for every actor.
import * as THREE from '../vendor/three/three.module.js';
import { BODY, WEAPONS, CONSUMABLES, MATERIALS, RARITY } from './config.js';
import { weaponStats } from './inventory.js';
import { makeItem, gearMat } from './animation.js';
import { geo } from './assets.js';
import { audio } from './audio.js';
import { clamp, damp, lerp, rng } from './util.js';

const FLYER = { rocket: 'w_launcher_Mag', bolt: 'w_bow_Mag', lob: 'w_nade_Shot', orb: 'w_pull_Shot', mite: 'w_swarm_Shot' };   // projectiles that can be seen flying, made of the part of the gun they leave
const SOFT = new Set(['grass', 'soft', 'dirt', 'sand', 'snow', 'water']);   // surfaces that only give a dull sound when hit
const V = THREE.Vector3, RAD = Math.PI / 180, _o = new V(), _d = new V(), _m = new V(), _h = new V(), _r = new V(), _u = new V();
/** ray against an upright body: returns {t, head} or null */
export function rayActor(a, ox, oy, oz, dx, dy, dz, max) {
  const Z = BODY / .9, H = (a.downed ? .85 : a.sliding ? .92 : a.crouched ? 1.2 : a.mode === 'swim' ? 1.6 : 1.68) * Z, r = .33 * Z, hr = .2 * Z, px = ox - a.x, pz = oz - a.z, hy = a.y + H - .19 * Z; let best = null;
  { const py = oy - hy, B = px * dx + py * dy + pz * dz, C = px * px + py * py + pz * pz - hr * hr, D = B * B - C; if (D > 0) { const t = -B - Math.sqrt(D); if (t > 0 && t < max) best = { t, head: true }; } }
  const A = dx * dx + dz * dz, B = px * dx + pz * dz, C = px * px + pz * pz - r * r, D = B * B - A * C; if (A > 1e-8 && D > 0) { const t = Math.max(0, (-B - Math.sqrt(D)) / A), y = oy + dy * t; if (t < max && y > a.y && y < a.y + H - .36 * Z && (!best || t < best.t - .25)) best = { t, head: false }; }
  return best;
}

const LIFT = 3, ZERO = new V(), keyOf = w => Object.keys(WEAPONS).find(k => WEAPONS[k] === w);
/** how far a gun is heard, how hard it kicks the arms and how big its flash is */
export const carry = w => w.quiet ? 75 : w.scope ? 320 : 210, kickOf = w => w.pellets ? 1.7 : w.scope || w.pierce ? 1.8 : w.seek ? .7 : w.hold === 'launcher' || w.projectile === 'gust' || w.projectile === 'orb' ? 1.6 : w.kick[0] > 2 ? 1.3 : .8, flashOf = w => w.quiet ? .3 : w.pellets || w.scope || w.pierce ? 1.35 : w.seek ? .8 : w.hold === 'launcher' ? 1.7 : 1;
/** how far a charged shot is loaded: 0 to 1. what that does to its damage and its spread */
export const loaded = (a, w) => w.charge ? clamp((a.charge || 0) / w.charge) : 1; const POWER = [.55, 1.15], OPEN = [1.45, .72], KEEP = .9;   // KEEP: seconds a full charge can be held

export class Combat {
  constructor(game) { this.g = game; this.shots = []; this.noise = []; }
  /** nearest thing along a ray: world collider, terrain or actor */
  trace(ox, oy, oz, dx, dy, dz, max, who, skip) {
    const h = this.g.world.physics.ray(ox, oy, oz, dx, dy, dz, max, skip); let t = h ? h.t : max, act = null, head = false; const back = who?.rewind;   // online shots are checked against what the shooter saw
    for (const a of this.g.actors) { if (a === who || !a.alive || a.mode === 'bus' || !a.char.group.parent) continue; const q = (a.x - ox) * dx + (a.y + 1 - oy) * dy + (a.z - oz) * dz; if (q < -4 || q > t + 4) continue; const r = rayActor(back ? a.past(back) : a, ox, oy, oz, dx, dy, dz, t); if (r && r.t < t) { t = r.t; act = a; head = r.head; } }
    if (!h && !act) return null; return { t, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t, act, head, nx: act ? -dx : h.nx, ny: act ? -dy : h.ny, nz: act ? -dz : h.nz, col: act ? null : h.col, terrain: !act && h.terrain };
  }
  /** where the actor's crosshair line starts and points */
  aim(a, o, d) {
    if (a.aimAt) { // online: the camera position travels with the input. it may only be a shoulder's width away from the body
      const c = Math.cos(a.pitch), p = a.aimAt; let x = p[0] - a.x, z = p[2] - a.z; const q = Math.hypot(x, z); if (q > 1.5) { x *= 1.5 / q; z *= 1.5 / q; } d.set(Math.sin(a.yaw) * c, Math.sin(a.pitch), Math.cos(a.yaw) * c); o.set(a.x + x, a.y + clamp(p[1] - a.y, .1, 2.6), a.z + z); }
    else if (a.local && this.g.rig) { const c = this.g.rig, cam = c.cam; c.dir(d); const back = Math.max(0, (a.x - cam.position.x) * d.x + (a.z - cam.position.z) * d.z + (a.y + 1.26 - cam.position.y) * d.y); o.copy(cam.position).addScaledVector(d, back + .1); }
    else { const c = Math.cos(a.pitch); d.set(Math.sin(a.yaw) * c, Math.sin(a.pitch), Math.cos(a.yaw) * c); o.set(a.x, a.eye(), a.z); }
  }
  spread(a, w) { const v = Math.hypot(a.vx, a.vz); let s = w.hipSpread && !a.ads ? w.hipSpread : w.spread; s += w.moveSpread * clamp(v / 7) + (a.grounded ? 0 : w.moveSpread * 1.3) + a.bloom; if (a.ads) s *= w.pellets ? .82 : .45; else if (a.crouched) s *= .75; if (w.charge) s *= lerp(...OPEN, loaded(a, w)); return s; }

  update(a, dt) {
    const c = a.ctl, g = this.g; a.cool -= dt; a.bloom = damp(a.bloom, 0, 5.5, dt); a.equipT = Math.max(0, a.equipT - dt); const it = a.inv.current(), w = it?.type === 'weapon' ? WEAPONS[it.id] : null, was = a.charge || 0, wind = a.wind || 0; a.charge = 0; a.wind = Math.max(0, wind - dt / 1.1); a.char.whirl = a.wind;   /* a charge is lost and a minigun slows down unless something below goes on with it */
    if (!a.alive || a.downed || a.mode === 'bus' || a.mode === 'dive' || a.mode === 'glide' || (a.task && a.task.kind !== 'box')) { a.ads = false; a.swingHit = null; return; } if (a.swingHit !== null) { a.swingHit -= dt; if (a.swingHit <= 0) { a.swingHit = null; this.swing(a); } }
    if (a.building || a.emote || a.climb) { a.ads = false; return; } a.ads = !!w && c.aim && !a.sliding && !a.reloadT && a.equipT < .1 && a.mode === 'ground';
    if (a.use) { this.useTick(a, dt); return; }
    if (!it) { if (c.fire && a.cool <= 0 && a.mode !== 'swim') { a.cool = .56; a.char.play('chop', { half: 'up', speed: a.char.meta('chop').dur / .54, fade: .07 }); a.swingHit = .23; a.sound('swing' + (1 + Math.random() * 3 | 0), .17); } return; }
    if (it.type === 'item') { if (c.fired && a.cool <= 0) CONSUMABLES[it.id].throwable ? this.throwIt(a, it) : this.startUse(a, it); return; }
    // weapons
    if (a.reloadT > 0) { a.reloadT -= dt; if (w.perShell && c.fired && it.mag > 0) { a.reloadT = 0; a.char.reload = null; } else { const st = a.reloadS; if (!st.in && a.reloadT < st.dur * .42) { st.in = true; a.sound(w.perShell ? 'reload_shell' : 'reload_in', .7); } if (a.reloadT <= 0) this.finishReload(a, it, w); return; } }
    if (a.burst > 0) { a.burstT -= dt; if (a.burstT <= 0) { a.burstT = w.burstGap; a.burst--; if (it.mag > 0) this.fire(a, it, w); else a.burst = 0; } return; }
    if ((c.reload || a.wantReload || (it.mag <= 0 && a.cool < -.12)) && it.mag < w.mag) { a.wantReload = false; this.startReload(a, it, w); if (a.reloadT > 0) return; } c.reload = false;
    if (a.equipT > .12 || a.mode === 'swim') return; if (w.charge) { this.load(a, it, w, dt, was); return; }
    if (w.wind && it.mag > 0 && (c.fire || a.ads)) { if (wind < .05) a.sound('spin_up', .7); a.wind = a.char.whirl = Math.min(1, wind + dt / w.wind); } if (w.wind && it.mag > 0 && a.wind < 1) return;
    if ((w.auto ? c.fire : c.fired) && a.cool <= 0) { if (it.mag <= 0) { if (c.fired) a.sound('dryfire', .6); this.startReload(a, it, w); return; } a.cool = 1 / w.rate; if (w.burst) { a.burst = w.burst - 1; a.burstT = w.burstGap; } this.fire(a, it, w); }
    void g;
  }
  /** a shot that grows while the button is held. it leaves when the button is let go, or when it was held for too long */
  load(a, it, w, dt, was) {
    const c = a.ctl; if (it.mag <= 0) { if (c.fired) { a.sound('dryfire', .6); this.startReload(a, it, w); } return; } if (a.cool > 0) return;
    if (c.fire || c.fired) { if (!was) a.sound('charge', .75); a.charge = was + dt; if (a.charge < w.charge + KEEP) return; } else if (was) a.charge = was; else return; a.cool = 1 / w.rate; this.fire(a, it, w); a.charge = 0;
  }
  startReload(a, it, w) { if (a.reloadT > 0 || it.mag >= w.mag || a.inv.reserve(w.ammo) <= 0) return; const d = weaponStats(it).reload; a.ctl.reload = false; /* the key is used up: a shot in between is not followed by another reload */ a.reloadT = d; a.reloadS = { dur: d, in: false }; a.char.startReload(d, w); a.ads = false; a.sound(w.perShell ? 'cloth' : 'reload_out', .7); }
  finishReload(a, it, w) { a.reloadT = 0; const n = w.perShell ? 1 : w.mag - it.mag; it.mag += a.inv.takeAmmo(w.ammo, n); if (w.perShell && it.mag < w.mag && a.inv.reserve(w.ammo) > 0 && !a.ctl.fire) this.startReload(a, it, w); else a.sound('reload_rack', .7); a.char.boltT = .3; }

  /** spread is seeded, so an online client draws the same pellets the server counts */
  fire(a, it, w) {
    const g = this.g, st = weaponStats(it), k0 = loaded(a, w), rnd = rng((a.id * 7919 + (a.seq || a.stats.shots) * 104729) >>> 0); it.mag--; a.inv.touch(); a.lastShot = a.clock; a.shotAt = g.time; a.stats.shots++; this.aim(a, _o, _d); const s = this.spread(a, w) * RAD; a.bloom = Math.min(3, a.bloom + w.bloom); a.char.kick(kickOf(w)); a.hush = !!w.quiet; if (w.charge) st.dmg *= lerp(...POWER, k0);
    if (!a.char.group.visible || !a.char.gun || !a.char.muzzle(_m)) _m.set(a.x + Math.sin(a.yaw) * .7, a.eye() - .12, a.z + Math.cos(a.yaw) * .7); const mx = _m.x, my = _m.y, mz = _m.z;
    if (a.local) { const k = (a.ads ? .75 : a.crouched ? .8 : 1) * (w.charge ? .5 + k0 * .5 : 1); g.rig?.recoil(w.kick[0] * RAD * k, (Math.random() - .5) * 2 * w.kick[1] * RAD * k); g.rig?.bump(w.shake * .34); }
    if (!g.server) a.sound(w.snd, a.local ? .8 : 1.5, { echo: true, range: carry(w), rate: 1 }); this.noise.push({ x: a.x, y: a.y, z: a.z, team: a.team, who: a, t: g.time, r: w.quiet ? 20 : w.scope ? 130 : 85 }); if (this.noise.length > 24) this.noise.shift();
    const near = !g.server && g.near(a.x, a.z) < 150; if (near) { g.fx.muzzle({ x: mx, y: my, z: mz }, _d.x, _d.y, _d.z, flashOf(w), w.flash); if (w.burn) g.fx.blaze({ x: mx, y: my, z: mz }, _d.x, _d.y, _d.z); if (a.char.eject(_h) && !w.projectile && !w.pierce) { const e = Math.cos(a.yaw), f = Math.sin(a.yaw); g.fx.add({ x: _h.x, y: _h.y, z: _h.z, vx: -e * 2.2, vy: 2.4, vz: f * 2.2, tile: 4, size: .035, ax: [0, .07, 0], life: .55, col: w.pellets ? [1.2, .25, .15] : [1.5, 1.1, .4], g: 12, solid: true }); if (a.local) setTimeout(() => audio.play('casing' + (1 + Math.random() * 3 | 0), { vol: .4 }), 380); } }
    _r.set(-_d.z, 0, _d.x).normalize(); _u.crossVectors(_d, _r).normalize(); const dx = _d.x, dy = _d.y, dz = _d.z, ox = _o.x, oy = _o.y, oz = _o.z;
    if (w.projectile) { if (!g.auth) return; const h = this.trace(ox, oy, oz, dx, dy, dz, 400, a), q = rnd() * 6.28, e = Math.sqrt(rnd()) * s, tx = ox + dx * (h ? h.t : 300), ty = oy + dy * (h ? h.t : 300), tz = oz + dz * (h ? h.t : 300); _h.set(tx - mx, ty - my, tz - mz).normalize().addScaledVector(_r, Math.cos(q) * Math.tan(e)).addScaledVector(_u, Math.sin(q) * Math.tan(e)).normalize(); this.launch(a, it, w, st, mx, my, mz, _h); return; }
    if (w.pierce) { this.lance(a, it, w, st, rnd, s, { x: mx, y: my, z: mz }, near); return; } if (w.bounce) { this.skip(a, it, w, st, rnd, s, { x: mx, y: my, z: mz }, near); return; }
    const total = new Map(), n = w.pellets || 1, ends = g.server ? [] : null; for (let i = 0; i < n; i++) {
      const q = w.pellets ? i / n * 6.283 * 2.4 + rnd() * .4 : rnd() * 6.283, e = (w.pellets ? Math.sqrt((i + .3) / n) : Math.sqrt(rnd())) * Math.tan(s), X = dx + _r.x * Math.cos(q) * e + _u.x * Math.sin(q) * e, Y = dy + _u.y * Math.sin(q) * e, Z = dz + _r.z * Math.cos(q) * e + _u.z * Math.sin(q) * e, L = Math.hypot(X, Y, Z), ux = X / L, uy = Y / L, uz = Z / L; let h = this.trace(ox, oy, oz, ux, uy, uz, w.range, a);
      const ex = h ? h.x : ox + ux * w.range, ey = h ? h.y : oy + uy * w.range, ez = h ? h.z : oz + uz * w.range;
      // the shoulder camera can see past cover the gun cannot: re-check from the body
      if (a.human) { const bx = a.x, by = a.eye(), bz = a.z, qx = ex - bx, qy = ey - by, qz = ez - bz, D = Math.hypot(qx, qy, qz); if (D > .6) { const b = this.trace(bx, by, bz, qx / D, qy / D, qz / D, D - .15, a); if (b && b.t < D - .4) h = b; } }
      if (near && (!w.pellets || i % 2 === 0)) this.trail(w, { x: mx, y: my, z: mz }, h || { x: ex, y: ey, z: ez }, h); if (ends) ends.push(h ? h.x : ex, h ? h.y : ey, h ? h.z : ez, h ? h.act ? 9 : 1 : 0); if (!h) continue;
      const fall = w.falloff ? lerp(1, w.falloff[2], clamp((h.t - w.falloff[0]) / (w.falloff[1] - w.falloff[0]))) : 1; if (h.act) { const d = st.dmg * fall * (h.head ? w.head : 1), T = total.get(h.act) || { d: 0, head: false, h }; T.d += d; T.head ||= h.head; total.set(h.act, T); } else this.hitWorld(a, h, w.struct * (w.pellets ? 1 : RARITY[it.rarity || 0].mul) * (w.burn && h.col?.ref?.mat === 'wood' ? 2.6 : 1), near && (i < 4), -ux, -uy, -uz);
    }
    for (const [v, T] of total) { a.stats.hits++; g.hurt(v, T.d, a, { head: T.head, at: T.h, weapon: w.name }); this.strike(a, v, w); }
    if (ends) g.app.shot(a, it, ends); else if (!a.local) this.whiz(a, dx, dy, dz);
  }
  /** lightning: straight through everything that can break, a little weaker behind each wall, until it meets a person or the ground */
  lance(a, it, w, st, rnd, s, m, near) {
    const g = this.g, ox = _o.x, oy = _o.y, oz = _o.z, q = rnd() * 6.283, e = Math.sqrt(rnd()) * Math.tan(s); _h.copy(_d).addScaledVector(_r, Math.cos(q) * e).addScaledVector(_u, Math.sin(q) * e).normalize(); const X = _h.x, Y = _h.y, Z = _h.z, ends = g.server ? [] : null, seen = new Set(), soft = c => !!c.ref && (c.ref.hp < 1e8 || !!c.ref.target); let pow = 1, end = null, last = null;
    for (let k = 0; k <= w.pierce; k++) {
      let h = this.trace(ox, oy, oz, X, Y, Z, w.range, a, c => seen.has(c.ref)); if (!h) break; if (!k && a.human) { const by = a.eye(), qx = h.x - a.x, qy = h.y - by, qz = h.z - a.z, D = Math.hypot(qx, qy, qz); if (D > .6) { const b = this.trace(a.x, by, a.z, qx / D, qy / D, qz / D, D - .15, a, soft); if (b && b.t < D - .4) { h = b; k = w.pierce; } } }
      last = h; if (h.act) { a.stats.hits++; const v = h.act; if (ends) ends.push(h.x, h.y, h.z, 9); g.hurt(v, st.dmg * pow * (h.head ? w.head : 1), a, { head: h.head, at: h, weapon: w.name }); this.strike(a, v, w); end = h; break; }
      const ref = h.col?.ref, through = !!ref && soft(h.col); if (ends) ends.push(h.x, h.y, h.z, 1); this.hitWorld(a, h, w.struct * RARITY[it.rarity || 0].mul * pow, near); if (!through) { end = h; break; } seen.add(ref); pow *= .85;
    }
    if (!end) { const D = last && seen.size > w.pierce ? last : { x: ox + X * w.range, y: oy + Y * w.range, z: oz + Z * w.range }; end = D; if (ends && D !== last) ends.push(D.x, D.y, D.z, 0); }
    if (near) this.trail(w, m, end, end); if (ends) g.app.shot(a, it, ends); else if (!a.local) this.whiz(a, X, Y, Z);
  }
  /** a shot that comes off walls and the ground like a ball, a little stronger every time, until it meets a person */
  skip(a, it, w, st, rnd, s, m, near) {
    const g = this.g, q = rnd() * 6.283, e = Math.sqrt(rnd()) * Math.tan(s), d = _h.copy(_d).addScaledVector(_r, Math.cos(q) * e).addScaledVector(_u, Math.sin(q) * e).normalize().clone(), ends = g.server ? [] : null; let x = _o.x, y = _o.y, z = _o.z, left = w.range, way = 0, pow = 1, from = m; const X = d.x, Y = d.y, Z = d.z;
    for (let k = 0; k <= w.bounce; k++) {
      let h = this.trace(x, y, z, d.x, d.y, d.z, left, a); if (h && !k && a.human) { const by = a.eye(), qx = h.x - a.x, qy = h.y - by, qz = h.z - a.z, D = Math.hypot(qx, qy, qz); if (D > .6) { const b = this.trace(a.x, by, a.z, qx / D, qy / D, qz / D, D - .15, a); if (b && b.t < D - .4) h = b; } }
      const end = h || { x: x + d.x * left, y: y + d.y * left, z: z + d.z * left }; if (near) this.trail(w, from, end, h); if (ends) ends.push(end.x, end.y, end.z, h ? h.act ? 9 : 1 : 0); if (!h) break; way += h.t; left -= h.t;
      if (h.act) { a.stats.hits++; g.hurt(h.act, st.dmg * pow * lerp(1, w.falloff[2], clamp((way - w.falloff[0]) / (w.falloff[1] - w.falloff[0]))) * (h.head ? w.head : 1), a, { head: h.head, at: h, weapon: w.name }); this.strike(a, h.act, w); break; }
      this.hitWorld(a, h, w.struct * RARITY[it.rarity || 0].mul, near, false); if (left < 2 || h.terrain && g.world.surface(h.x, h.y, h.z) === 'water') break; const n = d.x * h.nx + d.y * h.ny + d.z * h.nz; if (n > -.001) break; d.set(d.x - 2 * n * h.nx, d.y - 2 * n * h.ny, d.z - 2 * n * h.nz).normalize(); x = h.x + h.nx * .03; y = h.y + h.ny * .03; z = h.z + h.nz * .03; from = { x, y, z }; pow *= 1.25; if (near && k < w.bounce) audio.play('ping', { at: h, vol: .5, range: 50, gap: .03 });
    }
    if (ends) g.app.shot(a, it, ends); else if (!a.local) this.whiz(a, X, Y, Z);
  }
  /** the line a shot draws through the air, and what it does where it ends */
  trail(w, m, end, hit) { const fx = this.g.fx, c = w.flash; if (w.trace === 'bolt') fx.lightning(m, end); else fx.tracer(m, end, { w: w.quiet ? .03 : w.pellets ? .035 : .055, col: c }); if (hit && w.burn && Math.random() < .5) fx.flames(end.x, end.y - .1, end.z, .25); if (hit && w.chill) fx.frost(end.x, end.y - .15, end.z, .3); }
  /** what the special weapons leave behind in the person they hit. only the authority decides */
  strike(a, v, w) {
    const g = this.g; if (!g.auth || v.team === a.team || v.safeT > g.time || g.phase === 'over') return; if (w.leech && a.alive && a.sh < 100) { a.sh = Math.min(100, a.sh + w.leech); const was = g.src; g.src = null; g.fx.heal(a, true); g.src = was; }
    if (!v.alive || v.downed) return; if (w.burn && v.mode !== 'swim') { if (!(v.burnT > 0)) v.burnN = .5; v.burnT = w.burn; v.burnBy = a; v.burnW = w.name; } if (w.chill) v.chillT = w.chill;
  }
  whiz(a, dx, dy, dz) { const p = this.g.player; if (!p?.alive || p.team === a.team) return; const X = p.x - a.x, Y = p.y + 1.5 - a.eye(), Z = p.z - a.z, t = X * dx + Y * dy + Z * dz; if (t < 4) return; const d = Math.hypot(X - dx * t, Y - dy * t, Z - dz * t); if (d < 2.4) audio.play('whiz', { vol: .7 * (1 - d / 2.6), gap: .08 }); }
  hitWorld(a, h, dmg, show = true, pick = false) {
    const ref = h.col?.ref, surf = ref ? ref.mat || 'soft' : h.terrain ? this.g.world.surface(h.x, h.y, h.z) : h.col?.mat || 'stone', g = this.g; if (show) { g.fx.impact(h, { x: h.nx, y: h.ny, z: h.nz }, surf); if (surf !== 'water' && surf !== 'soft') g.fx.hole(h, { x: h.nx, y: h.ny, z: h.nz }, ref, .15); const m = MATERIALS[surf]; if (pick) this.knock(surf, h); else audio.play(m ? m.hit[Math.random() * 2 | 0] : SOFT.has(surf) ? 'hit_soft' : 'hit_stone1', { at: h, vol: .5, range: 45, gap: .03 }); }
    if (ref) this.damageRef(a, ref, dmg, h); return surf;
  }
  damageRef(a, ref, n, at) { const g = this.g; if (!g.auth) return; if (ref.target) { if (g.world.hitTarget(ref)) { g.app.targetDown?.(g.world.targets.indexOf(ref)); g.onTarget?.(a, ref, at); } return; } if (ref.isPiece) { if (ref.max < 1e8 && !ref.dead) g.tally(a, 'broke', Math.round(Math.max(0, Math.min(n, ref.hp)))); if (ref.max < 1e8) g.world.structures.damage(ref, n, a, at); } else if (ref.isProp) { if (ref.hp < 1e8) g.world.props.damage(ref, n, a, at); } }
  /** the pickaxe on wood, stone, metal or something soft. never the same take twice in a row */
  knock(surf, at) { const l = MATERIALS[surf]?.pick || (SOFT.has(surf) ? ['pick_soft1', 'pick_soft2'] : MATERIALS.stone.pick); let i = Math.random() * l.length | 0; if (l[i] === this.knocked) i = (i + 1) % l.length; this.knocked = l[i]; audio.play(l[i], { at, vol: .8, range: 45, gap: .03 }); }
  /** pickaxe connects */
  swing(a) {
    const g = this.g; this.aim(a, _o, _d); let h = this.trace(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, 2.9, a, c => c.ref?.isProp && c.ref.n === 'rug'); if (!h || h.terrain) { const ex = a.x, ey = a.y + .7, ez = a.z, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); h = this.trace(ex, ey, ez, fx, -.08, fz, 2.1, a) || h; } if (!h || Math.hypot(h.x - a.x, h.y - a.y - 1.2, h.z - a.z) > 3.1) return;
    if (a.local) g.rig?.bump(.32); if (h.act) { g.hurt(h.act, 20, a, { at: h, weapon: 'Pickaxe' }); if (!g.auth) audio.play('hit_flesh1', { at: h, vol: .6 }); return; }
    const ref = h.col?.ref, crit = ref && g.isWeak?.(a, h), surf = this.hitWorld(a, h, 0, true, true); if (!ref) return; const hp = ref.hp, n = crit ? 100 : 50, m = MATERIALS[ref.mat] ? ref.mat : null, own = ref.isPiece && !ref.world && ref.owner && ref.owner.team === a.team; if (hp > 1e8) return; if (crit) audio.play('pick_weak', { vol: .45 });
    if (m && !own) { const got = Math.round((ref.isProp ? 7 : 5) + Math.random() * 3) * (crit ? 1.6 : 1) | 0; g.harvest(a, m, got, h); } this.damageRef(a, ref, n, h); void surf;
  }
  startUse(a, it) { const c = CONSUMABLES[it.id]; if ((c.heal && a.hp >= (c.cap || 100)) || (c.shield && a.sh >= (c.cap || 100))) { if (a.local) this.g.ui?.toast(c.shield ? 'Shield is already full enough' : 'Health is already full enough'); return; } a.use = { t: 0, dur: c.time, it, c, pose: c.shield ? 'drink' : 'wrap' }; a.sound(c.snd, .8); a.cool = .2; }
  useTick(a, dt) {
    const u = a.use, c = u.c; u.t += dt; u.fx = (u.fx || 0) - dt; if (u.fx < 0) { u.fx = .12; this.g.fx.heal(a, !!c.shield); } u.snd = (u.snd || 0) + dt; if (u.snd > 1.5 && c.time - u.t > .8) { u.snd = 0; a.sound(c.snd, .7); } if (a.inv.current() !== u.it || a.ctl.jumpCancel) { a.use = null; return; } if (u.t < u.dur) return; if (!this.g.auth) { a.use = null; a.sound('heal', .8); a.cool = .25; return; }
    if (c.heal) a.hp = Math.min(c.cap || 100, a.hp + c.heal); if (c.shield) a.sh = Math.min(c.cap || 100, a.sh + c.shield); a.inv.use(a.inv.sel); a.use = null; a.sound('heal', .8); a.cool = .25; if (!a.inv.current()) a.refit(); this.g.onHealed?.(a);
  }
  throwIt(a, it) { const c = CONSUMABLES[it.id]; a.cool = .9; a.char.play('throw', { half: 'up', speed: 1.7, fade: .06 }); a.sound('swing1', .6); if (!this.g.auth) return; this.queue(.22, () => { if (!a.alive || a.downed) return; this.aim(a, _o, _d); const m = makeItem(c.model, 0), v = c.push ? 22 : 19; m.root.position.set(a.x + Math.sin(a.yaw) * .4 - Math.cos(a.yaw) * .3, a.y + 1.65, a.z + Math.cos(a.yaw) * .4 + Math.sin(a.yaw) * .3); this.g.scene.add(m.root); this.shots.push({ kind: 'grenade', a, m: m.root, p: m.root.position, v: new V(_d.x * v + a.vx * .4, _d.y * v + 3.6, _d.z * v + a.vz * .4), t: 0, life: 2.6, c, what: it.id }); this.g.app.projectile?.(this.shots[this.shots.length - 1]); a.inv.use(a.inv.sel); if (!a.inv.current()) a.refit(); }); }
  queue(t, f) { this.shots.push({ kind: 'timer', t: 0, life: t, f }); }
  rocket(x, y, z, d, part = 'w_launcher_Mag') { const m = new THREE.Group(), b = new THREE.Mesh(geo[part], gearMat()); b.castShadow = true; geo[part].boundingBox.getCenter(b.position).negate(); m.add(b); m.position.set(x, y, z); m.lookAt(x + d.x, y + d.y, z + d.z); this.g.scene.add(m); return m; }
  /** online: something another machine launched. it flies and bounces here, but only the server lets it hurt */
  show(kind, a, id, x, y, z, vx, vy, vz, life, to) { if (kind === 'pull') { this.shots.push({ kind, a, w: WEAPONS[id], p: new V(x, y, z), t: 0, life }); return; } const v = new V(vx, vy, vz); let m = null; const c = CONSUMABLES[id] || CONSUMABLES.grenade; if (kind === 'grenade') { m = makeItem(c.model, 0).root; m.position.set(x, y, z); this.g.scene.add(m); } else if (kind in FLYER) m = this.rocket(x, y, z, v, FLYER[kind]); this.shots.push({ kind, a, w: WEAPONS[id], c, dmg: 0, m, p: m ? m.position : new V(x, y, z), v, t: 0, life, from: [x, y, z], to: this.g.byId.get(to) || null }); }
  launch(a, it, w, st, x, y, z, d) {
    const m = w.projectile in FLYER ? this.rocket(x, y, z, d, FLYER[w.projectile]) : null;
    this.shots.push({ kind: w.projectile, a, w, dmg: st.dmg, m, p: m ? m.position : new V(x, y, z), v: d.clone().multiplyScalar(w.speed), t: 0, life: w.fuse || (w.seek ? 3.6 : 6), from: [x, y, z], to: w.seek ? this.prey(a, d) : null }); this.g.app.projectile?.(this.shots[this.shots.length - 1]);
  }
  /** who a small rocket goes after: the one closest to the middle of the view who can be seen */
  prey(a, d) {
    let best = null, bs = .955; for (const b of this.g.actors) { if (b === a || !b.alive || b.downed || b.team === a.team || b.mode === 'bus' || b.safeT > this.g.time) continue; const x = b.x - a.x, y = b.y + 1 - a.eye(), z = b.z - a.z, D = Math.hypot(x, y, z); if (D < 2 || D > 95) continue; const k = (x * d.x + y * d.y + z * d.z) / D; if (k > bs && this.g.world.physics.clear(a.x, a.eye(), a.z, b.x, b.y + 1.1, b.z)) { bs = k; best = b; } } return best;
  }
  tick(dt) {
    const g = this.g; for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt; if (s.kind === 'timer') { if (s.t >= s.life) { this.shots.splice(i, 1); s.f(); } continue; } let done = s.t > s.life; if (s.kind === 'stuck') { if (done || s.ref?.dead || s.ref?.mask !== s.mask) { s.m.removeFromParent(); this.shots.splice(i, 1); } continue; }
      if (s.kind === 'pull') { this.drag(s, dt); if (done) this.shots.splice(i, 1); continue; }
      if (s.kind === 'grenade' || s.kind === 'lob') {
        s.v.y -= (s.w?.gravity || 20) * dt; if (s.kind === 'lob') { const L = s.v.length() * dt, u = _d.copy(s.v).normalize(), h = L > 1e-4 && this.trace(s.p.x, s.p.y, s.p.z, u.x, u.y, u.z, L + .15, s.t < .25 ? s.a : null); if (h?.act && h.act.team !== s.a?.team) { done = true; s.p.set(h.x, h.y, h.z); } } const L = s.v.length() * dt; if (L > 1e-4 && !(done && s.kind === 'lob')) { const u = _d.copy(s.v).normalize(), h = g.world.physics.ray(s.p.x, s.p.y, s.p.z, u.x, u.y, u.z, L + .1); if (h) { if (s.kind === 'grenade' && s.c.push) done = true; _h.set(h.nx, h.ny, h.nz); s.p.set(h.x, h.y, h.z).addScaledVector(_h, .11); s.v.addScaledVector(_h, -1.5 * s.v.dot(_h)).multiplyScalar(.52); if (s.v.lengthSq() > 4 && !g.server) audio.play('hit_metal1', { at: s.p, vol: .4 }); } else s.p.addScaledVector(s.v, dt); } s.m.rotation.x += dt * 9; s.m.rotation.z += dt * 5; if (!g.server && (s.fx = (s.fx || 0) - dt) < 0) { s.fx = .05; g.fx.add({ x: s.p.x, y: s.p.y, z: s.p.z, tile: 0, size: s.c?.push ? .2 : .12, life: s.c?.push ? .34 : .22, col: s.c?.push ? [.5, 1.1, 3] : s.kind === 'lob' ? [.6, 2, .4] : [2, .5, .2], add: 1 }); }
        if (done && g.auth) if (s.kind === 'lob') this.explode(s.p, s.w.splash, s.dmg, s.w.struct, s.a, s.w.name); else if (s.c.push) this.shock(s.p, s.c, s.a); else this.explode(s.p, s.c.splash, s.c.dmg, s.c.struct, s.a, 'Grenade');
      } else {
        if (s.to) this.steer(s, dt); s.v.y -= (s.w.gravity || 0) * dt; const L = s.v.length() * dt, u = _d.copy(s.v).normalize(), h = this.trace(s.p.x, s.p.y, s.p.z, u.x, u.y, u.z, L, s.a);
        if (s.kind === 'bullet') { if (!g.server && g.near(s.p.x, s.p.z) < 260) g.fx.tracer({ x: s.p.x, y: s.p.y, z: s.p.z }, h || { x: s.p.x + u.x * L, y: s.p.y + u.y * L, z: s.p.z + u.z * L }, { w: .09, col: [2.6, 2.4, 2] }); } else if (s.kind === 'bolt') s.m.lookAt(s.p.x + u.x, s.p.y + u.y, s.p.z + u.z); else if (s.kind === 'mite') { s.m.lookAt(s.p.x + u.x, s.p.y + u.y, s.p.z + u.z); if (!g.server && (s.fx = (s.fx || 0) - dt) < 0) { s.fx = .03; g.fx.add({ x: s.p.x, y: s.p.y, z: s.p.z, tile: 0, size: .16, life: .3, col: [2.6, 1.7, .5], add: 1 }); } } else if (!g.server && (s.fx = (s.fx || 0) - dt) < 0) { s.fx = .016; if (s.kind === 'gust') g.fx.gale(s.p.x, s.p.y, s.p.z, u); else if (s.kind === 'orb') { s.fx = .03; s.m.rotateZ(.4); g.fx.add({ x: s.p.x, y: s.p.y, z: s.p.z, tile: 0, size: .3, grow: -.5, life: .4, col: [1.1, .4, 2.4], add: 1 }); } else g.fx.smokeTrail(s.p.x - u.x * .4, s.p.y - u.y * .4, s.p.z - u.z * .4); }
        if (h && !g.auth) { done = true; if (s.w.projectile && !s.w.splash && !h.act) { this.hitWorld(s.a, h, 0, true); this.stick(s, h, u); } } else if (h) { done = true; s.p.set(h.x, h.y, h.z); if (s.kind === 'rocket' || s.kind === 'mite') this.explode(s.p.addScaledVector(u, -.15), s.w.splash, s.dmg, s.w.struct, s.a, s.w.name); else if (s.kind === 'gust') this.gust(s.p.addScaledVector(u, -.2), s.w, s.dmg, s.a); else if (s.kind === 'orb') this.sink(s.p.addScaledVector(u, -.6), s.w, s.dmg, s.a); else if (h.act) { s.a.stats.hits++; g.hurt(h.act, s.dmg * (h.head ? s.w.head : 1), s.a, { head: h.head, at: h, weapon: s.w.name }); this.strike(s.a, h.act, s.w); } else { this.hitWorld(s.a, h, s.w.struct, !g.server); this.stick(s, h, u); } } else s.p.addScaledVector(s.v, dt);
      }
      if (done) { s.m?.removeFromParent(); this.shots.splice(i, 1); }
    }
  }
  /** a crossbow bolt stays where it hit, for a while or until the thing it is stuck in changes */
  stick(s, h, u) { if (s.kind !== 'bolt' || this.g.server || h.terrain && this.g.world.surface(h.x, h.y, h.z) === 'water') return; const m = s.m, ref = h.col?.ref; s.m = null; m.position.set(h.x - u.x * .17, h.y - u.y * .17, h.z - u.z * .17); this.shots.push({ kind: 'stuck', m, ref, mask: ref?.mask, t: 0, life: 7, p: m.position }); }
  /** a small rocket turns towards the one it was sent after, but not on the spot: running round a corner still helps */
  steer(s, dt) {
    const b = s.to; if (!b.alive || b.downed || b.mode === 'bus') { s.to = null; return; } const v = s.v.length(), x = b.x - s.p.x, y = b.y + 1 - s.p.y, z = b.z - s.p.z, D = Math.hypot(x, y, z); if (!this.g.auth && D < .9) { s.t = s.life + 1; return; } if (s.t < .12) return;
    const dot = (s.v.x * x + s.v.y * y + s.v.z * z) / (v * D || 1), ang = Math.acos(clamp(dot, -1, 1)); if (ang > 1.9) { s.to = null; return; } const k = ang < 1e-3 ? 1 : Math.min(1, s.w.seek * dt / ang); s.v.multiplyScalar((1 - k) / v).addScaledVector(_m.set(x, y, z), k / (D || 1)).normalize().multiplyScalar(v);
  }
  /** the ball of the gravity cannon opens: for a moment everything around it falls towards one spot */
  sink(p, w, dmg, by) { const g = this.g, was = g.src, id = keyOf(w), s = { kind: 'pull', a: by, w, id, dmg, p: p.clone(), v: ZERO, t: 0, life: w.hum, hurtT: .3 }; g.src = null; audio.play('sink', { at: p, vol: 1.3, range: 140, echo: true }); this.noise.push({ x: p.x, y: p.y, z: p.z, team: by?.team, who: by, t: g.time, r: 60 }); this.shots.push(s); g.app.projectile?.(s); g.src = was; }
  /** one step of that. online everybody works it out for the own body and the server for all of them */
  drag(s, dt) {
    const g = this.g, r = s.w.splash, p = s.p; if (!g.server && (s.fx = (s.fx || 0) - dt) < 0) { s.fx = .05; g.fx.sink(p, r, s.t / s.life); } const hurts = g.auth && (s.hurtT -= dt) <= 0; if (hurts) s.hurtT = .3;
    for (const a of g.auth ? g.actors : [g.player]) {
      if (!a?.alive || a.downed || a.dummy || a.mode !== 'ground' || a === s.a || s.a && a.team === s.a.team || a.safeT > g.time) continue; const x = p.x - a.x, y = p.y + .1 - (a.y + .9), z = p.z - a.z, d = Math.hypot(x, y, z); if (d > r || !g.world.physics.clear(p.x, p.y + .25, p.z, a.x, a.y + 1, a.z, c => c.ref?.isProp)) continue;
      const v = Math.min(8.5, d * 5), k = 1 - Math.exp(-7 * dt); if (a.climb) a.climb = null; a.vx += (x / (d || 1) * v - a.vx) * k; a.vz += (z / (d || 1) * v - a.vz) * k; a.vy += (clamp(y * 3, -6, 5) + LIFT - a.vy) * k; a.grounded = a.sliding = false; a.soft = true; if (hurts) { const was = g.src; g.src = null; g.hurt(a, s.dmg, s.a, { at: { x: a.x, y: a.y + 1, z: a.z }, weapon: s.w.name }); g.src = was; }
    }
  }
  /** a ball of air bursts: everybody close is thrown, the shooter as well. aimed at the own feet it is a jump */
  gust(p, w, dmg, by) {
    const g = this.g, r = w.splash, was = g.src; g.src = null; g.fx.gust(p, r); audio.play('gust', { at: p, vol: 1.3, range: 130, echo: true }); this.noise.push({ x: p.x, y: p.y, z: p.z, team: by?.team, who: by, t: g.time, r: 60 });
    for (const a of g.actors) { const own = a === by; if (!a.alive || a.downed || a.mode === 'bus' || (!own && by && a.team === by.team)) continue; const dx = a.x - p.x, dy = a.y + .9 - p.y, dz = a.z - p.z, d = Math.hypot(dx, dy, dz); if (d > r + .4 || !g.world.physics.clear(p.x, p.y + .25, p.z, a.x, a.y + 1, a.z, c => c.ref?.isProp)) continue; const k = clamp(1.25 - d / (r + .6)); if (!own) { if (a.safeT > g.time) continue; g.hurt(a, dmg * k, by, { at: { x: a.x, y: a.y + 1, z: a.z }, weapon: w.name }); if (!a.alive || a.downed) continue; } a.vx += dx / (d + .3) * 15 * k; a.vz += dz / (d + .3) * 15 * k; a.vy = Math.max(a.vy, (own ? 15 : 10.5) * k); a.grounded = a.sliding = false; if (own) a.soft = true; }
    g.src = was;
  }
  /** a shockwave: nobody is hurt, everybody close flies a long way, friends and the thrower too. whoever was thrown lands softly */
  shock(p, c, by) {
    const g = this.g, r = c.splash, was = g.src; g.src = null; g.fx.shock(p, r); audio.play('shock', { at: p, vol: 1.4, range: 200, echo: true }); this.noise.push({ x: p.x, y: p.y, z: p.z, team: by?.team, who: by, t: g.time, r: 70 });
    for (const a of g.actors) {
      if (!a.alive || a.downed || a.dummy || a.mode === 'bus' || (a !== by && a.safeT > g.time)) continue; const dx = a.x - p.x, dy = a.y + .9 - p.y, dz = a.z - p.z, d = Math.hypot(dx, dy, dz); if (d > r || !g.world.physics.clear(p.x, p.y + .25, p.z, a.x, a.y + 1, a.z, q => q.ref?.isProp)) continue;
      const f = Math.hypot(dx, dz), k = f > .35 ? 1 : f / .35, s = 1.08 - d / r * .3; if (a.mode === 'swim') { a.mode = 'ground'; a.y += .3; } a.throwUp(dx / (f || 1) * c.push * k * s, c.lift * s * (k < 1 ? 1.25 : 1), dz / (f || 1) * c.push * k * s);
    }
    g.src = was;
  }
  explode(p, r, dmg, struct, by, weapon) {
    const g = this.g, w = g.world, was = g.src; g.src = null; g.fx.explosion(p, r / 4.2); audio.play('explode' + (1 + Math.random() * 2 | 0), { at: p, vol: 1.4, range: 260, echo: true }); g.all.quake?.(p.x, p.z, 1.5); this.noise.push({ x: p.x, y: p.y, z: p.z, team: by?.team, who: by, t: g.time, r: 90 });
    for (const a of g.actors) { if (!a.alive || a.mode === 'bus' || (a !== by && by && a.team === by.team)) continue; const dx = a.x - p.x, dy = a.y + .9 - p.y, dz = a.z - p.z, d = Math.hypot(dx, dy, dz); if (d > r + .4) continue; if (a.downed && a.safeT > g.time) continue; if (!w.physics.clear(p.x, p.y + .25, p.z, a.x, a.y + 1, a.z, c => c.ref?.isProp)) continue; const k = clamp(1.15 - d / (r + .4)); g.hurt(a, dmg * k * (a === by ? .5 : 1), by, { at: { x: a.x, y: a.y + 1, z: a.z }, weapon }); a.vx += dx / (d + .3) * 7 * k; a.vz += dz / (d + .3) * 7 * k; if (a.alive) { a.vy = Math.max(a.vy, 5 * k); a.grounded = false; } }
    const hit = new Set(); w.physics.query(p.x - r, p.z - r, p.x + r, p.z + r, c => { if (!c.ref || c.y0 > p.y + r || c.y1 < p.y - r) return; const cx = clamp(p.x, c.x0, c.x1), cy = clamp(p.y, c.y0, c.y1), cz = clamp(p.z, c.z0, c.z1); if (Math.hypot(cx - p.x, cy - p.y, cz - p.z) < r * .8) hit.add(c.ref); }); for (const q of hit) this.damageRef(by, q, struct, p); g.src = was;
  }
  dispose() { for (const s of this.shots) s.m?.removeFromParent(); this.shots = []; }
}
