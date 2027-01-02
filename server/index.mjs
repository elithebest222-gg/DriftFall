// DRIFTFALL game server: hands out the page, keeps accounts, forms parties, finds matches and runs each match on its own thread.
//   npm start            http://localhost:8080
// Settings (environment): PORT, HOST, DATA_DIR, QUEUE_SECONDS, ISLE_SECONDS, MAX_MATCHES
// The season comes from seasons.json next to index.html, read again whenever the file changes.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, statSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { Worker } from 'node:worker_threads';
import { Store } from './store.mjs';
import { Hub } from '../src/net/hub.js';
import { loadCustom } from '../src/custom.js';
import { season, seasonProblem, setSeasons } from '../src/seasons.js';
const { WebSocketServer } = createRequire(import.meta.url)('../vendor/ws/index.js');

const E = process.env, ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = +(E.PORT || 8080), HOST = E.HOST || '0.0.0.0', WAIT = +(E.QUEUE_SECONDS || 15), LIMIT = +(E.MAX_MATCHES || 8);
await loadCustom(true);   /* the names of the page's own skins and emotes: without them everybody would arrive in the same one */
const store = new Store(E.DATA_DIR || join(ROOT, 'server', 'data')); let stopping = false;
let seen = 0; const reread = () => { try { const f = join(ROOT, 'seasons.json'), t = statSync(f).mtimeMs; if (t === seen) return; seen = t; setSeasons(readFileSync(f, 'utf8')); console.log(`Season: ${season()?.name || 'none, the regular island'}`); if (seasonProblem()) console.error(seasonProblem()); } catch (e) { console.error('seasons.json:', e.message); } }; reread();
const thread = () => { const w = new Worker(new URL('./worker.mjs', import.meta.url)), T = { post: m => w.postMessage(m), kill: () => w.terminate() }; w.on('message', m => T.onmessage(m)); w.on('error', e => T.onerror(e)); w.on('exit', () => T.onexit()); return T; };
const hub = new Hub({ store, thread, wait: WAIT, isle: E.ISLE_SECONDS ? +E.ISLE_SECONDS : undefined, limit: LIMIT, season: () => { reread(); return season()?.raw || null; }, log: console.log }); hub.launched = () => setTimeout(() => hub.warm(), 4000).unref();

// ================================================================ the page itself
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.vrm': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.fbx': 'application/octet-stream', '.bvh': 'text/plain; charset=utf-8', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.avif': 'image/avif', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
const PUBLIC = /^(index\.html|maker\.html|seasons\.json|login\.json|LICENSE[^/]*|CREDITS\.md|(css|src|assets|vendor|custom)\/.+)$/, SQUEEZE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.glb', '.vrm', '.gltf', '.fbx', '.bvh', '.bin', '.md', '.txt']), cache = new Map();
async function page(req, res) {
  const deny = (c, t) => { res.writeHead(c, { 'content-type': 'text/plain; charset=utf-8' }); res.end(t); }; if (req.method !== 'GET' && req.method !== 'HEAD') return deny(405, 'Only GET'); let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return deny(400, 'Bad address'); }
  if (p === '/health') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify({ ok: true, players: hub.online.size, matches: hub.matches.size })); return; }
  const rel = normalize(p === '/' ? 'index.html' : p.slice(1)).split(sep).join('/'); if (!PUBLIC.test(rel) || rel.includes('..') || rel.includes('\0')) return deny(404, 'Not found'); const file = join(ROOT, rel); let s; try { s = await stat(file); if (!s.isFile()) throw 0; } catch { return deny(404, 'Not found'); }
  const tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`, x = extname(rel).toLowerCase(), head = { 'content-type': TYPES[x] || 'application/octet-stream', etag: tag, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', vary: 'accept-encoding' }; if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); res.end(); return; }
  let c = cache.get(rel); if (!c || c.tag !== tag) { let b = await readFile(file); if (rel === 'index.html') b = Buffer.from(b.toString('utf8').replace('</title>', '</title>\n<meta name="driftfall-server" content="/ws">')); c = { tag, b, z: SQUEEZE.has(x) ? gzipSync(b, { level: 6 }) : null }; cache.set(rel, c); }
  const zip = c.z && /\bgzip\b/.test(req.headers['accept-encoding'] || ''), body = zip ? c.z : c.b; if (zip) head['content-encoding'] = 'gzip'; if (x === '.mp4' || x === '.mp3') { head['accept-ranges'] = 'bytes'; const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); if (r && +r[1] < body.length) { const from = +r[1], to = Math.min(r[2] ? +r[2] : Infinity, body.length - 1); if (to >= from) { res.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${body.length}`, 'content-length': to - from + 1 }); res.end(req.method === 'HEAD' ? undefined : body.subarray(from, to + 1)); return; } } } head['content-length'] = body.length; res.writeHead(200, head); res.end(req.method === 'HEAD' ? undefined : body);
}
const http = createServer((q, r) => page(q, r).catch(e => { console.error('http', e); if (!r.headersSent) r.writeHead(500); r.end(); }));

// ================================================================ people, parties, matchmaking and matches: src/net/hub.js
const wss = new WebSocketServer({ noServer: true, maxPayload: 48 * 1024, perMessageDeflate: false });
http.on('upgrade', (q, s, h) => { if (stopping || new URL(q.url, 'http://x').pathname !== '/ws') { s.destroy(); return; } wss.handleUpgrade(q, s, h, w => hello(w)); });
function hello(ws) {
  const c = hub.accept({ get open() { return ws.readyState === 1; }, get load() { return ws.bufferedAmount; }, send: s => ws.send(s), close: (n, why) => ws.close(n, why), kill: () => ws.terminate() });
  ws.alive = true; ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => ws.terminate()); ws.on('message', (d, binary) => c.message(binary ? null : d.toString())); ws.on('close', c.closed);
}
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 15000).unref();

function stop() { if (stopping) return; stopping = true; console.log('Stopping'); hub.stop(); for (const p of hub.online.values()) p.note('The server is restarting'); store.dirty = true; store.save(); for (const w of wss.clients) w.close(1001); http.close(); setTimeout(() => process.exit(0), 400); } process.on('SIGINT', stop); process.on('SIGTERM', stop);
http.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use. Start with another one: PORT=8090 npm start` : e.message); process.exit(1); });
http.listen(PORT, HOST, () => { console.log(`DRIFTFALL server ready: http://localhost:${http.address().port}`); hub.warm(); });
