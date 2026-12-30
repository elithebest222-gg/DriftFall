// Launch pads: whoever steps on one is thrown high into the air and can open the parachute on the way down. They are part of the map, so both ends of an online match have the same ones.
import { sticker } from './paintjob.js';
import * as THREE from '../vendor/three/three.module.js';

/** how fast a pad throws somebody up, how far from its middle it still works, and the pause before the same person can use one again (seconds) */
export const PAD = { up: 27, r: 1.5, wait: .6 };

/** list: [x, z] of the wished places. each pad goes to the closest flat and empty spot with nothing above it */
export function placePads(W, list, free, reach = 24) {
  const ph = W.physics, near = [...W.props.list].filter(p => !p.gone).map(p => [p.x, p.z]); W.pads = [];
  for (const [x, z] of list) {
    let q = null; for (let k = 0; k < 160 && !q; k++) {
      const a = k * 2.4, r = Math.sqrt(k / 160) * reach, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r, y = W.heightAt(u, v); if (y < 1.2 || !free(u, v)) continue; let flat = true; for (let i = 0; i < 8 && flat; i++) flat = Math.abs(W.heightAt(u + Math.cos(i * .785) * 1.7, v + Math.sin(i * .785) * 1.7) - y) < .3; if (!flat) continue;
      if (near.some(([a, b]) => Math.abs(a - u) < 2.3 && Math.abs(b - v) < 2.3) || W.vans.some(o => Math.hypot(o.x - u, o.z - v) < 7)) continue; let hit = false; ph.query(u - 2.6, v - 2.6, u + 2.6, v + 2.6, c => { if (c.y1 > y + .3) hit = true; }); if (!hit) q = [u, y, v];
    }
    if (q) addPad(W, ...q);
  }
}
export function addPad(W, x, y, z) { (W.pads ??= []).push({ x, y: y + .14, z, id: W.pads.length }); W.props.add('launchpad', x, y - .02, z, 0, {}); }

/** the rings of light that climb out of the pads close to the camera */
export class PadLights {
  constructor(g) {
    this.g = g; this.t = 0; this.list = []; if (!g.world.pads?.length) return; const ring = new THREE.RingGeometry(1.02, 1.2, 28).rotateX(-Math.PI / 2), mat = o => new THREE.MeshBasicMaterial({ color: '#46d8ff', transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    this.mats = [0, 1, 2].map(() => mat(.6)); this.free = [ring, ...this.mats]; for (const p of g.world.pads) { const top = sticker('pad', 2.4); if (top) { top.position.set(p.x, p.y + .08, p.z); g.scene.add(top); } const m = new THREE.Group(); for (const q of this.mats) m.add(new THREE.Mesh(ring, q)); m.position.set(p.x, p.y, p.z); m.visible = false; g.scene.add(m); this.list.push({ p, m }); }
  }
  update(dt) { this.t += dt; if (!this.list.length) return; const g = this.g; this.mats.forEach((q, i) => { const u = (this.t * .55 + i / 3) % 1; q.opacity = .75 * Math.sin(u * Math.PI); }); for (const { p, m } of this.list) { m.visible = Math.hypot(p.x - g.lv.x, p.z - g.lv.z) < 130; if (m.visible) m.children.forEach((c, i) => { const u = (this.t * .55 + i / 3) % 1; c.position.y = .06 + u * 2.4; c.scale.setScalar(1 - u * .45); }); } }
  dispose() { for (const { m } of this.list) m.removeFromParent(); this.free?.forEach(o => o.dispose()); }
}
