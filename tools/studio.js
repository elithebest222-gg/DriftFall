// A photo studio inside the game: puts people, builds and effects into the real world and points a camera at them. Used by pictures.cjs (loading screens) and trailer.cjs.
import * as THREE from '../vendor/three/three.module.js';
import { World } from '../src/world.js';
import { Character, makeItem } from '../src/animation.js';
import { Storm } from '../src/storm.js';
import { PadLights } from '../src/pads.js';
import { FULL } from '../src/shapes.js';
import { EMOTES } from '../src/config.js';

export class Studio {
  constructor(G, map = 'island') {
    this.G = G; if (G.lobby) { G.lobby.el.style.display = 'none'; if (map !== 'island') { G.lobby.world.dispose(); this.world = new World(G.renderer, G.scene, map, G.quality, {}); } else this.world = G.lobby.world; }
    Object.defineProperty(G, 'stageScene', { value: G.scene, writable: true }); this.scene = G.scene; this.cam = G.cam; this.fx = G.makeFx(); this.people = []; this.things = []; this.t = 0; this.lv = { x: 0, z: 0 }; this.pads = new PadLights({ world: this.world, scene: this.scene, lv: this.lv }); document.querySelector('#boot')?.remove();
  }
  h(x, z) { return this.world.heightAt(x, z); }
  /** an open flat piece of road around (cx, cz) with houses in the distance: [x, z]. the camera stands on its +z side */
  spot(cx, cz, R = 80, skip = 0) {
    const W = this.world, ph = W.physics, L = []; for (let k = 0; k < 1600; k++) {
      const r = Math.sqrt(k / 1600) * R, a = k * 2.4, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = this.h(x, z); if (y < 1.5) continue; let n = 0; ph.query(x - 4.5, z - 6, x + 4.5, z + 6.5, c => { if (c.y1 > y + .2) n++; }); if (n || /grass|sand|snow/.test(W.surface(x, y, z))) continue;
      const flat = Math.abs(this.h(x + 3, z) - y) + Math.abs(this.h(x - 3, z) - y) + Math.abs(this.h(x, z + 5) - y) + Math.abs(this.h(x, z - 6) - y); let far = 0, near = 0; ph.query(x - 16, z - 40, x + 16, z - 14, c => { if (c.y1 > y + 6) far++; }); ph.query(x - 5, z - 14, x + 5, z - 6, c => { if (c.y1 > y + 2) near++; }); L.push([-flat * 4 + Math.min(6, far) * .5 - near * .6 - r / R, x, z]);
    }
    L.sort((a, b) => b[0] - a[0]); return (L[skip] || [0, cx, cz]).slice(1);
  }
  get at() { return this.spot(0, 0, 90); }
  /** o: y, yaw, gun: [id, rarity], pick, item, build, glider, s: fields of the pose, emote, at: second of the dance, back */
  man(outfit, x, z, yaw = 0, o = {}) {
    const c = new Character({ outfit, back: o.back || 'none', pickaxe: 'default', glider: 'canopy' }), y = o.y ?? this.h(x, z), G = c.group; G.position.set(x, y, z); G.rotation.set(o.rx || 0, yaw, o.rz || 0, 'YXZ'); this.scene.add(G); c.s.ground = () => 0; Object.assign(c.s, o.s); c.setLOD(0); G.traverse(q => { q.frustumCulled = false; });
    if (o.gun) { c.equip({ type: 'weapon', id: o.gun[0], rarity: o.gun[1] ?? 4 }); if (o.aim !== 0) c.s.aim = true; } else if (o.pick) c.equip({ type: 'pickaxe', id: o.pick }); else if (o.item) c.equip({ type: 'item', id: o.item }); else if (o.build) c.equip({ type: 'build' });
    if (o.glider) { c.setGlider(o.glider); c.s.glide = true; c.s.grounded = false; } if (o.dive) { c.s.skydive = true; c.s.grounded = false; } if (o.emote) { const e = EMOTES[o.emote]; c.s.emote = e.clip; c.play(e.clip, { fade: .01, loop: true }); if (o.at) c.one.lo.t = c.one.up.t = o.at; }
    for (let i = 0; i < 40; i++) c.update(1 / 30); if (o.emote && o.at) { c.one.lo.t = c.one.up.t = o.at; c.update(0); } c.o = o; this.people.push(c); return c;
  }
  /** a finished piece on the 4 m grid */
  build(kind, i, L, j, o = {}) { const a = this.world.structures.insert({ kind, i, L, j, ax: o.ax ?? 0, dir: o.dir ?? 0, mask: o.mask ?? FULL[kind], max: 200, hp: o.hp ?? 200, mat: o.mat || 'wood', owner: null, anchor: true }); if (a && o.t !== undefined) { a.t = o.t; this.world.structures.anim.push(a); } return a; }
  thing(model, x, y, z, yaw = 0, k = 1) { const p = makeItem(model); p.root.position.set(x, y, z); p.root.rotation.y = yaw; p.root.scale.setScalar(k); this.scene.add(p.root); this.things.push(p); return p; }
  storm(x, z, r) { const g = { mode: { map: 'island' }, world: this.world, scene: this.scene, auth: false }, s = new Storm(g, Math.random); s.far = 1e4; s.x = x; s.z = z; s.r = r; s.draw(); return s; }
  shoot(c, to) { const a = c.muzzle(new THREE.Vector3()); if (!a) return; const d = to.clone().sub(a).normalize(); this.fx.muzzle(a, d.x, d.y, d.z, 1.3); this.fx.tracer(a, to, {}); }
  look(from, to, fov = 50, roll = 0) { const C = this.cam; C.position.set(...from); C.up.set(Math.sin(roll), Math.cos(roll), 0); C.lookAt(...to); C.fov = fov; C.updateProjectionMatrix(); C.yaw = Math.atan2(from[0] - to[0], from[2] - to[2]); this.lv.x = from[0]; this.lv.z = from[2]; this.focus = new THREE.Vector3(...to); }
  /** the time goes on. people: false leaves them as they stand */
  run(sec, dt = 1 / 30, people = true) { for (let i = Math.round(sec / dt); i-- > 0;) { this.t += dt; if (people) for (const c of this.people) c.update(dt); this.world.update(dt, this.cam, this.focus); this.fx.update(dt); this.pads.update(dt); } }
  draw() { for (const c of this.people) c.group.updateMatrixWorld(true); this.world.update(1e-4, this.cam, this.focus); this.G.draw(); }
}
export { THREE };
