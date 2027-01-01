// Grid construction shared by the island's own buildings and everything players build:
// placement validation, edits, support/collapse, damage and colliders.
import * as THREE from '../vendor/three/three.module.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import { need } from './assets.js';
import { ghostMaterial, paneMaterial, U } from './materials.js';
import { TILE, STOREY, MATERIALS, BUILD_COST, HALF } from './config.js';
import { DECK, FULL, LAST, POST, RAIL, feetOf, postsOf, shapeOf, rampExit, tileAt, stepOf } from './shapes.js';
import { clamp, wrap } from './util.js';
export { FULL, LAST };

export const KINDS = ['wall', 'floor', 'ramp', 'roof'];
const T = TILE, H = STOREY, HP = Math.PI / 2, M4 = THREE.Matrix4, REACH = 2.6, GAP = 2.3;      // skirts and posts reach this far down to the ground
const EXTRA = { slope: 'floor', gable: 'wall', fill: 'wall', para: 'wall' };       // decorative island parts that hang on the same grid
const ux = [0, 1, 0, -1], uz = [1, 0, -1, 0];
export const edgeX = (i, L, j) => `x${i},${L},${j}`, edgeZ = (i, L, j) => `z${i},${L},${j}`, post = (i, L, j) => `y${i},${L},${j}`;
const m = new M4(), m2 = new M4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
const T3 = (x, y, z, yaw = 0) => new M4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, yaw), new THREE.Vector3(1, 1, 1));

/** openings of world wall modules, metres from the wall centre: [x0, x1, y0, y1] */
export const OPEN = { wall: [], win: [[-.85, .85, .95, 2.35]], win2: [[-1.55, -.35, .95, 2.35], [.35, 1.55, .95, 2.35]], door: [[-.75, .75, 0, 2.35]], shop: [[-1.75, 1.75, .5, 2.6]], garage: [[-1.7, 1.7, 0, 2.7]] };
const solid = {}; for (const k in OPEN) { // greedy vertical strips
  const R = OPEN[k], xs = [...new Set([-2, 2, ...R.flatMap(r => [r[0], r[1]])])].sort((a, b) => a - b), out = []; for (let a = 0; a + 1 < xs.length; a++) { const mid = (xs[a] + xs[a + 1]) / 2, h = R.filter(r => r[0] <= mid && r[1] >= mid).sort((u, v) => u[2] - v[2]); let y = 0; for (const r of h) { if (r[2] > y) out.push([xs[a], xs[a + 1], y, r[2]]); y = r[3]; } if (y < H) out.push([xs[a], xs[a + 1], y, H]); } solid[k] = out;
}
/** a strip with sloping edges as upright boxes */
function strips([x0, x1, a0, a1, b0, b1], box) { const n = a0 === a1 && b0 === b1 ? 1 : Math.max(1, Math.ceil((x1 - x0) / .25)); for (let i = 0; i < n; i++) { const t = (i + .5) / n, lo = a0 + (a1 - a0) * t, hi = b0 + (b1 - b0) * t; if (hi - lo > .02) box(x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n, lo, hi); } }
const BOARDS = false; /* true: a new piece goes up as a frame of logs and then board by board. false: it is whole at once and pops into place */
const FADE = .85; /* seconds from blueprint to solid */
const STAGE = 4, KIND = { wood: 0, stone: 1, metal: 2 }, frac = v => clamp(v);
/** the milky boards of every unfinished piece in four draw calls */
class Panes {
  constructor(root) { this.k = {}; const mat = paneMaterial(); for (const k of KINDS) { const g = need('pane_' + k).clone(), t = new THREE.InstancedBufferAttribute(new Float32Array(96 * 3), 3); g.setAttribute('instanceTint', t); const im = new THREE.InstancedMesh(g, mat, 96); im.count = 0; im.frustumCulled = false; im.renderOrder = 4; root.add(im); this.k[k] = { im, t }; } }
  begin() { for (const k in this.k) this.k[k].n = 0; }
  add(kind, matrix, left, flash, mat) { const K = this.k[kind]; if (!K || K.n >= 96) return; K.im.setMatrixAt(K.n, matrix); K.t.setXYZ(K.n++, left, flash, mat); }
  end() { for (const k in this.k) { const K = this.k[k]; if (K.n || K.im.count) { K.im.count = K.n; K.im.instanceMatrix.needsUpdate = K.t.needsUpdate = true; } K.im.visible = K.n > 0; } }
}
export class Structures {
  constructor(world) { this.w = world; this.pieces = new Map(); this.edges = new Map(); this.anim = []; this.falling = []; this.tick = 0; this.passive = false; this.gates = new Set(); this.panes = world.headless ? null : new Panes(world.root); }   // passive: an online client, the server decides what falls
  static key(kind, i, L, j, ax = 0) { return kind === 'wall' ? `w${ax}:${i},${L},${j}` : kind === 'floor' ? `f:${i},${L},${j}` : `v:${i},${L},${j}`; }
  get(kind, i, L, j, ax) { return this.pieces.get(Structures.key(kind, i, L, j, ax)); }
  edgeIds(a) {
    const { kind, i, L, j } = a; if (kind === 'wall') return a.ax === 0 ? [edgeX(i, L, j), edgeX(i, L + 1, j), post(i, L, j), post(i + 1, L, j)] : [edgeZ(i, L, j), edgeZ(i, L + 1, j), post(i, L, j), post(i, L, j + 1)];
    const e = [edgeX(i, L, j), edgeX(i, L, j + 1), edgeZ(i, L, j), edgeZ(i + 1, L, j)]; const u = L + 1, top = [edgeX(i, u, j + 1), edgeZ(i + 1, u, j), edgeX(i, u, j), edgeZ(i, u, j)]; if (kind === 'ramp') e.push(top[rampExit(a.mask, a.dir)]);
    else if (kind === 'roof' && a.mask) for (let n = 0; n < 4; n++) if (!(a.mask >> n & 1) && !(a.mask >> (n + 1) % 4 & 1)) e.push(top[[0, 3, 2, 1][n]]); return e;   // two corners pulled up: that side carries the next storey
  }
  /** world position of a piece origin */
  origin(a, out = {}) { out.y = a.L * H; if (a.kind === 'wall' || EXTRA[a.kind] === 'wall') { if (a.ax === 0) { out.x = a.i * T + T / 2; out.z = a.j * T; out.yaw = a.flip ? Math.PI : 0; } else { out.x = a.i * T; out.z = a.j * T + T / 2; out.yaw = a.flip ? -HP : HP; } } else { out.x = a.i * T + T / 2; out.z = a.j * T + T / 2; out.yaw = a.kind === 'ramp' ? a.dir * HP : a.kind === 'slope' ? (a.dir + 2) * HP : 0; } if (a.dy) out.y += a.dy; return out; }
  /** terrain samples along the foot of a piece */
  feet(a) { const x = a.i * T, z = a.j * T; return a.kind === 'wall' ? (a.ax === 0 ? [[x + .2, z], [x + 2, z], [x + 3.8, z]] : [[x, z + .2], [x, z + 2], [x, z + 3.8]]) : a.kind === 'ramp' ? [[[x + .3, z + .2], [x + 3.7, z + .2]], [[x + .2, z + .3], [x + .2, z + 3.7]], [[x + .3, z + 3.8], [x + 3.7, z + 3.8]], [[x + 3.8, z + .3], [x + 3.8, z + 3.7]]][a.dir] : [[x + .2, z + .2], [x + 3.8, z + .2], [x + 2, z + 2], [x + .2, z + 3.8], [x + 3.8, z + 3.8]]; }
  /** touches the terrain: buried in it, or close enough for its skirt or posts to reach down */
  grounded(a) { if (a.anchor) return true; if (EXTRA[a.kind]) return false; const y = a.L * H; return this.feet(a).some(([u, v]) => { const g = this.w.near(u, v, y); return g >= y - GAP && g < y + H + .5; }); }
  supported(a) { return this.grounded(a) || this.edgeIds(a).some(e => this.edges.get(e)?.size); }
  /** how far the foot of a piece has to be extended to meet the ground (0 = not needed) */
  drop(a) { if (a.world || a.L > 12) return 0; if (a.kind === 'wall' && this.get('wall', a.i, a.L - 1, a.j, a.ax)) return 0; const y = a.L * H; let d = 0; for (const [u, v] of this.feet(a)) { const g = y - this.w.near(u, v, y); if (g > GAP + .6) return 0; d = Math.max(d, g); } return d > .06 ? d + .1 : 0; }
  /** why a piece cannot go somewhere, or null when it can. by = the actor who wants to build it */
  refuse(a, by) {
    if (Math.abs(a.i * T) > HALF - 4 || Math.abs(a.j * T) > HALF - 4 || a.L < -2 || a.L > this.w.maxLevel) return 'Out of bounds';
    if (this.pieces.has(Structures.key(a.kind, a.i, a.L, a.j, a.ax))) return 'Space is taken'; if (this.w.buildable && !this.w.buildable(a)) return 'Out of bounds';
    const o = this.origin(a), y = o.y, h = (x, z) => this.w.near(x, z, y), mid = h(o.x, o.z); if (a.kind === 'wall' ? Math.min(...this.feet(a).map(([u, v]) => h(u, v))) > y + 1.35 : mid > y + { floor: .4, ramp: H / 2 + .3, roof: 1.1 }[a.kind]) return 'Underground';
    if (!this.supported(a)) return 'Needs support'; if (this.blocker(a, o)) return 'Blocked'; return this.shove(a, by, true);
  }
  /** something solid that must not be built through: vans and other permanent props */
  blocker(a, o) { let hit = null; const e = a.kind === 'wall' ? .12 : 1.7, hx = a.kind === 'wall' ? (a.ax ? .12 : 1.8) : e, hz = a.kind === 'wall' ? (a.ax ? 1.8 : .12) : e; this.w.physics.query(o.x - hx, o.z - hz, o.x + hx, o.z + hz, c => { if (c.ref?.solid && c.y1 > o.y + .3 && c.y0 < o.y + H - .3) hit = c.ref; }); return hit; }
  /** moves people out of the way of a new piece. test = only say whether that is possible */
  shove(a, by, test) {
    const ph = this.w.physics, y0 = a.L * H, moves = []; for (const u of this.w.actors || []) {
      if (!u.alive || u.mode === 'bus' || u.mode === 'dive' || u.mode === 'glide') continue; const r = u.r + .02;
      if (a.kind === 'wall') {
        if (u.y > y0 + H - .1 || u.y + u.h < y0) continue; const p = a.ax ? a.i * T : a.j * T, q = a.ax ? u.x - p : u.z - p, along = a.ax ? u.z - a.j * T : u.x - a.i * T; if (Math.abs(q) >= r + .1 || along < -r || along > T + r) continue;
        const s = q >= 0 ? 1 : -1, d = p + s * (r + .11), nx = a.ax ? d : u.x, nz = a.ax ? u.z : d, t = { x: nx, y: u.y, z: nz, r: u.r, h: u.h }; if (ph.resolve(t, .55) && Math.hypot(t.x - nx, t.z - nz) > .06) return 'Someone is in the way'; moves.push([u, nx, u.y, nz]);
      } else {
        const x0 = a.i * T, z0 = a.j * T; if (u.x < x0 - r * .5 || u.x > x0 + T + r * .5 || u.z < z0 - r * .5 || u.z > z0 + T + r * .5) continue; const cx = clamp(u.x, x0, x0 + T), cz = clamp(u.z, z0, z0 + T); let top;
        if (a.kind === 'floor') top = y0 + .08; else if (a.kind === 'ramp') { const f = [cz - z0, cx - x0, z0 + T - cz, x0 + T - cx][a.dir]; top = y0 + H * f / T; } else top = y0 + 1.6 * (1 - Math.max(Math.abs(cx - x0 - 2), Math.abs(cz - z0 - 2)) / 2);
        if (u.y >= top - .02 || (u.y + u.h <= top - .16 && !(u === by && a.kind === 'ramp' && u.y > y0 - .6 && top - u.y <= 3.3 && ph.ceiling(u.x, u.z, Math.max(u.y + .9, top - .2)) >= top + u.h))) continue;   // whoever builds a ramp in the own tile ends up on it, not caught under it
        if (top - u.y > (a.kind === 'floor' ? 1 : 3.3) || ph.ceiling(u.x, u.z, Math.max(u.y + .9, top - .2)) < top + u.h) return 'Someone is in the way'; moves.push([u, u.x, top + .02, u.z]);
      }
    }
    if (test) return null; for (const [u, x, y, z] of moves) { if (y > u.y) { u.lift = Math.max(-3.3, (u.lift || 0) + u.y - y); /* only for the eye: the body is up there at once, but it is drawn on its way */ u.vy = Math.max(0, u.vy); u.grounded = true; } u.x = x; u.y = y; u.z = z; } return moves;
  }
  insert(a) {
    const ex = EXTRA[a.kind]; a.key = ex ? `${a.kind}:${a.ax ?? 0}:${a.i},${a.L},${a.j}` : Structures.key(a.kind, a.i, a.L, a.j, a.ax); if (this.pieces.has(a.key)) return null;
    a.isPiece = true; a.inst = []; a.cols = []; a.props = a.props || []; this.pieces.set(a.key, a); a.eids = this.edgeIds(ex ? { ...a, kind: ex } : a); for (const e of a.eids) { let S = this.edges.get(e); if (!S) this.edges.set(e, S = new Set()); S.add(a); } this.rebuild(a); return a;
  }
  /** part of the island. o = { geom, tint, hp, mat, flip, open, w (stairs half width) } */
  world(kind, i, L, j, o) { return this.insert({ kind, i, L, j, ax: o.ax ?? 0, dir: o.dir ?? 0, mask: FULL[kind] ?? 1, max: o.hp ?? 220, hp: o.hp ?? 220, mat: o.mat ?? 'wood', world: true, ...o }); }
  place(kind, i, L, j, ax, dir, mat, owner) {
    const a = { kind, i, L, j, ax, dir, mat, owner, mask: FULL[kind], max: MATERIALS[mat].hp, hp: MATERIALS[mat].start }; if (this.refuse(a, owner)) return null; this.shove(a, owner); this.clearProps(a); const r = this.insert(a); if (!r) return null; a.t = 0; this.anim.push(a); return a;
  }
  /** online: the server says this piece exists. the client may have placed it already on its own */
  put(d) {
    const k = Structures.key(d.kind, d.i, d.L, d.j, d.ax), old = this.pieces.get(k); if (old) { if (old.kind !== d.kind) { /* a ramp and a pyramid share their place: this is not the piece that was guessed here */ const was = this.passive; this.passive = true; this.destroy(old, null, true); this.passive = was; } else { old.owner = d.owner; if (old.mat !== d.mat || old.mask !== d.mask || old.dir !== d.dir) { old.mat = d.mat; this.turn(old, d.dir, d.mask); old.max = MATERIALS[d.mat].hp; this.rebuild(old); } old.hp = Math.max(old.hp, d.hp); return old; } }
    const a = this.insert({ ...d, max: MATERIALS[d.mat].hp }); if (a && d.hp < a.max) { a.t = d.t ?? 0; this.anim.push(a); } return a;
  }
  /** small things standing where a piece goes are knocked over instead of poking through it */
  clearProps(a) { if (this.passive) return; const o = this.origin(a), wall = a.kind === 'wall', hx = wall && a.ax ? .2 : 1.9, hz = wall && !a.ax ? .2 : 1.9, hit = new Set(); this.w.physics.query(o.x - hx, o.z - hz, o.x + hx, o.z + hz, c => { const p = c.ref; if (p?.isProp && !p.dead && p.max <= 420 && !p.target && c.y1 > o.y + .15 && c.y0 < o.y + (a.kind === 'floor' ? .4 : H)) hit.add(p); }); for (const p of hit) this.w.props.destroy(p, null, true); }
  rebuild(a) {
    this.w.navDirty?.(a.i, a.j); const B = this.w.batch, ph = this.w.physics; for (const id of a.inst) B.remove(id); for (const id of a.foot || []) B.remove(id); for (const c of a.cols) ph.remove(c); a.inst = []; a.foot = []; a.cols = []; a.glow = undefined; const o = this.origin(a, a.o ??= {}), k = a.kind; m.compose(p.set(o.x, o.y, o.z), q.setFromAxisAngle(Y, o.yaw), s.set(1, a.sy || 1, 1));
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
    const E = a.shape = shapeOf(k, a.mask) || shapeOf(k, FULL[k]), full = E.id === 'full', d = a.world ? 0 : this.drop(a); if (d) this.stand(a, E, d);
    a.at = null; this.gates.delete(a); a.gate = null;
    if (full) a.inst.push(B.add(`full_${a.mat}_${k}`, m, {})); else { a.at = [new M4().makeRotationY(E.yaw)]; a.inst.push(B.add(`ed_${E.id}_${a.mat}`, m2.multiplyMatrices(m, a.at[0]), {})); }
    if (k === 'wall') {
      const flip = E.yaw ? -1 : 1, c = Math.cos(o.yaw), n = Math.sin(o.yaw), at = u => [o.x + u * flip * c, o.z - u * flip * n], box = (x0, x1, y0, y1) => { const [x, z] = at((x0 + x1) / 2), b = ph.box(x, o.y + (y0 + y1) / 2, z, (x1 - x0) / 2, (y1 - y0) / 2, .1, o.yaw, a, a.mat); a.cols.push(b); return b; };
      if (full) box(-2, 2, 0, H); else for (const [x0, x1, a0, a1, b0, b1] of E.def.area) if (a0 === a1 && b0 === b1) box(x0, x1, a0, b0); else { const [x, z] = at((x0 + x1) / 2), y = o.y, L = flip < 0 ? [a1, a0, b1, b0] : [a0, a1, b0, b1]; a.cols.push(ph.wedge(x, z, (x1 - x0) / 2, .1, o.yaw, ...L.map(v => v + y), a, a.mat)); }
      const g = !full && E.def.gate; if (g) { /* the leaf is solid while it is closed, for everybody: shots and looks do not go through it, and it opens before anybody runs into it */ a.leaf = box(g[0], g[1], 0, g[2]); a.leaf.leaf = true; a.at.push(new M4()); a.gate = { x: g[0], half: (g[1] - g[0]) / 2, open: 0, to: 0, told: 0, held: 0, srv: 0, no: null, noT: 0, tall: g[2] > 1.5, cx: o.x + (g[0] + g[1]) / 2 * flip * c, cz: o.z - (g[0] + g[1]) / 2 * flip * n, nx: n * flip, nz: c * flip }; this.swing(a, 0); if (!this.w.headless) a.inst.push(B.add(`ed_gate_${a.gate.tall ? 'tall' : 'low'}_${a.mat}`, m2.multiplyMatrices(m, a.at[1]), {})); this.gates.add(a); a.gate.to = this.caller(a); this.latch(a); }
    } else if (k === 'floor') { const y = o.y + DECK - .08; if (full) a.cols.push(ph.box(o.x, y, o.z, 2, .08, 2, 0, a, a.mat)); else { const c = Math.cos(E.yaw), n = Math.sin(E.yaw); for (const r of E.def.area) strips(r, (x0, x1, z0, z1) => { const u = (x0 + x1) / 2, v = (z0 + z1) / 2; a.cols.push(ph.box(o.x + u * c + v * n, y, o.z - u * n + v * c, (x1 - x0) / 2, .08, (z1 - z0) / 2, E.yaw, a, a.mat)); }); this.rails(a, E.def.rails, E.yaw); } }
    else if (k === 'ramp') { if (full) a.cols.push(ph.ramp(o.x, o.y, o.z, a.dir, H, 2, 4, a, a.mat)); else { const c = uz[a.dir], n = ux[a.dir]; for (const [x, z, d, y, hw, hl] of E.def.parts) { const X = o.x + x * c + z * n, Z = o.z - x * n + z * c; if (d < 0) a.cols.push(ph.box(X, o.y + y - .08, Z, a.dir & 1 ? hl : hw, .08, a.dir & 1 ? hw : hl, 0, a, a.mat)); else a.cols.push(ph.ramp(X, o.y + y, Z, (d + a.dir) % 4, H * hl / 2, hw, hl * 2, a, a.mat)); } this.rails(a, E.def.rails, o.yaw); } }
    else if (k === 'roof') { if (full) a.cols.push(ph.cone(o.x, o.y, o.z, 1.6, 15, a, a.mat)); else { const c = Math.round(Math.cos(E.yaw)), n = Math.round(Math.sin(E.yaw)), r = ([x, z, h]) => [x * c + z * n, z * c - x * n, h]; a.cols.push(ph.fold(o.x, o.y, o.z, r([1, -1, 0]), r(E.def.a), r(E.def.b), H, a, a.mat)); } }
  }
  /** the low walls where a floor or a ramp was cut, they go up with the ramp */
  rails(a, L, yaw) { const o = a.o, c = Math.cos(yaw), n = Math.sin(yaw); for (const [u, v, r, l, y0, y1] of L) a.cols.push(this.w.physics.wedge(o.x + u * c + v * n, o.z - u * n + v * c, l, RAIL.t, yaw + r, o.y + y0, o.y + y1, o.y + y0 + RAIL.h, o.y + y1 + RAIL.h, a, a.mat)); }
  /** what reaches down to lower ground: boards below a wall, but only where the wall itself comes down to its foot, and posts below the corners of everything else. they are as solid as they look */
  stand(a, E, d) {
    const B = this.w.batch, ph = this.w.physics, o = a.o, wall = a.kind === 'wall', yaw = o.yaw + E.yaw, c = Math.cos(yaw), n = Math.sin(yaw), P = wall ? feetOf(E.id).map(([u, v]) => [(u + v) / 2, 0, (v - u) / 2, .08]) : postsOf(a.kind, E.id).map(([u, v]) => [u, v, .12, .12]), one = !wall && P.length === 4;
    for (const [u, v, hx, hz] of P) { const x = o.x + u * c + v * n, z = o.z - u * n + v * c; a.cols.push(ph.box(x, o.y - d / 2, z, hx, d / 2, hz, yaw, a, a.mat)); if (!one) a.foot.push(B.add(wall ? `skirt_${a.mat}` : `post_${a.mat}`, m2.compose(new THREE.Vector3(x, o.y, z), new THREE.Quaternion().setFromAxisAngle(Y, yaw), new THREE.Vector3(wall ? hx / 2 : 1, d, 1)), {})); }
    if (one) a.foot.push(B.add(`leg_${a.mat}`, m2.compose(new THREE.Vector3(o.x, o.y, o.z), new THREE.Quaternion(), new THREE.Vector3(1, d, 1)), {}));
  }
  /** a door stands on hinges at its low x edge. u = how far it is open, -1..1 */
  swing(a, u) { const g = a.gate; g.open = u; a.at[1].makeRotationY(u * 1.75).setPosition(g.x, 0, 0).premultiply(a.at[0]); }
  /** moves every door to where caller() wants it */
  doors(dt) {
    for (const a of this.gates) {
      const g = a.gate; if (g.no) g.noT += dt; const to = g.to = this.caller(a); if (to !== g.told) { g.told = to; if (!this.passive) this.w.onGate?.(a); } const u = g.open + (to - g.open) * (1 - Math.exp(-dt * (to ? 13 : 5))); if (Math.abs(u - g.open) < 1e-3 && Math.abs(u - to) < .004) { if (!to && !a.leaf.live) this.latch(a); continue; } if (to && Math.abs(g.open) < .1 && !g.on) { g.on = true; this.w.onDoor?.(a, true); } else if (!to && g.on && Math.abs(u) < .1) { g.on = false; this.w.onDoor?.(a, false); } this.swing(a, Math.abs(u - to) < .004 ? to : u); this.latch(a); const id = a.inst[1]; if (id !== undefined) { m.compose(p.set(a.o.x, a.o.y, a.o.z), q.setFromAxisAngle(Y, a.o.yaw), s.set(1, a.sy || 1, 1)); this.w.batch.set(id, m2.multiplyMatrices(m, a.at[1])); }
    }
  }
  /** where a door should be: shut (0) or open to one side (-1, 1). Opened by hand (held) it stays open until somebody shuts it. For AI players and for whoever has "Auto open doors" on
   *  it opens by itself, away from them, and shuts again when nobody is left at it. Shut by hand it stays shut for those who stood there (no), until they have left. An online client asks the server (srv) and only guesses for its own player */
  caller(a) {
    const g = a.gate, own = this.passive; let near = false, dir = 0; for (const u of this.w.actors || []) { if (own && !u.local) continue; const x = u.x - g.cx, z = u.z - g.cz; if (!u.alive || Math.abs(u.y - a.o.y) > 1.6 || x * x + z * z > 2.1) { g.no?.delete(u); continue; } near = true; if (!dir && (u.bot || u.autoDoor) && !(g.no?.has(u) && !(u.bot && g.noT > .8))) dir = x * g.nx + z * g.nz > 0 ? 1 : -1; }
    if (own) return g.srv || (dir && (g.to || dir)); return g.held || (near && g.to) || dir;
  }
  /** somebody opens or shuts a door by hand. false: it is like that already */
  door(a, u, open) { const g = a.gate; if (!g || !!g.to === open) return false; g.to = g.held = g.srv = !open ? 0 : (u.x - g.cx) * g.nx + (u.z - g.cz) * g.nz > 0 ? 1 : -1; g.no = open ? null : this.keep(); g.noT = 0; this.latch(a); return true; }
  /** everybody: caller() takes out whoever is not at the door */
  keep() { return new Set(this.w.actors || []); }
  /** the door that somebody stands at and looks at */
  doorAt(u, dx, dz) { let best = null, near = 2.3; for (const a of this.gates) { if (Math.abs(u.y - a.o.y) > 1.6) continue; const x = a.gate.cx - u.x, z = a.gate.cz - u.z, d = Math.hypot(x, z); if (d > near || (d > .5 && (x * dx + z * dz) / d < .3)) continue; near = d; best = a; } return best; }
  /** does somebody stand where the leaf goes? */
  jammed(a) { const g = a.gate; for (const u of this.w.actors || []) { if (!u.alive || Math.abs(u.y - a.o.y) > 1.6) continue; const x = u.x - g.cx, z = u.z - g.cz; if (Math.abs(x * g.nx + z * g.nz) < .42 && Math.abs(x * g.nz - z * g.nx) < g.half + .25) return true; } return false; }
  /** the leaf of a door is only in the way while it is as good as closed, and never goes solid around a body */
  latch(a) { const c = a.leaf, shut = Math.abs(a.gate.open) < .12 && !a.gate.to && (c.live || !this.jammed(a)); if (shut !== c.live) { if (shut) this.w.physics.add(c); else this.w.physics.remove(c); } }
  /** apply an edit mask (bit set = tile kept, ramps see shapes.js). Only patterns that make a shape are accepted. Island walls turn into plain walls of their own material when edited. */
  edit(a, mask, dir = a.dir) {
    if (!(a.kind in FULL) || !shapeOf(a.kind, mask) || (a.world && a.kind === 'ramp') || (mask === a.mask && dir === a.dir) || (dir !== a.dir && a.kind !== 'ramp')) return false; if (a.world) { a.edited = true; } const old = this.turn(a, dir, mask); this.rebuild(a); a.fresh = 0; this.w.onPieceEdit?.(a); if (!this.anim.includes(a)) this.anim.push(a);
    if (old && !this.passive) { const safe = new Set(); for (const n of old) if (n !== a && !n.dead && !n.doomed) this.check(n, safe); if (!a.dead && !a.doomed) this.check(a, safe); } return true;
  }
  /** a ramp or pyramid of another shape hangs on other edges. returns the pieces that were connected to it, or null when nothing moved */
  turn(a, dir, mask) { const ids = this.edgeIds({ ...a, dir, mask }); a.dir = dir; a.mask = mask; if (ids.join() === a.eids.join()) return null; const near = new Set(); for (const e of a.eids) { const S = this.edges.get(e); if (!S) continue; S.delete(a); for (const n of S) near.add(n); if (!S.size) this.edges.delete(e); } a.eids = ids; for (const e of a.eids) { let S = this.edges.get(e); if (!S) this.edges.set(e, S = new Set()); S.add(a); } return near; }
  /** a piece gets strength back (mat empty) or is rebuilt in a better material on top of what it has left */
  mend(a, hp, mat) { if (mat && mat !== a.mat) { a.mat = mat; a.max = MATERIALS[mat].hp; a.t = 0; this.rebuild(a); } a.hp = Math.min(a.max, hp); a.fresh = .5; if (!this.anim.includes(a)) this.anim.push(a); }
  damage(a, n, by, at) {
    if (a.dead) return false; a.hp -= n; a.hitT = .3; if (!this.anim.includes(a)) this.anim.push(a); if (a.hp > 0) { this.w.onPieceHit?.(a, n, by, at); return false; }
    this.destroy(a, by); return true;
  }
  destroy(a, by, collapse) {
    if (a.dead) return; a.dead = true; this.w.navDirty?.(a.i, a.j); this.gates.delete(a); this.w.onPieceBreak?.(a, by, collapse); for (const id of a.inst) this.w.batch.remove(id); for (const id of a.foot || []) this.w.batch.remove(id); for (const c of a.cols) this.w.physics.remove(c); a.inst = []; a.foot = []; a.cols = []; this.pieces.delete(a.key); const near = new Set(); for (const e of a.eids) { const S = this.edges.get(e); if (S) { S.delete(a); for (const n of S) near.add(n); if (!S.size) this.edges.delete(e); } } this.w.navDirty?.(a.i, a.j); if (this.passive) return; for (const pr of a.props) this.w.props.destroy(pr, null, true);
    const safe = new Set(); for (const n of near) if (!n.dead && !n.doomed) this.check(n, safe);
  }
  /** flood through touching pieces; if nothing reaches the ground the whole group falls */
  check(start, safe) {
    const seen = new Set([start]), st = [start]; while (st.length) { const a = st.pop(); if (safe.has(a) || this.grounded(a)) { for (const n of seen) safe.add(n); return; } for (const e of a.eids) for (const n of this.edges.get(e) || []) if (!seen.has(n) && !n.dead) { seen.add(n); st.push(n); } }
    let k = 0; for (const a of [...seen].sort((u, v) => u.L - v.L)) { a.doomed = true; this.falling.push({ a, t: .08 + (k++) * .018 }); }
  }
  update(dt) {
    if (this.falling.length) { const f = this.falling; this.falling = []; for (const x of f) { x.t -= dt; if (x.t <= 0) this.destroy(x.a, null, true); else this.falling.push(x); } }
    this.panes?.begin(); for (let k = this.anim.length - 1; k >= 0; k--) {
      const a = this.anim[k]; if (a.dead) { this.anim.splice(k, 1); continue; } let scale = 1, sh = 0, busy = false;
      if (a.t !== undefined && a.t < MATERIALS[a.mat]?.grow) { a.t += dt; const g = MATERIALS[a.mat].grow; a.hp = Math.min(a.max, a.hp + (a.max - MATERIALS[a.mat].start) * dt / g); const u = clamp(a.t / .12); scale = .955 + .045 * (1 - (1 - u) ** 3); busy = true; }
      if (a.fresh < 1.4) { a.fresh += dt; const u = clamp(a.fresh / .12); scale = Math.min(scale, .97 + .03 * u * (2 - u)); busy = true; } if (a.hitT > 0) { a.hitT -= dt; sh = Math.sin(a.hitT * 90) * .03 * a.hitT / .3; busy = true; }
      if (a.full !== (scale === 1 && !sh)) { a.full = scale === 1 && !sh; } if (busy || a.moved) { a.moved = scale !== 1 || sh !== 0; const o = a.o, yh = a.kind === 'wall' ? o.y + H / 2 * (1 - scale) : o.y; m.compose(p.set(o.x + sh, yh, o.z + sh), q.setFromAxisAngle(Y, o.yaw), s.set(scale, scale * (a.sy || 1), scale)); a.inst.forEach((id, n) => this.w.batch.set(id, a.at ? m2.multiplyMatrices(m, a.at[n]) : m)); }
      if (this.panes) this.dress(a, busy);
      if (!busy) this.anim.splice(k, 1);
    } this.panes?.end(); if (this.gates.size) this.doors(dt);
  }
  /** a new or edited piece starts pale blue like the blueprint and turns into its material. every hit makes a piece flash red */
  dress(a, busy) {
    const B = this.w.batch, full = a.mask === FULL[a.kind], g = MATERIALS[a.mat]?.grow ?? 0, long = Math.min(STAGE, g), t = a.world || a.t === undefined || a.t >= g ? 9 : a.t, u = BOARDS ? t / long : 9, st = !full || u >= .8 ? 0 : u < .3 ? 1 : u < .55 ? 2 : 3, put = st === 1 || u > 1.2 ? 0 : frac(1 - (u - (st ? st === 2 ? .3 : .55 : .8)) * long / .22);
    if (full && a.inst.length === 1 && (!a.world || a.edited)) B.shape(a.inst[0], `full_${a.mat}_${a.kind}${st ? '_' + st : ''}`); const u2 = frac((Math.min(t, a.fresh ?? 9) - .1) / FADE), pale = (1 - u2) * (1 - u2) * (1 + 2 * u2), hit = busy && a.hitT > 0 ? frac(a.hitT / .2) : 0;
    const lit = put * .22, r = 1 + lit + hit * .7, q = (1 + lit) * (1 - hit * .72), b = (1 + lit * 1.25) * (1 - hit * .8); const now = r + q * 7 + b * 49 + pale * 343; if (a.glow !== now) { a.glow = now; for (const id of a.inst) B.glow(id, r, q, b, pale); }
    if (BOARDS && full && t < long * .8) this.panes.add(a.kind, m, frac((long * .8 - t) * 2), frac(1 - t / .3), KIND[a.mat] ?? 0);
  }
  /** a wall on side s of a tile that nobody can walk through */
  walled(i, j, L, s) { const a = s === 0 ? this.get('wall', i, L, j + 1, 0) : s === 1 ? this.get('wall', i + 1, L, j, 1) : this.get('wall', i, L, j, s === 2 ? 0 : 1); return !!a && !a.dead && (a.world && !a.edited ? a.open !== 'door' && a.open !== 'garage' : a.shape?.def?.way === undefined); }
  /**
   * Where a builder's aim puts the selected piece. u = { x, y, z, onTerrain, on: piece underfoot, by, run: moving the way they look, air: jumping }.
   * The piece goes where the crosshair points, and never further than one tile away. A wall stands on the edge of the own tile that the crosshair meets first, one storey higher when it points over
   * the top of that wall. Floors, ramps and pyramids go to the tile the crosshair is on, REACH metres in front at most. What you build behind a wall stays on your side of it, so wall + ramp lifts
   * you up behind the wall. A spot that is already built stays as it is: `taken`.
   */
  aim(kind, u, yaw, pitch, turn = 0) {
    let face = (Math.round(yaw / HP) % 4 + 4) % 4; const y = u.y, sx = Math.sin(yaw), sz = Math.cos(yaw), rise = Math.tan(clamp(pitch, -1.4, 1.4)), EYE = 1.57, down = pitch < -.6, cand = [], push = (o, over) => { cand.push({ kind, ax: 0, dir: 0, ...o, extra: !!over }); };
    const on = u.on?.kind === 'ramp' && !u.on.dead && y < (u.on.L + 1) * H + 1.6 ? u.on : null, way = on ? rampExit(on.mask, on.dir) : -1, ci = Math.floor(u.x / T), cj = Math.floor(u.z / T), own = [ci, cj];
    // the crosshair looks over the right shoulder. far(side): how far away it meets that side of the own tile
    const hx = clamp(u.x - sz * .6 - ci * T, .05, T - .05), hz = clamp(u.z + sx * .6 - cj * T, .05, T - .05), far = s => { const v = sx * ux[s] + sz * uz[s]; return v < .02 ? 99 : [T - hz, T - hx, hz, hx][s] / v; };
    if (kind === 'wall' && !turn) { const off = wrap(yaw - face * HP), next = (face + (off > 0 ? 1 : 3)) % 4; if (Math.abs(off) > .5 && far(next) < far(face) * .88) face = next; }   // into a corner: the wall that is under the crosshair
    const side = (face + turn) % 4, ahead = [ci + ux[face], cj + uz[face]], base = Math.floor((y + (u.onTerrain ? 1.3 : .9)) / H), foot = u.onTerrain ? Math.floor((y + .6) / H) : Math.round((y - .1) / H), climb = !!on && way === face, shut = climb ? this.walled(ci, cj, on.L + 1, face) : this.walled(ci, cj, base, face) || this.walled(ci, cj, Math.floor((y + .6) / H), face);   // over the top of a ramp nothing below is in the way
    const top = EYE + (on && way === side && (u.air || !u.run) ? y - base * H : 0) + rise * Math.min(far(side), 4), up = kind === 'wall' ? top > H || pitch > .66 : pitch > .4;   // over the top of the wall, or just steeply up
    // the tile under the crosshair
    let at = own; if (!shut) { const r = up ? Math.min(2.1, 1.25 / rise) : Math.min(REACH, rise < 0 ? -EYE / rise : 99), i = Math.floor((u.x + sx * r) / T), j = Math.floor((u.z + sz * r) / T), sI = i > ci ? 1 : 3, sJ = j > cj ? 0 : 2; at = [i !== ci && !this.walled(ci, cj, base, sI) ? i : ci, j !== cj && !this.walled(ci, cj, base, sJ) ? j : cj]; }
    const near = at[0] === ci && at[1] === cj, add = (c, L, dir = 0, over) => push({ i: c[0], j: c[1], L, dir }, over);
    if (kind === 'wall') {
      const edge = ([i, j]) => side === 0 ? { i, j: j + 1, ax: 0 } : side === 1 ? { i: i + 1, j, ax: 1 } : side === 2 ? { i, j, ax: 0 } : { i, j, ax: 1 };
      // running up ramps: the wall protects the next ramp instead of standing in front of it
      if (u.run && !turn && !shut && !up) for (const L of on && way === side ? [on.L + 1] : [foot, base]) { const r = this.get('ramp', ahead[0], L, ahead[1]); if (r?.kind === 'ramp' && !r.dead && r.mask === FULL.ramp && r.dir === side) { push({ ...edge(ahead), L }); break; } }
      if (!cand.length) { if (up) push({ ...edge(own), L: base + 1 }); push({ ...edge(own), L: base }); if (!up && top > H * .7) push({ ...edge(own), L: base + 1 }, true); if (!shut && !up && side === face) push({ ...edge(ahead), L: base, far: true }, true); }
    } else if (kind === 'floor') {
      const L = u.onTerrain ? base : on ? (way === face ? on.L + 1 : on.dir === (face + 2) % 4 ? on.L : Math.round(y / H)) : Math.round((y - .25) / H);
      if (up) { add(at, L + (near && on && way === face ? 0 : 1)); add(near ? ahead : own, L + 1); } else { if (down && !near && !u.onTerrain && !on && !this.get('floor', ci, L, cj)) add(own, L); /* nothing under the feet comes first */ add(at, L); if (u.onTerrain) add(at, L + 1); if (!near) { add(ahead, L); add(own, on ? Math.round((y - .25) / H) : L); } }
    } else if (kind === 'ramp') {
      if (on && side === way && !shut && y > on.L * H + .64) add([on.i + ux[side], on.j + uz[side]], on.L + 1, side); /* the next one of a stair comes when it is within reach, not while the last one is still being stepped on */ else if (on && side === (on.dir + 2) % 4 && !shut) add([on.i + ux[side], on.j + uz[side]], on.L - 1, on.dir);
      if (down && !u.onTerrain && !on) add([ci + ux[side], cj + uz[side]], foot - 1, (side + 2) % 4); if (up) { add(at, foot + 1, side); if (!near) add(own, foot + 1, side); } const L = shut && u.onTerrain ? base : foot; add(at, L, side); if (u.onTerrain) add(at, L + 1, side); if (!near) { add(ahead, L, side); add(own, L, side); }
    } else { const L = u.onTerrain ? base : on && way === face && !near ? on.L + 1 : foot; if (up) { add(at, L + 1); add(near ? ahead : own, L + 1); } else { add(at, L); if (u.onTerrain) add(at, L + 1); if (!near) { add(ahead, L); add(own, L); } } }
    if (kind !== 'wall' && near && !shut && !up && !down && side === face) add(ahead, cand.at(-1).L, cand.at(-1).dir, true), cand.at(-1).far = true;
    let first = null; for (const c of cand) {   // far: one tile on, when something of the island (never an own piece) is in the way here
      if (c.far && first?.taken) continue;
      const r = this.refuse(c, u.by); if (!r) return { ...c, ok: true }; if (r === 'Space is taken') { const old = this.get(kind, c.i, c.L, c.j, c.ax), next = cand[cand.indexOf(c) + 1]; first = { ...c, ok: false, reason: r, taken: old?.kind === kind }; if (next?.extra) continue; return first; }
      if (!first || c === cand[0]) first = { ...c, ok: false, reason: r };
    }
    // nothing holds a piece up where the crosshair points: the nearest spot that does, on the builder's own storey or above the head, so that a click or a held button still builds
    if (first?.reason === 'Needs support') for (const c of cand) { if (c.extra) continue; for (const d of [{ ...c, L: c.L - 1 }, { ...c, i: ci, j: cj }, { ...c, i: ci, j: cj, L: c.L - 1 }]) { if (kind === 'wall' && (d.i !== c.i || d.j !== c.j)) continue; if (d.L < base - (kind === 'ramp' ? 1 : 0)) continue; if (!this.refuse(d, u.by)) return { ...d, ok: true }; } }
    return first;
  }
  dispose() { this.pieces.clear(); this.edges.clear(); this.gates.clear(); this.anim = []; this.falling = []; }
}

/** translucent blueprint shown while building, plus the blue/white edit tiles */
export class BuildPreview {
  constructor(scene) {
    this.g = new THREE.Group(); scene.add(this.g); this.ok = ghostMaterial('#3f8dff'); this.bad = ghostMaterial('#ff3a48'); this.mesh = new THREE.Mesh(need('ghost_wall') /* a real shape from the start: the shaders are made ready for it while the loading picture is up */, this.ok); this.mesh.renderOrder = 5; this.g.add(this.mesh); this.mesh.visible = false; this.tiles = new THREE.Group(); this.g.add(this.tiles); this.tiles.visible = false;
    this.white = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide }); this.clock = 0; this.fade = { value: 1 }; this.glow = { value: 0 }; this.out = 0;
    // what the edit turns into, seen through: first only its depth, then its nearest surface, so that the boards behind do not show twice
    this.will = new THREE.Group(); const near = new THREE.Mesh(this.mesh.geometry, hintMaterial(this.fade)), skin = new THREE.Mesh(near.geometry, hintMaterial(this.fade)); near.material.colorWrite = false; near.renderOrder = 9; skin.renderOrder = 10; this.will.add(near, skin); this.g.add(this.will); this.will.visible = false;
    // a model of one's own is its own blueprint: one sees exactly what is going to stand there
    const one = { value: 1 }; this.okOwn = hintMaterial(one, [.10, .42, .95], .30); this.badOwn = hintMaterial(one, [.95, .10, .14], .30); this.deep = new THREE.Mesh(near.geometry, near.material); this.deep.renderOrder = 4; this.deep.visible = false; this.mesh.add(this.deep);
    // the tiles of all kinds are made once and stay: a new edit only shows them, nothing has to be prepared for the graphics chip in the middle of a fight
    this.sets = {}; for (const k of KINDS) {
      const g = new THREE.Group(), set = this.sets[k] = { g, arrows: [], tiles: tileShapes(k).map(q => { const m = new THREE.Mesh(q, tileMaterial(1, this.fade, this.glow)); m.renderOrder = 7; g.add(m); return m; }) }; g.visible = false; this.tiles.add(g);
      if (k === 'ramp') for (let n = 0; n < 3; n++) { const w = new THREE.Mesh(arrow, this.white); w.renderOrder = 8; g.add(w); set.arrows.push(w); }
    } this.set = this.sets.wall;
  }
  show(slot, S, mat) { if (!slot || slot.taken) { this.mesh.visible = false; return; } const o = S.origin(slot); const mine = need(`full_${mat || 'wood'}_${slot.kind}`), own = this.deep.visible = !!mine.userData.own; this.mesh.geometry = this.deep.geometry = own ? mine : need(`ghost_${slot.kind}`); this.mesh.material = own ? slot.ok ? this.okOwn : this.badOwn : slot.ok ? this.ok : this.bad; // the preview glides to its new place in the grid; a long way, another kind of piece or a turn is taken at once
    const M = this.mesh, now = performance.now() / 1000, k = 1 - Math.exp(-Math.min(.05, now - (this.shown || 0)) * 30); this.shown = now; const glide = M.visible && this.was === slot.kind && M.rotation.y === o.yaw && Math.hypot(o.x - M.position.x, o.y - M.position.y, o.z - M.position.z) < 7; this.was = slot.kind;
    if (glide) M.position.lerp(at.set(o.x, o.y, o.z), k); else M.position.set(o.x, o.y, o.z); M.rotation.y = o.yaw; M.visible = true; }
  hide() { this.mesh.visible = false; }
  /** the piece itself makes room for the tiles while it is being edited, only on this screen */
  veil(a) { const B = this.S?.w.batch, v = this.veiled; if (v && v !== a && B) for (const id of [...v.inst, ...(v.foot || [])]) B.hide(id, false); this.veiled = a; if (a && B) for (const id of [...a.inst, ...(a.foot || [])]) B.hide(id, true); }
  /** the shape the edit is going to have, as a model over its tiles. to = { mask, dir } or null while the tiles make no shape */
  hint(a, S, to) {
    const w = this.will; if (!to || (a.kind !== 'ramp' && a.kind !== 'roof')) { w.visible = false; return; } const E = shapeOf(a.kind, to.mask), o = S.origin(a), g = need(E.id === 'full' ? `full_${a.mat}_${a.kind}` : `ed_${E.id}_${a.mat}`);
    for (const m of w.children) m.geometry = g; w.position.set(o.x, o.y, o.z); w.rotation.y = o.yaw + (to.dir - a.dir) * HP + E.yaw; w.visible = true;
  }
  /** the edit is closed: the tiles melt away over the piece, with a flash when it has a new shape */
  close(done) { this.edit(null); if (!this.tiles.visible) return; this.len = this.out = done ? .16 : .09; this.glow.value = done ? 1 : 0; }
  /** the edit starts again: all tiles light up once */
  pulse() { for (const t of this.set.tiles) t.material.uniforms.hot.value = 1.6; }
  tick(dt) { if (this.out <= 0) return; this.out -= dt; const k = Math.max(0, this.out / this.len); this.fade.value = k * k; if (this.glow.value) this.glow.value = k; if (this.out <= 0) this.tiles.visible = this.will.visible = false; }
  /** editing overlay: a blueprint of tiles. the blue ones stay, the open ones are taken out. path (ramps only) = the stroke over the tiles, null for a plain ramp leading in direction to */
  edit(a, S, mask, hover, path, to = 0) {
    if (S) this.S = S; this.veil(a); if (!a) { this.kind = null; U.clear.value.w = 0; return; } const o = S.origin(a), flat = a.kind !== 'wall'; this.out = this.glow.value = 0; this.fade.value = 1; if (flat) U.clear.value.set(o.x, o.y, o.z, T / 2); this.tiles.position.set(o.x, o.y + layOf(a, S), o.z); this.tiles.rotation.y = o.yaw; const fresh = this.kind !== a.kind || !this.tiles.visible; this.tiles.visible = true;
    if (fresh) {
      this.kind = a.kind; for (const k of KINDS) this.sets[k].g.visible = k === a.kind; this.set = this.sets[a.kind];
      this.set.tiles.forEach((m, n) => { const u = m.material.uniforms; u.on.value = a.kind === 'ramp' ? +coverOf(n).every(q => mask >> q & 1) : mask >> n & 1; u.hot.value = 0; });
    }
    const now = performance.now() / 1000, k = 1 - Math.exp(-Math.min(.05, now - this.clock) * 38); this.clock = now;
    const cell = a.kind === 'ramp' && this.at?.on && hover >= 0 ? Math.min(2, Math.max(0, Math.floor((this.at.z + 2) / T * 3))) * 3 + Math.min(2, Math.max(0, Math.floor((this.at.x + 2) / T * 3))) : -1;
    for (let n = 0; n < this.set.tiles.length; n++) { const u = this.set.tiles[n].material.uniforms, on = a.kind === 'ramp' ? +coverOf(n).every(q => mask >> q & 1) : mask >> n & 1, hot = n === (a.kind === 'ramp' ? cell : hover) ? 1 : 0; u.on.value += (on - u.on.value) * k; u.hot.value += (hot - u.hot.value) * k; }
    if (a.kind === 'ramp') this.set.arrows.forEach((t, n) => { let x = 0, z = 0, d = to; if (path) { t.visible = n + 1 < path.length; if (!t.visible) return; const p = tileAt(path[n]), q = tileAt(path[n + 1]); x = (p[0] + q[0]) / 2; z = (p[1] + q[1]) / 2; d = stepOf(path[n], path[n + 1]); } else { t.visible = n < 2; if (d & 1) x = n ? 1 : -1; else z = n ? 1 : -1; if (d & 1) x *= .55; else z *= .55; } t.position.set(x, .05, z); t.rotation.y = d * HP; });
  }
  dispose() { U.clear.value.w = 0; this.g.removeFromParent(); for (const k of KINDS) for (const m of this.sets[k].tiles) { m.geometry.dispose(); m.material.dispose(); } for (const m of [this.ok, this.bad, this.okOwn, this.badOwn, this.white, ...this.will.children.map(c => c.material)]) m.dispose(); }
}
/** the quarters of a ramp (bits of its mask) under one of its nine tiles */
const coverOf = n => { const c = n % 3, r = Math.floor(n / 3), out = []; for (const x of c === 1 ? [0, 1] : [c === 2 ? 0 : 1]) for (const z of r === 1 ? [0, 2] : [r === 2 ? 2 : 0]) out.push(x + z); return out; };
const at = new THREE.Vector3();
/** an arrow head with a notch, flat on the ramp */
const arrow = new THREE.BufferGeometry(); arrow.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .42, -.46, 0, -.16, -.46, 0, .1, 0, 0, .68, .46, 0, -.16, .46, 0, .1], 3)); arrow.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 5, 0, 5, 4]);
/**
 * One tile of the blueprint. The corners know their place on the tile in metres, so the lines are equally thick everywhere. on: it stays (flat bright blue, a fine white line around it, small
 * corners and a plus in the middle), off: it is taken out (sand, crossed out from corner to corner), hot: the crosshair is on it. Between two tiles there is a narrow gap
 */
const tileMaterial = (on, fade, glow) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { on: { value: on }, hot: { value: 0 }, t: U.time, fade, glow },
  vertexShader: 'attribute vec4 spot;varying vec4 q;void main(){q=spot;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float on,hot,t,fade,glow;varying vec4 q;
    float line(float d,float w){return 1.-smoothstep(w,w+fwidth(d)*1.3,abs(d));}
    void main(){vec2 h=q.zw-.028,a=abs(q.xy),r=h-a;float e=min(r.x,r.y),px=fwidth(e),up=.5+.5*q.y/h.y;
    float rim=1.-smoothstep(0.,px*1.2,e-mix(.016,.034,hot)),corner=1.-smoothstep(0.,px*1.5,r.x+r.y-.055),tick=1.-smoothstep(0.,px*1.5,min(r.y+a.x,r.x+a.y)-.045);
    float plus=max(line(a.x,.005)*step(a.y,.085),line(a.y,.005)*step(a.x,.085)),cross=line((a.x/h.x-a.y/h.y)*h.x*h.y/length(h),.011);
    vec4 A=vec4(mix(vec3(.009,.27,.68),vec3(.016,.36,.79),up)+hot*vec3(.05,.13,.10),.90+.05*hot);A=mix(A,vec4(.62,.86,1.,.96),max(plus*.85,tick*.8));A=mix(A,vec4(.86,.95,1.,1.),max(rim,corner));
    vec4 B=vec4(mix(vec3(.30,.245,.165),vec3(.36,.30,.21),up)+hot*.06,.95);B=mix(B,vec4(.90,.87,.78,1.),max(max(rim,corner),cross));
    gl_FragColor=mix(B,A,on);gl_FragColor.a*=smoothstep(-px,0.,e);gl_FragColor.rgb*=1.+hot*.05*sin(t*7.);gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.80,.95,1.),glow*.75);gl_FragColor.a*=fade*mix(1.,on,glow);
    #include <colorspace_fragment>
    }`,
});
/**
 * Floors, ramps and pyramids are edited on flat tiles at their foot, under the piece itself. how high they lie over the foot: just clear of the piece, or of the ground where that comes up into it
 */
function layOf(a, S) {
  if (a.kind === 'wall') return 0; if (a.lay === undefined) { const o = S.origin(a); a.lay = a.kind === 'floor' ? .1 : .14; for (const x of [-1.95, -1, 0, 1, 1.95]) for (const z of [-1.95, -1, 0, 1, 1.95]) { const h = S.w.near(o.x + x, o.z + z, o.y) - o.y + .05; if (h < 2.1) a.lay = Math.max(a.lay, h); } } return a.lay;
}
/** blue and see-through: the piece an edit turns into */
const hintMaterial = (fade, tone = [.10, .42, .95], k = 0) => new THREE.ShaderMaterial({
  transparent: true, uniforms: { fade, tone: { value: new THREE.Vector3(...tone) }, k: { value: k } },
  vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelMatrix*vec4(position,1.);n=mat3(modelMatrix)*normal;v=cameraPosition-p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader: `uniform float fade,k;uniform vec3 tone;varying vec3 n,v;
    void main(){vec3 N=normalize(n);float rim=1.-abs(dot(N,normalize(v))),l=.62+.38*abs(N.y)+.15*N.x;gl_FragColor=vec4(tone*l+rim*rim*.35,(.26+k+.30*rim*rim)*fade);
    #include <colorspace_fragment>
    }`,
});
/** the tiles of a piece as flat shapes. spot: place on the tile in metres and half its size */
function tileShapes(kind) {
  const quad = pts => { const g = new THREE.BufferGeometry(), len = (a, b) => Math.hypot(...a.map((v, k) => v - b[k])), w = (len(pts[0], pts[1]) + len(pts[3], pts[2])) / 4, h = (len(pts[1], pts[2]) + len(pts[0], pts[3])) / 4; g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setAttribute('spot', new THREE.Float32BufferAttribute([-w, -h, w, h, w, -h, w, h, w, h, w, h, -w, h, w, h], 4)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }, out = [];
  if (kind === 'wall') for (let k = 0; k < 9; k++) { const x = (k % 3 - 1.5) * T / 3, y = Math.floor(k / 3) * H / 3, w = T / 3, h = H / 3; out.push(quad([[x, y, 0], [x + w, y, 0], [x + w, y + h, 0], [x, y + h, 0]])); }
  else if (kind === 'floor') for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) out.push(quad([[0, 0, 0], [a * 2, 0, 0], [a * 2, 0, b * 2], [0, 0, b * 2]]));
  else if (kind === 'ramp') for (let k = 0; k < 9; k++) { const x = (k % 3 - 1.5) * T / 3, j = Math.floor(k / 3), z = (j - 1.5) * T / 3, w = T / 3; out.push(quad([[x, 0, z], [x + w, 0, z], [x + w, 0, z + w], [x, 0, z + w]])); }
  else for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) out.push(quad([[0, 0, 0], [a * 2, 0, 0], [a * 2, 0, b * 2], [0, 0, b * 2]]));
  return out;
}
/** which edit tile a ray hits, or -1. at = also the place in the plane of the piece, in its own space (walls: x and height), even next to the piece */
export function pickTile(a, S, ox, oy, oz, dx, dy, dz, dist, at) {
  if (at) at.on = false; const o = S.origin(a), c = Math.cos(-o.yaw), n = Math.sin(-o.yaw), px = ox - o.x, pz = oz - o.z, lx = px * c + pz * n, lz = -px * n + pz * c, ly = oy - o.y, ex = dx * c + dz * n, ez = -dx * n + dz * c, wall = a.kind === 'wall';
  const t = wall ? -lz / ez : (layOf(a, S) - ly) / dy; if (!(t > 0 && t < 30)) return -1; const x = lx + ex * t, z = wall ? ly + dy * t : lz + ez * t; if (at) { at.x = x; at.z = z; at.on = true; } const m = tileOf(a.kind, x, z); return dist && m >= 0 ? t : m;
}
/** the edit tile at a place in the plane of a piece, or -1 */
export function tileOf(kind, x, z) {
  if (kind === 'wall') return x < -2 || x >= 2 || z < 0 || z >= H ? -1 : Math.floor(z / (H / 3)) * 3 + Math.floor((x + 2) / (T / 3)); if (Math.abs(x) > 2 || Math.abs(z) > 2) return -1;
  return kind === 'ramp' ? (x >= 0 ? 0 : 1) + (z >= 0 ? 2 : 0) : x >= 0 ? (z >= 0 ? 0 : 3) : (z >= 0 ? 1 : 2);
}
export { BUILD_COST };
