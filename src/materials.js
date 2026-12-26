// Shared shaders. Every model stores its surface type in the vertex colour alpha: floor(a*16) = surface id, +.5 = takes the instance colour, +.25 = indoors (never snowed on).
import * as THREE from '../vendor/three/three.module.js';

export const U = { time: { value: 0 }, wind: { value: 1 }, sunDir: { value: new THREE.Vector3(.4, .7, .45).normalize() }, sunCol: { value: new THREE.Color('#fff1d6') }, skyTop: { value: new THREE.Color('#1f7fe8') }, skyHor: { value: new THREE.Color('#a9dcff') }, player: { value: new THREE.Vector3() }, storm: { value: new THREE.Vector4(0, 0, 1e5, 0) }, snow: { value: 0 } };

/** flat stripes, bricks, tiles and planks drawn from the surface id: detail without textures */
const PATTERN = `
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float pat(int l,vec2 u){
  if(l==6||l==14){float w=l==6?5.:3.2;float r=floor(u.y*w),f=fract(u.y*w),o=hs(vec2(r,3.));float e=fwidth(u.y*w);return mix(.9+.2*o,.97,smoothstep(.3,1.,e))*mix(1.,.72,(1.-smoothstep(.05,.05+e*1.5,f))*(1.-smoothstep(.2,.7,e)));}
  if(l==7){vec2 q=u*vec2(2.1,4.6);float r=floor(q.y);q.x+=.5*mod(r,2.);vec2 f=fract(q),e=fwidth(q);float m=max(1.-smoothstep(.05,.05+e.x*1.5,f.x),1.-smoothstep(.09,.09+e.y*1.5,f.y));return mix(mix(.86+.26*hs(floor(q)),1.35,m),1.03,smoothstep(.25,.8,max(e.x,e.y)));}
  if(l==9){vec2 q=u*vec2(1.7,2.6);float r=floor(q.y);q.x+=.5*mod(r,2.);vec2 f=fract(q);float e=fwidth(q.y);return mix((.88+.2*hs(floor(q)+7.))*mix(.7,1.,smoothstep(.04,.14+e,f.y)),.97,smoothstep(.3,.9,e));}
  if(l==10){float f=fract(u.x*3.2),e=fwidth(u.x*3.2);return mix(f<.5?.88:1.08,.98,smoothstep(.3,.8,e));}
  if(l==11){vec2 q=u*2.;float e=max(fwidth(q.x),fwidth(q.y));return mix(mod(floor(q.x)+floor(q.y),2.)<1.?.92:1.06,.99,smoothstep(.3,.8,e));}
  if(l==8){vec2 q=u*.5;return .97+.06*hs(floor(q));}
  return 1.;
}`;

/** Flat-shaded low-poly material for everything solid. o.snow: this model may carry snow during Winterfest. */
export function detailMaterial(o = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, color: o.color ?? '#ffffff', side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1 });
  m.userData.tint = { value: new THREE.Color(o.tint ?? '#ffffff') }; m.userData.flash = { value: 0 }; const snow = !!o.snow;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTint: m.userData.tint, uFlash: m.userData.flash, uTime: U.time, uSnow: U.snow, uSunW: U.sunDir });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;uniform float uTime;\nflat varying float vMat;varying vec2 vDuv;varying vec3 vWp;varying float vIn;').replace('#include <color_vertex>', `
      { float a=color.a*16.0+.06; vMat=floor(a); float fr=fract(a),t=step(.4,fr); vIn=step(.2,mod(fr,.5)); vec3 tc=uTint;
      #ifdef USE_BATCHING_COLOR
        tc=getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
      #elif defined(USE_INSTANCING_COLOR)
        tc=instanceColor.rgb;
      #endif
      vColor=vec4(color.rgb*mix(vec3(1.),tc,t),1.); vDuv=uv; }`).replace('#include <project_vertex>', `{ vec4 wq=vec4(transformed,1.);
        #ifdef USE_BATCHING
          wq=batchingMatrix*wq;
        #endif
        #ifdef USE_INSTANCING
          wq=instanceMatrix*wq;
        #endif
        wq=modelMatrix*wq; if(vMat==3.){float ph=dot(wq.xz,vec2(.21,.17)),h=clamp(transformed.y*.18,0.,1.);float sw=h*(sin(uTime*1.3+ph)*.11+sin(uTime*2.9+ph*3.1)*.035);transformed.x+=sw;transformed.z+=sw*.6;wq.x+=sw;} vWp=wq.xyz; }
        #include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uFlash,uSnow;uniform vec3 uSunW;flat varying float vMat;varying vec2 vDuv;varying vec3 vWp;varying float vIn;int lay;vec3 wN;${PATTERN}`)
      .replace('#include <color_fragment>', `lay=int(vMat+.5);diffuseColor.rgb*=vColor.rgb*pat(lay,vDuv);wN=normalize(cross(dFdx(vWp),dFdy(vWp)));${snow ? 'if(uSnow>0.&&vIn<.5&&lay!=12){float sn=step(.34,wN.y+(hs(floor(vWp.xz*.7))-.5)*.16)*uSnow;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.95,1.),sn*.96);}' : ''}`)
      .replace('#include <emissivemap_fragment>', `if(lay==12)totalEmissiveRadiance+=vColor.rgb*1.25;
        if(lay==4||lay==13){vec3 V=normalize(cameraPosition-vWp),R=reflect(-V,wN);float g=lay==13?1.:.55;totalEmissiveRadiance+=g*(vec3(.16,.24,.32)*smoothstep(-.1,.9,R.y)*(.4+.6*vColor.rgb)+vec3(1.,.93,.8)*pow(max(dot(R,uSunW),0.),lay==13?48.:14.)*.55);}
        totalEmissiveRadiance+=uFlash*vec3(1.,.9,.8);`);
  };
  m.customProgramCacheKey = () => 'lowpoly' + snow; return m;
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

