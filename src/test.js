// test.html: somebody's own movement files and their character, tried out in the browser and then in the game. The files never leave the computer.
import * as THREE from '../vendor/three/three.module.js';
import { anims, loadAssets } from './assets.js';
import { PICKAXES } from './config.js';
import { Character, STYLE } from './animation.js';
import { ANGLE, SLOTS, install, pick, settle, slotOf } from './moves.js';
import { readFile, retarget } from './retarget.js';
import { dropSkin, packSkin, readSkinFile } from './skinfile.js';
import { MOST, SKIN, chosen, dropSet, isSet, keepSet, keptSet, packSet, readSet, wearable } from './testset.js';

const $ = q => document.querySelector(q), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), mega = n => n > 1e6 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB', wait = () => new Promise(r => setTimeout(r));
const empty = () => ({ files: { m: {}, f: {} }, names: {}, skins: [], at: -1, dash: true });
let set = empty(), sex = 'm', lost = [], notes = [], busy = '', ready = false;
/** what the character on the left is doing */
const go = { kind: 'stand', dir: 'n', gun: 'none', aim: false, old: false, slot: 'stand' };

// ---------------------------------------------------------------- the picture on the left
const canvas = $('#show canvas'), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 60), GUNS = { none: ['Empty hands', null], pick: ['Pickaxe', { type: 'pickaxe', id: Object.keys(PICKAXES)[0] }], ar: ['Rifle', { type: 'weapon', id: 'ar', rarity: 2 }], pump: ['Shotgun', { type: 'weapon', id: 'pump', rarity: 3 }], pistol: ['Pistol', { type: 'weapon', id: 'pistol', rarity: 1 }], plan: ['Blueprint', { type: 'build', id: '' }] }, SPEED = { stand: 0, walk: 2.1, jog: 5.7, sprint: 8.1, crouchwalk: 2.7, slide: 8, crawl: .6 };
let R, floor, man = null, spin = .5, turn = .5, held = null, air = null, line = null;
function setUp() {
  R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.05; R.shadowMap.enabled = true; scene.add(new THREE.HemisphereLight('#ffffff', '#8c9ad6', 2.1)); const k = new THREE.DirectionalLight('#fff4dc', 2.8), r = new THREE.DirectionalLight('#9fd0ff', 1.6); k.position.set(3, 6, 4); r.position.set(-4, 3, -4); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left: -3, right: 3, top: 4, bottom: -2.5, near: 1, far: 16 }); k.shadow.normalBias = .03;
  // a floor that runs past below, so that everybody can see whether the feet slide
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#5b86ec'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#6c97f7'; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 7); t.anisotropy = 4; floor = new THREE.Mesh(new THREE.CircleGeometry(7, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: .9 })); floor.receiveShadow = true; scene.add(k, r, floor);
  canvas.addEventListener('pointerdown', e => { held = e.clientX; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', e => { if (held === null) return; turn += (e.clientX - held) * .011; held = e.clientX; }); canvas.addEventListener('pointerup', () => { held = null; }); canvas.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') turn -= .3; if (e.key === 'ArrowRight') turn += .3; });
  let last = performance.now(); const frame = t => { requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000); last = t; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return; const p = Math.min(2, devicePixelRatio || 1); if (canvas.width !== Math.round(w * p) || canvas.height !== Math.round(h * p)) { R.setPixelRatio(p); R.setSize(w, h, false); cam.aspect = w / h; } const d = Math.max(6.2, 3.1 / Math.tan(cam.fov * Math.PI / 360) / Math.max(.8, cam.aspect) * .8); spin += (turn - spin) * Math.min(1, dt * 10); cam.position.set(-Math.sin(spin) * d, 1.7, Math.cos(spin) * d); cam.lookAt(0, .95, 0); cam.updateProjectionMatrix(); if (man) step(dt); R.render(scene, cam); };
  requestAnimationFrame(frame);
}
const IDLE = new Set(['none', 'pick', 'plan']);
/** what building looks like, again and again. seconds until it starts over */
const PLANS = { plan_equip: [1.7, () => { man.equip(null); man.update(.001); man.equip(GUNS.plan[1]); }], plan_place: [1.1, () => man.play('build', { half: 'up', speed: 2.1, fade: .04 })], plan_edit: [1e9, () => man.play('trace', { half: 'up', loop: true, fade: .12 })], plan_confirm: [1.9, () => { man.play('trace', { half: 'up', loop: true, fade: .12 }); go.tick = .9; }] };
function step(dt) {
  const L = PLANS[go.slot]; if (L && go.gun === 'plan') { go.next = (go.next ?? 0) - dt; if (go.next <= 0) { go.next = L[0]; L[1](); } if (go.tick > 0 && (go.tick -= dt) <= 0) { man.stop('up'); man.play('build', { half: 'up', speed: 2.4, fade: .04 }); } }
  STYLE.dash = set.dash && !(go.slot === 'jog_n');
  const s = man.s, k = go.kind, a = ANGLE[go.dir], v = air ? go.run || 0 : SPEED[k] || 0; s.speed = v / .9; s.dir = k === 'slide' ? 0 : a; s.sprint = k === 'sprint'; s.crouch = k === 'crouch' || k === 'crouchwalk' || k === 'slide'; s.slide = k === 'slide'; s.skydive = k === 'dive' || k === 'dive_down'; s.glide = k === 'glide'; s.down = k === 'downed' || k === 'crawl'; s.vy = k === 'dive_down' ? -56 : -34; s.aim = go.aim && !IDLE.has(go.gun); s.ads = false; let y = s.skydive ? .55 : s.glide ? .5 : 0;
  if (air) { air.t += dt; const g = 7.1 * air.t - 9.5 * air.t * air.t; if (k === 'fall') y = 1.1; else { y = Math.max(0, g); if (g <= 0 && air.t > .3) { air = null; s.grounded = true; if (k !== 'fall') man.play('land', { half: 'lo', speed: 1.7, fade: .06, to: .7 }); } } } if (k === 'jump' && !air) { go.wait = (go.wait || 0) + dt; if (go.wait > .8) { go.wait = 0; hop(); } }
  s.grounded = !air && !s.skydive && !s.glide || !!air && air.t < .09 && k !== 'fall'; if (k === 'chop' && !man.busy('up')) man.play('chop', { half: 'up', speed: man.meta('chop').dur / .54, fade: .07 }); if (k === 'step') { go.spin = ((go.spin || 0) + dt) % 2.4; s.stepping = go.spin > 1.2; } else s.stepping = false; man.group.position.y = y; const u = floor.material.map.offset, A = k === 'slide' ? 0 : a; u.x = (u.x + Math.sin(A) * v * dt / 2) % 1; u.y = (u.y - Math.cos(A) * v * dt / 2) % 1; man.update(dt);
}
const hop = () => { air = { t: 0 }; man.play('jump', { half: 'lo', speed: 1.6, fade: .07, to: .8 }); };
/** a new character on the floor, in the same middle of what it did */
function show() {
  const own = chosen(set)?.sex === sex, phase = man?.phase; man?.dispose(); man = new Character({ outfit: own ? SKIN : sex === 'm' ? 'ranger' : 'nova', back: 'none' }); if (phase) man.phase = phase; man.s.ground = () => 0; scene.add(man.group); man.group.traverse(o => { o.frustumCulled = false; }); man.equip(GUNS[go.gun][1]); if (go.kind === 'glide') man.setGlider('canopy'); STYLE.fresh = !go.old; go.next = go.tick = 0;
}
/** what has to happen so that a move can be seen */
function act(slot) {
  const [k, d] = slot.split('_'), S = SLOTS.find(s => s.id === slot); go.slot = slot; air = null; go.old = false; const dir = d in ANGLE ? d : null; if (dir) go.dir = dir; else if (!['chop'].includes(slot)) go.dir = 'n'; go.run = 0; go.kind = k === 'crouch' && dir ? 'crouchwalk' : k === 'jump' || k === 'land' ? 'jump' : k === 'sprint' ? 'sprint' : S ? slot : k; if (slot === 'walk' || slot === 'jog' || slot === 'crouchwalk') go.kind = slot;
  const g = { sprint_ar: 'ar', sprint_shotgun: 'pump', sprint_pistol: 'pistol', chop: 'pick', sprint: 'none' }[slot] || (k === 'plan' ? 'plan' : null); if (k === 'plan') go.kind = 'stand'; else if (go.gun === 'plan') go.gun = 'none'; if (g) go.gun = g; else if (/^jog_|^crouch_/.test(slot) && go.gun === 'none' && slot in set.names) go.gun = 'ar'; if (/^(dive|glide|downed|crawl)/.test(slot)) go.gun = 'none'; show(); if (go.kind === 'jump') hop(); if (go.kind === 'fall') air = { t: 1.6 }; buttons(); tell(); draw();
}
const PAD = ['nw', 'n', 'ne', 'w', '', 'e', 'sw', 's', 'se'], ARROW = { n: '↑', ne: '↗', e: '→', se: '↘', s: '↓', sw: '↙', w: '←', nw: '↖' }, DO = [['stand', 'Stand'], ['walk', 'Walk'], ['jog', 'Run'], ['sprint', 'Sprint'], ['crouchwalk', 'Crouch'], ['jump', 'Jump'], ['slide', 'Slide'], ['chop', 'Swing']];
function buttons() {
  const on = v => `aria-pressed="${!!v}"`; $('.pad').innerHTML = PAD.map(d => d ? `<button data-dir="${d}" ${on(go.dir === d && /walk|jog/.test(go.kind))} aria-label="${d.toUpperCase()}">${ARROW[d]}</button>` : `<button data-do="stand" ${on(go.kind === 'stand')} aria-label="Stand">•</button>`).join('');
  $('.act').innerHTML = DO.map(([k, n]) => `<button data-do="${k}" ${on(go.kind === k)}>${n}</button>`).join('') + '<span style="flex-basis:100%"></span>' + Object.entries(GUNS).map(([k, [n]]) => `<button data-gun="${k}" ${on(go.gun === k)}>${n}</button>`).join('') + `<button data-x="aim" ${on(go.aim)}>Aim</button><button data-x="body">Other body</button><button data-x="old" ${on(go.old)}>Old movements</button>`;
}
/** which clip is playing right now, and whose it is */
function tell() {
  const k = go.kind, ahead = k === 'sprint' || k === 'jog' && go.dir === 'n' && set.dash && !(go.aim && !IDLE.has(go.gun)), slot = SLOTS.some(s => s.id === go.slot) ? go.slot : go.gun === 'plan' && k === 'stand' ? 'plan' : ahead ? { ar: 'sprint_ar', pump: 'sprint_shotgun', pistol: 'sprint_pistol' }[go.gun] || 'sprint' : k === 'jog' ? 'jog_' + go.dir : k === 'walk' ? 'walk_' + go.dir : k === 'crouchwalk' ? 'crouch_' + go.dir : k, S = SLOTS.find(s => s.id === slot), c = anims[sex].clips['t:' + slot]; line = slot; $('#say').innerHTML = busy ? esc(busy) : go.old ? 'Old movements<small>What the game has now</small>' : `${esc(S?.name || '')}<small>${whose(slot, c)}</small>`;
}
const whose = (slot, c) => set.names[slot] ? `Your file: ${esc(set.names[slot])}` : c?.own === 'half' ? 'Made out of your files' : 'New, in the same style';

// ---------------------------------------------------------------- the right side
function draw() {
  const n = Object.keys(set.files.m).length, C = anims[sex]?.clips || {}, sk = chosen(set), source = sk?.src, dye = source?.dye || {}; $('#form').innerHTML = `<h2>1. Your files</h2><p>Movements as .glb or .fbx, all at once. The game finds out from the file name which one is for what: jog_n is running ahead, sprinting_ar is sprinting with a rifle, blueprint_place is placing a piece. A saved test file (.dfmoves) works too.</p><input type="file" id="pick" multiple accept=".glb,.gltf,.fbx,.bvh,.dfmoves,.png,.jpg,.jpeg,.webp" aria-label="Pick your files">
  ${busy ? `<p>${esc(busy)}</p>` : ''}${n && !busy ? `<p class="ok">${n} of your movements ${n > 1 ? 'are' : 'is'} in. Everything else is new and made in the same style.</p>` : ''}${notes.map(t => `<p class="bad">${esc(t)}</p>`).join('')}${lost.map((l, i) => `<div class="row"><label>${esc(l.name)} is for <select data-lost="${i}"><option value="">nothing</option>${SLOTS.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select></label></div>`).join('')}
  <h2>2. Your characters</h2>${set.skins.length ? `<div class="row">${[...set.skins.map((k, i) => [i, k.name]), [-1, 'Normal character']].map(([i, t]) => `<button class="b q" data-who="${i}" aria-pressed="${set.at === i}">${esc(t)}</button>`).join('')}</div>` : ''}${sk ? `<div class="row"><label>Name <input type="text" id="called" maxlength="24" value="${esc(sk.name)}"></label><button class="b q" data-x="drop">Remove this one</button></div>${source?.dyes?.length ? `<div class="row">${Object.keys(DYES).filter(k => source.dyes.includes(k)).map(k => `<label><input type="color" data-dye="${k}" value="${dye[k] || k === 'sleeves' && dye.top || DYES[k][1]}"> ${DYES[k][0]}</label>`).join('')}</div>` : ''}${source?.odd?.length ? `<p>The colour picture is missing in the file for ${source.odd.length} of ${source.parts} parts, there are only shadows and folds of them. So the colours are put in here, and you can change them above. If you have the real pictures, drop them here too: ${source.odd.map(m => `<b>${esc(wanted(source.maps[m]))}</b>`).join(', ')}.</p>` : ''}` : set.skins.length ? '' : '<p>If one of the files has a character in it, you can play as it. You can put in several and choose.</p>'}
  <h2>3. All movements</h2><p>Click one to see it. The floor runs as fast as in the game.</p><div class="row"><label><input type="checkbox" id="dash" ${set.dash ? 'checked' : ''}> Running ahead uses the sprint movement</label></div><div class="moves">${SLOTS.map(s => { const o = set.names[s.id] ? 'y' : C['t:' + s.id]?.own === 'half' ? 'h' : ''; return `<button data-slot="${s.id}" class="${o}" aria-pressed="${line === s.id && !go.old}">${s.name}<i>${o === 'y' ? 'yours' : o === 'h' ? 'from yours' : 'new'}</i></button>`; }).join('')}</div>
  <h2>4. Play</h2><p>Only on this computer, and only in the test version. The normal game and everybody else see nothing of it. In the match, press <b>O</b> to switch between old and new movements.</p><div class="row"><a class="b y" href="./?test" ${busy ? 'aria-disabled="true"' : ''}>Play the test version</a>${n || set.skins.length ? '<button class="b" data-x="save">Save as one small file</button><button class="b q" data-x="clear">Remove my files</button>' : ''}</div>`;
}
const DYES = { top: ['Top', '#5d7391'], sleeves: ['Sleeves and collar', '#5d7391'], legs: ['Pants', '#7a705d'], leather: ['Leather', '#4b3626'], skin: ['Skin', '#c49276'], hair: ['Hair', '#4a3426'], metal: ['Shiny parts', '#9aa0a8'] }, bare = n => String(n || '').replace(/\.\w+$/, '').replace(/[_. -]\w{1,4}$/, '').toLowerCase(), wanted = n => String(n || '').replace(/\.\w+$/, '').replace(/([_. -])\w{1,4}$/, '$1D');
/** pictures that hold no colours: masks, bumps, shine */
const DATA = /[_. -](m|n|s|e|fx|flow\w*|normal|masks?|specular\w*)\.\w+$/i;
/** which picture belongs to which part of the character: by its name, or the only one that is missing */
const paints = source => { const P = {}; for (const f of source.pics || []) { if (DATA.test(f.name)) continue; const hit = source.odd.filter(m => bare(source.maps[m]) === bare(f.name) || m.toLowerCase() === bare(f.name)); for (const m of hit.length ? hit : source.odd.length === 1 ? source.odd : []) P[m] = f; } return P; };
const say = t => { busy = t; tell(); draw(); };
async function remember() { try { await keepSet(set); } catch (e) { console.warn(e); notes.push('This browser does not keep files (private window, or no room left). The test version then plays with the new movements only'); } }
function place(id, name, C) { for (const s of ['m', 'f']) set.files[s][id] = settle(id, C[s], s); set.names[id] = name; }
/** one file into the movement it is for. id: somebody has chosen that. @returns what to tell about it */
async function move(buf, name, id) {
  const d = await readFile(buf, name), inside = d.clips.map(c => c.name), [at, to] = id ? [-1, id] : pick(name, inside), S = SLOTS.find(s => s.id === to), said = slotOf(name), other = !id && to !== said, had = other && to in set.names; if (at >= 0) d.clip = d.clips[at]; if (!had) place(to, name, retarget(d, { move: S.air ? 'air' : 'ground' }));
  return other ? `${name} does not have the movement for "${SLOTS.find(s => s.id === said).name}" in it, only "${inside[at]}". ${had ? 'That one is here already' : `It is used for "${S.name}"`}, and "${SLOTS.find(s => s.id === said).name}" gets one made in the same style` : '';
}
/** the character inside a file. S: { file, name, own, pics, dye }, k: the one it replaces */
async function character(S, k = null) {
  say('Fitting the character'); await wait(); const read = async () => readSkinFile(await S.file.arrayBuffer(), S.name, { whole: true, dye: S.dye, paint: S.maps ? paints(S) : undefined }), learn = ({ info: i }) => { S.odd = S.odd || i.odd; S.maps = S.maps || i.maps; S.parts = i.parts; S.dyes = i.dyes; }; let suit = await read(); const first = !S.maps; learn(suit); if (first && Object.keys(paints(S)).length) { dropSkin(suit); suit = await read(); learn(suit); }
  const from = `${S.name} ${S.file.size}`, title = S.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 24); k = k || set.skins.find(x => x.from === from); if (!k) { if (set.skins.length >= MOST) throw new Error(`there is only room for ${MOST} characters`); set.skins.push(k = { name: S.own && !/^(untitled|model|scene|mesh|skin)?\W*\d*$/i.test(title) ? title : `Character ${set.skins.length + 1}` }); } Object.assign(k, { sex: suit.sex, bytes: await packSkin(suit, title || 'Character'), own: !!S.own, from, src: S }); dropSkin(suit); return k;
}
/** puts one of the characters on. -1: the normal one */
async function choose(i) { set.at = i; const k = chosen(set); if (k) { sex = k.sex; await wearable(k); } }
async function take(list) {
  if (busy) return; const L = [...list], picture = f => /\.(png|jpe?g|webp)$/i.test(f.name), pics = L.filter(picture), files = L.filter(f => !picture(f)), named = files.some(f => slotOf(f.name)), own = []; notes = []; lost = []; let base = null;
  try {
    for (const [i, f] of files.entries()) {
      say(`Reading ${f.name} (${i + 1} of ${files.length})`); await wait(); const buf = await f.arrayBuffer(), id = slotOf(f.name), model = /\.(glb|fbx|vrm)$/i.test(f.name); try {
        if (isSet(buf)) { set = readSet(buf); await choose(set.at); continue; }
        if (id) { const t = await move(buf, f.name); if (t) notes.push(t); if (model && (!base || id === 'stand')) base = f; continue; }
        // no name that says something: only a character, or a movement somebody has to sort in
        let moves = true; try { await readFile(buf.slice(0), f.name); } catch (e) { if (!/no animation/i.test(e.message)) throw e; moves = false; } if (moves) lost.push({ name: f.name, buf }); if (!model) { if (!moves) throw new Error('there is no animation in it'); } else if (!moves || !named) own.push(f); else base = base || f;
      } catch (e) { notes.push(`${f.name} cannot be used: ${e.message}`); if (/bones|move|animation/i.test(e.message) && model && !base) base = f; }
    }
    // files that are only a character first. the one inside the movements is there as well, but does not take their place
    const now = chosen(set); for (const f of own) try { await choose(set.skins.indexOf(await character({ file: f, name: f.name, own: true, pics, dye: {} }))); } catch (e) { notes.push(`${f.name}: no character to wear in it (${e.message})`); }
    if (base && !set.skins.some(k => !k.own && !k.src)) try { const old = set.skins.find(k => !k.own), k = await character({ file: base, name: base.name, own: false, pics: [], dye: old?.src?.dye || {} }, old); if (!own.length && (!now || now === k)) await choose(set.skins.indexOf(k)); } catch (e) { console.warn('no character:', e.message); }
    const k = chosen(set); if (pics.length && !own.length && k?.src) { k.src.pics = [...(k.src.pics || []).filter(p => !pics.some(q => q.name === p.name)), ...pics]; await choose(set.skins.indexOf(await character(k.src, k))); }
    if (pics.length) { const used = new Set(set.skins.flatMap(k => k.src ? Object.values(paints(k.src)) : [])); for (const p of pics) if (!used.has(p) && !DATA.test(p.name) && !set.skins.some(k => k.src && Object.values(k.src.maps).some(n => bare(n) === bare(p.name)))) notes.push(k?.src ? `${p.name}: no part of the character asks for a picture with this name` : `${p.name}: first pick the file with the character, or both together`); }
  } finally { say('Building the movements'); await wait(); install(set.files); await remember(); busy = ''; const first = Object.keys(set.names)[0]; act(own.length && !named ? 'stand' : set.names.jog_n ? 'jog_n' : first || 'stand'); }
}
function save() { const b = new Blob([packSet(set)], { type: 'application/octet-stream' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'my-movements.dfmoves'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('#say').innerHTML = `Saved<small>${mega(b.size)}</small>`; }
async function changed(e) {
  const t = e.target; if (t.id === 'pick') { await take(t.files); return; } if (t.id === 'called') { const k = chosen(set); if (k) k.name = t.value.trim() || k.name; await remember(); draw(); return; } if (t.id === 'dash') { set.dash = t.checked; go.slot = ''; go.kind = 'jog'; go.dir = 'n'; air = null; if (go.gun === 'plan') go.gun = 'none'; go.aim = false; show(); await remember(); buttons(); tell(); draw(); return; }
  if (t.dataset.dye) { const k = chosen(set); if (busy || !k?.src) return; k.src.dye = { ...k.src.dye, [t.dataset.dye]: t.value }; try { await character(k.src, k); await choose(set.at); } catch (x) { notes = [x.message]; } busy = ''; show(); await remember(); tell(); draw(); return; }
  if (t.dataset.lost && t.value) { const l = lost[+t.dataset.lost]; say(`Reading ${l.name}`); await wait(); try { await move(l.buf.slice(0), l.name, t.value); lost = lost.filter(x => x !== l); install(set.files); await remember(); } catch (x) { notes = [`${l.name} cannot be used: ${x.message}`]; } busy = ''; act(t.value); }
}
async function click(e) {
  const b = e.target.closest('button,a'); if (!b || !ready) return; if (b.classList.contains('y') && b.tagName === 'A') { if (busy) e.preventDefault(); return; } const D = b.dataset;
  if (D.slot) act(D.slot); else if (D.dir) { go.dir = D.dir; go.slot = ''; man.stop('up'); if (!/^(walk|jog|crouchwalk)$/.test(go.kind)) { go.kind = 'jog'; air = null; show(); } } else if (D.do) { go.slot = ''; air = null; go.kind = D.do; if (D.do === 'chop') go.gun = 'pick'; if (!/walk|jog/.test(D.do)) go.dir = 'n'; if (D.do === 'jump') { hop(); go.wait = 0; } show(); if (D.do === 'jump') hop(); } else if (D.gun) { go.gun = D.gun; if (PLANS[go.slot]) { go.slot = ''; man.stop('up'); } if (go.kind === 'chop' && D.gun !== 'pick') go.kind = 'stand'; man.equip(GUNS[D.gun][1]); }
  else if (D.x === 'aim') { go.aim = !go.aim; if (go.aim && IDLE.has(go.gun)) { if (PLANS[go.slot] || go.slot === 'plan') go.slot = ''; go.gun = 'ar'; man.equip(GUNS.ar[1]); } } else if (D.x === 'body') { sex = sex === 'm' ? 'f' : 'm'; show(); } else if (D.x === 'old') { go.old = !go.old; STYLE.fresh = !go.old; if (air) air = null; }
  else if (D.who || D.x === 'drop') { if (busy) return; if (D.x === 'drop') { set.skins.splice(set.at, 1); set.at = Math.min(set.at, set.skins.length - 1); } await choose(D.who ? +D.who : set.at); show(); await remember(); }
  else if (D.x === 'save') { save(); return; } else if (D.x === 'clear') { set = empty(); notes = []; lost = []; try { await dropSet(); } catch { /* nothing was kept */ } install(); act('jog_n'); return; } else return;
  buttons(); tell(); if (D.x !== 'aim' && D.gun === undefined) draw();
}
$('#form').addEventListener('change', e => { changed(e).catch(fail); }); document.addEventListener('click', e => { click(e).catch(fail); });
for (const k of ['dragover', 'drop']) document.addEventListener(k, e => { if (!e.dataTransfer?.types.includes('Files') || e.target.type === 'file') return; e.preventDefault(); if (k === 'drop' && ready) take(e.dataTransfer.files).catch(fail); });
const fail = e => { console.error(e); busy = ''; $('#say').textContent = `Something went wrong: ${e.message}`; };
(async () => { setUp(); await loadAssets(); const was = await keptSet(); if (was) { set = was; try { await choose(set.at); } catch (e) { set.at = -1; notes.push(e.message); } } install(set.files); ready = true; act('jog_n'); })().catch(fail);
