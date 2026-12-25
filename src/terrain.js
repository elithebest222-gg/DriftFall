// Island height field: terraced so flat ground sits on the 3.2 m building levels, plus surface masks, water and sky.
import * as THREE from 'three';
import { STOREY, WORLD, HALF } from './config.js';
import { clamp, lerp, smooth, fbm, noise2 } from './util.js';
import { tex } from './assets.js';
import { U, COTANGENT } from './materials.js';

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
export const terrace = (h, flat = .62) => { const t = h / STOREY, k = Math.floor(t), f = t - k; return (k + smooth(flat, 1, f)) * STOREY; };

/** pads: [{x0,z0,x1,z1,y}] flattened building plots; paths: [{pts,w,kind}] */
export function shapeIsland(F, pads, paths, rivers, lakes, seed = 5) {
  const h = F.h;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * STEP - HALF, z = j * STEP - HALF, r = Math.hypot(x * 1.0, z * 1.06) / HALF, a = Math.atan2(z, x);
    const coast = .80 + .075 * Math.sin(a * 3 + 1.3) + .05 * Math.sin(a * 5 + .4) + .035 * (fbm(x * .012 + 9, z * .012, 3, seed) - .5) * 2, edge = (coast - r) * HALF;    // metres inland
    const roll = fbm(x * .0075, z * .0075, 4, seed + 1), hills = Math.max(0, roll - .42) * 46;
    // northern mountain range, two peaks
    const mt = (cx, cz, R, H) => { const d = Math.hypot(x - cx, z - cz) / R; return d < 1 ? H * (1 - d) ** 1.35 * (.78 + .44 * fbm(x * .02, z * .02, 4, seed + 3)) : 0; }, m = Math.max(mt(-40, -215, 135, 78), mt(75, -235, 105, 58), mt(-140, -190, 85, 40), mt(215, 60, 60, 24));
    let y = 1.2 + smooth(8, 70, edge) * (3.4 + hills) + m; y = terrace(Math.max(0, y), .60) * smooth(4, 26, edge) + (1 - smooth(4, 26, edge)) * lerp(-13, 1.6, smooth(-46, 20, edge));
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
    const x = i * STEP - HALF, z = j * STEP - HALF, k = id(i, j), y = h[k], sl = Math.hypot(F.at(i + 1, j) - F.at(i - 1, j), F.at(i, j + 1) - F.at(i, j - 1)) / (2 * STEP), n = fbm(x * .05, z * .05, 3, 3);
    M[k * 4 + 1] = 255 * (1 - smooth(1.7, 2.7, y + (n - .5) * 1.6)); M[k * 4 + 2] = 255 * smooth(.72, 1.05, sl + (n - .5) * .3); M[k * 4] = 255 * Math.max(M[k * 4] / 255, smooth(.36, .6, sl + (n - .5) * .3) * .75, smooth(.70, .78, n) * .55); M2[k * 4] = 255 * smooth(33, 41, y + (n - .5) * 10); M2[k * 4 + 3] = 255 * fbm(x * .018, z * .018, 4, 8);
  }
  for (const r of paths) each(span(r.pts, r.w + 4), (x, z, k) => { const [d] = near(r.pts, x, z), w = 1 - smooth(r.w / 2 - .6, r.w / 2 + .9, d); if (w <= 0) return; const c = r.kind === 'road' ? 3 : 0; M[k * 4 + c] = Math.max(M[k * 4 + c], w * 255); if (r.kind === 'road') { M[k * 4 + 2] *= 1 - w; M[k * 4 + 1] *= 1 - w; } });
}

function maskTexture(d) { const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
export function heightTexture(F) { const t = new THREE.DataTexture(F.h, N, N, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }

export function terrainMaterial(F) {
  F.maskTex = maskTexture(F.mask); F.mask2Tex = maskTexture(F.mask2);
  const m = new THREE.MeshStandardMaterial({ roughness: .95 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uA: { value: tex.gndA }, uN: { value: tex.gndN }, uM: { value: F.maskTex }, uM2: { value: F.mask2Tex } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray;uniform sampler2DArray uA,uN;uniform sampler2D uM,uM2;varying vec3 vW;varying vec3 vWN;${COTANGENT}
      vec3 gN;float gR;vec3 lay(float l,vec2 u){vec3 a=texture(uA,vec3(u,l),3.2*smoothstep(22.,90.,length(vViewPosition))).rgb,b=texture(uA,vec3(mat2(.79,.61,-.61,.79)*u*.23+.37,l)).rgb;float fr=1.-.75*smoothstep(25.,110.,length(vViewPosition));return a*mix(vec3(1.),b/max(dot(b,vec3(.333)),.05)*(.55+dot(b,vec3(.333))*1.1),.35*fr);}`)
      .replace('#include <color_fragment>', `
        vec2 mu=(vW.xz+${HALF.toFixed(1)}+${(STEP / 2).toFixed(1)})/${(N * STEP).toFixed(1)};vec4 a=texture2D(uM,mu),b=texture2D(uM2,mu);vec2 u=vW.xz*.24;float far=smoothstep(30.,140.,length(vViewPosition));
        vec3 g=lay(0.,u*1.35);float tn=b.a;g*=mix(vec3(.66,.80,.56),vec3(.98,.90,.55),smoothstep(.36,.66,tn));g=mix(g,vec3(dot(g,vec3(.35,.5,.15)))*vec3(1.05,1.42,.42),far*.35);
        float ridge=smoothstep(.0,.35,sin(vW.x*2.1)*.5+.5);g=mix(g,mix(vec3(.72,.52,.16),vec3(.93,.76,.30),ridge)*(.7+.5*g.g),b.g);
        vec3 d=lay(1.,u);d=mix(d,vec3(dot(d,vec3(.4,.45,.15))),.32)*1.05;vec3 sa=lay(2.,u*.8),st=lay(5.,u);vec2 ru=abs(vWN.x)>abs(vWN.z)?vW.zy:vW.xy;vec3 rk=mix(lay(3.,ru*.17),lay(3.,u*.5),smoothstep(.62,.85,vWN.y));rk*=mix(vec3(1.05,.93,.80),vec3(1.),smoothstep(8.,40.,vW.y));vec3 sn=lay(4.,u*.6);
        vec3 c=mix(g,d,smoothstep(.25,.7,a.r+(g.g-.4)*.5));c=mix(c,sa,smoothstep(.3,.62,a.g));c=mix(c,rk,smoothstep(.35,.62,a.b+(d.r-.4)*.25));c=mix(c,sn,smoothstep(.35,.65,b.r-a.b*.45));
        vec2 pv=abs(fract(vW.xz*.5)-.5);float joint=smoothstep(.485,.5,max(pv.x,pv.y));c=mix(c,vec3(.50,.48,.44)*(.86+st.g*.5)*(1.-joint*.35),smoothstep(.4,.6,b.b));c=mix(c,st*vec3(1.02,1.03,1.08),smoothstep(.42,.58,a.a));
        float wet=smoothstep(1.1,.1,vW.y);c*=mix(1.,.62,wet);diffuseColor.rgb=c;gR=mix(.95,.45,wet*smoothstep(-.4,.4,vW.y));float l=a.a>.5?5.:b.r>.5?4.:a.b>.5?3.:a.g>.45?2.:a.r>.5?1.:0.;gN=texture(uN,vec3(l==3.?ru*.17:u*(l==0.?1.35:1.),l)).rgb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', 'normal=bumpN(normal,-vViewPosition,vW.xz*.24,gN,.55*(1.-far*.8));');
  };
  return m;
}
/** chunked terrain with three LODs and skirts */
export class TerrainMesh {
  constructor(F, scene) {
    this.group = new THREE.Group(); this.chunks = []; const mat = terrainMaterial(F), C = 25;            // 25 quads = 50 m per chunk
    for (let cj = 0; cj < (N - 1) / C; cj++) for (let ci = 0; ci < (N - 1) / C; ci++) {
      const lod = []; for (const st of [1, 5]) lod.push(this.build(F, ci * C, cj * C, C, st));
      const m = new THREE.Mesh(lod[0], mat); m.receiveShadow = true; m.castShadow = false; m.userData = { lod, cx: (ci + .5) * C * STEP - HALF, cz: (cj + .5) * C * STEP - HALF, l: 0 }; m.matrixAutoUpdate = false; this.group.add(m); this.chunks.push(m);
    }
    scene.add(this.group);
  }
  build(F, i0, j0, C, st) {
    const n = C / st + 1, pos = [], nor = [], idx = [], nm = (i, j) => { const x = F.at(i - 1, j) - F.at(i + 1, j), z = F.at(i, j - 1) - F.at(i, j + 1), L = Math.hypot(x, 2 * STEP, z); return [x / L, 2 * STEP / L, z / L]; };
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const i = i0 + a * st, j = j0 + b * st; pos.push(i * STEP - HALF, F.at(i, j), j * STEP - HALF); nor.push(...nm(i, j)); }
    for (let b = 0; b < n - 1; b++) for (let a = 0; a < n - 1; a++) { const k = b * n + a, x = (i0 + a * st) * STEP - HALF + 1, z = (j0 + b * st) * STEP - HALF + 1; if (st === 1 && F.holes.has(Math.floor((x + HALF) / 4) * 1000 + Math.floor((z + HALF) / 4))) continue; idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
    const skirt = (list) => { const s = pos.length / 3; for (const k of list) { pos.push(pos[k * 3], pos[k * 3 + 1] - 2.2, pos[k * 3 + 2]); nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]); } for (let q = 0; q < list.length - 1; q++) idx.push(list[q], list[q + 1], s + q, list[q + 1], s + q + 1, s + q); };
    const R = [...Array(n).keys()]; skirt(R.slice().reverse()); skirt(R.map(k => (n - 1) * n + k)); skirt(R.map(k => k * n)); skirt(R.slice().reverse().map(k => k * n + n - 1));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
  }
  update(x, z, far = 170) { for (const m of this.chunks) { const l = Math.max(Math.abs(m.userData.cx - x), Math.abs(m.userData.cz - z)) > far ? 1 : 0; if (l !== m.userData.l) { m.userData.l = l; m.geometry = m.userData.lod[l]; } } }
  dispose() { for (const m of this.chunks) m.userData.lod.forEach(g => g.dispose()); this.chunks[0]?.material.dispose(); this.group.removeFromParent(); }
}

const NOISE = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
export function makeWater(F) {
  const g = new THREE.PlaneGeometry(2600, 2600, 1, 1).rotateX(-Math.PI / 2), ht = heightTexture(F);
  const m = new THREE.ShaderMaterial({
    transparent: true, uniforms: { t: U.time, hT: { value: ht }, sun: U.sunDir, top: U.skyTop, hor: U.skyHor, fogC: { value: new THREE.Color() }, fogD: { value: 0 } },
    vertexShader: 'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader: `uniform sampler2D hT;uniform float t,fogD;uniform vec3 sun,top,hor,fogC;varying vec3 p;${NOISE}
      float hh(vec2 q){vec2 u=(q+${HALF.toFixed(1)})/${STEP.toFixed(1)};if(u.x<0.||u.y<0.||u.x>${(N - 1).toFixed(1)}||u.y>${(N - 1).toFixed(1)})return -14.;vec2 i=floor(u),f=u-i;ivec2 k=ivec2(i);float a=texelFetch(hT,k,0).r,b=texelFetch(hT,min(k+ivec2(1,0),${N - 1}),0).r,c=texelFetch(hT,min(k+ivec2(0,1),${N - 1}),0).r,d=texelFetch(hT,min(k+ivec2(1,1),${N - 1}),0).r;return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
      vec2 wv(vec2 q){float e=.15;float a=ns(q+t*.6)+.5*ns(q*2.3-t*.8),b=ns(q+vec2(e,0)+t*.6)+.5*ns((q+vec2(e,0))*2.3-t*.8),c=ns(q+vec2(0,e)+t*.6)+.5*ns((q+vec2(0,e))*2.3-t*.8);return vec2(a-b,a-c)/e;}
      void main(){vec3 V=normalize(cameraPosition-p);float dist=length(cameraPosition-p),dep=p.y-hh(p.xz),k=1./(1.+dist*.02);vec2 w=(wv(p.xz*.35)*.6+wv(p.xz*1.3)*.25)*k;vec3 N=normalize(vec3(w.x*.35,1.,w.y*.35));
        float d=1.-exp(-max(dep,0.)*.42);vec3 col=mix(vec3(.10,.62,.66),vec3(.012,.17,.42),d);float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);R.y=abs(R.y);vec3 sky=mix(hor,top,pow(R.y,.55));col=mix(col,sky,fr*.75);
        float sp=pow(max(dot(R,sun),0.),420.)*3.+pow(max(dot(R,sun),0.),60.)*.18;col+=vec3(1.,.95,.8)*sp;
        float nz=ns(p.xz*1.7+vec2(t*.25,-t*.2))*.6+ns(p.xz*4.1-t*.3)*.4,edge=dep*1.35-sin(t*.9+ns(p.xz*.15)*6.)*.22;float foam=smoothstep(.62,.25,edge)*smoothstep(.25,.6,nz+.18)+smoothstep(.06,.0,abs(edge-1.0-.4*nz))*.35*step(edge,1.6);foam+=smoothstep(.80,.9,ns(p.xz*.12+t*.05)*ns(p.xz*.9-t*.15)*1.6)*.35*k;
        col=mix(col,vec3(1.),clamp(foam,0.,1.)*.88);float al=mix(.42,.96,d)+fr*.3;al=max(al,clamp(foam,0.,1.));float f=1.-exp(-fogD*fogD*dist*dist);col=mix(col,fogC,f);gl_FragColor=vec4(col,clamp(al,0.,1.)*smoothstep(-.02,.05,dep));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(g, m); o.renderOrder = 2; o.frustumCulled = false; o.userData.dispose = () => { g.dispose(); m.dispose(); ht.dispose(); }; o.userData.heightTex = ht; return o;
}
export function makeSky(kind = 'day') {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { t: U.time, sun: U.sunDir, top: U.skyTop, hor: U.skyHor },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 q=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=q.xyww;}',
    fragmentShader: kind === 'space' ? `uniform float t;varying vec3 d;${NOISE}
      float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z);}
      float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p.yzx*2.03+7.;a*=.5;}return s;}
      void main(){vec3 v=normalize(d);vec3 b=abs(v);vec2 u=b.x>b.y&&b.x>b.z?v.yz/b.x:b.y>b.z?v.xz/b.y+9.:v.xy/b.z+23.;float n=fb(v*1.9+t*.005+3.),m=fb(v*2.6-t*.004+n*1.4+11.);vec3 c=vec3(.012,.009,.045);c+=vec3(.34,.05,.52)*smoothstep(.42,.78,n);c+=vec3(.02,.34,.52)*smoothstep(.46,.82,m)*.9;c+=vec3(.60,.12,.30)*smoothstep(.62,.95,n*m*2.4)*.7;
      for(int i=0;i<2;i++){vec2 q=u*(60.+float(i)*70.),k=floor(q);float r=h2(k);vec2 o=fract(q)-.5-(vec2(h2(k+3.),h2(k+7.))-.5)*.7;float tw=.6+.4*sin(t*2.+r*50.);c+=step(.93,r)*smoothstep(.10,.0,length(o))*tw*vec3(.9,.95,1.2)*1.6;}gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` : `uniform float t;uniform vec3 sun,top,hor;varying vec3 d;${NOISE}
      float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.;a*=.5;}return s;}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(y,.52));c=mix(c,vec3(1.,.97,.9),pow(1.-y,10.)*.35);float s=max(dot(v,sun),0.);c+=vec3(1.,.82,.5)*pow(s,7.)*.16+vec3(1.,.95,.8)*(smoothstep(.9994,.9997,s)*6.+pow(s,260.)*.8);
      if(v.y>.01){vec2 u=v.xz/(v.y+.14);vec2 p=u*1.25+t*.004;float n=fb(p),den=smoothstep(.50,.72,n+.05*fb(p*4.));float l=fb(p+sun.xz*.16);vec3 cl=mix(vec3(1.),vec3(.70,.79,.92),smoothstep(.0,.32,l-n+.16));c=mix(c,cl*1.04+vec3(1.,.8,.5)*pow(s,10.)*.25,den*smoothstep(.01,.16,v.y)*.94);float ci=smoothstep(.5,.9,fb(vec2(u.x*.5,u.y*2.4)+9.-t*.002));c=mix(c,vec3(1.),ci*.22*smoothstep(.05,.3,v.y));}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}
