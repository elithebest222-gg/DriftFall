// Compact maps: neon 1v1 cage, red/blue box-fight room and the practice range.
import * as THREE from '../vendor/three/three.module.js';
import { addPad } from './pads.js';
import { SIDES, TILE as T, STOREY as H } from './config.js';

const HP = Math.PI / 2, NEON = ['#ff3fb4', '#7a5cff', '#29d3ff', '#3dffa8', '#ffe14a', '#ff7a3d'];
export function buildArena(W, kind) {
  const P = W.props, ph = W.physics, box = kind === 'box', n = box ? 4 : 7, R = n * T, h = box ? 6 : 9; W.bounds = R; W.maxLevel = box ? 5 : 8;
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) P.add(box ? 'arena_tile' : 'arena_grid', i * T + 2, box ? -.02 : 0, j * T + 2, 0, { tint: box ? (i + j) & 1 ? '#c3cad6' : '#eef1f7' : (i * 7 + j * 3) & 3 ? '#5458b4' : '#4f53aa', solid: false });
  ph.box(0, -1, 0, R + 4, 1, R + 4, 0, null, 'metal'); W.buildable = a => { const x0 = a.i * T, z0 = a.j * T; return a.L >= 0 && (a.kind === 'wall' ? (a.ax === 0 ? x0 >= -R && x0 < R && Math.abs(z0) < R : z0 >= -R && z0 < R && Math.abs(x0) < R) : x0 >= -R && x0 < R && z0 >= -R && z0 < R); };
  for (const [x, z, a, b] of [[0, R + .5, R + 1, .5], [0, -R - .5, R + 1, .5], [R + .5, 0, .5, R + 1], [-R - .5, 0, .5, R + 1]]) ph.box(x, 40, z, a, 40, b, 0, null, 'metal');
  if (box) {
    // solid panel room: red home side, blue away side
    for (let y = 0; y < h; y++) for (let k = -n; k < n; k++) for (let s = 0; s < 4; s++) { const u = k * T + 2, v = y * T + 2, red = s === 0 ? k < 0 : s === 2 ? k < 0 : s === 3, x = s & 1 ? (s === 1 ? R : -R) : u, z = s & 1 ? u : (s === 0 ? R : -R); W.panel(x, v, z, s, red ? '#f0484f' : '#3f86ff'); }
    P.add('scoreboard', 0, 7.2, R - .5, Math.PI, { solid: false, tint: '#ffd23f', scale: 1.2 }); P.add('scoreboard', 0, 7.2, -R + .5, 0, { solid: false, tint: '#ffd23f', scale: 1.2 });
  } else {
    // steel frame, with one glowing line at the foot so the border is easy to see
    for (let y = 0; y <= h; y += 3) for (let s = 0; s < 4; s++) for (let k = -n; k < n; k++) { const u = k * T + 2, tint = y ? y === 3 ? '#8f8ca6' : '#a5a2b8' : NEON[(s * 2 + Math.floor((k + n) / 7)) % 4], o = { solid: false, tint }; if (s & 1) P.add('truss', s === 1 ? R + .5 : -R - .5, y * 2.2 + .5, u, HP, o); else P.add('truss', u, y * 2.2 + .5, s === 0 ? R + .5 : -R - .5, 0, o); }
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let y = 0; y < 5; y++) W.truss(x * (R + .5), y * 4 + 2, z * (R + .5), '#8f8ca6');
    P.add('gate', 0, 0, R - 1, 0, { tint: '#ff4fb8' }); P.add('gate', 0, 0, -R + 1, 0, { tint: '#35d6ff' }); for (const s of [-1, 1]) P.add('scoreboard', s * (R - .2), 9, 0, -s * HP, { solid: false, tint: '#7dffce', scale: 1.7 });
  }
  W.starts = [[0, 0, -R + 4.5, 0], [0, 0, R - 4.5, Math.PI]]; W.places = [];
  scoreboards(W, box ? [[0, 7.2, R - .5, Math.PI, 1.2], [0, 7.2, -R + .5, 0, 1.2]] : [[R - .2, 9, 0, -HP, 1.7], [-R + .2, 9, 0, HP, 1.7]]);
}
/** The boards on the walls show the live score. */
function scoreboards(W, at) {
  if (W.headless) return;
  const c = document.createElement('canvas'); c.width = 1120; c.height = 400; const g = c.getContext('2d'), tex = W.boardTex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const geo = W.boardGeo = new THREE.PlaneGeometry(5.5, 1.9), mat = W.boardMat = new THREE.MeshBasicMaterial({ map: tex, fog: false });
  for (const [x, y, z, yaw, k] of at) { const m = new THREE.Mesh(geo, mat), d = .245 * k; m.scale.setScalar(k); m.position.set(x + Math.sin(yaw) * d, y + 1.2 * k, z + Math.cos(yaw) * d); m.rotation.y = yaw; W.root.add(m); }
  W.showScore = (names, score, goal) => {
    g.fillStyle = '#0c1122'; g.fillRect(0, 0, 1120, 400); g.textAlign = 'center'; g.textBaseline = 'middle';
    [[SIDES[0].color, 290], [SIDES[1].color, 830]].forEach(([col, x], i) => { g.fillStyle = col; g.fillRect(x - 250, 28, 500, 92); g.fillStyle = '#fff'; g.font = 'italic 800 66px Mont, sans-serif'; g.fillText(names[i], x, 78, 470); g.font = 'italic 800 230px Mont, sans-serif'; g.fillText(score[i], x, 248); });
    g.fillStyle = '#ffd84a'; g.font = '600 42px Mont, sans-serif'; g.fillText(`First to ${goal}`, 560, 366); tex.needsUpdate = true;
  };
}
export function buildRange(W) {
  const P = W.props, S = W.structures, y = 1 * H - .03, at = (n, x, z, yaw = 0, o = {}) => P.add(n, x, (o.y ?? y), z, yaw, o); W.targets = []; W.places = [{ name: 'Shooting Lane', x: 0, z: 30, r: 26 }, { name: 'Moving Targets', x: 46, z: 24, r: 22 }, { name: 'Build Yard', x: -46, z: 10, r: 26 }, { name: 'Dummy Row', x: 0, z: -28, r: 18 }];
  W.ground?.(y);
  // counter with targets every 10 m
  for (let k = -3; k <= 3; k++) { at('hazard', k * 4.4, 4, 0); for (let d = 1; d <= 6; d++) if ((k + d) % 2 === 0) W.addTarget(k * 4.4 + (d % 3 - 1) * .8, y, 4 + d * 11, Math.PI, 0); }
  for (let k = 0; k < 6; k++) W.addTarget(36 + (k % 3) * 9, y + (k > 2 ? 2.4 : 0), 26 + k * 6, Math.PI, 3 + k * .5); at('hazard', 40, 8); at('hazard', 46, 8); at('hazard', 52, 8);
  // a practice house to clear and a little cover
  const wl = (i, j, ax, flip, k) => S.world('wall', i, 1, j, { ax, flip, geom: `wall_house_${k}`, open: k, tint: '#f4d98a', hp: 210, mat: 'wood' }); for (let i = -12; i < -8; i++) for (let j = -4; j < -1; j++) { S.world('floor', i, 1, j, { geom: 'floor_wood', hp: 200, mat: 'wood', anchor: true }); S.world('floor', i, 2, j, { geom: 'roof_flat', hp: 200, mat: 'wood', top: .12 }); } for (let i = -12; i < -8; i++) { wl(i, -1, 0, false, i === -10 ? 'door' : 'win'); wl(i, -4, 0, true, i === -11 ? 'door' : 'win2'); } for (let j = -4; j < -1; j++) { wl(-8, j, 1, false, 'win'); wl(-12, j, 1, true, 'wall'); }
  for (const [n, x, z, r] of [['container', -22, 26, .3], ['container', -26, 34, 1.2], ['crate', 16, -14, .2], ['crate', 17.4, -14.6, .8], ['barrier', 8, -10, 0], ['barrier', -8, -10, 0], ['car_sedan', 24, -22, 1], ['barrel', 22, -10, 0], ['rock2', -30, -26, 1], ['oak', -36, 34, 0], ['elm', 60, -18, 1], ['oak', -58, -20, 2], ['pine', 64, 40, 0], ['lamp', -16, 0, 0], ['lamp', 22, 0, 0]]) at(n, x, z, r, { tint: n.startsWith('car') || n === 'container' ? '#35a7c4' : '#ffffff' });
  addPad(W, -8, y, -14); addPad(W, 30, y, 4);
  W.starts = [[0, y, -4, 0]]; W.dummies = [[-8, y, -26], [-3, y, -26], [2, y, -26], [7, y, -26]]; W.rack = { x: -16, z: -6, y }; W.spots.push({ x: 12, y: y + .02, z: -2, kind: 'chest', yaw: Math.PI }, { x: 14, y: y + .02, z: -2, kind: 'chest', yaw: Math.PI }, { x: 16, y: y + .02, z: -2, kind: 'ammo', yaw: Math.PI });
}

/** Red vs Blue: two forts on an open field with a stand in the middle. everything on the red half is the blue half turned around */
const FN = 11, FR = FN * T, FY = H - .03;
export function paintField(F) {
  const M = F.mask2; F.rect(2, -14, -14, 14, 14, 1, M); for (const s of [-1, 1]) { F.rect(2, -20, s > 0 ? 28 : -44, 20, s > 0 ? 44 : -28, 1, M); F.rect(0, -3, s > 0 ? 14 : -28, 3, s > 0 ? 28 : -14, 1); F.rect(0, s > 0 ? 22 : -34, -3, s > 0 ? 34 : -22, 3, 1); }
}
export function buildField(W) {
  const P = W.props, S = W.structures, ph = W.physics; W.bounds = FR - 1; W.maxLevel = 9; W.places = []; W.targets = null;
  W.buildable = a => { const x0 = a.i * T, z0 = a.j * T; return a.L >= 1 && (a.kind === 'wall' ? (a.ax === 0 ? x0 >= -FR && x0 < FR && Math.abs(z0) < FR : z0 >= -FR && z0 < FR && Math.abs(x0) < FR) : x0 >= -FR && x0 < FR && z0 >= -FR && z0 < FR); };
  for (const [x, z, a, b] of [[0, FR + .4, FR + 1, .4], [0, -FR - .4, FR + 1, .4], [FR + .4, 0, .4, FR + 1], [-FR - .4, 0, .4, FR + 1]]) ph.box(x, 60, z, a, 60, b, 0, null, 'stone');
  // the wall around the field, in the colour of the half it stands in
  const rim = (i, j, ax, flip, red) => S.world('wall', i, 1, j, { ax, flip, geom: 'wall_conc_wall', open: 'wall', tint: red ? '#e8434c' : '#3f7ff0', hp: 1e9, mat: 'stone', anchor: true });
  for (let k = -FN; k < FN; k++) { rim(k, FN, 0, true, true); rim(k, -FN, 0, false, false); rim(FN, k, 1, true, k >= 0); rim(-FN, k, 1, false, k >= 0); }
  W.homes = [];
  for (const t of [0, 1]) {
    const s = t ? 1 : -1, col = SIDES[t].color, soft = t ? '#f3a9ac' : '#a9c6f5', spin = t ? 0 : Math.PI, at = (n, x, z, yaw = 0, o = {}) => P.add(n, x * s, o.y ?? FY, z * s, yaw + spin, o);
    // tiles of the blue half are the tiles of the red half seen from the other end
    const I = i => t ? i : -1 - i, J = j => t ? j : -1 - j, floor = (i, L, j, o) => S.world('floor', I(i), L, J(j), { hp: 1e9, mat: 'stone', anchor: true, ...o }), stairs = (i, L, j, d) => S.world('ramp', I(i), L, J(j), { geom: 'stairs', dir: t ? d : (d + 2) % 4, hw: .97, hp: 1e9, mat: 'stone', anchor: true });
    const wall = (i, L, j, ax, flip, kind, tint = col, geom) => S.world('wall', ax ? (t ? i : -i) : I(i), L, ax ? J(j) : (t ? j : -j), { ax, flip: t ? flip : !flip, geom: geom || `wall_conc_${kind}`, open: kind, tint, hp: 1e9, mat: 'stone', anchor: true });
    // the fort: a hall with five ways out, stairs at both ends and a roof to shoot from
    for (let i = -4; i < 4; i++) for (let j = 8; j < 11; j++) { floor(i, 1, j, { geom: 'floor_tile' }); if (!(j === 10 && (i === -4 || i === 3))) floor(i, 2, j, { geom: 'roof_flat', top: .12, top3: col }); }
    for (let i = -4; i < 4; i++) wall(i, 1, 8, 0, true, i === -3 || i === 0 || i === 2 ? 'door' : i === -1 ? 'door' : 'win2'); for (let j = 8; j < 11; j++) { wall(4, 1, j, 1, false, j === 8 ? 'door' : 'wall'); wall(-4, 1, j, 1, true, j === 8 ? 'door' : 'wall'); }
    stairs(-4, 1, 10, 1); stairs(3, 1, 10, 3); for (let i = -4; i < 4; i++) S.world('para', I(i), 2, t ? 8 : -8, { ax: 0, geom: 'parapet', tint: col, hp: 1e9, mat: 'stone', anchor: true }); for (let j = 8; j < 11; j++) for (const i of [-4, 4]) S.world('para', t ? i : -i, 2, J(j), { ax: 1, geom: 'parapet', tint: col, hp: 1e9, mat: 'stone', anchor: true });
    // cover on the way to the middle, watch towers on the flanks
    for (const x of [-1, 1]) {
      floor(x > 0 ? 7 : -8, 2, 5, { geom: 'roof_flat', top: .12, top3: soft }); for (const [q, w] of [[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]]) W.batch.add('post_conc', W.M((x * 30 + q) * s, FY, (22 + w) * s), { tint: soft, range: 400 }); stairs(x > 0 ? 7 : -8, 1, 6, 2); wall(x > 0 ? 7 : -8, 1, 5, 0, true, 'win2', soft); wall(x > 0 ? 8 : -8, 1, 5, 1, x < 0, 'wall', soft); S.world('para', I(x > 0 ? 7 : -8), 2, t ? 5 : -5, { ax: 0, geom: 'parapet', tint: soft, hp: 1e9, mat: 'stone', anchor: true });
      at('container', x * 17, 19, x * .35, { tint: col }); at('barrier', x * 6.5, 24, 0); at('barrier', x * 9.6, 24, 0); at('crate', x * 5, 17.5, .3); at('crate', x * 6.3, 17, 1); at('crate', x * 5.6, 17.3, .7, { y: FY + 1.2 }); at('lamp', x * 20, 27, 0); at('barrier', x * 13, 9, HP); at('hay', x * 37, 9, .4, { tint: soft }); at('hay', x * 38.5, 10.5, 1.2, { tint: soft }); at('fence_wood', x * 24, 11, 0); at('fence_wood', x * 28, 11, 0);
    }
    at('car_van', 26, 33, .5, { tint: col }); at('car_sedan', -27, 31, 2.4, { tint: col }); at('barrel', 21, 31, 0, { tint: col }); at('barrel', 22, 32, 0, { tint: col }); at('container', -36, 18, HP, { tint: soft }); at('rock2', 38, 30, 1); at('oak', 39, 39, 0); at('elm', -39, 38, 1); at('oak', 39, 4, 2); at('hedge', -24, 38, 0); at('hedge', -28, 38, 0);
    W.homes.push([[-9.5, 34], [-3.5, 38], [3.5, 38], [9.5, 34], [0, 35]].map(([x, z]) => [x * s, FY + .05, z * s, t ? Math.PI : 0]));
  }
  // the stand in the middle: four ways up, open underneath
  for (let i = -1; i < 1; i++) for (let j = -1; j < 1; j++) S.world('floor', i, 2, j, { geom: 'floor_conc', hp: 1e9, mat: 'stone', anchor: true, top3: '#ffe071' }); for (const [i, j, d] of [[-1, 1, 2], [0, -2, 0], [1, 0, 3], [-2, -1, 1]]) S.world('ramp', i, 1, j, { geom: 'stairs', dir: d, hw: .97, hp: 1e9, mat: 'stone', anchor: true });
  for (const [x, z] of [[-3.6, -3.6], [3.6, -3.6], [3.6, 3.6], [-3.6, 3.6]]) { ph.box(x, FY + 1.55, z, .16, 1.55, .16, 0, null, 'metal'); W.batch.add('post_conc', W.M(x, FY, z), { tint: '#ffd23f', range: 400 }); }
  for (const s of [-1, 1]) P.add('scoreboard', s * (FR - .7), FY + 3.4, 0, -s * HP, { solid: false, tint: '#ffd23f', scale: 1.7 }); scoreboards(W, [[FR - .7, FY + 3.4, 0, -HP, 1.7], [-FR + .7, FY + 3.4, 0, HP, 1.7]]); W.starts = W.homes.map(h => h[1]);
}
