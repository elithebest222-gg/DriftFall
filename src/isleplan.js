// An island from above, drawn from its data: on the small map in a game, and as the picture of a game in the menu.
import { BASES, DEVICES } from './islands.js';
import { SIDES, TILE as T } from './config.js';
import { ZONE } from './rules.js';

const MAT = { wood: '#c98f52', stone: '#b9b2a4', metal: '#8ba3b8' }, EDGE = { wood: '#7a4c1f', stone: '#5f5a50', metal: '#2f4557' }, GREEN = /^(oak|elm|maple|pine|fir|palm|holopalm|bush|flower|fern|plant|hay|corn|cactus|saguaro|xmas)/, BIG = { container: [2.4, 6], car_sedan: [2, 4.4], car_pickup: [2, 4.8], car_van: [2.1, 5], barrier: [3, .7], fence_wood: [4, .3], fence_farm: [4, .3], fence_chain: [4, .3], plane: [9, 9], cargoplane: [14, 14], crane: [3, 3] };
/** X, Y: metres to pixels, k: pixels in a metre */
export function paintPlan(c, X, Y, k, d) {
  const box = (x, z, w, h, yaw = 0) => { c.save(); c.translate(X(x), Y(z)); c.rotate(-yaw); c.fillRect(-w * k / 2, -h * k / 2, w * k, h * k); c.restore(); }, P = [...d.pieces].sort((a, b) => a[2] - b[2]), dot = (x, z, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(X(x), Y(z), Math.max(1.5, r * k), 0, 7); c.fill(); };
  for (const [kind, i, L, j, , dir, mat] of P) {
    if (kind === 'wall') continue; c.fillStyle = MAT[mat]; c.globalAlpha = Math.min(1, .8 + L * .1); c.fillRect(X(i * T), Y(j * T), T * k + .5, T * k + .5); c.globalAlpha = 1; if (kind === 'floor') continue;
    c.fillStyle = '#ffffff9a'; if (kind === 'ramp') { const x = i * T + T / 2, z = j * T + T / 2, a = dir * Math.PI / 2, u = Math.sin(a), v = Math.cos(a); c.beginPath(); c.moveTo(X(x + u * 1.5), Y(z + v * 1.5)); c.lineTo(X(x - u * 1.1 + v * 1.4), Y(z - v * 1.1 - u * 1.4)); c.lineTo(X(x - u * 1.1 - v * 1.4), Y(z - v * 1.1 + u * 1.4)); c.fill(); } else box(i * T + T / 2, j * T + T / 2, 1.6, 1.6, .785);
  }
  for (const [kind, i, , j, ax, , mat] of P) if (kind === 'wall') { c.fillStyle = EDGE[mat]; const w = Math.max(1.5, .7 * k); if (ax) c.fillRect(X(i * T) - w / 2, Y(j * T), w, T * k); else c.fillRect(X(i * T), Y(j * T) - w / 2, T * k, w); }
  for (const [type, x, , z, yaw, o] of d.items) {
    if (type.startsWith('o:')) { const n = type.slice(2), B = BIG[n]; if (B) { c.fillStyle = '#4a5160'; box(x, z, ...B, yaw); } else dot(x, z, GREEN.test(n) ? 1.6 : .8, GREEN.test(n) ? '#2f7d3a' : '#7b5a3a'); continue; } const col = type === 'start' && o ? SIDES[o - 1].color : DEVICES[type][2];
    if (type === 'zone') { c.strokeStyle = col; c.lineWidth = Math.max(1.5, .5 * k); c.beginPath(); c.arc(X(x), Y(z), ZONE.r * k, 0, 7); c.stroke(); c.fillStyle = col + '50'; c.fill(); } else if (type === 'wall' || type === 'gate') { c.fillStyle = col; box(x, z, 4, .5, yaw); } else if (type === 'hot' || type === 'vanish') { c.fillStyle = col; box(x, z, 3.2, 3.2, yaw); } else if (type !== 'sign' && type !== 'target') dot(x, z, 1.1, col);
  }
}
const seen = new WeakMap();
/** the picture of a game: as close as everything on it allows */
export function planOf(d, w = 320, h = 180) {
  if (seen.has(d)) return seen.get(d); let x0 = -24, x1 = 24, z0 = -24, z1 = 24; if (d.items.length || d.pieces.length) { const xs = [...d.items.map(e => e[1]), ...d.pieces.flatMap(p => [p[1] * T, p[1] * T + T])], zs = [...d.items.map(e => e[3]), ...d.pieces.flatMap(p => [p[3] * T, p[3] * T + T])]; x0 = Math.min(...xs) - 3; x1 = Math.max(...xs) + 3; z0 = Math.min(...zs) - 3; z1 = Math.max(...zs) + 3; }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), turn = (z1 - z0) > (x1 - x0), a = turn ? z1 - z0 : x1 - x0, b = turn ? x1 - x0 : z1 - z0, k = Math.min(w / a, h / b, 6), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; c.fillStyle = BASES[d.base][1] === 'studio' ? '#4f8f52' : '#6fae4e'; c.fillRect(0, 0, w, h); c.translate(w / 2, h / 2); if (turn) c.rotate(-Math.PI / 2);
  c.strokeStyle = '#00000018'; c.lineWidth = 1; c.beginPath(); for (let t = -80; t <= 80; t++) { c.moveTo(t * T * k, -999); c.lineTo(t * T * k, 999); c.moveTo(-999, t * T * k); c.lineTo(999, t * T * k); } c.stroke(); paintPlan(c, x => (x - mx) * k, z => (z - mz) * k, k, d); const u = cv.toDataURL('image/webp', .85); seen.set(d, u); return u;
}
/** the small map of a match gets what the maker has built. the picture of the ground is shared, so this is a copy */
export function planMap(map, d) { const cv = document.createElement('canvas'); cv.width = map.width; cv.height = map.height; cv.span = map.span; const c = cv.getContext('2d'), k = map.width / map.span; c.drawImage(map, 0, 0); paintPlan(c, x => (x + map.span / 2) * k, z => (z + map.span / 2) * k, k, d); return cv; }
