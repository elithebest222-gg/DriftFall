// The badges of the Arena divisions: low-poly metal and cut stones, drawn in code as SVG. Every edge is shaded by the way it faces, light comes from the top left.
import { DIVISIONS, LAST, rankAt } from './ranks.js';

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0')).join(''); };
const f = v => +v.toFixed(1), draw = (P, c) => `<path d="M${P.map(p => f(p[0]) + ' ' + f(p[1])).join('L')}Z" fill="${c}" stroke="${c}"/>`, to = (P, c, k) => P.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]);
const lit = (a, b, c) => { let nx = b[1] - a[1], ny = a[0] - b[0]; const l = Math.hypot(nx, ny) || 1; if (nx * ((a[0] + b[0]) / 2 - c[0]) + ny * ((a[1] + b[1]) / 2 - c[1]) < 0) { nx = -nx; ny = -ny; } return .5 - (nx * .45 + ny * .8) / l * .55; };
/** the outline P with sloping sides down to the size k, and a flat face */
const cut = (P, c, k, [lo, hi], face) => { const Q = to(P, c, k); return P.map((a, i) => { const j = (i + 1) % P.length; return draw([a, P[j], Q[j], Q[i]], mix(lo, hi, lit(a, P[j], c))); }).join('') + draw(Q, face ?? mix(lo, hi, .55)); };
/** a stone: sides, then a face made of triangles */
const gem = (P, c, k, [lo, hi]) => { const Q = to(P, c, k); return cut(P, c, k, [lo, hi]) + Q.map((a, i) => { const b = Q[(i + 1) % Q.length]; return draw([a, b, c], mix(lo, hi, .3 + .55 * lit(a, b, c))); }).join(''); };
const ring = (n, r, o = {}) => Array.from({ length: n }, (_, i) => { const a = (i / n + (o.turn || 0)) * Math.PI * 2 - Math.PI / 2, q = o.in && i & 1 ? r * o.in : r; return [50 + Math.cos(a) * q * (o.x || 1), (o.y0 ?? 50) + Math.sin(a) * q * (o.y || 1)]; }), flip = P => P.map(([x, y]) => [100 - x, y]).reverse();
/** a blade from (x, y) in the direction a (degrees, 0 is up), half light and half dark, and the same on the other side */
const blade = (x, y, a, len, w, [lo, hi]) => { const r = a * Math.PI / 180, d = [Math.sin(r), -Math.cos(r)], n = [-d[1], d[0]], tip = [x + d[0] * len, y + d[1] * len], m = [x + d[0] * len * .38, y + d[1] * len * .38], A = [m[0] + n[0] * w, m[1] + n[1] * w], B = [m[0] - n[0] * w, m[1] - n[1] * w], one = (P, t) => draw(P, mix(lo, hi, t)); return one([[x, y], A, tip], .3) + one([[x, y], B, tip], .85) + one(flip([[x, y], A, tip]), .15) + one(flip([[x, y], B, tip]), .6); };
const mid = [50, 50], both = P => [P, flip(P)];

// one family of badges for each league: silver, cut blue stone, a golden crown. d: 1 to 4, every division adds something
const ART = [
  d => { const m = ['#4a566e', '#e9f1ff'], P = ring(6, 38); return (d > 1 ? blade(22, 66, -62, 28, 7, m) + blade(20, 50, -78, 22, 6, m) : '') + (d > 2 ? blade(27, 30, -30, 26, 6, m) : '') + (d > 3 ? gem([[50, 0], [58, 10], [50, 20], [42, 10]], [50, 10], .45, ['#2b6bd6', '#d8f4ff']) : '') + cut(P, mid, .8, m, '#54627e') + cut([[50, 26], [72, 62], [60, 62], [50, 46], [40, 62], [28, 62]], [50, 46], .5, ['#8494b2', '#ffffff']) + (d > 1 ? cut([[50, 56], [60, 70], [50, 66], [40, 70]], [50, 65], .5, ['#8494b2', '#ffffff']) : ''); },
  d => { const s = ['#0b3fb8', '#a9ecff'], side = (x, y, k) => both([[x, y - 26 * k], [x + 9 * k, y - 12 * k], [x + 7 * k, y + 18 * k], [x - 5 * k, y + 22 * k], [x - 10 * k, y - 8 * k]]).map((P, i) => gem(P, [i ? 100 - x : x, y], .5, s)).join(''); return (d > 2 ? side(13, 62, .8) : '') + (d > 1 ? side(26, 56, 1.12) : '') + gem([[50, 5], [70, 28], [66, 70], [50, 94], [34, 70], [30, 28]], [50, 46], .56, ['#0e57de', '#d8fbff']); },
  d => { const g = ['#8a4a00', '#ffdc62'], r = ['#6e0a12', '#ff6a4a'], n = d + 3; let leaves = ''; for (let i = 0; i < n; i++) { const a = (200 + i * 118 / (n - 1)) * Math.PI / 180, x = 50 + Math.sin(a) * 37, y = 52 - Math.cos(a) * 37; leaves += blade(x, y, a * 180 / Math.PI + 68, 21, 5.6, r); } return leaves + (d > 2 ? gem([[50, 0], [57, 9], [50, 18], [43, 9]], [50, 9], .4, r) : '') + cut([[24, 70], [20, 32], [36, 47], [50, 20], [64, 47], [80, 32], [76, 70]], [50, 56], .76, g, '#c47a08') + cut([[25, 73], [75, 73], [73, 83], [27, 83]], [50, 78], .55, g) + gem(ring(6, 11.5, { y0: 56 }), [50, 56], .55, ['#b80f1c', '#ffc0a0']); },
];
const kept = [], draws = k => { const r = rankAt(DIVISIONS[k][1]); return ART[r.league](r.div); };
/** the badge of division k (0 to 9) as an SVG picture */
export function badge(k) { k = Math.max(0, Math.min(LAST, k | 0)); return kept[k] ??= `<svg class="rkb" viewBox="0 0 100 100" aria-hidden="true" stroke-width=".5" stroke-linejoin="round">${draws(k)}</svg>`; }
/** the badge for tournament points: a crest with two crossed pickaxes. tone: 0 bronze, 1 silver, 2 gold */
const METAL = [[['#5a2c12', '#e0935a'], '#7a3d1b', ['#a85f34', '#ffd9b8']], [['#46536f', '#eef4ff'], '#5d6b88', ['#a3b1cc', '#ffffff']], [['#935200', '#ffe06a'], '#b86c08', ['#e0a02a', '#fffbe0']]], crests = [];
export function medal(tone = 2) {
  if (crests[tone]) return crests[tone]; const [m, face, w] = METAL[tone], P = [[50, 97], [16, 78], [6, 38], [22, 8], [50, 2], [78, 8], [94, 38], [84, 78]], turn = (Q, a) => { const s = Math.sin(a), c = Math.cos(a); return Q.map(([x, y]) => [50 + x * c - y * s, 53 + x * s + y * c]); };
  const pick = a => draw(turn([[-3, -20], [3, -20], [3.4, 33], [-3.4, 33]], a), mix(...w, .35)) + draw(turn([[0, -20], [3, -20], [3.4, 33], [0, 33]], a), mix(...w, .05)) + draw(turn([[-31, -6], [-17, -21], [0, -27], [0, -15.5], [-15, -13]], a), mix(...w, 1)) + draw(turn([[31, -6], [17, -21], [0, -27], [0, -15.5], [15, -13]], a), mix(...w, .55)) + draw(turn([[-5, -28], [5, -28], [5, -14], [-5, -14]], a), mix(...w, .8));
  return crests[tone] = `<svg class="rkb" viewBox="0 0 100 100" aria-hidden="true" stroke-width=".5" stroke-linejoin="round">${cut(P, mid, .8, m, face)}${pick(.78)}${pick(-.78)}</svg>`;
}
