// Player building pieces: timber boards, stone blocks and steel panels on the 4 x 3.2 m grid.
// cell_* are the editable tiles, full_* are the lighter one-piece versions, skirt_* and leg_* reach down to uneven ground.
import { Lowpoly, col, shade } from '../lowpoly.js';
import { TILE as T, STOREY as H } from '../config.js';

const P = {
  wood: { a: col('#e2a458', 'plain', true), b: col('#d08f45', 'plain', true), c: col('#edbb76', 'plain', true), dark: col('#9d622d', 'plain', true), n: 0 },
  stone: { a: col('#c9c2b8', 'plain', true), b: col('#b2aaa0', 'plain', true), c: col('#d8d2c8', 'plain', true), dark: col('#857d75', 'plain', true), n: 0 },
  plan: { a: col('#6a6a6a', 'plain', true), b: col('#565656', 'plain', true), c: col('#7c7c7c', 'plain', true), dark: col('#ffffff', 'plain', true), n: 0 },   // the blueprint: brightness only, the colour comes from the material
  metal: { a: col('#93aecb', 'metal', true), b: col('#7e99b8', 'metal', true), c: col('#a9c1da', 'metal', true), dark: col('#4c5f7a', 'metal', true), n: 0 },
};
const three = p => [p.a, p.b, p.c];
/** which boards are up already: stage 1 a third of them, stage 2 two thirds, no stage = finished */
const up = (i, stage) => !stage || (stage === 1 ? i % 3 === 0 : i % 3 !== 1);
/** upright area filled with boards, blocks or panels. x0..x1, y0..y1, half thickness h */
function face(l, m, x0, x1, y0, y1, h, stage) {
  const p = P[m], K = three(p), w = x1 - x0, t = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (m === 'wood' || m === 'plan') {
    const n = Math.round(w / .4444), s = w / n; for (let i = 0; i < n; i++) if (up(i, stage)) l.box(x0 + (i + .5) * s, cy, i & 1 ? .012 : -.012, s - .05, t - .02, h * 1.4, K[(i * 2 + (y0 > .1 ? 1 : 0)) % 3]);
    for (const y of t > 2 ? [y0 + .1, cy, y1 - .1] : [y0 + .07, y1 - .07]) if (!(stage === 1 && y === cy)) l.box(cx, y, 0, w, t > 2 ? .2 : .13, h * 2, p.dark); if (stage) for (const z of [-h * .8, h * .8]) l.beam([x0 + .15, z > 0 ? y0 + .2 : y1 - .2, z], [x1 - .15, z > 0 ? y1 - .2 : y0 + .2, z], .07, .07, 4, p.c);
  } else if (m === 'stone') {
    const rows = Math.max(2, Math.round(t / .533)), s = t / rows, n = Math.max(1, Math.round(w / 1.334)), done = stage ? Math.round(rows * stage / 3) : rows; for (let r = 0; r < rows; r++) { const off = r & 1 ? .5 : 0; for (let i = -1; i < n; i++) { if (r > done || (r === done && i & 1)) continue; const a = Math.max(x0, x0 + (i + off) * w / n), b = Math.min(x1, x0 + (i + 1 + off) * w / n); if (b - a < .08) continue; l.box((a + b) / 2, y0 + (r + .5) * s, 0, b - a - .03, s - .03, h * (1.86 + ((r * 3 + i * 5 + 9) % 3) * .07), K[(r * 2 + i + 4) % 3]); } }
    l.box(cx, y0 + t * done / rows / 2, 0, w - .02, t * done / rows - .02, h * 1.4, p.dark); if (stage) for (const x of [x0 + .06, x1 - .06]) l.box(x, cy, 0, .12, t, h * 1.7, p.dark);
  } else {
    const nx = Math.max(1, Math.round(w / 1.334)), ny = Math.max(1, Math.round(t / 1.07)), a = w / nx, b = t / ny; if (!stage) l.box(cx, cy, 0, w, t, h * 1.3, p.b); else for (let i = 0; i < nx; i++) if (up(i, stage)) l.box(x0 + (i + .5) * a, cy, 0, a, t, h * 1.3, p.b); for (let i = 0; i <= nx; i++) l.box(Math.min(x1 - .05, Math.max(x0 + .05, x0 + i * a)), cy, 0, .1, t, h * 2, p.dark); for (let q = 0; q <= ny; q++) l.box(cx, Math.min(y1 - .05, Math.max(y0 + .05, y0 + q * b)), 0, w, .1, h * 1.96, p.dark);
    if (w < 3) l.box(cx, cy, 0, w * .5, t * .42, h * 1.7, p.c); else for (let i = 0; i < nx; i++) if (up(i, stage)) l.box(x0 + (i + .5) * a, cy, 0, a * .5, t - .9, h * 1.7, i & 1 ? p.a : p.c);
  }
}
/** flat slab lying in XZ, or following a slope when rise is set */
function slab(l, m, x0, x1, z0, z1, h, rise, stage) {
  const p = P[m], K = three(p), w = x1 - x0, len = z1 - z0, n = m === 'metal' ? Math.round(len / 1) : Math.round(len / .5), s = len / n, k = rise ? rise / T : 0, a = -Math.atan(k), L = Math.hypot(1, k), y = z => rise ? (z + T / 2) * k : 0;
  for (let i = 0; i < n; i++) { if (!up(i, stage)) continue; const z = z0 + (i + .5) * s; if (m === 'stone') { const c = Math.max(1, Math.round(w / 1.334)), o = i & 1; for (let q = 0; q < c + o; q++) { const u0 = Math.max(x0, x0 + (q - o * .5) * w / c), u1 = Math.min(x1, x0 + (q + 1 - o * .5) * w / c); l.box((u0 + u1) / 2, y(z) - h * .3, z, u1 - u0 - .03, h * 1.5, (s - .03) * L, K[(i + q * 2) % 3], { rx: a }); } } else l.box((x0 + x1) / 2, y(z) - h * .3, z, w, h * 1.5, (s - .035) * L, K[i % 3], { rx: a }); }
  for (const x of stage || m === 'plan' ? [x0 + .14, (x0 + x1) / 2, x1 - .14] : [x0 + .14, x1 - .14]) l.box(x, y((z0 + z1) / 2) - h * 1.1, (z0 + z1) / 2, .2, h * 1.8, len * L, p.dark, { rx: a });
  if (stage) l.beam([x0 + .2, y(z0 + .2) - h * 1.2, z0 + .2], [x1 - .2, y(z1 - .2) - h * 1.2, z1 - .2], .07, .07, 4, p.c);
}
/** quarter of the pyramid roof (+x +z), banded towards the top */
function quarter(l, m, turn = 0, stage) {
  const p = P[m], K = three(p), R = T / 2, y = r => 1.6 * (1 - r / R), th = .13, B = 3; l.at(0, 0, 0, { ry: turn }, () => {
    for (let i = 0; i < B; i++) { if (stage && i % 2 !== 0 && stage === 1 || stage === 2 && i === 2) continue; const r0 = i / B * R, r1 = (i + 1) / B * R - .02, k = K[(i + (m === 'metal' ? 1 : 0)) % 3], d = i * 0; const A = (r, u) => [r, y(r) + d, u], Z = (r, u) => [u, y(r) + d, r]; l.quad(A(r0, 0), A(r0, r0), A(r1, r1), A(r1, 0), k); l.quad(Z(r0, r0), Z(r0, 0), Z(r1, 0), Z(r1, r1), shade(k, .95)); l.quad(...[A(r1, 0), A(r1, r1), A(r1, r1), A(r1, 0)].map((q, j) => j > 1 ? [q[0], q[1] - .07, q[2]] : q), p.dark); l.quad(...[Z(r1, r1), Z(r1, 0), Z(r1, 0), Z(r1, r1)].map((q, j) => j > 1 ? [q[0], q[1] - .07, q[2]] : q), p.dark); }
    if (stage || m === 'plan') { for (const q of [[R, 0], [R, R], [0, R]]) l.beam([0, y(0) - .05, 0], [q[0], .04, q[1]], .06, .06, 4, p.dark); return; }
    const u = (x, z) => [x, y(Math.max(x, z)) - th, z]; l.tri(u(0, 0), u(R, 0), u(R, R), p.dark).tri(u(0, 0), u(R, R), u(0, R), p.dark); const top = (x, z) => [x, y(Math.max(x, z)), z]; l.quad(top(R, 0), u(R, 0), u(0, 0), top(0, 0), p.dark); l.quad(top(0, 0), u(0, 0), u(0, R), top(0, R), p.dark); l.quad(u(R, 0), top(R, 0), top(R, R), u(R, R), p.dark); l.quad(u(R, R), top(R, R), top(0, R), u(0, R), p.dark);
  });
}
const make = f => { const l = new Lowpoly(3); f(l); return l.geometry(); };
export function buildPieces(geo) {
  const W = T / 6, V = H / 3, F = T / 2, one = (m, st) => ({ wall: l => face(l, m, -F, F, 0, H, .1, st), floor: l => slab(l, m, -F, F, -F, F, .08, 0, st), ramp: l => slab(l, m, -F, F, -F, F, .08, H, st), roof: l => { for (let k = 0; k < 4; k++) quarter(l, m, k * Math.PI / 2, st); } });
  for (const m of ['wood', 'stone', 'metal']) {
    for (const [k, f] of Object.entries(one(m))) geo[`full_${m}_${k}`] = make(f); for (const st of [1, 2]) for (const [k, f] of Object.entries(one(m, st))) geo[`full_${m}_${k}_${st}`] = make(f);
    geo[`cell_${m}_wall`] = make(l => face(l, m, -W, W, 0, V, .1)); geo[`cell_${m}_floor`] = make(l => slab(l, m, -1, 1, -1, 1, .08)); geo[`cell_${m}_ramp`] = make(l => slab(l, m, -1, 1, -F, F, .08, H)); geo[`cell_${m}_roof`] = make(l => quarter(l, m));
    geo[`skirt_${m}`] = make(l => { l.box(0, -.5, 0, T, 1, .16, P[m].dark); }); geo[`leg_${m}`] = make(l => { for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) l.box(x, -.5, z, .24, 1, .24, P[m].dark); });
  }
  for (const [k, f] of Object.entries(one('plan'))) geo['ghost_' + k] = make(f);
  // glass between the boards while a piece is still being put together
  const g = col('#ffffff'); geo.pane_wall = make(l => l.box(0, H / 2, 0, T - .04, H - .04, .1, g)); geo.pane_floor = make(l => l.box(0, -.03, 0, T - .04, .08, T - .04, g));
  geo.pane_ramp = make(l => l.box(0, H / 2 - .03, 0, T - .04, .08, Math.hypot(T, H) - .04, g, { rx: -Math.atan(H / T) })); geo.pane_roof = make(l => l.rings([[0, T / 2 * Math.SQRT2 - .06], [1.54, 0]], 4, g, { turn: Math.PI / 4 }));
}
