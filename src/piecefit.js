// Finds out how the meshes of a building pack belong into the game. Nothing is stretched into a box: the grid of the file, the point it is anchored at, the way a piece faces and its
// openings are all measured on the triangles and compared with shapes.js, the table that also makes the colliders. No graphics in here, so the game, the Maker and the tests share it.
import { TILE as T, STOREY as H } from './config.js';
import { FLOORS, RAIL, RAMPS, ROOFS, WALLS, edges, topAt, wallAt } from './shapes.js';

const F = T / 2, STEP = .05, EDGE = .4, NX = Math.round((T + 2 * EDGE) / STEP), NY = Math.round((H + 2 * EDGE) / STEP), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** sizes of one tile and one storey that files are made in: the game's own, the 5.12 m grid of most ready-made packs, and both of them in centimetres */
export const GRIDS = [[T, H], [5.12, 3.84], [T * 100, H * 100], [512, 384]];
const RAMP_ID = Object.fromEntries(Object.values(RAMPS).map(r => [r.id, r]));
/** every shape a piece can have: [kind, id] */
export const SHAPES = [['wall', 'full'], ['floor', 'full'], ['ramp', 'full'], ['roof', 'full'], ...Object.keys(WALLS).map(id => ['wall', id]), ...Object.keys(FLOORS).map(id => ['floor', id]), ...Object.keys(RAMP_ID).map(id => ['ramp', id]), ...Object.keys(ROOFS).map(id => ['roof', id])];
export const pieceName = (kind, id, mat) => id === 'full' ? `full_${mat}_${kind}` : `ed_${id}_${mat}`;
/** what a name stands for: { kind, id, mat }, kind is skirt, leg, post or gate for the small parts. null when it is not the name of a piece */
export function readName(name) {
  let m = /^full_(wood|stone|metal)_(wall|floor|ramp|roof)$/.exec(name); if (m) return { kind: m[2], id: 'full', mat: m[1] }; m = /^(skirt|leg|post)_(wood|stone|metal)$/.exec(name); if (m) return { kind: m[1], id: m[1], mat: m[2] };
  m = /^ed_gate_(tall|low)_(wood|stone|metal)$/.exec(name); if (m) return { kind: 'gate', id: m[1], mat: m[2] }; m = /^ed_([a-z0-9]+)_(wood|stone|metal)$/.exec(name); if (!m) return null; const s = SHAPES.find(x => x[1] === m[1]); return s ? { kind: s[0], id: s[1], mat: m[2] } : null;
}
/** mesh names that ready-made packs use for these shapes, without the part that says which pack it is: PBW_M1_StairW_LOD0 is the whole ramp of a metal pack */
const KNOWN = { Solid: 'full:wall', Floor: 'full:floor', StairW: 'full:ramp', RoofC: 'full:roof', WindowC: 'window', WindowsC: 'window', WindowSide: 'windowside', WindowsSide: 'windowside', Windows: 'windows', DoorC: 'door', DoorSide: 'doorside', DoorS: 'doorwindow', HalfWall: 'half', HalfWallS: 'half', HalfWallDoor: 'halfdoor', HalfWallDoorS: 'halfdoorside', HalfWallDoorSide: 'halfdoorside', HalfWallHalf: 'sidesmall', QuarterWallS: 'low', QuarterWallHalf: 'lowsmall', ArchwayLargeSupport: 'side', ArchwaySupportLarge: 'side', RoofWall: 'triangle', Brace: 'trianglehang', Archway: 'arch', ArchwayLarge: 'halfarch', BalconyI: 'floor34', BalconyS: 'floorhalf', BalconyO: 'corner', BalconyD: 'bridge', RoofO: 'corner34', RoofS: 'slope', RoofI: 'valley', RoofD: 'ridge', StairF: 'ramphalf', StairT: 'rampl', StairR: 'rampu' };
/** a name without the number that 3D programs put behind a copy: ed_door_metal.001 */
const bare = n => String(n || '').replace(/[._ ]?\d{3}$/, '');
/** the piece a mesh is meant for, going by the name it was made with. '' when that says nothing */
export function hintOf(mesh) { const m = /^(?:Default__)?PBWA?_([WSBM])\d+_([A-Za-z]+?)(?:_LOD0|_C)?$/.exec(bare(mesh)), k = m && KNOWN[m[2]]; if (!k) return ''; const mat = { W: 'wood', S: 'stone', B: 'stone', M: 'metal' }[m[1]]; return k.startsWith('full:') ? `full_${mat}_${k.slice(5)}` : `ed_${k}_${mat}`; }
/** the piece a copied object was: ed_door_metal.001 is a second ed_door_metal */
export const copyOf = name => readName(bare(name)) ? bare(name) : '';
const SAYS = [[/wood|plank|timber/i, 'wood'], [/brick|stone/i, 'stone'], [/metal|steel/i, 'metal']];
/** the material that is meant by some names ("Wood wall", "M_Brick_02"). '' when they say none, or several */
export function matIn(...names) { const L = SAYS.filter(([re]) => names.some(n => re.test(n || ''))); return L.length === 1 ? L[0][1] : ''; }
/** the name of the same piece in another material */
export const recast = (name, mat) => { const N = readName(name || ''); return !N || !mat || N.mat === mat ? name : name.replace(new RegExp(`(^|_)${N.mat}(?=_|$)`), `$1${mat}`); };
/** what the names in a file say about its materials: ['wood', 'metal'] */
export const matsOf = parts => [...new Set(parts.flatMap(p => [readName(p.name || '')?.mat, readName(p.hint || '')?.mat, p.tone]).filter(Boolean))];
export const defOf = (kind, id) => id === 'full' ? null : { wall: WALLS, floor: FLOORS, ramp: RAMP_ID, roof: ROOFS }[kind][id];

// ---------------------------------------------------------------- pictures of shapes: walls from the front (is something there), everything else from above (how high is its top)
const kept = new Map();
function target(kind, id) {
  const k = kind + id; if (kept.has(k)) return kept.get(k); const wall = kind === 'wall', n = wall ? NY : NX, R = new Float32Array(NX * n); for (let j = 0; j < n; j++) for (let i = 0; i < NX; i++) { const u = (i + .5) * STEP - F - EDGE, v = (j + .5) * STEP - (wall ? 0 : F) - EDGE; R[j * NX + i] = wall ? wallAt(id, u, v) ? 1 : NaN : topAt(kind, id, u, v); } kept.set(k, R); return R;
}
/** the same picture of a mesh. P: corners in the space of the piece, I: triangles */
export function picture(P, I, wall) {
  const n = wall ? NY : NX, R = new Float32Array(NX * n).fill(NaN), W = wall ? 1 : 2, oy = wall ? EDGE : F + EDGE;
  for (let t = 0; t + 2 < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = (P[a] + F + EDGE) / STEP - .5, ay = (P[a + W] + oy) / STEP - .5, bx = (P[b] + F + EDGE) / STEP - .5, by = (P[b + W] + oy) / STEP - .5, cx = (P[c] + F + EDGE) / STEP - .5, cy = (P[c + W] + oy) / STEP - .5, D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(D) < 1e-6) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 1e-6)), x1 = Math.min(NX - 1, Math.floor(Math.max(ax, bx, cx) + 1e-6)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 1e-6)), y1 = Math.min(n - 1, Math.floor(Math.max(ay, by, cy) + 1e-6));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const v = ((i - ax) * (cy - ay) - (cx - ax) * (j - ay)) / D, w = ((bx - ax) * (j - ay) - (i - ax) * (by - ay)) / D; if (v < -1e-4 || w < -1e-4 || v + w > 1.0001) continue; const k = j * NX + i; if (wall) { R[k] = 1; continue; } const h = P[a + 1] + (P[b + 1] - P[a + 1]) * v + (P[c + 1] - P[a + 1]) * w; if (!(R[k] >= h)) R[k] = h; }
  } return R;
}
/** how well a picture shows a shape, 0 to 1: what both have in common out of everything, and for slopes how far the heights are apart. q: quarter turns, flip: seen in a mirror */
export function compare(R, kind, id, q = 0, flip = false) {
  const G = target(kind, id), wall = kind === 'wall', flat = kind === 'floor', n = wall ? NY : NX, M = NX - 1, gaps = []; let both = 0, all = 0, off = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < NX; i++) {
    let x = i, y = j; if (wall) { if (q) x = M - x; } else for (let k = 0; k < q; k++) [x, y] = [M - y, x]; if (flip) x = M - x;
    const a = R[y * NX + x], b = G[j * NX + i], A = a === a, B = b === b; if (A || B) all++; if (A && B) { both++; if (flat) gaps.push(a - b); else if (!wall) off += Math.min(1.2, Math.abs(a - b)); }
  } if (!both) return 0; if (!flat) return both / all * (1 - off / both / 1.2);
  const mid = median(gaps), level = gaps.filter(d => Math.abs(d - mid) < .25).length / both; /* a floor may lie at any height and have boards that hang down at its edges, but most of it has to be level: a pyramid covers the same square */ return both / all * (1 - Math.min(1.2, Math.abs(mid) * .05) / 1.2) * Math.min(1, level / .8);
}

// ---------------------------------------------------------------- putting corners where they belong
const bend = (K, v) => { if (!K) return v; if (v <= K[0][0]) return v - K[0][0] + K[0][1]; for (let i = 1; i < K.length; i++) if (v <= K[i][0]) return K[i - 1][1] + (v - K[i - 1][0]) * (K[i][1] - K[i - 1][1]) / (K[i][0] - K[i - 1][0]); const e = K.at(-1); return v - e[0] + e[1]; };
const steep = (K, v) => { if (!K || v <= K[0][0] || v >= K.at(-1)[0]) return 1; for (let i = 1; i < K.length; i++) if (v <= K[i][0]) return (K[i][1] - K[i - 1][1]) / (K[i][0] - K[i - 1][0]); return 1; };
/** what is changed by hand in the Maker: { move: [x, y, z] metres, turn: [x, y, z] degrees, scale: [x, y, z], mirror } */
export function cleanTweak(t) {
  const L = (v, d, lo, hi) => Array.isArray(v) && v.length === 3 ? v.map(n => Number.isFinite(+n) ? clamp(+n, lo, hi) : d) : [d, d, d], o = { move: L(t?.move, 0, -8, 8), turn: L(t?.turn, 0, -360, 360), scale: L(t?.scale, 1, .05, 20), mirror: t?.mirror === true };
  return o.mirror || o.move.some(Boolean) || o.turn.some(Boolean) || o.scale.some(v => v !== 1) ? o : null;
}
/** moves corners and the directions they face into the space of the piece. f: a fit from fitFile. returns { pos, nor, flip }: flip = the triangles have to be turned around */
export function place(f, pos, nor) {
  const P = new Float32Array(pos.length), N = nor && new Float32Array(nor.length), [sx, sy, sz] = f.size, [ox, oy, oz] = f.from, c = [1, 0, -1, 0][f.turn], s = [0, 1, 0, -1][f.turn], m = f.mirror ? -1 : 1, t = f.tweak, rot = t && matrix(t.turn), mid = t && [0, f.kind === 'wall' || f.kind === 'ramp' ? H / 2 : 0, 0], tm = t?.mirror ? -1 : 1;
  for (let i = 0; i < pos.length; i += 3) {
    const x = (pos[i] - ox) * sx * m, y = (pos[i + 1] - oy) * sy, z = (pos[i + 2] - oz) * sz, X = x * c + z * s, Z = z * c - x * s; let p = [bend(f.kx, X), bend(f.ky, y) + (f.up || 0), Z + (f.mid || 0)]; if (t) p = spin(rot, [(p[0] - mid[0]) * t.scale[0] * tm, (p[1] - mid[1]) * t.scale[1], (p[2] - mid[2]) * t.scale[2]]).map((v, k) => v + mid[k] + t.move[k]); P[i] = p[0]; P[i + 1] = p[1]; P[i + 2] = p[2];
    if (N) { const a = nor[i] / sx * m, b = nor[i + 1] / sy, d = nor[i + 2] / sz; let q = [(a * c + d * s) / steep(f.kx, X), b / steep(f.ky, y), d * c - a * s]; if (t) q = spin(rot, [q[0] / t.scale[0] * tm, q[1] / t.scale[1], q[2] / t.scale[2]]); const l = Math.hypot(...q) || 1; N[i] = q[0] / l; N[i + 1] = q[1] / l; N[i + 2] = q[2] / l; }
  } return { pos: P, nor: N, flip: m * tm < 0 };
}
const matrix = ([a, b, c]) => { const D = Math.PI / 180, [x, y, z] = [a * D, b * D, c * D], [ca, sa, cb, sb, cc, sc] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)]; return [cb * cc, -cb * sc, sb, ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb, sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb]; };
const spin = (M, [x, y, z]) => [M[0] * x + M[1] * y + M[2] * z, M[3] * x + M[4] * y + M[5] * z, M[6] * x + M[7] * y + M[8] * z];

// ---------------------------------------------------------------- measuring
const box = P => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } return { lo, hi, size: hi.map((v, k) => v - lo[k]) }; };
const median = L => { const S = [...L].sort((a, b) => a - b); return S[S.length >> 1]; };
/** the average without the highest and the lowest part: some boards always stick out */
const midst = L => { const S = [...L].sort((a, b) => a - b), k = Math.floor(S.length / 6), M = S.slice(k, S.length - k); return M.reduce((s, v) => s + v, 0) / M.length; };
/** the tile size a file was made in and the point its pieces are anchored at, read from all of its pieces together */
export function gridOf(boxes, fixed) {
  const wide = Math.max(...boxes.map(b => Math.max(b.size[0], b.size[2]))), full = boxes.map(b => b.size[0]).filter(v => v > wide * .8), w = median(full.length ? full : [wide]), flat = boxes.filter(b => b.size[2] < w * .22 && b.size[1] > w * .2), tall = flat.length ? Math.max(...flat.map(b => b.size[1])) : 0;
  // overlapping boards stick out a little, so a pack measures up to a tenth more than its grid. half a tile alone fits the grid it is half of
  let g = fixed || GRIDS.find(([a]) => w > a * .96 && w < a * 1.12); if (!g) g = GRIDS.find(([a]) => w > a * .46 && w < a * .56) || [w, tall > w * .6 ? tall : w * H / T]; const [W, S] = g, lo = [0, 1, 2].map(k => Math.min(...boxes.map(b => b.lo[k]))), hi = [0, 1, 2].map(k => Math.max(...boxes.map(b => b.hi[k])));
  // the anchor is the middle of the tile, or the middle of one of its edges
  const at = (k, L) => hi[k] > L * .66 ? L / 2 : lo[k] < -L * .66 ? -L / 2 : 0; return { tile: W, storey: S, known: GRIDS.includes(g), anchor: [at(0, W), lo[1] < -S * .35 && hi[1] < S * .66 ? -S / 2 : 0, at(2, W)] };
}
/** where the edges of the openings are in the picture of a wall, next to where the table wants them: [[measured, wanted], ...] for x and y */
function knots(R, id) {
  const E = id === 'full' ? [] : edges(WALLS[id].area), out = { x: new Map(), y: new Map() }, at = (u, v) => { const i = Math.round((u + F + EDGE) / STEP - .5), j = Math.round((v + EDGE) / STEP - .5); return i >= 0 && j >= 0 && i < NX && j < NY && R[j * NX + i] === 1; };
  for (const { a, b, n } of E) {
    const up = Math.abs(a[0] - b[0]) < 1e-6, flat = Math.abs(a[1] - b[1]) < 1e-6; if (!up && !flat) continue; const want = up ? a[0] : a[1]; if (up ? Math.abs(want) > F - .02 : want < .02 || want > H - .02) continue; const k = up ? 1 : 0, lo = Math.min(a[k], b[k]), hi = Math.max(a[k], b[k]), s = Math.sign(up ? n[0] : n[1]), few = (hi - lo) / STEP * .4; let L = []; if (hi - lo < .3) continue;
    for (const reach of [.62, .9]) { if (L.length >= few) break; /* an opening that is much smaller than usual is looked for further away */ L = []; for (let q = lo + .12; q < hi - .1; q += STEP) { let best = null; for (let d = 0; d <= reach; d += STEP / 2) for (const e of d ? [d, -d] : [0]) { const u = want + e, A = up ? at(u + s * .06, q) && at(u + s * .14, q) : at(q, u + s * .06) && at(q, u + s * .14), B = up ? !at(u - s * .06, q) && !at(u - s * .14, q) : !at(q, u - s * .06) && !at(q, u - s * .14); if (A && B && best === null) best = u; } if (best !== null) L.push(best); } }
    if (L.length < few) continue; const M = out[up ? 'x' : 'y'], key = want.toFixed(3); if (!M.has(key)) M.set(key, []); M.get(key).push(...L);
  }
  const line = (M, lo, hi) => { if (!M.size) return null; const K = [[lo, lo], ...[...M].map(([w, L]) => [midst(L), +w]).sort((p, q) => p[1] - q[1]), [hi, hi]]; for (let i = 1; i < K.length; i++) { const r = (K[i][1] - K[i - 1][1]) / (K[i][0] - K[i - 1][0]); if (!(r > (i === 1 || i === K.length - 1 ? .2 : .4) && r < 2.6)) { if (i === K.length - 1) { if (M.size === 1 && K.length > 2 && hi === H) return [[lo, lo], K[1]]; if (K.length < 3) return null; K.splice(i - 1, 1); i = 0; /* the last one does not fit: the rest still counts */ } else K.splice(i--, 1); } } return K.some(k => Math.abs(k[0] - k[1]) > .01) ? K : null; };
  // a wall that ends below the next storey has nothing above its top edge
  const low = id !== 'full' && Math.max(...WALLS[id].area.map(r => Math.max(r[4], r[5]))) < H - .05; let ky = line(out.y, 0, H); if (ky && low) ky = ky.filter(k => k[1] < H); return { kx: line(out.x, -F, F), ky };
}
const QUARTERS = { wall: [0, 2], floor: [0, 1, 2, 3], ramp: [0, 1, 2, 3], roof: [0, 1, 2, 3] };
/** where the middle of the thickness of a wall is: between the faces that look to the front and to the back, big faces count more than bolts and boards that stick out */
function middle(P, I) { const L = []; let all = 0; for (let t = 0; t + 2 < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], A = Math.abs((P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1])); if (A < 1e-7) continue; L.push([(P[a + 2] + P[b + 2] + P[c + 2]) / 3, A]); all += A; } L.sort((p, q) => p[0] - q[0]); let s = 0, lo = null, hi = 0; for (const [z, A] of L) { s += A; if (lo === null && s > all * .12) lo = z; if (s <= all * .88) hi = z; } return lo === null ? 0 : clamp((lo + hi) / 2, -.3, .3); }
/** the best way to turn a picture into a shape. a mirror only when no turn comes close */
function aim(R, kind, id) { let best = { score: -1 }; for (const flip of [false, true]) for (const q of QUARTERS[kind]) { const v = compare(R, kind, id, q, flip) - (flip ? .12 : 0); if (v > best.score + .004) best = { score: v, turn: q, mirror: flip }; } if (best.mirror) best.score += .12; return best; }

/**
 * Looks at every object of a file. parts: [{ key, name (a piece name or ''), hint (the piece its mesh name stands for), tone (its material, if anything says it), pos, idx, kids: [{ name, pos, idx }] }], all corners relative to the anchor of the object.
 * o: { grid: [tile, storey], pieces: { piece name: { from: key, move, turn, scale, mirror, off } } } from custom/pieces.json.
 * returns { grid, fits: { piece name: fit }, notes, spare: keys of objects nobody needs }
 */
export function fitFile(parts, o = {}) {
  const said = matsOf(parts); /* a file for one material whose objects all have the names of another: a copy in new colours */ if (o.mat && said.length === 1 && said[0] !== o.mat) parts = parts.map(p => ({ ...p, name: recast(p.name, o.mat), hint: recast(p.hint, o.mat), tone: o.mat }));
  const fits = {}, notes = [], solid = parts.filter(p => p.idx.length), mats = matsOf(solid), mat = o.mat || (mats.length === 1 ? mats[0] : null), small = p => ['skirt', 'leg', 'post', 'gate'].includes(readName(p.name)?.kind);
  const main = solid.filter(p => !small(p)); if (!main.length && !solid.length) return { grid: null, fits, notes, spare: [] }; for (const p of solid) p.box = box(p.pos); const grid = gridOf((main.length ? main : solid).map(p => p.box), o.grid), k = [T / grid.tile, H / grid.storey, T / grid.tile], ask = o.pieces || {};
  const plain = { size: k, from: grid.anchor, turn: 0, mirror: false }, asked = new Map(Object.entries(ask).filter(([, t]) => typeof t?.from === 'string' && t.from).map(([n, t]) => [n, t.from]));
  for (const p of main) { const wall = p.box.size[2] * k[2] < .9 && p.box.size[1] * k[1] > .45; p.wall = wall; p.from = wall ? [grid.anchor[0], grid.anchor[1], 0] : grid.anchor; const own = place({ ...plain, from: p.from }, p.pos); p.pic = picture(own.pos, p.idx, wall); }
  // which shape is it? the name counts, but what one sees counts more: every object is compared with every shape, the surest pairs come first
  const L = []; for (const p of main) { const N = readName(p.name), G = readName(p.hint || ''), M = N?.mat || p.tone || G?.mat || mat; if (!M) continue; p.mat = M; const is = (Q, kind, id) => Q?.kind === kind && Q.id === id, C = [], look = ([kind, id]) => { if ((kind === 'wall') === p.wall) C.push({ kind, id, ...aim(p.pic, kind, id) }); };
    if (N && defOf(N.kind, N.id) !== undefined) look([N.kind, N.id]); if (!(C[0]?.score > .8 && !C[0].mirror)) { C.length = 0; SHAPES.forEach(look); } const top = Math.max(...C.map(c => c.score)); for (const c of C) { const close = c.score > top - .03; L.push({ p, ...c, name: pieceName(c.kind, c.id, M), sure: c.score + (close && is(N, c.kind, c.id) ? .05 : 0) + (is(G, c.kind, c.id) ? .05 : 0) - (c.mirror ? .1 : 0) }); } }
  for (const [name, key] of asked) { const p = main.find(q => q.key === key), N = readName(name); if (!p || !N || !['wall', 'floor', 'ramp', 'roof'].includes(N.kind)) { if (!solid.some(q => q.key === key)) notes.push({ level: 'bad', piece: name, text: `"${key}" is not in the file` }); continue; } const wall = N.kind === 'wall', own = place({ ...plain, from: wall ? [grid.anchor[0], grid.anchor[1], 0] : grid.anchor }, p.pos), pic = wall === p.wall ? p.pic : picture(own.pos, p.idx, wall); fits[name] = { name, key, ...N, ...plain, from: wall ? [grid.anchor[0], grid.anchor[1], 0] : grid.anchor, ...aim(pic, N.kind, N.id), pic, chosen: true }; }
  // an object somebody chose for another piece by hand still is the piece it has the name of
  const used = new Set(Object.values(fits).map(f => f.key)), twice = new Set(used); L.sort((a, b) => b.sure - a.sure);
  for (const c of L) { if (fits[c.name] || asked.has(c.name)) continue; const N = readName(c.p.name), named = N && N.kind === c.kind && N.id === c.id; if (used.has(c.p.key) && !(named && twice.has(c.p.key))) continue; if (c.sure < (named ? .3 : .6)) continue; fits[c.name] = { name: c.name, key: c.p.key, kind: c.kind, id: c.id, mat: c.p.mat, ...plain, from: c.p.from, turn: c.turn, mirror: c.mirror, score: c.score, pic: c.p.pic }; used.add(c.p.key); }
  for (const f of Object.values(fits)) { const p = solid.find(q => q.key === f.key), N = readName(p.name); if (!f.chosen && N && pieceName(N.kind, N.id, N.mat) !== f.name) notes.push({ level: 'info', piece: f.name, text: `"${p.name}" has the shape of ${f.name}, so it is used for that` }); }
  for (const p of solid) { const G = readName(p.hint || ''), n = G && pieceName(G.kind, G.id, G.mat); if (!small(p) || !n || fits[n] || asked.has(n) || G.kind !== 'wall') continue; const own = place({ ...plain, from: [grid.anchor[0], grid.anchor[1], 0] }, p.pos), pic = picture(own.pos, p.idx, true), a = aim(pic, G.kind, G.id); if (a.score > .5) fits[n] = { name: n, key: p.key, ...G, ...plain, from: [grid.anchor[0], grid.anchor[1], 0], turn: a.turn, mirror: a.mirror, score: a.score, pic }; }
  // the small parts: boards that reach down to uneven ground, posts, and the leaves of doors
  for (const p of solid) { const N = readName(p.name); if (!N || !small(p) || fits[p.name]) continue; fits[p.name] = N.kind === 'gate' ? leaf(p.name, p.key, p.box, N.mat, N.id) : unit(p.name, p.key, p.box, N); used.add(p.key); }
  for (const f of Object.values(fits)) {
    const gate = f.kind === 'wall' && f.id !== 'full' && WALLS[f.id].gate; if (!gate) continue; const p = solid.find(q => q.key === f.key); for (const [i, c] of (p.kids || []).entries()) { const q = place(f, c.pos), b = box(q.pos), mid = (b.lo[0] + b.hi[0]) / 2, w = b.size[0]; if (Math.abs(mid - (gate[0] + gate[1]) / 2) > .45 || w > 2 || w < .6 || b.size[1] < .5) continue; c.leaf = true; const id = gate[2] > 1.5 ? 'tall' : 'low', name = `ed_gate_${id}_${f.mat}`; if (!fits[name]) fits[name] = leaf(name, `${p.key}/${i}`, box(c.pos), f.mat, id); }
  }
  for (const f of Object.values(fits)) if (f.kind === 'wall' && f.pic) finish(f, solid);
  // people stand on the top of a piece, not inside it, and a wall has its middle on the line of the grid
  const settle = (f, p) => { const q = place({ ...f, tweak: null }, p.pos).pos; if (f.kind === 'wall') { f.mid = -middle(q, p.idx); return; } const R = picture(q, p.idx), L = [], /* the highest thing close to a point: round logs and crooked boards are not exactly on the line */ at = (x, z) => { const i = Math.floor((x + F + EDGE) / STEP), j = Math.floor((z + F + EDGE) / STEP); let top = NaN; for (let b = Math.max(0, j - 2); b <= Math.min(NX - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(NX - 1, i + 2); a++) { const v = R[b * NX + a]; if (v === v && !(top >= v)) top = v; } return top; }, rails = f.id !== 'full' && defOf(f.kind, f.id).rails; for (let j = 0; j < NX; j++) for (let i = 0; i < NX; i++) { const d = R[j * NX + i] - topAt(f.kind, f.id, (i + .5) * STEP - F - EDGE, (j + .5) * STEP - F - EDGE); if (Math.abs(d) < .45) L.push(d); } if (L.length) f.up = -median(L); if (rails && rails.some(([x, z, , , a, b]) => !(at(x, z) + (f.up || 0) > (a + b) / 2 + RAIL.h * .5))) f.bare = true; };
  for (const f of Object.values(fits)) if (f.pic) settle(f, solid.find(q => q.key === f.key));
  // what can be made of other pieces: two small low walls side by side are one wide one
  const M = new Set(Object.values(fits).filter(f => f.pic).map(f => f.mat)); for (const m of M) for (const [id, of] of [['half', 'sidesmall'], ['low', 'lowsmall']]) { const n = pieceName('wall', id, m), s = fits[pieceName('wall', of, m)]; if (fits[n] || !s || s.tweak || ask[n]?.off) continue; const a = { ...s, name: n, id, kx: null }, b = { ...a, turn: (a.turn + 2) % 4, mid: -(a.mid || 0) }, p = solid.find(q => q.key === s.key), P = [a, b].map(f => place({ ...f, ky: null, tweak: null }, p.pos).pos), I = [...p.idx, ...p.idx.map(i => i + p.pos.length / 3)], all = new Float32Array(P[0].length * 2); all.set(P[0]); all.set(P[1], P[0].length); a.pic = picture(all, I, true); const K = knots(a.pic, id); a.ky = b.ky = K.ky; a.twice = b; for (let i = 1; i < all.length; i += 3) all[i] = bend(a.ky, all[i]); a.match = compare(picture(all, I, true), 'wall', id); a.made = true; a.tweak = cleanTweak(ask[n]); if (a.tweak) b.tweak = a.tweak; fits[n] = a; notes.push({ level: 'info', piece: n, text: `put together from two of ${s.name}` }); }
  for (const f of Object.values(fits)) { if (!f.pic || f.made) continue; f.tweak = cleanTweak(ask[f.name]); rate(f, solid); delete f.pic; } for (const f of Object.values(fits)) { delete f.pic; if (!f.match && f.match !== 0 && !f.tweak) f.tweak = cleanTweak(ask[f.name]); }
  // ramps that turn or lie on one side: the other hand is the same model in a mirror
  for (const f of Object.values(fits)) { const r = f.kind === 'ramp' && /^ramp(half|l|u)(2?)$/.exec(f.id); if (!r) continue; const id = `ramp${r[1]}${r[2] ? '' : '2'}`, n = pieceName('ramp', id, f.mat); if (fits[n]) continue; fits[n] = { ...f, name: n, id, mirror: !f.mirror, turn: (4 - f.turn) % 4, tweak: cleanTweak(ask[n]), other: f.name }; }
  for (const n in ask) if (ask[n]?.off === true) delete fits[n]; for (const f of Object.values(fits)) if (f.match !== undefined && f.match < .72) notes.push({ level: 'bad', weak: true, piece: f.name, text: `"${f.key}" does not look like this piece (${Math.round(f.match * 100)}% the same)` });
  return { grid, fits, notes, spare: solid.filter(p => !used.has(p.key) && !Object.values(fits).some(f => f.key === p.key)).map(p => p.key) };
}
/** how much a piece looks like what is solid, 0 to 1, with everything that was changed by hand */
export function rate(f, parts) {
  const p = parts.find(q => q.key === f.key); if (!p || !['wall', 'floor', 'ramp', 'roof'].includes(f.kind)) return; if (!f.twice) { f.match = compare(picture(place(f, p.pos).pos, p.idx, f.kind === 'wall'), f.kind, f.id); return; }
  const P = [f, f.twice].map(q => place(q, p.pos).pos), all = new Float32Array(P[0].length * 2); all.set(P[0]); all.set(P[1], P[0].length); f.match = compare(picture(all, [...p.idx, ...p.idx.map(i => i + p.pos.length / 3)], true), 'wall', f.id);
}
function finish(f, solid) { const K = knots(turned(f, solid), f.id); f.kx = K.kx; f.ky = K.ky; }
const turned = (f, solid) => { if (!f.turn && !f.mirror) return f.pic; const p = solid.find(q => q.key === f.key); return picture(place({ ...f, kx: null, ky: null, tweak: null }, p.pos).pos, p.idx, true); };
/** a door leaf hangs at x = 0 and reaches over the whole opening */
function leaf(name, key, b, mat, id) { const h = id === 'tall' ? 2.13 : 1.28, w = 1.29, sx = w / b.size[0], sy = h / b.size[1]; return { name, key, kind: 'gate', id, mat, size: [sx, sy, sx], from: [b.lo[0], b.lo[1] - .02 / sy, 0], turn: 0, mirror: false }; }
/** boards under a wall are one metre high and hang at y = 0, they are pulled down to the ground. posts as well */
function unit(name, key, b, N) { const wall = N.kind === 'skirt', w = N.kind === 'post' ? .24 : N.kind === 'leg' ? T - .16 : T, sx = w / b.size[0], sz = (wall ? .16 : w) / b.size[2]; return { name, key, ...N, size: [sx, 1 / b.size[1], sz], from: [(b.lo[0] + b.hi[0]) / 2, b.hi[1], (b.lo[2] + b.hi[2]) / 2], turn: 0, mirror: false }; }
