// The local player's builder: piece selection, green/red blueprint, fast placement, material choice and tile editing.
import * as THREE from '../vendor/three/three.module.js';
import { BuildPreview, pickTile, rampFrom, FULL } from './building.js';
import { BUILD_COST } from './config.js';
import { audio } from './audio.js';
import { save } from './save.js';

const D = new THREE.Vector3(), MATS = ['wood', 'stone', 'metal'];
export const PIECES = ['wall', 'floor', 'ramp', 'roof'];
/** names for the openings people cut most often, shown while editing */
const bits = (...a) => a.reduce((m, b) => m & ~(1 << b), 511);
const NAMES = { [bits(1, 4)]: 'Door', [bits(0, 3)]: 'Door', [bits(2, 5)]: 'Door', [bits(4)]: 'Window', [bits(3)]: 'Window', [bits(5)]: 'Window', [bits(3, 4, 5)]: 'Long window', [bits(6, 7, 8)]: 'Low wall', [bits(3, 4, 5, 6, 7, 8)]: 'Barrier', [bits(0, 1, 3, 4)]: 'Large opening', [bits(1, 2, 4, 5)]: 'Large opening', [bits(0, 1, 2, 3, 4, 5)]: 'Archway' };
export class Builder {
  constructor(game, actor) { this.g = game; this.a = actor; this.kind = 'wall'; this.turn = 0; this.mat = 'wood'; this.pv = new BuildPreview(game.scene); this.slot = null; this.cool = 0; this.ed = null; }
  start(kind) { const a = this.a; if (!a.alive || a.downed || a.mode !== 'ground') return; if (this.ed) this.finishEdit(false); if (kind) { if (this.kind !== kind) this.turn = 0; this.kind = kind; } if (!a.building) this.g.act(a, 'mode', true); }
  stop() { if (this.ed) this.finishEdit(false); if (this.a.building) this.g.act(this.a, 'mode', false); this.pv.hide(); this.slot = null; }
  nextMat() { this.mat = MATS[(MATS.indexOf(this.mat) + 1) % 3]; audio.ui('ui_hover'); }
  /** use whatever material is left when the chosen one runs out */
  usable() { const m = this.a.inv.mats; if (this.a.inv.infinite || m[this.mat] >= BUILD_COST) return this.mat; return MATS.find(k => m[k] >= BUILD_COST) || null; }
  aimFrom() { const a = this.a, p = a.floor.ref?.ref; return { x: a.x, y: a.y, z: a.z, onTerrain: !a.floor.ref, on: p?.isPiece ? p : null, by: a }; }
  update(dt, input) {
    const a = this.a, g = this.g, S = g.world.structures; this.cool -= dt; if (!a.alive || a.downed || a.mode !== 'ground') { if (a.building || this.ed) this.stop(); this.pv.hide(); return; }
    if (this.ed) { // pressing any build or weapon key cancels the edit, edit confirms it
      if (input.hit('edit')) { this.finishEdit(true); return; } if (input.hit('build')) { this.finishEdit(false); return; } const k = PIECES.find(p => input.hit(p)); if (k) { this.start(k); return; } this.editTick(input); return;
    }
    for (const k of PIECES) if (input.hit(k)) this.start(k); if (input.hit('build')) { if (a.building) this.stop(); else this.start(); } if (input.hit('edit')) { this.beginEdit(); return; } if (!a.building) { this.pv.hide(); return; }
    if (input.hit('reload')) { this.turn = (this.turn + 1) % 4; audio.ui('ui_hover'); } if (input.hit('mat') || input.medge[2]) this.nextMat();
    const s = this.slot = S.aim(this.kind, this.aimFrom(), a.yaw, a.pitch, this.turn); this.pv.show(s, S, this.usable()); if (!input.mouse[0] || this.cool > 0 || !s) return;
    if (s.ok && (!s.extra || input.medge[0])) { if (this.place(s)) this.cool = .06; } else if (input.medge[0]) { audio.ui('ui_error'); g.ui.toast(s.reason); }
  }
  place(s) {
    const a = this.a, m = this.usable(); if (!m) { this.g.ui.toast('Not enough materials: harvest with your pickaxe'); audio.ui('ui_error'); this.cool = .5; return false; }
    if (!this.g.act(a, 'build', s.kind, s.i, s.L, s.j, s.ax ?? 0, s.dir ?? 0, m)) return false; if (a.inv.mats[this.mat] < BUILD_COST && !a.inv.infinite) this.mat = m; return true;
  }
  ray() { const a = this.a, r = this.g.rig, c = r.cam, d = r.dir(D), back = Math.max(0, (a.x - c.position.x) * d.x + (a.eye() - .2 - c.position.y) * d.y + (a.z - c.position.z) * d.z); return [c.position.x + d.x * back, c.position.y + d.y * back, c.position.z + d.z * back, d.x, d.y, d.z]; }
  /** the piece under the crosshair, or the closest own piece in front when the ray slips through an opening */
  target() {
    const R = this.ray(), S = this.g.world.structures, h = this.g.world.physics.ray(...R, 7.5, c => c.ref?.isProp && !c.ref.big), p = h?.col?.ref; if (p?.isPiece && p.kind in FULL && (!p.world || this.g.mode.creative)) return p; let best = null, bt = h ? h.t + .3 : 7.5;
    for (const q of S.pieces.values()) { if (q.world || !(q.kind in FULL) || q.mask === FULL[q.kind] || Math.hypot(q.o.x - this.a.x, q.o.y - this.a.y, q.o.z - this.a.z) > 8) continue; const t = pickTile(q, S, ...R, true); if (t > 0 && t < bt) { bt = t; best = q; } } return best || p;
  }
  beginEdit() {
    const g = this.g, a = this.a, p = this.target(); if (!p?.isPiece || !(p.kind in FULL) || p.max > 1e8) { g.ui.toast('Look at a wall, floor, ramp or roof to edit it'); return; } if (p.world && (!g.mode.creative || p.kind === 'ramp')) { g.ui.toast('Only player-built pieces can be edited'); return; } if (p.owner && p.owner.team !== a.team) { g.ui.toast('That piece belongs to an opponent'); return; }
    this.back = a.building; if (!a.building) this.g.act(a, 'mode', true); this.g.act(a, 'editing', true); this.ed = { p, mask: p.kind === 'ramp' ? 15 : p.world ? FULL[p.kind] : p.mask, from: p.mask, paint: null, hover: -1, gone: [], out: { dir: p.dir, mask: p.mask } }; a.editing = p; this.pv.hide(); audio.play('ui_open', { vol: .4 });
  }
  get editName() { const e = this.ed; return !e ? '' : e.p.kind === 'ramp' ? !e.gone.length ? 'Paint the half to remove' : (e.out.mask === 3 ? 'Full ramp' : 'Half ramp') + (e.out.dir === e.p.dir ? '' : ', turned') : e.mask === FULL[e.p.kind] ? 'Full piece' : e.p.kind === 'wall' ? NAMES[e.mask] || 'Custom opening' : { floor: 'Floor opening', roof: 'Open roof' }[e.p.kind]; }
  editTick(input) {
    const e = this.ed, S = this.g.world.structures, a = this.a, p = e.p, o = p.o; if (p.dead || Math.hypot(o.x - a.x, o.y - a.y, o.z - a.z) > 9.5) { this.finishEdit(false); return; } const n = pickTile(p, S, ...this.ray()); e.hover = n;
    if (p.kind === 'ramp') { this.rampTick(input, n); return; } if (input.medge[2]) { e.mask = FULL[p.kind]; e.paint = null; audio.play('edit_tick', { vol: .6, rate: .8 }); } if (!input.mouse[0]) { if (e.paint !== null && e.used && save.settings.editRelease) { this.finishEdit(true); return; } e.paint = null; }
    if (input.mouse[0] && n >= 0) { const on = e.mask >> n & 1; if (e.paint === null) e.paint = on ? 0 : 1; if (on !== e.paint) { const m = e.paint ? e.mask | 1 << n : e.mask & ~(1 << n); if (m) { e.mask = m; e.used = true; audio.play('edit_tick', { vol: .7, rate: 1 + (n % 5) * .06 }); } else if (input.medge[0]) { audio.ui('ui_error'); this.g.ui.toast('At least one tile has to stay'); } } } this.pv.edit(p, S, e.mask, n);
  }
  /** ramps: every stroke over the tiles starts a new shape, the arrows show which way it will lead */
  rampTick(input, n) {
    const e = this.ed, p = e.p; if (input.medge[2]) { e.gone = []; e.used = true; e.out = { dir: p.dir, mask: 3 }; audio.play('edit_tick', { vol: .6, rate: .8 }); } if (!input.mouse[0]) { if (e.paint !== null && e.used && save.settings.editRelease) { this.finishEdit(true); return; } e.paint = null; }
    if (input.mouse[0] && n >= 0) { if (e.paint === null) { e.paint = 0; e.gone = []; } if (!e.gone.includes(n)) { e.gone.push(n); e.used = true; e.out = rampFrom(p.dir, e.gone); audio.play('edit_tick', { vol: .7, rate: 1 + e.gone.length * .08 }); } }
    const g = e.gone, half = g.length < 3 && e.out.mask !== 3; e.mask = !half ? 15 : g.length === 1 ? 15 & ~(5 << (g[0] & 1)) : 15 & ~(1 << g[0] | 1 << g[1]); this.pv.edit(p, this.g.world.structures, e.mask, n, e.out.dir);
  }
  finishEdit(apply) {
    const e = this.ed, a = this.a; if (!e) return; this.ed = null; a.editing = null; this.pv.edit(null); this.g.act(a, 'editing', false); const r = e.p.kind === 'ramp', to = r ? e.out.mask : e.mask; if (apply && !e.p.dead && (to !== e.from || (r && e.out.dir !== e.p.dir))) this.g.act(a, 'edit', e.p.key, to, ...(r ? [e.out.dir] : [])); else if (!apply) audio.play('ui_open', { vol: .3, rate: .7 });
    if (!this.back && a.building) this.g.act(a, 'mode', false);
  }
  dispose() { this.pv.dispose(); }
}
