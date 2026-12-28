// Runs one match at its own pace inside a worker: a Node thread on a server, a web worker in a browser that hosts.
import { Match, TICK, loadModels } from './match.js';
import { loadCustom } from '../custom.js';
import { MODES } from '../config.js';
import { needMap } from '../ownmap.js';

/** port: {post(message), listen(function)} */
export async function run(port) {
  await loadModels(); await loadCustom(true); let M = null, last = 0, box = []; const here = new Set();   /* who is connected right now */
  const flush = () => { if (box.length) { port.post({ t: 'send', m: box }); box = []; } };
  const loop = () => {
    const now = performance.now(); if (now - last > 400) last = now - TICK * 1000;   // the machine paused: do not race to catch up
    while (now - last >= TICK * 1000 && !M.closed) { last += TICK * 1000; M.step(); if (M.next) again(M.next); } flush(); if (!M.closed) setTimeout(loop, Math.max(1, TICK * 1000 - (performance.now() - last)));
  };
  const make = o => new Match(o, { send: (uid, s) => box.push([uid, s]), post: m => { flush(); port.post(m); } });
  /** a tournament goes on: the next match, for the same people */
  const again = o => { M = make(o); last = performance.now(); for (const uid of here) M.connect(uid); };
  let wait = null; const begin = async o => { wait = []; await needMap(MODES[o.mode].map); M = make(o); last = performance.now(); port.post({ t: 'up' }); const L = wait; wait = null; L.forEach(take); loop(); };
  const crash = e => { console.error('match', e); port.post({ t: 'crash', error: String(e?.message || e) }); };
  const take = m => {
    try {
      if (m.t === 'begin') begin(m.o).catch(crash); else if (wait) wait.push(m); else if (!M) return; else if (m.t === 'in') { let q; try { q = JSON.parse(m.s); } catch { return; } if (q && typeof q === 'object') M.receive(m.uid, q); }
      else if (m.t === 'join') { here.add(m.uid); M.connect(m.uid); flush(); } else if (m.t === 'off') { here.delete(m.uid); M.disconnect(m.uid); } else if (m.t === 'leave') { here.delete(m.uid); M.leave(m.uid); } else if (m.t === 'close') M.close();
    } catch (e) { crash(e); }
  };
  port.listen(take);
  port.post({ t: 'warm' });
}
