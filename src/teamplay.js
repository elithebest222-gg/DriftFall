// Knocked players, reviving, reboot cards and reboot vans, plus every hold-to-interact action. Runs for people and bots alike.
import { BODY, CARRY, TEAMPLAY as K } from './config.js';
import { audio } from './audio.js';
import { itemDef, loose } from './inventory.js';
import { useItem, weaponItem } from './loot.js';
import { clamp } from './util.js';

const HOLD = { box: .42, card: .8, revive: K.revive, reboot: K.reboot };
const ANIM = { box: ['chestopen', { half: 'up', speed: 2.2, fade: .08, to: .75 }], card: ['cardpick', { speed: 1.1, fade: .1 }], revive: ['revive', { loop: true, fade: .16 }], reboot: ['reboot', { loop: true, fade: .16 }] };
export class Teamplay {
  constructor(g) { this.g = g; this.on = !!g.mode.br && g.mode.team > 1 && !g.mode.lives && !g.mode.quick; /* with quick respawns nobody is knocked, and there are no cards or vans */ this.cards = new Set(); this.nextCard = 1; for (const v of g.world.vans || []) { v.cool = 0; v.user = null; } }
  mates(a) { return this.g.actors.filter(b => b.team === a.team && b !== a); }
  standing(team, but) { return this.g.actors.some(b => b.team === team && b !== but && b.alive && !b.downed && !b.gone); }
  canKnock(v) { return this.on && !v.downed && !v.gone && this.standing(v.team, v); }
  knock(v, by, why, o = {}) {
    const g = this.g, foe = by && by !== v ? by : null; this.stop(v); this.letGo(v); v.downed = true; v.hp = 100; v.sh = 0; v.knockedBy = foe; v.reviver = null; v.cancel(); v.building = false; v.editing = null; v.crouched = false; if (v.mode !== 'swim') v.mode = 'ground'; v.char.setGlider(null); v.char.equip(null); v.char.play('knock', { speed: 1.5, fade: .06, to: .7 }); v.safeT = g.time + .8; if (g.builder?.a === v) g.builder.stop();
    audio.play('knock', { at: v, vol: 1, range: 90 }); g.fx.shieldPop({ x: v.x, y: v.y + .8, z: v.z }); g.all.feed(foe, v, why, { weapon: o.weapon, head: !!o.head, knock: true }); if (foe) { g.award(foe, 'knock'); g.tally(foe, 'knocks'); g.to(foe).knocked(v); } g.to(v).banner('You are down', 'Crawl to safety. A teammate can revive you', 'bad'); for (const m of this.mates(v)) g.to(m).mate(v, 'down');
  }
  /** the last one standing fell: everyone lying down goes with them */
  wipe(team, by) { for (const v of this.g.actors) if (v.team === team && v.alive && v.downed) this.g.eliminate(v, v.knockedBy || by, v.knockedBy || by ? null : 'bled out'); }
  dropCard(v) { if (!this.on || v.gone) return; const g = this.g, y = Math.max(-.1, g.world.physics.ground(v.x, v.z, v.y + .5, .3, .1)), c = { isCard: true, id: this.nextCard++, team: v.team, who: v, x: v.x, y, z: v.z, t: K.cardLife }; v.card = 'ground'; v.cardRef = c; this.cards.add(c); g.app.cardNew?.(c); for (const m of this.mates(v)) g.to(m).mate(v, 'card'); }
  removeCard(c, state) { this.cards.delete(c); c.gone = true; if (c.who.cardRef === c) { c.who.cardRef = null; c.who.card = state; } this.g.app.cardGone?.(c, state); }

  update(dt) {
    const g = this.g; for (const v of g.world.vans || []) if (v.cool > 0) v.cool -= dt; if (!this.on || !g.auth) return;
    for (const a of g.actors) if (a.load && !this.bears(a)) this.letGo(a);
    for (const v of g.actors) if (v.alive && v.downed) { if (v.reviver && (v.reviver.task?.ref !== v || !v.reviver.alive || v.reviver.downed)) v.reviver = null; if (!v.reviver) { v.hp -= K.bleed * dt; if (v.hp <= 0) { g.eliminate(v, v.knockedBy, v.knockedBy ? null : 'bled out', {}); continue; } } if (!this.standing(v.team)) this.wipe(v.team, v.knockedBy); }
    for (const c of this.cards) { c.t -= dt; if (c.t <= 0 || !this.g.actors.some(a => a.team === c.team && a.alive)) this.removeCard(c, 'lost'); }
  }

  // ---------------------------------------------------------------- carrying
  // a.load = { v, how, t, yaw, d }: a has v on the shoulders. how: 'up' while lifting, 'on' while walking, 'down' while putting down. t: seconds since then, yaw: where both look, d: how far away v was. v.borne = a.
  // the player's own machine and the server run the same steps, other players only see the state
  canLift(a, v) { return this.on && a.alive && !a.downed && !a.load && a.mode === 'ground' && a.grounded && !a.climb && !!v && v !== a && v.team === a.team && v.alive && v.downed && !v.gone && !v.borne && v.mode === 'ground' && v.grounded && (!v.reviver || v.reviver === a) && Math.hypot(v.x - a.x, v.z - a.z) < K.reach + .4 && Math.abs(v.y - a.y) < .9 && this.g.world.physics.clear(a.x, a.y + .7, a.z, v.x, v.y + .7, v.z); }
  lift(a, v) { const g = this.g; this.stop(a); a.cancel(); a.building = false; a.editing = null; a.crouched = false; if (g.builder?.a === a) g.builder.stop(); a.focus = null; a.useLock = true; this.pair(a, v, 'up', Math.atan2(v.x - a.x, v.z - a.z), Math.hypot(v.x - a.x, v.z - a.z)); a.refit(); a.sound('cloth', .9); if (g.auth) g.to(v).mate(a, 'lifting'); }
  pair(a, v, how, yaw, d = 0) { a.load = { v, how, t: 0, yaw, d }; v.borne = a; v.vx = v.vz = 0; }
  put(a) { const L = a.load; L.how = 'down'; L.t = 0; L.yaw = a.yaw; a.vx = a.vz = 0; a.sound('cloth', .7); }
  /** still possible? */
  bears(a) { const v = a.load.v; return a.alive && !a.downed && a.mode === 'ground' && v.alive && v.downed && !v.gone && v.borne === a; }
  /** one step of whoever carries */
  bear(a, dt) { const L = a.load; L.t += dt; if (L.how === 'up' && L.t >= CARRY.lift) { L.how = 'on'; L.t = 0; } else if (L.how === 'down' && L.t >= CARRY.drop) this.letGo(a); }
  /** nobody is carried any more: put down in the end, or dropped because something happened */
  letGo(a) {
    const L = a.load; if (!L) return; const g = this.g, v = L.v, ph = g.world.physics, done = L.how === 'down' && L.t > CARRY.drop * .5; a.load = null; a.putAt = g.time; v.borne = null; const G = v.char.group, seen = !g.headless && G.visible && v.rode;
    if (L.how !== 'up' && (g.auth || a.local || v.local)) { let x = a.x, y = a.y, z = a.z; if (done) { const s = Math.sin(L.yaw), c = Math.cos(L.yaw), q = CARRY.laid, X = a.x + (q.x * c + q.z * s) * BODY, Z = a.z + (q.z * c - q.x * s) * BODY, Y = ph.ground(X, Z, a.y + .5, .2, .1); if (Math.abs(Y - a.y) < .6 && ph.clear(a.x, a.y + .5, a.z, X, a.y + .5, Z)) { x = X; y = Y; z = Z; } } v.x = x; v.y = y; v.z = z; v.vx = v.vy = v.vz = 0; v.slipX = v.slipZ = v.lift = 0; if (done && g.auth && !v.human) v.yaw = L.yaw + CARRY.laid.yaw; }
    if (seen) { const q = CARRY.laid, y = L.how === 'up' ? G.rotation.y : done ? L.yaw : G.rotation.y, s = Math.sin(y), c = Math.cos(y), A = a.char.group.position, B = BODY; v.rest = { x: done ? A.x + (q.x * c + q.z * s) * B : G.position.x, y: G.position.y, z: done ? A.z + (q.z * c - q.x * s) * B : G.position.z, yaw: done ? y + q.yaw : G.rotation.y, t: 0 }; }
    v.seat(); if (v.alive && v.downed) v.safeT = Math.max(v.safeT || 0, g.time + .2); if (a.alive && !a.downed && a.mode === 'ground') a.refit();
  }

  // ---------------------------------------------------------------- interaction
  /** the best thing within reach: people first, then vans and cards, then loot */
  focus(a) {
    const g = this.g, dx = Math.sin(a.yaw), dz = Math.cos(a.yaw); if (this.on) {
      let best = null, bs = 9; const near = (o, reach, k) => { const x = o.x - a.x, z = o.z - a.z, d = Math.hypot(x, z); if (d > reach || Math.abs(o.y - a.y) > 1.7) return; const dot = d > .5 ? (x * dx + z * dz) / d : 1; if (dot < -.2) return; const s = d - dot + k; if (s < bs) { bs = s; best = o; } };
      for (const m of this.mates(a)) if (m.alive && m.downed && !m.reviver && !m.borne) near(m, K.reach, -3); for (const c of this.cards) if (c.team === a.team) near(c, 2, -2); if (this.held(a).length) for (const v of g.world.vans || []) if (!(v.cool > 0) && !v.user) near(v, 4.1, -2); if (best) return best;
    }
    /* a door comes after everything else, unless it is shut and what lies there is behind it */
    const f = g.loot.focus(a, dx, dz), d = g.world.structures.doorAt(a, dx, dz); if (!d || (f && (d.gate.to || this.side(d, f) === this.side(d, a)))) return f; return d;
  }
  side(d, o) { return (o.x - d.gate.cx) * d.gate.nx + (o.z - d.gate.cz) * d.gate.nz > 0; }
  /** is this no longer there to be used? */
  spent(f) { return !f || f.gone || f.opened || !!f.borne || (f.isPiece && (f.dead || !f.gate)); }
  /** a remote player says what they are using: only things that really are within reach and allowed count */
  reach(a, f) {
    if (!f || f.gone || f.opened) return false; const k = this.kind(f), d = Math.hypot(f.x - a.x, f.z - a.z), y = f.y - a.y; if (k === 'take') return !(f.lock > 0) && !loose(f.it) && d < 2.9 && y < 2.3 && y > -1.7; if (k === 'box') return d < 2.8 && y < 2.3 && y > -1.7;
    if (!this.on || Math.abs(y) > 2) return false; if (k === 'revive') return f !== a && f.team === a.team && f.alive && f.downed && !f.reviver && !f.borne && d < K.reach + .5; if (k === 'card') return f.team === a.team && d < 2.5; return !(f.cool > 0) && !f.user && d < 4.5 && this.held(a).length > 0;
  }
  held(a) { return this.mates(a).filter(m => !m.alive && m.card === 'held' && !m.gone); }
  kind(f) { return f.isPiece ? 'door' : f.isBox ? 'box' : f.isCard ? 'card' : f.isVan ? 'reboot' : f.downed !== undefined ? 'revive' : 'take'; }
  valid(a, t) { const f = t.ref, far = Math.hypot(f.x - a.x, f.z - a.z) > (t.kind === 'reboot' ? 4.6 : 3.2); if (far || Math.hypot(a.x - t.x, a.z - t.z) > .55 || !a.grounded) return false; if (t.kind === 'box') return !f.opened; if (t.kind === 'card') return !f.gone; if (t.kind === 'revive') return f.alive && f.downed && a.lastHurt <= t.at; return a.lastHurt <= t.at && this.held(a).length > 0 && !(f.cool > 0); }
  interact(a, dt) {
    const g = this.g, c = a.ctl; if (!a.alive || a.downed || a.mode !== 'ground' || g.phase === 'ready' || g.phase === 'over') { this.stop(a); a.focus = null; return; }
    if (a.load) { a.focusT = (a.focusT || 0) - dt; if (a.focusT <= 0) { a.focusT = .06; a.focus = a.local ? g.world.structures.doorAt(a, Math.sin(a.yaw), Math.cos(a.yaw)) : null; } if (c.used && a.local) { const f = a.focus; if (f) g.act(a, 'door', f.key, !f.gate.to); else g.act(a, 'carry', 0); } return; }   // both hands are full: only doors, and putting them down
    if (a.task) { const t = a.task; if (t.kind !== 'box' && Math.hypot(c.mx, c.mz) > .1) t.walk = (t.walk || 0) + dt; if (!c.use || t.walk > .16 || !this.valid(a, t)) { this.stop(a, c.use); return; } t.t += dt; if (t.t >= t.dur) { a.task = null; a.useLock = true; if (g.auth) this.done(a, t); else if (t.kind !== 'box') a.char.stop(); a.focus = null; a.focusT = .12; } return; }
    if (!c.use) a.useLock = false; if (a.bot) { a.focus = a.wants && !a.wants.gone && !a.wants.opened ? a.wants : null; } else if (a.pick !== undefined) a.focus = this.reach(a, a.pick) ? a.pick : null; else { a.focusT = (a.focusT || 0) - dt; if (a.focusT <= 0) { a.focusT = .06; a.focus = this.focus(a); } } const f = a.focus; if (this.spent(f)) { a.focus = null; return; }
    const kind = this.kind(f); if (kind === 'door') { if (c.used && a.local) { g.act(a, 'door', f.key, !f.gate.to); a.focus = null; a.focusT = 0; } return; } if (kind === 'take') { if (c.used && g.auth) { const was = g.src; g.src = null; if (!g.loot.take(a, f, true)) g.to(a).deny(a.inv.sel < 0 ? 'Inventory full: select a slot to swap' : 'No room for that'); g.src = was; a.focus = null; a.focusT = 0; } else if (c.used) a.focus = null; return; }
    if (c.use && !a.useLock && a.grounded) { if (kind !== 'box') { a.cancel(); if (a.building) { a.building = false; a.refit(); } if (g.builder?.a === a) g.builder.stop(); } a.task = { kind, ref: f, t: 0, dur: HOLD[kind], x: a.x, z: a.z, at: g.time }; if (kind === 'revive') f.reviver = a; if (kind === 'reboot') f.user = a; const [n, o] = ANIM[kind]; a.char.play(n, o); if (kind === 'revive') g.to(f).mate(a, 'reviving'); }
  }
  stop(a, broken) { const t = a.task; if (!t) return; a.task = null; a.useLock = true; if (t.kind === 'revive' && t.ref.reviver === a) t.ref.reviver = null; if (t.kind === 'reboot' && t.ref.user === a) t.ref.user = null; a.char.stop(); if (broken && t.kind !== 'box' && this.g.auth) this.g.to(a).deny('Interrupted'); }
  done(a, t) {
    const g = this.g, f = t.ref, was = g.src; g.src = null;
    if (t.kind === 'box') g.loot.openBox(f, a);
    else if (t.kind === 'card') { this.removeCard(f, 'held'); audio.play('card', { at: a, vol: 1, range: 40 }); g.award(a, 'card'); for (const m of [a, ...this.mates(a)]) g.to(m).mate(f.who, 'held'); }
    else if (t.kind === 'revive') { f.reviver = null; f.downed = false; f.hp = K.reviveHp; f.lastHurt = g.time - 9; f.knockedBy = null; f.safeT = g.time + .6; f.char.play('getup', { speed: 1.7, fade: .15 }); f.refit(); a.char.stop(); audio.play('revive_done', { at: f, vol: 1, range: 60 }); g.award(a, 'revive'); g.stat(a, 'revives'); g.tally(a, 'revives'); g.to(f).banner('Back on your feet', `${a.name} revived you`, 'good'); g.to(a).mate(f, 'revived'); }
    else { f.user = null; f.cool = K.vanCool; a.char.stop(); const back = this.held(a); back.forEach((m, i) => this.reboot(m, f, i, a)); g.app.vanUsed?.(f); audio.play('reboot_done', { at: f, vol: 1.5, range: 220, echo: true }); g.fx.beam(f.x, f.y, f.z); } g.src = was;
  }
  /** brings an eliminated teammate back on a parachute above the van */
  reboot(m, van, i, by) {
    const g = this.g, a = i * 2.1 + van.yaw, x = van.x + Math.sin(a) * 3.4, z = van.z + Math.cos(a) * 3.4, inv = m.inv; m.card = null; inv.clear(); m.spawn(x, van.y + 30, z, van.yaw, 'glide'); m.char.setGlider(m.look.glider || 'canopy'); inv.slots[0] = weaponItem('pistol', 0); inv.slots[1] = useItem('mini', 2); inv.ammo.light = 48; inv.mats.wood = 60; inv.touch(); m.rebooted = (m.rebooted || 0) + 1; m.safeT = g.time + 2; m.result = null; if (m.bot) { m.bot.foe = null; m.bot.goal = null; m.bot.drop = { x, z }; }
    g.all.feed(by, m, null, { reboot: true }); g.award(by, 'reboot'); g.stat(by, 'reboots'); g.tally(by, 'reboots'); g.to(m).back(by.name); g.to(by).mate(m, 'rebooted');
  }
  /** what the prompt shows for the thing in focus */
  describe(a, f) {
    const kind = this.kind(f); if (kind === 'door') return ['Door', f.gate.to ? 'Press to close' : 'Press to open', '#7fd4ff']; if (kind === 'box') return f.kind === 'ammo' ? ['Ammo box', 'Hold to open', '#8fd36a'] : [this.g.world.look.decor?.chest === 'gift' ? 'Gift chest' : 'Chest', 'Hold to open', '#ffc21f']; if (kind === 'revive') return [f.name, 'Hold to revive', '#5dff8f', 'Hold to carry']; if (kind === 'card') return [`${f.who.name}'s reboot card`, 'Hold to collect', '#4fd8ff']; if (kind === 'reboot') return ['Reboot van', `Hold to bring back ${this.held(a).map(m => m.name).join(', ')}`, '#4fd8ff']; void itemDef; return null;
  }
  progress(a) { return a.task ? clamp(a.task.t / a.task.dur) : 0; }
  dispose() { this.cards.clear(); }
}
