// Traps: a plate with spikes on a wall, a floor or under a ceiling. An opponent who comes close hears a click and has a moment to get away.
// They hang on their piece: when it breaks or somebody edits it, the trap is gone. Only the authority lets them fire, a client shows what it is told.
import { sticker } from './paintjob.js';
import * as THREE from '../vendor/three/three.module.js';
import { need } from './assets.js';
import { ghostMaterial } from './materials.js';
import { FULL } from './shapes.js';
import { STOREY, TRAPS } from './config.js';
import { audio } from './audio.js';
import { clamp } from './util.js';

const T = TRAPS.spikes, UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), OUT = .55, REST = .2;   // OUT: seconds the spikes stay out, REST: how much of them can be seen while the trap is ready
/** the side of a piece somebody stands on: 1 or -1 */
export const sideOf = (p, a) => (p.kind === 'wall' ? p.ax === 0 ? a.z - p.o.z : a.x - p.o.x : a.eye() - p.o.y) < 0 ? -1 : 1;
/** the middle of the plate and where it points */
export function seat(p, side) {
  const o = p.o, wall = p.kind === 'wall', n = wall ? p.ax === 0 ? [0, 0, side] : [side, 0, 0] : [0, side, 0]; if (wall) return { x: o.x + n[0] * .1, y: o.y + STOREY / 2, z: o.z + n[2] * .1, n };
  return { x: o.x, y: o.y + (p.world && !p.edited ? side > 0 ? p.top || 0 : -.2 : side * .08), z: o.z, n };
}
/** why there can be no trap on a piece, or null when it fits */
export function refuse(g, a, p) {
  if (!p?.isPiece || p.dead || (p.kind !== 'wall' && p.kind !== 'floor')) return 'Traps go on walls, floors and ceilings'; if (p.owner && p.owner.team !== a.team) return 'That piece belongs to an opponent';
  if (p.mask !== FULL[p.kind] || (p.world && !p.edited && p.kind === 'wall' && (p.open || 'wall') !== 'wall')) return 'Traps need a wall or floor without an opening'; if (g.traps.list.has(p)) return 'There is already a trap'; return null;
}
export class Traps {
  constructor(g) { this.g = g; this.list = new Map(); this.id = 1; }
  /** cool: seconds until it is ready */
  add(p, side, by, id = this.id++, cool = T.arm) {
    this.drop(p); const s = seat(p, side), t = { id, p, side, by, team: by?.team, ...s, cool, fuse: 0, shot: 9, u: -1, o: null }; this.list.set(p, t); if (this.g.server) this.g.app.trapNew(t); else { const B = this.g.world.batch; t.o = [B.add('trap_plate', this.at(t, 1), { range: 160 }), B.add('trap_spikes', this.at(t, .01), { range: 160 })]; const top = sticker('trap', 2.6); if (top) { top.position.set(t.x, t.y, t.z).addScaledVector(N.set(...t.n), .13); top.quaternion.setFromUnitVectors(UP, N); this.g.scene.add(top); t.top = top; } } return t;
  }
  at(t, k) { return M.compose(P.set(t.x, t.y, t.z), Q.setFromUnitVectors(UP, N.set(...t.n)), S.set(1, k, 1)); }
  byId(id) { for (const t of this.list.values()) if (t.id === id) return t; return null; }
  drop(p) { const t = this.list.get(p); if (!t) return; this.list.delete(p); if (t.o) for (const id of t.o) this.g.world.batch.remove(id); t.top?.removeFromParent(); }
  clear() { for (const p of [...this.list.keys()]) this.drop(p); }
  /** is that body where the spikes reach? half: somebody has to be a bit closer to set it off than to be hit */
  touches(t, a, half = 0) {
    const x = a.x - t.x, z = a.z - t.z, r = a.r || .35; if (t.n[1]) { if (Math.max(Math.abs(x), Math.abs(z)) > 1.75 - half + r * .5) return false; return t.side > 0 ? a.y > t.y - .4 && a.y < t.y + 1.25 - half : a.y + a.h > t.y - 1.95 + half && a.y < t.y; }
    const out = x * t.n[0] + z * t.n[2], along = t.n[0] ? z : x; return out > -.1 && out < 1.5 - half + r * .5 && Math.abs(along) < 1.75 - half + r * .5 && a.y + a.h > t.y - 1.5 && a.y < t.y + 1.5;
  }
  prey(t, a) { return a.alive && a.team !== t.team && a.mode !== 'bus' && a.mode !== 'dive' && !(a.safeT > this.g.time); }
  update(dt) {
    const g = this.g; for (const t of [...this.list.values()]) {
      t.cool -= dt; t.shot += dt; if (g.auth && g.live && t.cool <= 0) { if (t.fuse > 0) { if ((t.fuse -= dt) <= 0) this.fire(t); } else for (const a of g.actors) if (Math.abs(a.x - t.x) < 4 && Math.abs(a.z - t.z) < 4 && this.prey(t, a) && this.touches(t, a, .15)) { t.fuse = T.wait; audio.play('trap_click', { at: t, vol: 1, range: 30 }); break; } }
      if (!t.o) continue; const rest = REST * clamp(1 + -t.cool * 4), u = t.shot < .07 ? t.shot / .07 : t.shot < OUT ? 1 : Math.max(rest, 1 - (t.shot - OUT) * 1.6), k = Math.max(.01, Math.round(u * 50) / 50); if (k !== t.u) { t.u = k; g.world.batch.set(t.o[1], this.at(t, k)); }
    }
  }
  /** the spikes come out: everybody of another team in front of them is hit */
  fire(t) {
    const g = this.g; t.fuse = 0; t.cool = T.reload; t.shot = 0; if (g.server) g.app.trapFire(t); audio.play('trap_fire', { at: t, vol: 1.2, range: 60 }); const was = g.src; g.src = null; g.fx.impact({ x: t.x + t.n[0] * .3, y: t.y + t.n[1] * .3, z: t.z + t.n[2] * .3 }, { x: t.n[0], y: t.n[1], z: t.n[2] }, 'metal');
    for (const a of g.actors) if (this.prey(t, a) && this.touches(t, a)) g.hurt(a, T.dmg, t.by, { weapon: 'Trap', at: { x: a.x, y: a.y + 1, z: a.z } }); g.src = was;
  }
}
/** the blueprint of a trap in front of the local player */
export class TrapGhost {
  constructor(scene) { this.mats = [ghostMaterial('#3f8dff'), ghostMaterial('#ff3a48')]; this.m = new THREE.Mesh(need('trap_plate'), this.mats[0]); this.m.renderOrder = 5; this.m.visible = false; scene.add(this.m); }
  show(p, side, ok) { const s = seat(p, side); this.m.material = this.mats[ok ? 0 : 1]; this.m.position.set(s.x + s.n[0] * .02, s.y + s.n[1] * .02, s.z + s.n[2] * .02); this.m.quaternion.setFromUnitVectors(UP, N.set(...s.n)); this.m.visible = true; }
  hide() { this.m.visible = false; }
  dispose() { this.m.removeFromParent(); for (const m of this.mats) m.dispose(); }
}
