// The closing circle: phases, damage, the wall itself and what the map needs to draw it.
import * as THREE from '../vendor/three/three.module.js';
import { U } from './materials.js';
import { clamp, lerp } from './util.js';
import { ringsFor } from './ownmap.js';

export const PHASES = [{ wait: 80, shrink: 65, r: 265, dmg: 1 }, { wait: 45, shrink: 45, r: 155, dmg: 2 }, { wait: 38, shrink: 36, r: 84, dmg: 5 }, { wait: 28, shrink: 30, r: 40, dmg: 8 }, { wait: 22, shrink: 25, r: 15, dmg: 10 }, { wait: 14, shrink: 26, r: 0, dmg: 12 }];
/** per map: where the storm starts (outside the island), how far the first circle may lie from the middle, how far any circle may, and the circles */
const RINGS = { island: { far: 580, first: 190, reach: 380, phases: PHASES }, reload: { far: 260, first: 60, reach: 135, phases: [{ wait: 50, shrink: 35, r: 125, dmg: 1 }, { wait: 34, shrink: 28, r: 80, dmg: 2 }, { wait: 28, shrink: 25, r: 46, dmg: 5 }, { wait: 22, shrink: 22, r: 22, dmg: 8 }, { wait: 14, shrink: 24, r: 0, dmg: 10 }] },
  homestead: { far: 400, first: 120, reach: 245, phases: [{ wait: 65, shrink: 50, r: 185, dmg: 1 }, { wait: 42, shrink: 40, r: 110, dmg: 2 }, { wait: 34, shrink: 32, r: 62, dmg: 5 }, { wait: 26, shrink: 28, r: 30, dmg: 8 }, { wait: 20, shrink: 24, r: 12, dmg: 10 }, { wait: 12, shrink: 24, r: 0, dmg: 12 }] },
  blitz: { far: 260, start: 112, first: 14, reach: 150, phases: [{ wait: 14, shrink: 11, r: 60, dmg: 5 }, { wait: 4, shrink: 9, r: 30, dmg: 9 }, { wait: 3, shrink: 8, r: 11, dmg: 14 }, { wait: 3, shrink: 8, r: 0, dmg: 30 }] } };   // adds up to sixty seconds
const ringsOf = m => m.quick ? RINGS.blitz : RINGS[m.map] || RINGS.island;
export class Storm {
  constructor(game, R) {
    const B = this.rings = game.world.own ? ringsFor(game.world.own) : ringsOf(game.mode), Z = game.zone, FAR = B.start || B.far; this.far = B.far; this.phases = B.phases; this.g = game; this.R = R; this.x = Z?.x || 0; this.z = Z?.z || 0; this.r = FAR; this.phase = -1; this.t = 0; this.state = 'wait'; this.dmg = 1; this.tick = 0; this.next = { x: this.x, z: this.z, r: FAR }; this.from = { x: this.x, z: this.z, r: FAR };
    const g = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, .5, 0); this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: U.time, R: { value: 400 } }, vertexShader: 'varying vec3 w;varying vec2 q;varying float h;void main(){h=position.y;q=position.xz;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `uniform float t,R;varying vec3 w;varying vec2 q;varying float h;float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
        void main(){vec2 u=vec2(abs(atan(q.x,q.y))*R,w.y);float n=ns(u*.045+vec2(t*.05,-t*.22))*.55+ns(u*.13+vec2(-t*.12,-t*.5))*.3+ns(u*.4+vec2(t*.2,-t))*.15;float d=distance(w,cameraPosition);float a=(.30+.45*smoothstep(.35,.8,n))*smoothstep(1.,.35,h)*smoothstep(1.,9.,d);vec3 c=mix(vec3(.30,.07,.62),vec3(.95,.45,1.25),smoothstep(.45,.85,n));c+=vec3(.6,.4,1.)*pow(smoothstep(.62,.9,n),2.);float e=smoothstep(3.,0.,w.y)*.5;gl_FragColor=vec4(c+e,clamp(a+e*.3,0.,.88));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false; game.scene.add(this.mesh); this.advance();
  }
  advance() {
    this.phase++; this.g.onCircle?.(this.phase); const p = this.phases[this.phase], B = this.rings; if (!p) { this.state = 'done'; return; } this.state = 'wait'; this.t = p.wait; this.from = { x: this.x, z: this.z, r: this.r }; const f = this.g.world.heightAt; let best = null;
    for (let k = 0; k < 60; k++) { const a = this.R() * 6.283, d = Math.sqrt(this.R()) * Math.max(0, Math.min(this.r - p.r, this.phase ? 1e9 : B.first)), x = this.x + Math.cos(a) * d, z = this.z + Math.sin(a) * d, h = f(x, z); if (h > (B.low ?? 2.5) && h < (B.high ?? 26) && Math.hypot(x, z) < B.reach) { best = { x, z }; break; } } this.next = { ...(best || { x: this.x, z: this.z }), r: p.r };
  }
  /** seconds until the last circle has closed */
  get left() { let n = this.state === 'done' ? 0 : Math.max(0, this.t); this.phases.forEach((p, i) => { if (i > this.phase) n += p.wait + p.shrink; else if (i === this.phase && this.state === 'wait') n += p.shrink; }); return n; }
  /** how much of the whole storm is over, 0 to 1 */
  get passed() { const L = this.phases, cost = p => p.wait + p.shrink, all = L.reduce((s, p) => s + cost(p), 0); if (this.state === 'done') return 1; let t = 0; for (let i = 0; i < this.phase; i++) t += cost(L[i]); const p = L[this.phase]; return p ? clamp((t + (this.state === 'wait' ? p.wait : cost(p)) - this.t) / all) : 0; }
  /** negative inside the circle */
  outside(x, z) { return Math.hypot(x - this.x, z - this.z) - this.r; }
  update(dt) {
    if (!this.g.auth) { if (this.state !== 'done') { this.t = Math.max(0, this.t - dt); if (this.state === 'shrink') { const u = clamp(1 - this.t / this.phases[this.phase].shrink), a = this.from, b = this.next; this.x = lerp(a.x, b.x, u); this.z = lerp(a.z, b.z, u); this.r = lerp(a.r, b.r, u); } } else this.r = 0; this.draw(); return; }   // online the server announces every step
    if (this.state === 'done') { this.r = 0; } else {
      const p = this.phases[this.phase]; this.t -= dt; if (this.state === 'wait') { if (this.t <= 0) { this.state = 'shrink'; this.t = p.shrink; this.dmg = p.dmg; this.g.all.storm('move', p.r); } }
      else { const u = clamp(1 - this.t / p.shrink), a = this.from, b = this.next; this.x = lerp(a.x, b.x, u); this.z = lerp(a.z, b.z, u); this.r = lerp(a.r, b.r, u); if (this.t <= 0) { this.x = b.x; this.z = b.z; this.r = b.r; this.advance(); if (this.state === 'wait') this.g.all.storm(this.g.mode.lives === this.phase + 1 ? 'last' : 'mark', this.next.r, this.phases[this.phase].wait); } }
    }
    this.draw(); if (!this.g.auth) return;
    this.tick += dt; if (this.tick >= 1) { this.tick -= 1; for (const a of this.g.actors) if (a.alive && a.mode !== 'bus' && !a.dummy && this.outside(a.x, a.z) > 0) this.g.hurt(a, this.dmg, null, { storm: true }); }
  }
  draw() { this.mesh.visible = this.r < this.far - 5; this.mesh.position.set(this.x, -12, this.z); const r = Math.max(.01, this.r); this.mesh.scale.set(r, 190, r); this.mat.uniforms.R.value = r; }
  /** everything another machine needs to continue from here */
  pack() { const { x, z, r, phase, t, state, next, from } = this; return { x, z, r, phase, t, state, next, from }; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}
