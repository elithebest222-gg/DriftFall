// test.html: somebody's own movement files and their character, tried out in the browser and then in the game. The files never leave the computer.
import * as THREE from '../vendor/three/three.module.js';
import { anims, loadAssets } from './assets.js';
import { PICKAXES } from './config.js';
import { Character, STYLE } from './animation.js';
import { ANGLE, SLOTS, install, settle, slotOf } from './moves.js';
import { readFile, retarget } from './retarget.js';
import { dropSkin, packSkin, readSkinFile } from './skinfile.js';
import { SKIN, dropSet, isSet, keepSet, keptSet, packSet, readSet, wearable } from './testset.js';

const $ = q => document.querySelector(q), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), mega = n => n > 1e6 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB', wait = () => new Promise(r => setTimeout(r));
let set = { files: { m: {}, f: {} }, names: {}, skin: null }, wear = true, sex = 'm', source = null, dye = {}, paint = null, lost = [], notes = [], busy = '', ready = false;
/** what the character on the left is doing */
const go = { kind: 'stand', dir: 'n', gun: 'none', aim: false, old: false, slot: 'stand' };

// ---------------------------------------------------------------- the picture on the left
const canvas = $('#show canvas'), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 60), GUNS = { none: ['Empty hands', null], pick: ['Pickaxe', { type: 'pickaxe', id: Object.keys(PICKAXES)[0] }], ar: ['Rifle', { type: 'weapon', id: 'ar', rarity: 2 }], pump: ['Shotgun', { type: 'weapon', id: 'pump', rarity: 3 }], pistol: ['Pistol', { type: 'weapon', id: 'pistol', rarity: 1 }] }, SPEED = { stand: 0, walk: 2.1, jog: 5.7, sprint: 8.1, crouchwalk: 2.7, slide: 8, crawl: .6 };
let R, floor, man = null, spin = .5, turn = .5, held = null, air = null, line = null;
function setUp() {
  R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.05; R.shadowMap.enabled = true; scene.add(new THREE.HemisphereLight('#ffffff', '#8c9ad6', 2.1)); const k = new THREE.DirectionalLight('#fff4dc', 2.8), r = new THREE.DirectionalLight('#9fd0ff', 1.6); k.position.set(3, 6, 4); r.position.set(-4, 3, -4); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left: -3, right: 3, top: 4, bottom: -2.5, near: 1, far: 16 }); k.shadow.normalBias = .03;
  // a floor that runs past below, so that everybody can see whether the feet slide
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#5b86ec'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#6c97f7'; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 7); t.anisotropy = 4; floor = new THREE.Mesh(new THREE.CircleGeometry(7, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: .9 })); floor.receiveShadow = true; scene.add(k, r, floor);
  canvas.addEventListener('pointerdown', e => { held = e.clientX; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', e => { if (held === null) return; turn += (e.clientX - held) * .011; held = e.clientX; }); canvas.addEventListener('pointerup', () => { held = null; }); canvas.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') turn -= .3; if (e.key === 'ArrowRight') turn += .3; });
  let last = performance.now(); const frame = t => { requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000); last = t; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return; const p = Math.min(2, devicePixelRatio || 1); if (canvas.width !== Math.round(w * p) || canvas.height !== Math.round(h * p)) { R.setPixelRatio(p); R.setSize(w, h, false); cam.aspect = w / h; } const d = Math.max(6.2, 3.1 / Math.tan(cam.fov * Math.PI / 360) / Math.max(.8, cam.aspect) * .8); spin += (turn - spin) * Math.min(1, dt * 10); cam.position.set(-Math.sin(spin) * d, 1.7, Math.cos(spin) * d); cam.lookAt(0, .95, 0); cam.updateProjectionMatrix(); if (man) step(dt); R.render(scene, cam); };
  requestAnimationFrame(frame);
}
function step(dt) {
  const s = man.s, k = go.kind, a = ANGLE[go.dir], v = air ? go.run || 0 : SPEED[k] || 0; s.speed = v / .9; s.dir = k === 'slide' ? 0 : a; s.sprint = k === 'sprint'; s.crouch = k === 'crouch' || k === 'crouchwalk' || k === 'slide'; s.slide = k === 'slide'; s.skydive = k === 'dive' || k === 'dive_down'; s.glide = k === 'glide'; s.down = k === 'downed' || k === 'crawl'; s.vy = k === 'dive_down' ? -56 : -34; s.aim = go.aim && go.gun !== 'none' && go.gun !== 'pick'; s.ads = false; let y = s.skydive ? .55 : s.glide ? .5 : 0;
  if (air) { air.t += dt; const g = 7.1 * air.t - 9.5 * air.t * air.t; if (k === 'fall') y = 1.1; else { y = Math.max(0, g); if (g <= 0 && air.t > .3) { air = null; s.grounded = true; if (k !== 'fall') man.play('land', { half: 'lo', speed: 1.7, fade: .06, to: .7 }); } } } if (k === 'jump' && !air) { go.wait = (go.wait || 0) + dt; if (go.wait > .8) { go.wait = 0; hop(); } }
  s.grounded = !air && !s.skydive && !s.glide || !!air && air.t < .09 && k !== 'fall'; if (k === 'chop' && !man.busy('up')) man.play('chop', { half: 'up', speed: man.meta('chop').dur / .54, fade: .07 }); if (k === 'step') { go.spin = ((go.spin || 0) + dt) % 2.4; s.stepping = go.spin > 1.2; } else s.stepping = false; man.group.position.y = y; const u = floor.material.map.offset, A = k === 'slide' ? 0 : a; u.x = (u.x + Math.sin(A) * v * dt / 2) % 1; u.y = (u.y - Math.cos(A) * v * dt / 2) % 1; man.update(dt);
}
const hop = () => { air = { t: 0 }; man.play('jump', { half: 'lo', speed: 1.6, fade: .07, to: .8 }); };
/** a new character on the floor, in the same middle of what it did */
function show() {
  const own = wear && set.skin && set.skin.sex === sex, phase = man?.phase; man?.dispose(); man = new Character({ outfit: own ? SKIN : sex === 'm' ? 'ranger' : 'nova', back: 'none' }); if (phase) man.phase = phase; man.s.ground = () => 0; scene.add(man.group); man.group.traverse(o => { o.frustumCulled = false; }); man.equip(GUNS[go.gun][1]); if (go.kind === 'glide') man.setGlider('canopy'); STYLE.fresh = !go.old;
}
/** what has to happen so that a move can be seen */
function act(slot) {
  const [k, d] = slot.split('_'), S = SLOTS.find(s => s.id === slot); go.slot = slot; air = null; go.old = false; const dir = d in ANGLE ? d : null; if (dir) go.dir = dir; else if (!['chop'].includes(slot)) go.dir = 'n'; go.run = 0; go.kind = k === 'crouch' && dir ? 'crouchwalk' : k === 'jump' || k === 'land' ? 'jump' : k === 'sprint' ? 'sprint' : S ? slot : k; if (slot === 'walk' || slot === 'jog' || slot === 'crouchwalk') go.kind = slot;
  const g = { sprint_ar: 'ar', sprint_shotgun: 'pump', sprint_pistol: 'pistol', chop: 'pick', sprint: 'none' }[slot]; if (g) go.gun = g; else if (/^jog_|^crouch_/.test(slot) && go.gun === 'none' && slot in set.names) go.gun = 'ar'; if (/^(dive|glide|downed|crawl)/.test(slot)) go.gun = 'none'; show(); if (go.kind === 'jump') hop(); if (go.kind === 'fall') air = { t: 1.6 }; buttons(); tell(); draw();
}
const PAD = ['nw', 'n', 'ne', 'w', '', 'e', 'sw', 's', 'se'], ARROW = { n: '↑', ne: '↗', e: '→', se: '↘', s: '↓', sw: '↙', w: '←', nw: '↖' }, DO = [['stand', 'Stand'], ['walk', 'Walk'], ['jog', 'Run'], ['sprint', 'Sprint'], ['crouchwalk', 'Crouch'], ['jump', 'Jump'], ['slide', 'Slide'], ['chop', 'Swing']];
function buttons() {
  const on = v => `aria-pressed="${!!v}"`; $('.pad').innerHTML = PAD.map(d => d ? `<button data-dir="${d}" ${on(go.dir === d && /walk|jog/.test(go.kind))} aria-label="${d.toUpperCase()}">${ARROW[d]}</button>` : `<button data-do="stand" ${on(go.kind === 'stand')} aria-label="Stand">•</button>`).join('');
  $('.act').innerHTML = DO.map(([k, n]) => `<button data-do="${k}" ${on(go.kind === k)}>${n}</button>`).join('') + '<span style="flex-basis:100%"></span>' + Object.entries(GUNS).map(([k, [n]]) => `<button data-gun="${k}" ${on(go.gun === k)}>${n}</button>`).join('') + `<button data-x="aim" ${on(go.aim)}>Aim</button><button data-x="body">Other body</button><button data-x="old" ${on(go.old)}>Old movements</button>`;
}
/** which clip is playing right now, and whose it is */
function tell() {
  const k = go.kind, slot = SLOTS.some(s => s.id === go.slot) ? go.slot : k === 'jog' ? 'jog_' + go.dir : k === 'walk' ? 'walk_' + go.dir : k === 'crouchwalk' ? 'crouch_' + go.dir : k, S = SLOTS.find(s => s.id === slot), c = anims[sex].clips['t:' + slot]; line = slot; $('#say').innerHTML = busy ? esc(busy) : go.old ? 'Old movements<small>What the game has now</small>' : `${esc(S?.name || '')}<small>${whose(slot, c)}</small>`;
}
const whose = (slot, c) => set.names[slot] ? `Your file: ${esc(set.names[slot])}` : c?.own === 'half' ? 'Made out of your files' : 'New, in the same style';

// ---------------------------------------------------------------- the right side
function draw() {
  const n = Object.keys(set.files.m).length, C = anims[sex]?.clips || {}, sk = set.skin; $('#form').innerHTML = `<h2>1. Your files</h2><p>Movements as .glb or .fbx, all at once. The game finds out from the file name which one is for what: jog_n is running ahead, sprinting_ar is sprinting with a rifle. A saved test file (.dfmoves) works too.</p><input type="file" id="pick" multiple accept=".glb,.gltf,.fbx,.bvh,.dfmoves,.png,.jpg,.jpeg,.webp" aria-label="Pick your files">
  ${busy ? `<p>${esc(busy)}</p>` : ''}${n && !busy ? `<p class="ok">${n} of your movements ${n > 1 ? 'are' : 'is'} in. Everything else is new and made in the same style.</p>` : ''}${notes.map(t => `<p class="bad">${esc(t)}</p>`).join('')}${lost.map((l, i) => `<div class="row"><label>${esc(l.name)} is for <select data-lost="${i}"><option value="">nothing</option>${SLOTS.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select></label></div>`).join('')}
  <h2>2. Your character</h2>${sk ? `<div class="row"><label><input type="checkbox" id="wear" ${wear ? 'checked' : ''}> Play as ${esc(sk.name || 'the character from the files')}</label>${source ? `<label><input type="color" data-dye="top" value="${dye.top || '#5d7391'}"> Top</label><label><input type="color" data-dye="legs" value="${dye.legs || '#7a705d'}"> Pants</label>` : ''}</div>${set.odd ? `<p>The files have the real pictures of ${set.real ? 'the head and the hair' : 'some parts'}, but not the colour picture of the body: only shadows and folds of it. The colours are put in here. If you have the picture (its name usually ends with _D), drop it here as well and it is used.</p>` : ''}` : '<p>If one of the files has a character in it, you can play as it.</p>'}
  <h2>3. All movements</h2><p>Click one to see it. The floor runs as fast as in the game.</p><div class="moves">${SLOTS.map(s => { const o = set.names[s.id] ? 'y' : C['t:' + s.id]?.own === 'half' ? 'h' : ''; return `<button data-slot="${s.id}" class="${o}" aria-pressed="${line === s.id && !go.old}">${s.name}<i>${o === 'y' ? 'yours' : o === 'h' ? 'from yours' : 'new'}</i></button>`; }).join('')}</div>
  <h2>4. Play</h2><p>Only on this computer, and only in the test version. The normal game and everybody else see nothing of it. In the match, press <b>O</b> to switch between old and new movements.</p><div class="row"><a class="b y" href="./?test" ${busy ? 'aria-disabled="true"' : ''}>Play the test version</a>${n || sk ? '<button class="b" data-x="save">Save as one small file</button><button class="b q" data-x="clear">Remove my files</button>' : ''}</div>`;
}
const say = t => { busy = t; tell(); draw(); };
async function remember() { try { await keepSet({ ...set, skin: wear ? set.skin : null }); } catch (e) { console.warn(e); notes.push('This browser does not keep files (private window, or no room left). The test version then plays with the new movements only'); } }
function place(id, name, C) { for (const s of ['m', 'f']) set.files[s][id] = settle(id, C[s], s); set.names[id] = name; }
const move = async (buf, name, id) => { const S = SLOTS.find(s => s.id === id); place(id, name, retarget(await readFile(buf, name), { move: S.air ? 'air' : 'ground' })); };
/** the character inside a file */
async function character() {
  say('Fitting the character'); await wait(); const suit = await readSkinFile(await source.file.arrayBuffer(), source.name, { whole: true, dye, paint: paint ? Object.fromEntries(source.parts.map(p => [p, paint])) : undefined }), i = suit.info; source.parts = i.odd; sex = suit.sex; set.odd = i.odd.length; set.real = i.parts > i.odd.length; const name = source.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' '); set.skin = { sex: suit.sex, name: 'Test character', bytes: await packSkin(suit, name) }; dropSkin(suit); await wearable(set.skin);
}
async function take(list) {
  if (busy) return; const L = [...list]; notes = []; lost = []; let base = null; const pic = L.find(f => /\.(png|jpe?g|webp)$/i.test(f.name)); if (pic) { paint = pic; if (!source) notes.push(`${pic.name}: first pick the file with the character`); }
  try {
    for (const [i, f] of L.filter(f => f !== pic).entries()) {
      say(`Reading ${f.name} (${i + 1} of ${L.length})`); await wait(); const buf = await f.arrayBuffer(); try {
        if (isSet(buf)) { const S = readSet(buf); set = { files: S.files, names: S.names, skin: S.skin }; source = null; if (S.skin) { sex = S.skin.sex; await wearable(S.skin); } continue; } const id = slotOf(f.name); if (id) await move(buf, f.name, id); else lost.push({ name: f.name, buf }); if (/\.(glb|fbx|vrm)$/i.test(f.name) && (!base || id === 'stand')) base = f;
      } catch (e) { notes.push(`${f.name} cannot be used: ${e.message}`); if (/bones|move|animation/i.test(e.message) && !base) base = f; }
    }
    if (base) { const was = source; source = { file: base, name: base.name, parts: was?.parts || [] }; try { await character(); } catch (e) { source = was; if (!/no (skin|character|body)|nothing/i.test(e.message)) console.warn('no character:', e.message); } } else if (pic && source) await character();
  } finally { say('Building the movements'); await wait(); install(set.files); await remember(); busy = ''; const first = Object.keys(set.names)[0]; act(set.names.jog_n ? 'jog_n' : first || 'stand'); }
}
function save() { const b = new Blob([packSet({ ...set, skin: wear ? set.skin : null })], { type: 'application/octet-stream' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'my-movements.dfmoves'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('#say').innerHTML = `Saved<small>${mega(b.size)}</small>`; }
async function changed(e) {
  const t = e.target; if (t.id === 'pick') { await take(t.files); return; } if (t.id === 'wear') { wear = t.checked; show(); await remember(); return; }
  if (t.dataset.dye) { dye = { ...dye, [t.dataset.dye]: t.value }; if (busy) return; try { await character(); } catch (x) { notes = [x.message]; } busy = ''; show(); await remember(); tell(); draw(); return; }
  if (t.dataset.lost && t.value) { const l = lost[+t.dataset.lost]; say(`Reading ${l.name}`); await wait(); try { await move(l.buf, l.name, t.value); lost = lost.filter(x => x !== l); install(set.files); await remember(); } catch (x) { notes = [`${l.name} cannot be used: ${x.message}`]; } busy = ''; act(t.value); }
}
async function click(e) {
  const b = e.target.closest('button,a'); if (!b || !ready) return; if (b.classList.contains('y') && b.tagName === 'A') { if (busy) e.preventDefault(); return; } const D = b.dataset;
  if (D.slot) act(D.slot); else if (D.dir) { go.dir = D.dir; go.slot = ''; if (!/^(walk|jog|crouchwalk)$/.test(go.kind)) { go.kind = 'jog'; air = null; show(); } } else if (D.do) { go.slot = ''; air = null; go.kind = D.do; if (D.do === 'chop') go.gun = 'pick'; if (!/walk|jog/.test(D.do)) go.dir = 'n'; if (D.do === 'jump') { hop(); go.wait = 0; } show(); if (D.do === 'jump') hop(); } else if (D.gun) { go.gun = D.gun; if (go.kind === 'chop' && D.gun !== 'pick') go.kind = 'stand'; man.equip(GUNS[D.gun][1]); }
  else if (D.x === 'aim') { go.aim = !go.aim; if (go.aim && (go.gun === 'none' || go.gun === 'pick')) { go.gun = 'ar'; man.equip(GUNS.ar[1]); } } else if (D.x === 'body') { sex = sex === 'm' ? 'f' : 'm'; show(); } else if (D.x === 'old') { go.old = !go.old; STYLE.fresh = !go.old; if (air) air = null; }
  else if (D.x === 'save') { save(); return; } else if (D.x === 'clear') { set = { files: { m: {}, f: {} }, names: {}, skin: null }; source = null; paint = null; notes = []; lost = []; try { await dropSet(); } catch { /* nothing was kept */ } install(); act('jog_n'); return; } else return;
  buttons(); tell(); if (D.x !== 'aim' && D.gun === undefined) draw();
}
$('#form').addEventListener('change', e => { changed(e).catch(fail); }); document.addEventListener('click', e => { click(e).catch(fail); });
for (const k of ['dragover', 'drop']) document.addEventListener(k, e => { if (!e.dataTransfer?.types.includes('Files') || e.target.type === 'file') return; e.preventDefault(); if (k === 'drop' && ready) take(e.dataTransfer.files).catch(fail); });
const fail = e => { console.error(e); busy = ''; $('#say').textContent = `Something went wrong: ${e.message}`; };
(async () => { setUp(); await loadAssets(); const was = await keptSet(); if (was) { set = was; if (set.skin) try { await wearable(set.skin); sex = set.skin.sex; } catch (e) { set.skin = null; notes.push(e.message); } } install(set.files); ready = true; act('jog_n'); })().catch(fail);
