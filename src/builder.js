// The human builder: piece selection, blueprint preview, placement, material choice and tile editing.
import * as THREE from 'three';
import { BuildPreview, pickTile, FULL } from './building.js';
import { BUILD_COST } from './config.js';
import { audio } from './audio.js';

const D = new THREE.Vector3(), MATS = ['wood', 'stone', 'metal'];
export class Builder {
  constructor(game, actor) { this.g = game; this.a = actor; this.kind = 'wall'; this.turn = 0; this.mat = 'wood'; this.pv = new BuildPreview(game.scene); this.slot = null; this.cool = 0; this.ed = null; }
  start(kind) { const a = this.a; if (!a.alive || a.mode !== 'ground') return; if (this.ed) this.finishEdit(false); if (kind) { if (this.kind !== kind) this.turn = 0; this.kind = kind; } if (!a.building) { a.cancel(); a.building = true; a.refit(); a.sound('equip', .4); } }
  stop() { if (this.a.building) { this.a.building = false; this.a.refit(); } this.pv.hide(); this.slot = null; if (this.ed) this.finishEdit(false); }
  nextMat() { this.mat = MATS[(MATS.indexOf(this.mat) + 1) % 3]; audio.ui('ui_hover'); }
  /** use whatever material is left when the chosen one runs out */
  usable() { const m = this.a.inv.mats; if (this.a.inv.infinite || m[this.mat] >= BUILD_COST) return this.mat; return MATS.find(k => m[k] >= BUILD_COST) || null; }
  update(dt, input) {
    const a = this.a, g = this.g, S = g.world.structures; this.cool -= dt; if (!a.alive || a.mode !== 'ground') { if (a.building || this.ed) this.stop(); this.pv.hide(); return; }
    for (const k of ['wall', 'floor', 'ramp', 'roof']) if (input.hit(k)) this.start(k); if (input.hit('build')) { if (a.building) this.stop(); else this.start(); }
    if (input.hit('edit')) { if (this.ed) this.finishEdit(true); else this.beginEdit(); } if (this.ed) { this.editTick(input); return; } if (!a.building) { this.pv.hide(); return; }
    if (input.hit('reload')) { this.turn = (this.turn + 1) % 4; audio.ui('ui_hover'); } if (input.hit('mat') || input.medge[2]) this.nextMat();
    const s = this.slot = S.aim(this.kind, { x: a.x, y: a.y, z: a.z, onTerrain: !a.floor.ref }, a.yaw, a.pitch, this.turn); this.pv.show(s, S); if (input.mouse[0] && this.cool <= 0 && s) { if (s.ok) { this.place(s); this.cool = .085; } else if (input.medge[0]) { audio.ui('ui_error'); g.ui.toast(s.reason); } }
  }
  place(s) { const a = this.a, m = this.usable(); if (!m) { this.g.ui.toast('Not enough materials: harvest with your pickaxe'); audio.ui('ui_error'); this.cool = .5; return; } if (this.g.build(a, s, m)) { a.inv.spend(m, BUILD_COST); this.mat = a.inv.mats[this.mat] >= BUILD_COST || a.inv.infinite ? this.mat : m; } }
  ray() { const a = this.a, r = this.g.rig, c = r.cam, d = r.dir(D), back = Math.max(0, (a.x - c.position.x) * d.x + (a.y + 1.4 - c.position.y) * d.y + (a.z - c.position.z) * d.z); return [c.position.x + d.x * back, c.position.y + d.y * back, c.position.z + d.z * back, d.x, d.y, d.z]; }
  beginEdit() {
    const g = this.g, a = this.a, R = this.ray(), h = g.world.physics.ray(...R, 6.5), p = h?.col?.ref; if (!p?.isPiece || !(p.kind in FULL) || p.max > 1e8) { g.ui.toast('Look at a wall, floor, ramp or roof to edit it'); return; } if (p.world && !g.mode.creative) { g.ui.toast('Only player-built pieces can be edited'); return; } if (p.owner && p.owner.team !== a.team) { g.ui.toast('That piece belongs to an opponent'); return; } if (p.world && p.kind === 'ramp') return;
    this.back = a.building; if (!a.building) { a.cancel(); a.building = true; a.refit(); } this.ed = { p, mask: p.mask & FULL[p.kind], from: p.mask, paint: null, hover: -1 }; if (p.world) this.ed.mask = FULL[p.kind]; this.pv.hide(); audio.play('ui_open', { vol: .4 });
  }
  editTick(input) {
    const e = this.ed, g = this.g, a = this.a, p = e.p, o = p.o; if (p.dead || Math.hypot(o.x - a.x, o.y - a.y, o.z - a.z) > 9) { this.finishEdit(false); return; } const R = this.ray(), n = pickTile(p, g.world.structures, ...R); e.hover = n;
    if (input.medge[2]) { e.mask = FULL[p.kind]; audio.play('edit_tick', { vol: .6 }); this.finishEdit(true); return; } if (!input.mouse[0]) { if (e.paint !== null && e.used) { this.finishEdit(true); return; } e.paint = null; }
    if (input.mouse[0] && n >= 0) { const on = e.mask >> n & 1; if (e.paint === null) e.paint = on ? 0 : 1; if (on !== e.paint) { const m = e.paint ? e.mask | 1 << n : e.mask & ~(1 << n); if (m) { e.mask = m; e.used = true; audio.play('edit_tick', { vol: .7, rate: 1 + (n % 5) * .06 }); } } } this.pv.edit(p, g.world.structures, e.mask, n);
  }
  finishEdit(apply) { const e = this.ed; this.ed = null; this.pv.edit(null); if (apply && !e.p.dead && e.mask !== e.from) { if (this.g.world.structures.edit(e.p, e.mask)) { audio.play('edit_done', { vol: .8 }); this.g.fx.buildPuff(e.p.o, e.p.mat); this.g.stat?.('edits', 1); } } if (!this.back && this.a.building) { this.a.building = false; this.a.refit(); } }
  dispose() { this.pv.dispose(); }
}
