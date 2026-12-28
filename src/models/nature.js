// Trees, bushes, rocks and flowers. Everything is generated, so there is nothing to download.
// Leaves use the "leaf" surface: they take the instance tint and sway in the wind.
import { Lowpoly, col, mixc, shade } from '../lowpoly.js';

const BARK = col('#7d5a3c'), BARK2 = col('#6a4a32'), PALE = col('#a88863'), leaf = c => col(c, 'leaf', true);
/** crown colour: light on top, deep below */
const crown = (lo, hi, y0, y1) => (x, y) => mixc(lo, hi, Math.max(0, Math.min(1, (y - y0) / (y1 - y0))));
/** a bent trunk that gets wide at the roots */
function trunk(l, h, r, k, lean = .25, n = 6) { l.soft(.8, () => l.rings([[-.4, r * 1.9], [.12, r * 1.25], [h * .3, r * .82, r * .82, lean * -.45], [h * .62, r * .7, r * .7, lean * .25], [h, r * .5, r * .5, lean]], n, (x, y) => shade(k, .72 + .36 * Math.min(1, y / h)))); }
/** a cushion of leaves: round on top, flat and dark below, with leaves hanging over the edge. r: how wide, h: how high */
function pad(l, x, y, z, r, h, [lo, mid, hi], q, up = 0) {
  const k = (a, b) => { const t = (b - y) / h; return shade(t < 0 ? mixc(mid, lo, Math.min(1, -t * 3.2)) : mixc(mid, hi, Math.min(1, t)), 1 + up); }, R = l.R;
  l.soft(1, () => l.blob(x, y, z, r, k, { detail: q === 2 ? 0 : 1, sy: h / r, flat: -.3, bump: q ? .07 : .12 })); if (q) return;
  const n = Math.round(9 + r * 4); l.soft(.4, () => { for (let i = 0; i < n; i++) { const a = (i + R() * .7) / n * 6.283, w = .62 + R() * .34, rr = r * (.82 + R() * .1), out = r * (1.1 + R() * .2), y0 = y + h * (.02 + R() * .3), y1 = y0 - h * (.42 + R() * .4), p = b => [x + Math.cos(a + b * w / r / 2) * rr, y0, z + Math.sin(a + b * w / r / 2) * rr], A = p(-1), B = p(1), T = [x + Math.cos(a) * out, y1, z + Math.sin(a) * out], c = R() < .5 ? mid : mixc(mid, hi, .45); l.tri(A, T, B, c); l.tri(A, B, T, lo); } });
}
/** cushions given as [x, y, z, r, h] */
const pads = (l, q, C, L, k = 1.4) => L.forEach(([x, y, z, r, h], i) => pad(l, x, y, z, r, h * k, C, q, (i % 3 - 1) * .07));
/** one layer of a fir: a skirt with a ragged edge that hangs down */
function skirt(l, y, r, h, n, a, b, turn, q) {
  const pt = i => { const t = turn + i / n * 6.283, odd = i & 1, R = r * (odd ? .72 : 1), d = odd ? .05 : -.16 * r; return [Math.sin(t) * R, y + d, Math.cos(t) * R]; }, top = [0, y + h, 0], mid = i => { const t = turn + i / n * 6.283; return [Math.sin(t) * r * .42, y + h * .42, Math.cos(t) * r * .42]; };
  l.soft(.75, () => { for (let i = 0; i < n; i++) { const p = pt(i), s = pt(i + 1), u = mid(i), w = mid(i + 1); l.tri(p, s, w, i & 1 ? a : mixc(a, b, .3)).tri(p, w, u, mixc(a, b, .45)).tri(u, w, top, b); if (!q) l.tri(s, p, [0, y + h * .25, 0], shade(a, .45)); } });
}
const OAK = [leaf('#2a5218'), leaf('#578a22'), leaf('#a2c23a')], ELM = [leaf('#4b6b18'), leaf('#86a329'), leaf('#cfd552')], RED = [leaf('#7a2f14'), leaf('#c9571f'), leaf('#f0a834')];
const FAR = { oak: [[0, 4.5, 0, 2.5, 1.2], [.1, 5.7, 0, 1.6, 1.1]], elm: [[.1, 4.6, 0, 1.9, 1.3], [.15, 6.2, 0, 1.4, 1.2]], maple: [[-.1, 3.5, 0, 2.2, 1.0], [-.2, 4.7, 0, 1.4, .9]] };

const TREES = {
  // broad old tree, its crown in layers like clouds
  oak(l, q) {
    trunk(l, 3.6, .40, BARK, .3, q === 2 ? 4 : 7); if (!q) l.soft(.8, () => { l.beam([-.08, 1.9, 0], [1.55, 4.1, .5], .19, .09, 5, BARK); l.beam([-.05, 2.2, 0], [-1.4, 4.3, -.5], .18, .08, 5, BARK); l.beam([.05, 2.6, 0], [.3, 4.0, 1.4], .14, .06, 4, BARK); l.beam([.25, 3.4, 0], [.2, 5.4, 0], .19, .08, 5, BARK); });
    if (q === 2) { pads(l, 2, OAK, FAR.oak); return; } pads(l, q, OAK, [[.15, 5.35, 0, 1.75, 1.05], [1.75, 4.3, .55, 1.4, .8], [-1.6, 4.5, -.5, 1.5, .85], [.35, 4.15, 1.65, 1.25, .7], [.25, 6.25, -.15, 1.05, .7], ...(q ? [] : [[-.25, 4.05, -1.65, 1.2, .7]])]);
  },
  // tall and light, the crown hangs down
  elm(l, q) {
    trunk(l, 4, .34, BARK2, -.2, q === 2 ? 4 : 7); if (!q) l.soft(.8, () => { l.beam([.05, 2.4, 0], [1.0, 4.6, -.4], .15, .07, 4, BARK2); l.beam([0, 2.8, 0], [-.85, 4.5, .5], .14, .07, 4, BARK2); });
    if (q === 2) { pads(l, 2, ELM, FAR.elm); return; } pads(l, q, ELM, [[.1, 6.55, 0, 1.25, 1.0], [.15, 5.45, .1, 1.8, 1.15], [-.95, 4.45, .6, 1.2, .95], [1.1, 4.55, -.5, 1.25, 1.0], ...(q ? [] : [[.05, 4.3, -1.15, 1.1, .85], [.2, 4.2, 1.25, 1.05, .8]])]);
  },
  // autumn colours, flat layers
  maple(l, q) {
    trunk(l, 3, .34, BARK2, -.25, q === 2 ? 4 : 6); if (!q) l.soft(.8, () => { l.beam([.05, 1.6, 0], [1.2, 3.2, .4], .15, .07, 4, BARK2); l.beam([0, 2, 0], [-1.3, 3.4, -.4], .14, .07, 4, BARK2); });
    if (q === 2) { pads(l, 2, RED, FAR.maple); return; } pads(l, q, RED, [[-.2, 4.45, .1, 1.6, .85], [1.15, 3.35, .45, 1.25, .65], [-1.25, 3.55, -.4, 1.3, .7], [-.2, 5.2, 0, .95, .65], ...(q ? [] : [[-.05, 3.3, 1.35, 1.05, .55], [.1, 3.3, -1.35, 1.0, .55]])]);
  },
  // ragged skirts above each other
  pine(l, q) { const a = leaf('#1f4a26'), b = leaf('#5f9438'), n = q === 2 ? 6 : q ? 8 : 12, T = q === 2 ? [[1.2, 2.0, 3.6], [3.7, 1.3, 3.6]] : [[1.2, 2.0, 2.4], [2.4, 1.72, 2.2], [3.6, 1.38, 2.0], [4.7, 1.0, 1.7], [5.7, .62, 1.7]]; trunk(l, 2.4, .3, BARK2, 0, q ? 4 : 6); T.forEach(([y, r, h], i) => skirt(l, y, r, h, n, a, mixc(a, b, .55 + i * .11), i * .7, q)); },
  fir(l, q) { const a = leaf('#1c4a3a'), b = leaf('#5a9a68'), n = q === 2 ? 6 : q ? 8 : 10, T = q === 2 ? [[.8, 1.55, 4], [3.8, .95, 4.4]] : [[.8, 1.55, 2.1], [1.95, 1.36, 2.0], [3.1, 1.14, 1.9], [4.2, .9, 1.8], [5.3, .66, 1.7], [6.3, .42, 1.7]]; trunk(l, 1.8, .26, BARK, 0, q ? 4 : 5); T.forEach(([y, r, h], i) => skirt(l, y, r, h, n, a, mixc(a, b, .5 + i * .1), i * .5, q)); },
  dead(l, q) { const k = col('#9b8b7c'); trunk(l, 3.6, .34, k, .5, q ? 4 : 5); if (q < 2) { l.beam([.2, 1.7, 0], [1.4, 3, .3], .13, .03, 4, k); l.beam([.35, 2.4, 0], [-.8, 3.8, -.4], .12, .03, 4, k); l.beam([.5, 3.3, 0], [1, 4.9, .5], .13, .02, 4, k); l.beam([1, 2.6, .2], [1.2, 3.6, 1], .06, .02, 3, k); } },
  palm(l, q) {
    const n = 6, P = [[0, 0], [.18, 1.4], [.5, 2.8], [1.0, 4.2], [1.65, 5.5]]; for (let i = 0; i < 4; i++) l.beam([P[i][0], P[i][1], 0], [P[i + 1][0], P[i + 1][1] + .1, 0], .24 - i * .03, .2 - i * .03, q ? 4 : n, i & 1 ? PALE : shade(PALE, .86));
    const g0 = leaf('#4c8a2a'), g1 = leaf('#a2c43c'), m = q === 2 ? 5 : 8; l.at(1.65, 5.55, 0, () => { for (let i = 0; i < m; i++) l.at(0, 0, 0, { ry: i / m * 6.283 + .3 }, () => { const A = [0, .1, 0], w = .34, s1 = [0, .42, 1.1], s2 = [0, .1, 2.0], s3 = [0, -.75, 2.6]; for (const s of [-1, 1]) { const p1 = [s * w, .2, 1.1], p2 = [s * w * .85, -.1, 2.0]; const T = (a, b, c, k) => s > 0 ? l.tri(a, b, c, k) : l.tri(a, c, b, k); T(A, s1, p1, g0); T(s1, s2, p1, g1); T(s2, p2, p1, g1); T(s2, s3, p2, g0); T(A, p1, s1, g0); T(s1, p1, s2, g0); T(s2, p1, p2, g0); T(s2, p2, s3, g0); } }); if (!q) for (let i = 0; i < 3; i++) l.blob(Math.sin(i * 2.1) * .22, -.1, Math.cos(i * 2.1) * .22, .16, col('#7a4a2a'), { detail: 0 }); });
  },
};
const PLANTS = {
  bush(l, q) { pads(l, q, OAK, q === 2 ? [[0, .25, 0, .9, .6]] : [[0, .38, 0, .72, .62], [.55, .24, .2, .5, .42], [-.5, .26, -.18, .52, .45]], 1); },
  flowerbush(l, q) { PLANTS.bush(l, q); if (q < 2) { l.jit = 0; const F = ['#ff6f91', '#ffd23f', '#ffffff']; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .35 + (i % 3) * .18; l.blob(Math.cos(a) * r, .95 - r * .45, Math.sin(a) * r, .09, col(F[i % 3]), { detail: 0, bump: 0 }); } } },
  flowers(l, q) { const F = ['#ff5f7e', '#ffcf33', '#ffffff', '#a06bff']; for (let i = 0; i < (q ? 3 : 7); i++) { const a = i * 2.4, r = .08 + i * .06, x = Math.cos(a) * r, z = Math.sin(a) * r, h = .26 + (i % 3) * .07; l.beam([x, 0, z], [x * 1.15, h, z * 1.15], .012, .01, 3, leaf('#648f26'), { cap: 0 }); l.rings([[0, .03], [.05, .085], [.07, 0]].map(p => [p[0] + h, p[1], p[1], x * 1.15, z * 1.15]), 5, col(F[i % 4])); } },
  fern(l, q) { const n = q ? 5 : 8, a = leaf('#4a7a24'), b = leaf('#93b43a'); for (let i = 0; i < n; i++) l.at(0, 0, 0, { ry: i / n * 6.283 }, () => { const A = [0, .02, 0], m = [0, .34, .3], e = [0, .2, .66]; for (const s of [-1, 1]) { const p = [s * .1, .3, .34]; s > 0 ? l.tri(A, m, p, a).tri(m, e, p, b).tri(A, p, m, a).tri(m, p, e, a) : l.tri(A, p, m, a).tri(m, p, e, b).tri(A, m, p, a).tri(m, e, p, a); } }); },
  plant(l, q) { const a = leaf('#6a9428'), n = q ? 3 : 5; for (let i = 0; i < n; i++) l.at(0, 0, 0, { ry: i / n * 6.283 + .4, rx: .35 }, () => l.cone(0, 0, 0, .06, .42 + (i % 2) * .14, 3, a, { cap: 0 })); },
};
const ROCKS = {
  rock1(l, q) { l.jit = .06; l.soft(.86, () => { l.blob(0, .55, 0, 1.05, rock('#b0aa9e', '#7e7a74'), { detail: q ? 0 : 1, sy: .8, sx: 1.15, bump: .16, flat: -.75 }); if (!q) l.blob(.95, .22, .5, .45, rock('#b0aa9e', '#7e7a74'), { detail: 0, bump: .2, flat: -.6 }); }); },
  rock2(l, q) { l.jit = .06; l.soft(.86, () => { l.blob(0, .8, 0, 1.2, rock('#b5a78d', '#7d7060'), { detail: q ? 0 : 1, sy: 1.0, sz: .85, bump: .18, flat: -.75 }); if (!q) l.blob(-.95, .3, .45, .6, rock('#b5a78d', '#7d7060'), { detail: 0, bump: .2, flat: -.6 }); }); },
  rock3(l, q) { l.jit = .06; l.soft(.86, () => { const k = rock('#a39e96', '#6c6a6a'); l.blob(0, 1.1, 0, 1.55, k, { detail: q ? 0 : 1, sy: .95, sx: 1.2, bump: .18, flat: -.8 }); l.blob(.8, 2.0, -.2, .95, k, { detail: q ? 0 : 1, sy: 1.0, bump: .2, flat: -.6 }); if (!q) l.blob(-1.35, .45, .7, .75, k, { detail: 0, bump: .2, flat: -.6 }); }); },
};
function rock(hi, lo) { const a = col(hi, 'plain', true), b = col(lo, 'plain', true); return (x, y) => mixc(b, a, Math.max(0, Math.min(1, y / 1.6))); }
export const LOD_MODELS = { ...TREES, ...PLANTS, ...ROCKS };

/** adds name_0, name_1, name_2 (near to far) to the geometry table */
export function buildNature(geo) {
  let s = 11; for (const n in LOD_MODELS) for (let q = 0; q < 3; q++) { const l = new Lowpoly(s); LOD_MODELS[n](l, q); geo[`${n}_${q}`] = l.geometry(); if (q === 2) s += 7; }
  const hd = new Lowpoly(5); hd.jit = .1; hd.box(0, .5, 0, 1.9, 1.0, .62, crown(leaf('#3f6a1e'), leaf('#86a62e'), 0, 1), { tx: .94, tz: .84 }); geo.hedge = hd.geometry();
  const mo = new Lowpoly(6); mo.rings([[0, .17], [.3, .24], [.32, .24]], 6, col('#e07a4f')); for (let i = 0; i < 7; i++) mo.at(0, .3, 0, { ry: i * .9, rx: .5 + (i % 3) * .22 }, () => { const k = leaf(i & 1 ? '#3f9a50' : '#5cb85a'); mo.beam([0, 0, 0], [0, .5, 0], .012, .01, 3, k, { cap: 0 }); mo.quad([-.16, .5, 0], [0, .42, .03], [.16, .5, 0], [0, .82, .02], k).quad([0, .82, .02], [.16, .5, 0], [0, .42, .03], [-.16, .5, 0], k); }); geo.monstera = mo.geometry();
}
void PALE;
