// DriftFall's own building tools: the carpenter's pencil and the plan sheet held while building. Made here, so no model file is needed.
import * as THREE from '../vendor/three/three.module.js';

const kept = {};
const mat = (color, o) => kept[color] ??= new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });

/** the drawing on the sheet: a little fort made of the game's own pieces */
function drawing() {
  if (kept.sheet) return kept.sheet; if (typeof document === 'undefined') return kept.sheet = mat('#1c5fc4');
  const c = document.createElement('canvas'); c.width = 512; c.height = 360; const g = c.getContext('2d');
  g.fillStyle = '#1c5fc4'; g.fillRect(0, 0, 512, 360); g.strokeStyle = 'rgba(220,238,255,.18)'; g.lineWidth = 1; for (let x = 0; x <= 512; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 360); g.stroke(); } for (let y = 0; y <= 360; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  g.strokeStyle = '#eaf5ff'; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeRect(14, 14, 484, 332);
  const line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }, wall = (x, y) => { g.strokeRect(x, y, 86, 70); line([x, y + 70], [x + 86, y]); line([x, y], [x + 86, y + 70]); };
  wall(70, 236); wall(156, 236); wall(70, 166); wall(156, 166); line([62, 166], [156, 96], [250, 166], [62, 166]); line([156, 96], [156, 166]);   // walls under a pointed roof
  line([250, 306], [380, 196], [380, 306], [250, 306]); for (let i = 1; i < 6; i++) { const x = 250 + i * 130 / 6; line([x, 306 - i * 110 / 6], [x, 306]); }   // and a ramp beside them
  g.lineWidth = 2; line([40, 96], [40, 306]); line([32, 96], [48, 96]); line([32, 306], [48, 306]); line([70, 328], [380, 328]); line([70, 320], [70, 336]); line([380, 320], [380, 336]);
  g.fillStyle = '#eaf5ff'; g.font = '900 46px system-ui, sans-serif'; g.textAlign = 'right'; g.fillText('DRIFTFALL', 482, 66); g.font = '700 22px system-ui, sans-serif'; g.fillText('FORT PLAN  No. 1', 482, 96);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return kept.sheet = new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .25 });
}

const geo = (key, make) => kept['g:' + key] ??= make();
/** built the way round the hands expect it: the pencil points down the y axis, the sheet runs along z */
const MAKE = {
  h_pencil(add) {
    const rod = (key, top, bottom, len, sides, color, y) => add(geo(key, () => new THREE.CylinderGeometry(top, bottom, len, sides)), mat(color), 0, y, 0);
    rod('shaft', .023, .023, .22, 6, '#ffc21f', -.01); rod('stripe', .0236, .0236, .018, 6, '#1f6fe0', .055); rod('wood', .023, .006, .062, 6, '#f0cf9a', -.151); rod('lead', .006, .001, .02, 6, '#33363d', -.192); rod('band', .025, .025, .034, 12, '#c8ccd2', .117); rod('rubber', .022, .022, .036, 12, '#ff7a9c', .152);
  },
  h_plan(add) {
    const W = .38, H = .27, y = .025, face = geo('face', () => new THREE.PlaneGeometry(W, H));
    add(geo('back', () => new THREE.BoxGeometry(.005, H, W)), mat('#174f9f'), 0, y, W / 2);
    for (const s of [1, -1]) add(face, drawing(), s * .0032, y, W / 2).rotation.y = s * Math.PI / 2;   // both sides read the right way round
    for (const z of [0, W]) { add(geo('roll', () => new THREE.CylinderGeometry(.02, .02, H + .02, 12)), mat('#2b7be0'), 0, y, z); for (const e of [1, -1]) add(geo('cap', () => new THREE.CylinderGeometry(.024, .024, .018, 12)), mat('#ffc21f'), 0, y + e * (H / 2 + .018), z); }
  },
};

/** the parts of a tool, or null when the model is not one of these */
export function makeTool(model, shadow = true) {
  if (!MAKE[model]) return null; const root = new THREE.Group(); root.name = model;
  MAKE[model]((g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.userData.home = o.position.clone(); o.castShadow = shadow; o.receiveShadow = shadow; root.add(o); return o; });
  return { root, points: {}, body: root.children[0] };
}
