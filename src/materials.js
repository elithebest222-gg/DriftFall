// Shared shaders. Every model stores its surface type in the vertex colour alpha: floor(a*16) = detail layer, +0.5 = tintable per instance.
import * as THREE from 'three';
import { tex } from './assets.js';

export const U = { time: { value: 0 }, wind: { value: 1 }, sunDir: { value: new THREE.Vector3(.4, .7, .45).normalize() }, sunCol: { value: new THREE.Color('#fff1d6') }, skyTop: { value: new THREE.Color('#1f7fe8') }, skyHor: { value: new THREE.Color('#a9dcff') }, player: { value: new THREE.Vector3() }, storm: { value: new THREE.Vector4(0, 0, 1e5, 0) } };

const COTANGENT = `
vec3 bumpN(vec3 N, vec3 P, vec2 uv, vec3 m, float k){
  vec3 q0=dFdx(P), q1=dFdy(P); vec2 s0=dFdx(uv), s1=dFdy(uv);
  vec3 q1p=cross(q1,N), q0p=cross(N,q0); vec3 T=q1p*s0.x+q0p*s1.x, B=q1p*s0.y+q0p*s1.y;
  float d=max(dot(T,T),dot(B,B)); float sc=d==0.?0.:inversesqrt(d);
  m=m*2.-1.; m.xy*=k; return normalize(T*(m.x*sc)+B*(m.y*sc)+N*m.z);
}`;

/** Textured PBR material driven by vertex-colour surface ids. */
export function detailMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: o.color ?? '#ffffff', side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1 });
  m.envMapIntensity = o.env ?? 1; m.userData.tint = { value: new THREE.Color(o.tint ?? '#ffffff') }; m.userData.flash = { value: 0 }; m.userData.grow = { value: 1 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDA: { value: tex.detA }, uDN: { value: tex.detN }, uTint: m.userData.tint, uFlash: m.userData.flash });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;\nflat varying float vMat;varying vec2 vDuv;').replace('#include <color_vertex>', `
      { float a=color.a*16.0; vMat=floor(a+.25); float t=step(.4,fract(a+.25)); vec3 tc=uTint;
      #ifdef USE_BATCHING_COLOR
        tc=getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
      #elif defined(USE_INSTANCING_COLOR)
        tc=instanceColor.rgb;
      #endif
      vColor=vec4(color.rgb*mix(vec3(1.),tc,t),1.); vDuv=uv; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray;uniform sampler2DArray uDA,uDN;uniform float uFlash;flat varying float vMat;varying vec2 vDuv;vec3 dtA;float lay;${COTANGENT}`)
      .replace('#include <color_fragment>', `lay=floor(vMat+.5);dtA=texture(uDA,vec3(vDuv,lay)).rgb;diffuseColor.rgb*=vColor.rgb*dtA.r*2.05;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=dtA.g;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=lay==4.?.82:lay==10.?.35:lay==13.?.3:0.;')
      .replace('#include <normal_fragment_maps>', 'normal=bumpN(normal,-vViewPosition,vDuv,texture(uDN,vec3(vDuv,lay)).rgb,1.);')
      .replace('#include <emissivemap_fragment>', 'if(lay==12.)totalEmissiveRadiance+=vColor.rgb*1.9;totalEmissiveRadiance+=uFlash*vec3(1.,.9,.8);');
  };
  m.customProgramCacheKey = () => 'detail'; return m;
}
export function skinMaterial(sex, tone) {
  return new THREE.MeshStandardMaterial({ map: tex[`skin_${sex}_${tone}`], normalMap: tex[`skin_${sex}_n`], roughness: .58, vertexColors: true });
}
/** alpha-tested foliage with wind sway (vertex colour alpha = sway weight). */
export function foliageMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: tex.foliage, alphaTest: .42, side: THREE.DoubleSide, vertexColors: true, roughness: .85 });
  const vert = s => {
    s.uniforms.uTime = U.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <project_vertex>', `{ 
        vec4 wp0=vec4(transformed,1.);
        #ifdef USE_BATCHING
          wp0=batchingMatrix*wp0;
        #endif
        wp0=modelMatrix*wp0; float ph=dot(wp0.xz,vec2(.21,.17));
        float sw=color.a*(sin(uTime*1.3+ph)*.16+sin(uTime*3.1+ph*3.7+transformed.y*2.)*.045);
        transformed.x+=sw; transformed.z+=sw*.6; }
        #include <project_vertex>`);
  };
  m.onBeforeCompile = s => {
    vert(s);
    s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `vColor=vec4(color.rgb,1.);
      #ifdef USE_BATCHING_COLOR
        vColor.rgb*=getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=vColor.rgb*1.15;')
      // soft two-sided normals plus cheap light transmission
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.10,.13,.05);');
  };
  m.customProgramCacheKey = () => 'foliage';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex.foliage, alphaTest: .42, side: THREE.DoubleSide });
  m.userData.depth = d; return m;
}
/** blueprint look: glowing grid + soft fill, used for build previews and edit tiles. */
export function ghostMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, t: U.time, a: { value: 1 } },
    vertexShader: 'varying vec3 p;varying vec3 n;void main(){p=(modelMatrix*vec4(position,1.)).xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader: `uniform vec3 c;uniform float t,a;varying vec3 p;varying vec3 n;
      void main(){vec3 q=p*2.5;vec3 g=abs(fract(q-.5)-.5)/fwidth(q);vec3 w=1.-abs(n);float l=min(min(mix(9.,g.x,step(.4,w.x)),mix(9.,g.y,step(.4,w.y))),mix(9.,g.z,step(.4,w.z)));
      float k=1.-min(l,1.);float s=.5+.5*sin(p.y*6.-t*5.);gl_FragColor=vec4(c*(1.+k*1.2)+k*.25,(.30+.08*s+k*.55)*a);
      #include <colorspace_fragment>
      }`,
  });
}
export { COTANGENT };
