// Stand-ins for everything a server does not have: models, sound, particles and screens. They turn calls into events for the players who should notice.
import * as THREE from '../../vendor/three/three.module.js';
import { GLTFLoader } from '../../vendor/three/addons/loaders/GLTFLoader.js';
import { harvest, finishModels } from '../assets.js';
import { LOOKS } from '../models/people.js';
import { skinFor } from '../config.js';
import { made } from '../custom.js';
import { pack, UI_CALLS, FX_CALLS } from './wire.js';

const clips = {}, NODE = !!globalThis.process?.versions?.node;
/** a model file as an ArrayBuffer: from the disk on a server, over the network in a browser */
async function file(n) { const u = new URL('../../assets/models/' + n, import.meta.url); if (NODE) { const b = await (await import('node:fs/promises')).readFile(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } const r = await fetch(u); if (!r.ok) throw new Error(`${n} could not be loaded (${r.status})`); return r.arrayBuffer(); }

/** geometry (for collision sizes) and the length of every animation */
let loading = null;
export const loadModels = () => loading ??= (async () => {
  const gl = new GLTFLoader(); for (const f of ['gear', 'world', 'furniture']) harvest((await gl.parseAsync(await file(f + '.glb'), '')).scene);
  for (const s of ['m', 'f']) { const b = await file(`anim_${s}.bin`), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); clips[s] = Object.fromEntries(h.clips.map(c => [c.name, c])); } finishModels();
})();

/** has the same handles as Character. animations that others should see become events */
export class Ghost {
  constructor(look, actor, relay) { this.a = actor; this.relay = relay; this.pack = clips[LOOKS[skinFor(look.outfit)]?.sex || 'm']; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.s = {}; this.one = { lo: null, up: null }; this.phase = 0; this.hip = 0; this.lod = 0; this.gun = null; this.hold = null; this.boltT = 0; this.reload = null; }
  meta(n) { return this.pack[n] || made[n]; }
  play(n, o = {}) { const m = this.meta(n), one = { name: n, loop: !!o.loop }; if (!m) throw new Error('No animation ' + n); for (const h of o.half ? [o.half] : ['lo', 'up']) this.one[h] = one; if (n !== 'death') this.relay.add(['c', this.a.id, n, pack(o)], this.a, 130); return one; }
  stop(half) { for (const h of half ? [half] : ['lo', 'up']) if (this.one[h]) { this.one[h] = null; this.relay.add(['x', this.a.id, half || 0], this.a, 130); } }
  busy(h = 'up') { return !!this.one[h]; }
  equip(w) { this.hold = w; this.one.up = null; this.reload = null; } setGlider() {} kick() {} setLOD() {} update() {} muzzle() { return null; } eject() { return null; }
  startReload(d) { this.relay.add(['r', this.a.id, Math.round(d * 100) / 100, this.a.inv.current()?.id], this.a, 90); }
  dispose() { this.group.removeFromParent(); }
}

const nothing = () => {};
/** collects what happened during a tick. each entry: who caused it (and predicted it), for whom, where and how far it carries */
export class Relay {
  constructor() { this.list = []; this.g = null; this.hp = new Map(); this.fx = new Proxy({ scale: 1 }, { get: (t, n) => n in FX_CALLS ? (...a) => this.effect(n, a) : n in t ? t[n] : nothing }); this.all = this.screen(null); }
  /** at = {x, z}, range in metres. without them everybody gets it */
  add(data, at, range, to) { this.list.push({ s: JSON.stringify(data), src: this.g?.src || null, at: at ? { x: at.x, z: at.z } : null, r: range, to: to || null }); }
  state(data) { this.list.push({ s: JSON.stringify(data), src: null, at: null, r: 0, to: null }); }
  effect(n, a) { let at = a[0]; if (typeof at === 'number') at = n === 'splash' ? { x: a[0], z: a[1] } : { x: a[0], z: a[2] }; this.add(['f', n, ...a.map(v => pack(v))], at, FX_CALLS[n]); }
  sound(n, o = {}) { if (!o.at || o.fixed) return; const at = o.at, d = ['a', n, Math.round(at.x * 10) / 10, Math.round((at.y || 0) * 10) / 10, Math.round(at.z * 10) / 10, Math.round((o.vol ?? 1) * 100) / 100, o.range ?? 60]; if (o.echo || o.gap || o.rate) d.push(o.rate || 0, o.echo ? 1 : 0, o.gap || 0); this.add(d, at, o.range ?? 60); }
  /** the interface of one player, or of everyone */
  screen(a) { const calls = {}; return new Proxy({}, { get: (_, n) => n === 'result' ? r => this.onResult?.(a, r) : !UI_CALLS.has(n) ? nothing : calls[n] ??= (...v) => this.list.push({ s: JSON.stringify(['u', n, ...v.map(x => pack(x))]), src: null, at: null, r: 0, to: a }) }); }
}
