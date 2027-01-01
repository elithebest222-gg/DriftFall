// Models of everything the edit tiles can make: walls with doors, windows, arches and slopes, cut floors, folded pyramids, turning ramps.
// The outlines come from shapes.js, the same table that places the colliders. Boards, blocks and panels are cut to fit them.
import { Matrix4 } from '../../vendor/three/three.module.js';
import { TILE as T, STOREY as H } from '../config.js';
import { FLOORS, RAIL, RAMPS, ROOFS, WALLS, edges, mid, strip, tidy } from '../shapes.js';

const F = T / 2, th = .1, W = .16, OUT = .012;
/** part of a convex polygon where a * u + b * v <= c */
function clip(P, a, b, c) { const R = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], d = a * p[0] + b * p[1] - c, e = a * q[0] + b * q[1] - c; if (d <= 1e-9) R.push(p); if ((d < -1e-9 && e > 1e-9) || (d > 1e-9 && e < -1e-9)) { const t = d / (d - e); R.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return R; }
const cut = (P, x0, x1, y0, y1) => clip(clip(clip(clip(P, 1, 0, x1), -1, 0, -x0), 0, 1, y1), 0, -1, -y0);
const size = P => { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return Math.abs(s) / 2; };
/** a convex polygon with thickness: at(u, v, 0 | 1) gives the point on either side. caps = only the two faces */
function prism(l, P, at, k, caps) {
  P = tidy(P); if (P.length < 3 || size(P) < 6e-4) return; const A = P.map(p => at(p[0], p[1], 0)), B = P.map(p => at(p[0], p[1], 1)), n = P.length, c = [0, 1, 2].map(i => (A.reduce((s, p) => s + p[i], 0) + B.reduce((s, p) => s + p[i], 0)) / n / 2);
  const face = Q => { const [a, b, d] = Q, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], o = x * (a[0] - c[0]) + y * (a[1] - c[1]) + z * (a[2] - c[2]); if (o < 0) Q = [...Q].reverse(); for (let i = 1; i + 1 < Q.length; i++) l.tri(Q[0], Q[i], Q[i + 1], k); };
  face(A); face(B); if (!caps) for (let i = 0; i < n; i++) { const j = (i + 1) % n; face([A[i], A[j], B[j], B[i]]); }
}
/** a rail along an edge, inside the strip it belongs to and a hair proud of it */
function rail({ a, b, n, P }, w) {
  let R = [[a[0] - n[0] * OUT, a[1] - n[1] * OUT], [b[0] - n[0] * OUT, b[1] - n[1] * OUT], [b[0] + n[0] * w, b[1] + n[1] * w], [a[0] + n[0] * w, a[1] + n[1] * w]]; const c = mid(P);
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; let e = [q[1] - p[1], p[0] - q[0]]; if ((c[0] - p[0]) * e[0] + (c[1] - p[1]) * e[1] > 0) e = [-e[0], -e[1]]; const L = Math.hypot(...e); if (L < 1e-6) continue; e = [e[0] / L, e[1] / L]; if (e[0] * n[0] + e[1] * n[1] < -.999 && Math.abs((a[0] - p[0]) * e[0] + (a[1] - p[1]) * e[1]) < 1e-3) continue; R = clip(R, e[0], e[1], p[0] * e[0] + p[1] * e[1]); } return R;
}
/** a round log along an edge, inside the area */
const timber = (l, { a, b, n }, at, k, r = .1) => l.beam(at(a[0] + n[0] * .09, a[1] + n[1] * .09), at(b[0] + n[0] * .09, b[1] + n[1] * .09), r, r, 6, k);
/** a hewn board: the part of P between u0 and u1 (u = x * p[0] + z * p[1]), thicker in the middle. skin(e, s) = how far side s is out at the edge (e = 0) and at the ridge (1) */
function hewn(l, P, x, z, u0, u1, i, put, k) {
  const q = u0 + (u1 - u0) * (.36 + .28 * ((i * 7 + 38) % 5) / 4); for (const [lo, hi, e, f] of [[u0, q, 0, 1], [q, u1, 1, 0]]) { const R = clip(clip(P, x, z, hi), -x, -z, -lo); prism(l, R, (u, v, s) => put(u, v, s, e + (f - e) * Math.max(0, Math.min(1, ((u * x + v * z) - lo) / (hi - lo)))), k, true); }
}
const upright = (h, o = 0) => (u, v, s) => [u, v, o + (s ? h : -h)];

function wall(l, m, p, area) {
  const K = [p.a, p.b, p.c], S = area.map(strip), E = edges(area);
  if (m === 'wood') {
    const s = T / 9; for (let i = 0; i < 9; i++) for (const P of S) hewn(l, P, 1, 0, -F + i * s + .012, -F + (i + 1) * s - .012, i, (u, v, q, e) => [u, v, (q ? 1 : -1) * th * (.5 + .42 * e)], K[(i * 2) % 3]);
    for (const P of S) prism(l, P, upright(th * .3), p.dark, true); for (const e of E) timber(l, e, (u, v) => [u, v, 0], p.frame);
  } else if (m === 'stone') {
    const s = H / 6, w = T / 3; for (const P of S) prism(l, P, upright(th * .7), p.dark, true);
    for (let r = 0; r < 6; r++) for (let i = -1; i < 3; i++) { const o = r & 1 ? .5 : 0, h = th * (.93 + ((r * 3 + i * 5 + 9) % 3) * .035); for (const P of S) prism(l, cut(P, -F + (i + o) * w + .015, -F + (i + 1 + o) * w - .015, r * s + .015, (r + 1) * s - .015), upright(h), K[(r * 2 + i + 4) % 3]); }
    for (const e of E) { const c = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]; if (Math.abs(c[0]) < F - .01 && c[1] > .01 && c[1] < H - .01) prism(l, rail(e, .13), upright(th * 1.06), p.c); }
  } else {
    for (const P of S) prism(l, P, upright(th * .65), p.b); for (const x of [-F / 3, F / 3]) for (const P of S) prism(l, cut(P, x - .05, x + .05, 0, H), upright(th * .98), p.dark); for (const e of E) prism(l, rail(e, .11), upright(th), p.dark);
    area.forEach(([x0, x1, a0, a1, b0, b1], n) => { if (x1 - x0 < .5) return; const q = strip([x0, x1, a0 + .24, a1 + .24, b0 - .24, b1 - .24]); if (b0 - a0 < .55 && b1 - a1 < .55) return; for (let i = 0; i < 3; i++) { const c = (i - 1) * T / 3, Q = clip(cut(q, Math.max(x0 + .2, c - .36), Math.min(x1 - .2, c + .36), .24, H - .24), 0, -1, 0); if (b1 - .24 < a1 + .24) { const lim = clip(Q, -(b1 - b0) / (x1 - x0), 1, b0 - .24 - x0 * (b1 - b0) / (x1 - x0)); if (size(lim) > .08) prism(l, lim, upright(th * .85), (i + n) & 1 ? p.a : p.c); } else if (size(Q) > .08) prism(l, Q, upright(th * .85), (i + n) & 1 ? p.a : p.c); } });
  }
}
/** walkable sheet of flat faces { P: polygon in x and z, h: [slope x, slope z, height at 0, 0], g: uphill or running direction, rim: edges that get a rail below } */
function sheet(l, m, p, faces) {
  const K = [p.a, p.b, p.c], hh = .08, step = m === 'metal' ? 1 : .5; for (const { P, h, g, rim } of faces) {
    const L = Math.hypot(...g), x = g[0] / L, z = g[1] / L, D = P.map(q => q[0] * x + q[1] * z), C = P.map(q => q[0] * z - q[1] * x), y = (u, v) => h[2] + h[0] * u + h[1] * v, at = (lo, hi) => (u, v, s) => [u, y(u, v) + (s ? hi : lo), v], k = L > 1.2 ? step * Math.SQRT2 * .75 : step;
    for (let i = Math.floor(Math.min(...D) / k + 1e-6); i * k < Math.max(...D) - 1e-6; i++) { const R = clip(clip(P, x, z, (i + 1) * k - .0175), -x, -z, -i * k - .0175), c = K[((i % 3) + 3) % 3]; if (R.length < 3) continue; if (m === 'wood') { hewn(l, P, x, z, i * k + .014, (i + 1) * k - .014, i, (u, v, s, e) => [u, y(u, v) + (s ? .014 + .032 * e : -.07 - .03 * e), v], c); continue; } if (m !== 'stone') { prism(l, R, at(-hh * 1.05, hh * .45), c); continue; } const w = T / 3, o = i & 1 ? w / 2 : 0; for (let j = Math.floor((Math.min(...C) - o) / w); j * w + o < Math.max(...C) - 1e-6; j++) prism(l, clip(clip(R, z, -x, (j + 1) * w + o - .015), -z, x, -j * w - o - .015), at(-hh * 1.05, hh * .45), K[(((i + j * 2) % 3) + 3) % 3]); }
    prism(l, P, at(-hh * .9, hh * .1), p.dark, true);   // no light through the joints
    for (const e of rim) if (m === 'wood') timber(l, e, (u, v) => [u, y(u, v) - .045, v], p.frame); else prism(l, rail(e, W), at(-hh * 2.1, -hh * .15), p.dark);
  }
}
const poly = (P, skip = []) => P.map((a, i) => { const b = P[(i + 1) % P.length], c = mid(P); let n = [b[1] - a[1], a[0] - b[0]]; const L = Math.hypot(...n); n = [n[0] / L, n[1] / L]; if ((c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1] < 0) n = [-n[0], -n[1]]; return { a, b, n, P }; }).filter((_, i) => !skip.includes(i));

const floor = (l, m, p, { area, rails }) => { const E = edges(area); sheet(l, m, p, area.map((r, i) => ({ P: strip(r), h: [0, 0, 0], g: [0, 1], rim: i ? [] : E }))); for (const r of rails) parapet(l, m, p, r); };
/** the low wall along an edge where a floor or a ramp was cut. on a ramp its boards stay upright and slide up with it */
function parapet(l, m, p, [x, z, yaw, L, y0, y1]) {
  l.at(x, (y0 + y1) / 2, z, { ry: yaw }, () => { l.m.multiply(new Matrix4().makeShear((y1 - y0) / 2 / L, 0, 0, 0, 0, 0)); slats(l, m, p, L); });
}
function slats(l, m, p, L) {
  const h = RAIL.h, t = RAIL.t, k = [p.a, p.b, p.c], box = (u, y, w, b, d, q) => l.box(u, y, 0, w, b, d, q), N = Math.max(1, Math.round(L * 2 / (m === 'wood' ? .45 : m === 'stone' ? .9 : 1.1))), w = L * 2 / N;
  if (m === 'stone') { box(0, h / 2, L * 2, h, t * 1.5, p.dark); for (let r = 0; r < 2; r++) for (let i = 0; i < N + r; i++) { const a = Math.max(-L, -L + (i - r / 2) * w), b = Math.min(L, -L + (i + 1 - r / 2) * w); if (b - a > .1) box((a + b) / 2, .1 + r * .36 + .18, b - a - .03, .33, t * 1.9, k[(i * 2 + r) % 3]); } box(0, h - .07, L * 2, .14, t * 2, p.c); return; }
  for (let i = 0; i < N; i++) box(-L + (i + .5) * w, h / 2 - .02, w - (m === 'wood' ? .025 : 0), h - .08, t * (m === 'wood' ? 1 : 1.2), k[(i * 2) % 3]); if (m === 'wood') box(0, h / 2, L * 2, h - .12, t * .5, p.dark);
  for (const y of [.1, h - .07]) box(0, y, L * 2, .14, t * 2, p.frame); for (const u of [-L + .07, L - .07]) box(u, h / 2, .14, h, t * 1.96, p.frame);
}
function roof(l, m, p, d) {
  const same = d.a.every((v, i) => v === d.b[i]), lift = v => [v[0], v[1], v[2]], up = v => [v[0], v[1]]; if (same) { const P = [[-F, -F], [F, -F], [F, F], [-F, F]]; sheet(l, m, p, [{ P, h: lift(d.a), g: up(d.a), rim: poly(P) }]); return; }
  const A = [[-F, -F], [F, -F], [F, F]], B = [[-F, -F], [F, F], [-F, F]]; sheet(l, m, p, [{ P: A, h: lift(d.a), g: up(d.a), rim: poly(A, [2]) }, { P: B, h: lift(d.b), g: up(d.b), rim: poly(B, [0]) }]);
  const y = x => d.a[2] + (d.a[0] + d.a[1]) * x - .13; l.beam([-F + .06, y(-F + .06), -F + .06], [F - .06, y(F - .06), F - .06], .07, .07, 4, p.frame);
}
function ramp(l, m, p, { parts, rails }) {
  for (const r of rails) parapet(l, m, p, r);
  const k = H / T; sheet(l, m, p, parts.map(([x, z, d, y, hw, hl]) => { const P = [[x - (d & 1 && d > 0 ? hl : hw), z - (d & 1 && d > 0 ? hw : hl)], [x + (d & 1 && d > 0 ? hl : hw), z - (d & 1 && d > 0 ? hw : hl)], [x + (d & 1 && d > 0 ? hl : hw), z + (d & 1 && d > 0 ? hw : hl)], [x - (d & 1 && d > 0 ? hl : hw), z + (d & 1 && d > 0 ? hw : hl)]]; if (d < 0) return { P, h: [0, 0, y], g: [0, 1], rim: poly(P) }; const g = [[0, 1], [1, 0], [0, -1], [-1, 0]][d]; return { P, h: [g[0] * k, g[1] * k, y + hl * k - (x * g[0] + z * g[1]) * k], g, rim: poly(P) }; }));
}
/** a door leaf that hangs at x = 0 and reaches to x = w */
function gate(l, m, p, w, h, C) {
  const f = m === 'wood' ? p.frame : C.steel, d = m === 'wood' ? p.a : C.dark, t = .035, y1 = h - .06, x1 = w - .05, r = (x, y, a, b, z = t, k = f) => l.box(x, y, 0, a, b, z * 2, k); r(.09, (y1 + .08) / 2, .1, y1 - .08); r(x1 - .05, (y1 + .08) / 2, .1, y1 - .08);
  const tall = h > 1.5, k = tall ? h * .42 : .1; for (const y of tall ? [.14, k, y1 - .05] : [.14, y1 - .05]) r((x1 + .04) / 2, y, x1 - .04, .11, t * 1.08); /* planks all over: what stops a shot must not look open */ for (const [lo, hi] of tall ? [[.2, k - .05], [k + .05, y1 - .1]] : [[.19, y1 - .1]]) for (let i = 0; i < 4; i++) r(.14 + (i + .5) * (x1 - .24) / 4, (lo + hi) / 2, (x1 - .24) / 4 - .015, hi - lo, t * (i & 1 ? .5 : .7), (i & 1) === (lo < .5 ? 1 : 0) ? d : f); for (const z of [-1, 1]) l.box(x1 - .05, Math.min(1.02, h * .62), z * (t + .02), .05, .16, .04, C.gold); for (const y of [h * .16, h * .82]) l.box(.03, y, 0, .07, .14, t * 2.6, C.dark);
}
export function buildEdits(geo, make, P, C) {
  for (const m of ['wood', 'stone', 'metal']) {
    const p = P[m]; for (const id in WALLS) geo[`ed_${id}_${m}`] = make(l => wall(l, m, p, WALLS[id].area)); for (const id in FLOORS) geo[`ed_${id}_${m}`] = make(l => floor(l, m, p, FLOORS[id])); for (const id in ROOFS) geo[`ed_${id}_${m}`] = make(l => roof(l, m, p, ROOFS[id])); for (const k in RAMPS) geo[`ed_${RAMPS[k].id}_${m}`] = make(l => ramp(l, m, p, RAMPS[k]));
    /* the low walls alone, for own models that come without them */ for (const { id, rails } of [...Object.entries(FLOORS).map(([id, f]) => ({ id, ...f })), ...Object.values(RAMPS)]) geo[`rails_${id}_${m}`] = make(l => { for (const r of rails) parapet(l, m, p, r); });
    geo[`ed_gate_tall_${m}`] = make(l => gate(l, m, p, 1.3, 2.15, C)); geo[`ed_gate_low_${m}`] = make(l => gate(l, m, p, 1.3, 1.3, C));
  }
}
