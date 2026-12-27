// The custom folder: skins, emotes, animations and loading screens that whoever owns the page adds on GitHub, without touching the code (custom/README.md).
// Everything in the files is checked. What cannot be used is left out and said in plain words, the rest works. Servers and match workers read the same files.
import { EMOTES, EMOTE_CATS, LOADINGS, OUTFITS, RARITY } from './config.js';
import { LOOKS, SKIN } from './models/people.js';
import { COLOR, COLORS, PARTS, SKINS, madeLook, tinted } from './models/made.js';
import { setStandard } from './loading.js';

const NODE = !!globalThis.process?.versions?.node, HOME = new URL('../custom/', import.meta.url), MOST = 60;
export const FILES = { skins: 'skins.json', emotes: 'emotes.json', screens: 'loading-screens.json', animations: 'animations.json' };
/** on github.io the address says whose repository this is */
export const HUB = (() => { const L = globalThis.location, m = /^([\w-]+)\.github\.io$/i.exec(L?.hostname || ''); if (!m) return null; const r = L.pathname.split('/')[1]; return `https://github.com/${m[1]}/${r && !r.includes('.') ? r : m[1] + '.github.io'}`; })();
/** the length of every emote from the folder, for servers that never see it move: clip -> { dur } */
export const made = {};
let problems = [], hints = []; export const customHints = () => hints, customProblem = () => problems.length ? problems[0] + (problems.length > 1 ? ` (and ${problems.length - 1} more, see the console)` : '') : null, customProblems = () => problems;

const isText = v => typeof v === 'string' && v.trim() !== '', words = (v, n, d) => isText(v) ? v.trim().replace(/[<>&"]/g, '').slice(0, n) : d, list = L => L.join(', ');
const rank = v => { const i = RARITY.findIndex(r => r.id === String(v || '').toLowerCase()); return i < 0 ? 3 : i; };
/** all movements in one file. the game always looks for it, nobody has to write it into a list. the one that comes with the game is empty */
export const ALL = 'animations/my-animations.dfmoves';
/** a file name inside the custom folder, never anywhere else */
const fileAt = (dir, v, kinds) => { const s = String(v).trim().replace(/^(\.?\/)?(custom\/)?/, '').replace(new RegExp(`^${dir}/`), ''); return /^[\w .()&'+-]+(\/[\w .()&'+-]+)*$/.test(s) && !s.includes('..') && kinds.test(s) ? `${dir}/${s}` : null; };
export const IMAGE = /\.(png|jpe?g|webp|gif|avif|svg)$/i, SOUND = /\.(mp3|ogg|wav|m4a)$/i, MOVES = /\.(fbx|glb|bvh)$/i, MODEL = /\.(glb|gltf|vrm|fbx)$/i, STEPS = /\.(fbx|glb|bvh|dfmoves)$/i;

/** who stands there while the 3D file of a skin is still on its way, and on servers, which never see it */
export const PLAIN = { hair: 'none', hat: 'none', face: 'none', top: 'shirt', pattern: 'plain', sleeves: 'long', pants: 'long', shoes: 'boots', logo: 'none', extras: [], ...COLORS, skin: '#8fa3cf', hairColor: '#8fa3cf', topColor: '#8fa3cf', pantsColor: '#7b8fbd', shoesColor: '#6a7dab', soleColor: '#5b6c97', gloves: '#7b8fbd' };
/** one skin of the file -> { id, outfit, look } or an error text. file: the 3D model it is made of, if it is not put together here */
export function readSkin(o) {
  const name = words(o.name, 24, 'My Skin'), bad = []; const pick = (k, v, L) => { if (!isText(v)) return L[0]; const x = v.trim().toLowerCase(); if (L.includes(x)) return x; bad.push(`${k} "${words(v, 20, '')}" is not known. Use one of: ${list(L)}`); return L[0]; };
  const colour = (k, v, d) => { if (v === undefined || v === null || v === '' || v === 'none') return d; if (k === 'skin' && Object.hasOwn(SKINS, v)) return v; if (typeof v === 'string' && COLOR.test(v.trim())) return v.trim(); bad.push(`${k} "${words(v, 20, '?')}" is not a colour. Write it like "#ff8800"${k === 'skin' ? ' or one of: ' + list(Object.keys(SKINS)) : ''}`); return d; };
  const body = /^(f|woman|girl|female)$/i.test(o.body) ? 'f' : 'm', outfit = { name, sex: body, set: 'custom', rarity: rank(o.rarity), how: ['custom'], custom: true, desc: words(o.text, 90, '') };
  if (isText(o.file)) {
    const file = fileAt('skins', o.file, MODEL); if (!file) return { error: `"${name}": file "${words(o.file, 40, '')}" cannot be used. Put a .glb, .vrm or .fbx file into custom/skins and write its name` }; const b = o.bright === undefined ? 1 : +o.bright;
    return { outfit, look: { ...madeLook({ ...PLAIN, body }), custom: true }, file, o: { sex: body, bright: b >= .4 && b <= 3 ? b : 1 }, bad: b >= .4 && b <= 3 ? [] : [`"${name}": bright is a number from 0.4 to 3. 1 is normal`] };
  }
  if (isText(o.copy)) {
    const b = o.copy.trim().toLowerCase(), k = Object.hasOwn(LOOKS, b) && !LOOKS[b].custom ? b : Object.keys(OUTFITS).find(x => OUTFITS[x].name.toLowerCase() === b && !OUTFITS[x].custom); if (!k) return { error: `"${name}": there is no skin called "${words(o.copy, 24, '')}" to copy` };
    const B = LOOKS[k], hue = Number.isFinite(+o.hue) ? +o.hue : 0, skin = colour('skin', o.skin, null), hc = colour('hairColor', o.hairColor, B.hair), S = SKIN[B.skin], hex = '#' + S.slice(0, 3).map(v => Math.round((v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) * 255).toString(16).padStart(2, '0')).join('');
    return { outfit: { ...outfit, sex: B.sex }, look: { sex: B.sex, skin: B.skin, hair: COLOR.exec(hc)[2], make: tinted(B, hex, hue, { skin: skin && (SKINS[skin] || skin) }), custom: true }, bad: bad.map(b => `"${name}": ${b}`) };
  }
  const P = { body }; for (const k of ['hair', 'hat', 'face', 'top', 'pattern', 'sleeves', 'pants', 'shoes']) P[k] = pick(k, o[k], PARTS[k]); P.logo = /^\d{1,2}$/.test(String(o.logo ?? '').trim()) ? String(o.logo).trim() : pick('logo', o.logo, PARTS.logo);
  P.extras = (Array.isArray(o.extras) ? o.extras : isText(o.extras) ? o.extras.split(',') : []).map(x => String(x).trim().toLowerCase()).filter(x => { if (!x || PARTS.extras.includes(x)) return !!x; bad.push(`extras "${words(x, 20, '')}" is not known. Use: ${list(PARTS.extras)}`); return false; }); for (const k in COLORS) P[k] = colour(k, o[k], COLORS[k]);
  return { outfit, look: { ...madeLook(P), custom: true }, bad: bad.map(b => `"${name}": ${b}`) };
}
/** one emote -> { emote, moves: names of game moves, file, sound } or an error text */
export function readEmote(o) {
  const name = words(o.name, 24, 'My Emote'), E = t => ({ error: `"${name}": ${t}` }), kind = isText(o.kind) ? o.kind.trim().toLowerCase() : 'dance', bad = []; if (!Object.hasOwn(EMOTE_CATS, kind)) bad.push(`kind "${words(o.kind, 20, '')}" is not known. Use one of: ${list(Object.keys(EMOTE_CATS))}`);
  const own = k => { const x = String(k).trim().toLowerCase(), id = Object.hasOwn(EMOTES, x) && !EMOTES[x].custom ? x : Object.keys(EMOTES).find(i => !EMOTES[i].custom && EMOTES[i].name.toLowerCase() === x); return id ? EMOTES[id] : null; };
  let moves = null, file = null, sound = null, snd = null; if (isText(o.file)) { file = fileAt('emotes', o.file, MOVES); if (!file) return E(`file "${words(o.file, 40, '')}" cannot be used. Put an .fbx, .glb or .bvh file into custom/emotes and write its name`); }
  else { const L = (Array.isArray(o.moves) ? o.moves : [o.moves]).filter(isText); if (!L.length) return E('it needs "file" (your own animation) or "moves" (emotes of the game)'); moves = L.slice(0, 6).map(own); const i = moves.indexOf(null); if (i >= 0) return E(`the game has no emote called "${words(L[i], 24, '')}" for "moves"`); }
  if (isText(o.sound)) { const g = own(o.sound); if (SOUND.test(o.sound)) { sound = fileAt('sounds', o.sound, SOUND); if (!sound) bad.push(`sound "${words(o.sound, 40, '')}" cannot be used. Put it into custom/sounds and write its name`); } else if (g) snd = g.snd; else if (o.sound !== 'none') bad.push(`sound "${words(o.sound, 24, '')}" is neither a file (.mp3) nor an emote of the game`); } else if (moves) snd = moves[0].snd;
  const n = (v, a, b, d) => v !== undefined && v !== '' && Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d, loop = o.loop === undefined ? moves ? moves.length > 1 || moves[0].loop : true : o.loop !== false, icon = isText(o.icon) ? [...o.icon.trim().replace(/[<>&"]/g, '')].slice(0, 5).join('') : '✨';
  return { emote: { name, cat: Object.hasOwn(EMOTE_CATS, kind) ? kind : 'dance', icon, rarity: rank(o.rarity), price: 0, snd, loop, custom: true, how: ['custom'], ...(o.walk === true ? { move: true } : {}) }, moves: moves?.map(m => m.clip) || null, file, sound, o: { from: n(o.from, 0, 600, 0), to: n(o.to, 0, 600, 0), speed: n(o.speed, .25, 3, 1), turn: n(o.turn, -360, 360, 0), loop }, dur: n(o.seconds, .3, 60, 0), bad: bad.map(b => `"${name}": ${b}`) };
}
/** a movement of the game made out of a file: { file, to: which one, if somebody says it, clip: which animation of the file } or an error text */
export function readStep(o) {
  const file = isText(o.file) ? fileAt('animations', o.file, STEPS) : null; if (!file) return { error: `${isText(o.file) ? `file "${words(o.file, 60, '')}" cannot be used` : 'an entry has no "file"'}. Put a .glb, .fbx or .bvh file into custom/animations and write its name` };
  return { file, to: isText(o.for) ? words(o.for, 40, '') : '', clip: isText(o.clip) || Number.isInteger(o.clip) ? o.clip : null };
}
export function readScreen(o) {
  const name = words(o.name, 28, 'My Loading Screen'), image = isText(o.image) ? fileAt('images', o.image, IMAGE) : null; if (!image) return { error: `"${name}": ${isText(o.image) ? `image "${words(o.image, 40, '')}" cannot be used` : 'it has no "image"'}. Put a .png, .jpg or .webp into custom/images and write its name` };
  return { screen: { name, rarity: rank(o.rarity), price: 0, how: ['custom'], custom: true, img: new URL(image.split('/').map(encodeURIComponent).join('/'), HOME).href }, image };
}
/** everything that is switched on in one file: [[id, entry], ...]. what is off is not looked at */
function entries(text, file, key, say) {
  let J; try { J = typeof text === 'string' ? JSON.parse(text) : text; } catch { say(`custom/${file} has a typing mistake, so nothing in it is used. Look at line ${lineOf(String(text))} and the end of the line above it: a comma, a quote or a bracket is missing or too much`); return [[], {}]; }
  if (!Array.isArray(J?.[key])) { say(`custom/${file} has no list called "${key}"`); return [[], {}]; } const seen = new Set(), out = [];
  for (const o of J[key]) { if (!o || typeof o !== 'object' || o.on !== true) continue; if (out.length >= MOST) { say(`custom/${file}: only the first ${MOST} are used`); break; } let id = 'my-' + String(o.id || o.name || '').toLowerCase().replace(/^my[- ]/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28); if (id === 'my-') { say(`custom/${file}: an entry has no "id"`); continue; } if (seen.has(id)) { say(`custom/${file}: the id "${id}" is there twice, only the first one is used`); continue; } seen.add(id); out.push([id, o]); }
  return [out, J];
}
/** animations have no names of their own, the file is enough: "run.glb" in the list means the same as { "on": true, "file": "run.glb" } */
function stepsOf(text, say) {
  const f = FILES.animations; let J; try { J = typeof text === 'string' ? JSON.parse(text) : text; } catch { say(`custom/${f} has a typing mistake, so nothing in it is used. Look at line ${lineOf(String(text))} and the end of the line above it: a comma, a quote or a bracket is missing or too much`); return []; } if (!Array.isArray(J?.animations)) { say(`custom/${f} has no list called "animations"`); return []; }
  const out = []; for (const o of J.animations) { const e = isText(o) ? { file: o } : o; if (!e || typeof e !== 'object') continue; const r = readStep(e); if (e.on === false) { if (r.file === ALL) out.push({ ...r, off: true }); continue; } if (r.error) { say(`custom/${f}, ${r.error}`); continue; } if (out.length < 120) out.push(r); } return out;
}
/** browsers name the place of a typing mistake in different ways or not at all, people want the line: walks through the text until something does not fit */
export function lineOf(text) {
  let i = 0; const ws = () => { while (/\s/.test(text[i] ?? 'x')) i++; }, bad = () => { throw 0; }, str = () => { const m = /^"(?:[^"\\\n]|\\.)*"/.exec(text.slice(i, i + 5000)); if (!m) bad(); i += m[0].length; }, list = (end, one) => { i++; ws(); if (text[i] === end) { i++; return; } for (;;) { ws(); one(); ws(); if (text[i] === ',') i++; else if (text[i] === end) { i++; return; } else bad(); } };
  const value = () => { ws(); const c = text[i]; if (c === '{') list('}', () => { str(); ws(); if (text[i] !== ':') bad(); i++; value(); }); else if (c === '[') list(']', value); else if (c === '"') str(); else { const m = /^(true|false|null|-?\d+(\.\d+)?([eE][+-]?\d+)?)(?![\w.])/.exec(text.slice(i, i + 40)); if (!m) bad(); i += m[0].length; } };
  try { value(); ws(); if (i < text.length) bad(); return 0; } catch { return text.slice(0, i).split('\n').length; }
}

/** puts what the three files say into the lists of the game. @returns the emotes whose moves and the files that still have to be loaded */
export function readCustom(T) {
  problems = []; const say = t => { if (problems.length < 40) problems.push(t); }, todo = { emotes: [], skins: [], files: [], steps: [] }; hints = [];
  for (const D of [OUTFITS, LOOKS, EMOTES, LOADINGS]) for (const k in D) if (D[k].custom) delete D[k]; for (const k in made) delete made[k]; setStandard('drop');
  const each = (file, key, read, put) => { const [L, J] = entries(T[file] ?? `{"${key}":[]}`, file, key, say); for (const [id, o] of L) { const r = read(o); if (r.error) { say(`custom/${file}, ${r.error}`); continue; } for (const b of r.bad || []) say(`custom/${file}, ${b}`); put(id, r); } return J; };
  each(FILES.skins, 'skins', readSkin, (id, r) => { OUTFITS[id] = r.outfit; LOOKS[id] = r.look; if (r.file) { todo.skins.push([id, r]); todo.files.push([r.file, () => { delete OUTFITS[id]; delete LOOKS[id]; }]); } });
  each(FILES.emotes, 'emotes', readEmote, (id, r) => { EMOTES[id] = { ...r.emote, clip: id }; made[id] = { dur: r.dur || (r.o.to > r.o.from ? (r.o.to - r.o.from) / r.o.speed : 4) }; todo.emotes.push([id, r]); if (r.file) todo.files.push([r.file, () => { delete EMOTES[id]; delete made[id]; }]); if (r.sound) { EMOTES[id].snd = id; todo.files.push([r.sound, () => { if (EMOTES[id]) EMOTES[id].snd = null; }]); } });
  { const L = T[FILES.animations] === undefined ? [] : stepsOf(T[FILES.animations], say); todo.steps = L.filter(s => s.file !== ALL || !s.off); if (!L.some(s => s.file === ALL)) todo.steps.push({ file: ALL, to: '', clip: null, auto: true }); }   // it comes last: files with one movement go before it
  for (const s of todo.steps) todo.files.push([s.file, () => { s.gone = true; }, t => { s.tag = t; if (s.auto && t[1] && t[1] * 1048576 < 400) s.gone = true; }, s.auto]);
  const J = each(FILES.screens, 'screens', readScreen, (id, r) => { LOADINGS[id] = r.screen; todo.files.push([r.image, () => { delete LOADINGS[id]; }]); });
  if (isText(J.everybody)) { const v = J.everybody.trim(), id = [v, 'my-' + v.replace(/^my[- ]/, '')].find(k => Object.hasOwn(LOADINGS, k)); if (id) todo.standard = id; else say(`custom/${FILES.screens}: "everybody" names the screen "${words(v, 28, '')}", but there is none with that id switched on`); }
  return todo;
}
const address = f => new URL(f.split('/').map(encodeURIComponent).join('/'), HOME);
async function movesOf(f) { return (await import('./files3d.js')).fetchMoves(address(f)); }
async function bytes(f) { const q = await fetch(address(f)); if (!q.ok) throw new Error('gone'); return q.arrayBuffer(); }
async function textOf(f) { if (NODE) { try { return await (await import('node:fs/promises')).readFile(new URL(f, HOME), 'utf8'); } catch { return undefined; } } const r = await fetch(new URL(f, HOME), { cache: 'no-cache' }); if (r.status === 404) return undefined; if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }
const missing = f => `custom/${f} is not there. Check the name: capital letters count, and it must be exactly the same`;

/** reads the folder. bare: only names and lengths, for a server or a match worker */
export async function loadCustom(bare = false) {
  const T = {}, late = []; await Promise.all(Object.values(FILES).map(async f => { try { T[f] = await textOf(f); } catch (e) { late.push(`custom/${f} could not be loaded: ${e.message}`); } })); const todo = readCustom(T); problems.push(...late); if (bare || NODE) { setStandard(todo.standard || 'drop'); return; }
  await Promise.all(todo.files.map(async ([f, gone, tag, maybe]) => { let ok = false; try { const q = await fetch(address(f), { method: 'HEAD', ...(tag ? { cache: 'no-cache' } : {}) }), mb = +q.headers.get('content-length') / 1048576; ok = q.ok; tag?.([q.headers.get('etag') || q.headers.get('last-modified') || '', mb]); if (ok && mb > 4 && (f.startsWith('skins') || /\.(fbx|bvh)$/i.test(f)) && (MODEL.test(f) || MOVES.test(f))) hints.push(`custom/${f} is ${Math.round(mb)} MB, and every player has to load it. ${f.startsWith('animations') ? 'Save it as .glb, then the game only loads the part it needs' : `Pick it here under ${f.startsWith('skins') ? 'Skin' : 'Emote'}, save the small file and use that one instead`}`); } catch { /* offline */ } if (!ok) { gone(); if (!maybe) problems.push(missing(f)); } })); setStandard(todo.standard || 'drop'); steps = todo.steps.filter(s => !s.gone); stepFiles = steps.map(s => s.file);
  if (todo.emotes.length) { const { OWN } = await import('./audio.js'); for (const [id, r] of todo.emotes) if (EMOTES[id]?.snd === id) OWN[id] = address(r.sound).href; moving = todo.emotes.filter(e => EMOTES[e[0]]); for (const [id, r] of moving) if (r.file) EMOTES[id].clip = 'twist'; } for (const [id, r] of todo.skins) if (LOOKS[id]) fromFile(id, r);
}
let moving = [], steps = [], line = Promise.resolve();
/** the animation files that are in use, and whether running ahead looks like sprinting with them */
export let stepFiles = [], ahead = true;
/** the page's own movements (custom/animations.json): from now on the game has them instead of its own, for everybody. call it when the animations of the game are there and before moves.js puts its set together. say(i, n): how far it is. what was made out of the files stays in this browser until one of them changes, so only the first visit has to wait. @returns { slot: file name } */
export async function loadSteps(say) {
  const L = steps; steps = []; ahead = true; if (!L.length) return {}; const [{ SLOTS, assign, settle, standard }, { isSet, keepPage, keptPage, readSet }, { readFile, retarget }, { fetchMoves }, { sift }] = await Promise.all([import('./moves.js'), import('./testset.js'), import('./retarget.js'), import('./files3d.js'), import('./sift.js')]);
  const key = JSON.stringify([KIND, L.map(s => [s.file, s.to, s.clip, s.tag])]), tagged = L.every(s => s.tag?.[0]); let set = tagged ? await keptPage(key) : null; const notes = set?.notes || [], tell = (s, t) => notes.push(`custom/${s.file}: ${t}`);
  if (!set) {
    set = { files: { m: {}, f: {} }, names: {}, skins: [] }; let whole = true; const known = v => { const x = v.toLowerCase(); return SLOTS.find(s => s.id === x || s.name.toLowerCase() === x)?.id; };
    const have = (s, id) => { if (set.names[id] === undefined) return false; if (set.names[id] !== s.file) tell(s, `${set.names[id].replace('animations/', '')} is for "${id}" already, so this one is not used`); return true; };
    const stepsIn = q => [...new Set([...Object.keys(q.files.m), ...Object.keys(q.files.f)])], add = (s, q, not = []) => { for (const id of stepsIn(q)) if (!not.includes(id) && !(s.auto && set.names[id] !== undefined) && !have(s, id)) { set.names[id] = s.file; for (const x of 'mf') if (q.files[x][id]) set.files[x][id] = q.files[x][id]; } };
    for (const [i, s] of L.entries()) {
      say?.(i + 1, L.length); await new Promise(r => setTimeout(r)); const stop = new AbortController(), t = setTimeout(() => stop.abort(), 30000); try {
        const to = s.to ? known(s.to) : null; if (s.to && !to) { tell(s, `"for": "${s.to}" is not known. The names are in custom/README.md, for example stand, jump or jog_n`); continue; }
        const buf = await fetchMoves(address(s.file), { signal: stop.signal, cache: 'no-cache' }); if (isSet(buf)) {
          // every movement in it is looked at on its own. what is not in there, the game has itself
          const odd = [], q = readSet(buf, odd); for (const n of sift(q, odd)) tell(s, n); const mine = q.keep.filter(id => q.files.m[id] || q.files.f[id]); if (mine.length) tell(s, `${mine.map(id => `"${SLOTS.find(x => x.id === id)?.name || id}"`).join(', ')} in it ${mine.length > 1 ? 'are' : 'is'} only for yourself, so the game of everybody else does not get ${mine.length > 1 ? 'them' : 'it'}`);
          add(s, q, mine); if (stepsIn(q).includes('jog_n') && set.names.jog_n === s.file) set.dash = q.dash;
          if (q.skins.length) tell(s, `there ${q.skins.length > 1 ? `are ${q.skins.length} characters` : 'is a character'} in it as well. The game does not use them from here, but every player has to load them. Pick the file in the Maker under Animations and save it again, then they are gone`); continue; }
        const name = s.file.split('/').pop(), d = await readFile(buf, name), inside = d.clips.map(c => c.name), n = s.clip === null ? -1 : Number.isInteger(s.clip) ? s.clip - 1 : inside.findIndex(x => x.split('|').pop().toLowerCase() === s.clip.toLowerCase()); if (s.clip !== null && !d.clips[n]) { tell(s, `there is no animation "${s.clip}" in it, only: ${list(inside.slice(0, 6))}`); continue; }
        let hits = assign(name, inside, to); if (n >= 0) hits = hits.length && (to || hits.length === 1) ? [[n, hits[0][1]]] : assign(inside[n], [inside[n]]).map(([, id]) => [n, id]); if (!hits.length) { tell(s, `the game cannot tell what it is for. Write "for" next to it, for example { "file": "${name}", "for": "jog_n" }`); continue; }
        const q = { files: { m: {}, f: {} }, names: {} }; for (const [at, id] of hits) { if (have(s, id)) continue; const C = retarget({ root: d.root, clip: at >= 0 ? d.clips[at] : d.clip }, { move: SLOTS.find(q => q.id === id).air ? 'air' : 'ground', gun: id === 'reload' }); for (const x of 'mf') q.files[x][id] = settle(id, C[x], x); } if (!to) for (const n of sift(q)) tell(s, n); add(s, q);
      } catch (e) { whole = false; notes.push(e.message === 'gone' ? missing(s.file) : e.name === 'AbortError' ? `custom/${s.file} took too long to load` : `custom/${s.file} cannot be used: ${e.message}`); } finally { clearTimeout(t); }
    }
    if (whole && tagged) keepPage(key, set, notes).catch(e => console.warn(e));
  }
  for (const n of notes) if (problems.length < 40) problems.push(n); standard(set.files); ahead = set.dash !== false && !(set.names.jog_n && !set.names.sprint); return set.names;
}
/** goes up when files are turned into moves in another way than before */
const KIND = 2;
const broken = (e, f) => { problems.push(e.message === 'gone' ? missing(f) : `custom/${f} cannot be used: ${e.message}`); console.warn(problems.at(-1)); };
/** a skin made of a 3D file. it is loaded when somebody puts it on for the first time, one file after the other, and everybody who wears it changes as soon as it is there */
function fromFile(id, r) {
  const L = LOOKS[id], who = new Set(); let job = null; L.state = 'new';
  L.load = () => { if (!job) { L.state = 'loading'; job = line = line.then(async () => { try { const [{ readSkinFile }, buf] = await Promise.all([import('./skinfile.js'), bytes(r.file)]); L.suit = await readSkinFile(buf, r.file, { ...r.o, dir: new URL('./', address(r.file)).href }); L.state = 'ready'; for (const c of who) c.suit(L.suit); } catch (e) { L.state = 'broken'; broken(e, r.file); } who.clear(); }); } return job; };
  L.dress = c => { if (L.suit) c.suit(L.suit); else if (L.state !== 'broken') { who.add(c); L.load(); } };
}
/** loads every skin file that nobody wears yet, to see whether they are all right */
export const loadSkins = () => Promise.all(Object.values(LOOKS).filter(l => l.custom && l.load).map(l => l.load()));
/** the moves of the emotes, once the game's own animations are there. what cannot be read is taken out again. later: called when the files are there; without it, it waits for them. until then an emote from a file shows a dance of the game */
export async function loadMoves(later) {
  if (!moving.length) return; const [{ medley, readFile, retarget }, { anims }] = await Promise.all([import('./retarget.js'), import('./assets.js')]), L = moving; moving = [];
  const one = async ([id, r]) => { try { const C = r.moves ? medley(r.moves, r.o) : retarget(await readFile(await movesOf(r.file), r.file), r.o); for (const s of ['m', 'f']) anims[s].clips[id] = { ...C[s], loop: r.o.loop }; EMOTES[id].clip = id; if (!r.o.loop && r.dur && Math.abs(r.dur - C.m.dur) > .5) problems.push(`custom/${FILES.emotes}, "${EMOTES[id].name}": write "seconds": ${C.m.dur.toFixed(1)}, that is how long it lasts`); } catch (e) { delete EMOTES[id]; delete made[id]; broken(e, r.file || FILES.emotes); } };
  for (const e of L) if (e[1].moves) await one(e); const rest = (async () => { for (const e of L) if (!e[1].moves) await one(e); later?.(); })(); if (!later) await rest;
}
