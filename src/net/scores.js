// The list behind the leaderboard of the tournaments: who has how many points today. The same in a browser (board.js) and on a game server (hub.js).
// Nobody can check what another browser says. Only possible numbers get in, points never go down, and prizes do not depend on this list.
import { COSMETICS, MODES } from '../config.js';
import { CUPS, cupMode, worth } from '../cups.js';
import { nightOf } from '../shop.js';
import { cleanName } from './wire.js';

/** how long somebody counts as playing after their last news, and how many entries are kept */
export const FRESH = 15 * 60000, MOST = 400, whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
/** one entry: {id, name, skin, cup, night, pts, e: eliminations, w: victories, n: matches, live, t: time of the last news}. null when it cannot be true */
export function cleanRow(r, now = Date.now()) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^[\w-]{6,40}$/.test(r.id) || !CUPS.includes(r.cup) || !Number.isFinite(r.t)) return null; const m = MODES[cupMode(r.cup)], { id, cup, night, pts, e, w, n } = r;
  if (!Number.isInteger(night) || Math.abs(night - nightOf(now)) > 1 || !whole(n, 1, m.cup) || !whole(w, 0, n) || !whole(e, 0, n * (m.lives ? 99 : m.players - 1)) || !whole(pts, 0, 99999)) return null; const place = pts - e * m.point; if (place < w * worth(m, 1) || place > n * worth(m, 1)) return null;
  return { id, name: cleanName(r.name), skin: typeof r.skin === 'string' && Object.hasOwn(COSMETICS.outfit, r.skin) ? r.skin : 'ranger', cup, night, pts, e, w, n, live: r.live === true, t: Math.max(now - 3 * 864e5, Math.min(now + 60000, Math.round(r.t))) };
}
const same = (a, b) => ['name', 'skin', 'pts', 'e', 'w', 'n', 'live', 't'].every(k => a[k] === b[k]);
/** the list itself, the same in a browser and on a server */
export class Board {
  constructor(rows = []) { this.map = new Map(); this.put(rows); }
  /** takes news in and returns what was new. the best cup of the day counts, name and looks are the latest */
  put(rows) {
    const out = []; for (const x of Array.isArray(rows) ? rows.slice(0, MOST) : []) { const c = cleanRow(x); if (!c) continue; const k = `${c.night}:${c.cup}:${c.id}`, h = this.map.get(k); let r = c; if (h) { const late = c.t >= h.t ? c : h, top = c.pts > h.pts || (c.pts === h.pts && late === c) ? c : h; r = { ...top, name: late.name, skin: late.skin, live: late.live, t: late.t }; if (same(r, h)) continue; } this.map.set(k, r); out.push(r); }
    if (out.length) this.tidy(); return out;
  }
  tidy() { const n = nightOf(); for (const [k, r] of this.map) if (r.night < n - 1) this.map.delete(k); if (this.map.size > MOST) for (const [k] of [...this.map].sort((a, b) => a[1].night - b[1].night || a[1].pts - b[1].pts).slice(0, this.map.size - MOST)) this.map.delete(k); }
  get rows() { return [...this.map.values()]; }
  /** the table of one cup, or of all cups of the day together (cup null): the best result in each is added up */
  list(cup = null, night = nightOf()) {
    const by = new Map(), now = Date.now(); for (const r of this.map.values()) { if (r.night !== night || (cup && r.cup !== cup)) continue; const live = r.live && now - r.t < FRESH && r, h = by.get(r.id); if (!h) by.set(r.id, { ...r, cups: 1, live }); else { const late = r.t > h.t ? r : h; by.set(r.id, { ...h, pts: h.pts + r.pts, e: h.e + r.e, w: h.w + r.w, n: h.n + r.n, cups: h.cups + 1, live: live && (!h.live || live.t > h.live.t) ? live : h.live, name: late.name, skin: late.skin, t: late.t }); } }
    return [...by.values()].sort((a, b) => b.pts - a.pts || b.w - a.w || b.e - a.e || a.t - b.t).map((r, i) => ({ ...r, rank: i + 1 }));
  }
}
