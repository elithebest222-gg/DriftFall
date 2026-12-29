// Online accounts. Creating them and logging in is done by Google's Firebase SDK (vendor/firebase), which also remembers who is logged in.
// Each player has one document in Cloud Firestore; that part uses Google's plain web addresses, because saving while the page closes needs it.
// Passwords go straight to Google's login service, are never stored by the game and never come near other players.
const STORE = 'https://firestore.googleapis.com/v1/';
/** what the player reads. codes of the setup ("owner") tell whoever runs the page what is missing, see ACCOUNTS.md */
const TEXT = {
  taken: 'That name is taken. Choose another one, or log in if it is yours', wrong: 'The name or the password is not right', weak: 'Choose a longer password', many: 'Too many tries. Wait a few minutes', blocked: 'This account has been switched off', gone: 'Log in again to go on saving online', conflict: 'Saved from another device meanwhile', missing: 'Nothing has been saved yet', net: 'The account service cannot be reached', full: 'The account service has reached its limit for today. Try again later',
  owner: 'You can play, but progress is only saved on this computer. For the owner of this page', bad: 'The account service gave an answer the game does not understand',
};
/** error codes of the SDK, without their "auth/" */
const CODES = [[/^email-already-in-use/, 'taken'], [/^(invalid-credential|invalid-login-credentials|user-not-found|wrong-password|invalid-email|missing-password|missing-email|user-mismatch)/, 'wrong'], [/^(weak-password|password-does-not-meet)/, 'weak'], [/^too-many-requests/, 'many'], [/^user-disabled/, 'blocked'], [/^(user-token-expired|invalid-user-token|requires-recent-login|null-user|user-signed-out)/, 'gone'],
  [/^(operation-not-allowed|admin-restricted-operation|password-login-disabled)/, 'owner', 'Email/Password is not switched on under Authentication'], [/^configuration-not-found/, 'owner', 'Authentication has not been started'], [/api-key/, 'owner', 'the apiKey in login.json is not right'], [/project/, 'owner', 'the projectId in login.json is not right'], [/referer|are-blocked|unauthorized-domain/, 'owner', 'the apiKey is limited to other pages'], [/quota/, 'full'], [/^(network-request-failed|timeout)|unavailable|error-encountered|backend/, 'net']];
export class CloudError extends Error { constructor(code, more = '') { super(TEXT[code] + (more ? ': ' + more : '')); this.code = code; } }

/** reads login.json. the whole block from the Firebase page may be pasted into it as it is */
export function readLogin(text) {
  const v = k => new RegExp(`["']?\\b${k}\\b["']?\\s*[:=]\\s*["'\`]([^"'\`]*)["'\`]`).exec(String(text))?.[1].trim() || '', apiKey = v('apiKey'), projectId = v('projectId'); if (!apiKey && !projectId) return { on: null, problem: null };
  if (!/^[\w-]{20,80}$/.test(apiKey)) return { on: null, problem: 'login.json: the apiKey is missing or incomplete, so accounts stay on this device' }; if (!/^[a-z][a-z0-9-]{3,40}$/.test(projectId)) return { on: null, problem: 'login.json: the projectId is missing or incomplete, so accounts stay on this device' };
  const on = { apiKey, projectId }; for (const k of ['authDomain', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId']) if (/^[\w.:-]{3,120}$/.test(v(k))) on[k] = v(k); return { on, problem: null };
}

export class Cloud {
  constructor(config) { this.config = config; this.key = config.apiKey; this.id = config.projectId; }
  /** Firebase knows people by e-mail address. nobody is asked for one: the name becomes an address that exists nowhere */
  mail(name) { return `${name.toLowerCase()}@${this.id}.firebaseapp.com`; }
  // ---------------------------------------------------------------- people. a session is {uid, token, until}; the SDK keeps what is needed to renew the token
  /** const app = initializeApp(firebaseConfig), with what login.json says */
  base() { return this.app ??= import('../../vendor/firebase/firebase-app.js').then(A => A.initializeApp(this.config)).catch(e => { this.app = null; throw e; }); }
  /** const analytics = getAnalytics(app): how many people visit the page, for its owner. without anything for advertising. only with a measurementId in login.json. on: the player's choice in the settings */
  async stats(on) {
    if (!this.config.measurementId || !this.config.appId || (!on && !this.count)) return false; try { this.count ??= Promise.all([this.base(), import('../../vendor/firebase/firebase-analytics.js')]).then(async ([app, F]) => await F.isSupported() ? { F, it: F.initializeAnalytics(app, { config: { allow_google_signals: false, allow_ad_personalization_signals: false } }) } : null); const c = await this.count; c?.F.setAnalyticsCollectionEnabled(c.it, on); return !!c && on; } catch (e) { this.count = null; console.warn('Analytics', e.message); return false; }
  }
  /** the login part. it is only fetched when somebody has an account or opens the account window */
  sdk() { return this.kit ??= Promise.all([this.base(), import('../../vendor/firebase/firebase-auth.js')]).then(([app, F]) => ({ F, auth: F.initializeAuth(app, { persistence: F.browserLocalPersistence }) })).catch(e => { this.kit = null; console.warn('Firebase SDK', e); throw new CloudError('net'); }); }
  async ask(f) { const { F, auth } = await this.sdk(); try { return await f(F, auth); } catch (e) { if (e instanceof CloudError) throw e; const code = String(e?.code || '').replace(/^auth\//, ''), c = CODES.find(q => q[0].test(code)); if (!c) console.warn('Firebase', e); throw new CloudError(c?.[1] || 'bad', c?.[2]); } }
  async session(user, s = {}, fresh = false) { const r = await user.getIdTokenResult(fresh); return Object.assign(s, { uid: user.uid, token: r.token, until: Date.parse(r.expirationTime) }); }
  register(name, password) { return this.ask(async (F, auth) => this.session((await F.createUserWithEmailAndPassword(auth, this.mail(name), password)).user)); }
  login(name, password) { return this.ask(async (F, auth) => this.session((await F.signInWithEmailAndPassword(auth, this.mail(name), password)).user)); }
  /** this browser forgets who was logged in, also when the SDK cannot be reached */
  async leave() { try { await this.ask((F, auth) => F.signOut(auth)); } catch { /* below */ } try { for (const k of Object.keys(localStorage)) if (k.startsWith('firebase:authUser:' + this.key)) localStorage.removeItem(k); } catch { /* no storage */ } }
  async token(s, fresh = false) { if (!fresh && s.token && s.until - Date.now() > 60000) return s.token; return this.ask(async (F, auth) => { await auth.authStateReady(); const u = auth.currentUser; if (u?.uid !== s.uid) throw new CloudError('gone'); return (await this.session(u, s, fresh)).token; }); }
  /** both ask for the password again, so an open browser is not enough to take an account away */
  async password(name, old, neu) { const s = await this.login(name, old); return this.ask(async (F, auth) => { await F.updatePassword(auth.currentUser, neu); return this.session(auth.currentUser, s); }); }
  async remove(name, password) { const s = await this.login(name, password); try { await this.call(STORE + this.doc(s), { method: 'DELETE', token: s.token }); } catch (e) { if (e.code !== 'missing') throw e; } try { await this.call(STORE + this.doc(s, 'board'), { method: 'DELETE', token: s.token }); } catch { /* never on the leaderboard */ } try { for (const f of await this.friends(s)) await this.unfriend(s, f.uid); try { for (const r of await this.islands('owner', s.uid, s)) await this.dropIsland(s, r.id); } catch { /* rules without islands: there are none to take down */ } await this.write(s, [{ delete: this.path('names/' + name.toLowerCase()) }]); } catch (e) { console.warn('friends', e.message); /* the rules for friends are not published */ } await this.ask((F, auth) => F.deleteUser(auth.currentUser)); return s; }
  // ---------------------------------------------------------------- friends. names: who has which account name. social/{uid}/friends/{other}: one side of a friendship
  path(p) { return `projects/${this.id}/databases/(default)/documents/${p}`; }
  write(s, writes) { return this.signed(s, `${STORE}projects/${this.id}/databases/(default)/documents:commit`, { body: { writes } }); }
  /** others find this player by the name of the account */
  claim(s, name) { return this.write(s, [{ update: { name: this.path('names/' + name.toLowerCase()), fields: { uid: { stringValue: s.uid }, name: { stringValue: name } } } }]); }
  async lookup(s, name) { try { const f = (await this.signed(s, STORE + this.path('names/' + name.toLowerCase()), { method: 'GET' })).fields; return f?.uid?.stringValue && f.name?.stringValue ? { uid: f.uid.stringValue, name: f.name.stringValue } : null; } catch (e) { if (e.code === 'missing') return null; throw e; } }
  async friends(s) { const j = await this.signed(s, `${STORE}${this.path(`social/${s.uid}/friends`)}?pageSize=100`, { method: 'GET' }); return (j.documents || []).map(d => ({ uid: d.name.split('/').pop(), name: d.fields?.name?.stringValue || '', state: d.fields?.state?.stringValue, key: d.fields?.key?.stringValue || '' })).filter(f => /^[\w-]{6,128}$/.test(f.uid) && /^\w{3,14}$/.test(f.name) && ['asked', 'sent', 'friends'].includes(f.state)); }
  side(of, other, name, state, key) { return { update: { name: this.path(`social/${of}/friends/${other}`), fields: { name: { stringValue: name }, state: { stringValue: state }, key: { stringValue: key } } } }; }
  befriend(s, mine, who, key) { return this.write(s, [this.side(s.uid, who.uid, who.name, 'sent', key), this.side(who.uid, s.uid, mine, 'asked', key)]); }
  accept(s, mine, f) { return this.write(s, [this.side(s.uid, f.uid, f.name, 'friends', f.key), this.side(f.uid, s.uid, mine, 'friends', f.key)]); }
  unfriend(s, other) { return this.write(s, [{ delete: this.path(`social/${s.uid}/friends/${other}`) }, { delete: this.path(`social/${other}/friends/${s.uid}`) }]); }
  // ---------------------------------------------------------------- shared islands (Island Studio). state: pending until an admin says approved or rejected
  /** where: 'state' or 'owner'. without a session only what everybody may read */
  async islands(field, value, s) {
    const body = { structuredQuery: { from: [{ collectionId: 'islands' }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } } }, limit: 60 } }, url = `${STORE}projects/${this.id}/databases/(default)/documents:runQuery`;
    const j = s ? await this.signed(s, url, { body }) : await this.call(`${url}?key=${this.key}`, { body }), v = (d, k) => d.fields?.[k]?.stringValue || '';
    return (Array.isArray(j) ? j : []).filter(r => r.document).map(({ document: d }) => ({ id: d.name.split('/').pop(), name: v(d, 'name').slice(0, 30), author: v(d, 'author').slice(0, 14), state: v(d, 'state'), data: v(d, 'data'), time: d.updateTime })).filter(r => /^[\w-]{6,140}$/.test(r.id));
  }
  shareIsland(s, id, author, name, data) { const f = v => ({ stringValue: v }); return this.write(s, [{ update: { name: this.path('islands/' + id), fields: { owner: f(s.uid), author: f(author), name: f(name), state: f('pending'), data: f(data) } } }]); }
  dropIsland(s, id) { return this.write(s, [{ delete: this.path('islands/' + id) }]); }
  /** only the version that the admin has seen */
  reviewIsland(s, r, state) { return this.write(s, [{ update: { name: this.path('islands/' + r.id), fields: { state: { stringValue: state } } }, updateMask: { fieldPaths: ['state'] }, currentDocument: { updateTime: r.time } }]); }
  async isAdmin(s) { try { await this.signed(s, STORE + this.path('admins/' + s.uid), { method: 'GET' }); return true; } catch (e) { if (e.code === 'missing') return false; throw e; } }
  // ---------------------------------------------------------------- progress
  async call(url, { method = 'POST', body, token, last } = {}) {
    let r, j; try { r = await fetch(url, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body), keepalive: !!last, signal: last ? undefined : AbortSignal.timeout(15000) }); } catch { throw new CloudError('net'); }
    try { j = await r.json(); } catch { j = null; } if (r.ok) { if (!j) throw new CloudError('bad'); return j; } const e = (Array.isArray(j) ? j[0] : j)?.error || {}, m = String(e.message || (typeof e === 'string' ? e : '')); const x = new CloudError(...this.meaning(r.status, e.status || '', m)); x.status = r.status; throw x;
  }
  meaning(status, name, text) {
    if (name === 'FAILED_PRECONDITION' || name === 'ALREADY_EXISTS' || name === 'ABORTED' || status === 409) return /index|datastore mode/i.test(text) ? ['owner', 'the database is not a Firestore database'] : ['conflict']; if (status === 404) return /does not exist/i.test(text) ? ['owner', 'the Firestore database has not been created'] : ['missing']; if (status === 401 || /\bjwt\b|credential/i.test(text)) return ['gone'];
    if (status === 403) return /disabled|has not been used|on the service/i.test(text) ? ['owner', 'the Firestore database has not been created'] : /key|blocked/i.test(text) ? ['owner', 'the apiKey is limited to other pages'] : ['owner', 'the rules from firestore.rules are not published']; if (/api key/i.test(text)) return ['owner', 'the apiKey in login.json is not right']; if (status === 429) return ['full']; return status >= 500 ? ['net'] : ['bad'];
  }
  doc(s, where = 'players') { return `projects/${this.id}/databases/(default)/documents/${where}/${s.uid}`; }
  /** a request in the player's name. a token that the store no longer takes (a clock that is wrong) is renewed once */
  async signed(s, url, o = {}) { try { return await this.call(url, { ...o, token: await this.token(s) }); } catch (e) { if (e.code !== 'gone' || e.status === undefined) throw e; return this.call(url, { ...o, token: await this.token(s, true) }); } }
  /** {text, time} or null when nothing has been saved yet */
  async load(s) { let j; try { j = await this.signed(s, STORE + this.doc(s), { method: 'GET' }); } catch (e) { if (e.code === 'missing') return null; throw e; } const text = j.fields?.data?.stringValue; if (typeof text !== 'string' || !j.updateTime) throw new CloudError('bad'); return { text, time: j.updateTime }; }
  /** saves, but only over the copy that this device has seen last (time, null = none yet). otherwise it fails with the code "conflict" */
  async store(s, name, v, text, time, last) {
    const j = await this.signed(s, `${STORE}projects/${this.id}/databases/(default)/documents:commit`, { last, body: { writes: [{ update: { name: this.doc(s), fields: { v: { integerValue: String(v) }, name: { stringValue: name }, data: { stringValue: text } } }, currentDocument: time ? { updateTime: time } : { exists: false } }] } }); const t = j.writeResults?.[0]?.updateTime; if (!t) throw new CloudError('bad'); return t;
  }
  // ---------------------------------------------------------------- the leaderboard of the tournaments: one document per player, which everybody may read. sorted by a number that puts today first and more points higher
  async scores() { const j = await this.call(`${STORE}projects/${this.id}/databases/(default)/documents/board?pageSize=40&orderBy=${encodeURIComponent('key desc')}&key=${this.key}`, { method: 'GET' }); return (Array.isArray(j.documents) ? j.documents : []).flatMap(d => { try { const r = JSON.parse(d.fields.data.stringValue); return Array.isArray(r) ? r.slice(0, 20) : []; } catch { return []; } }); }
  score(s, night, points, rows) { return this.signed(s, `${STORE}projects/${this.id}/databases/(default)/documents:commit`, { body: { writes: [{ update: { name: this.doc(s, 'board'), fields: { key: { integerValue: String(night * 1e6 + Math.min(999999, points)) }, data: { stringValue: JSON.stringify(rows) } } } }] } }); }
}
