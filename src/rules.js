// Games made by players: what makes a real match out of an island. Counts points, hands out the starting kit, holds the clock and the zones.
// The settings come from the island (islands.js), what stands on it is the work of studio.js. The same code runs offline and on the host of an online match;
// the screens of the other players only get the result (pack / open) and draw it.
import { AMMO, CONSUMABLES, SIDES, WEAPONS } from './config.js';
import { ladderOf } from './islands.js';
import { rarityOf, useItem, weaponItem } from './loot.js';

/** a zone: half its width, and how far above its ground somebody still counts */
export const ZONE = { r: 4, h: 3.4 };
const far = (x, z, L) => { let d = 60; for (const q of L) d = Math.min(d, Math.hypot(q.x - x, q.z - z)); return d; };

export class Made {
  constructor(g) { this.g = g; this.r = g.mode.made; this.left = this.r.time * 60; this.extra = false; this.ladder = this.r.win === 'ladder' ? ladderOf(this.r) : null; }
  /** everybody is known and the island stands */
  begin() {
    const g = this.g, S = g.studio; if (g.mode.ffa) g.score = Array(Math.max(...g.actors.map(a => a.team)) + 1).fill(0);
    if (this.r.win === 'zone' && !S.live.some(d => d.type === 'zone')) { const [x, y, z] = this.middle(); S.spawn(['zone', x, y, z, 0, 0]); } this.zones = this.r.win === 'zone' ? S.live.filter(d => d.type === 'zone') : []; for (const z of this.zones) z.who = -1;
  }

  // ---------------------------------------------------------------- where people start
  ground(x, z) { const w = this.g.world; return w.physics.ground(x, z, 90, .3, .1); }
  middle() { const [x, z] = this.g.world.room ? [0, 0] : this.g.world.home ? [this.g.world.home[0], this.g.world.home[2]] : [60, 118]; return [x, this.ground(x, z), z]; }
  /** the places of a side: its start pads. without any, the sides face each other, and whoever is alone stands in a circle */
  places(t) {
    const g = this.g, two = g.mode.versus, pads = g.studio.live.filter(d => d.type === 'start' && (!two || !d.o || d.o === t + 1)); if (pads.length) return pads.map(d => [d.x, d.y + .15, d.z, d.yaw]);
    const [cx, , cz] = this.middle(), out = []; for (const r of g.world.room ? [44, 36] : [34, 24, 14]) { for (let k = 0; k < 12; k++) { const a = two ? (t ? 0 : Math.PI) + (k - 5.5) * .11 : k / 12 * 2 * Math.PI, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r, y = this.ground(x, z); if (y > .4 || g.world.room) out.push([x, y + .1, z, Math.atan2(cx - x, cz - z)]); } if (out.length > 5) break; } return out.length ? out : [g.world.starts?.[0] || [cx, this.ground(cx, cz) + .1, cz, 0]];
  }
  /** the place that is furthest from every enemy. two on one pad stand side by side */
  pick(a, others) {
    const foes = others.filter(q => q.team !== a.team), all = this.places(a.team); let best = all[0], bd = -1e9; for (const s of all) { const near = others.filter(q => Math.hypot(q.x - s[0], q.z - s[2]) < 1.2).length, d = far(s[0], s[2], foes) - near * 30 + Math.random() * 4; if (d > bd) { bd = d; best = s; } }
    let [x, y, z, yaw] = best; for (let k = 1; k < 9 && others.some(q => Math.hypot(q.x - x, q.z - z) < 1); k++) { const t = best[3] + Math.PI / 2 * (k & 1 ? 1 : -1), r = Math.ceil(k / 2) * 1.4; x = best[0] + Math.sin(t) * r; z = best[2] + Math.cos(t) * r; } if (x !== best[0] || z !== best[2]) { const h = this.g.world.physics.ground(x, z, y + 1.5, .3, .1); if (Math.abs(h - y) < 2) y = h + .05; else [x, y, z] = best; } return [x, y, z, yaw];
  }
  /** the first places of a match or a round */
  seats() { const L = []; for (const a of this.g.actors) { a.home = this.pick(a, L); L.push({ x: a.home[0], z: a.home[2], team: a.team }); } }
  seat(a) { return this.pick(a, this.g.actors.filter(b => b !== a && b.alive)); }

  // ---------------------------------------------------------------- what everybody has
  kit(a) {
    const r = this.r, v = a.inv, ids = this.ladder ? [this.rung(a)] : r.kit, build = !this.g.mode.nobuild; v.clear(); ids.forEach((id, i) => { const w = WEAPONS[id]; v.slots[i] = w ? weaponItem(id, rarityOf(id, r.rare)) : useItem(id, CONSUMABLES[id].stack); if (w) v.ammo[w.ammo] = Math.min(AMMO[w.ammo].max, v.ammo[w.ammo] + w.mag * 6); });
    for (const k in v.mats) v.mats[k] = build ? 200 : 0; v.touch();
  }
  /** the weapon of somebody's step on the ladder */
  rung(a) { return this.ladder[Math.min(this.g.score[a.team] || 0, this.ladder.length - 1)]; }

  // ---------------------------------------------------------------- points
  /** somebody is out, and by is the reason. not called in rounds, there the last one standing counts */
  fell(v, by) {
    const g = this.g, foe = by && by.team !== v.team ? by : null; if (this.r.win === 'elims') { if (foe) g.point(foe.team); else if (g.mode.versus) g.point(1 - v.team); }
    else if (this.ladder && foe) { g.point(foe.team); if (g.phase !== 'over' && foe.alive) { this.kit(foe); foe.switched(); foe.select(0); g.to(foe).banner(WEAPONS[this.rung(foe)].name, `Weapon ${g.score[foe.team] + 1} of ${this.ladder.length}`, 'good'); } }
  }
  /** the teams with the most points */
  best() { const g = this.g, top = Math.max(...g.score); return g.score.flatMap((n, t) => n === top && g.actors.some(a => a.team === t && !a.gone) ? [t] : []); }
  /** everybody in the order of their points: [name, points, team] */
  table() { const g = this.g, T = g.mode.versus ? [0, 1] : [...new Set(g.actors.map(a => a.team))]; return T.map(t => [g.sideName(t), g.score[t] || 0, t]).sort((a, b) => b[1] - a[1]); }
  /** whoever is in front of somebody, or right behind them: [name, points, team] */
  rival(t) { return this.table().find(q => q[2] !== t) || ['', 0, -1]; }
  /** the place of a team. the same points, the same place */
  place(t) { return 1 + this.table().filter(q => q[1] > (this.g.score[t] || 0)).length; }

  // ---------------------------------------------------------------- the clock and the zones
  update(dt) {
    const g = this.g; if (g.phase !== 'play') return; if (this.r.time && this.left > 0) { const was = this.left; this.left = Math.max(0, was - dt); if (g.auth) { for (const s of [60, 30, 10]) if (was > s && this.left <= s) g.all.toast(`${s} seconds left`); if (!this.left) this.timeUp(); } }
    for (const z of this.zones) this.hold(z, dt);
  }
  timeUp() {
    const g = this.g; if (this.r.win === 'rounds') { g.phase = 'point'; g.count = 1.9; g.all.banner('Time is up', 'Nobody gets this point', 'info'); return; }
    const L = this.best(); if (L.length === 1) g.finish(L[0]); else { this.extra = true; g.all.banner('Extra time', 'The next point wins', 'info'); }
  }
  /** who is in the zone. alone in it, a side gets a point every second */
  hold(z, dt) {
    const g = this.g; if (g.auth) {
      const T = new Set(); for (const a of g.actors) if (a.alive && !a.gone && a.mode === 'ground' && Math.hypot(a.x - z.x, a.z - z.z) < ZONE.r && a.y - z.y > -1 && a.y - z.y < ZONE.h) T.add(a.team); const who = T.size > 1 ? -2 : T.size ? [...T][0] : -1;
      if (who !== z.who) { z.who = who; z.t = 0; if (who >= 0) for (const a of g.actors) if (a.human && !a.gone) g.to(a).toast(a.team === who ? 'You hold the zone' : `${g.sideName(who)} holds the zone`); } if (who >= 0 && (z.t += dt) >= 1) { z.t -= 1; g.point(who); }
    }
    if (z.seen !== z.who) { z.seen = z.who; const c = z.who === -2 ? '#ffffff' : z.who < 0 ? '#ffd23f' : g.mode.versus ? SIDES[z.who].color : g.player?.team === z.who ? '#3fe08a' : '#ff3d47'; z.mesh?.traverse(o => { o.material?.color.set(c); o.material?.emissive?.set(c); }); }
  }
  /** where an AI player should go: the nearest zone that its side does not hold alone, otherwise the nearest one */
  post(a) { let best = null, bd = 1e9; for (const z of this.zones) { const d = Math.hypot(z.x - a.x, z.z - a.z) + (z.who === a.team && this.zones.length > 1 ? 40 : 0); if (d < bd) { bd = d; best = z; } } return best; }

  // ---------------------------------------------------------------- over the network
  pack() { return [Math.round(this.left * 10) / 10, this.extra ? 1 : 0, ...this.zones.map(z => z.who)]; }
  open(m) { if (!Array.isArray(m)) return; this.left = Math.max(0, +m[0] || 0); this.extra = !!m[1]; this.zones.forEach((z, i) => { z.who = Number.isInteger(m[i + 2]) ? m[i + 2] : -1; }); }
  /** a new round */
  again() { this.left = this.r.time * 60; for (const z of this.zones) { z.who = -1; z.t = 0; } }
}
