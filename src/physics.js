// Kinematic character physics + raycasts against boxes, slopes, cones, cylinders and a height field, in a 2D spatial hash.
// On a map that somebody made themselves there is a whole 3D model as well (this.mesh, see trimesh.js).
import { clamp } from './util.js';

const CELL = 8, SPAN = 128, OFF = SPAN / 2;            // covers +-512 m
export const BOX = 0, RAMP = 1, CONE = 2, CYL = 3, FOLD = 4;
let stamp = 1;

export class Physics {
  constructor() { this.cells = new Array(SPAN * SPAN); this.height = () => -1e3; this.slope = () => 0; this.count = 0; this.waterY = -1e3; this.mesh = null; }
  /** box: centre + half extents + yaw */
  box(x, y, z, hx, hy, hz, yaw = 0, ref = null, mat = 'stone') {
    const c = Math.cos(yaw), s = Math.sin(yaw), ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz;
    return this.add({ t: BOX, x, y, z, hx, hy, hz, c, s, y0: y - hy, y1: y + hy, x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, ref, mat, stamp: 0 });
  }
  /** box whose lower edge goes from a0 to a1 and its upper edge from b0 to b1 along its local x: gables and arches are as solid as they look, without steps. heights are absolute */
  wedge(x, z, hx, hz, yaw, a0, a1, b0, b1, ref = null, mat = 'stone') {
    const lo = Math.min(a0, a1), hi = Math.max(b0, b1), c = this.box(x, (lo + hi) / 2, z, hx, (hi - lo) / 2, hz, yaw, ref, mat); c.w = { a: (a0 + a1) / 2, k: (a1 - a0) / 2 / hx, b: (b0 + b1) / 2, q: (b1 - b0) / 2 / hx }; return c;
  }
  /** slope rising along dir (0:+Z 1:+X 2:-Z 3:-X); hw = half width across, len = run */
  ramp(x, y, z, dir, rise, hw = 2, len = 4, ref = null, mat = 'wood', th = .16) {
    const alongX = dir & 1, ex = alongX ? len / 2 : hw, ez = alongX ? hw : len / 2;
    return this.add({ t: RAMP, x, y, z, dir, rise, hw, len, th, y0: y - th, y1: y + rise, x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, ref, mat, stamp: 0 });
  }
  /** pyramid roof; mask bits = quadrants (+x+z, -x+z, -x-z, +x-z) */
  cone(x, y, z, rise, mask = 15, ref = null, mat = 'wood', half = 2) {
    return this.add({ t: CONE, x, y, z, rise, mask, half, th: .14, y0: y - .14, y1: y + rise, x0: x - half, x1: x + half, z0: z - half, z1: z + half, ref, mat, stamp: 0 });
  }
  /** square sheet folded along a diagonal: two planes [slope x, slope z, height at the centre], a applies where (dx, dz) lies on the side of n */
  fold(x, y, z, n, a, b, rise, ref = null, mat = 'wood', half = 2) { return this.add({ t: FOLD, x, y, z, n, a, b, rise, half, th: .14, y0: y - .14, y1: y + rise, x0: x - half, x1: x + half, z0: z - half, z1: z + half, ref, mat, stamp: 0 }); }
  cyl(x, y, z, r, h, ref = null, mat = 'wood') { return this.add({ t: CYL, x, y, z, r, y0: y, y1: y + h, x0: x - r, x1: x + r, z0: z - r, z1: z + r, ref, mat, stamp: 0 }); }
  cellsOf(c, f) {
    const a = clamp(Math.floor(c.x0 / CELL) + OFF, 0, SPAN - 1), b = clamp(Math.floor(c.x1 / CELL) + OFF, 0, SPAN - 1), d = clamp(Math.floor(c.z0 / CELL) + OFF, 0, SPAN - 1), e = clamp(Math.floor(c.z1 / CELL) + OFF, 0, SPAN - 1);
    for (let j = d; j <= e; j++) for (let i = a; i <= b; i++) f(j * SPAN + i);
  }
  add(c) { this.cellsOf(c, k => (this.cells[k] ??= []).push(c)); this.count++; c.live = true; return c; }
  remove(c) { if (!c.live) return; c.live = false; this.count--; this.cellsOf(c, k => { const a = this.cells[k], i = a.indexOf(c); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } }); }
  query(x0, z0, x1, z1, f) {
    const st = ++stamp, a = clamp(Math.floor(x0 / CELL) + OFF, 0, SPAN - 1), b = clamp(Math.floor(x1 / CELL) + OFF, 0, SPAN - 1), d = clamp(Math.floor(z0 / CELL) + OFF, 0, SPAN - 1), e = clamp(Math.floor(z1 / CELL) + OFF, 0, SPAN - 1);
    for (let j = d; j <= e; j++) for (let i = a; i <= b; i++) { const L = this.cells[j * SPAN + i]; if (L) for (let k = 0; k < L.length; k++) { const c = L[k]; if (c.stamp !== st) { c.stamp = st; if (c.x1 >= x0 && c.x0 <= x1 && c.z1 >= z0 && c.z0 <= z1) f(c); } } }
  }
  /** surface height of a slope/cone at x,z (clamped to its footprint when within m metres), or null */
  surf(c, x, z, m = 0) {
    if (x < c.x0 - m || x > c.x1 + m || z < c.z0 - m || z > c.z1 + m) return null;
    const px = clamp(x, c.x0, c.x1), pz = clamp(z, c.z0, c.z1);
    if (c.t === RAMP) { const u = c.dir === 0 ? pz - c.z0 : c.dir === 1 ? px - c.x0 : c.dir === 2 ? c.z1 - pz : c.x1 - px; return c.y + c.rise * u / c.len; }
    if (c.t === FOLD) { const dx = px - c.x, dz = pz - c.z, p = dx * c.n[0] + dz * c.n[1] >= 0 ? c.a : c.b; return c.y + p[2] + p[0] * dx + p[1] * dz; }
    const dx = px - c.x, dz = pz - c.z, q = dx >= 0 ? (dz >= 0 ? 1 : 8) : (dz >= 0 ? 2 : 4); if (!(c.mask & q)) return null;
    return c.y + c.rise * (1 - Math.max(Math.abs(dx), Math.abs(dz)) / c.half);
  }
  /** highest walkable surface at or below y+step */
  ground(x, z, y, step, r = .24, out) {
    let best = -1e3, ref = null; const th = this.height(x, z); if (th <= y + Math.max(step, 1.2)) best = th;
    this.query(x - r, z - r, x + r, z + r, c => {
      if (c.t === BOX) {
        if (c.y1 <= best || (c.y1 > y + step && !c.w)) return; const dx = x - c.x, dz = z - c.z, u = dx * c.c - dz * c.s, lx = Math.abs(u) - c.hx, lz = Math.abs(dx * c.s + dz * c.c) - c.hz; if (lx >= r || lz >= r) return;
        const h = c.w ? c.w.b + c.w.q * clamp(u, -c.hx, c.hx) : c.y1; if (h <= y + step && h > best) { best = h; ref = c; }
      } else if (c.t === CYL) { if (c.y1 <= y + step && c.y1 > best && Math.hypot(x - c.x, z - c.z) < c.r + r) { best = c.y1; ref = c; } }
      else { const h = this.surf(c, x, z, .12); if (h !== null && h > best && h <= y + step + .25) { best = h; ref = c; } }
    });
    let ny = 1; if (this.mesh) { const M = this.mesh, h = M.ground(x, z, y + step + .1, r, best); if (M.hit >= 0) { best = h; ref = M.kinds[M.kind[M.hit]]; ny = Math.abs(M.nor[M.hit * 3 + 1]); } }
    if (out) { out.ref = ref; out.ny = ny; } return best;
  }
  ceiling(x, z, y, r = .2) {
    let best = 1e4;
    this.query(x - r, z - r, x + r, z + r, c => {
      if (c.t === BOX) { if (c.y0 >= best || (c.y0 < y && !c.w)) return; const dx = x - c.x, dz = z - c.z, u = dx * c.c - dz * c.s; if (Math.abs(u) - c.hx >= r || Math.abs(dx * c.s + dz * c.c) - c.hz >= r) return; const h = c.w ? c.w.a + c.w.k * clamp(u, -c.hx, c.hx) : c.y0; if (h >= y && h < best) best = h; }
      else if (c.t !== CYL) { const h = this.surf(c, x, z); if (h !== null && h - c.th >= y && h - c.th < best) best = h - c.th; }
    }); return this.mesh ? this.mesh.ceiling(x, z, y, r, best) : best;
  }
  /** push a vertical capsule out of everything it overlaps sideways. returns true when blocked */
  resolve(a, step, slope) {
    let hit = false, gx = 0, gz = 0, gm = 0; const r = a.r;
    for (let it = 0; it < 3; it++) {
      let moved = false; const lo = a.y + step, hi = a.y + a.h - .005, over = a.y + a.h * .6;
      this.query(a.x - r, a.z - r, a.x + r, a.z + r, c => {
        if (c.y0 >= hi || c.y1 <= lo) return;
        if (c.t === BOX) {
          const dx = a.x - c.x, dz = a.z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c, qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez), push;
          if (d >= r) return; const y0 = c.w ? c.w.a + c.w.k * qx : c.y0; if (c.w && (y0 >= hi || c.w.b + c.w.q * qx <= lo)) return;
          if (y0 > over && hi - y0 < (slope ? .55 : .3)) {     // over the head: that is a ceiling, nothing to be pushed aside by. only the edge of an opening guides a body gently into the opening
            this.low = true; if (hi - y0 > .35 && d > 1e-6 && r - d > .12) this.deep = true; if (!it && d > 1e-6 && r - d > gm) { gm = r - d; push = Math.min(gm, .06) / d; gx = (ex * c.c + ez * c.s) * push; gz = (-ex * c.s + ez * c.c) * push; } return;
          }
          if (d > 1e-6) { push = (r - d) / d; ex *= push; ez *= push; } else { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); if (px < pz) { ex = (px + r) * (lx < 0 ? -1 : 1); ez = 0; } else { ez = (pz + r) * (lz < 0 ? -1 : 1); ex = 0; } }
          a.x += ex * c.c + ez * c.s; a.z += -ex * c.s + ez * c.c; moved = true;
        } else if (c.t === CYL) {
          let dx = a.x - c.x, dz = a.z - c.z, d = Math.hypot(dx, dz); const R = r + c.r; if (d >= R) return; if (d < 1e-6) { dx = 1; dz = 0; d = 1; } a.x = c.x + dx / d * R; a.z = c.z + dz / d * R; moved = true;
        } else {
          const h = this.surf(c, a.x, a.z, r * .5); if (h === null || h <= lo + .25 || h - c.th >= hi) return; if (h - c.th > over && hi - h + c.th < .3) { this.low = true; if (hi - h + c.th > .15) this.deep = true; return; }     // walking on it, or it is overhead
          // blocked by the slab: leave through the closest free side
          let best = 1e9, bx = 0, bz = 0; const tryOut = (dx, dz, d) => { if (d < best) { best = d; bx = dx; bz = dz; } };
          tryOut(-1, 0, a.x - c.x0 + r); tryOut(1, 0, c.x1 - a.x + r); tryOut(0, -1, a.z - c.z0 + r); tryOut(0, 1, c.z1 - a.z + r);
          if (c.t === RAMP) { const k = c.rise / c.len, up = (hi + c.th - h) / k + .01, dn = (h - lo - .24) / k + .01, ux = [0, 1, 0, -1][c.dir], uz = [1, 0, -1, 0][c.dir]; if (up > 0) tryOut(ux, uz, up); if (dn > 0) tryOut(-ux, -uz, dn); }
          a.x += bx * Math.min(best, .3); a.z += bz * Math.min(best, .3); moved = true;
        }
      });
      if (!it) { a.x += gx; a.z += gz; } if (this.mesh?.resolve(a, lo, hi)) moved = true; hit ||= moved; if (!moved) break;
    }
    return hit;
  }
  /** integrate one actor. Uses/sets x y z vx vy vz grounded, returns landing speed (0 when not landing). */
  move(a, dt) {
    const sp = Math.max(Math.hypot(a.vx, a.vz), Math.abs(a.vy)), n = Math.min(12, Math.max(1, Math.ceil(sp * dt / .24))), d = dt / n; let landed = 0; a.blocked = false; a.floor ??= {};
    for (let i = 0; i < n; i++) {
      const was = a.grounded, step = was ? .55 : .38, ox = a.x, oz = a.z, oy = a.y, vy = a.vy, mx = a.vx * d, mz = a.vz * d, slope = was && a.floor.ref && a.floor.ref.t !== BOX && a.floor.ref.t !== CYL, wide = Math.abs(mx) >= Math.abs(mz);
      // the whole way first. where that does not fit a body stops, it is never thrown out at the other end of a piece: then only along one side, then not at all
      this.stopped = false; for (let t = 0; t < 4; t++) {
        const ux = t === 0 || t === (wide ? 1 : 2) ? mx : 0, uz = t === 0 || t === (wide ? 2 : 1) ? mz : 0; if (t && t < 3 && !ux && !uz) continue; a.x = ox + ux; a.z = oz + uz; a.y = oy; a.vy = vy; this.low = this.deep = false;
        if (this.resolve(a, step, slope)) a.blocked = true; if (t) a.blocked = true;
        if (Math.hypot(a.x - ox, a.z - oz) > Math.hypot(ux, uz) + .14 || (slope && this.deep)) { this.stopped = true; if (t < 3) continue; const px = a.x, pz = a.z; a.x = ox; a.z = oz; if (!this.escape(a)) { a.x = px; a.z = pz; } }
        if (t === 3 && slope && this.stopped) this.aside(a, wide ? Math.sign(mx) : 0, wide ? 0 : Math.sign(mz));
        const h0 = this.height(a.x, a.z), hp = this.height(ox, oz), run = Math.hypot(a.x - ox, a.z - oz);
        if (run > 1e-5 && hp > -500 && h0 > a.y + .02 && a.y > hp - .6 && (h0 - Math.max(hp, a.y - .3)) / run > 1.45) { a.x = ox; a.z = oz; a.blocked = true; }      // too steep
        // a rock or a wall that pushes somebody sideways must not push them into the hill: from above the land nobody gets below it (cellars are entered through a gap in the land)
        else if (h0 > oy + .9 && hp > -500 && oy >= hp - .6) { a.x = ox; a.z = oz; a.blocked = true; }
        const y0 = a.y; a.y += a.vy * d; const g = this.ground(a.x, a.z, a.y, step, .24, a.floor);
        if (was && g < oy - .6 && Math.hypot(a.x - ox - ux, a.z - oz - uz) > .002 && this.ground(ox + ux, oz + uz, oy, step, .24) > oy - .6) { if (t < 3) continue; a.x = ox; a.z = oz; a.y = oy; a.vy = 0; break; }     // being pushed aside never pushes anybody over an edge
        if (a.vy <= 0 && a.y <= g + (was ? .5 : 0)) {
          // up a ramp until the head meets what is above it. the head may duck a little, so that half an opening over a ramp is enough
          if (t < 3 && (this.low || g > y0 + .001) && g + a.h > this.ceiling(a.x, a.z, y0 + a.h * .6, .06) + (slope ? .12 : .02) && g + a.h - this.ceiling(a.x, a.z, y0 + a.h * .6, .06) > oy + a.h - this.ceiling(ox, oz, oy + a.h * .6, .06) + .001) { this.stopped = true; continue; }
          if (!was) landed = Math.max(landed, -a.vy); a.y = g; a.vy = 0; a.grounded = true;
        } else a.grounded = false;
        if (a.vy > 0) {
          const on = a.floor.ref, tilt = on && on.t !== BOX && on.t !== CYL; if (tilt && g > a.y) a.y = g; /* running uphill the ramp comes up faster than the jump does */ const c = this.ceiling(a.x, a.z, y0 + a.h * .6);
          if (a.y + a.h > c) { if (t < 3 && c - a.h < g - (tilt ? .12 : .02) && g < oy + step) { this.stopped = true; continue; } /* no jumping into the gap between a ramp and a ceiling */ a.y = c - a.h; a.vy = 0; if (tilt && a.y < g && a.y > g - .125) { a.y = g; a.grounded = true; } }
        }
        if (!a.grounded && was) a.vy = Math.min(a.vy, 0); break;
      }
    }
    return landed;
  }
  /** running up a ramp right beside the opening above it: the body goes a little to the side, into the opening */
  aside(a, fx, fz) {
    if (!fx && !fz) return; for (const e of [.2, .4, .6]) for (const s of [1, -1]) { const x = a.x + fz * s * e, z = a.z + fx * s * e, y = this.ground(x + fx * .3, z + fz * .3, a.y, .55, .1); if (y > a.y && y < a.y + .6 && this.fits(x + fx * .3, y, z + fz * .3, a.r - .06, a.h) && this.fits(x, a.y + .001, z, a.r, a.h)) { a.x += fz * s * .06; a.z += fx * s * .06; return; } }
  }
  /** a body fits here: nothing pushes it aside and nothing is in its head */
  fits(x, y, z, r, h) { const t = this.tmp ??= {}; t.x = x; t.y = y; t.z = z; t.r = r; t.h = h; this.resolve(t, .55, true); return Math.hypot(t.x - x, t.z - z) < .05 && this.ceiling(x, z, y + h * .6, .06) >= y + h - .13; }
  /** something was closed around a body: puts it on the nearest place where it fits, with ground under the feet and nothing solid in between, if there is one */
  escape(a) {
    let best = 1e9, at = null; for (let k = 0; k < 97; k++) {
      const R = Math.ceil(k / 16) * .35, x = a.x + Math.sin(k * Math.PI / 8) * R, z = a.z + Math.cos(k * Math.PI / 8) * R, y = this.ground(x, z, a.y + .55, .55, .2); if (y < a.y - 3.5) continue;
      const s = R + Math.abs(y - a.y) * .7 + (y < a.y - 1.2 ? 5 : 0); if (s >= best || !this.fits(x, y + .001, z, a.r, a.h)) continue; const v = s + (this.clear(a.x, a.y + .5, a.z, x, y + .5, z) ? 0 : 3); if (v < best) { best = v; at = [x, y + .001, z]; }
    }
    if (!at) return false; [a.x, a.y, a.z] = at; return true;
  }
  canStand(a, h) { return this.ceiling(a.x, a.z, a.y + .9) >= a.y + h; }

  /** nearest hit along a ray, or null. opts.skip(c) may reject colliders */
  ray(ox, oy, oz, dx, dy, dz, max, skip) {
    let best = max, hit = null, nx = 0, ny = 1, nz = 0; const st = ++stamp;
    const test = c => {
      if (c.stamp === st) return; c.stamp = st; if (skip && skip(c)) return;
      if (c.t === BOX) {
        const px = ox - c.x, py = oy - c.y, pz = oz - c.z, lx = px * c.c - pz * c.s, lz = px * c.s + pz * c.c, ex = dx * c.c - dz * c.s, ez = dx * c.s + dz * c.c; let t0 = 0, t1 = best, ax = -1, sg = 1;
        for (let k = 0; k < 3; k++) { const p = k === 0 ? lx : k === 1 ? py : lz, e = k === 0 ? ex : k === 1 ? dy : ez, h = k === 0 ? c.hx : k === 1 ? c.hy : c.hz; if (Math.abs(e) < 1e-9) { if (Math.abs(p) > h) return; continue; } let a = (-h - p) / e, b = (h - p) / e, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; } if (a > t0) { t0 = a; ax = k; sg = s; } if (b < t1) t1 = b; if (t0 > t1) return; }
        if (c.w) { const W = c.w; let n = 0; for (const [p, e, s] of [[oy - W.b - W.q * lx, dy - W.q * ex, 1], [W.a + W.k * lx - oy, W.k * ex - dy, 2]]) { if (Math.abs(e) < 1e-9) { if (p > 0) return; continue; } const t = -p / e; if (e < 0) { if (t > t0) { t0 = t; ax = 3; n = s; } } else if (t < t1) t1 = t; if (t0 > t1) return; } if (ax === 3 && t0 < best) { const g = n === 1 ? -W.q : W.k, s = n === 1 ? 1 : -1, L = Math.hypot(g, 1); best = t0; hit = c; nx = g / L * c.c; nz = -g / L * c.s; ny = s / L; return; } }
        if (ax < 0 || t0 >= best) return; best = t0; hit = c; const vx = ax === 0 ? sg : 0, vz = ax === 2 ? sg : 0; ny = ax === 1 ? sg : 0; nx = vx * c.c + vz * c.s; nz = -vx * c.s + vz * c.c;
      } else if (c.t === CYL) {
        const px = ox - c.x, pz = oz - c.z, A = dx * dx + dz * dz, B = px * dx + pz * dz, C = px * px + pz * pz - c.r * c.r;
        if (A > 1e-9) { const D = B * B - A * C; if (D > 0) { const t = (-B - Math.sqrt(D)) / A, y = oy + dy * t; if (t > 0 && t < best && y > c.y0 && y < c.y1) { best = t; hit = c; nx = (px + dx * t) / c.r; nz = (pz + dz * t) / c.r; ny = 0; } } }
        if (dy < 0) { const t = (c.y1 - oy) / dy; if (t > 0 && t < best && Math.hypot(px + dx * t, pz + dz * t) < c.r) { best = t; hit = c; nx = nz = 0; ny = 1; } }
      } else {
        const plane = (gx, gz, y0, ok) => { const den = dy - gx * dx - gz * dz; if (Math.abs(den) < 1e-9) return; for (let k = 0; k < 2; k++) { const t = (y0 - (k ? c.th : 0) + gx * (ox - c.x) + gz * (oz - c.z) - oy) / den; if (t > 0 && t < best) { const x = ox + dx * t, z = oz + dz * t; if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && ok(x - c.x, z - c.z)) { best = t; hit = c; const L = Math.hypot(gx, 1, gz), f = den < 0 ? 1 : -1; nx = -gx / L * f; ny = f / L; nz = -gz / L * f; } } } };
        if (c.t === RAMP) { const k = c.rise / c.len; plane([0, k, 0, -k][c.dir], [k, 0, -k, 0][c.dir], c.y + c.rise / 2, () => true); }
        else if (c.t === FOLD) { const on = (x, z) => x * c.n[0] + z * c.n[1] >= 0; plane(c.a[0], c.a[1], c.y + c.a[2], on); plane(c.b[0], c.b[1], c.y + c.b[2], (x, z) => !on(x, z)); }
        else { const k = c.rise / c.half, q = (x, z) => c.mask & (x >= 0 ? (z >= 0 ? 1 : 8) : (z >= 0 ? 2 : 4)); plane(-k, 0, c.y + c.rise, (x, z) => x >= Math.abs(z) && q(x, z)); plane(k, 0, c.y + c.rise, (x, z) => -x >= Math.abs(z) && q(x, z)); plane(0, -k, c.y + c.rise, (x, z) => z >= Math.abs(x) && q(x, z)); plane(0, k, c.y + c.rise, (x, z) => -z >= Math.abs(x) && q(x, z)); }
      }
    };
    // walk the grid
    let i = Math.floor(ox / CELL), j = Math.floor(oz / CELL); const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, tdx = Math.abs(dx) > 1e-9 ? CELL / Math.abs(dx) : 1e9, tdz = Math.abs(dz) > 1e-9 ? CELL / Math.abs(dz) : 1e9;
    let tx = Math.abs(dx) > 1e-9 ? ((dx > 0 ? (i + 1) * CELL : i * CELL) - ox) / dx : 1e9, tz = Math.abs(dz) > 1e-9 ? ((dz > 0 ? (j + 1) * CELL : j * CELL) - oz) / dz : 1e9;
    for (let k = 0; k < 400; k++) { const a = i + OFF, b = j + OFF; if (a >= 0 && b >= 0 && a < SPAN && b < SPAN) { const L = this.cells[b * SPAN + a]; if (L) for (let q = 0; q < L.length; q++) test(L[q]); } const t = Math.min(tx, tz); if (t > best) break; if (tx < tz) { tx += tdx; i += si; } else { tz += tdz; j += sj; } }
    if (this.mesh) { const M = this.mesh, t = M.ray(ox, oy, oz, dx, dy, dz, best); if (t < best) { const q = M.hit * 3, f = M.front; best = t; hit = M.kinds[M.kind[M.hit]]; nx = M.nor[q] * f; ny = M.nor[q + 1] * f; nz = M.nor[q + 2] * f; } }
    // terrain march
    let above = oy >= this.height(ox, oz), t0 = 0;
    for (let t = 0; t < best;) {
      const x = ox + dx * t, z = oz + dz * t, y = oy + dy * t, h = this.height(x, z), gap = y - h;
      if (above && gap < 0) { let a = t0, b = t; for (let q = 0; q < 10; q++) { const m = (a + b) / 2; if (oy + dy * m > this.height(ox + dx * m, oz + dz * m)) a = m; else b = m; } if (b < best) { best = b; hit = 'terrain'; const e = .5, X = ox + dx * b, Z = oz + dz * b, gx = (this.height(X + e, Z) - this.height(X - e, Z)) / (2 * e), gz = (this.height(X, Z + e) - this.height(X, Z - e)) / (2 * e), L = Math.hypot(gx, 1, gz); nx = -gx / L; ny = 1 / L; nz = -gz / L; } break; }
      if (gap >= 0) above = true; t0 = t; if (y > 90 && dy >= 0) break; t += clamp(above ? gap * .55 : .8, .35, 12);
    }
    return hit ? { t: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best, nx, ny, nz, col: hit === 'terrain' ? null : hit, terrain: hit === 'terrain' } : null;
  }
  clear(ax, ay, az, bx, by, bz, skip) { const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz); return d < .01 || !this.ray(ax, ay, az, dx / d, dy / d, dz / d, d - .05, skip); }
}
