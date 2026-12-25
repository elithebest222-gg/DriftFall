// A stand-in for the PeerJS broker, so the tests never touch the public service: it hands messages from one browser to another.
//   node tests/broker.mjs [port]
import { createRequire } from 'node:module';
const { WebSocketServer } = createRequire(import.meta.url)('../vendor/ws/index.js');
export function broker(port = 0) {
  return new Promise(ok => {
    const wss = new WebSocketServer({ port, host: '127.0.0.1' }), at = new Map(), log = { taken: 0, passed: 0 }; wss.on('listening', () => ok({ url: `ws://127.0.0.1:${wss.address().port}/`, at, log, names: () => [...at.keys()], cut: () => { for (const w of wss.clients) w.terminate(); }, stop: () => { for (const w of wss.clients) w.terminate(); wss.close(); } }));
    wss.on('connection', (w, q) => {
      const u = new URL(q.url, 'http://x'), id = u.searchParams.get('id'), token = u.searchParams.get('token'), old = at.get(id), say = m => w.readyState === 1 && w.send(JSON.stringify(m)); if (old && old.token !== token) { log.taken++; say({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } }); w.close(); return; }
      const me = { token, say }; at.set(id, me); say({ type: 'OPEN' }); w.on('close', () => { if (at.get(id) === me) at.delete(id); });
      w.on('message', d => { const m = JSON.parse(String(d)); if (m.type === 'HEARTBEAT') return; const to = at.get(m.dst); log.passed++; if (to) to.say({ ...m, src: id, dst: m.dst }); else if (m.type === 'OFFER') setTimeout(() => say({ type: 'EXPIRE', src: m.dst, dst: id }), 600); });
    });
  });
}
if (process.argv[1]?.endsWith('broker.mjs')) console.log('Broker at', (await broker(+(process.argv[2] || 9000))).url);
