// Accounts: a name and a password, with progress of their own. When login.json is filled in they are kept online (net/cloud.js) and work on every device,
// otherwise in this browser. Without an account you play as a guest, and the first account you make takes that progress along.
import { save, online, own, setOwn, swap, adopt, forget, waiting, stale, keep, onSave, saveNow, joinPrefs } from './save.js';
import { merge, pack, tidy, unpack } from './progress.js';
import { Cloud, CloudError, readLogin } from './net/cloud.js';

const LIST = 'driftfall.accounts', V = 3, SOON = 5000, PAUSE = 45000, ROUNDS = 210000, low = s => s.toLowerCase(), text = () => JSON.stringify(own());
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
/** the accounts this browser knows: {id, name, salt, hash} for one kept here, {id, name, in} for one kept online that is logged in */
const list = () => { try { const l = JSON.parse(localStorage.getItem(LIST)); return Array.isArray(l) ? l.filter(a => a && typeof a.id === 'string' && typeof a.name === 'string') : []; } catch { return []; } }, write = l => { try { localStorage.setItem(LIST, JSON.stringify(l)); } catch { throw new Error('This browser does not keep anything: private window, or no room left'); } }, drop = id => write(list().filter(a => a.id !== id)), put = a => write([...list().filter(x => x.id !== a.id), a]);
/** a password is never stored, only something that it can be checked against */
async function hashOf(password, salt) { if (!globalThis.crypto?.subtle) throw new Error('Accounts need a secure page. Open the game with https'); const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ROUNDS }, k, 256)); }
const right = async (a, password) => !a.hash || await hashOf(password, a.salt) === a.hash, lock = async password => { const salt = random(16); return { salt, hash: await hashOf(password, salt) }; };
export const NAME = /^[A-Za-z0-9_]{3,14}$/, SHORTEST = 8;
const check = (name, password) => { if (!NAME.test(name)) throw new Error('A name has 3 to 14 letters, numbers or _'); if (password.length < SHORTEST) throw new Error(`A password has at least ${SHORTEST} characters`); if (password.length > 100) throw new Error('That password is too long'); if (low(password) === low(name)) throw new Error('The password must not be the name'); };

// ---------------------------------------------------------------- save code: the whole progress as text
const b64 = u => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, un64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const through = async (data, stream, most = Infinity) => { const w = stream.writable.getWriter(); w.write(data).catch(() => {}); w.close().catch(() => {}); const out = [], r = stream.readable.getReader(); let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { r.cancel().catch(() => {}); throw new Error('too long'); } out.push(value); } const all = new Uint8Array(n); let at = 0; for (const x of out) { all.set(x, at); at += x.length; } return all; };
export const makeCode = async p => 'DFSAVE.' + b64(await through(new TextEncoder().encode(pack(p)), new CompressionStream('deflate')));
export async function readCode(t) { const m = /DFSAVE\.([\w-]+)/.exec(String(t).replace(/\s+/g, '')); if (!m) throw new Error('That is not a save code. It starts with DFSAVE'); try { return unpack(new TextDecoder().decode(await through(un64(m[1]), new DecompressionStream('deflate'), 1e6))); } catch { throw new Error('This save code is damaged. Copy all of it'); } }

/** what is in an online copy: the profile, and the last times it was saved */
const opened = r => { try { const { revs, ...p } = JSON.parse(r.text); if (!Number.isFinite(p.xp) || !Number.isFinite(p.coins)) throw 0; return { p, revs: Array.isArray(revs) ? revs : [] }; } catch { throw new CloudError('bad'); } };

export class Accounts {
  /** app: the App. it tells whether a match is running and redraws the menus */
  constructor(app) { this.app = app; this.cloud = null; this.problem = null; this.state = ''; this.why = ''; this.at = 0; this.looked = 0; this.s = null; this.line = Promise.resolve(); }
  /** reads login.json. the menus wait for it, so that nobody makes an account in the wrong place */
  async read() {
    try { const r = await fetch(new URL('../login.json', import.meta.url), { cache: 'no-cache', signal: AbortSignal.timeout(6000) }); if (r.ok) { const c = readLogin(await r.text()); this.problem = c.problem; if (c.on) this.cloud = new Cloud(c.on); } } catch { /* no connection: tried again when the page is looked at next */ } if (this.problem) console.warn(this.problem);
  }
  /** fetches what other devices have saved, and from now on saves by itself */
  async start() {
    onSave(() => this.later()); addEventListener('pagehide', () => this.last()); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.unsent) this.sync(); } else if (Date.now() - this.looked > 60000) this.cloud ? this.sync(true) : this.me?.online && this.read().then(() => this.sync(true)); }); addEventListener('storage', e => { if (e.key === 'driftfall.now') this.moved(); });
    if (this.me?.online) await this.sync(true); else this.changed();
  }
  changed() { this.app.accountChanged?.(); }
  /** the account in use, or null for a guest */
  get me() { const id = save.acct.id; if (!id) return null; const a = list().find(x => x.id === id) || { id, name: save.name }; return { ...a, online: id[0] === 'c' }; }
  /** names of the accounts that are kept in this browser */
  get here() { return list().filter(a => a.id[0] === 'd').map(a => a.name); }
  get unsent() { return !!this.me?.online && text() !== save.acct.base; }
  /** one line for the menus: [text, kind] */
  get status() {
    const me = this.me; if (online()) return ['This game server keeps your progress', 'ok']; if (!me) return ['Not saved in an account', 'off']; if (!me.online) return ['Saved on this device', 'ok']; if (this.state === 'busy') return ['Saving online', 'wait']; if (this.state === 'gone' || !me.in) return ['Log in again to save online', 'bad']; if (this.state === 'net' || !this.cloud) return ['No connection. Saved on this device for now', 'bad']; if (this.state === 'full') return ['Online storage is full for today. Saved on this device for now', 'bad']; if (this.state && this.state !== 'ok') return [this.why, 'bad']; return this.unsent ? ['Saved online in a moment', 'wait'] : ['Saved online', 'ok'];
  }
  /** another tab logged in or out: this one follows as soon as no match is running */
  moved() { clearTimeout(this.follow); if (stale()) this.app.game ? this.follow = setTimeout(() => this.moved(), 3000) : location.reload(); }

  // ---------------------------------------------------------------- in and out
  begin(s, name) { this.s = s; put({ id: 'c' + s.uid, name, in: true }); this.state = ''; return 'c' + s.uid; }
  /** makes an account out of what the guest has reached so far */
  async create(name, password) {
    check(name, password); if (this.me) throw new Error('Log out first'); if (this.cloud) { const s = await this.cloud.register(name, password), id = this.begin(s, name); this.first(id, name); await this.sync(); return; }
    if (this.here.some(n => low(n) === low(name))) throw new CloudError('taken'); const a = { id: 'd' + random(8), name, ...await lock(password) }; put(a); try { this.first(a.id, name); } catch (e) { drop(a.id); throw e; } this.changed();
  }
  first(id, name) { adopt(id); const p = own(); if (p.name === 'You') setOwn({ ...p, name }); }
  async login(name, password) {
    if (this.me) throw new Error('Log out first'); if (!name || !password) throw new Error('Enter the name and the password'); const a = list().find(x => x.hash && low(x.name) === low(name)); if (a && await right(a, password)) { swap(a.id); this.state = ''; this.changed(); return; } if (!this.cloud) throw new CloudError('wrong'); if (!NAME.test(name)) throw new CloudError('wrong');
    const s = await this.cloud.login(name, password); const id = 'c' + s.uid, left = waiting(id); let r; try { r = await this.cloud.load(s); if (r) opened(r); } catch (e) { if (!left || !['owner', 'net', 'full'].includes(e.code)) { await this.cloud.leave(); throw e; } /* the progress that waits here can be played on with, and is joined later */ } if (this.me) return; swap(id); this.begin(s, name); if (!left) save.acct.base = r ? text() : null; if (r) this.take(r); this.at = 0; this.looked = Date.now(); await this.sync();
  }
  /** the session has ended (new password on another device): the same account again, with everything that is here */
  async again(password) { const me = this.me, s = await this.cloud.login(me.name, password); if ('c' + s.uid !== me.id) throw new CloudError('wrong'); this.begin(s, me.name); await this.sync(true); }
  /** @returns {Promise<boolean>} true when everything is saved where it belongs. if not, the rest waits in this browser for the next login */
  async logout() { const me = this.me; if (!me) return true; if (me.online) await this.sync(); const left = this.unsent; swap(''); if (me.online) { drop(me.id); if (!left) forget(me.id); await this.cloud?.leave(); } this.s = null; this.state = ''; this.changed(); return !left; }
  async password(old, neu) { const me = this.me; check(me.name, neu); if (me.online) { this.need(); this.begin(await this.cloud.password(me.name, old, neu), me.name); this.changed(); return; } if (!await right(me, old)) throw new Error('The old password is not right'); put({ id: me.id, name: me.name, ...await lock(neu) }); }
  /** the account and its progress are gone for good, also online. the guest's progress comes back */
  async remove(password) { const me = this.me; if (me.online) { this.need(); await this.line; await this.cloud.remove(me.name, password); } else if (!await right(me, password)) throw new CloudError('wrong'); swap(''); drop(me.id); forget(me.id); this.s = null; this.state = ''; this.changed(); }
  /** an account of this browser moves online. if the player already has the same one there, both are joined */
  async moveOnline(password) { const me = this.me; this.need(); if (!await right(me, password)) throw new CloudError('wrong'); let s; try { s = await this.cloud.register(me.name, password); } catch (e) { if (e.code !== 'taken') throw e; try { s = await this.cloud.login(me.name, password); } catch (x) { throw x.code === 'wrong' ? new Error('Somebody else has this name online. Make a new account there and bring your progress with a save code') : x; } } adopt(this.begin(s, me.name)); drop(me.id); await this.sync(); }
  need() { if (!this.cloud) throw new CloudError('net'); }
  code() { return makeCode(own()); }
  /** replaces the progress in use by that of a save code */
  async useCode(t) { const p = await readCode(t); setOwn(p); this.later(); this.changed(); }

  // ---------------------------------------------------------------- keeping the online copy up to date
  later(wait = SOON) { if (this.timer || !this.cloud || !this.me?.online) return; this.timer = setTimeout(() => { this.timer = 0; if (this.app.game || Date.now() - this.at < PAUSE) this.later(this.app.game ? 10000 : PAUSE - Date.now() + this.at + 50); else if (this.unsent) this.sync(); }, wait); }
  /** sends what is new. look: also asks whether another device has saved something. one after the other, never two at once */
  sync(look = false) { return this.line = this.line.then(() => this.round(look)).catch(e => { console.warn('account', e); this.state = e.code || 'bad'; this.why = e.message; }).then(() => this.changed()); }
  async round(look) {
    const me = this.me, C = this.cloud; if (!me?.online || !C || this.app.game || stale()) return; if (!me.in) { this.state = 'gone'; return; } const s = this.s && 'c' + this.s.uid === me.id ? this.s : this.s = { uid: me.id.slice(1) }, still = () => save.acct.id === me.id && !stale() && !this.app.game; this.state = 'busy'; this.changed();
    try {
      for (let i = 0; i < 5; i++) {
        const a = save.acct; if (look || a.time === null || a.sent.length) { const r = await C.load(s); if (!still()) return; this.looked = Date.now(); if (r) this.take(r); else { a.time = a.base = null; a.revs = []; } look = false; }
        const p = own(), t = JSON.stringify(p); if (t === a.base) break; const rev = random(6), revs = [...a.revs, rev].slice(-40); a.sent = [...a.sent, { rev, text: t }].slice(-3); keep();   // remembered first: if the answer gets lost, the next look still finds out that it arrived
        try { const time = await C.store(s, me.name, V, JSON.stringify({ ...p, revs }), a.time); Object.assign(a, { time, base: t, revs, sent: [] }); this.at = Date.now(); if (save.acct === a) keep(); break; } catch (e) { if (e.code !== 'conflict') throw e; if (!still()) return; look = true; }
      }
      this.state = 'ok';
    } catch (e) { this.state = e.code || 'bad'; this.why = e.message; if (e.code === 'net' || e.code === 'full') { this.at = Date.now() + (e.code === 'full' ? 6e5 : 0); this.later(); } else if (!e.code) console.warn('account', e); }
    finally { if (this.state === 'busy') this.state = ''; if (this.state === 'ok' && this.unsent) this.later(); }
  }
  /** the own points for the leaderboard that is kept online */
  score(night, points, rows) { return this.line = this.line.then(async () => { const me = this.me, C = this.cloud; if (!C || !me?.online || !me.in || stale()) return; const s = this.s && 'c' + this.s.uid === me.id ? this.s : this.s = { uid: me.id.slice(1) }; await C.score(s, night, points, rows); }).catch(e => console.warn('leaderboard', e.message)); }
  /** something in Firebase that is not the progress, in the player's name (the friends list) */
  async social(f) { const me = this.me, C = this.cloud; if (!C || !me?.online || !me.in || stale()) throw new CloudError('gone'); const s = this.s && 'c' + this.s.uid === me.id ? this.s : this.s = { uid: me.id.slice(1) }; return f(C, s, me); }
  /** takes over the online copy r. what this device has played since both last agreed is added to it, once */
  take(r) {
    const a = save.acct, { p, revs } = opened(r); if (r.time === a.time) return; const came = a.sent.findLast(x => revs.includes(x.rev)); if (came) a.base = came.text;
    if (text() === a.base) { setOwn({ ...tidy(p), prefs: p.prefs }); a.base = p.prefs ? text() : JSON.stringify({ ...own(), prefs: undefined }); /* an account from before settings were kept: those of this computer go into it */ } else { const b = a.base && JSON.parse(a.base), m = own(); setOwn({ ...merge(b, m, p), prefs: joinPrefs(b?.prefs, m.prefs, p.prefs) }); a.base = JSON.stringify(p); } a.time = r.time; a.revs = revs; a.sent = []; keep();
  }
  /** the page is closing: one last try, which the browser finishes by itself. what does not get through is sent next time */
  last() { saveNow(); const a = save.acct, s = this.s, me = this.me; if (!me?.online || !this.cloud || !s?.token || s.until - Date.now() < 65000 || this.state === 'busy' || a.time === null || a.sent.length || stale() || !this.unsent) return; const p = own(), t = JSON.stringify(p), rev = random(6), revs = [...a.revs, rev].slice(-40), body = JSON.stringify({ ...p, revs }); if (new TextEncoder().encode(JSON.stringify(body)).length > 58000) return; a.sent = [{ rev, text: t }]; keep(); this.cloud.store(s, me.name, V, body, a.time, true).then(time => { Object.assign(a, { time, base: t, revs, sent: [] }); if (save.acct === a) keep(); }, () => {}); }
}
