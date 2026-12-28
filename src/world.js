// Owns everything static in a match: terrain, sky, water, grass, structures, props, lights and the map image.
import * as THREE from '../vendor/three/three.module.js';
import { geo } from './assets.js';
import { Batch, matrixAt } from './batch.js';
import { Physics } from './physics.js';
import { Structures } from './building.js';
import { Props } from './props.js';
import { HeightField, TerrainMesh, shapeIsland, terrace, makeWater, makeSky, makeClouds, GRASS_GLSL, groundColors, N, STEP } from './terrain.js';
import { terrainSpec, buildIsland, paintGround, PLACES } from './island.js';
import * as Small from './reload.js';
import { buildArena, buildField, buildRange, paintField } from './arena.js';
import { decorate, freeze, iceAt } from './decor.js';
import { LOOKS, islandKey } from './seasons.js';
import { detailMaterial, U } from './materials.js';
import { HALF, TILE, STOREY } from './config.js';
import { furnish, isOwn, ownMap } from './ownmap.js';
import { smooth, fbm, clamp, lerp, rng } from './util.js';

const cache = {}, SPAN = { island: 1000, reload: 430, range: 200, field: 104 };
let solidMat;
function batchNames() {
  const skip = /^(w_|p_|b_|g_|i_|a_|m_|v_|h_|ghost_|pane_)/; return [...Object.keys(geo).filter(n => !skip.test(n)), ...['Body', 'Accent', 'Lid'].flatMap(p => ['c_chest_' + p, 'c_ammo_' + p, 'c_gift_' + p]).filter(n => geo[n])].filter((n, i, a) => a.indexOf(n) === i);
}

export class World {
  /** o.season: a season from src/seasons.js that is built onto the island, o.headless skips everything that is only looked at (server) */
  constructor(renderer, scene, kind, quality, o = {}) {
    const own = this.own = isOwn(kind) ? ownMap(kind) : null, id = kind; if (isOwn(kind)) { if (!own) throw new Error('the map is not loaded'); kind = 'custom'; }
    this.season = kind === 'island' && o.season || null; const K = this.look = own?.look || this.season?.look || LOOKS.regular; this.icy = K.still === 'ice'; this.key = kind === 'island' ? islandKey(this.season) : id; this.headless = !!o.headless; this.landmark = null; U.snow.value = K.cover?.[1] || 0; U.cover.value.set(K.cover?.[0] || '#f1f7ff'); U.night.value = K.night; U.leafK.value = K.leaf?.[2] || 0; if (K.leaf) { U.leafA.value.set(K.leaf[0]); U.leafB.value.set(K.leaf[1]); } U.skyTop.value.set(K.sky[0]); U.skyHor.value.set(K.sky[1]); this.vans = []; this.pads = []; this.kind = kind; this.scene = scene; this.renderer = renderer; this.quality = quality; this.actors = []; this.spots = []; this.maxLevel = 22; this.time = 0; this.root = new THREE.Group(); scene.add(this.root);
    solidMat ??= detailMaterial({ snow: true }); this.physics = new Physics(); const land = kind !== 'arena' && kind !== 'box'; this.clock = 0;
    if (own) for (const k in cache) if (/^(terrain:|map)custom:/.test(k) && cache[k].own !== own) { cache[k].dispose?.(); delete cache[k]; }
    if (land) { this.field = this.land(kind); this.physics.height = (x, z) => this.field.height(x, z); this.physics.waterY = 0; } else this.physics.height = () => -40;
    this.heightAt = own ? own.heightAt : land ? this.physics.height : () => 0; if (own) this.physics.mesh = own.mesh; const names = batchNames(); this.batch = new Batch(names, kind === 'island' ? 25000 : kind === 'reload' ? 14000 : own ? 9000 : 3200, solidMat, this.root); this.structures = new Structures(this); this.props = new Props(this); this.M = matrixAt;
    if (!this.headless) { this.sky = makeSky(land ? 'day' : 'space'); this.root.add(this.sky); this.lights(land); }
    if (own) furnish(this, own); else if (kind === 'island') { this.places = PLACES; buildIsland(this); if (K.decor) decorate(this, terrainSpec().lakes); } else if (kind === 'reload') { this.places = Small.PLACES; Small.buildReload(this); } else if (kind === 'range') buildRange(this); else if (kind === 'field') buildField(this); else buildArena(this, kind);
    if (this.headless) { this.map = null; return; }
    if (own?.view) this.root.add(own.view.group);
    if (land) { const key = 'terrain:' + this.key; this.terrain = cache[key] ??= new TerrainMesh(this.field, this.root); if (own) this.terrain.own = own; this.root.add(this.terrain.group); this.water = makeWater(this.field); this.root.add(this.water); this.clouds = makeClouds(K.night); this.root.add(this.clouds); this.grass = new Grass(this.field, this.water.userData.heightTex, quality.grass); this.root.add(this.grass.mesh); this.field.maskTex.needsUpdate = this.field.mask2Tex.needsUpdate = true; }
    this.setFog(land); this.map = this.drawMap();
  }
  land(kind) {
    if (this.own) return this.own.field; const id = this.key; if (cache[id]) return cache[id]; const F = cache[id] = new HeightField(); F.look = this.look;
    if (kind === 'island') { const s = terrainSpec(); shapeIsland(F, s); paintGround(F); if (this.look.still) freeze(F, s.lakes, s.rivers); for (const b of s.bunkers) F.holes.add((b.i + HALF / TILE) * 1000 + b.j + HALF / TILE); }
    else if (kind === 'reload') { shapeIsland(F, Small.terrainSpec(), 23); Small.paintReload(F); }
    else { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * STEP - HALF, z = j * STEP - HALF, r = Math.hypot(x, z), k = j * N + i, hill = smooth(78, 150, r) * (1 - smooth(170, 230, r)); F.h[k] = r > 260 ? -9 : 3.17 + hill * (10 + 22 * fbm(x * .02, z * .02, 3, 4)) - smooth(190, 250, r) * 14; const y = F.h[k]; F.mask[k * 4] = 255 * smooth(.62, .7, fbm(x * .06, z * .06, 3, 5)) * .7; F.mask[k * 4 + 1] = 255 * (1 - smooth(1.4, 2.6, y)); F.mask2[k * 4 + 3] = 255 * fbm(x * .02, z * .02, 3, 9); } if (kind === 'field') paintField(F); else { F.rect(2, -18, -4, 18, 3, 1, F.mask2); F.rect(2, -12, -30, 12, -22, 1, F.mask2); } }
    void terrace; return F;
  }
  lights(day) {
    this.sun = new THREE.DirectionalLight(day ? this.look.sun[0] : '#fff2e2', day ? this.look.sun[1] : 2.6); this.sun.castShadow = true; const s = this.sun.shadow, q = this.quality.shadow; s.mapSize.set(q, q); s.camera.near = 1; s.camera.far = 260; s.bias = -.0004; s.normalBias = .05; s.radius = 2.2; this.root.add(this.sun, this.sun.target); this.sunDir = day ? U.sunDir.value : new THREE.Vector3(.35, .9, .25).normalize(); this.shadowR = this.quality.shadowR; for (const k of ['left', 'bottom']) s.camera[k] = -this.shadowR; for (const k of ['right', 'top']) s.camera[k] = this.shadowR;
    this.hemi = new THREE.HemisphereLight(day ? this.look.hemi[0] : '#d8d4ff', day ? this.look.hemi[1] : '#8a7f9a', day ? this.look.hemi[2] : 2.1); this.root.add(this.hemi); if (!q) this.sun.castShadow = false;
    if (!day) for (const [x, z, c] of [[-24, -24, '#ff3fb4'], [24, 24, '#29d3ff'], [24, -24, '#7a5cff'], [-24, 24, '#3dffa8']]) { const p = new THREE.PointLight(c, this.kind === 'box' ? 16 : 200, 70, 1.6); p.position.set(x * (this.kind === 'box' ? .5 : 1), 9, z * (this.kind === 'box' ? .5 : 1)); this.root.add(p); }
  }
  /** change shadows and grass while the world is running */
  setQuality(q) { const s = this.sun.shadow; this.quality = q; this.sun.castShadow = !!q.shadow; if (q.shadow && s.mapSize.x !== q.shadow) { s.mapSize.set(q.shadow, q.shadow); s.map?.dispose(); s.map = null; } this.shadowR = q.shadowR; Object.assign(s.camera, { left: -q.shadowR, right: q.shadowR, top: q.shadowR, bottom: -q.shadowR }); s.camera.updateProjectionMatrix(); if (this.grass && this.grass.count !== q.grass) { this.grass.dispose(); this.grass.mesh.removeFromParent(); this.grass = new Grass(this.field, this.water.userData.heightTex, q.grass); this.root.add(this.grass.mesh); } }
  setFog(land) { if (land) { const c = new THREE.Color(this.look.fog), d = .00115 * this.look.haze; this.scene.fog = new THREE.FogExp2(c, d); this.water.material.uniforms.fogC.value.copy(c); this.water.material.uniforms.fogD.value = d; } else this.scene.fog = null; this.scene.background = null; }
  panel(x, y, z, side, tint) { const M = new THREE.Matrix4(), e = [[-Math.PI / 2, 0], [0, 0, Math.PI / 2], [Math.PI / 2, 0], [0, 0, -Math.PI / 2]][side]; M.makeRotationFromEuler(new THREE.Euler(e[0], 0, e[2] || 0)); M.setPosition(x, y, z); this.batch.add('arena_tile', M, { tint, range: 900 }); }
  truss(x, y, z, tint) { const M = new THREE.Matrix4().makeRotationZ(Math.PI / 2); M.setPosition(x, y, z); this.batch.add('truss', M, { tint, range: 900 }); }
  addTarget(x, y, z, yaw, move) { const p = this.props.add('target', x, y, z, yaw, {}); p.cols.push(this.physics.box(x, y + 1.5, z, .5, .5, .06, yaw, p, 'wood')); Object.assign(p, { target: true, move, x0: x, y0: y, z0: z, ph: this.targets.length * 1.7 % 6, down: 0, hp: 1 }); this.targets.push(p); }
  hitTarget(p) { if (p.down > 0) return false; p.down = 3.2; for (const c of p.cols) this.physics.remove(c); return true; }
  isIce(x, y, z) { return this.icy && y < .5 && iceAt(this.field, x, z); }
  /** on water that a season turned into ice or cooled lava */
  onStill(x, y, z) { return !!this.look.still && y < .5 && iceAt(this.field, x, z); }
  update(dt, cam, focus) {
    this.time += dt; U.time.value = this.time; this.structures.update(dt); this.props.update(dt); const k = this.quality.range; this.batch.update(focus.x, focus.z, k); this.sky.position.copy(cam.position); if (this.clouds) this.clouds.userData.move(this.time, cam.position.x, cam.position.z); if (this.terrain) this.terrain.update(focus.x, focus.z, 170 * k); if (this.water) this.water.position.set(cam.position.x, 0, cam.position.z); this.grass?.update(cam.position);
    // shadow camera follows in whole texels so edges do not crawl
    const R = this.shadowR, tx = 2 * R / (this.quality.shadow || 1024), f = _f.set(-Math.sin(cam.yaw || 0), 0, -Math.cos(cam.yaw || 0)).multiplyScalar(-R * .55).add(focus), L = this.sunDir; _r.set(L.z, 0, -L.x).normalize(); _u.crossVectors(L, _r); const a = Math.round(f.dot(_r) / tx) * tx, b = Math.round(f.dot(_u) / tx) * tx, c = f.dot(L); this.sun.target.position.set(0, 0, 0).addScaledVector(_r, a).addScaledVector(_u, b).addScaledVector(L, c); this.sun.position.copy(this.sun.target.position).addScaledVector(L, 130);
    this.aims(dt);
  }
  /** practice targets fold down when hit and some of them wander. their place follows the clock of the match, so it is the same on every screen */
  aims(dt) {
    if (this.targets) for (const p of this.targets) { if (p.down > 0) { p.down -= dt; if (p.down <= 0) for (const c of p.cols) this.physics.add(c); } const e = p.down > 0 ? smooth(0, .18, 3.2 - p.down) * (1 - smooth(3, 3.2, 3.2 - p.down)) : 0; if (p.move) p.x = p.x0 + Math.sin(this.clock * .9 + p.ph) * p.move; if (p.move || e || p.wasDown) { p.wasDown = !!e; this.batch.set(p.inst[0], _m.makeRotationFromEuler(_e.set(-e * 1.5, p.yaw, 0, 'YXZ')).setPosition(p.x, p.y, p.z)); if (p.move && p.down <= 0) for (const c of p.cols) { this.physics.remove(c); c.x = p.x; c.x0 = p.x - .5; c.x1 = p.x + .5; this.physics.add(c); } } }
  }
  /** surface under a point: used for footsteps and impacts */
  surface(x, y, z, ref) { if (ref) return ref.mat || 'stone'; if (!this.field) return 'metal'; const F = this.field; if (this.onStill(x, y, z)) return this.icy ? 'ice' : 'stone'; if (y < .15) return 'water'; if (F.get(3, x, z) > .5 || F.get(2, x, z, F.mask2) > .5) return 'concrete'; if (F.get(0, x, z, F.mask2) > .5) return 'snow'; if (F.get(2, x, z) > .5) return 'concrete'; if (this.icy) return 'snow'; if (F.get(1, x, z) > .5) return 'sand'; return F.get(0, x, z) > .5 ? 'dirt' : 'grass'; }
  drawMap() {
    const key = 'map' + this.key; if (cache[key]) return cache[key]; const S = this.kind === 'island' ? 640 : 512, rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, K = this.look, [G0, G1, SA, DI, RO, FI] = K.ground.map(rgb), [W0, W1] = K.water.map(rgb), CO = K.cover && rgb(K.cover[0]), ST = K.still === 'lava' ? [96, 46, 38] : [150, 208, 236], c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), span = this.mapSpan = this.own ? Math.min(1000, this.own.R * 2 + 60) : SPAN[this.kind] || (this.bounds || 30) * 2.2; c.span = span;
    if (this.field) { const im = g.createImageData(S, S), F = this.field; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = (i / S - .5) * span, z = (j / S - .5) * span, y = Math.max(-14, F.height(x, z)), k = (j * S + i) * 4; let r, G, b; if (y < 0) { const d = clamp(-y / 9); r = lerp(W0[0], W1[0], d) * .9; G = lerp(W0[1], W1[1], d) * .9; b = lerp(W0[2], W1[2], d) * .95; } else { const sh = clamp(1 + (F.height(x + 3, z + 3) - F.height(x - 3, z - 3)) * .07, .62, 1.3), t = F.get(3, x, z, F.mask2); r = lerp(G0[0], G1[0], t); G = lerp(G0[1], G1[1], t); b = lerp(G0[2], G1[2], t); const mix = (w, a, B, C) => { r += (a - r) * w; G += (B - G) * w; b += (C - b) * w; }; mix(F.get(1, x, z), ...SA); mix(F.get(2, x, z) * .8, ...RO); mix(F.get(0, x, z), ...DI); mix(F.get(1, x, z, F.mask2), ...FI); mix(F.get(2, x, z, F.mask2) * .9, 196, 192, 184); mix(F.get(0, x, z, F.mask2), 244, 249, 255); mix(F.get(3, x, z), 96, 101, 110); if (CO && !(y < .06)) mix(.88 * K.cover[1] * (1 - F.get(3, x, z)), ...CO); if (F.ice && iceAt(F, x, z)) mix(1, ...ST); r *= sh; G *= sh; b *= sh; } im.data[k] = r; im.data[k + 1] = G; im.data[k + 2] = b; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); } else { g.fillStyle = this.kind === 'box' ? '#2f6fe0' : '#2a2750'; g.fillRect(0, 0, S, S); g.strokeStyle = '#ffffff40'; const R = this.bounds; for (let t = -R; t <= R; t += 4) { const u = (t / span + .5) * S, a = (-R / span + .5) * S, b = (R / span + .5) * S; g.beginPath(); g.moveTo(u, a); g.lineTo(u, b); g.moveTo(a, u); g.lineTo(b, u); g.stroke(); } }
    const s = S / span; g.lineWidth = 1; for (const a of this.structures.pieces.values()) if (a.kind === 'slope' || (a.kind === 'floor' && a.geom === 'roof_flat')) { g.fillStyle = a.kind === 'slope' ? a.tint : a.top3 || '#e4e7ec'; g.fillRect((a.i * TILE / span + .5) * S, (a.j * TILE / span + .5) * S, 4 * s + .6, 4 * s + .6); } g.fillStyle = K.leaf?.[0] || '#3d8f32'; for (const p of this.props.list) if (['oak', 'elm', 'pine', 'fir', 'maple'].includes(p.n)) { g.beginPath(); g.arc((p.x / span + .5) * S, (p.z / span + .5) * S, 1.5, 0, 7); g.fill(); } if (this.own?.view) this.own.view.drawTop(this.renderer, g, S, span); c.own = this.own; return cache[key] = c;
  }
  /** the surface closest to a height. on a map of one's own there can be several above each other */
  near(x, z, y) { if (!this.own) return this.heightAt(x, z); const h = this.own.floors.near(x, z, y); return h === h ? h : this.heightAt(x, z); }
  placeAt(x, z) { let best = null, d = 1e9; for (const p of this.places || []) { const q = Math.hypot(p.x - x, p.z - z) - p.r; if (q < 0 && q < d) { d = q; best = p; } } return best; }
  dispose() { this.boardTex?.dispose(); this.boardGeo?.dispose(); this.boardMat?.dispose(); this.batch.dispose(); this.structures.dispose(); this.terrain?.group.removeFromParent(); this.own?.view?.group.removeFromParent(); this.water?.userData.dispose(); this.grass?.dispose(); this.sky?.geometry.dispose(); this.sky?.material.dispose(); this.sun?.shadow.map?.dispose(); this.sun?.dispose(); this.root.removeFromParent(); this.scene.fog = null; }
}
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();

/** chunky grass blades that wrap around the camera; height and density are read from the island's own textures on the GPU */
class Grass {
  constructor(F, ht, count) {
    this.count = count; this.R = 34; const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [], R = rng(3); for (let b = 0; b < 4; b++) { const a = b / 4 * 6.283 + R() * .5, r = .06 + R() * .16, x = Math.cos(a) * r, z = Math.sin(a) * r, w = .07 + R() * .04, h = .2 + R() * .2, t = a + 1.57, lean = .1 + R() * .14, o = pos.length / 3; pos.push(x - Math.cos(t) * w, 0, z - Math.sin(t) * w, x + Math.cos(t) * w, 0, z + Math.sin(t) * w, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean); idx.push(o, o + 1, o + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); const off = new Float32Array(count * 4); for (let i = 0; i < count; i++) { off[i * 4] = R() * this.R * 2; off[i * 4 + 1] = R() * this.R * 2; off[i * 4 + 2] = R(); off[i * 4 + 3] = R(); } g.setAttribute('aO', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); this.cam = { value: new THREE.Vector3() };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uC: this.cam, uT: U.time, uP: U.player, hT: { value: ht }, uM: { value: F.maskTex }, uM2: { value: F.mask2Tex } }, groundColors(F.look));
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aO;uniform vec3 uC,uP,uCover;uniform float uT,uSnow;uniform sampler2D hT,uM,uM2;varying vec3 vG;${GRASS_GLSL}float hh(vec2 q){vec2 u=(q+${HALF.toFixed(1)})/${STEP.toFixed(1)};vec2 i=floor(u),f=u-i;ivec2 k=ivec2(i);float a=texelFetch(hT,k,0).r,b=texelFetch(hT,k+ivec2(1,0),0).r,c=texelFetch(hT,k+ivec2(0,1),0).r,d=texelFetch(hT,k+ivec2(1,1),0).r;return f.x+f.y<=1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);}`)
        .replace('#include <begin_vertex>', `float RR=${this.R.toFixed(1)};vec2 w=mod(aO.xy-uC.xz,2.*RR)-RR+uC.xz;float d=length(w-uC.xz);vec2 mu=(w+${(HALF + STEP / 2).toFixed(1)})/${(N * STEP).toFixed(1)};vec4 a=texture2D(uM,mu),b=texture2D(uM2,mu);float y=hh(w);
          float k=step(max(max(a.r*1.15,a.g*1.6),max(a.b*1.5,max(a.a*2.,max(b.r*1.6,b.b*2.)))),.42+aO.z*.06)*step(1.9,y)*(1.-smoothstep(RR*.72,RR,d))*(.7+aO.w*.75);float field=step(.5,b.g);k*=mix(1.,1.9,field)*mix(1.,.7,uSnow);
          float an=aO.w*6.283;vec3 transformed=position*k;transformed.xz=mat2(cos(an),-sin(an),sin(an),cos(an))*transformed.xz;float t=position.y*position.y*3.;float gust=sin(uT*1.6+w.x*.18+w.y*.12)*.5+sin(uT*3.7+w.x*.9)*.18;transformed.x+=gust*t*.3*k;transformed.z+=gust*t*.16*k;
          vec2 pd=w-uP.xz;float pl=length(pd);if(abs(y-uP.y)<1.2)transformed.xz+=pd/max(pl,.01)*smoothstep(1.,.2,pl)*t*1.1;transformed+=vec3(w.x,y-.03,w.y);
          vG=grassCol(b.a,aO.z)*(.92+position.y*.95);vG=mix(vG,uG[5]*(.8+position.y*.9),field);vG=mix(vG,uCover*vec3(.93,.95,.99)*(.86+position.y*.35),uSnow*.85);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 nonPerturbedNormal=normal;');
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.visible = count > 0;
  }
  update(p) { this.cam.value.copy(p); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
export { STOREY };
