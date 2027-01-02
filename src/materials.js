// Shared shaders. Every model stores its surface type in the vertex colour alpha: floor(a*16) = surface id, +.5 = takes the instance colour, +.25 = indoors (never snowed on).
import { OWN, PACK, THING } from './paintjob.js';
import * as THREE from '../vendor/three/three.module.js';

export const U = { time: { value: 0 }, wind: { value: 1 }, sunDir: { value: new THREE.Vector3(.4, .7, .45).normalize() }, sunCol: { value: new THREE.Color('#fff1d6') }, skyTop: { value: new THREE.Color('#1f7fe8') }, skyHor: { value: new THREE.Color('#a9dcff') }, player: { value: new THREE.Vector3() }, clear: { value: new THREE.Vector4() }, storm: { value: new THREE.Vector4(0, 0, 1e5, 0) }, snow: { value: 0 }, cover: { value: new THREE.Color('#f1f7ff') }, night: { value: 0 }, leafA: { value: new THREE.Color('#ffffff') }, leafB: { value: new THREE.Color('#ffffff') }, leafK: { value: 0 }, grain: { value: null } };

const PAINTS = new Set(); let light = false;
/** every painted material is made through this: on weak graphics chips (setting Low) all of them take one look at the noise instead of several */
export function painted(m) { m.defines = { ...m.defines, ...(light ? { LITE: 1 } : {}) }; PAINTS.add(m); m.addEventListener('dispose', () => PAINTS.delete(m)); return m; }
export function paintLight(on) { on = !!on; if (light === on) return; light = on; for (const m of PAINTS) { if (on) m.defines.LITE = 1; else delete m.defines.LITE; m.needsUpdate = true; } }

/** one small picture made of noise paints every surface: R soft blotches, G fine speckles, B clumps (leaves, pebbles), A long streaks (wood, bark). it repeats without a seam */
export function grain() {
  if (U.grain.value || typeof document === 'undefined') return U.grain; const S = 256, d = new Uint8Array(S * S * 4), fr = v => v - Math.floor(v), lat = new Map();
  const table = (fx, fy, s) => { const k = `${fx},${fy},${s}`; let t = lat.get(k); if (!t) { t = new Float32Array(fx * fy); for (let i = 0; i < t.length; i++) t[i] = fr(Math.sin(i * 12.9898 + s * 78.233 + 1.7) * 43758.5453); lat.set(k, t); } return t; };
  const noise = (x, y, fx, fy, s) => { const t = table(fx, fy, s), u = x * fx / S, v = y * fy / S, i = u | 0, j = v | 0; let a = u - i, b = v - j; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); const i1 = (i + 1) % fx, j1 = (j + 1) % fy * fx, j0 = j * fx; return (t[j0 + i] * (1 - a) + t[j0 + i1] * a) * (1 - b) + (t[j1 + i] * (1 - a) + t[j1 + i1] * a) * b; };
  const C = 22, dots = Array.from({ length: C * C }, (_, i) => [fr(Math.sin(i * 91.7 + 3) * 4375.5), fr(Math.sin(i * 47.3 + 5) * 7919.1), fr(Math.sin(i * 17.9 + 7) * 1531.7)]), put = v => Math.max(0, Math.min(255, v * 255));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = (y * S + x) * 4; d[k] = put(.5 + ((noise(x, y, 4, 4, 1) * .4 + noise(x, y, 9, 9, 2) * .3 + noise(x, y, 21, 21, 3) * .2 + noise(x, y, 48, 48, 4) * .1) - .5) * 1.7); d[k + 1] = put(.5 + ((noise(x, y, 64, 64, 5) * .5 + noise(x, y, 128, 128, 6) * .5) - .5) * 1.3);
    let best = 9, id = 0; const cx = x * C / S, cy = y * C / S; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = Math.floor(cx) + i, b = Math.floor(cy) + j, q = dots[(b + C) % C * C + (a + C) % C], e = Math.hypot(a + q[0] - cx, b + q[1] - cy); if (e < best) { best = e; id = q[2]; } } d[k + 2] = put((1 - best * .95) * (.62 + .5 * id));
    d[k + 3] = put(.5 + ((noise(x, y, 40, 2, 8) * .45 + noise(x, y, 90, 4, 9) * .35 + noise(x, y, 128, 11, 10) * .2) - .5) * 1.8);
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.grain.value = t; return U.grain;
}

/** weathered boards, bricks, shingles and leaves drawn from the surface id. G: soft noise, W: streaks along the boards, clumps on leaves */
const PATTERN = `
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float pat(int l,vec2 u,vec4 G,vec4 W){
  if(l==6||l==14){float w=l==6?3.4:3.;float y=u.y*w+(G.r-.5)*.16,r=floor(y),f=fract(y),o=hs(vec2(r,3.));float e=fwidth(y);return mix((.80+.34*o)*(.70+.60*W.a),.97,smoothstep(.35,1.2,e))*mix(1.,.50,(1.-smoothstep(.035,.05+e*1.5,f))*(1.-smoothstep(.2,.8,e)))*mix(1.12,1.,smoothstep(.0,.35,1.-f));}
  if(l==7){vec2 q=u*vec2(2.1,4.6);q.y+=(G.g-.5)*.10;float r=floor(q.y);q.x+=.5*mod(r,2.);vec2 f=fract(q),e=fwidth(q);float m=max(1.-smoothstep(.05,.05+e.x*1.5,f.x),1.-smoothstep(.09,.09+e.y*1.5,f.y));return mix(mix(.74+.42*hs(floor(q)),1.25,m),1.,smoothstep(.25,.8,max(e.x,e.y)))*(.86+.28*G.g);}
  if(l==9){vec2 q=u*vec2(1.5,2.1);q.y+=(G.r-.5)*.55;float r=floor(q.y);q.x+=.5*mod(r,2.)+hs(vec2(r,1.))*.3;vec2 f=fract(q);float e=fwidth(q.y),id=hs(floor(q)+7.),lip=f.y-id*.12;float g=1.-smoothstep(.0,.05+e,min(f.x,1.-f.x));return mix((.66+.48*id)*(.74+.52*W.a)*mix(.42,1.,smoothstep(.02,.16+e,lip))*mix(1.,.62,g)*mix(1.14,.94,f.y),.93,smoothstep(.35,1.,e));}
  if(l==10){float f=fract(u.x*3.2),e=fwidth(u.x*3.2);return mix(.84+.28*sin(f*3.1416),.98,smoothstep(.3,.8,e))*(.84+.32*G.r);}
  if(l==11){vec2 q=u*2.;float e=max(fwidth(q.x),fwidth(q.y));return mix(mod(floor(q.x)+floor(q.y),2.)<1.?.90:1.07,.99,smoothstep(.3,.8,e));}
  if(l==8){vec2 q=u*.5;return (.95+.08*hs(floor(q)))*(.88+.24*G.g);}
  if(l==3){return .50+.80*W.b+.16*(G.g-.5);}
  return 1.;
}`;

/** The painted material for everything solid. Models say themselves where they are round (Lowpoly.soft). o.snow: this model may carry snow during Winterfest. */
export function detailMaterial(o = {}) {
  const m = painted(new THREE.MeshLambertMaterial({ vertexColors: true, color: o.color ?? '#ffffff', side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1 }));
  m.userData.tint = { value: new THREE.Color(o.tint ?? '#ffffff') }; m.userData.flash = { value: 0 }; const snow = !!o.snow;
  m.onBeforeCompile = s => {
    const things = THING.uThing.value; Object.assign(s.uniforms, OWN, PACK, things ? { uThing: THING.uThing } : {}, { uTint: m.userData.tint, uFlash: m.userData.flash, uTime: U.time, uSnow: U.snow, uCover: U.cover, uNight: U.night, uLA: U.leafA, uLB: U.leafB, uLK: U.leafK, uSunW: U.sunDir, uGr: grain() });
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
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uOwn0,uOwn1,uOwn2;uniform mediump sampler2DArray uPack;${things ? 'uniform mediump sampler2DArray uThing;' : ''}uniform float uShine[8];uniform float uFlash,uSnow,uNight,uLK;uniform vec3 uSunW,uCover,uLA,uLB;uniform sampler2D uGr;flat varying float vMat;varying vec2 vDuv;varying vec3 vWp;varying float vIn,vLf;int lay;vec3 wN;${PATTERN}`)
      .replace('#include <color_fragment>', `lay=int(vMat+.5);vec4 W=texture2D(uGr,lay==3?vDuv*.42:vDuv.yx*vec2(.62,.11));
        #ifdef LITE
          vec4 G=W;
        #else
          vec4 G=texture2D(uGr,vDuv*.13);
        #endif
        ${things ? `if(lay>=64){vec4 th=texture(uThing,vec3(vDuv,float(lay-64)));${THING.cut ? 'if(th.a<.4)discard;' : ''}diffuseColor.rgb*=vColor.rgb*th.rgb;}else ` : ''}if(lay>=18)diffuseColor.rgb*=vColor.rgb*texture(uPack,vec3(vDuv,float(lay-18))).rgb;else diffuseColor.rgb*=vColor.rgb*pat(lay,vDuv,G,W);if(lay!=12&&lay!=13&&lay<18)diffuseColor.rgb*=.86+.28*G.r;if(lay>=15&&lay<18){vec3 fn=abs(normalize(cross(dFdx(vWp),dFdy(vWp))));vec2 ou=fn.y>.5?vWp.xz*.25:vec2((fn.x>fn.z?vWp.z:vWp.x)*.25,vWp.y*.3125);vec3 o0=texture2D(uOwn0,ou).rgb,o1=texture2D(uOwn1,ou).rgb,o2=texture2D(uOwn2,ou).rgb;diffuseColor.rgb=lay==15?o0:lay==16?o1:o2;}${snow ? 'if(lay==3&&uLK>0.){float lu=dot(diffuseColor.rgb,vec3(.25,.65,.1));diffuseColor.rgb=mix(diffuseColor.rgb,mix(uLA,uLB,vLf)*clamp(.42+lu*2.1,.35,1.25),uLK);}' : ''}wN=uSnow>0.||lay==4||lay==13||lay>=18?normalize(cross(dFdx(vWp),dFdy(vWp))):vec3(0.,1.,0.);${snow ? 'if(uSnow>0.&&vIn<.5&&lay!=12){float sn=step(.34,wN.y+(hs(floor(vWp.xz*.7))-.5)*.16)*uSnow;diffuseColor.rgb=mix(diffuseColor.rgb,uCover,sn*.96);}' : ''}`)
      .replace('#include <emissivemap_fragment>', `if(lay==12)totalEmissiveRadiance+=vColor.rgb*1.25;
        if(lay>=18&&lay<26&&uShine[lay-18]>0.){vec3 V=normalize(cameraPosition-vWp),R=reflect(-V,wN);float g=uShine[lay-18]*smoothstep(.02,.55,dot(diffuseColor.rgb,vec3(.3,.59,.11)));totalEmissiveRadiance+=g*diffuseColor.rgb*(vec3(.38,.46,.55)*(.44+.56*smoothstep(-.2,.9,R.y))+vec3(1.,.93,.8)*pow(max(dot(R,uSunW),0.),18.)*.9);}
        if(lay==4||lay==13){vec3 V=normalize(cameraPosition-vWp),R=reflect(-V,wN);float g=lay==13?1.:.55;totalEmissiveRadiance+=g*(vec3(.16,.24,.32)*smoothstep(-.1,.9,R.y)*(.4+.6*vColor.rgb)+vec3(1.,.93,.8)*pow(max(dot(R,uSunW),0.),lay==13?48.:14.)*.55);}
        ${snow ? 'if(uNight>0.){if(lay==13)totalEmissiveRadiance+=vec3(1.,.66,.28)*.55*uNight;else if(vIn>1.5)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.72,.40)*uNight*.95*step(.3,hs(floor(vWp.xz*.0834+.01)));}' : ''}
        totalEmissiveRadiance+=uFlash*vec3(1.,.9,.8);`);
  };
  m.customProgramCacheKey = () => 'painted' + snow + (THING.uThing.value ? 1 + THING.cut : ''); return m;
}
/** the blueprint of the piece that is about to be placed: ink with quick white chalk strokes over it. own: a model of one's own, its vertex colours are paint and no outline */
export function ghostMaterial(color, own = false) {
  return new THREE.ShaderMaterial({
    transparent: true, vertexColors: true, uniforms: { c: { value: new THREE.Color(color) }, k: { value: own ? 0 : 1 } },
    vertexShader: 'uniform float k;varying vec3 n,m,o;varying float b;void main(){b=color.r*k;o=position;m=normal;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 c;varying vec3 n,m,o;varying float b;
      float h1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+1.),f.x),f.y);} /* corners and not curves: strokes of a hand in a hurry */
      float stroke(float a,float w){return 1.-smoothstep(w,w+fwidth(a)*1.4,abs(a-.5));}
      void main(){vec3 A=abs(m);vec2 q=A.y>.55?o.xz:A.x>A.z?o.zy:o.xy;float big=vn(q*.9+4.),e=smoothstep(.5,.9,b),l=.78+.16*abs(n.y)+.14*n.x;
      float s=max(stroke(vn(q*vec2(2.1,9.3)+big*2.),.034),stroke(vn(q.yx*vec2(2.7,7.1)+17.),.026))*smoothstep(.40,.50,vn(q*2.9+31.)),p=smoothstep(.45,.62,vn(q*vec2(1.6,4.2)+60.));
      gl_FragColor=vec4(mix(c*(.62+.75*p)*l,vec3(.74,.80,1.),max(s*.82,e*.5)),.86);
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
      gl_FragColor=vec4(c,clamp(.60+grain*.16+light*.22+rim*.14+line*.4-seam*.10+k.y*.35,0.,.97)*k.x);
      #include <colorspace_fragment>
      }`,
  });
}

