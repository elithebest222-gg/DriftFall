// Item icons are photographs of the real 3D models, taken once and cached.
import * as THREE from '../vendor/three/three.module.js';
import { AMMO, BACKBLING, CONSUMABLES, GLIDERS, MATERIALS, PICKAXES, RARITY, WEAPONS, skinFor } from './config.js';
import { Character, makeItem } from './animation.js';
import { LOOKS } from './models/people.js';

const S = 224, cache = new Map(), queue = []; let R = null, rt, scene, cam, buf, cv, cx;
export function initThumbs(renderer) {
  R = renderer; rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, colorSpace: THREE.SRGBColorSpace }); scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(24, 1, .05, 40); scene.add(new THREE.HemisphereLight('#ffffff', '#9aa6d8', 2.1)); const k = new THREE.DirectionalLight('#fff4dc', 3.2); k.position.set(2, 3, 3); const r = new THREE.DirectionalLight('#9fd0ff', 2.2); r.position.set(-3, 2, -3); scene.add(k, r); buf = new Uint8Array(S * S * 4); cv = document.createElement('canvas'); cv.width = cv.height = S; cx = cv.getContext('2d');
}
const isBody = kind => kind === 'outfit' || kind === 'body';
/** returns a data URL, or null while the picture is still waiting to be taken */
export function thumb(kind, id, rarity = 0) { if (isBody(kind)) id = skinFor(id); const k = `${kind}:${id}:${rarity}`; const v = cache.get(k); if (v) return v; if (!cache.has(k)) { cache.set(k, null); queue.push([k, kind, id, rarity]); } return null; }
/** <img> that fills itself in when ready */
export function img(kind, id, rarity = 0) { if (isBody(kind)) id = skinFor(id); const u = thumb(kind, id, rarity); return `<img alt="" data-th="${kind}:${id}:${rarity}" ${u ? `src="${u}"` : 'style="visibility:hidden"'}>`; }
/** a skin from a 3D file has to be loaded before its picture can be taken */
const slow = ([, kind, id]) => isBody(kind) && /^(new|loading)$/.test(LOOKS[id]?.state || '');
/** takes the next n pictures. what is on the screen right now goes first. @returns how many could be taken right now */
export function tickThumbs(n = 1) { let open = queue.filter(q => !slow(q)); while (n-- > 0 && queue.length) { const want = new Set(Array.from(document.querySelectorAll('img[data-th]:not([src])'), e => e.dataset.th)); for (const q of queue) if (want.has(q[0]) && slow(q)) { LOOKS[q[2]].load(); break; } if (!open.length) return 0; const at = queue.indexOf(open.find(q => want.has(q[0])) || open[0]); const [k, kind, id, r] = queue.splice(at, 1)[0]; const u = shoot(kind, id, r); cache.set(k, u); for (const e of document.querySelectorAll(`img[data-th="${k}"]`)) { e.src = u; e.style.visibility = ''; } open = queue.filter(q => !slow(q)); } return open.length; }
function shoot(kind, id, rarity) {
  let root, ch = null; const pv = new THREE.Group(); if (isBody(kind)) { ch = new Character({ outfit: id, back: 'none' }); for (let i = 0; i < 12; i++) ch.update(.05); root = ch.group; } else { const model = kind === 'weapon' ? WEAPONS[id].model : kind === 'item' ? CONSUMABLES[id].model : kind === 'ammo' ? AMMO[id].model : kind === 'mat' ? MATERIALS[id].model : kind === 'pickaxe' ? PICKAXES[id].model : kind === 'back' ? BACKBLING[id].model : GLIDERS[id].model; if (!model) return blank(); root = makeItem(model, rarity, false).root; }
  pv.add(root); scene.add(pv); if (ch) { const y = kind === 'body' ? .93 : 1.36, d = kind === 'body' ? 5 : 2.25; pv.rotation.y = -.32; cam.position.set(0, y + .06, d); cam.lookAt(0, y, 0); }
  else { if (kind === 'weapon') pv.rotation.set(0, Math.PI / 2, .5, 'ZYX'); else if (kind === 'pickaxe') pv.rotation.set(0, -Math.PI / 2, -.7, 'ZYX'); else if (kind === 'back') pv.rotation.set(.1, Math.PI + .5, 0); else if (kind === 'glider') pv.rotation.set(.62, .55, 0); else pv.rotation.set(.28, -.6, 0); pv.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(pv, true), c = b.getCenter(new THREE.Vector3()), e = b.getSize(new THREE.Vector3()), r = Math.max(e.x, e.y) * .55; cam.position.set(c.x, c.y, c.z + r / Math.tan(cam.fov * Math.PI / 360) + e.z / 2); cam.lookAt(c); }
  const t0 = R.getRenderTarget(), col = R.getClearColor(new THREE.Color()), al = R.getClearAlpha(), sh = R.shadowMap.enabled; R.shadowMap.autoUpdate = false; R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, S, S, buf); R.setRenderTarget(t0); R.setClearColor(col, al); R.shadowMap.autoUpdate = true; void sh; const im = cx.createImageData(S, S); for (let y = 0; y < S; y++) im.data.set(buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4); cx.putImageData(im, 0, 0); scene.remove(pv); if (ch) ch.dispose(); return cv.toDataURL();
}
function blank() { cx.clearRect(0, 0, S, S); cx.strokeStyle = '#ffffffa0'; cx.lineWidth = 12; cx.beginPath(); cx.arc(S / 2, S / 2, 52, 0, 7); cx.moveTo(76, 76); cx.lineTo(148, 148); cx.stroke(); return cv.toDataURL(); }
export const rarityVars = r => `--c:${RARITY[r].color};--d:${RARITY[r].dark}`;
