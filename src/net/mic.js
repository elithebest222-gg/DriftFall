// Runs beside the page in the browser's sound thread: hands over what the microphone hears, 20 thousandths of a second at a time.
// Nothing leaves here while the microphone is off (0). 1: everything, while somebody holds the key to talk. 2, the open microphone: only while somebody speaks, so that a quiet room is never sent.
const FRAME = 960, BEFORE = 7, AFTER = 26;   // an open microphone also sends the moment before the first loud sound, so that no word loses its beginning, and half a second after the last one
class Mic extends AudioWorkletProcessor {
  constructor() {
    super(); this.mode = 0; this.gate = .0126; this.floor = .003; this.buf = new Float32Array(FRAME); this.reset(); this.k = 0;
    this.port.onmessage = ({ data: d }) => { if (d.gate) this.gate = d.gate; if (d.mode === undefined || d.mode === this.mode) return; if (this.mode === 2 && this.left) this.port.postMessage(false); this.mode = d.mode; this.reset(); };
  }
  reset() { this.n = 0; this.left = 0; this.loud = 0; this.old = []; }
  process([[x]]) { if (this.mode && x) for (let i = 0; i < x.length; i++) { this.buf[this.n++] = x[i]; if (this.n === FRAME) { this.n = 0; this.mode === 1 ? this.port.postMessage(this.buf.slice()) : this.listen(this.buf); } } return true; }
  /** is that somebody speaking? louder than the player has set, and louder than what is there all the time (a fan, a computer) */
  listen(f) {
    let q = 0; for (let i = 0; i < FRAME; i += 2) q += f[i] * f[i]; const r = Math.sqrt(q / (FRAME / 2)); this.floor = r < this.floor ? this.floor + (r - this.floor) * .2 : Math.min(.05, this.floor * 1.004 + 2e-6);
    this.loud = r > Math.max(this.gate, Math.min(this.gate * 3, this.floor * 2.2)) ? this.loud + 1 : 0; if (this.loud > 1 || (this.loud && this.left)) this.left = AFTER; if (!(this.k = (this.k + 1) % 3)) this.port.postMessage(r);
    if (!this.left) { this.old.push(f.slice()); if (this.old.length > BEFORE) this.old.shift(); return; } for (const o of this.old) this.port.postMessage(o); this.old = []; this.port.postMessage(f.slice()); if (!--this.left) this.port.postMessage(false);
  }
}
registerProcessor('mic', Mic);
