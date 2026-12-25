// A match on its own thread, so one busy match never slows down the lobby or another match.
import { parentPort, workerData } from 'node:worker_threads';
import { Match, TICK, loadModels } from './match.mjs';

await loadModels(); let M = null, last = 0, box = [];
const flush = () => { if (box.length) { parentPort.postMessage({ t: 'send', m: box }); box = []; } };
function begin(o) { M = new Match(o, { send: (uid, s) => box.push([uid, s]), post: m => { flush(); parentPort.postMessage(m); } }); last = performance.now(); parentPort.postMessage({ t: 'up' }); loop(); }
function loop() {
  const now = performance.now(); if (now - last > 400) last = now - TICK * 1000;   // the machine paused: do not race to catch up
  while (now - last >= TICK * 1000 && !M.closed) { last += TICK * 1000; M.step(); } flush(); if (!M.closed) setTimeout(loop, Math.max(1, TICK * 1000 - (performance.now() - last)));
}
parentPort.on('message', m => { try { if (m.t === 'begin') begin(m.o); else if (!M) return; else if (m.t === 'in') { let q; try { q = JSON.parse(m.s); } catch { return; } if (q && typeof q === 'object') M.receive(m.uid, q); } else if (m.t === 'join') { M.connect(m.uid); flush(); } else if (m.t === 'off') M.disconnect(m.uid); else if (m.t === 'leave') M.leave(m.uid); else if (m.t === 'close') M.close(); } catch (e) { console.error('match', e); parentPort.postMessage({ t: 'crash', error: String(e?.message || e) }); } });
if (workerData?.o) begin(workerData.o); else parentPort.postMessage({ t: 'warm' });
