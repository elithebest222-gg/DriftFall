// Every deliberate action a player can take apart from moving and shooting. Offline they run directly; online the client predicts
// some of them and the server runs the same functions again, so each one checks its input as if it came from a stranger.
import { editOn } from './editset.js';
import { BUILD_COST, CARRY, CONSUMABLES, EMOTES, MATERIALS, TRAPS, WEAPONS } from './config.js';
import { FULL, LAST } from './shapes.js';
import { audio } from './audio.js';
import { useItem, weaponItem } from './loot.js';
import { refuse, sideOf } from './traps.js';

const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, fit = a => a.alive && !a.downed && !a.load, away = (p, a) => Math.hypot(p.o.x - a.x, p.o.y - a.y, p.o.z - a.z);
/** the markers a player can set for the team and how many seconds they stay. off: take the own one away */
export const MARKS = { spot: 120, danger: 25, foe: 9, thing: 45, off: 0 };
/** what comes after a material when a piece is upgraded, and how much a repair gives back */
export const BETTER = { wood: 'stone', stone: 'metal' }, MEND = .25, MEND_COST = Math.ceil(BUILD_COST * MEND);
/** has a piece lost strength? one that is still growing has not */
export const dented = p => p.hp < p.max - .5 && !(p.t < MATERIALS[p.mat]?.grow);
export const ACTS = {
  select(g, a, i) { if (!fit(a) || !int(i, -1, 4) || (a.mode !== 'ground' && a.mode !== 'swim')) return false; g.builder?.a === a && g.builder.stop(); if (a.inv.sel === i && i >= 0) i = -1; if (a.building) { a.building = false; a.refit(); } return a.select(i); },
  /** puts something down. i: a slot, or ammo, material and traps by their name like 'ammo:light'. n: how many of it, left out: all */
  drop(g, a, i, n) { if (!fit(a) || !(int(i, 0, 4) || (typeof i === 'string' && i.length < 20)) || a.mode !== 'ground') return false; const all = a.inv.count(i); if (!int(n ??= all, 1, all)) return false; if (!g.auth) return true; g.loot.toss(a, a.inv.part(i, n)); if (typeof i === 'number') a.switched(); return true; },
  swap(g, a, i, j) { if (!a.alive || !int(i, 0, 4) || !int(j, 0, 4) || i === j) return false; a.inv.swap(i, j); a.refit(); return true; },
  emote(g, a, id) { if (!fit(a) || !EMOTES[id] || !a.emotes.includes(id)) return false; g.builder?.a === a && g.builder.stop(); if (!a.startEmote(id)) return false; if (g.auth) g.onEmote(a); return true; },
  stopuse(g, a) { if (a.use) { a.use = null; a.char.s.use = null; } return true; },
  /** build mode on or off: changes what is in the hands */
  mode(g, a, on) { if (!fit(a) || a.mode !== 'ground' || (on && g.mode.nobuild)) return false; if (on && !a.building) { a.cancel(); a.building = true; a.refit(); a.sound('equip', .4); } else if (!on && a.building) { a.building = false; a.leftBuild = a.clock; a.refit(); } return true; },
  build(g, a, kind, i, L, j, ax, dir, mat) {
    if (!fit(a) || a.mode !== 'ground' || g.mode.nobuild || !(kind in FULL) || !int(i, -130, 130) || !int(j, -130, 130) || !int(L, -3, 40) || !int(ax, 0, 1) || !int(dir, 0, 3) || !MATERIALS[mat] || !g.live) return null; if (a.clock < (a.buildAt || 0)) return null; if (Math.hypot(i * 4 + 2 - a.x, L * 3.2 + 1.6 - a.y - .8, j * 4 + 2 - a.z) > 14) return null; const inv = a.inv; if (!inv.infinite && inv.mats[mat] < BUILD_COST) return null;
    const S = g.world.structures, p = S.place(kind, i, L, j, ax, dir, mat, a); if (!p) return null; a.buildAt = a.clock + .035; inv.spend(mat, BUILD_COST); if (!inv.infinite) g.tally(a, 'spent', BUILD_COST); g.buildFx(p, mat); a.char.play('build', { half: 'up', speed: 2.1, fade: .04 }); if (a.human && g.auth) { g.tally(a, 'builds'); g.stat(a, 'builds'); g.award(a, 'build'); g.app.pieceNew?.(p); } else if (g.server) g.app.pieceNew(p); return p;
  },
  /** hold the edit pose, visible to everyone */
  editing(g, a, on) { if (on && fit(a)) a.char.play('trace', { half: 'up', loop: true, fade: .12 }); else if (a.char.one.up?.name === 'trace') a.char.stop('up'); return true; },
  /** mask: one of the shapes in shapes.js. dir: which way a ramp faces after the edit */
  edit(g, a, key, mask, dir) {
    const S = g.world.structures, p = S.pieces.get(String(key)); if (!fit(a) || a.mode !== 'ground' || g.mode.nobuild || !g.live || !p || p.dead || !(p.kind in FULL) || !int(mask, 1, LAST[p.kind]) || !editOn(p.kind, mask) || p.max > 1e8 || (p.world && (!g.mode.creative || p.kind === 'ramp')) || (p.owner && p.owner.team !== a.team) || away(p, a) > 11) return false; if (!S.edit(p, mask, p.kind === 'ramp' && int(dir, 0, 3) ? dir : p.dir)) return false; a.char.play('build', { half: 'up', speed: 2.4, fade: .04 }); g.editFx(p); g.stat(a, 'edits'); if (g.server) g.app.pieceEdit(p); return true;
  },
  /** opens or shuts a door by hand. when that is not possible, the server tells everybody again how the door is */
  door(g, a, key, open) {
    const S = g.world.structures, p = S.pieces.get(String(key)), q = p?.gate; if (!q || p.dead) return false; if (!a.alive || a.downed || a.mode !== 'ground' || Math.hypot(q.cx - a.x, q.cz - a.z) > 3.2 || Math.abs(p.o.y - a.y) > 2 || !S.door(p, a, open === true)) { q.told = null; return false; }
    if (!a.load) a.char.play('build', { half: 'up', speed: 2.6, fade: .05, door: true }); return true;
  },
  /** id: the knocked teammate to lift onto the shoulders. 0: put them down */
  carry(g, a, id) { const T = g.team; if (!g.live) return false; if (id === 0) { const L = a.load; if (!L || L.how === 'down' || L.how === 'up' && L.t < CARRY.lift - .25 || !a.grounded) return false; T.put(a); return true; } const v = g.byId.get(id); if (!T.canLift(a, v)) return false; T.lift(a, v); return true; },
  /** the setting "Auto open doors" of a player */
  doors(g, a, on) { a.autoDoor = on === true; return true; },
  /** up: a whole piece is rebuilt in the next better material. otherwise a damaged one gets a quarter of its strength back */
  repair(g, a, key, up) {
    const S = g.world.structures, p = S.pieces.get(String(key)), inv = a.inv; if (!fit(a) || a.mode !== 'ground' || g.mode.nobuild || !g.live || !p || p.dead || p.world || !(p.kind in FULL) || p.owner?.team !== a.team || away(p, a) > 11 || a.clock < (a.mendAt || 0)) return false;
    const hurt = dented(p), mat = hurt ? p.mat : BETTER[p.mat], n = hurt ? MEND_COST : BUILD_COST; if (!hurt && (!up || !mat)) return false; if (!inv.infinite && inv.mats[mat] < n) return false; a.mendAt = a.clock + .3; a.char.play('build', { half: 'up', speed: 2.4, fade: .04 });
    g.mendFx(p, hurt ? null : mat); if (!g.auth) return true; inv.spend(mat, n); if (!inv.infinite) g.tally(a, 'spent', n); S.mend(p, hurt ? p.hp + p.max * MEND : p.hp, hurt ? null : mat); if (g.server) g.app.pieceMend(p); return true;
  },
  /** a trap on the piece somebody looks at, on the side they stand on */
  trap(g, a, key) {
    const p = g.world.structures.pieces.get(String(key)); if (!fit(a) || a.mode !== 'ground' || g.mode.nobuild || !g.live || !p || refuse(g, a, p) || away(p, a) > 9 || a.clock < (a.trapAt || 0) || (!a.inv.infinite && a.inv.traps < 1)) return false; a.trapAt = a.clock + .25; a.char.play('build', { half: 'up', speed: 2.1, fade: .04 }); audio.play('trap_set', { at: { x: p.o.x, y: p.o.y + 1, z: p.o.z }, vol: .9, range: 45 }); if (!g.auth) return true;
    a.inv.trap(); g.traps.add(p, sideOf(p, a), a); return true;
  },
  /** a marker for the own team. ref: the thing on the ground it stands on, see packRef in net/wire.js */
  ping(g, a, kind, x, y, z, ref) {
    if (!a.alive || !a.human || !Object.hasOwn(MARKS, kind) || ![x, y, z].every(Number.isFinite) || Math.abs(x) > 1500 || Math.abs(z) > 1500 || Math.abs(y) > 600 || a.clock < (a.pingAt || 0)) return false; a.pingAt = a.clock + .12; const v = [a, kind, x, y, z, typeof ref === 'string' ? ref.slice(0, 12) : 0]; if (a.local) g.ui.pinged?.(...v); if (g.server) for (const b of g.actors) if (b.human && b !== a && b.team === a.team && !b.gone) g.to(b).pinged(...v); return true;
  },
  /** creative and practice item menu, also that of an admin */
  give(g, a, type, id, r) { if (!(g.mode.creative || g.mode.practice || (a.local && g.power('gear'))) || !fit(a)) return -1; const it = type === 'weapon' && WEAPONS[id] ? weaponItem(id, int(r, 0, 4) ? r : 0) : CONSUMABLES[id] ? useItem(id, CONSUMABLES[id].stack) : null; if (!it) return -1; let i = a.inv.free(); if (i < 0) i = Math.max(0, a.inv.sel); a.inv.slots[i] = it; a.inv.touch(); a.switched(); if (a.inv.sel < 0) a.select(i); return i; },
};
