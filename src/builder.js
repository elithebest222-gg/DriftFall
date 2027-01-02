// The local player's builder: piece selection, green/red blueprint, fast placement, material choice and tile editing.
import * as THREE from '../vendor/three/three.module.js';
import { BuildPreview, pickTile, tileOf } from './building.js';
import { FULL, pathOf, rampFrom, shapeOf, stepOf } from './shapes.js';
import { editOn } from './editset.js';
import { BUILD_COST } from './config.js';
import { audio } from './audio.js';
import { save } from './save.js';
import { wrap } from './util.js';
import { onPad } from './trackpad.js';
import { TrapGhost, refuse, sideOf } from './traps.js';
import { BETTER, MEND_COST, dented } from './acts.js';

const D = new THREE.Vector3(), P = { x: 0, z: 0 }, MATS = ['wood', 'stone', 'metal'];
export const PIECES = ['wall', 'floor', 'ramp', 'roof'], PLANS = [...PIECES, 'trap'];
/** Building speed: seconds between two pieces while the button is held (every new click builds at once), and how long an edit waits for another tile before it closes by itself */
export const PACE = { slow: [.3, .5], normal: [.05, 0], fast: [.035, 0] };
/** places on a piece that the crosshair may be close to */
const NEAR = { wall: [[0, 1.6, 0], [-1.5, 1.6, 0], [1.5, 1.6, 0], [0, 3, 0], [0, .3, 0]], floor: [[0, 0, 0], [1.4, 0, 1.4], [-1.4, 0, 1.4], [1.4, 0, -1.4], [-1.4, 0, -1.4]], ramp: [[0, 1.6, 0], [0, .5, -1.4], [0, 2.7, 1.4]], roof: [[0, 1.6, 0], [1.4, .5, 1.4], [-1.4, .5, 1.4], [1.4, .5, -1.4], [-1.4, .5, -1.4]] };
const bitsOf = path => path.reduce((m, n) => m | 1 << n, 0);
export class Builder {
  constructor(game, actor) { this.g = game; this.a = actor; this.kind = 'wall'; this.turn = 0; this.mat = 'wood'; this.pv = new BuildPreview(game.scene); this.pv.at = P; this.gv = new TrapGhost(game.scene); this.mendT = 0; this.slot = null; this.cool = 0; this.ed = null; }
  start(kind) { const a = this.a; if (!a.alive || a.downed || a.load || a.mode !== 'ground') return; if (this.g.mode.nobuild) { this.g.ui.toast?.('No building in this cup'); return; } if (this.ed) this.finishEdit(false); if (kind) { if (this.kind !== kind) { this.turn = 0; this.cool = 0; } this.kind = kind; } if (!a.building) this.g.act(a, 'mode', true); }
  stop() { if (this.ed) this.finishEdit(false); if (this.a.building) this.g.act(this.a, 'mode', false); this.pv.hide(); this.gv.hide(); this.slot = null; }
  nextMat() { this.mat = MATS[(MATS.indexOf(this.mat) + 1) % 3]; audio.ui('ui_hover'); }
  /** use whatever material is left when the chosen one runs out */
  usable() { const m = this.a.inv.mats; if (this.a.inv.infinite || m[this.mat] >= BUILD_COST) return this.mat; return MATS.find(k => m[k] >= BUILD_COST) || null; }
  aimFrom() { const a = this.a, p = a.floor.ref?.ref; return { x: a.x, y: a.y, z: a.z, onTerrain: !a.floor.ref, on: p?.isPiece ? p : null, by: a, air: !a.grounded, run: a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw) > 2 }; }
  get pace() { return PACE[save.settings.buildSpeed] || PACE.normal; }
  update(dt, input) {
    const a = this.a, g = this.g, S = g.world.structures; this.cool -= dt; this.mendT -= dt; this.gv.hide(); if (!a.alive || a.downed || a.load || a.mode !== 'ground') { if (a.building || this.ed) this.stop(); this.pv.hide(); return; }
    if (this.ed) { // pressing any build or weapon key cancels the edit, edit confirms it
      if (input.hit('edit')) { this.finishEdit(true); return; } if (input.hit('build')) { this.finishEdit(false); return; } const k = PLANS.find(p => input.hit(p)); if (k) { this.start(k); return; } this.editTick(input, dt); return;
    }
    // without a mouse the key of a piece does the click as well: once more places it, holding it keeps building
    let click = input.medge[0], down = input.mouse[0]; if (onPad()) { const k = PLANS.find(q => input.hit(q)); if (k) { if (a.building && this.kind === k) click = down = true; this.keyAt = g.time; } else if (a.building && input.down(this.kind) && g.time - this.keyAt > .24) down = true; }
    if (input.hit('repair') || (input.down('repair') && this.mendT <= 0)) this.mend(input.hit('repair'));
    for (const k of PLANS) if (input.hit(k)) this.start(k); if (input.hit('build')) { if (a.building) this.stop(); else this.start(); } if (input.hit('edit')) { this.beginEdit(); return; } if (input.hit('reset')) { /* an edited piece in front is whole again with one press */ const p = this.target(); if (this.mayEdit(p) && p.mask !== FULL[p.kind]) { this.beginEdit(); if (this.ed) { this.wipe(); this.finishEdit(true); } return; } } if (!a.building) { this.pv.hide(); return; }
    if (this.kind === 'trap') { this.pv.hide(); this.trapTick(click, down); return; }
    if (input.hit('reload')) { this.turn = (this.turn + 1) % 4; audio.ui('ui_hover'); } if (input.hit('mat') || input.medge[2]) this.nextMat();
    const s = this.slot = S.aim(this.kind, this.aimFrom(), a.yaw, a.pitch, this.turn); this.pv.show(s, S, this.usable()); // a click that comes a moment too early is kept: in the middle of a jump or a turn the spot is often free a few frames later
    if (click) this.want = this.kind === 'ramp' && s?.taken ? null : /* two quick clicks are one ramp, not the start of a stair */ { t: .14, kind: this.kind, yaw: a.yaw, pitch: a.pitch }; else if (this.want && ((this.want.t -= dt) <= 0 || this.want.kind !== this.kind || Math.abs(wrap(a.yaw - this.want.yaw)) > .5 || Math.abs(a.pitch - this.want.pitch) > .2 || (this.kind !== 'wall' && a.pitch > .4 !== this.want.pitch > .4))) this.want = null; /* a click counts for where it was aimed */ const w = this.want, held = down && this.cool <= 0; if (!s) return;
    if (s.ok && ((held && !s.extra) || (w && (!s.extra || click)))) { if (this.place(s)) { this.cool = this.pace[0]; this.want = null; } } else if (click && !s.taken && s.reason !== 'Needs support') { audio.ui('ui_error'); g.ui.toast(s.reason); } // the red blueprint and the word under the crosshair already say it
  }
  place(s) {
    const a = this.a, m = this.usable(); if (!m) { this.g.ui.toast('Not enough materials: harvest with your pickaxe'); audio.ui('ui_error'); this.cool = .5; return false; }
    const p = this.g.act(a, 'build', s.kind, s.i, s.L, s.j, s.ax ?? 0, s.dir ?? 0, m); if (!p) return false; this.last = p; this.lastAt = this.g.time; if (a.inv.mats[this.mat] < BUILD_COST && !a.inv.infinite) this.mat = m; return true;
  }
  /** the blueprint of a trap on the wall, floor or ceiling under the crosshair. one click, one trap */
  trapTick(click, down) {
    const a = this.a, g = this.g, h = g.world.physics.ray(...this.ray(), 7, c => c.ref?.isProp && !c.ref.big), p = h?.col?.ref, some = a.inv.infinite || a.inv.traps > 0, why = !some ? 'No traps left. Look for them in chests' : refuse(g, a, p?.isPiece ? p : null), on = p?.isPiece && (p.kind === 'wall' || p.kind === 'floor'); this.slot = why ? { ok: false, reason: why } : { ok: true }; if (on) this.gv.show(p, sideOf(p, a), !why);
    if (!why && (click || (down && this.cool <= 0))) { if (g.act(a, 'trap', p.key)) this.cool = .45; } else if (click) { audio.ui('ui_error'); g.ui.toast(why); }
  }
  /** repairs the piece under the crosshair. first: the key was just pressed, only then a whole piece becomes a better material */
  mend(first) {
    const a = this.a, g = this.g, p = this.target(!a.building), no = t => { if (first) { audio.ui('ui_error'); g.ui.toast(t); } this.mendT = .3; }, own = p?.isPiece && !p.world && p.owner?.team === a.team, whole = own && !dented(p); if (g.mode.nobuild) return no('No building in this cup'); if (!own) return no('Look at something your team has built to repair it'); if (whole && !first) return;
    const mat = whole ? BETTER[p.mat] : p.mat, n = whole ? BUILD_COST : MEND_COST; if (!mat) return no(p.hp < p.max - .5 ? 'This is still being built' : 'This is already the strongest material'); if (!a.inv.infinite && a.inv.mats[mat] < n) return no(`Not enough ${mat} to ${whole ? 'upgrade' : 'repair'} this`); this.mendT = whole ? .6 : .34; g.act(a, 'repair', p.key, whole);
  }
  ray() { const a = this.a, r = this.g.rig, c = r.cam, d = r.dir(D), back = Math.max(0, (a.x - c.position.x) * d.x + (a.eye() - .2 - c.position.y) * d.y + (a.z - c.position.z) * d.z); return [c.position.x + d.x * back, c.position.y + d.y * back, c.position.z + d.z * back, d.x, d.y, d.z]; }
  /**
   * the piece under the crosshair, or the closest own piece in front when the ray slips through an opening. when it goes past everything: the own piece closest to it,
   * the one that was just built first, so that a pyramid can be edited while the crosshair is still over its tip. strict: without that last step
   */
  target(strict = false) {
    const R = this.ray(), S = this.g.world.structures, h = this.g.world.physics.ray(...R, 7.5, c => c.ref?.isProp && !c.ref.big), p = h?.col?.ref; if (p?.isPiece && p.kind in FULL && (!p.world || this.g.mode.creative)) return p; let best = null, bt = h ? h.t + .3 : 7.5;
    for (const q of S.pieces.values()) { if (q.world || !(q.kind in FULL) || q.mask === FULL[q.kind] || Math.hypot(q.o.x - this.a.x, q.o.y - this.a.y, q.o.z - this.a.z) > 8) continue; const t = pickTile(q, S, ...R, true); if (t > 0 && t < bt) { bt = t; best = q; } } return best || p || (strict ? null : this.beside(R));
  }
  beside([x, y, z, dx, dy, dz]) {
    const S = this.g.world.structures, a = this.a; let best = null, far = .30; for (const q of S.pieces.values()) {
      if (q.world || !(q.kind in FULL) || q.dead || q.owner?.team !== a.team || Math.hypot(q.o.x - a.x, q.o.y + 1.2 - a.y - 1, q.o.z - a.z) > 6.2) continue; const c = Math.cos(q.o.yaw), n = Math.sin(q.o.yaw); let off = 9;
      for (const [u, v, w] of NEAR[q.kind]) { const X = q.o.x + u * c + w * n - x, Y = q.o.y + v - y, Z = q.o.z - u * n + w * c - z; off = Math.min(off, Math.acos(Math.min(1, (X * dx + Y * dy + Z * dz) / Math.hypot(X, Y, Z)))); }
      if (q === this.last && this.g.time - this.lastAt < 1.5) off -= .35; if (off < far) { far = off; best = q; }
    } return best;
  }
  /** the player-built piece in front: its strength is shown on it, together with the edit key when it may be edited */
  look() { if (this.ed || !this.a.alive || this.a.downed || this.a.load || this.a.mode !== 'ground') return null; const p = this.target(!this.a.building); return p?.isPiece && p.kind in FULL && !p.dead && p.max < 1e8 && (!p.world || this.g.mode.creative) ? p : null; }
  mayEdit(p) { return !!p?.isPiece && p.kind in FULL && !p.dead && p.max < 1e8 && (!p.world || (this.g.mode.creative && p.kind !== 'ramp')) && (!p.owner || p.owner.team === this.a.team); }
  beginEdit() {
    const g = this.g, a = this.a, p = this.target(); if (g.mode.nobuild) { g.ui.toast('No building in this cup'); return; } if (!p?.isPiece || !(p.kind in FULL) || p.max > 1e8) { g.ui.toast('Look at a wall, floor, ramp or pyramid to edit it'); return; } if (!this.mayEdit(p)) { g.ui.toast(p.world ? 'Only player-built pieces can be edited' : 'That piece belongs to an opponent'); return; }
    this.back = a.building; if (!a.building) this.g.act(a, 'mode', true); this.g.act(a, 'editing', true); const mask = p.world && !p.edited ? FULL[p.kind] : p.mask; this.ed = { p, mask, from: mask, paint: null, hover: -1, path: p.kind === 'ramp' ? pathOf(mask) : null, whole: -1, dir: p.dir, at: g.time }; a.editing = p; this.pv.hide(); audio.play('ui_open', { vol: .4 });
  }
  /** what the painted tiles stand for: { dir, mask } or null when they are no shape of the table */
  get edited() { const r = this.shaped; return r && editOn(this.ed.p.kind, r.mask) ? r : null; }
  get shaped() { const e = this.ed, r = e.p.kind === 'ramp'; return r ? e.used ? e.reset ? { dir: e.dir, mask: 3 } : rampFrom(e.p.dir, e.path || [], e.whole) : { dir: e.dir, mask: e.from } : shapeOf(e.p.kind, e.mask) ? { dir: e.p.dir, mask: e.mask } : null; }
  get editName() { if (!this.ed) return ''; const r = this.edited; return r ? shapeOf(this.ed.p.kind, r.mask).name : this.shaped ? 'Turned off' : this.ed.p.kind === 'ramp' ? 'Drag the way up' : 'No shape yet'; }
  /** the tiles as they lie on this screen, row by row from the top: [stays, under the crosshair] */
  get plan() {
    const e = this.ed, o = e.p.o, k = e.p.kind, T = k === 'ramp' ? [[1, -1], [-1, -1], [1, 1], [-1, 1]] : [[1, 1], [-1, 1], [-1, -1], [1, -1]], on = n => [e.lit >> n & 1, n === e.hover]; const yaw = this.a.yaw - o.yaw; if (k === 'wall') { const back = Math.cos(yaw) < 0; return [8, 7, 6, 5, 4, 3, 2, 1, 0].map(n => on(back ? n - n % 3 + 2 - n % 3 : n)); }
    const q = Math.round(yaw / (Math.PI / 2)) * Math.PI / 2, s = Math.round(Math.sin(q)), c = Math.round(Math.cos(q)); return [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => on(T.findIndex(([u, v]) => u === x * c + z * s && v === z * c - x * s)));
  }
  /** the button was let go: with Auto Confirm Edits that finishes the edit. tiles that make no shape yet stay as they are, another stroke can complete them */
  released() { const e = this.ed, swept = e.swept, more = swept ? 0 : onPad() ? .5 : this.pace[1]; /* with taps the tiles come one after another */ e.paint = null; e.last = null; e.swept = false; if (e.p.kind === 'ramp' && e.used && !e.reset && !this.edited && (e.path?.length === 1 || (e.pair && e.whole < 0))) { e.used = false; e.path = e.pair = null; return false; } /* a click on one spot draws no way up: nothing happens */ if (!e.used || !save.settings.autoEdit) return false; if (this.edited && more) { e.wait = more; return false; } if (this.edited) { this.finishEdit(true); return true; } this.wrong(); return false; }
  wrong() { audio.ui('ui_error'); this.g.ui.toast(this.ed.p.kind === 'ramp' ? 'Drag over the tiles in the direction you want to walk up' : 'These tiles make no shape: right click starts again'); }
  /** the places the crosshair passed since the last frame, so that a quick stroke leaves no tile out */
  trail(n) { const e = this.ed, b = e.last, k = b && P.on ? Math.min(40, Math.ceil(Math.hypot(P.x - b[0], P.z - b[1]) / .2)) : 1, out = []; for (let i = 1; i < k; i++) { const x = b[0] + (P.x - b[0]) * i / k, z = b[1] + (P.z - b[1]) * i / k; out.push([x, z, tileOf(e.p.kind, x, z)]); } out.push([P.x, P.z, n]); e.last = P.on ? [P.x, P.z] : null; return out; }
  /** all tiles are back */
  wipe() { const e = this.ed; e.mask = FULL[e.p.kind]; e.paint = null; e.used = e.reset = true; e.path = null; e.whole = -1; audio.play('edit_tick', { vol: .6, rate: .8 }); }
  editTick(input, dt = 0) {
    const e = this.ed, S = this.g.world.structures, a = this.a, p = e.p, o = p.o; if (p.dead || Math.hypot(o.x - a.x, o.y - a.y, o.z - a.z) > 9.5) { this.finishEdit(false); return; } const n = pickTile(p, S, ...this.ray(), false, P, .9); e.hover = n;
    if (input.medge[2] || input.hit('reset')) { this.wipe(); if (save.settings.autoEdit) { this.finishEdit(true); return; } }
    // without a mouse: keep the edit key down and move over the tiles, that is the same as dragging with the button
    let down = input.mouse[0]; if (onPad() && !e.over) { if (!input.down('edit')) { if (!e.swept) e.over = true; } else if (e.swept) down = true; else if (P.on) { e.start ||= [P.x, P.z]; if (this.g.time - e.at > .16 && Math.hypot(P.x - e.start[0], P.z - e.start[1]) > .3) { down = e.swept = true; e.last = e.start; } } }
    if (!down && e.paint !== null && this.released()) return; if (e.wait > 0) { if (down) e.wait = 0; else if ((e.wait -= dt) <= 0) { this.finishEdit(true); return; } } if (p.kind === 'ramp') { this.rampTick(down, n); return; }
    if (down) for (const [, , n] of this.trail(e.hover)) { if (n < 0) continue; const on = e.mask >> n & 1; if (e.paint === null) e.paint = on ? 0 : 1; if (on !== e.paint) { const m = e.paint ? e.mask | 1 << n : e.mask & ~(1 << n); if (m) { e.mask = m; e.used = true; audio.play('edit_tick', { vol: .7, rate: 1 + (n % 5) * .06 }); } else if (input.medge[0]) { audio.ui('ui_error'); this.g.ui.toast('At least one tile has to stay'); } } } e.lit = e.mask; this.pv.edit(p, S, e.mask, n); this.pv.hint(p, S, this.edited);
  }
  /** ramps are drawn: the stroke over the tiles is the way up. a stroke that starts between two tiles takes both of them and gives a whole ramp */
  rampTick(down, n) {
    const e = this.ed, p = e.p, GAP = .66; if (down) for (const [x, z, n] of this.trail(e.hover)) {
      if (n < 0) continue; const ax = Math.abs(x), az = Math.abs(z); if (e.paint === null) {
        e.paint = 0; e.used = true; e.reset = false; e.whole = -1; e.pair = ax < GAP && az > GAP ? z < 0 ? [0, 1, 0] : [3, 2, 2] : az < GAP && ax > GAP ? x < 0 ? [1, 3, 1] : [0, 2, 3] : null; e.path = e.pair ? null : [n]; e.begun = [x, z]; audio.play('edit_tick', { vol: .7 });
      } else if (e.pair) { const [u, v] = e.begun, up = [z - v, x - u, v - z, u - x][e.pair[2]]; if (e.whole < 0 && up > .7) { e.whole = e.pair[2]; audio.play('edit_tick', { vol: .8, rate: 1.2 }); } }
      else { const at = e.path, last = at[at.length - 1]; if (n !== last && (ax > .12 && az > .12) && !at.includes(n) && at.length < 4 && stepOf(last, n) >= 0) { at.push(n); audio.play('edit_tick', { vol: .7, rate: 1 + at.length * .08 }); } }
    }
    const half = e.path && !e.reset, lit = half ? bitsOf(e.path) : e.used && e.pair && e.whole < 0 && !e.reset ? 1 << e.pair[0] | 1 << e.pair[1] : 15, S = this.g.world.structures; e.lit = lit; this.pv.edit(p, S, lit, n, half ? e.path : null, e.whole >= 0 ? e.whole : e.used && e.pair && !e.reset ? e.pair[2] : 0); this.pv.hint(p, S, this.edited);
  }
  /** closes the edit. apply = the tiles become the new shape, when they make one */
  finishEdit(apply) {
    const e = this.ed, a = this.a; if (!e) return; const to = apply ? this.edited : null; if (apply && !to) this.wrong(); this.ed = null; a.editing = null; this.g.act(a, 'editing', false); const p = e.p, fresh = to && !p.dead && (to.mask !== p.mask || to.dir !== p.dir || (p.world && !p.edited && to.mask !== FULL[p.kind])); this.pv.close(); if (fresh) this.g.act(a, 'edit', p.key, to.mask, ...(p.kind === 'ramp' ? [to.dir] : [])); else if (!apply) audio.play('ui_open', { vol: .3, rate: .7 });
    if (!this.back && a.building) this.g.act(a, 'mode', false);
  }
  dispose() { this.pv.dispose(); this.gv.dispose(); }
}
