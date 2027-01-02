// Positional sound effects, looping ambience and music with cross-fades. Every file is original or CC0 (see CREDITS.md).
import { assetURL } from './assets.js';
import { save } from './save.js';
import { clamp } from './util.js';

const FILES = 'step_grass0 step_grass1 step_grass2 step_grass3 step_concrete0 step_concrete1 step_concrete2 step_concrete3 step_wood0 step_wood1 step_wood2 step_wood3 step_snow0 step_snow1 step_snow2 step_snow3 casing1 casing2 casing3 reload_out reload_in reload_rack reload_shell hit_wood1 hit_wood2 hit_stone1 hit_stone2 hit_metal1 hit_metal2 hit_glass hit_soft hit_flesh1 hit_flesh2 land plank plank2 break_wood break_wood2 swing1 swing2 swing3 pick_wood1 pick_wood2 pick_wood3 pick_stone1 pick_stone2 pick_stone3 pick_metal1 pick_metal2 pick_soft1 pick_soft2 pick_weak explode1 explode2 chest_open chest_hum pickup ammo equip cloth drink bandage heal ui_hover ui_click ui_tab ui_pick ui_step ui_on ui_off ui_equip ui_back ui_open ui_error ui_buy edit_tick edit_done coins hitmark headshot elim shieldbreak shieldhit bus_horn glider splash swim dryfire bird1 bird2 gull shot_ar shot_burst shot_smg shot_pump shot_auto shot_sniper shot_pistol shot_launcher shot_revolver shot_dmr shot_lmg shot_double shot_quiet shot_bow shot_rail shot_ember shot_frost shot_solar shot_heavy shot_twin shot_wasp shot_spin shot_hunt shot_semi shot_lever shot_nade shot_charge shot_pull shot_bounce shot_swarm sink ping spin_up charge shot_gale gust shock pad door_open door_shut whiz step_dirt0 step_dirt1 step_dirt2 step_dirt3 step_sand0 step_sand1 step_sand2 step_sand3 step_metal0 step_metal1 step_metal2 step_metal3 place_stone place_metal break_stone break_metal knock card revive_done reboot_done chute_cut land_hard mate_down xp ui_play sting_chest rank_in rank_fill rank_crack rank_up rank_down sting_level count storm_alert far_light far_heavy trap_click trap_fire trap_set repair mark mark_foe mark_off'.split(' ');
const LOOPS = ['l_wind', 'l_ocean', 'l_forest', 'l_engine', 'l_storm', 'l_fire'];
/** looped where they happen: emote music, reviving, rebooting. fetched the first time they are heard */
/** songs from the custom folder: name -> address (custom.js) */
export const OWN = {};
export const SOURCES = 'e_hey e_cheer e_tada e_cruise e_break e_hand e_fest e_stomp e_whirl e_salsa e_swing e_slide e_pump e_twist e_toon e_boogie e_barn e_hands e_bear e_monkey e_ring e_calm e_hero e_temple e_ice e_waddle e_zombie e_spin e_drill revive_loop reboot_loop'.split(' '), MUSIC = ['music_battle', 'music_victory', 'music_defeat'];
/** the buttons. these are there before the first click, so that this one is heard as well */
const UI = 'ui_play ui_click ui_tab ui_pick ui_step ui_on ui_off ui_equip ui_back ui_open ui_hover ui_buy ui_error'.split(' ');
const VOL = { ui_hover: .25, ui_click: .6, ui_tab: .6, ui_pick: .6, ui_step: .5, ui_on: .6, ui_off: .6, ui_equip: .8, ui_back: .45, ui_open: .5, step_grass: .5, step_dirt: .5, step_sand: .5, step_metal: .5, mate_down: .7, casing: .35, l_wind: .35, l_ocean: .5, l_forest: .4, hitmark: .55, whiz: .6, bird1: .35, bird2: .35, gull: .35, chest_hum: .5, swim: .6 };

class AudioSystem {
  constructor() { this.buf = {}; this.pending = {}; this.loops = {}; this.voices = 0; this.L = { x: 0, y: 0, z: 0, yaw: 0 }; this.music = null; this.want = null; this.last = {}; this.src = new Map(); }
  /** must be called from a click/keypress */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; } const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return; const c = this.ctx = new AC(); this.master = c.createDynamicsCompressor(); this.master.threshold.value = -14; this.master.ratio.value = 5; this.master.attack.value = .003; this.out = c.createGain(); const soft = c.createWaveShaper(), pre = c.createGain(); pre.gain.value = .5; soft.curve = Float32Array.from({ length: 1025 }, (_, i) => .98 * Math.tanh((i / 512 - 1) * 2)); this.master.connect(this.out).connect(pre).connect(soft).connect(c.destination); this.sfx = c.createGain(); this.mus = c.createGain(); this.sfx.connect(this.master); this.mus.connect(this.master); this.volumes();
    // small shared echo so shots sit in the world
    const n = c.sampleRate * 1.1, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .22; this.rev.connect(rg).connect(this.sfx); this.fetchAll(); if (this.want) this.playMusic(this.want);
  }
  volumes() { if (!this.ctx) return; const s = save.settings; this.out.gain.value = s.master; this.sfx.gain.value = s.sfx; this.mus.gain.value = s.music * .42; }
  async load(n) { if (this.buf[n]) return this.buf[n]; return this.pending[n] ??= (async () => { try { const r = await fetch(OWN[n] || assetURL(`audio/${n}.mp3`)); if (!r.ok) throw new Error('HTTP ' + r.status); return this.buf[n] = await (this.ctx || (this.off ??= new OfflineAudioContext(1, 1, 44100))).decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('sound', n, e.message); return null; } })(); }
  async fetchAll() { const q = [...FILES, ...LOOPS]; await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) await this.load(q.shift()); })); }
  /** the sounds of the buttons, before the browser allows any sound */
  ready() { return Promise.all(UI.map(n => this.load(n))); }
  vol(n) { return VOL[n] ?? VOL[n.replace(/\d$/, '')] ?? 1; }
  /** o: {at:{x,y,z}, vol, rate, range, echo, gap} */
  play(n, o = {}) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const b = this.buf[n]; if (!b) { this.load(n); return; } const now = c.currentTime; if (o.gap && now - (this.last[n] || -9) < o.gap) return; let g = (o.vol ?? 1) * this.vol(n), pan = 0, cut = 0;
    if (o.at) { const dx = o.at.x - this.L.x, dy = (o.at.y || 0) - this.L.y, dz = o.at.z - this.L.z, d = Math.hypot(dx, dy, dz), R = o.range ?? 60; if (d > R) return; const k = clamp(1 - d / R); g *= k * k * (3 / (3 + d * .12)); const right = -dx * Math.cos(this.L.yaw) + dz * Math.sin(this.L.yaw); pan = clamp(right / Math.max(2, d), -.85, .85); cut = 800 + 17000 * k * k;
      // far away the crack of a shot is gone and only its boom rolls over the hills
      if (d > 45 && n.startsWith('shot_')) { const q = clamp((d - 45) / 60); this.play(/pump|auto|sniper|launcher|revolver|double|rail|ember|dmr|heavy|hunt|semi|lever|nade|charge|pull|swarm/.test(n) ? 'far_heavy' : 'far_light', { at: o.at, vol: (o.vol ?? 1) * q * 1.4, range: R * 1.25 }); g *= 1 - .7 * q; } }
    if (g < .004 || this.voices > 44) return; this.last[n] = now; const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = (o.rate ?? 1) * (o.fixed ? 1 : .96 + Math.random() * .08); const gn = c.createGain(); gn.gain.value = g; let node = s; if (cut && cut < 15000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; node.connect(f); node = f; } node.connect(gn); node = gn; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; } node.connect(this.sfx); if (o.echo) node.connect(this.rev); this.voices++; s.onended = () => { this.voices--; node.disconnect(); }; s.start(); return s;
  }
  /** a button. the very first click also switches the sound on, which takes a moment: it is played right after that */
  ui(n, vol = 1) { const c = this.ctx, go = () => this.play(n, { fixed: true, vol }); if (c?.state === 'running' && this.buf[n]) { go(); return; } if (!c || n === 'ui_hover') return; const t = performance.now(); Promise.all([c.resume(), this.load(n)]).then(() => { if (performance.now() - t < 700) go(); }).catch(() => { /* no sound allowed */ }); }
  /** set the level of a looping layer (0 stops it) */
  loop(n, v, rate = 1) {
    const c = this.ctx; if (!c) return; let l = this.loops[n]; if (!l) { if (v < .01) return; const b = this.buf[n]; if (!b) { this.load(n); return; } const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.sfx); s.start(); l = this.loops[n] = { s, g }; } l.g.gain.setTargetAtTime(v * this.vol(n), c.currentTime, .25); l.s.playbackRate.setTargetAtTime(rate, c.currentTime, .2);
    if (v < .01) { const x = l; delete this.loops[n]; setTimeout(() => { try { x.s.stop(); x.g.disconnect(); } catch { /* already stopped */ } }, 1200); }
  }
  /** keeps a small set of positioned loops playing: list = [{key, n, at, vol, once}]. anything not listed fades out */
  sources(list) {
    const c = this.ctx; if (!c) return; const now = c.currentTime, seen = new Set(); for (const o of list) {
      seen.add(o.key); let v = this.src.get(o.key); if (v && v.n !== o.n) { this.fade(v); this.src.delete(o.key); v = null; } if (!v) { const b = this.buf[o.n]; if (!b) { this.load(o.n); continue; } const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner?.() || c.createGain(); s.buffer = b; s.loop = !o.once; g.gain.value = 0; s.connect(g).connect(p).connect(this.sfx); s.start(); this.src.set(o.key, v = { n: o.n, s, g, p }); }
      let k = 1, pan = 0; if (o.at) { const dx = o.at.x - this.L.x, dz = o.at.z - this.L.z, d = Math.hypot(dx, (o.at.y || 0) - this.L.y, dz), q = clamp(1 - d / 45); k = q * q * (4 / (4 + d * .1)); pan = clamp((-dx * Math.cos(this.L.yaw) + dz * Math.sin(this.L.yaw)) / Math.max(3, d), -.8, .8); } v.g.gain.setTargetAtTime((o.vol ?? 1) * k, now, .08); if (v.p.pan) v.p.pan.setTargetAtTime(pan, now, .08);
    } for (const [k, v] of this.src) if (!seen.has(k)) { this.fade(v); this.src.delete(k); }
  }
  fade(v) { const c = this.ctx; v.g.gain.setTargetAtTime(0, c.currentTime, .09); setTimeout(() => { try { v.s.stop(); v.p.disconnect(); } catch { /* already stopped */ } }, 500); }
  silence() { for (const n in this.loops) this.loop(n, 0); }
  /** the music steps back while something else plays, for example the song of an emote in the lobby */
  hush(on) { const m = this.music; if (!m || !!m.low === !!on) return; m.low = on; m.g.gain.setTargetAtTime(on ? 0 : m.v, this.ctx.currentTime, on ? .12 : .5); }
  /** an own track of the page can be long: it is played while it comes in instead of being unpacked as a whole */
  stream(u) { const e = new Audio(u), s = this.ctx.createMediaElementSource(e); s.start = () => { e.loop = s.loop; e.play().catch(x => console.warn('music', x.message)); }; s.stop = () => { e.pause(); e.removeAttribute('src'); e.load(); s.disconnect(); }; return s; }
  async playMusic(n, o = {}) {
    this.want = n; if (!this.ctx) return; const old = this.music; if (old?.n === n) return; this.music = null; if (old) { old.g.gain.setTargetAtTime(0, this.ctx.currentTime, .5); setTimeout(() => { try { old.s.stop(); old.g.disconnect(); } catch { /* already stopped */ } if (/^track_/.test(old.n) && this.want !== old.n) { delete this.buf[old.n]; delete this.pending[old.n]; } /* a song needs as much memory as all the other sounds together */ }, 2500); } if (!n) return; const far = OWN[n], b = far || await this.load(n); if (!b || this.want !== n || this.music) return; const s = far ? this.stream(far) : this.ctx.createBufferSource(), g = this.ctx.createGain(); if (!far) s.buffer = b; s.loop = o.loop ?? true; g.gain.value = 0; g.gain.setTargetAtTime(o.vol ?? 1, this.ctx.currentTime, .5); s.connect(g).connect(this.mus); s.start(); this.music = { n, s, g, v: o.vol ?? 1 };
  }
}
export const audio = new AudioSystem();
