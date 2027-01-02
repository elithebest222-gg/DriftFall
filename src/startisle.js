// The start island: a small island far out in the sea where everybody runs around before a battle royale, until the bus takes them along.
// It is part of the ground of every map, so walking, water, grass and the map know it without anything special. Nobody can get hurt there, and nothing from there comes along.
import { fbm, lerp, rng, smooth } from './util.js';
import { HALF } from './config.js';
import { N, STEP } from './terrain.js';

export const SIZE = 38;
const REACH = 1.32, ROOM = 56, FAR = 440;
/** distance of its shore in every direction */
const shore = a => SIZE * (1 + .1 * Math.sin(a * 3 + .6) + .06 * Math.sin(a * 5 + 2));
const each = (x0, z0, f) => { const r = SIZE * REACH * 1.15, a = v => Math.max(1, Math.floor((v - r + HALF) / STEP)), b = v => Math.min(N - 2, Math.ceil((v + r + HALF) / STEP)); for (let j = a(z0); j <= b(z0); j++) for (let i = a(x0); i <= b(x0); i++) f(j * N + i, i * STEP - HALF - x0, j * STEP - HALF - z0); };

/** the place furthest out with nothing but deep sea around it */
function sea(F) {
  let best = null, far = 0; for (let x = -FAR; x <= FAR; x += 8) for (let z = -FAR; z <= FAR; z += 8) { const d = Math.hypot(x, z); if (d <= far) continue; let free = true; for (let u = -ROOM; u <= ROOM && free; u += 4) for (let v = -ROOM; v <= ROOM; v += 4) if (u * u + v * v < ROOM * ROOM && F.height(x + u, z + v) > -2.5) { free = false; break; } if (free) { best = { x, z }; far = d; } }
  return best;
}
/** puts it into the ground of a map. the same on every machine. returns {x, z}, or null when there is no room */
export function raise(F) {
  if (F.isle !== undefined) return F.isle; const at = sea(F); if (!at) return F.isle = null; const { x, z } = at;
  each(x, z, (k, u, v) => {
      const d = Math.hypot(u, v) / shore(Math.atan2(v, u)); if (d > REACH) return; const n = fbm((x + u) * .05, (z + v) * .05, 3, 3), hill = 3.4 * (1 - smooth(5, 17, Math.hypot(u + 17, v - 14))), y = F.h[k] = Math.max(F.h[k], lerp(3.17 + hill, -7, smooth(.74, REACH, d)));
      const q = k * 4, M = F.mask, T = F.mask2, path = 1 - smooth(1.6, 3.2, Math.abs(Math.hypot(u, v) - 13)); M[q] = 255 * Math.max(path, smooth(.72, .8, n) * .5) * (1 - smooth(.7, .8, d)); M[q + 1] = 255 * (1 - smooth(1.7, 2.7, y + (n - .5) * 1.6)); M[q + 2] = M[q + 3] = T[q] = T[q + 1] = T[q + 2] = 0; T[q + 3] = 255 * fbm((x + u) * .018, (z + v) * .018, 4, 8);
    }); return F.isle = at;
}

/** what stands on it [model, x, z, turn, size] */
const THINGS = [['hut', 20, -15, -.9], ['campfire', -4, 20, 0], ['tent', -9, 24, 2.5], ['tent', 1, 26, 3.5], ['car_pickup', 24, 7, .5], ['crate', 9, 16, .2], ['crate', 10.5, 16.2, .5], ['crate', 9.7, 16.1, .9, 1, 1], ['crate', -22, -8, .1], ['barrel', -23.5, -9.5, 0], ['barrel', -22.3, -10.4, 1], ['hay', 14, 23, .4], ['hay', 15.8, 22.2, 1.9], ['barrier', -13, -17, .6], ['barrier', -9, -20, .3], ['rock1', -27, 3, 1], ['rock2', 27, 18, 2], ['boat', 4, -36, 1.2], ['umbrella', 12, -30, 0], ['sunbed', 14, -30.5, .2], ['sunbed', 9.8, -30.2, -.1],
  ['oak', -14, 7, 0, .95], ['oak', -21, 20, 2, 1.05], ['elm', -25, 13, 1, .9], ['oak', 18, 27, 4, .9], ['elm', 28, -2, 3, .85], ['palm', 20, -27, .5], ['palm', -2, -31, 2], ['palm', -18, -25, 4], ['palm', -31, -7, 5], ['palm', 32, 11, 1], ['bush', -16, 10, 0], ['bush', 21, 23, 1], ['bush', -11, -13, 2], ['flowerbush', 16, 12, 0], ['flowerbush', -19, 4, 2]];
/** the bus waits here: middle, turn, and its sides as [x, y, z, half sizes] */
export const PARK = { x: 0, z: -5, yaw: .35, up: 0, sides: [[0, 1.5, 0, 1.45, 1.5, 3.9]] };

export function furnishIsle(w, at) {
  const H = (x, z) => w.field.height(x, z); for (const [n, x, z, yaw, scale = 1, up = 0] of THINGS) w.props.add(w.kind === 'reload' && /palm/.test(n) ? 'oak' : n, at.x + x, H(at.x + x, at.z + z) + up * 1.02 - (scale === 1 ? 0 : .1), at.z + z, yaw, { scale });
  const P = w.physics, L = [], R = rng(11); for (let k = 0; L.length < 48 && k < 400; k++) { const a = R() * 6.283, r = 7.5 + Math.sqrt(R()) * 19, x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r, y = H(x, z); let hit = y < 2.4 || Math.hypot(x - at.x - PARK.x, z - at.z - PARK.z) < 6.5; P.query(x - 1, z - 1, x + 1, z + 1, () => { hit = true; }); if (!hit && !L.some(s => Math.hypot(s[0] - x, s[2] - z) < 2.6)) L.push([x, y + .02, z, a + Math.PI]); }
  w.isle = { x: at.x, z: at.z, r: SIZE, seats: L };
}
/** is this place on it or in the water around it? */
export const onIsle = (w, x, z) => !!w.isle && Math.hypot(x - w.isle.x, z - w.isle.z) < SIZE * 2;
