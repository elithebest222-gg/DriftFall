// The front end: your squad on a small night stage, with every menu around it. pages.js draws, this file owns the scene and the actions.
import { islandsSheet } from './studioui.js';
import * as THREE from '../vendor/three/three.module.js';
import { World } from './world.js';
import { Stage } from './stage.js';
import { Character, worn } from './animation.js';
import { BODY, COSMETICS, EMOTES, FRIENDS, MILESTONES, PASS, QUESTS, skinNo } from './config.js';
import { costOf, save, persist, level, owns, act, road } from './save.js';
import { season } from './seasons.js';
import { pic, tickThumbs } from './thumbs.js';
import { baseOf, crowdState, crowdText, frame, kindOf, ranksHTML, withOthers, withRank } from './pages.js';
import { gridOf, inUse, keepPreset, nameTag, presetSheet, putOn, shuffle, wearPreset } from './lockerview.js';
import { pickTier, slideTo } from './passview.js';
import { ledgerHTML } from './careerview.js';
import { lookAt } from './discover.js';
import { nightOf, untilNew } from './shop.js';
import { settingsForm } from './settings.js';
import { CHROMEBOOK, padSheet } from './trackpad.js';
import { accountSheet } from './account.js';
import { adminSheet } from './admin.js';
import { boardDraw, cupInfo, cupSheet, cupStep } from './cupview.js';
import { cupMode } from './cups.js';
import { audio } from './audio.js';
import { songOf } from './songs.js';
import { loadingBack } from './loading.js';
import { backdrop, picked } from './backdrop.js';
import { h, ICON } from './dom.js';
import { LobbyWheel } from './wheel.js';
import { damp, clamp, wrap } from './util.js';

const ORDER = [[-1.2, -1.25], [1, -1.45], [2, -1.15]], TOP = .104, V = new THREE.Vector3(), PLAIN = { outfit: 'ranger', back: 'none', pickaxe: 'default', glider: 'canopy', loading: 'plain', wrap: 'none', music: 'none' };
// where the hero stands on each page: x = place across the screen, d = distance of the camera, y = height it looks at
const VIEW = { play: { x: .5, d: 4.9, y: .88 }, pass: { x: .52, d: 2.95, y: 1.2 }, road: { x: .52, d: 2.95, y: 1.2 }, quests: { x: .72, d: 6, y: 1.02 }, locker: { x: .6, d: 3.45, y: .97 }, pick: { x: .72, d: 4.1, y: .94 }, gaze: { x: .5, d: 3.8, y: .96 }, profile: { x: .72, d: 6, y: 1.02 }, shop: { x: .47, d: 5.6, y: 1.04 }, modes: { x: .5, d: 6.4, y: 1.04 }, compete: { x: .5, d: 6.4, y: 1.04 } }, ALONE = new Set(['modes', 'compete', 'profile']);

export class Lobby {
  constructor(app) {
    this.app = app; this.tab = 'play'; this.slot = 'outfit'; this.nr = 0; this.choosing = this.gaze = false; this.set = 'all'; this.sort = 'own'; this.find = ''; this.qtab = 'challenges'; this.night = nightOf(); this.look1 = null; this.roads = {}; this.t = 0; this.season = season();
    this.world = new World(app.renderer, app.scene, 'island', app.quality, { season: this.season }); this.stage = new Stage(this.world.look, app.quality); this.scene = this.stage.scene; this.discs = ORDER.map(([x, z]) => { const d = this.stage.put(this.stage.stand, x, 0, z); d.scale.set(.47, 1, .47); return d; }); this.stage.base(this.stage.plinth, .62); for (const d of this.discs) this.stage.base(d, .47);   // the island waits, ready for the next match
    this.spin = this.spinTo = 0; this.c = { d: 6, x: 0, y: 1, h: 1.3 }; this.mates = []; this.pick = null; this.next = 9; this.sec = 0;
    this.el = h('div'); this.el.id = 'lobby'; app.uiRoot.append(this.el); this.hero = this.make(worn(save.look), 0, 0); this.el.addEventListener('click', e => this.click(e)); this.el.addEventListener('focusin', e => lookAt(this, e.target.closest('button'))); this.el.addEventListener('pointerover', e => { const b = e.target.closest('button'); if (b && b !== this.hov) audio.ui('ui_hover'); this.hov = b; lookAt(this, b); const n = this.tab === 'locker' && this.el.querySelector('.lname'); if (n) { const t = b?.dataset.tip || 'outfit:' + inUse('outfit'); if (n.dataset.of !== t) { n.dataset.of = t; n.innerHTML = nameTag(...t.split(':')); } } });
    this.el.addEventListener('wheel', e => { const s = e.target.closest('.strip'); if (!s) return; const o = Math.sign(e.deltaY || e.deltaX) * 3, b = s.querySelector(`[data-page="${o < 0 ? -1 : 1}"]`); if (o && !b.disabled && this.t - (this.rolled || 0) > .12) { this.rolled = this.t; slideTo(this, o, this.steps.length); this.draw(); } }, { passive: true });
    this.el.addEventListener('input', e => { if (e.target.id === 'find') { this.find = e.target.value; this.el.querySelector('.grid').innerHTML = gridOf(this); } else if (e.target.id === 'sort') { this.sort = e.target.value; this.el.querySelector('.grid').innerHTML = gridOf(this); } });
    this.keyed = e => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') { if (e.key === 'Enter' && e.target.id === 'code') this.act('join'); return; } if (e.defaultPrevented || this.sheet || app.busy || app.game || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; if (app.input.is(e.code, 'emote') || e.code === 'KeyB') this.wheel(e.code); else if (e.code === 'Escape' && this.ring && !this.ring.gone) { this.ring.close(); audio.ui('ui_back'); } else if (e.code === 'Escape') { if (this.look1) this.act('unlook'); else if (this.gaze) this.act('ungaze'); else if (this.tab === 'locker' && this.choosing) this.act('lockless'); else if (this.tab === 'compete' && this.cupx) this.act('cupless'); else if (this.tab !== 'play') this.go('play'); } else if (this.tab === 'compete' && !this.cupx && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) this.el.querySelector(`[data-cups="${e.code === 'ArrowLeft' ? -1 : 1}"]`)?.click(); else if ((this.tab === 'pass' || this.tab === 'road') && !this.gaze && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { const i = (this.roads[this.tab].sel || 0) + (e.code === 'ArrowLeft' ? -1 : 1); if (this.steps[i]) { audio.ui('ui_step'); this.tier(i); } } }; addEventListener('keydown', this.keyed); this.keyUp = e => { if (this.ring && !this.ring.gone && e.code === this.ringKey) this.ring.up(); }; addEventListener('keyup', this.keyUp);
    const cv = app.renderer.domElement; this.down = e => { this.dragX = e.clientX; this.moved = 0; }; this.move = e => { const at = e.target === cv || e.target.closest?.('[data-at]'); this.mouse = at ? [e.clientX, e.clientY] : null; if (this.dragX === undefined || !(e.buttons & 1)) return; const d = e.clientX - this.dragX; this.dragX = e.clientX; this.moved += Math.abs(d); this.spinTo += d * .011; }; this.up = () => { if (this.dragX !== undefined && this.moved < 5 && this.tab === 'play') this.dance(); this.dragX = undefined; }; cv.addEventListener('pointerdown', this.down); addEventListener('pointermove', this.move); addEventListener('pointerup', this.up);
    this.netOff = app.net.listen(() => this.refresh()); this.party(); this.draw(); audio.silence(); this.update(0);
  }
  make(look, sx, sz) { const c = new Character(look); c.group.position.set(sx, TOP, sz); c.sx = sx; c.sz = sz; c.s.ground = () => 0; c.setLOD(0); this.scene.add(c.group); return c; }
  /** AI friends offline, the real party online */
  crew() { const N = this.app.net; if (N.ready) return (N.party?.members || []).filter(m => !m.me).map(m => ({ id: m.uid, name: m.name, look: m.look, lead: m.leader, side: m.side, rank: m.rank })); return save.party.map((id, i) => { const f = FRIENDS.find(q => q.id === id); return f && { id, name: f.name, look: { outfit: skinNo(FRIENDS.indexOf(f)), back: ['drone', 'shield', 'jet'][i], pickaxe: 'default', glider: 'canopy' } }; }).filter(Boolean); }
  party() { const L = this.crew().slice(0, 3), k = JSON.stringify(L.map(({ side, rank, ...f }) => f)); L.forEach((f, i) => { if (this.mates[i]) this.mates[i].friend = f; }); if (k === this.pk) return; this.pk = k; for (const m of this.mates) m.dispose(); this.mates = L.map((f, i) => { const c = this.make(f.look, ...ORDER[i]); c.friend = f; return c; }); }
  /** the server told us something new: party, queue or profile */
  refresh() { if (!this.world) return; this.party(); if (this.lookKey() !== this.dk0) this.redress(); this.draw(); }
  lookKey() { return JSON.stringify(save.look); }
  redress() { const p = this.look1 ? { slot: this.look1.s, id: this.look1.id } : this.pick; this.dress(p?.slot, p?.id); }
  /** the room of a season stays behind the lobby, unless the owner of the page has chosen a picture for it */
  home(tab) { return !!this.world.look.decor && ['play', 'quests', 'modes'].includes(tab) && !picked(tab); }
  /** pages without the stage: nothing has to be drawn behind them */
  get plain() { return this.tab === 'shop' && !this.look1 || this.tab === 'compete' || this.tab === 'profile'; }
  /** a loading screen that is being looked at covers the whole stage */
  poster(id) { this.el.style.backgroundImage = id ? loadingBack(id) : ''; this.el.classList.toggle('poster', !!id); }
  /** dress the hero, optionally with something that is only being looked at */
  dress(slot, id) {
    this.dk0 = this.lookKey(); this.poster(slot === 'loading' ? id : null); const look = { ...worn(save.look) }; if (slot && slot !== 'emote' && id) look[slot] = id; const k = JSON.stringify([look.outfit, look.back]); if (k !== this.dk) { this.dk = k; this.hero.dispose(); this.hero = this.make(look, 0, 0); this.pop = .35; } const c = this.hero; c.setGlider(null); c.s.glide = false; c.s.emote = null; c.s.grounded = true; c.stop(); c.equip(null); this.air = 0; c.emoting = false; this.song = null; if (slot === 'pickaxe') c.equip({ type: 'pickaxe', id }); if (slot === 'wrap') c.equip({ type: 'weapon', id: 'ar', rarity: 2, wrap: id }); if (slot === 'glider') { c.setGlider(id); c.s.glide = true; c.s.grounded = false; this.air = .5; } if (slot === 'emote' && id) { c.s.emote = EMOTES[id].clip; c.play(EMOTES[id].clip, { loop: true, fade: .2 }); this.tune = EMOTES[id].snd; } else this.tune = null; this.spinTo = slot === 'back' ? Math.PI * .86 : slot === 'glider' ? .5 : 0;
  }
  dance() { const id = save.emotes[Math.floor(Math.random() * save.emotes.length)]; if (!id || this.hero.busy('up') || this.pick || this.look1) return; this.perform(this.hero, id); }
  perform(c, id) { const e = EMOTES[id]; if (!e) return; c.equip(null); c.s.emote = e.clip; c.play(e.clip, { fade: .2 }); c.emoting = true; }
  /** the emote wheel. with a key: while it is held */
  wheel(code) { if (this.ring && !this.ring.gone) { this.ring.close(); audio.ui('ui_back'); return; } if (this.pick || this.look1 || this.sheet || !this.hero.group.visible) return; this.ringKey = code; this.ring = new LobbyWheel(id => this.emote(id)); if (!code) this.ring.t = -1e9, this.ring.up = () => {}; }
  /** an emote from the wheel: with its song, and the friends in the party see it */
  emote(id) { this.perform(this.hero, id); this.song = EMOTES[id].snd; this.next = 16 + Math.random() * 10; const N = this.app.net; if (N.ready && N.party?.members.length > 1) N.send({ t: 'party', op: 'dance', id }); }
  /** a friend in the party does one */
  seen(m) { const c = this.mates.find(q => q.friend.id === m.uid); if (c && Object.hasOwn(EMOTES, m.id)) this.perform(c, m.id); }

  // ---------------------------------------------------------------- drawing
  draw() {
    const E = this.el, old = k => { const i = E.querySelector(k); return i && { v: i.value, on: document.activeElement === i, a: i.selectionStart }; }, f = old('#find'), top = this.drawn === this.tab ? E.querySelector('.sc')?.scrollTop : 0; E.dataset.tab = this.tab; E.classList.toggle('dimmed', ALONE.has(this.tab) && !this.plain); E.classList.toggle('still', this.drawn === this.tab); this.drawn = this.tab; E.innerHTML = frame(this); this.names = [...E.querySelectorAll('[data-at]')]; const s = E.querySelector('.sc'); if (s && top) s.scrollTop = top; const i = E.querySelector('#find'); if (f?.on && i) { i.focus(); i.setSelectionRange(f.a, f.a); } if (this.sheet?.redraw) this.sheet.redraw(); this.place();
  }
  /** the leaderboard has changed. several changes at once are drawn together */
  /** the number of people online changes without drawing the page again */
  crowd() { const e = this.el?.querySelector('.foot .pop'), N = this.app.net; if (!e) return; const k = crowdState(N), t = crowdText(N); if (e.dataset.k !== k) e.dataset.k = k; if (e.lastChild.textContent !== t) e.lastChild.textContent = t; }
  scores() { if (this.tab !== 'compete' || this.wdue) return; this.wdue = setTimeout(() => { this.wdue = 0; if (this.tab === 'compete' && this.world) boardDraw(this); }, 300); }

  // ---------------------------------------------------------------- sheets and drawers
  modal(el, cls = '') { this.close(); const s = this.sheet = h('div', 'modal ' + cls); s.append(el); s.addEventListener('pointerdown', e => { if (e.target === s && cls === 'side') this.close(); }); this.app.uiRoot.append(s); this.app.input.onRawKey = e => { if (e.code === 'Escape') { e.preventDefault(); el.querySelector('.wait') || this.close(); } }; audio.ui('ui_open'); return s; }
  close() { this.sheet?.gone?.(); this.sheet?.remove(); this.sheet = null; this.app.input.onRawKey = null; }
  drawer(html) { const el = h('div', 'drawer', html()), s = this.modal(el, 'side'); el.addEventListener('click', e => this.click(e)); el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'code') this.act('join'); e.stopPropagation(); if (e.code === 'Escape') this.close(); }); s.redraw = () => { const i = el.querySelector('#code'), v = i?.value, on = i && document.activeElement === i; el.innerHTML = html(); const j = el.querySelector('#code'); if (j && v) j.value = v; if (j && on) j.focus(); }; return s; }
  menu() { const N = this.app.net, on = N.ready || N.state === 'connecting', B = (a, i, t, c = '') => `<button class="btn big ${c}" ${a}>${ICON[i]}${t}</button>`; this.drawer(() => `<h2>${ICON.home}Menu</h2><button class="shut" data-a="shut" aria-label="Close">${ICON.x}</button>${this.app.admin ? B('data-a="admin"', 'crown', 'Admin', 'go') : ''}${B('data-a="settings"', 'gear', 'Settings')}${B('data-a="keys"', 'keys', 'Key bindings')}${B('data-a="islands"', 'build', 'Make your own game', 'go')}${B('data-tab="modes"', 'map', 'Game modes')}${B('data-tab="profile"', 'user', 'Profile')}${B('data-a="account"', 'lock', 'Account')}${B('data-a="full"', 'full', document.fullscreenElement ? 'Leave full screen' : 'Full screen')}${B('data-a="net"', 'net', on ? 'Go offline' : 'Go online', on ? 'bad' : 'grn')}<div class="links"><button data-a="online">How online play works</button><button data-a="credits">Credits</button><small>Version ${this.app.version}</small></div>`); }
  account(view) { const el = accountSheet(this, view); this.modal(el).redraw = el.redraw; el.querySelector('input:not([hidden])')?.focus(); }
  text(title, html, cls = '') { const el = h('div', 'sheet read ' + cls, `<h2>${title}</h2>${html}<div class="row"><button class="btn go">Close</button></div>`); el.querySelector('.row button').onclick = () => { audio.ui('ui_back'); this.close(); }; this.modal(el); }
  /** the trailer. the lobby holds still while it plays */
  film() { const el = h('div', 'cinema', `<video src="assets/trailer.mp4" poster="assets/ui/trailer.webp" controls autoplay playsinline></video><button class="shut" aria-label="Close">${ICON.x}</button>`), v = el.querySelector('video'), s = this.modal(el, 'dark'); el.querySelector('.shut').onclick = () => { audio.ui('ui_back'); this.close(); }; v.volume = Math.min(1, save.settings.master); v.onended = () => { if (this.sheet === s) this.close(); }; v.onerror = () => { if (this.sheet === s) this.text('Trailer', '<p>The trailer could not be loaded.</p>'); }; this.still = true; s.gone = () => { v.onerror = v.onended = null; v.pause(); v.removeAttribute('src'); v.load(); this.still = false; }; }
  /** the first time on a Chromebook: trackpad or mouse? */
  askPad() { if (!CHROMEBOOK || save.settings.pad !== 'auto' || this.sheet) return; this.modal(padSheet(v => { save.settings.pad = v; persist(); }, () => this.close())); }
  settings(tab) { this.modal(settingsForm(this.app, () => { this.close(); this.draw(); }, tab), 'page'); }
  reward(title, name, art) { const el = h('div', 'sheet reward', `<div class="burst">${'<i></i>'.repeat(12)}</div><h2>${title}</h2>${art}<b class="cond">${name}</b><button class="btn go">Nice</button>`); el.querySelector('button').onclick = () => { audio.ui('ui_click'); this.close(); }; this.modal(el); audio.play('sting_level', { fixed: true, vol: .8 }); }
  prize(title, r) { if (r.coins) this.reward(title, `${r.coins} coins`, '<i class="coin big"></i>'); else { const [s, id] = r.item, d = COSMETICS[s][id]; this.reward(title, d.name, pic(s, id, d.rarity)); } }

  // ---------------------------------------------------------------- actions
  click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, say = n => audio.ui(n || 'ui_pick'); if (d.tab) { say('ui_tab'); this.close(); this.go(d.tab); }
    else if (d.slot) { say('ui_tab'); this.choose1(d.slot, d.nr); }
    else if (d.set) { say('ui_tab'); this.set = d.set; this.drawn = ''; this.draw(); } else if (d.lane) { say('ui_tab'); this.lane = d.lane; this.draw(); } else if (d.q) { say('ui_tab'); this.qtab = d.q; this.drawn = ''; this.draw(); }
    else if (d.ranked) { say(); save.settings.ranked = d.ranked === '1'; this.choose(save.mode); this.draw(); } else if (d.m) { say(); this.choose(d.m); this.go('play'); } else if (d.step) { say('ui_step'); const l = kindOf(save.mode)[1]; this.choose(l[(l.indexOf(baseOf(save.mode)) + +d.step + l.length) % l.length]); this.draw(); }
    else if (d.cup) { if (this.cup === d.cup && !this.cupx) this.act('cupmore'); else { say(); this.cup = d.cup; this.draw(); } } else if (d.cups) { say('ui_step'); this.cupDir = +d.cups; this.cup = cupStep(this.cup, +d.cups); this.draw(); } else if (d.wb) { say(); this.wall = d.wb === 'all'; boardDraw(this); } else if (d.pick) { say(); const [slot, id] = d.pick.split(':'); this.pick = { slot, id }; this.dress(slot, id); this.draw(); }
    else if (d.tier) { say(); this.tier(+d.tier); } else if (d.page) { say('ui_step'); slideTo(this, +d.page * Math.max(1, (this.fits || 9) - 2), this.steps.length); this.draw(); } else if (d.look) { say(); const [s, id] = d.look.split(':'); this.tab = 'shop'; this.look1 = { s, id }; this.dress(s, id); this.draw(); }
    else if (d.wear) { say(); const [s, id] = d.wear.split(':'); this.go('locker'); this.choose1(s, undefined, id); } else if (d.fav) { const i = save.fav.indexOf(d.fav); say(i < 0 ? 'ui_on' : 'ui_off'); i >= 0 ? save.fav.splice(i, 1) : save.fav.push(d.fav); this.changed(); this.draw(); }
    else if (d.friend) { say(save.party.includes(d.friend) ? 'ui_off' : 'ui_on'); save.party = save.party.includes(d.friend) ? save.party.filter(x => x !== d.friend) : [...save.party, d.friend].slice(0, 3); persist(); this.party(); this.draw(); } else if (d.quest) this.claim('claimQuest', d.quest, QUESTS.concat(this.season?.quests || []).find(x => x.id === d.quest)); else if (d.mile) this.claim('claimMilestone', d.mile, MILESTONES.find(x => x.id === d.mile)); else if (d.a) this.act(d.a, b);
  }
  /** battle royale is played normal or as Arena, whatever the switch says */
  choose(m) { m = withRank(m); save.mode = m; persist(); this.app.net.mode?.(m); }
  first() { const n = this.tab === 'pass' ? save.passClaimed : road().claimed, l = this.steps.length; return Math.min(n, l - 1); }
  /** the rewards of the page that is open */
  get steps() { return this.tab === 'pass' ? PASS : this.season?.track || []; }
  /** look at one reward of the pass or the reward road */
  tier(i) { const x = this.steps[i]; if (!x) return; pickTier(this, i, this.steps.length); if (x.item) { this.pick = { slot: x.item[0], id: x.item[1] }; this.dress(...x.item); } else { this.pick = null; this.dress(); } this.draw(); }
  /** opens the page on which one thing is chosen. nr: the place on the emote wheel, id: what is looked at first */
  choose1(slot, nr, id) { this.slot = slot; this.nr = Math.max(0, Math.min(+nr || 0, save.emotes.length)); this.choosing = true; this.set = 'all'; this.find = ''; this.pick = id ? { slot, id } : null; this.fit(); this.drawn = ''; this.draw(); }
  /** the character shows what is being chosen; on the overview it only wears everything */
  fit() { if (this.pick) this.dress(this.pick.slot, this.pick.id); else if (!this.choosing) this.dress(); else if (this.slot === 'emote') { const id = save.emotes[this.nr] || save.emotes[0]; this.pick = { slot: 'emote', id }; this.dress('emote', id); } else this.dress(this.slot, inUse(this.slot)); }
  async claim(fn, id, q) { const l = level(), r = await act(fn, id); if (!r) return; audio.play('coins', { fixed: true }); if (!this.world) return; this.draw(); this.reward(level() > l ? `Level ${level()}` : q.text, `${r.xp ? `+${r.xp} XP, ` : ''}+${r.coins} coins${r.stars ? `, +${r.stars} stars` : ''}`, '<i class="coin big"></i>'); }
  /** look, emotes or favourites changed */
  changed() { persist(); this.app.poster(); this.app.net.sync(); this.app.board.renew(); }
  async act(a, b) {
    const N = this.app.net; if (a === 'cupplay') { this.choose(cupMode(this.cup.replace('+', ''))); a = 'play'; } if (a === 'play') { audio.ui('ui_play'); if (withOthers(this)) { N.go(save.mode); return; } this.app.play(save.mode); return; } audio.ui({ shut: 'ui_back', unlook: 'ui_back', cupless: 'ui_back', lockless: 'ui_back', ungaze: 'ui_back', shuffle: 'ui_equip', unemote: 'ui_off', unparty: 'ui_off', cancel: 'ui_off', fill: save.settings.fill ? 'ui_off' : 'ui_on', equip: 'ui_equip', tolocker: 'ui_tab', wquests: 'ui_tab', mkparty: 'ui_on', join: 'ui_on' }[a] || 'ui_click');
    if (a === 'islands') islandsSheet(this, b?.dataset.go || 'mine'); else if (a === 'menu') this.menu(); else if (a === 'shut') this.close(); else if (a === 'settings') this.settings(); else if (a === 'keys') this.settings('keyboard'); else if (a === 'network') this.settings('network'); else if (a === 'party') this.app.social.open(); else if (a === 'account') this.account(); else if (a === 'admin') { if (this.app.admin) this.modal(adminSheet(this.app, () => { audio.ui('ui_back'); this.close(); this.draw(); })); } else if (a === 'dance') this.wheel(); else if (a === 'ranks') this.text('Arena', ranksHTML(), 'wide');
    else if (a === 'full') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => N.say('This page may not use the full screen')); this.close(); } else if (a === 'fill') { save.settings.fill = !save.settings.fill; persist(); this.draw(); }
    else if (a === 'online') this.text('How online play works', N.rooms || !N.url ? '<p>There is no game server behind this page. One player\'s browser runs the match and the others connect to it directly, with bots filling the empty places.</p><p>A free public service (PeerJS) introduces the browsers to each other. Direct connections mean that the computers in a match can see each other\'s internet address, as in a video call.</p><p>The leaderboard of the tournaments works the same way: while you look at it or play a cup, your browser swaps names and points with the other players. You can take yourself off it under Settings, Account.</p><p>If the player who hosts closes the page, the match ends. Some school and company networks block direct connections; everything can still be played offline.</p><p>Coins, levels and items belong to your account, or stay in this browser if you have none.</p>' : '<p>You are connected to a game server. It runs every match and keeps your profile, so nobody can change damage, coins or experience on their own computer.</p>');
    else if (a === 'cupmore' || a === 'cupless') { this.cupx = a === 'cupmore'; this.draw(); } else if (a === 'cupinfo') this.text(...cupInfo(this.cup), 'wide cupi'); else if (a === 'cuptable') cupSheet(this); else if (a === 'myname') this.settings('account'); else if (a === 'listme') { save.settings.listed = true; persist(); this.app.board.relist(); this.draw(); } else if (a === 'cupnew') { save.cup.open = null; persist(); this.draw(); }
    else if (a === 'trailer') this.film(); else if (a === 'ledger') this.text('Coin history', ledgerHTML(), 'wide');
    else if (a === 'credits') this.text('Credits', '<p>DRIFTFALL is an original game. Its characters, island, weapons and interface were made for it.</p><p>Built with three.js and PeerJS (MIT). Font: Montserrat (SIL Open Font License). Every other source is listed in the file CREDITS.md that comes with the game.</p>');
    else if (a === 'reset') { save.look = { ...PLAIN, banner: save.look.banner }; this.pick = null; this.changed(); this.fit(); this.draw(); } else if (a === 'equip') { if (this.pick && putOn(this)) { this.changed(); audio.play('cloth', { fixed: true }); } this.act('lockless'); }
    else if (a === 'lockless') { this.choosing = false; this.pick = null; this.fit(); this.drawn = ''; this.draw(); } else if (a === 'gaze' || a === 'ungaze') { this.gaze = a === 'gaze'; this.drawn = ''; this.draw(); }
    else if (a === 'shuffle') { shuffle(); this.pick = null; this.changed(); this.fit(); this.draw(); } else if (a === 'presets') this.modal(presetSheet(b?.dataset.go || 'load', (what, i) => { if (what === 'close') { audio.ui('ui_back'); this.close(); return; } if (what === 'drop') { audio.ui('ui_off'); this.changed(); return; } if (!(what === 'load' ? wearPreset(i) : keepPreset(i))) return; audio.ui('ui_equip'); this.close(); this.changed(); this.fit(); this.draw(); if (what === 'save') this.app.net.say(`Saved as preset ${i + 1}`); }));
    else if (a === 'unemote') { if (save.emotes.length > 1) save.emotes.splice(this.nr, 1); this.changed(); this.act('lockless'); }
    else if (a === 'buy') { const { s, id } = this.look1 || {}, d = s && COSMETICS[s][id]; if (!d || save.coins < costOf(s, id) || owns(s, id) || !(await act('buy', s, id)) || !this.world) return; if (s !== 'emote') save.look[s] = id; this.changed(); audio.play('ui_buy', { fixed: true }); this.dk0 = this.lookKey(); this.draw(); this.reward('New in your locker', d.name, pic(s, id, d.rarity)); }
    else if (a === 'unlook') { this.look1 = null; this.dress(); this.drawn = ''; this.draw(); } else if (a === 'tolocker') { const { s, id } = this.look1; this.go('locker'); this.choose1(s, undefined, id); } else if (a === 'wquests') { this.qtab = 'season'; this.go('quests'); }
    else if (a === 'claim' || a === 'wclaim') { const i = this.first(), r = await act(a === 'claim' ? 'claimPass' : 'claimRoad'); if (!r || !this.world) return; this.roads[this.tab] = { sel: i }; this.draw(); this.prize('Reward claimed', r); }
    else if (a === 'net') { const off = N.ready || N.state === 'connecting'; this.app.goOnline(!off); this.close(); }
    else if (a === 'mkparty') N.squad('create'); else if (a === 'join') N.squad('join', this.sheet?.querySelector('#code')?.value); else if (a === 'unparty') N.squad('leave'); else if (a === 'side') N.side(b.dataset.uid, +b.dataset.to); else if (a === 'copy') navigator.clipboard?.writeText(N.party.code).then(() => N.say('Code copied')).catch(() => {}); else if (a === 'cancel') N.cancel();
  }
  go(tab) { this.tab = tab; this.pick = null; this.look1 = null; this.cupx = this.choosing = this.gaze = false; this.set = 'all'; this.find = ''; this.drawn = ''; if (tab === 'locker') this.fit(); else if (tab === 'pass' || tab === 'road') { this.roads[tab] = {}; this.tier(this.first()); return; } else this.dress(); this.draw(); }

  // ---------------------------------------------------------------- frame
  /** name tags over the heads: clear of the left column, and one steps up when two would touch */
  place() {
    const cam = this.app.cam, L = []; if (!this.names?.length) return; const col = this.el.querySelector('.lp'), x0 = col ? col.offsetLeft + col.offsetWidth + 8 : 0, go = this.el.querySelector('.launch'), x1 = go ? go.offsetLeft - 6 : innerWidth; /* between the two boxes at the sides */
    for (const e of this.names) { const a = e.dataset.at, free = a[0] === 'f' && ORDER[+a[1]], m = a === 'hero' ? this.hero : free ? { sx: free[0], sz: free[1], free } : this.mates[+a]; if (!m) continue; V.set(m.sx, m.free ? 1.2 : this.crown(m), m.sz).project(cam); const w = e.offsetWidth, h = e.offsetHeight; L.push({ e, w, h, x: Math.max(x0 + w / 2, Math.min(x1 - w / 2, (V.x * .5 + .5) * innerWidth)), y: (-V.y * .5 + .5) * innerHeight }); }
    L.sort((a, b) => a.x - b.x); L.forEach((t, i) => { for (const o of L.slice(0, i).reverse()) if (Math.abs(t.x - o.x) < (t.w + o.w) / 2 + 8 && t.y > o.y - o.h && t.y - t.h < o.y) t.y = o.y - o.h - 4; t.e.style.left = t.x.toFixed(1) + 'px'; t.e.style.top = t.y.toFixed(1) + 'px'; });
  }
  /** the base under the mouse lights up, with whoever stands on it or the place that is still free */
  hover() {
    const cam = this.app.cam, L = this.stage.bases, at = (x, y, z) => { V.set(x, y, z).project(cam); return [(V.x * .5 + .5) * innerWidth, (-V.y * .5 + .5) * innerHeight]; }; let hit = null; if (this.mouse && !this.sheet && !this.ring) for (const [i, b] of L.entries()) { if (!b.m.visible) continue; const [x, y] = at(b.x, TOP, b.z), r = Math.abs(at(b.x + b.r * 1.08, TOP, b.z)[0] - x), low = at(b.x, 0, b.z + b.r)[1], top = at(b.x, i && !this.mates[i - 1] ? 1.3 : 1.95, b.z)[1]; if (Math.abs(this.mouse[0] - x) < r && this.mouse[1] > top && this.mouse[1] < low + 4) { hit = b; break; } void y; }
    for (const b of L) b.on = b === hit; if (hit && hit !== this.lit) audio.ui('ui_hover'); this.lit = hit;
  }
  /** how high the name of a character hangs: a little above the head, however tall the skin is. moving the head does not move the name */
  crown(c) { if (!c.bones?.Head) return TOP + 2.02; if (!c._tall || c._tall[0] !== c.bones.Head) { c.group.updateMatrixWorld(true); c._tall = [c.bones.Head, Math.max(1.5, Math.min(2.1, V.setFromMatrixPosition(c.bones.Head.matrixWorld).y + .42))]; } return c._tall[1]; }
  update(dt) {
    if (!this.world) return; this.t += dt; const cam = this.app.cam, tab = this.tab, asp = innerWidth / innerHeight, g = this.air, fov = clamp(34 / Math.min(1, asp / 1.3), 34, 58), w = VIEW[this.gaze ? 'gaze' : tab === 'locker' && this.choosing ? 'pick' : tab], n = tab === 'play' ? this.mates.length : 0, d = w.d + (g ? 3.4 : 0) + (n ? .5 + n * .35 : 0), low = (tab === 'play' || tab === 'quests') && !this.home(tab) /* in front of a picture the camera is lower, so that they stand in it */, W = { d, y: w.y + (g ? .75 : 0) + (low ? .12 : 0), x: -(w.x - .5) * 2 * asp * Math.tan(fov * Math.PI / 360) * d, h: low ? .8 : 1.3 }, k = dt ? 6 : 1e9; for (const q in W) this.c[q] = damp(this.c[q], W[q], k, dt || 1);
    this.spin = damp(this.spin, this.spinTo, 8, dt); const H = this.hero, p = H.group.position; p.y = damp(p.y, TOP + (g || 0), 6, dt || 1); H.group.rotation.y = this.spin; if (this.pop > 0) { this.pop = Math.max(0, this.pop - dt); H.group.scale.setScalar(BODY * (1 + Math.sin(this.pop / .35 * Math.PI) * .05)); } for (const c of [H, ...this.mates]) if (c.emoting && !c.busy('up')) { c.emoting = false; c.s.emote = null; if (c === H) this.song = null; } if (tab === 'play' && (this.next -= dt) < 0) { this.next = 16 + Math.random() * 10; this.dance(); } { const n = this.tune || (tab === 'play' && this.song); audio.sources(n ? [{ key: 'lobby', n, at: null, vol: 1 }] : []); this.music(!!n); }
    const alone = tab === 'shop' && !this.look1 || ALONE.has(tab); const word = this.gaze ? '' : { pass: 'Battle pass', road: 'Rewards' }[tab] || '', room = this.home(tab); this.stage.behind(room ? null : backdrop(tab), word, asp); { const p = this.plain && backdrop(tab), b = p?.img ? `url("${p.url}")` : 'none'; if (b !== this.backed) { this.backed = b; this.el.style.setProperty('--back', b); } } H.group.visible = !alone; this.stage.plinth.visible = !alone && (!['pass', 'road', 'locker'].includes(tab) || this.choosing || this.gaze); for (const d of this.discs) d.visible = tab === 'play'; this.hover(); H.update(dt); for (const m of this.mates) { m.group.rotation.y = wrap(-m.sx * .13); m.group.visible = tab === 'play'; if (m.group.visible) m.update(dt); }
    const c = this.c, s = Math.sin(this.t * .22) * .1; cam.position.set(c.x + s, c.h + Math.sin(this.t * .31) * .03, c.d); cam.up.set(0, 1, 0); cam.lookAt(c.x, c.y, 0); cam.yaw = Math.PI; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); this.stage.update(dt, cam, this.app.renderer.domElement.height); this.place(); this.voices(); if ((this.sec += dt) > 1) { this.sec = 0; const q = this.el.querySelector('#clock'); if (q) q.textContent = untilNew(); if (tab === 'compete') this.app.board.need(); const n = nightOf(); if (n !== this.night) { this.night = n; if ((tab === 'shop' || tab === 'play' || tab === 'compete') && !this.look1) { this.drawn = ''; this.draw(); } this.app.net.say('New day: the item shop and the tournaments have changed'); } }
    tickThumbs(1);
  }
  /** the lobby is quiet, unless somebody has chosen a track in the locker or is listening to one there or in the shop. low: an emote has a song of its own */
  music(low) { const at = this.pick?.slot === 'music' ? this.pick.id : this.look1?.s === 'music' ? this.look1.id : save.look.music, n = songOf(at); if (audio.want !== n) audio.playMusic(n); audio.hush(low); }
  /** a sign beside the name of whoever is talking */
  voices() { const C = this.app.comms; for (const e of this.names || []) { const a = e.dataset.at, on = a === 'hero' ? C.talking : a[0] !== 'f' && !!this.mates[+a] && C.talks(this.mates[+a].friend.id); if (!!e._says !== on) { e._says = on; e.classList.toggle('says', on); } } }
  /** hands the already built island to a match */
  takeWorld() { const w = this.world; this.world = null; return w; }
  dispose() { this.netOff?.(); this.close(); audio.sources([]); this.ring?.close(); removeEventListener('keydown', this.keyed); removeEventListener('keyup', this.keyUp); const cv = this.app.renderer.domElement; cv.removeEventListener('pointerdown', this.down); removeEventListener('pointermove', this.move); removeEventListener('pointerup', this.up); this.hero.dispose(); for (const m of this.mates) m.dispose(); this.world?.dispose(); this.world = null; this.stage.dispose(); this.el.remove(); }
}

