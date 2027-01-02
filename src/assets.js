// Loads every model, texture and animation pack once and hands out shared geometry.
import * as THREE from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { buildNature } from './models/nature.js';
import { buildPieces } from './models/build.js';
import { buildExtra } from './models/extra.js';
import { buildPlaces } from './models/places.js';
import { buildGear2 } from './models/gear2.js';
import { buildGear3 } from './models/gear3.js';
import { buildGuns } from './models/guns.js';
import { buildSeasonal } from './models/seasonal.js';
import { buildFarm } from './models/farm.js';
import { buildWaters } from './models/waters.js';

export const geo = {};      // mesh name -> BufferGeometry (gear, world, furniture, nature)
export const points = {};   // item name -> { muzzle: Vector3, ... }
export const pivots = {};   // mesh name -> node position for moving parts
export const tex = {}, anims = {};
// models used inside houses or built by players: snow, ash and sand never settle on them
const INDOOR = /^(floor_|stairs|sofa|armchair|bed|coffeetable|table|chair|cabinet|bookshelf|floorlamp|rug|desk|tv|picture|counter|sink|fridge|oven|dinertable|barstool|menuboard|icecream|bathtub|toilet|washer|nightstand|wardrobe|monstera|fireplace|standclock|teddy|shelf|gondola|pallet|bunker_lamp|ladder_hatch|arena|truss|gate|scoreboard|target|ed_|full_|skirt_|leg_|post_)/;
const LAMPLIT = /^(floor_|stairs|sofa|armchair|bed|coffeetable|table|chair|cabinet|bookshelf|rug|desk|tv|picture|counter|sink|fridge|oven|dinertable|barstool|menuboard|icecream|bathtub|toilet|washer|nightstand|wardrobe|monstera|standclock|teddy|shelf|gondola)/;
export function finishModels() {
  buildNature(geo); buildPieces(geo); buildExtra(geo); buildPlaces(geo); buildSeasonal(geo); buildFarm(geo); buildWaters(geo); buildGear2(geo, pivots, THREE.Vector3); buildGear3(geo, pivots, THREE.Vector3); buildGuns(geo, points, pivots, THREE.Vector3); pivots.i_card_Body = new THREE.Vector3(); pivots.m_trap_Body = new THREE.Vector3(); points.c_gift = { hinge: new THREE.Vector3(0, .58, -.36) }; for (const n in geo) if (!geo[n].boundingBox) { geo[n].computeBoundingBox(); geo[n].computeBoundingSphere(); }
  // the fourth colour channel also says: kept free of snow (+.25), and lit by lamps at night (+.375), which includes the inner side of house walls
  for (const n in geo) { const wall = /^wall_/.test(n), lit = wall || LAMPLIT.test(n); if (!wall && !INDOOR.test(n)) continue; const g = geo[n].attributes, c = g.color, top = /^floor_/.test(n); for (let i = 0; i < c.count; i++) { if (wall && (g.position.getZ(i) > -.03 || g.normal.getZ(i) > -.5)) continue; const k = (lit && !(top && g.normal.getY(i) > -.5) ? .375 : .25) / 16, a = c.getW(i), f = (a * 16 + .06) % 1; if ((f % .5) < .2) c.setW(i, a + k); } c.needsUpdate = true; }
}
const base = new URL('../assets/', import.meta.url).href;
export const assetURL = p => base + p;

function image(url) {
  return new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('Could not load image ' + url)); i.src = url; });
}
async function map(name, srgb, repeat) {
  const t = new THREE.Texture(await image(base + 'textures/' + name)); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
async function animPack(sex) {
  const r = await fetch(`${base}models/anim_${sex}.bin`); if (!r.ok) throw new Error('Animation pack ' + sex + ': HTTP ' + r.status);
  const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const q = new Int16Array(b, 4 + n, h.size); let o = 4 + n + h.size * 2; o += (4 - o % 4) % 4; const p = new Float32Array(b, o), clips = {}, all = h.bones.map((_, k) => k);
  // turns are unpacked when a clip is used for the first time. a clip leaves out the bones that stay as they are in idle: they get one turn for the whole clip
  const unpack = c => { const L = c.b || all, rot = {}; L.forEach((k, j) => { const v = rot[h.bones[k]] = new Float32Array(c.frames * 4); for (let f = 0; f < c.frames; f++) for (let i = 0; i < 4; i++) v[f * 4 + i] = q[c.at + (f * L.length + j) * 4 + i] / 32767; }); if (c.b) for (const name of h.bones) rot[name] ??= clips.idle.rot[name].slice(0, 4); return rot; };
  for (const c of h.clips) {
    let rot = null; clips[c.name] = { ...c, times: Float32Array.from({ length: c.frames }, (_, i) => i / (c.frames - 1) * c.dur), get rot() { return rot ??= unpack(c); }, pelvis: p.slice(c.off * 3, (c.off + c.frames) * 3) };
  }
  clips.sprint.speed = 9.55;                                            // measured from the planted foot: keeps sprinting feet from skating
  return { bones: h.bones, clips };
}
/** generated and loaded models share one layout: plain floats */
function plain(g) { for (const n of ['position', 'normal', 'uv', 'color']) { const a = g.attributes[n]; if (!a || (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute)) continue; const o = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = a.getComponent(i, k); g.setAttribute(n, new THREE.BufferAttribute(o, a.itemSize)); } return g; }
export function harvest(root) {
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (o.isMesh) { plain(o.geometry); o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); geo[o.name] = o.geometry; pivots[o.name] = o.position.clone(); }
    const k = o.name.indexOf('@'); if (k > 0) (points[o.name.slice(0, k)] ??= {})[o.name.slice(k + 1)] = o.position.clone();
  });
}
export async function loadAssets(progress) {
  const gl = new GLTFLoader(), jobs = [];
  const add = (label, f) => jobs.push([label, f]);
  for (const f of ['gear', 'world', 'furniture']) add(f, async () => harvest((await gl.loadAsync(`${base}models/${f}.glb`)).scene));
  for (const s of ['m', 'f']) add('animations', async () => { anims[s] = await animPack(s); });
  add('effects', async () => { tex.particles = await map('particles.png', true); });
  let done = 0; progress?.(0, jobs.length);
  await Promise.all(jobs.map(async ([label, f]) => {
    for (let k = 0; ; k++) try { await f(); break; } catch (e) { if (k >= 2) throw new Error(`Loading ${label} failed: ${e.message}`); await new Promise(r => setTimeout(r, 400 * (k + 1))); }
    progress?.(++done, jobs.length, label);
  })); finishModels();
}
export const need = name => { const g = geo[name]; if (!g) throw new Error('Missing model ' + name); return g; };
