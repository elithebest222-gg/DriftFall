// Five item slots, ammo pools, building materials and traps for one actor.
import { AMMO, CONSUMABLES, MATERIALS, MAT_MAX, RARITY, TRAPS, WEAPONS } from './config.js';

export const itemDef = it => it && (it.type === 'weapon' ? WEAPONS[it.id] : it.type === 'item' ? CONSUMABLES[it.id] : it.type === 'ammo' ? AMMO[it.id] : it.type === 'trap' ? TRAPS[it.id] : MATERIALS[it.id]);
export const itemRarity = it => it.type === 'weapon' ? it.rarity || 0 : it.type === 'item' ? CONSUMABLES[it.id].rarity : it.type === 'trap' ? TRAPS[it.id].rarity : 0;
/** goes into its own pool instead of a slot, and is picked up by walking over it */
export const loose = it => it.type === 'ammo' || it.type === 'mat' || it.type === 'trap';
export const itemColor = it => it.type === 'ammo' ? AMMO[it.id].color : it.type === 'mat' ? MATERIALS[it.id].color : RARITY[itemRarity(it)].color;
export const weaponStats = it => { const w = WEAPONS[it.id], r = RARITY[it.rarity || 0]; return { dmg: w.dmg * r.mul, reload: w.reload / (1 + (r.mul - 1) * .8) }; };

export class Inventory {
  /** max: how much of each material fits in */
  constructor(infinite = false, max = MAT_MAX) { this.infinite = infinite; this.max = max; this.rev = 0; this.clear(); }
  /** the revision tells the network layer that something changed */
  touch() { this.rev++; }
  clear() { this.slots = [null, null, null, null, null]; this.sel = -1; this.ammo = { light: 0, medium: 0, heavy: 0, shells: 0, rockets: 0 }; this.mats = { wood: 0, stone: 0, metal: 0 }; this.traps = 0; this.last = 0; this.touch(); }
  current() { return this.sel < 0 ? null : this.slots[this.sel]; }
  select(i) { if (i >= 0 && !this.slots[i]) return false; if (i === this.sel) return false; if (this.sel >= 0) this.last = this.sel; this.sel = i; this.touch(); return true; }
  cycle(d) { for (let k = 1; k <= 6; k++) { const i = ((this.sel + 1 + d * k) % 6 + 6) % 6 - 1; if (i < 0 || this.slots[i]) return this.select(i); } return false; }
  free() { return this.slots.indexOf(null); }
  /** adds as much as fits. returns {taken, swapped}: the number of units taken and an item that had to be put down */
  add(it, swap) {
    this.touch(); if (it.type === 'ammo') { const n = Math.min(it.n, AMMO[it.id].max - this.ammo[it.id]); this.ammo[it.id] += n; return { taken: n }; } if (it.type === 'mat') { const n = Math.min(it.n, this.max - this.mats[it.id]); this.mats[it.id] += n; return { taken: n }; } if (it.type === 'trap') { const n = Math.min(it.n, TRAPS[it.id].max - this.traps); this.traps += n; return { taken: n }; }
    if (it.type === 'item') { const c = CONSUMABLES[it.id]; let left = it.n; for (const s of this.slots) if (s?.type === 'item' && s.id === it.id && s.n < c.stack) { const n = Math.min(left, c.stack - s.n); s.n += n; left -= n; } if (left) { const f = this.free(); if (f >= 0) { this.slots[f] = { ...it, n: left }; left = 0; } } if (left < it.n) return { taken: it.n - left }; }
    else { const f = this.free(); if (f >= 0) { this.slots[f] = { ...it }; return { taken: 1, slot: f }; } }
    if (!swap || this.sel < 0) return { taken: 0 }; const old = this.slots[this.sel]; this.slots[this.sel] = { ...it }; return { taken: it.n || 1, swapped: old, slot: this.sel };
  }
  remove(i) { this.touch(); const it = this.slots[i]; this.slots[i] = null; if (this.sel === i) this.sel = -1; return it; }
  /** how many there are of something: a slot, or a pool written as 'ammo:light', 'mat:wood' or 'trap:spikes' */
  count(i) { if (typeof i === 'number') { const it = this.slots[i]; return !it ? 0 : it.type === 'weapon' ? 1 : it.n; } const [t, id] = String(i).split(':'), P = t === 'ammo' ? this.ammo : t === 'mat' ? this.mats : t === 'trap' ? { spikes: this.traps } : {}; return !this.infinite && Object.hasOwn(P, id) ? P[id] : 0; }
  /** takes n of it out, to put them down */
  part(i, n) { const all = this.count(i); if (!(n > 0 && n <= all)) return null; if (typeof i === 'number') { if (n === all) return this.remove(i); this.touch(); this.slots[i].n -= n; return { ...this.slots[i], n }; } const [t, id] = i.split(':'); this.touch(); if (t === 'trap') this.traps -= n; else this[t === 'ammo' ? 'ammo' : 'mats'][id] -= n; return { type: t, id, n }; }
  use(i) { const it = this.slots[i]; if (!it || this.infinite) return; this.touch(); if (--it.n <= 0) this.remove(i); }
  swap(a, b) { this.touch(); const s = this.slots; [s[a], s[b]] = [s[b], s[a]]; if (this.sel === a) this.sel = b; else if (this.sel === b) this.sel = a; if (this.sel >= 0 && !s[this.sel]) this.sel = -1; }
  spend(mat, n) { if (this.infinite) return true; if (this.mats[mat] < n) return false; this.touch(); this.mats[mat] -= n; return true; }
  /** takes a trap out of the bag */
  trap() { if (this.infinite) return true; if (this.traps < 1) return false; this.touch(); this.traps--; return true; }
  /** 'air' is everywhere: that gun only has to be pumped up again */
  reserve(id) { return this.infinite || id === 'air' ? 999 : this.ammo[id]; }
  takeAmmo(id, n) { if (this.infinite || id === 'air') return n; this.touch(); const k = Math.min(n, this.ammo[id]); this.ammo[id] -= k; return k; }
  /** what a slot says: all the rounds there are for a gun, in it and in the bag, or how many of a thing */
  total(it) { if (it.type !== 'weapon') return it.n; const k = WEAPONS[it.id].ammo; return k === 'air' ? it.mag : this.infinite ? '∞' : it.mag + this.ammo[k]; }
  /** everything worth dropping when eliminated */
  contents() { const o = this.slots.filter(Boolean); if (!this.infinite) { for (const k in this.ammo) if (this.ammo[k] > 0) o.push({ type: 'ammo', id: k, n: this.ammo[k] }); for (const k in this.mats) if (this.mats[k] > 0) o.push({ type: 'mat', id: k, n: this.mats[k] }); if (this.traps > 0) o.push({ type: 'trap', id: 'spikes', n: this.traps }); } return o; }
}
