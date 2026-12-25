// DRIFTFALL game server: hands out the page, keeps accounts, forms parties, finds matches and runs each match on its own thread.
//   npm start            http://localhost:8080
// Settings (environment): PORT, HOST, DATA_DIR, QUEUE_SECONDS, MAX_MATCHES, WINTER (auto | on | off)
import './three.mjs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { Worker } from 'node:worker_threads';
import { Store } from './store.mjs';
const { WebSocketServer } = createRequire(import.meta.url)('../vendor/ws/index.js'), { MODES, WINTER } = await import('../src/config.js'), { SKILL } = await import('../src/ai.js');

const E = process.env, ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = +(E.PORT || 8080), HOST = E.HOST || '0.0.0.0', WAIT = +(E.QUEUE_SECONDS || 15), LIMIT = +(E.MAX_MATCHES || 8), PROTOCOL = 1;
const store = new Store(E.DATA_DIR || join(ROOT, 'server', 'data')), online = new Map(), parties = new Map(), queues = new Map(), matches = new Map(); let stopping = false;
const winter = () => { if (E.WINTER === 'on' || E.WINTER === 'off') return E.WINTER === 'on'; const d = new Date(), k = (d.getMonth() + 1) * 100 + d.getDate(); return k >= WINTER.from[0] * 100 + WINTER.from[1] || k <= WINTER.to[0] * 100 + WINTER.to[1]; };

// ================================================================ the page itself
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
const PUBLIC = /^(index\.html|LICENSE[^/]*|CREDITS\.md|(css|src|assets|vendor)\/.+)$/, SQUEEZE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.glb', '.bin', '.md', '.txt']), cache = new Map();
async function page(req, res) {
  const deny = (c, t) => { res.writeHead(c, { 'content-type': 'text/plain; charset=utf-8' }); res.end(t); }; if (req.method !== 'GET' && req.method !== 'HEAD') return deny(405, 'Only GET'); let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return deny(400, 'Bad address'); }
  if (p === '/health') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify({ ok: true, players: online.size, matches: matches.size })); return; }
  const rel = normalize(p === '/' ? 'index.html' : p.slice(1)).split(sep).join('/'); if (!PUBLIC.test(rel) || rel.includes('..') || rel.includes('\0')) return deny(404, 'Not found'); const file = join(ROOT, rel); let s; try { s = await stat(file); if (!s.isFile()) throw 0; } catch { return deny(404, 'Not found'); }
  const tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`, x = extname(rel).toLowerCase(), head = { 'content-type': TYPES[x] || 'application/octet-stream', etag: tag, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', vary: 'accept-encoding' }; if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); res.end(); return; }
  let c = cache.get(rel); if (!c || c.tag !== tag) { let b = await readFile(file); if (rel === 'index.html') b = Buffer.from(b.toString('utf8').replace('</title>', '</title>\n<meta name="driftfall-server" content="/ws">')); c = { tag, b, z: SQUEEZE.has(x) ? gzipSync(b, { level: 6 }) : null }; cache.set(rel, c); }
  const zip = c.z && /\bgzip\b/.test(req.headers['accept-encoding'] || ''), body = zip ? c.z : c.b; if (zip) head['content-encoding'] = 'gzip'; head['content-length'] = body.length; res.writeHead(200, head); res.end(req.method === 'HEAD' ? undefined : body);
}
const http = createServer((q, r) => page(q, r).catch(e => { console.error('http', e); if (!r.headersSent) r.writeHead(500); r.end(); }));

// ================================================================ people
const wss = new WebSocketServer({ noServer: true, maxPayload: 48 * 1024, perMessageDeflate: false });
http.on('upgrade', (q, s, h) => { if (stopping || new URL(q.url, 'http://x').pathname !== '/ws') { s.destroy(); return; } wss.handleUpgrade(q, s, h, w => hello(w)); });
class Person {
  constructor(acc, ws) { this.acc = acc; this.uid = acc.uid; this.ws = ws; this.party = null; this.queue = null; this.match = null; }
  get name() { return this.acc.profile.name; }
  send(m) { const w = this.ws; if (w?.readyState !== 1) return; if (w.bufferedAmount > 2e6) { w.terminate(); return; } w.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  note(text) { this.send({ t: 'note', text }); }
  profile() { this.send({ t: 'profile', profile: this.acc.profile }); }
}
function hello(ws) {
  let me = null, tokens = 400, at = Date.now(); const late = setTimeout(() => ws.close(4000, 'No hello'), 8000); ws.alive = true; ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => ws.terminate());
  ws.on('message', (data, binary) => {
    const now = Date.now(); tokens = Math.min(400, tokens + (now - at) * .16); at = now; if (--tokens < 0) { ws.close(4008, 'Too many messages'); return; } if (binary) return; const s = data.toString();
    if (me?.match && s.startsWith('{"t":"c"')) { me.match.worker.postMessage({ t: 'in', uid: me.uid, s }); return; } let m; try { m = JSON.parse(s); } catch { return; } if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (!me) { if (m.t !== 'hello') return; clearTimeout(late); if (m.v !== PROTOCOL) { ws.send(JSON.stringify({ t: 'note', text: 'This page and the server are different versions. Reload the page' })); ws.close(4001, 'Version'); return; } me = arrive(ws, m); return; }
    try { heard(me, m, s); } catch (e) { console.error('message', m.t, e); }
  });
  ws.on('close', () => { clearTimeout(late); if (me && me.ws === ws) away(me); });
}
function arrive(ws, m) {
  const [acc, token] = store.open(m.token); store.dress(acc, m); let p = online.get(acc.uid); if (p) { const old = p.ws; p.ws = ws; if (old && old !== ws) { try { old.send(JSON.stringify({ t: 'note', text: 'You connected from somewhere else' })); } catch { /* already closed */ } old.close(4002, 'Replaced'); } } else { p = new Person(acc, ws); online.set(acc.uid, p); }
  p.match = null; for (const M of matches.values()) if (M.people.has(p.uid) && !M.left.has(p.uid)) p.match = M; p.send({ t: 'welcome', uid: p.uid, token, profile: acc.profile, players: online.size, match: p.match?.id || null, winter: winter() }); if (p.party) tell(p.party); if (p.match?.up) p.match.worker.postMessage({ t: 'join', uid: p.uid }); return p;
}
function away(p) { p.ws = null; unqueue(p); if (p.party) leaveParty(p); online.delete(p.uid); if (p.match) p.match.worker.postMessage({ t: 'off', uid: p.uid }); }
function heard(p, m, s) {
  switch (m.t) {
    case 'ping': p.send(`{"t":"pong","players":${online.size}}`); break;
    case 'look': if (!p.match) { store.dress(p.acc, m); if (p.party) tell(p.party); } break;
    case 'act': { const r = store.act(p.acc, m.name, m.args); p.send({ t: 'did', id: Number(m.id) || 0, r, profile: p.acc.profile }); break; }
    case 'party': party(p, m); break;
    case 'queue': enqueue(p, m); break;
    case 'unqueue': unqueue(p); break;
    case 'ready': p.match?.worker.postMessage({ t: 'in', uid: p.uid, s }); break;
    case 'leave': if (p.match) { p.match.left.add(p.uid); p.match.worker.postMessage({ t: 'leave', uid: p.uid }); p.match = null; if (p.party) tell(p.party); } break;
  }
}
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 15000).unref();

// ================================================================ parties
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = () => { let c; do c = [...randomBytes(5)].map(b => ABC[b % ABC.length]).join(''); while (parties.has(c)); return c; };
const show = P => ({ t: 'party', party: { code: P.code, leader: P.list[0].uid, members: P.list.map((m, i) => ({ uid: m.uid, name: m.name, look: m.acc.profile.look, leader: !i, busy: !!m.match })) } }), tell = P => { const s = show(P); for (const m of P.list) m.send(s); };
function leaveParty(p) { const P = p.party; if (!P) return; unqueue(p); p.party = null; P.list.splice(P.list.indexOf(p), 1); p.send({ t: 'party', party: null }); if (P.list.length) tell(P); else parties.delete(P.code); }
function party(p, m) {
  if (m.op === 'leave') { leaveParty(p); return; } if (p.match) return; if (m.op === 'create') { if (p.party) return; const P = { code: code(), list: [p] }; parties.set(P.code, P); p.party = P; tell(P); return; }
  if (m.op === 'join') { const P = parties.get(String(m.code || '').toUpperCase().slice(0, 8)); if (!P) { p.note('No party has that code'); return; } if (P === p.party) return; if (P.list.length >= 4) { p.note('That party is full'); return; } if (P.list[0].queue) { p.note('That party is already looking for a match'); return; } leaveParty(p); unqueue(p); P.list.push(p); p.party = P; tell(P); }
}

// ================================================================ matchmaking
/** one queue per mode. the first group starts the clock; when it runs out the match starts and bots take the empty places */
function enqueue(p, m) {
  const M = Object.hasOwn(MODES, m.mode) ? MODES[m.mode] : null; if (!M?.online || p.match || p.queue) return; const P = p.party, list = P ? P.list : [p]; if (P && P.list[0] !== p) { p.note('The party leader starts the match'); return; } if (list.length > M.team) { p.note(`${M.name} is for ${M.team === 1 ? 'one player' : `teams of ${M.team}`}. Your party has ${list.length}`); return; } if (list.some(q => q.match)) { p.note('Someone in the party is still in a match'); return; } if (matches.size >= LIMIT) { p.note('All matches are full right now. Try again in a minute'); return; }
  let Q = queues.get(m.mode); if (!Q) queues.set(m.mode, Q = { mode: m.mode, groups: [], until: Date.now() + WAIT * 1000 }); const G = { list: [...list], difficulty: Object.hasOwn(SKILL, m.difficulty) ? m.difficulty : 'medium' }; Q.groups.push(G); for (const q of list) q.queue = Q; news(Q);
}
function unqueue(p) { const Q = p.queue; if (!Q) return; const i = Q.groups.findIndex(G => G.list.includes(p)); if (i >= 0) for (const q of Q.groups.splice(i, 1)[0].list) { q.queue = null; q.send({ t: 'queue', queue: null }); } if (!Q.groups.length) queues.delete(Q.mode); else news(Q); }
const news = Q => { const n = Q.groups.reduce((a, G) => a + G.list.length, 0), left = Math.max(0, Math.ceil((Q.until - Date.now()) / 1000)), s = { t: 'queue', queue: { mode: Q.mode, n, left, max: MODES[Q.mode].players } }; for (const G of Q.groups) for (const p of G.list) p.send(s); return [n, left]; };
setInterval(() => { for (const Q of [...queues.values()]) { const [n, left] = news(Q); if (left <= 0 || n >= MODES[Q.mode].players) { queues.delete(Q.mode); launch(Q); } } }, 1000).unref();
function launch(Q) {
  const m = MODES[Q.mode], teams = Array.from({ length: Math.ceil(m.players / m.team) }, () => []), groups = [...Q.groups].sort((a, b) => b.list.length - a.list.length), rest = []; let n = 0; for (const G of groups) { const T = n + G.list.length <= m.players ? teams.filter(t => t.length && t.length + G.list.length <= m.team).sort((a, b) => b.length - a.length)[0] || teams.find(t => !t.length) : null; if (!T) { rest.push(G); continue; } T.push(...G.list); n += G.list.length; }
  if (rest.length) queues.set(Q.mode, { mode: Q.mode, groups: rest, until: Date.now() + WAIT * 1000 }); for (const G of rest) for (const p of G.list) p.queue = queues.get(Q.mode); const people = []; teams.forEach((t, i) => { for (const p of t) people.push({ uid: p.uid, name: p.name, team: i, look: { ...p.acc.profile.look }, emotes: [...p.acc.profile.emotes] }); }); if (!people.length) return;
  const id = randomBytes(8).toString('hex'), worker = spare || fresh(), M = { id, mode: Q.mode, worker, people: new Set(people.map(p => p.uid)), left: new Set(), up: false }; spare = null; matches.set(id, M); for (const G of groups) if (!rest.includes(G)) for (const p of G.list) { p.queue = null; p.match = M; }
  worker.match = M; worker.postMessage({ t: 'begin', o: { id, mode: Q.mode, seed: randomBytes(4).readUInt32LE(0) % 1e9, winter: winter(), difficulty: groups[0].difficulty, people } }); console.log(`match ${id} ${Q.mode}: ${people.length} players`); setTimeout(warm, 4000).unref();
}
// a thread with everything loaded waits for the next match, so nobody waits for a cold start
let spare = null; function fresh() { const w = new Worker(new URL('./worker.mjs', import.meta.url)); w.on('message', m => from(w, m)); w.on('error', e => { console.error('match thread', e); end(w.match, 'The match stopped because of a server error'); if (spare === w) spare = null; }); w.on('exit', () => { if (spare === w) spare = null; end(w.match); }); return w; }
function warm() { if (!spare && !stopping && matches.size < LIMIT) spare = fresh(); }
function from(w, m) {
  const M = w.match; if (!M) return; switch (m.t) {
    case 'send': for (const [uid, s] of m.m) { const p = online.get(uid); if (p?.match === M) p.send(s); } break;
    case 'up': M.up = true; for (const uid of M.people) if (online.get(uid)?.match === M) w.postMessage({ t: 'join', uid }); break;
    case 'stats': store.stats(m.uid, m.stats); break;
    case 'result': { const book = store.book(m.uid, m.rec, m.coins), p = online.get(m.uid); if (p?.match === M) { p.send({ t: 'end', r: { ...m.r, book } }); p.profile(); } else p?.profile(); break; }
    case 'crash': console.error('match', M.id, m.error); end(M, 'The match stopped because of a server error'); break;
    case 'closed': end(M); break;
  }
}
function end(M, why) { if (!M || !matches.delete(M.id)) return; for (const uid of M.people) { const p = online.get(uid); if (p?.match !== M) continue; p.match = null; p.send({ t: 'closed' }); if (why) p.note(why); p.profile(); if (p.party) tell(p.party); } M.worker.match = null; setTimeout(() => M.worker.terminate(), 300); console.log(`match ${M.id} ended`); }

function stop() { if (stopping) return; stopping = true; console.log('Stopping'); for (const p of online.values()) p.note('The server is restarting'); store.dirty = true; store.save(); for (const w of wss.clients) w.close(1001); http.close(); setTimeout(() => process.exit(0), 400); } process.on('SIGINT', stop); process.on('SIGTERM', stop);
http.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use. Start with another one: PORT=8090 npm start` : e.message); process.exit(1); });
http.listen(PORT, HOST, () => { console.log(`DRIFTFALL server ready: http://localhost:${http.address().port}`); warm(); });
