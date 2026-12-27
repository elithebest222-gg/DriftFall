// A film crew inside the game: real matches in which every player follows a script and the camera goes where it likes. Used by trailer.cjs.
import * as THREE from '../vendor/three/three.module.js';
import { audio } from '../src/audio.js';
import { weaponItem, useItem } from '../src/loot.js';
import { FULL } from '../src/shapes.js';
import { clamp, lerp } from '../src/util.js';
import { Studio } from './studio.js';

export const ease = u => { u = clamp(u); return u * u * (3 - 2 * u); }, out = u => 1 - (1 - clamp(u)) ** 3, V = (x, y, z) => new THREE.Vector3(x, y, z);
const mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
export { THREE, FULL, lerp, clamp, weaponItem, useItem, mix };

export class Film {
  constructor(G) { this.G = G; document.head.insertAdjacentHTML('beforeend', '<style>.hint{display:none!important}</style>'); this.t = 0; this.sounds = []; this.shake = 0; this.who = []; G.manual = true; document.querySelector('#boot')?.remove(); this.listen(); }
  /** nothing is heard while filming: every sound is written down with its time, loudness and side, and mixed later */
  listen() {
    audio.unlock = () => {}; audio.loop = audio.sources = () => {}; audio.playMusic = async () => {}; audio.play = (n, o = {}) => { if (this.deaf) return; if (o.gap && this.t - (audio.last[n] ?? -9) < o.gap) return; let g = (o.vol ?? 1) * audio.vol(n), pan = 0; if (o.at) { const c = this.G.cam.position, dx = o.at.x - c.x, dy = (o.at.y || 0) - c.y, dz = o.at.z - c.z, d = Math.hypot(dx, dy, dz), R = o.range ?? 60; if (d > R) return; const k = 1 - d / R; g *= k * k * (3 / (3 + d * .12)); const e = this.G.cam.matrixWorld.elements; pan = clamp((dx * e[0] + dy * e[1] + dz * e[2]) / Math.max(2, d), -.85, .85); } if (g < .01) return; audio.last[n] = this.t; this.sounds.push([+(this.film ?? this.t).toFixed(3), n, +g.toFixed(3), +pan.toFixed(2), +(o.rate ?? 1).toFixed(3)]); };
  }
  /** a real match. cast: the outfits of the players that are needed, everybody else is sent away */
  async match(mode, cast, { hud = false } = {}) {
    const G = this.G, real = G.makeChar.bind(G); let n = hud ? 0 : -1; let first = null; const mate = a => hud && a !== first && a?.team === first?.team; G.makeChar = (look, a) => { first ??= a; const w = mate(a) ? null : cast[n++]; if (w) Object.assign(look, { back: 'none', pickaxe: 'default', glider: 'canopy' }, typeof w === 'string' ? { outfit: w } : w); return real(look, a); }; this.deaf = true; this.hud = hud; await G.play(mode); G.makeChar = real;
    const g = this.g = G.game; this.world = g.world; this.fx = g.fx; g.phase = 'play'; g.count = 0; if (g.bus) { g.bus.dispose(); g.bus = null; } if (g.storm) { this.storm = g.storm.update.bind(g.storm); g.storm.update = () => {}; } for (const b of g.bots) b.update = () => {}; const A = hud ? g.actors.filter(a => !mate(a)) : g.actors.slice(1); this.away = g.actors.filter(a => !A.slice(0, cast.length).includes(a)); this.who = A.slice(0, cast.length); g.eliminate = (orig => (v, ...r) => { if (this.away.includes(v)) return; orig(v, ...r); })(g.eliminate.bind(g)); g.checkEnd = g.finish = () => {};
    for (const a of this.away) { a.spawn(900 + a.id * 3, 300, 900, 0, 'ground'); a.update = () => {}; a.char.group.visible = false; a.char.update = () => {}; } this.who.forEach((a, i) => { a.team = i ? this.who[0].team + 1 : this.who[0].team; }); if (hud) { this.away.filter(mate).forEach((a, i) => { a.x = i * 9 - 8; a.z = -48; a.y = g.world.heightAt(a.x, a.z); }); const I = this.who[0].inv; I.clear(); for (const k in I.ammo) I.ammo[k] = 120; for (const k in I.mats) I.mats[k] = 300; } if (g.storm) { g.storm.x = g.storm.z = 0; g.storm.r = 900; g.storm.next = { x: 0, z: 0, r: 900 }; g.storm.draw(); } for (const a of this.who) { if (!hud || a !== this.who[0]) a.inv.clear?.(); a.inv.infinite = true; a.plan = null; if (a.bot) a.bot.update = dt => { const c = a.ctl; c.mx = c.mz = 0; c.fire = c.aim = c.sprint = c.crouch = c.use = false; a.plan?.(a, c, this.t, dt); }; } if (!hud) { document.querySelector('#ui').style.display = 'none'; const r = g.rig; r.follow = r.orbit = r.shot = r.apply = () => {}; } this.deaf = false; this.sounds.length = 0; return this;
  }
  /** a match as it is, with its own beginning, bots that think and nothing on the screen but the world */
  async real(mode, { hud = false, seed } = {}) { this.deaf = true; this.hud = hud; const { Game } = await import('../src/game.js'); await this.G.play(mode, seed ? () => new Game(this.G, mode, { seed }) : undefined); const g = this.g = this.G.game; this.world = g.world; this.fx = g.fx; this.who = g.actors; if (!hud) { document.querySelector('#ui').style.display = 'none'; const r = g.rig; r.follow = r.orbit = r.shot = r.apply = () => {}; } this.deaf = false; this.sounds.length = 0; return this; }
  /** how far a camera can go from somebody before a wall is in the way */
  room(a, ang, dist, up = .35) { const l = Math.hypot(1, up), r = this.g.world.physics.ray(a.x, a.y + 1.5, a.z, Math.sin(ang) / l, up / l, Math.cos(ang) / l, dist * l); return r ? Math.max(.8, r.t / l - .35) : dist; }
  /** the best place to watch a fight from: over the shoulder of somebody who has an enemy in front and room behind */
  hot(last) { const L = this.g.actors.filter(a => a.alive && !a.downed && a.mode === 'ground'), ph = this.g.world.physics; let b = null, bs = -1e9; for (const a of L) for (const q of L) { if (q.team === a.team) continue; const d = Math.hypot(q.x - a.x, q.z - a.z); if (d < 3 || d > 32 || !ph.clear(a.x, a.y + 1.4, a.z, q.x, q.y + 1.2, q.z)) continue; const yaw = Math.atan2(q.x - a.x, q.z - a.z), w = this.room(a, yaw + 2.1, 3) < this.room(a, yaw - 2.1, 3) ? -.45 : .45, room = Math.min(this.room(a, yaw + Math.PI - w, 4.6), this.room(a, yaw + Math.PI - w * 2.6, 3) + 1.6), v = (a.clock - a.shotAt < .8 ? 8 : 0) + (q.clock - q.shotAt < .8 ? 5 : 0) - d * .35 + room * 4 - (a === last ? 9 : 0); if (v > bs) { bs = v; b = { a, q, yaw, w }; } } return b; }
  /** waits until the messages on the screen are gone */
  rest(ms = 3700) { return new Promise(r => setTimeout(r, ms)); }
  /** goes ahead without filming */
  skip(sec, dt = 1 / 60) { this.deaf = true; for (let i = Math.round(sec / dt); i-- > 0;) { this.g.update(dt); this.G.input.end(); } this.deaf = false; }
  h(x, z) { return this.world.heightAt(x, z); }
  /** o: y, gun: [id, rarity] or a list of them, sel, mode, plan(a, ctl, t, dt) */
  put(k, x, z, yaw = 0, o = {}) { const a = this.who[k]; a.spawn(x, o.y ?? this.g.world.physics.ground(x, z, 200, 0, .1) + .03, z, yaw, o.mode || 'ground'); a.safeT = -1; if (o.mode === 'glide') a.char.setGlider(a.look.glider || 'canopy'); const L = o.gun ? Array.isArray(o.gun[0]) ? o.gun : [o.gun] : []; L.forEach(([id, r], i) => { a.inv.slots[i] = r === 'use' ? useItem(id, 6) : weaponItem(id, r ?? 4); }); a.inv.sel = L.length ? o.sel ?? 0 : -1; a.inv.touch(); a.refit(); a.sh = o.sh ?? 100; a.plan = o.plan || null; return a; }
  /** turns an actor's aim to a point */
  aim(a, x, y, z, k = 1) { const dx = x - a.x, dz = z - a.z, yaw = Math.atan2(dx, dz), p = Math.atan2(y - a.eye(), Math.hypot(dx, dz)), d = Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)); a.yaw += d * k; a.pitch += (p - a.pitch) * k; }
  go(a, c, yaw, sprint = true) { c.mx = Math.sin(yaw); c.mz = Math.cos(yaw); c.sprint = sprint; }
  /** builds the way a player does: where the view points to */
  raise(a, kind, yaw, pitch = 0, run = false) { const S = this.g.world.structures, p = a.floor.ref?.ref, s = S.aim(kind, { x: a.x, y: a.y, z: a.z, onTerrain: !a.floor.ref, on: p?.isPiece ? p : null, by: a, run }, yaw, pitch, 0); return s?.ok ? this.g.act(a, 'build', s.kind, s.i, s.L, s.j, s.ax ?? 0, s.dir ?? 0, 'wood') : null; }
  piece(a, kind, i, L, j, o = {}) { return this.g.world.structures.pieces && this.g.act(a, 'build', kind, i, L, j, o.ax ?? 0, o.dir ?? 0, o.mat || 'wood'); }
  /** a build that stands there from the beginning */
  stand(kind, i, L, j, o = {}) { return this.g.world.structures.insert({ kind, i, L, j, ax: o.ax ?? 0, dir: o.dir ?? 0, mask: o.mask ?? FULL[kind], max: 200, hp: 200, mat: o.mat || 'wood', owner: o.owner || null, anchor: true }); }
  look(from, to, fov = 50, roll = 0) { const C = this.G.cam, s = this.shake, q = this.t * 40; C.position.set(...from); C.up.set(Math.sin(roll), Math.cos(roll), 0); C.lookAt(...to); if (s > .001) { const k = s * s * .03; C.rotateX(Math.sin(q) * k); C.rotateY(Math.sin(q * 1.31 + 1) * k); C.rotateZ(Math.sin(q * .83 + 2) * k); } C.fov = fov; C.updateProjectionMatrix(); C.yaw = Math.atan2(from[0] - to[0], from[2] - to[2]); C.updateMatrixWorld(); this.focus = V(...to); if (this.S) { this.S.focus = this.focus; this.S.lv.x = from[0]; this.S.lv.z = from[2]; } }
  /** dt seconds later. sub: steps of the simulation in one picture */
  step(dt, sub = 2) { this.shake = Math.max(0, this.shake - dt * (1.6 + this.shake * 2.2)); for (let i = 0; i < sub; i++) { this.t += dt / sub; const g = this.g; if (g) { g.time > 1e6 || 0; g.update(dt / sub); g.app.input.end(); } else this.S.run(dt / sub, dt / sub); } }
  boom(x, y, z, k = 1) { this.fx.explosion(V(x, y, z), k); audio.play('explode' + (1 + Math.round(this.t * 7) % 2), { at: { x, y, z }, vol: 1.4, range: 260 }); this.shake = 1.2; }
  draw() { const G = this.G; if (this.S) { this.S.cam.updateMatrixWorld(); this.S.draw(); return; } if (!this.hud) this.world.update(1e-4, G.cam, this.focus); G.draw(); }
  /** the studio: dolls instead of players, for skies and stages */
  studio(map = 'island') { this.S = new Studio(this.G, map); this.world = this.S.world; this.fx = this.S.fx; this.sounds.length = 0; return this.S; }
}
