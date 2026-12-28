// Island height field: terraced so flat ground sits on the 3.2 m building levels, plus surface masks, water and sky.
import * as THREE from '../vendor/three/three.module.js';
import { STOREY, WORLD, HALF } from './config.js';
import { Lowpoly, col } from './lowpoly.js';
import { clamp, lerp, smooth, fbm, rng } from './util.js';
import { U } from './materials.js';
import { cullable } from './batch.js';

export const STEP = 2, N = WORLD / STEP + 1;                 // height samples every 2 m
const id = (i, j) => j * N + i;

export class HeightField {
  constructor() { this.h = new Float32Array(N * N); this.mask = new Uint8Array(N * N * 4); this.mask2 = new Uint8Array(N * N * 4); this.holes = new Set(); }
  at(i, j) { return this.h[id(clamp(i, 0, N - 1), clamp(j, 0, N - 1))]; }
  /** exact height of the rendered triangle surface */
  height(x, z) {
    const u = (x + HALF) / STEP, v = (z + HALF) / STEP; if (u < 0 || v < 0 || u >= N - 1 || v >= N - 1) return -14;
    if (this.holes.size && this.holes.has((Math.floor((x + HALF) / 4)) * 1000 + Math.floor((z + HALF) / 4))) return -1e3;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = id(i, j), h00 = this.h[k], h10 = this.h[k + 1], h01 = this.h[k + N], h11 = this.h[k + N + 1];
    return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
  }
  slope(x, z) { const e = 1.5; return Math.hypot(this.height(x + e, z) - this.height(x - e, z), this.height(x, z + e) - this.height(x, z - e)) / (2 * e); }
  paint(ch, x, z, r, v = 1, soft = 2, m = this.mask) {
    const i0 = Math.max(0, Math.floor((x - r - soft + HALF) / STEP)), i1 = Math.min(N - 1, Math.ceil((x + r + soft + HALF) / STEP)), j0 = Math.max(0, Math.floor((z - r - soft + HALF) / STEP)), j1 = Math.min(N - 1, Math.ceil((z + r + soft + HALF) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i * STEP - HALF - x, j * STEP - HALF - z), w = (1 - smooth(r - soft * .5, r + soft, d)) * v; const k = id(i, j) * 4 + ch; if (w * 255 > m[k]) m[k] = w * 255; }
  }
  rect(ch, x0, z0, x1, z1, v = 1, m = this.mask) { for (let j = Math.ceil((z0 + HALF) / STEP); j <= (z1 + HALF) / STEP; j++) for (let i = Math.ceil((x0 + HALF) / STEP); i <= (x1 + HALF) / STEP; i++) if (i >= 0 && j >= 0 && i < N && j < N) { const k = id(i, j) * 4 + ch; m[k] = Math.max(m[k], v * 255); } }
  get(ch, x, z, m = this.mask) { const i = clamp(Math.round((x + HALF) / STEP), 0, N - 1), j = clamp(Math.round((z + HALF) / STEP), 0, N - 1); return m[id(i, j) * 4 + ch] / 255; }
}
/** quantise to storey levels with smooth banks between: most land ends up exactly level */
/** distance of the shore from the middle, in every direction */
export const coast = a => 420 + 26 * Math.sin(a * 3 + 1.3) + 18 * Math.sin(a * 5 + .4);
export const terrace = (h, flat = .62) => { const t = h / STOREY, k = Math.floor(t), f = t - k; return (k + smooth(flat, 1, f)) * STOREY; };

/** the mountains of the big island [x, z, radius, height] */
const PEAKS = [[-40, -215, 135, 78], [75, -235, 105, 58], [-140, -190, 85, 40], [215, 60, 60, 24], [-206, -336, 66, 26]];
/** pads: [{x0,z0,x1,z1,y}] flattened building plots; paths: [{pts,w,kind}]; shore: distance of the coast in every direction, rough: how ragged it is;
 *  hills: how high the land rolls; steep: 2 makes the beach half as wide; limit: nothing but deep sea further out than this */
export function shapeIsland(F, { pads, paths, rivers, lakes, islets = [], rises = [], coast: shore = coast, rough = 26, peaks = PEAKS, hills: high = 46, steep = 1, limit = 1e9 }, seed = 5) {
  const h = F.h; F.limit = limit;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * STEP - HALF, z = j * STEP - HALF; if (x * x + z * z > limit * limit) { h[id(i, j)] = -13; continue; } const a = Math.atan2(z, x), edge = (shore(a) + rough * (fbm(x * .012 + 9, z * .012, 3, seed) - .5) - Math.hypot(x, z * 1.03)) * steep;    // metres inland
    const roll = fbm(x * .0075, z * .0075, 4, seed + 1), hills = Math.max(0, roll - .42) * high;
    const mt = (cx, cz, R, H) => { const d = Math.hypot(x - cx, z - cz) / R; return d < 1 ? H * (1 - d) ** 1.35 * (.78 + .44 * fbm(x * .02, z * .02, 4, seed + 3)) : 0; }, m = Math.max(0, ...peaks.map(p => mt(...p)));
    let up = 0; for (const [cx, cz, R, H] of rises) { const d = Math.hypot(x - cx, z - cz) / R; if (d < 1) up = Math.max(up, H * (1 - smooth(.5, 1, d))); }
    let y = 1.2 + smooth(8, 70, edge) * (3.4 + hills) + Math.max(m, up); y = terrace(Math.max(0, y), .60) * smooth(4, 26, edge) + (1 - smooth(4, 26, edge)) * lerp(-13, 1.6, smooth(-46, 20, edge));
    for (const [cx, cz, R] of islets) { const d = Math.hypot(x - cx, z - cz) + 7 * Math.sin(Math.atan2(z - cz, x - cx) * 3 + cx); if (d < R * 1.7) y = Math.max(y, lerp(3.17, -9, smooth(R * .5, R * 1.6, d))); }
    h[id(i, j)] = y;
  }
  const near = (p, x, z) => { let b = 1e9, t = 0, acc = 0; for (let k = 0; k + 1 < p.length; k++) { const [ax, az] = p[k], [bx, bz] = p[k + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), u = clamp(((x - ax) * dx + (z - az) * dz) / (L * L)), d = Math.hypot(x - ax - dx * u, z - az - dz * u); if (d < b) { b = d; t = acc + u * L; } acc += L; } return [b, t]; };
  const span = (pts, w) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [x0 - w, z0 - w, x1 + w, z1 + w]; };
  const each = (b, f) => { for (let j = Math.max(0, Math.floor((b[1] + HALF) / STEP)); j <= Math.min(N - 1, Math.ceil((b[3] + HALF) / STEP)); j++) for (let i = Math.max(0, Math.floor((b[0] + HALF) / STEP)); i <= Math.min(N - 1, Math.ceil((b[2] + HALF) / STEP)); i++) f(i * STEP - HALF, j * STEP - HALF, id(i, j)); };
  for (const p of pads) each([p.x0 - 26, p.z0 - 26, p.x1 + 26, p.z1 + 26], (x, z, k) => { const d = Math.hypot(Math.max(p.x0 - x, x - p.x1, 0), Math.max(p.z0 - z, z - p.z1, 0)), rise = Math.abs(h[k] - p.y), w = 1 - smooth(2.2, 6 + rise * 1.35, d); h[k] = lerp(h[k], p.y, w); });
  // roads cut gentle grades between their end heights
  for (const r of paths) {
    const P = r.pts, S = P.map(([x, z]) => F.height(x, z)); let acc = 0; const L = P.map((p, k) => k ? acc += Math.hypot(p[0] - P[k - 1][0], p[1] - P[k - 1][1]) : 0);
    // sample and smooth the profile along the road
    const n = Math.ceil(acc / 4) + 1, prof = new Float32Array(n), pos = s => { let k = 1; while (k < P.length - 1 && L[k] < s) k++; const u = clamp((s - L[k - 1]) / (L[k] - L[k - 1] || 1)); return [lerp(P[k - 1][0], P[k][0], u), lerp(P[k - 1][1], P[k][1], u)]; };
    for (let q = 0; q < n; q++) { const [x, z] = pos(q * 4); prof[q] = Math.max(F.height(x, z), 1.5); } const g = r.grade ?? .22; for (let it = 0; it < 3; it++) { for (let q = 1; q < n; q++) prof[q] = clamp(prof[q], prof[q - 1] - 4 * g, prof[q - 1] + 4 * g); for (let q = n - 2; q >= 0; q--) prof[q] = clamp(prof[q], prof[q + 1] - 4 * g, prof[q + 1] + 4 * g); }
    for (let it = 0; it < 4; it++) for (let q = 1; q < n - 1; q++) prof[q] = (prof[q - 1] + prof[q] * 2 + prof[q + 1]) / 4;
    // bridges are level: hold one height over the span and grade the approaches to meet it
    if (r.bridge) { const lo = Math.max(1, Math.floor(r.bridge[0] / 4) - 1), hi = Math.min(n - 2, Math.ceil(r.bridge[1] / 4) + 1), H = Math.max(2.8, (prof[lo] + prof[hi]) / 2); for (let q = lo; q <= hi; q++) prof[q] = H; for (let q = lo - 1; q >= 0; q--) prof[q] = clamp(prof[q], prof[q + 1] - 4 * g, prof[q + 1] + 4 * g); for (let q = hi + 1; q < n; q++) prof[q] = clamp(prof[q], prof[q - 1] - 4 * g, prof[q - 1] + 4 * g); }
    r.height = s => { const u = clamp(s / 4, 0, n - 1.001), i = u | 0; return lerp(prof[i], prof[i + 1], u - i); }; r.length = acc; r.pos = pos; void S;
    each(span(P, r.w + 14), (x, z, k) => { const [d, t] = near(P, x, z); if (d > r.w + 14) return; if (r.bridge && t > r.bridge[0] && t < r.bridge[1]) { const lim = r.height(t) - .5; if (h[k] > lim) h[k] = lerp(h[k], lim, 1 - smooth(5.5, 11, d)); return; } const ry = r.height(t), bank = r.w / 2 + 1.5 + Math.abs(h[k] - ry) * 1.5, w = 1 - smooth(r.w / 2 + .8, Math.min(bank, r.w + 13), d); if (pads.some(p => x > p.x0 - 1 && x < p.x1 + 1 && z > p.z0 - 1 && z < p.z1 + 1)) return; h[k] = lerp(h[k], ry, w); });
  }
  for (const rv of rivers) each(span(rv.pts, 40), (x, z, k) => { const [d, t] = near(rv.pts, x, z), w = rv.w + 3 * Math.sin(t * .05); if (d > w + 26) return; const bed = lerp(-2.6, -1.0, smooth(0, w * .8, d)); h[k] = Math.min(h[k], lerp(bed, h[k], smooth(w * .75, w * .75 + 3 + Math.max(0, h[k]) * 1.25, d))); });
  for (const l of lakes) each([l.x - l.r - 30, l.z - l.r - 30, l.x + l.r + 30, l.z + l.r + 30], (x, z, k) => { const a = Math.atan2(z - l.z, x - l.x), R = l.r * (1 + .12 * Math.sin(a * 3) + .07 * Math.sin(a * 5 + 1)), d = Math.hypot(x - l.x, z - l.z); if (d > R + 28) return; h[k] = Math.min(h[k], lerp(-3.2 * (1 - (d / R) ** 2) - .5, h[k], smooth(R * .86, R + 3 + Math.max(0, h[k]) * 1.1, d))); });
  // masks: R dirt, G sand, B rock, A asphalt  |  R snow, G field, B paving, A tone
  const M = F.mask, M2 = F.mask2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * STEP - HALF, z = j * STEP - HALF, k = id(i, j); if (x * x + z * z > limit * limit) { M[k * 4 + 1] = 255; continue; } const y = h[k], sl = Math.hypot(F.at(i + 1, j) - F.at(i - 1, j), F.at(i, j + 1) - F.at(i, j - 1)) / (2 * STEP), n = fbm(x * .05, z * .05, 3, 3);
    M[k * 4 + 1] = 255 * (1 - smooth(1.7, 2.7, y + (n - .5) * 1.6)); M[k * 4 + 2] = 255 * smooth(.72, 1.05, sl + (n - .5) * .3); M[k * 4] = 255 * Math.max(M[k * 4] / 255, smooth(.36, .6, sl + (n - .5) * .3) * .75, smooth(.70, .78, n) * .55); M2[k * 4] = 255 * smooth(33, 41, y + (n - .5) * 10); M2[k * 4 + 3] = 255 * fbm(x * .018, z * .018, 4, 8);
  }
  for (const r of paths) each(span(r.pts, r.w + 4), (x, z, k) => { const [d] = near(r.pts, x, z), w = 1 - smooth(r.w / 2 - .6, r.w / 2 + .9, d); if (w <= 0) return; const c = r.kind === 'road' ? 3 : 0; M[k * 4 + c] = Math.max(M[k * 4 + c], w * 255); if (r.kind === 'road') { M[k * 4 + 2] *= 1 - w; M[k * 4 + 1] *= 1 - w; } });
}

function maskTexture(d) { const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
export function heightTexture(F) { const t = new THREE.DataTexture(F.h, N, N, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }

/** shared by the ground and the grass blades so both always match */
export const GRASS_GLSL = `uniform vec3 uG[6];vec3 grassCol(float tone,float h){vec3 c=mix(uG[0],uG[1],smoothstep(.34,.68,tone));return c*(.93+.14*h);}`;
/** the ground colours of a season as shader values */
export const groundColors = L => ({ uG: { value: L.ground.map(c => new THREE.Color(c)) }, uCover: { value: new THREE.Color(L.cover?.[0] || '#f1f7ff') }, uSnow: { value: L.cover?.[1] || 0 } });
/** one flat colour per terrain triangle; roads and paving keep clean edges */
export function terrainMaterial(F) {
  F.maskTex = maskTexture(F.mask); F.mask2Tex = maskTexture(F.mask2); const m = new THREE.MeshLambertMaterial({ flatShading: true }), k = STEP.toFixed(1), still = F.look.still;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uM: { value: F.maskTex }, uM2: { value: F.mask2Tex }, uT: U.time }, groundColors(F.look));
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uM,uM2;uniform float uSnow,uT;uniform vec3 uCover;varying vec3 vW;vec3 glo=vec3(0.);float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}${GRASS_GLSL}`)
      .replace('#include <color_fragment>', `
        vec2 g=(vW.xz+${HALF.toFixed(1)})/${k},i=floor(g),f=g-i;float up=step(1.,f.x+f.y);vec2 ce=i+mix(vec2(.333),vec2(.667),up);vec2 mu=(ce+.5)/${N.toFixed(1)},mf=(g+.5)/${N.toFixed(1)};
        vec4 a=texture2D(uM,mu),b=texture2D(uM2,mu),a2=texture2D(uM,mf),b2=texture2D(uM2,mf);float h=hs(i*2.+up),h2=hs(i+31.7);vec3 wn=normalize(cross(dFdx(vW),dFdy(vW)));
        vec3 gr=grassCol(b.a,h),dirt=uG[3]*(.91+.18*h),sand=uG[2]*(.95+.1*h),rock=uG[4]*(.86+.28*h)*mix(vec3(1.12,1.,.88),vec3(1.),smoothstep(8.,40.,vW.y)),snow=vec3(.86,.92,.99)*(.95+.07*h),cov=uCover*(.95+.07*h);
        float ridge=step(.5,fract(vW.x*.42));vec3 field=uG[5]*mix(.86,1.12,ridge)*(.94+.1*h);
        gr=mix(gr,cov,uSnow);sand=mix(sand,cov*vec3(.98,.98,.97),uSnow*.8);field=mix(field,cov*mix(.9,1.,ridge),uSnow*.85);dirt=mix(dirt,mix(dirt,cov,.86),uSnow);
        vec3 c=mix(gr,field,step(.5,b.g));c=mix(c,dirt,step(.5,a.r+(h2-.5)*.3));c=mix(c,sand,step(.46,a.g));c=mix(c,rock,step(.45,a.b+(h2-.5)*.25));c=mix(c,cov,step(.62,wn.y)*step(.45,a.b)*.9*uSnow);c=mix(c,snow,step(.5,b.r-a.b*.35+(h2-.5)*.2));
        vec2 pv=abs(fract(vW.xz*.5)-.5);float joint=smoothstep(.47,.485,max(pv.x,pv.y));vec2 pc=floor(vW.xz*.5);c=mix(c,vec3(.55,.53,.50)*(.93+.12*hs(pc))*(1.-joint*.18),smoothstep(.46,.54,b2.b));c=mix(c,mix(vec3(.115,.125,.15),vec3(.135,.145,.17),h),smoothstep(.46,.54,a2.a));
        STILL
        c*=mix(1.,.72,smoothstep(.7,.05,vW.y)*(1.-uSnow*.8));diffuseColor.rgb=c;`.replace('STILL', still === 'ice' ? 'if(vW.y<.06&&vW.y>-.3&&a.g<.4){vec2 q=floor(vW.xz*.35+vec2(floor(vW.z*.35)*.5,0.));c=mix(vec3(.42,.70,.88),vec3(.66,.86,.97),hs(q+up));}' : still === 'lava' ? `if(vW.y<.06&&vW.y>-.3&&a.g<.4){vec2 q=vW.xz*.34,n=floor(q),r=fract(q);float d1=9.,d2=9.;vec2 id=n;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(float(x),float(y));float d=length(o+.15+.7*vec2(hs(n+o),hs(n+o+9.7))-r);if(d<d1){d2=d1;d1=d;id=n+o;}else d2=min(d2,d);}float e=1.-smoothstep(.02,.16,d2-d1);c=mix(vec3(.055,.045,.055),vec3(.13,.10,.11),hs(id));glo=mix(vec3(1.1,.17,.015),vec3(1.7,.62,.07),e*e)*e*(.8+.25*sin(uT*1.3+hs(id)*6.283));}` : ''))
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=glo;');
  };
  m.customProgramCacheKey = () => 'ground' + still; return m;
}
const ONE = new THREE.Matrix4();
/** land that lies under a map from a file is never drawn */
const covered = (F, i, j, st) => { for (let b = 0; b <= st; b++) for (let a = 0; a <= st; a++) if (!F.hide[id(Math.min(N - 1, i + a), Math.min(N - 1, j + b))]) return false; return true; };
/** chunked terrain with two levels of detail and skirts */
export class TerrainMesh {
  constructor(F, scene) {
    // the whole ground is one draw call: every chunk in both levels of detail lives in one buffer
    this.group = new THREE.Group(); this.chunks = []; const mat = terrainMaterial(F), C = 25, geos = [];            // 25 quads = 50 m per chunk
    for (let cj = 0; cj < (N - 1) / C; cj++) for (let ci = 0; ci < (N - 1) / C; ci++) {
      const off = c => Math.max(0, Math.abs((c + .5) * C * STEP - HALF) - C); if (Math.hypot(off(ci), off(cj)) > F.limit) continue;   // deep sea all over: nobody ever sees the bottom
      const lod = []; for (const st of [1, 5]) lod.push(this.build(F, ci * C, cj * C, C, st));
      if (!lod[0].index.count) { lod.forEach(g => g.dispose()); continue; } const s = lod[0].boundingSphere; this.chunks.push({ cx: (ci + .5) * C * STEP - HALF, cz: (cj + .5) * C * STEP - HALF, l: 0, sx: s.center.x, sy: s.center.y, sz: s.center.z, sr: s.radius + 3 }); geos.push(lod);
    }
    let v = 0, n = 0; for (const l of geos.flat()) { v += l.attributes.position.count; n += l.index.count; } const m = this.mesh = new THREE.BatchedMesh(this.chunks.length, v, n, mat); m.sortObjects = false; m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 1;
    geos.forEach((l, i) => { const c = this.chunks[i], q = l.map(g => m.addGeometry(g)); l.forEach(g => g.dispose()); c.lod = q; const id = m.addInstance(q[0]); m.setMatrixAt(id, ONE); c.items = [{ ...c, id, g: q[0], vis: true }]; }); this.order = [...this.chunks]; this.cull = cullable(m, () => this.order); for (const c of this.chunks) this.cull.put(c.items[0], this.chunks.length); this.group.add(m); scene.add(this.group);
  }
  build(F, i0, j0, C, st) {
    const n = C / st + 1, pos = [], nor = [], idx = [], nm = (i, j) => { const x = F.at(i - 1, j) - F.at(i + 1, j), z = F.at(i, j - 1) - F.at(i, j + 1), L = Math.hypot(x, 2 * STEP, z); return [x / L, 2 * STEP / L, z / L]; };
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const i = i0 + a * st, j = j0 + b * st; pos.push(i * STEP - HALF, F.at(i, j), j * STEP - HALF); nor.push(...nm(i, j)); }
    for (let b = 0; b < n - 1; b++) for (let a = 0; a < n - 1; a++) { const k = b * n + a, x = (i0 + a * st) * STEP - HALF + 1, z = (j0 + b * st) * STEP - HALF + 1; if (F.hide && covered(F, i0 + a * st, j0 + b * st, st)) continue; if (st === 1 && F.holes.has(Math.floor((x + HALF) / 4) * 1000 + Math.floor((z + HALF) / 4))) continue; idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
    // coarse chunks hang a strip below their edge that closes the gap to a finer neighbour. it stands a little inside, so it never fights with the ground for the same pixels
    const skirt = (list, dx, dz) => { const s = pos.length / 3, m = list.length; for (const y of [.12, 2.6]) for (const k of list) { pos.push(pos[k * 3] + dx * .4, pos[k * 3 + 1] - y, pos[k * 3 + 2] + dz * .4); nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]); } for (let q = 0; q < m - 1; q++) idx.push(s + q, s + q + 1, s + m + q, s + q + 1, s + m + q + 1, s + m + q); };
    if (st > 1) { const R = [...Array(n).keys()]; skirt(R.slice().reverse(), 0, 1); skirt(R.map(k => (n - 1) * n + k), 0, -1); skirt(R.map(k => k * n), 1, 0); skirt(R.slice().reverse().map(k => k * n + n - 1), -1, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
  }
  update(x, z, far = 170) {
    if (Math.hypot(x - this.x, z - this.z) < 5 && far === this.far) return; this.x = x; this.z = z; this.far = far;
    for (const c of this.chunks) { const l = Math.max(Math.abs(c.cx - x), Math.abs(c.cz - z)) > far ? 1 : 0; c.d = Math.hypot(c.cx - x, c.cz - z); if (l !== c.l) { c.l = l; c.items[0].g = c.lod[l]; this.mesh.setGeometryIdAt(c.items[0].id, c.lod[l]); this.cull.put(c.items[0], this.chunks.length); } } this.order.sort((a, b) => a.d - b.d); this.cull.dirty = true;
  }
  dispose() { this.mesh.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.group.removeFromParent(); }
}

const NOISE = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
/** faceted sea: every triangle of a drifting grid tilts on its own and catches the sky */
export function makeWater(F) {
  const g = new THREE.PlaneGeometry(3200, 3200, 1, 1).rotateX(-Math.PI / 2), ht = heightTexture(F);
  const m = new THREE.ShaderMaterial({
    transparent: true, uniforms: { t: U.time, hT: { value: ht }, sun: U.sunDir, top: U.skyTop, hor: U.skyHor, fogC: { value: new THREE.Color() }, fogD: { value: 0 }, cA: { value: new THREE.Color(F.look.water[0]) }, cB: { value: new THREE.Color(F.look.water[1]) } },
    vertexShader: 'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader: `uniform sampler2D hT;uniform float t,fogD;uniform vec3 sun,top,hor,fogC,cA,cB;varying vec3 p;float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float hh(vec2 q){vec2 u=(q+${HALF.toFixed(1)})/${STEP.toFixed(1)};if(u.x<0.||u.y<0.||u.x>${(N - 1).toFixed(1)}||u.y>${(N - 1).toFixed(1)})return -14.;vec2 i=floor(u),f=u-i;ivec2 k=ivec2(i);float a=texelFetch(hT,k,0).r,b=texelFetch(hT,min(k+ivec2(1,0),${N - 1}),0).r,c=texelFetch(hT,min(k+ivec2(0,1),${N - 1}),0).r,d=texelFetch(hT,min(k+ivec2(1,1),${N - 1}),0).r;return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
      float wh(vec2 q){return sin(t*1.1+h2(q)*6.283)+.5*sin(t*.7+q.x*.9+q.y*.5);}
      void main(){vec3 V=normalize(cameraPosition-p);float dist=length(cameraPosition-p),S=dist<260.?3.2:9.6;vec2 g=p.xz/S;g.x+=g.y*.5;vec2 i=floor(g),f=g-i;float up=step(1.,f.x+f.y);vec2 A=up>.5?i+1.:i,B=i+vec2(1.,0.),C=i+vec2(0.,1.);float ha=wh(A),hb=wh(B),hc=wh(C),s=up>.5?-1.:1.;vec2 gr=vec2((hb-ha)*s,(hc-ha)*s)*.055;vec3 N=normalize(vec3(-gr.x,1.,-gr.y+gr.x*.5));
        vec2 ce=(A+B+C)/3.;ce.x-=ce.y*.5;ce*=S;float dep=p.y-hh(p.xz),dc=p.y-hh(ce),d=1.-exp(-max(dc,0.)*.36);vec3 col=mix(cA,cB,floor(d*5.+.5)/5.);
        vec3 R=reflect(-V,N);R.y=abs(R.y);float fr=.04+.96*pow(1.-max(dot(N,V),0.),4.);col=mix(col,mix(hor,top,pow(R.y,.6)),fr*.62);col*=.93+.14*h2(i*2.+up);col+=vec3(1.,.95,.8)*pow(max(dot(R,sun),0.),90.)*.9;
        float edge=dep*1.3-sin(t*.9+h2(i)*6.)*.12;float foam=1.-step(.34,edge);col=mix(col,vec3(1.),foam*.85);float al=max(mix(.55,.97,d),foam);float fo=1.-exp(-fogD*fogD*dist*dist);col=mix(col,fogC,fo);gl_FragColor=vec4(col,clamp(al,0.,1.)*smoothstep(-.02,.03,dep));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(g, m); o.renderOrder = 2; o.frustumCulled = false; o.userData.dispose = () => { g.dispose(); m.dispose(); ht.dispose(); }; o.userData.heightTex = ht; return o;
}
/** drifting low-poly clouds, one draw call */
export function makeClouds(night = 0, n = 26) {
  const l = new Lowpoly(77), k = (x, y) => col(y > .1 ? '#ffffff' : '#d3e4f7'); l.blob(0, 0, 0, 1, k, { detail: 1, sy: .5, flat: -.35, bump: .1 }); l.blob(1.05, -.02, .2, .72, k, { detail: 1, sy: .5, flat: -.35, bump: .1 }); l.blob(-1.0, -.04, -.15, .78, k, { detail: 1, sy: .46, flat: -.35, bump: .1 }); l.blob(.2, .3, -.2, .62, k, { detail: 1, sy: .6, bump: .1 });
  const m = new THREE.InstancedMesh(l.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, emissive: night > .5 ? '#5a5aa0' : '#8fb4dd', emissiveIntensity: .42, color: new THREE.Color('#ffffff').lerp(new THREE.Color('#7f7fc0'), night) }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), R = rng(12), at = [];
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R() * .4, r = R.range(260, 860); at.push([Math.cos(a) * r, R.range(170, 260), Math.sin(a) * r, R.range(22, 58), R() * 6.283]); }
  m.frustumCulled = false; m.userData.move = (t, cx, cz) => { at.forEach(([x, y, z, s, a], i) => { const u = ((x + t * 2.2 - cx * .25 + 950) % 1900 + 1900) % 1900 - 950; m.setMatrixAt(i, M.compose(new THREE.Vector3(u + cx, y, z + cz * .75), q.setFromAxisAngle(Y, a), new THREE.Vector3(s, s, s))); }); m.instanceMatrix.needsUpdate = true; }; m.userData.move(0, 0, 0); return m;
}
export function makeSky(kind = 'day') {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: U.time, sun: U.sunDir, top: U.skyTop, hor: U.skyHor, night: U.night },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 q=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=q.xyww;}',
    fragmentShader: kind === 'space' ? `uniform float t;varying vec3 d;${NOISE}
      float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z);}
      float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p.yzx*2.03+7.;a*=.5;}return s;}
      void main(){vec3 v=normalize(d);vec3 b=abs(v);vec2 u=b.x>b.y&&b.x>b.z?v.yz/b.x:b.y>b.z?v.xz/b.y+9.:v.xy/b.z+23.;float n=fb(v*1.9+t*.005+3.),m=fb(v*2.6-t*.004+n*1.4+11.);vec3 c=mix(vec3(.030,.018,.085),vec3(.012,.012,.030),smoothstep(-.3,.7,v.y));float r1=1.-abs(2.*fb(v*1.3+n*.8+2.)-1.);c+=vec3(.30,.10,.46)*smoothstep(.40,.80,n)*(.6+.8*m);c+=vec3(.06,.20,.24)*smoothstep(.52,.86,m)*.7;c+=vec3(.95,.62,1.05)*pow(r1,14.)*smoothstep(.35,.7,n)*.55;c+=vec3(.42,.06,.12)*smoothstep(.62,.95,n*m*2.4)*.5;
      for(int i=0;i<2;i++){vec2 q=u*(60.+float(i)*70.),k=floor(q);float r=h2(k);vec2 o=fract(q)-.5-(vec2(h2(k+3.),h2(k+7.))-.5)*.7;float tw=.6+.4*sin(t*2.+r*50.);c+=step(.93,r)*smoothstep(.10,.0,length(o))*tw*vec3(.9,.95,1.2)*1.6;}gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` : `uniform float t,night;uniform vec3 sun,top,hor;varying vec3 d;${NOISE}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.),D=1.-night;vec3 c=mix(hor,top,pow(y,.6));c=mix(c,mix(hor*1.25,vec3(1.,.96,.86),D),pow(1.-y,9.)*.42);float s=max(dot(v,sun),0.);c+=D*(vec3(1.,.82,.5)*pow(s,8.)*.18+vec3(1.,.95,.78)*smoothstep(.9988,.9991,s)*2.2+vec3(1.,.9,.6)*smoothstep(.9965,.9968,s)*.14);
      if(night>0.){vec3 X=normalize(cross(sun,vec3(0.,1.,0.))),Y=cross(X,sun);vec2 q=vec2(dot(v,X),dot(v,Y))*62.;float m=smoothstep(.9979,.99805,s),cr=.82+.18*step(.45,ns(q*2.1+3.));c=mix(c,vec3(.93,.93,1.)*cr,m*night);c+=vec3(.45,.5,.9)*pow(s,60.)*.35*night;vec3 b=abs(v);vec2 u=b.x>b.y&&b.x>b.z?v.yz/b.x:b.y>b.z?v.xz/b.y+9.:v.xy/b.z+23.;for(int i=0;i<2;i++){vec2 p=u*(46.+float(i)*50.),k=floor(p);float r=h2(k);vec2 o=fract(p)-.5-(vec2(h2(k+3.),h2(k+7.))-.5)*.7;c+=step(.90,r)*smoothstep(.11,.0,length(o))*(.6+.4*sin(t*2.+r*50.))*vec3(.9,.95,1.2)*night*smoothstep(.03,.3,v.y)*(1.-m);}}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m); o.frustumCulled = false; o.renderOrder = 9; return o;   // last, so only the pixels that show the sky are worked out
}
