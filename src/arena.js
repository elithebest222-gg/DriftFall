// The arenas: a steel deck over the sea for 1v1, the box room, the red and blue base, and the practice range.
import * as THREE from '../vendor/three/three.module.js';
import { addPad } from './pads.js';
import { SIDES, TILE as T, STOREY as H, MATERIALS } from './config.js';
import { FULL } from './shapes.js';

const HP = Math.PI / 2, OPENINGS = { door: 493, window: 495, half: 63, arch: 488 }, FIXED = { hp: 1e9, mat: 'metal', anchor: true };
/** what an arena is: half its width and depth in tiles, how many storeys may be built, and the ground under it */
const SIZE = { arena: [7, 7, 8], box: [5, 5, 5], field: [9, 14, 8], studio: [16, 16, 20] }, PLATE = { arena: 'arena_deck', box: 'arena_plate', field: 'arena_plate', studio: 'arena_plate' };
export const isArena = kind => Object.hasOwn(SIZE, kind);
/** the same tile, wall or way up seen from the other end: every arena is fair because one half is the other one turned around */
const turned = ([kind, i, L, j, o = {}]) => [kind, kind === 'wall' || kind === 'para' ? o.ax ? -i : -1 - i : -1 - i, L, kind === 'wall' || kind === 'para' ? o.ax ? -1 - j : -j : -1 - j, o.dir === undefined ? o : { ...o, dir: (o.dir + 2) % 4 }];

export function buildArena(W, kind) {
  const ph = W.physics, [n, m, top] = SIZE[kind], X = n * T, Z = m * T; W.bounds = Math.max(X, Z); W.room = [X, Z]; W.maxLevel = top; W.places = []; W.targets = null;
  W.buildable = a => { const x0 = a.i * T, z0 = a.j * T; return a.L >= 0 && (a.kind === 'wall' ? (a.ax === 0 ? x0 >= -X && x0 < X && Math.abs(z0) < Z : z0 >= -Z && z0 < Z && Math.abs(x0) < X) : x0 >= -X && x0 < X && z0 >= -Z && z0 < Z); };
  ph.box(0, -1, 0, X + 4, 1, Z + 4, 0, null, 'metal'); for (const [x, z, a, b] of [[0, Z + .5, X + 1, .5], [0, -Z - .5, X + 1, .5], [X + .5, 0, .5, Z + 1], [-X - .5, 0, .5, Z + 1]]) ph.box(x, 40, z, a, 40, b, 0, null, 'metal');   // nobody falls into the sea
  const tone = { arena: (i, j) => (i * 7 + j * 3) & 3 ? '#a3a6ad' : '#9b9ea6', box: (i, j) => (i + j) & 1 ? '#5d5b45' : '#66644c', field: (i, j) => j < 0 ? (i + j) & 1 ? '#1e3dae' : '#2343b8' : (i + j) & 1 ? '#9c1c28' : '#a6212d', studio: (i, j) => (i + j) & 1 ? '#5f9a5a' : '#69a663' }[kind];
  for (let i = -n; i < n; i++) for (let j = -m; j < m; j++) W.batch.add(PLATE[kind], W.M(i * T + 2, 0, j * T + 2), { tint: tone(i, j), range: 900 });
  ({ arena: duel, box: boxes, field: bases, studio: deck })[kind](W, X, Z, n, m);
}
/** Island Studio: an empty deck over the sea */
function deck(W) { W.starts = [[0, 0, 0, 0], [3, 0, 0, 0]]; W.racks = null; }
/** the panels around an arena: only to look at, the solid wall behind them reaches up into the sky */
function around(W, n, m, rows, tint, geom = 'arena_wall') {
  const X = n * T, Z = m * T; for (let L = 0; L < rows; L++) { for (let k = -n; k < n; k++) for (const s of [-1, 1]) W.batch.add(geom, W.M(k * T + 2, L * H, s * (Z - .06), s > 0 ? Math.PI : 0), { tint: tint(k, s, L, 0), range: 900 }); for (let k = -m; k < m; k++) for (const s of [-1, 1]) W.batch.add(geom, W.M(s * (X - .06), L * H, k * T + 2, s > 0 ? -HP : HP), { tint: tint(k, s, L, 1), range: 900 }); }
}
/** 1v1: two white ways up that meet in the middle, a pen at both ends, spare weapons on the ground and the sea all around */
function duel(W, X, Z, n) {
  const S = W.structures; for (let k = -n; k < n; k++) for (const s of [-1, 1]) { W.batch.add('arena_flank', W.M(k * T + 2, 0, s * Z, s > 0 ? 0 : Math.PI), { range: 900 }); W.batch.add('arena_flank', W.M(s * X, 0, k * T + 2, s * HP), { range: 900 }); }
  for (let k = 0; k < 4; k++) for (const j of [-1, 0]) { S.world('ramp', k, k, j, { geom: 'arena_white', dir: 1, ...FIXED }); S.world('ramp', -1 - k, k, j, { geom: 'arena_white', dir: 3, ...FIXED }); }
  for (const x of [-1, 0]) W.batch.add('arena_strip', W.M(0, 0, x * T + 2, HP), { tint: '#ff4b3e', range: 300 });
  W.starts = [[0, 0, -Z + 4.5, 0], [0, 0, Z - 4.5, Math.PI]]; W.racks = [];
  for (const s of [-1, 1]) {
    const ids = s < 0 ? ['burst', 'auto', 'dmr', 'revolver', 'lmg', 'double', 'hunt', 'bow', 'lever', 'launcher'] : null; W.racks.push({ x: s * -20.5, y: 0, z: s * 19, dx: 0, dz: -s * 1.7, side: s * 2.6, ids: ids || W.racks[0].ids });
    pen(W, 0, s * (Z - 8), 2, s);
  }
  board(W, [[0, 6.6, Z + 5, Math.PI, 2.6], [0, 6.6, -Z - 5, 0, 2.6]], 6.8);
}
/** a fence that stands around a starting place until the round begins */
function pen(W, x, z, w, s) {
  const L = W.fences ??= []; for (let k = -w; k < w; k++) L.push([x + k * T + 2, z, 0]); for (const u of [-1, 1]) for (let k = 0; k < 2; k++) L.push([x + u * w * T, z + s * (k * T + 2), HP]);
}
/** Box Fight: golden walls and a yard full of wooden boxes. the boxes are ordinary builds: they can be edited, broken and are back in the next round */
function boxes(W, X, Z, n, m) {
  around(W, n, m, 3, (k, s, L) => L === 2 ? '#c98a17' : (k + L) & 1 ? '#e0a126' : '#d8991f', 'arena_gold');
  for (let k = -n; k < n; k++) for (const s of [-1, 1]) { W.batch.add('arena_stripe', W.M(k * T + 2, 6.1, s * (Z - .2), s > 0 ? Math.PI : 0), { range: 400 }); W.batch.add('arena_stripe', W.M(s * (X - .2), 6.1, k * T + 2, s > 0 ? -HP : HP), { range: 400 }); }
  const w = (i, L, j, ax, cut) => ['wall', i, L, j, { ax, cut }], f = (i, L, j) => ['floor', i, L, j], up = (i, L, j, dir) => ['ramp', i, L, j, { dir }], tip = (i, L, j) => ['roof', i, L, j];
  const half = [
    // where a side starts: two tiles wide, two doors out
    w(-1, 0, -4, 0), w(0, 0, -4, 0), w(-1, 0, -4, 1), w(1, 0, -4, 1), w(-1, 0, -3, 1, 'window'), w(1, 0, -3, 1, 'window'), w(-1, 0, -2, 0, 'door'), w(0, 0, -2, 0, 'door'), f(-1, 1, -4), f(0, 1, -4), f(-1, 1, -3), tip(0, 1, -4),
    // the corner blocks: boxes behind boxes, one of them with a way up
    w(-4, 0, -4, 0), w(-3, 0, -4, 0, 'arch'), w(-4, 0, -4, 1), w(-4, 0, -3, 1, 'door'), w(-2, 0, -4, 1), w(-2, 0, -3, 1, 'window'), w(-4, 0, -2, 0), w(-3, 0, -2, 0, 'door'), w(-3, 0, -4, 1, 'door'), w(-3, 0, -3, 0), f(-4, 1, -4), f(-3, 1, -4), f(-3, 1, -3), up(-4, 0, -3, 2), w(-2, 1, -4, 1, 'half'), tip(-3, 1, -3),
    w(2, 0, -4, 0, 'window'), w(3, 0, -4, 0), w(4, 0, -4, 1, 'arch'), w(4, 0, -3, 1), w(2, 0, -4, 1, 'door'), w(2, 0, -3, 1), w(2, 0, -2, 0, 'door'), w(3, 0, -2, 0, 'window'), w(2, 0, -3, 0), w(3, 0, -3, 0, 'door'), w(3, 0, -3, 1), f(2, 1, -4), f(3, 1, -4), f(3, 1, -3), tip(2, 1, -4), w(3, 1, -2, 0, 'half'),
    // the blocks on the sides
    w(-4, 0, -1, 0, 'door'), w(-3, 0, -1, 0), w(-4, 0, -1, 1), w(-2, 0, -1, 1, 'door'), w(-3, 0, -1, 1, 'window'), w(-4, 0, 0, 0), f(-4, 1, -1), f(-3, 1, -1), tip(-4, 1, -1), w(-4, 0, 0, 1, 'arch'), w(-2, 0, 0, 1), w(-4, 0, 1, 0), w(-3, 0, 1, 0, 'window'), f(-3, 1, 0), w(-2, 1, -1, 1, 'half'),
    // the middle: two storeys around one open box
    w(-1, 0, -1, 0, 'door'), w(0, 0, -1, 0), w(-1, 0, -1, 1, 'window'), w(1, 0, -1, 1, 'door'), f(0, 1, -1), f(-1, 1, -1), w(0, 1, -1, 0, 'window'), w(1, 1, -1, 1), f(0, 2, -1), tip(0, 2, -1),
  ];
  const all = new Map(); for (const q of [...half, ...half.map(turned)]) { const [kind, i, L, j, o = {}] = q, k = [kind === 'ramp' || kind === 'roof' ? 'v' : kind, i, L, j, o.ax || 0].join(); if (!all.has(k)) all.set(k, q); }
  W.plot = [...all.values()];
  W.fill = S => W.plot.map(([kind, i, L, j, o = {}]) => S.insert({ kind, i, L, j, ax: o.ax || 0, dir: o.dir || 0, mat: 'wood', owner: null, mask: OPENINGS[o.cut] || FULL[kind], max: MATERIALS.wood.hp, hp: MATERIALS.wood.hp })).filter(Boolean);
  W.starts = [[0, 0, -Z + 5, 0], [0, 0, Z - 5, Math.PI]];
  board(W, [[0, 8.4, Z - .8, Math.PI, 1.6], [0, 8.4, -Z + .8, 0, 1.6]]); for (const s of [-1, 1]) sign(W, 'BOX FIGHT', '#1c1e25', '#ffc928', s * (X - .3), 8, 0, -s * HP, 13, 2.2);
}
/** Red vs Blue: two bases that look at each other over a wide yard, covered ways along both sides and wooden ledges above it */
function bases(W, X, Z, n, m) {
  const S = W.structures, deep = ['#2140b4', '#a31d29'], mid = ['#2a4fcf', '#bb2532'], light = ['#4d74ea', '#dc4a55']; W.homes = []; W.racks = [];
  around(W, n, m, 3, (k, s, L, side) => { const t = side ? +(k >= 0) : +(s > 0); return (L === 1 ? deep : mid)[t]; });
  for (let k = -n; k < n; k++) for (const s of [-1, 1]) W.batch.add('arena_wall', W.M(k * T + 2, 3 * H, s * (Z - .06), s > 0 ? Math.PI : 0), { tint: mid[+(s > 0)], range: 900 });
  const floor = (i, L, j, c = 1, o) => ['floor', i, L, j, { geom: 'arena_slab', c, ...o }], wall = (i, L, j, ax, open = 'wall', c = 1) => ['wall', i, L, j, { ax, open, geom: { wall: 'arena_wall', garage: 'arena_way', win2: 'arena_hatch' }[open], c }], ramp = (i, L, j, dir, c = 2) => ['ramp', i, L, j, { dir, geom: 'arena_ramp', c }], rail = (i, L, j, ax, c = 2) => ['para', i, L, j, { ax, geom: 'arena_rail', c }], Q = [];
  // the hall in the back: everybody starts here. its roof is a deck, and there is one more step behind that
  for (let i = -n; i < n; i++) {
    const a = Math.min(i, -1 - i); for (let j = 11; j < 14; j++) Q.push(floor(i, 1, j, 2)); Q.push(floor(i, 2, 13)); Q.push(wall(i, 0, 11, 0, a === -8 || a === -4 || a === -1 ? 'garage' : a === -3 || a === -7 ? 'win2' : 'wall', 0));
    if (a !== -6) Q.push(rail(i, 1, 11, 0)); if (a !== -3) Q.push(rail(i, 2, 13, 0));
  }
  for (const i of [-6, 5]) Q.push(ramp(i, 0, 10, 0)); for (const i of [-3, 2]) Q.push(ramp(i, 1, 12, 0)); for (const i of [-5, 4]) Q.push(wall(i, 1, 13, 0, 'win2'));
  // the covered ways along the sides, open to the yard in many places, and the walk on top of them
  for (let j = 0; j < 11; j++) for (const s of [-1, 1]) { const i = s < 0 ? -9 : 8, e = s < 0 ? -8 : 8; Q.push(floor(i, 1, j)); Q.push(wall(e, 0, j, 1, j === 1 || j === 4 || j === 7 || j === 10 ? 'garage' : j === 2 || j === 6 ? 'win2' : 'wall', 0)); if (j !== 8 && j !== 0 && j !== 3) Q.push(rail(e, 1, j, 1)); }
  Q.push(ramp(7, 0, 8, 1), ramp(-8, 0, 8, 3));
  // the stage in the middle: up from both bases, a tunnel below it
  for (let i = -2; i < 2; i++) Q.push(floor(i, 1, 0, 2)); for (const i of [-2, 1]) Q.push(ramp(i, 0, 1, 2)); for (const i of [-1, 0]) Q.push(rail(i, 1, 1, 0)); Q.push(wall(-2, 0, 0, 1, 'win2', 2), wall(2, 0, 0, 1, 'win2', 2));
  // cover in the yard: two towers of one storey, walls to hide behind and low rails in front of the base
  for (const i of [-6, 5]) { Q.push(floor(i, 1, 5, 2), wall(i, 0, 5, 0, 'wall', 2), wall(i, 0, 6, 0, 'wall', 2), wall(i, 0, 5, 1, 'wall', 2), wall(i + 1, 0, 5, 1, 'wall', 2), rail(i, 1, 5, 0), ramp(i, 0, 6, 2)); }
  Q.push(wall(-3, 0, 4, 0, 'win2', 2), wall(2, 0, 4, 0, 'win2', 2), wall(-3, 0, 4, 1, 'wall', 2), wall(3, 0, 4, 1, 'wall', 2), wall(-1, 0, 7, 0, 'wall', 2), wall(0, 0, 7, 0, 'wall', 2)); for (const i of [-4, 3]) Q.push(rail(i, 0, 8, 0)); for (const i of [-2, 1]) Q.push(rail(i, 0, 9, 0)); for (const i of [-7, 6]) Q.push(rail(i, 0, 3, 0));
  // wooden ledges high above the yard
  const wood = { geom: 'full_wood_floor', mat: 'wood', plain: true }, plank = (i, L, j, dir) => ['ramp', i, L, j, { dir, geom: 'full_wood_ramp', mat: 'wood', plain: true }]; Q.push(floor(7, 1, 0, 1, wood), plank(6, 1, 0, 3), floor(5, 2, 0, 1, wood), floor(4, 2, 0, 1, wood), floor(-8, 1, 0, 1, wood), plank(-7, 1, 0, 1), floor(-6, 2, 0, 1, wood), floor(-5, 2, 0, 1, wood));
  const lay = ([kind, i, L, j, o], t) => { const { c, plain, ...q } = o; S.world(kind, i, L, j, { ...FIXED, ...q, tint: plain ? undefined : [deep, mid, light][c][t] }); };
  for (const t of [1, 0]) {
    const s = t ? 1 : -1; for (const q of Q) lay(t ? q : turned(q), t);
    for (const [x, z] of [[-7.8, 3.7], [7.8, 3.7]]) W.batch.add('arena_post', W.M(x * s, 0, z * s), { tint: '#ffd23f', range: 400 }); for (const [x, z] of [[16.2, 3.8], [23.8, 3.8], [-16.2, 3.8], [-23.8, 3.8]]) W.batch.add('arena_post', W.M(x * s, 0, z * s, 0, 1, 2.05, 1), { tint: '#8c93a3', range: 400 });
    for (const [x, z, a] of [...[-26, -14, 0, 14, 26].map(x => [x, 50, 0]), ...[6, 18, 30, 40].flatMap(z => [[34, z, HP], [-34, z, HP]]), [0, 2, 0]]) W.batch.add('bunker_lamp', W.M(x * s, H - .2, z * s, a, 1.7), { range: 160 });
    for (const x of [-12, -4, 4, 12]) W.batch.add('arena_post', W.M(x * s, 0, 48 * s), { tint: light[t], range: 300 });
    // weapons for everybody on the shelf of the own hall
    for (const x of [-20, -16, 16, 20]) W.batch.add('arena_shelf', W.M((x + 2 * Math.sign(-x)) * s, 0, (Z - .3) * s, t ? Math.PI : 0), { tint: Math.abs(x) > 16 ? '#ffc21f' : '#20c7d6', range: 300 });
    for (const u of [-1, 1]) W.racks.push({ x: u * 16 * s - 3.4, y: 0, z: (Z - 2.2) * s, dx: 1.7, dz: 0, side: 0, ids: u < 0 ? ['burst', 'auto', 'double', 'revolver', 'bow'] : ['dmr', 'lmg', 'hunt', 'lever', 'launcher'] });
    for (const x of [-22, 22]) addPad(W, x * s, 0, 34 * s); for (const x of [-6, 6]) addPad(W, x * s, 0, 40.5 * s);
    W.homes.push([[-10, 49.5], [-4, 51], [4, 51], [10, 49.5], [0, 46.5], [-7, 53], [7, 53]].map(([x, z]) => [x * s, .02, z * s, t ? Math.PI : 0]));
    for (const x of [-22, 22]) sign(W, SIDES[t].name.toUpperCase(), t ? '#7a0f18' : '#132a86', '#ffffff', x * s, 16.6, (Z + 1.5) * s, t ? Math.PI : 0, 13, 4.6, true);
  }
  W.homes.reverse(); for (let i = -n; i < n; i++) W.batch.add('arena_strip', W.M(i * T + 2, 0, 0), { tint: '#ffd23f', range: 600 }); for (let i = -2; i < 2; i++) W.batch.add('arena_strip', W.M(i * T + 2, H, 0), { tint: '#ffd23f', range: 600 });
  board(W, [[X - .8, 8, 0, -HP, 2], [-X + .8, 8, 0, HP, 2], [0, 15, Z + 1.2, Math.PI, 2.2], [0, 15, -Z - 1.2, 0, 2.2]]); W.starts = W.homes.map(h => h[1]);
}
/** score boards with their live picture. feet: how far down their posts reach */
function board(W, at, feet = 0) {
  for (const [x, y, z, yaw, k] of at) { W.props.add('scoreboard', x, y, z, yaw, { solid: false, tint: '#ffd23f', scale: k }); if (feet) for (const u of [-1, 1]) W.batch.add('arena_post', W.M(x + Math.cos(yaw) * u * 2.4 * k, y - feet - 3, z - Math.sin(yaw) * u * 2.4 * k, yaw, 1.6, (feet + 3) / 3, 1.6), { tint: '#7d828e', range: 900 }); }
  scoreboards(W, at);
}
/** a word on a board, painted once */
function sign(W, word, back, front, x, y, z, yaw, w, h, legs) {
  if (legs) for (const u of [-1, 1]) W.batch.add('arena_post', W.M(x + u * w * .3, y - h / 2 - 5, z + Math.cos(yaw) * -.4, 0, 1.2, 1.8, 1.2), { tint: '#4a5468', range: 900 }); if (W.headless) return;
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d'); g.fillStyle = back; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = front; g.lineWidth = 8; g.strokeRect(10, 10, c.width - 20, c.height - 20); g.fillStyle = front; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 800 ${c.height * .62}px Mont, sans-serif`; g.fillText(word, 256, c.height * .53, 450);
  const tex = new THREE.CanvasTexture(c), geo = new THREE.PlaneGeometry(w, h), mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, fog: false }), m = new THREE.Mesh(geo, mat); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; m.position.set(x, y, z); m.rotation.y = yaw; W.root.add(m); (W.signs ??= []).push(tex, geo, mat);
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
