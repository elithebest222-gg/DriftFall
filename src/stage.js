// The place behind the menus: a small night scene of its own, so the menu stays light even on slow computers.
// The regular island shows a camp at dusk, Winterfest a decorated tree with a toy train, every other season its landmark.
import * as THREE from '../vendor/three/three.module.js';
import { need } from './assets.js';
import { detailMaterial, U } from './materials.js';
import { MAT, col, model } from './lowpoly.js';

const SKY = `uniform float t,aur;uniform vec3 top,mid,hor,flr,near;varying vec3 d;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 v=normalize(d);float y=v.y,a=atan(v.x,-v.z);vec3 c=mix(hor,mid,smoothstep(0.,.10,y));c=mix(c,top,smoothstep(.07,.27,y));c+=vec3(.07,.02,.12)*ns(vec2(a*4.,y*14.)+7.)*smoothstep(.04,.2,y);
  for(int i=0;i<2;i++){float k=float(i),b=.022+.034*k+.014*sin(a*(3.4+k)+t*.05+k*2.)+.02*ns(vec2(a*6.+t*.03,k)),q=y-b,n=ns(vec2(a*(46.-12.*k)+sin(t*.2+a*5.),t*.16+k*9.)),ray=.12+.95*n*n+.25*ns(vec2(a*150.,t*.3)),s=smoothstep(-.012,.012,q)*exp(-max(q,0.)*(21.-k*4.))*ray*(.62+.38*sin(a*4.1+k*4.+t*.07));c+=aur*max(s,0.)*mix(vec3(.10,.78,.95),vec3(.42,.20,.95),clamp(q*10.+k*.2,0.,1.))*(1.35-.4*k);}
  if(y>0.){vec2 g=vec2(a*46.,y*60.),i=floor(g);float r=h1(i);vec2 f=fract(g)-.5-(vec2(h1(i+3.),h1(i+9.))-.5)*.6;c+=step(.9,r)*smoothstep(.13*r,.0,length(f))*(.6+.4*sin(t*(1.+r*3.)+r*90.))*smoothstep(.03,.15,y);}
  vec3 M=normalize(vec3(.345,.135,-1.));float m=dot(v,M),R=.99962;if(m>R){vec3 X=normalize(cross(M,vec3(0,1,0))),Y=cross(X,M);vec2 q=vec2(dot(v,X),dot(v,Y))*110.;float cr=ns(q+3.)*.6+ns(q*2.3)*.4;c=mix(c,mix(vec3(.62,.58,.50),vec3(.96,.92,.80),cr),smoothstep(R,R+.00003,m));}else c+=vec3(.9,.8,.6)*pow(max(m,0.),900.)*.35;
  float g=smoothstep(.008,-.05,y);c=mix(c,mix(flr,near,smoothstep(-.1,-.6,y)),g);gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;
let parts = null;
/** toy train, rails and plinth */
function build() {
  if (parts) return parts; const red = col('#d8303c'), dk = col('#1d2a4d'), gold = col('#ffc63a', 'metal'), grn = col('#1f8a57'), cream = col('#fff0d2'), steel = col('#8fa0bd', 'metal'), glow = col('#ffe08a', 'glow'), wood = col('#8a5a34', 'wood'), blue = col('#2a7fe0'), white = col('#e6ecfa'), pale = col('#bccbe8'), cyan = col('#6fe0ff', 'glow');
  const wheels = (l, L, n) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) l.cyl(s * .2, .1, (i / (n - 1) - .5) * L, .1, .05, 10, dk, { rz: Math.PI / 2 }); };
  const wag = (seed, body) => model(seed, l => { l.box(0, .2, 0, .42, .07, .86, dk); wheels(l, .56, 2); l.box(0, .17, .47, .06, .04, .12, steel); body(l); });
  return parts = {
    engine: model(1, l => { l.box(0, .2, 0, .42, .08, 1.02, dk); wheels(l, .7, 3); l.cyl(0, .43, .14, .19, .68, 12, red, { rx: Math.PI / 2 }); l.cyl(0, .43, .5, .2, .06, 12, gold, { rx: Math.PI / 2 }); l.cyl(0, .43, .54, .08, .05, 10, glow, { rx: Math.PI / 2 }); l.box(0, .52, -.34, .44, .56, .34, grn); l.box(0, .84, -.34, .54, .07, .46, red); for (const s of [-1, 1]) l.box(s * .225, .62, -.34, .012, .2, .2, glow); l.cyl(0, .72, .34, .055, .24, 8, dk, { r2: .09 }); l.cyl(0, .66, .06, .075, .12, 8, gold); l.frus(.05, .2, .46, .06, .4, .16, steel, { z: .6 }); }),
    gifts: wag(2, l => { l.box(0, .36, 0, .44, .26, .82, red); for (const s of [-1, 1]) l.box(s * .225, .36, 0, .02, .05, .84, gold); for (const [x, y, z, w, c, b] of [[-.08, .6, -.2, .24, blue, white], [.09, .58, .1, .2, white, red], [-.05, .61, .27, .22, gold, grn], [.05, .8, -.1, .17, grn, gold]]) { l.box(x, y, z, w, w, w, c, { ry: x * 4 }); l.box(x, y, z, w * 1.03, w * 1.03, w * .2, b, { ry: x * 4 }); } }),
    logs: wag(3, l => { for (const [x, y] of [[-.13, .34], [.13, .34], [0, .5]]) { l.cyl(x, y, 0, .12, .8, 8, wood, { rx: Math.PI / 2 }); for (const s of [-1, 1]) l.cyl(x, y, s * .405, .1, .01, 8, cream, { rx: Math.PI / 2 }); } for (const z of [-.3, .3]) for (const s of [-1, 1]) l.box(s * .24, .42, z, .03, .36, .04, steel); }),
    caboose: wag(4, l => { l.box(0, .46, 0, .44, .44, .8, blue); l.box(0, .72, 0, .54, .07, .92, white); l.box(0, .82, 0, .28, .16, .36, red); l.box(0, .92, 0, .34, .04, .42, white); for (const s of [-1, 1]) for (const z of [-.22, .22]) l.box(s * .225, .5, z, .012, .18, .2, glow); }),
    rail: model(5, l => { const n = 72, R = 1; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, p = (q, r) => [Math.sin(q) * r, 0, Math.cos(q) * r]; for (const r of [R - .045, R + .045]) l.beam([...p(a, r)].map((v, k) => k === 1 ? .018 : v), [...p(b, r)].map((v, k) => k === 1 ? .018 : v), .006, .006, 4, steel, { cap: 0 }); if (i % 2) continue; l.box(p(a, R)[0], .006, p(a, R)[2], .15, .012, .028, wood, { ry: a + Math.PI / 2 }); } }),
    plinth: model(6, l => { const P = [[0, 1.02], [.05, 1.05], [.1, .98]]; l.rings(P, 10, pale, { cap: 3 }); l.rings([[.1, .9], [.104, .9]], 10, white, { cap: 2 }); for (let i = 0; i < 10; i++) { const a = (i + .5) / 10 * 6.2832; if (i % 5 !== 2) l.box(Math.sin(a) * .78, .108, Math.cos(a) * .78, .34, .01, .035, dk, { ry: a }); } l.rings([[.02, 1.055], [.035, 1.056]], 10, cyan, { cap: 0 }); }),
  };
}
void MAT;
/** soft round dots: snow, lights on the tree, sparks of the fire */
function dots(n, fn, o) { const p = new Float32Array(n * 3), a = new Float32Array(n * 4), c = new Float32Array(n * 3), C = new THREE.Color(); for (let i = 0; i < n; i++) { const q = fn(i); p.set(q.p, i * 3); a.set([q.size, Math.random() * 6.28, q.v ?? 1, q.a ?? 1], i * 4); C.set(q.c || '#ffffff').toArray(c, i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('q', new THREE.BufferAttribute(a, 4)); g.setAttribute('k', new THREE.BufferAttribute(c, 3)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { t: U.time, px: { value: 1 } }, vertexShader: `uniform float t,px;attribute vec4 q;attribute vec3 k;varying vec4 c;void main(){vec3 p=position;float f=q.w;${o.move}vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=q.x*px/-v.z;c=vec4(k,f);}`, fragmentShader: `varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c.rgb,c.a*${o.soft ? 'pow(max(1.-r,0.),2.)' : 'smoothstep(1.,.75,r)'});\n#include <colorspace_fragment>\n}` }), P = new THREE.Points(g, m); P.frustumCulled = false; return P; }

/** what drifts through the air: n dots of size s, speed v */
const AIR = { snow: { n: 170, s: .05, v: .4, c: ['#ffffff'] }, petals: { n: 90, s: .1, v: .45, c: ['#ffc0dc', '#ff9cc8', '#fff0f6'] }, leaves: { n: 60, s: .12, v: .55, c: ['#ffb03a', '#e8662e', '#ffd86a'] }, sparkle: { n: 60, s: .09, v: .1, c: ['#fff6c8', '#ffe07a'], add: true }, motes: { n: 80, s: .1, v: .12, c: ['#8df3ff', '#c7a0ff', '#ffffff'], add: true }, embers: { n: 90, s: .12, v: .6, c: ['#ff8a2a', '#ffc04a', '#ff5a1f'], add: true, up: true }, dust: { n: 90, s: .07, v: .16, c: ['#ffe2ae', '#f0c47a'], add: true } };
export class Stage {
  /** look: how a season looks, see LOOKS in seasons.js */
  constructor(look, quality) {
    const L = look.stage, D = look.decor, winter = D?.landmark === 'greattree', S = this.scene = new THREE.Scene(), B = build(); this.own = []; this.t = 0; this.mat = detailMaterial(); const C = k => ({ value: new THREE.Color(k) });
    const sky = this.sky = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: U.time, aur: { value: L.aur }, top: C(L.top), mid: C(L.mid), hor: C(L.hor), flr: C(L.floor), near: C(L.near) }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SKY })); sky.renderOrder = -1; sky.frustumCulled = false; S.add(sky); this.own.push(sky);
    S.add(new THREE.HemisphereLight(L.sky, L.bounce, 2.1)); const key = this.key = new THREE.DirectionalLight(L.key, 2.7), rim = new THREE.DirectionalLight(L.rim, 1.5); key.position.set(3.5, 6, 6); rim.position.set(-4, 3, -5); S.add(key, rim); Object.assign(key.shadow.camera, { left: -8, right: 8, top: 9, bottom: -6, near: 1, far: 30 }); key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.shadow.radius = 3;
    const floor = this.floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: '#101c4a', opacity: .34, depthWrite: false })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor); this.own.push(floor);
    this.plinth = this.put(B.plinth, 0, -.1, 0); this.setQuality(quality); const tr = this.at = D ? { x: -3.5, z: -6.2 } : { x: -3.4, z: -4.6 };
    if (winter) {
      const g = need('greattree'), b = g.boundingBox, k = 5 / b.max.y; this.put('greattree', tr.x, 0, tr.z, .4, k); const R = 3.05; for (const [n, a, r, s] of [['gift1', .2, 1.5, .9], ['gift2', 1.0, 1.75, .8], ['gift3', 1.75, 1.55, .85], ['gift1', -.6, 1.6, .75], ['gift3', -1.3, 1.5, .9], ['gift2', 2.6, 1.6, .8]]) this.put(n, tr.x + Math.sin(a) * r, 0, tr.z + Math.cos(a) * r, a * 2, s); this.put('snowman', 3.1, 0, -8.4, -.35, .95); this.put('candycane', 2.1, 0, -9, .4, .8); this.put('xmastree', 6.4, 0, -10.5, 1, 1.5); this.put('xmastree', 8.6, 0, -9, 2, 1.2);
      this.put(B.rail, tr.x, 0, tr.z, 0, R); this.train = [B.engine, B.gifts, B.logs, B.gifts, B.caboose].map((q, i) => { const m = this.put(q, 0, .04, 0); m.off = i * 1.06 / R; return m; }); this.R = R;
      const pos = g.attributes.position, pick = [], cols = ['#ffd45a', '#ff6b7d', '#7dffb0', '#7fd4ff', '#ffb25a']; for (let i = 0; i < 46; i++) { const j = Math.floor(pos.count * (i + .5) / 46 + i * 37) % pos.count, y = pos.getY(j); if (y < b.max.y * .16) continue; const c = Math.cos(.4), s = Math.sin(.4), x = pos.getX(j) * 1.04, z = pos.getZ(j) * 1.04; pick.push([tr.x + (x * c + z * s) * k, y * k, tr.z + (z * c - x * s) * k]); } pick.push([tr.x, 4.84, tr.z]); this.glow = dots(pick.length, i => ({ p: pick[i], size: i === pick.length - 1 ? 1.5 : .42, a: i === pick.length - 1 ? .5 : .75, c: i === pick.length - 1 ? '#ffd45a' : cols[i % 5] }), { add: true, soft: true, move: 'f*=.62+.38*sin(t*1.7+q.y);' });
      this.air = dots(170, i => ({ p: [Math.random() * 16 - 8, Math.random() * 7, Math.random() * 12 - 8], size: i % 14 === 0 ? .3 : .035 + Math.random() * .045, a: i % 14 === 0 ? .13 : .9, v: .25 + Math.random() * .4 }), { move: 'p.y=mod(p.y-t*q.z,7.);p.x+=sin(t*.5+q.y)*.35;' });
    } else if (D) this.show(look, tr);
    else {
      this.put('campfire', tr.x + .9, 0, tr.z + .6, 0, 1.1); this.put('tent', tr.x - 1.5, 0, tr.z - .6, .9, 1.05, '#ff7a3d'); this.put('palm_0', tr.x - 3, 0, tr.z - 2.4, 1, .8); this.put('palm_1', 6, 0, -10, 2, .85); this.put('crate', tr.x + 2.1, 0, tr.z - .6, .5, .8); this.put('car_pickup', 3.4, 0, -8.4, -.9, .85, '#35a7c4'); this.put('rock2_0', tr.x + 2.6, 0, tr.z - 2.4, 1, .6);
      this.glow = dots(26, () => ({ p: [tr.x + .9 + (Math.random() - .5) * .3, .3 + Math.random() * .3, tr.z + .6 + (Math.random() - .5) * .3], size: .1 + Math.random() * .7, a: .5, v: .5 + Math.random(), c: ['#ffb03a', '#ff7a2a', '#ffe08a'][Math.floor(Math.random() * 3)] }), { add: true, soft: true, move: 'float l=fract(t*q.z*.5+q.y);p.y+=l*1.3;p.x+=sin(l*6.+q.y)*.14;f*=1.-l;' }); this.fire = new THREE.PointLight('#ff9a3d', 14, 8, 1.8); this.fire.position.set(tr.x + .9, .9, tr.z + .8); S.add(this.fire);
      this.air = dots(60, () => ({ p: [Math.random() * 16 - 8, .3 + Math.random() * 3, Math.random() * 10 - 8], size: .05 + Math.random() * .05, a: .8, c: '#ffe9a0' }), { add: true, soft: true, move: 'p.x+=sin(t*.3+q.y)*.7;p.y+=sin(t*.6+q.y*3.)*.3;f*=max(0.,sin(t*1.3+q.y*5.));' });
    }
    S.add(this.glow, this.air); this.own.push(this.glow, this.air); this.update(0, null, 0);
  }
  /** the landmark of a season with its smaller things around it */
  show(look, tr) {
    const D = look.decor, size = n => { const b = need(n).boundingBox || (need(n).computeBoundingBox(), need(n).boundingBox); return [Math.max(b.max.x - b.min.x, b.max.z - b.min.z), b.max.y]; }, fit = (n, w, h) => { const [a, b] = size(n); return Math.min(w / a, h / b); }, small = [...new Set([...D.small, D.find])];
    this.put(D.landmark, tr.x, 0, tr.z, .45, fit(D.landmark, 5.4, 5)); [[.35, 3.1, 1.1], [1.15, 3.2, .95], [1.95, 3, .8], [-.55, 3.1, .9], [-1.35, 3.2, 1]].forEach(([a, r, h], i) => { const n = small[i % small.length]; this.put(n, tr.x + Math.sin(a) * r, 0, tr.z + Math.cos(a) * r, a + .4, fit(n, 1.5, h)); });
    const post = D.posts[0], big = D.stalls[0]; this.put(post, 3.6, 0, -8.2, -.5, fit(post, 2.4, 3)); this.put(post, 8.4, 0, -9.4, .7, fit(post, 2.4, 3.2)); this.put(big, 5.8, 0, -10.2, -.6, fit(big, 3.4, 2.6)); this.put(D.find, 2.3, 0, -7.4, -.4, fit(D.find, 1, .8));
    const glow = look.stage.rim, W = AIR[look.weather] || AIR.motes; this.glow = dots(30, () => { const a = Math.random() * 6.28, r = 1.2 + Math.random() * 2.4; return { p: [tr.x + Math.sin(a) * r, .3 + Math.random() * 3.6, tr.z + Math.cos(a) * r], size: .12 + Math.random() * .3, a: .55, c: Math.random() < .5 ? glow : look.stage.hor }; }, { add: true, soft: true, move: 'p.y+=sin(t*.5+q.y*3.)*.3;f*=.4+.6*max(0.,sin(t*.9+q.y*5.));' });
    this.air = dots(W.n, () => ({ p: [Math.random() * 16 - 8, Math.random() * 7, Math.random() * 12 - 8], size: W.s * (.7 + Math.random() * .8), a: .9, v: W.v * (.6 + Math.random() * .8), c: W.c[Math.floor(Math.random() * W.c.length)] }), { add: W.add, soft: W.add, move: W.up ? 'p.y=mod(p.y+t*q.z,7.);p.x+=sin(t*.7+q.y)*.4;f*=smoothstep(7.,4.,p.y);' : 'p.y=mod(p.y-t*q.z,7.);p.x+=sin(t*.8+q.y)*.6;' });
  }
  put(g, x, y, z, yaw = 0, k = 1, tint) { const m = new THREE.Mesh(typeof g === 'string' ? need(g) : g, tint ? this.tinted(tint) : this.mat); m.position.set(x, y, z); m.rotation.y = yaw; m.scale.setScalar(k); m.castShadow = true; m.receiveShadow = g !== parts.rail; this.scene.add(m); return m; }
  tinted(c) { const m = detailMaterial({ tint: c }); (this.mats ??= []).push(m); return m; }
  setQuality(q) { const k = this.key, n = Math.min(1024, q.shadow); k.castShadow = !!n; if (n && k.shadow.mapSize.x !== n) { k.shadow.mapSize.set(n, n); k.shadow.map?.dispose(); k.shadow.map = null; } this.floor.visible = !!n; }
  /** height: pixels of the picture, for the size of the dots */
  update(dt, cam, height) {
    this.t += dt; U.time.value += dt; if (cam) { this.sky.position.copy(cam.position); const px = height / (2 * Math.tan(cam.fov * Math.PI / 360)); this.glow.material.uniforms.px.value = this.air.material.uniforms.px.value = px; } if (this.fire) this.fire.intensity = 13 + Math.sin(this.t * 11) * 1.6 + Math.sin(this.t * 17.3);
    if (this.train) for (const m of this.train) { const a = this.t * .22 - m.off + .9; m.position.set(this.at.x + Math.sin(a) * this.R, .04, this.at.z + Math.cos(a) * this.R); m.rotation.y = a + Math.PI / 2; }
  }
  dispose() { for (const m of this.own) { m.geometry.dispose(); m.material.dispose(); } this.mat.dispose(); for (const m of this.mats || []) m.dispose(); this.key.shadow.map?.dispose(); this.scene.clear(); }
}
