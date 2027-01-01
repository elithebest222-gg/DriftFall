// Games that come with the page, made of the same things a player has in the editor. They can be played as they are, or copied and changed.
// One part of an island is written down and then turned around the middle two or four times, so no side has it better.
import { blank, clean } from './islands.js';

const HP = Math.PI / 2, CUT = { door: 493, window: 495, half: 63, arch: 488 }, FULL = { wall: 511, floor: 15, ramp: 3, roof: 15 };
class Plan {
  /** turns: how often everything is there. 4: seen the same from every side, 2: from both ends */
  constructor(turns) { this.turns = turns; this.items = []; this.pieces = new Map(); }
  /** a piece on the grid, in tiles of four metres */
  put(kind, i, L, j, { ax = 0, dir = 0, cut, mat = 'stone' } = {}) {
    for (let k = 0; k < 4; k++) { if (!(k % (4 / this.turns))) this.pieces.set([kind === 'wall' ? 'w' + ax : kind, i, L, j].join(), [kind, i, L, j, ax, dir, mat, CUT[cut] || FULL[kind]]); if (kind !== 'wall') [i, j] = [j, -i - 1]; else { [i, j] = [j, ax ? -i : -i - 1]; ax = 1 - ax; } dir = (dir + 1) % 4; } return this;
  }
  /** a device or an object, in metres. o may be one value for every turn */
  add(type, x, z, { y = 0, yaw = 0, o = 0 } = {}) { let n = 0; for (let k = 0; k < 4; k++) { if (!(k % (4 / this.turns))) this.items.push([type, x, y, z, Math.round((yaw + k * HP) % (4 * HP) * 1000) / 1000, Array.isArray(o) ? o[n++] : o]); [x, z] = [z, -x]; } return this; }
  /** something that is there only once */
  one(type, x, z, { y = 0, yaw = 0, o = 0 } = {}) { this.items.push([type, x, y, z, yaw, o]); return this; }
  /** a wall all around, so nobody runs off. a, b: how many tiles from the middle */
  around(a, b = a, high = 2) { for (let L = 0; L < high; L++) for (let k = -a; k < a; k++) this.put('wall', k, L, b, { mat: 'metal' }); if (this.turns === 2) for (let L = 0; L < high; L++) for (let k = -b; k < b; k++) this.put('wall', a, L, k, { ax: 1, mat: 'metal' }); return this; }
  is(name, rules, base = 'deck') { return clean({ ...blank(base), name, rules, items: this.items, pieces: [...this.pieces.values()] }); }
}

function ladder() {
  const P = new Plan(4).around(7); P.put('floor', 0, 1, 0, { mat: 'metal' }).put('ramp', 0, 0, -2, { dir: 0 }).put('wall', 0, 1, 1, { cut: 'half' }).put('wall', -1, 0, 1, { cut: 'window' });
  // a hut in every corner, with a way up to its roof
  for (const i of [3, 4]) for (const j of [3, 4]) P.put('floor', i, 1, j, { mat: 'wood' }); P.put('wall', 3, 0, 3, { cut: 'door', mat: 'wood' }).put('wall', 4, 0, 3, { cut: 'window', mat: 'wood' }).put('wall', 3, 0, 3, { ax: 1, cut: 'window', mat: 'wood' }).put('wall', 3, 0, 4, { ax: 1, cut: 'door', mat: 'wood' }).put('wall', 4, 0, 5, { mat: 'wood' }).put('wall', 3, 0, 5, { cut: 'arch', mat: 'wood' }).put('wall', 5, 0, 3, { ax: 1, mat: 'wood' }).put('wall', 5, 0, 4, { ax: 1, cut: 'window', mat: 'wood' });
  P.put('ramp', 2, 0, 4, { dir: 1, mat: 'wood' }).put('wall', 4, 1, 3, { cut: 'half', mat: 'wood' }).put('wall', 5, 1, 4, { ax: 1, cut: 'half', mat: 'wood' });
  P.add('start', 25, 5, { yaw: -HP }).add('start', 24, 24, { yaw: -2.36 }).add('o:container', 14, -5, { yaw: .4 }).add('o:crate', 8, 11).add('o:barrier', 9, 2, { yaw: HP }).add('o:crate', 23, -9).add('heal', 2, 18); return P.is('Weapon Ladder', { win: 'ladder', size: 8, time: 10, back: 2, build: false, solid: true, kit: [], shield: 50, rare: 3 });
}
function tower() {
  const P = new Plan(2).around(8, 12); for (const i of [-2, -1, 0, 1]) for (const j of [0, 1]) P.put('floor', i, 1, j, { mat: 'metal' }); P.put('ramp', -1, 0, 2, { dir: 2 }).put('ramp', 0, 0, 2, { dir: 2 }).put('ramp', 2, 0, 0, { dir: 3 });
  P.put('wall', 1, 1, 2, { cut: 'half' }).put('wall', -2, 1, 2, { cut: 'half' }).put('wall', 2, 1, 1, { ax: 1, cut: 'half' }).put('wall', 1, 0, 2).put('wall', -2, 0, 2, { cut: 'window' }).put('wall', 2, 0, 1, { ax: 1, cut: 'door' });
  for (const i of [-6, 5]) { P.put('wall', i, 0, 4).put('wall', i, 0, 7, { cut: 'window' }); } P.put('wall', -1, 0, 6).put('wall', 0, 0, 6).put('wall', -3, 0, 5, { cut: 'half' }).put('wall', 2, 0, 5, { cut: 'half' }).put('floor', 5, 1, 2, { mat: 'wood' }).put('wall', 5, 0, 3, { mat: 'wood' }).put('wall', 6, 0, 2, { ax: 1, mat: 'wood' }).put('ramp', 4, 0, 2, { dir: 1, mat: 'wood' });
  for (const x of [-12, -4, 4, 12]) P.add('start', x, 43, { yaw: 2 * HP, o: [2, 1] }); P.add('o:container', -22, 22, { yaw: .2 }).add('o:barrier', 10, 32).add('o:barrier', -10, 32).add('o:crate', 18, 36).add('item', 26, 2, { o: 'shield' }).one('zone', 0, 0, { y: 3.3 }); return P.is('Hold the Tower', { win: 'zone', sides: 'teams', size: 8, goal: 120, time: 8, back: 4, solid: true, kit: ['ar', 'pump', 'smg', 'mini', 'shock'], shield: 100, rare: 3 });
}
function last() {
  const P = new Plan(4).around(6, 6, 3); P.put('wall', 0, 0, 1, { cut: 'window' }).put('floor', 0, 1, 0).put('wall', 2, 0, 3, { mat: 'wood' }).put('wall', 2, 0, 3, { ax: 1, mat: 'wood', cut: 'door' }).put('floor', 2, 1, 3, { mat: 'wood' }).put('wall', 3, 0, 3, { ax: 1, mat: 'wood' }).put('wall', -4, 0, 4, { mat: 'wood', cut: 'half' }).put('ramp', -3, 0, 2, { dir: 0, mat: 'wood' });
  P.add('start', 20, 6, { yaw: -HP }).add('start', 20, 20, { yaw: -2.36 }).add('o:crate', 6, 16); return P.is('Last One Standing', { win: 'rounds', size: 6, goal: 3, time: 3, kit: ['pump', 'ar', 'smg', 'mini', 'shock'], shield: 100, rare: 3, endless: true });
}
function yard() {
  const P = new Plan(2).around(8, 13); for (const [x, z, yaw] of [[-20, 8, 0], [-8, 14, HP], [12, 9, 0], [22, 20, HP], [-16, 27, HP], [2, 26, 0], [-26, 36, 0], [26, 34, 0]]) P.add('o:container', x, z, { yaw }); for (const [x, z] of [[-3, 7], [6, 19], [-22, 20], [16, 30], [-10, 36]]) P.add('o:crate', x, z); P.add('o:crane', 26, 6, { yaw: HP }).add('o:barrier', 0, 38).add('o:barrier', 12, 40).add('o:barrier', -14, 42);
  for (const i of [-4, -3, 2, 3]) P.put('floor', i, 1, 11, { mat: 'metal' }); P.put('ramp', -2, 0, 11, { dir: 3 }).put('ramp', 1, 0, 11, { dir: 1 }).put('wall', -4, 1, 11, { cut: 'half' }).put('wall', -3, 1, 11, { cut: 'half' }).put('wall', 2, 1, 11, { cut: 'half' }).put('wall', 3, 1, 11, { cut: 'half' });
  for (const x of [-20, -10, 0, 10, 20]) P.add('start', x, 49, { yaw: 2 * HP, o: [2, 1] }); P.one('gun', 0, 0, { o: 'launcher' }).add('item', 29, 0, { o: 'medkit' }).add('item', 0, 30, { o: 'shield' }); return P.is('Container Yard', { win: 'elims', sides: 'teams', size: 10, goal: 30, time: 8, back: 3, build: false, solid: true, kit: ['ar', 'pump', 'grenade', 'mini'], shield: 50, rare: 2 });
}
function snipers() {
  const P = new Plan(2).around(7, 12, 3); for (let i = -5; i < 5; i++) { P.put('floor', i, 2, 10, { mat: 'wood' }).put('wall', i, 2, 10, { mat: 'wood', cut: i % 3 ? 'half' : 'window' }); if (i % 2) P.put('wall', i, 0, 10, { mat: 'wood', cut: 'arch' }).put('wall', i, 1, 10, { mat: 'wood', cut: 'window' }); } P.put('ramp', -6, 0, 9, { dir: 0, mat: 'wood' }).put('floor', -6, 1, 10, { mat: 'wood' }).put('ramp', 5, 1, 10, { dir: 3, mat: 'wood' }).put('floor', 5, 1, 11, { mat: 'wood' }).put('ramp', 4, 0, 11, { dir: 1, mat: 'wood' }).put('ramp', -6, 1, 11, { dir: 1, mat: 'wood' });
  for (const [i, j] of [[-5, 4], [-1, 2], [3, 5], [0, 7]]) P.put('wall', i, 0, j).put('wall', i, 0, j - 1, { ax: 1, cut: 'half' }); P.add('o:rock2', 9, 6).add('o:rock1', -13, 11).add('o:barrier', 16, 25); for (const x of [-12, -4, 4, 12]) P.add('start', x, 42, { y: 6.5, yaw: 2 * HP, o: [2, 1] }); return P.is('Sniper Towers', { win: 'elims', sides: 'teams', size: 4, goal: 15, time: 6, back: 3, build: false, solid: true, kit: ['sniper', 'revolver', 'bandage'], shield: 50, siphon: true, rare: 3 });
}
function race() {
  const P = new Plan(1), wood = { mat: 'wood' }; for (let j = -14; j < 14; j++) { P.put('wall', -12, 0, j, { ax: 1 }); if (j < 12) P.put('wall', -9, 0, j, { ax: 1 }); } for (let i = -12; i < -9; i++) P.put('wall', i, 0, -14); for (let x = -46; x < -37; x += 3) P.one('start', x, -52);
  P.one('sign', -45, -47, { yaw: 2 * HP, o: 'Jump over the red fields' }); for (const z of [-40, -32, -24]) for (const x of [-46, -42.5, -39]) P.one('hot', x, z); P.one('check', -42, -16); for (const i of [-12, -11, -10]) P.put('wall', i, 0, -2, i === -11 ? { cut: 'arch' } : {}); P.one('gate', -42, -7.8, { o: 1 }).one('plate', -46, -12, { o: 1 }).one('boost', -42, -2).one('boost', -42, 10).one('check', -42, 24).one('sign', -46, 30, { yaw: 2 * HP, o: 'Up, and do not stand still' });
  P.one('jump', -42, 40); for (let i = -12; i < -8; i++) for (const j of [12, 13]) P.put('floor', i, 2, j, wood); for (const i of [-12, -11, -10, -9]) { P.put('wall', i, 0, 14, wood).put('wall', i, 1, 14, wood); } P.one('check', -38, 52, { y: 6.5 }); for (let k = 0; k < 7; k++) P.one('vanish', -30.5 + k * 4.6, 52 + (k & 1 ? -2 : 0), { y: 6.5 });
  for (const i of [1, 2, 3]) for (const j of [12, 13]) P.put('floor', i, 2, j, wood); for (const i of [1, 3]) P.put('wall', i, 0, 14, wood).put('wall', i, 1, 14, wood); P.one('check', 6, 52, { y: 6.5 }).one('tele', 14, 54, { y: 6.5, o: 2 }).one('tele', 40, 44, { o: 2, yaw: 2 * HP }); P.one('sign', 9, 54, { y: 6.5, yaw: HP, o: 'Through the portal' });
  for (let k = 0; k < 8; k++) P.put('wall', k & 1 ? 8 : 9, 0, 9 - k * 2).put('wall', k & 1 ? 9 : 10, 0, 9 - k * 2); for (let j = -12; j < 13; j++) P.put('wall', 8, 0, j, { ax: 1 }).put('wall', 11, 0, j, { ax: 1 }); P.one('finish', 38, -42); return P.is('Sky Race', { win: 'finish', build: false });
}
/** [id, what it is about, the function that makes it] */
export const READY = [['ladder', 'Every elimination gives you the next weapon', ladder], ['tower', 'Two sides fight for the tower in the middle', tower], ['last', 'Everybody alone. The last one gets the point', last], ['yard', 'Two sides between the containers', yard], ['snipers', 'Two towers, and nothing but snipers', snipers], ['race', 'Jump, switch a gate open, and do not stand still', race]];
const made = {};
export const readyGame = id => made[id] ??= READY.find(r => r[0] === id)?.[2]();
