// Player building pieces: timber boards, stone blocks and steel panels on the 4 x 3.2 m grid.
// full_* are whole pieces, ed_* the shapes they can be edited into (edits.js), skirt_*, leg_* (four posts) and post_* (one) reach down to uneven ground.
import { Lowpoly, col, shade } from '../lowpoly.js';
import { TILE as T, STOREY as H } from '../config.js';
import { buildEdits } from './edits.js';

/** a, b, c: the boards, dark: joints and shadows, frame: the logs around them */
const C = (h, k = 'plain') => col(h, k, true), P = {
  wood: { a: C('#dcb27c'), b: C('#cc9f68'), c: C('#e8c997'), dark: C('#7d5a38'), frame: C('#f3dcb2'), n: 0 },
  stone: { a: C('#c9c2b8'), b: C('#b2aaa0'), c: C('#d8d2c8'), dark: C('#857d75'), frame: C('#a79f95'), n: 0 },
  plan: { a: C('#6a6a6a'), b: C('#565656'), c: C('#7c7c7c'), dark: C('#ffffff'), frame: C('#ffffff'), n: 0 },   // the blueprint: brightness only, the colour comes from the material
  metal: { a: C('#93aecb', 'metal'), b: C('#7e99b8', 'metal'), c: C('#a9c1da', 'metal'), dark: C('#4c5f7a', 'metal'), frame: C('#5d7290', 'metal'), n: 0 },
};
const three = p => [p.a, p.b, p.c], F = T / 2, IN = .09, LOG = .105, wooden = m => m === 'wood' || m === 'plan';
/** which boards are up already: stage 1 only the frame, 2 a third of them, 3 two thirds, no stage = finished */
const up = (i, stage) => !stage || (stage === 2 ? i % 3 === 0 : stage === 3 && i % 3 !== 1);
/** a round log between two points */
const log = (l, a, b, k, r = LOG, cap = 3) => l.beam(a, b, r, r, 6, k, { cap });
/** a hewn board seen from both sides: at(u, v, s) is a point on side s (0 | 1), higher in the middle than at the edges. the ridge is never quite in the middle, so no two look the same */
function board(l, at, u0, u1, v0, v1, i, k) {
  const q = u0 + (u1 - u0) * (.36 + .28 * ((i * 7 + 3) % 5) / 4), a = (i % 3 - 1) * .008; for (const s of [0, 1]) for (const [x, y, e, f] of [[u0, q, 0, 1], [q, u1, 1, 0]]) { const Q = [at(x + a, v0, s, e), at(y + a, v0, s, f), at(y - a, v1, s, f), at(x - a, v1, s, e)]; l.quad(...(s ? Q : Q.reverse()), s ? k : shade(k, .97)); }
}
/** upright area filled with boards, blocks or panels. x0..x1, y0..y1, half thickness h */
function face(l, m, x0, x1, y0, y1, h, stage) {
  const p = P[m], K = three(p), w = x1 - x0, t = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (wooden(m)) {
    const n = 9, s = w / n; for (let i = 0; i < n; i++) if (up(i, stage)) board(l, (u, v, q, e) => [u, v, (q ? 1 : -1) * h * (e ? .92 : .5)], x0 + i * s + .012, x0 + (i + 1) * s - .012, y0 + .05, y1 - .05, i, K[(i * 2) % 3]);
    if (!stage && m === 'wood') for (const z of [1, -1]) { const Q = [[x0, y0, z * h * .3], [x1, y0, z * h * .3], [x1, y1, z * h * .3], [x0, y1, z * h * .3]]; l.quad(...(z > 0 ? Q : Q.reverse()), p.dark); }   // no light through the joints
    for (const x of [x0 + IN, x1 - IN]) log(l, [x, y0, 0], [x, y1, 0], p.frame); for (const y of [y0 + IN, y1 - IN]) log(l, [x0 + IN, y, 0], [x1 - IN, y, 0], p.frame, LOG * .97, 0); log(l, [cx + .03, y0 + IN, 0], [cx - .03, y1 - IN, 0], p.frame, LOG * .86, 0);
  } else if (m === 'stone') {
    const rows = Math.max(2, Math.round(t / .533)), s = t / rows, n = Math.max(1, Math.round(w / 1.334)), done = stage ? Math.round(rows * (stage - 1) / 3) : rows; for (let r = 0; r < rows; r++) { const off = r & 1 ? .5 : 0; for (let i = -1; i < n; i++) { if (r > done || (r === done && (!done || i & 1))) continue; const a = Math.max(x0, x0 + (i + off) * w / n), b = Math.min(x1, x0 + (i + 1 + off) * w / n); if (b - a < .08) continue; l.box((a + b) / 2, y0 + (r + .5) * s, 0, b - a - .03, s - .03, h * (1.86 + ((r * 3 + i * 5 + 9) % 3) * .07), K[(r * 2 + i + 4) % 3], { tx: .985, tz: .94 }); } }
    if (done) l.box(cx, y0 + t * done / rows / 2, 0, w - .02, t * done / rows - .02, h * 1.4, p.dark); if (stage) { for (const x of [x0 + .09, x1 - .09]) l.box(x, cy, 0, .18, t, h * 1.9, p.frame); for (const y of [y0 + .08, y1 - .08]) l.box(cx, y, 0, w - .3, .16, h * 1.8, p.frame); }
  } else {
    const nx = Math.max(1, Math.round(w / 1.334)), ny = Math.max(1, Math.round(t / 1.07)), a = w / nx, b = t / ny; if (!stage) l.box(cx, cy, 0, w, t, h * 1.3, p.b); else for (let i = 0; i < nx; i++) if (up(i, stage)) l.box(x0 + (i + .5) * a, cy, 0, a, t, h * 1.3, p.b); for (let i = 0; i <= nx; i++) l.box(Math.min(x1 - .05, Math.max(x0 + .05, x0 + i * a)), cy, 0, .1, t, h * 2, p.dark); for (let q = 0; q <= ny; q++) l.box(cx, Math.min(y1 - .05, Math.max(y0 + .05, y0 + q * b)), 0, w, .1, h * 1.96, p.dark);
    for (let i = 0; i < nx; i++) if (up(i, stage)) l.box(x0 + (i + .5) * a, cy, 0, a * .5, t - .9, h * 1.7, i & 1 ? p.a : p.c);
  }
}
/** flat slab lying in XZ, or following a slope when rise is set */
function slab(l, m, x0, x1, z0, z1, h, rise, stage) {
  const p = P[m], K = three(p), w = x1 - x0, len = z1 - z0, n = m === 'metal' ? Math.round(len / 1) : Math.round(len / .5), s = len / n, k = rise ? rise / T : 0, a = -Math.atan(k), L = Math.hypot(1, k), y = z => rise ? (z + T / 2) * k : 0;
  if (wooden(m)) {
    for (let i = 0; i < n; i++) if (up(i, stage)) board(l, (u, v, q, e) => [v, y(u) + (q ? e ? .046 : .014 : e ? -.1 : -.07), u], z0 + i * s + .014, z0 + (i + 1) * s - .014, x0 + .04, x1 - .04, i, K[i % 3]);
    if (!stage && m === 'wood') for (const o of [0, -.055]) { const Q = [[x0, y(z1) + o, z1], [x1, y(z1) + o, z1], [x1, y(z0) + o, z0], [x0, y(z0) + o, z0]]; l.quad(...(o ? Q.reverse() : Q), p.dark); }
    const e = -.045; for (const x of [x0 + IN, x1 - IN]) log(l, [x, y(z0) + e, z0], [x, y(z1) + e, z1], p.frame); for (const z of [z0 + IN, z1 - IN]) log(l, [x0 + IN, y(z) + e, z], [x1 - IN, y(z) + e, z], p.frame, LOG * .97, 0); log(l, [.03, y(z0 + IN) - .1, z0 + IN], [-.03, y(z1 - IN) - .1, z1 - IN], p.frame, LOG * .86, 0); return;
  }
  for (let i = 0; i < n; i++) { if (!up(i, stage)) continue; const z = z0 + (i + .5) * s; if (m === 'stone') { const c = Math.max(1, Math.round(w / 1.334)), o = i & 1; for (let q = 0; q < c + o; q++) { const u0 = Math.max(x0, x0 + (q - o * .5) * w / c), u1 = Math.min(x1, x0 + (q + 1 - o * .5) * w / c); l.box((u0 + u1) / 2, y(z) - h * .3, z, u1 - u0 - .03, h * 1.5, (s - .03) * L, K[(i + q * 2) % 3], { rx: a }); } } else l.box((x0 + x1) / 2, y(z) - h * .3, z, w, h * 1.5, (s - .035) * L, K[i % 3], { rx: a }); }
  for (const x of stage ? [x0 + .14, (x0 + x1) / 2, x1 - .14] : [x0 + .14, x1 - .14]) l.box(x, y((z0 + z1) / 2) - h * 1.1, (z0 + z1) / 2, .2, h * 1.8, len * L, p.dark, { rx: a });
  if (stage) for (const z of [z0 + .09, z1 - .09]) l.box((x0 + x1) / 2, y(z) - h * .5, z, w, h * 1.5, .16 * L, p.frame, { rx: a });
}
/** one side of the wooden pyramid: boards from the edge up to the tip, the log on its left ridge and the one below */
function side(l, m, turn, stage) {
  const p = P[m], K = three(p), R = F - .03, n = 5, y = r => 1.6 * (1 - r / F), low = .1; l.at(0, 0, 0, { ry: turn }, () => {
    const row = (r0, r1, d0, d1, k, under) => { const Q = [[-r0, y(r0) + d0, r0], [r0, y(r0) + d0, r0], [r1, y(r1) + d1, r1], [-r1, y(r1) + d1, r1]]; l.quad(...(under ? Q.reverse() : Q), k); };
    for (let i = 0; i < n; i++) { if (!up(i, stage)) continue; const r0 = R - i * R / n - .012, r1 = Math.max(.01, R - (i + 1) * R / n + .012), q = (r0 + r1) / 2 + .02, k = K[(i * 2) % 3]; row(r0, q, -.02, .022, k); row(q, r1, .022, -.02, k); row(r0, r1, -low, -low, shade(k, .82), true); }
    if (!stage && m === 'wood') for (const u of [false, true]) { const d = u ? -.07 : -.045, Q = [[-R, y(R) + d, R], [R, y(R) + d, R], [0, y(0) + d, 0]]; l.tri(...(u ? Q.reverse() : Q), p.dark); }
    log(l, [-F + .06, y(F) - .02, F - .06], [0, y(0) - .02, 0], p.frame, LOG * .92, 0); log(l, [-F, .06, F - IN], [F, .06, F - IN], p.frame, LOG);
  });
}
/** quarter of the pyramid roof (+x +z), banded towards the top */
function quarter(l, m, turn = 0, stage) {
  const p = P[m], K = three(p), R = T / 2, y = r => 1.6 * (1 - r / R), th = .13, B = 3; l.at(0, 0, 0, { ry: turn }, () => {
    for (let i = 0; i < B; i++) { if (!up(i, stage)) continue; const r0 = i / B * R, r1 = (i + 1) / B * R - .02, k = K[(i + (m === 'metal' ? 1 : 0)) % 3]; const A = (r, u) => [r, y(r), u], Z = (r, u) => [u, y(r), r]; l.quad(A(r0, 0), A(r0, r0), A(r1, r1), A(r1, 0), k); l.quad(Z(r0, r0), Z(r0, 0), Z(r1, 0), Z(r1, r1), shade(k, .95)); l.quad(...[A(r1, 0), A(r1, r1), A(r1, r1), A(r1, 0)].map((q, j) => j > 1 ? [q[0], q[1] - .07, q[2]] : q), p.dark); l.quad(...[Z(r1, r1), Z(r1, 0), Z(r1, 0), Z(r1, r1)].map((q, j) => j > 1 ? [q[0], q[1] - .07, q[2]] : q), p.dark); }
    if (stage) { log(l, [0, y(0) - .06, 0], [R - .06, .03, R - .06], p.frame, .09); l.box(R - .08, .05, 0, .16, .14, T, p.frame); return; }
    const u = (x, z) => [x, y(Math.max(x, z)) - th, z]; l.tri(u(0, 0), u(R, 0), u(R, R), p.dark).tri(u(0, 0), u(R, R), u(0, R), p.dark); const top = (x, z) => [x, y(Math.max(x, z)), z]; l.quad(top(R, 0), u(R, 0), u(0, 0), top(0, 0), p.dark); l.quad(top(0, 0), u(0, 0), u(0, R), top(0, R), p.dark); l.quad(u(R, 0), top(R, 0), top(R, R), u(R, R), p.dark); l.quad(u(R, R), top(R, R), top(0, R), u(0, R), p.dark);
  });
}
const make = f => { const l = new Lowpoly(3); f(l); return l.geometry(); };
export function buildPieces(geo) {
  const one = (m, st) => ({ wall: l => face(l, m, -F, F, 0, H, .1, st), floor: l => slab(l, m, -F, F, -F, F, .08, 0, st), ramp: l => slab(l, m, -F, F, -F, F, .08, H, st), roof: l => { for (let k = 0; k < 4; k++) (wooden(m) ? side : quarter)(l, m, k * Math.PI / 2, st); } });
  for (const m of ['wood', 'stone', 'metal']) {
    for (const [k, f] of Object.entries(one(m))) geo[`full_${m}_${k}`] = make(f); for (const st of [1, 2, 3]) for (const [k, f] of Object.entries(one(m, st))) geo[`full_${m}_${k}_${st}`] = make(f);
    geo[`skirt_${m}`] = make(l => { l.box(0, -.5, 0, T, 1, .16, P[m].dark); }); geo[`post_${m}`] = make(l => { l.box(0, -.5, 0, .24, 1, .24, P[m].dark); }); geo[`leg_${m}`] = make(l => { for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) l.box(x, -.5, z, .24, 1, .24, P[m].dark); });
  }
  buildEdits(geo, make, P, { steel: col('#dfe6f0', 'metal', true), dark: col('#5a6478', 'metal', true), gold: col('#e8b64a', 'metal', true) });
  for (const [k, f] of Object.entries(one('plan'))) geo['ghost_' + k] = make(f);
  // milky boards between the logs while a piece is still being put together. the colour tells the shader which way the boards run: up, across, around
  const up1 = col('#ffffff'), across = col('#a0a0a0'), round = col('#000000'), S2 = [1, -1]; geo.pane_wall = make(l => l.box(0, H / 2, 0, T - .1, H - .1, .08, up1)); geo.pane_floor = make(l => l.box(0, -.035, 0, T - .1, .06, T - .1, across));
  geo.pane_ramp = make(l => l.box(0, H / 2 - .035, 0, T - .1, .06, Math.hypot(T, H) - .12, across, { rx: -Math.atan(H / T) })); geo.pane_roof = make(l => { const R = F - .05, y = 1.55; for (let k = 0; k < 4; k++) l.at(0, 0, 0, { ry: k * Math.PI / 2 }, () => { for (const s of S2) { const Q = [[-R, .02 + s * .02, R], [R, .02 + s * .02, R], [0, y + s * .02, 0]]; l.tri(...(s > 0 ? Q : Q.reverse()), round); } }); });
}
