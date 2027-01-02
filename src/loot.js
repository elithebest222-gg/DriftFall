// Ground items, chests and ammo boxes: rolling, rendering, picking up.
import * as THREE from '../vendor/three/three.module.js';
import { AMMO, CONSUMABLES, MATERIALS, RARITY, TRAPS, WEAPONS } from './config.js';
import { itemColor, itemDef, itemRarity, loose } from './inventory.js';
import { makeItem } from './animation.js';
import { points } from './assets.js';
import { audio } from './audio.js';
import { matrixAt } from './batch.js';
import { clamp, smooth } from './util.js';

const WT = [['ar', 21], ['burst', 10], ['smg', 16], ['pump', 16], ['auto', 9], ['sniper', 7], ['pistol', 10], ['launcher', 3], ['revolver', 9], ['dmr', 9], ['lmg', 7], ['double', 8], ['quiet', 9], ['bow', 6], ['anvil', 10], ['twin', 9], ['wasp', 10], ['spin', 5], ['hunt', 7], ['semi', 4], ['lever', 8], ['nade', 4], ['charge', 9]], CT = [['bandage', 24], ['mini', 26], ['shield', 20], ['medkit', 12], ['grenade', 16], ['shock', 11]];
const RT = { floor: [[0, 38], [1, 30], [2, 20], [3, 9], [4, 3]], chest: [[0, 10], [1, 28], [2, 33], [3, 21], [4, 8]], rare: [[2, 34], [3, 40], [4, 26]], quick: [[0, 18], [1, 34], [2, 29], [3, 14], [4, 5]] };   // quick: what lies on the floor in Reload
/** weapons that only exist as legendary, and how often a legendary find is one of them */
const LT = Object.keys(WEAPONS).filter(k => WEAPONS[k].only), RARE = .6;
export const rarityOf = (id, r = 0) => WEAPONS[id].only ?? r, weaponItem = (id, rarity = 0) => ({ type: 'weapon', id, rarity: rarityOf(id, rarity), mag: WEAPONS[id].mag }), ammoItem = (id, n) => ({ type: 'ammo', id, n: n ?? AMMO[id].drop }), useItem = (id, n) => ({ type: 'item', id, n: n ?? CONSUMABLES[id].drop ?? 1 }), matItem = (id, n = 30) => ({ type: 'mat', id, n }), trapItem = (n = TRAPS.spikes.drop) => ({ type: 'trap', id: 'spikes', n });
/** m: the mode, some tournaments only have certain weapons */
export function rollWeapon(R, tier, m = {}) { const id = R.weighted(m.guns ? WT.filter(w => m.guns.includes(w[0])) : WT), r = m.gold ? 4 : R.weighted(RT[tier]); return r === 4 && R.chance(RARE) ? weaponItem(R.pick(m.rare || LT)) : weaponItem(id, r); }
const ammoFor = (id, k = 1) => { const a = WEAPONS[id].ammo; return a in AMMO ? [ammoItem(a, AMMO[a].drop * k | 0)] : []; };

let glowTex, glowGeo, beamGeo; const glowMats = {}, beamMats = {};
function glowSetup() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.5, 'rgba(255,255,255,.35)'); r.addColorStop(.72, 'rgba(255,255,255,.5)'); r.addColorStop(.8, 'rgba(255,255,255,.08)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c); glowGeo = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2);
  beamGeo = new THREE.CylinderGeometry(.16, .26, 2.6, 12, 1, true).translate(0, 1.3, 0); const p = beamGeo.attributes.position, col = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { col.set([1, 1, 1, p.getY(i) > 1.3 ? 0 : .34], i * 4); } beamGeo.setAttribute('color', new THREE.BufferAttribute(col, 4));
}
const gm = c => glowMats[c] ??= new THREE.MeshBasicMaterial({ map: glowTex, color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), bm = c => beamMats[c] ??= new THREE.MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });

export class Loot {
  constructor(game, R) { this.g = game; this.R = R; this.items = new Set(); this.boxes = []; this.byId = new Map(); this.nextId = 1; this.opening = []; this.t = 0; this.cells = new Map(); }
  /** stock the map from the world's loot spots. density 1.25: every spot has something */
  stock(spots, density = 1) {
    const R = this.R; for (const s of spots) {
      if (s.kind === 'floor') { if (!R.chance(.82 * density)) continue; this.roll(s, 'floor', 0); } else { if (s.kind === 'chest' && !s.rare && !R.chance(.8 * density)) { this.roll(s, 'floor', 0); continue; } this.box(s); }
    }
  }
  roll(s, tier, pop) {
    const R = this.R, M = this.g.mode, k = R(), out = [], mat = n => M.nobuild ? useItem(R.weighted(CT)) : matItem(R.pick(['wood', 'stone', 'metal']), n); if (tier === 'floor') { if (k < .5) { const w = rollWeapon(R, M.lives || M.quick ? 'quick' : 'floor', M); out.push(w, ...ammoFor(w.id)); } else if (k < .76) out.push(useItem(R.weighted(CT))); else if (k < .88) out.push(ammoItem(R.pick(['light', 'medium', 'shells', 'medium', 'heavy']))); else if (k > .982 && !M.nobuild) out.push(trapItem()); else out.push(mat(20)); }
    else if (tier === 'ammo') { const a = ['light', 'medium', 'shells', 'heavy', 'rockets'], n = R.int(2, 3); for (let i = 0; i < n; i++) { const id = a.splice(Math.floor(R() * R() * a.length), 1)[0]; out.push(ammoItem(id)); } } else { const w = rollWeapon(R, tier, M); out.push(w, ...ammoFor(w.id, 1.5), useItem(R.weighted(CT)), mat(30)); if (tier === 'rare') out.push(rollWeapon(R, 'rare', M)); if (!M.nobuild && R.chance(tier === 'rare' ? .5 : .16)) out.push(trapItem(tier === 'rare' ? 2 : 1)); }
    out.forEach((it, i) => { if (pop) { const a = (s.yaw || 0) + (i - (out.length - 1) / 2) * .62; this.drop(it, s.x + Math.sin(a) * .35, s.y + .55, s.z + Math.cos(a) * .35, Math.sin(a) * 1.5, 4.2, Math.cos(a) * 1.5); } else this.drop(it, s.x + (i ? .75 : 0), s.y, s.z + (i ? .35 : 0)); }); return out;
  }
  box(s) {
    const n = s.kind === 'ammo' ? 'c_ammo' : this.g.world.look.decor?.chest === 'gift' ? 'c_gift' : 'c_chest', w = this.g.world, M = matrixAt(s.x, s.y, s.z, s.yaw), b = { s, n, x: s.x, y: s.y, z: s.z, yaw: s.yaw, kind: s.kind, open: 0, opened: false, isBox: true, id: this.boxes.length }; b.body = w.batch.add(n + '_Body', M, { range: 110 }); b.lid = w.batch.add(n + '_Lid', this.lid(b, 0), { range: 110 }); const k = s.kind === 'ammo' ? .6 : 1; w.physics.box(s.x, s.y + .32 * k, s.z, .56 * k, .32 * k, .34 * k, s.yaw, null, 'wood'); this.boxes.push(b); return b;
  }
  lid(b, a) { const h = points[b.n].hinge, M = matrixAt(b.x, b.y, b.z, b.yaw).clone(); return M.multiply(_a.makeTranslation(h.x, h.y, h.z)).multiply(_a.makeRotationX(-a)); }
  openBox(b, by) { if (b.opened) return; b.opened = true; this.opening.push(b); audio.play(b.kind === 'ammo' ? 'reload_rack' : 'chest_open', { at: b, vol: 1, range: 45 }); if (b.kind !== 'ammo') audio.play('sting_chest', { at: b, vol: .7, range: 25 }); if (!this.g.auth) return; this.g.app.boxOpened?.(b); this.g.combat.queue(.32, () => this.roll({ ...b.s }, b.kind === 'ammo' ? 'ammo' : b.s.rare ? 'rare' : 'chest', true)); if (b.kind === 'chest' && this.g.hasToken(by)) this.g.onToken(by, b); this.g.onOpened?.(by, b); }
  drop(it, x, y, z, vx = 0, vy = 0, vz = 0, id = this.nextId++) { const e = { id, it, x, y, z, vx, vy, vz, rest: !(vx || vy || vz), ph: Math.random() * 6, view: null, age: 0 }; if (e.rest) e.y = this.g.world.physics.ground(x, z, y + .3, .3, .1); if (e.y < 0) e.y = -.1; this.items.add(e); this.byId.set(id, e); if (this.g.server) this.g.app.itemNew(e); return e; }
  spill(list, a) { list.forEach((it, i) => { const q = i / list.length * 6.283 + Math.random(), v = 1.6 + Math.random() * 1.4; this.drop(it, a.x, a.y + .9, a.z, Math.cos(q) * v, 4 + Math.random() * 1.5, Math.sin(q) * v); }); }
  /** throw one item forward from an actor */
  toss(a, it) {
    const mine = loose(it); if (mine) for (const e of this.items) if (e.own === a && e.it.type === it.type && e.it.id === it.id && Math.hypot(e.x - a.x, e.z - a.z) < 3.4) { e.it = { ...e.it, n: e.it.n + it.n }; if (this.g.server) this.g.app.itemNew(e); return e; }   /* more of the same goes on the same pile */
    const s = Math.sin(a.yaw), c = Math.cos(a.yaw), v = mine ? 1.8 : 4, e = this.drop(it, a.x + s * .5, a.y + 1.1, a.z + c * .5, s * v + a.vx * .4, 3, c * v + a.vz * .4); e.by = a; e.lock = 1.2; if (mine) e.own = a; return e;
  }
  view(e) { if (!glowTex) glowSetup(); const m = itemDef(e.it), col = itemColor(e.it), g = new THREE.Group(), p = makeItem(m.model, itemRarity(e.it)), w = e.it.type === 'weapon'; p.root.scale.setScalar(w ? 1.15 : e.it.type === 'item' ? 1.7 : e.it.type === 'trap' ? 1.5 : 1.25); if (w) p.root.rotation.z = .25; const gl = new THREE.Mesh(glowGeo, gm(col)); gl.position.y = .04; g.add(p.root, gl); if (w || !loose(e.it) || e.it.type === 'trap') g.add(new THREE.Mesh(beamGeo, bm(col))); g.userData.item = p.root; this.g.scene.add(g); return g; }
  remove(e) { if (e.gone) return; this.items.delete(e); this.byId.delete(e.id); if (this.g.server) this.g.app.itemGone(e); e.view?.removeFromParent(); e.view = null; e.gone = true; }
  /** whoever is close enough takes the item. returns true when something was taken */
  take(a, e, swap = true) {
    if (e.gone || !a.alive) return false; const was = a.inv.sel, r = a.inv.add(e.it, swap); if (!r.taken) return false; const left = e.it.type === 'weapon' ? 0 : (e.it.n || 1) - r.taken; this.g.onPickup?.(a, e.it, r.taken); if (r.swapped) { this.toss(a, r.swapped); a.switched(); } if (left > 0) { e.it = { ...e.it, n: left }; if (this.g.server) this.g.app.itemNew(e); } else this.remove(e); a.sound(loose(e.it) ? 'ammo' : 'pickup', .6, { gap: .04 });
    if (a.human && was < 0 && r.slot !== undefined && e.it.type === 'weapon' && a.inv.slots.filter(q => q?.type === 'weapon').length === 1 && !a.building) a.select(r.slot); return true;
  }
  /** best thing the player can interact with */
  focus(a, dx, dz) {
    let best = null, bs = 1e9; const score = (o, reach) => { const x = o.x - a.x, z = o.z - a.z, y = o.y - a.y, d = Math.hypot(x, z); if (d > reach || y > 2 || y < -1.4) return; const dot = d > .5 ? (x * dx + z * dz) / d : 1; if (dot < (d < 1.7 ? -.55 : .1)) return; const s = d - dot * 1.4; if (s < bs) { bs = s; best = o; } }; for (const e of this.items) if (!(e.lock > 0) && !loose(e.it)) score(e, 2.4); for (const b of this.boxes) if (!b.opened) score(b, 2.3); return best;
  }
  update(dt, vx, vz) {
    this.t += dt; const g = this.g, ph = g.world.physics, far = g.quality?.lite ? 40 : 58;
    for (const e of this.items) {
      e.age += dt; if (e.lock > 0) e.lock -= dt; if (e.own && (!e.own.alive || Math.hypot(e.own.x - e.x, e.own.z - e.z) > 3)) e.own = null; /* what somebody has put down stays there until they have gone away from it */ if (!e.rest) { e.vy -= 15 * dt; const ox = e.x, oz = e.z; e.x += e.vx * dt; e.z += e.vz * dt; const L = Math.hypot(e.x - ox, e.z - oz); if (L > 1e-4) { const h = ph.ray(ox, e.y + .25, oz, (e.x - ox) / L, 0, (e.z - oz) / L, L + .2); if (h) { e.x = ox; e.z = oz; e.vx *= -.3; e.vz *= -.3; } } e.y += e.vy * dt; const gr = ph.ground(e.x, e.z, e.y + .4, .2, .1); if (e.y <= gr) { e.y = gr; if (e.vy < -3) { e.vy *= -.28; e.vx *= .5; e.vz *= .5; } else { e.rest = true; e.vx = e.vy = e.vz = 0; if (g.server) g.app.itemRest(e); } } if (e.y < 0 && gr < 0) { e.y = -.1; e.rest = true; } if (e.y < -40) { this.remove(e); continue; } }
      else if ((e.chk = (e.chk ?? Math.random()) - dt) < 0) { e.chk = .8; const gr = Math.max(-.1, ph.ground(e.x, e.z, e.y + .3, .2, .1)); if (gr < e.y - .15) { e.rest = false; e.vy = 0; } }
      const d = Math.hypot(e.x - vx, e.z - vz); if (d < far) { if (!e.view) e.view = this.view(e); const v = e.view, up = e.rest ? .42 + Math.sin(this.t * 2.2 + e.ph) * .06 : .15, k = Math.min(1, .3 + e.age * 4); v.position.set(e.x, e.y, e.z); v.userData.item.position.y = up; v.userData.item.rotation.y = this.t * 1.1 + e.ph; v.scale.setScalar(k); } else if (d > far + 8 && e.view) { e.view.removeFromParent(); e.view = null; }
    }
    if (g.auth) for (const a of g.actors) if (a.alive && !a.downed && a.mode === 'ground' && !a.dummy && (a.human || (g.frame + a.id) % 4 === 0)) for (const e of this.near(a)) if (loose(e.it) && e.own !== a && !(e.lock > 0 && e.by === a) && e.age > .5) this.take(a, e, false);
    for (let i = this.opening.length - 1; i >= 0; i--) { const b = this.opening[i]; b.open = Math.min(1, b.open + dt * 2.1); const u = b.open, e = smooth(0, .7, u) * 1.08 - smooth(.7, 1, u) * .08; g.world.batch.set(b.lid, this.lid(b, e * 1.9)); if (u >= 1) this.opening.splice(i, 1); }
    if (g.server) return; this.hum = (this.hum || 0) - dt; if (this.hum < 0) { this.hum = .5; let best = null, bd = 14; for (const b of this.boxes) if (!b.opened && b.kind === 'chest') { const d = Math.hypot(b.x - vx, b.z - vz) + Math.abs(b.y - (g.viewY || 0)) * 1.5; if (d < bd) { bd = d; best = b; } } if (best) { audio.play('chest_hum', { at: best, vol: .5, range: 16, gap: 2.4, fixed: true }); g.fx.add({ x: best.x + (Math.random() - .5), y: best.y + .5 + Math.random() * .3, z: best.z + (Math.random() - .5) * .6, vy: .7, tile: 13, size: .12, life: .9, col: [2, 1.6, .5], add: 1 }); } }
  }
  near(a) { const out = []; for (const e of this.items) if (Math.abs(e.x - a.x) < 1.3 && Math.abs(e.z - a.z) < 1.3 && Math.abs(e.y - a.y) < 1.5) out.push(e); return out; }
  dispose() { for (const e of this.items) e.view?.removeFromParent(); this.items.clear(); this.boxes = []; }
}
const _a = new THREE.Matrix4(); void MATERIALS; void RARITY; void clamp;
