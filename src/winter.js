// Winterfest on the island: frozen lake and river, the great tree, a market, lights on houses, snowmen, gifts and igloos.
// Everything here is only built while the event is switched on, so the normal island never changes.
import { rng } from './util.js';
import { HALF } from './config.js';
import { STEP, N } from './terrain.js';

/** water that is not the sea freezes to a flat, walkable sheet */
export function freeze(F, lakes, rivers) {
  F.ice = new Uint8Array(N * N); const seg = rivers.flatMap(r => r.pts.slice(1).map((p, i) => [r.pts[i], p, r.w])), near = (x, z) => { let d = 1e9; for (const [a, b, w] of seg) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - w); } return d; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (F.h[k] >= .05) continue; const x = i * STEP - HALF, z = j * STEP - HALF; if (z > 236) continue; if (lakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r + 14) || near(x, z) < 9) { F.h[k] = .05; F.ice[k] = 1; } }
}
export const iceAt = (F, x, z) => { if (!F.ice) return false; const i = Math.round((x + HALF) / STEP), j = Math.round((z + HALF) / STEP); return i >= 0 && j >= 0 && i < N && j < N && !!F.ice[j * N + i]; };

export function decorate(W, LAKES) {
  const F = W.field, P = W.props, S = W.structures, R = rng(2512), hy = (x, z) => F.height(x, z), inside = new Set(); for (const a of S.pieces.values()) if (a.kind === 'floor' || a.kind === 'slope') inside.add(a.i * 1000 + a.j);
  const open = (x, z, r = 1) => { const i = Math.floor(x / 4), j = Math.floor(z / 4); if (inside.has(i * 1000 + j)) return false; let ok = true; const y = hy(x, z); W.physics.query(x - r, z - r, x + r, z + r, c => { if (c.y1 > y + .2 && c.y0 < y + 2.6) ok = false; }); return ok; };
  const at = (n, x, z, yaw = 0, o = {}) => P.add(n, x, o.y ?? hy(x, z) - (o.sink || 0), z, yaw, o);
  const spot = (x, z, r, s = 1.2, tries = 40) => { for (let k = 0; k < tries; k++) { const a = k * 2.4, q = k ? r * Math.sqrt(k / tries) : 0, u = x + Math.cos(a) * q, v = z + Math.sin(a) * q; if (hy(u, v) > 1 && F.slope(u, v) < .25 && open(u, v, s)) return [u, v]; } return null; };
  // the great tree stands on the city square with a market around it
  const T = spot(74, -6, 26, 5) || spot(30, 100, 40, 5); if (T) {
    W.tree = { x: T[0], z: T[1], y: hy(...T) }; at('greattree', T[0], T[1], 0, { scale: 1.05 }); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, r = 3 + (k % 3) * .8, x = T[0] + Math.cos(a) * r, z = T[1] + Math.sin(a) * r; at('gift' + (1 + k % 3), x, z, R() * 6); }
    for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + .4, x = T[0] + Math.cos(a) * 11, z = T[1] + Math.sin(a) * 11; if (open(x, z, 1.7)) at(k % 3 === 2 ? 'sleigh' : 'winterstall', x, z, Math.atan2(T[0] - x, T[1] - z)); } for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, x = T[0] + Math.cos(a) * 7.6, z = T[1] + Math.sin(a) * 7.6; if (open(x, z, .3)) at(k % 2 ? 'candycane' : 'lightpole', x, z, -a); }
  }
  // each named place gets a smaller tree, snowmen, gifts and light poles
  for (const p of W.places) { const t = spot(p.x + 6, p.z + 6, p.r * .6, 1.4); if (t) { at('xmastree', t[0], t[1], R() * 6, { scale: 1.7 }); for (let k = 0; k < 4; k++) { const a = k * 1.7 + R(), x = t[0] + Math.cos(a) * 1.9, z = t[1] + Math.sin(a) * 1.9; if (open(x, z, .4)) at('gift' + (1 + k % 3), x, z, R() * 6); } }
    for (let k = 0; k < 3; k++) { const a = R() * 6.28, q = spot(p.x + Math.cos(a) * p.r * .7, p.z + Math.sin(a) * p.r * .7, 14, .9); if (q) at('snowman', q[0], q[1], R() * 6.28, { scale: R.range(.9, 1.15) }); } for (let k = 0; k < 4; k++) { const a = k * 1.571 + R() * .6, q = spot(p.x + Math.cos(a) * p.r * .45, p.z + Math.sin(a) * p.r * .45, 9, .5); if (q) at(k % 2 ? 'lightpole' : 'candycane', q[0], q[1], R() * 6.28); } }
  for (let k = 0, n = 0; k < 900 && n < 60; k++) { const x = R.range(-300, 300), z = R.range(-290, 290); if (hy(x, z) < 3 || F.slope(x, z) > .3 || !open(x, z, 1.2)) continue; at(n % 5 === 0 ? 'snowfort' : n % 5 === 1 ? 'snowman' : 'snowpile', x, z, R() * 6.28, { scale: R.range(.8, 1.3), sink: .05 }); n++; }
  // the frozen lake: a ring of ice crystals and a small igloo village
  for (const l of LAKES) { for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283 + R() * .3, r = l.r * R.range(.62, .82), x = l.x + Math.cos(a) * r, z = l.z + Math.sin(a) * r; if (iceAt(F, x, z) && open(x, z, 1)) at('icespike', x, z, R() * 6.28, { scale: R.range(.6, 1.35), sink: .1 }); } for (const [u, v, w] of [[-9, 5, 2.3], [8, 8, -2.2], [1, -11, 0]]) { const x = l.x + u, z = l.z + v; at('igloo', x, z, w, { sink: .03 }); W.spots.push({ x, y: .07, z, kind: 'chest', yaw: w, rare: w === 0 }); at('lightpole', x + Math.sin(w + .5) * 4.3, z + Math.cos(w + .5) * 4.3, 0); } at('sleigh', l.x + 12, l.z - 6, .8); }
  // strings of lights and wreaths along the outer walls of houses, just under the eaves
  const D = [[1, 0], [-1, 0]]; let n = 0; for (const p of S.pieces.values()) { if (p.kind !== 'wall' || !p.world || n > 420) continue; const up = [...D].map(([s]) => { const ax = p.ax, i = ax ? p.i + (s > 0 ? 0 : -1) : p.i, j = ax ? p.j : p.j + (s > 0 ? 0 : -1); return inside.has(i * 1000 + j); }); if (up[0] === up[1]) continue; const s = up[0] ? -1 : 1, o = p.o, nx = p.ax ? s : 0, nz = p.ax ? 0 : s, yaw = Math.atan2(nx, nz), door = p.geom?.includes?.('door'); if (p.L <= Math.round(hy(o.x + nx * 1.5, o.z + nz * 1.5) / 3.2) + 1) { P.add('lights', o.x + nx * .3, o.y + 3.02, o.z + nz * .3, yaw, { solid: false, host: null }); n++; } if (door && R() < .8) P.add('wreath', o.x + nx * .32, o.y + 2.75, o.z + nz * .32, yaw, { solid: false }); }
}
/** falling snow around the viewer */
export function snowfall(fx, dt, cam, W) { fx.snowT = (fx.snowT || 0) - dt; if (fx.snowT > 0) return; fx.snowT = .05 / fx.scale; for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, r = 3 + Math.random() * 17, x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r, y = cam.y + 4 + Math.random() * 7; void W; fx.add({ x, y, z, vx: .7 + Math.random() * .6, vy: -1.6 - Math.random(), vz: .2, tile: 0, size: .035 + Math.random() * .05, life: 5, col: [1, 1, 1], a: .9 }); } }
