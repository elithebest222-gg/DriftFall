// Character rig: AnimationMixer clips split into lower/upper body layers, stride-matched locomotion,
// and a procedural pass (hip turn, spine twist, aim, weapon IK, foot IK, finger poses).
import { makeTool } from './tools.js';
import * as THREE from '../vendor/three/three.module.js';
import { anims, geo, points, pivots } from './assets.js';
import { detailMaterial } from './materials.js';
import { LOOKS, makePerson } from './models/people.js';
import { GEAR } from './gear.js';
import { wrapMat } from './wraps.js';
import { BODY, BACKBLING, PICKAXES, GLIDERS, WEAPONS, CONSUMABLES, RARITY, skinFor } from './config.js';
import { clamp, lerp, damp, wrap, smooth } from './util.js';

/** fresh: the movements of moves.js instead of the ones from the clips file (main.js switches them on), skin: a character that only this browser knows (testset.js), dash: running ahead looks like sprinting */
export const STYLE = { fresh: false, skin: null, dash: true }, worn = look => STYLE.skin ? { ...look, outfit: STYLE.skin, back: look.back === 'pack' ? 'none' : look.back } : look;   // the plain backpack would only hide it
const DIRS = ['n', 'nw', 'w', 'sw', 's', 'se', 'e', 'ne'], N = 't:', ALIAS = { build: 'plan_place', trace: 'plan_edit' };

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
/** new clips under old names: what was built from the old ones goes */
export function forgetMoves() { for (const k in clipCache) if (k.includes(':' + N)) delete clipCache[k]; }
const t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), t5 = new V(), t6 = new V(), t7 = new V(), t8 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), q4 = new Q(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), ONE = new V(1, 1, 1);
const basis = (x, y, z, out) => out.setFromRotationMatrix(m1.makeBasis(x, y, z));

/** builds a model made of gear meshes: { root, mag, bolt, pump, ... }. wrap: the pattern around a gun (wraps.js). what shows the rarity and the bolt stay as they are */
export function makeItem(model, rarity = 0, shadow = true, wrap = null) {
  if (GEAR[model]) return GEAR[model].make(m => makeItem(m, rarity, shadow), shadow);
  const tool = makeTool(model, shadow); if (tool) return tool;
  const root = new THREE.Group(), parts = { root, points: points[model] || {} }, skin = wrap && wrapMat(wrap) || gearMat(); root.name = model;
  for (const p of ['Body', 'Accent', 'Mag', 'Bolt', 'Pump', 'Lid', 'PropL', 'PropR', 'Barrel', 'Lever']) {
    const g = geo[`${model}_${p}`]; if (!g) continue; const m = new THREE.Mesh(g, p === 'Accent' ? accentMat(rarity) : p === 'Bolt' ? gearMat() : skin); m.castShadow = shadow; m.receiveShadow = shadow; m.position.copy(pivots[`${model}_${p}`]); root.add(m); parts[p.toLowerCase()] = m; m.userData.home = m.position.clone();
  }
  if (!root.children.length) throw new Error('Missing gear model ' + model); return parts;
}

// ---- how each weapon class is carried, in an aim-aligned frame centred between the shoulders (x = left, y = up, z = forward)
const HOLD = {
  rifle: { aim: [-.177, -.01, .18], ads: [-.16, .01, .18], ready: [-.10, -.21, .22, -.36, .34, .10], run: [-.03, -.27, .24, -.42, 1.02, .25] },
  shotgun: { aim: [-.187, .03, .185], ads: [-.165, .035, .185], ready: [-.10, -.22, .21, -.38, .36, .10], run: [-.03, -.27, .24, -.42, 1.02, .25] },
  launcher: { aim: [-.225, .015, .21], ads: [-.2, .03, .2], ready: [-.17, -.12, .16, -.2, .3, .05], run: [-.05, -.24, .22, -.3, .9, .2] },
  pistol: { aim: [-.15, .0, .435], ads: [-.12, .015, .435], ready: [-.10, -.24, .33, -.5, .25, 0], run: [-.12, -.28, .27, -.7, .5, .1] },
  dual: { aim: [-.25, -.02, .43], ads: [-.22, -.01, .44], ready: [-.17, -.25, .31, -.45, .1, 0], run: [-.19, -.29, .25, -.6, .2, .1] },   // the right one. the left one is its mirror image
  low: { aim: [-.15, -.3, .13], ads: [-.13, -.26, .15], ready: [-.13, -.33, .15, -.24, .3, .05], run: [-.08, -.32, .18, -.3, .8, .15] },
};
/** where the wrist of the right hand is, seen from the grip of a gun (left, up, ahead). for the left hand of two pistols it is the mirror image */
const WRIST = new V(-.013, -.045, -.095);
/** where the handle of the pickaxe goes through the right hand, in the T-pose */
const HAFT = new V(-.075, -.035, .01);
/** which arms a movement has: what somebody holds -> the end of its name (moves.js: install) */
const KIND = h => !h ? 'free' : h.type === 'pickaxe' ? 'pick' : h.type !== 'gun' ? 'free' : h.cls === 'pistol' || h.cls === 'dual' ? 'pistol' : 'ar', CARRIED = { ar: /_ar$|sprint_shotgun$|fall_aim$/, pistol: /_pistol$/, pick: /_pick$/, free: /^$/ };
// ---- the pickaxe is always in both hands. the same frame: where the right hand is, which way the handle points, which way the spike points. RH, LH: how far up the handle the hands are
const RH = .07, LH = -.13, PALM = .08, grip = (hand, up, spike, o) => { const y = new V(...up).normalize(), z = new V(...spike); z.addScaledVector(y, -z.dot(y)).normalize(); return { p: new V(...hand), q: basis(new V().crossVectors(y, z), y, z, new Q()), ...o }; };
/** SWING: how long a swing takes. HEWS: clips in which the pickaxe is moved. HAND: how long one swing needs to take over from another. SETTLE: how long the arms take from one thing in the hands to the next */
const SWING = .54, HEWS = /^(t:)?(chop|pick_equip)/, HAND = .1, SETTLE = .2;
const ARMS = ['l', 'r'].flatMap(s => ['clavicle_', 'upperarm_', 'lowerarm_', 'hand_'].map(b => b + s)), _off = new THREE.Quaternion(), _h0 = { l: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, r: { p: new THREE.Vector3(), q: new THREE.Quaternion() } };
/** HIGH: carrying it, the right hand is closer to the head than in a swing */
const HIGH = .28, TOOL = {
  ready: grip([-.36, -.17, .12], [-.86, .38, -.34], [-.3, -.1, 1]), run: grip([-.33, -.2, .14], [-.78, .56, -.28], [-.3, -.1, 1]),
  // at: how much of the swing has passed. the hit counts at .43. ease: over 1 it speeds up, under 1 it slows down. turn, bend: the back
  chop: [grip([-.24, .08, .18], [-.42, .72, -.5], [0, .64, .77], { at: 0 }), grip([-.24, .13, .12], [-.4, .62, -.68], [0, .74, .67], { at: .2, ease: .7 }), grip([-.16, -.05, .38], [-.3, .16, .94], [.25, -.95, .25], { at: .43, ease: 1.7 }), grip([.08, -.26, .36], [.78, -.42, .46], [.05, -.8, -.6], { at: .64, ease: .75 }), grip([.06, .02, .26], [.56, .66, -.5], [0, .64, .77], { at: 1 })],
  chop_2: [grip([.06, .02, .26], [.56, .66, -.5], [0, .64, .77], { at: 0 }), grip([.05, .08, .2], [.52, .56, -.64], [0, .74, .67], { at: .2, ease: .7 }), grip([-.08, -.05, .4], [.22, .16, .96], [-.25, -.95, .2], { at: .43, ease: 1.7 }), grip([-.26, -.27, .24], [-.78, -.42, .46], [-.05, -.8, -.6], { at: .64, ease: .75 }), grip([-.24, .08, .18], [-.42, .72, -.5], [0, .64, .77], { at: 1 })],
  chop_rest: [grip([-.24, .08, .18], [-.42, .72, -.5], [0, .64, .77], { at: 0 }), { at: 1 }],
  pick_equip: [grip([-.24, .15, -.06], [.1, .2, -.97], [0, .95, .3], { at: 0 }), grip([-.24, .12, .24], [-.35, .9, -.25], [.1, .2, .97], { at: .42, ease: 1.3 }), { at: 1 }],
  // the swing of the movements from before
  swing: [{ at: 0, turn: 0, bend: 0 }, grip([-.23, .1, .16], [-.5, .68, -.54], [0, .64, .77], { at: .22, ease: .7, turn: -.36, bend: -.08 }), grip([-.2, -.04, .36], [-.36, .16, .92], [.25, -.95, .25], { at: .43, ease: 1.7, turn: .12, bend: .16 }), grip([.1, -.25, .37], [.78, -.42, .46], [.05, -.8, -.6], { at: .64, ease: .75, turn: .42, bend: .22 }), { at: 1, turn: 0, bend: 0 }],
};

/** how many seconds the movements of a file take for what the game does with them, and how strongly. ours are made for the speed the game plays them at. DRAW: taking out a gun */
const TAKES = { throw: [.65], pickup: [.42], chestopen: [.5], cardpick: [.8], hit: [.4, .9], hithead: [.45, .65], door: [.5] }, DRAW = .45;
/** the measured ground speed of a clip, corrected so that the planted foot stays where it is (tests/play.cjs move checks it). only forward running needs it: it fades to the side */
export const GAIT = { run: .81, sprint: .955 };
export class Character {
  /** look = { outfit, hair, back, pickaxe, glider } */
  constructor(look, o = {}) {
    const id = look.outfit in LOOKS && look.outfit !== 'ranger' ? look.outfit : skinFor(look.outfit), def = LOOKS[id], dye = def.hair, P = makePerson(id, mats('person' + dye, () => detailMaterial({ tint: dye, side: THREE.DoubleSide })));
    this.look = look; this.sex = def.sex; this.pack = anims[def.sex]; this.group = new THREE.Group(); this.group.scale.setScalar(BODY); this.model = P.model; this.group.add(this.model); this.bones = {}; for (const b of P.skeleton.bones) this.bones[b.name] = b; this.full = [P.mesh]; const sk = P.skeleton;
    this.skeleton = sk; this.core(); this.mixer = new THREE.AnimationMixer(this.model); this.act = { lo: {}, up: {} }; this.w = { lo: {}, up: {} };
    // state driven by the owner
    this.s = { speed: 0, dir: 0, crouch: 0, grounded: true, vy: 0, swim: false, glide: false, skydive: false, pitch: 0, aim: 0, ads: 0, sprint: 0, lean: 0, turn: 0, carries: false, rides: null, dead: false, emote: null, ground: null, fire: 0 };
    this.phase = Math.random(); this.t = Math.random() * 2; this.hip = 0; this.one = { lo: null, up: null }; this.air = 0; this.hold = null; this.items = {}; this.rec = 0; this.recV = 0; this.aimW = 0; this.adsW = 0; this.runW = 0; this.holdW = 0; this.crouchW = 0; this.footY = [0, 0, 0]; this.look = look; this.fl = [0, 0]; this.hew = { w: 0 };
    this.blink = 2; this.head = this.talk = 0; this.lip = null; if (look.back && BACKBLING[look.back]?.model) this.attachBack(BACKBLING[look.back].model);
    P.mesh.boundingSphere = new THREE.Sphere(new V(0, 1, 0), 2.4); this.thrifty(); def.dress?.(this);
  }
  /** a skin from a 3D file (skinfile.js): the same bones, another body. its shoulders may be narrower than ours or its arms longer, so the joints go where it has them, and the bones remember the pose it was made in */
  suit(s) {
    if (this.over) return; if (this.shape) this.shape.users--; s.users = (s.users || 0) + 1;
    const m = this.full[0], sk = this.skeleton, n = s.inv.length; for (const h of this.help || []) h.b.removeFromParent(); this.help = null; if (this.lip) this.lip.visible = false; sk.bones.length = n; const now = sk.bones.map(b => b.quaternion.clone()), hip = this.bones.pelvis.position.clone(); sk.bones.forEach((b, i) => { b.quaternion.copy(b.rl); b.position.copy(s.joints[i].p); }); this.core(); sk.bones.forEach((b, i) => b.quaternion.copy(now[i])); this.bones.pelvis.position.copy(hip); sk.boneInverses = s.inv.map(i => i.clone());
    this.shape = s; if (s.soft) this.limber(); this.body(); this.posed = true;
  }
  /** the helpers between the bones for a body from a file (skinfile.js: supple), in its order: which bone they follow, how much of its swing and of its turning */
  limber() {
    const sk = this.skeleton, B = this.bones, inv = i => sk.boneInverses[i], L = this.help = []; for (const [n, swing, turn, bend] of [['upperarm', .5, 0], ['upperarm', 1, .3], ['lowerarm', .5, .5, 1], ['hand', 0, .4], ['hand', .5, .75], ['calf', .5, .5, 1]]) for (const s of ['_l', '_r']) {
      const o = B[n + s], i = sk.bones.indexOf(o), rest = new Q().setFromRotationMatrix(m1.copy(inv(sk.bones.indexOf(o.parent))).multiply(m2.copy(inv(i)).invert())), kid = B[{ upperarm: 'lowerarm', lowerarm: 'hand', calf: 'foot' }[n] + s], a = n === 'hand' ? o.position.clone().normalize() : kid.position.clone().normalize().applyQuaternion(rest), b = new THREE.Bone(); b.matrixAutoUpdate = false; o.parent.add(b); L.push({ b, o, rest, back: rest.clone().invert(), a, swing, turn, bend, was: 0 }); sk.bones.push(b); sk.boneInverses.push(inv(i).clone());
    }
    { const o = B.Head, i = sk.bones.indexOf(o), b = new THREE.Bone(), M = this.shape.mouth; b.matrixAutoUpdate = false; o.add(b); L.push({ b, jaw: M && { p: M.p.clone().applyMatrix4(inv(i)), a: new V(1, 0, 0).transformDirection(inv(i)), turn: M.turn }, was: 0 }); sk.bones.push(b); sk.boneInverses.push(inv(i).clone()); }
    sk.boneTexture?.dispose(); sk.boneTexture = null; sk.boneMatrices = new Float32Array(sk.bones.length * 16); sk.computeBoneTexture(); this.flex();
  }
  flex() {
    for (const h of this.help) {
      if (h.jaw !== undefined) { if (h.jaw && h.was !== this.talk) { const { p, a, turn } = h.jaw; h.was = this.talk; h.b.matrix.makeRotationFromQuaternion(q1.setFromAxisAngle(a, turn * h.was)); t1.copy(p).applyMatrix4(h.b.matrix); h.b.matrix.setPosition(p.x - t1.x, p.y - t1.y, p.z - t1.z); h.b.matrixWorldNeedsUpdate = true; } continue; }   // the lower jaw: people talk (comms.js)
      const d = q1.copy(h.o.quaternion).multiply(h.back); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); let t = 2 * Math.atan2(d.x * h.a.x + d.y * h.a.y + d.z * h.a.z, d.w), k = 1; q2.setFromAxisAngle(h.a, -t); const S = q3.copy(d).multiply(q2);   // first turned about itself, then swung
      if (t - h.was > Math.PI) t -= 2 * Math.PI; else if (h.was - t > Math.PI) t += 2 * Math.PI; if (Math.abs(t) > 4) t -= Math.sign(t) * 2 * Math.PI; h.was = t; if (S.w < 0) S.set(-S.x, -S.y, -S.z, -S.w);
      // a bent pipe is wider at the bend
      if (h.bend) { const c = Math.max(.3, S.w); k = 1 + Math.min(.12, (1 / c - 1) * .4); if (k > 1.01) t1.set(S.x, S.y, S.z).normalize().cross(h.a).applyQuaternion(h.back).normalize(); }
      q4.identity().slerp(S, h.swing).multiply(q2.setFromAxisAngle(h.a, t * h.turn)).multiply(h.rest); h.b.matrix.compose(h.o.position, q4, ONE); if (k > 1.01) { const x = t1.x, y = t1.y, z = t1.z, j = k - 1; h.b.matrix.multiply(m1.set(1 + j * x * x, j * x * y, j * x * z, 0, j * x * y, 1 + j * y * y, j * y * z, 0, j * x * z, j * y * z, 1 + j * z * z, 0, 0, 0, 0, 1)); } h.b.matrixWorldNeedsUpdate = true;
    }
  }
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
  meta(name) { return this.pack.clips[this.named(name)]; }
  get fresh() { return STYLE.fresh && !!this.pack.moves; }
  /** the clip behind a name: moves.js has its own for nearly all of them */
  named(name) { return this.fresh && N + name in this.pack.clips ? N + name : name; }

  /** play a clip once over one or both layers. opts: {speed, from, to, half, fade, loop} */
  play(name, o = {}) {
    if (this.fresh && this.fluid(name, o)) return {}; const id = this.fresh ? this.gesture(name, o) : name, m = this.meta(id), one = { name, clip: this.named(id), k: o.k ?? 1, t: (o.from ?? 0) * m.dur, end: (o.to ?? 1) * m.dur, start: (o.from ?? 0) * m.dur, speed: o.speed ?? 1, w: 0, fade: o.fade ?? .1, out: o.out ?? o.fade ?? .1, loop: !!o.loop, hold: !!o.hold, id: Math.random() };
    for (const h of o.half ? [o.half] : ['lo', 'up']) { const was = this.fresh ? this.one[h] : null; if (was && (was.clip === one.clip || h === 'up' && HEWS.test(was.clip) && this.keep(name))) one['w' + h] = was.clip === one.clip ? was['w' + h] : 1; this.one[h] = one; } return one;
  }
  /** a swing that starts out of another one goes on from the pose of this moment. @returns true: it does */
  keep(name) { if (name !== 'chop' || !this.mixP) return false; const K = this.kept ??= { q: new Map(), p: new V(), r: new Q() }; for (const b of this.order) if (b.mixQ && !LOWER.test(b.name)) { let q = K.q.get(b); if (!q) K.q.set(b, q = new Q()); q.copy(b.mixQ); } K.t = 0; K.p.copy(this.toolP || TOOL.ready.p); K.r.copy(this.toolQ || TOOL.ready.q); return true; }
  stop(half) { for (const h of half ? [half] : ['lo', 'up']) if (this.one[h]) this.one[h].dying = true; }
  busy(half = 'up') { return !!this.one[half] && !this.one[half].dying; }

  // ------------------------------------------------------------ items
  attach(key, parts, bone, side, off, q) {
    // place an item so that its own axes map onto rest-pose model axes, then store relative to the hand bone
    const b = this.bones[bone], inv = b.rq.clone().invert(); parts.root.quaternion.copy(inv).multiply(q); parts.root.position.copy(off).applyQuaternion(inv); b.add(parts.root); this.items[key] = parts; parts.far?.(this.lod || 0);
  }
  drop(key) { this.posed = true; const p = this.items[key]; if (p) { p.gone?.(); p.root.removeFromParent(); delete this.items[key]; } }
  attachBack(model) { const p = makeItem(model); this.back = p; const b = this.bones.spine_03, inv = b.rq.clone().invert(); p.root.quaternion.copy(inv); p.root.position.set(0, .04, -.115).applyQuaternion(inv); b.add(p.root); }
  /** what = {type:'pickaxe'|'weapon'|'item'|'build'|null, id, rarity} */
  equip(what) {
    const wrap = what?.type === 'weapon' ? what.wrap || this.look?.wrap : null, key = what ? `${what.type}:${what.id}:${what.rarity ?? 0}${wrap && wrap !== 'none' ? ':' + wrap : ''}` : ''; if (key === this.equipKey) return; if (this.linger(what, key)) return; this.equipKey = key; this.posed = true; if (this.fresh && this.armQ) this.easeT = 0; for (const k of ['main', 'off']) this.drop(k); if (this.gun) { this.gun.root.removeFromParent(); this.gun = null; } if (this.gun2) { this.gun2.root.removeFromParent(); this.gun2 = null; } this.whirl = 0;
    this.hold = null; this.one.up = null; this.reload = null; if (!what) return;
    const handQ = basis(t1.set(0, -1, 0), Z, t2.set(-1, 0, 0), new Q());                                  // item +Y -> thumb, +Z -> fingertips (right hand)
    if (what.type === 'pickaxe') { this.attach('main', makeItem(PICKAXES[what.id].model, PICKAXES[what.id].rarity), 'hand_r', 'r', new V(0, -RH, 0).applyQuaternion(_qh.copy(GRIPS.rhaft ??= gripQuat('r', 'haft')).invert()).add(HAFT), _qh); this.hold = { type: 'pickaxe' }; if (this.fresh) this.play('pick_equip', { half: 'up', speed: this.meta('pick_equip').dur / .4, fade: .08, out: .12 }); }
    else if (what.type === 'weapon') { const w = WEAPONS[what.id]; this.gun = makeItem(w.each || w.model, what.rarity, true, wrap); this.group.add(this.gun.root); if (w.each) { this.gun2 = makeItem(w.each, what.rarity, true, wrap); this.group.add(this.gun2.root); this.left = false; } this.hold = { type: 'gun', cls: w.hold, def: w, pts: this.gun.points }; this.draw = this.draws(w.hold); if (this.draw) this.play(this.draw, { half: 'up', speed: this.meta(this.draw).dur / DRAW, fade: .05, out: .16 }); }
    else if (what.type === 'item') { const c = CONSUMABLES[what.id]; this.attach('main', makeItem(c.model, c.rarity), 'hand_r', 'r', new V(-.085, -.075, 0), handQ); this.hold = { type: 'item', time: c.time || 0 }; }
    else if (what.type === 'build') { this.attach('main', makeItem(this.fresh ? 'h_pencil' : 'h_wrench'), 'hand_r', 'r', new V(-.075, -.035, .01), handQ); const lq = basis(t1.set(0, 1, 0), Z, t2.set(1, 0, 0), new Q()), at = this.fresh && this.pack.clips[N + 'plan'].seat; if (at) this.attach('main', this.items.main, 'hand_r', 'r', at.r.p, at.r.q); this.attach('off', makeItem('h_plan'), 'hand_l', 'l', at ? at.l.p : new V(.08, -.045, 0), at ? at.l.q : lq); this.hold = { type: 'build' }; if (this.fresh) this.play('plan_equip', { half: 'up', speed: this.meta('plan_equip').dur / .42, fade: .07 }); }
  }
  setGlider(id) { this.posed = true; if (this.glider) { this.glider.gone?.(); this.glider.root.removeFromParent(); this.glider = null; } if (id) { this.glider = makeItem(GLIDERS[id].model, GLIDERS[id].rarity); this.gliderOpen = 0; this.group.add(this.glider.root); this.glider.far?.(this.lod || 0); } }
  /** the gun that fires: of two they take turns */
  get firing() { return this.gun2 && this.left ? this.gun2 : this.gun; }
  muzzle(out) { this.now(); if (!this.gun) return null; const g = this.firing; g.root.updateWorldMatrix(true, false); return out.copy(g.points.muzzle || t1.set(0, .05, .7)).applyMatrix4(g.root.matrixWorld); }
  eject(out) { if (!this.gun) return null; const g = this.firing; return out.copy(g.points.eject || t1.set(-.03, .06, .08)).applyMatrix4(g.root.matrixWorld); }
  kick(k = 1) { this.now(); this.recV += 9 * k; if (this.gun2) { this.left = !this.left; this.recs ??= [0, 0]; this.recs[this.left ? 1 : 0] = 1; } if (this.hold?.def?.wind) this.whirl = 1; this.boltT = 0; }
  startReload(dur, def) { this.now(); this.reload = { t: 0, dur, def }; const id = this.reloads(def); if (id) { this.play(id, { half: 'up', speed: this.meta(id).dur / dur, fade: .14, out: .18 }); this.reload.file = id; } }
  /** which reload out of a file there is for the gun in the hands. rifles are the rule, a sniper rifle and a launcher take theirs if they have none of their own */
  reloads(def) { const h = this.hold, has = id => this.pack.clips[N + id]?.gun ? id : null; if (!this.fresh || h?.type !== 'gun') return null; if (h.cls === 'dual') return has('reload_dual'); if (def.perShell) return has('reload_shell'); if (h.cls === 'pistol') return has('reload_pistol'); return (h.cls === 'launcher' ? has('reload_launcher') : def.bolt ? has('reload_sniper') : null) || has('reload'); }
  /** which movement out of a file there is for taking out such a gun */
  draws(cls) { const has = id => this.pack.clips[N + id]?.gun ? id : null, id = { pistol: 'equip_pistol', dual: 'equip_dual', shotgun: 'equip_shotgun', launcher: 'equip_launcher' }[cls]; return !this.fresh ? null : id && has(id) || (cls === 'pistol' || cls === 'dual' ? null : has('equip')); }
  /** drinking and bandaging out of a file, if there is one. it starts and ends with the item */
  cures() {
    const h = this.hold, C = this.pack.clips, has = id => N + id in C ? id : null, id = !this.s.use || h?.type !== 'item' || !this.fresh ? null : this.s.use === 'drink' ? h.time > 2.5 && has('drink_big') || has('drink') : h.time > 4 && has('medkit') || has('bandage'), o = this.one.up;
    if (id !== (this.cure || null)) { if (this.cure && o?.name === this.cure) this.stop('up'); this.cure = id; if (id) { const d = this.meta(id).dur; this.play(id, { half: 'up', speed: id === 'bandage' ? 1 : clamp(d / h.time, .8, 1.35), fade: .14, out: .16, loop: id === 'bandage' }); } }
  }

  // ------------------------------------------------------------ per-frame
  /** fine: with every triangle a body from a file has. a few steps away nobody sees the difference, and half the match may be wearing one */
  setLOD(l, fine = !l) { if (l === this.lod && fine === this.fine) return; this.lod = l; this.fine = fine; this.body(); for (const k in this.items) this.items[k].far?.(l); this.glider?.far?.(l); for (const m of this.full) m.castShadow = l < 2; if (this.back) this.back.root.visible = l < 2; }
  /** a character without a file has its smile painted on: an open mouth lies over it while its player talks */
  lips() { const B = this.bones.Head, inv = B.rq.clone().invert(); if (!this.lip) { const m = this.lip = new THREE.Mesh(mats('lipG', () => new THREE.SphereGeometry(1, 10, 8)), mats('lip', () => new THREE.MeshBasicMaterial({ color: '#4a1620' }))); m.quaternion.copy(inv); m.position.set(0, .026, .022 + .114).applyQuaternion(inv); B.add(m); } this.lip.visible = this.talk > .02 && !this.shape; this.lip.scale.set(.026, .004 + .02 * this.talk, .008); }
  body() { const s = this.shape, m = this.full[0]; if (!s) return; const far = this.lod > 1 && s.small; m.geometry = far ? s.small : this.fine ? s.near : s.far; m.material = far ? s.plainly : s.materials; }
  blend(half, target, k, soft) {
    const W = this.w[half], V = soft; let sum = 0; for (const n in target) if (!(n in W)) W[n] = 0;
    for (const n in W) { const to = V ? V[n] = lerp(V[n] || 0, target[n] || 0, k) : target[n] || 0; /* soft start: what the body is to do comes in gently as well */ W[n] = lerp(W[n], to, k); if (W[n] < .004 && !target[n]) W[n] = 0; sum += W[n]; }
    return sum || 1;
  }
  update(dt) {
    const s = this.s, B = this.bones, M = this.pack.clips; dt = Math.min(dt, .1); this.t += dt; this.posed = true; if (this.next && ((this.next.t -= dt) <= 0 || s.aim || !this.fresh)) this.now();
    this.talk = s.talk || this.talk > .01 ? damp(this.talk, s.talk || 0, s.talk > this.talk ? 40 : 22, dt) : 0; if (!this.shape && (this.talk || this.lip)) this.lips();
    if (this.fresh) { this.crouchS = damp(this.crouchS ?? 0, s.crouch ? 1 : 0, 26, dt); this.crouchW = damp(this.crouchW, this.crouchS, 26, dt); } else this.crouchW = damp(this.crouchW, s.crouch ? 1 : 0, 14, dt); this.aimW = damp(this.aimW, s.aim ? 1 : 0, s.aim ? 24 : 9, dt); this.adsW = damp(this.adsW, s.ads ? 1 : 0, 16, dt); if (this.fresh) { this.runS = damp(this.runS ?? 0, s.aim ? 0 : this.dash || 0, s.aim ? 40 : 18, dt); this.runW = damp(this.runW, this.runS, s.aim ? 40 : 18, dt); } else this.runW = damp(this.runW, s.sprint && !s.aim && s.speed > 5.8 && s.grounded ? 1 : 0, 10, dt); this.planT = /^t:plan/.test(this.one.up?.clip) ? 0 : (this.planT || 0) + dt; this.planW = damp(this.planW || 0, this.fresh && this.hold?.type === 'build' ? 1 - (this.w.up[N + 'sprint_plan'] || 0) : 0, 14, dt); this.dash = 0;
    // --- locomotion weights
    const v = s.speed, lo = {}, T = this.fresh; let stride = 1, back = false, far = 1; const d = s.dir, moving = v > .35 && s.grounded && !s.swim;
    if (T) far = this.flow(dt, lo, v, d); else if (s.down && !s.swim) { const mv = clamp(v / .5); lo.crawl = mv; lo.downed = 1 - mv; stride = M.crawl.speed * M.crawl.dur; } else if (s.swim) { lo[v > .6 ? 'swim' : 'swimidle'] = 1; } else if (!s.grounded) lo.fall = 1;
    else {
      const c = this.crouchW, mv = clamp(v / .8), rw = smooth(1.6, 4.6, v), sw = smooth(5.9, 7.4, v) * (Math.abs(d) < 1.2 ? 1 : 0); lo.idle = (1 - mv) * (1 - c); lo.crouch = (1 - mv) * c; lo.crouchwalk = mv * c; lo.walk = mv * (1 - rw) * (1 - c); lo.run = mv * rw * (1 - sw) * (1 - c); lo.sprint = mv * sw * (1 - c);
      const ahead = clamp(Math.cos(s.dir)); let len = 0, tw = 0; for (const n of ['walk', 'run', 'sprint', 'crouchwalk']) { len += (lo[n] || 0) * M[n].speed * lerp(1, GAIT[n] || 1, ahead) * M[n].dur; tw += lo[n] || 0; } stride = tw > .01 ? len / tw : 1;
    }
    // hips face the travel direction; past ~100 degrees run backwards instead
    let hip = 0, legs = 0; if (moving && T) hip = d * this.turnW; else if (moving) { back = Math.abs(d) > 1.75; hip = back ? wrap(d - Math.PI) : d; const full = hip; hip = clamp(hip, -1.12, 1.12); legs = full - hip; } else hip = clamp(s.twist || 0, -1.2, 1.2);
    // standing still the feet stay planted while the torso turns; past the limit the owner steps them round (s.stepping)
    this.hip = damp(this.hip, hip, moving ? 12 : 60, dt); this.legs = damp(this.legs || 0, legs, 12, dt); const st = this.stepW = damp(this.stepW || 0, !moving && s.stepping ? 1 : 0, 14, dt); if (T) { if (st > .02 && !moving && s.grounded) this.add(lo, 'step', st * 1.6); } else if (st > .02 && !moving && s.grounded) { lo[this.crouchW > .5 ? 'crouchwalk' : 'walk'] = (lo[this.crouchW > .5 ? 'crouchwalk' : 'walk'] || 0) + st * 1.1; }
    this.phase = (this.phase + (T ? this.beat * dt + (moving ? 0 : st * dt * 1.25) : moving ? v / stride * dt * (back ? -1 : 1) : st * dt * 1.9) + 1) % 1;
    const up = { ...lo }; if (T) this.carry(up); if (s.swim && this.hold?.type === 'gun') up[T ? N + 'swimidle' : 'swimidle'] = 1;
    if (T) { /* flow() has it all */ } else if (s.glide) { for (const k in up) delete up[k]; up.fall = 1; } if (s.skydive && !T) { for (const h of [lo, up]) { for (const k in h) delete h[k]; h.swimidle = 1; } }
    for (const half of ['lo', 'up']) {
      const o = this.one[half]; let ow = 0;
      if (o) { if (half === 'lo' || this.one.lo !== o) o.t += dt * o.speed; if (o.t >= o.end) { if (o.loop) o.t = o.start + (o.t - o.end) % Math.max(.01, o.end - o.start); else { o.t = o.end; if (!o.hold && !(T && o.name === 'chop' && this.rests(o, dt))) o.dying = true; } } o['w' + half] = toward1(o['w' + half] || 0, o.dying ? 0 : 1, dt / (o.dying ? o.out : o.fade)); ow = o['w' + half] * o.k; if (o.dying && ow <= 0) { this.one[half] = null; ow = 0; } }
      const sum = this.blend(half, half === 'lo' ? lo : up, 1 - Math.exp(-(!T ? 13 : half === 'up' && !s.aim ? 17 : 25) * dt), T ? (this.soft ??= { lo: {}, up: {} })[half] : null), W = this.w[half], e = ow * ow * (3 - 2 * ow);
      for (const n in this.act[half]) if (!(n in W) && (!o || n !== o.clip)) this.act[half][n].setEffectiveWeight(0);
      for (const n in W) { if (!M[n]) { /* other movements were put in meanwhile (test.html, a file of the page) */ delete W[n]; if (T) delete this.soft[half][n]; continue; } const w = W[n] / sum * (1 - e) + (o && this.one[half] && o.clip === n ? e : 0); if (w <= 0 && !this.act[half][n]) continue; const a = this.action(half, n), m = M[n]; a.setEffectiveWeight(w); a.time = m.speed ? ((this.phase + m.steps[0]) % 1) * m.dur : this.at?.[n] ?? this.t % m.dur; }
      if (o && this.one[half]) { const a = this.action(half, o.clip); if (!(o.clip in W)) a.setEffectiveWeight(e); a.time = Math.min(o.t, M[o.clip].dur - .001); }
    }
    // the mixer only rewrites values that changed, so hand it back its own output before evaluating
    for (const b of this.order) if (b.mixQ) b.quaternion.copy(b.mixQ); if (this.mixP) B.pelvis.position.copy(this.mixP);
    this.mixer.update(0);
    if (this.kept?.t < HAND) { const K = this.kept, k = smooth(0, 1, (K.t += dt) / HAND); for (const [b, q] of K.q) b.quaternion.copy(q1.copy(q).slerp(b.quaternion, k)); }
    for (const b of this.order) (b.mixQ ??= new Q()).copy(b.quaternion); (this.mixP ??= new V()).copy(B.pelvis.position);
    if (this.jolt) this.pushed(dt);
    // --- procedural pass in model space
    this.fk(this.chain); const pelvis = B.pelvis, spine = [B.spine_01, B.spine_02, B.spine_03], emote = s.emote || s.dead || (s.down && !s.swim); const full = !emote;
    for (let t = Math.min(dt, .5); t > 1e-6; t -= 1 / 60) { const h = Math.min(t, 1 / 60); this.rec += this.recV * h; this.recV += (-this.rec * 420 - this.recV * 26) * h; }   // in small steps: people far away or behind the camera are animated every few frames only, and a spring grows without end when its step is too long
    this.head = damp(this.head, clamp(s.pitch, -.9, .9), 14, dt);
    this.cures(); const gunW = this.hold?.type === 'gun' && full && !s.glide && !s.skydive && !s.swim && !s.climb ? 1 : 0; for (const k in this.items) { const I = this.items[k]; I.root.visible = !(this.lod > 2) && !s.swim && !s.glide && !s.skydive && !s.climb; if (I.tick && I.root.visible) I.tick(dt); } this.holdW = damp(this.holdW, gunW || ((this.hold?.type === 'build' || this.hold?.type === 'item' || this.hold?.type === 'pickaxe') && full && !s.glide && !s.skydive && !s.swim && !s.climb && (!this.busy('up') || this.hold.type === 'pickaxe' && HEWS.test(this.one.up.clip)) ? 1 : 0), 16, dt); this.stroke();
    if (full && !s.skydive) {
      const lean = clamp(s.lean, -1, 1) * (1 - (s.glide && this.tiltW || 0)); if (Math.abs(this.hip) > .005 || lean) { q1.setFromAxisAngle(Y, this.hip); q2.setFromAxisAngle(Z, -lean * .13); this.spin(pelvis, q1.premultiply(q2)); }
      // sideways steps: the thighs turn out for whatever the pelvis cannot reach, so the feet track the ground
      if (Math.abs(this.legs) > .005) for (const b of [B.thigh_l, B.thigh_r]) { b.mq.multiplyQuaternions(b.par.mq, b.quaternion); this.spin(b, q1.setFromAxisAngle(Y, this.legs)); }
      // upper body always faces the aim direction; the pitch is shared along the spine
      const stance = this.hold?.type === 'gun' && this.hold.cls !== 'pistol' && this.hold.cls !== 'dual' ? this.aimW * .42 : 0, pw = lerp(.35, .72, Math.max(this.aimW, this.planW)) * (this.hold ? 1 : .6);
      if (T) { this.fk(this.chain); this.square(); }
      spine.forEach((b, i) => { b.mq.multiplyQuaternions(b.par.mq, b.quaternion); b.mp.copy(b.position).applyQuaternion(b.par.mq).add(b.par.mp); q1.setFromAxisAngle(Y, (-this.hip * (T ? 1 - Math.max(this.aimW, this.planW) : 1) - stance) / 3); q2.setFromAxisAngle(X, T ? -this.head * pw / 3 + this.push.x : -this.head * pw / 3 + this.aimW * .05 - this.crouchW * this.holdW * .17); q1.premultiply(q2); if (T) q1.multiply(_sq).premultiply(q2.setFromAxisAngle(Z, this.push.z)); if (this.hew.w) q1.premultiply(q2.setFromAxisAngle(Y, this.hew.turn / 3)).premultiply(q2.setFromAxisAngle(X, this.hew.bend / 3)); this.spin(b, q1); });
      this.fk([B.neck_01, B.Head]); q1.setFromAxisAngle(Y, stance * .92 + clamp(s.turn, -.5, .5)); q2.setFromAxisAngle(X, -this.head * (1 - pw) * .8 + this.adsW * .06); q3.setFromAxisAngle(Z, this.adsW * -.12); this.spin(B.Head, q1.premultiply(q2).premultiply(q3));
    }
    if (s.skydive && !T) { q1.setFromAxisAngle(X, 1.15); this.spin(pelvis, q1); }
    this.fk(this.chain); if (T && full && s.grounded && !s.swim && !s.climb && !(this.lod > 1)) this.soles(dt, far, d);
    if (s.climb) this.holdW = 0; if (this.holdW > .01) this.arms(dt); else if (this.gun) { this.gun.root.visible = false; if (this.gun2) this.gun2.root.visible = false; }
    if (s.climb) this.grab(s.climb); if (s.glide) this.hang(dt);
    if (T) { /* soles() did it */ } else if (s.grounded && s.ground && full && !(this.lod > 0)) this.feet(dt); else this.footY[2] = damp(this.footY[2], 0, 12, dt), pelvis.position.y;
    if (T) this.settle(dt); this.pose();
    if (this.back?.root && this.back.root.name === 'b_drone') this.back.root.position.y += Math.sin(this.t * 3) * .0006;
  }
  pose() {
    // finger poses
    const h = this.hold, L = h ? (h.type === 'gun' ? .95 : h.type === 'build' ? .8 : h.type === 'pickaxe' ? lerp(.25, 1.12, this.holdW) : .25) : .25, R = h ? 1.12 : .25;
    for (const [side, k] of [['l', this.s.glide ? 1.2 : L], ['r', this.s.glide ? 1.2 : R]]) for (const f of this.fingers[side]) { const a = f.thumb ? .28 * k : f.idx && side === 'r' && h?.type === 'gun' ? .55 : k; f.b.quaternion.copy(f.b.rl).multiply(q1.setFromAxisAngle(f.ax, a)); }
    if (this.help) this.flex();
  }
  /** something else in the hands: the arms glide from the pose they had into the new one instead of jumping there, and what they hold comes along */
  settle(dt) {
    const B = this.bones, L = this.armQ ??= ARMS.map(() => new Q()), t = this.easeT; if (t < SETTLE) {
      if (!t) { this.armOff ??= ARMS.map(() => new Q()); ARMS.forEach((n, i) => this.armOff[i].copy(L[i]).multiply(q1.copy(B[n].quaternion).invert())); } const u = (this.easeT = t + Math.max(dt, 1e-4)) / SETTLE, k = u >= 1 ? 0 : 1 - u * u * (3 - 2 * u);
      for (const s in _h0) { const h = B['hand_' + s]; h.mq.multiplyQuaternions(h.par.mq, h.quaternion); _h0[s].p.copy(h.mp); _h0[s].q.copy(h.mq).invert(); }
      if (k) { ARMS.forEach((n, i) => B[n].quaternion.premultiply(_off.identity().slerp(this.armOff[i], k))); this.fk(this.armB ??= ARMS.map(n => B[n])); for (const [s, g] of [['r', this.gun], ['l', this.gun2]]) if (g) { const h = B['hand_' + s]; q1.copy(h.mq).multiply(_h0[s].q); g.root.position.sub(_h0[s].p).applyQuaternion(q1).add(h.mp); g.root.quaternion.premultiply(q1); } }
    } ARMS.forEach((n, i) => L[i].copy(B[n].quaternion));
  }
  /** two-bone IK in model space. target/pole are model-space */
  ik(a, b, c, target, pole, len, w) {
    const A = a.mp, l1 = len[0], l2 = len[1]; t1.copy(target); if (w < 1) t1.lerpVectors(c.mp, target, w); t2.subVectors(t1, A); let D = t2.length(); D = clamp(D, .08, (l1 + l2) * .9985); t2.normalize(); const ca = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D);
    t3.copy(pole).addScaledVector(t2, -pole.dot(t2)).normalize(); if (w < 1) { /* only partly led: the elbow stays as much where it was */ t4.subVectors(b.mp, A); t4.addScaledVector(t2, -t4.dot(t2)); const L = t4.length(); if (L > .004) t3.lerp(t4.multiplyScalar(1 / L), 1 - w).normalize(); } t4.copy(A).addScaledVector(t2, ca * l1).addScaledVector(t3, Math.sqrt(Math.max(0, 1 - ca * ca)) * l1); t5.copy(A).addScaledVector(t2, D);
    q1.setFromUnitVectors(t6.subVectors(b.mp, A).normalize(), t3.subVectors(t4, A).normalize()); this.spin(a, q1); b.mq.multiplyQuaternions(a.mq, b.quaternion); b.mp.copy(b.position).applyQuaternion(a.mq).add(A); c.mp.copy(c.position).applyQuaternion(b.mq).add(b.mp);
    q1.setFromUnitVectors(t6.subVectors(c.mp, b.mp).normalize(), t3.subVectors(t5, b.mp).normalize()); this.spin(b, q1); c.mq.multiplyQuaternions(b.mq, c.quaternion); c.mp.copy(c.position).applyQuaternion(b.mq).add(b.mp);
  }
  arms(dt) {
    let w = this.holdW; const B = this.bones, s = this.s, C = _c.copy(B.upperarm_l.mp).add(B.upperarm_r.mp).multiplyScalar(.5);
    if (this.hold?.type === 'build') {
      if (this.fresh) return;   // the clips do it
      // blueprint in the left hand, wrench in the right: held up and out, so both can be seen from behind
      const bob = Math.sin(this.t * 2) * .006; this.ik(B.upperarm_l, B.lowerarm_l, B.hand_l, _a.set(.5, -.0 + bob, .2).add(C), _p.set(.6, -1, -.2), this.len.arml, w); this.hand(B.hand_l, 'l', _q.setFromEuler(_e.set(-.35, -.35, 0)), 'plan', w);
      this.ik(B.upperarm_r, B.lowerarm_r, B.hand_r, _a.set(-.46, .02 - bob, .2).add(C), _p.set(-.7, -1, -.1), this.len.armr, w); this.hand(B.hand_r, 'r', _q.setFromEuler(_e.set(-.2, -.25, -.15)), 'grip', w); return;
    }
    if (this.hold?.type === 'item') {
      // carry at the chest; drinking tips the bottle to the mouth, bandaging works across the body
      const u = this.useW = damp(this.useW || 0, s.use ? 1 : 0, 9, dt), calm = this.calmW = damp(this.calmW ?? 1, !this.fresh ? 1 : s.grounded ? 1 - smooth(2.6, 5.4, s.speed) : 0, 9, dt); w *= Math.max(u, calm); /* on the run and in the air the arms swing */ const dr = s.use === 'drink' ? 1 : 0, bob = Math.sin(this.t * (s.use ? 7 : 2)) * (s.use ? .012 : .005);
      this.ik(B.upperarm_r, B.lowerarm_r, B.hand_r, _a.set(lerp(-.16, dr ? -.05 : .02, u), lerp(-.24, dr ? .06 : -.16, u) + bob, lerp(.33, dr ? .2 : .27, u)).add(C), _p.set(-.8, -.8, -.1), this.len.armr, w); this.hand(B.hand_r, 'r', _q.setFromEuler(_e.set(lerp(-.1, dr ? -1.5 : -.3, u), lerp(.35, .9, u), 0)), 'grip', w);
      if (s.use === 'wrap') { this.ik(B.upperarm_l, B.lowerarm_l, B.hand_l, _a.set(.16, -.2 - bob, .27).add(C), _p.set(.8, -1, 0), this.len.arml, u * w); }
      // in the air the arms hang down at both sides
      const air = this.airW = damp(this.airW || 0, this.fresh && !s.grounded && !s.use ? 1 : 0, 10, dt); if (air > .01) for (const d of ['l', 'r']) { const m = d === 'l' ? 1 : -1, h = B['hand_' + d], W = air * this.holdW; h.quaternion.slerp(h.rl, W); this.ik(B['upperarm_' + d], B['lowerarm_' + d], h, _a.set(m * .42, -.43, -.06).add(C), _p.set(m, -.1, -.9), this.len['arm' + d], W); } return;
    }
    if (this.hold?.type === 'pickaxe') return this.haft(dt, C, w); if (!this.gun) return; const g = this.gun, H = HOLD[this.hold.cls], aim = this.aimW, ads = this.adsW * aim, run = this.runW, def = this.hold.def; g.root.visible = true; if (g.barrel) { this.whirl = Math.max(0, this.whirl - dt / 1.4); this.turned = ((this.turned || 0) + this.whirl * dt * 26) % 6.2832; g.barrel.rotation.z = this.turned; } if (this.gun2) return this.both(dt, C, w, H, aim, ads, run);
    // blend carry poses: offset + euler (pitch, yaw, roll)
    const rd = H.ready, rn = H.run, mix = (i) => lerp(lerp(rd[i], rn[i], run), i < 3 ? lerp(H.aim[i], H.ads[i], ads) : 0, aim), px = mix(0), py = mix(1), pz = mix(2); let pitch = mix(3), yaw = mix(4), roll = mix(5); const aimP = this.head * lerp(.55, 1, aim);
    const br = Math.sin(this.t * 1.9) * .004; let rx = 0, ry = 0, rz = 0; this.boltT = (this.boltT ?? 9) + dt;
    // reload choreography: tip the gun, left hand travels mag -> belt -> mag
    let hl = null, k = 0, own = 0, led = null, clip = null; const pts = g.points, gl = pts.gripL || _v.set(0, .02, .3), mg = pts.mag || _v2.set(0, -.05, .12);
    if (this.reload) {
      const r = this.reload; r.t += dt; const u = r.t / r.dur; if (u >= 1) this.reload = null; else {
        const sm = (a, b) => smooth(a, b, u), tip = sm(0, .14) * (1 - sm(.84, 1)); rx = -.18 * tip; ry = .16 * tip; rz = (def.perShell ? -.55 : .45) * tip; k = sm(.04, .2) * (1 - sm(.84, .97)); if (r.file && this.one.up?.name === r.file) { own = smooth(0, 1, this.one.up.wup || 0); clip = this.pack.clips[N + r.file]; }
        const away = sm(.26, .44) * (1 - sm(.5, .68)) * (1 - own); hl = _h.set(mg.x + .02, mg.y - .05, mg.z).lerp(_v3.set(.16, -.36, -.02), away); if (g.mag && !def.perShell) { g.mag.position.copy(g.mag.userData.home); g.mag.position.y -= away * .3; g.mag.position.x += away * .1; g.mag.visible = !(u > .4 && u < .52); g.mag.rotation.z = away * .6; }
        if (g.bolt) g.bolt.position.z = g.bolt.userData.home.z - .06 * smooth(.76, .82, u) * (1 - smooth(.84, .88, u));
      }
    } else { if (g.mag) { g.mag.position.copy(g.mag.userData.home); g.mag.rotation.z = 0; g.mag.visible = true; } const b = this.boltT; if (g.bolt) g.bolt.position.z = g.bolt.userData.home.z - (def.bolt ? .09 * smooth(.35, .5, b) * (1 - smooth(.62, .78, b)) : .045 * Math.max(0, 1 - b / .07)); if (g.lever) g.lever.rotation.x = .95 * smooth(.1, .2, b) * (1 - smooth(.27, .38, b)); if (g.pump) { const p = smooth(.32, .44, b) * (1 - smooth(.5, .66, b)); g.pump.position.z = g.pump.userData.home.z - .1 * p; k = p; if (p > 0) hl = _h.copy(gl).setZ(gl.z - .1 * p); } }
    if (!this.reload && this.draw && this.one.up?.name === this.draw) { own = smooth(0, 1, this.one.up.wup || 0) * (1 - aim); clip = this.pack.clips[N + this.draw]; }   // taking it out: it comes along in the right hand, unless somebody aims already
    _q.setFromEuler(_e.set(-(aimP + pitch + this.rec * .10 + rx), yaw + ry, roll + rz, 'YXZ')); _qa.setFromAxisAngle(X, -aimP);
    _g.set(px, py + br, pz - this.rec * .055).applyQuaternion(_qa).add(C); if (own) { led = this.led(clip, this.one.up.t, C, _qa); _g.lerp(_gp, own); _q.slerp(_gq, own); } const free = this.fresh ? Math.max(run, this.leads()) * (1 - aim) * (1 - k) * (1 - own) : 0; if (this.fresh && !free) this.sway(1 - aim);
    // whoever does not aim moves as in the clip: its right hand carries the gun, instead of the gun leading the hand
    if (free > .01) { const h = B.hand_r; _qh.copy(GRIPS.rgrip ??= gripQuat('r', 'grip')).multiply(h.rq).invert().premultiply(h.mq); _v5.copy(WRIST).applyQuaternion(_qh).negate().add(h.mp); _q.slerp(_qh, free); _g.lerp(_v5, free); }
    g.root.position.copy(_g); g.root.quaternion.copy(_q);
    // right hand on the grip, left hand on the fore-end (or the magazine while reloading)
    const wr = led ? w * (1 - own * (1 - led[0])) : w; if (wr > .01) { this.ik(B.upperarm_r, B.lowerarm_r, B.hand_r, _a.copy(WRIST).applyQuaternion(_q).add(_g), _p.set(-.75, -.9, -.15), this.len.armr, wr); this.hand(B.hand_r, 'r', _q, 'grip', wr); }
    const pist = this.hold.cls === 'pistol'; _v4.copy(gl); if (hl) _v4.lerp(hl, k * (1 - own)); _a.copy(_v4).add(pist && !hl ? _v5.set(.045, -.035, -.075) : _v5.set(.066, -.024, -.045)).applyQuaternion(_q).add(_g); const wl = (pist ? w * (1 - free) : w) * (led ? 1 - own * (1 - led[1]) : 1); if (wl > .01) { this.ik(B.upperarm_l, B.lowerarm_l, B.hand_l, _a, _p.set(.55, -1, -.1), this.len.arml, wl); this.hand(B.hand_l, 'l', _q, pist && !hl ? 'wrap' : 'fore', wl); } if (led && clip.mag && g.mag && !def.perShell) this.magazine(g, clip, this.one.up.t);
  }
  /** how much of the arms comes from movements in which they carry what is in the hands: 0 to 1 */
  leads() { const W = this.w.up, re = CARRIED[KIND(this.hold)]; let a = 0, s = 0; for (const n in W) { s += W[n]; if (re.test(n)) a += W[n]; } return s ? a / s : 0; }
  /** a pistol in each hand. what the right one does the left one does in the mirror. reloading: both go down to the belt and come up with new magazines */
  both(dt, C, w, H, aim, ads, run) {
    const B = this.bones, mix = i => lerp(lerp(H.ready[i], H.run[i], run), i < 3 ? lerp(H.aim[i], H.ads[i], ads) : 0, aim), px = mix(0), py = mix(1) + Math.sin(this.t * 1.9) * .004, pz = mix(2), pitch = mix(3), yaw = mix(4), roll = mix(5), aimP = this.head * lerp(.55, 1, aim), R2 = this.recs ??= [0, 0]; let dip = 0, u = 0; this.boltT = (this.boltT ?? 9) + dt;
    if (this.reload) { const r = this.reload; r.t += dt; u = r.t / r.dur; if (u >= 1) { this.reload = null; u = 0; } else dip = smooth(.05, .3, u) * (1 - smooth(.72, .97, u)); } const o1 = this.one.up, own = o1 && this.fresh && (o1.name === this.reload?.file || !this.reload && o1.name === this.draw) ? smooth(0, 1, o1.wup || 0) * (this.reload ? 1 : 1 - aim) : 0; dip *= 1 - own; /* a movement out of a file: both guns go where its hands go */ const free = Math.max(own, this.fresh ? run * (1 - aim) * (1 - dip) : 0); if (this.fresh && !free) this.sway(1 - aim); _qa.setFromAxisAngle(X, -aimP);
    for (const m of [0, 1]) {
      const g = m ? this.gun2 : this.gun, s = m ? -1 : 1, side = m ? 'l' : 'r', h = B['hand_' + side]; g.root.visible = true; const k = R2[m] = Math.max(0, R2[m] - dt * 9);
      _q.setFromEuler(_e.set(-(aimP + pitch + k * .2 - dip * 1.05), s * (yaw + dip * .25), s * (roll + dip * .3), 'YXZ')); _g.set(s * (px - dip * .05), py - dip * .16, pz - k * .05 - dip * .1).applyQuaternion(_qa).add(C);
      if (free > .01) { _qh.copy(GRIPS[side + 'grip'] ??= gripQuat(side, 'grip')).multiply(h.rq).invert().premultiply(h.mq); _v5.copy(WRIST).setX(WRIST.x * s).applyQuaternion(_qh).negate().add(h.mp); _q.slerp(_qh, free); _g.lerp(_v5, free); }
      g.root.position.copy(_g); g.root.quaternion.copy(_q); if (g.mag) { const o = smooth(.3, .42, u) * (1 - smooth(.52, .64, u)); g.mag.position.copy(g.mag.userData.home); g.mag.position.y -= o * .2; g.mag.visible = !(u > .4 && u < .54); } if (g.bolt) g.bolt.position.z = g.bolt.userData.home.z - .04 * k;
      this.ik(B['upperarm_' + side], B['lowerarm_' + side], h, _a.copy(WRIST).setX(WRIST.x * s).applyQuaternion(_q).add(_g), _p.set(-.75 * s, -.9, -.15), m ? this.len.arml : this.len.armr, w * (1 - free)); this.hand(h, side, _q, 'grip', w * (1 - free));
    }
  }
  /** a reload out of a file: the weapon goes where it does there. into _gp and _gq. @returns [is the right hand on it, the left one] */
  led(c, t, C, tip) { const G = c.gun, x = clamp(t / c.dur) * (c.frames - 1), i = Math.min(c.frames - 2, Math.floor(x)), f = x - i, a = i * 9, b = a + 9; _gp.set(lerp(G[a], G[b], f), lerp(G[a + 1], G[b + 1], f), lerp(G[a + 2], G[b + 2], f)).applyQuaternion(tip); _gq.fromArray(G, a + 3).slerp(q4.fromArray(G, b + 3), f).premultiply(tip); _gp.add(C).sub(_v5.copy(WRIST).applyQuaternion(_gq)); return [lerp(G[a + 7], G[b + 7], f), lerp(G[a + 8], G[b + 8], f)]; }
  /** the hand that changes the magazine takes it along, from the moment it gets there until it is back */
  magazine(g, c, t) { const [side, u0, u1] = c.mag, u = t / c.dur, r = this.reload, at = _v5.copy(this.bones[side ? 'hand_l' : 'hand_r'].mp).sub(g.root.position).applyQuaternion(_qa.copy(g.root.quaternion).invert()); if (u < u0 || u > u1) return; r.from ??= at.clone(); g.mag.position.copy(g.mag.userData.home).add(at.sub(r.from).multiplyScalar(1 - smooth(.8, 1, (u - u0) / (u1 - u0)))); }
  /** orient a hand for a grip style relative to an object rotation */
  hand(b, side, q, style, w) {
    const T = GRIPS[side + style] ??= gripQuat(side, style); q4.copy(q).multiply(T).multiply(b.rq); b.mq.slerp(q4, w); this.local(b);
  }
  /** where the pickaxe is in its swing. hew.w: how much of the pose belongs to the swing, own: the swing comes from a file and leads the right hand itself */
  stroke() {
    const o = this.one.up, H = this.hew, c = o && this.pack.clips[o.clip], w = this.hold?.type === 'pickaxe' && o && HEWS.test(o.clip) ? o.wup || 0 : 0; H.w = w * w * (3 - 2 * w) * this.holdW; H.own = w > 0 && this.fresh && !!c.own; if (H.own) H.w = 0; if (!H.w) return;
    const S = H.S = TOOL[o.clip.startsWith(N) ? o.clip.slice(N.length).replace('_crouch', '') : 'swing'], u = clamp(o.t / c.dur); let i = 1; while (i < S.length - 1 && u > S[i].at) i++; const a = S[i - 1], b = S[i], t = (u - a.at) / (b.at - a.at); H.i = i; H.t = b.ease > 1 ? t ** b.ease : b.ease ? 1 - (1 - t) ** (1 / b.ease) : smooth(0, 1, t); H.turn = lerp(a.turn || 0, b.turn || 0, H.t) * H.w; H.bend = lerp(a.bend || 0, b.bend || 0, H.t) * H.w;
  }
  /** the pickaxe in both hands: across the body, or over the shoulder and down */
  haft(dt, C, w) {
    const B = this.bones, s = this.s, H = this.hew, r = B.hand_r, l = B.hand_l, go = this.haftW = damp(this.haftW || 0, s.grounded ? smooth(2.6, 6.4, s.speed) : .4, 9, dt), up = this.head * lerp(.3, .8, H.w), m = clamp(s.speed / 6) * (s.grounded ? 1 : 0) * (1 - H.w), a = (this.phase - .05) * Math.PI * 2;
    _g.lerpVectors(TOOL.ready.p, TOOL.run.p, go); _q.copy(TOOL.ready.q).slerp(TOOL.run.q, go);
    if (H.w) { const S = H.S, k0 = S[H.i - 1], k1 = S[H.i]; _v.lerpVectors(k0.p || _g, k1.p || _g, H.t); _qa.copy(k0.q || _q).slerp(k1.q || _q, H.t); _g.lerp(_v, H.w); _q.slerp(_qa, H.w); }
    const K = this.kept; if (K && K.t < HAND) { const k = smooth(0, 1, K.t / HAND); _g.lerpVectors(K.p, _v.copy(_g), k); _q.copy(q1.copy(K.r).slerp(_q, k)); } (this.toolP ??= new V()).copy(_g); (this.toolQ ??= new Q()).copy(_q);
    const sw = Math.sin(a) * m * go; _g.x += Math.cos(a) * .014 * m - sw * .07; _g.y += Math.cos(a * 2 + .6) * .013 * m + Math.sin(this.t * 1.9) * .004 + sw * .04; _g.z -= sw * .05; _q.premultiply(q1.setFromAxisAngle(Y, Math.sin(a) * (.08 * m + .1 * go * m)));
    const rh = this.slide = damp(this.slide ?? HIGH, lerp(HIGH, RH, Math.max(H.w, H.own ? this.one.up?.wup || 0 : 0)), 24, dt), I = this.items.main; if (I) I.root.position.set(0, -rh, 0).applyQuaternion(_qh.copy(GRIPS.rhaft ??= gripQuat('r', 'haft')).invert()).add(HAFT).applyQuaternion(_qh.copy(r.rq).invert()); _qa.setFromAxisAngle(X, -up); _g.applyQuaternion(_qa).add(C); _q.premultiply(_qa);
    // the right hand carries it, the left one goes where the handle really is
    const lead = w * (1 - this.leads()) * (H.own ? 1 - (this.one.up?.wup || 0) : 1); if (lead > .01) { this.ik(B.upperarm_r, B.lowerarm_r, r, _g, _p.set(-.8, -.8, -.15), this.len.armr, lead); this.hand(r, 'r', _q, 'haft', lead); }
    _qh.copy(GRIPS.rhaft).multiply(r.rq).invert().premultiply(r.mq); _v.copy(HAFT).applyQuaternion(GRIPS.rhaft); _a.set(.035, LH - rh, -PALM).add(_v).applyQuaternion(_qh).add(r.mp);
    // too far away for the left arm: the right hand brings it closer
    const far = _v.subVectors(_a, B.upperarm_l.mp).length() - (this.len.arml[0] + this.len.arml[1]) * .99; if (far > 0 && w > .5) { _v.setLength(-far); _a.add(_v); _h.copy(r.mp).add(_v); _qa.copy(r.mq); this.ik(B.upperarm_r, B.lowerarm_r, r, _h, _p.set(-.8, -.8, -.15), this.len.armr, 1); r.mq.copy(_qa); this.local(r); }
    // a hand may turn around the handle: it follows the forearm, so that the wrist stays straight
    _v.set(-.035, 0, PALM).applyQuaternion(_qh); _h.copy(_a).add(_v); for (let i = 0; i < 2; i++) {
      _q.copy(_qh).multiply(q1.setFromAxisAngle(Y, H.roll || 0)); _a.set(.035, 0, -PALM).applyQuaternion(_q).add(_h); this.ik(B.upperarm_l, B.lowerarm_l, l, _a, _p.set(.75, -.9, -.15), this.len.arml, w);
      _v.subVectors(l.mp, B.lowerarm_l.mp).normalize().applyQuaternion(_qa.copy(_qh).invert()); let to = clamp(Math.atan2(_v.x, _v.z), -1.4, 1.4) * smooth(.15, .5, Math.hypot(_v.x, _v.z)); for (let j = 0; j < 4; j++) { _v.set(.035, 0, -PALM).applyAxisAngle(Y, to).applyQuaternion(_qh).add(_h).sub(C); if (_v.z > .2 || Math.abs(_v.x) > .22) break; to *= .6; }   // not into the belly
      H.roll = damp(H.roll || 0, to, 22, dt);
    }
    this.hand(l, 'l', _q, 'haft', w);
  }
  /** both hands on the edge while climbing. y and z: where the edge is, seen from the feet, in metres */
  grab({ w, y, z }) { if (w < .02) return; const B = this.bones, k = this.group.scale.x || 1; for (const s of ['l', 'r']) { const m = s === 'l' ? 1 : -1; this.ik(B['upperarm_' + s], B['lowerarm_' + s], B['hand_' + s], t7.set(m * .23, y / k + .05, z / k), t8.set(m * .7, -.5, -.5), this.len['arm' + s], w); } }
  hang(dt) {
    const B = this.bones, g = this.glider; this.gliderOpen = Math.min(1, (this.gliderOpen || 0) + dt * 3.2); const e = 1 - (1 - this.gliderOpen) ** 3, sw = Math.sin(this.t * 1.6) * .03;
    // most have a bar across. a broom is held with one hand behind the other, a pole with one above the other
    const grip = g?.grip; for (const [s, x] of [['l', 1], ['r', -1]]) { if (grip === 'stick') _a.set(x * .015, 2.02 + sw * x * .4, .06 + x * .14); else if (grip === 'pole') _a.set(x * .02, 1.97 + x * .075 + sw * .5, .1); else _a.set(x * .27, 2.02 + sw * x, .06); this.ik(B['upperarm_' + s], B['lowerarm_' + s], B['hand_' + s], _a, _p.set(x * .8, -.4, -.5), this.len['arm' + s], 1); this.hand(B['hand_' + s], s, grip === 'stick' ? _q.setFromAxisAngle(Y, -x * Math.PI / 2) : _q.identity(), grip === 'pole' ? 'haft' : 'bar', 1); }
    if (g) { g.tick?.(dt); g.root.position.copy(B.hand_l.mp).add(B.hand_r.mp).multiplyScalar(.5); g.root.position.y += .07; g.root.position.z += .03; g.root.scale.set(.2 + .8 * e, .25 + .75 * e, .2 + .8 * e); g.root.rotation.z = -this.s.lean * .18; }
  }
  feet(dt) {
    // lift feet to the real ground under them and lower the pelvis so both can reach
    const B = this.bones, g = this.s.ground, y = this.footY, o = []; for (const f of ['l', 'r']) o.push(clamp(g(B['foot_' + f].mp), -.42, .42)); const k = 1 - Math.exp(-16 * dt), calm = 1 - smooth(3, 6.5, this.s.speed) * .75; y[0] = lerp(y[0], o[0] * calm, k); y[1] = lerp(y[1], o[1] * calm, k); const low = Math.min(y[0], y[1], 0); y[2] = lerp(y[2], low, k);
    if (Math.abs(y[0]) + Math.abs(y[1]) + Math.abs(y[2]) < .004) return; const p = B.pelvis; _v.set(0, y[2], 0).applyQuaternion(q1.copy(p.par ? p.par.mq : this.topQ).invert()); p.position.add(_v); const goal = ['l', 'r'].map((f, i) => { const m = B['foot_' + f]; return m.mp.clone().add(_v2.set(0, y[i], 0)); }), keep = ['l', 'r'].map(f => B['foot_' + f].mq.clone());
    this.fk(this.chain); ['l', 'r'].forEach((f, i) => { const kn = _p.set(0, 0, 1).applyAxisAngle(Y, this.hip); this.ik(B['thigh_' + f], B['calf_' + f], B['foot_' + f], goal[i], kn.clone(), this.len['leg' + f], 1); const b = B['foot_' + f]; b.mq.copy(keep[i]); this.local(b); });
  }
  // ------------------------------------------------------------ the movement set of the test version (moves.js)
  add(o, n, w) { if (w > .001) o[N + n] = (o[N + n] || 0) + w; }
  /** starts that the new set does in its own way. @returns true: nothing is left to play */
  fluid(name, o) {
    const J = TAKES[name] && this.pack.clips[N + name]?.jolt; if (J) { this.jolt = { J, t: 0, sec: TAKES[name][0], k: o.k ?? TAKES[name][1] }; return true; }   // a hit pushes the body, whatever it is doing: hands and legs carry on
    if (name === 'jump') { this.air = 1e-6; this.hop = 0; if (this.one.lo) this.one.lo.dying = true; return true; }
    if (name === 'land') { const run = clamp((this.s.speed - 1) / 4); o.half = 'lo'; o.k = lerp(1, .4, run) * lerp(.4, 1, smooth(-8, -13, this.fell ?? -13)); /* a small jump only bends the knees a little */ o.speed = lerp(1.25, 1.9, run); o.fade = .05; o.to = lerp(1, .7, run); const L = this.meta('land'); if (L.own === true) o.speed *= L.dur / .55; } return false;
  }
  /** building and editing have movements of their own: placing, drawing on the blueprint, the tick at the end */
  gesture(name, o) { if (o.door && N + 'door' in this.pack.clips) name = 'door'; const id = name === 'death' && this.s.down && N + 'death_down' in this.pack.clips ? 'death_down' : name === 'build' && this.one.up?.name === 'trace' ? 'plan_confirm' : ALIAS[name] || name, T = { plan_place: .34, plan_confirm: .5, knock: .72, getup: .95 }[id]; if (name === 'chop') return this.hewing(o); if (/^(knock|getup)$/.test(id)) { o.speed = this.meta(id).dur / T; o.to = 1; o.fade = .08; o.out = .22; } else if (T) { o.speed = this.meta(id).dur / T; o.fade = .06; } else if (TAKES[id] && this.meta(id).own === true) { const [sec, k] = TAKES[id]; o.speed = this.meta(id).dur / sec; o.to = 1; o.k ??= k; } return id; }
  /** one swing goes from right to left, the next one back again. somebody who crouches has their own two */
  hewing(o) { const was = this.one.up, back = was && was.name === 'chop' && !/_2$/.test(was.clip) && !was.rest, id = 'chop' + (this.crouchW > .5 ? '_crouch' : '') + (back ? '_2' : ''); o.speed = this.meta(id).dur / SWING; o.fade = was ? .07 : .1; o.out = .2; return id; }
  /** after a swing: wait a moment for the next one, then the way back to rest. @returns true: not over yet */
  rests(o, dt) { if (o.rest) return false; o.wait = (o.wait || 0) + dt; if (o.wait < .13) return true; if (!/_2$/.test(o.clip) || this.crouchW > .5) return false; this.keep('chop'); const m = this.meta('chop_rest'); Object.assign(o, { rest: true, clip: N + 'chop_rest', t: 0, start: 0, end: m.dur, speed: m.dur / .4, out: .14 }); return true; }
  /** after an edit the blueprint stays in the hands until the tick is drawn, unless somebody shoots. @returns true: later */
  linger(what, key) { const o = this.one.up; this.next = null; if (!this.fresh || !what || this.hold?.type !== 'build' || what.type === 'build' || o?.clip !== N + 'plan_confirm' || o.dying) return false; this.next = { what, t: .42 }; this.equipKey = key; return true; }
  now() { const n = this.next; if (!n) return; this.next = null; this.equipKey = '-'; this.hold = null; this.equip(n.what); }
  /** which clips play and how fast. @returns how much longer the steps have to be than they are in the clips */
  flow(dt, lo, v, d) {
    const s = this.s, M = this.pack.clips, at = this.at ??= {}, P = this.push ??= { x: 0, z: 0, vx: 0, vz: 0 }, go = s.grounded && !s.swim && !s.down, vx = go ? v * Math.sin(d) : 0, vz = go ? v * Math.cos(d) : 0; this.beat = 0;
    // the body leans into a start and back when it stops
    P.vx = damp(P.vx, vx, 6, dt); P.vz = damp(P.vz, vz, 6, dt); const calm = (1 - this.aimW * .6) / 3; this.turnW = 0; P.x = damp(P.x, clamp((vz - P.vz) * .045, -.2, .2) * calm, 14, dt); P.z = damp(P.z, clamp((vx - P.vx) * -.04, -.16, .16) * calm, 14, dt);
    const flies = !s.grounded || this.hop !== null && this.hop !== undefined && this.hop < .2; if (!flies || s.swim || s.down) { this.air = 0; this.hop = null; } else { if (!this.air) this.air = .42; this.air += dt; if (this.hop !== null) this.hop += dt; }
    if (s.skydive) { const f = smooth(-38, -50, s.vy); this.tilt(lo, 'dive', 1 - f); this.add(lo, 'dive_down', f); return 1; } if (s.glide) { this.tiltW = this.tilt(lo, 'glide', 1); return 1; } this.tiltW = 0; if (s.swim) { this.add(lo, v > .6 ? 'swim' : 'swimidle', 1); return 1; }
    if (s.rides) { at[N + 'carried'] = (s.sway || 0) * (M[N + 'carried'].dur - .001); this.add(lo, 'carried', 1); return 1; }
    if (s.down) { const mv = clamp(v / .5), f = (d / (Math.PI / 2) % 4 + 4) % 4, i = Math.floor(f); let len = 0; for (const [q, w] of [[i % 4, 1 - f + i], [(i + 1) % 4, f - i]]) { const id = 'crawl_' + 'nwse'[q], c = M[N + id]; this.add(lo, id, w * mv); len += w * c.speed * c.dur; } this.add(lo, 'downed', 1 - mv); this.beat = v / len; return 1; }
    if (this.air) { /* falling is the end of the jump: one knee up until the ground is there, also off an edge */ const t = this.air; this.fell = s.vy; at[N + 'jump'] = clamp(t / .42) * (M[N + 'jump'].dur - .001); const aim = t < .4 || this.hold?.type !== 'gun' || !(N + 'fall_aim' in M) ? 0 : this.aimW; this.add(lo, 'jump', 1 - aim); this.add(lo, 'fall_aim', aim); return 1; }
    const rest = 'stand_' + KIND(this.hold), c = this.crouchW, mv = clamp(v / .8), jog = smooth(1.9, 3.3, v), run = smooth(5.27 / BODY, 5.45 / BODY, v) * (Math.abs(d) < .8 ? 1 : 0), dash = STYLE.dash && !s.carries ? smooth(4.2, 5.6, v) * (1 - this.aimW) * (1 - run) * (1 - c) * jog : 0, f = (d / (Math.PI / 4) % 8 + 8) % 8, i = Math.floor(f), L = {}; this.add(lo, N + rest in M ? rest : 'stand', (1 - mv) * (1 - c)); this.add(lo, 'crouch', (1 - mv) * c); if (mv < .01) return 1;
    for (const [q, w] of [[DIRS[i % 8], 1 - f + i], [DIRS[(i + 1) % 8], f - i]]) { this.add(L, 'crouch_' + q, w * c); this.add(L, 'walk_' + q, w * (1 - c) * (1 - jog)); const j = w * (1 - c) * jog * (1 - run), k = q === 'n' ? w * dash : 0; this.add(L, 'jog_' + q, j - k); this.add(L, 'sprint', k); } const sprint = (1 - c) * jog * run; this.add(L, 'sprint', sprint); this.dash = (L[N + 'sprint'] || 0) * mv; this.turnW = sprint;
    let sp = 0, dur = 0, sum = 0; for (const n in L) { sp += L[n] * M[n].speed; dur += L[n] * M[n].dur; sum += L[n]; lo[n] = L[n] * mv; } const k = v / (sp / sum), far = clamp(k ** .45, .75, Math.abs(d) > 1.75 ? 1.5 : 1.3); this.beat = Math.min(1.8, k / far) / (dur / sum); return this.far = damp(this.far || 1, far, 12, dt);
  }
  /** diving or gliding to a side, if there is a file for that. @returns how much of the lean is in the movement itself */
  tilt(lo, id, k) { const L = this.s.lean, side = id + (L > 0 ? '_left' : '_right'), w = N + side in this.pack.clips ? smooth(.04, 1, Math.abs(L)) : 0; this.add(lo, id, k * (1 - w)); this.add(lo, side, k * w); return w; }
  /** every movement with the arms that belong to what is in the hands */
  carry(up) { const w = up[N + 'sprint'], h = this.hold; if (this.s.carries && !this.s.swim) { for (const n in up) delete up[n]; this.add(up, 'carry', 1); return; } if (h?.type === 'build' && !this.s.swim) { /* running on without placing anything: the sheet swings along in the left hand */ const r = w && N + 'sprint_plan' in this.pack.clips ? w * smooth(.5, .9, this.planT) : 0; for (const n in up) delete up[n]; this.add(up, 'plan', 1 - r); if (r) this.add(up, 'sprint_plan', r); return; } const C = this.pack.clips, kind = '_' + KIND(h); if (w && h?.cls === 'shotgun') { delete up[N + 'sprint']; up[N + 'sprint_shotgun'] = w; } for (const n of Object.keys(up)) if (n + kind in C) { up[n + kind] = up[n]; delete up[n]; } }
  /** on the shoulders of a teammate. how: 'up' (being lifted), 'on', 'down' (being put down), or nothing any more. sec: how long that takes. the pictures before and after meet exactly, so the change is not blended */
  ride(how, sec) { const s = this.s; if (how === 'up' || how === 'down') { const id = 'carried_' + how; this.play(id, { speed: this.meta(id).dur / sec, hold: true, fade: how === 'up' ? .12 : .001 }); s.rides = how; } else { s.rides = how || null; this.snap(how ? 'carried' : 'downed'); } }
  snap(n) { this.one.lo = this.one.up = null; if (!this.fresh) return; for (const half of ['lo', 'up']) { const W = this.w[half], S = (this.soft ??= { lo: {}, up: {} })[half]; for (const k in W) W[k] = 0; for (const k in S) S[k] = 0; W[N + n] = S[N + n] = 1; } }
  /** a hit out of a file, on top of everything else. less of it while aiming */
  pushed(dt) { const h = this.jolt, { J } = h, x = Math.min(J.n - 1, (h.t += dt) / h.sec * (J.n - 1)), i = Math.floor(x), j = Math.min(J.n - 1, i + 1), k = h.k * (1 - .4 * this.aimW) * (1 - smooth(.8, 1, h.t / h.sec)); if (h.t >= h.sec) { this.jolt = null; return; } for (const b in J.rot) { const v = J.rot[b]; this.bones[b].quaternion.multiply(q3.identity().slerp(q1.fromArray(v, i * 4).slerp(q2.fromArray(v, j * 4), x - i), k)); } }
  /** aiming: the chest looks where the gun looks, whatever the clip does with it. into _sq, a third for each part of the spine */
  square() { _sq.identity(); if (this.planW > .01) { const p = this.bones.pelvis; q3.copy(p.rq).invert().premultiply(p.mq).invert().premultiply(this.pack.clips[N + 'plan'].pel).premultiply(q4.setFromAxisAngle(X, clamp(this.s.speed / 9) * .16 + this.crouchW * .15)); _sq.slerp(q3, this.planW / 3); return; } if (this.aimW < .01) return; const b = this.bones.spine_03; q3.copy(b.rq).invert().premultiply(b.mq).invert().premultiply(q4.setFromAxisAngle(X, .1 + this.crouchW * .12)); _sq.slerp(q3, this.aimW / 3); }
  /** a gun that is not aimed moves with the steps */
  sway(w) { const m = w * clamp(this.s.speed / 6) * (this.s.grounded ? 1 : 0), a = (this.phase - .05) * Math.PI * 2; if (m < .01) return; _g.x += Math.cos(a) * .014 * m; _g.y += Math.cos(a * 2 + .6) * .012 * m; _q.premultiply(q1.setFromAxisAngle(Y, Math.sin(a) * .07 * m)).multiply(q2.setFromAxisAngle(Z, Math.cos(a) * .05 * m)); }
  /** longer steps when the game is faster than the clip, and soles on the real ground. the knees keep the way they bend in the clip */
  soles(dt, far, d) {
    const B = this.bones, g = this.lod > 0 ? null : this.s.ground, y = this.footY, p = B.pelvis, ux = Math.sin(d), uz = Math.cos(d), k = 1 - Math.exp(-16 * dt), calm = 1 - smooth(3, 6.5, this.s.speed) * .75; let drop = 0; if (far === 1 && !g) return;
    ['l', 'r'].forEach((f, i) => { const m = B['foot_' + f].mp, along = ((m.x - p.mp.x) * ux + (m.z - p.mp.z) * uz) * (far - 1), G = _s[i].set(m.x + ux * along, m.y, m.z + uz * along); y[i] = lerp(y[i], g ? clamp(g(G), -.42, .42) * calm : 0, k); G.y += y[i]; const h = B['thigh_' + f].mp, L = (this.len['leg' + f][0] + this.len['leg' + f][1]) * .995, flat = (h.x - G.x) ** 2 + (h.z - G.z) ** 2; if (G.y < this.footRest + .1 + Math.max(0, y[i])) drop = Math.max(drop, h.y - G.y - Math.sqrt(Math.max(.05, L * L - flat))); });
    y[2] = lerp(y[2], clamp(drop, 0, .42), k); if (far === 1 && Math.abs(y[0]) + Math.abs(y[1]) + y[2] < .004) return; _v.set(0, -y[2], 0).applyQuaternion(q1.copy(p.par ? p.par.mq : this.topQ).invert()); const keep = ['l', 'r'].map(f => B['foot_' + f].mq.clone()), toe = ['l', 'r'].map(f => B['ball_' + f].mq.clone()); p.position.add(_v); this.fk(this.chain);
    ['l', 'r'].forEach((f, i) => { const a = B['thigh_' + f], c = B['calf_' + f], e = B['foot_' + f], b = B['ball_' + f]; _pole.copy(Z).applyQuaternion(q2.copy(e.rq).invert().premultiply(keep[i])).setY(0).multiplyScalar(.05).add(c.mp).sub(t7.lerpVectors(a.mp, e.mp, .5)); this.ik(a, c, e, _s[i], _pole, this.len['leg' + f], 1); e.mq.copy(keep[i]); this.local(e); b.mq.copy(toe[i]); this.local(b); });
  }
  dispose() { if (this.shape && !this.over) this.shape.users--; this.over = true; for (const k in this.items) this.items[k].gone?.(); this.glider?.gone?.(); this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); this.group.removeFromParent(); this.skeleton.dispose(); }
}
const toward1 = (a, b, d) => a < b ? Math.min(b, a + d) : Math.max(b, a - d);
const _a = new V(), _p = new V(), _c = new V(), _g = new V(), _h = new V(), _v = new V(), _v2 = new V(), _v3 = new V(), _v4 = new V(), _v5 = new V(), _q = new Q(), _qa = new Q(), _qh = new Q(), _sq = new Q(), _gp = new V(), _gq = new Q(), _s = [new V(), new V()], _pole = new V(), _e = new THREE.Euler();
const GRIPS = {};
/** rotation taking the rest-pose hand (fingers f, palm p, thumb t) to a grip described by where fingers and palm should point */
function gripQuat(side, style) {
  const r = side === 'r', f0 = new V(r ? -1 : 1, 0, 0), p0 = new V(0, -1, 0);
  const [f, p] = { rgrip: [[-.17, 0, .98], [.9, -.4, .16]], lgrip: [[.17, 0, .98], [-.9, -.4, .16]], lfore: [[-.75, -.1, .65], [-.3, .92, -.23]], lwrap: [[-.55, -.15, .82], [-.8, .1, -.55]], lplan: [[.1, .1, 1], [0, 1, 0]], rhaft: [[-.1, .31, .94], [.95, -.24, .18]], lhaft: [[0, 0, 1], [-1, 0, 0]], rbar: [[0, 1, .15], [0, 0, 1]], lbar: [[0, 1, .15], [0, 0, 1]] }[side + style];
  const F = new V(...f).normalize(), P = new V(...p); P.addScaledVector(F, -P.dot(F)).normalize(); const T0 = new V().crossVectors(f0, p0), T = new V().crossVectors(F, P);
  const a = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f0, p0, T0)), b = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, P, T)); return b.multiply(a.invert());
}
