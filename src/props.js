// Scenery objects: instanced visuals + colliders + hit points, so trees, cars and furniture can be harvested or destroyed.
import { geo, need } from './assets.js';
import { matrixAt } from './batch.js';

// hp, material, collider kind, draw range. colliders: b = box from bounds, [r,h] = cylinder, 0 = none
const D = {
  oak: [260, 'wood', [.42, 5], 900], elm: [280, 'wood', [.42, 6], 900], maple: [260, 'wood', [.4, 5], 900], pine: [260, 'wood', [.42, 6], 900], fir: [260, 'wood', [.42, 6], 900], dead: [160, 'wood', [.4, 5], 500], palm: [180, 'wood', [.3, 6], 700],
  bush: [30, null, 0, 160], flowerbush: [30, null, 0, 160], flowers: [5, null, 0, 90], fern: [5, null, 0, 70], plant: [5, null, 0, 80], rock1: [360, 'stone', 'b', 420], rock2: [360, 'stone', 'b', 420], rock3: [420, 'stone', 'b', 420],
  lamp: [140, 'metal', [.12, 5.3], 260], traffic: [160, 'metal', [.12, 5.3], 260], sign_stop: [70, 'metal', [.08, 2.6], 130], sign_arrow: [70, 'wood', [.08, 2.6], 130], hydrant: [90, 'metal', [.2, .75], 90], bin: [60, 'metal', [.32, 1.05], 100], fence_wood: [60, 'wood', 'b', 200], fence_farm: [70, 'wood', 'b', 200], fence_chain: [90, 'metal', 'b', 200], barrier: [160, 'stone', 'b', 200], cone: [10, null, 0, 90],
  crate: [90, 'wood', 'b', 170], barrel: [90, 'metal', [.34, 1], 150], container: [500, 'metal', 'b', 500], gaspump: [160, 'metal', 'b', 160], gascanopy: [700, 'metal', 0, 600], silo: [700, 'metal', [2.2, 10], 900], hay: [70, 'wood', [.76, 1.45], 220], windmill: [900, 'wood', [1.9, 8], 1200], watertower: [700, 'metal', 0, 1200], radiotower: [900, 'metal', [1, 26], 1600], smokestack: [900, 'stone', [1.25, 14.6], 1200],
  car_sedan: [320, 'metal', 'b', 240], car_pickup: [320, 'metal', 'b', 240], car_van: [360, 'metal', 'b', 240], bridge: [1200, 'stone', 0, 700], pylon: [900, 'stone', 0, 600], dock: [600, 'wood', 0, 500], boat: [200, 'wood', 'b', 420], umbrella: [50, 'wood', [.07, 2.4], 220], sunbed: [50, 'wood', 'b', 140], tent: [80, 'wood', 'b', 200], campfire: [40, 'wood', 0, 120], tank: [600, 'metal', 'b', 500], pallet: [40, 'wood', 0, 110], shelf: [160, 'metal', 'b', 70], counter: [120, 'wood', 'b', 70], gondola: [110, 'metal', 'b', 70], bunker_lamp: [30, 'metal', 0, 60], ladder_hatch: [300, 'stone', 0, 100],
  truss: [1e9, 'metal', 0, 900], arena_tile: [1e9, 'metal', 0, 900], arena_pad: [1e9, 'metal', 0, 900], gate: [1e9, 'metal', 0, 900], target: [1, 'wood', 0, 300], hazard: [1e9, 'metal', 'b', 400], scoreboard: [1e9, 'metal', 'b', 500], rug: [30, 'wood', 0, 45], picture: [20, 'wood', 0, 45], monstera: [25, null, 0, 60], teddy: [15, null, 0, 45], hedge: [60, 'wood', 'b', 150], found: [1e9, 'stone', 0, 420],
};
const LEAFY = { oak: 1, elm: 1, maple: 1, pine: 1, fir: 1, dead: 0, bush: 2, flowerbush: 2, flowers: 2, fern: 2, plant: 2 };
export const isTree = n => LEAFY[n] === 1 || n === 'dead' || n === 'palm';

export class Props {
  constructor(world) { this.w = world; this.list = new Set(); this.wob = []; }
  bounds(n) { return (geo[n] || need(n + '_t0')).boundingBox; }
  /** opts: scale, tint, host (floor piece that carries it), hp, solid:false */
  add(n, x, y, z, yaw = 0, o = {}) {
    const d = D[n] || [90, 'wood', 'b', 60], k = o.scale ?? 1, sy = o.sy ?? k, p = { isProp: true, n, x, y, z, yaw, k, sy, hp: o.hp ?? d[0] * (isTree(n) ? 1 : 1), mat: d[1], inst: [], leaf: [], cols: [], big: d[3] >= 420 }; p.max = p.hp; const w = this.w, M = matrixAt(x, y, z, yaw, k, sy, k), range = o.range ?? d[3];
    if (LEAFY[n] !== undefined) { const L = LEAFY[n]; if (L !== 2) p.inst.push(w.batch.add(n + '_t0', M, { range, lods: [0, 1, 2].map(q => `${n}_t${q}`) })); if (L) p.leaf.push(w.foliage.add(n + '_l0', M, { range, tint: o.tint, lods: [0, 1, 2].map(q => `${n}_l${q}`) })); }
    else if (n[0] === 'r' && n.startsWith('rock')) p.inst.push(w.batch.add(n + '_t0', M, { range, tint: o.tint, lods: [0, 1, 2].map(q => `${n}_t${q}`) }));
    else p.inst.push(w.batch.add(n, M, { range, tint: o.tint }));
    if (o.solid !== false) this.collide(p, d[2]); this.list.add(p); if (o.host) o.host.props.push(p); return p;
  }
  collide(p, kind) {
    const ph = this.w.physics, { n, x, y, z, yaw, k, sy } = p, mt = p.mat || 'soft', c = Math.cos(yaw), s = Math.sin(yaw), box = (u, v, t, a, b, e) => p.cols.push(ph.box(x + (u * c + t * s) * k, y + v * sy, z + (-u * s + t * c) * k, a * k, b * sy, e * k, yaw, p, mt));
    if (Array.isArray(kind)) { p.cols.push(ph.cyl(x, y, z, kind[0] * k, kind[1] * sy, p, mt)); return; }
    if (n === 'bridge') { box(0, -.2, 0, 4, .2, 2); box(-3.85, .55, 0, .15, .6, 2); box(3.85, .55, 0, .15, .6, 2); return; } if (n === 'dock') { box(0, -.1, 0, 1.5, .1, 2); return; } if (n === 'pylon') { box(0, -7, 0, .5, 7, .7); return; }
    if (n === 'gascanopy') { box(0, 4.85, 0, 5, .35, 3.5); for (const u of [-3.6, 3.6]) box(u, 2.3, 0, .2, 2.3, .2); return; } if (n === 'watertower') { for (const [u, t] of [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]]) box(u, 3, t, .14, 3, .14); p.cols.push(ph.cyl(x, y + 6 * sy, z, 2.6 * k, 5 * sy, p, mt)); return; }
    if (n === 'car_sedan') { box(0, .55, 0, 1.0, .5, 2.28); box(0, 1.25, -.2, .85, .32, 1.15); return; } if (n === 'car_pickup') { box(0, .6, 0, 1.0, .5, 2.28); box(0, 1.3, .3, .85, .36, .8); return; } if (n === 'tent') { box(0, .5, 0, 1.2, .5, 1.45); box(0, 1.3, 0, .5, .35, 1.45); return; }
    if (n.startsWith('rock')) { const b = this.bounds(n); box((b.min.x + b.max.x) / 2, b.max.y * .36, (b.min.z + b.max.z) / 2, (b.max.x - b.min.x) * .40, b.max.y * .40, (b.max.z - b.min.z) * .40); box((b.min.x + b.max.x) / 2, b.max.y * .62, (b.min.z + b.max.z) / 2, (b.max.x - b.min.x) * .24, b.max.y * .30, (b.max.z - b.min.z) * .24); return; }
    if (kind === 'b') { const b = this.bounds(n), i = n.startsWith('fence') ? 0 : .03; box((b.min.x + b.max.x) / 2, (Math.max(0, b.min.y) + b.max.y) / 2, (b.min.z + b.max.z) / 2, (b.max.x - b.min.x) / 2 - i, (b.max.y - Math.max(0, b.min.y)) / 2, Math.max(.04, (b.max.z - b.min.z) / 2 - i)); }
  }
  damage(p, n, by, at) { if (p.dead) return false; p.hp -= n; if (p.hp > 0) { if (!this.wob.includes(p)) this.wob.push(p); p.wt = .3; this.w.onPieceHit?.(p, n, by, at); return false; } this.destroy(p, by); return true; }
  destroy(p, by, collapse) { if (p.dead) return; p.dead = true; for (const i of p.inst) this.w.batch.remove(i); for (const i of p.leaf) this.w.foliage.remove(i); for (const c of p.cols) this.w.physics.remove(c); this.list.delete(p); this.w.onPieceBreak?.(p, by, collapse); }
  update(dt) { for (let i = this.wob.length - 1; i >= 0; i--) { const p = this.wob[i]; p.wt -= dt; const done = p.dead || p.wt <= 0; if (!p.dead) { const s = done ? 0 : Math.sin(p.wt * 60) * p.wt * .12, M = matrixAt(p.x + s, p.y, p.z + s * .6, p.yaw, p.k, p.sy, p.k); for (const q of p.inst) this.w.batch.set(q, M); for (const q of p.leaf) this.w.foliage.set(q, M); } if (done) this.wob.splice(i, 1); } }
}
