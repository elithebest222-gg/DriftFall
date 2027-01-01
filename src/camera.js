// Third-person shoulder camera: collision, aim zoom, recoil, shake and the cinematic modes.
import { BODY } from './config.js';
import * as THREE from '../vendor/three/three.module.js';
import { clamp, damp, lerp, wrap } from './util.js';
import { save } from './save.js';

const v = new THREE.Vector3(), WIDE = 74, BACK = 2.62, SIDE = .42, EYE = 1.36; /* close behind the shoulder: a standing player fills a bit more than half of the height, the crosshair is next to the neck */
/** the setting is the width of the view on a 16:9 screen, the camera wants the height of it */
export const tall = wide => 2 * Math.atan(Math.tan(wide * Math.PI / 360) * 9 / 16) * 180 / Math.PI;
export class CameraRig {
  constructor(cam) { this.cam = cam; this.yaw = 0; this.pitch = 0; this.dist = BACK; this.side = SIDE; this.fov = this.base; this.py = 0; this.shake = 0; this.rx = 0; this.ry = 0; this.vx = 0; this.vy = 0; this.snap = true; this.d = BACK; this.ads = 0; this.t = 0; this.crouch = this.low = 0; this.dip = this.dipV = 0; }
  get base() { return tall(save.settings.viewWide); }
  look(dx, dy, zoomed) { const s = .0019 * save.settings.sens * (zoomed ? save.settings.adsSens * clamp(this.cam.fov / (this.base * .81), .3, 1) : 1); this.yaw = wrap(this.yaw - dx * s); this.pitch = clamp(this.pitch - dy * s * (save.settings.invert ? -1 : 1), -1.45, 1.42); }
  /** by an angle, whatever the mouse speed is */
  turn(yaw, up) { this.yaw = wrap(this.yaw + yaw); this.pitch = clamp(this.pitch + up, -1.45, 1.42); }
  recoil(up, side) { this.vy += up; this.vx += side; }
  /** the knees give way a little on landing: the eye sinks and comes back. k: how hard, 0 to 1 */
  land(k) { if (save.settings.shake) this.dipV -= .7 + 2.1 * k; }
  bump(k) { if (save.settings.shake) this.shake = Math.min(1.6, this.shake + k); }
  dir(out) { const c = Math.cos(this.pitch); return out.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c); }
  /** follow an actor. o: {ads 0/1, zoom, scope, sight, building, glide, sprint, tac, slide, physics} */
  follow(a, dt, o) {
    this.t += dt; const cam = this.cam, S = save.settings; this.ads = damp(this.ads, o.ads ? 1 : 0, 15, dt); this.low = damp(this.low, a.downed ? 1.9 : a.crouched || a.sliding ? 1 : 0, a.downed ? 9 : 16, dt); this.crouch = damp(this.crouch, this.low, a.downed ? 9 : 16, dt); /* starts and ends softly */
    // recoil spring: part of the kick stays in the aim, the rest settles back
    const ky = this.vy * Math.min(1, dt * 22), kx = this.vx * Math.min(1, dt * 22); this.vy -= ky; this.vx -= kx; this.pitch = clamp(this.pitch + ky, -1.45, 1.42); this.yaw = wrap(this.yaw + kx);
    const want = o.glide ? 6.2 + (o.fall || 0) * 1.4 : BACK * (S.camDist ?? 1), tight = o.sight ? .6 : 2.2; this.dist = damp(this.dist, want, 6, dt); const dist = lerp(this.dist, tight, this.ads), side = lerp(o.glide ? 0 : SIDE, o.sight ? .2 : .52, this.ads), h = lerp(EYE, .96, this.crouch) * (BODY / .9) + (o.glide ? .5 : 0);
    const at = a.y + (a.lift || 0); this.py = this.snap || Math.abs(this.py - at) > 3 ? at : damp(this.py, at, a.grounded ? 16 : 40, dt); const cp = Math.cos(this.pitch), dx = Math.sin(this.yaw) * cp, dy = Math.sin(this.pitch), dz = Math.cos(this.yaw) * cp, rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
    if (this.snap) this.dip = this.dipV = 0; else if (this.dip || this.dipV) for (let left = Math.min(dt, .1); left > 0; left -= 1 / 120) { const s = Math.min(left, 1 / 120); this.dipV -= (this.dip * 196 + this.dipV * 24) * s; this.dip += this.dipV * s; if (Math.abs(this.dip) < 1e-4 && Math.abs(this.dipV) < 1e-3) this.dip = this.dipV = 0; }
    const hx = a.x + (a.slipX || 0), hy = this.py + h + this.dip, hz = a.z + (a.slipZ || 0), ph = o.physics, skip = c => (c.ref?.isProp && !c.ref.big && c.x1 - c.x0 < .5) || (a.lift < -.02 && c.ref?.isPiece && c.ref.t < .6); /* on the way up onto a new ramp the ramp is not in the way */ let sd = side; if (ph) { const r = ph.ray(hx, hy, hz, rx, 0, rz, side + .25, skip); if (r) sd = Math.max(0, r.t - .25); }
    const ox = hx + rx * sd, oy = hy + .1, oz = hz + rz * sd; let d = dist; if (ph) { for (const [e, f] of [[0, 0], [.16, .1], [-.16, .1], [0, -.14]]) { const r = ph.ray(ox + rx * e, oy + f, oz + rz * e, -dx, -dy, -dz, dist + .25, skip); if (r) d = Math.min(d, Math.max(.35, r.t - .22)); } }
    this.d = d < this.d || this.snap ? damp(this.d, d, 40, dt) : damp(this.d, d, 7, dt); if (this.snap) this.d = d; if (this.d > d + .5) this.d = d + .5; cam.position.set(ox - dx * this.d, oy - dy * this.d, oz - dz * this.d); this.near = this.d < .9;
    if ((o.scope && this.ads > .55) || (o.sight && this.ads > .8)) cam.position.set(hx + dx * .35, hy, hz + dz * .35);
    if (ph) { const g = ph.height(cam.position.x, cam.position.z); if (a.y > g - 1 && cam.position.y < g + .25) cam.position.y = g + .25; }
    const V = this.base, base = o.glide ? WIDE + 6 + (o.fall || 0) * 14 : V + (o.slide ? 3 : o.tac ? 4 : 0) /* running does not change the view */, f = lerp(base, o.scope ? o.zoom : V * Math.min(1, (o.zoom ?? 55) / WIDE), this.ads); /* the zoom of a gun is meant for a view 74 degrees tall, a scope always shows the same */ this.fov = damp(this.fov, f, this.ads > .01 || o.ads || o.glide ? 14 : 7, dt); /* aiming is quick, the wider view of a slide comes and goes softly */ this.apply(dt, dx, dy, dz); this.snap = false;
  }
  apply(dt, dx, dy, dz) {
    const cam = this.cam; this.shake = Math.max(0, this.shake - dt * (1.6 + this.shake * 2.2)); const k = this.shake * this.shake * .02, t = this.t * 38; v.copy(cam.position).add({ x: dx, y: dy, z: dz }); cam.up.set(0, 1, 0); cam.lookAt(v); if (k > 1e-5) { cam.rotateX(Math.sin(t) * k); cam.rotateY(Math.sin(t * 1.31 + 1) * k); cam.rotateZ(Math.sin(t * .83 + 2) * k * .8); }
    if (Math.abs(cam.fov - this.fov) > .02) { cam.fov = this.fov; cam.updateProjectionMatrix(); } cam.yaw = this.yaw; cam.updateMatrixWorld();
  }
  /** orbit around a moving point (bus, eliminated view) */
  orbit(x, y, z, dist, h, dt, ph) { this.t += dt; const cp = Math.cos(this.pitch), dx = Math.sin(this.yaw) * cp, dy = Math.sin(this.pitch), dz = Math.cos(this.yaw) * cp; let d = dist; if (ph) { const r = ph.ray(x, y + h, z, -dx, -dy, -dz, dist, c => c.ref?.isProp && !c.ref.big); if (r) d = Math.max(.6, r.t - .3); } this.cam.position.set(x - dx * d, y + h - dy * d, z - dz * d); this.fov = damp(this.fov, WIDE, 5, dt); this.snap = true; this.apply(dt, dx, dy, dz); }
  /** fixed shot: from -> looks at */
  shot(p, q, fov, dt) { this.t += dt; this.cam.position.set(...p); v.set(...q).sub(this.cam.position).normalize(); this.yaw = Math.atan2(v.x, v.z); this.pitch = Math.asin(clamp(v.y, -1, 1)); this.fov = fov; this.snap = true; this.apply(dt, v.x, v.y, v.z); }
}
