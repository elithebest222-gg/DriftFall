// Shared shaders. Every model stores its surface type in the vertex colour alpha: floor(a*16) = surface id, +.5 = takes the instance colour, +.25 = indoors (never snowed on).
import * as THREE from '../vendor/three/three.module.js';

export const U = { time: { value: 0 }, wind: { value: 1 }, sunDir: { value: new THREE.Vector3(.4, .7, .45).normalize() }, sunCol: { value: new THREE.Color('#fff1d6') }, skyTop: { value: new THREE.Color('#1f7fe8') }, skyHor: { value: new THREE.Color('#a9dcff') }, player: { value: new THREE.Vector3() }, storm: { value: new THREE.Vector4(0, 0, 1e5, 0) }, snow: { value: 0 }, cover: { value: new THREE.Color('#f1f7ff') }, night: { value: 0 }, leafA: { value: new THREE.Color('#ffffff') }, leafB: { value: new THREE.Color('#ffffff') }, leafK: { value: 0 } };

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
    Object.assign(s.uniforms, { uTint: m.userData.tint, uFlash: m.userData.flash, uTime: U.time, uSnow: U.snow, uCover: U.cover, uNight: U.night, uLA: U.leafA, uLB: U.leafB, uLK: U.leafK, uSunW: U.sunDir });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;uniform float uTime;\nflat varying float vMat;varying vec2 vDuv;varying vec3 vWp;varying float vIn;varying float vLf;').replace('#include <color_vertex>', `
      { float a=color.a*16.0+.06; vMat=floor(a); float fr=fract(a),t=step(.5,fr); vIn=step(.2,mod(fr,.5))+step(.37,mod(fr,.5)); vec3 tc=uTint;
      #ifdef USE_BATCHING_COLOR
        tc=getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
      #elif defined(USE_INSTANCING_COLOR)
        tc=instanceColor.rgb;
      #endif
      vColor=vec4(color.rgb*mix(vec3(1.),tc,t),1.); vDuv=uv; vLf=0.; }`).replace('#include <project_vertex>', `{ vec4 wq=vec4(transformed,1.);
        #ifdef USE_BATCHING
          wq=batchingMatrix*wq; vLf=fract(sin(dot(floor(batchingMatrix[3].xz*2.),vec2(12.9898,78.233)))*43758.5453);
        #endif
        #ifdef USE_INSTANCING
          wq=instanceMatrix*wq;
        #endif
        wq=modelMatrix*wq; if(vMat==3.){float ph=dot(wq.xz,vec2(.21,.17)),h=clamp(transformed.y*.18,0.,1.);float sw=h*(sin(uTime*1.3+ph)*.11+sin(uTime*2.9+ph*3.1)*.035);transformed.x+=sw;transformed.z+=sw*.6;wq.x+=sw;} vWp=wq.xyz; }
        #include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uFlash,uSnow,uNight,uLK;uniform vec3 uSunW,uCover,uLA,uLB;flat varying float vMat;varying vec2 vDuv;varying vec3 vWp;varying float vIn,vLf;int lay;vec3 wN;${PATTERN}`)
      .replace('#include <color_fragment>', `lay=int(vMat+.5);diffuseColor.rgb*=vColor.rgb*pat(lay,vDuv);${snow ? 'if(lay==3&&uLK>0.){float lu=dot(diffuseColor.rgb,vec3(.25,.65,.1));diffuseColor.rgb=mix(diffuseColor.rgb,mix(uLA,uLB,vLf)*clamp(.42+lu*2.1,.35,1.25),uLK);}' : ''}wN=normalize(cross(dFdx(vWp),dFdy(vWp)));${snow ? 'if(uSnow>0.&&vIn<.5&&lay!=12){float sn=step(.34,wN.y+(hs(floor(vWp.xz*.7))-.5)*.16)*uSnow;diffuseColor.rgb=mix(diffuseColor.rgb,uCover,sn*.96);}' : ''}`)
      .replace('#include <emissivemap_fragment>', `if(lay==12)totalEmissiveRadiance+=vColor.rgb*1.25;
        if(lay==4||lay==13){vec3 V=normalize(cameraPosition-vWp),R=reflect(-V,wN);float g=lay==13?1.:.55;totalEmissiveRadiance+=g*(vec3(.16,.24,.32)*smoothstep(-.1,.9,R.y)*(.4+.6*vColor.rgb)+vec3(1.,.93,.8)*pow(max(dot(R,uSunW),0.),lay==13?48.:14.)*.55);}
        ${snow ? 'if(uNight>0.){if(lay==13)totalEmissiveRadiance+=vec3(1.,.66,.28)*.55*uNight;else if(vIn>1.5)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.72,.40)*uNight*.95*step(.3,hs(floor(vWp.xz*.0834+.01)));}' : ''}
        totalEmissiveRadiance+=uFlash*vec3(1.,.9,.8);`);
  };
  m.customProgramCacheKey = () => 'lowpoly' + snow; return m;
}
/** blueprint planks for the piece that is about to be placed */
export function ghostMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true, vertexColors: true, uniforms: { c: { value: new THREE.Color(color) }, t: U.time },
    vertexShader: 'varying vec3 n;varying float b,y;void main(){vec4 p=modelMatrix*vec4(position,1.);y=p.y;b=color.r;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `uniform vec3 c;uniform float t;varying vec3 n;varying float b,y;
      void main(){float e=smoothstep(.5,.9,b),l=.75+.25*abs(n.y)+.12*abs(n.x),s=.5+.5*sin(y*5.-t*6.);gl_FragColor=vec4(c*(.55+b*1.5)*l+e*.22,mix(.42+.1*s,.86,e));
      #include <colorspace_fragment>
      }`,
  });
}
/**
 * Milky boards, blocks or panels between the logs of a piece that is still being put together, with light falling over them.
 * instanceTint: how much of it is left, the flash of a new piece, the material (0 wood, 1 stone, 2 metal)
 */
export function paneMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexColors: true, uniforms: { night: U.night },
    vertexShader: 'attribute vec3 instanceTint;varying vec2 q;varying vec3 k;varying float w;void main(){k=instanceTint;q=uv;w=color.r;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float night;varying vec2 q;varying vec3 k;varying float w;
      float h1(float n){return fract(sin(n*91.7)*4375.5);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);float n=i.x+i.y*57.;return mix(mix(h1(n),h1(n+1.),f.x),mix(h1(n+57.),h1(n+58.),f.x),f.y);}
      float joint(float a,float px){a=min(fract(a),1.-fract(a));return 1.-smoothstep(px,px*2.6,a);}
      void main(){bool wall=w>.9,round_=w<.1;vec2 a=abs(q);vec2 p=wall?q:round_?(a.x>a.y?vec2(a.x,q.y):vec2(a.y,q.x)):q.yx;
      float e=wall?min(2.-a.x,min(q.y,3.2-q.y)):2.-max(a.x,a.y),id,seam;
      if(k.z<.5){float b=p.x/.4444+.5*step(.1,1.-w);id=floor(b);seam=joint(b,.03);}
      else if(k.z<1.5){float r=p.y/.533,b=p.x/1.333+.5*mod(floor(r),2.);id=floor(b)+floor(r)*7.;seam=max(joint(r,.03),joint(b,.012));}
      else{float r=p.y/1.067,b=p.x/1.333+.5;id=floor(b)+floor(r)*5.;seam=max(joint(r,.02),joint(b,.016));}
      float grain=vn(k.z<.5?vec2(p.x*17.+id*9.,p.y*1.3+id*5.):p*vec2(5.,4.)+id*3.),d=p.x*.42+p.y*.9+id*.0,s=floor(d*1.15),t=fract(d*1.15),cut=p.x*.9-p.y*.42+h1(s)*3.;
      float light=smoothstep(.40,.44,t)*(1.-smoothstep(.62,.66,t))*step(.42,h1(s+floor(cut*.55)*3.7));
      vec3 c=mix(vec3(.30,.27,.45),vec3(.80,.78,.93),clamp(.18+h1(id)*.34+grain*.55,0.,1.));if(k.z>1.5)c*=vec3(.82,.95,1.08);else if(k.z>.5)c*=vec3(1.02,.99,.95);
      c=mix(c,c*.45,seam*.8);c=mix(c,vec3(.97,.96,1.),light*.62);float rim=smoothstep(.34,.12,e);c=mix(c,vec3(1.),rim*.5);
      float line=1.-smoothstep(0.,fwidth(e)*1.4+.008,abs(e-.2));c=mix(c,vec3(1.),line*(.55+.45*k.y));
      c=mix(c,vec3(1.),k.y*.55)*mix(1.,.62,night);
      gl_FragColor=vec4(c,clamp(.44+grain*.14+light*.20+rim*.14+line*.4-seam*.04+k.y*.35,0.,.95)*k.x);
      #include <colorspace_fragment>
      }`,
  });
}

