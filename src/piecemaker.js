// The tab "Custom building" of the Maker: which object of a 3D file is which piece, how it sits on the building grid, and what it looks like next to what is really solid.
// Everything here is a draft until "Use in my game" keeps it in this browser. For everybody, the file and pieces.json go to the folder "custom" on GitHub.
import * as THREE from '../vendor/three/three.module.js';
import { geo } from './assets.js';
import { Batch } from './batch.js';
import { Structures } from './building.js';
import { MATS, cleanSet, keepSet, loadPieces, localSet, markShared, newerShared, ofMaterial, ownModel, readPack, remake, sharedSet } from './custompieces.js';
import { detailMaterial } from './materials.js';
import { packPieces } from './piecepack.js';
import { SHAPES, cleanTweak, matIn, matsOf, pieceName, readName } from './piecefit.js';
import { Physics } from './physics.js';
import { FULL, masksOf, shapeOf } from './shapes.js';

const KINDS = { wall: 'Walls', floor: 'Floors', ramp: 'Ramps', roof: 'Cones' }, WORD = { wood: 'Wood', stone: 'Brick', metal: 'Metal' }, SMALL = [['ed_gate_tall_', 'Door', 'door'], ['ed_gate_low_', 'Small door', 'halfdoor'], ['skirt_', 'Boards down to the ground', 'full'], ['leg_', 'Four posts', 'full'], ['post_', 'One post', 'floorhalf']];
const PLAIN = () => ({ move: [0, 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], mirror: false }), LIMIT = 60 * 1048576, mega = n => `${(n / 1048576).toFixed(1)} MB`, wait = ms => new Promise(r => setTimeout(r, ms));
/** the mask of a shape in the direction the models are made in */
const maskOf = (kind, id) => id === 'full' ? FULL[kind] : masksOf(kind).filter(m => shapeOf(kind, m).id === id).sort((a, b) => Math.abs(shapeOf(kind, a).yaw) - Math.abs(shapeOf(kind, b).yaw))[0];
const titleOf = (kind, id) => shapeOf(kind, maskOf(kind, id)).name + (/2$/.test(id) ? ', other side' : /side$/.test(id) ? ' at the side' : '');

/** what the page gives: { canvas, renderer, say, redraw, esc, F, up, HUB } */
export function pieceTab(P) {
  const { say, esc, F } = P; let on = false, stock = null, set = cleanSet({}), have = new Map(), sources = [], done = new Set(), mat = 'metal', name = 'full_metal_wall', notes = [], begun = false, busy = '', dirty = false, mine = false, older = false, wires = true, plainToo = false, door = false, all = Promise.resolve();
  const files = new Map(), next = f => all = all.then(f, f), $ = q => document.querySelector(q);
  /** every piece of one material: [name, title, kind, id] */
  const list = m => [...SHAPES.map(([k, id]) => [pieceName(k, id, m), titleOf(k, id), k, id]), ...SMALL.map(([a, t, id]) => [a + m, t, 'small', id])];
  /** the file a piece came from and how it was fitted. the last file that has it counts, like in the game */
  const from = n => { for (let i = sources.length - 1; i >= 0; i--) { const s = sources[i]; if (s.names.includes(n)) return { s, f: s.fit.fits[n] }; } return null; };
  const words = o => String(o).replace(/^own:(piece:)?/, '');

  // ---------------------------------------------------------------- reading
  /** all models again: the ones of the game first, then what the files say */
  async function build() {
    for (const n in geo) if (readName(n.replace(/~\d$/, ''))) delete geo[n]; Object.assign(geo, stock); sources = []; notes = [];
    done = new Set(await loadPieces((label, r) => { if (r.error) notes.push({ level: 'bad', text: `${words(label)}: ${r.error}` }); else { sources.push({ label, ...r }); notes.push(...r.fit.notes.filter(n => !n.weak)); } }, { set, own: have, files })); scene1();
  }
  async function begin() {
    begun = true; stock = Object.fromEntries(Object.entries(geo).filter(([n]) => readName(n.replace(/~\d$/, '')))); mine = !!localSet(); set = localSet() || await sharedSet();
    try { for (const k of await ownModel('*')) { const b = await ownModel(k); if (b) { have.set(String(k), b); mine = true; } } } catch (e) { console.warn(e); } older = mine && await newerShared(); await build(); 
  }
  const job = (text, f) => next(async () => { busy = text; if (on) say(text); await wait(20); try { await f(); } catch (e) { console.warn(e); notes.unshift({ level: 'bad', text: e.message }); } busy = ''; if (on) { P.redraw(); told(); } });
  /** what somebody has to look at: mistakes in the files, and pieces that do not look like what is solid there, as they are at this moment */
  const wrong = () => [...notes.filter(n => n.level === 'bad'), ...[...done].filter(n => weak(from(n)?.f)).map(n => ({ piece: n, text: `does not look like its solid shape (${Math.round(from(n).f.match * 100)}% the same). Turn or mirror it, or choose another object` }))];
  const told = () => { const bad = wrong()[0]; say(bad ? (bad.piece ? bad.piece.replace(/_/g, ' ') + ': ' : '') + bad.text : 'Drag to turn. Red lines: what is solid', !!bad); };

  /** files from the button or dropped on the page. key: where they go, a whole pack if nothing else is said */
  const FOR = Object.fromEntries(Object.entries(MATS).map(([k, m]) => [m, k]));
  /** where one of the picked files goes: one piece, one material, or everything in it. an answer that had to be guessed is told */
  async function whereTo(f, buf, key, many) {
    const n = f.name.replace(/\.glb$/i, ''); if (key !== 'piecepack') return key; if (many && readName(n)) return 'piece:' + n; let parts; try { parts = await readPack(buf); } catch { return key; /* the reader says later what is wrong with it */ }
    const said = matsOf(parts), named = matIn(n); if (said.length && (!many || said.length > 1)) return key; if (said.length || named) return FOR[named || said[0]];
    guess = `Nothing in ${f.name} says wood, brick or metal, so it is used for ${WORD[mat].toLowerCase()}. Not right? Change it behind the name of the file.`; return FOR[mat];
  }
  let guess = '';
  /** the older files of the folder that have nothing the new file does not have as well. they would cover it up on the page for everybody */
  const outdated = () => { const P = sources.find(s => s.label === 'piecepack'); return P ? Object.keys(MATS).filter(k => set[k] && !have.has(k) && sources.some(s => s.label === k && s.names.every(n => P.names.includes(n)))) : []; };
  const take = (L, key = 'piecepack') => job('Reading the file', async () => {
    const A = [...L], json = A.find(f => /\.json$/i.test(f.name)), glb = A.filter(f => /\.glb$/i.test(f.name)); if (!json && !glb.length) throw new Error('This has to be a .glb file, or a pieces.json');
    if (json) { let o; try { o = JSON.parse(await json.text()); } catch { throw new Error(`${json.name} has a typing mistake in it`); } set = cleanSet(o); dirty = true; }
    guess = ''; for (const f of glb) { if (f.size > LIMIT) throw new Error(`${f.name} has ${mega(f.size)}, ${mega(LIMIT)} is the most`); const buf = await f.arrayBuffer(), single = await whereTo(f, buf, key, glb.length > 1); have.set(single, buf); files.delete('own:' + single); names.set(single, f.name); dirty = true; }
    await build(); const old = outdated(); if (old.length) { const t = old.map(k => set[k]); for (const k of old) set[k] = ''; await build(); notes.push({ level: 'info', text: `${t.join(' and ')}: not needed any more, the new file has all of its pieces` }); } const s = sources.at(-1), first = s?.names.find(n => n === name) || s?.names[0]; if (glb.length && first) { mat = readName(first).mat; name = key.startsWith('piece:') ? key.slice(6) : pieceName('wall', 'full', mat); if (!done.has(name)) name = first; } scene1();
  }), names = new Map();

  // ---------------------------------------------------------------- the picture
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .1, 200), red = new THREE.LineBasicMaterial({ color: '#ff3158', depthTest: false, transparent: true, opacity: .9 }), blue = new THREE.LineBasicMaterial({ color: '#8fd0ff', transparent: true, opacity: .55 }); let W = null, stage = null, yaw = .45, tip = .32, far = 9.5, held = null;
  const sun = new THREE.DirectionalLight('#fff4dc', 2.6); sun.position.set(4, 9, -7); scene.add(sun, new THREE.HemisphereLight('#dcefff', '#8a92b8', 1.9));
  { const g = []; for (let i = -1; i <= 2; i++) g.push(i * 4 - 2, 0, -6, i * 4 - 2, 0, 6, -6, 0, i * 4 - 2, 6, 0, i * 4 - 2); for (const [x, z] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) g.push(x, 0, z, x, 3.2, z); for (const [a, b, c, d] of [[-2, -2, 2, -2], [2, -2, 2, 2], [2, 2, -2, 2], [-2, 2, -2, -2]]) g.push(a, 3.2, b, c, 3.2, d); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g, 3)); scene.add(new THREE.LineSegments(G, blue)); }
  /** puts the chosen piece on the grid exactly as the game does: same code, same colliders */
  function scene1() {
    if (stage) { scene.remove(stage); stage.traverse(o => { if (o.isLineSegments) o.geometry.dispose(); else if (o.isInstancedMesh) o.dispose?.(); }); stage = null; } W = null; const N = readName(name); if (!stock || !N) return; stage = new THREE.Group(); scene.add(stage);
    const small = SMALL.find(([a]) => name.startsWith(a)), kind = small ? small[2] === 'floorhalf' || small[0] === 'leg_' ? 'floor' : 'wall' : N.kind, id = small ? small[2] : N.id, low = small && !/gate/.test(name), y = low ? 1 : 0, used = [...Object.keys(geo)].filter(n => readName(n) && geo[n]);
    const batch = new Batch(used, 24, detailMaterial(), stage), w = { physics: new Physics(), batch, root: stage, near: () => low ? 3.2 - 1.6 : -50, maxLevel: 9, actors: [] }; w.structures = new Structures(w); const a = w.structures.insert({ kind, i: 0, L: y, j: 0, ax: 0, dir: 0, mat: N.mat, mask: maskOf(kind, id), anchor: true, max: 100, hp: 100 });
    const o = a.o, down = low ? -1.6 : 0; stage.position.set(-o.x, down, -o.z); W = { w, a, o }; if (wires) stage.add(lines(w, a)); if (plainToo && stock[name] && stock[name] !== geo[name]) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(stock[name], 30), new THREE.LineBasicMaterial({ color: '#ffe14d' })); e.position.set(o.x, o.y, o.z); e.rotation.y = a.o.yaw + (a.shape?.yaw || 0); if (!small) stage.add(e); }
  }
  /** the colliders of a piece as lines */
  function lines(w, a) {
    const g = [], add = (p, q) => g.push(...p, ...q), ph = w.physics; for (const c of a.cols) {
      if (c.t === 0) { const at = (x, y, z) => [c.x + x * c.hx * c.c + z * c.hz * c.s, c.w ? y < 0 ? c.w.a + c.w.k * x * c.hx : c.w.b + c.w.q * x * c.hx : c.y + y * c.hy, c.z - x * c.hx * c.s + z * c.hz * c.c], R = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; R.forEach((p, i) => { const q = R[(i + 1) % 4]; for (const y of [-1, 1]) add(at(p[0], y, p[1]), at(q[0], y, q[1])); add(at(p[0], -1, p[1]), at(p[0], 1, p[1])); }); continue; }
      const e = 1e-4, h = (x, z, d) => [x, (ph.surf(c, x, z) ?? c.y) - d, z], R = [[c.x0 + e, c.z0 + e], [c.x1 - e, c.z0 + e], [c.x1 - e, c.z1 - e], [c.x0 + e, c.z1 - e]], run = (p, q, d) => { for (let s = 0; s < 8; s++) { const k = t => h(p[0] + (q[0] - p[0]) * t / 8, p[1] + (q[1] - p[1]) * t / 8, d), A = k(s), B = k(s + 1); if (A[1] === A[1] && B[1] === B[1]) add(A, B); } }; for (const d of [0, c.th]) R.forEach((p, i) => run(p, R[(i + 1) % 4], d)); run(R[0], R[2], 0); run(R[1], R[3], 0);
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g, 3)); const l = new THREE.LineSegments(G, red); l.renderOrder = 5; return l;
  }
  function frame(dt, w, h) {
    const R = P.renderer(); if (W) { const A = W.w.actors; A.length = 0; if (door && W.a.gate) A.push({ alive: true, autoDoor: true, x: W.a.gate.cx + W.a.gate.nx * .6, y: W.o.y, z: W.a.gate.cz + W.a.gate.nz * .6 }); W.w.structures.update(dt); }
    cam.aspect = w / h; const d = far * Math.max(1, .95 / cam.aspect); cam.position.set(Math.sin(yaw) * Math.cos(tip) * d, 1.5 + Math.sin(tip) * d, -Math.cos(yaw) * Math.cos(tip) * d); cam.lookAt(0, 1.5, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (W) { W.w.batch.px = cam.position.x - stage.position.x; W.w.batch.pz = cam.position.z - stage.position.z; } R.setClearColor(0, 0); R.render(scene, cam);
  }
  P.canvas.addEventListener('pointerdown', e => { if (on) held = [e.clientX, e.clientY]; }); P.canvas.addEventListener('pointermove', e => { if (!on || !held) return; yaw += (e.clientX - held[0]) * .009; tip = Math.max(-1.3, Math.min(1.45, tip + (e.clientY - held[1]) * .007)); held = [e.clientX, e.clientY]; }); for (const k of ['pointerup', 'pointercancel']) P.canvas.addEventListener(k, () => { held = null; });
  P.canvas.addEventListener('wheel', e => { if (!on) return; e.preventDefault(); far = Math.max(4, Math.min(22, far * (1 + Math.sign(e.deltaY) * .08))); }, { passive: false }); P.canvas.addEventListener('keydown', e => { if (!on) return; if (e.key === 'ArrowUp') tip = Math.min(1.45, tip + .15); else if (e.key === 'ArrowDown') tip = Math.max(-1.3, tip - .15); else return; e.preventDefault(); });

  // ---------------------------------------------------------------- one piece
  const tweak = n => ({ ...PLAIN(), ...cleanTweak(set.pieces[n]) });
  /** writes down what is different from the automatic fit, and nothing else */
  function write(n, t) { const e = { ...set.pieces[n] }; for (const k of ['move', 'turn', 'scale', 'mirror']) delete e[k]; Object.assign(e, cleanTweak(t)); if (Object.keys(e).length) set.pieces[n] = e; else delete set.pieces[n]; dirty = true; }
  /** the new place of one piece, at once and without reading the file again */
  function again(n) { const q = from(n); if (!q) return; remake(q.f, q.s.parts, set.pieces[n]); scene1(); const s = $('#pcMatch'); if (s) s.innerHTML = match(q.f); const r = document.querySelector(`[data-pc="${n}"] i`); if (r) r.outerHTML = mark(n); const u = $('#pcState'); if (u) { u.textContent = state(); u.className = 'warn'; } const c = $('#pcCheck'); if (c) c.innerHTML = check(true); told(); }
  const pct = f => f?.match === undefined ? '' : ` ${Math.round(f.match * 100)}%`, weak = f => f?.match !== undefined && f.match < .72;
  const mark = n => { const q = from(n), need = !q && sources.some(s => s.names.some(k => readName(k)?.mat === readName(n).mat && !k.startsWith('ed_gate'))); return q ? `<i class="${weak(q.f) ? 'bad' : 'ok'}">${weak(q.f) ? 'check' : 'yours'}${pct(q.f)}</i>` : set.pieces[n]?.off ? '<i>off</i>' : need ? '<i class="warn">missing</i>' : '<i>game</i>'; };
  const match = f => !f ? '' : f.match === undefined ? 'It is fitted to its opening.' : `${weak(f) ? '<span class="bad">' : '<span class="ok">'}${Math.round(f.match * 100)}% the same as the solid shape</span>${f.made ? '. Put together from two smaller ones' : ''}${f.other ? '. Mirrored from the other side' : ''}${f.bare ? '. The file has no low wall at the cut edge, so the one of the game is added' : ''}`;
  const state = () => dirty ? 'Not saved yet.' : older ? 'There are newer pieces on the page than these from your browser, so the game shows the newer ones. "Back to what everybody sees" starts from them here as well. "Use in my game" goes on with yours.' : mine ? 'This browser uses your pieces.' : 'This is what everybody sees.';
  const num = (k, i, v, step, t) => `<label class="ax"><span>${t}</span><input type="number" data-tw="${k}:${i}" step="${step}" value="${+v.toFixed(3)}" aria-label="${{ move: 'Move', turn: 'Turn', scale: 'Size' }[k]} ${t}"></label>`, trio = (k, v, step) => ['X', 'Y', 'Z'].map((t, i) => num(k, i, v[i], step, t)).join('');

  const check = any => { const bad = wrong(); return bad.length ? `<ul class="bad">${bad.map(n => `<li>${n.piece ? `<button class="lk" data-pc="${esc(n.piece)}">${esc(n.piece)}</button> ` : ''}${esc(n.text)}</li>`).join('')}</ul>` : `<p class="ok">${any ? 'Every object sits where it belongs.' : 'Nothing to check yet.'}</p>`; };

  function page() {
    const L = list(mat), t = tweak(name), q = from(name), e = set.pieces[name] || {}, N = readName(name), own = have.has('piece:' + name) || e.file, objects = sources.filter(s => !s.label.includes('_') || s.label === name).flatMap(s => s.parts.map(p => p.key)), gone = L.filter(([n, , k]) => !from(n) && k !== 'small' && !set.pieces[n]?.off), any = L.some(([n]) => from(n)), spare = [...new Set(sources.flatMap(s => s.fit.spare || []))].filter(k => !Object.values(set.pieces).some(p => p.from === k)), info = notes.filter(n => n.level !== 'bad');
    const box = [...have].map(([k, b]) => `<li><b>${esc(names.get(k) || (k === 'piecepack' ? 'Your pack' : words('own:' + k)))}</b> ${k.startsWith('piece:') ? esc(k.slice(6).replace(/_/g, ' ')) : `<select data-pcfor="${k}" aria-label="What this file is used for">${[['piecepack', 'All pieces in it'], ...Object.entries(MATS).map(([q, m]) => [q, `Only for ${WORD[m].toLowerCase()}`])].map(([q, t]) => `<option value="${q}"${q === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`} ${mega(b.byteLength)} <button class="b q" data-drop="${esc(k)}">Remove</button></li>`).join('') + ['file', ...Object.keys(MATS)].filter(k => set[k] && !have.has(k)).map(k => `<li><b>${esc(set[k])}</b> ${k === 'file' ? 'all pieces in it' : WORD[MATS[k]]}, from the folder custom <button class="b q" data-unfile="${k}">Remove</button></li>`).join('');
    return `<h2>1. Your 3D file</h2><p>One <b>.glb</b> with many pieces, or one piece per file. The page looks at every object, finds out which piece it is, and puts it on the grid by itself. You do not have to name anything.</p><p>Wood, brick and metal can all be in the same file. The page tells them apart by the word <b>wood</b>, <b>brick</b> or <b>metal</b> in the name of the object or of its material. No such words in your file? Pick one file per material, then choose behind the name of the file what it is for.</p><div class="row"><label class="b y filer">Pick a file<input type="file" id="pcPack" accept=".glb,.json" multiple></label><button class="b q" id="pcStart">Download the game's own pieces to start from</button></div>${box ? `<ul class="pcfiles">${box}</ul>${guess ? `<p class="warn" id="pcGuess">${esc(guess)}</p>` : ''}` : '<p>No file yet. You see the pieces of the game.</p>'}
<h2>2. Pieces</h2><div class="chips">${Object.entries(WORD).map(([k, w]) => `<label><input type="radio" name="pcmat" data-pcmat="${k}"${mat === k ? ' checked' : ''}>${w}</label>`).join('')}</div>${any && gone.length ? `<p class="warn" id="pcGone">${gone.length} ${gone.length > 1 ? 'pieces are' : 'piece is'} missing in your file, the game's own ${gone.length > 1 ? 'are' : 'is'} used: ${gone.map(([, w]) => esc(w)).join(', ')}.</p>` : ''}<div class="pclist">${Object.entries({ ...KINDS, small: 'Doors and supports' }).map(([k, w]) => `<h3>${w}</h3><div class="pcgroup">${L.filter(r => r[2] === k).map(([n, title]) => `<button data-pc="${n}" aria-pressed="${n === name}"><span>${esc(title)}</span>${mark(n)}</button>`).join('')}</div>`).join('')}</div>
<h2 id="pcOne">3. ${esc(L.find(r => r[0] === name)?.[1] || name)} <small>${esc(name)}</small></h2><p id="pcMatch">${q ? match(q.f) : 'This is the piece of the game.'}</p>
<div class="duo">${F('Object in the file', `<select id="pcFrom"${objects.length ? '' : ' disabled'}><option value="">Automatic${q && !e.from ? `: ${esc(q.f.key)}` : ''}</option>${[...new Set(objects)].map(k => `<option value="${esc(k)}"${e.from === k ? ' selected' : ''}>${esc(k)}</option>`).join('')}<option value="!"${e.off ? ' selected' : ''}>Use the piece of the game</option></select>`)}${F('Own file for only this piece', `<input type="file" id="pcSingle" accept=".glb">`)}</div>${own ? `<div class="row"><button class="b q" id="pcAlone">Remove the file of this piece</button></div>` : ''}
${q ? `<div class="pctools"><div><b>Move <small>metres</small></b>${trio('move', t.move, .05)}</div><div><b>Turn <small>degrees</small></b>${trio('turn', t.turn, 5)}</div><div><b>Size</b>${trio('scale', t.scale, .05)}</div></div><div class="row"><button class="b q" data-quick="left">Turn left 90</button><button class="b q" data-quick="right">Turn right 90</button><button class="b q" data-quick="over">Upside down</button><button class="b q" data-quick="bigger">Bigger</button><button class="b q" data-quick="smaller">Smaller</button><label class="pick"><input type="checkbox" id="pcMirror"${t.mirror ? ' checked' : ''}>Mirror</label></div><div class="row"><button class="b q" id="pcReset">Reset this piece</button>${N.kind !== 'gate' && Object.keys(WORD).some(m => m !== mat && from(name.replace(mat, m))) ? '<button class="b q" id="pcSame">Same change for the other materials</button>' : ''}<button class="b q" id="pcResetAll">Reset all pieces</button></div>` : ''}
<h2>4. Check</h2><div id="pcCheck">${check(any)}</div>${info.length || spare.length ? `<details><summary>What the page did by itself</summary><ul>${info.map(n => `<li>${esc(n.text)}</li>`).join('')}${spare.length ? `<li>Not used: ${spare.map(esc).join(', ')}</li>` : ''}</ul></details>` : ''}
<h2>5. Save</h2><p id="pcState" class="${dirty || older ? 'warn' : 'ok'}">${state()}</p><div class="row"><button class="b y" id="pcUse">Use in my game</button><button class="b q" id="pcDown">Download pieces.json</button><button class="b q" id="pcSmall"${sources.length ? '' : ' disabled'}>Save a smaller model file</button><button class="b q" id="pcBack">Back to what everybody sees</button></div><p>"Use in my game" changes only your browser. Reload the game to see it. What is solid never changes: it is the same for every player.</p>
<details><summary>For everybody</summary><p>A smaller model file loads faster on slow computers. It has the same objects, only without what the game never shows.</p>${P.up('', 'the <b>.glb</b> and the <b>pieces.json</b> of step 5')}<p>In <b>pieces.json</b> the name of the file has to stand behind <b>${Object.keys(MATS).find(k => MATS[k] === mat)}</b> (only this material) or <b>file</b> (everything in it). The download does that for you. Only use models you made or are allowed to share.</p></details>`;
  }
  /** pieces.json for everybody: what was picked here gets the name of its file */
  function config() { const o = { help: 'Own building pieces. file: a .glb with any pieces, wood, brick and metal can all be in it. wood, brick, metal: only for an extra .glb for that material. pieces: changes to single ones: file, from (object in the file), move, turn, scale, mirror, off. Made in the Maker, see README.md.', ...structuredClone(set) }; for (const k of have.keys()) { const n = small.get(k) || names.get(k) || (k === 'piecepack' ? 'my-pieces.glb' : `my-${words('own:' + k).replace(/_/g, '-')}.glb`); if (k === 'piecepack') o.file = n; else if (MATS[k]) o[k] = n; else o.pieces[k.slice(6)] = { ...o.pieces[k.slice(6)], file: n }; } for (const k of ['file', ...Object.keys(MATS)]) if (!o[k]) delete o[k]; /* an empty "wood" looks as if wood was missing */ return o; }
  const small = new Map(), give = (data, file, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); };

  function changed(e) {
    const t = e.target, d = t.dataset; if (t.type === 'file') { if (e.type === 'change' && t.files.length) take(t.files, t.id === 'pcSingle' ? 'piece:' + name : 'piecepack'); return; }
    if (d.tw) { const [k, i] = d.tw.split(':'), v = +t.value, w = tweak(name); if (t.value === '' || !Number.isFinite(v)) return; w[k] = w[k].map((q, j) => j === +i ? v : q); write(name, w); again(name); return; }
    if (d.pcfor) { guess = ''; const a = d.pcfor, b = t.value; for (const M of [have, names]) { const x = M.get(a), y = M.get(b); M.delete(a); M.delete(b); if (x !== undefined) M.set(b, x); if (y !== undefined) M.set(a, y); } small.delete(a); small.delete(b); files.delete('own:' + a); files.delete('own:' + b); dirty = true; if (MATS[b]) mat = MATS[b]; job('Fitting it', async () => { await build(); const n = sources.find(s => s.label === b)?.names.find(n => readName(n).mat === mat && readName(n).id === readName(name).id && readName(n).kind === readName(name).kind); name = n || pieceName('wall', 'full', mat); scene1(); }); return; }
    if (d.pcmat) { mat = d.pcmat; const [, , k, id] = list(readName(name).mat).find(r => r[0] === name) || [], n = list(mat).find(r => r[2] === k && r[3] === id && k !== 'small'); name = n ? n[0] : pieceName('wall', 'full', mat); scene1(); P.redraw(); told(); }
    else if (t.id === 'pcMirror') { write(name, { ...tweak(name), mirror: t.checked }); again(name); }
    else if (t.id === 'pcFrom') { const p = { ...set.pieces[name] }; delete p.from; delete p.off; if (t.value === '!') p.off = true; else if (t.value) p.from = t.value; if (Object.keys(p).length) set.pieces[name] = p; else delete set.pieces[name]; dirty = true; job('Fitting it', build); }
  }
  const QUICK = { left: t => { t.turn[1] = (t.turn[1] + 270 + 180) % 360 - 180; }, right: t => { t.turn[1] = (t.turn[1] + 90 + 180) % 360 - 180; }, over: t => { t.turn[0] = t.turn[0] ? 0 : 180; }, bigger: t => { t.scale = t.scale.map(v => v * 1.05); }, smaller: t => { t.scale = t.scale.map(v => v / 1.05); } };
  async function click(b) {
    const d = b.dataset; if (d.pc) { name = d.pc; mat = readName(name).mat; scene1(); P.redraw(); told(); return; }
    if (d.quick) { const t = structuredClone(tweak(name)); QUICK[d.quick](t); write(name, t); again(name); P.redraw(); return; }
    if (d.show) { if (d.show === 'wires') wires = !wires; else if (d.show === 'plain') plainToo = !plainToo; else { door = !door; if (door && !W?.a.gate) { name = pieceName('wall', 'door', mat); P.redraw(); } } scene1(); tool(); return; }
    if (d.drop) { guess = ''; have.delete(d.drop); files.delete('own:' + d.drop); dirty = true; return job('Taking it out', build); } if (d.unfile) { set[d.unfile] = ''; dirty = true; return job('Taking it out', build); }
    if (b.id === 'pcReset') { write(name, PLAIN()); again(name); P.redraw(); } else if (b.id === 'pcResetAll') { for (const n in set.pieces) write(n, PLAIN()); return job('Putting everything back', build); }
    else if (b.id === 'pcSame') { const t = tweak(name); for (const m of Object.keys(WORD)) { const n = name.replace(mat, m); if (m !== mat && from(n)) { write(n, t); again(n); } } P.redraw(); say('Done for the other materials too'); }
    else if (b.id === 'pcAlone') { have.delete('piece:' + name); files.delete('own:piece:' + name); const p = { ...set.pieces[name] }; delete p.file; if (Object.keys(p).length) set.pieces[name] = p; else delete set.pieces[name]; dirty = true; return job('Taking it out', build); }
    else if (b.id === 'pcUse') return job('Saving', async () => { const was = new Set((await ownModel('*').catch(() => [])).map(String)); for (const k of was) if (!have.has(k)) await ownModel(k, null); for (const [k, v] of have) await ownModel(k, v); if (!keepSet(set)) throw new Error('This browser does not let me keep it. Is it a private window?'); await markShared(); dirty = older = false; mine = true; setTimeout(() => say('Saved. Reload the game to see it'), 0); });
    else if (b.id === 'pcDown') give(JSON.stringify(config(), null, 2) + '\n', 'pieces.json', 'application/json');
    else if (b.id === 'pcSmall') return job('Making it smaller', async () => { /* the picked files. one from the folder only when nothing is picked: it is on the page already, and could have the same name as the new one */ const mine1 = sources.filter(s => have.has(s.label) || have.has('piece:' + s.label)); for (const s of mine1.length ? mine1 : sources) { const k = [...have.keys()].find(k => s.label === k || 'piece:' + s.label === k) || s.label, n = `${(names.get(k) || set[k] || 'my-pieces').replace(/(-small)?\.glb$/i, '').replace(/[^\w .()-]+/g, '-')}-small.glb`, buf = await packPieces(s.parts); give(buf, n, 'model/gltf-binary'); small.set(k, n); setTimeout(() => say(`${n}: ${mega(buf.byteLength)}`), 0); await wait(300); } });
    else if (b.id === 'pcStart') { const g = list(mat).map(([n]) => [n, stock[n]]).filter(r => r[1]); give(await packPieces(g.map(([key, geometry]) => ({ key, geometry }))), `${Object.keys(MATS).find(k => MATS[k] === mat)}-template.glb`, 'model/gltf-binary'); }
    else if (b.id === 'pcBack') return job('Putting everything back', async () => { for (const k of await ownModel('*').catch(() => [])) await ownModel(k, null); keepSet(null); guess = ''; have.clear(); small.clear(); for (const k of [...files.keys()]) if (k.startsWith('own:')) files.delete(k); set = await sharedSet(); dirty = mine = older = false; await build(); });
  }
  /** the switches above the picture */
  function tool() { const T = P.tool; T.hidden = false; T.innerHTML = `<div><b>Show</b>${[['wires', 'What is solid', wires], ['plain', 'The game\'s shape', plainToo], ['door', 'Open the door', door]].map(([k, t, v]) => `<button class="b${v ? ' y' : ' q'}" data-show="${k}" aria-pressed="${v}">${t}</button>`).join('')}</div>`; }
  P.tool.addEventListener('click', e => { const b = e.target.closest('[data-show]'); if (on && b) click(b); });
  async function show(v) { const was = on; on = v; if (!v) { if (was) { P.tool.hidden = true; P.tool.innerHTML = ''; held = null; } return; } tool(); if (!begun) await job('Looking at the pieces', begin); else { scene1(); told(); } }
  return { config, page, changed, click, take, show, frame, state: () => ({ set, have, sources, done, notes, name, mat, dirty, W }), pick: n => { name = n; mat = readName(n).mat; scene1(); if (on) P.redraw(); }, idle: () => all, ready: () => begun ? all : next(begin) };
}
