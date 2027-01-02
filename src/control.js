// Keyboard and mouse of the local player turned into the same `ctl` record and actions that bots and remote players use.
import { WEAPONS } from './config.js';
import { audio } from './audio.js';
import { save } from './save.js';
import { Trackpad, onPad } from './trackpad.js';
import { keyOf } from './input.js';

const KINDS = ['wall', 'floor', 'ramp', 'roof'];
export class Control {
  constructor(g) { this.g = g; this.crouch = false; this.run = false; this.held = false; this.at = 0; this.pad = new Trackpad(g); }
  update(dt) {
    const g = this.g, p = g.player, i = g.input, c = p.ctl, r = g.rig, over = (g.over || g.phase === 'over') && !g.lap, pad = onPad(); p.autoDoor = !!save.settings.autoDoors; if (keyOf('pickaxe') === keyOf('wall')) { const k = p.building ? 'pickaxe' : 'wall'; i.edge.delete(k); i.held.delete(k); } /* Old School: one key for both */ if (!over && !g.ui.modal) this.pad.look(i, dt, pad); if (!p.alive || g.ui.modal || over) { c.mx = c.mz = 0; c.fire = c.aim = c.sprint = c.fired = c.jump = c.use = c.used = false; if (this.run && p.alive && !over && !p.downed && p.mode === 'ground') { c.mx = Math.sin(r.yaw); c.mz = Math.cos(r.yaw); c.sprint = save.settings.autoSprint; } /* auto-run goes on while the inventory is open */ if (!p.alive || over) { c.crouch = this.crouch = this.pad.aiming = this.run = false; } return; }
    if (p.mode !== this.mode || p.downed || p.emote || i.hit('fwd') || i.hit('back')) this.run = false; this.mode = p.mode; if (i.hit('auto') && !p.downed && p.mode !== 'bus') { this.run = !this.run; g.ui.toast(this.run ? 'Auto-run on' : 'Auto-run off'); }
    const f = this.run ? 1 : (i.down('fwd') ? 1 : 0) - (i.down('back') ? 1 : 0), q = (i.down('right') ? 1 : 0) - (i.down('left') ? 1 : 0), L = Math.hypot(f, q) || 1, s = Math.sin(r.yaw), k = Math.cos(r.yaw), frozen = g.phase === 'ready'; c.mx = frozen ? 0 : (f * s - q * k) / L; c.mz = frozen ? 0 : (f * k + q * s) / L; c.sprint = save.settings.autoSprint || i.down('sprint'); c.walk = i.down('walk'); c.use = i.down('use') && !frozen; c.used = c.used || (i.hit('use') && !frozen);
    // crouch: tap to toggle, hold to crouch while held
    if (i.hit('crouch')) { this.at = g.time; this.crouch = !this.crouch; } if (!i.down('crouch') && this.crouch && (save.settings.holdCrouch || this.held)) this.crouch = false; this.held = i.down('crouch') && g.time - this.at > .28; if (i.hit('jump')) { c.jump = true; this.crouch = false; } if (c.sprint && f > 0 && p.crouched && i.hit('sprint')) this.crouch = false; c.crouch = this.crouch;
    const b = g.builder, free = !p.building && !b.ed && !frozen; c.fire = free && i.mouse[0]; c.fired = c.fired || (free && i.medge[0]); c.aim = pad ? this.pad.aim(i, p, free) : free && i.mouse[2]; if (pad) { const [down, press] = this.pad.shoot(dt, free); c.fire ||= down; c.fired ||= press; } const by = this.lifts(p, dt, i, frozen); if (!p.building && (by === null ? i.hit('reload') : by)) { c.reload = true; const it = p.inv.current(), W = it?.type === 'weapon' && WEAPONS[it.id]; if (W && free) { const t = p.reloadT > 0 ? 'Already reloading' : it.mag >= W.mag ? 'Already full of ammo' : p.inv.reserve(W.ammo) <= 0 ? 'No ammo left' : ''; if (t) g.ui.toast(t); } }
    if ((p.mode === 'ground' || p.mode === 'swim') && !p.downed) {
      for (let n = 0; n < 5; n++) if (i.hit('slot' + (n + 1))) { b.stop(); g.act(p, 'select', n); } if (i.hit('pickaxe')) { b.stop(); g.act(p, 'select', -1); }
      if (i.spin && !p.building) this.cycle(p, i.spin > 0 ? 1 : -1); else if (i.spin && !b.ed) b.start(KINDS[(KINDS.indexOf(b.kind) + (i.spin > 0 ? 1 : 3)) % 4]); if (i.hit('drop') && p.inv.sel >= 0) g.act(p, 'drop', p.inv.sel); if (p.use && ((c.fired && p.use.t > .3) || (p.sprinting && c.jump))) g.act(p, 'stopuse');
    }
    if ((i.hit('ping') || i.medge[1]) && g.phase !== 'count') g.ui.marks?.press(g); if (!frozen) b.update(dt, i); p.yaw = r.yaw; p.pitch = r.pitch;
  }
  /** the key for reloading, held next to a knocked teammate: onto the shoulders. pressed again: down. @returns null when that key only reloads, otherwise whether it was just a tap */
  lifts(p, dt, i, frozen) {
    const g = this.g, f = p.focus, t = this.liftT || 0; this.liftT = 0; if (p.load) { if (i.hit('reload')) g.act(p, 'carry', 0); this.held2 = true; return false; } if (this.held2) { if (i.down('reload')) return false; this.held2 = false; } if (frozen || !f || p.task || g.team.kind(f) !== 'revive') return null;
    if (!i.down('reload')) return t > 0 || i.hit('reload'); this.liftT = t + dt; if (this.liftT > .28) { this.liftT = 0; this.held2 = true; g.act(p, 'carry', f.id); } return false;
  }
  cycle(p, d) { const v = p.inv; for (let k = 1; k <= 6; k++) { const n = ((v.sel + 1 + d * k) % 6 + 6) % 6 - 1; if (n < 0 || v.slots[n]) { this.g.act(p, 'select', n); return; } } }
  /** the glowing spot on whatever is being harvested */
  weak(dt) { const g = this.g, w = g.player.weak; if (!w) return; w.t -= dt; if (w.t <= 0 || w.ref?.dead || g.player.inv.sel !== -1) { g.player.weak = null; return; } w.fx -= dt; if (w.fx < 0) { w.fx = .05; g.fx.add({ x: w.x, y: w.y, z: w.z, tile: 5, size: .34 + Math.sin(g.time * 14) * .05, life: .09, col: [.6, 1.7, 2.4], add: 1, rot: 0 }); g.fx.add({ x: w.x, y: w.y, z: w.z, tile: 13, size: .2, life: .09, col: [2, 2, 2], add: 1, rot: g.time * 4 }); } }
}
void audio;
