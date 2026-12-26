// The part of Firebase that accounts use, in memory: logging in, one document per player that only its owner may touch, and the leaderboard that everybody may read (firestore.rules).
// tests/accounts.cjs runs against this, or against Google's own emulator with FIREBASE=1. Both have to give the same results.
const { randomBytes } = require('crypto'), id = n => randomBytes(n).toString('hex');
module.exports = function fake() {
  const users = new Map(), tokens = new Map(), docs = new Map(), board = new Map(); let tick = Date.now(); const no = (status, message, name = '') => [status, { error: { code: status, message, status: name } }], session = u => { const idToken = id(12), refreshToken = id(12); tokens.set(idToken, u); tokens.set(refreshToken, u); u.tokens.push(refreshToken); return { idToken, refreshToken, localId: u.id, expiresIn: '3600' }; };
  const stamp = () => new Date(tick += 7).toISOString().replace('Z', '123Z'), revoke = u => { for (const t of u.tokens) tokens.delete(t); u.tokens = []; };
  const api = {
    docs, users, board,
    /** @returns {[number, object]} status and answer */
    answer(method, url, headers, body) {
      const u = new URL(url), p = u.pathname; if (u.hostname.startsWith('securetoken')) { const t = new URLSearchParams(body).get('refresh_token'), w = tokens.get(t); if (!w) return no(400, 'TOKEN_EXPIRED'); const s = session(w); return [200, { id_token: s.idToken, refresh_token: t, expires_in: '3600' }]; }
      if (u.hostname.startsWith('identitytoolkit')) {
        const b = JSON.parse(body), what = p.split(':').pop(); if (what === 'signUp') { if (users.has(b.email)) return no(400, 'EMAIL_EXISTS'); if (b.password.length < 6) return no(400, 'WEAK_PASSWORD : Password should be at least 6 characters'); const w = { id: id(14), email: b.email, password: b.password, tokens: [] }; users.set(b.email, w); return [200, session(w)]; }
        if (what === 'signInWithPassword') { const w = users.get(b.email); return w && w.password === b.password ? [200, session(w)] : no(400, 'INVALID_LOGIN_CREDENTIALS'); } const w = tokens.get(b.idToken); if (!w) return no(400, 'INVALID_ID_TOKEN'); if (what === 'update') { w.password = b.password; revoke(w); return [200, session(w)]; } if (what === 'delete') { users.delete(w.email); revoke(w); return [200, {}]; } return no(404, 'not here');
      }
      if (method === 'GET' && p.endsWith('/documents/board')) { const n = +u.searchParams.get('pageSize'), L = [...board.values()].sort((a, b) => b.fields.key.integerValue - a.fields.key.integerValue).slice(0, n); return [200, L.length ? { documents: L } : {}]; }
      const w = tokens.get((headers.authorization || '').replace('Bearer ', '')); if (!w) return no(401, 'Request had invalid authentication credentials.', 'UNAUTHENTICATED'); const key = m => m.split('/players/')[1], mine = k => k === w.id || null, deny = () => no(403, 'Missing or insufficient permissions.', 'PERMISSION_DENIED');
      if (p.endsWith('/documents:commit') && JSON.parse(body).writes[0].update.name.includes('/board/')) { const { update } = JSON.parse(body).writes[0], f = update.fields, updateTime = stamp(); if (update.name.split('/board/')[1] !== w.id || Object.keys(f).sort().join() !== 'data,key' || !(+f.key.integerValue < (Date.now() / 864e5 + 3) * 1e6) || f.data.stringValue.length > 6000) return deny(); board.set(w.id, { name: update.name, fields: f, updateTime }); return [200, { writeResults: [{ updateTime }] }]; }
      if (p.includes('/documents/board/')) { if (p.split('/board/')[1] !== w.id || method !== 'DELETE') return deny(); board.delete(w.id); return [200, {}]; }
      if (p.endsWith('/documents:commit')) { const { update, currentDocument: c } = JSON.parse(body).writes[0], k = key(update.name), f = update.fields, d = docs.get(k); if (!mine(k) || Object.keys(f).some(x => !['v', 'name', 'data'].includes(x)) || f.data.stringValue.length > 300000 || f.name.stringValue.length > 20) return deny(); if (c.exists === false && d) return no(409, 'Document already exists', 'ALREADY_EXISTS'); if (c.updateTime && c.updateTime !== d?.updateTime) return no(400, 'the stored version does not match the required base version', 'FAILED_PRECONDITION'); const updateTime = stamp(); docs.set(k, { name: update.name, fields: f, updateTime }); return [200, { writeResults: [{ updateTime }], commitTime: updateTime }]; }
      const k = key(p); if (!mine(k)) return deny(); if (method === 'DELETE') { docs.delete(k); return [200, {}]; } return docs.has(k) ? [200, docs.get(k)] : no(404, `Document (${p}) not found.`, 'NOT_FOUND');
    },
  }; return api;
};
