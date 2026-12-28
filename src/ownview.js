// How a map of one's own looks: puts the shapes of the files together into a few big meshes, so that a map with a thousand parts still draws fast. Browser only.
import * as THREE from '../vendor/three/three.module.js';
import { U } from './materials.js';

const wrapOf = w => w === 33071 ? THREE.ClampToEdgeWrapping : w === 33648 ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping, _c = new THREE.Color();
/** like the material of everything else in the game: soft light, snow on top in a winter look */
function paint(o, snow) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o }); if (snow) { m.onBeforeCompile = s => { Object.assign(s.uniforms, { uSnow: U.snow, uCover: U.cover }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSky;varying float vSky;varying vec3 vWp;').replace('#include <project_vertex>', 'vSky=aSky;vWp=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;uniform vec3 uCover;varying float vSky;varying vec3 vWp;').replace('#include <color_fragment>', '#include <color_fragment>\n{float n=abs(normalize(cross(dFdx(vWp),dFdy(vWp))).y);diffuseColor.rgb=mix(diffuseColor.rgb,uCover,step(.42,n)*step(.5,vSky)*uSnow*.96);}'); }; m.customProgramCacheKey = () => 'ownsnow'; } return m;
}
/** a picture out of a file, never larger than the graphics chip of a small computer likes */
async function picture(pics, key, most, gone) {
  const [from, source, ws, wt, pixels] = key.split('|').map(Number), p = pics[from]?.(source); if (!p) { gone.add('a picture is packed in a way browsers cannot open. Save it as .png, .jpg or .webp'); return null; }
  try { const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; let b = await createImageBitmap(new Blob([p.bytes], { type: p.type }), o); const k = most / Math.max(b.width, b.height); if (k < 1) { const s = await createImageBitmap(b, { ...o, resizeWidth: Math.max(1, Math.round(b.width * k)), resizeHeight: Math.max(1, Math.round(b.height * k)), resizeQuality: 'high' }); b.close(); b = s; }
    const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = wrapOf(ws); t.wrapT = wrapOf(wt); t.anisotropy = 4; if (pixels) { t.magFilter = THREE.NearestFilter; } t.needsUpdate = true; return t; } catch { gone.add('a picture cannot be opened'); return null; }
}
/** makes what is seen of a map */
export async function showMap(own, quality) {
  if (!own || own.view) return own?.view; const V = await dress([...own.solid, ...own.soft], own.pics, { B: own.B, snow: !!own.look.cover?.[1], mesh: own.mesh, lite: quality?.lite }); own.notes.push(...V.gone); own.solid = own.soft = own.pics = null; return own.view = { group: V.group, meshes: V.group.children.length, drawTop: (r, g, S, span) => above(r, V.group, own, g, S, span), dispose: V.dispose };
}
/** the shapes of files as something to look at. pics: where the pictures of the files are, B: how far it reaches, mesh: the collisions, only needed for snow */
export async function dress(parts, pics, { B, snow = false, mesh = null, lite = false } = {}) {
  const key = m => m ? [m.from, m.map.source, ...m.map.wrap, +m.map.pixels].join('|') : '', shots = new Map(), gone = new Set();
  const names = new Set(parts.map(p => p.uv && p.mat.map ? key(p.mat) : '').filter(Boolean)), most = lite || names.size > 24 ? 512 : 1024; await Promise.all([...names].map(async k => { shots.set(k, await picture(pics, k, most, gone)); }));
  // everything with the same picture and the same way of drawing goes together, cut into fields so that what is behind the camera is left out
  const kinds = new Map(); for (const p of parts) { const M = p.mat, pic = p.uv && M.map ? key(M) : '', T = shots.get(pic) || null, clear = M.alpha === 'BLEND' && (M.a < .98 || !!T), cut = M.alpha === 'MASK' && !!T, glow = M.glow ? (M.glowMap && T && M.map && M.glowMap.source === M.map.source ? 'map' : M.glowMap ? '' : M.glow.map(v => v.toFixed(2)).join()) : '', id = [T ? pic : '', clear ? 'see' + M.a.toFixed(2) : cut ? 'cut' + M.cut.toFixed(2) : '', M.double ? 2 : 1, glow].join('/'); (kinds.get(id) || kinds.set(id, { T, clear, cut, M, glow, parts: [] }).get(id)).parts.push(p); }
  const group = new THREE.Group(), stuff = [...shots.values()].filter(Boolean), wide = Math.max(B.x1 - B.x0, B.z1 - B.z0, .01);
  for (const K of kinds.values()) {
    const m = paint({ side: K.M.double || K.cut ? THREE.DoubleSide : THREE.FrontSide, map: K.T, transparent: K.clear, opacity: K.clear ? K.M.a : 1, depthWrite: !K.clear, alphaTest: K.cut ? K.M.cut : 0 }, snow && !K.clear); if (K.glow === 'map') { m.emissive.setRGB(...K.M.glow.map(v => Math.min(1, v))); m.emissiveMap = K.T; } else if (K.glow) m.emissive.setRGB(...K.M.glow.map(v => Math.min(1.5, v))); stuff.push(m);
    let tris = 0; for (const p of K.parts) tris += p.idx.length / 3; const n = tris < 3000 ? 1 : Math.max(1, Math.min(tris < 20000 ? 3 : 5, Math.floor(Math.sqrt(150 / kinds.size)))), cells = new Map(), cell = wide / n * 1.001;
    for (const p of K.parts) { const q = p.pos; for (let i = 0; i < p.idx.length; i += 3) { const [a, b, c] = [p.idx[i] * 3, p.idx[i + 1] * 3, p.idx[i + 2] * 3], x = Math.max(0, Math.min(n - 1, Math.floor(((q[a] + q[b] + q[c]) / 3 - B.x0) / cell))), z = Math.max(0, Math.min(n - 1, Math.floor(((q[a + 2] + q[b + 2] + q[c + 2]) / 3 - B.z0) / cell))), k = z * n + x; let C = cells.get(k); if (!C) cells.set(k, C = new Map()); let L = C.get(p); if (!L) C.set(p, L = []); L.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]); } }
    for (const C of cells.values()) { const o = new THREE.Mesh(shape(C, K, snow && mesh), m); o.castShadow = !K.clear; o.receiveShadow = true; o.matrixAutoUpdate = false; if (K.clear) o.renderOrder = 2; group.add(o); stuff.push(o.geometry); }
  }
  return { group, gone: [...gone], dispose() { group.removeFromParent(); for (const s of stuff) { s.image?.close?.(); s.dispose(); } } };
}
/** one mesh out of pieces of many parts. colours are written into the corners, so parts with other colours need no mesh of their own */
function shape(C, K, mesh) {
  let n = 0, t = 0; const use = [...C].map(([p, L]) => { const at = new Int32Array(p.pos.length / 3).fill(-1), order = []; const flat = !p.nor; if (flat) { for (let i = 0; i < L.length; i++) order.push(L[i]); } else for (const i of L) if (at[i] < 0) { at[i] = order.length; order.push(i); } n += order.length; t += L.length; return [p, L, at, order, flat]; });
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint16Array(n * 4), uv = K.T ? new Float32Array(n * 2) : null, idx = n > 65535 ? new Uint32Array(t) : new Uint16Array(t), sky = mesh ? new Uint8Array(n) : null; let v = 0, e = 0;
  for (const [p, L, at, order, flat] of use) {
    const c = p.mat.color, mv = p.mat.map?.move, cs = mv ? Math.cos(mv[4]) : 1, sn = mv ? Math.sin(mv[4]) : 0, q = p.pos; order.forEach((s, i) => {
      const o = v + i; pos[o * 3] = q[s * 3]; pos[o * 3 + 1] = q[s * 3 + 1]; pos[o * 3 + 2] = q[s * 3 + 2]; if (!flat) for (let k = 0; k < 3; k++) nor[o * 4 + k] = Math.round(p.nor[s * 3 + k] * 127); for (let k = 0; k < 3; k++) col[o * 4 + k] = Math.round(Math.max(0, Math.min(1, c[k] * (p.col ? p.col[s * 3 + k] : 1))) * 65535); col[o * 4 + 3] = 65535; if (uv) { let a = p.uv[s * 2], b = p.uv[s * 2 + 1]; if (mv) { a *= mv[2]; b *= mv[3]; [a, b] = [a * cs + b * sn + mv[0], b * cs - a * sn + mv[1]]; } uv[o * 2] = a; uv[o * 2 + 1] = b; }
    });
    if (flat) for (let i = 0; i < L.length; i += 3) { const [a, b, d] = [L[i] * 3, L[i + 1] * 3, L[i + 2] * 3], ux = q[b] - q[a], uy = q[b + 1] - q[a + 1], uz = q[b + 2] - q[a + 2], vx = q[d] - q[a], vy = q[d + 1] - q[a + 1], vz = q[d + 2] - q[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; for (let k = 0; k < 3; k++) { nor[(v + i + k) * 4] = x / l * 127; nor[(v + i + k) * 4 + 1] = y / l * 127; nor[(v + i + k) * 4 + 2] = z / l * 127; idx[e++] = v + i + k; } } else for (const i of L) idx[e++] = v + at[i]; v += order.length;
  }
  if (sky) for (let i = 0; i < n; i++) sky[i] = mesh.ray(pos[i * 3] + nor[i * 4] * .001, pos[i * 3 + 1] + .15, pos[i * 3 + 2] + nor[i * 4 + 2] * .001, 0, 1, 0, 60) === Infinity ? 1 : 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (sky) g.setAttribute('aSky', new THREE.BufferAttribute(sky, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}
/** the map from straight above, drawn over the land on the little map in the corner */
function above(renderer, group, own, g, S, span) {
  const home = group.parent, scene = new THREE.Scene(), top = own.high + 60, cam = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 1, top + .25), rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 }), px = new Uint8Array(S * S * 4), sun = new THREE.DirectionalLight('#fff4e0', 1.9); sun.position.set(-.5, 1, .35); cam.position.set(0, top, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); scene.add(group, sun, new THREE.HemisphereLight('#dfeeff', '#a59a80', 1.9));
  const was = [renderer.getRenderTarget(), renderer.getClearAlpha(), renderer.shadowMap.enabled, U.snow.value]; renderer.getClearColor(_c); try { renderer.shadowMap.enabled = false; renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px); } finally { renderer.setRenderTarget(was[0]); renderer.setClearColor(_c, was[1]); renderer.shadowMap.enabled = was[2]; if (home) home.add(group); else group.removeFromParent(); rt.dispose(); }
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), im = c.createImageData(S, S), lut = Uint8Array.from({ length: 256 }, (_, i) => { const v = i / 255; return 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055); }); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = ((S - 1 - j) * S + i) * 4, b = (j * S + i) * 4, A = px[a + 3]; if (!A) continue; for (let k = 0; k < 3; k++) im.data[b + k] = lut[Math.min(255, Math.round(px[a + k] * 255 / A))]; im.data[b + 3] = A; } c.putImageData(im, 0, 0); g.drawImage(cv, 0, 0);
}
