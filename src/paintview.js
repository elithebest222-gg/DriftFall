// The 3D view in the Paint Maker: wall, floor, ramp and cone as players build them, wearing what is on the canvas.
import * as THREE from '../vendor/three/three.module.js';
import { buildPieces } from './models/build.js';
import { detailMaterial } from './materials.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { loadPieces, takePieces, ownModel, ofMaterial, MATS } from './custompieces.js';
import { geo } from './assets.js';
import { OWN, SURFACES, paint, paintPieces } from './paintjob.js';

const $ = id => document.getElementById(id), src = $('c'), view = $('view'), what = $('what');
const R = new THREE.WebGLRenderer({ canvas: view, antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.setSize(560, 420, false);
view.style.maxWidth = '100%'; view.style.height = 'auto';
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 560 / 420, .1, 100), group = new THREE.Group();
scene.background = new THREE.Color(0x8cc8f0);
const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(4, 9, 7); scene.add(new THREE.HemisphereLight(0xdcefff, 0x6a7a5a, 1.6), sun, group);

buildPieces(geo); const stock = { ...geo }, own = await loadPieces();
const plain = {}, note = n => plain[n] = geo[n].attributes.color.array.slice(); for (const n in geo) note(n);
const skin = detailMaterial(), canvasTex = () => { const t = new THREE.CanvasTexture(src); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
let tex = null, flat = null, shown = '';
const blank = () => !src.getContext('2d').getImageData(0, 0, src.width, src.height).data.some((v, i) => i % 4 === 3 && v);
const add = (g, x, z, m = skin) => { const o = new THREE.Mesh(g, m); o.position.set(x, 0, z); group.add(o); return o; };

function show() {
  const k = what.value, icon = k.startsWith('icon:'); view.hidden = icon; if (icon) return;
  $('mrow').hidden = !SURFACES.includes(k); if (SURFACES.includes(k)) $('starter').href = `custom/${word(k)}-template.glb`;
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

// an own model: shown here at once and kept for the game in this browser
const word = m => Object.keys(MATS).find(w => MATS[w] === m), say = t => $('say').textContent = t;
$('glb').onchange = async e => {
  const f = e.target.files[0], m = what.value; e.target.value = ''; if (!f || !SURFACES.includes(m)) return;
  try {
    if (f.size > 30e6) throw new Error('The file is over 30 MB.');
    const data = await f.arrayBuffer(), got = takePieces((await new GLTFLoader().parseAsync(data.slice(0), '')).scene, ofMaterial(m));
    if (!got.length) throw new Error(`No object in it is named like a ${word(m)} piece, for example full_${m}_wall. Start from the starter file.`);
    for (const n of got) { note(n); if (!own.includes(n)) own.push(n); } shown = '';
    try { await ownModel(word(m), data); say(`${got.length} pieces loaded and saved for this browser. Reload the game to see them.`); } catch { say(`${got.length} pieces shown, but this browser would not keep the file.`); }
  } catch (err) { say(err.message); }
};
$('nomodel').onclick = async () => {
  const m = what.value; try { await ownModel(word(m), null); } catch { return say('Could not remove it.'); }
  for (const n in stock) if (ofMaterial(m).test(n)) { geo[n] = stock[n]; note(n); const i = own.indexOf(n); if (i >= 0) own.splice(i, 1); } shown = ''; say('Your model is removed. Reload the game.');
};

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
