// Ground squares: a landscape that was cut into square files. Each one has a short head { n, grass, hole }, then n x n points (height and slope), then how much grass grows there.
// The Maker puts them side by side on a board of 4 x 4 places, or as many as the land needs. They are for trying things out in one's own browser: a map made of them is played there, there is no download for GitHub.
import { clamp, smooth } from './util.js';

export const LAND = /\.dfland$/i, BOARD = 4, WIDEST = 12, SEA = -45; const MAGIC = 'DFLAND01', APART = 4, SOFT = .16, enc = new TextEncoder(), dec = new TextDecoder();   // points are 4 m apart. SOFT: how much of a square bends so that it meets one that does not belong next to it

/** how many places a board has along one side */
export const across = at => Math.round(Math.sqrt(at.length));
/** the part of a board that is played on. cut: [column, row, how many squares wide], or nothing for all of it */
export const cutOut = (at, cut) => { if (!cut) return at; const n = across(at); return at.map((k, i) => { const x = i % n - cut[0], y = Math.floor(i / n) - cut[1]; return x >= 0 && y >= 0 && x < cut[2] && y < cut[2] ? k : -1; }); };
/** the head of a square, or null. b: at least its beginning, size: how long the whole file is */
export function headOfSquare(b, size = b.length) {
  if (b.length < 16) return null; const L = b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24; if (L < 8 || L > 400 || 4 + L > b.length || b[4] !== 123) return null; let J; try { J = JSON.parse(dec.decode(b.subarray(4, 4 + L))); } catch { return null; }
  const n = J?.n; if (!Number.isInteger(n) || n < 9 || n > 1025) return null; const per = 4 + !!J.grass + !!J.hole, start = size - n * n * per; return start >= 4 + L && start < 4 + L + 64 ? { n, grass: !!J.grass, hole: !!J.hole, start } : null;
}
/** a whole square: heights in metres, grass 0..255 or null */
export function readSquare(b) {
  const H = headOfSquare(b); if (!H) throw new Error('it is no ground square'); const { n, start } = H, high = new Float32Array(n * n), V = new DataView(b.buffer, b.byteOffset, b.byteLength); let low = Infinity, top = -Infinity, green = 0; for (let i = 0; i < n * n; i++) { const v = high[i] = (V.getUint16(start + i * 4, true) - 32768) / 128; if (v < low) low = v; if (v > top) top = v; }
  const grass = H.grass ? b.slice(start + n * n * 4, start + n * n * 5) : null; if (grass) for (let i = 0; i < grass.length; i++) if (high[i] > SEA) green += grass[i] / 255; return { n, high, grass, low, top, green: green / (n * n), wide: (n - 1) * APART };
}
/** one side of a square, from left to right or from top to bottom. s: 0 left, 1 right, 2 top, 3 bottom */
const side = (S, s, k) => { const n = S.n, h = S.high; return h[s === 0 ? k * n : s === 1 ? k * n + n - 1 : s === 2 ? k : (n - 1) * n + k]; };
/** do two squares belong next to each other? the points on their common line are the same then. a level line says nothing */
export function joins(a, b, down) { if (a.n !== b.n) return false; const s = down ? 3 : 1; let d = 0, lo = Infinity, hi = -Infinity; for (let k = 0; k < a.n; k++) { const v = side(a, s, k); d += Math.abs(v - side(b, s - 1, k)); if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo > 1 && d / a.n < .05; }
/** what belongs together: a list of groups, the best one first. a group is a list of [square, column, row] */
export function groupsOf(L) {
  const seen = new Set(), out = []; for (let i = 0; i < L.length; i++) { if (seen.has(i)) continue; const G = [[i, 0, 0]]; seen.add(i); for (const [a, x, y] of G) for (let b = 0; b < L.length; b++) { if (seen.has(b)) continue; const at = joins(L[a], L[b], false) ? [x + 1, y] : joins(L[b], L[a], false) ? [x - 1, y] : joins(L[a], L[b], true) ? [x, y + 1] : joins(L[b], L[a], true) ? [x, y - 1] : null; if (!at || G.some(g => g[1] === at[0] && g[2] === at[1])) continue; const xs = [...G.map(g => g[1]), at[0]], ys = [...G.map(g => g[2]), at[1]]; if (Math.max(...xs) - Math.min(...xs) >= WIDEST || Math.max(...ys) - Math.min(...ys) >= WIDEST) continue; seen.add(b); G.push([b, ...at]); } const x0 = Math.min(...G.map(g => g[1])), y0 = Math.min(...G.map(g => g[2])); out.push(G.map(([k, x, y]) => [k, x - x0, y - y0])); }
  const worth = G => G.length * 10 + G.reduce((s, g) => s + L[g[0]].green, 0) / G.length; return out.sort((a, b) => worth(b) - worth(a));
}
/** puts squares onto the board, groups stay together. all: as many as there is room for, else only the best group. @returns the board: a list of 16 or more, always as many rows as columns, a square or -1 */
export function lay(L, all) {
  const Gs = all ? groupsOf(L) : groupsOf(L).slice(0, 1); let n = BOARD; for (const [, x, y] of Gs[0] || []) n = Math.max(n, x + 1, y + 1);
  for (; ; n++) { const B = Array(n * n).fill(-1); let left = 0; for (const G of Gs) { left++; place: for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (G.every(([, i, j]) => x + i < n && y + j < n && B[(y + j) * n + x + i] < 0)) { for (const [k, i, j] of G) B[(y + j) * n + x + i] = k; left--; break place; } } if (!left || n >= WIDEST) return B; }
}

/** the board and its squares -> one file, the ground of a map. cut: only this part of it is played on */
export function packLand(files, board, cut) { const parts = [], L = []; let at = 0; for (const b of files) { L.push([at, b.length]); parts.push(b); at += b.length; } const head = enc.encode(JSON.stringify({ board, files: L, cut: cut || undefined })), out = new Uint8Array(12 + head.length + at); out.set(enc.encode(MAGIC)); new DataView(out.buffer).setUint32(8, head.length, true); out.set(head, 12); parts.forEach((b, i) => out.set(b, 12 + head.length + L[i][0])); return out; }
export function openLand(buf) {
  const u = new Uint8Array(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength), bad = () => { throw new Error('it is damaged. Put the squares into the Maker again'); }; if (u.length < 12 || dec.decode(u.subarray(0, 8)) !== MAGIC) bad(); const n = new DataView(u.buffer, u.byteOffset).getUint32(8, true); if (12 + n > u.length) bad(); let J; try { J = JSON.parse(dec.decode(u.subarray(12, 12 + n))); } catch { bad(); }
  if (!Array.isArray(J.files) || J.files.length > 400 || !Array.isArray(J.board)) bad(); const files = J.files.map(f => { const a = 12 + n + f?.[0], e = a + f?.[1]; if (!(a >= 12 + n && e > a && e <= u.length)) bad(); return u.slice(a, e); }); const w = Math.min(WIDEST, Math.max(BOARD, Math.ceil(Math.sqrt(J.board.length)))), C = J.cut, cut = Array.isArray(C) && C.length === 3 && C.every(Number.isInteger) && C[0] >= 0 && C[1] >= 0 && C[2] > 0 && Math.max(C[0], C[1]) + C[2] <= w ? C : null; return { files, cut, board: Array.from({ length: w * w }, (_, i) => Number.isInteger(J.board[i]) && J.board[i] >= 0 && J.board[i] < files.length ? J.board[i] : -1) };
}
/**
 * The ground that a board makes. Squares that do not belong together are bent near their common line until they meet, so there is no wall between them.
 * @returns { metres: how wide it really is, wide, deep (the longer side is 1), sea: the height the water should have, heights(u, v), grass(u, v) }, both NaN where no square lies
 */
export function readLand(buf) {
  const { files, board, cut } = openLand(buf), wide = across(board), S = cutOut(board, cut).map(k => k < 0 ? null : readSquare(files[k])), on = S.map((s, i) => s && [i % wide, Math.floor(i / wide)]).filter(Boolean); if (!on.length) throw new Error('no square lies on the board'); const n = S.find(Boolean).n; if (S.some(s => s && s.n !== n)) throw new Error('the squares on the board have different sizes');
  const x0 = Math.min(...on.map(p => p[0])), y0 = Math.min(...on.map(p => p[1])), cols = Math.max(...on.map(p => p[0])) - x0 + 1, rows = Math.max(...on.map(p => p[1])) - y0 + 1, at = (c, r) => c < 0 || r < 0 || c >= cols || r >= rows ? null : S[(r + y0) * wide + c + x0], q = n - 1, M = new Map(), f = d => 1 - smooth(0, SOFT, d);
  // corners: the middle of all squares that touch there
  const corner = (c, r) => { let s = 0, k = 0; for (const [a, b, i] of [[c, r, 0], [c - 1, r, q], [c, r - 1, q * n], [c - 1, r - 1, n * n - 1]]) { const Q = at(a, b); if (Q) { s += Q.high[i]; k++; } } return s / k; };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const Q = at(c, r); if (!Q) continue; const N = [at(c - 1, r), at(c + 1, r), at(c, r - 1), at(c, r + 1)], C = [corner(c, r), corner(c + 1, r), corner(c, r + 1), corner(c + 1, r + 1)], own = [Q.high[0], Q.high[q], Q.high[q * n], Q.high[n * n - 1]], off = C.map((v, i) => v - own[i]);
    // along each side: what is missing to the middle of both squares, and at its ends to the corners
    const E = N.map((P, s) => { const [a, b] = [[0, 2], [1, 3], [0, 1], [2, 3]][s], mid = k => P ? (side(P, s ^ 1, k) - side(Q, s, k)) / 2 : 0, ea = off[a] - mid(0), eb = off[b] - mid(q); return Float32Array.from({ length: n }, (_, k) => mid(k) + ea * f(k / q) + eb * f(1 - k / q)); }), high = Q.high.slice();
    if (E.some(e => e.some(v => Math.abs(v) > .02))) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const l = f(i / q), R = f(1 - i / q), t = f(j / q), b = f(1 - j / q); if (l || R || t || b) high[j * n + i] += E[0][j] * l + E[1][j] * R + E[2][i] * t + E[3][i] * b - off[0] * l * t - off[1] * R * t - off[2] * l * b - off[3] * R * b; }
    M.set(r * cols + c, { high, grass: Q.grass });
  }
  const long = Math.max(cols, rows), look = (what, u, v) => { const x = clamp(u, 0, 1) * cols, y = clamp(v, 0, 1) * rows, c = Math.min(cols - 1, Math.floor(x)), r = Math.min(rows - 1, Math.floor(y)), Q = M.get(r * cols + c)?.[what]; if (!Q) return NaN; const a = (x - c) * q, b = (y - r) * q, i = Math.min(q - 1, Math.floor(a)), j = Math.min(q - 1, Math.floor(b)), s = a - i, t = b - j, k = j * n + i; return (Q[k] * (1 - s) + Q[k + 1] * s) * (1 - t) + (Q[k + n] * (1 - s) + Q[k + n + 1] * s) * t; };
  // the water: where the coast is. land far from it lies as low as it can, or it would be a table mountain in the sea
  const some = []; for (const { high } of M.values()) for (let i = 0; i < high.length; i += 13) some.push(high[i]); some.sort((a, b) => a - b); return { metres: long * q * APART, wide: cols / long, deep: rows / long, sea: Math.max(SEA, some[Math.floor(some.length * .02)] - 4), heights: (u, v) => look('high', u, v), grass: (u, v) => { const g = look('grass', u, v); return g / 255; } };
}
/** a small picture of a square from above, w x w pixels as RGBA */
export function drawSquare(S, w) {
  const out = new Uint8ClampedArray(w * w * 4), { n, high, grass } = S, h = (i, j) => high[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)]; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = Math.round(x / (w - 1) * (n - 1)), j = Math.round(y / (w - 1) * (n - 1)), v = h(i, j), dx = (h(i + 1, j) - h(i - 1, j)) / (2 * APART), dy = (h(i, j + 1) - h(i, j - 1)) / (2 * APART), l = 1 / Math.hypot(dx, dy, 1), g = grass ? grass[j * n + i] / 255 : 1, wet = smooth(SEA + 3, SEA - 3, v) || 0, stone = smooth(.7, 1, Math.hypot(dx, dy)), light = clamp((dx * .5 + dy * .5 + .85) * l, .25, 1.25), k = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) { let p = [190, 164, 122][c] * (1 - g) + [104, 170, 74][c] * g; p += ([150, 146, 140][c] - p) * stone; p *= light; p += ([52, 140, 190][c] * (.85 + .15 * light) - p) * (v < SEA ? 1 : wet); out[k + c] = p; } out[k + 3] = 255; } return out;
}
