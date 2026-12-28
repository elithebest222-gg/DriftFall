// Maps that somebody made themselves (custom/README.md): from a list in custom/maps.json or as one finished file from the Maker (.dfmap).
// A plan says what a map is made of: a ground, buildings with their places, marks. This file turns a plan into something to play on: collisions, land and beach around it, and where people, chests, vans and launch pads go.
// Browser, match worker and server run the same code on the same files, so everybody has the same map.
import * as THREE from '../vendor/three/three.module.js';
import { HALF, MODES, STOREY } from './config.js';
import { HeightField, N, STEP } from './terrain.js';
import { LOOKS } from './seasons.js';
import { readGround, readModel } from './mapfile.js';
import { LAND, readLand } from './squares.js';
import { TriMesh } from './trimesh.js';
import { addPad } from './pads.js';
import { clamp, fbm, lerp, rng, smooth } from './util.js';

const PRE = 'custom:', enc = new TextEncoder(), dec = new TextDecoder(), MAGIC = 'DFMAP001';
export const TEXT = /\.(txt|csv|tsv|asc)$/i, GROUND = /\.(glb|obj|txt|csv|tsv|asc)$/i, BUILDING = /\.(glb|obj)$/i, SMALL = 40, LARGE = 800, MARKS = ['chest', 'loot', 'ammo', 'spawn', 'place', 'pad', 'van'];
/** every map that is switched on: id -> { plan, get(file) -> bytes, image } */
export const MAPS = {};
export const isOwn = k => typeof k === 'string' && k.startsWith(PRE), mapOf = k => MAPS[k.slice(PRE.length)] || null;

// ---------------------------------------------------------------- modes
/** what can be played on a map of one's own, and other words people use for it */
export const PLAY = { solo: 'Solo', duos: 'Duos', trios: 'Trios', squads: 'Squads', reload: 'Reload', arena: '1v1', redblue: 'Red vs Blue', creative: 'Creative' }, SAME = { '1v1': 'arena', 'red vs blue': 'redblue', 'redvsblue': 'redblue', '4v4': 'redblue', 'free play': 'creative' };
export const usual = size => size < 130 ? ['arena', 'redblue', 'creative'] : ['solo', 'duos', 'squads', 'reload', 'creative'];
const HOME = new Map();
/** how many fit on a map that is so many metres wide, and how that is said */
const room = (size, B) => Math.ceil(clamp(Math.round(size / 8), 8, B.players) / B.team) * B.team, said = (base, n) => ({ solo: `${n} players, last one standing`, duos: `${n / 2} teams of two`, trios: `${n / 3} teams of three`, squads: `${n / 4} teams of four` })[base];
/** puts a map into the list of the game and makes a mode for everything that can be played on it */
export function addMap(id, plan, get, image = null) {
  MAPS[id] = { id, plan, get, image }; const size = plan.size || 250;
  for (const base of plan.modes?.length ? plan.modes : usual(size)) {
    const B = MODES[base]; if (!B || !PLAY[base]) continue; const n = B.br ? room(size, B) : B.players;
    const sub = said(base, n) || { reload: `${n / 4} squads, back in 15 seconds`, arena: 'First to 5, build fast', redblue: '4v4, first to 30', creative: 'No storm, endless materials' }[base];
    MODES[`m_${id}_${base}`] = { ...B, name: `${plan.name} ${PLAY[base]}`, sub, map: PRE + id, players: n, own: id, kind: base };
  }
}
/** the big island is swapped for this map in every battle royale, with as many players as fit on it */
export function everywhere(id) { for (const k in MODES) { const m = MODES[k]; if (m.br && !m.own && m.map === 'island') { const { map, players, sub, steps } = m, base = m.base || k, n = room(MAPS[id].plan.size || 250, m); HOME.set(k, { map, players, sub, ...(steps ? { steps } : {}) }); m.map = PRE + id; m.players = n; if (/^\d+ (players|teams)/.test(sub)) m.sub = said(base, n) || sub; if (steps) m.steps = steps.map(([q, p]) => [q > 1 ? Math.max(2, Math.round(q * n / players)) : 1, p]); } } }
export function clearMaps() { for (const k in MAPS) delete MAPS[k]; for (const k in MODES) if (MODES[k].own) delete MODES[k]; for (const [k, v] of HOME) if (MODES[k]) Object.assign(MODES[k], v); HOME.clear(); }
/** the modes of one's own maps in the order of the list, for the menu */
export const ownModes = () => Object.keys(MODES).filter(k => MODES[k].own);

// ---------------------------------------------------------------- the finished file
const word = (v, n, d = '') => typeof v === 'string' && v.trim() ? v.trim().replace(/[<>&"]/g, '').slice(0, n) : d, num = (v, a, b, d) => v !== undefined && v !== null && v !== '' && Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d;
/** nothing in a plan is trusted: whatever is not right is left out */
export function cleanPlan(o) {
  const G = o.ground && typeof o.ground === 'object' ? o.ground : { kind: 'flat' }, spot = p => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1]) ? [num(p[0], -HALF, HALF, 0), num(p[1], -HALF, HALF, 0), num(p[2], -3600, 3600, 0), num(p[3], -50, 100, 0), num(p[4], .05, 20, 1)] : null;
  return { v: 1, name: word(o.name, 24, 'My Map'), text: word(o.text, 90), size: o.size > 0 ? num(o.size, SMALL, LARGE, 0) : 0, modes: [...new Set((Array.isArray(o.modes) ? o.modes : []).filter(m => Object.hasOwn(PLAY, m)))], water: num(o.water, -500, 500, null), turn: num(o.turn, -360, 360, 0), look: Object.hasOwn(LOOKS, o.look) ? o.look : 'regular', nature: num(o.nature, 0, 3, null), everywhere: o.everywhere === true,
    ground: { kind: ['flat', 'hills', 'file'].includes(G.kind) ? G.kind : 'flat', file: word(G.file, 120) || null, high: num(G.high, 1, 60, 12), seed: num(G.seed, 0, 9999, 1) | 0 },
    things: (Array.isArray(o.things) ? o.things : []).filter(t => t && word(t.file, 120)).slice(0, 200).map(t => ({ file: word(t.file, 120), at: (Array.isArray(t.at) ? t.at : []).map(spot).filter(Boolean).slice(0, 500), count: num(t.count, 0, 200, 0) | 0, scale: t.scale > 0 ? num(t.scale, .001, 1000, 0) : 0 /* 0: the game finds the right size */ })),
    marks: (Array.isArray(o.marks) ? o.marks : []).filter(m => Array.isArray(m) && MARKS.includes(m[0]) && Number.isFinite(+m[1]) && Number.isFinite(+m[2])).slice(0, 600).map(m => [m[0], num(m[1], -HALF, HALF, 0), num(m[2], -HALF, HALF, 0), num(m[3], -3600, 3600, 0), word(m[4], 24), num(m[5], -50, 300, null)]) };
}
/** a plan, its files { name: Uint8Array } and a small picture -> one file */
export function packMap(plan, files, pic) {
  const parts = [], F = {}; let at = 0; const put = b => { const o = [at, b.length]; parts.push([at, b]); at += b.length + 3 & ~3; return o; }, p = pic ? put(pic) : null; for (const k in files) F[k] = put(files[k]);   // the picture comes first, so the menu only has to load the beginning
  const head = enc.encode(JSON.stringify({ plan, files: F, pic: p })), start = 12 + head.length + 3 & ~3, out = new Uint8Array(start + at); out.set(enc.encode(MAGIC)); new DataView(out.buffer).setUint32(8, head.length, true); out.set(head, 12); for (const [o, b] of parts) out.set(b, start + o); return out;
}
export const isPack = b => b.byteLength >= 12 && dec.decode(new Uint8Array(b.buffer || b, b.byteOffset || 0, 8)) === MAGIC;
/** how many bytes of a finished file the menu needs: the plan and the picture. 0: tell me after the first twelve */
export function headOf(b) {
  const u = new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength); if (!isPack(u)) throw new Error('it is not a finished map. Save it again in the Maker'); const n = new DataView(u.buffer, u.byteOffset).getUint32(8, true), start = 12 + n + 3 & ~3; if (n > 4e6) throw new Error('it is damaged'); if (u.length < 12 + n) return { need: start + 65536 };
  let J; try { J = JSON.parse(dec.decode(u.subarray(12, 12 + n))); } catch { throw new Error('it is damaged. Save it again in the Maker'); } if (J.empty) return { empty: true }; if (!J.plan || typeof J.files !== 'object') throw new Error('it is damaged. Save it again in the Maker'); return { plan: cleanPlan(J.plan), files: J.files || {}, pic: Array.isArray(J.pic) ? J.pic : null, start, need: J.pic ? start + J.pic[0] + J.pic[1] : start };
}
/** one file out of a finished one */
export const fileIn = (b, H, name) => { const f = Object.hasOwn(H.files, name) ? H.files[name] : null, u = new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength); if (!f || !(f[0] >= 0) || !(f[1] > 0) || H.start + f[0] + f[1] > u.length) throw new Error(`"${name}" is missing in it. Upload it again`); return u.slice(H.start + f[0], H.start + f[0] + f[1]).buffer; };

// ---------------------------------------------------------------- what things are made of
const MADE = [['wood', /wood|plank|timber|trunk|bark|crate|fence|door|furnitur|table|\blog/i], ['metal', /metal|steel|iron|alumin|copper|rust|pipe|container|vehicle|\bcar\b|\btin\b/i], ['grass', /grass|lawn|moss|hedge|leaf|leaves|foliage|meadow/i], ['sand', /sand|beach|desert|dune/i], ['snow', /snow|frost|\bice\b/i], ['dirt', /dirt|mud|soil|earth|gravel|trail|\bpath/i], ['concrete', /concrete|cement|asphalt|road|street|pavement|sidewalk|tarmac/i], ['stone', /stone|rock|cliff|brick|cobble|marble|plaster|wall|roof|tile/i]];
const SOFT = /leaves|foliage|flower|fern|\bivy\b|vines?\b|bush|shrub|decal|light.?(ray|beam)|smoke|cloud/i, GRASSY = /grass|weed|reed|wheat|plant/i, SKY = /(^|[^a-z])(sky|skybox|skydome|skysphere|horizon)([^a-z]|$)|sky_?(box|dome|sphere)/i, WET = /(^|[^a-z])(water|sea|ocean|lake|river|pond)([^a-z]|$)|water/i;
function madeOf(part) { for (const s of [part.mat.name, part.name]) for (const [k, r] of MADE) if (r.test(s)) return k; if (part.mat.map) return 'stone'; const [r, g, b] = part.mat.color; if (g > r * 1.12 && g > b * 1.2) return 'grass'; if (r > .45 && g > .33 && b < g * .72) return 'sand'; if (r > g * 1.3 && g > b * 1.2 && r < .5) return 'wood'; return 'stone'; }

/** the parts of a model moved, turned and scaled into the world */
function move(part, M) { const nm = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), pos = new Float32Array(part.pos.length), nor = part.nor && new Float32Array(part.nor.length); for (let i = 0; i < pos.length; i += 3) { v.fromArray(part.pos, i).applyMatrix4(M).toArray(pos, i); if (nor) v.fromArray(part.nor, i).applyMatrix3(nm).normalize().toArray(nor, i); } return { ...part, pos, nor }; }
function boxOf(parts) { const B = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity }; for (const { pos: p, idx } of parts) for (const i of idx) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; if (x < B.x0) B.x0 = x; if (x > B.x1) B.x1 = x; if (y < B.y0) B.y0 = y; if (y > B.y1) B.y1 = y; if (z < B.z0) B.z0 = z; if (z > B.z1) B.z1 = z; } return B; }
/** skies are left out, water makes room for the water of the game, leaves and blades of grass are only looked at */
function sort(parts) {
  const out = { solid: [], soft: [], sea: null }; let most = 0;
  for (const p of parts) {
    const name = `${p.mat.name} ${p.name}`; if (SKY.test(name)) continue; let up = 0, all = 0, y = 0; for (let i = 0; i < p.idx.length; i += 3) { const [a, b, c] = [p.idx[i] * 3, p.idx[i + 1] * 3, p.idx[i + 2] * 3], q = p.pos, ux = q[b] - q[a], uy = q[b + 1] - q[a + 1], uz = q[b + 2] - q[a + 2], vx = q[c] - q[a], vy = q[c + 1] - q[a + 1], vz = q[c + 2] - q[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz); all += L; if (Math.abs(ny) > L * .6) up += L; y += L * (q[a + 1] + q[b + 1] + q[c + 1]) / 3; }
    if (WET.test(name) && up > all * .8 && !/tower|melon|fall|tank|pipe|heater/i.test(name)) { if (all > most) { most = all; out.sea = { y: y / all, part: p }; } out.soft.push(p); continue; }
    const see = p.mat.alpha !== 'OPAQUE'; if (SOFT.test(name) && !/tree(?!.*lea)/i.test(p.mat.name || 'tree') || (see && GRASSY.test(name)) || (GRASSY.test(name) && up < all * .4 && !MADE[0][1].test(name))) out.soft.push(p); else out.solid.push(p);
  }
  if (out.sea) out.soft = out.soft.filter(p => p !== out.sea.part); return out;
}
/** one collision model out of all of them */
function meshOf(parts) {
  let n = 0; for (const p of parts) n += p.idx.length / 3; const pos = new Float32Array(n * 9), kind = new Uint8Array(n), kinds = [], at = {}; let t = 0;
  for (const p of parts) { const m = madeOf(p), k = at[m] ??= kinds.push({ mesh: true, mat: m }) - 1; for (let i = 0; i < p.idx.length; i += 3) { const o = t * 9, q = p.pos; for (let e = 0; e < 3; e++) { const a = p.idx[i + e] * 3; pos[o + e * 3] = q[a]; pos[o + e * 3 + 1] = q[a + 1]; pos[o + e * 3 + 2] = q[a + 2]; } const ux = pos[o + 3] - pos[o], uy = pos[o + 4] - pos[o + 1], uz = pos[o + 5] - pos[o + 2], vx = pos[o + 6] - pos[o], vy = pos[o + 7] - pos[o + 1], vz = pos[o + 8] - pos[o + 2]; if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-6) continue; kind[t++] = k; } }
  return t ? new TriMesh(pos.slice(0, t * 9), kind.slice(0, t), kinds) : null;
}

// ---------------------------------------------------------------- where people can walk
const ROOM = 1.9, STAND = .56;
/** every place to stand in a grid over the map, which of them belong together, and which one counts as the ground */
class Floors {
  /** M: collisions or null, H(x, z): the ground of the game or NaN where there is none */
  constructor(M, H, B, start) {
    this.M = M; this.H = H; const wide = Math.max(B.x1 - B.x0, B.z1 - B.z0), g = this.g = wide > 520 ? 4 : wide > 270 || !M ? 2 : 1, x0 = this.x0 = Math.ceil(B.x0 / g) * g, z0 = this.z0 = Math.ceil(B.z0 / g) * g, nx = this.nx = Math.max(1, Math.floor((B.x1 - x0) / g) + 1), nz = this.nz = Math.max(1, Math.floor((B.z1 - z0) / g) + 1), first = this.first = new Uint32Array(nx * nz + 1), Y = [], T = [], K = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * g, z = z0 + j * g, L = this.stack(x, z); for (let a = 0; a < L.length; a++) { let k = a; while (k + 1 < L.length && L[k + 1][0] - L[k][0] < .3) k++; if (this.flat(L[k][2]) >= STAND) { const next = k + 1 < L.length ? L[k + 1][0] : Infinity; if (next - L[k][0] >= ROOM) { Y.push(L[k][0]); T.push(next); K.push(j * nx + i); } } a = k; } first[j * nx + i + 1] = Y.length; }
    const n = Y.length; this.y = Float64Array.from(Y); this.top = Float64Array.from(T); this.col = Uint32Array.from(K); const up = Int32Array.from({ length: n }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, down = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (const [di, dj] of [[1, 0], [0, 1]]) { if (i + di >= nx || j + dj >= nz) continue; const a = j * nx + i, b = (j + dj) * nx + i + di, x = x0 + i * g, z = z0 + j * g, X = x + di * g, Z = z + dj * g; for (let p = first[a]; p < first[a + 1]; p++) for (let q = first[b]; q < first[b + 1]; q++) { const d = Y[q] - Y[p]; if (Math.abs(d) <= Math.max(1.15, .6 * g)) { if (this.open(x, Y[p], z, X, Y[q], Z)) { const r = root(p), s = root(q); if (r !== s) up[r] = s; } } else if (Math.abs(d) <= 14) { const hi = d < 0 ? p : q, lo = d < 0 ? q : p; if (T[lo] >= Y[hi] + 1.2 && this.open(x, Y[hi], z, X, Y[hi], Z)) down.push(hi, lo); } } }
    // the land is the largest piece under the open sky, or wherever people are meant to start
    const count = new Map(); let main = -1; for (let i = 0; i < n; i++) if (T[i] === Infinity) { const r = root(i), c = (count.get(r) || 0) + 1; count.set(r, c); if (main < 0 || c > count.get(main)) main = r; } if (start && n) { let d = Infinity; for (let i = 0; i < n; i++) { const [x, z] = this.xz(i), e = Math.hypot(x - start.x, z - start.z, (Y[i] - start.y) * 2); if (e < d) { d = e; main = root(i); } } if (d > 12) main = main < 0 ? 0 : main; }
    const got = new Set([main]), next = new Map(); for (let i = 0; i < down.length; i += 2) { const a = root(down[i]), b = root(down[i + 1]); if (a !== b) (next.get(a) || next.set(a, new Set()).get(a)).add(b); } for (const r of got) for (const s of next.get(r) || []) got.add(s);
    this.ok = new Uint8Array(n); for (let i = 0; i < n; i++) { const r = root(i); this.ok[i] = r === main ? 2 : got.has(r) ? 1 : 0; } this.lev = new Float32Array(nx * nz).fill(NaN); for (let c = 0; c < nx * nz; c++) { let y = NaN; for (let i = first[c]; i < first[c + 1] && y !== y; i++) if (this.ok[i]) y = Y[i]; if (y !== y && first[c + 1] > first[c]) y = Y[first[c + 1] - 1]; this.lev[c] = y; }
  }
  xz(i) { const c = this.col[i]; return [this.x0 + c % this.nx * this.g, this.z0 + Math.floor(c / this.nx) * this.g]; }
  flat(t) { return t < 0 ? 1 : Math.abs(this.M.nor[t * 3 + 1]); }
  stack(x, z) { const L = this.M ? this.M.layers(x, z) : []; if (this.H) { const y = this.H(x, z); if (y === y) { L.push([y, true, -1]); L.sort((a, b) => a[0] - b[0]); } } return L; }
  /** can somebody walk from here to there? looks through the middle and a little to both sides, so a door is found */
  open(x, y, z, X, Y, Z) { if (!this.M) return true; const dx = X - x, dy = Y - y, dz = Z - z, L = Math.hypot(dx, dy, dz), sx = Math.sign(dz) * .6, sz = Math.sign(dx) * .6; for (const s of [0, 1, -1]) if (this.M.ray(x + sx * s, y + .9, z + sz * s, dx / L, dy / L, dz / L, L) === Infinity) return true; return false; }
  /** the height that counts as the ground around here */
  level(x, z) { const i = Math.round((x - this.x0) / this.g), j = Math.round((z - this.z0) / this.g); if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return NaN; return this.lev[j * this.nx + i]; }
  /** the surface at x, z that is closest to a height */
  near(x, z, y) { const M = this.M, h = this.H ? this.H(x, z) : NaN; let best = h, d = h === h ? Math.abs(h - y) : Infinity; if (M) M.each(x, z, 1e-4, (t, q) => { if (Math.abs(M.nor[q + 1]) < .3 || M.lo[q + 1] - y > d || y - M.hi[q + 1] > d || M.to(t, x, z)[0] > 1e-9) return; const v = M.over(t, x, z), e = Math.abs(v - y); if (e < d) { d = e; best = v; } }); return best; }
  /** the ground itself, or NaN where there is none */
  low(x, z) { const y = this.level(x, z); return y === y ? this.near(x, z, y) : this.H ? this.H(x, z) : NaN; }
}

// ---------------------------------------------------------------- the land around it
/** the ground of the game: under a map from a file it only lies below as a safety net, on the others it is what people walk on. everywhere it ends in a beach and the sea. cover(x, z): height, NaN outside. real: it can be seen. green(x, z): how much grass grows there, for a ground that knows it */
function landOf(cover, B, look, real, seed, green) {
  const F = new HeightField(), h = F.h, src = new Int32Array(N * N).fill(-1), dist = new Float32Array(N * N).fill(1e9), top = new Float32Array(N * N).fill(NaN); F.look = look; F.hide = real ? null : new Uint8Array(N * N); let far = 0;
  const i0 = Math.max(0, Math.floor((B.x0 + HALF) / STEP)), i1 = Math.min(N - 1, Math.ceil((B.x1 + HALF) / STEP)), j0 = Math.max(0, Math.floor((B.z0 + HALF) / STEP)), j1 = Math.min(N - 1, Math.ceil((B.z1 + HALF) / STEP)), low = (x, z) => { let y = cover(x, z); if (!real && y === y) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (a || b) { const q = cover(x + a, z + b); if (q < y) y = q; } return y; };
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * STEP - HALF, z = j * STEP - HALF, y = cover(x, z); if (y !== y) continue; const k = j * N + i; top[k] = y; src[k] = k; dist[k] = 0; h[k] = real ? y : low(x, z) - .3; if (F.hide) F.hide[k] = 1; far = Math.max(far, Math.hypot(x, z)); }
  // how far it is to the edge of the map, and how high it is there
  const D = Math.SQRT2 * STEP, look2 = (k, q, d) => { if (src[q] >= 0 && dist[q] + d < dist[k]) { dist[k] = dist[q] + d; src[k] = src[q]; } }; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (i) look2(k, k - 1, STEP); if (j) { look2(k, k - N, STEP); if (i) look2(k, k - N - 1, D); if (i < N - 1) look2(k, k - N + 1, D); } } for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) { const k = j * N + i; if (i < N - 1) look2(k, k + 1, STEP); if (j < N - 1) { look2(k, k + N, STEP); if (i < N - 1) look2(k, k + N + 1, D); if (i) look2(k, k + N - 1, D); } }
  F.limit = far + 150; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (!dist[k]) continue; if (src[k] < 0) { h[k] = -13; continue; } const x = i * STEP - HALF, z = j * STEP - HALF, s = src[k], d = Math.max(0, Math.hypot(x - (s % N * STEP - HALF), z - (Math.floor(s / N) * STEP - HALF))), e = top[s] - (real ? 0 : .12), rim = Math.max(Math.abs(x), Math.abs(z)) > HALF - 8 ? 1 : 0, wild = .7 + .6 * fbm(x * .02 + 3, z * .02, 3, seed), run = (12 + Math.max(0, e) * 1.7) * wild; h[k] = rim ? -13 : e > 0 ? e * (1 - smooth(0, run, d)) - 13 * smooth(run * .72, run + 46, d) : lerp(e, Math.min(e, -13), smooth(0, 46, d)); }
  const A = F.mask, C = F.mask2; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = i * STEP - HALF, z = j * STEP - HALF, y = h[k]; if (F.hide?.[k]) { A[k * 4] = 255; continue; } const sl = Math.hypot(F.at(i + 1, j) - F.at(i - 1, j), F.at(i, j + 1) - F.at(i, j - 1)) / (2 * STEP), n = fbm(x * .05, z * .05, 3, 3); A[k * 4 + 1] = 255 * (1 - smooth(1.6, 2.6, y + (n - .5) * 1.6)); A[k * 4 + 2] = 255 * smooth(.72, 1.05, sl + (n - .5) * .3); A[k * 4] = 255 * Math.max(smooth(.36, .6, sl + (n - .5) * .3) * .75, smooth(.70, .78, n) * .55); C[k * 4] = 255 * smooth(33, 41, y + (n - .5) * 10); C[k * 4 + 3] = 255 * fbm(x * .018, z * .018, 4, 8); if (green) { const g = green(x, z); C[k * 4] = 0; if (g === g) A[k * 4] = 255 * Math.max(1 - g, smooth(.5, .7, sl)); } }
  F.R = far; return F;
}

// ---------------------------------------------------------------- putting it together
let last = null;
/** the map that was loaded last, for World. null when it is not there */
export const ownMap = key => last?.key === key ? last : null;
/** loads a map and works everything out. call it before a World of this map is made. say(text): how far it is */
export async function needMap(key, say) {
  if (!isOwn(key)) return null; const e = mapOf(key); if (!e) throw new Error('This map is not in the game any more'); if (last?.key === key && last.plan === e.plan) return last; last?.view?.dispose(); last = null; say?.('Loading the map'); await null;
  try { last = await buildMap(e, say); } catch (q) { console.warn(q); throw new Error(`The map "${e.plan.name}" cannot be used: ${q.message}`); } last.key = key; return last;
}
/** a building as it comes out of its file: what is solid, how large it is and by how much it has to grow. null: nothing in it */
export function houseOf(m, scale) { const S = sort(m.parts); if (!S.solid.length && !S.soft.length) return null; const all = [...S.solid, ...S.soft, ...(S.sea ? [S.sea.part] : [])], b = boxOf(all), wide = Math.max(b.x1 - b.x0, b.z1 - b.z0, b.y1 - b.y0), k = scale || METRES(wide, .3, 150) || 12 / wide; return { solid: S.solid, soft: S.sea ? [...S.soft, S.sea.part] : S.soft, b, k, r: Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 * k, marks: m.marks }; }
/** puts a building on the ground. spot: [x, z, degrees, higher or lower, larger or smaller], at(x, z): height of the ground */
export function standing(H, [x, z, turn = 0, up = 0, more = 1], at) {
  const { b } = H, k = H.k * more, yaw = turn * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw), hx = (b.x1 - b.x0) / 2 * k, hz = (b.z1 - b.z0) / 2 * k, feet = [[0, 0], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7], [.7, 0], [-.7, 0], [0, .7], [0, -.7]].map(([u, v]) => at(x + u * hx * c + v * hz * s, z - u * hx * s + v * hz * c)).sort((a, q) => a - q), y = feet[4] + up - .04;
  return { yaw, M: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-(b.x0 + b.x1) / 2, -b.y0, -(b.z0 + b.z1) / 2)) };
}
/** finds level places that are still free. low(x, z): height of the ground or NaN, taken: [x, z, radius] of what stands there already */
export function scatter(count, r, B, low, taken, R) {
  const spots = []; for (let tries = 0; spots.length < count && tries < 4000; tries++) { const x = R.range(B.x0 + r, B.x1 - r), z = R.range(B.z0 + r, B.z1 - r), y = low(x, z); if (!(y > .6) || taken.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + r + 3)) continue; let ok = true; for (let i = 0; i < 8 && ok; i++) { const a = i * .785, h = low(x + Math.cos(a) * r * .8, z + Math.sin(a) * r * .8); ok = Math.abs(h - y) < 1 + r * .06; } if (!ok) continue; const w = Math.floor(R() * 4) * 90; spots.push([Math.round(x), Math.round(z), w, 0, 1]); taken.push([x, z, r]); } return spots;
}
/** centre, size and turn of a ground from a file, and of a building */
const METRES = (wide, a, b) => wide >= a && wide <= b ? 1 : wide / 100 >= a && wide / 100 <= b ? .01 : 0;
export async function buildMap(e, say) {
  const P = e.plan, notes = [], models = new Map(), G = P.ground, seed = [...(e.id || 'map')].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) >>> 0, look = { ...LOOKS[P.look], still: undefined, decor: undefined }, pics = [];
  const model = async f => { if (!models.has(f)) { say?.('Loading ' + f.split('/').pop()); let m; try { m = await readModel(await e.get(f), f); } catch (q) { throw new Error(`${f.split('/').pop()}: ${q.message === 'gone' ? 'the file is not there' : q.message}`); } const at = pics.push(m.picture) - 1; for (const p of m.parts) { p.mat = m.mats?.get(p.mat) || p.mat; p.mat.from ??= at; } models.set(f, m); } return models.get(f); };
  let ground = null, soft = [], marks = [], cover = null, green = null, B, size = P.size;
  if (G.kind === 'file' && LAND.test(G.file || '')) {   // squares from the board of the Maker. all of it grows and shrinks together, so the hills keep their shape
    let g; try { g = readLand(await e.get(G.file)); } catch (q) { throw new Error(q.message === 'gone' ? 'the squares are not there' : q.message); } size = clamp(size || g.metres, SMALL, LARGE); const k = size / g.metres, w = size * g.wide / 2, d = size * g.deep / 2, sea = P.water !== null ? P.water : g.sea, u = x => (x + w) / (2 * w), v = z => (z + d) / (2 * d), out = (x, z) => Math.abs(x) > w || Math.abs(z) > d;
    cover = (x, z) => out(x, z) ? NaN : Math.max(-14, (g.heights(u(x), v(z)) - sea) * k); green = (x, z) => out(x, z) ? NaN : g.grass(u(x), v(z)); B = { x0: -w, x1: w, z0: -d, z1: d, y0: 0, y1: 0 };
  } else if (G.kind === 'file' && G.file && !TEXT.test(G.file)) {
    const m = await model(G.file), S = sort(m.parts); if (!S.solid.length) throw new Error('there is nothing in it to stand on'); const b = boxOf(S.solid), wide = Math.max(b.x1 - b.x0, b.z1 - b.z0); if (!(wide > 0)) throw new Error('it has no size'); let k = size ? size / wide : METRES(wide, SMALL, LARGE); if (!k) { k = 250 / wide; notes.push(`it is ${wide < 10 ? wide.toFixed(1) : Math.round(wide)} metres wide in the file, a map has ${SMALL} to ${LARGE}. The game makes it 250. Write "size" to change that`); } size = wide * k;
    const M = new THREE.Matrix4().makeRotationY(P.turn * Math.PI / 180).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-(b.x0 + b.x1) / 2, 0, -(b.z0 + b.z1) / 2)); ground = S.solid.map(p => move(p, M)); soft = S.soft.map(p => move(p, M)); const v = new THREE.Vector3(); marks = m.marks.map(q => { v.set(q.x, q.y, q.z).applyMatrix4(M); return { ...q, x: v.x, y: v.y, z: v.z, yaw: q.yaw + P.turn * Math.PI / 180 }; });
    say?.('Building the map'); const T = meshOf(ground); if (!T) throw new Error('there is nothing in it to stand on'); B = T.box; const sea = P.water !== null ? P.water * k : S.sea ? S.sea.y * k : null; let dy; if (sea !== null) dy = -sea; else { const F = new Floors(T, null, B, marks.find(q => q.kind === 'spawn')), L = [...F.lev].filter(y => y === y).sort((a, b) => a - b); if (!L.length) throw new Error('there is nothing in it to stand on'); dy = 1.4 - L[Math.floor(L.length * .02)]; }
    for (const p of [...ground, ...soft]) for (let i = 1; i < p.pos.length; i += 3) p.pos[i] += dy; for (const q of marks) q.y += dy; T.lift(dy); ground.mesh = T;
  } else {
    let H; if (G.kind === 'file' && G.file) { let g; try { g = readGround(dec.decode(await e.get(G.file))); } catch (q) { throw new Error(`${G.file.split('/').pop()}: ${q.message === 'gone' ? 'the file is not there' : q.message}`); } size = clamp(size || g.size || 200, SMALL, LARGE); const w = size * g.wide / 2, d = size * g.deep / 2, up = P.water !== null ? -P.water : 1.6; H = (x, z) => Math.abs(x) <= w && Math.abs(z) <= d ? g.heights((x + w) / (2 * w), (z + d) / (2 * d)) + up : NaN; B = { x0: -w, x1: w, z0: -d, z1: d, y0: 0, y1: 0 }; }
    else { size = size || 200; const R = size / 2, hill = G.kind === 'hills'; H = (x, z) => { const a = Math.atan2(z, x), r = Math.hypot(x, z); if (r > R * (.95 + .05 * Math.sin(a * 3 + seed % 7))) return NaN; if (!hill) return STOREY; const n = fbm(x * .013 + G.seed * 7.3, z * .013 - G.seed * 3.1, 4, G.seed + 1), t = Math.max(0, n - .38) / .4 * G.high / STOREY, k = Math.floor(t); return STOREY + (k + smooth(.6, 1, t - k)) * STOREY * smooth(R, R * .8, r) - 1.4 * smooth(R * .9, R, r); }; B = { x0: -R, x1: R, z0: -R, z1: R, y0: 0, y1: 0 }; }
    cover = H;
  }
  let field = null; if (cover) { field = landOf(cover, B, look, true, seed % 97, green); const c = cover; cover = (x, z) => c(x, z) === c(x, z) ? field.height(x, z) : NaN; }
  // buildings: on the ground, wherever they are meant to stand
  const R = rng(seed), first = P.things.length ? new Floors(ground?.mesh || null, cover, B, marks.find(q => q.kind === 'spawn')) : null, houses = [], taken = []; const at = (x, z) => { const y = first.low(x, z); return y === y ? y : ground ? 0 : 1; };
  for (const t of P.things) {
    const m = await model(t.file), H = houseOf(m, t.scale); if (!H) continue; const spots = t.at.map(p => [...p]); for (const p of spots) taken.push([p[0], p[1], H.r * p[4]]); if (t.count) spots.push(...scatter(t.count, H.r, B, (x, z) => first.low(x, z), taken, R));
    for (const p of spots) { const { M, yaw } = standing(H, p, at), v = new THREE.Vector3(); houses.push(...H.solid.map(q => move(q, M))); soft.push(...H.soft.map(q => move(q, M))); for (const q of H.marks) { v.set(q.x, q.y, q.z).applyMatrix4(M); marks.push({ ...q, x: v.x, y: v.y, z: v.z, yaw: q.yaw + yaw, house: true }); } }
  }
  let tris = 0; for (const p of [...(ground || []), ...houses, ...soft]) tris += p.idx.length / 3; if (tris > 900000) throw new Error(`all buildings together have ${Math.round(tris / 1000)} thousand triangles, 900 is the most. Use fewer of them or simpler ones`); if (tris > 350000) notes.push(`it has ${Math.round(tris / 1000)} thousand triangles. Up to 300 run well on a small computer`);
  say?.('Building the map'); const solid = [...(ground || []), ...houses], mesh = houses.length ? meshOf(solid) : ground?.mesh || null; if (ground) B = { ...mesh.box };
  for (const q of P.marks) marks.push({ kind: q[0], x: q[1], z: q[2], yaw: q[3] * Math.PI / 180, name: q[4], y: q[5] }); const start = marks.find(q => q.kind === 'spawn' && Number.isFinite(q.y)), floors = new Floors(mesh, cover, B, start); if (!floors.y.length) throw new Error('there is nothing in it to stand on');
  if (!field) { const known = new Map(), g = (x, z) => { const k = x * 4096 + z; let y = known.get(k); if (y === undefined) { y = floors.low(x, z); if (y === y) { if (floating(floors, x, z, y, B.y0)) y = NaN; } else { const L = floors.stack(x, z); if (L.length && L[0][1]) y = L[0][0]; } known.set(k, y); } return y; }; field = landOf(g, B, look, false, seed % 97); }
  for (const q of marks) if (!Number.isFinite(q.y)) { const y = floors.low(q.x, q.z); q.y = y === y ? y : Math.max(0, field.height(q.x, q.z)); }
  const heights = new Float32Array((2 * HALF + 1) ** 2).fill(NaN), look3 = (x, z) => { const y = floors.low(x, z); return y === y ? y : field.height(x, z); };
  /** the ground at a point. paths ask for the same whole metres again and again, so those are kept */
  const heightAt = (x, z) => { if (x !== Math.round(x) || z !== Math.round(z) || Math.abs(x) > HALF || Math.abs(z) > HALF) return look3(x, z); const k = (z + HALF) * (2 * HALF + 1) + x + HALF; let y = heights[k]; if (y !== y) y = heights[k] = look3(x, z); return y; };
  let area = 0, high = 0, far = 0; for (let i = 0; i < floors.lev.length; i++) if (floors.lev[i] > .3) { area += floors.g ** 2; high = Math.max(high, floors.lev[i]); far = Math.max(far, Math.hypot(floors.x0 + i % floors.nx * floors.g, floors.z0 + Math.floor(i / floors.nx) * floors.g)); } if (area < 300) throw new Error('almost all of it lies under water. "water" says at which height of the file the sea is');
  const own = { id: e.id, plan: P, name: P.name, look, mesh, field, floors, heightAt, marks, solid, soft, pics, notes, tris, size, B, R: Math.max(30, far), area: area / 1e4, high: mesh ? Math.max(high, mesh.box.y1) : high, seed, real: !!cover, nature: P.nature ?? (cover ? 1 : 0), bare: !!e.bare, at: (x, z) => { const y = floors.low(x, z); return y === y ? y : ground ? 0 : 1; } }; if (!e.bare) plot(own); own.print = print(own); return own;
}
/** two players only see the same if both have the same files: this number says so */
const print = O => { let h = O.tris; for (const v of [O.size, O.R, ...(O.spots || []).flatMap(s => [s.x, s.y, s.z])]) h = Math.imul(h ^ Math.round(v * 8), 16777619) >>> 0; return h; };
/** a bridge or an island in the air has no land under it */
function floating(F, x, z, y, bottom) { const L = F.stack(x, z); let k = L.findIndex(l => Math.abs(l[0] - y) < .02); while (k > 0 && L[k][0] - L[k - 1][0] < .02) k--; return k === 1 && !L[0][1] && L[0][0] > bottom + 1; }

// ---------------------------------------------------------------- where everything goes
/** is there level, empty room for something with this radius? */
function fits(O, x, z, y, r) { const F = O.floors; for (let i = 0; i < 8; i++) { const a = i * .785, h = F.near(x + Math.cos(a) * r, z + Math.sin(a) * r, y); if (!(Math.abs(h - y) < .14 + r * .3)) return false; } if (!O.mesh) return true; const p = { x, y, z, r: r * .85, h: 1.8 }; O.mesh.resolve(p, y + .3, y + 1.8); return Math.hypot(p.x - x, p.z - z) < .01; }
/** the way with the most room in front, so that nobody opens a chest from inside a wall */
function facing(O, x, y, z) { if (!O.mesh) return (x * 13 + z * 7) % 6.28; let best = 0, d = -1; for (let i = 0; i < 8; i++) { const a = i * .785, t = Math.min(30, O.mesh.ray(x, y + .6, z, Math.sin(a), 0, Math.cos(a), 30)); if (t > d + .2) { d = t; best = a; } } return best; }
const SIDE = [['North West', 'North', 'North East'], ['West', 'Middle', 'East'], ['South West', 'South', 'South East']];
function plot(O) {
  const F = O.floors, R = rng(O.seed + 1), marks = k => O.marks.filter(m => m.kind === k), spots = O.spots = [], used = []; const free = (x, y, z, d) => !used.some(u => Math.abs(u[0] - x) < d && Math.abs(u[2] - z) < d && Math.abs(u[1] - y) < 2.5); let inside = [], outside = []; for (let i = 0; i < F.y.length; i++) if (F.ok[i] && F.y[i] > .35) (F.top[i] < Infinity ? inside : outside).push(i);
  if (!inside.length && !outside.length) for (let i = 0; i < F.y.length; i++) if (F.y[i] > .35) outside.push(i);
  /** a random place to stand. home: how likely one under a roof is */
  const pick = (home, r, d, tries = 60) => { for (let k = 0; k < tries; k++) { const L = inside.length && (R() < home || !outside.length) ? inside : outside; if (!L.length) return null; const i = L[Math.floor(R() * L.length)], [a, b] = F.xz(i), x = a + R.range(-.8, .8), z = b + R.range(-.8, .8), y = F.near(x, z, F.y[i]); if (!(Math.abs(y - F.y[i]) < 1) || !free(x, y, z, d) || !fits(O, x, z, y, r)) continue; return [x, y, z]; } return null; };
  const add = (kind, p, more) => { used.push(p); spots.push({ x: p[0], y: p[1] + .01, z: p[2], kind, yaw: facing(O, ...p), ...more }); };
  // vans and launch pads first, they need the most room
  O.vans = marks('van').map(m => [m.x, m.y, m.z, m.yaw]); O.pads = marks('pad').map(m => [m.x, m.y, m.z]); const reach = Math.max(18, O.size * .16); if (!O.vans.length && O.size >= 130) for (let k = 0; k < clamp(Math.round(O.area / 2.2), 2, 24); k++) { const p = pick(0, 2.6, reach); if (p) { O.vans.push([...p, facing(O, ...p)]); used.push(p); } } if (!O.pads.length) for (let k = 0; k < clamp(Math.round(O.size / 45), 1, 14); k++) { const p = pick(0, 1.9, reach * .7); if (p) { O.pads.push(p); used.push(p); } } used.push(...O.vans, ...O.pads);
  // the ones that belong to buildings are always there. if nobody set any on the map itself, the game fills up the rest
  const n = clamp(Math.round(16 * O.area ** .65), 6, 240); for (const [mark, kind, want, home, r, d] of [['chest', 'chest', n, .6, .7, 5], ['ammo', 'ammo', n * .6, .6, .5, 3], ['loot', 'floor', n * 1.7, .45, .4, 2.5]]) {
    const L = marks(mark); for (const m of L) add(kind, [m.x, m.y, m.z], { yaw: m.yaw || facing(O, m.x, m.y, m.z), ...(mark === 'chest' && /rare|gold|legend/i.test(m.name) ? { rare: true } : {}) }); if (L.some(m => !m.house)) continue; for (let k = L.length; k < want; k++) { const p = pick(home, r, d); if (p) add(kind, p, mark === 'chest' && R() < .06 ? { rare: true } : {}); }
  }
  // names on the map
  const named = marks('place').filter(m => m.name); if (named.length) O.places = named.map(m => ({ name: m.name.slice(0, 24), x: m.x, z: m.z, r: clamp(O.size * .12, 14, 60) })); else { const S = O.size < 110 ? 1 : 3, L = []; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { let x = 0, z = 0, c = 0; const w = (O.B.x1 - O.B.x0) / S, d = (O.B.z1 - O.B.z0) / S; for (const q of [...inside, ...outside]) { const [a, b] = F.xz(q); if (a >= O.B.x0 + i * w && a < O.B.x0 + (i + 1) * w + .01 && b >= O.B.z0 + j * d && b < O.B.z0 + (j + 1) * d + .01) { x += a; z += b; c++; } } if (c * F.g ** 2 > w * d * .2) L.push({ name: S === 1 ? O.name : SIDE[j][i], x: x / c, z: z / c, r: Math.min(w, d) * .42 }); } O.places = L.length ? L : [{ name: O.name, x: 0, z: 0, r: O.size * .3 }]; }
  // starting places: two sides that look at each other, and one for everybody
  const land = outside.length ? outside : inside, starts = marks('spawn'), side = c => starts.filter(m => c.test(m.name)), around = (x, y, z) => { const L = []; for (const i of [...outside, ...inside]) { const [a, b] = F.xz(i), d = Math.hypot(a - x, b - z); if (d < 14 && Math.abs(F.y[i] - y) < 2.5) L.push([d, a, F.y[i], b]); } L.sort((p, q) => p[0] - q[0]); const out = []; for (const [, a, h, b] of L) { if (out.length > 3) break; if (out.some(o => Math.hypot(o[0] - a, o[2] - b) < 1.9)) continue; const q = F.near(a, b, h); if (fits(O, a, b, q, .6)) out.push([a, q + .02, b]); } return out.length ? out : [[x, y + .02, z]]; };
  const all = land.filter(i => { const [x, z] = F.xz(i); return fits(O, x, z, F.y[i], 1); }), from = all.length ? all : land, mid = [(O.B.x0 + O.B.x1) / 2, (O.B.z0 + O.B.z1) / 2]; const point = i => { const [x, z] = F.xz(i); return [x, F.y[i], z]; }, close = from.reduce((b, i) => { const [x, z] = F.xz(i), d = Math.hypot(x - mid[0], z - mid[1]); return d < b[0] ? [d, i] : b; }, [Infinity, from[0]])[1];
  let A, Z; const red = side(/red|2|b\b/i), blue = side(/blue|1|a\b/i); if (red.length && blue.length) [A, Z] = [blue, red].map(L => L.map(m => [m.x, m.y, m.z])); else if (starts.length > 1) { const L = starts.map(m => [m.x, m.y, m.z]), a = L[0], b = L.reduce((q, p) => Math.hypot(p[0] - a[0], p[2] - a[2]) > Math.hypot(q[0] - a[0], q[2] - a[2]) ? p : q); A = [a]; Z = [b]; }
  else { const want = clamp(O.size * .35, 22, 60); let best = Infinity; for (let k = 0; k < 500; k++) { const p = point(R.pick(from)), q = point(R.pick(from)), d = Math.hypot(p[0] - q[0], p[2] - q[2]), s = Math.abs(d - want) * 2 + Math.hypot((p[0] + q[0]) / 2 - mid[0], (p[2] + q[2]) / 2 - mid[1]) * .5 + Math.abs(p[1] - q[1]) * 3; if (s < best) { best = s; A = [p]; Z = [q]; } } }
  const c = L => [L.reduce((s, p) => s + p[0], 0) / L.length, L.reduce((s, p) => s + p[2], 0) / L.length], ca = c(A), cz = c(Z), yaw = Math.atan2(cz[0] - ca[0], cz[1] - ca[1]); O.homes = [[A, yaw], [Z, yaw + Math.PI]].map(([L, w]) => (L.length > 3 ? L.map(p => [p[0], p[1] + .02, p[2]]) : around(...L[0])).map(p => [...p, w])); O.starts = O.homes.map(L => L[0]); const h = starts[0] ? [starts[0].x, starts[0].y, starts[0].z] : point(close); O.home = [...h, starts[0]?.yaw ?? facing(O, ...h)]; O.seats = around(...h);
}
/** trees and rocks of the game on its own ground */
const TREES = { regular: ['oak', 'elm', 'pine', 'fir', 'maple'], winter: ['pine', 'fir'], tropic: ['palm', 'oak'], desert: ['saguaro', 'palm'], haunted: ['dead', 'maple'], neon: ['pine', 'fir'], magma: ['dead'], cosmic: ['pine', 'fir'], blossom: ['oak', 'maple', 'elm'] };
/** puts vans, launch pads, trees and everything else of the game onto the map. W: the World that is just being made */
export function furnish(W, O) {
  W.roam = O.size / 2; if (O.bare) { W.places = []; return; }
  const P = W.props, R = rng(O.seed + 2); W.spots.push(...O.spots.map(s => ({ ...s }))); W.places = O.places; W.starts = O.starts; W.homes = O.homes; W.home = O.home; W.homeSeats = O.seats;
  for (const [x, y, z, yaw] of O.vans) { const p = P.add('rebootvan', x, y - .02, z, yaw, {}); p.van = { isVan: true, id: W.vans.length, x, y, z, yaw, cool: 0, user: null }; W.vans.push(p.van); } for (const [x, y, z] of O.pads) addPad(W, x, y, z);
  if (!O.nature || !O.real) return; const T = TREES[O.plan.look] || TREES.regular, busy = [...O.spots, ...O.vans.map(v => ({ x: v[0], z: v[2], r: 5 })), ...O.pads.map(v => ({ x: v[0], z: v[2], r: 3 })), ...O.homes.flat().map(v => ({ x: v[0], z: v[2], r: 2.5 })), { x: O.home[0], z: O.home[2], r: 3 }], F = O.floors, set = new Map(); for (const s of busy) { const k = Math.floor(s.x / 8) * 4096 + Math.floor(s.z / 8); set.set(k, [...(set.get(k) || []), s]); }
  const near = (x, z) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const s of set.get((Math.floor(x / 8) + a) * 4096 + Math.floor(z / 8) + b) || []) if (Math.hypot(s.x - x, s.z - z) < (s.r || 1.6)) return true; return false; }, house = (x, z, r) => { if (!O.mesh) return false; let hit = false; O.mesh.each(x, z, r, (t, q) => { if (!hit && O.mesh.to(t, x, z)[0] < r * r) hit = true; }); return hit; };
  const n = Math.round(O.area * 10000 / 160 * O.nature); for (let k = 0; k < n * 2; k++) { const x = R.range(O.B.x0, O.B.x1), z = R.range(O.B.z0, O.B.z1), tree = k % 3 === 0, y = O.field.height(x, z), u = R(), w = R(), s = R(), wood = fbm(x * .02 + 5, z * .02, 3, O.seed % 50); if (F.H(x, z) !== F.H(x, z) || y < 2.4 || O.field.slope(x, z) > .7 || near(x, z)) continue; if (tree) { if (wood < .46 || house(x, z, 3)) continue; P.add(T[Math.floor(u * T.length)], x, y - .15, z, w * 6.28, { scale: .8 + s * .5 }); } else if (!house(x, z, 1.2)) { const L = u < .12 ? ['rock1', .5 + s * .8, .25] : u < .4 ? ['bush', .6 + s * .5, .05] : u < .7 ? ['flowers', .5 + s * .3, .04] : ['fern', .6 + s * .4, .04]; P.add(L[0], x, y - L[2], z, w * 6.28, { scale: L[1] }); } }
}
/** storm circles and the way of the bus fit the size of the map */
export function ringsFor(O) { const k = O.R / 140, t = clamp(k, .75, 1.7), far = O.R + 130; return { far, first: O.R * .4, reach: O.R * .8, low: .4, high: 1e3, phases: [[50, 35, .89, 1], [34, 28, .57, 2], [28, 25, .33, 5], [22, 22, .16, 8], [14, 24, 0, 10]].map(([wait, shrink, r, dmg]) => ({ wait: Math.round(wait * t), shrink: Math.round(shrink * t), r: Math.round(O.R * r), dmg })) }; }
export const wayFor = O => [O.R + 70, O.R * .3, Math.max(92, O.high + 45), O.R > 260 ? 40 : 34];
