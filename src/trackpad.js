// Playing on a laptop without a mouse: a finger that looks around cannot click well at the same time, runs out of space and has no second button to hold.
// So the camera follows a quick swipe further, one tap aims until the next one, and the crosshair is helped a little, the way it is for a gamepad. All of it can be switched off (Settings, Controls).
import * as THREE from '../vendor/three/three.module.js';
import { WEAPONS } from './config.js';
import { save } from './save.js';
import { clamp, damp, lerp, smooth, wrap } from './util.js';
import { audio } from './audio.js';
import { ICON, h } from './dom.js';
import { codeLabel, keyLabel, second } from './input.js';

export const CHROMEBOOK = /\bCrOS\b/.test(globalThis.navigator?.userAgent || '');
/** auto: a Chromebook is played with its trackpad until somebody says something else */
export const onPad = () => save.settings.pad === 'on' || (save.settings.pad === 'auto' && CHROMEBOOK);

const D = new THREE.Vector3(), O = new THREE.Vector3(), RAD = Math.PI / 180, ZONE = 2.4 * RAD, FAR = 90, SPIN = .16;
export class Trackpad {
  constructor(g) { this.g = g; this.v = 0; this.key = 0; this.spin = 0; this.busy = 0; this.aiming = false; this.at = 0; this.held = false; this.mark = null; this.on = 0; }
  /** the arrow keys and the key that turns around work with a mouse as well. @returns how far the camera turns: [left, up] in radians */
  keys(i, dt, slow) {
    const x = (i.down('lookr') ? 1 : 0) - (i.down('lookl') ? 1 : 0), y = (i.down('looku') ? 1 : 0) - (i.down('lookd') ? 1 : 0); this.key = x || y ? Math.min(1, this.key + dt / .45) : 0; const v = lerp(38, 165, this.key * this.key) * RAD * dt * slow; if (x || y) this.busy = .3;
    if (i.hit('turn')) this.spin = this.spin ? 0 : Math.PI; let t = 0; if (this.spin > 0) { t = Math.min(this.spin, Math.PI * dt / SPIN); this.spin = this.spin - t < 1e-4 ? 0 : this.spin - t; } return [-x * v + t, y * v * .7];
  }
  /** what the finger did: slow is exact, a quick swipe goes twice as far */
  finger(dx, dy, dt) { const v = Math.hypot(dx, dy) / Math.max(4, dt * 1000); this.v = v > this.v ? v : damp(this.v, v, 14, dt); const k = save.settings.padSens * lerp(.8, 1.65, smooth(.25, 2.2, this.v)); if (dx || dy) this.busy = .3; return [dx * k, dy * k]; }
  /** one tap with two fingers aims, the next one stops. holding the button works as with a mouse */
  aim(i, p, free) {
    const now = this.g.time, w = p.holding?.type === 'weapon'; if (!free || !w || p.inv.sel !== this.sel || p.sliding || i.hit('sprint') || p.mode !== 'ground') this.aiming = false; this.sel = p.inv.sel;
    if (i.medge[2] && free && w) { this.aiming = !this.aiming; this.at = now; } if (!i.mouse[2] && this.held) this.aiming = false; this.held = i.mouse[2] && this.aiming && now - this.at > .35; return this.aiming;
  }
  /** is this somebody to shoot at? */
  foe(a) { const p = this.g.player; return a !== p && a.alive && a.team !== p.team && a.mode !== 'bus' && a.mode !== 'dive' && !!a.char.group.parent; }
  /** the opponent next to the crosshair that can be seen: { a, yaw, pitch: where its middle is, dy, dp: how far the crosshair is beside its body } */
  find() {
    const g = this.g, p = g.player, c = g.rig, o = c.cam.position; let best = null, bs = ZONE * 2.2; for (const a of g.actors) {
      if (!this.foe(a)) continue; const dx = a.x - o.x, dz = a.z - o.z, L = Math.hypot(dx, dz); if (L > FAR || L < 1.2) continue; const yaw = Math.atan2(dx, dz), e = wrap(yaw - c.yaw); if (Math.abs(e) > .5) continue;
      const top = Math.atan2(a.eye() + .2 - o.y, L), low = Math.atan2(a.y + .25 - o.y, L), mid = Math.atan2(lerp(a.y, a.eye(), .78) - o.y, L), w = Math.atan(.3 / L), y = Math.max(0, Math.abs(e) - w) * Math.cos(c.pitch), q = c.pitch > top ? c.pitch - top : c.pitch < low ? low - c.pitch : 0, d = Math.hypot(y, q), s = d + (a === this.last ? -.004 : 0) + (a.downed ? .02 : 0); if (s < bs) { bs = s; best = { a, yaw, pitch: mid, d, L }; }
    }
    if (!best) { this.last = null; return null; } const a = best.a; if (a !== this.last || g.time - (this.seenAt ?? -9) > .12) { const f = g.world.physics; this.last = a; this.seenAt = g.time; this.clear = f.clear(p.x, p.eye(), p.z, a.x, a.eye() - .1, a.z) || f.clear(p.x, p.eye(), p.z, a.x, a.y + .6, a.z); } return this.clear ? best : null;
  }
  gun() { const p = this.g.player, it = p.holding; return it?.type === 'weapon' && p.mode === 'ground' && !p.downed && !p.building ? WEAPONS[it.id] : null; }
  /** the help for the crosshair: it is slower beside an opponent, goes along with somebody who runs, and settles on them when the aiming begins. it never finds anybody by itself. @returns { slow, yaw, pitch } */
  help(dt) {
    const N = { slow: 1, yaw: 0, pitch: 0 }, g = this.g, c = g.rig, m = this.mark; this.mark = null; this.busy = Math.max(0, this.busy - dt); if (!save.settings.aimHelp || !this.gun() || g.builder?.ed) return N; const t = this.find(); if (!t) return N; const k = 1 - clamp(t.d / ZONE); this.mark = { a: t.a, yaw: t.yaw, pitch: t.pitch }; if (!k) return N; N.slow = lerp(1, .5, k);
    const c0 = g.player.ctl, live = this.busy > 0 || c0.fire || this.aiming; if (!live) return N; if (m?.a === t.a) { N.yaw = clamp(wrap(t.yaw - m.yaw), -.05, .05) * .55 * k; N.pitch = clamp(t.pitch - m.pitch, -.03, .03) * .4 * k; }
    const pull = this.aiming && g.time - this.at < .4 ? 7 : c0.fire ? 1.6 : 0; if (pull) { const q = (1 - Math.exp(-dt * pull)) * k; N.yaw += wrap(t.yaw - c.yaw) * q; N.pitch += (t.pitch - c.pitch) * q; } return N;
  }
  /** turns the camera. dx, dy: what mouse or finger did since the last frame */
  look(i, dt, pad) {
    const c = this.g.rig, p = this.g.player, H = pad && p.alive ? this.help(dt) : null, slow = H?.slow ?? 1; if (!pad) { this.busy = 0; this.mark = null; } const [kx, ky] = this.keys(i, dt, slow * (p.ads ? save.settings.adsSens * .8 : 1)); let dx = i.dx, dy = i.dy; if (pad) [dx, dy] = this.finger(dx * slow, dy * slow, dt); c.look(dx, dy, p.ads); if (kx || ky || H) c.turn(kx + (H?.yaw || 0), ky + (H?.pitch || 0));
  }
  /** shooting by itself: only while the crosshair really is on somebody the gun can reach. @returns [button is down, a new press] */
  shoot(dt, free) {
    const g = this.g, p = g.player, w = this.gun(), no = () => { this.on = 0; return [false, false]; }; if (!save.settings.autoFire || !free || !w || p.reloadT || w.projectile || (w.scope && !p.ads)) return no(); g.combat.aim(p, O, D); const far = Math.min(w.range, w.falloff?.[1] ?? 120), T = g.combat.trace(O.x, O.y, O.z, D.x, D.y, D.z, far, p); if (!T?.act || !this.foe(T.act) || T.act.downed || !g.world.physics.clear(p.x, p.eye(), p.z, T.x - D.x * .3, T.y - D.y * .3, T.z - D.z * .3)) { if (this.on > 0 && w.charge && (p.charge || 0) > 0) return [p.charge < w.charge, false]; return no(); }
    this.on += dt; if (this.on < .09) return [false, false]; if (w.charge) return [(p.charge || 0) < w.charge, false]; return w.auto ? [true, false] : p.cool <= 0 ? [false, true] : [false, false];
  }
}

const row = (k, t) => `<tr><td>${k}</td><td>${t}</td></tr>`, key = a => `<kbd>${keyLabel(a)}</kbd>`;
/** what is different with a trackpad, with the keys as they are set */
export const padList = () => `<table class="padkeys">${[['Tap or click, or ' + key('fire'), 'Shoot, place, swing'], ['Tap with two fingers, or ' + key('aim'), 'Aim. The same again: stop aiming'], ['Swipe with two fingers', 'Next weapon'], [['lookl', 'looku', 'lookd', 'lookr'].map(a => `<kbd>${second(a) ? codeLabel(second(a)) : keyLabel(a)}</kbd>`).join(' '), 'Look around without the trackpad'], [key('turn'), 'Turn around at once'], [`${key('wall')} ${key('floor')} ${key('ramp')} ${key('roof')}`, 'Choose a piece. The same key again places it, holding it keeps building'], [`Hold ${key('edit')}`, 'Move over the tiles, let go: the edit is done']].map(r => row(...r)).join('')}</table>`;
/** asked once on a Chromebook, because the page cannot see whether a mouse is plugged in. set(v): 'on' or 'off' */
export function padSheet(set, done) {
  const el = h('div', 'sheet read padq', `<h2>Trackpad or mouse?</h2><p>What do you play with? The game sets its controls for it. You can change it any time: Settings, Controls.</p><div class="row"><button class="btn go" data-v="on">Trackpad</button><button class="btn" data-v="off">Mouse</button></div>`);
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; audio.ui('ui_click'); const v = b.dataset.v; if (!v) { done(); return; } set(v); if (v === 'off') { done(); return; } el.innerHTML = `<h2>Trackpad controls</h2>${padList()}<div class="row"><button class="btn go">${ICON.check || ''}Got it</button></div>`; }); return el;
}
