// Direct connections between browsers (WebRTC), for pages without a game server such as GitHub Pages. A small public service, the PeerJS
// broker, only introduces the browsers to each other; the game itself never passes through it. Another broker can be named in the page:
//   <meta name="driftfall-broker" content="wss://broker.example.com/">
import { PROTOCOL, newCode } from './hub.js';

let lib = null; const load = () => lib ??= new Promise((ok, no) => { if (!globalThis.RTCPeerConnection) { no(new Error('This browser has no WebRTC')); return; } const s = document.createElement('script'); s.src = new URL('../../vendor/peerjs/peerjs.min.js', import.meta.url).href; s.onload = () => ok(globalThis.peerjs.Peer); s.onerror = () => { lib = null; s.remove(); no(new Error('PeerJS could not be loaded')); }; document.head.append(s); });
/** everybody who opened the same page can meet, other copies of the game stay apart */
const site = () => { let h = 2166136261; for (const c of (location.host + location.pathname.replace(/[^/]*$/, '')).toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); }, idOf = name => `driftfall${PROTOCOL}-${site()}-${name}`;
function broker() { const c = document.querySelector('meta[name="driftfall-broker"]')?.content; if (!c) return {}; const u = new URL(c), secure = u.protocol === 'wss:'; return { host: u.hostname, port: +u.port || (secure ? 443 : 80), path: u.pathname, secure }; }
async function open(name, ms = 12000) {
  const Peer = await load(); return new Promise((ok, no) => { const p = new Peer(idOf(name), { debug: 0, ...broker() }); let done = false; const end = e => { if (done) return; done = true; clearTimeout(t); p.destroy(); no(e); }, t = setTimeout(() => end(new Error('No answer')), ms); p.on('error', end); p.on('close', () => end(new Error('Closed'))); p.on('open', () => { if (done) return; done = true; clearTimeout(t); ok(p); }); });
}

const PART = 60000;
/** one open connection to another browser, with the same handles as a socket on the server */
export class Wire {
  constructor(c) { this.c = c; this.part = ''; this.over = false; this.onmessage = this.onclose = null; c.on('data', d => { if (typeof d !== 'string') return; if (d[0] !== '~') { this.onmessage?.(d); return; } this.part += d.slice(2); if (this.part.length > 4e6) { this.kill(); return; } if (d[1] === '1') { const s = this.part; this.part = ''; this.onmessage?.(s); } }); c.on('close', () => this.end()); c.on('error', () => this.kill()); }
  get open() { return !this.over && this.c.open; }
  get load() { return this.c.dataChannel?.bufferedAmount || 0; }
  /** long messages travel in pieces: browsers limit the size of one */
  send(s) { if (!this.open) return; if (s.length <= PART) { this.c.send(s); return; } for (let i = 0; i < s.length; i += PART) this.c.send((i + PART >= s.length ? '~1' : '~0') + s.slice(i, i + PART)); }
  close() { if (this.over) return; setTimeout(() => this.kill(), 250); }   // what was just sent still gets out
  kill() { if (this.over) return; try { this.c.close(); } catch { /* already closed */ } this.end(); }
  end() { if (this.over) return; this.over = true; this.onclose?.(); }
}
/** this browser's address (its party code) and its connections */
export class Mesh {
  constructor() { this.code = ''; this.peer = null; this.wait = new Map(); this.onwire = null; this.dead = false; this.tries = 0; }
  async start() {
    for (let k = 0; ; k++) { this.code = newCode(); try { this.peer = await open(this.code); break; } catch (e) { if (e.type !== 'unavailable-id' || k > 3) throw e; } } const p = this.peer; if (this.dead) { p.destroy(); return; }
    p.on('connection', c => { const w = new Wire(c); c.on('open', () => this.onwire?.(w)); }); p.on('open', () => { this.tries = 0; }); p.on('error', e => { if (e.type === 'peer-unavailable') for (const [id, f] of this.wait) if (e.message.includes(id)) f('gone'); });
    p.on('disconnected', () => { if (!this.dead) this.timer = setTimeout(() => { if (!this.dead && p.disconnected && !p.destroyed) try { p.reconnect(); } catch { /* tried again at the next drop */ } }, Math.min(20000, 700 * 1.8 ** this.tries++)); });
  }
  /** connects to another browser. fails with 'gone' when nobody has that address */
  reach(name, ms = 12000) {
    return new Promise((ok, no) => { const p = this.peer, id = idOf(name); if (!p || p.disconnected || p.destroyed) { no(new Error('offline')); return; } const c = p.connect(id, { serialization: 'raw', reliable: true }); if (!c) { no(new Error('offline')); return; } let done = false; const end = why => { if (done) return; done = true; clearTimeout(t); this.wait.delete(id); if (why) { try { c.close(); } catch { /* never opened */ } no(new Error(why)); } else ok(new Wire(c)); }, t = setTimeout(() => end('silent'), ms); this.wait.set(id, end); c.on('open', () => end()); c.on('error', () => end('failed')); });
  }
  /** takes a well-known address, or returns null when somebody else has it */
  async claim(name) { try { return await open(name); } catch (e) { if (e.type === 'unavailable-id') return null; throw e; } }
  /** one question, one answer */
  async ask(name, m, ms = 7000) { const w = await this.reach(name, ms); try { return await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('silent')), 4000); w.onclose = () => { clearTimeout(t); no(new Error('closed')); }; w.onmessage = s => { clearTimeout(t); w.onclose = null; try { ok(JSON.parse(s)); } catch (e) { no(e); } }; w.send(JSON.stringify(m)); }); } finally { w.kill(); } }
  stop() { this.dead = true; clearTimeout(this.timer); this.peer?.destroy(); }
}
