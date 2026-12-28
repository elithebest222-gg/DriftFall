// Friends: players with an online account, added by their account name. The list and the requests are kept in Firebase (net/cloud.js, firestore.rules), so they follow the account
// to every device and arrive also when the other player is away. Who is online, joining and inviting go straight from browser to browser (net/mesh.js): each logged-in player
// answers at an address made from the account, and only to somebody who knows the key of that friendship.
import { save } from './save.js';
import { myName } from './net/board.js';
import { newCode } from './net/hub.js';
import { Wire } from './net/mesh.js';
import { cleanLook } from './net/wire.js';
import { NAME } from './accounts.js';

export const MOST = 50;
const PLACE = 'friend-', INVITE = 120000, OPEN = 15000, AWAY = 120000, CODE = /^\w{4,8}$/;
const wait = ms => new Promise(r => setTimeout(r, ms));

export class Friends {
  constructor(app) { this.app = app; this.sign = this.mesh = null; this.busy = false; this.watched = 0; this.reset(''); setInterval(() => this.tick(), 1000); addEventListener('pagehide', () => this.drop()); }
  /** another account, or none: nothing of the one before stays */
  reset(uid) { this.drop(); this.uid = uid; this.all = null; this.seen = new Map(); this.told = new Set(); this.claimed = false; this.loading = null; this.error = ''; this.read = this.polled = this.next = 0; }

  /** why there is no list, or '' when there is one */
  get blocked() { const A = this.app.accounts, me = A.me; return !A.cloud ? 'setup' : !me ? 'guest' : !me.online ? 'local' : !me.in ? 'gone' : ''; }
  get list() { return (this.all || []).filter(f => f.state !== 'asked'); }
  get asks() { return (this.all || []).filter(f => f.state === 'asked'); }
  find(uid) { return this.all?.find(f => f.uid === uid); }
  status(uid) { return this.seen.get(uid) || {}; }
  invited(uid) { const s = this.status(uid); return s.invite && s.until > Date.now() ? s.invite : ''; }
  /** requests and invitations that wait for an answer */
  get news() { return this.asks.length + this.list.filter(f => this.invited(f.uid)).length; }
  say(text) { this.app.game ? this.app.ui.toast(text) : this.app.net.say(text); }
  changed() { this.app.social?.renew(); }

  // ---------------------------------------------------------------- the list, from Firebase
  tick() {
    const uid = this.blocked ? '' : this.app.accounts.me.id.slice(1); if (uid !== this.uid) this.reset(uid); if (!uid) return;
    const now = Date.now(), look = now < this.watched; this.reach(now);
    if (this.app.game || document.hidden) return; if (now - this.read >= (look ? OPEN : AWAY)) this.refresh(); else if (look && now - this.polled >= 8000) this.poll();
  }
  /** the friends tab is open */
  watch() { if (Date.now() >= this.watched) this.read = Math.min(this.read, Date.now() - OPEN); this.watched = Date.now() + 1500; }
  refresh() {
    return this.loading ??= (async () => {
      const uid = this.uid; this.read = Date.now();
      try {
        const all = await this.app.accounts.social(async (C, s, me) => { if (!this.claimed) { await C.claim(s, me.name); this.claimed = true; } return C.friends(s); }); if (uid !== this.uid) return;
        for (const f of all) {
          if (f.state === 'asked' && !this.told.has(f.uid)) { this.told.add(f.uid); this.say(`${f.name} wants to be your friend. Open Party, then Friends`); }
          if (f.state === 'friends' && this.find(f.uid)?.state === 'sent') this.say(`${f.name} is now your friend`);
        }
        this.all = all; this.error = ''; this.changed(); this.poll();
      } catch (e) { if (uid === this.uid) { this.error = e.message; this.changed(); } console.warn('friends', e.message); } finally { this.loading = null; }
    })();
  }

  // ---------------------------------------------------------------- being reachable
  reach(now) {
    const N = this.app.net, mesh = N.rooms?.mesh || null; if (mesh !== this.mesh) { this.drop(); this.mesh = mesh; this.next = 0; }
    if (!mesh?.peer || !N.ready) return;
    if (!this.sign) { if (!this.busy && now >= this.next) this.open(mesh, this.uid); }
    else if (this.sign.destroyed) this.drop(); else if (this.sign.disconnected) { try { this.sign.reconnect(); } catch { /* tried again */ } }
  }
  async open(mesh, uid) {
    this.busy = true; try {
      const sign = await mesh.claim(PLACE + uid); if (this.mesh !== mesh || this.uid !== uid || mesh.dead) { sign?.destroy(); return; }
      if (!sign) { this.next = Date.now() + 20000; return; }   // open in another tab
      this.sign = sign; sign.on('connection', c => this.serve(c)); sign.on('error', () => { /* one connection failed; a lost broker shows as disconnected */ });
    } catch { this.next = Date.now() + 15000; } finally { this.busy = false; }
  }
  drop() { const s = this.sign; this.sign = null; s?.destroy(); }
  serve(c) {
    const w = new Wire(c), late = setTimeout(() => w.kill(), 10000); w.onclose = () => clearTimeout(late);
    w.onmessage = async s => { w.onmessage = null; let m; try { m = s.length < 600 && JSON.parse(s); } catch { m = null; } const a = m && await this.answer(m); if (!a) { w.kill(); return; } w.send(JSON.stringify(a)); };
  }
  async answer(m) {
    if (m.t !== 'friend' || typeof m.tag !== 'string') return null; const f = this.find(m.tag);
    if (f?.state !== 'friends' || f.key !== m.key) { this.read = Math.min(this.read, Date.now() - OPEN); return null; }   // perhaps accepted a moment ago: look again soon
    const st = { ...this.status(f.uid), on: true, outfit: cleanLook({ outfit: m.outfit }).outfit };
    if (m.op === 'invite' && CODE.test(m.code)) { Object.assign(st, { invite: m.code, until: Date.now() + INVITE }); this.say(`${f.name} invites you. Open Party, then Friends`); }
    this.seen.set(f.uid, st); this.changed();
    const N = this.app.net; let party = N.party?.code || '';
    if (m.op === 'join' && !party && !this.app.game && N.ready) { N.squad('create'); for (let i = 0; i < 20 && !N.party?.code; i++) await wait(100); party = N.party?.code || ''; }
    return { s: 'yes', name: myName(), outfit: save.look.outfit, party, busy: !!this.app.game };
  }
  /** @returns their answer, or null when they cannot be reached */
  async ask(f, op, more = {}) {
    const mesh = this.mesh; if (!mesh?.peer) return null;
    try { const a = await mesh.ask(PLACE + f.uid, { t: 'friend', op, tag: this.uid, key: f.key, outfit: save.look.outfit, ...more }); return a?.s === 'yes' ? a : null; } catch { return null; }
  }
  poll() {
    if (!this.mesh?.peer || Date.now() >= this.watched) return; this.polled = Date.now();
    for (const f of this.list) if (f.state === 'friends') this.ask(f, 'hi').then(a => { if (this.find(f.uid) !== f) return; const old = this.status(f.uid); this.seen.set(f.uid, a ? { ...old, on: true, outfit: cleanLook({ outfit: a.outfit }).outfit, busy: a.busy === true, party: CODE.test(a.party) ? a.party : '' } : { ...old, on: false }); this.changed(); });
  }

  // ---------------------------------------------------------------- what the player does
  /** changes in Firebase, then the list as it is there */
  async change(f) { try { await this.app.accounts.social(f); } catch (e) { this.say(e.message); return false; } await this.loading; await this.refresh(); return true; }
  async add(name) {
    name = String(name || '').trim(); if (!name || this.blocked) return false; const me = this.app.accounts.me, low = name.toLowerCase();
    if (low === me.name.toLowerCase()) { this.say('That is your own name'); return false; } if (!NAME.test(name)) { this.say('No player has that name'); return false; }
    await this.refresh(); const old = this.all?.find(f => f.name.toLowerCase() === low);
    if (old?.state === 'asked') return this.accept(old.uid); if (old) { this.say('That player is already on your list'); return false; }
    if (this.list.length >= MOST) { this.say(`The list is full: ${MOST} friends`); return false; }
    let who; try { who = await this.app.accounts.social((C, s) => C.lookup(s, name)); } catch (e) { this.say(e.message); return false; }
    if (!who) { this.say('No player has that name. They need an online account and must have opened this version once'); return false; }
    const ok = await this.change((C, s, me) => C.befriend(s, me.name, who, newCode(16))); if (ok) this.say(`Request sent to ${who.name}`); return ok;
  }
  async accept(uid) { const f = this.find(uid); if (f?.state !== 'asked') return false; const ok = await this.change((C, s, me) => C.accept(s, me.name, f)); if (ok) this.say(`${f.name} is now your friend`); return ok; }
  /** also: turning a request down, and taking one back */
  remove(uid) { return this.change((C, s) => C.unfriend(s, uid)); }
  async join(uid) {
    const f = this.find(uid); if (!f) return; const N = this.app.net; let code = this.invited(uid);
    if (!code) { const a = await this.ask(f, 'join'); if (!a) { this.say(`${f.name} cannot be reached`); return; } code = CODE.test(a.party) ? a.party : ''; if (!code) { this.say(`${f.name} is in a match. Try again afterwards`); return; } }
    delete this.status(uid).invite; if (N.party?.code === code) { this.say(`You are already in a party with ${f.name}`); return; } N.squad('join', code);
  }
  async invite(uid) {
    const f = this.find(uid), N = this.app.net; if (!f) return; if (!N.party?.code) { N.squad('create'); for (let i = 0; i < 20 && !N.party?.code; i++) await wait(100); }
    if (!N.party?.code) { this.say('A party could not be created'); return; }
    this.say(await this.ask(f, 'invite', { code: N.party.code }) ? `Invitation sent to ${f.name}` : `${f.name} cannot be reached`);
  }
}
