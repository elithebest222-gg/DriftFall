// The tab "Pickaxes & gliders" of the Maker: files in, one finished file with all of them out. It goes to GitHub for everybody, or stays in this browser.
import { GLIDERS, PICKAXES } from './config.js';
import { GEAR, MOST, addGear, buildGear, cleanGear, isGear, openGear, openModel, packGear, packModel } from './gear.js';
import { flying, kindOfGear, readGear, settleGear, trimGear } from './gearfile.js';
import { drop, keep, kept } from './keep.js';
import { TOOLS } from './custom.js';
import { initThumbs, renew, thumb, tickThumbs } from './thumbs.js';

const FILE = TOOLS.split('/')[1], RIGHT = { pickaxe: PICKAXES, glider: GLIDERS }, MODEL = /\.(glb|gltf|fbx)$/i, LIMIT = 25 * 1048576, wait = ms => new Promise(r => setTimeout(r, ms));
/** what the page gives: { renderer, man: the character on the plate, say, redraw, F, sel, txt, esc, up, RARE, REPO } */
export function gearTab(P) {
  const { say, F, sel, txt, esc } = P; let L = [], at = null, on = false, begun = false, busy = '', notes = [], mine = false, changed = false, held = null, wish = null, timer = 0, all = Promise.resolve(); const one = () => L.find(g => g.id === at) || null, D = g => RIGHT[g.kind], mega = n => n > 1048576 * .95 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  /** the files are read one after the other */
  const next = f => all = all.then(f, f);
  /** into the lists of this page, so that the character can hold it */
  function put(g) { for (const k in RIGHT) delete RIGHT[k][g.id]; const m = 'x:' + g.id; GEAR[m]?.drop(); D(g)[g.id] = { name: g.name, model: m, rarity: g.rarity, price: 0, custom: true, how: ['custom'], desc: g.by }; addGear(m, g.kind === 'glider' ? 'g_canopy' : 'p_default', async () => buildGear(g.M ??= openModel(g.bytes), g), e => { console.warn(e); g.bad = e.message; }); }
  const settle = g => { const q = settleGear(g.M ??= openModel(g.bytes), g.kind, g.o); g.at = q.at; g.grip = q.grip; };
  /** makes it small again, after another kind or another movement was chosen. the big file is read again for that, keeping all of them open would need a lot of memory */
  async function trim(g, R) { if (R ??= await g.again?.()) { g.M = await trimGear(R, g.kind, g.clip); g.bytes = packModel(g.M); } settle(g); put(g); }
  /** puts something into the hands or over the head. fresh: the glider opens first */
  async function hold(kind, id, fresh) {
    const m = P.man(), E = GEAR['x:' + id]; held = null; if (!m || !E) { bare(); return; } wish = id; await E.load(); if (wish !== id || m !== P.man()) return; m.equip(null); m.setGlider(null); const fly = kind === 'glider'; m.s.glide = fly; m.s.grounded = !fly; if (fly) { m.setGlider(id); m.gliderOpen = fresh ? 0 : 1; } else m.equip({ type: 'pickaxe', id }); held = kind;
  }
  async function show(fresh) { const g = one(); if (!on) return; if (!g) { bare(); return; } await hold(g.kind, g.id, fresh); if (g.bad && g === one()) say(`"${g.name}" cannot be shown: ${g.bad}`, true); }
  function bare() { const m = P.man(); held = wish = null; if (!m || !m.glider && !m.items.main) return; m.equip(null); m.setGlider(null); m.s.glide = false; m.s.grounded = true; }
  const free = id => { let n = 2, k = id; while (L.some(q => q.id === k)) k = `${id.slice(0, 25)}-${n++}`; return k; };
  /** one model out of a file */
  async function read(f, files) {
    const again = async () => readGear(await f.arrayBuffer(), f.name, { files }), R = await again(), kind = kindOfGear(R, { pos: R.pos, near: R.S.map(g => g.idx) }), g = { ...cleanGear({ name: R.name, kind, by: R.by, rarity: 3 }), again, clips: R.clips, tris: R.was, was: f.size, clip: kind === 'glider' ? R.clips.findIndex(c => flying(c, R.clips)) : -1 }; g.id = free(g.id); await trim(g, R); return g;
  }
  /** files from the button or dropped on the page */
  const take = list => next(async () => {
    const A = [...list], models = A.filter(f => MODEL.test(f.name)), packs = A.filter(f => /\.dfgear$/i.test(f.name)), rest = A.filter(f => !models.includes(f) && !packs.includes(f)); if (!A.length) return; notes = []; if (!models.length && !packs.length) { say('These are no 3D models. Pick .glb or .fbx files, or a file you saved here (.dfgear)', true); return; } const files = Object.fromEntries(rest.map(f => [f.name.toLowerCase(), URL.createObjectURL(f)]));
    let n = 0; for (const f of [...packs, ...models]) {
      busy = `Reading ${f.name}, ${++n} of ${packs.length + models.length}`; say(busy); await wait(30); if (L.length >= MOST) { notes.push(`${MOST} is the most that fits, so ${f.name} was left out`); continue; }
      try { if (packs.includes(f)) { const b = new Uint8Array(await f.arrayBuffer()); if (!isGear(b)) throw new Error('it was not saved by this page'); const Q = openGear(b); if (!Q.length) throw new Error('it is empty'); for (const g of Q) { L = L.filter(q => q.id !== g.id); L.push(g); put(g); } at = Q[0].id; } else { const g = await read(f, files); L.push(g); at = g.id; } changed = true; }
      catch (e) { console.warn(e); notes.push(`${f.name} cannot be used: ${e.message}`); }
    }
    busy = ''; P.redraw(); await show(true); hint(true);
  });
  const hint = told => { const g = one(); say(busy || (told && notes[0] ? notes[0] : !g ? 'Pick your 3D files' : g.kind === 'glider' ? 'Drag to turn. Is the front in front?' : 'Drag to turn. Press Swing to try it'), !busy && !!told && !!notes[0]); };
  /** what is there already: in this browser, and on the page. the page may be a minute or two behind GitHub, so GitHub itself is asked first */
  async function begin() {
    begun = true; busy = 'Looking for what you have'; const have = async f => { try { const b = await f(); return b ? openGear(b) : []; } catch (e) { console.warn(e); notes.push(`Your file could not be read: ${e.message}`); return []; } }, get = async () => { const from = [...P.REPO ? [[`https://api.github.com/repos/${P.REPO}/contents/custom/${TOOLS}`, { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' }]] : [], ['custom/' + TOOLS, { cache: 'no-store' }]]; for (const [u, o] of from) try { const r = await fetch(u, o); if (r.ok) { const b = new Uint8Array(await r.arrayBuffer()); if (isGear(b)) return b; } } catch { /* try the next one */ } return null; };
    const [A, B] = await Promise.all([have(() => kept('gear')), have(get)]); mine = A.length > 0; for (const g of [...A, ...B]) if (!L.some(q => q.id === g.id)) { L.push(g); put(g); } at ??= L[0]?.id ?? null; busy = '';
  }
  const pack = () => packGear(L);
  async function click(b) {
    const g = one(), d = b.dataset; if (d.gear) { at = d.gear; P.redraw(); await show(true); hint(); return true; }
    if (d.spin && g) { const [k, v] = d.spin.split(':'); g.o[k] = ((g.o[k] + +v + 540) % 360) - 180; await fresh(g); return true; }
    if (b.id === 'swing') { const m = P.man(); if (m && g?.kind === 'pickaxe') m.play('chop', { half: 'up' }); return true; }
    if (b.id === 'straight' && g) { g.o = { yaw: 0, pitch: 0, roll: 0, size: 1, lift: 0, hold: '' }; P.redraw(); await fresh(g); return true; }
    if (b.id === 'away' && g) { L = L.filter(q => q !== g); delete D(g)[g.id]; bare(); GEAR['x:' + g.id]?.drop(); delete GEAR['x:' + g.id]; at = L[0]?.id ?? null; changed = true; P.redraw(); await show(true); hint(); return true; }
    if (b.id === 'gsave') { const bytes = pack(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' })); a.download = FILE; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); const q = document.querySelector('#size'); if (q) q.textContent = `${FILE}, ${mega(bytes.length)}`; say(bytes.length > LIMIT ? `It has ${mega(bytes.length)}. GitHub only takes files up to 25 MB through its page. Take some out` : 'Saved. Now upload it to GitHub, step 2', bytes.length > LIMIT); changed = false; return true; }
    if (b.id === 'gmine') { try { await keep('gear', pack()); mine = true; changed = false; P.redraw(); say('They are in your locker now. Only this browser has them'); } catch (e) { say(`This browser does not let me keep them: ${e.message}`, true); } return true; }
    if (b.id === 'gnone') { await drop('gear'); mine = false; P.redraw(); say('Your game in this browser no longer has them'); return true; } return false;
  }
  /** after a change: where it sits now */
  async function fresh(g, whole) { changed = true; bare(); if (whole) await trim(g); else { settle(g); put(g); } renew(g.kind, g.id); await show(); pictures(); hint(); }
  function change(e) {
    const t = e.target, g = one(); if (t.id === 'gears') { if (e.type === 'change' && t.files.length) take(t.files); return; } if (!g || !t.dataset.k) return; const k = t.dataset.k, v = t.value; changed = true;
    if (k === 'name') { g.name = v; const q = document.querySelector(`[data-gear="${g.id}"] b`); if (q) q.textContent = v; D(g)[g.id].name = v; } else if (k === 'by') g.by = v; else if (k === 'rarity') { g.rarity = Math.max(0, P.RARE.indexOf(v)); fresh(g); }
    else if (k === 'kind' || k === 'clip') { if (e.type !== 'change' && e.type !== 'input') return; if (k === 'kind') { delete D(g)[g.id]; bare(); g.kind = v; g.o.hold = ''; } else g.clip = +v; next(async () => { await fresh(g, true); P.redraw(); }); }
    else if (k === 'hold') { g.o.hold = v; fresh(g); } else if (k === 'size' || k === 'lift' || k === 'bright') { if (k === 'bright') g.bright = +v; else g.o[k] = +v; clearTimeout(timer); timer = setTimeout(() => fresh(g), 90); }
  }
  const card = g => `<button data-gear="${g.id}" aria-pressed="${g.id === at}">${pic(g)}<b>${esc(g.name)}</b></button>`, pic = g => { const u = thumb(g.kind, g.id, g.rarity); return `<img alt="" data-th="${g.kind}:${g.id}:${g.rarity}" ${u ? `src="${u}"` : 'style="visibility:hidden"'}>`; }, range = (k, v, a, b, s) => `<input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${v}">`, turn = (k, v, t) => `<button class="b q" data-spin="${k}:${v}">${t}</button>`;
  /** the little pictures are taken with the same renderer, a few per frame */
  let shooting = false; async function pictures() { if (shooting || !P.renderer()) return; shooting = true; if (!pictures.on) { initThumbs(P.renderer()); pictures.on = true; } for (let i = 0; on && i < 400; i++) { for (const e of document.querySelectorAll('.shelf img[data-th]')) { const [k, id, r] = e.dataset.th.split(':'); if (RIGHT[k][id]) { const u = thumb(k, id, +r); if (u) { e.src = u; e.style.visibility = ''; } } } const n = tickThumbs(2); if (!n && !document.querySelector('.shelf img[data-th]:not([src])')) break; await wait(30); } shooting = false; }
  function page() {
    const g = one(), A = L.filter(q => q.kind === 'pickaxe'), B = L.filter(q => q.kind === 'glider'), shelf = (t, Q) => Q.length ? `<h2>${t}</h2><div class="shelf">${Q.map(card).join('')}</div>` : '';
    const edit = !g ? '' : `<div class="put"><h2>${esc(g.name)}</h2><div class="duo">${F('Name', txt('name', g.name))}${F('Rarity', sel('rarity', P.RARE, P.RARE[g.rarity]))}${F('What is it?', sel('kind', [['pickaxe', 'Pickaxe'], ['glider', 'Glider']], g.kind))}${F('Who made it (shown in the locker)', txt('by', g.by, 90))}</div>
      <div class="row">${turn('yaw', 180, 'Turn around')}${turn('yaw', 90, 'Turn a quarter')}${turn('pitch', 15, 'Tip forward')}${turn('pitch', -15, 'Tip back')}${turn('roll', 15, 'Tip sideways')}${turn('roll', 180, 'Upside down')}</div>
      <div class="duo">${F('Size', range('size', g.o.size, .4, 2.5, .05))}${F('Higher or lower', range('lift', g.o.lift, g.kind === 'glider' ? -1.5 : -.6, g.kind === 'glider' ? 1.5 : .6, .02))}${F('Brightness', range('bright', g.bright, .4, 3, .1))}${g.kind === 'glider' ? F('How to hold it', sel('hold', [['', `The game decides (${{ bar: 'a bar across', stick: 'a stick pointing ahead', pole: 'a pole hanging down' }[g.grip]})`], ['bar', 'A bar across'], ['stick', 'A stick pointing ahead'], ['pole', 'A pole hanging down']], g.o.hold)) : ''}${g.clips?.length ? F('Its own movement', sel('clip', [['-1', 'None'], ...g.clips.map((c, i) => [String(i), c])], String(g.clip))) : ''}</div>
      <div class="row">${g.kind === 'pickaxe' ? '<button class="b" id="swing">Swing</button>' : ''}<button class="b q" id="straight">As the game had it</button><button class="b q" id="away">Take it out</button></div>${g.was ? `<p class="ok">${mega(g.was)} and ${g.tris.toLocaleString('en')} triangles became ${mega(g.bytes.length)} and ${Math.round(g.M.near.reduce((s, l) => s + l.length / 3, 0)).toLocaleString('en')}.</p>` : ''}</div>`;
    return `<p>Pick your 3D files: <b>.glb</b> or <b>.fbx</b>, as many as you like at once. The game finds out what is a pickaxe and what is a glider, makes them small, and puts them into the hands. If one points the wrong way, turn it with the buttons.</p><input type="file" id="gears" multiple accept=".glb,.gltf,.fbx,.dfgear,.bin,.png,.jpg,.jpeg,.webp" aria-label="3D models of pickaxes and gliders">
    ${notes.length ? `<div class="put"><h2>Not everything worked</h2><ol>${notes.map(t => `<li class="bad">${esc(t)}</li>`).join('')}</ol></div>` : ''}${shelf(`Pickaxes (${A.length})`, A)}${shelf(`Gliders (${B.length})`, B)}${L.length ? '' : '<p>Nothing here yet.</p>'}${edit}
    ${L.length || mine ? `<div class="put"><h2>Only for yourself</h2><p>They go into the locker of your game, in this browser. Nobody else can see or download them: other players see you with the pickaxe and glider the game starts with.</p><div class="row">${L.length ? '<button class="b y" id="gmine">Use them in my game</button>' : ''}${mine ? '<button class="b q" id="gnone">Take them out of my game</button>' : ''}<a class="b q" href="./" target="_blank">Open the game</a></div></div>` : ''}
    ${L.length ? `<div class="put"><h2>For every player</h2><ol><li><p>Save the file. All ${L.length} are in it. Its name has to stay <b>${FILE}</b>.</p><div class="row"><button class="b y" id="gsave">Save the file for GitHub</button><span id="size" class="ok"></span></div></li><li>${P.up('gear', 'it')}<p>It takes the place of the one that is there.</p></li><li><p>That is all. After a minute or two reload the game: they are in the item shop and the cups, and the bots use some of them. The tab <b>Shop</b> changes what they cost.</p></li></ol><p>Everybody can download what is on your page. Only put models there that you made or are allowed to share. Models out of other games belong under <b>Only for yourself</b>.</p></div>` : ''}`;
  }
  /** the tab is opened or left */
  async function show1(v) { const was = on; on = v; if (!v) { bare(); return; } if (!begun) { await next(begin); if (on) P.redraw(); hint(true); } if (!on) return; await show(!was); pictures(); if (!notes[0]) hint(); }
  addEventListener('beforeunload', e => { if (changed && L.length) e.preventDefault(); });
  return { page, take, click, hold, pictures, changed: change, show: show1, /** the camera steps back for wings */ view: () => held === 'glider' ? { y: 2, far: 2.1 } : held ? { y: 1.05, far: 1.05 } : null, get list() { return L; }, get now() { return one(); }, pack, idle: () => all, quiet: () => { changed = false; } };
}
