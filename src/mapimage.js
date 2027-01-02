// The picture of an island from above: colours of the ground, roads, roofs, bridges and trees.
// Two uses: one small picture for the corner map, and a sharp one for the big map that is drawn tile by tile,
// where land nobody has seen yet stays grey and blue.
import { clamp, lerp, noise2 } from './util.js';
import { TILE } from './config.js';
import { iceAt } from './decor.js';

const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
/** how the ground looks from above: f(x, z, o) writes red, green, blue into o and returns the height */
export function groundPainter(W) {
  const K = W.look, F = W.field, [G0, G1, SA, DI, RO, FI] = K.ground.map(rgb), [W0, W1] = K.water.map(rgb), CO = K.cover && rgb(K.cover[0]), RG = F.regions?.map(L => L.map(rgb)), ST = K.still === 'lava' ? [96, 46, 38] : [150, 208, 236]; let o; const mix = (w, a, b, c) => { o[0] += (a - o[0]) * w; o[1] += (b - o[1]) * w; o[2] += (c - o[2]) * w; };
  return (x, z, out) => {
    o = out; const y = Math.max(-14, F.height(x, z)); if (y < 0) { const d = clamp(-y / 9); o[0] = lerp(W0[0], W1[0], d) * .9; o[1] = lerp(W0[1], W1[1], d) * .9; o[2] = lerp(W0[2], W1[2], d) * .95; return y; }
    const sh = clamp(1 + (F.height(x + 3, z + 3) - F.height(x - 3, z - 3)) * .07, .62, 1.3), t = F.get(3, x, z, F.mask2), road = F.get(3, x, z); for (let k = 0; k < 3; k++) o[k] = lerp(G0[k], G1[k], t);
    if (RG) RG.forEach(([c, d], q) => { const w = F.get(q, x, z, F.region); if (w > 0) mix(w, lerp(c[0], d[0], t), lerp(c[1], d[1], t), lerp(c[2], d[2], t)); });
    mix(F.get(1, x, z), ...SA); mix(F.get(2, x, z) * .8, ...RO); mix(F.get(0, x, z), ...DI); mix(F.get(1, x, z, F.mask2), ...FI); mix(F.get(2, x, z, F.mask2) * .9, 196, 192, 184); mix(F.get(0, x, z, F.mask2), 244, 249, 255); mix(road, 96, 101, 110); if (CO && !(y < .06)) mix(.88 * K.cover[1] * (1 - road), ...CO); if (F.ice && iceAt(F, x, z)) mix(1, ...ST);
    for (let k = 0; k < 3; k++) o[k] *= sh; return y;
  };
}
/** everything that stands on it. fine: with outlines, for the sharp picture */
export function drawThings(W, g, S, span, fine) {
  const K = W.look, s = S / span, X = v => (v / span + .5) * S, leaf = K.leaf?.[0] || '#3d8f32', LEAF = { oak: leaf, elm: leaf, pine: leaf, fir: leaf, maple: leaf, goldoak: '#dd7a1c', goldelm: '#eda92a', bogelm: '#3c6a4c' }, DECK = { bridge: ['#7d848e', 9, 4.1], dock: ['#a9763f', 3, 4.1] };
  for (const p of W.props.list) if (DECK[p.n]) { const [c, w, l] = DECK[p.n]; g.save(); g.translate(X(p.x), X(p.z)); g.rotate(-p.yaw || 0); g.fillStyle = c; g.fillRect(-w / 2 * s, -l / 2 * s, w * s, l * s); g.restore(); }
  const roofs = []; for (const a of W.structures.pieces.values()) if (a.kind === 'slope' || (a.kind === 'floor' && a.geom === 'roof_flat')) roofs.push(a); if (fine) { g.fillStyle = '#1d2733b0'; for (const a of roofs) g.fillRect(X(a.i * TILE) - 1.6, X(a.j * TILE) - 1.6, TILE * s + 3.2, TILE * s + 3.2); }
  for (const a of roofs) { g.fillStyle = a.kind === 'slope' ? a.tint : a.top3 || '#e4e7ec'; g.fillRect(X(a.i * TILE), X(a.j * TILE), TILE * s + .6, TILE * s + .6); }
  if (fine) for (const p of W.props.list) if (/^(car_|container|boat|rebootvan|tank$|silo|watertower|vat$|coolingtower|gantry|yachthull|rock[123]$|rocky)/.test(p.n)) { const r = { coolingtower: 9, yachthull: 8, gantry: 5, vat: 4, tank: 2.6, silo: 2.6, watertower: 3, rocky: 3 }[p.n] || 1.5, long = /^(car_|container|boat|rebootvan|yachthull)/.test(p.n) ? (p.n === 'yachthull' ? 3.9 : p.n === 'container' ? 2.3 : 1.7) : 1; g.save(); g.translate(X(p.x), X(p.z)); g.rotate(-p.yaw || 0); g.fillStyle = '#1d2733a0'; g.fillRect(-r * s - 1, -r * long * s - 1, 2 * r * s + 2, 2 * r * long * s + 2); g.fillStyle = /^rock/.test(p.n) ? '#8d8f92' : p.tint?.startsWith?.('#') ? p.tint : '#dfe5ea'; g.fillRect(-r * s, -r * long * s, 2 * r * s, 2 * r * long * s); g.restore(); }
  const R = fine ? 2.1 * s : 1.5; for (const p of W.props.list) if (LEAF[p.n]) { const x = X(p.x), y = X(p.z), r = R * (fine ? p.scale || 1 : 1); if (fine) { g.fillStyle = '#16301c90'; g.beginPath(); g.arc(x + r * .25, y + r * .3, r * 1.12, 0, 7); g.fill(); } g.fillStyle = LEAF[p.n]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); if (fine) { g.fillStyle = '#ffffff2e'; g.beginPath(); g.arc(x - r * .3, y - r * .3, r * .5, 0, 7); g.fill(); } }
}

const M = 200;
/** which place every spot of the island belongs to: the nearest one, with a wavy border. 255: open sea */
function cellsOf(W, span) {
  const P = W.places, C = new Uint8Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = (i / (M - 1) - .5) * span, z = (j / (M - 1) - .5) * span; let b = 255, d = 1e9; const u = x + (noise2(x * .022, z * .022, 5) - .5) * 64, v = z + (noise2(x * .022 + 40, z * .022, 9) - .5) * 64; P.forEach((p, k) => { const q = Math.hypot(p.x - u, p.z - v) - p.r * .7; if (q < d) { d = q; b = k; } }); C[j * M + i] = d > 120 && W.heightAt(x, z) < -3 ? 255 : b; }
  return C;
}
const T = 128, CELLS = new WeakMap();
/** which land a player has discovered, and the small picture of the island with everything else in grey */
class Veil {
  constructor(W, known) { this.W = W; this.span = W.map.span; this.known = known; if (known && !CELLS.has(W)) CELLS.set(W, cellsOf(W, this.span)); this.cells = known ? CELLS.get(W) : null; this.seen = new Float32Array(256); this.learn(); }
  /** what has been discovered by now. places that are new are painted again */
  learn() { if (!this.known) return; const L = this.W.places; let fresh = false; L.forEach((p, k) => { const v = this.known(p) ? 1 : 0; if (this.seen[k] !== v) { this.seen[k] = v; fresh = true; } }); return fresh; }
  /** 0: unknown land, 1: discovered. i, j on the grid of the places */
  light(i, j) { const a = i | 0, b = j | 0, u = i - a, v = j - b, C = this.cells, E = this.seen, q = b * M + a, r = a < M - 1 ? 1 : 0, d = b < M - 1 ? M : 0, t = (E[C[q]] * (1 - u) + E[C[q + r]] * u) * (1 - v) + (E[C[q + d]] * (1 - u) + E[C[q + d + r]] * u) * v; return t <= .3 ? 0 : t >= .7 ? 1 : (t - .3) / .4; }
  /** greys the rows from j0 to j1 of the small picture on q */
  grey(q, n, j0, j1) { const im = q.getImageData(0, j0, n, j1 - j0), D = im.data, wet = this.W.map.wet, o = [0, 0, 0]; for (let j = j0, k = 0; j < j1; j++) for (let i = 0; i < n; i++, k += 4) { const a = this.light(i / n * (M - 1), j / n * (M - 1)); if (a < 1) { o[0] = D[k]; o[1] = D[k + 1]; o[2] = D[k + 2]; dusk(o, wet[j * n + i]); for (let e = 0; e < 3; e++) D[k + e] += (o[e] - D[k + e]) * (1 - a); } } q.putImageData(im, 0, j0); }
}
/** the picture of the corner map. a place that is new gets its colours a few rows at a time, so that nothing stutters in the middle of a match */
export class MiniVeil extends Veil {
  constructor(W, known) { super(W, known); const make = () => { const c = document.createElement('canvas'); c.width = c.height = W.map.width; return c; }, n = this.n = W.map.width; this.q = make().getContext('2d', { willReadFrequently: true }); this.c = make(); this.out = this.c.getContext('2d'); /* worked on in q, shown from c: a picture that is read back all the time is slow to draw */ this.q.drawImage(W.map, 0, 0); this.grey(this.q, n, 0, n); this.out.drawImage(this.q.canvas, 0, 0); this.row = n; }
  /** once per picture. count: how many places the player knows */
  step(count) { if (count !== this.count) { this.count = count; if (this.learn()) this.row = 0; } if (this.row >= this.n) return; const a = this.row, b = this.row = Math.min(this.n, a + 24), h = b - a; this.q.drawImage(this.W.map, 0, a, this.n, h, 0, a, this.n, h); this.grey(this.q, this.n, a, b); this.out.drawImage(this.q.canvas, 0, a, this.n, h, 0, a, this.n, h); }
}
/** the sharp picture of the big map. step(ms) paints on, tiles near the wanted spot first */
export class Atlas extends Veil {
  constructor(W, known) {
    super(W, known); this.S = this.span > 400 ? 1536 : 1024; const c = this.c = document.createElement('canvas'); c.width = c.height = this.S; this.g = c.getContext('2d');
    const s = document.createElement('canvas'), n = s.width = s.height = W.map.width, q = s.getContext('2d', { willReadFrequently: true }); q.drawImage(W.map, 0, 0); if (known) this.grey(q, n, 0, n); this.g.imageSmoothingQuality = 'high'; this.g.drawImage(s, 0, 0, this.S, this.S);
    const e = q.getImageData(0, 0, 1, 1).data; this.sea = `rgb(${e[0]},${e[1]},${e[2]})`; this.fine = !!W.field && !W.own; this.todo = []; if (this.fine) for (let j = 0; j < this.S; j += T) for (let i = 0; i < this.S; i += T) this.todo.push([i, j]); this.row = 0; this.now = null;
  }
  get done() { return !this.now && !this.todo.length; }
  step(ms, x = 0, z = 0) {
    if (this.done) return; const end = performance.now() + ms, { S, span } = this; if (!this.things) { const c = document.createElement('canvas'); c.width = c.height = S; this.things = c.getContext('2d', { willReadFrequently: true }); drawThings(this.W, this.things, S, span, true); this.paint = groundPainter(this.W); return; }
    const o = [0, 0, 0], f = span / S, half = span / 2, H = this.W.field; while (performance.now() < end) {
      if (!this.now) { if (!this.todo.length) { this.things = null; return; } const u = (x / span + .5) * S - T / 2, v = (z / span + .5) * S - T / 2; let b = 0, d = 1e18; this.todo.forEach(([i, j], k) => { const q = (i - u) ** 2 + (j - v) ** 2; if (q < d) { d = q; b = k; } }); this.now = this.todo.splice(b, 1)[0]; this.row = 0; this.im = this.things.getImageData(this.now[0], this.now[1], T, T); }
      const D = this.im.data, [i0, j0] = this.now; for (let n = 0; n < 4 && this.row < T; n++, this.row++) { const pz = (j0 + this.row) * f - half; for (let i = 0, k = this.row * T * 4; i < T; i++, k += 4) {
        const px = (i0 + i) * f - half, y = this.paint(px, pz, o), a = D[k + 3] / 255; if (a > 0) { o[0] += (D[k] - o[0]) * a; o[1] += (D[k + 1] - o[1]) * a; o[2] += (D[k + 2] - o[2]) * a; }
        if (this.cells) { const l = this.light((i0 + i) / S * (M - 1), (j0 + this.row) / S * (M - 1)); if (l < 1) { const r = o[0], g = o[1], b = o[2]; dusk(o, a > .5 ? 0 : clamp(-y / 9 * 250, 0, 250) + (y < 0 ? 5 : 0)); if (y > .4 && a < .1) { const e = 5, q = Math.floor(y / e); if (q !== Math.floor(H.height(px + f, pz) / e) || q !== Math.floor(H.height(px, pz + f) / e)) for (let t = 0; t < 3; t++) o[t] *= .74; } if (l > 0) { o[0] += (r - o[0]) * l; o[1] += (g - o[1]) * l; o[2] += (b - o[2]) * l; } } }
        D[k] = o[0]; D[k + 1] = o[1]; D[k + 2] = o[2]; D[k + 3] = 255;
      } }
      if (this.row >= T) { this.g.putImageData(this.im, i0, j0); this.now = null; }
    }
  }
}
/** the grey and blue of land nobody has seen. wet: 0 for land, up to 255 for deep water */
function dusk(o, wet) { if (wet > 0) { const d = wet / 255; o[0] = 44 - 16 * d; o[1] = 116 - 34 * d; o[2] = 168 - 36 * d; return; } const l = clamp((o[0] * .3 + o[1] * .59 + o[2] * .11) / 255 * 1.5 - .3); o[0] = 46 + 86 * l; o[1] = 70 + 88 * l; o[2] = 86 + 88 * l; }
