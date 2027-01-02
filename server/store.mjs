// Accounts on disk. A player is known by a random token that only their browser has; the server keeps a hash of it.
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import * as P from '../src/progress.js'; import { readFlag } from '../src/banners.js';
import { COSMETICS } from '../src/config.js'; import { tokenRules } from '../src/token.js';
import { Board } from '../src/net/scores.js';
import { cleanName } from '../src/net/wire.js';

const hash = t => createHash('sha256').update(t).digest('base64url');
/** what a client may ask to change, with the shape of its arguments. everything else is refused */
const ACTIONS = { buy: ['s', 's'], claimQuest: ['s'], claimMilestone: ['s'], claimPass: [], claimRoad: [] };
export class Store {
  constructor(dir) { this.file = join(dir, 'accounts.json'); this.board = new Board(); this.map = new Map(); this.byUid = new Map(); mkdirSync(dir, { recursive: true }); if (existsSync(this.file)) { try { const old = Date.now() - 30 * 864e5, J = JSON.parse(readFileSync(this.file, 'utf8')); this.board.put(J.board); for (const a of J.accounts) if (a.at > old || a.profile.xp > 0) this.keep({ ...a, profile: P.migrate(a.profile) }); } catch (e) { const bad = this.file + '.damaged-' + Date.now(); renameSync(this.file, bad); console.error(`accounts.json could not be read (${e.message}). It was kept as ${bad}`); } } this.dirty = false; this.timer = null; }
  keep(a) { this.map.set(a.key, a); this.byUid.set(a.uid, a); return a; }
  /** finds the account behind a token or opens a new one. returns [account, token] */
  open(token) { if (typeof token === 'string' && token.length > 20 && token.length < 100) { const a = this.map.get(hash(token)); if (a) { a.at = Date.now(); this.touch(); return [a, token]; } } const t = randomBytes(24).toString('base64url'), a = this.keep({ key: hash(t), uid: randomBytes(6).toString('hex'), at: Date.now(), profile: P.freshProfile() }); P.unlocks(a.profile); this.touch(); return [a, t]; }
  touch() { this.dirty = true; this.timer ??= setTimeout(() => { this.timer = null; this.save(); }, 2000); }
  /** written to a second file first, so a crash can never leave half an accounts file */
  save() { if (!this.dirty) return; this.dirty = false; const t = this.file + '.tmp'; writeFileSync(t, JSON.stringify({ v: 1, accounts: [...this.map.values()], board: this.board.rows })); renameSync(t, this.file); }
  // ---------------------------------------------------------------- changes to a profile. the rules are the ones in src/progress.js
  dress(a, m) {
    const p = a.profile; if (m.name !== undefined) { const n = cleanName(m.name); if (n !== 'You') p.name = n; } if (p.name === 'You') p.name = 'Drifter ' + (1000 + Math.floor(Math.random() * 9000));   // nobody chose a name yet: others need something to call them
    if (m.look && typeof m.look === 'object') for (const s in p.look) if (s === 'banner' ? readFlag(m.look[s]) : typeof m.look[s] === 'string' && P.owns(p, s, m.look[s])) p.look[s] = m.look[s]; if (Array.isArray(m.emotes)) { const e = [...new Set(m.emotes.filter(x => typeof x === 'string' && P.owns(p, 'emote', x)))].slice(0, 8); if (e.length) p.emotes = e; }
    if (Array.isArray(m.fav)) p.fav = m.fav.filter(x => typeof x === 'string' && x.length < 40 && COSMETICS[x.split(':')[0]]?.[x.split(':')[1]]).slice(0, 200); this.touch();
  }
  act(a, name, args) { const shape = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null; if (!shape || !Array.isArray(args) || shape.some((_, i) => typeof args[i] !== 'string' || args[i].length > 40)) return null; const r = P[name](a.profile, ...args.slice(0, shape.length)); if (r) { P.unlocks(a.profile); this.touch(); } return r || null; }
  stats(uid, s) { const a = this.byUid.get(uid); if (!a) return; for (const k in s) P.bump(a.profile, k, s[k]); P.unlocks(a.profile); this.touch(); }
  token(uid, match) { const a = this.byUid.get(uid), t = a && P.bookToken(a.profile, match, tokenRules().days); if (t) this.touch(); return t || 0; }
  find(uid, match, kind, r) { const a = this.byUid.get(uid), f = a && P.bookFind(a.profile, match, kind, r); if (f) this.touch(); return f || null; }
  /** a finished tournament */
  cup(uid, rec) { const a = this.byUid.get(uid); if (!a) return null; const b = P.bookCup(a.profile, rec); this.touch(); return b; }
  /** a finished match. the id of the match makes a second booking impossible */
  book(uid, rec, coins) { const a = this.byUid.get(uid); if (!a) return null; const b = P.bookMatch(a.profile, rec, coins); this.touch(); return b; }
}
