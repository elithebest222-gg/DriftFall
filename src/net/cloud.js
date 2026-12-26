// Online accounts: logging in with Firebase Authentication and one document per player in Cloud Firestore, over their plain web addresses.
// Passwords go straight to Google's login service, are never stored by the game and never come near other players.
const LOGIN = 'https://identitytoolkit.googleapis.com/v1/accounts:', RENEW = 'https://securetoken.googleapis.com/v1/token', STORE = 'https://firestore.googleapis.com/v1/';
/** what the player reads. codes of the setup ("owner") tell whoever runs the page what is missing, see ACCOUNTS.md */
const TEXT = {
  taken: 'That name is taken. Choose another one, or log in if it is yours', wrong: 'The name or the password is not right', weak: 'Choose a longer password', many: 'Too many tries. Wait a few minutes', blocked: 'This account has been switched off', gone: 'Log in again to go on saving online', conflict: 'Saved from another device meanwhile', missing: 'Nothing has been saved yet', net: 'The account service cannot be reached', full: 'The account service has reached its limit for today. Try again later',
  owner: 'Online accounts are not set up completely', bad: 'The account service gave an answer the game does not understand',
};
const CODES = [[/^EMAIL_EXISTS/, 'taken'], [/^(INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND|INVALID_PASSWORD|INVALID_EMAIL|MISSING_PASSWORD)/, 'wrong'], [/^(WEAK_PASSWORD|PASSWORD_DOES_NOT_MEET)/, 'weak'], [/^TOO_MANY_ATTEMPTS/, 'many'], [/^USER_DISABLED/, 'blocked'], [/^(TOKEN_EXPIRED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN|INVALID_ID_TOKEN|CREDENTIAL_TOO_OLD|MISSING_REFRESH_TOKEN|INVALID_GRANT)/, 'gone'],
  [/^(OPERATION_NOT_ALLOWED|PASSWORD_LOGIN_DISABLED|ADMIN_ONLY_OPERATION)/, 'owner', 'Email/Password is not switched on under Authentication'], [/^CONFIGURATION_NOT_FOUND/, 'owner', 'Authentication has not been started'], [/API.key/i, 'owner', 'the apiKey in login.json is not right'], [/^(PROJECT_NOT_FOUND|INVALID_PROJECT)/, 'owner', 'the projectId in login.json is not right']];
export class CloudError extends Error { constructor(code, more = '') { super(TEXT[code] + (more ? ': ' + more : '')); this.code = code; } }

/** reads login.json. the whole block from the Firebase page may be pasted into it as it is */
export function readLogin(text) {
  const v = k => new RegExp(`["']?\\b${k}\\b["']?\\s*[:=]\\s*["'\`]([^"'\`]*)["'\`]`).exec(String(text))?.[1].trim() || '', apiKey = v('apiKey'), projectId = v('projectId'); if (!apiKey && !projectId) return { on: null, problem: null };
  if (!/^[\w-]{20,80}$/.test(apiKey)) return { on: null, problem: 'login.json: the apiKey is missing or incomplete, so accounts stay on this device' }; if (!/^[a-z][a-z0-9-]{3,40}$/.test(projectId)) return { on: null, problem: 'login.json: the projectId is missing or incomplete, so accounts stay on this device' }; return { on: { apiKey, projectId }, problem: null };
}

export class Cloud {
  constructor({ apiKey, projectId }) { this.key = apiKey; this.id = projectId; }
  /** Firebase knows people by e-mail address. nobody is asked for one: the name becomes an address that exists nowhere */
  mail(name) { return `${name.toLowerCase()}@${this.id}.firebaseapp.com`; }
  async call(url, { method = 'POST', body, form, token, last } = {}) {
    let r, j; try { r = await fetch(url, { method, headers: { ...(body ? { 'content-type': 'application/json' } : form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : form ? new URLSearchParams(form).toString() : undefined, keepalive: !!last, signal: last ? undefined : AbortSignal.timeout(15000) }); } catch { throw new CloudError('net'); }
    try { j = await r.json(); } catch { j = null; } if (r.ok) { if (!j) throw new CloudError('bad'); return j; } const e = (Array.isArray(j) ? j[0] : j)?.error || {}, m = String(e.message || (typeof e === 'string' ? e : '')); const x = new CloudError(...this.meaning(r.status, e.status || '', m, url)); x.status = r.status; throw x;
  }
  meaning(status, name, text, url) {
    const c = CODES.find(q => q[0].test(text)); if (c && !url.startsWith(STORE)) return [c[1], c[2]];
    if (url.startsWith(STORE)) { if (name === 'FAILED_PRECONDITION' || name === 'ALREADY_EXISTS' || name === 'ABORTED' || status === 409) return /index|datastore mode/i.test(text) ? ['owner', 'the database is not a Firestore database'] : ['conflict']; if (status === 404) return /does not exist/i.test(text) ? ['owner', 'the Firestore database has not been created'] : ['missing']; if (status === 401 || /\bjwt\b|credential/i.test(text)) return ['gone']; if (status === 403) return /disabled|has not been used/i.test(text) ? ['owner', 'the Firestore database has not been created'] : /key/i.test(text) ? ['owner', 'the apiKey is limited to other pages'] : ['owner', 'the rules from firestore.rules are not published']; }
    if (status === 429) return ['full']; if (status >= 500) return ['net']; if (status === 403) return ['owner', 'the apiKey is limited to other pages']; return ['bad'];
  }
  // ---------------------------------------------------------------- people. a session is {uid, refresh}; the token inside lives for an hour
  async enter(what, body) { const j = await this.call(`${LOGIN}${what}?key=${this.key}`, { body: { ...body, returnSecureToken: true } }); if (typeof j.idToken !== 'string' || typeof j.refreshToken !== 'string' || !/^[\w-]{1,128}$/.test(j.localId)) throw new CloudError('bad'); return { uid: j.localId, refresh: j.refreshToken, token: j.idToken, until: Date.now() + (+j.expiresIn || 3600) * 1000 }; }
  register(name, password) { return this.enter('signUp', { email: this.mail(name), password }); }
  login(name, password) { return this.enter('signInWithPassword', { email: this.mail(name), password }); }
  async token(s) { if (s.token && s.until - Date.now() > 60000) return s.token; const j = await this.call(`${RENEW}?key=${this.key}`, { form: { grant_type: 'refresh_token', refresh_token: s.refresh } }); if (!j.id_token) throw new CloudError('bad'); s.token = j.id_token; s.refresh = j.refresh_token || s.refresh; s.until = Date.now() + (+j.expires_in || 3600) * 1000; return s.token; }
  /** both ask for the password again, so an open browser is not enough to take an account away */
  async password(name, old, neu) { const s = await this.login(name, old), j = await this.call(`${LOGIN}update?key=${this.key}`, { body: { idToken: s.token, password: neu, returnSecureToken: true } }); return j.idToken && j.refreshToken ? { ...s, token: j.idToken, refresh: j.refreshToken } : this.login(name, neu); }
  async remove(name, password) { const s = await this.login(name, password); try { await this.call(STORE + this.doc(s), { method: 'DELETE', token: s.token }); } catch (e) { if (e.code !== 'missing') throw e; } try { await this.call(STORE + this.doc(s, 'board'), { method: 'DELETE', token: s.token }); } catch { /* never on the leaderboard */ } await this.call(`${LOGIN}delete?key=${this.key}`, { body: { idToken: s.token } }); return s; }
  // ---------------------------------------------------------------- progress
  doc(s, where = 'players') { return `projects/${this.id}/databases/(default)/documents/${where}/${s.uid}`; }
  /** a request in the player's name. a token that the store no longer takes (a clock that is wrong) is renewed once */
  async signed(s, url, o = {}) { try { return await this.call(url, { ...o, token: await this.token(s) }); } catch (e) { if (e.code !== 'gone' || e.status === undefined || !s.token) throw e; s.token = null; return this.call(url, { ...o, token: await this.token(s) }); } }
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
