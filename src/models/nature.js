// Low-poly trees, bushes, rocks and flowers. Everything is generated, so there is nothing to download.
// Leaves use the "leaf" surface: they take the instance tint and sway in the wind.
import { Lowpoly, col, mixc, shade } from '../lowpoly.js';

const BARK = col('#8a5a38'), BARK2 = col('#6d4630'), BIRCH = col('#e9e2d4'), PALE = col('#a88863'), leaf = c => col(c, 'leaf', true);
/** crown colour: light on top, deep below */
const crown = (lo, hi, y0, y1) => (x, y) => mixc(lo, hi, Math.max(0, Math.min(1, (y - y0) / (y1 - y0))));
function trunk(l, h, r, k, lean = .25, n = 6) { l.rings([[-.4, r * 1.35], [.25, r], [h * .55, r * .72, r * .72, lean * .4], [h, r * .5, r * .5, lean]], n, k); }

const TREES = {
  // round broad crown made of three blobs
  oak(l, q) { const lo = leaf('#3f8f3a'), hi = leaf('#8fd04c'), d = q ? 0 : 1; trunk(l, 3, .42, BARK, .25, q ? 4 : 6); if (!q) { l.beam([.1, 2, 0], [1.5, 3.3, .5], .16, .08, 4, BARK); l.beam([.1, 2.2, 0], [-1.3, 3.4, -.5], .15, .08, 4, BARK); } const k = crown(lo, hi, 2.6, 6); l.jit = .1; if (q === 2) l.blob(.1, 4.2, 0, 2.5, k, { detail: 0, sy: .82, bump: .1 }); else { l.blob(.2, 4.6, 0, 2.0, k, { detail: d, sy: .85 }); l.blob(1.55, 3.7, .6, 1.35, k, { detail: d, sy: .8 }); l.blob(-1.4, 3.8, -.55, 1.45, k, { detail: d, sy: .8 }); if (!q) l.blob(.1, 3.5, 1.35, 1.1, k, { detail: 1, sy: .75 }); } },
  // tall poplar-like tree
  elm(l, q) { const k = crown(leaf('#4a9a3c'), leaf('#a6d957'), 2.4, 7.6); trunk(l, 3.2, .36, BIRCH, .1, q ? 4 : 6); if (!q) for (const y of [.8, 1.5, 2.3]) l.box(.02, y, .3, .22, .09, .08, col('#4a4038')); l.jit = .1; if (q === 2) l.blob(.1, 5, 0, 1.9, k, { detail: 0, sy: 1.5 }); else { l.blob(.1, 4.1, 0, 1.75, k, { detail: q ? 0 : 1, sy: 1.0 }); l.blob(.15, 6.1, .1, 1.35, k, { detail: q ? 0 : 1, sy: 1.15 }); if (!q) l.blob(.8, 5.1, -.6, .95, k, { detail: 0 }); } },
  // autumn colours, flat stacked crown
  maple(l, q) { const k = crown(leaf('#d9622b'), leaf('#ffb03a'), 2.5, 5.6); trunk(l, 2.8, .36, BARK2, -.2, q ? 4 : 6); l.jit = .12; if (q === 2) l.blob(-.1, 3.9, 0, 2.3, k, { detail: 0, sy: .75 }); else { l.blob(-.1, 3.3, 0, 2.15, k, { detail: q ? 0 : 1, sy: .5 }); l.blob(-.2, 4.5, .1, 1.6, k, { detail: q ? 0 : 1, sy: .62 }); if (!q) l.blob(-.2, 5.35, 0, .9, k, { detail: 0, sy: .7 }); } },
  // classic stacked cones
  pine(l, q) { const a = leaf('#23744a'), b = leaf('#4faa5e'), n = q === 2 ? 5 : q ? 6 : 7, T = q === 2 ? [[1.3, 2.1, 6.2]] : [[1.3, 2.05, 2.6], [2.8, 1.65, 2.3], [4.2, 1.2, 2.0], [5.5, .75, 1.9]]; trunk(l, 2, .32, BARK2, 0, q ? 4 : 6); l.jit = .1; T.forEach(([y, r, h], i) => l.cone(0, y, 0, r, h, n, (x, yy) => mixc(a, b, Math.min(1, (yy - y) / h + i * .12)), { turn: i * .5 })); },
  fir(l, q) { const a = leaf('#1f6a52'), b = leaf('#5cb98a'), n = q === 2 ? 5 : 6, T = q === 2 ? [[.9, 1.6, 7.4]] : [[.9, 1.6, 2.2], [2.1, 1.38, 2.1], [3.3, 1.1, 2.0], [4.5, .85, 1.9], [5.7, .55, 2.0]]; trunk(l, 1.6, .28, BARK, 0, q ? 4 : 5); l.jit = .1; (q === 1 ? T.filter((_, i) => i % 2 === 0) : T).forEach(([y, r, h], i) => l.cone(0, y, 0, r, h * (q === 1 ? 1.6 : 1), n, (x, yy) => mixc(a, b, Math.min(1, (yy - y) / h + i * .1)), { turn: i * .4 })); },
  dead(l, q) { const k = col('#9b8b7c'); trunk(l, 3.6, .34, k, .5, q ? 4 : 5); if (q < 2) { l.beam([.2, 1.7, 0], [1.4, 3, .3], .13, .03, 4, k); l.beam([.35, 2.4, 0], [-.8, 3.8, -.4], .12, .03, 4, k); l.beam([.5, 3.3, 0], [1, 4.9, .5], .13, .02, 4, k); l.beam([1, 2.6, .2], [1.2, 3.6, 1], .06, .02, 3, k); } },
  palm(l, q) {
    const n = 6, P = [[0, 0], [.18, 1.4], [.5, 2.8], [1.0, 4.2], [1.65, 5.5]]; for (let i = 0; i < 4; i++) l.beam([P[i][0], P[i][1], 0], [P[i + 1][0], P[i + 1][1] + .1, 0], .24 - i * .03, .2 - i * .03, q ? 4 : n, i & 1 ? PALE : shade(PALE, .86));
    const g0 = leaf('#3f9f4a'), g1 = leaf('#8ed653'), m = q === 2 ? 5 : 8; l.at(1.65, 5.55, 0, () => { for (let i = 0; i < m; i++) l.at(0, 0, 0, { ry: i / m * 6.283 + .3 }, () => { const A = [0, .1, 0], w = .34, s1 = [0, .42, 1.1], s2 = [0, .1, 2.0], s3 = [0, -.75, 2.6]; for (const s of [-1, 1]) { const p1 = [s * w, .2, 1.1], p2 = [s * w * .85, -.1, 2.0]; const T = (a, b, c, k) => s > 0 ? l.tri(a, b, c, k) : l.tri(a, c, b, k); T(A, s1, p1, g0); T(s1, s2, p1, g1); T(s2, p2, p1, g1); T(s2, s3, p2, g0); T(A, p1, s1, g0); T(s1, p1, s2, g0); T(s2, p1, p2, g0); T(s2, p2, s3, g0); } }); if (!q) for (let i = 0; i < 3; i++) l.blob(Math.sin(i * 2.1) * .22, -.1, Math.cos(i * 2.1) * .22, .16, col('#7a4a2a'), { detail: 0 }); });
  },
};
const PLANTS = {
  bush(l, q) { const k = crown(leaf('#3d8a3a'), leaf('#86c94b'), 0, 1.1); l.jit = .12; if (q === 2) l.blob(0, .4, 0, .8, k, { detail: 0, sy: .7, flat: -.4 }); else { l.blob(0, .45, 0, .72, k, { detail: q ? 0 : 1, sy: .85, flat: -.6 }); l.blob(.55, .3, .2, .5, k, { detail: 0, flat: -.6 }); l.blob(-.5, .32, -.18, .52, k, { detail: 0, flat: -.6 }); } },
  flowerbush(l, q) { PLANTS.bush(l, q); if (q < 2) { l.jit = 0; const F = ['#ff6f91', '#ffd23f', '#ffffff']; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .35 + (i % 3) * .18; l.blob(Math.cos(a) * r, .95 - r * .45, Math.sin(a) * r, .09, col(F[i % 3]), { detail: 0, bump: 0 }); } } },
  flowers(l, q) { const F = ['#ff5f7e', '#ffcf33', '#ffffff', '#a06bff']; for (let i = 0; i < (q ? 3 : 7); i++) { const a = i * 2.4, r = .08 + i * .06, x = Math.cos(a) * r, z = Math.sin(a) * r, h = .26 + (i % 3) * .07; l.beam([x, 0, z], [x * 1.15, h, z * 1.15], .012, .01, 3, leaf('#4d9b3f'), { cap: 0 }); l.rings([[0, .03], [.05, .085], [.07, 0]].map(p => [p[0] + h, p[1], p[1], x * 1.15, z * 1.15]), 5, col(F[i % 4])); } },
  fern(l, q) { const n = q ? 5 : 8, a = leaf('#3f9348'), b = leaf('#7cc552'); for (let i = 0; i < n; i++) l.at(0, 0, 0, { ry: i / n * 6.283 }, () => { const A = [0, .02, 0], m = [0, .34, .3], e = [0, .2, .66]; for (const s of [-1, 1]) { const p = [s * .1, .3, .34]; s > 0 ? l.tri(A, m, p, a).tri(m, e, p, b).tri(A, p, m, a).tri(m, p, e, a) : l.tri(A, p, m, a).tri(m, p, e, b).tri(A, m, p, a).tri(m, e, p, a); } }); },
  plant(l, q) { const a = leaf('#4b9c44'), n = q ? 3 : 5; for (let i = 0; i < n; i++) l.at(0, 0, 0, { ry: i / n * 6.283 + .4, rx: .35 }, () => l.cone(0, 0, 0, .06, .42 + (i % 2) * .14, 3, a, { cap: 0 })); },
};
const ROCKS = {
  rock1(l, q) { l.jit = .12; l.blob(0, .55, 0, 1.05, rock('#a7adb8', '#8790a0'), { detail: q ? 0 : 1, sy: .8, sx: 1.15, bump: .16, flat: -.75 }); if (!q) l.blob(.95, .22, .5, .45, rock('#a7adb8', '#8790a0'), { detail: 0, bump: .2, flat: -.6 }); },
  rock2(l, q) { l.jit = .12; l.blob(0, .8, 0, 1.2, rock('#b2a796', '#8c8374'), { detail: q ? 0 : 1, sy: 1.0, sz: .85, bump: .18, flat: -.75 }); if (!q) l.blob(-.95, .3, .45, .6, rock('#b2a796', '#8c8374'), { detail: 0, bump: .2, flat: -.6 }); },
  rock3(l, q) { l.jit = .12; const k = rock('#9aa6ba', '#727e95'); l.blob(0, 1.1, 0, 1.55, k, { detail: q ? 0 : 1, sy: .95, sx: 1.2, bump: .18, flat: -.8 }); l.blob(.8, 2.0, -.2, .95, k, { detail: q ? 0 : 1, sy: 1.0, bump: .2, flat: -.6 }); if (!q) l.blob(-1.35, .45, .7, .75, k, { detail: 0, bump: .2, flat: -.6 }); },
};
function rock(hi, lo) { const a = col(hi, 'plain', true), b = col(lo, 'plain', true); return (x, y) => mixc(b, a, Math.max(0, Math.min(1, y / 1.6))); }
export const LOD_MODELS = { ...TREES, ...PLANTS, ...ROCKS };

/** adds name_0, name_1, name_2 (near to far) to the geometry table */
export function buildNature(geo) {
  let s = 11; for (const n in LOD_MODELS) for (let q = 0; q < 3; q++) { const l = new Lowpoly(s); LOD_MODELS[n](l, q); geo[`${n}_${q}`] = l.geometry(); if (q === 2) s += 7; }
  const hd = new Lowpoly(5); hd.jit = .1; hd.box(0, .5, 0, 1.9, 1.0, .62, crown(leaf('#377f39'), leaf('#6fbd48'), 0, 1), { tx: .94, tz: .84 }); geo.hedge = hd.geometry();
  const mo = new Lowpoly(6); mo.rings([[0, .17], [.3, .24], [.32, .24]], 6, col('#e07a4f')); for (let i = 0; i < 7; i++) mo.at(0, .3, 0, { ry: i * .9, rx: .5 + (i % 3) * .22 }, () => { const k = leaf(i & 1 ? '#3f9a50' : '#5cb85a'); mo.beam([0, 0, 0], [0, .5, 0], .012, .01, 3, k, { cap: 0 }); mo.quad([-.16, .5, 0], [0, .42, .03], [.16, .5, 0], [0, .82, .02], k).quad([0, .82, .02], [.16, .5, 0], [0, .42, .03], [-.16, .5, 0], k); }); geo.monstera = mo.geometry();
}
void PALE;
