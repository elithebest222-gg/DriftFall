// Island Studio inside a match: what the devices do, and in the editor placing and taking away. The same code runs offline, on the host of an online match and on the players' screens.
// Only the authority changes health, items and wins; things that move a body (pads, barriers, fading tiles) are worked out on both ends.
import * as THREE from '../vendor/three/three.module.js';
import { geo } from './assets.js';
import { addPad } from './pads.js';
import { CONSUMABLES, MATERIALS, SIDES, WEAPONS } from './config.js';
import { weaponItem, useItem } from './loot.js';
import { audio } from './audio.js';
import { DEVICES, LIMIT, OBJECTS, option, sizeOf } from './islands.js';
import { ZONE } from './rules.js';
import { planMap } from './isleplan.js';

const R = 1.3, OPEN = 6, snap = v => Math.round(v * 2) / 2;
/** can this object be drawn right now? those of a season are only loaded while it is on */
export const available = n => !!(geo[n] || geo[n + '_0']);

export class Studio {
  /** data: a clean island. edit: the own draft, offline */
  constructor(g, data, edit) {
    this.g = g; this.data = data; this.edit = !!edit && g.role === 'local'; this.live = []; this.wins = new Set(); this.got = new Set(); const W = g.world; W.targets ??= [];
    this.solid = !this.edit && !!g.mode.made?.solid; for (const p of data.pieces) this.wall(p);
    for (const e of data.items) this.spawn(e);
    if (W.map && !this.edit) W.map = planMap(W.map, data);
    if (this.edit) { this.key = e => this.press(e); addEventListener('keydown', this.key); this.first = this.data.items.length; }
  }
  /** one of the pieces the maker has built. in a game they can be as hard as the ground, then nobody breaks or edits them and they hold whatever is built on them */
  wall([kind, i, L, j, ax, dir, mat, mask]) { const hp = this.solid ? 1e9 : MATERIALS[mat].hp; return this.g.world.structures.insert({ kind, i, L, j, ax, dir, mat, mask, owner: null, max: hp, hp, ...(this.solid && { anchor: true }) }); }
  /** a new round: what was built or broken is as the maker left it, and the stands are full again */
  again(first) {
    const g = this.g, S = g.world.structures; for (const d of this.live) if (d.type === 'gun' || d.type === 'item' || d.type === 'loot') d.t = 0; if (first) return; const want = new Map(this.solid ? [] : this.data.pieces.map(p => [S.constructor.key(...p.slice(0, 5)), p]));
    for (const p of [...S.pieces.values()]) { const w = want.get(p.key); if (p.world || p.max > 1e8) continue; if (w && !p.owner && p.kind === w[0] && p.mask === w[7] && p.hp >= p.max) want.delete(p.key); else S.destroy(p, null, true); } for (const w of want.values()) { const p = this.wall(w); if (p && g.server) g.app.pieceNew(p); }
  }
  /** where players begin */
  get starts() { return this.live.filter(d => d.type === 'start').map(d => [d.x, d.y + .15, d.z, d.yaw]); }
  get total() { return this.live.filter(d => d.type === 'coin').length; }

  // ---------------------------------------------------------------- putting things into the world
  spawn(e) {
    const [type, x, y, z, yaw, o] = e, W = this.g.world, d = { e, type, x, y, z, yaw, o, t: 0, gone: 0 };
    if (type.startsWith('o:')) { const n = type.slice(2); if (available(n)) d.prop = W.props.add(n, x, y, z, yaw, { hp: 1e9 }); }
    else {
      if (type === 'jump') { addPad(W, x, y, z); d.pad = W.pads[W.pads.length - 1]; d.prop = [...W.props.list].pop(); }
      if (type === 'wall') d.col = W.physics.box(x, y + 1.6, z, 2, 1.6, .15, yaw, null, 'metal');
      if (type === 'gate') d.col = W.physics.box(x, y + 1.6, z, 2, 1.6, .2, yaw, null, 'metal');
      if (type === 'vanish') d.col = W.physics.box(x, y - .15, z, 1.5, .15, 1.5, yaw, null, 'stone');
      if (type === 'target') { W.addTarget(x, y, z, yaw, 0); d.prop = W.targets[W.targets.length - 1]; }
      if (!W.headless && type !== 'jump' && type !== 'target') this.draw(d);
    }
    this.live.push(d); return d;
  }
  draw(d) {
    const color = d.type === 'start' && d.o ? SIDES[d.o - 1].color : DEVICES[d.type][2], G = d.mesh = new THREE.Group(), mat = (o = 1) => new THREE.MeshLambertMaterial({ color, transparent: o < 1, opacity: o, emissive: color, emissiveIntensity: .25, side: THREE.DoubleSide }), add = (geom, o, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geom, mat(o)); m.position.set(x, y, z); G.add(m); return m; };
    if (d.type === 'wall') add(new THREE.BoxGeometry(4, 3.2, .3), .35, 0, 1.6);
    else if (d.type === 'gate') { for (let u = -1.6; u < 1.7; u += .8) add(new THREE.BoxGeometry(.16, 3.2, .16), 1, u, 1.6); add(new THREE.BoxGeometry(4, .2, .24), 1, 0, 3.1); add(new THREE.BoxGeometry(4, .2, .24), 1, 0, .1); G.add(words(String(d.o), 0, 3.8, .8)); }
    else if (d.type === 'plate') { add(new THREE.BoxGeometry(2.2, .12, 2.2), .8, 0, .06); d.spin = add(new THREE.BoxGeometry(1.1, .1, 1.1), 1, 0, .16); G.add(words(String(d.o), 0, 1.5, .7)); }
    else if (d.type === 'hot') { add(new THREE.BoxGeometry(3.4, .08, 3.4), .6, 0, .05); for (const u of [-1, 0, 1]) add(new THREE.BoxGeometry(3.2, .06, .22), 1, 0, .1, u); }
    else if (d.type === 'zone') { add(new THREE.TorusGeometry(ZONE.r, .09, 6, 48).rotateX(Math.PI / 2), 1, 0, .1); add(new THREE.CylinderGeometry(ZONE.r, ZONE.r, ZONE.h, 40, 1, true), .16, 0, ZONE.h / 2); add(new THREE.CylinderGeometry(.35, .35, 46, 10, 1, true), .3, 0, 23); G.traverse(o => { if (o.material?.transparent) o.material.depthWrite = false; }); }
    else if (d.type === 'vanish') add(new THREE.BoxGeometry(3, .3, 3), 1, 0, -.15);
    else if (d.type === 'coin') d.spin = add(new THREE.CylinderGeometry(.42, .42, .1, 16).rotateX(Math.PI / 2), 1, 0, 1);
    else if (d.type === 'tele') { d.spin = add(new THREE.TorusGeometry(.95, .12, 8, 24), 1, 0, 1.3); add(new THREE.CylinderGeometry(1, 1, .08, 24), .7, 0, .04); G.add(words(String(d.o), 0, 2.7, .8)); }
    else if (d.type === 'sign') { add(new THREE.BoxGeometry(.16, 1.6, .16), 1, 0, .8); G.add(words(d.o, 0, 2.1, 2.6)); }
    else if (d.type === 'finish') { for (const u of [-1.6, 1.6]) add(new THREE.BoxGeometry(.18, 3, .18), 1, u, 1.5); add(new THREE.BoxGeometry(3.4, .5, .12), 1, 0, 3); add(new THREE.BoxGeometry(3.2, .06, 1.2), .8, 0, .04); }
    else if (d.type === 'boost') { add(new THREE.BoxGeometry(2, .08, 3), .7, 0, .05); add(new THREE.ConeGeometry(.6, 1.2, 3).rotateX(Math.PI / 2), 1, 0, .25, .4); }
    else { add(new THREE.CylinderGeometry(R, R, .1, 24), .55, 0, .05); add(new THREE.TorusGeometry(R, .07, 6, 28).rotateX(Math.PI / 2), 1, 0, .12); if (d.type === 'check') { add(new THREE.BoxGeometry(.1, 2.2, .1), 1, 0, 1.1); add(new THREE.BoxGeometry(.8, .45, .06), 1, .42, 1.95); } }
    G.position.set(d.x, d.y, d.z); G.rotation.y = d.yaw; this.g.world.root.add(G);
  }
  drop(d) {
    const W = this.g.world; d.mesh?.removeFromParent(); d.mesh?.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); if (d.col) W.physics.remove(d.col); if (d.pad) W.pads.splice(W.pads.indexOf(d.pad), 1); if (d.type === 'target' && d.prop) W.targets.splice(W.targets.indexOf(d.prop), 1); if (d.prop) W.props.destroy(d.prop); if (d.item) this.g.loot.remove(d.item);
  }

  // ---------------------------------------------------------------- what the devices do
  update(dt) {
    const g = this.g, on = a => a.alive && !a.gone && !a.dummy && a.mode !== 'bus';
    for (const d of this.live) {
      if (d.spin) d.spin.rotation.y += dt * 2.5;
      if (d.gone > 0) { d.gone -= dt; if (d.gone <= 0) { if (d.col) g.world.physics.add(d.col); if (d.mesh) d.mesh.visible = true; d.t = 0; } continue; }
      if (d.t > 0 && d.type === 'vanish') { d.t -= dt; if (d.t <= 0) { g.world.physics.remove(d.col); if (d.mesh) d.mesh.visible = false; d.gone = 3; } continue; }
      if (g.auth && (d.type === 'gun' || d.type === 'item' || d.type === 'loot')) { this.restock(d, dt); continue; }
      if (d.prop || QUIET.has(d.type)) continue;
      const reach = d.type === 'vanish' || d.type === 'hot' ? 1.7 : d.type === 'finish' ? 1.8 : R;
      for (const a of g.actors) if (on(a) && Math.abs(a.x - d.x) < reach && Math.abs(a.z - d.z) < reach && a.y - d.y > -.5 && a.y - d.y < 1.6) this.touch(d, a, dt);
    }
  }
  touch(d, a, dt) {
    const g = this.g, run = a.run ||= { check: null, coins: new Set(), from: g.time, wait: 0 };
    if (d.type === 'vanish') { if (!d.t && a.grounded) d.t = .6; return; }
    if (d.type === 'plate') { for (const q of this.live) if (q.type === 'gate' && q.o === d.o) { if (q.gone <= 0) { g.world.physics.remove(q.col); if (q.mesh) q.mesh.visible = false; if (!g.server) audio.play('door_open', { at: { x: q.x, y: q.y + 1.2, z: q.z }, vol: .8, range: 38 }); } q.gone = OPEN; } return; }
    if (d.type === 'coin') { if (run.coins.has(d)) return; run.coins.add(d); if (a.local) { d.mesh && (d.mesh.visible = false); audio.ui('ui_pick'); } if (g.auth && this.data.rules.win === 'coins') { g.to(a).toast(`Tokens ${run.coins.size} of ${this.total}`); if (run.coins.size >= this.total) this.won(a, run); } return; }
    if (!g.auth) return;
    if (d.type === 'check') { if (run.check !== d) { run.check = d; g.to(a).toast('Checkpoint'); } return; }
    if (d.type === 'hot' && !g.mode.creative) { if (g.time >= (run.burn || 0)) { run.burn = g.time + .4; g.hurt(a, 12, null, { why: 'burnt in a danger field' }); } return; }
    if (d.type === 'heal') { a.hp = Math.min(100, a.hp + 30 * dt); return; }
    if (d.type === 'shield') { a.sh = Math.min(100, a.sh + 30 * dt); return; }
    if (d.type === 'finish') { if (this.data.rules.win === 'finish' && !this.wins.has(a)) this.won(a, run); return; }
    if (g.time < run.wait) return; run.wait = g.time + .8;
    if (d.type === 'reset' || d.type === 'hot') { const c = run.check, s = this.starts[0] || g.world.starts[0]; this.move(a, c ? [c.x, c.y + .2, c.z, c.yaw] : s); }
    else if (d.type === 'boost') { a.vx = Math.sin(d.yaw) * 22; a.vz = Math.cos(d.yaw) * 22; a.vy = 7; a.grounded = false; a.flung = true; }
    else if (d.type === 'tele') { const to = this.live.find(q => q !== d && q.type === 'tele' && q.o === d.o); if (to) { run.wait = g.time + 2; this.move(a, [to.x, to.y + .2, to.z, to.yaw]); } }
  }
  move(a, [x, y, z]) { Object.assign(a, { x, y, z, vx: 0, vy: 0, vz: 0 }); if (a.bot) a.bot.goal = null; }
  won(a, run) { this.wins.add(a); this.g.all.banner(`${a.name} ${this.data.rules.win === 'coins' ? 'has every token' : 'finished'}`, `${(this.g.time - run.from).toFixed(1)} seconds`, 'good'); }
  restock(d, dt) {
    const g = this.g; d.t -= dt; if (d.t > 0 || (d.item && !d.item.gone)) return;
    if (d.type === 'loot') { d.t = 20; let n = 0; for (const e of g.loot.items) if (Math.hypot(e.x - d.x, e.z - d.z) < 4) n++; if (n < 9) g.loot.roll({ x: d.x, y: d.y + .1, z: d.z, yaw: d.yaw }, 'chest', 0); return; }
    const it = d.type === 'gun' ? weaponItem(d.o, WEAPONS[d.o].only ?? 2) : useItem(d.o, CONSUMABLES[d.o].stack); d.item = g.loot.drop(it, d.x, d.y + .15, d.z); d.t = 4;
  }

  // ---------------------------------------------------------------- the editor
  say(t) { this.g.ui.toast?.(t); }
  /** in front of the player, at the height of their feet */
  place(type, o) {
    if (!this.edit) return false; const p = this.g.player; if (this.data.items.length >= LIMIT.items) { this.say(`The island is full: ${LIMIT.items} things`); return false; }
    const big = type.startsWith('o:') ? 5 : 3, x = snap(p.x + Math.sin(p.yaw) * big), z = snap(p.z + Math.cos(p.yaw) * big), y = Math.round(Math.max(this.g.world.physics.ground(x, z, p.y + 1.5, .3, .1), this.data.base === 'deck' ? 0 : -1) * 100) / 100;
    const e = [type, x, y, z, Math.round(p.yaw / (Math.PI / 4)) * (Math.PI / 4) % (Math.PI * 2), option(type, o)]; e[4] = Math.round(e[4] * 100) / 100;
    this.data.items.push(e); this.spawn(e); this.last = [type, o]; if (sizeOf(this.snapshot()) > LIMIT.bytes) { this.take(this.live[this.live.length - 1]); this.say('The island is as big as it can be'); return false; } this.save(); return true;
  }
  take(d) { this.live.splice(this.live.indexOf(d), 1); this.data.items.splice(this.data.items.indexOf(d.e), 1); this.drop(d); this.save(); }
  removeNear() {
    const p = this.g.player, fx = p.x + Math.sin(p.yaw) * 3, fz = p.z + Math.cos(p.yaw) * 3; let best = null, far = 4.5; for (const d of this.live) { const q = Math.hypot(d.x - fx, d.z - fz) + Math.abs(d.y - p.y) * .5; if (q < far) { far = q; best = d; } } if (!best) { this.say('Nothing to take away in front of you'); return; } this.say(`${DEVICES[best.type]?.[0] || best.type.slice(2)} removed`); this.take(best);
  }
  press(e) {
    const g = this.g; if (e.repeat || !g.app.input.enabled || g.ui.modal) return; if (e.code === 'Period') { if (this.last) this.place(...this.last); else this.say('Open the inventory, then Island tools'); } else if (e.code === 'Comma') this.removeNear(); else if (e.code === 'Backslash') { this.save(); this.say('Island saved'); }
  }
  /** the island as it is now: the placed things, and everything that has been built */
  snapshot() {
    const pieces = []; for (const p of this.g.world.structures.pieces.values()) if (!p.world && !p.dead) pieces.push([p.kind, p.i, p.L, p.j, p.ax ?? 0, p.dir ?? 0, p.mat, p.mask]);
    this.data.pieces = pieces.slice(0, LIMIT.pieces); return this.data;
  }
  save() { if (!this.edit) return; this.snapshot(); this.g.app.islandChanged?.(this.data); }
  dispose() { if (this.edit) { removeEventListener('keydown', this.key); this.save(); } for (const d of this.live) { d.mesh?.removeFromParent(); d.mesh?.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); } this.live.length = 0; }
}
/** these do nothing when somebody touches them */
const QUIET = new Set(['start', 'sign', 'wall', 'gate', 'zone']);
/** words that always face the camera */
function words(text, x, y, w) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const k = c.getContext('2d'); k.fillStyle = '#0c1323e6'; k.fillRect(0, 0, 512, 128); k.fillStyle = '#fff'; k.textAlign = 'center'; k.textBaseline = 'middle'; let size = 72; do { k.font = `800 ${size}px sans-serif`; size -= 4; } while (k.measureText(text).width > 480 && size > 20); k.fillText(text, 256, 66);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) })); s.position.set(x, y, 0); s.scale.set(w, w / 4, 1); return s;
}
