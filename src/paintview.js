// The 3D view in the Paint Maker: wall, floor, ramp and cone as players build them, wearing what is on the canvas.
import * as THREE from '../vendor/three/three.module.js';
import { buildPieces } from './models/build.js';
import { detailMaterial } from './materials.js';
import { loadPieces } from './custompieces.js';
import { geo } from './assets.js';
import { OWN, SURFACES, paint, paintPieces } from './paintjob.js';

const $ = id => document.getElementById(id), src = $('c'), view = $('view'), what = $('what');
const R = new THREE.WebGLRenderer({ canvas: view, antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.setSize(560, 420, false);
view.style.maxWidth = '100%'; view.style.height = 'auto';
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 560 / 420, .1, 100), group = new THREE.Group();
scene.background = new THREE.Color(0x8cc8f0);
const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(4, 9, 7); scene.add(new THREE.HemisphereLight(0xdcefff, 0x6a7a5a, 1.6), sun, group);

buildPieces(geo); const own = await loadPieces();
const plain = {}; for (const n in geo) plain[n] = geo[n].attributes.color.array.slice();
const skin = detailMaterial(), canvasTex = () => { const t = new THREE.CanvasTexture(src); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
let tex = null, flat = null, shown = '';
const blank = () => !src.getContext('2d').getImageData(0, 0, src.width, src.height).data.some((v, i) => i % 4 === 3 && v);
const add = (g, x, z, m = skin) => { const o = new THREE.Mesh(g, m); o.position.set(x, 0, z); group.add(o); return o; };

function show() {
  const k = what.value, icon = k.startsWith('icon:'); view.hidden = icon; if (icon) return;
  const mat = SURFACES.includes(k) ? k : 'wood', empty = blank(), key = `${k}|${empty}|${src.width}x${src.height}`;
  if (key !== shown) {
    shown = key; group.clear(); tex?.dispose(); tex = canvasTex();
    for (const n in geo) { geo[n].attributes.color.array.set(plain[n]); geo[n].attributes.color.needsUpdate = true; }
    if (SURFACES.includes(k)) {
      if (!empty) { paint.tex = { [k]: tex }; OWN['uOwn' + SURFACES.indexOf(k)].value = tex; paintPieces(geo, own); }
      for (const [i, kind] of ['wall', 'floor', 'ramp', 'roof'].entries()) { const g = geo[`full_${mat}_${kind}`]; if (!g) continue; const o = add(g, (i % 2 ? 2.8 : -2.8), i < 2 ? -2.8 : 2.8); if (kind === 'ramp') o.rotation.y = Math.PI; }
    } else {
      add(geo.full_wood_floor, 0, 0);
      const size = k === 'pad' ? 2.4 : 2.6; flat = (k === 'pad' ? new THREE.CircleGeometry(size / 2, 32) : new THREE.PlaneGeometry(size, size)).rotateX(-Math.PI / 2);
      if (!empty) add(flat, 0, 0, new THREE.MeshLambertMaterial({ map: tex, transparent: true })).position.y = new THREE.Box3().setFromObject(group).max.y + .02;
    }
  }
  tex.needsUpdate = true;
}

// drag to turn it
let turn = .5, from = null;
view.onpointerdown = e => { view.setPointerCapture(e.pointerId); from = e.clientX; };
view.onpointermove = e => { if (from !== null) { turn += (e.clientX - from) * .01; from = e.clientX; } };
view.onpointerup = view.onpointercancel = () => from = null;
what.addEventListener('change', () => { shown = ''; });
setInterval(show, 200); show();
R.setAnimationLoop(() => {
  const close = !SURFACES.includes(what.value), d = close ? 7 : 17;
  cam.position.set(Math.sin(turn) * d, d * .65, Math.cos(turn) * d); cam.lookAt(0, close ? 0 : 1, 0); R.render(scene, cam);
});
