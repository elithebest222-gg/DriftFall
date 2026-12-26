// The closing circle: phases, damage, the wall itself and what the map needs to draw it.
import * as THREE from '../vendor/three/three.module.js';
import { U } from './materials.js';
import { clamp, lerp } from './util.js';

export const PHASES = [{ wait: 80, shrink: 65, r: 265, dmg: 1 }, { wait: 45, shrink: 45, r: 155, dmg: 2 }, { wait: 38, shrink: 36, r: 84, dmg: 5 }, { wait: 28, shrink: 30, r: 40, dmg: 8 }, { wait: 22, shrink: 25, r: 15, dmg: 10 }, { wait: 14, shrink: 26, r: 0, dmg: 12 }];
/** per map: where the storm starts (outside the island), how far the first circle may lie from the middle, how far any circle may, and the circles */
const RINGS = { island: { far: 580, first: 190, reach: 380, phases: PHASES }, reload: { far: 260, first: 60, reach: 135, phases: [{ wait: 50, shrink: 35, r: 125, dmg: 1 }, { wait: 34, shrink: 28, r: 80, dmg: 2 }, { wait: 28, shrink: 25, r: 46, dmg: 5 }, { wait: 22, shrink: 22, r: 22, dmg: 8 }, { wait: 14, shrink: 24, r: 0, dmg: 10 }] } };
export const ringsOf = map => RINGS[map] || RINGS.island;
export class Storm {
  constructor(game, R) {
    const B = this.rings = ringsOf(game.mode.map), FAR = this.far = B.far; this.phases = B.phases; this.g = game; this.R = R; this.x = 0; this.z = 0; this.r = FAR; this.phase = -1; this.t = 0; this.state = 'wait'; this.dmg = 1; this.tick = 0; this.next = { x: 0, z: 0, r: FAR }; this.from = { x: 0, z: 0, r: FAR };
    const g = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, .5, 0); this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: U.time, R: { value: 400 } }, vertexShader: 'varying vec3 w;varying float h;void main(){h=position.y;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `uniform float t,R;varying vec3 w;varying float h;float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
        void main(){vec2 u=abs(dFdx(w.x))+abs(dFdy(w.x))>abs(dFdx(w.z))+abs(dFdy(w.z))?w.xy:w.zy;float n=ns(u*.045+vec2(t*.05,-t*.22))*.55+ns(u*.13+vec2(-t*.12,-t*.5))*.3+ns(u*.4+vec2(t*.2,-t))*.15;float d=distance(w,cameraPosition);float a=(.30+.45*smoothstep(.35,.8,n))*smoothstep(1.,.35,h)*smoothstep(1.,9.,d);vec3 c=mix(vec3(.30,.07,.62),vec3(.95,.45,1.25),smoothstep(.45,.85,n));c+=vec3(.6,.4,1.)*pow(smoothstep(.62,.9,n),2.);float e=smoothstep(3.,0.,w.y)*.5;gl_FragColor=vec4(c+e,clamp(a+e*.3,0.,.88));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false; game.scene.add(this.mesh); this.advance();
  }
  advance() {
    this.phase++; this.g.onCircle?.(this.phase); const p = this.phases[this.phase], B = this.rings; if (!p) { this.state = 'done'; return; } this.state = 'wait'; this.t = p.wait; this.from = { x: this.x, z: this.z, r: this.r }; const f = this.g.world.heightAt; let best = null;
    for (let k = 0; k < 60; k++) { const a = this.R() * 6.283, d = Math.sqrt(this.R()) * Math.max(0, Math.min(this.r - p.r, this.phase ? 1e9 : B.first)), x = this.x + Math.cos(a) * d, z = this.z + Math.sin(a) * d, h = f(x, z); if (h > 2.5 && h < 26 && Math.hypot(x, z) < B.reach) { best = { x, z }; break; } } this.next = { ...(best || { x: this.x, z: this.z }), r: p.r };
  }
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
