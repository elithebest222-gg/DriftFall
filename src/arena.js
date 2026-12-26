// Compact maps: neon 1v1 cage, red/blue box-fight room and the practice range.
import * as THREE from '../vendor/three/three.module.js';
import { TILE as T, STOREY as H } from './config.js';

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
  const c = document.createElement('canvas'); c.width = 1120; c.height = 400; const g = c.getContext('2d'), tex = W.boardTex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const geo = W.boardGeo = new THREE.PlaneGeometry(5.5, 1.9), mat = W.boardMat = new THREE.MeshBasicMaterial({ map: tex, fog: false });
  for (const [x, y, z, yaw, k] of at) { const m = new THREE.Mesh(geo, mat), d = .245 * k; m.scale.setScalar(k); m.position.set(x + Math.sin(yaw) * d, y + 1.2 * k, z + Math.cos(yaw) * d); m.rotation.y = yaw; W.root.add(m); }
  W.showScore = (names, score, goal) => {
    g.fillStyle = '#0c1122'; g.fillRect(0, 0, 1120, 400); g.textAlign = 'center'; g.textBaseline = 'middle';
    [['#2f6fea', 290], ['#e0343f', 830]].forEach(([col, x], i) => { g.fillStyle = col; g.fillRect(x - 250, 28, 500, 92); g.fillStyle = '#fff'; g.font = 'italic 800 66px Mont, sans-serif'; g.fillText(names[i], x, 78, 470); g.font = 'italic 800 230px Mont, sans-serif'; g.fillText(score[i], x, 248); });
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
  W.starts = [[0, y, -4, 0]]; W.dummies = [[-8, y, -26], [-3, y, -26], [2, y, -26], [7, y, -26]]; W.rack = { x: -16, z: -6, y }; W.spots.push({ x: 12, y: y + .02, z: -2, kind: 'chest', yaw: Math.PI }, { x: 14, y: y + .02, z: -2, kind: 'chest', yaw: Math.PI }, { x: 16, y: y + .02, z: -2, kind: 'ammo', yaw: Math.PI });
}
