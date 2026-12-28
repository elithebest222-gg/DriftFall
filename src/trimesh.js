// Collisions with any 3D model: a soup of triangles in a flat grid. This is what lets people walk, climb and shoot on a map that somebody else made (ownmap.js).
// It knows the same questions as physics.js: where is the ground, where is the ceiling, what is in the way, what does a ray hit.

/** steeper than this nobody can stand: the same limit as on the hills of the island */
const STAND = .56, FLAT = .97, CELL = 4;
const P = new Float64Array(24), Q = new Float64Array(24), near = [0, 0, 0];
/** the closest point of a triangle (seen from above) to x, z: [squared distance, x, z]. 0 when the point lies inside */
function closest(ax, az, bx, bz, cx, cz, x, z) {
  const d1 = (bx - ax) * (z - az) - (bz - az) * (x - ax), d2 = (cx - bx) * (z - bz) - (cz - bz) * (x - bx), d3 = (ax - cx) * (z - cz) - (az - cz) * (x - cx); if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) { near[0] = 0; near[1] = x; near[2] = z; return near; }
  near[0] = Infinity; edge(ax, az, bx, bz, x, z); edge(bx, bz, cx, cz, x, z); edge(cx, cz, ax, az, x, z); return near;
}
function edge(ax, az, bx, bz, x, z) { const ux = bx - ax, uz = bz - az, L = ux * ux + uz * uz, t = L > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / L)) : 0, px = ax + ux * t, pz = az + uz * t, d = (px - x) ** 2 + (pz - z) ** 2; if (d < near[0]) { near[0] = d; near[1] = px; near[2] = pz; } }

export class TriMesh {
  /** pos: nine numbers for each triangle, kind: what each one is made of (index into kinds: [{ mat }]) */
  constructor(pos, kind, kinds) {
    const n = this.n = pos.length / 9 | 0; this.p = pos; this.kind = kind; this.kinds = kinds; this.nor = new Float32Array(n * 3); this.lo = new Float32Array(n * 3); this.hi = new Float32Array(n * 3); this.stamp = new Uint32Array(n); this.st = 0; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let t = 0; t < n; t++) {
      const o = t * 9, q = t * 3, ux = pos[o + 3] - pos[o], uy = pos[o + 4] - pos[o + 1], uz = pos[o + 5] - pos[o + 2], vx = pos[o + 6] - pos[o], vy = pos[o + 7] - pos[o + 1], vz = pos[o + 8] - pos[o + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; this.nor[q] = nx / L; this.nor[q + 1] = ny / L; this.nor[q + 2] = nz / L;
      for (let k = 0; k < 3; k++) { this.lo[q + k] = Math.min(pos[o + k], pos[o + 3 + k], pos[o + 6 + k]); this.hi[q + k] = Math.max(pos[o + k], pos[o + 3 + k], pos[o + 6 + k]); }
      x0 = Math.min(x0, this.lo[q]); y0 = Math.min(y0, this.lo[q + 1]); z0 = Math.min(z0, this.lo[q + 2]); x1 = Math.max(x1, this.hi[q]); y1 = Math.max(y1, this.hi[q + 1]); z1 = Math.max(z1, this.hi[q + 2]);
    }
    this.box = { x0, y0, z0, x1, y1, z1 }; const W = this.w = Math.max(1, Math.ceil((x1 - x0) / CELL + 1e-6)), H = this.h = Math.max(1, Math.ceil((z1 - z0) / CELL + 1e-6)), at = this.at = new Uint32Array(W * H + 1);
    // twice over the same list: first how many there are in every cell, then which
    for (let t = 0; t < n; t++) this.cellsOf(t, k => { at[k + 1]++; }); for (let k = 0; k < W * H; k++) at[k + 1] += at[k]; const list = this.list = new Uint32Array(at[W * H]), fill = at.slice(); this.ylo = new Float32Array(W * H).fill(Infinity); this.yhi = new Float32Array(W * H).fill(-Infinity);
    for (let t = 0; t < n; t++) this.cellsOf(t, k => { list[fill[k]++] = t; if (this.lo[t * 3 + 1] < this.ylo[k]) this.ylo[k] = this.lo[t * 3 + 1]; if (this.hi[t * 3 + 1] > this.yhi[k]) this.yhi[k] = this.hi[t * 3 + 1]; });
  }
  /** the cells a triangle touches. big ones are looked at closely, so that a long thin one does not end up everywhere */
  cellsOf(t, f) {
    const { x0, z0 } = this.box, q = t * 3, a = Math.floor((this.lo[q] - x0) / CELL), b = Math.min(this.w - 1, Math.floor((this.hi[q] - x0) / CELL)), c = Math.floor((this.lo[q + 2] - z0) / CELL), d = Math.min(this.h - 1, Math.floor((this.hi[q + 2] - z0) / CELL)), big = (b - a) * (d - c) > 3, p = this.p, o = t * 9;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { if (big) { const cx = x0 + (i + .5) * CELL, cz = z0 + (j + .5) * CELL, r = CELL / 2; let out = false; for (let e = 0; e < 3 && !out; e++) { const A = o + e * 3, B = o + (e + 1) % 3 * 3, C = o + (e + 2) % 3 * 3; let nx = p[B + 2] - p[A + 2], nz = p[A] - p[B]; const s = nx * (p[C] - p[A]) + nz * (p[C + 2] - p[A + 2]); if (Math.abs(s) < 1e-9) continue; if (s < 0) { nx = -nx; nz = -nz; } out = nx * (cx - p[A]) + nz * (cz - p[A + 2]) + r * (Math.abs(nx) + Math.abs(nz)) < 0; } if (out) continue; } f(j * this.w + i); }
  }
  /** moves everything up or down */
  lift(dy) { for (let i = 1; i < this.p.length; i += 3) this.p[i] += dy; for (let i = 1; i < this.lo.length; i += 3) { this.lo[i] += dy; this.hi[i] += dy; } for (let k = 0; k < this.ylo.length; k++) { this.ylo[k] += dy; this.yhi[k] += dy; } this.box.y0 += dy; this.box.y1 += dy; }
  each(x, z, r, f) {
    const { x0, z0 } = this.box, a = Math.max(0, Math.floor((x - r - x0) / CELL)), b = Math.min(this.w - 1, Math.floor((x + r - x0) / CELL)), c = Math.max(0, Math.floor((z - r - z0) / CELL)), d = Math.min(this.h - 1, Math.floor((z + r - z0) / CELL)); if (a > b || c > d) return; const many = a < b || c < d, st = many ? ++this.st : 0;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const k = j * this.w + i, e = this.at[k + 1]; for (let n = this.at[k]; n < e; n++) { const t = this.list[n]; if (many) { if (this.stamp[t] === st) continue; this.stamp[t] = st; } const q = t * 3; if (this.lo[q] <= x + r && this.hi[q] >= x - r && this.lo[q + 2] <= z + r && this.hi[q + 2] >= z - r) f(t, q); } }
  }
  /** height of the plane of a triangle over x, z */
  over(t, x, z) { const o = t * 9, q = t * 3; return this.p[o + 1] - (this.nor[q] * (x - this.p[o]) + this.nor[q + 2] * (z - this.p[o + 2])) / this.nor[q + 1]; }
  /** the closest point of a triangle, seen from above */
  to(t, x, z) { const o = t * 9, p = this.p; return closest(p[o], p[o + 2], p[o + 3], p[o + 5], p[o + 6], p[o + 8], x, z); }

  /** the highest place to stand between best and top. edges carry whoever is closer than r, slopes only what is right above them. sets this.hit */
  ground(x, z, top, r, best) {
    this.hit = -1; this.each(x, z, r, (t, q) => {
      const ny = Math.abs(this.nor[q + 1]); if (ny < STAND || this.hi[q + 1] <= best || this.lo[q + 1] > top) return; const c = this.to(t, x, z); if (c[0] > (ny > FLAT ? r * r : 1e-9)) return; const y = this.over(t, c[1], c[2]); if (y > best && y <= top) { best = y; this.hit = t; }
    }); return best;
  }
  /** the lowest thing above y, if it is lower than best */
  ceiling(x, z, y, r, best) { this.each(x, z, r, (t, q) => { const ny = Math.abs(this.nor[q + 1]); if (ny < .2 || this.hi[q + 1] < y || this.lo[q + 1] >= best) return; const c = this.to(t, x, z); if (c[0] > (ny > FLAT ? r * r : 1e-9)) return; const h = this.over(t, c[1], c[2]); if (h >= y && h < best) best = h; }); return best; }
  /** pushes somebody (a.x, a.z, a.r) out of everything between the heights lo and hi. returns true when something was in the way */
  resolve(a, lo, hi) {
    let moved = false; const r = a.r; this.each(a.x, a.z, r, (t, q) => {
      if (this.lo[q + 1] >= hi || this.hi[q + 1] <= lo) return; const nx = this.nor[q], ny = this.nor[q + 1], nz = this.nor[q + 2], wide = Math.abs(ny) >= STAND; if (wide) { const y = this.over(t, a.x, a.z); if (y <= lo + .25) return; }   // walking on it
      // what is left of the triangle between the two heights, seen from above
      let n = 3; const o = t * 9; for (let k = 0; k < 9; k++) P[k] = this.p[o + k]; n = cut(P, Q, n, lo, 1); n = cut(Q, P, n, hi, -1); if (n < 2) return;
      near[0] = Infinity; let inside = n > 2, sg = 0; for (let i = 0; i < n; i++) { const A = i * 3, B = (i + 1) % n * 3; edge(P[A], P[A + 2], P[B], P[B + 2], a.x, a.z); const s = (P[B] - P[A]) * (a.z - P[A + 2]) - (P[B + 2] - P[A + 2]) * (a.x - P[A]); if (Math.abs(s) > 1e-9) { if (sg && Math.sign(s) !== sg) inside = false; sg ||= Math.sign(s); } } if (!sg) inside = false; const d = Math.sqrt(near[0]);
      if (!inside) { if (d >= r) return; if (d > 1e-5) { const k = (r - d) / d; a.x += (a.x - near[1]) * k; a.z += (a.z - near[2]) * k; } else { const L = Math.hypot(nx, nz) || 1, s = this.side(t, a) / L; a.x += nx * s * r; a.z += nz * s * r; } moved = true; return; }
      if (Math.abs(ny) > .95) return;   // right under a low ceiling: that is for crouching
      if (wide) { const k = Math.min(.3, d + r) / (d || 1); a.x += (near[1] - a.x) * k; a.z += (near[2] - a.z) * k; } else { const L = Math.hypot(nx, nz), s = this.side(t, a) / L, dx = nx * s, dz = nz * s; let far = 0; for (let i = 0; i < n; i++) far = Math.max(far, (P[i * 3] - a.x) * dx + (P[i * 3 + 2] - a.z) * dz); const k = Math.min(.5, far + r); a.x += dx * k; a.z += dz * k; } moved = true;
    }); return moved;
  }
  /** which side of a triangle somebody's middle is on: 1 in front, -1 behind */
  side(t, a) { const o = t * 9, q = t * 3; return (a.x - this.p[o]) * this.nor[q] + (a.y + .9 - this.p[o + 1]) * this.nor[q + 1] + (a.z - this.p[o + 2]) * this.nor[q + 2] >= 0 ? 1 : -1; }
  /** distance to the first triangle on a ray, or Infinity. sets this.hit and this.front (the side that was hit) */
  ray(ox, oy, oz, dx, dy, dz, max) {
    this.hit = -1; const B = this.box, st = ++this.st; let t0 = 0, t1 = max; for (const [o, d, a, b] of [[ox, dx, B.x0 - .01, B.x1 + .01], [oz, dz, B.z0 - .01, B.z1 + .01], [oy, dy, B.y0 - .01, B.y1 + .01]]) { if (Math.abs(d) < 1e-9) { if (o < a || o > b) return Infinity; continue; } const p = (a - o) / d, q = (b - o) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } if (t0 > t1) return Infinity;
    let best = max, i = Math.max(0, Math.min(this.w - 1, Math.floor((ox + dx * t0 - B.x0) / CELL))), j = Math.max(0, Math.min(this.h - 1, Math.floor((oz + dz * t0 - B.z0) / CELL))), t = t0; const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ax = Math.abs(dx) > 1e-9 ? CELL / Math.abs(dx) : 1e9, az = Math.abs(dz) > 1e-9 ? CELL / Math.abs(dz) : 1e9; let tx = Math.abs(dx) > 1e-9 ? (B.x0 + (i + (dx > 0 ? 1 : 0)) * CELL - ox) / dx : 1e9, tz = Math.abs(dz) > 1e-9 ? (B.z0 + (j + (dz > 0 ? 1 : 0)) * CELL - oz) / dz : 1e9;
    while (i >= 0 && j >= 0 && i < this.w && j < this.h) {
      const e = Math.min(tx, tz, t1), k = j * this.w + i, ya = oy + dy * t, yb = oy + dy * e; if (Math.max(ya, yb) >= this.ylo[k] - .01 && Math.min(ya, yb) <= this.yhi[k] + .01) for (let n = this.at[k], m = this.at[k + 1]; n < m; n++) { const q = this.list[n]; if (this.stamp[q] === st) continue; this.stamp[q] = st; const h = this.tri(q, ox, oy, oz, dx, dy, dz, best); if (h < best) { best = h; this.hit = q; } }
      if (e >= t1 || best <= e) break; t = e; if (tx < tz) { tx += ax; i += si; } else { tz += az; j += sj; }
    }
    if (this.hit < 0) return Infinity; const q = this.hit * 3; this.front = this.nor[q] * dx + this.nor[q + 1] * dy + this.nor[q + 2] * dz < 0 ? 1 : -1; return best;
  }
  tri(t, ox, oy, oz, dx, dy, dz, best) {
    const p = this.p, o = t * 9, ax = p[o], ay = p[o + 1], az = p[o + 2], ux = p[o + 3] - ax, uy = p[o + 4] - ay, uz = p[o + 5] - az, vx = p[o + 6] - ax, vy = p[o + 7] - ay, vz = p[o + 8] - az, hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-10) return Infinity;
    const f = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = f * (sx * hx + sy * hy + sz * hz); if (u < -1e-6 || u > 1 + 1e-6) return Infinity; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = f * (dx * qx + dy * qy + dz * qz); if (v < -1e-6 || u + v > 1 + 1e-6) return Infinity; const h = f * (vx * qx + vy * qy + vz * qz); return h > 1e-5 && h < best ? h : Infinity;
  }
  /** every surface over x, z from the bottom to the top as [height, facing up?, triangle] */
  layers(x, z) { const L = []; this.each(x, z, 1e-4, (t, q) => { const ny = this.nor[q + 1]; if (Math.abs(ny) < .02 || this.to(t, x, z)[0] > 1e-9) return; L.push([this.over(t, x, z), ny > 0, t]); }); return L.length > 1 ? L.sort((a, b) => a[0] - b[0]) : L; }
  /** the places to stand over x, z: a surface that faces up with room for a person. what has another top above it lies inside of something */
  stands(x, z, room = 1.9) {
    const L = this.layers(x, z), out = []; for (let i = 0; i < L.length; i++) { const [y, up, t] = L[i]; if (!up || this.nor[t * 3 + 1] < STAND) continue; let k = i + 1; while (k < L.length && L[k][0] - y < .02 && L[k][1]) k++; if (k >= L.length || (!L[k][1] && L[k][0] - y >= room)) out.push(L[k - 1][0]); } return out;
  }
  /** the lowest of them, or the top of whatever is there, or null */
  low(x, z) { const L = this.stands(x, z); if (L.length) return L[0]; const A = this.layers(x, z); return A.length ? A.at(-1)[0] : null; }
}
/** keeps the part of a polygon above (s 1) or below (s -1) a height */
function cut(A, B, n, y, s) {
  let m = 0; for (let i = 0; i < n; i++) { const a = i * 3, b = (i + 1) % n * 3, u = (A[a + 1] - y) * s, v = (A[b + 1] - y) * s; if (u >= 0) { B[m * 3] = A[a]; B[m * 3 + 1] = A[a + 1]; B[m * 3 + 2] = A[a + 2]; m++; } if ((u >= 0) !== (v >= 0)) { const k = u / (u - v); B[m * 3] = A[a] + (A[b] - A[a]) * k; B[m * 3 + 1] = y; B[m * 3 + 2] = A[a + 2] + (A[b + 2] - A[a + 2]) * k; m++; } } return m;
}
