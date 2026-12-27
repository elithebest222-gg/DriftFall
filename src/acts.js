// Every deliberate action a player can take apart from moving and shooting. Offline they run directly; online the client predicts
// some of them and the server runs the same functions again, so each one checks its input as if it came from a stranger.
import { BUILD_COST, CONSUMABLES, EMOTES, MATERIALS, WEAPONS } from './config.js';
import { FULL, LAST, shapeOf } from './shapes.js';
import { useItem, weaponItem } from './loot.js';

const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, fit = a => a.alive && !a.downed;
export const ACTS = {
  select(g, a, i) { if (!fit(a) || !int(i, -1, 4) || (a.mode !== 'ground' && a.mode !== 'swim')) return false; g.builder?.a === a && g.builder.stop(); if (a.inv.sel === i && i >= 0) i = -1; if (a.building) { a.building = false; a.refit(); } return a.select(i); },
  drop(g, a, i) { if (!fit(a) || !int(i, 0, 4) || a.mode !== 'ground') return false; const it = a.inv.slots[i]; if (!it) return false; if (!g.auth) return true; a.inv.remove(i); g.loot.toss(a, it); a.switched(); return true; },
  swap(g, a, i, j) { if (!a.alive || !int(i, 0, 4) || !int(j, 0, 4) || i === j) return false; a.inv.swap(i, j); a.refit(); return true; },
  emote(g, a, id) { if (!fit(a) || !EMOTES[id] || !a.emotes.includes(id)) return false; g.builder?.a === a && g.builder.stop(); if (!a.startEmote(id)) return false; if (g.auth) g.onEmote(a); return true; },
  stopuse(g, a) { if (a.use) { a.use = null; a.char.s.use = null; } return true; },
  /** build mode on or off: changes what is in the hands */
  mode(g, a, on) { if (!fit(a) || a.mode !== 'ground' || (on && g.mode.nobuild)) return false; if (on && !a.building) { a.cancel(); a.building = true; a.refit(); a.sound('equip', .4); } else if (!on && a.building) { a.building = false; a.refit(); } return true; },
  build(g, a, kind, i, L, j, ax, dir, mat) {
    if (!fit(a) || a.mode !== 'ground' || g.mode.nobuild || !(kind in FULL) || !int(i, -130, 130) || !int(j, -130, 130) || !int(L, -3, 40) || !int(ax, 0, 1) || !int(dir, 0, 3) || !MATERIALS[mat] || !g.live) return null; if (a.clock < (a.buildAt || 0)) return null; if (Math.hypot(i * 4 + 2 - a.x, L * 3.2 + 1.6 - a.y - .8, j * 4 + 2 - a.z) > 14) return null; const inv = a.inv; if (!inv.infinite && inv.mats[mat] < BUILD_COST) return null;
    const S = g.world.structures, p = S.place(kind, i, L, j, ax, dir, mat, a); if (!p) return null; a.buildAt = a.clock + .035; inv.spend(mat, BUILD_COST); g.buildFx(p, mat); a.char.play('build', { half: 'up', speed: 2.1, fade: .04 }); if (a.human && g.auth) { g.tally(a, 'builds'); g.stat(a, 'builds'); g.award(a, 'build'); g.app.pieceNew?.(p); } else if (g.server) g.app.pieceNew(p); return p;
  },
  /** hold the edit pose, visible to everyone */
  editing(g, a, on) { if (on && fit(a)) a.char.play('trace', { half: 'up', loop: true, fade: .12 }); else if (a.char.one.up?.name === 'trace') a.char.stop('up'); return true; },
  /** mask: one of the shapes in shapes.js. dir: which way a ramp faces after the edit */
  edit(g, a, key, mask, dir) {
    const S = g.world.structures, p = S.pieces.get(String(key)); if (!fit(a) || !p || p.dead || !(p.kind in FULL) || !int(mask, 1, LAST[p.kind]) || !shapeOf(p.kind, mask) || (p.world && (!g.mode.creative || p.kind === 'ramp')) || (p.owner && p.owner.team !== a.team) || Math.hypot(p.o.x - a.x, p.o.y - a.y, p.o.z - a.z) > 11) return false; if (!S.edit(p, mask, p.kind === 'ramp' && int(dir, 0, 3) ? dir : p.dir)) return false; a.char.play('build', { half: 'up', speed: 2.4, fade: .04 }); g.editFx(p); g.stat(a, 'edits'); if (g.server) g.app.pieceEdit(p); return true;
  },
  /** creative and practice item menu, also that of an admin */
  give(g, a, type, id, r) { if (!(g.mode.creative || g.mode.practice || (a.local && g.power('gear'))) || !fit(a)) return -1; const it = type === 'weapon' && WEAPONS[id] ? weaponItem(id, int(r, 0, 4) ? r : 0) : CONSUMABLES[id] ? useItem(id, CONSUMABLES[id].stack) : null; if (!it) return -1; let i = a.inv.free(); if (i < 0) i = Math.max(0, a.inv.sel); a.inv.slots[i] = it; a.inv.touch(); a.switched(); if (a.inv.sel < 0) a.select(i); return i; },
};
