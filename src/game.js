// The rules of one match. The same class runs in three roles:
//   local   offline play: rules, bots and picture in the browser
//   server  online play: rules and bots without a picture, in Node or in the worker of a hosting browser (see src/net/match.js)
//   client  online play: picture and prediction only, the server decides (see net/client.js)
// Anything that changes health, items, builds, experience or coins checks `this.auth`.
import * as THREE from '../vendor/three/three.module.js';
import { MODES, WEAPONS, BOT_LEVEL, BOT_NAMES, FRIENDS, OUTFITS, BACKBLING, PICKAXES, GLIDERS, AMMO, XP, START, TEAM_COLORS, SIDES, skinNo, wardrobe } from './config.js';
import { World } from './world.js';
import { Actor } from './player.js';
import { Combat } from './weapons.js';
import { Loot, weaponItem, useItem, rarityOf } from './loot.js';
import { Storm } from './storm.js';
import { Bus } from './bus.js';
import { Bot } from './ai.js';
import { Nav } from './nav.js';
import { Teamplay } from './teamplay.js';
import { Traps } from './traps.js';
import { Studio } from './studio.js';
import { blank, clean, modeOf } from './islands.js';
import { Made } from './rules.js';
import { ACTS } from './acts.js';
import { audio } from './audio.js';
import { bookCup, bookMatch, carried, matchCoins } from './progress.js';
import { rankSkill } from './ranks.js';
import { CUP_LEVEL, Cup } from './cups.js';
import { save, bump, persist, foundThing, foundToken } from './save.js';
import { luck, tokenRules } from './token.js';
import { season, seasonStat } from './seasons.js';
import { LOOKS } from './models/people.js';
import { GEAR as MODELS } from './gear.js';
import { PARK, onIsle } from './startisle.js';
import { makeItem } from './animation.js';
import { rng } from './util.js';

const keys = o => Object.keys(o), pick = a => a[Math.floor(Math.random() * a.length)];
/** what the AI players of one match wear. a skin from a 3D file has to be loaded and needs memory, so there are never more than five different ones of those, three on a small computer. one whose file turned out to be broken stays out */
export const crowd = (most = 5) => { const L = wardrobe(), good = L.filter(k => LOOKS[k]?.state !== 'broken'), F = good.filter(k => OUTFITS[k].file).sort(() => Math.random() - .5).slice(most), W = good.filter(k => !F.includes(k)); return W.length ? W : L; };
/** the same for pickaxes and gliders */
export const tools = (D, most = 4) => { const K = keys(D), F = K.filter(k => D[k].custom && MODELS[D[k].model]?.state !== 'broken').sort(() => Math.random() - .5).slice(0, most); return [...K.filter(k => !D[k].custom), ...F]; };
export const randomLook = (W = wardrobe(), P = tools(PICKAXES), G = tools(GLIDERS)) => ({ outfit: pick(W), back: Math.random() < .35 ? 'none' : pick(keys(BACKBLING)), pickaxe: pick(P), glider: pick(G) });
/** stands in for the screen of an actor that has none (bots) */
export const NOBODY = new Proxy({}, { get: () => () => {} });

export class Game {
  constructor(app, modeId, o = {}) {
    this.app = app; this.role = o.role || 'local'; this.auth = this.role !== 'client'; this.server = this.role === 'server'; this.headless = !!app.headless; this.id = o.id || `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`; Object.assign(this, { renderer: app.renderer, scene: app.scene, cam: app.cam, input: app.input, ui: app.ui, quality: app.quality });
    this.mode = { id: modeId, ...MODES[modeId] }; const isle = this.mode.studio ? clean(o.island) || blank() : null; if (isle) this.mode = modeOf(isle, !!o.edit); if (this.mode.made) this.boosted = true; /* games made by players count for nothing: no XP, no coins, no challenges */ this.isleT = Math.min(120, Math.max(0, +(o.isle ?? START.isle) || 0)); this.time = 0; this.frame = 0; this.over = null; this.paused = false; this.actors = []; this.bots = []; this.byId = new Map(); this.score = [0, 0]; this.player = null; this.view = null; this.difficulty = this.mode.made?.level || (o.difficulty ?? (this.mode.ranked ? rankSkill(save.rank.p) : this.mode.cup ? CUP_LEVEL : BOT_LEVEL)); this.season = o.season !== undefined ? o.season : season(); this.seed = o.seed ?? (Math.random() * 1e9 | 0); const R = this.R = rng(this.seed); this.lv = new THREE.Vector3(1e6, 0, 1e6);
    const w = this.world = o.world || new World(this.renderer, this.scene, this.mode.map, this.quality, { season: this.season, headless: this.headless }); w.actors = this.actors; w.navDirty = () => { this.navV = (this.navV || 0) + 1; }; if (this.server) w.onGate = p => this.app.pieceGate(p); else w.onDoor = (p, open) => audio.play(open ? 'door_open' : 'door_shut', { at: { x: p.gate.cx, y: p.o.y + 1.2, z: p.gate.cz }, vol: .8, range: 38 }); w.onPieceHit = (p, n, by, at) => this.pieceHit(p, n, by, at); w.onPieceBreak = (p, by, c) => this.pieceBroke(p, by, c); w.onPieceEdit = p => { if (!this.auth || !this.traps.list.has(p)) return; if (this.server) this.app.trapGone(this.traps.list.get(p)); this.traps.drop(p); };
    this.fx = app.makeFx(this); this.combat = new Combat(this); this.nav = new Nav(w); this.navBudget = 0; this.shots = 0; this.loot = new Loot(this, R); this.team = new Teamplay(this); this.traps = new Traps(this); if (isle) this.studio = new Studio(this, isle, o.edit); if (this.mode.cup && this.auth) this.cup = new Cup(this, o.cup); if (this.mode.made) this.made = new Made(this); this.populate(o); this.made?.begin(); if (this.auth) this.cup?.begin(); if (this.player) app.attach?.(this); this.start();
  }
  /** which screen shows something to this actor: the local interface, a remote player, or nobody */
  to(a) { return a?.local ? this.ui : a?.human && this.server ? this.app.screen(a) : NOBODY; }
  get all() { return this.ui; }
  get stats() { return this.player.tally; }
  near(x, z) { return Math.hypot(x - this.lv.x, z - this.lv.z); }
  act(a, name, ...args) { return ACTS[name](this, a, ...args); }

  // ================================================================ who plays
  join(o) { const a = new Actor(this, o); this.actors.push(a); this.byId.set(a.id, a); a.slot = this.actors.filter(b => b.team === a.team).length - 1; a.color = this.mode.versus ? SIDES[a.team === 1 ? 1 : 0].soft : TEAM_COLORS[a.slot % 4]; return a; }
  bot(o, b = {}) { const a = this.join(o); a.bot = new Bot(this, a, { difficulty: this.difficulty, ...b }); this.bots.push(a.bot); return a; }
  populate(o) {
    const m = this.mode, W = crowd(this.quality?.lite ? 3 : 5), OWN = [PICKAXES, GLIDERS].map(D => tools(D, this.quality?.lite ? 2 : 4)), names = [...BOT_NAMES].sort(() => Math.random() - .5), T = m.team; let n = 0; const people = o.people || [{ name: save.name, team: 0, look: { ...(this.app.worn?.(save.look) || save.look) }, emotes: carried(save), local: true, uid: 'me', lone: !save.settings.fill }]; for (const p of people) { const a = this.join({ ...p, human: true }); if (a.local) this.player = this.view = a; }
    if (m.br) {
      const teams = Math.ceil(m.players / T), mates = this.server ? [] : save.party.map(id => FRIENDS.find(f => f.id === id)).filter(Boolean).slice(0, T - 1);
      const cast = o.cup?.cast || [], used = new Set(cast.map(c => c[0])); if (used.size) names.splice(0, 999, ...names.filter(q => !used.has(q)));   // later matches of a tournament: the same AI players in the same teams
      for (let t = 0; t < teams; t++) { const size = T > 1 && !m.ranked && !m.cup && people.some(p => p.team === t && p.lone) ? t ? 1 : 1 + mates.length : T; /* a party that wants nobody else in its team */ let lead = this.actors.find(a => a.team === t && a.human) || null; const old = cast.filter(c => c[1] === t); for (let k = this.actors.filter(a => a.team === t).length; k < size && this.actors.length < m.players; k++) { const f = t === 0 && !cast.length ? mates[k - 1] : null, was = old.shift(), a = this.bot({ name: was?.[0] || f?.name || names[n++ % names.length], team: t, look: { ...randomLook(W, ...OWN), ...(was ? was[2] : f ? { outfit: skinNo(FRIENDS.indexOf(f)) } : {}) } }, { leader: lead, mate: !!lead?.human }); lead ??= a; } }
      const P = this.world.places.filter(p => !p.sea), sea = this.world.places.filter(p => p.sea), spots = this.world.spots.filter(s => s.kind === 'chest' && !sea.some(p => Math.hypot(p.x - s.x, p.z - s.z) < p.r + 24)); /* AI players leave the places in the sea to people */ for (const b of this.bots) if (!b.leader) { let best = null, room = -1; for (let k = 0; k < 3; k++) { const s = Math.random() < .6 ? pick(spots) : null, q = pick(P), x = s ? s.x + (Math.random() - .5) * 8 : q.x + (Math.random() - .5) * q.r, z = s ? s.z + (Math.random() - .5) * 8 : q.z + (Math.random() - .5) * q.r; let d = 1e9; for (const o of this.bots) if (o.drop) d = Math.min(d, Math.hypot(o.drop.x - x, o.drop.z - z)); if (d > room) { room = d; best = [x, z]; } } b.dropAt(...best); }   // of three places the one with the most room
    } else if (m.versus) {
      const size = m.made && !m.made.bots ? 0 : Math.max(T, this.side(0).length, this.side(1).length), mates = this.server ? [] : save.party.map(id => FRIENDS.find(f => f.id === id)).filter(Boolean);   // bots make both sides equal
      for (const t of [0, 1]) for (let k = this.side(t).length; k < size; k++) { const f = t === 0 ? mates[k - 1] : null; this.bot({ name: f?.name || names[n++ % names.length], team: t, look: { ...randomLook(W, ...OWN), ...(f ? { outfit: skinNo(FRIENDS.indexOf(f)) } : {}) } }, { duel: true }); }
    } else if (m.ffa) { if (m.made.bots) for (let t = 0, k = this.actors.length; k < m.players; t++) if (!this.side(t).length) { this.bot({ name: names[n++ % names.length], team: t, look: randomLook(W, ...OWN) }, { duel: true }); k++; }   // everybody alone
    } else if (m.practice) this.world.dummies.forEach((d, i) => { this.join({ name: 'Dummy ' + (i + 1), team: 9, dummy: true, look: { outfit: W[i % W.length], back: 'none' } }); });
  }
  /** everybody on one side */
  side(t) { return this.actors.filter(a => a.team === t); }
  /** a side goes by its colour, in a duel by the name of its only player */
  sideName(t) { const L = this.side(t); return this.mode.ffa ? L[0]?.name || '' : L.length === 1 && this.mode.rounds ? L[0].name : SIDES[t].name; }
  kit(a) { if (this.made) { this.made.kit(a); return; } const v = a.inv; v.clear(); [weaponItem('pump', 3), weaponItem('ar', 4), weaponItem('smg', 2), weaponItem('sniper', 3), useItem('mini', 6)].forEach((it, i) => { v.slots[i] = it; }); v.mats = { wood: 500, stone: 500, metal: 500 }; for (const k in AMMO) v.ammo[k] = AMMO[k].max; }
  start() {
    const m = this.mode, w = this.world, ui = this.ui; ui.begin?.(this);
    if (m.drop) this.dropIn(); else if (m.br) { this.loot.stock(w.spots, m.lives ? 1.25 : 1); this.storm = new Storm(this, this.R); this.bus = new Bus(this, this.R); for (const a of this.actors) a.spawn(this.bus.x, this.bus.y, this.bus.z, this.bus.yaw, 'bus'); if (m.lives) for (const a of this.actors) { a.inv.mats.wood = 100; a.inv.touch(); } if (m.shield && this.auth) for (const a of this.actors) a.sh = m.shield; this.phase = 'count'; this.count = m.wait || 6.5; if (this.isleT && w.isle) this.warmUp(); audio.playMusic(null); }
    else if (m.goal) { this.phase = 'round'; this.board(); this.round(true); ui.intro(m); audio.playMusic('music_battle', { vol: .55 }); }
    else { this.phase = 'play'; this.seats(); for (const a of this.actors) this.enter(a); this.loot.stock(w.spots); if (m.practice) this.rack(); audio.playMusic(null); ui.intro(m); }
  }
  // ---------------------------------------------------------------- the start island
  /** everybody is on the start island, and nothing counts yet */
  get warm() { return this.phase === 'isle'; }
  /** before the bus: people, their teammates and some AI players run around on the start island, with guns on the ground and wood in the bag. the rest waits out of sight */
  warmUp() {
    const w = this.world, I = w.isle, P = this.actors.filter(a => a.human), side = new Set(P.map(a => a.team)), B = this.bots.map(b => b.a), L = [...P, ...B.filter(a => side.has(a.team)), ...B.filter(a => !side.has(a.team))].slice(0, Math.max(P.length, this.quality?.lite ? START.lite : START.crowd)), from = Math.random() * I.seats.length | 0;
    this.phase = 'isle'; this.count = this.isleT; this.park(); L.forEach((a, k) => { const [x, y, z, yaw] = I.seats[(from + k) % I.seats.length]; a.spawn(x, y, z, yaw); const v = a.inv; v.mats.wood = v.mats.stone = this.mode.nobuild ? 0 : 200; for (const t in v.ammo) if (t !== 'rockets') v.ammo[t] = 60; v.touch(); if (a.bot) a.bot.ay = yaw; if (a.local && this.rig) { this.rig.yaw = yaw; this.rig.pitch = 0; this.rig.snap = true; } });
    ['ar', 'pump', 'smg', 'sniper', 'auto', 'burst', 'pistol', 'dmr', 'ar', 'smg', 'pump', 'revolver'].forEach((id, k) => { const [x, y, z] = I.seats[(from + 24 + k * 2 + L.length) % I.seats.length]; this.loot.drop(weaponItem(id, rarityOf(id, k % 4)), x + .9, y + .2, z + .6); });
  }
  /** the bus on the start island. the real one is not to be seen until it takes off */
  park() { const I = this.world.isle; if (!I || this.parked) return; const x = I.x + PARK.x, z = I.z + PARK.z, y = this.world.heightAt(x, z), c = Math.cos(PARK.yaw), s = Math.sin(PARK.yaw), cols = PARK.sides.map(([u, v, t, a, b, e]) => this.world.physics.box(x + u * c + t * s, y + v, z - u * s + t * c, a, b, e, PARK.yaw, null, 'metal')); this.parked = { cols, m: null }; if (this.bus) this.bus.m.visible = false; if (this.server) return; const m = this.parked.m = makeItem('v_bus').root; m.position.set(x, y + PARK.up, z); m.rotation.y = PARK.yaw; this.scene.add(m); }
  unpark() { const p = this.parked; if (!p) return; this.parked = null; for (const c of p.cols) this.world.physics.remove(c); p.m?.removeFromParent(); if (this.bus) this.bus.m.visible = true; }
  /** the bus takes off: everybody is in it, with empty pockets, and the start island is tidied up */
  takeOff() {
    const w = this.world, m = this.mode, B = this.bus; this.unpark(); this.combat.clear(); for (const p of [...w.structures.pieces.values()]) if (!p.world) w.structures.destroy(p, null, true); w.structures.falling.length = 0; for (const e of [...this.loot.items]) if (onIsle(w, e.x, e.z)) this.loot.remove(e); this.builder?.stop();
    for (const a of this.actors) { if (!a.alive || a.gone) continue; if (a.emote) a.stopEmote(); a.cancel(); a.inv.clear(); for (const k in a.tally) a.tally[k] = 0; a.stats = { shots: 0, hits: 0 }; a.dmgDone = 0; a.spawn(B.x, B.y, B.z, B.yaw, 'bus'); if (m.lives) { a.inv.mats.wood = 100; a.inv.touch(); } if (m.shield) a.sh = m.shield; if (a.bot) a.bot.calm?.(); }
    this.phase = 'play'; this.all.depart();
  }
  /** Blitz: no bus. every team hangs on its parachutes in a ring around one place, with weapons in the bag, and the storm is on its way from the first second */
  dropIn() {
    const m = this.mode, w = this.world, R = this.R, p = R.pick(w.places), at = this.zone = { x: p.x * .8, z: p.z * .8, name: p.name }, teams = [...new Set(this.actors.map(a => a.team))], turn = R() * 6.28; this.loot.stock(w.spots, 1.5); this.storm = new Storm(this, R); this.phase = 'ready'; this.count = 3.4; this.ten = true;
    // every squad has its own side of the ring and every player an own place on it. alone against nineteen: every other one starts further in, so that nobody has a neighbour close by
    const alone = m.team === 1, spot = (q, far) => { let r = far, x, z; do { x = at.x + Math.sin(q) * r; z = at.z + Math.cos(q) * r; r -= 5; } while (r > 20 && w.heightAt(x, z) < 1); return { x, z }; };
    teams.forEach((t, i) => { const L = this.side(t), far = alone && i & 1 ? 46 : 82, q0 = turn + i / teams.length * 6.283; L.forEach((a, k) => { const q = q0 + (k - (L.length - 1) / 2) * 15 / far, { x, z } = spot(q, far); a.spawn(x, Math.max(0, w.heightAt(x, z)) + m.drop, z, q + Math.PI, 'glide'); a.char.setGlider(a.look.glider || 'canopy'); if (this.auth) this.arm(a, R); if (a.bot) { const d = spot(q, far * .78); a.bot.ay = a.yaw; a.bot.dropAt(d.x, d.z); } if (a.local && this.rig) { this.rig.yaw = a.yaw; this.rig.pitch = -.3; this.rig.snap = true; } }); });
    audio.playMusic('music_battle', { vol: .5 });
  }
  /** what everybody has in Blitz from the start: a good gun, a shotgun, shield, a shockwave and wood */
  arm(a, R) { const v = a.inv, g = R.pick(['ar', 'smg', 'burst']), s = R.pick(['pump', 'auto']); v.clear(); v.slots[0] = weaponItem(g, rarityOf(g, 2)); v.slots[1] = weaponItem(s, rarityOf(s, 2)); v.slots[2] = useItem('mini', 3); v.slots[3] = useItem('shock', 1); for (const k of [g, s]) v.ammo[WEAPONS[k].ammo] = Math.max(v.ammo[WEAPONS[k].ammo], WEAPONS[k].mag * 5); v.mats.wood = this.mode.nobuild ? 0 : 150; v.sel = 0; v.touch(); a.sh = 50; }
  /** decides where everybody starts. the sides of a duel swap ends after every point */
  seats() {
    const w = this.world, m = this.mode; if (this.made) { this.made.seats(); return; } if (m.versus) { const flip = m.rounds ? this.score[0] + this.score[1] & 1 : 0; for (const t of [0, 1]) this.side(t).forEach((a, k, L) => { const s = w.starts[(t + flip) % 2]; a.home = w.homes ? w.homes[t][k % w.homes[t].length] : [s[0] + (k - (L.length - 1) / 2) * 2.4, s[1], s[2], s[3]]; }); return; }
    let k = 0, d = 0; for (const a of this.actors) if (a.dummy) a.home = w.dummies[d++]; else { const own = w.homeSeats, pads = this.studio?.starts, s = own ? own[k % own.length] : pads?.length ? pads[k % pads.length] : this.studio ? w.starts[0] : m.creative ? [60, 0, 118, Math.PI] : w.starts[0]; if (own) { a.home = [s[0], s[1], s[2], w.home[3]]; k++; continue; } if (this.studio) { const x = s[0] + (pads.length > 1 ? 0 : k * 1.2); a.home = [x, Math.max(s[1], w.physics.ground(x, s[2], s[1] + 2, 0)) + .05, s[2], s[3]]; k++; continue; } const x = s[0] + Math.ceil(k / 2) * (k & 1 ? 1.7 : -1.7); a.home = [x, m.creative ? w.physics.ground(x, s[2], 40, 0) + .05 : s[1], s[2], s[3]]; k++; }
  }
  /** back into the fight: at the own starting place, with a full kit */
  enter(a) { a.spawn(...a.home); if (a.dummy) return; this.kit(a); a.sh = this.made ? this.made.r.shield : 100; a.select(this.made ? 0 : 1); if (a.local) { this.view = a; const r = this.rig; if (r) { r.yaw = a.home[3]; r.pitch = 0; r.snap = true; } } else if (a.bot) { a.bot.ay = a.home[3]; a.bot.foe = null; a.bot.goal = null; } }
  // ---------------------------------------------------------------- Reload: whoever is out comes back while the squad stands
  /** are there still respawns? they end when the storm marks circle number `lives` */
  get respawning() { return !!this.mode.lives && !!this.storm && this.storm.phase < this.mode.lives - 1; }
  /** seconds until somebody is back, 0 for everybody who is not on the way */
  backIn(a) { return !a.alive && a.backAt ? Math.max(0, a.backAt - this.time) : 0; }
  /** back into the match: on a parachute close to a squad mate who is not in a fight, inside the circle, with something to fight with */
  comeback(a) {
    const S = this.storm, mates = this.actors.filter(b => b.team === a.team && b !== a && b.alive && b.mode !== 'bus'); if (!mates.length) return false; const score = b => (this.time - b.lastHurt < 6 ? 60 : 0) + (b.mode === 'swim' ? 80 : 0) + Math.max(0, S.outside(b.x, b.z) + 12) - (b.human ? 25 : 0) - (this.time - b.lastShot < 5 ? 0 : 10), m = mates.sort((p, q) => score(p) - score(q))[0], q = Math.random() * 6.28, r = 9 + Math.random() * 7; let x = m.x + Math.sin(q) * r, z = m.z + Math.cos(q) * r;
    { const d = Math.hypot(x - S.x, z - S.z), most = Math.max(0, S.r - 14); if (d > most) { x = S.x + (x - S.x) / d * most; z = S.z + (z - S.z) / d * most; } } for (let k = 0; k < 40 && this.world.heightAt(x, z) < 1; k++) { const d = Math.hypot(x - S.next.x, z - S.next.z) || 1; x -= (x - S.next.x) / d * 6; z -= (z - S.next.z) / d * 6; }   /* never into the sea */ const y = Math.max(m.mode === 'ground' ? m.y : 0, this.world.heightAt(x, z)) + 36, yaw = Math.atan2(m.x - x, m.z - z), v = a.inv; v.clear();
    const gun = pick(['ar', 'smg', 'burst']); v.slots[0] = weaponItem(gun, rarityOf(gun, 1)); v.slots[1] = useItem('mini', 2); v.ammo[WEAPONS[gun].ammo] = WEAPONS[gun].mag * 3; v.mats.wood = 100; v.sel = 0; v.touch(); a.spawn(x, y, z, yaw, 'glide'); a.char.setGlider(a.look.glider || 'canopy'); a.sh = 50; a.safeT = this.time + 3; a.backAt = 0; a.lives = (a.lives || 0) + 1; if (a.bot) { a.bot.foe = null; a.bot.goal = null; a.bot.ay = yaw; a.bot.drop = { x, z }; } this.to(a).back(m.name, Math.hypot(m.x - x, m.z - z) < 40 ? 1 : 2); for (const b of mates) this.to(b).mate(a, 'rebooted'); return true;
  }
  /** Red vs Blue: the place in the own base that is furthest from everybody else */
  spot(a) { if (this.made) return this.made.seat(a); let best = null, bd = -1; for (const s of this.world.homes[a.team]) { let d = 99; for (const b of this.actors) if (b !== a && b.alive) d = Math.min(d, Math.hypot(b.x - s[0], b.z - s[2])); if (d > bd) { bd = d; best = s; } } return best; }
  /** two rows in the practice range: one of each, the legendary ones in the back */
  rack() { if (this.world.rack) for (const id in WEAPONS) this.restock(id); (this.world.racks || []).forEach((r, n) => r.ids.forEach((id, i) => this.spare(r, n, i))); }
  /** a weapon on the ground of an arena, in a row or in two */
  spare(r, n, i) { const row = r.side ? i >> 1 : i, x = r.x + r.dx * row + (r.side && i & 1 ? r.side : 0), z = r.z + r.dz * row, e = this.loot.drop(weaponItem(r.ids[i], rarityOf(r.ids[i], 3)), x, r.y, z); e.rack = n + ':' + i; }
  restock(id) { const r = this.world.rack, i = keys(WEAPONS).indexOf(id), e = this.loot.drop(weaponItem(id, Math.min(4, 1 + i % 4)), r.x - 7.2 + i % 10 * 1.6, r.y, r.z - (i / 10 | 0) * 2.4); e.rackAt = [e.x, r.y, e.z]; e.rack = id; }
  board() { if (this.mode.versus) this.world.showScore?.([this.sideName(0), this.sideName(1)], this.score, this.mode.goal); }
  round(first) {
    const w = this.world; if (this.made) this.studio.again(first); else for (const p of [...w.structures.pieces.values()]) if (!p.world) w.structures.destroy(p, null, true); w.structures.falling = []; this.made?.again(); for (const e of [...this.loot.items]) this.loot.remove(e); for (const p of w.fill?.(w.structures) || []) if (this.server) this.app.pieceNew(p);   /* online the others are told */ this.rack(); this.seats(); for (const a of this.actors) if (!a.gone) this.enter(a); this.builder?.stop(); this.phase = 'ready'; this.count = first ? 3.4 : 2.2;
  }

  // ================================================================ frame
  update(dt) {
    if (this.paused) { this.show?.render(0); return; } dt = Math.min(dt, .05); this.time += dt; this.frame++; this.navBudget = this.server ? 2400 : this.quality?.lite ? 150 : 300;   /* tiles the bots may look at in this frame */ this.boost(); this.flow(dt); this.control?.update(dt); this.step(dt);
    this.combat.tick(dt); this.loot.update(dt, this.lv.x, this.lv.z); this.team.update(dt); this.traps.update(dt); this.studio?.update(dt); this.made?.update(dt); if (this.auth) this.respawns(dt); this.world.clock = this.time; if (this.show) this.show.update(dt); else { this.world.structures.update(dt); this.world.props.update(dt); this.world.aims(dt); } if (this.over) this.over.t += dt;
  }
  /** the powers of an admin (admin.js) only exist in a match against bots on their own computer */
  get mayBoost() { return this.role === 'local' && !!this.app.admin && !this.mode.ranked && !this.mode.cup; }
  power(k) { return this.mayBoost && !!this.app.powers[k]; }
  /** from the first power on, this match counts for nothing any more */
  boost() { const p = this.player; if (p?.local) p.inv.infinite = !!this.mode.infinite || this.power('gear'); if (!this.boosted && this.mayBoost && this.phase !== 'over' && Object.values(this.app.powers).some(Boolean)) this.boosted = true; }
  /** countdowns, the bus and the storm */
  flow(dt) {
    if (this.phase === 'isle') { if (!this.told) { this.told = true; for (const a of this.actors) if (a.human) this.to(a).isle(); } this.count -= dt; if (this.count <= 0) this.takeOff(); return; }
    if (this.phase === 'count') { const c0 = Math.ceil(this.count); this.count -= dt; const c = Math.ceil(this.count); if (c !== c0 && c > 0 && c <= 5) this.all.tick(c); this.bus.update(dt * .4); if (this.count <= 0) { this.phase = 'play'; this.all.depart(); } }
    else if (this.bus) { this.bus.update(dt); if (this.bus.done) { this.bus.dispose(); this.bus = null; } }
    if (this.phase === 'ready') { const c0 = Math.ceil(this.count); this.count -= dt; const c = Math.ceil(this.count); if (c !== c0) this.all.tick(Math.max(0, c)); if (this.count <= 0) { this.phase = 'play'; this.all.count(0, this.mode.br ? 'GO' : 'FIGHT'); } }
    if (this.phase === 'play' && this.storm && !this.power('storm') && (!this.bus || this.bus.frac > .9)) this.storm.update(dt);
  }
  get live() { return this.phase === 'play' || this.phase === 'over' || this.phase === 'isle'; }
  /**
   * With a hundred players half of them would be out a minute after landing, because every bot shoots at whoever it sees. So there is a plan how many are left at which moment of the storm,
   * and among themselves bots fight softer or harder, and look less far for each other, until it fits. People are never part of that: nothing changes for them or against them.
   */
  pace(dt) { if ((this.paceT = (this.paceT || 0) - dt) > 0) return; this.paceT = .5; const m = this.mode; if (!m.br || m.quick || m.lives || !this.storm) return; let n = 0; for (const a of this.actors) if (a.alive) n++; const few = (1 - this.storm.passed) ** 1.7 - n / this.actors.length; this.truce = few > .02; this.soft = few > 0 ? Math.max(.05, .5 - few * 5) : Math.min(.9, .5 - few * 2); }
  /** seconds a bot may save up before it takes its next step. nobody can see it that far away, and it halves or quarters the work. through a scope one can, and on a server others may be close */
  nap(a) { if (a.mode !== 'ground') return 0; const d = this.near(a.x, a.z); return this.role === 'server' ? d > 310 ? .068 : 0 : this.role !== 'local' || d < 110 ? 0 : d < 200 || this.scoped ? .034 : .068; }
  step(dt) {
    const live = this.live, ice = this.power('freeze'); this.pace(dt); for (const b of this.bots) { const a = b.a; a.span = dt + (a.owed || 0); a.owed = 0; const k = Math.floor(this.nap(a) / dt + .01); if (k > 1 && (this.frame + a.id) % k) { a.owed = a.span; a.span = 0; continue; } if ((live || a.mode === 'bus') && !(ice && a.mode === 'ground' && a.team !== this.player.team)) b.update(a.span); else { const c = a.ctl; c.mx = c.mz = 0; c.fire = c.fired = c.jump = c.sprint = c.aim = c.use = false; } }
    for (const a of this.actors) { if (!a.remote && a.span !== 0) this.stepActor(a, a.span ?? dt, live); if (a.burnT > 0) this.burning(a, dt); } }
  /** on fire: a little damage twice a second until it is out. water puts it out at once */
  burning(a, dt) { a.burnT -= dt; if (!a.alive || a.downed || a.mode === 'swim' || !this.live) { a.burnT = 0; return; } if (!this.auth || (a.burnN -= dt) > 0) return; a.burnN += .5; this.hurt(a, 4, a.burnBy, { weapon: a.burnW, fire: true }); }
  /** one tick of one body: the only place where input turns into movement, shots and interactions */
  stepActor(a, dt, live = this.live) {
    const x = a.x, z = a.z, was = this.src; this.src = a; a.clock += dt; a.update(dt); if (live) { this.combat.update(a, dt); if (a.human || a.bot) this.team.interact(a, dt); } a.ctl.fired = a.ctl.used = false; this.src = was;
    if (a.human && this.auth && a.alive && a.mode === 'ground') { const d = Math.hypot(a.x - x, a.z - z); if (d < 1 && a.grounded && !this.warm) { a.tally.distance += d; if (this.season && this.world.onStill?.(a.x, a.y, a.z)) a.tally.ice = (a.tally.ice || 0) + d; } if ((a.placeT = (a.placeT || 0) - dt) < 0) { a.placeT = .5; this.visit(a); } }
  }
  visit(a) { if (!this.mode.br || this.warm) return; const p = this.world.placeAt(a.x, a.z); if (!p) return; if (!a.places.has(p.name)) { a.places.add(p.name); this.to(a).place(p.name); if (a.places.size > 1 || a.grounded) { this.award(a, 'place'); this.stat(a, 'places'); } } }

  // ================================================================ rewards. only the authority hands them out, never the player's own machine in an online match
  /** add to a persistent counter used by challenges */
  stat(a, stat, n = 1) { if (!this.auth || !a?.human || this.boosted || this.warm) return; if (this.server) this.app.bump(a, stat, n); else bump(stat, n); }
  /** the real people of a team who are still in this match, alive or not */
  people(t) { return this.actors.filter(a => a.human && !a.gone && a.team === t); }
  /** what is in the chest this player has just opened, besides the loot: 'token', a kind of thing to wear (token.js) or null. one find for every team with real people in it, and none where nothing counts */
  findIn(a) { if (!a || !this.mode.br || this.boosted || (this.finds ??= new Set()).has(a.team) || !this.people(a.team).length) return null; const k = luck(); if (k) this.finds.add(a.team); return k; }
  /** it belongs to the whole team, also to those who are out of the match. each one gets a thing they do not have yet. b: the chest it was in, tag: for admins who want to see it several times */
  onFind(a, b, kind, tag = '') {
    if (kind === 'token') { this.onToken(a, b); return; } const r = Math.random(), box = b ? b.id : -1; for (const q of this.people(a.team)) { const by = q === a ? '' : a.name; if (this.server) this.app.find(q, kind, r, by, box); else { const f = foundThing(this.id + tag, kind, r); if (f) this.to(q).find(f, by, box); } }
  }
  /** a found one: the item shop is free for the whole team, also for those who are out of the match. nobody can lose it again. b: the chest it was in */
  onToken(a, b) { const days = tokenRules().days; for (const q of this.people(a.team)) { if (this.server) this.app.token(q); else foundToken(this.id); this.to(q).token(q === a ? '' : a.name, days, b ? b.id : -1); } }
  /** the counters of the season that is on */
  seasonal(a, kind, n = 1) { const s = seasonStat(this.season, kind); if (s) this.stat(a, s, n); }
  tally(a, k, n = 1) { if (a?.tally && !this.warm) a.tally[k] = (a.tally[k] || 0) + n; }
  award(a, kind, n = 1) {
    if (!this.auth || !a?.human || this.mode.creative || a.result || this.boosted || this.warm) return; const [unit, label] = XP[kind], L = a.xpLog.get(kind) || [kind, 0, 0], CAP = { collect: 40, build: 100, target: 60, heads: 15, ammo: 20 }; const k = Math.min(n, (CAP[kind] ?? 1e9) - L[1]); if (k <= 0) return; let v = unit * k; if (kind === 'elim') v = this.mode.goal ? 60 * k : this.mode.lives ? 150 * k : v; if (this.season) v *= this.season.xpBoost; v = Math.round(v * (this.mode.pay || 1)); L[1] += k; L[2] += v; a.xpLog.set(kind, L); this.to(a).xp(kind, v, label);
  }

  // ================================================================ damage and elimination
  hurt(v, n, by, o = {}) {
    if (!this.auth || !v.alive || this.phase === 'over' || this.phase === 'ready' || this.warm || (by && by !== v && by.team === v.team)) return; if ((v.human && this.mode.creative && (o.fall || !by)) || (v.local && this.power('god'))) return; if (v.safeT > this.time) return; const was = this.src; this.src = null;
    if (by?.bot && v.bot && by !== v) n *= this.mode.br ? this.soft ?? .5 : 1; n = Math.max(1, Math.round(n)); let left = n, sh = 0; if (!o.storm && !o.fall && !v.downed) { sh = Math.min(v.sh, left); v.sh -= sh; left -= sh; } const hp = Math.min(v.hp, left), out = v.hp - hp <= 0; v.hp -= hp; v.lastHurt = this.time; if (by) v.hurtBy = by; if (by && by !== v) { if (this.server && by.human) (by.marks ||= new Map()).set(v.id, this.time); by.dmgDone += sh + hp; this.tally(by, 'damage', sh + hp); if (o.weapon) v.hitWith = o.weapon; if (by.human) (v.struck ||= new Map()).set(by.id, this.time); } if (v.human) this.tally(v, 'taken', sh + hp); if (v.emote) v.stopEmote(); const at = o.at || { x: v.x, y: v.y + 1.2, z: v.z };
    if (!o.storm) { this.fx.body(at, sh > 0 && hp <= 0, !!o.head); if (sh > 0 && v.sh <= 0) { this.fx.shieldPop({ x: v.x, y: v.y + 1, z: v.z }); audio.play('shieldbreak', { at: v, vol: .9, range: 60 }); } if (!v.downed && !(v.char.lod >= 1)) v.char.play(o.head ? 'hithead' : 'hit', { half: 'up', speed: 1.6, fade: .05, to: .7 }); }
    if (by?.human && v !== by) { this.to(by).hit({ x: at.x, y: at.y, z: at.z }, n, sh > 0, !!o.head, out, v); if (o.head && !v.dummy) { this.tally(by, 'headshots'); this.stat(by, 'headshots'); this.award(by, 'heads'); } } if (v.human) this.to(v).hurt(by, n, sh > 0, { storm: !!o.storm, fall: !!o.fall });
    if (v.hp <= 0) { const why = o.why || (o.storm ? 'was lost to the storm' : o.fall ? 'fell too far' : null); if (this.team.canKnock(v)) this.team.knock(v, by, why, o); else this.eliminate(v, v.downed ? v.knockedBy || by : by, why, o); } this.src = was;
  }
  eliminate(v, by, why, o = {}) {
    if (!this.auth || !v.alive) return; const was = this.src; this.src = null; v.hp = 0; v.die(); const m = this.mode; this.fx.elim(v); audio.play('elim', { at: v, vol: .8, range: 90 }); if (by && by !== v) by.kills++; this.fate(v, by, why, o); if (this.cup && by && by.team !== v.team) this.cup.elim(by); if (!v.dummy) this.all.feed(by === v ? null : by, v, why || (by === v ? 'was their own worst enemy' : null), { weapon: o.weapon, head: !!o.head }); const list = (m.made ? !m.spill : m.infinite) ? [] : v.inv.contents(); if (list.length) this.loot.spill(list, v); v.inv.slots.fill(null); v.inv.sel = -1; v.inv.touch();
    if (by?.human && v !== by && !v.dummy) { this.award(by, 'elim'); this.stat(by, 'elims'); this.seasonal(by, 'elims'); this.to(by).elim(v, by.kills); if (m.br && !by.downed && !m.siphon) by.sh = Math.min(100, by.sh + 15); } if (m.siphon && by?.alive && by !== v && by.team !== v.team) { const n = Math.min(m.siphon, 100 - by.hp); by.hp += n; by.sh = Math.min(100, by.sh + m.siphon - n); }
    if (v.dummy) v.back = 2.6; else if (m.goal) this.fell(v, by); else if (m.br) this.afterElim(v, by); else if (v.human) v.back = m.respawn; this.src = was;
  }
  /** remembers who it was and with what, for the page afterwards, and who helped in the last half minute */
  fate(v, by, why, o) {
    for (const [id, t] of v.struck || []) { const a = this.byId.get(id); if (a && a !== by && a.team !== v.team && !v.dummy && t > this.time - 30) this.tally(a, 'assists'); } v.struck?.clear(); if (!v.human) return;
    const foe = by && by !== v ? by : null, what = foe ? o.weapon || v.hitWith || '' : '', it = foe && [foe.inv.current(), ...foe.inv.slots].find(i => i?.type === 'weapon' && WEAPONS[i.id].name === what); v.outBy = { id: foe?.id ?? null, name: foe?.name || null, kills: foe?.kills || 0, what, rar: it ? it.rarity || 0 : null, why: foe ? null : why || null };
  }
  /** versus: somebody is out. in rounds the last one of a side costs the point, in Red vs Blue everybody does and comes back */
  fell(v, by) {
    const m = this.mode; if (this.deserted(v.team) || this.phase !== 'play') return; if (m.rounds) { const left = m.ffa ? this.teamsLeft() : null; if (left ? left.size > 1 : this.side(v.team).some(a => a.alive)) this.to(v).out(); else if (!left || left.size) this.point(left ? [...left][0] : 1 - v.team); else { this.phase = 'point'; this.count = 1.9; } return; }
    if (v.gone) return; v.back = m.respawn; if (this.made) this.made.fell(v, by); else this.point(1 - v.team); if (this.phase !== 'over') this.to(v).out();
  }
  /** nobody of a side is in the match any more: the other side has won */
  deserted(t) { if (this.mode.ffa && this.phase !== 'over' && this.side(t).every(a => a.gone)) { const L = new Set(this.actors.filter(a => !a.gone).map(a => a.team)); if (L.size !== 1) return false; this.finish([...L][0]); return true; } if (!this.mode.versus || this.phase === 'over' || !this.side(t).every(a => a.gone)) return false; this.finish(1 - t); return true; }
  point(s) {
    const m = this.mode, S = this.score; S[s]++; this.ui.score(S); this.board(); const end = S[s] >= m.goal || !!this.made?.extra, all = this.actors.filter(a => a.human && !a.gone), one = this.side(s).length === 1; if (m.rounds) for (const a of all) if (a.team === s) this.award(a, 'round');
    if (end) { this.finish(s); return; } if (m.rounds) { this.phase = 'point'; this.count = 1.9; for (const a of all) { const won = a.team === s; this.to(a).banner(won ? one ? 'Point to you' : 'Point to your side' : `Point to ${this.sideName(s)}`, m.ffa ? `You have ${S[a.team]} of ${m.goal}` : `${S[a.team]} : ${S[1 - a.team]}`, won ? 'good' : 'bad'); } }
    else if (m.goal - S[s] === 5) for (const a of all) this.to(a).banner(a.team === s ? 'Five more to win' : `${this.sideName(s)} needs five more`, m.ffa ? `You have ${S[a.team]} of ${m.goal}` : `${S[a.team]} : ${S[1 - a.team]}`, a.team === s ? 'good' : 'bad');
  }
  teamsLeft() { return new Set(this.actors.filter(a => a.alive).map(a => a.team)); }
  afterElim(v, by) {
    const left = this.teamsLeft(); if (!left.has(v.team)) { v.placed = left.size + 1; this.cup?.out(v.team, left.size + 1); this.cup?.reach(left); for (const a of this.actors) if (a.team === v.team && a.human && !a.result) this.result(a, false, left.size + 1, by); for (const a of this.actors) if (a.team === v.team) { a.back = undefined; a.backAt = 0; } } else { this.team.dropCard(v); if (this.respawning && !v.gone) { v.back = this.mode.respawn; v.backAt = this.time + v.back; } if (v.human) this.to(v).out(v.back || 0); }
    if (left.size === 1 && this.phase !== 'over') { const w = this.actors.find(a => a.alive); this.finish(w.team, w); } else if (left.size === (this.mode.lives ? 2 : 10) && !this.ten) { this.ten = true; this.all.music('music_battle', .5); }
  }
  /** one side won the match */
  finish(team, by = null) { if (this.phase === 'over') return; this.cup?.win(team); for (const a of this.actors) { if (!a.human || a.result) continue; if (a.team === team) this.result(a, true, 1, null); else this.result(a, false, this.made ? Math.max(2, this.made.place(a.team)) : 2, by); } if (!this.player || this.player.result?.won) for (const a of this.actors) if (a.alive && a.team === team && a.bot) this.combat.queue(.6 + a.slot * .15, () => a.alive && a.startEmote(pick(['boogie', 'hero', 'twist', 'cartwheel', 'handy']))); this.phase = 'over'; this.winner = team; }
  /** the place of somebody who gives up now */
  get lastPlace() { return this.mode.br ? Math.max(1, this.teamsLeft().size) : this.mode.ffa ? Math.max(2, new Set(this.actors.filter(a => !a.gone || a.alive).map(a => a.team)).size) : 2; }
  /** settles one player's match: booked exactly once, whether they win, lose or leave early */
  result(a, won, place, by) {
    if (a.result) return a.result; const m = this.mode, kills = a.kills; if (won) this.award(a, 'win'); if (m.br && place <= 10 && !won) this.award(a, 'top'); const c = matchCoins(m, kills, won, place);
    const T = a.tally; this.stat(a, 'distance', T.distance); this.seasonal(a, 'walk', T.distance); if (T.ice) this.seasonal(a, 'still', T.ice); const rec = { id: `${this.id}:${a.uid}`, mode: m.id, br: !!m.br, place, won, kills, season: m.br && this.season ? this.season.id : null, xp: [...a.xpLog.values()] }; a.result = { won, place, by: by ? by.name : null, byId: by?.id, out: won || a.alive ? null : a.outBy || null, kills, tally: { ...T, shots: a.stats.shots, hits: a.stats.hits }, time: Math.round(this.time), score: [...this.score], ...(this.made && { table: this.made.table() }) }; if (!this.boosted && (!m.practice && !m.creative || rec.xp.length)) { a.result.book = this.server ? this.app.book(a, rec, c) : bookMatch(save, rec, c); if (!this.server) persist(); } if (this.cup && !this.server) this.settleCup(a, a.result); this.to(a).result(a.result); return a.result;
  }
  /** offline the cup goes on, or is over, as soon as the player is out. the table waits on this device for the next match */
  settleCup(p, r) {
    const C = this.cup; r.cup = C.close(p.team); const last = C.round >= C.of; save.cup = { open: last ? null : C.series(save.acct.id), last: r.cup }; if (last) r.prize = bookCup(save, C.record(p)); persist(); this.app.board?.table(r.cup);
  }
  /** the seconds between winning and the page with the buttons: the winner still walks, looks around, shoots and emotes */
  get lap() { return !!this.over?.won && !this.ui?.res && !!this.player?.alive; }
  /** what happens on this screen when the local player's match ends */
  ended(r) { if (this.over) return; const p = this.player, by = this.byId.get(r.byId); this.over = { ...r, t: 0 }; if (this.role === 'local') this.phase = 'over'; this.builder?.stop(); if (r.won) this.view = p.alive ? p : this.actors.find(a => a.alive && a.team === p.team) || p; else this.view = by?.alive ? by : this.actors.find(a => a.alive && !a.dummy && a !== p) || p; audio.playMusic(r.won ? 'music_victory' : 'music_defeat', { loop: false, vol: r.won ? 1 : .9 }); }
  /** the local player walks away before the end */
  quit() { const p = this.player; if (this.role !== 'local' || !p || p.result || this.mode.creative) return; this.quiet = true; const ui = this.ui; this.ui = NOBODY; this.result(p, false, this.lastPlace); this.ui = ui; }
  respawns(dt) {
    const m = this.mode; if (this.phase === 'point') { this.count -= dt; if (this.count <= 0) this.round(false); return; } if (this.phase !== 'over') for (const a of this.actors) if (!a.alive && !a.gone && a.back !== undefined) { a.back -= dt; if (a.back <= 0) { a.back = undefined; if (m.lives) { if (!this.comeback(a)) a.back = .5; continue; } if (m.goal) a.home = this.spot(a); this.enter(a); if (m.goal) a.safeT = this.time + 1.5; } } if (m.practice && (this.rkT = (this.rkT || 0) - dt) < 0) { this.rkT = 2; for (const id in WEAPONS) if (![...this.loot.items].some(e => e.rack === id)) this.restock(id); }
    if (this.world.racks && (this.rkT = (this.rkT || 0) - dt) < 0) { this.rkT = 2; const have = new Set(); for (const e of [...this.loot.items]) if (e.rack) have.add(e.rack); else if (e.age > 20) this.loot.remove(e); /* what was swapped does not pile up */ this.world.racks.forEach((r, n) => r.ids.forEach((id, i) => { if (!have.has(n + ':' + i)) this.spare(r, n, i); })); }
  }

  // ================================================================ building and harvesting
  buildFx(p, mat) { if (this.near(p.o.x, p.o.z) < 90 || this.server) { this.fx.buildPuff(p.o, mat); const at = { x: p.o.x, y: p.o.y + 1, z: p.o.z }; audio.play(mat === 'wood' ? 'plank' + (Math.random() < .5 ? '' : '2') : mat === 'stone' ? 'place_stone' : 'place_metal', { at, vol: .8, range: 50 }); } }
  editFx(p) { audio.play('edit_done', { at: { x: p.o.x, y: p.o.y + 1, z: p.o.z }, vol: .8, range: 40 }); this.fx.buildPuff(p.o, p.mat); }
  /** a repaired or upgraded piece */
  mendFx(p, mat) { if (mat) this.buildFx(p, mat); else { this.fx.buildPuff(p.o, p.mat); audio.play('repair', { at: { x: p.o.x, y: p.o.y + 1, z: p.o.z }, vol: .8, range: 40 }); } }
  isWeak(a, h) { const w = a.weak; return a.human && w && w.t > 0 && w.ref === h.col.ref && Math.hypot(h.x - w.x, h.y - w.y, h.z - w.z) < .5; }
  harvest(a, mat, n, h) {
    if (!this.auth || this.mode.nobuild) return; n = Math.round(n * (this.mode.harvest || 1)); a.inv.add({ type: 'mat', id: mat, n }); if (!a.human) return; this.tally(a, 'harvest', n); this.stat(a, 'harvest', n); const r = h.col.ref, t = Math.random() * 6.28, q = .32; a.weak = { ref: r, t: 5, fx: 0, x: h.x + (-h.nz) * Math.cos(t) * q + h.nx * .06, y: Math.max(a.y + .5, Math.min(a.y + 1.7, h.y + Math.sin(t) * q)), z: h.z + h.nx * Math.cos(t) * q + h.nz * .06 }; this.to(a).gain(mat, n, a.weak);
  }
  pieceHit(p, n, by) { if (by?.human) this.to(by).piece(p); if (this.server) this.app.pieceHp(p); }
  pieceBroke(p, by, collapse) {
    this.traps.drop(p); if (this.server) this.app.pieceGone(p, collapse); const o = p.isPiece ? p.o : { x: p.x, y: p.y, z: p.z }, mat = p.mat || 'wood', d = this.near(o.x, o.z); if (!this.server) this.fx.clearHoles(p); if (by?.human) this.to(by).piece(p); if (this.quiet || (d > 130 && !this.server)) return; const small = p.isProp && !p.big; if (!this.server) { if (!collapse || Math.random() < .5) this.fx.breakPiece(o, mat, small ? .5 : collapse ? .6 : 1); audio.play(mat === 'wood' ? 'break_wood' + (Math.random() < .5 ? '' : '2') : mat === 'stone' ? 'break_stone' : 'break_metal', { at: o, vol: .9, range: 80, gap: .05 }); }
    if (this.auth && p.isProp && (p.n === 'gaspump' || p.n.startsWith('car_'))) this.combat.queue(.08, () => this.combat.explode({ x: o.x, y: o.y + .8, z: o.z }, p.n === 'gaspump' ? 5.5 : 4.2, 60, 160, by, 'Explosion')); if (p.isProp && p.n === this.season?.look.decor?.find) this.found(by);
  }
  /** one of the things a season hides on the island */
  found(a) { if (a?.human) { this.award(a, 'find'); this.seasonal(a, 'find'); } }

  // ================================================================ things other systems report
  onTarget(a, ref, at) { if (!a?.human) return; this.stat(a, 'targets'); this.award(a, 'target'); this.to(a).target(at); }
  onPickup(a, it, n) { if (!a.human) return; this.to(a).picked(it, n); if (it.type === 'weapon' && it.rarity >= 3) this.award(a, 'rare'); else if (it.type !== 'mat') this.award(a, 'collect'); }
  onOpened(a, b) { if (!a?.human) return; if (b.kind === 'chest') { this.tally(a, 'chests'); this.stat(a, 'chests'); this.award(a, 'chest'); this.seasonal(a, 'chest'); } else this.award(a, 'ammo'); }
  onHealed(a) { this.to(a).healed(); }
  onLanded(a) { this.to(a).landed(this.world.placeAt(a.x, a.z)?.name || null); if (this.mode.br && !a.landedOnce) { a.landedOnce = true; this.award(a, 'land'); } }
  onJumped(a) { this.to(a).jumped(a.yaw); }
  onCircle(k) { if (this.mode.lives && k === this.mode.lives - 1) { this.all.music('music_battle', .5); this.ten = true; } if (k > 0) for (const a of this.actors) if (a.human && a.alive) this.award(a, 'circle'); }
  onEmote(a) { const L = this.world.landmark; if (a.human && L && Math.hypot(a.x - L.x, a.z - L.z) < 14) this.seasonal(a, 'dance'); }
  aliveCount() { let n = 0; for (const a of this.actors) if (a.alive && !a.dummy) n++; return n; }
  dispose() { this.quiet = true; this.studio?.dispose(); this.studio = null; this.quit(); audio.silence(); this.combat.dispose(); this.loot.dispose(); this.team.dispose(); this.builder?.dispose(); this.fx.dispose(); this.storm?.dispose(); this.bus?.dispose(); this.show?.dispose(); for (const a of this.actors) a.dispose(); this.world.dispose(); this.actors.length = 0; this.bots.length = 0; }
}
