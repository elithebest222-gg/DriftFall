// Everything the local player sees and hears of a match: camera modes, visibility, emote and interaction sounds, vans, cards, ambience.
import { Daylight } from './daylight.js';
import * as THREE from '../vendor/three/three.module.js';
import { EMOTES, WEAPONS } from './config.js';
import { audio } from './audio.js';
import { save } from './save.js';
import { points } from './assets.js';
import { makeItem } from './animation.js';
import { U } from './materials.js';
import { PadLights } from './pads.js';
import { clamp, damp, lerp, wrap } from './util.js';

const D = new THREE.Vector3(); let ringGeo, beamGeo; const flat = {}, glow = c => flat[c] ??= new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
export class Show {
  constructor(g) {
    this.g = g; this.t = 0; this.amb = 0; this.pads = new PadLights(g); this.cards = new Map(); this.vans = []; ringGeo ??= new THREE.RingGeometry(1.5, 1.8, 24).rotateX(-Math.PI / 2); beamGeo ??= new THREE.CylinderGeometry(.5, .5, 60, 10, 1, true).translate(0, 30, 0);
    if (g.team.on) for (const v of g.world.vans || []) { const m = new THREE.Group(), icon = makeItem('i_card', 0, false).root; icon.scale.setScalar(2.6); icon.position.y = 4.1; const r = new THREE.Mesh(ringGeo, glow('#38d6ff')); r.scale.setScalar(2.1); r.position.y = .08; m.add(icon, r); m.position.set(v.x, v.y, v.z); m.visible = false; g.scene.add(m); this.vans.push({ v, m, icon, r }); }
  }
  update(dt) {
    const g = this.g; this.t += dt; g.control?.weak(dt); g.builder?.pv.tick(dt); g.fx.ambient(dt, g.cam.position, g.world); g.fx.update(dt); this.render(dt); this.teamplay(dt); this.pads.update(dt); this.ailing(dt); this.emotes(dt); this.sounds(dt);
  }
  // ---------------------------------------------------------------- picture
  /** watching somebody else: over their shoulder, looking where they look. the camera never goes around them by itself */
  behind(a, r, dt, ph) { const k = this.seen === a ? 1 - Math.exp(-dt * 7) : 1; if (k === 1) r.snap = true; this.seen = a; r.yaw = wrap(r.yaw + wrap(a.yaw - r.yaw) * k); r.pitch += ((a.pitch || 0) - r.pitch) * k; r.follow(a, dt, { glide: a.mode === 'glide' || a.mode === 'dive', fall: a.mode === 'dive' ? clamp(-a.vy / 56) : 0, physics: ph }); }
  render(dt) {
    { const g = this.g, p = g.player; if (!p.alive && !g.over && !g.view?.alive) g.view = g.actors.find(a => a.alive && a.team === p.team) || g.view; }   // whoever was watched is out too: on to the next one
    const g = this.g, p = g.player, r = g.rig, ph = g.world.physics, over = g.over, v = g.view?.alive || over ? g.view : p; let fx = p.x, fy = p.y, fz = p.z;
    if ((g.phase === 'count' || p.mode === 'bus') && g.bus) { const b = g.bus; if (this.aboard !== b) { this.aboard = b; r.yaw = b.yaw; r.pitch = -.22; } /* behind the bus from the first moment, and from then on it only turns when the player turns it */ r.orbit(b.x, b.y, b.z, 17, 5, dt); fx = b.x; fz = b.z; fy = 0; }
    else if (!p.alive) { const q = p.deadT < 2.2 || !v?.alive ? p : v; if (q === p) r.orbit(q.x, q.y, q.z, 4.4, 1.3, dt, ph); else this.behind(q, r, dt, ph); fx = q.x; fy = q.y; fz = q.z; }
    else { const it = p.inv.current(), w = it?.type === 'weapon' && !p.building && !p.downed ? WEAPONS[it.id] : null; r.follow(p, dt, { ads: p.ads, zoom: w?.zoom, scope: w?.scope, sight: w?.sight && save.settings.sight, building: p.building, glide: p.mode === 'glide' || p.mode === 'dive', fall: p.mode === 'dive' ? clamp(-p.vy / 56) : 0, sprint: p.sprinting, physics: ph }); }
    g.lv.set(fx, fy, fz); g.viewY = fy; U.player.value.set(fx, fy, fz); const cp = g.cam.position; audio.L.x = cp.x; audio.L.y = cp.y; audio.L.z = cp.z; audio.L.yaw = r.yaw; const cf = D.set(Math.sin(r.yaw), 0, Math.cos(r.yaw)), gun = p.alive && p.ads ? WEAPONS[p.inv.current()?.id] : null, sighted = !!gun?.sight && save.settings.sight && r.ads > .8, scoped = (gun?.scope && r.ads > .55) || sighted; g.scoped = !!scoped; g.sighted = sighted;
    const lite = !!g.quality?.lite;
    for (const a of g.actors) {
      if (a.borne || a.rode) a.seat(); const G = a.char.group; if (a.mode === 'bus' || a.hidden) { G.visible = false; continue; } const dx = a.x - cp.x, dz = a.z - cp.z, d = Math.hypot(dx, dz, a.y - cp.y), sky = a.mode === 'dive' || a.mode === 'glide', gone = !a.alive && a.deadT > 3.2; let vis = !gone && d < (sky ? 520 : 210); const behind = dx * cf.x + dz * cf.z < -4 && d > 14; if (a === p) vis = vis && !(p.alive && (r.near || scoped)); if (vis !== G.visible) G.visible = vis; if (!vis && a !== p) { a.char.phase = Math.random(); continue; }
      a.char.setLOD(d < 24 ? 0 : d < 62 ? 1 : lite && d > 120 && !scoped ? 3 : 2, a === p || d < (lite ? 8 : 14)); a.acc = (a.acc || 0) + dt; const ev = a === p || (d < (lite ? 20 : 32) && !behind) ? 1 : behind ? 8 : d < (lite ? 50 : 90) ? 2 : d < (lite ? 100 : 160) || scoped ? 4 : lite ? 8 : 6; /* so many frames pass before a body moves again */ if ((g.frame + a.id) % ev === 0 || !dt) { a.animate(a.acc); a.acc = 0; } if (!a.alive && a.deadT > 2.4) G.position.y -= (a.deadT - 2.4) * .6;
    }
    g.world.fence(g.phase === 'ready' || g.phase === 'round', dt); g.world.update(dt, g.cam, g.lv); if (g.mode.br && g.storm) (g.day ||= new Daylight(g.world)).update(dt, g.mode.quick ? 0 : g.storm.passed, g.phase === 'count' || p.mode === 'bus' ? undefined : g.storm.outside(fx, fz)); g.ui.frame(g, dt);
  }
  /** holograms over working vans, reboot cards and the light they give off */
  teamplay(dt) {
    const g = this.g, T = g.team; if (!T.on) return; const p = g.player, held = T.held(p).length > 0; for (const { v, m, icon, r } of this.vans) { const d = Math.hypot(v.x - g.lv.x, v.z - g.lv.z), on = !(v.cool > 0) && d < 260; m.visible = on; if (!on) continue; icon.rotation.y += dt * 1.4; icon.position.y = 4.1 + Math.sin(this.t * 2) * .12; r.material = glow(held ? '#ffe04a' : '#38d6ff'); r.visible = d < 60; }
    for (const c of T.cards) { let m = this.cards.get(c); if (!m) { m = new THREE.Group(); const k = makeItem('i_card', 0, false).root; k.scale.setScalar(1.8); m.add(k, new THREE.Mesh(ringGeo, glow('#38d6ff'))); m.children[1].scale.setScalar(.36); m.children[1].position.y = .05; if (c.team === p.team) { const b = new THREE.Mesh(beamGeo, glow('#38d6ff')); b.scale.set(.35, .5, .35); m.add(b); } g.scene.add(m); this.cards.set(c, m); } m.position.set(c.x, c.y, c.z); m.children[0].position.y = .75 + Math.sin(this.t * 2.4) * .08; m.children[0].rotation.y += dt * 1.8; }
    for (const [c, m] of this.cards) if (!T.cards.has(c)) { m.removeFromParent(); this.cards.delete(c); }
  }
  /** flames and frost on whoever was hit by the weapons that do that */
  ailing(dt) { if ((this.ailT = (this.ailT || 0) - dt) > 0) return; this.ailT = .05; const g = this.g; for (const a of g.actors) { if (!(a.burnT > 0 || a.chillT > 0) || !a.alive || a.hidden || !a.char.group.visible || g.near(a.x, a.z) > 90) continue; if (a.burnT > 0) g.fx.flames(a.x, a.y + .1, a.z, 1); if (a.chillT > 0) g.fx.frost(a.x, a.y, a.z, 1); } }
  /** dances carry their music with them, holds (reviving, rebooting) their own loop; the closest ones win */
  emotes() { const g = this.g, L = []; for (const a of g.actors) { if (!a.alive || a.hidden) continue; const s = a.emote ? EMOTES[a.emote]?.snd : a.task?.kind === 'revive' ? 'revive_loop' : a.task?.kind === 'reboot' ? 'reboot_loop' : null; if (!s) continue; const d = Math.hypot(a.x - g.lv.x, a.z - g.lv.z); if (d < 45) L.push({ key: a.id, n: s, at: a, d, once: a.emote && (!EMOTES[a.emote].loop || !!EMOTES[a.emote].say), vol: a.emote ? 1 : .7 }); } for (const a of g.actors) if (a.burnT > 0 && a.alive && !a.hidden) { const d = Math.hypot(a.x - g.lv.x, a.z - g.lv.z); if (d < 30) L.push({ key: 'f' + a.id, n: 'l_fire', at: a, d, vol: .9 }); } L.sort((x, y) => x.d - y.d); audio.sources(L.slice(0, 4)); }
  // ---------------------------------------------------------------- ambience
  sounds(dt) {
    this.amb -= dt; if (this.amb > 0) return; this.amb = .15; const g = this.g, p = g.lv, w = g.world, me = g.player, mode = me.alive ? me.mode : 'ground', bus = mode === 'bus', dive = mode === 'dive', glide = mode === 'glide', fast = me.alive && !me.grounded ? clamp((-me.vy - 8) / 34) : 0; audio.loop('l_engine', bus ? .7 : g.bus ? clamp(1 - g.near(g.bus.x, g.bus.z) / 160) * .5 : 0); if (!w.field) return;
    const land = w.heightAt(p.x, p.z), ice = w.icy, shore = clamp(1 - Math.abs(land) / 14) * (Math.hypot(p.x, p.z) > (w.own ? w.own.R * .8 : w.kind === 'reload' ? 125 : w.kind === 'homestead' ? 200 : 260) ? 1 : ice ? 0 : .35), out = g.storm ? g.storm.outside(p.x, p.z) : -999; audio.loop('l_wind', dive ? .9 + fast * .9 : glide ? .75 : Math.max(clamp(p.y / 60) * .7 + (ice ? .28 : .12), fast * 1.2), dive ? 1.15 + fast * .45 : glide ? 1.1 : 1 + fast * .4); audio.loop('l_ocean', bus || dive || glide ? 0 : shore * .8); audio.loop('l_forest', bus || dive || glide || p.y < 2 || ice ? 0 : .5); audio.loop('l_storm', g.storm ? clamp(1 + out / 45) * (g.storm.state === 'shrink' ? 1.1 : .8) : 0, g.storm?.state === 'shrink' ? 1.12 : 1);
    if (Math.random() < .018 && !bus) audio.play(shore > .5 ? 'gull' : Math.random() < .5 ? 'bird1' : 'bird2', { at: { x: p.x + (Math.random() - .5) * 40, y: p.y + 8, z: p.z + (Math.random() - .5) * 40 }, vol: ice ? .5 : 1.4, range: 70 });
  }
  dispose() { this.pads.dispose(); for (const { m } of this.vans) m.removeFromParent(); for (const m of this.cards.values()) m.removeFromParent(); audio.sources([]); }
}
void points;
