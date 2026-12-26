// What every edit turns a piece into. One table feeds the colliders, the models, the edit tiles and the rules, on the server as well.
// Pieces are described in their own space: walls lie in x (-2..2) and y (0..3.2), floors, ramps and pyramids in x and z (-2..2).
// Areas are lists of [x0, x1, low0, low1, high0, high1]: a strip from x0 to x1 whose lower and upper edge may slope.
import { TILE as T, STOREY as H } from './config.js';

const F = T / 2, HP = Math.PI / 2, HALF = 1.3, DOOR = 2.15, LOW = .7, SILL = 1.05, HEAD = 2.3;
export const FULL = { wall: 511, floor: 15, ramp: 3, roof: 15 }, LAST = { wall: 511, floor: 15, ramp: 7, roof: 15 };
const rect = (x0, x1, y0, y1) => [x0, x1, y0, y0, y1, y1];
/** curved edge in n strips: f(x) = height of the edge */
const curve = (x0, x1, n, f, top) => Array.from({ length: n }, (_, i) => { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n; return top === null ? [a, b, f(a), f(b), F, F] : [a, b, f(a), f(b), top, top]; });
/** a wall with holes [x0, x1, y0, y1], up to height top */
const holes = (top, ...R) => { const xs = [...new Set([-F, F, ...R.flatMap(r => [r[0], r[1]])])].sort((a, b) => a - b), out = []; for (let i = 0; i + 1 < xs.length; i++) { const m = (xs[i] + xs[i + 1]) / 2, h = R.filter(r => r[0] < m && r[1] > m).sort((a, b) => a[2] - b[2]); let y = 0; for (const r of h) { if (r[2] > y) out.push(rect(xs[i], xs[i + 1], y, r[2])); y = Math.max(y, r[3]); } if (y < top) out.push(rect(xs[i], xs[i + 1], y, top)); } return out; };
const MID = [-.75, .75, SILL, HEAD], WIN = [-1.75, -.5, SILL, HEAD], GATE = [-.65, .65, 0, DOOR], GATE_L = [-1.8, -.5, 0, DOOR], bow = Math.sqrt;

/** id -> { name, area, gate: [x0, x1, height] of a swinging door, way: where a body fits through }. Everything that is not symmetric is turned around for the other side */
export const WALLS = {
  window: { name: 'Window', area: holes(H, MID) }, windowside: { name: 'Window', area: holes(H, WIN) }, windows: { name: 'Double window', area: holes(H, WIN, [.5, 1.75, SILL, HEAD]) },
  door: { way: 0, name: 'Door', area: holes(H, GATE), gate: [-.65, .65, DOOR] }, doorside: { way: -1.15, name: 'Door', area: holes(H, GATE_L), gate: [-1.8, -.5, DOOR] },
  doorwindow: { way: -1.15, name: 'Door + window', area: holes(H, GATE_L, [.5, 1.75, SILL, HEAD]), gate: [-1.8, -.5, DOOR] },
  half: { name: 'Half wall', area: [rect(-F, F, 0, HALF)] }, halfdoor: { way: 0, name: 'Half wall door', area: [rect(-F, -.65, 0, HALF), rect(.65, F, 0, HALF)], gate: [-.65, .65, HALF] },
  halfdoorside: { way: -1.15, name: 'Half wall door', area: [rect(-F, -1.8, 0, HALF), rect(-.5, F, 0, HALF)], gate: [-1.8, -.5, HALF] },
  low: { name: 'Low wall', area: [rect(-F, F, 0, LOW)] }, lowsmall: { way: 1, name: 'Small low wall', area: [rect(-F, -.05, 0, LOW)] },
  side: { way: 0.5, name: 'Side wall', area: [rect(-F, -.95, 0, H)] }, sidesmall: { way: 1, name: 'Small side wall', area: [rect(-F, -.15, 0, HALF)] },
  triangle: { name: 'Triangle', area: [[-F, F, 0, 0, H, .06]] }, trianglehang: { way: 1.1, name: 'Upside-down triangle', area: [[-F, F, 0, H - .06, H, H]] },
  arch: { way: 0, name: 'Arch', area: [rect(-F, -1.55, 0, H), ...curve(-1.55, 1.55, 10, x => 1.45 + 1.4 * bow(Math.max(0, 1 - (x / 1.55) ** 2)), H), rect(1.55, F, 0, H)] },
  halfarch: { way: 0.6, name: 'Half arch', area: [rect(-F, -1.4, 0, H), ...curve(-1.4, F, 9, x => 1.05 + 1.8 * bow(Math.max(0, 1 - ((F - x) / 3.4) ** 2)), H)] },
};
export const FLOORS = {
  floor34: { name: '3/4 floor', area: [rect(-F, 0, -F, F), rect(0, F, -F, 0)] }, floorhalf: { name: 'Half floor', area: [rect(-F, F, 0, F)] },
  corner: { name: 'Corner', area: curve(0, F, 7, x => F - bow(Math.max(0, F * F - (F - x) ** 2)), null) }, bridge: { name: 'Bridge', area: [[-F, 0, -F, -F, 0, F], [0, F, -F, 0, F, F]] },
};
/** pyramids: painted corners are pulled up a whole storey, the others stay down. two planes meet on the diagonal x = z:
 *  a applies where x >= z, b where z >= x. each is [slope along x, slope along z, height at the centre] */
const K = H / T;
export const ROOFS = {
  corner34: { name: '1/4 pyramid', a: [0, K, H / 2], b: [K, 0, H / 2] }, slope: { name: 'Ramp pyramid', a: [0, K, H / 2], b: [0, K, H / 2] },
  valley: { name: '1/4 inverted pyramid', a: [0, -K, H / 2], b: [-K, 0, H / 2] }, ridge: { name: 'Half inverted pyramid', a: [-K, K, H], b: [K, -K, H] },
};
/** ramps: 1 and 2 are the halves on the +x and -x side, 4 and 5 turn a corner, 6 and 7 come back. each part is [x, z, direction or -1 for a landing, height at its foot, half width, half length] */
const M = H / 2, turn = s => [[s, -1, 0, 0, 1, 1], [s, 1, -1, M, 1, 1], [-s, 1, s > 0 ? 3 : 1, M, 1, 1]], back = s => [[s, -1, 0, 0, 1, 1], [0, 1, -1, M, 2, 1], [-s, -1, 2, M, 1, 1]];
export const RAMPS = { 1: { id: 'ramphalf', name: 'Half ramp', parts: [[1, 0, 0, 0, 1, 2]] }, 2: { id: 'ramphalf2', name: 'Half ramp', parts: [[-1, 0, 0, 0, 1, 2]] }, 4: { id: 'rampl', name: 'L-shaped ramp', parts: turn(1) }, 5: { id: 'rampl2', name: 'L-shaped ramp', parts: turn(-1) }, 6: { id: 'rampu', name: 'U-shaped ramp', parts: back(1) }, 7: { id: 'rampu2', name: 'U-shaped ramp', parts: back(-1) } };
/** the side a ramp leads out of at the top, relative to the way it starts */
export const rampExit = (mask, dir) => (dir + (mask === 4 ? 3 : mask === 5 ? 1 : mask > 5 ? 2 : 0)) % 4;

// ---------------------------------------------------------------- which tiles make which shape
const S = { wall: {}, floor: {}, ramp: {}, roof: {} }, out = (...b) => b.reduce((m, k) => m & ~(1 << k), 511), keep = (...b) => b.reduce((m, k) => m | 1 << k, 0);
const wall = (mask, id, flip) => { S.wall[mask] = { id, name: WALLS[id].name, def: WALLS[id], yaw: flip ? Math.PI : 0 }; };
// tiles are counted from the lower left corner: 0 1 2 below, 3 4 5 in the middle, 6 7 8 on top
wall(out(4), 'window'); wall(out(3), 'windowside'); wall(out(5), 'windowside', 1); wall(out(3, 5), 'windows'); wall(out(1, 4), 'door'); wall(out(0, 3), 'doorside'); wall(out(2, 5), 'doorside', 1);
wall(out(6, 7, 8), 'half'); wall(out(6, 7, 8, 1, 4), 'halfdoor'); wall(out(6, 7, 8, 0, 3), 'halfdoorside'); wall(out(6, 7, 8, 2, 5), 'halfdoorside', 1); wall(keep(0, 1, 2), 'low'); wall(keep(0, 1), 'lowsmall'); wall(keep(1, 2), 'lowsmall', 1);
wall(out(0, 3, 5), 'doorwindow'); wall(out(2, 5, 3), 'doorwindow', 1); wall(keep(0, 3, 6), 'side'); wall(keep(2, 5, 8), 'side', 1); wall(keep(0, 3), 'sidesmall'); wall(keep(2, 5), 'sidesmall', 1); wall(keep(0, 1, 2, 3, 4, 6), 'triangle'); wall(keep(0, 1, 2, 4, 5, 8), 'triangle', 1); wall(out(1, 2, 5), 'trianglehang'); wall(out(0, 1, 3), 'trianglehang', 1);
wall(keep(3, 5, 6, 7, 8), 'arch'); wall(keep(0, 3, 6, 7, 8), 'halfarch'); wall(keep(2, 5, 6, 7, 8), 'halfarch', 1);
// floors and pyramids: 0 (+x +z), 1 (-x +z), 2 (-x -z), 3 (+x -z). a quarter turn back moves every corner on by one
for (let n = 0; n < 4; n++) {
  const yaw = -n * HP, a = 1 << n, b = 1 << (n + 1) % 4, c = 1 << (n + 2) % 4, F2 = (mask, id) => { S.floor[mask] = { id, name: FLOORS[id].name, def: FLOORS[id], yaw }; }, R2 = (mask, id) => { S.roof[mask] = { id, name: ROOFS[id].name, def: ROOFS[id], yaw }; };
  F2(15 & ~a, 'floor34'); F2(a | b, 'floorhalf'); F2(a, 'corner'); R2(15 & ~a, 'corner34'); R2(15 & ~(a | b), 'slope'); R2(a, 'valley'); if (n < 2) { F2(a | c, 'bridge'); R2(15 & ~(a | c), 'ridge'); }
}
for (const m in RAMPS) S.ramp[m] = { ...RAMPS[m], def: RAMPS[m], yaw: 0 };
/** the shape these tiles stand for, or null: only the shapes of the table exist */
export const shapeOf = (kind, mask) => mask === FULL[kind] ? { id: 'full', name: { wall: 'Wall', floor: 'Floor', ramp: 'Ramp', roof: 'Pyramid' }[kind], yaw: 0 } : S[kind]?.[mask] || null;
export const masksOf = kind => Object.keys(S[kind]).map(Number);

// ---------------------------------------------------------------- ramps are drawn as a path over four tiles
// tile 0 and 1 at the foot, 2 and 3 at the top, even numbers on the +x side
export const tileAt = n => [n & 1 ? -1 : 1, n > 1 ? 1 : -1];
/** direction of a step from tile a to tile b, or -1 when they do not touch */
export const stepOf = (a, b) => { const [x, z] = tileAt(a), [u, v] = tileAt(b); return x !== u && z !== v || a === b ? -1 : v > z ? 0 : u > x ? 1 : v < z ? 2 : 3; };
/** what a stroke over the tiles builds: two tiles half a ramp, three a corner, four there and back, always uphill in the direction of the stroke.
 *  whole = the stroke started between two tiles and left them in this direction: a full ramp */
export function rampFrom(dir, path, whole = -1) {
  if (whole >= 0) return { dir: (dir + whole) % 4, mask: 3 }; if (path.length < 2) return null; const d = stepOf(path[0], path[1]); if (d < 0) return null; const [x, z] = tileAt(path[0]), side = x * [1, 0, -1, 0][d] - z * [0, 1, 0, -1][d] > 0 ? 0 : 1;
  return { dir: (dir + d) % 4, mask: [1, 4, 6][path.length - 2] + side };
}
/** the stroke that would draw a ramp of this shape */
export const pathOf = mask => ({ 1: [0, 2], 2: [1, 3], 4: [0, 2, 3], 5: [1, 3, 2], 6: [0, 2, 3, 1], 7: [1, 3, 2, 0] })[mask] || null;
/** height of an edited pyramid above its base at x, z in its own space */
export const roofAt = (def, x, z) => { const [gx, gz, h] = x >= z ? def.a : def.b; return h + gx * x + gz * z; };
