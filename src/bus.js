// The Skyliner: flies a straight line over the island and lets everyone jump.
import * as THREE from '../vendor/three/three.module.js';
import { makeItem } from './animation.js';
import { wayFor } from './ownmap.js';

/** the way over each map: half its length, how far off the middle it may lie, height and speed */
const WAY = { island: [590, 110, 128, 40], reload: [225, 45, 92, 34], homestead: [390, 75, 112, 37] };
export class Bus {
  constructor(game, R) {
    this.g = game; const [L, side, high, fast] = game.world.own ? wayFor(game.world.own) : WAY[game.mode.map] || WAY.island, a = R() * 6.283, off = R.range(-side, side), dx = Math.sin(a), dz = Math.cos(a); this.dx = dx; this.dz = dz; this.yaw = a; this.x0 = -dx * L - dz * off; this.z0 = -dz * L + dx * off; this.y = high; this.L = L * 2; this.v = fast; this.s = 0; this.parts = makeItem('v_bus'); this.m = this.parts.root; game.scene.add(this.m); this.t = 0; this.open = false; this.done = false; this.place(0);
  }
  get frac() { return this.s / this.L; }
  at(s, o = {}) { o.x = this.x0 + this.dx * s; o.z = this.z0 + this.dz * s; o.y = this.y; return o; }
  /** distance along the route closest to a point */
  along(x, z) { return (x - this.x0) * this.dx + (z - this.z0) * this.dz; }
  place(dt) { this.t += dt; const p = this.at(this.s); this.x = p.x; this.z = p.z; this.m.position.set(p.x, this.y + Math.sin(this.t * 1.1) * .5, p.z); this.m.rotation.set(Math.sin(this.t * .7) * .015, this.yaw, Math.sin(this.t * .9) * .025); this.parts.propl && (this.parts.propl.rotation.z += dt * 26); this.parts.propr && (this.parts.propr.rotation.z -= dt * 26); }
  update(dt) {
    this.s += this.v * dt; this.place(dt); const g = this.g; if (!this.open && this.frac > .13) { this.open = true; if (g.auth) g.all.doors(); }
    for (const a of g.actors) if (a.mode === 'bus') { a.x = this.x; a.y = this.y; a.z = this.z; if (this.open && g.auth && (a.ctl.jump || this.frac > .87)) this.eject(a); a.ctl.jump = false; } if (this.frac >= 1.05) { this.done = true; }
    if (g.player?.mode === 'bus' && Math.random() < .3) g.fx.add({ x: this.x + (Math.random() - .5) * 6, y: this.y + 1 + Math.random() * 6, z: this.z - this.dz * 5, vx: -this.dx * 8, vz: -this.dz * 8, tile: 1 + (Math.random() * 3 | 0), size: .6, grow: 1.6, life: .8, col: [1, 1, 1], a: .16 });
  }
  eject(a) { a.mode = 'dive'; a.jumpLock = a.clock + .45; a.y = this.y - 1.2; const s = Math.random() < .5 ? 1 : -1; a.x = this.x - this.dx * 5.5 + this.dz * s * 1.5; a.z = this.z - this.dz * 5.5 - this.dx * s * 1.5; a.vx = this.dx * 14; a.vz = this.dz * 14; a.vy = -4; a.yaw = a.footYaw = this.yaw; a.char.group.visible = true; a.sound('cloth', 1); this.g.onJumped?.(a); }
  dispose() { this.m.removeFromParent(); }
}
void THREE;
