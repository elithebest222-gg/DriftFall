// Grid construction shared by the island's own buildings and everything players build:
// placement validation, edits, support/collapse, damage and colliders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geo, need } from './assets.js';
import { ghostMaterial } from './materials.js';
import { TILE, STOREY, MATERIALS, BUILD_COST } from './config.js';
import { clamp } from './util.js';

export const KINDS = ['wall', 'floor', 'ramp', 'roof'];
const T = TILE, H = STOREY, HP = Math.PI / 2, M4 = THREE.Matrix4;
const EXTRA = { slope: 'floor', gable: 'wall', fill: 'wall', para: 'wall' };       // decorative island parts that hang on the same grid
const ux = [0, 1, 0, -1], uz = [1, 0, -1, 0];
export const edgeX = (i, L, j) => `x${i},${L},${j}`, edgeZ = (i, L, j) => `z${i},${L},${j}`, post = (i, L, j) => `y${i},${L},${j}`;
const m = new M4(), m2 = new M4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const T3 = (x, y, z, yaw = 0) => new M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, yaw), new THREE.Vector3(1, 1, 1));

/** local transforms of edit cells inside each piece */
export const CELLS = {
  wall: Array.from({ length: 9 }, (_, k) => T3((k % 3 - 1) * T / 3, Math.floor(k / 3) * H / 3, 0)),
  floor: [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, z]) => T3(x, 0, z)), ramp: [T3(1, 0, 0), T3(-1, 0, 0)], roof: [0, -HP, Math.PI, HP].map(a => T3(0, 0, 0, a)),
};
export const FULL = { wall: 511, floor: 15, ramp: 3, roof: 15 };
/** openings of world wall modules, metres from the wall centre: [x0, x1, y0, y1] */
export const OPEN = { wall: [], win: [[-.85, .85, .95, 2.35]], win2: [[-1.55, -.35, .95, 2.35], [.35, 1.55, .95, 2.35]], door: [[-.75, .75, 0, 2.35]], shop: [[-1.75, 1.75, .5, 2.6]], garage: [[-1.7, 1.7, 0, 2.7]] };
const solid = {}; for (const k in OPEN) { // greedy vertical strips
  const R = OPEN[k], xs = [...new Set([-2, 2, ...R.flatMap(r => [r[0], r[1]])])].sort((a, b) => a - b), out = []; for (let a = 0; a + 1 < xs.length; a++) { const mid = (xs[a] + xs[a + 1]) / 2, h = R.filter(r => r[0] <= mid && r[1] >= mid).sort((u, v) => u[2] - v[2]); let y = 0; for (const r of h) { if (r[2] > y) out.push([xs[a], xs[a + 1], y, r[2]]); y = r[3]; } if (y < H) out.push([xs[a], xs[a + 1], y, H]); } solid[k] = out;
}
export function prepareBuildGeometry() {
  for (const mt of ['wood', 'stone', 'metal']) for (const k of KINDS) { const n = `full_${mt}_${k}`; if (!geo[n]) { geo[n] = mergeGeometries(CELLS[k].map(t => need(`cell_${mt}_${k}`).clone().applyMatrix4(t))); geo[n].computeBoundingBox(); geo[n].computeBoundingSphere(); } }
}

export class Structures {
  constructor(world) { this.w = world; this.pieces = new Map(); this.edges = new Map(); this.anim = []; this.falling = []; this.tick = 0; }
  static key(kind, i, L, j, ax = 0) { return kind === 'wall' ? `w${ax}:${i},${L},${j}` : kind === 'floor' ? `f:${i},${L},${j}` : `v:${i},${L},${j}`; }
  get(kind, i, L, j, ax) { return this.pieces.get(Structures.key(kind, i, L, j, ax)); }
  edgeIds(a) {
    const { kind, i, L, j } = a; if (kind === 'wall') return a.ax === 0 ? [edgeX(i, L, j), edgeX(i, L + 1, j), post(i, L, j), post(i + 1, L, j)] : [edgeZ(i, L, j), edgeZ(i, L + 1, j), post(i, L, j), post(i, L, j + 1)];
    const e = [edgeX(i, L, j), edgeX(i, L, j + 1), edgeZ(i, L, j), edgeZ(i + 1, L, j)]; if (kind === 'ramp') { const u = L + 1; e.push([edgeX(i, u, j + 1), edgeZ(i + 1, u, j), edgeX(i, u, j), edgeZ(i, u, j)][a.dir]); } return e;
  }
  /** world position of a piece origin */
  origin(a, out = {}) { out.y = a.L * H; if (a.kind === 'wall' || EXTRA[a.kind] === 'wall') { if (a.ax === 0) { out.x = a.i * T + T / 2; out.z = a.j * T; out.yaw = a.flip ? Math.PI : 0; } else { out.x = a.i * T; out.z = a.j * T + T / 2; out.yaw = a.flip ? -HP : HP; } } else { out.x = a.i * T + T / 2; out.z = a.j * T + T / 2; out.yaw = a.kind === 'ramp' ? a.dir * HP : a.kind === 'slope' ? (a.dir + 2) * HP : 0; } if (a.dy) out.y += a.dy; return out; }
  grounded(a) {
    if (a.anchor) return true; if (EXTRA[a.kind]) return false; const h = this.w.heightAt, y = a.L * H + .3, x = a.i * T, z = a.j * T; let pts;
    if (a.kind === 'wall') pts = a.ax === 0 ? [[x + .2, z], [x + 2, z], [x + 3.8, z]] : [[x, z + .2], [x, z + 2], [x, z + 3.8]]; else pts = [[x + .2, z + .2], [x + 3.8, z + .2], [x + 2, z + 2], [x + .2, z + 3.8], [x + 3.8, z + 3.8]];
    return pts.some(([u, v]) => { const g = h(u, v); return g >= y - .75 && g < y + H + .5; });
  }
  supported(a) { return this.grounded(a) || this.edgeIds(a).some(e => this.edges.get(e)?.size); }
  /** why a piece cannot go somewhere, or null when it can */
  refuse(a) {
    if (Math.abs(a.i * T) > 396 || Math.abs(a.j * T) > 396 || a.L < -2 || a.L > this.w.maxLevel) return 'Out of bounds';
    if (this.pieces.has(Structures.key(a.kind, a.i, a.L, a.j, a.ax))) return 'Space is taken'; if (this.w.buildable && !this.w.buildable(a)) return 'Out of bounds';
    const o = this.origin(a), g = this.w.heightAt(o.x, o.z); if (g > a.L * H + H - .35) return 'Underground'; if (!this.supported(a)) return 'Needs support'; return null;
  }
  insert(a) {
    const ex = EXTRA[a.kind]; a.key = ex ? `${a.kind}:${a.ax ?? 0}:${a.i},${a.L},${a.j}` : Structures.key(a.kind, a.i, a.L, a.j, a.ax); if (this.pieces.has(a.key)) return null;
    a.isPiece = true; a.inst = []; a.cols = []; a.props = a.props || []; this.pieces.set(a.key, a); a.eids = this.edgeIds(ex ? { ...a, kind: ex } : a); for (const e of a.eids) { let S = this.edges.get(e); if (!S) this.edges.set(e, S = new Set()); S.add(a); } this.rebuild(a); return a;
  }
  /** part of the island. o = { geom, tint, hp, mat, flip, open, w (stairs half width) } */
  world(kind, i, L, j, o) { return this.insert({ kind, i, L, j, ax: o.ax ?? 0, dir: o.dir ?? 0, mask: FULL[kind] ?? 1, max: o.hp ?? 220, hp: o.hp ?? 220, mat: o.mat ?? 'wood', world: true, ...o }); }
  place(kind, i, L, j, ax, dir, mat, owner) {
    const a = { kind, i, L, j, ax, dir, mat, owner, mask: FULL[kind], max: MATERIALS[mat].hp, hp: MATERIALS[mat].start }; if (this.refuse(a)) return null; const r = this.insert(a); if (!r) return null; a.t = 0; this.anim.push(a); this.liftActors(a); this.w.navDirty?.(i, j); return a;
  }
  /** anyone standing where a ramp or floor appears is moved on top of it */
  liftActors(a) {
    for (const c of a.cols) for (const u of this.w.actors || []) if (u.alive && u.x > c.x0 - u.r && u.x < c.x1 + u.r && u.z > c.z0 - u.r && u.z < c.z1 + u.r && a.kind !== 'wall') { const h = c.t === 0 ? c.y1 : this.w.physics.surf(c, u.x, u.z, u.r); if (h !== null && h > u.y && h < u.y + (a.kind === 'floor' ? .6 : 2.6) && this.w.physics.ceiling(u.x, u.z, h + .1) > h + 1.7) { u.y = h + .02; u.vy = Math.max(0, u.vy); u.grounded = true; } }
  }
  rebuild(a) {
    const B = this.w.batch, ph = this.w.physics; for (const id of a.inst) B.remove(id); for (const c of a.cols) ph.remove(c); a.inst = []; a.cols = []; const o = this.origin(a, a.o ??= {}), k = a.kind; m.compose(p.set(o.x, o.y, o.z), q.setFromAxisAngle(Y, o.yaw), s.set(1, a.sy || 1, 1));
    if (a.world && !a.edited) {
      if (a.geom) for (const g of [a.geom].flat()) a.inst.push(B.add(g, m, { tint: a.tint })); const c = Math.cos(o.yaw), n = Math.sin(o.yaw);
      if (k === 'wall') for (const [x0, x1, y0, y1] of solid[a.open || 'wall']) { const u = (x0 + x1) / 2; a.cols.push(ph.box(o.x + u * c, o.y + (y0 + y1) / 2, o.z - u * n, (x1 - x0) / 2, (y1 - y0) / 2, .1, o.yaw, a, a.mat)); }
      else if (k === 'floor') a.cols.push(ph.box(o.x, o.y - .1 + (a.top || 0) / 2, o.z, 2, .1 + (a.top || 0) / 2, 2, 0, a, a.mat));
      else if (k === 'ramp') a.cols.push(ph.ramp(o.x, o.y, o.z, a.dir, H, a.hw || 2, 4, a, a.mat));
      else if (k === 'slope') a.cols.push(ph.ramp(o.x, o.y + .1, o.z, a.dir, 2.4, 2, 4, a, a.mat));
      else if (k === 'gable') a.cols.push(ph.box(o.x - .9 * c, o.y + .75, o.z + .9 * n, 1.05, .75, .1, o.yaw, a, a.mat));
      else if (k === 'fill') a.cols.push(ph.box(o.x, o.y + 1.2, o.z, 2, 1.2, .1, o.yaw, a, a.mat)); else if (k === 'para') a.cols.push(ph.box(o.x, o.y + .42, o.z, 2, .42, .14, o.yaw, a, a.mat));
      return;
    }
    const full = a.mask === FULL[k]; if (full) a.inst.push(B.add(`full_${a.mat}_${k}`, m, {})); else CELLS[k].forEach((t, n) => { if (a.mask >> n & 1) a.inst.push(B.add(`cell_${a.mat}_${k}`, m2.multiplyMatrices(m, t), {})); });
    if (k === 'wall') { const c = Math.cos(o.yaw), n = Math.sin(o.yaw); if (full) a.cols.push(ph.box(o.x, o.y + H / 2, o.z, 2, H / 2, .1, o.yaw, a, a.mat)); else for (let b = 0; b < 9; b++) if (a.mask >> b & 1) { const u = (b % 3 - 1) * T / 3; a.cols.push(ph.box(o.x + u * c, o.y + (Math.floor(b / 3) + .5) * H / 3, o.z - u * n, T / 6, H / 6, .1, o.yaw, a, a.mat)); } }
    else if (k === 'floor') { if (full) a.cols.push(ph.box(o.x, o.y, o.z, 2, .08, 2, 0, a, a.mat)); else [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, z], b) => { if (a.mask >> b & 1) a.cols.push(ph.box(o.x + x, o.y, o.z + z, 1, .08, 1, 0, a, a.mat)); }); }
    else if (k === 'ramp') { if (full) a.cols.push(ph.ramp(o.x, o.y, o.z, a.dir, H, 2, 4, a, a.mat)); else [1, -1].forEach((x, b) => { if (a.mask >> b & 1) a.cols.push(ph.ramp(o.x + x * uz[a.dir], o.y, o.z - x * ux[a.dir], a.dir, H, 1, 4, a, a.mat)); }); }
    else if (k === 'roof') a.cols.push(ph.cone(o.x, o.y, o.z, 1.6, a.mask, a, a.mat));
  }
  /** apply an edit mask (bit set = tile kept). Island walls turn into plain walls of their own material when edited. */
  edit(a, mask) { if (!mask || mask === a.mask || !(a.kind in FULL) || (a.world && a.kind === 'ramp')) return false; if (a.world) { a.edited = true; } a.mask = mask; this.rebuild(a); this.w.navDirty?.(a.i, a.j); return true; }
  damage(a, n, by, at) {
    if (a.dead) return false; a.hp -= n; a.hitT = .18; if (!this.anim.includes(a)) this.anim.push(a); if (a.hp > 0) { this.w.onPieceHit?.(a, n, by, at); return false; }
    this.destroy(a, by); return true;
  }
  destroy(a, by, collapse) {
    if (a.dead) return; a.dead = true; this.w.onPieceBreak?.(a, by, collapse); for (const id of a.inst) this.w.batch.remove(id); for (const c of a.cols) this.w.physics.remove(c); a.inst = []; a.cols = []; this.pieces.delete(a.key); const near = new Set(); for (const e of a.eids) { const S = this.edges.get(e); if (S) { S.delete(a); for (const n of S) near.add(n); if (!S.size) this.edges.delete(e); } } for (const pr of a.props) this.w.props.destroy(pr, null, true); this.w.navDirty?.(a.i, a.j);
    const safe = new Set(); for (const n of near) if (!n.dead && !n.doomed) this.check(n, safe);
  }
  /** flood through touching pieces; if nothing reaches the ground the whole group falls */
  check(start, safe) {
    const seen = new Set([start]), st = [start]; while (st.length) { const a = st.pop(); if (safe.has(a) || this.grounded(a)) { for (const n of seen) safe.add(n); return; } for (const e of a.eids) for (const n of this.edges.get(e) || []) if (!seen.has(n) && !n.dead) { seen.add(n); st.push(n); } }
    let k = 0; for (const a of [...seen].sort((u, v) => u.L - v.L)) { a.doomed = true; this.falling.push({ a, t: .08 + (k++) * .018 }); }
  }
  update(dt) {
    if (this.falling.length) { const f = this.falling; this.falling = []; for (const x of f) { x.t -= dt; if (x.t <= 0) this.destroy(x.a, null, true); else this.falling.push(x); } }
    for (let k = this.anim.length - 1; k >= 0; k--) {
      const a = this.anim[k]; if (a.dead) { this.anim.splice(k, 1); continue; } let scale = 1, sh = 0, busy = false;
      if (a.t !== undefined && a.t < MATERIALS[a.mat]?.grow) { a.t += dt; const g = MATERIALS[a.mat].grow; a.hp = Math.min(a.max, a.hp + (a.max - MATERIALS[a.mat].start) * dt / g); const u = clamp(a.t / .2); scale = u < 1 ? .55 + .45 * (1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2) : 1; busy = true; }
      if (a.hitT > 0) { a.hitT -= dt; sh = Math.sin(a.hitT * 90) * .035 * a.hitT / .18; busy = true; }
      if (a.full !== (scale === 1 && !sh)) { a.full = scale === 1 && !sh; } if (busy || a.moved) { a.moved = scale !== 1 || sh !== 0; const o = a.o, yh = a.kind === 'wall' ? o.y + H / 2 * (1 - scale) : o.y; m.compose(p.set(o.x + sh, yh, o.z + sh), q.setFromAxisAngle(Y, o.yaw), s.set(scale, scale * (a.sy || 1), scale)); const list = a.world && !a.edited ? null : a.mask === FULL[a.kind] ? null : CELLS[a.kind].filter((_, n) => a.mask >> n & 1); a.inst.forEach((id, n) => this.w.batch.set(id, list ? m2.multiplyMatrices(m, list[n]) : m)); }
      if (!busy) this.anim.splice(k, 1);
    }
  }
  /** where a builder's aim puts the selected piece; tries the natural slot first, then sensible neighbours */
  aim(kind, u, yaw, pitch, turn = 0) {
    const sx = Math.sin(yaw), cz = Math.cos(yaw), face = (Math.round(yaw / HP) % 4 + 4) % 4, fx = ux[face], fz = uz[face], y = u.y, up = pitch > .42, down = pitch < -.62, cand = [];
    const tile = (d) => [Math.floor((u.x + sx * d) / T), Math.floor((u.z + cz * d) / T)], push = (o) => cand.push({ kind, ax: 0, dir: 0, ...o });
    if (kind === 'wall') {
      const L = Math.floor((y + .75) / H), Ls = up ? [L + 1, L] : down && !u.onTerrain ? [L - 1, L] : [L, L + 1]; for (const d of [2.5, 1.2, 4.2]) { const px = u.x + sx * d, pz = u.z + cz * d, ax = (face + turn) & 1 ? 1 : 0; const c = ax === 0 ? { i: Math.floor(px / T), j: Math.round(pz / T), ax } : { i: Math.round(px / T), j: Math.floor(pz / T), ax }; if (ax === (face & 1) && ((ax === 0 ? (c.j * T - u.z) * fz : (c.i * T - u.x) * fx) < .05)) continue; for (const l of Ls) push({ ...c, L: l }); }
    } else if (kind === 'floor') {
      const L = Math.round((y + .1) / H), a = tile(down ? .6 : 2.6), b = tile(3.8), c = tile(0); for (const l of up ? [L + 1, L] : [L, Math.ceil((y - .2) / H)]) for (const [i, j] of [a, b, c]) push({ i, j, L: l });
    } else if (kind === 'ramp') {
      const dir = (face + turn) % 4, L = Math.floor((y + 1.25) / H), [i, j] = tile(2.5), [ci, cj] = tile(0); if (down && !u.onTerrain) push({ i, j, L: L - 1, dir: (dir + 2) % 4 }); push({ i, j, L, dir }); push({ i: ci + fx, j: cj + fz, L, dir }); push({ i: ci + fx, j: cj + fz, L: L + 1, dir }); push({ i: ci, j: cj, L, dir });
    } else { const L = Math.floor((y + .75) / H), [i, j] = tile(up ? 1.2 : 2.6), [ci, cj] = tile(0); for (const l of up ? [L + 1, L] : [L, L + 1]) { push({ i, j, L: l }); push({ i: ci, j: cj, L: l }); } }
    let first = null; for (const c of cand) { const r = this.refuse(c); if (!r) return { ...c, ok: true }; first ??= { ...c, ok: false, reason: r }; if (first.reason === 'Space is taken' && r !== 'Space is taken') first = { ...c, ok: false, reason: r }; } return first;
  }
  dispose() { this.pieces.clear(); this.edges.clear(); this.anim = []; this.falling = []; }
}

/** translucent blueprint shown while building, plus the blue/white edit tiles */
export class BuildPreview {
  constructor(scene) {
    this.g = new THREE.Group(); scene.add(this.g); this.ok = ghostMaterial('#38b6ff'); this.bad = ghostMaterial('#ff4d5a'); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.ok); this.mesh.renderOrder = 5; this.g.add(this.mesh); this.mesh.visible = false; this.tiles = new THREE.Group(); this.g.add(this.tiles); this.tiles.visible = false;
    this.on = new THREE.MeshBasicMaterial({ color: '#19b2ff', transparent: true, opacity: .86, depthWrite: false, side: THREE.DoubleSide }); this.off = new THREE.MeshBasicMaterial({ color: '#f2f6fa', transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide }); this.hot = new THREE.MeshBasicMaterial({ color: '#8fe0ff', transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide }); this.rim = new THREE.MeshBasicMaterial({ color: '#0b6fc4', transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide });
    this.shape = {}; for (const k of KINDS) this.shape[k] = tileShapes(k);
  }
  show(slot, S) { if (!slot) { this.mesh.visible = false; return; } const o = S.origin(slot); this.mesh.geometry = need(`full_metal_${slot.kind}`); this.mesh.material = slot.ok ? this.ok : this.bad; this.mesh.position.set(o.x, o.y, o.z); this.mesh.rotation.y = o.yaw; this.mesh.visible = true; }
  hide() { this.mesh.visible = false; }
  /** editing overlay */
  edit(a, S, mask, hover) {
    if (!a) { this.tiles.visible = false; return; } const o = S.origin(a); this.tiles.position.set(o.x, o.y, o.z); this.tiles.rotation.y = o.yaw; this.tiles.visible = true;
    if (this.kind !== a.kind) { this.kind = a.kind; this.tiles.clear(); for (const [f, r] of this.shape[a.kind]) { const c = new THREE.Group(); c.add(new THREE.Mesh(r, this.rim), new THREE.Mesh(f, this.on)); c.children[0].renderOrder = 6; c.children[1].renderOrder = 7; this.tiles.add(c); } }
    this.tiles.children.forEach((c, n) => { c.children[1].material = n === hover ? this.hot : mask >> n & 1 ? this.on : this.off; });
  }
  dispose() { this.g.removeFromParent(); }
}
function tileShapes(kind) {
  const quad = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setIndex(pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]); return g; }, inset = (pts, k) => { const c = [0, 1, 2].map(a => pts.reduce((t, v) => t + v[a], 0) / pts.length); return pts.map(v => v.map((x, a) => c[a] + (x - c[a]) * k)); }, pair = P => [mergeGeometries([.86].flatMap(k => [quad(inset(P, k))])), quad(inset(P, .95))], out = [];
  if (kind === 'wall') for (let k = 0; k < 9; k++) { const x = (k % 3 - 1.5) * T / 3, y = Math.floor(k / 3) * H / 3, w = T / 3, h = H / 3; const f = [.14, -.14].map(z => [[x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z]]); out.push([mergeGeometries(f.map(P => quad(inset(P, .86)))), mergeGeometries(f.map(P => quad(inset(P, .95))))]); }
  else if (kind === 'floor') for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) out.push(pair([[0, .14, 0], [a * 2, .14, 0], [a * 2, .14, b * 2], [0, .14, b * 2]]));
  else if (kind === 'ramp') for (const a of [1, -1]) out.push(pair([[0, .14, -2], [a * 2, .14, -2], [a * 2, H + .14, 2], [0, H + .14, 2]]));
  else for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) out.push(pair([[0, 1.75, 0], [a * 2, .16, 0], [a * 2, .16, b * 2], [0, .16, b * 2]]));
  return out;
}
/** which edit tile a ray hits, or -1 */
export function pickTile(a, S, ox, oy, oz, dx, dy, dz) {
  const o = S.origin(a), c = Math.cos(-o.yaw), n = Math.sin(-o.yaw), px = ox - o.x, pz = oz - o.z, lx = px * c + pz * n, lz = -px * n + pz * c, ly = oy - o.y, ex = dx * c + dz * n, ez = -dx * n + dz * c;
  if (a.kind === 'wall') { const t = -lz / ez; if (!(t > 0 && t < 30)) return -1; const x = lx + ex * t + 2, y = ly + dy * t; if (x < 0 || x >= T || y < 0 || y >= H) return -1; return Math.floor(y / (H / 3)) * 3 + Math.floor(x / (T / 3)); }
  const k = a.kind === 'ramp' ? H / T : 0, y0 = a.kind === 'ramp' ? H / 2 : a.kind === 'roof' ? .8 : 0, t = (y0 + k * lz - ly) / (dy - k * ez); if (!(t > 0 && t < 30)) return -1; const x = lx + ex * t, z = lz + ez * t; if (Math.abs(x) > 2 || Math.abs(z) > 2) return -1; if (a.kind === 'ramp') return x >= 0 ? 0 : 1; return x >= 0 ? (z >= 0 ? 0 : 3) : (z >= 0 ? 1 : 2);
}
export { BUILD_COST };
