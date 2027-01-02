// Item icons are photographs of the real 3D models, taken once and cached.
import { paint } from './paintjob.js';
import * as THREE from '../vendor/three/three.module.js';
import { AMMO, BACKBLING, CONSUMABLES, EMOTES, GLIDERS, MATERIALS, PICKAXES, RARITY, TRAPS, WEAPONS, skinFor } from './config.js';
import { Character, makeItem } from './animation.js';
import { LOOKS } from './models/people.js';
import { GEAR, spareGear } from './gear.js';
import { spareSkins } from './custom.js';
import { loadingStyle } from './loading.js';
import { cover } from './songs.js';
import { wrapFile } from './wraps.js';

/** shapes that somebody else makes: kind of picture -> id -> 3D object */
export const models = {};
const S = 224, BIG = 448, cache = new Map(), queue = []; let R = null, rt, scene, cam, buf, cv, cx, mine;
export function initThumbs(renderer) {
  if (R === renderer) return; R = renderer; rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, colorSpace: THREE.SRGBColorSpace }); scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(24, 1, .05, 40); scene.add(new THREE.HemisphereLight('#ffffff', '#9aa6d8', 2.1)); const k = new THREE.DirectionalLight('#fff4dc', 3.2); k.position.set(2, 3, 3); const r = new THREE.DirectionalLight('#9fd0ff', 2.2); r.position.set(-3, 2, -3); scene.add(k, r); buf = new Uint8Array(S * S * 4); cv = document.createElement('canvas'); cv.width = cv.height = S; cx = cv.getContext('2d'); mine = { rt, buf, cv, cx };
}
/** 'outfit': the head, 'body': everything, 'big': from the knees up and twice as fine, for posters and big cards */
const isBody = kind => kind === 'outfit' || kind === 'body' || kind === 'big';
/** returns a data URL, or null while the picture is still waiting to be taken */
export function thumb(kind, id, rarity = 0) { if (isBody(kind)) id = skinFor(id); const mine = paint.icons[`${kind}:${id}`]; if (mine) return mine; const k = `${kind}:${id}:${rarity}`; const v = cache.get(k); if (v) return v; if (!cache.has(k)) { cache.set(k, null); queue.push([k, kind, id, rarity]); recall(k, kind, id); } return null; }
/** a picture only if it is there already: nothing is taken for it in the middle of a match */
export const ready = (kind, id, rarity = 0) => cache.get(`${kind}:${id}:${rarity}`) || null;
/** a picture that was taken on an earlier visit */
const asking = new Set(); async function recall(k, kind, id) { const L = isBody(kind) && LOOKS[id]; if (!L?.seen) return; asking.add(k); const u = await L.seen(kind).catch(() => null); asking.delete(k); const i = queue.findIndex(q => q[0] === k); if (u && i >= 0) { queue.splice(i, 1); hang(k, u); } }
function hang(k, u) { cache.set(k, u); for (const e of document.querySelectorAll(`img[data-th="${k}"]`)) { e.src = u; e.style.visibility = ''; } }
/** forgets a picture, because the thing looks different now */
export function renew(kind, id) { for (const k of cache.keys()) if (k.startsWith(`${kind}:${id}:`)) { cache.delete(k); const i = queue.findIndex(q => q[0] === k); if (i >= 0) queue.splice(i, 1); } }
/** <img> that fills itself in when ready */
export function img(kind, id, rarity = 0) { if (isBody(kind)) id = skinFor(id); const u = thumb(kind, id, rarity); return `<img alt="" data-th="${kind}:${id}:${rarity}" ${u ? `src="${u}"` : 'style="visibility:hidden"'}>`; }
/** the picture of anything that can be in the locker */
export const pic = (slot, id, rar) => slot === 'outfit' ? img('body', id) : slot === 'emote' ? `<span class="em">${img('emote', id)}</span>` : slot === 'music' ? cover(id) : slot === 'loading' ? `<span class="lsp" style="${loadingStyle(id)}"></span>` : img(slot, id, rar);
/** the same for a big place */
export const picBig = (slot, id, rar) => slot === 'outfit' ? img('big', id) : pic(slot, id, rar);
/** a skin from a 3D file has to be loaded before its picture can be taken */
const waits = id => !!EMOTES[id]?.custom && EMOTES[id].clip !== id;   /* the moves of an own emote are still on their way */
const from = (kind, id) => kind === 'wrap' ? wrapFile(id) : isBody(kind) ? LOOKS[id] : GEAR[(kind === 'pickaxe' ? PICKAXES : kind === 'glider' ? GLIDERS : {})[id]?.model], slow = ([, kind, id]) => kind === 'emote' ? waits(id) : /^(new|loading)$/.test(from(kind, id)?.state || '');
/** can somebody see its place, or do they only have to scroll a little? the small round places of the lobby do not count: no skin file is loaded for those alone */
const near = k => { for (const e of document.querySelectorAll(`img[data-th="${k}"]`)) if (!e.closest('.punch')) for (const r of e.getClientRects()) if (r.bottom > -150 && r.top < innerHeight + 150) return true; return false; };
/** takes the next n pictures. what is on the screen right now goes first. @returns how many could be taken right now */
export function tickThumbs(n = 1) { let open = queue.filter(q => !slow(q)); while (n-- > 0 && queue.length) { const want = new Set(Array.from(document.querySelectorAll('img[data-th]:not([src])'), e => e.dataset.th)); for (const q of queue) if (want.has(q[0]) && slow(q) && !asking.has(q[0]) && near(q[0])) { if (q[1] === 'emote') continue; from(q[1], q[2]).load(); break; } if (!open.length) return 0; const at = queue.indexOf(open.find(q => want.has(q[0])) || open[0]); const [k, kind, id, r] = queue.splice(at, 1)[0]; const u = shoot(kind, id, r); hang(k, u); if (isBody(kind) && LOOKS[id]?.suit) LOOKS[id].show?.(kind, u); open = queue.filter(q => !slow(q)); } return open.length; }
/** a white figure in the pose that shows most of the emote: arms and legs far away from where they hang. lines where one part of the body is in front of another */
const HANDS = ['hand_l', 'hand_r', 'foot_l', 'foot_r', 'Head', 'pelvis'], REST = [[.32, .85], [-.32, .85], [.1, .1], [-.1, .1], [0, 1.6], [0, .95]], P3 = new THREE.Vector3(); let flat = null;
function figure(id) {
  const e = EMOTES[id]; if (!e) return blank(); const c = new Character({ outfit: 'plain_m', back: 'none' }), pv = new THREE.Group(); pv.add(c.group); pv.rotation.y = -.25; const dur = c.meta(e.clip)?.dur || 2, n = 16; let best = -1, at = 0, box = null;
  const look = u => { c.play(e.clip, { fade: 0, from: u, speed: 1e-4, loop: true }); c.s.emote = e.clip; for (let i = 0; i < 4; i++) c.update(.09); pv.updateMatrixWorld(true); const L = HANDS.map(b => { const p = P3.setFromMatrixPosition(c.bones[b].matrixWorld); return [p.x, p.y]; }); return L; };
  for (let i = 1; i < n; i++) { const L = look(i / n), s = L.reduce((q, p, k) => q + Math.min(1.1, Math.hypot(p[0] - L[5][0] - REST[k][0], p[1] - REST[k][1])) * (k < 2 ? 1 : k < 4 ? 1.1 : .5), 0); if (s > best) { best = s; at = i / n; } }
  const L = look(at); void dur; box = [Math.min(...L.map(p => p[0])) - .2, Math.max(...L.map(p => p[0])) + .2, Math.min(...L.map(p => p[1])) - .14, Math.max(...L.map(p => p[1])) + .3]; const x = (box[0] + box[1]) / 2, y = (box[2] + box[3]) / 2, r = Math.min(1.4, Math.max(.9, (box[1] - box[0]) / 2, (box[3] - box[2]) / 2)), d = 7, near = cam.near, far = cam.far, fov = cam.fov; cam.fov = Math.atan(r / d) * 360 / Math.PI; cam.near = d - 1.3; cam.far = d + 1.3; cam.position.set(x, y, d); cam.lookAt(x, y, 0); cam.updateProjectionMatrix();
  scene.add(pv); scene.overrideMaterial = flat ??= new THREE.MeshDepthMaterial(); const u = snap(p => { const o = new Uint8ClampedArray(p.length), W = 3; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = (j * S + i) * 4, a = p[k + 3]; if (!a) continue; const z = p[k]; let cut = 0; for (const [q, v] of [[W, 0], [-W, 0], [0, W], [0, -W], [2, 2], [-2, 2], [2, -2], [-2, -2]]) { const X = i + q, Y = j + v; if (X < 0 || Y < 0 || X >= S || Y >= S) continue; const m = (Y * S + X) * 4; if (p[m + 3] > 250) cut = Math.max(cut, p[m] - z); } o[k] = o[k + 1] = o[k + 2] = 255; o[k + 3] = a > 250 ? a * (1 - Math.min(1, Math.max(0, cut - 11) / 9)) : a; } return o; });
  scene.overrideMaterial = null; scene.remove(pv); c.dispose(); cam.near = near; cam.far = far; cam.fov = fov; cam.updateProjectionMatrix(); return u;
}
/** what the camera sees now, as a picture. f may change the points of it before */
let fine = null;
function snap(f, big) {
  if (big) { if (!fine) { const c = document.createElement('canvas'); c.width = c.height = BIG; fine = { rt: new THREE.WebGLRenderTarget(BIG, BIG, { samples: 4, colorSpace: THREE.SRGBColorSpace }), buf: new Uint8Array(BIG * BIG * 4), cv: c, cx: c.getContext('2d') }; } }
  const { rt, buf, cv, cx } = big ? fine : mine, S = cv.width, t0 = R.getRenderTarget(), col = R.getClearColor(new THREE.Color()), al = R.getClearAlpha(); R.shadowMap.autoUpdate = false; R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, S, S, buf); R.setRenderTarget(t0); R.setClearColor(col, al); R.shadowMap.autoUpdate = true; const im = cx.createImageData(S, S), p = f ? f(buf) : buf; for (let y = 0; y < S; y++) im.data.set(p.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4); cx.putImageData(im, 0, 0); return big ? cv.toDataURL('image/webp', .9) : cv.toDataURL(); }
function shoot(kind, id, rarity) {
  if (kind === 'emote') return figure(id);
  let root, ch = null, item = null; const pv = new THREE.Group(); if (isBody(kind)) { ch = new Character({ outfit: id, back: 'none' }); for (let i = 0; i < 12; i++) ch.update(.05); root = ch.group; } else if (models[kind]) root = models[kind](id); else { const model = kind === 'wrap' ? id !== 'none' && WEAPONS.ar.model : kind === 'weapon' ? WEAPONS[id].model : kind === 'item' ? CONSUMABLES[id].model : kind === 'ammo' ? AMMO[id].model : kind === 'mat' ? MATERIALS[id].model : kind === 'trap' ? TRAPS[id].model : kind === 'pickaxe' ? PICKAXES[id].model : kind === 'back' ? BACKBLING[id].model : GLIDERS[id].model; if (!model) return blank(); item = makeItem(model, rarity, false, kind === 'wrap' ? id : null); root = item.root; }
  pv.add(root); scene.add(pv); if (ch) { /* a big picture begins a little above the head, however tall somebody is */ if (kind === 'big') ch.group.updateMatrixWorld(true); const [y, d] = kind === 'body' ? [.93, 5] : kind === 'big' ? [Math.max(1, (ch.bones.Head ? P3.setFromMatrixPosition(ch.bones.Head.matrixWorld).y : 1.55) - .33), 3.2] : [1.36, 2.25]; pv.rotation.y = -.32; cam.position.set(0, y + .06, d); cam.lookAt(0, y, 0); }
  else { if (kind === 'weapon' || kind === 'wrap') pv.rotation.set(0, Math.PI / 2, .5, 'ZYX'); else if (kind === 'pickaxe') pv.rotation.set(0, -Math.PI / 2, -.7, 'ZYX'); else if (kind === 'back') pv.rotation.set(.1, Math.PI + .5, 0); else if (kind === 'glider') pv.rotation.set(.62, .55, 0); else pv.rotation.set(.28, -.6, 0); pv.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(pv, true), c = b.getCenter(new THREE.Vector3()), e = b.getSize(new THREE.Vector3()), r = Math.max(e.x, e.y) * (kind === 'wrap' ? .34 : .55); cam.position.set(c.x, c.y, c.z + r / Math.tan(cam.fov * Math.PI / 360) + e.z / 2); cam.lookAt(c); }
  const u = snap(null, kind === 'big'); scene.remove(pv); if (ch) { ch.dispose(); /* a big wardrobe is looked at, not carried around */ spareSkins(new Set(), 6); } if (item?.gone) { item.gone(); spareGear(8); } return u;
}
function blank() { cx.clearRect(0, 0, S, S); cx.strokeStyle = '#ffffffa0'; cx.lineWidth = 12; cx.beginPath(); cx.arc(S / 2, S / 2, 52, 0, 7); cx.moveTo(76, 76); cx.lineTo(148, 148); cx.stroke(); return cv.toDataURL(); }
export const rarityVars = r => `--c:${RARITY[r].color};--d:${RARITY[r].dark}`;
