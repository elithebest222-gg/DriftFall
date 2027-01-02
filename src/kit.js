// The tools every island is put together with: houses with rooms and furniture, fences, cars, chests.
import { TILE as T, STOREY as H } from './config.js';
import { clamp } from './util.js';
import { geo } from './assets.js';

export const HP = Math.PI / 2, UX = [0, 1, 0, -1], UZ = [1, 0, -1, 0];
// ------------------------------------------------------------------ furnishing: [model, offset along wall, scale]
const SETS = {
  living: [[['sofa', 0], ['floorlamp', 1.55]], [['tv', 0, 1.1], ['monstera', 1.4]], [['bookshelf', -.9], ['armchair', .75]], [['fireplace', 0], ['standclock', 1.5]], [['cabinet', 0], ['teddy', 1.2]]], kitchen: [[['fridge', -1.2, .8], ['counter', .1], ['sink', 1.3]], [['oven', -.9, .85], ['counter', .75]], [['table', 0, .9], ['chair', -1.25], ['chair', 1.25]]],
  bedroom: [[['bed1', -1.15, .82], ['nightstand', .1], ['wardrobe', 1.3]], [['bed1', 1.15, .82], ['nightstand', -.1], ['bookshelf', -1.2]], [['desk', 0], ['floorlamp', 1.4]]], bath: [[['bathtub', -1.2], ['toilet', .1], ['washer', 1.2]]], office: [[['desk', -.9], ['desk', .9]], [['bookshelf', -1.1], ['bookshelf', .1], ['monstera', 1.4]], [['sofa', 0, .9], ['monstera', 1.6]], [['cabinet', -.8], ['cabinet', .8]]],
  shop: [[['gondola', 0]], [['gondola', 0]], [['fridge', -1.1, .85], ['fridge', .3, .85], ['icecream', 1.5, .8]], [['shelf', 0]]], diner: [[['dinertable', -.8, .62], ['barstool', .75, .7]], [['counter', -1.2], ['sink', 0], ['counter', 1.2]], [['oven', -.8, .85], ['fridge', .9, .85]], [['menuboard', -1.3], ['dinertable', .4, .62]]], store: [[['shelf', 0]], [['crate', -1.2], ['crate', .1], ['barrel', 1.2]], [['pallet', -.9], ['crate', .8]], [['shelf', 0]]],
  barn: [[['hay', -1.1], ['hay', .7]], [['crate', -1], ['barrel', .2], ['hay', 1.2]], [['pallet', 0]]], lodge: [[['fireplace', 0]], [['sofa', 0], ['floorlamp', 1.5]], [['bookshelf', -1.1], ['armchair', .4]], [['table', 0, .9], ['chair', -1.25], ['chair', 1.25]]],
};
const ROOMS = { house: [['living', 'kitchen'], ['bedroom', 'bath', 'bedroom'], ['bedroom', 'office']], shop: [['shop'], ['store', 'office'], ['office']], diner: [['diner'], ['store', 'bedroom']], office: [['office'], ['office'], ['office', 'store']], store: [['store'], ['store', 'office']], barn: [['barn'], ['barn']], lodge: [['lodge', 'kitchen'], ['bedroom', 'bath']] };
export const PAINT = ['#e9dcc0', '#a9bda6', '#d9b48c', '#a8bccb', '#dcc27e', '#c9a08c', '#b3ba8c', '#efe9dc'], ROOF = ['#95604a', '#74828a', '#8f867c', '#7d8268', '#9c8864', '#86858a'], BRICK = ['#b8705a', '#c4886a', '#a98a72', '#a06a5c'], CONC = ['#d9d2c4', '#b9c2ca', '#d2b898', '#a6b8b6', '#c2b8c6'], CARS = ['#e0453a', '#3a8fe0', '#f2c230', '#f1f1f1', '#35b57a', '#ff8a3a', '#6a5acd'];

/** R: the row of random numbers that decides about paint, furniture and chests. the same row always builds the same island */
export function kit(W, R) {
  const S = W.structures, P = W.props, F = W.field, spots = W.spots, hts = (x, z) => F.height(x, z);
  let ox = 0, oz = 0; const area = (x, z) => { ox = x; oz = z; };   // some places are drawn around another origin
  function building(i0, j0, w, d, L0, floors, o = {}) {
    i0 += ox / T; j0 += oz / T;
    const style = o.style || 'house', type = o.type || 'house', front = o.front ?? 0, tint = o.tint ?? (style === 'house' ? R.pick(PAINT) : style === 'brick' ? R.pick(BRICK) : style === 'conc' ? R.pick(CONC) : style === 'metal' ? R.pick(['#c9d2da', '#9fb8c4', '#d8b27a']) : '#a8432f');
    const hp = { house: 210, brick: 330, conc: 330, metal: 390, barn: 210 }[style], mat = { house: 'wood', brick: 'stone', conc: 'stone', metal: 'metal', barn: 'wood' }[style], floorG = { house: 'floor_wood', brick: 'floor_wood', conc: 'floor_tile', metal: 'floor_conc', barn: 'floor_wood' }[style], i1 = i0 + w, j1 = j0 + d, zA = d >= w;                     // stairs run along the long side
    const stairs = [], taken = new Set(), K = (f, i, j) => `${f}|${i}|${j}`;
    // two neighbouring stair columns, alternating direction, against the wall opposite the entrance
    if (floors > 1 || o.roofAccess) {
      const c = zA ? (front === 1 ? i0 : front === 3 ? i1 - 2 : i0) : (front === 0 ? j0 : front === 2 ? j1 - 2 : j0), mid = zA ? j0 + clamp(Math.floor(d / 2), 1, d - 2) : i0 + clamp(Math.floor(w / 2), 1, w - 2);
      for (let f = 0; f < floors - 1 + (o.roofAccess ? 1 : 0); f++) { const col = c + (f & 1), dir = zA ? (f & 1 ? 2 : 0) : (f & 1 ? 3 : 1), [i, j] = zA ? [col, mid] : [mid, col]; stairs.push({ f, i, j, dir }); for (const g of [f, f + 1]) for (const e of [-1, 0, 1]) taken.add(K(g, i + UX[dir] * e, j + UZ[dir] * e)); }
    }
    const hole = (f, i, j) => stairs.some(s => s.f === f - 1 && s.i === i && s.j === j);
    const doorAt = o.door ?? Math.floor((front & 1 ? d : w) / 2), back = (front + 2) % 4, side = (e, n) => e === front && n === doorAt;
    for (let f = 0; f < floors; f++) {
      const L = L0 + f; for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) if (!hole(f, i, j)) { S.world('floor', i, L, j, { geom: floorG, hp, mat, anchor: f === 0 && L * H < 2 }); if (f === 0 && !o.noFound) W.batch.add('found', W.M(i * T + 2, L * H, j * T + 2), { range: 420 }); }
      for (const s of stairs) if (s.f === f) S.world('ramp', s.i, L, s.j, { geom: 'stairs', dir: s.dir, hw: .97, hp, mat });
      for (let e = 0; e < 4; e++) { const n = e & 1 ? d : w; for (let k = 0; k < n; k++) {
        let kind = 'wall'; const h = R(), gf = f === 0, win = { house: 'win', brick: 'win2', conc: 'win2', metal: 'win', barn: 'win' }[style];
        if (gf && side(e, k)) kind = o.garage ? 'garage' : 'door'; else if (gf && e === back && k === ((n / 2 + .5) | 0) && !o.noBack) kind = style === 'barn' ? 'garage' : 'door'; else if (gf && o.shopfront && e === front && (style === 'brick' || style === 'conc')) kind = 'shop'; else if (style === 'metal' && gf && o.garage && e === front && k % 2 === doorAt % 2) kind = 'garage'; else if (h < (style === 'metal' ? .4 : style === 'barn' ? .3 : .72)) kind = win; if (style === 'house' && kind === 'win' && h < .22) kind = 'win2'; if (style === 'barn' && kind === 'door') kind = 'garage';
        const g = e === 0 ? { i: i0 + k, j: j1, ax: 0, flip: false } : e === 2 ? { i: i0 + k, j: j0, ax: 0, flip: true } : e === 1 ? { i: i1, j: j0 + k, ax: 1, flip: false } : { i: i0, j: j0 + k, ax: 1, flip: true }; S.world('wall', g.i, L, g.j, { ax: g.ax, flip: g.flip, geom: `wall_${style}_${kind}`, open: kind, tint, hp, mat });
      } }
      for (const [x, z] of [[i0, j0], [i1, j0], [i0, j1], [i1, j1]]) W.batch.add('post_' + style, W.M(x * T, L * H, z * T), { range: 420, tint });
      // one partition with a doorway per tile row on wide floors
      const pi = zA ? Math.floor(d / 2) : Math.floor(w / 2); if ((zA ? d : w) >= 4 && type !== 'store' && type !== 'barn' && type !== 'shop') for (let k = 0; k < (zA ? w : d); k++) { const g = zA ? { i: i0 + k, j: j0 + pi, ax: 0 } : { i: i0 + pi, j: j0 + k, ax: 1 }, A = zA ? K(f, g.i, g.j) : K(f, g.i, g.j), Bk = zA ? K(f, g.i, g.j - 1) : K(f, g.i - 1, g.j); if (taken.has(A) || taken.has(Bk)) continue; const kd = k % 2 === (f & 1) ? 'door' : 'wall'; S.world('wall', g.i, L, g.j, { ax: g.ax, geom: `wall_house_${kd}`, open: kd, tint: '#ffffff', hp: 160, mat: 'wood' }); }
      furnish(i0, j0, w, d, L, f, type, taken, K, front, doorAt);
    }
    if (!o.noFound) F.rect(style === 'house' || style === 'barn' ? 0 : 2, i0 * T - .5, j0 * T - .5, i1 * T + .5, j1 * T + .5, 1, style === 'house' || style === 'barn' ? F.mask : F.mask2);
    const Lr = L0 + floors, roof = o.roof || (style === 'house' || style === 'barn' ? 'gable' : 'flat');
    if (roof === 'flat') {
      for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) if (!hole(floors, i, j)) S.world('floor', i, Lr, j, { geom: 'roof_flat', hp, mat, top: .12 });
      for (let e = 0; e < 4; e++) for (let k = 0; k < (e & 1 ? d : w); k++) { const g = e === 0 ? [i0 + k, j1, 0] : e === 2 ? [i0 + k, j0, 0] : e === 1 ? [i1, j0 + k, 1] : [i0, j0 + k, 1]; S.world('para', g[0], Lr, g[1], { ax: g[2], geom: 'parapet', tint, hp: 120, mat }); }
      if (w * d >= 12) { const x = (i0 + w - 1) * T + 2, z = (j0 + d - 1) * T + 2; if (!hole(floors, i0 + w - 1, j0 + d - 1)) spots.push({ x, y: Lr * H + .13, z, kind: R.chance(.5) ? 'chest' : 'floor', yaw: HP * R.int(0, 3) }); }
    } else {
      const rt = o.rtint ?? R.pick(ROOF), alongX = w >= d, n = alongX ? d : w, len = alongX ? w : d, half = n / 2, gm = style === 'barn' ? 'gable_barn' : 'gable_house';                                              // ridge runs along the long side
      for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) S.world('floor', i, Lr, j, { geom: 'floor_wood', hp, mat });
      for (let q = 0; q < n; q++) { const lo = q < half, row = lo ? q : n - 1 - q, odd = n % 2 && q === (n - 1) / 2, dy = row * 2.4; for (let k = 0; k < len; k++) { const [i, j] = alongX ? [i0 + k, j0 + q] : [i0 + q, j0 + k]; if (odd) { S.world('slope', i, Lr, j, { geom: 'roof_slope', dir: alongX ? 0 : 1, dy: dy - 2.36, tint: rt, hp: 1e9, mat, flatTop: 1, sy: .02 }); continue; } S.world('slope', i, Lr, j, { geom: 'roof_slope', dir: alongX ? (lo ? 0 : 2) : (lo ? 1 : 3), dy, tint: rt, hp, mat }); }
        for (const end of [0, 1]) { const g = alongX ? { i: end ? i1 : i0, j: j0 + q, ax: 1 } : { i: i0 + q, j: end ? j1 : j0, ax: 0 }; if (row) S.world('fill', g.i, Lr, g.j, { ax: g.ax, flip: !end, geom: `wall_${style}_wall`, sy: row * .75, tint, hp, mat }); if (!odd) S.world('gable', g.i, Lr, g.j, { ax: g.ax, flip: (alongX ? !lo : lo), geom: gm, dy, tint, hp, mat }); } }
      if (n % 2 === 0) for (let k = 0; k < len; k++) { const [x, z, y] = alongX ? [(i0 + k) * T + 2, (j0 + half) * T, 0] : [(i0 + half) * T, (j0 + k) * T + 2, HP]; const h = S.pieces.get(`slope:0:${alongX ? i0 + k : i0 + half - 1},${Lr},${alongX ? j0 + half - 1 : j0 + k}`); const pr = P.add('roof_ridge', x, Lr * H + half * 2.4 + .1, z, y, { tint: rt, solid: false, range: 420, host: h }); pr.mat = null; }
      if (R.chance(.4)) spots.push({ x: (i0 + w / 2) * T - 2 * (w % 2 ? 0 : 1), y: Lr * H + .02, z: (j0 + d / 2) * T - 2 * (d % 2 ? 0 : 1), kind: 'chest', yaw: alongX ? HP : 0, attic: true });
    }
  }
  function furnish(i0, j0, w, d, L, f, type, taken, K, front, doorAt) {
    const kinds = ROOMS[type][Math.min(f, ROOMS[type].length - 1)], y = L * H, order = []; for (let i = i0; i < i0 + w; i++) for (let j = j0; j < j0 + d; j++) if (!taken.has(K(f, i, j))) order.push([i, j]);
    let n = 0, chest = 0; const seq = {}; for (const [i, j] of order) {
      const cx = i * T + 2, cz = j * T + 2, host = S.get('floor', i, L, j); let done = false; for (let q = 0; q < 4 && !done; q++) {
        const s = ((q + i + j) % 4 + 4) % 4, wl = s === 0 ? S.get('wall', i, L, j + 1, 0) : s === 1 ? S.get('wall', i + 1, L, j, 1) : s === 2 ? S.get('wall', i, L, j, 0) : S.get('wall', i, L, j, 1); if (!wl || wl.open === 'door' || wl.open === 'garage' || (wl.open === 'shop')) continue; done = true; n++;
        const yaw = (s + 2) * HP, rx = Math.cos(yaw), rz = -Math.sin(yaw); if (n % 4 === 2 && chest < 1 + (w * d > 14 ? 1 : 0) && R.chance(.62)) { chest++; spots.push({ x: cx + UX[s] * 1.35, y: y + .01, z: cz + UZ[s] * 1.35, kind: 'chest', yaw }); continue; } if (n % 5 === 4 && R.chance(.6)) { spots.push({ x: cx + UX[s] * 1.4, y: y + .01, z: cz + UZ[s] * 1.4, kind: 'ammo', yaw }); }
        else { const room = kinds[(zone(i, j)) % kinds.length], sets = SETS[room], set = sets[(seq[room] = (seq[room] ?? R.int(0, 9)) + 1) % sets.length], tall = wl.open !== 'wall'; for (const [m, off, k = 1] of set) { const b = (geo[m]).boundingBox, dep = (b.max.z - b.min.z) * k; if (tall && ['bookshelf', 'wardrobe', 'standclock'].includes(m)) continue; const dist = 2 - .13 - dep / 2; P.add(m, cx + UX[s] * dist + rx * off, y + .005, cz + UZ[s] * dist + rz * off, yaw, { scale: k, host, range: 62, tint: '#ffffff' }); } if (room === 'living' && R.chance(.5)) P.add('rug', cx, y + .004, cz, yaw, { host, tint: '#fff', range: 50 }); }
      }
      if (!done && ['house', 'lodge', 'office', 'diner'].includes(type) && R.chance(.7)) { if (type === 'diner') P.add('dinertable', cx + 1.1, y + .005, cz + 1.1, HP * R.int(0, 3), { host, range: 62, scale: .7 }); else if (R.chance(.5)) { P.add('rug', cx, y + .004, cz, HP * R.int(0, 1), { host, range: 50 }); P.add('coffeetable', cx + 1.15, y + .005, cz + 1.2, 0, { host, range: 62, scale: .85 }); } else { P.add('table', cx + 1.05, y + .005, cz + 1.05, 0, { host, range: 62, scale: .75 }); P.add('chair', cx + 1.05, y + .005, cz + .1, 0, { host, range: 62, scale: .95 }); } }
      if (!done && (type === 'shop' || type === 'store') && (i + j) % 2) P.add(type === 'shop' ? 'gondola' : 'crate', cx + 1.25, y + .005, cz + 1.2, HP, { host, range: 62 }); else if (R.chance(.17)) spots.push({ x: cx + R.range(-.6, .6), y: y + .02, z: cz + R.range(-.6, .6), kind: 'floor', yaw: 0 });
    }
    function zone(i, j) { return w >= d ? Math.floor((i - i0) / Math.max(2, w / 2)) : Math.floor((j - j0) / Math.max(2, d / 2)); }
  }
  const at = (n, x, z, yaw = 0, o = {}) => P.add(n, x + ox, (o.y ?? hts(x + ox, z + oz)) - (o.sink || 0), z + oz, yaw, o), car = (x, z, yaw) => at(R.pick(['car_sedan', 'car_pickup', 'car_van', 'car_sedan']), x, z, yaw, { tint: R.pick(CARS) });
  const fence = (n, x0, z0, x1, z1, gap = -1, o = {}) => { const L = Math.hypot(x1 - x0, z1 - z0), c = Math.round(L / 4), yaw = -Math.atan2(z1 - z0, x1 - x0); for (let k = 0; k < c; k++) if (k !== gap) at(n, x0 + (x1 - x0) * (k + .5) / c, z0 + (z1 - z0) * (k + .5) / c, yaw, o); };
  const chest = (x, z, yaw = 0, o = {}) => spots.push({ x, y: (o.y ?? hts(x, z)) + .02, z, kind: 'chest', yaw, rare: !!o.rare }), loose = (x, z, o = {}) => spots.push({ x, y: (o.y ?? hts(x, z)) + .02, z, kind: o.kind || 'floor', yaw: o.yaw || 0 });
  /** nothing is built within a tile of this point */
  const covered = () => { const inside = new Set(); for (const a of S.pieces.values()) if (a.kind === 'floor') inside.add(a.i * 1000 + a.j); return (x, z) => { const i = Math.floor(x / T), j = Math.floor(z / T); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (inside.has((i + a) * 1000 + j + b)) return false; return true; }; };
  /** a vault under the ground. the land needs a hole for its stairs (F.holes) */
  function bunker({ i, j, L }) {
    // stair shaft with open top, corridor and two rooms one storey below
    F.rect(0, i * T - 1, j * T - 1, (i + 1) * T + 1, (j + 1) * T + 1, 1); const D = L - 1, y = D * H, cells = [[0, 0], [0, 1], [0, 2], [1, 2], [-1, 2], [0, 3], [1, 3], [-1, 3], [2, 2], [2, 3]], has = (a, b) => cells.some(c => c[0] === a && c[1] === b);
    for (const [a, b] of cells) { S.world('floor', i + a, D, j + b, { geom: 'floor_conc', hp: 600, mat: 'stone', anchor: true }); if (!(a === 0 && b === 0)) S.world('floor', i + a, L, j + b, { geom: 'floor_conc', hp: 1e9, mat: 'stone', anchor: true, dy: -.28 }); if (a || b > 1) P.add('bunker_lamp', (i + a) * T + 2, y + H - .5, (j + b) * T + 2, a ? HP : 0, { range: 70 }); }
    for (const [a, b] of cells) for (let e = 0; e < 4; e++) { if (has(a + UX[e], b + UZ[e])) continue; const g = e === 0 ? [i + a, j + b + 1, 0] : e === 1 ? [i + a + 1, j + b, 1] : e === 2 ? [i + a, j + b, 0] : [i + a, j + b, 1]; S.world('wall', g[0], D, g[1], { ax: g[2], flip: e === 0 || e === 1, geom: 'wall_conc_wall', open: 'wall', tint: '#aeb6bd', hp: 1e9, mat: 'stone', anchor: true }); }
    S.world('ramp', i, D, j, { geom: 'stairs', dir: 2, hw: .97, hp: 600, mat: 'stone', anchor: true });                                                                                                     // climbs toward -Z, out of the hatch
    const X = a => (i + a) * T + 2, Zz = b => (j + b) * T + 2; spots.push({ x: X(2) + 1.2, y: y + .02, z: Zz(2), kind: 'chest', yaw: -HP, rare: true }, { x: X(-1) - 1.2, y: y + .02, z: Zz(3), kind: 'chest', yaw: HP, rare: true }, { x: X(1), y: y + .02, z: Zz(3) + 1.2, kind: 'ammo', yaw: Math.PI }, { x: X(0), y: y + .02, z: Zz(3), kind: 'floor', yaw: 0 }); P.add('shelf', X(1) - .2, y, Zz(2) - 1.4, 0, {}); P.add('crate', X(-1) + 1, y, Zz(2) - 1.3, .3, {}); for (const [a, b, yw] of [[-.52, 0, HP], [.52, 0, HP]]) P.add('fence_chain', X(a), L * H, Zz(b), yw, { scale: .9, sy: .45 }); at('sign_arrow', X(0) + 3.2, Zz(-1), .5);
  }
  /** a wooden pier: starts where the beach is almost as low as its boards and goes n boards out in the direction (dx, dz) */
  const pier = (x, z, dx, dz, n, y = 2.6) => { let k = 0; while (k++ < 60 && hts(x, z) > y - .45) { x += dx; z += dz; } const L = []; for (let q = 0; q < n; q++) { const u = x + dx * (q * 4 - 2), v = z + dz * (q * 4 - 2); P.add('dock', u, y, v, Math.atan2(dx, dz), {}); L.push([u, v]); } return L; };
  return { hts, area, building, at, car, fence, chest, loose, covered, bunker, pier };
}
/** a bridge is one straight span: the bend where a road meets the river becomes two bends on dry land. r.br: [x, z of the crossing, half the length] */
export function straighten(roads) {
  for (const r of roads) if (r.br) {
    const [bx, bz, half] = r.br, k = r.pts.findIndex(p => Math.abs(p[0] - bx) + Math.abs(p[1] - bz) < 1), toward = q => { const d = Math.hypot(q[0] - bx, q[1] - bz), t = Math.min(half, d * .8) / d; return [bx + (q[0] - bx) * t, bz + (q[1] - bz) * t]; };
    const A = toward(r.pts[k - 1]), B = toward(r.pts[k + 1]); r.pts.splice(k, 1, A, B); r.br = null; r.span = [A, B];
    let acc = 0; for (let i = 0; i < k; i++) acc += Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]); r.bridge = [acc, acc + Math.hypot(B[0] - A[0], B[1] - A[1])];
  }
}
/** the bridges themselves, on pillars */
export function bridges(W, roads) {
  const P = W.props;
  for (const r of roads) if (r.bridge) {
    const [a, b] = r.bridge, [[ax, az], [bx, bz]] = r.span, len = b - a, ux = (bx - ax) / len, uz = (bz - az) / len, yaw = Math.atan2(ux, uz), n = Math.ceil(len / 4) + 1;
    for (let k = 0; k < n; k++) { const s = len / 2 + (k - (n - 1) / 2) * 4, x = ax + ux * s, z = az + uz * s, y = Math.max(r.height(a + s), 2.4) + .05, p = P.add('bridge', x, y, z, yaw, { scale: 1, range: 700 }); p.hp = p.max = 1e9; if (k === Math.floor(n * .3) || k === Math.ceil(n * .7) - 1) P.add('pylon', x, y - 1.05, z, yaw, {}); }
  }
}
/** reboot vans close to the wished places [x, z, yaw], each on flat and empty ground */
export function parkVans(W, list, free) {
  const P = W.props, F = W.field, hts = (x, z) => F.height(x, z);
  W.vans = []; for (const [x, z, yaw] of list) { let q = null; for (let k = 0; k < 40 && !q; k++) { const a = k * 2.4, r = k * .55, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r, y = hts(u, v); if (y < 1.4 || !free(u, v) || F.slope(u, v) > .16) continue; let hit = false; W.physics.query(u - 2.6, v - 2.6, u + 2.6, v + 2.6, c => { if (c.y1 > y + .3 && c.y0 < y + 3) hit = true; }); if (!hit) q = [u, v, y]; } if (!q) continue; const p = P.add('rebootvan', q[0], q[2] - .02, q[1], yaw, {}); p.van = { isVan: true, id: W.vans.length, x: q[0], y: q[2], z: q[1], yaw, cool: 0, user: null }; W.vans.push(p.van); }
}
