// Markers: a place, an opponent or an item that the whole team sees, on the screen, the compass and the maps.
// Finding what somebody points at happens on their own screen (aimMark), the rest are plain values that travel to the team.
import * as THREE from '../vendor/three/three.module.js';
import { MARKS as STAY } from './acts.js';
import { itemColor, itemDef } from './inventory.js';
import { openRef, packRef } from './net/wire.js';
import { audio } from './audio.js';
import { clamp } from './util.js';
import { h, put, sty, vis } from './dom.js';

const D = new THREE.Vector3(), shape = p => `<svg viewBox="0 0 32 32" aria-hidden="true">${p}</svg>`;
const ICON = { spot: shape('<path d="M16 3l11 11-11 15L5 14z"/><path class="in" d="M16 9l5 5-5 7-5-7z"/>'), danger: shape('<path d="M16 2l14 26H2z"/><path class="in" d="M14.500 11h3l-.6 9h-1.800zM14.500 22h3v3h-3z"/>'), foe: shape('<path d="M16 2l14 14-14 14L2 16z"/><path class="in" d="M14.500 7h3v12h-3zM14.500 21h3v3.500h-3z"/>'), thing: shape('<path d="M4 9l12-6 12 6v14l-12 6-12-6z"/><path class="in" d="M10 13h12v3H10zM14 11h4v11h-4z"/>') };

/** what is under the crosshair: { kind, x, y, z, ref }, or null in the sky */
export function aimMark(g) {
  const p = g.player, c = g.cam.position, d = g.rig.dir(D), W = g.world, skip = p.mode === 'ground' || p.mode === 'swim' ? Math.max(0, (p.x - c.x) * d.x + (p.y + 1.2 - c.y) * d.y + (p.z - c.z) * d.z) : 0, ox = c.x + d.x * skip, oy = c.y + d.y * skip, oz = c.z + d.z * skip; let hit = g.combat.trace(ox, oy, oz, d.x, d.y, d.z, 260, p);
  if (!hit && W.field) for (let t = 40, s = 2.5; t < 1400; t += s, s *= 1.01) { const x = ox + d.x * t, y = oy + d.y * t, z = oz + d.z * t; if (y <= Math.max(0, W.heightAt(x, z))) { hit = { t, x, y: Math.max(0, W.heightAt(x, z)), z }; break; } if (y > 400) break; }
  const far = (hit ? hit.t : 90) + 1.2, near = (x, y, z, r) => { const t = (x - ox) * d.x + (y - oy) * d.y + (z - oz) * d.z; if (t < .4 || t > far) return 9; return Math.hypot(ox + d.x * t - x, oy + d.y * t - y, oz + d.z * t - z) / (r + t * .012); };
  if (hit?.act && hit.act.team !== p.team) return { kind: 'foe', x: hit.act.x, y: hit.act.y + 1, z: hit.act.z, ref: 0 }; let best = null, bs = 1; for (const a of g.actors) if (a.alive && a.team !== p.team && a.mode !== 'bus' && !a.hidden) { const s = near(a.x, a.y + .9, a.z, .55); if (s < bs) { bs = s; best = { kind: 'foe', x: a.x, y: a.y + 1, z: a.z, ref: 0 }; } } if (best) return best;
  for (const e of g.loot.items) if (g.near(e.x, e.z) < 80) { const s = near(e.x, e.y + .4, e.z, .4); if (s < bs) { bs = s; best = { kind: 'thing', x: e.x, y: e.y, z: e.z, ref: packRef(e) }; } } for (const b of g.loot.boxes) if (!b.opened && g.near(b.x, b.z) < 120) { const s = near(b.x, b.y + .35, b.z, .55); if (s < bs) { bs = s; best = { kind: 'thing', x: b.x, y: b.y, z: b.z, ref: packRef(b) }; } }
  return best || (hit ? { kind: 'spot', x: hit.x, y: hit.y, z: hit.z, ref: 0 } : null);
}

/** all markers on this screen */
export class Marks {
  constructor(ui, box) { this.ui = ui; this.box = box; this.by = new Map(); this.last = null; this.key = ''; }
  /** the player pressed the key: a marker, on the own marker: away with it, twice quickly: danger */
  press(g) {
    const p = g.player, m = aimMark(g), own = this.by.get(p.id), t = g.time; if (own && t - own.at < .45 && own.kind === 'spot') { g.act(p, 'ping', 'danger', own.x, own.y, own.z, 0); return; } if (!m) { audio.ui('ui_error'); return; }
    if (own && own.kind === m.kind && t - own.at > .6) { const at = y => { const q = this.ui.project(own.x, y, own.z, g.cam); return !!q && Math.hypot(q[0] - innerWidth / 2, q[1] - innerHeight / 2) < innerHeight * .05; }; if (at(own.y) || at(own.y + own.up) || (m.ref && m.ref === own.ref)) { g.act(p, 'ping', 'off', 0, 0, 0, 0); return; } } g.act(p, 'ping', m.kind, m.x, m.y, m.z, m.ref);
  }
  /** a click on the big map. u, v: 0..1 from its corner */
  onMap(g, u, v) { const s = g.world.map.span, x = (u - .5) * s, z = (v - .5) * s; g.act(g.player, 'ping', 'spot', x, Math.max(0, g.world.heightAt(x, z)), z, 0); }
  /** somebody of the team has set or removed a marker */
  set(g, a, kind, x, y, z, ref) {
    if (!a || !(kind in STAY)) return; const me = a === g.player; this.drop(a.id); if (kind === 'off') { if (me) audio.play('mark_off', { fixed: true, vol: .5 }); return; } const o = ref ? openRef(ref, g) : null, name = kind === 'thing' ? o?.it ? itemDef(o.it).name : o?.isBox ? o.kind === 'ammo' ? 'Ammo box' : 'Chest' : 'Item' : kind === 'foe' ? 'Opponent' : kind === 'danger' ? 'Danger' : '';
    const m = { a, me, kind, x: +x || 0, y: +y || 0, z: +z || 0, ref, o, name, at: g.time, up: kind === 'spot' ? .6 : kind === 'foe' ? .8 : .9, col: kind === 'foe' || kind === 'danger' ? '#ff4b3e' : o?.it ? itemColor(o.it) : kind === 'thing' ? '#ffc42e' : me ? '#ffe14a' : a.color }; m.e = h('div', 'mark ' + kind, `${ICON[kind]}<b></b><span></span>`); m.e.style.setProperty('--m', m.col); this.box.append(m.e); this.by.set(a.id, m);
    audio.play(kind === 'foe' || kind === 'danger' ? 'mark_foe' : 'mark', { fixed: true, vol: me ? .55 : .8, gap: .05 }); if (!me) this.ui.toast(`${a.name}: ${kind === 'spot' ? 'marker' : name}`);
  }
  drop(id) { const m = this.by.get(id); if (!m) return; m.e.remove(); this.by.delete(id); }
  clear() { for (const id of [...this.by.keys()]) this.drop(id); }
  update(g, on) {
    const c = g.cam.position, p = g.player; for (const [id, m] of this.by) {
      const age = g.time - m.at, o = m.o, d = Math.hypot(m.x - p.x, m.z - p.z); if (age > STAY[m.kind] || m.a.gone || (o && (o.gone || o.opened)) || (m.kind === 'spot' && m.me && p.alive && p.mode === 'ground' && age > 3 && d < 4)) { this.drop(id); continue; } if (o?.it) { m.x = o.x; m.y = o.y; m.z = o.z; }
      const q = on ? this.ui.project(m.x, m.y + m.up, m.z, g.cam) : null; vis(m.e, q); if (!q) continue; put(m.e.children[1], m.name); put(m.e.lastChild, `${m.me ? '' : m.a.name + ' · '}${Math.round(Math.hypot(m.x - c.x, m.y - c.y, m.z - c.z))} m`); sty(m.e, 'opacity', age > STAY[m.kind] - 1 ? clamp(STAY[m.kind] - age).toFixed(2) : '1'); m.e.style.transform = `translate(-50%,-100%) translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) scale(${(age < .16 ? 1.6 - age * 3.75 : 1).toFixed(2)})`;
    }
  }
  /** for the compass: [degrees from north, colour] of everything that is marked */
  bearings(v) { return [...this.by.values()].map(m => [Math.round((Math.PI - Math.atan2(m.x - v.x, m.z - v.z)) * 180 / Math.PI * 2) / 2, m.col]); }
}
