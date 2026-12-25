// The match worker of a browser that hosts. Messages that arrive while the game is still loading wait in line.
let hear = null; const early = []; self.onmessage = e => hear ? hear(e.data) : early.push(e.data);
try { const { run } = await import('./runner.js'); await run({ post: m => self.postMessage(m), listen: f => { hear = f; for (const m of early.splice(0)) f(m); } }); } catch (e) { console.error('match worker', e); self.postMessage({ t: 'crash', error: String(e?.message || e) }); }
