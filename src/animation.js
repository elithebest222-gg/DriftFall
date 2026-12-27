// Character rig: AnimationMixer clips split into lower/upper body layers, stride-matched locomotion,
// and a procedural pass (hip turn, spine twist, aim, weapon IK, foot IK, finger poses).
import * as THREE from '../vendor/three/three.module.js';
import { anims, geo, points, pivots } from './assets.js';
import { detailMaterial } from './materials.js';
import { LOOKS, makePerson } from './models/people.js';
import { BODY, BACKBLING, PICKAXES, GLIDERS, WEAPONS, CONSUMABLES, RARITY } from './config.js';
import { clamp, lerp, damp, wrap, smooth } from './util.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
const X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
const LOWER = /^(root|pelvis|thigh|calf|foot|ball)/;
const clipCache = {}, matCache = {};

export function mats(key, make) { return matCache[key] ??= make(); }
export const gearMat = () => mats('gear', () => detailMaterial());
export const accentMat = r => mats('accent' + r, () => detailMaterial({ color: RARITY[r].color }));

/** builds (once per body type) THREE clips for one half of the body */
function clipFor(sex, name, half) {
  const k = `${sex}:${name}:${half}`; if (clipCache[k]) return clipCache[k];
  const c = anims[sex].clips[name]; if (!c) throw new Error('Missing animation ' + name);
  const tr = []; for (const b in c.rot) if (LOWER.test(b) === (half === 'lo')) tr.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', c.rot[b].length > 4 ? c.times : [0], c.rot[b]));
  if (half === 'lo') tr.push(new THREE.VectorKeyframeTrack('pelvis.position', c.times, c.pelvis));
  return clipCache[k] = new THREE.AnimationClip(k, c.dur, tr);
}
const t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), t5 = new V(), t6 = new V(), t7 = new V(), t8 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), q4 = new Q(), m1 = new THREE.Matrix4();
const basis = (x, y, z, out) => out.setFromRotationMatrix(m1.makeBasis(x, y, z));

/** builds a model made of gear meshes: { root, mag, bolt, pump, ... } */
export function makeItem(model, rarity = 0, shadow = true) {
  const root = new THREE.Group(), parts = { root, points: points[model] || {} }; root.name = model;
  for (const p of ['Body', 'Accent', 'Mag', 'Bolt', 'Pump', 'Lid', 'PropL', 'PropR']) {
    const g = geo[`${model}_${p}`]; if (!g) continue; const m = new THREE.Mesh(g, p === 'Accent' ? accentMat(rarity) : gearMat()); m.castShadow = shadow; m.receiveShadow = shadow; m.position.copy(pivots[`${model}_${p}`]); root.add(m); parts[p.toLowerCase()] = m; m.userData.home = m.position.clone();
  }
  if (!root.children.length) throw new Error('Missing gear model ' + model); return parts;
}

// ---- how each weapon class is carried, in an aim-aligned frame centred between the shoulders (x = left, y = up, z = forward)
const HOLD = {
  rifle: { aim: [-.135, -.075, .235], ads: [-.085, -.03, .23], ready: [-.10, -.21, .22, -.36, .34, .10], run: [-.03, -.27, .24, -.42, 1.02, .25] },
  shotgun: { aim: [-.135, -.085, .225], ads: [-.09, -.045, .225], ready: [-.10, -.22, .21, -.38, .36, .10], run: [-.03, -.27, .24, -.42, 1.02, .25] },
  launcher: { aim: [-.2, .015, .12], ads: [-.17, .03, .12], ready: [-.17, -.12, .16, -.2, .3, .05], run: [-.05, -.24, .22, -.3, .9, .2] },
  pistol: { aim: [-.055, -.075, .47], ads: [-.045, -.03, .47], ready: [-.10, -.24, .33, -.5, .25, 0], run: [-.12, -.28, .27, -.7, .5, .1] },
};

/** the measured ground speed of a clip, corrected so that the planted foot stays where it is (tests/play.cjs move checks it). only forward running needs it: it fades to the side */
export const GAIT = { run: .81, sprint: .955 };
export class Character {
  /** look = { outfit, hair, back, pickaxe, glider } */
  constructor(look, o = {}) {
    const id = look.outfit in LOOKS ? look.outfit : 'ranger', def = LOOKS[id], dye = def.hair, P = makePerson(id, mats('person' + dye, () => detailMaterial({ tint: dye, side: THREE.DoubleSide })));
    this.look = look; this.sex = def.sex; this.pack = anims[def.sex]; this.group = new THREE.Group(); this.group.scale.setScalar(BODY); this.model = P.model; this.group.add(this.model); this.bones = {}; for (const b of P.skeleton.bones) this.bones[b.name] = b; this.full = [P.mesh]; const sk = P.skeleton;
    this.skeleton = sk; this.core(); this.mixer = new THREE.AnimationMixer(this.model); this.act = { lo: {}, up: {} }; this.w = { lo: {}, up: {} };
    // state driven by the owner
    this.s = { speed: 0, dir: 0, crouch: 0, grounded: true, vy: 0, slide: false, swim: false, glide: false, skydive: false, pitch: 0, aim: 0, ads: 0, sprint: 0, lean: 0, turn: 0, dead: false, emote: null, ground: null, fire: 0 };
    this.phase = Math.random(); this.t = Math.random() * 2; this.hip = 0; this.one = { lo: null, up: null }; this.air = 0; this.hold = null; this.items = {}; this.rec = 0; this.recV = 0; this.aimW = 0; this.adsW = 0; this.runW = 0; this.holdW = 0; this.crouchW = 0; this.footY = [0, 0, 0]; this.look = look; this.fl = [0, 0];
    this.blink = 2; this.head = 0; if (look.back && BACKBLING[look.back]?.model) this.attachBack(BACKBLING[look.back].model);
    P.mesh.boundingSphere = new THREE.Sphere(new V(0, 1, 0), 2.4); this.thrifty(); def.dress?.(this);
  }
  /** a skin from a 3D file (skinfile.js): the same bones, another body */
  suit(s) { const m = this.full[0]; this.shape = s; m.geometry = this.lod > 0 ? s.far : s.near; m.material = s.materials; this.posed = true; }
  /** people who are not in the picture cost nothing, and those whose pose stays the same for a frame or two (far away) are only moved as a whole */
  thrifty() {
    const G = this.group, sk = this.skeleton, base = THREE.Object3D.prototype.updateMatrixWorld, bones = THREE.Skeleton.prototype.update; let list = null, fresh = true; this.posed = true;
    G.updateMatrixWorld = f => {
      if (!G.visible) return; if (this.posed || !G.parent) { base.call(G, f); this.posed = false; fresh = true; list = null; return; }
      if (!list) { list = []; G.traverse(o => { if (o.isMesh) list.push(o); }); } m1.copy(G.matrixWorld).invert(); G.updateMatrix(); G.matrixWorld.multiplyMatrices(G.parent.matrixWorld, G.matrix); G.matrixWorldNeedsUpdate = false; m1.premultiply(G.matrixWorld); for (const o of list) o.matrixWorld.premultiply(m1);
    };
    sk.update = () => { if (fresh) { fresh = false; bones.call(sk); } };
  }
  core() {
    this.model.updateMatrixWorld(true); const inv = this.model.matrixWorld.clone().invert(); this.order = [];
    // walk the hierarchy so parents always precede children; keep model-space rest transforms
    const visit = (o, par) => { if (o.isBone) { o.mq = new Q(); o.mp = new V(); o.par = par; this.order.push(o); par = o; } for (const c of o.children) visit(c, par); };
    visit(this.model, null); const top = this.order[0]; const pm = inv.clone().multiply(top.parent.matrixWorld); this.topQ = new Q(); this.topP = new V(); pm.decompose(this.topP, this.topQ, t1);
    const CORE = /^(root|pelvis|spine|neck|Head|clavicle|upperarm|lowerarm|hand|thigh|calf|foot|ball)/; this.chain = this.order.filter(b => CORE.test(b.name)); this.fk(this.order);
    for (const b of this.order) { b.rq = b.mq.clone(); b.rp = b.mp.clone(); b.rl = b.quaternion.clone(); }
    const B = this.bones; this.len = {}; for (const s of ['l', 'r']) { this.len['arm' + s] = [B['upperarm_' + s].rp.distanceTo(B['lowerarm_' + s].rp), B['lowerarm_' + s].rp.distanceTo(B['hand_' + s].rp)]; this.len['leg' + s] = [B['thigh_' + s].rp.distanceTo(B['calf_' + s].rp), B['calf_' + s].rp.distanceTo(B['foot_' + s].rp)]; }
    this.footRest = B.foot_l.rp.y; this.hipRest = B.pelvis.rp.y;
    // finger curl axes in bone space
    this.fingers = { l: [], r: [] };
    for (const b of this.order) { const m = /^(thumb|index|middle|ring|pinky)_(0\d)(?!_leaf).*_(l|r)$/.exec(b.name); if (!m || /leaf/.test(b.name)) continue; const right = m[3] === 'r', ax = m[1] === 'thumb' ? new V(right ? 1 : 1, 0, 0) : new V(0, 0, right ? 1 : -1); this.fingers[m[3]].push({ b, thumb: m[1] === 'thumb', idx: m[1] === 'index', ax: ax.applyQuaternion(b.rq.clone().invert()).normalize() }); }
  }
  fk(list) { for (const b of list) { if (b.par) { b.mq.multiplyQuaternions(b.par.mq, b.quaternion); b.mp.copy(b.position).applyQuaternion(b.par.mq).add(b.par.mp); } else { b.mq.multiplyQuaternions(this.topQ, b.quaternion); b.mp.copy(b.position).applyQuaternion(this.topQ).add(this.topP); } } }
  /** premultiply a model-space rotation onto a bone, keeping its position */
  spin(b, q) { b.mq.premultiply(q); this.local(b); }
  local(b) { b.quaternion.copy(b.par ? b.par.mq : this.topQ).invert().multiply(b.mq); }
  action(half, name) { let a = this.act[half][name]; if (!a) { a = this.act[half][name] = this.mixer.clipAction(clipFor(this.sex, name, half)); a.play(); a.paused = false; a.setEffectiveWeight(0); } return a; }
  meta(name) { return this.pack.clips[name]; }

  /** play a clip once over one or both layers. opts: {speed, from, to, half, fade, loop} */
  play(name, o = {}) {
    const m = this.meta(name), one = { name, t: (o.from ?? 0) * m.dur, end: (o.to ?? 1) * m.dur, start: (o.from ?? 0) * m.dur, speed: o.speed ?? 1, w: 0, fade: o.fade ?? .1, loop: !!o.loop, hold: !!o.hold, id: Math.random() };
    for (const h of o.half ? [o.half] : ['lo', 'up']) this.one[h] = one; return one;
  }
  stop(half) { for (const h of half ? [half] : ['lo', 'up']) if (this.one[h]) this.one[h].dying = true; }
  busy(half = 'up') { return !!this.one[half] && !this.one[half].dying; }

  // ------------------------------------------------------------ items
  attach(key, parts, bone, side, off, q) {
    // place an item so that its own axes map onto rest-pose model axes, then store relative to the hand bone
    const b = this.bones[bone], inv = b.rq.clone().invert(); parts.root.quaternion.copy(inv).multiply(q); parts.root.position.copy(off).applyQuaternion(inv); b.add(parts.root); this.items[key] = parts;
  }
  drop(key) { this.posed = true; const p = this.items[key]; if (p) { p.root.removeFromParent(); delete this.items[key]; } }
  attachBack(model) { const p = makeItem(model); this.back = p; const b = this.bones.spine_03, inv = b.rq.clone().invert(); p.root.quaternion.copy(inv); p.root.position.set(0, .04, -.115).applyQuaternion(inv); b.add(p.root); }
  /** what = {type:'pickaxe'|'weapon'|'item'|'build'|null, id, rarity} */
  equip(what) {
    const key = what ? `${what.type}:${what.id}:${what.rarity ?? 0}` : ''; if (key === this.equipKey) return; this.equipKey = key; this.posed = true; for (const k of ['main', 'off']) this.drop(k); if (this.gun) { this.gun.root.removeFromParent(); this.gun = null; }
    this.hold = null; this.one.up = null; this.reload = null; if (!what) return;
    const handQ = basis(t1.set(0, -1, 0), Z, t2.set(-1, 0, 0), new Q());                                  // item +Y -> thumb, +Z -> fingertips (right hand)
    if (what.type === 'pickaxe') { this.attach('main', makeItem(PICKAXES[what.id].model, PICKAXES[what.id].rarity), 'hand_r', 'r', new V(-.075, -.035, .01), handQ); this.hold = { type: 'pickaxe' }; }
    else if (what.type === 'weapon') { const w = WEAPONS[what.id]; this.gun = makeItem(w.model, what.rarity); this.group.add(this.gun.root); this.hold = { type: 'gun', cls: w.hold, def: w, pts: this.gun.points }; }
    else if (what.type === 'item') { const c = CONSUMABLES[what.id]; this.attach('main', makeItem(c.model, c.rarity), 'hand_r', 'r', new V(-.085, -.075, 0), handQ); this.hold = { type: 'item' }; }
    else if (what.type === 'build') { this.attach('main', makeItem('h_wrench'), 'hand_r', 'r', new V(-.075, -.035, .01), handQ); const lq = basis(t1.set(0, 1, 0), Z, t2.set(1, 0, 0), new Q()); this.attach('off', makeItem('h_plan'), 'hand_l', 'l', new V(.08, -.045, 0), lq); this.hold = { type: 'build' }; }
  }
  setGlider(id) { this.posed = true; if (this.glider) { this.glider.root.removeFromParent(); this.glider = null; } if (id) { this.glider = makeItem(GLIDERS[id].model, GLIDERS[id].rarity); this.gliderOpen = 0; this.group.add(this.glider.root); } }
  muzzle(out) { if (!this.gun) return null; this.gun.root.updateWorldMatrix(true, false); return out.copy(this.gun.points.muzzle || t1.set(0, .05, .7)).applyMatrix4(this.gun.root.matrixWorld); }
  eject(out) { if (!this.gun) return null; return out.copy(this.gun.points.eject || t1.set(-.03, .06, .08)).applyMatrix4(this.gun.root.matrixWorld); }
  kick(k = 1) { this.recV += 9 * k; this.boltT = 0; }
  startReload(dur, def) { this.reload = { t: 0, dur, def }; }

  // ------------------------------------------------------------ per-frame
  setLOD(l) { if (l === this.lod) return; this.lod = l; if (this.shape) this.full[0].geometry = l > 0 ? this.shape.far : this.shape.near; for (const m of this.full) m.castShadow = l < 2; if (this.back) this.back.root.visible = l < 2; }
  blend(half, target, k) {
    const W = this.w[half]; let sum = 0; for (const n in target) if (!(n in W)) W[n] = 0;
    for (const n in W) { W[n] = lerp(W[n], target[n] || 0, k); if (W[n] < .004 && !target[n]) W[n] = 0; sum += W[n]; }
    return sum || 1;
  }
  update(dt) {
    const s = this.s, B = this.bones, M = this.pack.clips; dt = Math.min(dt, .1); this.t += dt; this.posed = true;
    this.crouchW = damp(this.crouchW, s.crouch ? 1 : 0, 14, dt); this.aimW = damp(this.aimW, s.aim ? 1 : 0, s.aim ? 24 : 9, dt); this.adsW = damp(this.adsW, s.ads ? 1 : 0, 16, dt); this.runW = damp(this.runW, s.sprint && !s.aim && s.speed > 5.8 && s.grounded ? 1 : 0, 10, dt);
    // --- locomotion weights
    const v = s.speed, lo = {}; let stride = 1, back = false; const d = s.dir, moving = v > .35 && s.grounded && !s.slide && !s.swim;
    if (s.down && !s.swim) { const mv = clamp(v / .5); lo.crawl = mv; lo.downed = 1 - mv; stride = M.crawl.speed * M.crawl.dur; } else if (s.swim) { lo[v > .6 ? 'swim' : 'swimidle'] = 1; } else if (s.slide) lo.slide = 1; else if (!s.grounded) lo.fall = 1;
    else {
      const c = this.crouchW, mv = clamp(v / .8), rw = smooth(1.6, 4.6, v), sw = smooth(5.9, 7.4, v) * (Math.abs(d) < 1.2 ? 1 : 0); lo.idle = (1 - mv) * (1 - c); lo.crouch = (1 - mv) * c; lo.crouchwalk = mv * c; lo.walk = mv * (1 - rw) * (1 - c); lo.run = mv * rw * (1 - sw) * (1 - c); lo.sprint = mv * sw * (1 - c);
      const ahead = clamp(Math.cos(s.dir)); let len = 0, tw = 0; for (const n of ['walk', 'run', 'sprint', 'crouchwalk']) { len += (lo[n] || 0) * M[n].speed * lerp(1, GAIT[n] || 1, ahead) * M[n].dur; tw += lo[n] || 0; } stride = tw > .01 ? len / tw : 1;
    }
    // hips face the travel direction; past ~100 degrees run backwards instead
    let hip = 0, legs = 0; if (moving) { back = Math.abs(d) > 1.75; hip = back ? wrap(d - Math.PI) : d; const full = hip; hip = clamp(hip, -1.12, 1.12); legs = full - hip; } else hip = clamp(s.twist || 0, -1.2, 1.2);
    // standing still the feet stay planted while the torso turns; past the limit the owner steps them round (s.stepping)
    this.hip = damp(this.hip, hip, moving ? 12 : 60, dt); this.legs = damp(this.legs || 0, legs, 12, dt); const st = this.stepW = damp(this.stepW || 0, !moving && s.stepping ? 1 : 0, 14, dt); if (st > .02 && !moving && s.grounded) { lo[this.crouchW > .5 ? 'crouchwalk' : 'walk'] = (lo[this.crouchW > .5 ? 'crouchwalk' : 'walk'] || 0) + st * 1.1; }
    this.phase = (this.phase + (moving ? v / stride * dt * (back ? -1 : 1) : st * dt * 1.9) + 1) % 1;
    const up = { ...lo }; if (s.swim && this.hold?.type === 'gun') up.swimidle = 1;
    if (s.glide) { for (const k in up) delete up[k]; up.fall = 1; } if (s.skydive) { for (const h of [lo, up]) { for (const k in h) delete h[k]; h.swimidle = 1; } }
    for (const half of ['lo', 'up']) {
      const o = this.one[half]; let ow = 0;
      if (o) { if (half === 'lo' || this.one.lo !== o) o.t += dt * o.speed; if (o.t >= o.end) { if (o.loop) o.t = o.start + (o.t - o.end) % Math.max(.01, o.end - o.start); else { o.t = o.end; if (!o.hold) o.dying = true; } } o['w' + half] = toward1(o['w' + half] || 0, o.dying ? 0 : 1, dt / o.fade); ow = o['w' + half]; if (o.dying && ow <= 0) { this.one[half] = null; ow = 0; } }
      const sum = this.blend(half, half === 'lo' ? lo : up, 1 - Math.exp(-13 * dt)), W = this.w[half], e = ow * ow * (3 - 2 * ow);
      for (const n in this.act[half]) if (!(n in W) && (!o || n !== o.name)) this.act[half][n].setEffectiveWeight(0);
      for (const n in W) { const w = W[n] / sum * (1 - e) + (o && this.one[half] && o.name === n ? e : 0); if (w <= 0 && !this.act[half][n]) continue; const a = this.action(half, n), m = M[n]; a.setEffectiveWeight(w); a.time = m.speed ? ((this.phase + m.steps[0]) % 1) * m.dur : (this.t % m.dur); }
      if (o && this.one[half]) { const a = this.action(half, o.name); if (!(o.name in W)) a.setEffectiveWeight(e); a.time = Math.min(o.t, M[o.name].dur - .001); }
    }
    // the mixer only rewrites values that changed, so hand it back its own output before evaluating
    for (const b of this.order) if (b.mixQ) b.quaternion.copy(b.mixQ); if (this.mixP) B.pelvis.position.copy(this.mixP);
    this.mixer.update(0);
    for (const b of this.order) (b.mixQ ??= new Q()).copy(b.quaternion); (this.mixP ??= new V()).copy(B.pelvis.position);
    // --- procedural pass in model space
    this.fk(this.chain); const pelvis = B.pelvis, spine = [B.spine_01, B.spine_02, B.spine_03], emote = s.emote || s.dead || (s.down && !s.swim); const full = !emote;
    for (let t = Math.min(dt, .5); t > 1e-6; t -= 1 / 60) { const h = Math.min(t, 1 / 60); this.rec += this.recV * h; this.recV += (-this.rec * 420 - this.recV * 26) * h; }   // in small steps: people far away or behind the camera are animated every few frames only, and a spring grows without end when its step is too long
    this.head = damp(this.head, clamp(s.pitch, -.9, .9), 14, dt);
    const gunW = this.hold?.type === 'gun' && full && !s.glide && !s.skydive && !s.swim && !s.climb ? 1 : 0; for (const k in this.items) this.items[k].root.visible = !s.swim && !s.glide && !s.skydive && !s.climb; this.holdW = damp(this.holdW, gunW || ((this.hold?.type === 'build' || this.hold?.type === 'item') && full && !s.glide && !s.skydive && !s.swim && !s.climb && !this.busy('up') ? 1 : 0), 16, dt);
    if (full && !s.skydive) {
      const lean = clamp(s.lean, -1, 1); if (Math.abs(this.hip) > .005 || lean) { q1.setFromAxisAngle(Y, this.hip); q2.setFromAxisAngle(Z, -lean * .13); this.spin(pelvis, q1.premultiply(q2)); }
      // sideways steps: the thighs turn out for whatever the pelvis cannot reach, so the feet track the ground
      if (Math.abs(this.legs) > .005) for (const b of [B.thigh_l, B.thigh_r]) { b.mq.multiplyQuaternions(b.par.mq, b.quaternion); this.spin(b, q1.setFromAxisAngle(Y, this.legs)); }
      // upper body always faces the aim direction; the pitch is shared along the spine
      const stance = this.hold?.type === 'gun' && this.hold.cls !== 'pistol' ? this.aimW * .42 : 0, pw = lerp(.35, .72, this.aimW) * (this.hold ? 1 : .6);
      spine.forEach((b, i) => { b.mq.multiplyQuaternions(b.par.mq, b.quaternion); b.mp.copy(b.position).applyQuaternion(b.par.mq).add(b.par.mp); q1.setFromAxisAngle(Y, (-this.hip - stance) / 3); q2.setFromAxisAngle(X, -this.head * pw / 3 + this.aimW * .05 - this.crouchW * this.holdW * .17); this.spin(b, q1.premultiply(q2)); });
      this.fk([B.neck_01, B.Head]); q1.setFromAxisAngle(Y, stance * .92 + clamp(s.turn, -.5, .5)); q2.setFromAxisAngle(X, -this.head * (1 - pw) * .8 + this.adsW * .06); q3.setFromAxisAngle(Z, this.adsW * -.12); this.spin(B.Head, q1.premultiply(q2).premultiply(q3));
    }
    if (s.skydive) { q1.setFromAxisAngle(X, 1.15); this.spin(pelvis, q1); }
    this.fk(this.chain);
    if (s.climb) this.holdW = 0; if (this.holdW > .01) this.arms(dt); else if (this.gun) this.gun.root.visible = false;
    if (s.climb) this.grab(s.climb); if (s.glide) this.hang(dt); if (this.hold?.type === 'pickaxe' && this.one.up?.name === 'chop') this.chopArm(this.one.up.wup || 0);
    if (s.grounded && s.ground && full && !s.slide && !(this.lod > 0)) this.feet(dt); else this.footY[2] = damp(this.footY[2], 0, 12, dt), pelvis.position.y;
    this.pose();
    if (this.back?.root && this.back.root.name === 'b_drone') this.back.root.position.y += Math.sin(this.t * 3) * .0006;
  }
  pose() {
    // finger poses
    const h = this.hold, L = h ? (h.type === 'gun' ? .95 : h.type === 'build' ? .8 : .25) : .25, R = h ? 1.12 : .25;
    for (const [side, k] of [['l', this.s.glide ? 1.2 : L], ['r', this.s.glide ? 1.2 : R]]) for (const f of this.fingers[side]) { const a = f.thumb ? .28 * k : f.idx && side === 'r' && h?.type === 'gun' ? .55 : k; f.b.quaternion.copy(f.b.rl).multiply(q1.setFromAxisAngle(f.ax, a)); }
  }
  /** two-bone IK in model space. target/pole are model-space */
  ik(a, b, c, target, pole, len, w) {
    const A = a.mp, l1 = len[0], l2 = len[1]; t1.copy(target); if (w < 1) t1.lerpVectors(c.mp, target, w); t2.subVectors(t1, A); let D = t2.length(); D = clamp(D, .08, (l1 + l2) * .9985); t2.normalize(); const ca = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D);
    t3.copy(pole).addScaledVector(t2, -pole.dot(t2)).normalize(); t4.copy(A).addScaledVector(t2, ca * l1).addScaledVector(t3, Math.sqrt(Math.max(0, 1 - ca * ca)) * l1); t5.copy(A).addScaledVector(t2, D);
    q1.setFromUnitVectors(t6.subVectors(b.mp, A).normalize(), t3.subVectors(t4, A).normalize()); this.spin(a, q1); b.mq.multiplyQuaternions(a.mq, b.quaternion); b.mp.copy(b.position).applyQuaternion(a.mq).add(A); c.mp.copy(c.position).applyQuaternion(b.mq).add(b.mp);
    q1.setFromUnitVectors(t6.subVectors(c.mp, b.mp).normalize(), t3.subVectors(t5, b.mp).normalize()); this.spin(b, q1); c.mq.multiplyQuaternions(b.mq, c.quaternion); c.mp.copy(c.position).applyQuaternion(b.mq).add(b.mp);
  }
  arms(dt) {
    const B = this.bones, s = this.s, w = this.holdW, C = _c.copy(B.upperarm_l.mp).add(B.upperarm_r.mp).multiplyScalar(.5);
    if (this.hold?.type === 'build') {
      // blueprint in the left hand, wrench in the right: held up and out, so both can be seen from behind
      const bob = Math.sin(this.t * 2) * .006; this.ik(B.upperarm_l, B.lowerarm_l, B.hand_l, _a.set(.5, -.0 + bob, .2).add(C), _p.set(.6, -1, -.2), this.len.arml, w); this.hand(B.hand_l, 'l', _q.setFromEuler(_e.set(-.35, -.35, 0)), 'plan', w);
      this.ik(B.upperarm_r, B.lowerarm_r, B.hand_r, _a.set(-.46, .02 - bob, .2).add(C), _p.set(-.7, -1, -.1), this.len.armr, w); this.hand(B.hand_r, 'r', _q.setFromEuler(_e.set(-.2, -.25, -.15)), 'grip', w); return;
    }
    if (this.hold?.type === 'item') {
      // carry at the chest; drinking tips the bottle to the mouth, bandaging works across the body
      const u = this.useW = damp(this.useW || 0, s.use ? 1 : 0, 9, dt), dr = s.use === 'drink' ? 1 : 0, bob = Math.sin(this.t * (s.use ? 7 : 2)) * (s.use ? .012 : .005);
      this.ik(B.upperarm_r, B.lowerarm_r, B.hand_r, _a.set(lerp(-.16, dr ? -.05 : .02, u), lerp(-.24, dr ? .06 : -.16, u) + bob, lerp(.33, dr ? .2 : .27, u)).add(C), _p.set(-.8, -.8, -.1), this.len.armr, w); this.hand(B.hand_r, 'r', _q.setFromEuler(_e.set(lerp(-.1, dr ? -1.5 : -.3, u), lerp(.35, .9, u), 0)), 'grip', w);
      if (s.use === 'wrap') { this.ik(B.upperarm_l, B.lowerarm_l, B.hand_l, _a.set(.16, -.2 - bob, .27).add(C), _p.set(.8, -1, 0), this.len.arml, u * w); } return;
    }
    if (!this.gun) return; const g = this.gun, H = HOLD[this.hold.cls], aim = this.aimW, ads = this.adsW * aim, run = this.runW, def = this.hold.def; g.root.visible = true;
    // blend carry poses: offset + euler (pitch, yaw, roll)
    const rd = H.ready, rn = H.run, mix = (i) => lerp(lerp(rd[i], rn[i], run), i < 3 ? lerp(H.aim[i], H.ads[i], ads) : 0, aim), px = mix(0), py = mix(1), pz = mix(2); let pitch = mix(3), yaw = mix(4), roll = mix(5); const aimP = this.head * lerp(.55, 1, aim);
    const br = Math.sin(this.t * 1.9) * .004; let rx = 0, ry = 0, rz = 0; this.boltT = (this.boltT ?? 9) + dt;
    // reload choreography: tip the gun, left hand travels mag -> belt -> mag
    let hl = null, k = 0; const pts = g.points, gl = pts.gripL || _v.set(0, .02, .3), mg = pts.mag || _v2.set(0, -.05, .12);
    if (this.reload) {
      const r = this.reload; r.t += dt; const u = r.t / r.dur; if (u >= 1) this.reload = null; else {
        const sm = (a, b) => smooth(a, b, u), tip = sm(0, .14) * (1 - sm(.84, 1)); rx = -.18 * tip; ry = .16 * tip; rz = (def.perShell ? -.55 : .45) * tip; k = sm(.04, .2) * (1 - sm(.84, .97));
        const away = sm(.26, .44) * (1 - sm(.5, .68)); hl = _h.set(mg.x + .02, mg.y - .05, mg.z).lerp(_v3.set(.16, -.36, -.02), away); if (g.mag && !def.perShell) { g.mag.position.copy(g.mag.userData.home); g.mag.position.y -= away * .3; g.mag.position.x += away * .1; g.mag.visible = !(u > .4 && u < .52); g.mag.rotation.z = away * .6; }
        if (g.bolt) g.bolt.position.z = g.bolt.userData.home.z - .06 * smooth(.76, .82, u) * (1 - smooth(.84, .88, u));
      }
    } else { if (g.mag) { g.mag.position.copy(g.mag.userData.home); g.mag.rotation.z = 0; g.mag.visible = true; } const b = this.boltT; if (g.bolt) g.bolt.position.z = g.bolt.userData.home.z - (def.bolt ? .09 * smooth(.35, .5, b) * (1 - smooth(.62, .78, b)) : .045 * Math.max(0, 1 - b / .07)); if (g.pump) { const p = smooth(.32, .44, b) * (1 - smooth(.5, .66, b)); g.pump.position.z = g.pump.userData.home.z - .1 * p; k = p; if (p > 0) hl = _h.copy(gl).setZ(gl.z - .1 * p); } }
    _q.setFromEuler(_e.set(-(aimP + pitch + this.rec * .10 + rx), yaw + ry, roll + rz, 'YXZ')); _qa.setFromAxisAngle(X, -aimP);
    _g.set(px, py + br, pz - this.rec * .055).applyQuaternion(_qa).add(C); g.root.position.copy(_g); g.root.quaternion.copy(_q);
    // right hand on the grip, left hand on the fore-end (or the magazine while reloading)
    this.ik(B.upperarm_r, B.lowerarm_r, B.hand_r, _a.set(-.012, -.028, -.082).applyQuaternion(_q).add(_g), _p.set(-.75, -.9, -.15), this.len.armr, w); this.hand(B.hand_r, 'r', _q, 'grip', w);
    const pist = this.hold.cls === 'pistol'; _v4.copy(gl); if (hl) _v4.lerp(hl, k); _a.copy(_v4).add(pist && !hl ? _v5.set(.045, -.035, -.075) : _v5.set(.035, -.068, -.045)).applyQuaternion(_q).add(_g); this.ik(B.upperarm_l, B.lowerarm_l, B.hand_l, _a, _p.set(.55, -1, -.1), this.len.arml, w); this.hand(B.hand_l, 'l', _q, pist && !hl ? 'wrap' : 'fore', w);
  }
  /** orient a hand for a grip style relative to an object rotation */
  hand(b, side, q, style, w) {
    const T = GRIPS[side + style] ??= gripQuat(side, style); q4.copy(q).multiply(T).multiply(b.rq); b.mq.slerp(q4, w); this.local(b);
  }
  chopArm(w) {
    // second hand follows the pickaxe handle during swings
    const B = this.bones, it = this.items.main; if (!it || w < .02) return; const h = B.hand_r; _v.set(0, 0, 1).applyQuaternion(q1.copy(h.mq).multiply(q2.copy(h.rq).invert())); _a.copy(h.mp).addScaledVector(_v, -.17); if (_a.distanceTo(B.upperarm_l.mp) > (this.len.arml[0] + this.len.arml[1]) * 1.05) return;
    this.ik(B.upperarm_l, B.lowerarm_l, B.hand_l, _a, _p.set(.6, -1, 0), this.len.arml, w * .9);
  }
  /** both hands on the edge while climbing. y and z: where the edge is, seen from the feet, in metres */
  grab({ w, y, z }) { if (w < .02) return; const B = this.bones, k = this.group.scale.x || 1; for (const s of ['l', 'r']) { const m = s === 'l' ? 1 : -1; this.ik(B['upperarm_' + s], B['lowerarm_' + s], B['hand_' + s], t7.set(m * .23, y / k + .05, z / k), t8.set(m * .7, -.5, -.5), this.len['arm' + s], w); } }
  hang(dt) {
    const B = this.bones, g = this.glider; this.gliderOpen = Math.min(1, (this.gliderOpen || 0) + dt * 3.2); const e = 1 - (1 - this.gliderOpen) ** 3, sw = Math.sin(this.t * 1.6) * .03;
    for (const [s, x] of [['l', 1], ['r', -1]]) { _a.set(x * .27, 2.02 + sw * x, .06); this.ik(B['upperarm_' + s], B['lowerarm_' + s], B['hand_' + s], _a, _p.set(x * .8, -.4, -.5), this.len['arm' + s], 1); this.hand(B['hand_' + s], s, _q.identity(), 'bar', 1); }
    if (g) { g.root.position.copy(B.hand_l.mp).add(B.hand_r.mp).multiplyScalar(.5); g.root.position.y += .07; g.root.position.z += .03; g.root.scale.set(.2 + .8 * e, .25 + .75 * e, .2 + .8 * e); g.root.rotation.z = -this.s.lean * .18; }
  }
  feet(dt) {
    // lift feet to the real ground under them and lower the pelvis so both can reach
    const B = this.bones, g = this.s.ground, y = this.footY, o = []; for (const f of ['l', 'r']) o.push(clamp(g(B['foot_' + f].mp), -.42, .42)); const k = 1 - Math.exp(-16 * dt), calm = 1 - smooth(3, 6.5, this.s.speed) * .75; y[0] = lerp(y[0], o[0] * calm, k); y[1] = lerp(y[1], o[1] * calm, k); const low = Math.min(y[0], y[1], 0); y[2] = lerp(y[2], low, k);
    if (Math.abs(y[0]) + Math.abs(y[1]) + Math.abs(y[2]) < .004) return; const p = B.pelvis; _v.set(0, y[2], 0).applyQuaternion(q1.copy(p.par ? p.par.mq : this.topQ).invert()); p.position.add(_v); const goal = ['l', 'r'].map((f, i) => { const m = B['foot_' + f]; return m.mp.clone().add(_v2.set(0, y[i], 0)); }), keep = ['l', 'r'].map(f => B['foot_' + f].mq.clone());
    this.fk(this.chain); ['l', 'r'].forEach((f, i) => { const kn = _p.set(0, 0, 1).applyAxisAngle(Y, this.hip); this.ik(B['thigh_' + f], B['calf_' + f], B['foot_' + f], goal[i], kn.clone(), this.len['leg' + f], 1); const b = B['foot_' + f]; b.mq.copy(keep[i]); this.local(b); });
  }
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); this.group.removeFromParent(); this.skeleton.dispose(); }
}
const toward1 = (a, b, d) => a < b ? Math.min(b, a + d) : Math.max(b, a - d);
const _a = new V(), _p = new V(), _c = new V(), _g = new V(), _h = new V(), _v = new V(), _v2 = new V(), _v3 = new V(), _v4 = new V(), _v5 = new V(), _q = new Q(), _qa = new Q(), _e = new THREE.Euler();
const GRIPS = {};
/** rotation taking the rest-pose hand (fingers f, palm p, thumb t) to a grip described by where fingers and palm should point */
function gripQuat(side, style) {
  const r = side === 'r', f0 = new V(r ? -1 : 1, 0, 0), p0 = new V(0, -1, 0);
  const [f, p] = { rgrip: [[.12, -.42, .9], [1, 0, -.12]], lfore: [[-.72, .28, .64], [-.25, .95, -.1]], lwrap: [[-.55, -.15, .82], [-.8, .1, -.55]], lplan: [[.1, .1, 1], [0, 1, 0]], rbar: [[0, 1, .15], [0, 0, 1]], lbar: [[0, 1, .15], [0, 0, 1]] }[side + style];
  const F = new V(...f).normalize(), P = new V(...p); P.addScaledVector(F, -P.dot(F)).normalize(); const T0 = new V().crossVectors(f0, p0), T = new V().crossVectors(F, P);
  const a = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f0, p0, T0)), b = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, P, T)); return b.multiply(a.invert());
}
