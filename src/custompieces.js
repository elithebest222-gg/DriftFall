// Your own building pieces: one GLB with every wall, floor, ramp, pyramid and edit shape, named in custom/pieces.json. See custom/README.md.
// Only the look changes: what you can stand on and shoot through stays the game's own.
import * as THREE from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { geo } from './assets.js';
import { mirrored } from './editset.js';

const HOME = new URL('../custom/', import.meta.url), PIECE = /^(full|ed|skirt|leg)_/, FINE = .16, MOST = 6000;
const white = new THREE.Color(1, 1, 1);

/** the picture of a material as something that can be asked for the colour at a place */
function reader(map) {
  const img = map?.image; if (!img) return null; const w = Math.min(512, img.width), h = Math.min(512, img.height), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, col = new THREE.Color();
  map.updateMatrix(); const uv = new THREE.Vector2();
  return (u, v) => { uv.set(u, v).applyMatrix3(map.matrix); const x = Math.min(w - 1, Math.floor((uv.x - Math.floor(uv.x)) * w)), y = Math.min(h - 1, Math.floor((uv.y - Math.floor(uv.y)) * h)), k = (y * w + x) * 4; return col.setRGB(d[k] / 255, d[k + 1] / 255, d[k + 2] / 255, THREE.SRGBColorSpace); };
}

/** one object of the file as a geometry the game can draw. pictures become colours, on triangles cut small enough to keep them */
export function bake(object) {
  object.updateWorldMatrix(true, true); const pos = [], nor = [], colr = [];
  const home = new THREE.Matrix4().makeTranslation(new THREE.Vector3().setFromMatrixPosition(object.matrixWorld).negate());   // where it lies in the file does not matter
  object.traverse(o => {
    if (!o.isMesh) return; const g = o.geometry, M = home.clone().multiply(o.matrixWorld), N = new THREE.Matrix3().getNormalMatrix(M), P = g.attributes.position, U = g.attributes.uv, C = g.attributes.color, I = g.index, count = I ? I.count : P.count;
    if (!g.attributes.normal) g.computeVertexNormals(); const Nn = g.attributes.normal, mats = [o.material].flat(), groups = mats.length > 1 ? g.groups : [{ start: 0, count, materialIndex: 0 }];
    for (const part of groups) {
      const m = mats[part.materialIndex] || mats[0], at = reader(m.map), base = m.color || white;
      const corner = k => { const i = I ? I.getX(k) : k; return { p: new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(M), n: new THREE.Vector3().fromBufferAttribute(Nn, i).applyMatrix3(N).normalize(), u: U ? new THREE.Vector2().fromBufferAttribute(U, i) : new THREE.Vector2(), c: C ? new THREE.Color(C.getX(i), C.getY(i), C.getZ(i)) : white.clone() }; };
      const mid = (a, b) => ({ p: a.p.clone().add(b.p).multiplyScalar(.5), n: a.n.clone().add(b.n).normalize(), u: a.u.clone().add(b.u).multiplyScalar(.5), c: a.c.clone().lerp(b.c, .5) });
      const out = (a, b, c, deep) => {
        const L = [a.p.distanceTo(b.p), b.p.distanceTo(c.p), c.p.distanceTo(a.p)], big = Math.max(...L);
        if (at && big > FINE && deep < 12 && pos.length / 9 < MOST) { const k = L.indexOf(big), [x, y, z] = [[a, b, c], [b, c, a], [c, a, b]][k], h = mid(x, y); out(x, h, z, deep + 1); out(h, y, z, deep + 1); return; }
        for (const v of [a, b, c]) { const col = v.c.clone().multiply(base); if (at) col.multiply(at(v.u.x, v.u.y)); pos.push(v.p.x, v.p.y, v.p.z); nor.push(v.n.x, v.n.y, v.n.z); colr.push(col.r, col.g, col.b, .25 / 16); }   // the fourth: plain paint, no snow on it
      };
      for (let k = part.start; k + 2 < Math.min(count, part.start + part.count); k += 3) out(corner(k), corner(k + 1), corner(k + 2), 0);
    }
  });
  if (!pos.length) return null;
  const n = pos.length / 3, r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  r.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  r.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  r.setAttribute('color', new THREE.Float32BufferAttribute(colr, 4));
  r.setIndex(Array.from({ length: n }, (_, i) => i));
  r.computeBoundingBox();

  // The supplied metal ramp's source mesh is a stair flight (individual flat
  // treads). Keep its side rails/supports, but replace the tread tops with one
  // continuous sloped metal deck so the player and edit surface see a ramp.
  if (object.name === 'full_metal_ramp') {
    const p = r.attributes.position, c = r.attributes.color, keptP = [], keptN = [], keptC = [];
    const top = [];
    for (let i = 0; i < p.count; i += 3) {
      const ax=p.getX(i), ay=p.getY(i), az=p.getZ(i), bx=p.getX(i+1), by=p.getY(i+1), bz=p.getZ(i+1), cx=p.getX(i+2), cy=p.getY(i+2), cz=p.getZ(i+2);
      const ux=bx-ax, uy=by-ay, uz=bz-az, vx=cx-ax, vy=cy-ay, vz=cz-az;
      const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx, len=Math.hypot(nx,ny,nz)||1;
      if (ny/len > .65) top.push([(ax+bx+cx)/3,(ay+by+cy)/3,(az+bz+cz)/3]);
    }
    // Fit the ramp deck to the upper stair surfaces: y = ax + bz + d.
    let sx=0, sz=0, sy=0, sxx=0, szz=0, sxz=0, sxy=0, szy=0, count=0;
    for (const [x,y,z] of top) { sx+=x; sy+=y; sz+=z; sxx+=x*x; szz+=z*z; sxz+=x*z; sxy+=x*y; szy+=z*y; count++; }
    const xx=sxx-sx*sx/count, zz=szz-sz*sz/count, xz=sxz-sx*sz/count, xy=sxy-sx*sy/count, zy=szy-sz*sy/count, det=xx*zz-xz*xz;
    if (count > 10 && Math.abs(det) > 1e-8) {
      const a=(xy*zz-zy*xz)/det, b=(zy*xx-xy*xz)/det, d=sy/count-a*sx/count-b*sz/count;
      const bb=r.boundingBox, minX=bb.min.x, maxX=bb.max.x, minZ=bb.min.z, maxZ=bb.max.z;
      const planeY=(x,z)=>a*x+b*z+d;
      const deckColor=[0,0,0,.25/16]; let deckSamples=0;
      for(let i=0;i<p.count;i+=3){const ax=p.getX(i),ay=p.getY(i),az=p.getZ(i),bx=p.getX(i+1),by=p.getY(i+1),bz=p.getZ(i+1),cx=p.getX(i+2),cy=p.getY(i+2),cz=p.getZ(i+2),ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az,ny=uz*vx-ux*vz,len=Math.hypot(uy*vz-uz*vy,ny,ux*vy-uy*vx)||1,mx=(ax+bx+cx)/3,my=(ay+by+cy)/3,mz=(az+bz+cz)/3;if(ny/len>.65&&Math.abs(my-planeY(mx,mz))<.42){for(let j=0;j<3;j++){const k=i+j;deckColor[0]+=c.getX(k);deckColor[1]+=c.getY(k);deckColor[2]+=c.getZ(k);deckSamples++;}}}
      if(deckSamples){deckColor[0]/=deckSamples;deckColor[1]/=deckSamples;deckColor[2]/=deckSamples;}
      // Remove only upward-facing tread triangles close to the fitted deck.
      for (let i=0;i<p.count;i+=3) {
        const ax=p.getX(i), ay=p.getY(i), az=p.getZ(i), bx=p.getX(i+1), by=p.getY(i+1), bz=p.getZ(i+1), cx=p.getX(i+2), cy=p.getY(i+2), cz=p.getZ(i+2);
        const ux=bx-ax, uy=by-ay, uz=bz-az, vx=cx-ax, vy=cy-ay, vz=cz-az, ny=uz*vx-ux*vz, nx=uy*vz-uz*vy, nz=ux*vy-uy*vx, len=Math.hypot(nx,ny,nz)||1;
        const mx=(ax+bx+cx)/3, my=(ay+by+cy)/3, mz=(az+bz+cz)/3;
        const tread=ny/len>.65 && Math.abs(my-planeY(mx,mz))<.42;
        if (tread) continue;
        for (let j=0;j<3;j++) { const k=i+j; keptP.push(p.getX(k),p.getY(k),p.getZ(k)); keptN.push(r.attributes.normal.getX(k),r.attributes.normal.getY(k),r.attributes.normal.getZ(k)); keptC.push(c.getX(k),c.getY(k),c.getZ(k),c.getW(k)); }
      }
      const deck=[[minX,planeY(minX,minZ),minZ],[maxX,planeY(maxX,minZ),minZ],[maxX,planeY(maxX,maxZ),maxZ],[minX,planeY(minX,maxZ),maxZ]];
      for (const q of [0,1,2,0,2,3]) { const v=deck[q], normal=new THREE.Vector3(-a,1,-b).normalize(); keptP.push(...v); keptN.push(normal.x,normal.y,normal.z); keptC.push(...deckColor); }
      r.setAttribute('position',new THREE.Float32BufferAttribute(keptP,3));
      r.setAttribute('normal',new THREE.Float32BufferAttribute(keptN,3));
      r.setAttribute('color',new THREE.Float32BufferAttribute(keptC,4));
      r.setIndex(Array.from({length:keptP.length/3},(_,i)=>i));
      r.computeBoundingBox(); r.computeBoundingSphere();
    }
  }

  // Ramp meshes in uploaded GLBs can be authored facing the opposite way from
  // DriftFall's canonical ramp. Align their uphill direction to the built-in
  // piece before fitting the bounds, so a placed ramp cannot appear backwards.
  const target = geo[object.name];
  if (target && /ramp/i.test(object.name)) {
    const slope = geometry => {
      const a = geometry.attributes.position;
      let sx = 0, sz = 0, sy = 0, sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0;
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
        sx += x; sy += y; sz += z; sxx += x*x; szz += z*z; sxz += x*z; sxy += x*y; szy += z*y;
      }
      const n = a.count, xx = sxx - sx*sx/n, zz = szz - sz*sz/n, xz = sxz - sx*sz/n;
      const xy = sxy - sx*sy/n, zy = szy - sz*sy/n, det = xx*zz - xz*xz;
      return Math.abs(det) < 1e-8 ? null : [(xy*zz - zy*xz)/det, (zy*xx - xy*xz)/det];
    };
    const fromSlope = slope(r), toSlope = slope(target);
    if (fromSlope && toSlope && Math.hypot(...fromSlope) > 1e-4 && Math.hypot(...toSlope) > 1e-4) {
      const fromAngle = Math.atan2(fromSlope[1], fromSlope[0]);
      const toAngle = Math.atan2(toSlope[1], toSlope[0]);
      const turn = fromAngle - toAngle;
      if (Math.abs(turn) > 0.08) {
        const pivot = r.boundingBox.getCenter(new THREE.Vector3());
        const rotation = new THREE.Matrix4().makeRotationY(turn);
        const toOrigin = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);
        const back = new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z);
        const transform = back.multiply(rotation).multiply(toOrigin);
        r.applyMatrix4(transform);
        r.computeBoundingBox();
      }
    }
  }

  // Custom packs are often authored on a larger Blender grid than DriftFall.
  // Fit each named object to the bounds of that exact built-in piece, not to
  // one global scale: walls, floors, ramps and edit variants have different
  // proportions and thicknesses. This keeps every uploaded piece on the
  // game's 4-unit build grid while preserving its own shape.
  if (target) {
    if (!target.boundingBox) target.computeBoundingBox();
    const from = r.boundingBox, to = target.boundingBox;
    const a = from.getSize(new THREE.Vector3()), b = to.getSize(new THREE.Vector3());
    const ac = from.getCenter(new THREE.Vector3()), bc = to.getCenter(new THREE.Vector3());
    const scale = new THREE.Vector3(
      a.x > 1e-5 ? b.x / a.x : 1,
      a.y > 1e-5 ? b.y / a.y : 1,
      a.z > 1e-5 ? b.z / a.z : 1
    );
    const p = r.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i,
        (p.getX(i) - ac.x) * scale.x + bc.x,
        (p.getY(i) - ac.y) * scale.y + bc.y,
        (p.getZ(i) - ac.z) * scale.z + bc.z
      );
    }
    p.needsUpdate = true;
    // Non-uniform fitting changes the normal directions.
    r.computeVertexNormals();
    r.computeBoundingBox();
  }
  r.computeBoundingSphere();
  return r;
}

/** puts every object of a loaded file that carries the name of a piece in its place. returns the names */
export function takePieces(scene, only) {
  const done = []; scene.traverse(o => { if (!PIECE.test(o.name) || (only && !only.test(o.name)) || !geo[o.name] || done.includes(o.name)) return; const g = bake(o); if (g) { geo[o.name] = g; done.push(o.name); } }); return done;
}

export const MATS = { wood: 'wood', brick: 'stone', metal: 'metal' };   // the word in pieces.json -> the word in the names of pieces
export const ofMaterial = m => new RegExp(`^(full_${m}_|ed_.+_${m}$|skirt_${m}$|leg_${m}$)`);

/** Individual overrides: each GLB supplies exactly one named piece or edit. */
async function loadIndividual(set, done) {
  // A complete named GLB pack can be uploaded once from the Maker. Load all
  // matching objects in one pass; individual overrides below still take priority.
  const pack = await ownModel('piecepack').catch(() => null);
  if (pack) try {
    const model = await new GLTFLoader().parseAsync(pack, '');
    done.push(...takePieces(model.scene));
  } catch (e) { console.warn('Custom building pack: ' + e.message); }

  // Local Maker uploads must load even when there is no shared pieces.json entry.
  // Use every known game piece name plus any names configured for shared uploads.
  const names = new Set([...Object.keys(geo), ...Object.keys(set?.pieces || {})]);
  for (const name of names) {
    if (!PIECE.test(name) || !geo[name]) continue;
    const mine = await ownModel('piece:' + name).catch(() => null);
    const file = String(set?.pieces?.[name] || '').trim();
    if (!mine && !file) continue;
    try {
      if (!mine && !/^[\w .()-]+\.glb$/i.test(file)) throw new Error('filename must be a .glb in the custom folder');
      const gl = new GLTFLoader();
      const model = mine
        ? await gl.parseAsync(mine, '')
        : await gl.loadAsync(new URL(encodeURIComponent(file), HOME).href);
      const got = takePieces(model.scene, new RegExp('^' + name + '$'));
      if (!got.includes(name)) throw new Error('GLB must contain an object named ' + name);
      done.push(name);
    } catch (e) { console.warn('Custom building piece ' + name + ': ' + e.message); }
  }
}

/** the model files somebody picked in the Paint Maker, kept in this browser only. data: an ArrayBuffer, null to remove, nothing to read */
export function ownModel(key, data) {
  return new Promise((ok, no) => {
    const open = indexedDB.open('driftfall.models', 1); open.onupgradeneeded = () => open.result.createObjectStore('glb'); open.onerror = () => no(open.error);
    open.onsuccess = () => { const db = open.result, t = db.transaction('glb', data === undefined ? 'readonly' : 'readwrite'), S = t.objectStore('glb'), q = data === undefined ? S.get(key) : data === null ? S.delete(key) : S.put(data, key); t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; };
  });
}

/** called once after the models of the game are loaded. "file" holds any pieces; "wood", "brick" and "metal" name one file
 *  per material, of which only the pieces of that material are taken. a mistake here never stops the game */
export async function loadPieces() {
  let set; const done = [];
  try { const r = await fetch(new URL('pieces.json', HOME), { cache: 'no-cache' }); set = r.ok ? await r.json() : {}; } catch (e) { console.warn('Custom building pieces: ' + e.message); set = {}; }
  for (const key of ['file', ...Object.keys(MATS)]) {
    const file = String(set[key] || '').trim(), mine = MATS[key] ? await ownModel(key).catch(() => null) : null; if (!file && !mine) continue;
    try {
      if (!mine && !/^[\w .()-]+\.glb$/i.test(file)) throw new Error('"' + key + '" must be the name of a .glb in the custom folder');
      const gl = new GLTFLoader(), model = mine ? await gl.parseAsync(mine, '') : await gl.loadAsync(new URL(encodeURIComponent(file), HOME).href);   // the player's own file wins
      const got = takePieces(model.scene, MATS[key] && ofMaterial(MATS[key]));
      if (!got.length) throw new Error('no object in ' + (mine ? 'your model' : file) + ' has the name of a piece, for example full_' + (MATS[key] || 'wood') + '_wall'); for (const n of [...got]) { const other = n.replace(/^(ed_ramp(half|l|u))_/, '$12_'); if (other !== n && geo[other] && !got.includes(other)) { geo[other] = mirrored(geo[n]); got.push(other); } }   // a ramp edit that is only there for one side
      done.push(...got);
    } catch (e) { console.warn('Custom building pieces: ' + e.message); }
  }
  await loadIndividual(set, done);
  return done;
}
