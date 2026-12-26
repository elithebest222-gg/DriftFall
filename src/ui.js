// The match interface: HUD, floating plates and numbers, prompts, emote wheel. Sheets (pause, inventory, results) live in sheets.js.
// Every method below `events` can also be called by the server on behalf of a remote match, so they only take plain values.
import * as THREE from '../vendor/three/three.module.js';
import { CONSUMABLES, EMOTES, MATERIALS, RARITY, WEAPONS } from './config.js';
import { itemColor, itemDef, itemRarity } from './inventory.js';
import { img, rarityVars } from './thumbs.js';
import { keyLabel } from './input.js';
import { save, level } from './save.js';
import { levelInfo } from './progress.js';
import { audio } from './audio.js';
import { clamp, fmtTime, wrap } from './util.js';
import { ICON, PIECE_ICON, cls, esc, h, htm, key, put, sty, vis } from './dom.js';
import { drawBig, drawCompass, drawMini } from './mapview.js';
import { inventorySheet, pauseSheet, resultScreen } from './sheets.js';

const V = new THREE.Vector3(), DEG = 180 / Math.PI;
export class UI {
  constructor(root, app) { this.root = root; this.app = app; this.g = null; this.modal = false; this.sheet = null; this.hud = null; this.lockEl = h('div', 'lock', '<span>Click to play</span>'); this.lockEl.hidden = true; root.append(this.lockEl); this.nums = []; this.plates = new Map(); this.later = new Set(); }
  wait(f, ms) { const t = setTimeout(() => { this.later.delete(t); f(); }, ms); this.later.add(t); return t; }

  // ================================================================ building the HUD
  begin(g) {
    this.end(); this.g = g; const H = this.hud = h('div'); H.id = 'hud'; const add = (k, c, html) => { const e = this[k] = h('div', c, html); H.append(e); return e; }; this.t = 0;
    add('scope', 'scope').hidden = true; add('vig', 'vig'); add('vst', 'vig st'); add('vdn', 'vig dn'); add('dirs', 'dirs'); add('plateBox', ''); add('numBox', ''); add('cross', 'cross', '<i class="u"></i><i class="d"></i><i class="l"></i><i class="r"></i><i class="dot"></i>'); this.cr = [...this.cross.children]; add('hm', 'hm');
    this.compass = h('canvas', 'compass'); H.append(this.compass); this.cctx = this.compass.getContext('2d'); if (g.mode.goal) { add('scoreEl', 'score', `<div class="side"><span>${esc(save.name)}</span><b>0</b></div><div class="side b"><span></span><b>0</b></div><span class="goal">First to ${g.mode.goal}</span>`); this.sc = this.scoreEl.querySelectorAll('b'); this.foeName = this.scoreEl.querySelector('.b span'); } else this.scoreEl = null;
    const tr = add('tr', 'tr'); this.mini = h('canvas', 'mini'); tr.append(this.mini); this.mctx = this.mini.getContext('2d'); this.mrow = h('div', 'mrow'); tr.append(this.mrow); if (g.mode.br) { this.mrow.innerHTML = `<span class="st">${ICON.clock}<b></b></span><span>${ICON.man}<b></b></span><span>${ICON.elim}<b></b></span>`; this.mr = this.mrow.querySelectorAll('b'); this.stBox = this.mrow.firstChild; } else this.mrow.remove();
    this.builds = h('div', 'builds'); tr.append(this.builds); this.bEl = {}; for (const k in PIECE_ICON) { const e = this.bEl[k] = h('div', '', PIECE_ICON[k] + key(k)); this.builds.append(e); }
    add('matsEl', 'mats'); this.mEl = {}; for (const k in MATERIALS) { const e = this.mEl[k] = h('div', '', img('mat', k) + '<span></span>'); this.matsEl.append(e); } add('ammo', 'ammo', '<div class="w"></div><div class="n"><span></span><small></small></div>'); [this.amW, this.amN] = this.ammo.children; [this.amA, this.amB] = this.amN.children;
    add('bottom', 'bottom', '<div class="vitals"><div class="bar sh"><u></u><i></i><b></b></div><div class="bar hp"><u></u><i></i><b></b></div></div>'); this.bs = [...this.bottom.querySelectorAll('.bar')].map(e => [...e.children]); const sl = h('div', 'slots'); this.bottom.append(sl); this.sEl = []; for (let i = -1; i < 5; i++) { const e = h('div', 'slot' + (i < 0 ? ' pick' : ''), `<kbd>${keyLabel(i < 0 ? 'pickaxe' : 'slot' + (i + 1))}</kbd><div></div>`); if (i < 0) e.lastChild.innerHTML = img('pickaxe', g.player.look.pickaxe || 'default'); sl.append(e); this.sEl.push(e); }
    add('feedEl', 'feed'); add('teamEl', 'team'); this.tEl = []; add('xpBox', 'xps'); add('xpBar', 'xpbar', '<b></b><i></i>'); add('pickedEl', 'picked'); add('bannerEl', 'banner', '<h3></h3><p></p>'); add('toastEl', 'toast'); add('prompt', 'prompt').hidden = true; add('countEl', 'count').hidden = true; add('pieceEl', 'piece', '<span></span><i></i>').hidden = true; add('useEl', 'use', '<span></span><i></i>').hidden = true; add('spec', 'spec').hidden = true; add('fpsEl', 'fps'); add('netEl', 'net').hidden = true;
    add('downEl', 'down', '<h3>Knocked down</h3><div class="bar"><i></i></div><p></p>').hidden = true; add('editEl', 'edit').hidden = true; add('bhint', 'bhint').hidden = true; add('bigmap', 'bigmap').hidden = true; this.bm = h('canvas'); this.bigmap.append(this.bm, h('p', '', `${key('map')} closes the map`));
    add('hint', 'hint'); const n = save.stats.matches || 0, L = (a, t) => `<div>${a.map(key).join('')}<span>${t}</span></div>`, tips = g.mode.practice || g.mode.creative || n < 3; this.hint.innerHTML = tips ? L(['fwd', 'left', 'back', 'right'], 'Move') + L(['sprint'], 'Sprint') + L(['crouch'], 'Crouch, or slide while sprinting') + L(['wall', 'floor', 'ramp', 'roof'], 'Build') + L(['edit'], 'Edit a piece you built') + L(['mat'], 'Change material') + L(['use'], 'Open, pick up, revive') + L(['emote'], 'Hold for emotes') + L(['inv'], g.mode.practice || g.mode.creative ? 'Items and weapons' : 'Inventory') : ''; vis(this.hint, tips); this.hintT = g.mode.br ? 24 : 40; add('wheel', 'wheel').hidden = true;
    this.root.append(H); this.fps = 60; this.plates.clear(); this.nums = []; this.hurtA = 0; this.wOn = false; this.wT = 0; this.xpT = 0; this.xpNow = save.xp; this.xpLv = level(); this.roster(); this.resize();
  }
  /** one row per teammate; rebuilt when somebody joins or leaves */
  roster() { const g = this.g; if (!this.hud) return; this.teamEl.textContent = ''; this.tEl = !g.mode.br || g.mode.team < 2 ? [] : g.actors.filter(a => a.team === g.player.team && a !== g.player).map(a => { const e = h('div', 'mate', `<em>${ICON.heart}</em><span>${esc(a.name)}</span><i class="s"></i><i></i><small></small>`); e.style.setProperty('--m', a.color); this.teamEl.append(e); const [ic, , s, hp, st] = e.children; return { a, e, ic, s, hp, st }; }); }
  end() { this.closeSheet(false); this.hud?.remove(); this.res?.remove(); this.res = null; this.hud = null; this.g = null; this.modal = false; this.lockEl.hidden = true; for (const t of this.later) clearTimeout(t); this.later.clear(); clearTimeout(this.bT); clearTimeout(this.tT); }
  resize() { if (!this.hud) return; const d = Math.min(2, devicePixelRatio || 1); for (const c of [this.compass, this.mini]) { c.width = Math.round(c.clientWidth * d) || 300; c.height = Math.round(c.clientHeight * d) || 40; } this.bm.width = this.bm.height = 1024; this.cy = null; this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize); }

  // ================================================================ input that belongs to menus. called before game.update
  keys(g, dt) {
    const i = g.input, p = g.player; if (this.res || this.modal || g.over) { if (g.over && !this.res && i.enabled && i.hit('pause')) this.app.leave(); return; }
    if (i.hit('pause')) { if (!this.bigmap.hidden) vis(this.bigmap, false); else this.pause(); return; } if (i.hit('inv') && p.alive && !p.downed && p.mode === 'ground') { this.inventory(); return; } if (i.hit('map') && g.phase !== 'count') { vis(this.bigmap, this.bigmap.hidden); audio.ui('ui_open'); }
    if (i.hit('emote') && p.alive && !p.downed && p.mode === 'ground' && !this.wOn) { this.wOn = true; this.wx = this.wy = 0; this.ws = -1; const E = save.emotes, n = E.length; this.wheel.innerHTML = E.map((id, k) => { const a = k / n * 6.283 - 1.571; return `<div style="transform:translate(${Math.cos(a) * 10.4}rem,${Math.sin(a) * 10.4}rem)"><span>${EMOTES[id].icon}</span></div>`; }).join('') + '<p></p>'; vis(this.wheel, true); }
    if (this.wOn) {
      this.wx = clamp(this.wx + i.dx, -90, 90); this.wy = clamp(this.wy + i.dy, -90, 90); i.dx = i.dy = 0; const E = save.emotes, n = E.length, r = Math.hypot(this.wx, this.wy); const s = r > 22 ? Math.round(((Math.atan2(this.wy, this.wx) + 1.571 + 6.283) % 6.283) / 6.283 * n) % n : -1; if (s !== this.ws) { this.ws = s; [...this.wheel.children].forEach((e, k) => e.classList.toggle('on', k === s)); this.wheel.lastChild.textContent = s < 0 ? '' : EMOTES[E[s]].name; if (s >= 0) audio.ui('ui_hover'); }
      if (!i.down('emote') || i.medge[0]) { this.wOn = false; vis(this.wheel, false); const id = E[this.ws < 0 ? 0 : this.ws]; i.medge[0] = i.mouse[0] = false; if (p.alive && id) g.act(p, 'emote', id); }
    } void dt;
  }

  // ================================================================ per frame
  frame(g, dt) {
    if (!this.hud || g !== this.g) return; this.t += dt; const p = g.player, inv = p.inv, v = g.view?.alive ? g.view : p, i = g.input, over = !!g.over, bus = g.phase === 'count' || p.mode === 'bus', cam = g.cam, up = p.alive && !p.downed; this.f = (this.f || 0) + 1;
    vis(this.lockEl, i.enabled && !i.locked && !i.free && !this.modal && !over); const live = p.alive && !over && !bus; vis(this.bottom, live && up); vis(this.matsEl, live && up); vis(this.builds, live && up); vis(this.tr, !over); vis(this.compass, !over); vis(this.teamEl, !over && this.tEl.length); vis(this.scope, g.scoped && live);
    // crosshair
    const it = p.building ? null : inv.current(), w = it?.type === 'weapon' ? WEAPONS[it.id] : null, air = p.mode !== 'ground', aimed = live && up && !g.scoped; vis(this.cross, aimed && !air && !this.modal && !p.emote && !p.task);
    if (aimed) { const cl = 'cross' + (p.building ? ' build' : '') + (w?.pellets ? ' circle' : ''); if (this.crC !== cl) { this.cross.className = cl; this.crC = cl; this.crG = -1; } const px = innerHeight / 2 / Math.tan(cam.fov / 2 / DEG), gap = Math.round(w ? clamp(Math.tan(g.combat.spread(p, w) / DEG) * px, 3, 90) : 6); if (gap !== this.crG) { this.crG = gap; const L = this.rem * .62, [u, d, l, r] = this.cr; for (const e of this.cr) e.style.cssText = ''; if (w?.pellets) { u.style.cssText = `width:${gap * 2}px;height:${gap * 2}px;left:${-gap}px;top:${-gap}px;border-radius:50%`; for (const e of [d, l, r]) e.style.display = 'none'; } else { u.style.top = -gap - L + 'px'; d.style.top = gap + 'px'; l.style.left = -gap - L + 'px'; r.style.left = gap + 'px'; } } }
    // bars
    if (live) for (const [k, val] of [[0, p.sh], [1, p.hp]]) { const [u, b, t] = this.bs[k], q = `scaleX(${clamp(val / 100).toFixed(3)})`; sty(b, 'transform', q); sty(u, 'transform', q); put(t, String(Math.ceil(val))); }
    if (live) this.slotsUI(p, inv); const mat = g.builder?.usable(); for (const k in this.mEl) { const e = this.mEl[k]; put(e.lastChild, inv.infinite ? '∞' : String(inv.mats[k])); cls(e, 'on', p.building && mat === k); cls(e, 'low', !inv.infinite && inv.mats[k] < 10); } const ed = g.builder?.ed; for (const k in this.bEl) cls(this.bEl[k], 'on', p.building && !ed && g.builder.kind === k); this.buildUI(g, live && up, ed);
    // ammo
    vis(this.ammo, live && up && !p.building && it && !air); if (it) { const W = w || itemDef(it); put(this.amW, W.name); sty(this.amW, '--k', itemColor(it)); put(this.amA, String(w ? it.mag : it.n)); put(this.amB, w ? ' / ' + (inv.infinite ? '∞' : inv.ammo[w.ammo]) : ''); cls(this.amA, 'low', w && it.mag <= w.mag * .25); }
    // progress of healing, reloading and holding
    const us = p.use, rl = p.reloadT > 0 && w, tk = p.task; vis(this.useEl, live && (us || rl || tk)); if (us || rl || tk) { put(this.useEl.firstChild, tk ? { box: 'Opening', card: 'Collecting card', revive: `Reviving ${tk.ref.name || ''}`, reboot: 'Rebooting your team' }[tk.kind] : us ? us.c.name : 'Reloading'); sty(this.useEl.lastChild, '--h', (100 * (tk ? tk.t / tk.dur : us ? us.t / us.dur : 1 - p.reloadT / p.reloadS.dur)).toFixed(0) + '%'); }
    this.promptUI(g, live && up, inv); if (this.pieceT > 0) { this.pieceT -= dt; const r = this.pieceR; vis(this.pieceEl, this.pieceT > 0 && live && !ed); const hp = Math.max(0, r.hp), mx = r.max || r.hp || 1; put(this.pieceEl.firstChild, r.dead ? 'Destroyed' : `${Math.ceil(hp)} / ${Math.round(mx)}`); sty(this.pieceEl.lastChild, '--h', (hp / mx * 100).toFixed(0) + '%'); if (r.dead && this.pieceT > .35) this.pieceT = .35; }
    // knocked
    vis(this.downEl, p.alive && p.downed && !over); if (p.downed) { sty(this.downEl.children[1].firstChild, 'transform', `scaleX(${clamp(p.hp / 100).toFixed(3)})`); const r = p.reviver; put(this.downEl.children[2], r ? `${r.name} is reviving you ${Math.round(clamp((r.task?.t || 0) / (r.task?.dur || 1)) * 100)}%` : 'Crawl to a teammate or into cover'); } sty(this.vdn, 'opacity', p.alive && p.downed ? '1' : '0');
    // match row and team
    if (g.mode.br && this.f % 6 === 0) { const s = g.storm; put(this.mr[0], !s ? '' : s.state === 'done' ? '0:00' : g.bus && !(g.bus.frac > .9) ? 'Bus' : fmtTime(s.t)); cls(this.stBox, 'hot', s?.state === 'shrink'); put(this.mr[1], String(g.aliveCount())); put(this.mr[2], String(p.kills)); }
    if (g.mode.goal) put(this.foeName, g.actors[1].name); for (const T of this.tEl) { const a = T.a, st = a.gone ? 'gone' : !a.alive ? a.card === 'ground' ? 'card' : a.card === 'held' ? 'held' : 'out' : a.reviver ? 'rev' : a.downed ? 'down' : a.mode === 'bus' ? 'bus' : 'up'; if (T.k !== st) { T.k = st; T.e.className = 'mate ' + st; T.ic.innerHTML = { up: ICON.heart, bus: ICON.van, down: ICON.down, rev: ICON.heart, card: ICON.card, held: ICON.van, out: ICON.elim, gone: ICON.elim }[st]; } put(T.st, st === 'down' ? `Knocked · ${Math.round(Math.hypot(a.x - p.x, a.z - p.z))} m` : st === 'rev' ? 'Being revived' : st === 'card' ? `Card on the ground · ${Math.ceil(a.cardRef?.t || 0)} s` : st === 'held' ? 'Card ready · find a van' : st === 'gone' ? 'Left the match' : st === 'out' ? 'Eliminated' : a.away ? 'Reconnecting' : ''); sty(T.hp, '--h', (a.alive ? a.hp : 0).toFixed(0) + '%'); sty(T.s, '--h', (a.alive ? a.sh : 0).toFixed(0) + '%'); }
    vis(this.spec, !p.alive && !over && g.view !== p && g.view); if (this.spec._v) put(this.spec, `Watching ${g.view.name}`);
    // edge tints
    this.hurtA = Math.max(0, this.hurtA - dt * 1.8); const low = live && up && p.hp < 30 ? .28 + Math.sin(this.t * 5) * .1 : 0, st = g.storm && !over && v.mode !== 'bus' && g.storm.outside(v.x, v.z) > 0; sty(this.vig, 'opacity', Math.max(low, this.hurtA).toFixed(2)); sty(this.vst, 'opacity', st ? '1' : '0'); for (const d of [...this.dirs.children]) { d.t -= dt; if (d.t <= 0) { d.remove(); continue; } const a = Math.atan2(d.by.x - p.x, d.by.z - p.z); d.style.transform = `rotate(${(-wrap(a - g.rig.yaw) * DEG).toFixed(1)}deg)`; d.style.opacity = Math.min(1, d.t * 1.6); }
    if (this.hmT > 0) { this.hmT -= dt; sty(this.hm, 'opacity', clamp(this.hmT * 6).toFixed(2)); } this.xpUI(dt, over);
    if (!over) { drawCompass(this, g); if (this.f % 2 === 0) drawMini(this, g, v); if (!this.bigmap.hidden && this.f % 4 === 0) drawBig(this, this.bm, g); } this.platesUI(g, dt, live || !p.alive); this.numsUI(g, dt); if (this.hintT > 0 && (this.hintT -= bus ? 0 : dt) <= 0) vis(this.hint, false); sty(this.hint, 'opacity', bus || !p.alive || over ? '0' : '1');
    if (g.role === 'client' && this.f % 20 === 0 && this.app.net.ready) this.offline(g.lag > 1.5 && !over && !g.closed ? 'Waiting for the server' : '');
    vis(this.fpsEl, save.settings.fps); if (save.settings.fps && this.f % 20 === 0) put(this.fpsEl, `${Math.round(this.app.fps || 0)} FPS · ${this.app.drawInfo?.() || ''}${g.role === 'client' ? ` · ${this.app.net.ping} ms` : ''}`);
  }
  slotsUI(p, inv) { this.sEl.forEach((e, k) => { const i = k - 1; cls(e, 'on', !p.building && inv.sel === i); if (i < 0) return; const it = inv.slots[i], s = it ? `${it.type}:${it.id}:${itemRarity(it)}` : ''; if (e._s !== s) { e._s = s; if (it) { e.dataset.r = itemRarity(it); e.style.cssText = rarityVars(itemRarity(it)); e.children[1].innerHTML = img(it.type, it.id, itemRarity(it)) + '<em></em>'; } else { delete e.dataset.r; e.style.cssText = ''; e.children[1].innerHTML = ''; } } if (it) put(e.children[1].lastChild, String(it.type === 'weapon' ? it.mag : it.n)); }); }
  /** why a piece cannot be placed, and what the edit keys do */
  buildUI(g, on, ed) { const b = g.builder, s = b?.slot; vis(this.bhint, on && g.player.building && !ed && s && !s.ok); if (this.bhint._v) put(this.bhint, s.reason || ''); vis(this.editEl, on && ed); if (this.editEl._v) htm(this.editEl, `<b>${b.editName}</b><div><kbd>LMB</kbd>Select tiles</div><div><kbd>RMB</kbd>Reset</div><div class="ok">${key('edit')}Confirm</div><div>${key('build')}Cancel</div>`); }
  promptUI(g, live, inv) {
    const p = g.player, f = live && !this.modal && !p.task ? p.focus : null; if (!f || f.gone || f.opened) { vis(this.prompt, false); return; } let s, c, a; const d0 = g.team.describe(p, f); if (d0) [s, a, c] = [esc(d0[0]), esc(d0[1]), d0[2]]; else { const it = f.it, d = itemDef(it), full = inv.free() < 0 && !(it.type === 'item' && inv.slots.some(q => q?.id === it.id && q.n < CONSUMABLES[it.id].stack)); s = esc(d.name) + (it.type === 'item' && it.n > 1 ? ` ×${it.n}` : ''); a = `${RARITY[itemRarity(it)].name} ${esc(d.kind)}${full ? ' · swaps with your selected slot' : ''}`; c = itemColor(it); }
    htm(this.prompt, `${key('use')}<div>${s}<small>${a}</small></div>`); sty(this.prompt, '--c', c); vis(this.prompt, true);
  }
  // ---------------------------------------------------------------- experience
  xpUI(dt, over) { if (this.xpT > 0) this.xpT -= dt; vis(this.xpBar, this.xpT > 0 && !over); if (!this.xpBar._v) return; const q = levelInfo(this.xpNow); put(this.xpBar.firstChild, 'Level ' + q.level); sty(this.xpBar.lastChild, '--h', (q.into / q.need * 100).toFixed(1) + '%'); if (q.level > this.xpLv) { this.xpLv = q.level; this.banner(`Level ${q.level}`, 'New rewards in the battle pass', 'level'); audio.play('sting_level', { fixed: true, vol: .8 }); this.hud.append(Object.assign(h('div', 'burst', '<i></i>'.repeat(12)), { onanimationend: e => { if (e.target.parentNode?.className === 'burst') e.target.parentNode.remove(); } })); } }
  // ---------------------------------------------------------------- things pinned to the world
  project(x, y, z, cam) { V.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); if (V.z > -.2) return null; const d = -V.z; V.applyMatrix4(cam.projectionMatrix); if (Math.abs(V.x) > 1.1 || Math.abs(V.y) > 1.1) return null; return [(V.x * .5 + .5) * innerWidth, (-V.y * .5 + .5) * innerHeight, d]; }
  platesUI(g, dt, on) {
    const p = g.player, cam = g.cam, c = cam.position, me = g.view; for (const a of g.actors) {
      const mate = a.team === p.team && a !== p, em = a.emote && EMOTES[a.emote]; let show = false, e = this.plates.get(a); const d = Math.hypot(a.x - c.x, a.z - c.z); if (on && a.alive && !a.hidden && a.mode !== 'bus' && (a.char.group.visible || mate) && !(a === me && a !== p)) {
        if (a === p) show = !!em; else if (mate) show = true; else { const want = g.mode.goal || (a.dummy && d < 45) || (a.hitT && g.time - a.hitT < 4) || (em && d < 60); if (want && d < 130) { if (!e || g.time - (e.los || 0) > .18) { const y = a.y + 1.3, L = Math.hypot(a.x - c.x, y - c.y, a.z - c.z) || 1, r = g.world.physics.ray(c.x, c.y, c.z, (a.x - c.x) / L, (y - c.y) / L, (a.z - c.z) / L, L - .5); a.seen = !r; if (e) e.los = g.time; } show = a.seen; } }
      }
      if (!show) { if (e) vis(e, false); continue; } if (!e) { e = h('div', 'plate' + (mate ? ' mate' : a === p ? '' : ' foe'), `<em></em><span></span>${a === p ? '' : '<i class="s"></i><i></i>'}`); if (mate) e.style.setProperty('--m', a.color); this.plates.set(a, e); this.plateBox.append(e); e.los = 0; e.style.position = 'absolute'; } const q = this.project(a.x, a.y + (a.downed ? 1.25 : a.crouched ? 1.4 : 1.95), a.z, cam); vis(e, q); if (!q) continue;
      const dn = a.downed; if (e.dn !== dn) { e.dn = dn; e.classList.toggle('down', dn); } htm(e.firstChild, em ? em.icon : dn ? ICON.down : ''); vis(e.firstChild, em || dn); if (a !== p) { put(e.children[1], mate && d > 30 ? `${a.name} · ${Math.round(d)} m` : a.name); sty(e.children[2], '--h', a.sh.toFixed(0) + '%'); sty(e.children[3], '--h', a.hp.toFixed(0) + '%'); vis(e.children[2], a.sh > 0 && !dn); } const k = clamp(1.25 - q[2] / 90, .62, 1.05); e.style.transform = `translate(-50%,-100%) translate(${q[0].toFixed(1)}px,${(q[1] + (em ? Math.sin(this.t * 6) * 4 : 0)).toFixed(1)}px) scale(${k.toFixed(2)})`;
    } void dt;
  }
  numsUI(g, dt) { for (let i = this.nums.length - 1; i >= 0; i--) { const n = this.nums[i]; n.t += dt; if (n.t > .95) { n.e.remove(); this.nums.splice(i, 1); continue; } const q = this.project(n.x, n.y + n.t * .9, n.z, g.cam); vis(n.e, q); if (q) { n.e.style.transform = `translate(-50%,-50%) translate(${(q[0] + n.ox * (1 + n.t)).toFixed(1)}px,${q[1].toFixed(1)}px) scale(${(n.t < .1 ? 1.5 - n.t * 5 : 1).toFixed(2)})`; n.e.style.opacity = clamp((.95 - n.t) * 3).toFixed(2); } } }

  // ================================================================ events
  count(n, text) { const e = this.countEl; if (!this.hud) return; const s = text || (n > 0 ? String(n) : ''); vis(e, s); if (!s) return; e.textContent = s; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); clearTimeout(this.cT); if (n <= 0) this.cT = this.wait(() => vis(e, false), 750); }
  tick(c) { if (c > 0) audio.play('count', { vol: .65, fixed: true }); this.count(c); }
  depart() { const g = this.g; this.count(0); audio.play('bus_horn', { vol: .7, fixed: true }); if (g.bus) { g.rig.yaw = g.bus.yaw; g.rig.pitch = -.32; } }
  doors() { audio.play('bus_horn', { vol: .8, fixed: true }); this.banner('Doors open', `Press ${keyLabel('jump')} to leave the Skyliner`, 'info'); }
  storm(k, r, wait) { if (k === 'move') { audio.play('storm_alert', { vol: .8, fixed: true }); this.banner('The storm is moving', r ? 'Get inside the white circle' : 'Final circle closing', 'storm'); } else this.banner(r ? 'Next safe zone marked' : 'Last safe zone', `${wait} seconds until the storm moves`, 'storm'); }
  music(n, vol) { if (!this.g?.over) audio.playMusic(n, { vol }); }
  quake(x, z, k) { const g = this.g, d = g ? g.near(x, z) : 99; if (d < 40) g.rig.bump(k * (1 - d / 40)); }
  intro(m) { this.banner(m.name, m.creative ? `Endless materials. Press ${keyLabel('inv')} for the item menu` : 'Targets ahead, dummies behind, build yard on your right', 'info'); }
  banner(t, s = '', kind = 'info') { const e = this.bannerEl; if (!this.hud) return; e.className = 'banner on ' + kind; e.children[0].textContent = t; e.children[1].textContent = s; clearTimeout(this.bT); this.bT = setTimeout(() => e.classList.remove('on'), 3400); }
  toast(t) { const e = this.toastEl; if (!this.hud) return; e.textContent = t; e.classList.add('on'); clearTimeout(this.tT); this.tT = setTimeout(() => e.classList.remove('on'), 1800); }
  deny(t) { this.toast(t); audio.ui('ui_error'); }
  feed(by, v, why, o = {}) { if (!this.hud || !v) return; const me = this.g.player, n = a => `<span class="${a === me ? 'me' : a.team === me.team ? 'al' : ''}">${esc(a.name)}</span>`, e = h('div', '', o.reboot ? `${n(by)} rebooted ${n(v)}` : by && !why ? `${n(by)} ${o.knock ? 'knocked' : o.weapon === 'Explosion' ? 'blew up' : o.weapon === 'Pickaxe' ? 'whacked' : o.head ? 'headshot' : 'eliminated'} ${n(v)}${o.weapon && o.weapon !== 'Pickaxe' && o.weapon !== 'Explosion' ? ` · ${esc(o.weapon)}` : ''}` : `${n(v)} ${esc(o.knock ? 'was knocked down' : why || 'was eliminated')}`); this.feedEl.append(e); while (this.feedEl.children.length > 6) this.feedEl.firstChild.remove(); this.wait(() => e.remove(), 7000); }
  hit(at, n, sh, head, kill, v) {
    if (!this.hud) return; const num = typeof n === 'number', last = this.nums[this.nums.length - 1]; if (num && last && last.t < .04 && last.sum && last.sh === sh && Math.hypot(last.x - at.x, last.z - at.z) < 1.5) { last.sum += n; last.e.textContent = last.sum; } else { const e = h('div', 'num' + (head ? ' hd' : sh ? ' sh' : ''), String(n)); e.style.position = 'absolute'; this.numBox.append(e); this.nums.push({ e, t: 0, x: at.x, y: at.y + .25, z: at.z, sum: num ? n : 0, sh, ox: (Math.random() - .3) * 60 }); if (this.nums.length > 24) this.nums.shift().e.remove(); }
    this.hmT = .3; sty(this.hm, '--k', kill ? '#ff5b3a' : head ? '#ffc42e' : '#fff'); audio.play(head ? 'headshot' : 'hitmark', { fixed: true, vol: head ? .7 : .55, gap: .03 }); if (v) v.hitT = this.g.time;
  }
  hurt(by, n, sh, o = {}) { if (!this.hud) return; this.hurtA = Math.min(.85, this.hurtA + .22 + n * .009); if (o.storm) this.hurtA = Math.min(this.hurtA, .3); audio.play(sh ? 'shieldhit' : 'hit_flesh' + (1 + (Math.random() * 2 | 0)), { fixed: true, vol: o.storm ? .3 : .7, gap: .05 }); if (!o.storm) this.g.rig.bump(.25 + n * .006); if (by && by !== this.g.player) { let d = [...this.dirs.children].find(q => q.by === by); if (!d) { d = h('i'); d.by = by; this.dirs.append(d); } d.t = 1.4; } }
  elim(v, kills) { audio.play('elim', { fixed: true, vol: .9 }); if (this.g.mode.goal) return; this.banner(`Eliminated ${v.name}`, `${kills} so far`, 'good'); }
  knocked(v) { audio.play('elim', { fixed: true, vol: .5, rate: .8 }); this.banner(`Knocked ${v.name}`, 'Finish them before they are revived', 'good'); }
  /** news about a teammate */
  mate(a, k) { if (!a) return; const n = a.name, t = { down: `${n} is down`, reviving: `${n} is reviving you`, revived: `${n} is back up`, card: `${n} dropped a reboot card`, held: `${n}'s card collected. Take it to a reboot van`, rebooted: `${n} is back in the match` }[k]; if (t) this.toast(t); if (k === 'down' || k === 'card') audio.play('mate_down', { fixed: true, vol: .6 }); }
  out() { const g = this.g; this.banner('You were eliminated', 'A teammate can bring you back with your reboot card', 'bad'); g.view = g.actors.find(a => a.alive && a.team === g.player.team) || g.player; }
  back(name) { const g = this.g; g.view = g.player; g.rig.snap = true; g.rig.pitch = -.5; this.banner('You are back', `${name} rebooted you. Pick a landing spot`, 'good'); audio.play('reboot_done', { fixed: true, vol: .7 }); }
  place(name) { this.banner(name, 'Discovered', 'info'); }
  xp(kind, n, label) { if (!this.hud) return; n = +n || 0; this.xpNow += n; this.xpT = 3.2; let e = [...this.xpBox.children].find(q => q.k === kind); if (e) { e.n += n; clearTimeout(e.tm); this.xpBox.append(e); } else { e = h('div'); e.k = kind; e.n = n; this.xpBox.append(e); if (this.xpBox.children.length > 4) this.xpBox.firstChild.remove(); } e.innerHTML = `<b>+${e.n} XP</b>${esc(label)}`; e.tm = this.wait(() => e.remove(), 2600); if (n >= 40) audio.play('xp', { fixed: true, vol: .45, gap: .12 }); }
  /** a line about the connection that stays until it is fixed */
  offline(t) { if (!this.hud) return; vis(this.netEl, t); put(this.netEl, t); }
  score(s) { if (this.sc) { put(this.sc[0], String(s[0])); put(this.sc[1], String(s[1])); } }
  piece(r) { if (!r) return; this.pieceR = r; this.pieceT = 1.6; }
  gain(m, n, weak) { if (weak) this.g.player.weak = { ...weak, t: 5, fx: 0 }; this.note('mat:' + m, `+%n ${MATERIALS[m].name}`, n, MATERIALS[m].color); }
  picked(it, n) { const d = itemDef(it); this.note(it.type + ':' + it.id + (it.rarity || 0), it.type === 'weapon' ? d.name : `+%n ${d.name}`, n || 1, itemColor(it)); }
  note(k, text, n, col) { if (!this.hud) return; let e = [...this.pickedEl.children].find(q => q.k === k); if (e) { e.n += n; clearTimeout(e.tm); } else { e = h('div'); e.k = k; e.n = n; e.style.setProperty('--c', col); this.pickedEl.append(e); if (this.pickedEl.children.length > 5) this.pickedEl.firstChild.remove(); } e.textContent = text.replace('%n', e.n); e.tm = this.wait(() => e.remove(), 2200); }
  healed() { audio.play('heal', { fixed: true, vol: .7 }); }
  landed(name) { this.g.rig.snap = false; if (this.g.mode.br && !this.lnd) { this.lnd = true; if (!name) this.banner('Boots on the ground', 'Find a weapon', 'info'); } }
  jumped(yaw) { const r = this.g.rig; r.yaw = yaw; r.pitch = -.5; this.lnd = false; this.toast(`${keyLabel('jump')} opens and cuts the parachute`); }
  target(at) { this.hit(at, 'HIT', false, true); audio.play('coins', { vol: .5, fixed: true }); this.g.fx.sparkle(at.x, at.y, at.z, [2.2, 1.6, .4], 14); }
  weak(w) { this.g.player.weak = w; }

  // ================================================================ sheets
  open(el, onkey) { const i = this.app.input; this.closeSheet(false); this.modal = true; i.clear(); i.enabled = false; this.sheet = h('div', 'modal'); this.sheet.append(el); this.root.append(this.sheet); i.onRawKey = e => { if (e.repeat) return; onkey?.(e); }; if (this.wOn) { this.wOn = false; vis(this.wheel, false); } i.unlock(); audio.ui('ui_open'); }
  closeSheet(resume = true) { if (!this.sheet) return; this.sheet.remove(); this.sheet = null; this.modal = false; const i = this.app.input; i.onRawKey = null; if (this.drag) { this.drag.ghost?.remove(); this.drag = null; } if (resume && this.g) { this.g.paused = false; i.clear(); i.enabled = true; i.lock(); audio.ui('ui_back'); } }
  pause() { if (this.g && !this.g.over && !this.res) pauseSheet(this); }
  inventory() { inventorySheet(this); }
  /** the local player's match ended: r is the settled result with everything that was earned */
  result(r) {
    const g = this.g; if (!g || g.over) return; vis(this.bigmap, false); this.closeSheet(false); g.paused = false; g.ended(r); if (r.won) this.banner(g.mode.br ? 'Victory' : 'You win', g.mode.br ? g.mode.team > 1 ? 'Your team is the last one standing' : 'Last one standing' : `${r.score[0]} : ${r.score[1]}`, 'good'); this.wait(() => { if (this.g === g && this.hud) resultScreen(this, r); }, r.won ? 2600 : 1700);
  }
}
void rarityVars;
