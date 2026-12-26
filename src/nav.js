// A* over 4 m tiles and storeys: terrain, floors, stairs/ramps, doors and player edits are all read live from the structure grid.
import { TILE as T, STOREY as H } from './config.js';
import { shapeOf } from './shapes.js';
const UX = [0, 1, 0, -1], UZ = [1, 0, -1, 0];

/** where a wall can be walked through, in its own space: 0 is the middle. null = closed */
const way = p => { if (p.world && !p.edited) return p.open === 'door' || p.open === 'garage' ? 0 : null; const s = shapeOf('wall', p.mask); return s?.def?.way === undefined ? null : s.yaw ? -s.def.way : s.def.way; };
export const passable = p => !p || way(p) !== null;
export class Nav {
  constructor(world) { this.w = world; this.S = world.structures; this.bad = new Map(); this.now = 0; this.known = new Map(); world.navDirty = (i, j) => this.touch(i, j); }
  /** something was built, edited or broken on this tile: look at it and its neighbours again */
  touch(i, j) { if (this.known.size) for (let a = i - 1; a < i + 2; a++) for (let b = j - 1; b < j + 2; b++) this.known.delete(a * 4096 + b); }
  /** somebody could not get from one tile to the next: everybody prefers another way for a while */
  mark(from, to) { if (this.bad.size > 400) for (const [k, t] of this.bad) if (t < this.now) this.bad.delete(k); this.bad.set(from + '>' + to, this.now + 45); }
  wall(i, j, d, L) { const P = this.S.pieces; return P.get(d === 0 ? `w0:${i},${L},${j + 1}` : d === 1 ? `w1:${i + 1},${L},${j}` : d === 2 ? `w0:${i},${L},${j}` : `w1:${i},${L},${j}`); }
  /** a floor to stand on at the middle of the tile */
  floor(i, L, j) { const p = this.S.pieces.get(`f:${i},${L},${j}`); return !!p && (p.world || p.mask === 15 || shapeOf('floor', p.mask)?.id !== 'corner'); }
  /** something solid that is not part of the grid sits on the tile centre */
  prop(x, y, z) { let b = false; this.w.physics.query(x - .3, z - .3, x + .3, z + .3, c => { if (!b && !c.ref?.isPiece && c.y0 < y + 1.4 && c.y1 > y + .5 && c.x0 < x + .3 && c.x1 > x - .3 && c.z0 < z + .3 && c.z1 > z - .3) b = true; }); return b; }
  /** node an actor is standing on */
  locate(x, y, z) {
    const i = Math.floor(x / T), j = Math.floor(z / T), P = this.S.pieces, L = Math.floor((y + .5) / H); for (const l of [L, L - 1]) { const v = P.get(`v:${i},${l},${j}`); if (v?.kind === 'ramp' && v.mask < 4 && y > l * H - .4 && y < l * H + H + .3) { const h = this.w.physics.surf(v.cols[0] || { t: 9, x0: 1, x1: 0 }, x, z, .4); if (h !== null && Math.abs(h - y) < .8) return this.node(i, j, 2, l, l * H, v.dir); } }
    const f = Math.round(y / H); if (this.floor(i, f, j) && Math.abs(f * H - y) < 1) return this.node(i, j, 1, f, f * H); return this.node(i, j, 0, 0, this.w.heightAt(i * T + 2, j * T + 2));
  }
  node(i, j, k, L, y, dir = 0) { return { i, j, k, L, y, dir, id: `${i},${j},${k},${L}`, x: i * T + 2, z: j * T + 2, cy: k === 2 ? y + H / 2 : y }; }
  /** every step out of n as [node, cost]. kept until something on the tile changes, because all bots together ask for the same tiles thousands of times */
  steps(n) {
    const key = n.i * 4096 + n.j; let c = this.breaks ? null : this.known.get(key), e = c?.get(n.id); if (e) return e; e = []; const out = []; for (let d = 0; d < 4; d++) { out.length = 0; this.step(n, d, out); for (const o of out) { const t = o[0]; if (n.k !== 2 && t.k !== 2 && Math.abs(t.cy - n.cy) < 2.6) { this.hit = null; o[1] += this.shut(n.x, n.cy, n.z, t.x, t.cy, t.z); o[2] = this.hit; } e.push(o); } }
    if (!this.breaks) { if (!c) this.known.set(key, c = new Map()); c.set(n.id, e); } return e;
  }
  /** fences, containers and rocks are not on the map of walls and floors. what they add to a step: a way around costs a little, a fence that has to be chopped down more, a closed one a lot */
  shut(x, y, z, X, Y, Z) {
    const d = Math.hypot(X - x, Y - y, Z - z) || 1, free = s => { const ox = s * Math.sign(Z - z) * 1.2, oz = s * Math.sign(X - x) * 1.2, h = this.w.physics.ray(x + ox, y + .75, z + oz, (X - x) / d, (Y - y) / d, (Z - z) / d, d - .05, c => c.ref?.isPiece); if (h && !s) this.hit = h.col?.ref?.isProp && h.col.ref.max <= 260 ? h.col.ref : null; return !h; };
    if (free(0)) return 0; if (free(1) || free(-1)) { this.hit = null; return 7; } return this.hit ? 26 : 90;
  }
  /** surfaces reachable by stepping out of n in direction d. doors that are not in the middle add the point where they are */
  step(n, d, out) {
    this.via = null; this.reach(n, d, out); if (this.via) for (const o of out) o[0].via = this.via;
  }
  reach(n, d, out) {
    const P = this.S.pieces, hgt = this.w.heightAt; let ey = n.y; if (n.k === 2) { if (d === n.dir) ey = n.y + H; else if (d !== (n.dir + 2) % 4) return; } const i = n.i + UX[d], j = n.j + UZ[d], ex = n.x + UX[d] * 2, ez = n.z + UZ[d] * 2, cx = i * T + 2, cz = j * T + 2; if (n.k === 0) { ey = hgt(ex, ez); if (ey < -500) return; if (Math.abs(ey - n.y) > 3.2) return; }
    const wl = this.wall(n.i, n.j, d, Math.floor((ey + .7) / H)); let extra = 0; if (wl && !passable(wl)) { if (wl.world || !this.breaks) return; extra = 14; } else if (wl) { const u = way(wl); if (Math.abs(u) > .4) this.via = { x: wl.o.x + u * Math.cos(wl.o.yaw), z: wl.o.z - u * Math.sin(wl.o.yaw), y: ey }; } const Lw = Math.floor((ey + .7) / H); let solid = false;
    const lid = this.floor(i, Math.round(ey / H), j) && Math.abs(Math.round(ey / H) * H - ey) < .85;   // a floor on top of the stairs: nobody gets down here
    for (const L of [Lw, Lw - 1]) { const v = P.get(`v:${i},${L},${j}`); if (!v) continue; const lo = L * H; if (lid && Math.abs(lo + H - ey) < .85) continue; if (v.kind === 'ramp' && v.mask < 4) { if (v.dir === d && Math.abs(lo - ey) < .8) { out.push([this.node(i, j, 2, L, lo, v.dir), 4.4 + extra]); return; } if (v.dir === (d + 2) % 4 && Math.abs(lo + H - ey) < .8) { out.push([this.node(i, j, 2, L, lo, v.dir), 4.4 + extra]); return; } if (ey > lo + H - .6 && ey < lo + H + 1.2) { out.push([this.node(i, j, 2, L, lo, v.dir), 6 + extra]); return; } /* down onto the stairs from the side or from above the lowest step */ if (ey > lo - .4 && ey < lo + H - .6) solid = true; } else if (v.kind === 'ramp') { if (ey > lo - .4 && ey < lo + H + .4) solid = true; } else if (Math.abs(lo - ey) < .9) solid = true; }
    if (solid) return; const f = Math.round(ey / H), h = hgt(cx, cz); if (this.floor(i, f, j) && Math.abs(f * H - ey) < .85) { out.push([this.node(i, j, 1, f, f * H), 4 + extra + (this.prop(cx, f * H, cz) ? 9 : 0)]); return; }
    // open air: fall to whatever is below, or climb a gentle slope
    for (let L = f - 1; L >= f - 5 && L * H > h + .3; L--) if (this.floor(i, L, j)) { const dr = ey - L * H; if (dr < 13) out.push([this.node(i, j, 1, L, L * H), 6 + dr + extra]); return; }
    if (h < -.9 || h > ey + 2.4 || ey - h > 13) return;   // a jump of 13 m does not hurt anybody
    const mid = hgt((ex + cx) / 2, (ez + cz) / 2); if (mid - ey > 1.35 || h - mid > 1.35) return; if (n.k === 0) { const m2 = hgt((ex + n.x) / 2, (ez + n.z) / 2); if (m2 - n.y > 1.35 || ey - m2 > 1.35) return; } out.push([this.node(i, j, 0, 0, h), 4 + Math.max(0, h - n.y) * .8 + extra + (h < .1 ? 6 : 0) + (this.prop(cx, h, cz) ? 9 : 0)]);
  }
  /** a last look at the way that was chosen: true when something stands across it, the next search then avoids it */
  check(P, x, y, z) {
    let found = false; for (let i = 0; i < P.length - 1 && i < 24; i++) { const w = P[i]; if (w.k === 0 && w.id !== undefined && w.from !== undefined && !P[i + 1].end) { const key = w.from + '>' + w.id; if (!(this.bad.get(key) > this.now) && !w.wall && this.shut(x, y, z, w.x, w.y, w.z) > 9) { this.bad.set(key, this.now + 90); found = true; } } x = w.x; y = w.y; z = w.z; }
    return found;
  }
  /** returns waypoints; when the goal is out of reach the path leads to the closest tile found */
  path(ax, ay, az, bx, by, bz, cap = 700) { return this.work(this.begin(ax, ay, az, bx, by, bz, cap)); }
  begin(ax, ay, az, bx, by, bz, cap = 700) { const s = this.locate(ax, ay, az), J = { x: bx, y: by, z: bz, to: this.locate(bx, by, bz).id, open: [], best: new Map(), near: s, nh: 0, it: 0, cap, done: 0 }; s.g = 0; s.f = J.nh = far(s, J); s.par = null; push(J.open, s); J.best.set(s.id, s); return J; }
  /** looks at up to n more tiles. a long way is found over several frames, so the picture never waits for it. null = not there yet */
  work(J, n = 1e9) {
    const { open, best } = J, it0 = J.it; let end = false;
    while (open.length && J.it < J.cap) {
      if (J.it - it0 >= n) { J.done = n; return null; } J.it++; const n0 = pop(open); if (n0.dead) continue; n0.dead = true; if (n0.id === J.to) { J.near = n0; end = true; break; } const q = far(n0, J); if (q < J.nh) { J.nh = q; J.near = n0; }
      for (const [t, c, wall] of this.steps(n0)) { const G = n0.g + c + (this.bad.size && this.bad.get(n0.id + '>' + t.id) > this.now ? 45 : 0), o = best.get(t.id); if (o && o.g <= G) continue; if (o) o.dead = true; const m = { ...t, g: G, f: G + far(t, J) * 1.25, par: n0, wall }; best.set(m.id, m); push(open, m); }
    }
    J.done = J.it - it0; const near = J.near, r = []; for (let n = near; n; n = n.par) { r.push({ x: n.x, y: n.cy, z: n.z, k: n.k, i: n.i, j: n.j, id: n.id, from: n.par?.id, wall: n.wall }); if (n.via && n.par) r.push({ ...n.via, k: n.k, i: n.i, j: n.j }); } r.reverse(); r.shift(); if (end) r.push({ x: J.x, y: J.y, z: J.z, k: near.k, end: true }); r.reached = end; r.cost = J.it; return r;
  }
}
const far = (n, J) => Math.hypot(n.x - J.x, n.z - J.z) + Math.abs(n.cy - J.y) * 1.4;
function push(h, n) { let i = h.length; h.push(n); while (i) { const p = (i - 1) >> 1; if (h[p].f <= n.f) break; h[i] = h[p]; i = p; } h[i] = n; }
function pop(h) { const t = h[0], n = h.pop(); if (h.length) { let i = 0; const L = h.length; for (;;) { let c = i * 2 + 1; if (c >= L) break; if (c + 1 < L && h[c + 1].f < h[c].f) c++; if (h[c].f >= n.f) break; h[i] = h[c]; i = c; } h[i] = n; } return t; }
