// The part of Firebase that accounts use, in memory: logging in, one document per player that only its owner may touch, and the leaderboard that everybody may read (firestore.rules).
// tests/accounts.cjs runs against this, or against Google's own emulator with FIREBASE=1. Both have to give the same results.
const { randomBytes } = require('crypto'), id = n => randomBytes(n).toString('hex');
module.exports = function fake() {
  const users = new Map(), tokens = new Map(), docs = new Map(), board = new Map(), names = new Map(), social = new Map(), islands = new Map(), admins = new Set(); let tick = Date.now(); const no = (status, message, name = '') => [status, { error: { code: status, message, status: name } }], b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), session = u => { const now = Math.floor(Date.now() / 1000), idToken = `${b64({ alg: 'none' })}.${b64({ sub: u.id, user_id: u.id, email: u.email, iat: now, auth_time: now, exp: now + 3600, firebase: { sign_in_provider: 'password' } })}.${id(12)}`, refreshToken = id(12); tokens.set(idToken, u); tokens.set(refreshToken, u); u.tokens.push(refreshToken); return { idToken, refreshToken, localId: u.id, expiresIn: '3600' }; };
  const stamp = () => new Date(tick += 7).toISOString().replace('Z', '123Z'), revoke = u => { for (const t of u.tokens) tokens.delete(t); u.tokens = []; };
  const api = {
    docs, users, board, names, social, islands, admins,
    /** @returns {[number, object]} status and answer */
    answer(method, url, headers, body) {
      const u = new URL(url), p = u.pathname; if (u.hostname.startsWith('securetoken')) { const t = new URLSearchParams(body).get('refresh_token'), w = tokens.get(t); if (!w) return no(400, 'TOKEN_EXPIRED'); const s = session(w); return [200, { id_token: s.idToken, access_token: s.idToken, refresh_token: t, expires_in: '3600' }]; }
      if (u.hostname.startsWith('identitytoolkit')) {
        const b = JSON.parse(body), what = p.split(':').pop(); if (what === 'signUp') { if (users.has(b.email)) return no(400, 'EMAIL_EXISTS'); if (b.password.length < 6) return no(400, 'WEAK_PASSWORD : Password should be at least 6 characters'); const w = { id: id(14), email: b.email, password: b.password, tokens: [] }; users.set(b.email, w); return [200, session(w)]; }
        if (what === 'signInWithPassword') { const w = users.get(b.email); return w && w.password === b.password ? [200, session(w)] : no(400, 'INVALID_LOGIN_CREDENTIALS'); } const w = tokens.get(b.idToken); if (!w) return no(400, 'INVALID_ID_TOKEN'); if (what === 'lookup') return [200, { users: [{ localId: w.id, email: w.email, providerUserInfo: [{ providerId: 'password', rawId: w.email, email: w.email }], lastLoginAt: '1', createdAt: '1' }] }]; if (what === 'update') { w.password = b.password; revoke(w); return [200, session(w)]; } if (what === 'delete') { users.delete(w.email); revoke(w); return [200, {}]; } return no(404, 'not here');
      }
      if (method === 'GET' && p.endsWith('/documents/board')) { const n = +u.searchParams.get('pageSize'), L = [...board.values()].sort((a, b) => b.fields.key.integerValue - a.fields.key.integerValue).slice(0, n); return [200, L.length ? { documents: L } : {}]; }
      if (p.endsWith('/documents:runQuery')) { const who = tokens.get((headers.authorization || '').replace('Bearer ', '')), f = JSON.parse(body).structuredQuery.where.fieldFilter, key = f.field.fieldPath, val = f.value.stringValue;
        if (!(key === 'state' && val === 'approved') && !(who && (admins.has(who.id) || (key === 'owner' && val === who.id)))) return no(403, 'Missing or insufficient permissions.', 'PERMISSION_DENIED');
        const L = [...islands.values()].filter(d => d.fields[key].stringValue === val); return [200, L.length ? L.map(document => ({ document })) : [{ readTime: stamp() }]]; }
      const w = tokens.get((headers.authorization || '').replace('Bearer ', '')); if (!w) return no(401, 'Request had invalid authentication credentials.', 'UNAUTHENTICATED'); const key = m => m.split('/players/')[1], mine = k => k === w.id || null, deny = () => no(403, 'Missing or insufficient permissions.', 'PERMISSION_DENIED');
      const at = m => m.split('/documents/')[1], writes = p.endsWith('/documents:commit') ? JSON.parse(body).writes : null;
      if (p.includes('/documents/admins/')) return p.split('/admins/')[1] !== w.id ? deny() : admins.has(w.id) ? [200, { fields: {} }] : no(404, 'not found', 'NOT_FOUND');
      if (writes && /^islands\//.test(at(writes[0].delete || writes[0].update.name))) {
        const x = writes[0], k = at(x.delete || x.update.name), old = islands.get(k), id = k.split('/')[1], admin = admins.has(w.id), f = x.update?.fields;
        if (x.delete) { if (!old || (old.fields.owner.stringValue !== w.id && !admin)) return deny(); islands.delete(k); return [200, { writeResults: [{ updateTime: stamp() }] }]; }
        if (x.updateMask) { if (!admin || !old || Object.keys(f).join() !== 'state' || !['approved', 'rejected'].includes(f.state.stringValue)) return deny(); if (x.currentDocument.updateTime !== old.updateTime) return no(400, 'the stored version does not match the required base version', 'FAILED_PRECONDITION'); old.fields.state = f.state; }
        else { if (!id.startsWith(w.id + '_') || !/_[0-4]$/.test(id) || Object.keys(f).sort().join() !== 'author,data,name,owner,state' || f.owner.stringValue !== w.id || f.state.stringValue !== 'pending' || f.data.stringValue.length > 40000 || f.name.stringValue.length > 30 || names.get('names/' + f.author.stringValue.toLowerCase())?.fields.uid.stringValue !== w.id) return deny(); }
        const updateTime = stamp(); islands.set(k, { name: x.update.name, fields: x.updateMask ? old.fields : f, updateTime }); return [200, { writeResults: [{ updateTime }] }];
      }
      if (writes && /^(names|social)\//.test(at(writes[0].delete || writes[0].update.name))) {
        const todo = [], str = (f, k) => f?.[k]?.stringValue;
        for (const x of writes) {
          const path = x.delete || x.update.name, [top, a, , b] = at(path).split('/'), map = top === 'names' ? names : social, k = at(path), old = map.get(k)?.fields, f = x.update?.fields;
          if (x.delete) { if (top === 'names' ? str(old, 'uid') !== w.id : w.id !== a && w.id !== b) return deny(); todo.push(() => map.delete(k)); continue; }
          if (top === 'names') { if (w.email.split('@')[0] !== a || str(f, 'uid') !== w.id || str(f, 'name').toLowerCase() !== a) return deny(); }
          else { const st = str(f, 'state'), same = str(old, 'key') === str(f, 'key'), mine = w.id === a && (st === 'sent' || (st === 'friends' && same && str(old, 'state') === 'asked')), theirs = w.id === b && names.get('names/' + str(f, 'name').toLowerCase())?.fields.uid.stringValue === w.id && ((st === 'asked' && !old) || (st === 'friends' && same && str(old, 'state') === 'sent')); if (a === b || str(f, 'key').length !== 16 || !(mine || theirs)) return deny(); }
          todo.push(() => map.set(k, { name: path, fields: f }));
        }
        todo.forEach(t => t()); return [200, { writeResults: writes.map(() => ({ updateTime: stamp() })) }];
      }
      if (p.includes('/documents/names/')) { const d = names.get(at(p)); return d ? [200, d] : no(404, `Document (${p}) not found.`, 'NOT_FOUND'); }
      if (p.includes('/documents/social/')) { const k = at(p); if (k.split('/')[1] !== w.id) return deny(); const L = [...social.entries()].filter(([q]) => q.startsWith(k + '/')).map(([, d]) => d); return [200, L.length ? { documents: L } : {}]; }
      if (p.endsWith('/documents:commit') && JSON.parse(body).writes[0].update.name.includes('/board/')) { const { update } = JSON.parse(body).writes[0], f = update.fields, updateTime = stamp(); if (update.name.split('/board/')[1] !== w.id || Object.keys(f).sort().join() !== 'data,key' || !(+f.key.integerValue < (Date.now() / 864e5 + 3) * 1e6) || f.data.stringValue.length > 6000) return deny(); board.set(w.id, { name: update.name, fields: f, updateTime }); return [200, { writeResults: [{ updateTime }] }]; }
      if (p.includes('/documents/board/')) { if (p.split('/board/')[1] !== w.id || method !== 'DELETE') return deny(); board.delete(w.id); return [200, {}]; }
      if (p.endsWith('/documents:commit')) { const { update, currentDocument: c } = JSON.parse(body).writes[0], k = key(update.name), f = update.fields, d = docs.get(k); if (!mine(k) || Object.keys(f).some(x => !['v', 'name', 'data'].includes(x)) || f.data.stringValue.length > 300000 || f.name.stringValue.length > 20) return deny(); if (c.exists === false && d) return no(409, 'Document already exists', 'ALREADY_EXISTS'); if (c.updateTime && c.updateTime !== d?.updateTime) return no(400, 'the stored version does not match the required base version', 'FAILED_PRECONDITION'); const updateTime = stamp(); docs.set(k, { name: update.name, fields: f, updateTime }); return [200, { writeResults: [{ updateTime }], commitTime: updateTime }]; }
      const k = key(p); if (!mine(k)) return deny(); if (method === 'DELETE') { docs.delete(k); return [200, {}]; } return docs.has(k) ? [200, docs.get(k)] : no(404, `Document (${p}) not found.`, 'NOT_FOUND');
    },
  }; return api;
};
