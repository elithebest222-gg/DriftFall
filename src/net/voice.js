// Voices: what the microphone hears is packed small (Opus, about 3 KB for a second), goes to the friends in the party and is played there. Nothing is kept anywhere.
import { audio } from '../audio.js';

const RATE = 48000, PART = 60000, CODEC = { codec: 'opus', sampleRate: RATE, numberOfChannels: 1 }, REST = 25000;   // PART: millionths of a second in one packet. REST: after this long without talking the microphone is given back
export const canTalk = () => !!(globalThis.AudioEncoder && globalThis.AudioDecoder && globalThis.AudioWorkletNode && globalThis.navigator?.mediaDevices?.getUserMedia);
const pack = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); }, unpack = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** the own microphone. send(text) gets the packets */
export class Mic {
  constructor(send) { this.send = send; this.on = false; this.level = 0; this.stream = null; }
  /** has this page already been allowed to listen? 'granted', 'prompt' or 'denied' */
  static async asked() { try { return (await navigator.permissions.query({ name: 'microphone' })).state; } catch { return 'prompt'; } }
  /** asks the browser for the microphone and gets everything ready. throws when it is not allowed or there is none */
  open() { if (this.opening) return this.opening; const p = this.opening = this.start(); p.catch(() => { if (this.opening === p) this.close(); }); return p; }
  async start() {
    const me = this.run = {}, s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (this.run !== me) { for (const t of s.getTracks()) t.stop(); throw new Error('stopped'); } this.stream = s; s.getAudioTracks()[0].onended = () => this.close();
    const c = this.ctx = new AudioContext({ sampleRate: RATE }); await c.audioWorklet.addModule(new URL('./mic.js', import.meta.url)); if (this.run !== me) throw new Error('stopped'); const n = this.node = new AudioWorkletNode(c, 'mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' }); c.createMediaStreamSource(s).connect(n); n.port.onmessage = e => this.heard(e.data); if (c.state === 'suspended') await c.resume();
    let t = 0; const E = this.enc = new AudioEncoder({ output: p => { const b = new Uint8Array(p.byteLength); p.copyTo(b); this.out.push(pack(b)); this.len += p.duration || PART; if (this.len >= PART * .9) this.ship(); }, error: e => { console.warn('voice', e.message); this.close(); } }); this.out = []; this.len = 0;
    const o = { ...CODEC, bitrate: 24000 }, fine = { ...o, opus: { frameDuration: PART, application: 'voip' } }; let k = o; try { if ((await AudioEncoder.isConfigSupported(fine)).supported) k = fine; } catch { /* an older browser does not know these */ } if (this.run !== me) throw new Error('stopped'); E.configure(k); this.clock = n => { const at = t; t += n * 1e6 / RATE; return at; }; if (this.on) n.port.postMessage(true);
  }
  heard(f) { let q = 0; for (let i = 0; i < f.length; i += 4) q += f[i] * f[i]; this.level = Math.sqrt(q / (f.length / 4)); if (this.enc?.state !== 'configured' || this.enc.encodeQueueSize > 20) return; const d = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: f.length, numberOfChannels: 1, timestamp: this.clock(f.length), data: f }); this.enc.encode(d); d.close(); }
  ship() { if (this.out.length) this.send(this.out.join('.')); this.out = []; this.len = 0; }
  /** hold: true while the key is down */
  talk(hold) {
    this.on = hold; clearTimeout(this.rest); this.node?.port.postMessage(hold); if (hold) return; this.level = 0; const E = this.enc; if (E?.state === 'configured') E.flush().then(() => { if (!this.on) this.ship(); }, () => {}); this.rest = setTimeout(() => this.close(), REST);
  }
  /** gives the microphone back: the browser takes its red dot away */
  close() { clearTimeout(this.rest); this.run = this.opening = null; for (const t of this.stream?.getTracks() || []) t.stop(); this.stream = this.node = null; if (this.enc && this.enc.state !== 'closed') this.enc.close(); this.enc = null; this.ctx?.close().catch(() => {}); this.ctx = null; this.level = 0; }
}
/** the voice of one friend */
export class Voice {
  constructor() { this.at = 0; this.t = 0; this.bad = 0; this.last = -1e9; }
  /** s: packets as text. vol: 0..2 */
  hear(s, vol) {
    const c = audio.ctx; this.last = performance.now(); if (!c || c.state !== 'running' || vol <= 0 || this.bad > 5) return; if (!this.gain) { this.gain = c.createGain(); this.gain.connect(audio.out); } this.gain.gain.value = vol;
    try { if (this.dec?.state !== 'configured') { this.dec = new AudioDecoder({ output: d => this.play(d), error: () => { this.bad++; } }); this.dec.configure(CODEC); } for (const p of s.split('.').slice(0, 6)) { const b = unpack(p); if (!b.length || b.length > 1400) continue; this.dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: this.t, data: b })); this.t += PART; } } catch { this.bad++; }
  }
  /** one packet after the other, a little later than they come in, so that an uneven connection does not tear the words */
  play(d) { const c = audio.ctx, n = d.numberOfFrames, b = c.createBuffer(1, n, d.sampleRate); d.copyTo(b.getChannelData(0), { planeIndex: 0, format: 'f32-planar' }); d.close(); const now = c.currentTime; if (this.at < now + .01) this.at = now + .1; else if (this.at > now + .7) return; const s = c.createBufferSource(); s.buffer = b; s.connect(this.gain); s.start(this.at); this.at += b.duration; this.played = (this.played || 0) + b.duration; }
  close() { if (this.dec && this.dec.state !== 'closed') this.dec.close(); this.gain?.disconnect(); this.gain = null; }
}
