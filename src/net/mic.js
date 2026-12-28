// Runs beside the page in the browser's sound thread: hands over what the microphone hears, 20 thousandths of a second at a time, but only while somebody holds the key to talk.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.on = false; this.buf = new Float32Array(960); this.n = 0; this.port.onmessage = e => { this.on = e.data === true; this.n = 0; }; }
  process([[x]]) { if (this.on && x) for (let i = 0; i < x.length; i++) { this.buf[this.n++] = x[i]; if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice()); this.n = 0; } } return true; }
}
registerProcessor('mic', Mic);
