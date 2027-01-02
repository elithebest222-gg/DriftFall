// Boot, renderer, quality, the frame loop and moving between lobby and matches.
import { loadEdits, mirrorPieces } from './editset.js';
import { loadThings } from './things.js';
import { loadPaint, paintPieces } from './paintjob.js';
import { geo } from './assets.js';
import * as THREE from '../vendor/three/three.module.js';
import { paintLight } from './materials.js';
import { EffectComposer } from '../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/three/addons/postprocessing/OutputPass.js';
import { loadAssets } from './assets.js';
import { loadPieces } from './custompieces.js';
import { audio } from './audio.js';
import { CONSUMABLES, COSMETICS, EMOTES, MATERIALS, MODES, PICKAXES, WEAPONS } from './config.js';
import { Game } from './game.js';
import { addMap, fileIn, headOf, isOwn, needMap, usual } from './ownmap.js';
import { clean, modeOf } from './islands.js';
import { fromLink } from './islelink.js';
import { islandsSheet } from './studioui.js';
import { Character, STYLE, makeItem, worn } from './animation.js';
import { install } from './moves.js';
import { Effects } from './effects.js';
import { CameraRig } from './camera.js';
import { Control } from './control.js';
import { Builder } from './builder.js';
import { Show } from './view.js';
import { Link } from './net/link.js';
import { NetGame } from './net/client.js';
import { Input } from './input.js';
import { Lobby } from './lobby.js';
import { onPrefs, openCup, save, persist, saveNow, trimSave } from './save.js';
import { islandKey, loadSeasons, readSeason, season, seasonProblem } from './seasons.js';
import { initThumbs, thumb, tickThumbs } from './thumbs.js';
import { wrapTex } from './wraps.js';
import { UI } from './ui.js';
import { Accounts } from './accounts.js';
import { gift, isAdmin } from './admin.js';
import { loadingBack, loadingURL, tip } from './loading.js';
import { firstBackdrop } from './backdrop.js';
import { ahead, customProblem, customProblems, loadCustom, loadMoves, loadSteps, skinsReady, spareSkins } from './custom.js';
import { GEAR, gearReady, sampleGear, spareGear } from './gear.js';
import { WorldBoard } from './net/board.js';
import { Comms } from './comms.js';
import { Social } from './social.js';
import { Friends } from './friends.js';
import { Drafts } from './islands.js';
import { VERSION } from './pages.js';

// shadow = shadow map size, range = draw distance scale, grass = tufts, fx = particle scale, px = highest pixel ratio
const PRESET = {
  low: { shadow: 0, shadowR: 36, range: .6, grass: 0, fx: .5, px: .85, bloom: false, lite: true }, medium: { shadow: 1024, shadowR: 44, range: .8, grass: 7000, fx: .8, px: 1, bloom: false, lite: false },
  high: { shadow: 2048, shadowR: 56, range: 1, grass: 14000, fx: 1, px: 1.5, bloom: true, lite: false }, epic: { shadow: 4096, shadowR: 72, range: 1.3, grass: 24000, fx: 1.3, px: 2, bloom: true, lite: false },
};
/** Chromebooks and other small laptops: few cores, little memory and a graphics chip that shares it. They start on the light picture instead of finding out after seconds of stutter */
const NAV = globalThis.navigator || {}, CORES = NAV.hardwareConcurrency || 8, MEM = NAV.deviceMemory || 8, WEAK = MEM <= 2 || CORES <= 2 || (/\bCrOS\b/.test(NAV.userAgent || '') ? CORES <= 4 || MEM <= 4 : CORES <= 4 && MEM <= 4);
const SMALL = /mali|adreno|powervr|videocore|\b(hd|uhd) graphics (4|5|6)0\d\b|\((bxt|apl|glk|jsl|ehl|adl-n|byt|bsw|chv)\b/i;
/** the test version: movements and a character from test.html, never online */
const TRY = /[?&]map\b/.test(location.search);   // ?map: the map that is open in the Maker, only in this browser
const TEST = /[?&]test\b/.test(location.search), mine = () => { try { return localStorage.getItem('driftfall.mine') === '1'; } catch { return false; } };   // mine: somebody has switched on on test.html that their own files are used in the normal game as well
const $ = id => document.getElementById(id), frame = () => new Promise(r => { let d = false; const f = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(() => requestAnimationFrame(f)); setTimeout(f, 250); });

class App {
  constructor() {
    const canvas = $('view'); this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !WEAK && save.settings.quality !== 'low', powerPreference: 'high-performance', stencil: false }); const r = this.renderer; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(74, 1, .08, 2200);
    this.quality = {}; this.scale = 1; this.uiRoot = $('ui'); this.input = new Input(canvas); this.ui = new UI(this.uiRoot, this); this.admin = false; this.powers = {}; this.accounts = new Accounts(this); this.net = new Link(this); this.board = new WorldBoard(this); this.comms = new Comms(this); this.social = new Social(this); this.friends = new Friends(this); this.drafts = new Drafts(); this.island = null; this.game = null; this.lobby = null; this.busy = false; this.fps = 60; this.slow = 0; this.fast = 0; this.version = VERSION; this.applyQuality(); this.resize();
    onPrefs(now => this.prefsCame(now)); addEventListener('resize', () => this.resize()); const unlock = () => audio.unlock(); audio.ready(); addEventListener('pointerdown', unlock); addEventListener('keydown', unlock); this.input.onLock = on => { if (!on && this.game && this.input.enabled && !this.ui.modal && !this.game.over && !this.busy) this.ui.pause(); };
    addEventListener('beforeunload', e => { if ((this.game && !this.game.over && this.input.enabled) || this.net.rooms?.guests) e.preventDefault(); }); addEventListener('pagehide', () => { if (this.game?.mode.ranked || this.game?.mode.cup) { this.net.rooms?.walkOut(this.game); this.game.quit(); this.board.leave(); saveNow(); } this.net.rooms?.stop(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden && this.game && !this.ui.modal && !this.game.over && !this.busy && this.game.role === 'local') this.ui.pause(); if (audio.ctx) document.hidden && !(this.comms.friends && save.settings.voice) ? audio.ctx.suspend() : audio.ctx.resume(); });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.fail(new Error('The graphics driver reset. Reload the page to carry on.')); });
  }
  // ---------------------------------------------------------------- picture
  guess() { const gl = this.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); if (WEAK || SMALL.test(n) || /swiftshader|llvmpipe|software|basic render/i.test(n)) return 'low'; if (/nvidia|geforce|rtx|radeon (rx|pro)|apple m\d/i.test(n)) return 'high'; return 'medium'; }
  applyQuality() {
    const k = save.settings.quality; this.level = k === 'auto' ? this.auto ??= this.guess() : k; const Q = Object.assign(this.quality, PRESET[this.level] || PRESET.medium), S = save.settings; Q.range *= S.view; if (!S.shadows) Q.shadow = 0; if (!S.grass) Q.grass = 0; paintLight(Q.lite); const r = this.renderer; r.shadowMap.enabled = true; this.scale = 1; (this.game?.world || this.lobby?.world)?.setQuality?.(this.quality); this.lobby?.stage.setQuality(this.quality); if (this.game) this.game.fx.scale = this.quality.fx;
    if (this.quality.bloom && !this.composer) { this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.composer = new EffectComposer(r, this.rt); this.composer.addPass(this.pass = new RenderPass(this.scene, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .22, .4, 1.9); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass()); } this.resize();
  }
  resize() { const w = innerWidth || 1, h = innerHeight || 1, p = Math.min(devicePixelRatio || 1, this.quality.px) * this.scale * save.settings.res; document.documentElement.style.setProperty('--ui', save.settings.ui); this.renderer.setPixelRatio(p); this.renderer.setSize(w, h, false); if (this.composer) { this.composer.setPixelRatio(p); this.composer.setSize(w, h); } this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.ui?.resize(); }
  /** auto quality lowers the resolution first, then the preset, and recovers when there is headroom */
  adapt(dt) {
    this.fps += (1 / Math.max(dt, .001) - this.fps) * .05; if (save.settings.quality !== 'auto' || document.hidden || this.busy || this.covered || this.ui?.still || this.settle > 0) { this.settle -= dt; return; } const goal = Math.min(60, save.settings.fpsCap || 60); if (this.fps < goal * .83) { this.slow += dt; this.fast = 0; } else if (this.fps > goal * .955) { this.fast += dt; this.slow = Math.max(0, this.slow - dt); } else this.slow = Math.max(0, this.slow - dt);
    if (this.slow > 2.5) { this.slow = 0; this.settle = 2; if (this.rose) { this.rose = false; this.calm = Math.min(300, (this.calm || 12) * 3); } if (this.scale > .72) { this.scale = Math.max(.7, this.scale - .15); this.resize(); } else if (this.level !== 'low') { this.auto = { epic: 'high', high: 'medium', medium: 'low' }[this.level]; this.applyQuality(); this.capped = true; } else if (this.scale > .58) { this.scale = .58; this.resize(); } } else if (this.fast > (this.calm || 12) && this.scale < 1) { this.fast = 0; this.rose = true; this.settle = 2; this.scale = Math.min(1, this.scale + .1); this.resize(); }
  }
  /** the menu has its own small scene */
  get stageScene() { return this.lobby?.scene || this.scene; }
  draw() { if (this.covered || this.ui?.still || !this.game && this.lobby?.plain) return; /* something fills the whole screen */ const s = this.stageScene; this.renderer.info.reset(); if (this.quality.bloom && this.composer) { this.pass.scene = s; this.composer.render(); } else this.renderer.render(s, this.cam); }
  drawInfo() { const i = this.renderer.info.render; return `${i.calls} calls · ${(i.triangles / 1e6).toFixed(2)} M tris · ${this.level}`; }

  // ---------------------------------------------------------------- what a match needs from the page
  makeFx() { return new Effects(this.scene, this.quality); }
  makeChar(look) { return new Character(look); }
  worn(look) { const l = worn(look); for (const s of ['pickaxe', 'glider']) if (COSMETICS[s][save.look[s]]?.mine) l[s] = save.look[s]; return l; }   // what only this browser has, nobody else can send back
  /** camera, controls and presentation for the player on this screen. called once the match knows who that is */
  attach(g) { g.rig = new CameraRig(this.cam); g.control = new Control(g); g.builder = new Builder(g, g.player); g.show = new Show(g); }
  note(t) { if (this.game) this.ui.toast(t); }
  /** logged in or out, or something new from another device: the menus show it and the party hears a new name or look */
  /** an account brought settings along that differ from those in use */
  prefsCame(now) { const any = (...L) => L.some(k => now.has(k)), c = this.comms; if (any('keys', 'layout', 'arrows')) this.input.rebind(); if (any('master', 'music', 'sfx')) audio.volumes(); if (now.has('listed')) this.board.relist(); if (any('chat', 'voice', 'voiceVol', 'talkMode', 'talkTo', 'micGate')) { if (now.has('talkMode')) c.live = c.held = false; c.renew(); } document.querySelector('.setp')?.redraw?.(); }
  accountChanged() { this.rights(); const k = JSON.stringify([save.name, save.look, save.emotes]); if (this.who !== undefined && this.who !== k) { this.net.sync(); this.board.renew(); } this.who = k; this.poster(); if (!this.game) this.lobby?.refresh(); }

  /** is this the account of an admin? then it owns everything (admin.js) */
  rights() {
    const me = this.accounts.me, id = me?.online ? me.id : ''; if (id !== this.adminOf) { this.adminOf = id; this.admin = false; this.powers = {}; if (id) isAdmin(me).then(y => { if (!y || this.adminOf !== id || this.accounts.me?.id !== id) return; this.admin = true; this.accountChanged(); }, () => {}); }
    else if (this.admin) { const n = gift(); if (n) this.net.say(n > 1 ? `Admin: ${n} new items for you` : 'Admin: one new item for you'); }
  }

  // ---------------------------------------------------------------- flow
  async boot() {
    initThumbs(this.renderer); $('hint').textContent = tip(); const hints = setInterval(() => { $('hint').textContent = tip(); }, 5000), news = Promise.all([loadSeasons(), this.accounts.read(), loadCustom()]); await loadAssets((d, t, l) => { $('bar').style.width = d / t * 88 + '%'; $('pct').textContent = Math.round(d / t * 88) + '%'; if (l) $('tip').textContent = 'Loading ' + l; }); const own = await loadPieces(); await loadPaint(); await loadEdits(); mirrorPieces(geo, own); paintPieces(geo, own); await loadThings(geo); await news; await firstBackdrop(); let told = 0; const tell = () => { for (const p of customProblems().slice(told)) { console.warn(p); told++; } }; await loadSteps((i, n) => { $('tip').textContent = `Getting the animations of this page ready, ${i} of ${n}`; }); if (!ahead) STYLE.dash = false; for (const sex of ['m', 'f']) { install({}, [sex]); await frame(); } STYLE.fresh = true; await loadMoves(() => { if (this.ready && customProblems().length > told) this.net.say(customProblems()[told]); tell(); trimSave(); }); trimSave(); if (TEST || mine()) { const T = await import('./testset.js'); await (TEST ? T.startTest(this) : T.startMine(this)); } this.poster(); tell(); for (const p of [seasonProblem(), customProblem()]) if (p) { if (p === seasonProblem()) console.warn(p); this.net.say(p); } await Promise.all(['600 20px Mont', '700 20px Mont', '800 20px Mont', 'italic 800 20px Mont'].map(f => document.fonts.load(f))).catch(() => {}); $('tip').textContent = 'Growing the island'; await frame(); if (TRY) try { const { kept } = await import('./keep.js'), b = await kept('try'), H = b && headOf(b); if (H?.plan) { const p = H.plan; addMap('try', { ...p, modes: [...new Set([...(p.modes.length ? p.modes : usual(p.size || 250)), 'creative'])] }, async f => fileIn(b, H, f)); save.mode = 'm_try_creative'; this.net.say(`"${p.name}" is your map from the Maker. Only you can see it here. Press Play`); } } catch (e) { console.warn(e); this.net.say(`The map from the Maker cannot be opened: ${e.message}`); } if (!Object.hasOwn(MODES, save.mode)) save.mode = 'solo'; this.lobby = new Lobby(this); this.accounts.start().then(() => { if (this.accounts.problem) this.net.say(this.accounts.problem); }); await this.warm(); if (save.settings.online && !TEST && !TRY && !/[?&]offline\b/.test(location.search)) this.net.start(); $('bar').style.width = '94%'; $('pct').textContent = '94%';
    for (const w in WEAPONS) for (let r = 0; r < 5; r++) thumb('weapon', w, r); for (const e of save.emotes) if (EMOTES[e]) thumb('emote', e); for (const c in CONSUMABLES) thumb('item', c, CONSUMABLES[c].rarity); for (const m in MATERIALS) thumb('mat', m); /* the other pickaxes get their picture when a page shows them */ if (!PICKAXES[save.look.pickaxe]?.custom) thumb('pickaxe', save.look.pickaxe); while (tickThumbs(6)) await frame(); $('bar').style.width = '100%'; $('pct').textContent = '100%'; this.settle = 3; this.last = performance.now(); requestAnimationFrame(t => this.loop(t)); clearInterval(hints); $('boot').classList.add('off'); setTimeout(() => { if (!this.dead) $('boot')?.remove(); }, 800); this.ready = true; this.lobby?.askPad(); this.sentGame();   /* no lobby: straight back into a running match */ if (save.settings.stats && !navigator.globalPrivacyControl) setTimeout(() => this.accounts.cloud?.stats(true), 3000);   // after everything else, so that starting takes no longer
  }
  /** loads the pickaxes and gliders made of files that this match needs, and forgets others */
  async unpack() { const L = new Set(); for (const a of this.game.actors) for (const s of ['pickaxe', 'glider']) { const m = COSMETICS[s][a.look?.[s]]?.model; if (GEAR[m]) L.add(m); } spareGear(this.game.quality?.lite ? 6 : 12, L); for (const m of L) GEAR[m].load(); }
  /** build shader programs before anything is shown */
  /** prepares everything for the graphics chip while the loading picture is still up. plan and pencil come along, otherwise the first piece or edit of a match would stall for a moment */
  async warm() { const s = this.stageScene, kit = this.game && !this.lobby ? ['h_plan', 'h_pencil'].map(n => makeItem(n).root) : [], wraps = this.game && !this.lobby ? [...new Set(this.game.actors.map(a => a.look?.wrap))].filter(w => wrapTex(w)) : []; if (wraps.length) kit.push(makeItem(WEAPONS.ar.model, 0, true, wraps[0]).root); for (const w of wraps) this.renderer.initTexture(wrapTex(w)); for (const k of kit) { k.visible = false; s.add(k); } try { await this.renderer.compileAsync(s, this.cam); } catch (e) { console.warn('shader warm-up', e); } for (const k of kit) s.remove(k); this.draw(); await frame(); }
  /** the loading screen between lobby and match: the picture from the locker, what is coming and a tip */
  veil(title, sub = '') {
    this.cover?.remove(); const e = this.cover = document.createElement('div'); e.className = 'loading'; e.style.backgroundImage = loadingBack(save.look.loading); e.innerHTML = '<div class="load-in"><small></small><h2></h2><div class="boot-bar run"><i></i></div><p class="boot-tip"><b>Tip</b><span></span></p></div><h1 class="logo">DRIFT<b>FALL</b></h1>'; e.querySelector('small').textContent = sub; e.querySelector('h2').textContent = title; e.querySelector('span').textContent = tip(); this.uiRoot.append(e);
  }
  /** the page shows this picture before anything else is loaded (index.html) */
  poster() { try { localStorage.setItem('driftfall.picture', loadingURL(save.look.loading)); } catch { /* storage is blocked: the first picture stays */ } }
  unveil() { this.cover?.remove(); this.cover = null; }
  /** must run inside a click: asks for the mouse and the full screen */
  capture() { this.input.lock(); const d = document.documentElement; if (save.settings.fullscreen !== false && !document.fullscreenElement && d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).then(() => { navigator.keyboard?.lock?.(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyT', 'KeyN', 'KeyH', 'KeyJ', 'KeyP', 'Equal', 'ControlLeft', 'Tab', ...[1, 2, 3, 4, 5, 6].map(n => 'Digit' + n)]).catch(() => {}); this.input.lock(); }).catch(() => { /* the page may not allow it: play in the window */ }); }
  /** the server found a match (or lets this player back into one): m describes it, see src/net/match.js */
  async joinOnline(m) {
    while (this.busy) await new Promise(r => setTimeout(r, 60)); const g = this.game; if (g?.role === 'client' && g.id === m.id) { g.ready(); this.ui.offline(''); return; } const make = w => new NetGame(this, m, w); make.season = readSeason(m.season); make.print = m.map; make.island = clean(m.island); await this.play(m.mode, make); if (this.game?.id === m.id) this.game.ready();
  }
  /** somebody opened the page with a link to a game: #game=... */
  async sentGame() { const d = await fromLink(location.hash); if (!/^#game=/.test(location.hash)) return; history.replaceState(null, '', location.pathname + location.search); if (!d) this.note('The game in this link is damaged. Ask for a new link'); else if (this.lobby && !this.busy) islandsSheet(this.lobby, 'sent', d); }
  /** the editor has changed the open draft */
  islandChanged(data) { const q = this.drafts.current; if (!q) return; q.data = JSON.parse(JSON.stringify(data)); if (!this.drafts.keep()) this.note('This browser cannot keep the island: no room left'); if (this.island?.edit) this.island.data = q.data; }
  /** the connection dropped (true: trying again) or is settled again */
  netDown(retrying) { if (this.game?.role !== 'client') return; if (this.net.ready) { this.ui.offline(''); if (String(this.net.matchId).split('.')[0] !== this.game.id.split('.')[0] && !this.game.over) { this.note('The match went on without you'); this.leave(); } } else if (retrying) this.ui.offline('Connection lost. Trying to reconnect'); else if (!this.game.over) { this.leave(); } }
  /** one more match in the same mode: online matches go back through the queue */
  async again(mode) { const on = this.game?.role === 'client'; if (!on) { this.play(mode); return; } await this.leave(); if (this.net.ready) this.net.go(mode); }
  /** the player's own choice, remembered for the next visit */
  goOnline(on) { save.settings.online = on; persist(); on ? this.net.start() : this.net.stop(); }
  reconnect() { this.net.stop(); this.net.start(); }
  async play(mode, make) {
    if (this.busy) return; this.busy = true; this.comms.close(false); this.capture(); const M = MODES[mode] || MODES.solo, isle = M.studio && (make ? make.island : this.island?.data), m = isle ? { ...M, map: modeOf(isle).map } : M; this.veil(isle ? isle.name : m.name, isle ? make ? 'A game made by a player' : this.island.edit ? 'Island Studio' : this.island.test ? 'Testing your game' : 'A game made by a player' : m.sub.split(',')[0]); this.input.enabled = false; await frame();
    if (isOwn(m.map)) { try { const say = t => { const q = this.cover?.querySelector('small'); if (q) q.textContent = t; }, own = await needMap(m.map, say); if (make && make.print !== own.print) throw new Error('This map was changed a moment ago. Reload the page, then you can play it together'); await (await import('./ownview.js')).showMap(own, this.quality); } catch (e) { console.warn(e); this.busy = false; this.unveil(); this.input.enabled = true; this.input.unlock(); if (make) this.net.send({ t: 'leave' }); this.net.say(e.message); return; } }
    try { let world = null; if (this.lobby) { if (m.map === 'island' && islandKey(make ? make.season : season()) === this.lobby.world.key) world = this.lobby.takeWorld(); this.lobby.dispose(); this.lobby = null; } if (this.game) { this.ui.end(); this.game.dispose(); this.game = null; } if (!m.studio) { save.mode = mode; persist(); } this.input.clear(); this.game = make ? make(world) : new Game(this, mode, { world, cup: m.cup ? openCup(mode) : null, island: m.studio ? this.island?.data : undefined, edit: m.studio && this.island?.edit }); this.game.update(1e-3); spareSkins(new Set(this.game.actors.map(a => a.look?.outfit)), this.game.quality?.lite ? 5 : 9); await this.unpack(); await skinsReady(); await gearReady(); const G = sampleGear(); this.scene.add(G); await this.warm(); G.removeFromParent(); } catch (e) { this.fail(e); return; }
    this.input.clear(); this.input.enabled = true; this.unveil(); this.busy = false; this.settle = 3; this.last = performance.now();
  }
  async leave() {
    if (this.busy) return; this.game?.leaving?.(); this.busy = true; this.comms.close(false); const cup = !!this.game?.mode.cup; this.input.enabled = false; this.input.clear(); this.input.unlock(); this.veil('Lobby', 'Back to the'); await frame(); try { this.ui.end(); this.game?.dispose(); this.game = null; this.board.leave(); this.lobby = new Lobby(this); if (cup) { this.lobby.go('compete'); this.lobby.act('cupmore'); } await this.warm(); } catch (e) { this.fail(e); return; } this.unveil(); this.busy = false; this.accounts.sync(); this.settle = 3; this.last = performance.now();
  }
  tick(dt) { if (this.busy) return; this.comms.faces(); if (this.game) { this.ui.keys(this.game, dt); if (this.game) { this.game.update(dt); this.input.end(); tickThumbs(1); } } else if (this.lobby && !this.lobby.still) this.lobby.update(dt); }
  loop(t) { if (this.dead) return; requestAnimationFrame(q => this.loop(q)); const cap = save.settings.fpsCap; if (cap && t - this.last < 1000 / cap - 2) return; const dt = Math.max(0, Math.min(.1, (t - this.last) / 1000)); this.last = t; if (this.manual) return; try { this.input.tick?.(dt); this.tick(dt); if (!this.busy) { this.adapt(dt); if (!this.lobby?.still) this.draw(); } } catch (e) { this.fail(e); } }
  fail(e) {
    if (this.dead) return; this.dead = true; console.error(e); this.input.enabled = false; this.input.unlock(); let b = $('boot'); if (!b) { b = document.createElement('div'); b.id = 'boot'; b.innerHTML = '<div class="load-in"><h1 class="logo">DRIFT<b>FALL</b></h1><div id="fatal"></div></div>'; document.body.append(b); } b.classList.remove('off'); b.classList.add('dead'); this.unveil(); const f = $('fatal'); f.hidden = false; f.textContent = ''; const p = document.createElement('p'), q = document.createElement('button'); p.textContent = `The game stopped: ${e?.message || e}`; q.className = 'btn go'; q.textContent = 'Reload'; q.style.marginTop = '1rem'; q.onclick = () => { this.game = null; location.reload(); }; f.append(p, q);
  }
  /** used by the automated tests: advance the simulation without waiting for real time */
  step(sec, dt = 1 / 60, each) { const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { each?.(this.game, i); this.tick(dt); } }
}
let app; try { app = globalThis.DRIFTFALL = new App(); app.boot().catch(e => app.fail(e)); } catch (e) { const f = $('fatal'); f.hidden = false; f.textContent = /webgl/i.test(e.message) ? 'This game needs WebGL 2. Turn on hardware acceleration in your browser settings, or try another browser.' : 'The game could not start: ' + e.message; console.error(e); }
