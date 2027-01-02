// Wraps: patterns that are laid around a gun. Each one is a small picture that repeats without a seam; those of the game are drawn here, own ones come out of custom/images (custom/wraps.json).
// The pattern follows the shape of the gun itself, so it needs nothing special in the models, and all guns with the same wrap share one material.
import * as THREE from '../vendor/three/three.module.js';
import { WRAPS } from './config.js';
import { U, detailMaterial } from './materials.js';
import { rng } from './util.js';

const N = 256, TAU = Math.PI * 2;
/** draws something nine times, so that what goes over one edge comes in again at the other */
const round = (x, f) => { for (const a of [-N, 0, N]) for (const b of [-N, 0, N]) { x.save(); x.translate(a, b); f(); x.restore(); } };
const fill = (x, c) => { x.fillStyle = c; x.fillRect(0, 0, N, N); }, shape = (x, c, P) => { x.fillStyle = c; x.beginPath(); P.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); };
/** soft patches: a closed line around a middle that goes in and out */
const patch = (x, R, c, r, n) => { for (let k = 0; k < n; k++) { const a = R() * N, b = R() * N, s = r * (.7 + R() * .7), q = Array.from({ length: 9 }, () => .6 + R() * .6), sx = 1.5 + R() * .8; round(x, () => { x.fillStyle = c; x.beginPath(); for (let i = 0; i <= 9; i++) { const p = j => { const u = j / 9 * TAU, v = q[(j + 9) % 9] * s; return [a + Math.cos(u) * v * sx, b + Math.sin(u) * v]; }, [x1, y1] = p(i), [x2, y2] = p(i + 1); i ? x.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2) : x.moveTo((x1 + x2) / 2, (y1 + y2) / 2); } x.fill(); }); } };
/** slanted bands: [colour, width] one after the other, twice across the picture */
const bands = (x, L, times = 2) => { const all = L.reduce((n, b) => n + b[1], 0), W = N / times; for (let k = -times - 1; k < times * 2 + 1; k++) { let a = k * W; for (const [c, w] of L) { const e = a + w / all * W; shape(x, c, [[a, 0], [e + .5, 0], [e + N + .5, N], [a + N, N]]); a = e; } } };
const DRAW = {
  candy: x => bands(x, [['#ff4f8b', 4], ['#ffffff', 3], ['#ff9ec4', 1], ['#ffffff', 1]]),
  check: x => { fill(x, '#f4f4f0'); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) { x.fillStyle = '#20242e'; x.fillRect(i * 32, j * 32, 32, 32); } x.fillStyle = '#ff7a1a'; x.fillRect(0, 96, N, 64); x.fillStyle = '#fff'; x.fillRect(0, 92, N, 6); x.fillRect(0, 158, N, 6); },
  dots: x => { fill(x, '#8fe3d2'); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) round(x, () => { const a = i * 64 + (j % 2) * 32, b = j * 64; x.fillStyle = ['#ffffff', '#ff8fb8', '#ffe27a', '#7a5cff'][(i + j * 2) % 4]; x.beginPath(); x.arc(a, b, 19, 0, TAU); x.fill(); }); },
  camo: x => { const R = rng(11); fill(x, '#5f7a3a'); patch(x, R, '#39512a', 30, 9); patch(x, R, '#8d9a58', 22, 8); patch(x, R, '#2a3320', 18, 8); },
  board: x => { const R = rng(5); fill(x, '#0f3b33'); x.lineWidth = 5; x.lineCap = x.lineJoin = 'round'; for (let k = 0; k < 15; k++) { const a = (R() * 16 | 0) * 16, b = (k % 16) * 17, l = 40 + R() * 90, t = (R() < .5 ? -1 : 1) * 16, c = k % 4 ? '#23c58a' : '#ffd257'; round(x, () => { x.strokeStyle = x.fillStyle = c; x.beginPath(); x.moveTo(a, b); x.lineTo(a + l, b); x.lineTo(a + l + 16, b + t); x.lineTo(a + l + 50, b + t); x.stroke(); for (const [u, v] of [[a, b], [a + l + 50, b + t]]) { x.beginPath(); x.arc(u, v, 7, 0, TAU); x.fill(); } }); } },
  tiger: x => { const R = rng(21); fill(x, '#ff8a1f'); for (let k = 0; k < 9; k++) { const a = k * 28.4, w = 9 + R() * 7, s = R() * 26 - 13; for (const up of [0, 1]) round(x, () => shape(x, '#1b1420', up ? [[a + 12, N], [a + 12 + w, N], [a + 20 + s, 118 + R() * 2]] : [[a, 0], [a + w, 0], [a + 6 - s, 140]])); } patch(x, R, '#fff1d6', 8, 5); },
  comb: x => { fill(x, '#7a3d05'); const r = N / 6 / Math.sqrt(3) * 2 * .5 * 2, dx = N / 4, dy = N / 4; void r; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) round(x, () => { const a = i * dx + (j % 2) * dx / 2, b = j * dy; for (const [c, q] of [['#ffb31f', 33], ['#ffd257', 24]]) shape(x, c, Array.from({ length: 6 }, (_, k) => [a + Math.cos(k * TAU / 6 + TAU / 12) * q, b + Math.sin(k * TAU / 6 + TAU / 12) * q * 1.12])); }); },
  tide: x => { fill(x, '#0d3f8f'); for (let j = 8; j >= -1; j--) for (let i = -1; i < 5; i++) { const a = i * 64 + (j % 2 ? 32 : 0), b = N - j * 32 + 32; for (const [c, r] of [['#ffffff', 36], ['#1769d6', 32], ['#8fd8ff', 24], ['#1769d6', 19], ['#ffffff', 11], ['#36b3ff', 7]]) { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); } } },
  space: x => { const R = rng(8); fill(x, '#150f3c'); x.filter = 'blur(14px)'; patch(x, R, '#5a2bb8', 34, 6); patch(x, R, '#c03fa8', 20, 5); patch(x, R, '#1f7fd6', 20, 5); x.filter = 'none'; for (let k = 0; k < 90; k++) { const a = R() * N, b = R() * N, r = k < 12 ? 2.6 : 1.1; round(x, () => { x.fillStyle = k % 5 ? '#ffffff' : '#ffe9a8'; x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); }); } },
  scale: x => { fill(x, '#0c3a2c'); for (let j = 0; j < 9; j++) for (let i = -1; i < 9; i++) { const a = i * 32 + (j % 2) * 16, b = j * 32 - 16; for (const [c, k] of [['#072219', 1], [['#1fae6a', '#19945a', '#2cc97c'][(i * 2 + j + 9) % 3], .88], ['#8ff0b4', .3]]) { const h = k === .3 ? -8 : 0; shape(x, c, [[a - 18 * k, b + h], [a + 18 * k, b + h], [a + 16 * k, b + 20 * k + h], [a, b + 40 * k + h], [a - 16 * k, b + 20 * k + h]]); } } },
  molten: x => { const R = rng(3), P = Array.from({ length: 15 }, () => [R() * N, R() * N]), im = x.createImageData(N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let a = 1e9, b = 1e9; for (const [u, v] of P) { let dx = Math.abs(u - i), dy = Math.abs(v - j); if (dx > 128) dx = N - dx; if (dy > 128) dy = N - dy; const d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; } const e = Math.max(0, 1 - (b - a) / 13), k = (j * N + i) * 4; im.data[k] = 46 + 209 * Math.min(1, e * 1.5); im.data[k + 1] = 16 + 190 * e * e; im.data[k + 2] = 14 + 60 * e ** 4; im.data[k + 3] = 255; } x.putImageData(im, 0, 0); },
  gold: x => { const R = rng(14), g = 5, P = Array.from({ length: g * g }, (_, k) => [(k % g + .5 + (R() - .5) * .8) * N / g, ((k / g | 0) + .5 + (R() - .5) * .8) * N / g]), T = ['#ffcf3f', '#ffe48a', '#f0a81e', '#ffd85e', '#fff2b8', '#dd8f12'], at = (i, j) => { const u = (i + g) % g, v = (j + g) % g, p = P[v * g + u]; return [p[0] + (i - u) / g * N, p[1] + (j - v) / g * N]; }; for (let j = -1; j < g; j++) for (let i = -1; i < g; i++) { const m = ((j + g) % g) * g + (i + g) % g; shape(x, T[m * 7 % 6], [at(i, j), at(i + 1, j), at(i, j + 1)]); shape(x, T[(m * 5 + 2) % 6], [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]); } },
  slick: x => { const im = x.createImageData(N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N * TAU, v = j / N * TAU, h = (u + v) / TAU + .16 * Math.sin(u + Math.sin(v) * 1.4) + .12 * Math.sin(v * 2 + Math.cos(u) * 1.2), k = (j * N + i) * 4, c = q => 150 + 105 * Math.cos(TAU * (h + q)); im.data[k] = c(0); im.data[k + 1] = c(.36); im.data[k + 2] = c(.68); im.data[k + 3] = 255; } x.putImageData(im, 0, 0); },
};
const pics = {};
function picture(id) {
  const c = document.createElement('canvas'); c.width = c.height = N; DRAW[DRAW[id] ? id : 'check'](c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** the material of a gun with this wrap, or null for none. dark parts of the gun stay dark, lenses and lights stay as they are */
export function wrapMat(id) {
  const w = Object.hasOwn(WRAPS, id || '') && WRAPS[id]; if (!w || id === 'none') return null; if (pics[id]?.w === w) return pics[id].m; pics[id]?.m.dispose();
  const m = detailMaterial(), base = m.onBeforeCompile, key = m.customProgramCacheKey, tex = { value: picture(w.img ? 'check' : id) }; pics[id] = { w, m, tex };
  if (w.img) { w.state = 'loading'; new THREE.TextureLoader().load(w.img, t => { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; tex.value.dispose(); tex.value = t; w.state = 'ready'; }, undefined, () => { w.state = 'broken'; console.warn('wrap: the picture of "' + w.name + '" could not be loaded'); }); }
  m.onBeforeCompile = s => {
    base(s); Object.assign(s.uniforms, { uWrap: tex, uWm: { value: new THREE.Vector3(...(w.flow || [0, 0]), w.size || 2.6) }, uWt: U.time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWo,vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWo=position;vWn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uWrap;uniform vec3 uWm;uniform float uWt;varying vec3 vWo,vWn;').replace('#include <alphamap_fragment>', `if(lay!=12&&lay!=13){vec3 q=abs(vWn);vec2 wu=q.y>max(q.x,q.z)?vec2(vWo.z,vWo.x+vWo.y):q.z>q.x?vec2(vWo.x+vWo.z,vWo.y):vWo.zy;float l=dot(diffuseColor.rgb,vec3(.3,.59,.11));
      vec3 wc=texture2D(uWrap,wu*uWm.z+uWm.xy*mod(uWt,600.)).rgb;diffuseColor.rgb=mix(diffuseColor.rgb,wc*(.72+.55*smoothstep(.02,.5,l)),smoothstep(.012,.035,l));}\n#include <alphamap_fragment>`);
  };
  m.customProgramCacheKey = () => key() + 'wrap'; return m;
}
/** a wrap made of an own picture has to be loaded before it can be shown. null for those of the game */
export const wrapFile = id => { const w = Object.hasOwn(WRAPS, id || '') && WRAPS[id]; return w?.img ? { state: w.state || 'new', load: () => { wrapMat(id); } } : null; };
/** a wrap's picture, for the graphics chip to take before the match begins */
export const wrapTex = id => wrapMat(id) && pics[id].tex.value;
