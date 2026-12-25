// Loads every model, texture and animation pack once and hands out shared geometry.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OUTFITS } from './config.js';

export const geo = {};      // mesh name -> BufferGeometry (gear, world, furniture, nature)
export const points = {};   // item name -> { muzzle: Vector3, ... }
export const pivots = {};   // mesh name -> node position for moving parts
export const tex = {}, anims = {}, outfits = {};
const base = new URL('../assets/', import.meta.url).href;
export const assetURL = p => base + p;

function image(url) {
  return new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('Could not load image ' + url)); i.src = url; });
}
async function strip(name, layers, srgb) {
  const im = await image(base + 'textures/' + name), n = im.width, c = document.createElement('canvas'); c.width = n; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, n, n * layers).data.buffer), n, n, layers);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
}
async function map(name, srgb, repeat) {
  const t = new THREE.Texture(await image(base + 'textures/' + name)); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
async function animPack(sex) {
  const r = await fetch(`${base}models/anim_${sex}.bin`); if (!r.ok) throw new Error('Animation pack ' + sex + ': HTTP ' + r.status);
  const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const B = h.bones.length, tot = h.clips.reduce((a, c) => a + c.frames, 0), q = new Int16Array(b, 4 + n, tot * B * 4); let o = 4 + n + tot * B * 8; o += (4 - (tot * B * 8) % 4) % 4;
  const p = new Float32Array(b, o, tot * 3), clips = {};
  for (const c of h.clips) {
    const times = Float32Array.from({ length: c.frames }, (_, i) => i / (c.frames - 1) * c.dur), rot = {};
    h.bones.forEach((name, k) => { const v = new Float32Array(c.frames * 4); for (let f = 0; f < c.frames; f++) for (let i = 0; i < 4; i++) v[f * 4 + i] = q[((c.off + f) * B + k) * 4 + i] / 32767; rot[name] = v; });
    clips[c.name] = { ...c, times, rot, pelvis: p.slice(c.off * 3, (c.off + c.frames) * 3) };
  }
  clips.sprint.speed = 9.55;                                            // measured from the planted foot: keeps sprinting feet from skating
  return { bones: h.bones, clips };
}
function harvest(root) {
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (o.isMesh) { o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); geo[o.name] = o.geometry; pivots[o.name] = o.position.clone(); }
    const k = o.name.indexOf('@'); if (k > 0) (points[o.name.slice(0, k)] ??= {})[o.name.slice(k + 1)] = o.position.clone();
  });
}
export async function loadAssets(progress) {
  const gl = new GLTFLoader(), jobs = [];
  const add = (label, f) => jobs.push([label, f]);
  for (const f of ['gear', 'world', 'furniture', 'nature']) add(f, async () => harvest((await gl.loadAsync(`${base}models/${f}.glb`)).scene));
  for (const id in OUTFITS) add(id, async () => { outfits[id] = (await gl.loadAsync(`${base}models/char_${id}.glb`)).scene; });
  for (const s of ['m', 'f']) add('animations', async () => { anims[s] = await animPack(s); });
  add('surfaces', async () => { tex.detA = await strip('detail_a.webp', 16); tex.detN = await strip('detail_n.webp', 16); tex.gndA = await strip('ground_a.webp', 6, true); tex.gndN = await strip('ground_n.webp', 6); });
  add('skins', async () => { for (const s of ['m', 'f']) { tex[`skin_${s}_n`] = await map(`skin_${s}_n.webp`); for (const k of ['dark', 'light']) tex[`skin_${s}_${k}`] = await map(`skin_${s}_${k}.webp`, true); } tex.eye = await map('eye.webp', true); });
  add('foliage', async () => { tex.foliage = await map('foliage.png', true); tex.particles = await map('particles.png', true); });
  let done = 0; progress?.(0, jobs.length);
  await Promise.all(jobs.map(async ([label, f]) => {
    for (let k = 0; ; k++) try { await f(); break; } catch (e) { if (k >= 2) throw new Error(`Loading ${label} failed: ${e.message}`); await new Promise(r => setTimeout(r, 400 * (k + 1))); }
    progress?.(++done, jobs.length, label);
  }));
}
export const need = name => { const g = geo[name]; if (!g) throw new Error('Missing model ' + name); return g; };
