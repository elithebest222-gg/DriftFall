// What a season puts on the island: still water, a landmark on the city square, things to find, strings along the eaves and what floats through the air.
// Which models are used comes from the look of the season (src/seasons.js). Nothing of this is built while no season is on.
import { rng } from './util.js';
import { HALF } from './config.js';
import { STEP, N } from './terrain.js';

/** water that is not the sea turns into a flat sheet that can be walked on: ice, or cooled lava */
export function freeze(F, lakes, rivers) {
  F.ice = new Uint8Array(N * N); const seg = rivers.flatMap(r => r.pts.slice(1).map((p, i) => [r.pts[i], p, r.w])), near = (x, z) => { let d = 1e9; for (const [a, b, w] of seg) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - w); } return d; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (F.h[k] >= .05) continue; const x = i * STEP - HALF, z = j * STEP - HALF; if (z > 340) continue; if (lakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r + 14) || near(x, z) < 9) { F.h[k] = .05; F.ice[k] = 1; F.mask[k * 4] = F.mask[k * 4 + 1] = F.mask[k * 4 + 2] = 0; } }
}
export const iceAt = (F, x, z) => { if (!F.ice) return false; const i = Math.round((x + HALF) / STEP), j = Math.round((z + HALF) / STEP); return i >= 0 && j >= 0 && i < N && j < N && !!F.ice[j * N + i]; };

/** how much room a landmark needs on the square */
const WIDE = { sandcastle: 5, sphinx: 5.6, meteor: 6.2, firespire: 5.2, greatpumpkin: 4.6 };
export function decorate(W, LAKES) {
  const D = W.look.decor, F = W.field, P = W.props, S = W.structures, R = rng(2512), hy = (x, z) => F.height(x, z), inside = new Set(); for (const a of S.pieces.values()) if (a.kind === 'floor' || a.kind === 'slope') inside.add(a.i * 1000 + a.j); const one = (L, k) => L[k % L.length], small = D.small;
  const open = (x, z, r = 1) => { const i = Math.floor(x / 4), j = Math.floor(z / 4); if (inside.has(i * 1000 + j)) return false; let ok = true; const y = hy(x, z); W.physics.query(x - r, z - r, x + r, z + r, c => { if (c.y1 > y + .2 && c.y0 < y + 2.6) ok = false; }); return ok; };
  const at = (n, x, z, yaw = 0, o = {}) => P.add(n, x, o.y ?? hy(x, z) - (o.sink || 0), z, yaw, o);
  const spot = (x, z, r, s = 1.2, tries = 40) => { for (let k = 0; k < tries; k++) { const a = k * 2.4, q = k ? r * Math.sqrt(k / tries) : 0, u = x + Math.cos(a) * q, v = z + Math.sin(a) * q; if (hy(u, v) > 1 && F.slope(u, v) < .25 && open(u, v, s)) return [u, v]; } return null; };
  // the landmark stands on the city square with stalls around it
  const T = spot(74, -6, 26, 5) || spot(30, 100, 40, 5); if (T) {
    const w = Math.max(0, (WIDE[D.landmark] || 3) - 3); W.landmark = { x: T[0], z: T[1], y: hy(...T) }; at(D.landmark, T[0], T[1], D.landmark === 'sphinx' ? -Math.PI / 2 : 0, { scale: D.landmark === 'greattree' ? 1.05 : 1 }); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, r = 3 + w + (k % 3) * .8, x = T[0] + Math.cos(a) * r, z = T[1] + Math.sin(a) * r; if (!w || open(x, z, .5)) at(one(small, k), x, z, R() * 6); }
    for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + .4, x = T[0] + Math.cos(a) * 11, z = T[1] + Math.sin(a) * 11; if (open(x, z, 1.7)) at(one(D.stalls, k), x, z, Math.atan2(T[0] - x, T[1] - z), { tint: ['#ff5a5a', '#35c4e0', '#ffd23f'][k % 3] }); } for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, r = 7.6 + w * .3, x = T[0] + Math.cos(a) * r, z = T[1] + Math.sin(a) * r; if (open(x, z, .3)) at(one(D.posts, k), x, z, -a); }
  }
  // each named place gets a bigger piece, things to find, small things and posts
  for (const p of W.places) { const t = spot(p.x + 6, p.z + 6, p.r * .6, 1.4); if (t) { at(D.mid, t[0], t[1], R() * 6, { scale: D.mid === 'xmastree' ? 1.7 : 1, tint: '#ff5a5a' }); for (let k = 0; k < 4; k++) { const a = k * 1.7 + R(), x = t[0] + Math.cos(a) * 1.9, z = t[1] + Math.sin(a) * 1.9; if (open(x, z, .4)) at(one(small, k), x, z, R() * 6); } }
    for (let k = 0; k < 3; k++) { const a = R() * 6.28, q = spot(p.x + Math.cos(a) * p.r * .7, p.z + Math.sin(a) * p.r * .7, 14, .9); if (q) at(D.find, q[0], q[1], R() * 6.28, { scale: R.range(.9, 1.15) }); } for (let k = 0; k < 4; k++) { const a = k * 1.571 + R() * .6, q = spot(p.x + Math.cos(a) * p.r * .45, p.z + Math.sin(a) * p.r * .45, 9, .5); if (q) at(one(D.posts, k), q[0], q[1], R() * 6.28, { tint: '#ffb03a' }); } }
  for (let k = 0, n = 0; k < 1600 && n < 120; k++) { const x = R.range(-420, 420), z = R.range(-410, 410); if (hy(x, z) < 3 || F.slope(x, z) > .3 || !open(x, z, 1.2)) continue; at(one(D.wild, n), x, z, R() * 6.28, { scale: R.range(.8, 1.3), sink: .05 }); n++; }
  // the still lake: a ring of crystals or columns, and in winter a small igloo village
  if (D.lake && F.ice) for (const l of LAKES) { for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283 + R() * .3, r = l.r * R.range(.62, .82), x = l.x + Math.cos(a) * r, z = l.z + Math.sin(a) * r; if (iceAt(F, x, z) && open(x, z, 1)) at(D.lake[0], x, z, R() * 6.28, { scale: R.range(.6, 1.35), sink: .1 }); } for (const [u, v, w] of [[-9, 5, 2.3], [8, 8, -2.2], [1, -11, 0]]) { const x = l.x + u, z = l.z + v; if (D.lake[1]) at(D.lake[1], x, z, w, { sink: .03 }); W.spots.push({ x, y: .07, z, kind: 'chest', yaw: w, rare: w === 0 }); at(D.posts[0], x + Math.sin(w + .5) * 4.3, z + Math.cos(w + .5) * 4.3, 0); } at(one(D.stalls, 2), l.x + 12, l.z - 6, .8); }
  // strings along the outer walls of houses, just under the eaves
  let n = 0; if (D.eaves) for (const p of S.pieces.values()) { if (p.kind !== 'wall' || !p.world || n > 620) continue; const up = [1, -1].map(s => { const ax = p.ax, i = ax ? p.i + (s > 0 ? 0 : -1) : p.i, j = ax ? p.j : p.j + (s > 0 ? 0 : -1); return inside.has(i * 1000 + j); }); if (up[0] === up[1]) continue; const s = up[0] ? -1 : 1, o = p.o, nx = p.ax ? s : 0, nz = p.ax ? 0 : s, yaw = Math.atan2(nx, nz), door = p.geom?.includes?.('door'); if (p.L <= Math.round(hy(o.x + nx * 1.5, o.z + nz * 1.5) / 3.2) + 1) { P.add(D.eaves, o.x + nx * .3, o.y + 3.02, o.z + nz * .3, yaw, { solid: false, host: null }); n++; } if (D.door && door && R() < .8) P.add(D.door, o.x + nx * .32, o.y + 2.75, o.z + nz * .32, yaw, { solid: false }); }
}

// what drifts through the air: how many each time, start height above the eye [from, to], speed down [from, to], sideways, sprite, size [from, to], colours, glow, spin, life
const AIR = {
  snow: { n: 4, y: [4, 11], v: [-1.6, -2.6], w: .7, tile: 0, size: [.035, .085], col: [[1, 1, 1]], life: 5 },
  petals: { n: 1, y: [1, 8], v: [-.5, -1.1], w: 1.1, tile: 8, size: [.09, .16], col: [[1, .55, .75], [1, .78, .88], [1, .92, .96]], spin: 2.5, life: 6 },
  leaves: { n: 1, y: [1, 8], v: [-.6, -1.3], w: 1.3, tile: 8, size: [.11, .2], col: [[1, .45, .1], [.75, .28, .08], [1, .7, .2]], spin: 3, life: 5 },
  sparkle: { n: .5, y: [-1, 5], v: [.1, .3], w: .3, tile: 7, size: [.08, .2], col: [[1.6, 1.5, 1]], add: 1, life: 1.6 },
  motes: { n: 1.2, y: [-1.5, 5], v: [.05, .5], w: .3, tile: 0, size: [.04, .09], col: [[.4, 1.6, 2], [1.8, .5, 1.6], [1, .8, 2.2]], add: 1, life: 4 },
  embers: { n: 1.4, y: [-1.5, 3], v: [.7, 1.8], w: .6, tile: 0, size: [.03, .08], col: [[2.4, .8, .15], [2.2, .45, .08]], add: 1, life: 3 },
  dust: { n: .8, y: [-1.2, 1.5], v: [-.05, .1], w: 5, tile: 1, size: [.5, 1.3], col: [[.95, .8, .55]], a: .13, life: 2.6 },
};
/** weather of the season around the viewer */
export function weather(fx, dt, cam, W) {
  const A = AIR[W.look.weather]; if (!A) return; fx.snowT = (fx.snowT || 0) - dt; if (fx.snowT > 0) return; fx.snowT = .05 / fx.scale; const r = Math.random, rr = ([a, b]) => a + r() * (b - a); fx.airN = (fx.airN || 0) + A.n;
  for (; fx.airN >= 1; fx.airN--) { const a = r() * 6.28, d = 3 + r() * 17; fx.add({ x: cam.x + Math.cos(a) * d, y: cam.y + rr(A.y), z: cam.z + Math.sin(a) * d, vx: A.w * (.8 + r() * .7), vy: rr(A.v), vz: A.w * .25, tile: A.tile, size: rr(A.size), life: A.life, col: A.col[Math.floor(r() * A.col.length)], a: A.a ?? .9, add: A.add || 0, spin: A.spin ? (r() - .5) * 2 * A.spin : 0 }); }
}
