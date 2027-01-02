// The custom folder: skins, emotes, animations, maps and loading screens that whoever owns the page adds on GitHub, without touching the code (custom/README.md).
// Everything in the files is checked. What cannot be used is left out and said in plain words, the rest works. Servers and match workers read the same files.
import { EMOTES, EMOTE_CATS, GLIDERS, LOADINGS, MUSIC, OUTFITS, PICKAXES, RARITY, WRAPS } from './config.js';
import { LOOKS } from './models/people.js';
import { COLOR, COLORS, PARTS, PLAIN, SKINS, madeLook } from './models/made.js';
import { setStandard } from './loading.js';
import { stock } from './stock.js';
import { COMES, PLACES, setBackdrops } from './backdrop.js';
import { LAND } from './squares.js';
import { BUILDING, GROUND, LARGE, MAPS, PLAY, SAME, SMALL, addMap, cleanPlan, clearMaps, everywhere, fileIn, headOf } from './ownmap.js';
import { LOOKS as SKIES } from './seasons.js';
import { GEAR, GRIPS, KINDS, addGear, buildGear, cleanGear, headOfGear, openModel } from './gear.js';
import { setToken } from './token.js';

const NODE = !!globalThis.process?.versions?.node, HOME = new URL('../custom/', import.meta.url), MOST = 200;
export const FILES = { skins: 'skins.json', emotes: 'emotes.json', screens: 'loading-screens.json', animations: 'animations.json', maps: 'maps.json', gear: 'gear.json', shop: 'shop.json', backs: 'backgrounds.json', token: 'token.json', wraps: 'wraps.json', music: 'music.json' };
/** on github.io the address says whose repository this is */
export const HUB = (() => { const L = globalThis.location, m = /^([\w-]+)\.github\.io$/i.exec(L?.hostname || ''); if (!m) return null; const r = L.pathname.split('/')[1]; return `https://github.com/${m[1]}/${r && !r.includes('.') ? r : m[1] + '.github.io'}`; })();
/** the length of every emote from the folder, for servers that never see it move: clip -> { dur } */
export const made = {};
let problems = [], hints = []; export const customHints = () => hints, customProblem = () => problems.length ? problems[0] + (problems.length > 1 ? ` (and ${problems.length - 1} more, see the console)` : '') : null, customProblems = () => problems;

const isText = v => typeof v === 'string' && v.trim() !== '', words = (v, n, d) => isText(v) ? v.trim().replace(/[<>&"]/g, '').slice(0, n) : d, list = L => L.join(', ');
const rank = v => { const i = RARITY.findIndex(r => r.id === String(v || '').toLowerCase()); return i < 0 ? 3 : i; };
/** all movements in one file. the game always looks for it, nobody has to write it into a list. the one that comes with the game is empty */
export const ALL = 'animations/my-animations.dfmoves';
/** the finished map of the Maker. the game always looks for it as well, the one that comes with the game is empty */
export const MAP = 'maps/my-map.dfmap', PACK = /\.dfmap$/i;
/** the finished pickaxes and gliders that are on the page, for the Maker */
export let pageTools = [];
/** they are all in one file */
export const toolFiles = new Set(), TOOLS = 'gear/my-gear.dfgear', KIT = { pickaxe: PICKAXES, glider: GLIDERS }, PLAINLY = { pickaxe: 'p_default', glider: 'g_canopy' };
/** a file name inside the custom folder, never anywhere else */
const fileAt = (dir, v, kinds) => { const s = String(v).trim().replace(/^(\.?\/)?(custom\/)?/, '').replace(new RegExp(`^${dir}/`), ''); return /^[\w .()&'+-]+(\/[\w .()&'+-]+)*$/.test(s) && !s.includes('..') && kinds.test(s) ? `${dir}/${s}` : null; };
export const IMAGE = /\.(png|jpe?g|webp|gif|avif|svg)$/i, SOUND = /\.(mp3|ogg|wav|m4a)$/i, MOVES = /\.(fbx|glb|bvh|anim)$/i, MODEL = /\.(glb|gltf|vrm|fbx)$/i, STEPS = /\.(fbx|glb|bvh|anim|dfmoves)$/i, TOOL = /\.(glb|gltf|fbx)$/i;

/** one skin of the file -> { id, outfit, look } or an error text. file: the 3D model it is made of, if it is not put together here */
export function readSkin(o) {
  const name = words(o.name, 24, 'My Skin'), bad = []; const pick = (k, v, L) => { if (!isText(v)) return L[0]; const x = v.trim().toLowerCase(); if (L.includes(x)) return x; bad.push(`${k} "${words(v, 20, '')}" is not known. Use one of: ${list(L)}`); return L[0]; };
  const colour = (k, v, d) => { if (v === undefined || v === null || v === '' || v === 'none') return d; if (k === 'skin' && Object.hasOwn(SKINS, v)) return v; if (typeof v === 'string' && COLOR.test(v.trim())) return v.trim(); bad.push(`${k} "${words(v, 20, '?')}" is not a colour. Write it like "#ff8800"${k === 'skin' ? ' or one of: ' + list(Object.keys(SKINS)) : ''}`); return d; };
  const body = /^(f|woman|girl|female)$/i.test(o.body) ? 'f' : 'm', outfit = { name, sex: body, set: 'custom', rarity: rank(o.rarity), how: ['custom'], custom: true, desc: words(o.text, 90, '') };
  if (isText(o.file)) {
    const file = fileAt('skins', o.file, MODEL); if (!file) return { error: `"${name}": file "${words(o.file, 40, '')}" cannot be used. Put a .glb, .vrm or .fbx file into custom/skins and write its name` }; const b = o.bright === undefined ? 1 : +o.bright;
    return { outfit: { ...outfit, file: true }, look: { ...madeLook({ ...PLAIN, body }), custom: true }, file, o: { sex: body, bright: b >= .4 && b <= 3 ? b : 1 }, bad: b >= .4 && b <= 3 ? [] : [`"${name}": bright is a number from 0.4 to 3. 1 is normal`] };
  }
  if (isText(o.copy)) return { error: `"${name}": "copy" does not work any more, because the skins that came with the game are gone. Use a 3D model ("file"), or build it from parts in the Maker` };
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
  const file = isText(o.file) ? fileAt('animations', o.file, STEPS) : null; if (!file) return { error: `${isText(o.file) ? `file "${words(o.file, 60, '')}" cannot be used` : 'an entry has no "file"'}. Put a .glb, .fbx, .bvh or .anim file into custom/animations and write its name` };
  return { file, to: isText(o.for) ? words(o.for, 40, '') : '', clip: isText(o.clip) || Number.isInteger(o.clip) ? o.clip : null };
}
export function readScreen(o) {
  const name = words(o.name, 28, 'My Loading Screen'), image = isText(o.image) ? fileAt('images', o.image, IMAGE) : null; if (!image) return { error: `"${name}": ${isText(o.image) ? `image "${words(o.image, 40, '')}" cannot be used` : 'it has no "image"'}. Put a .png, .jpg or .webp into custom/images and write its name` };
  return { screen: { name, rarity: rank(o.rarity), price: 0, how: ['custom'], custom: true, img: new URL(image.split('/').map(encodeURIComponent).join('/'), HOME).href }, image };
}
/** a pattern for the guns made of a picture */
export function readWrap(o) {
  const name = words(o.name, 24, 'My Wrap'), image = isText(o.image) ? fileAt('images', o.image, IMAGE) : null, k = o.size === undefined ? 1 : +o.size, ok = k >= .2 && k <= 5; if (!image) return { error: `"${name}": ${isText(o.image) ? `image "${words(o.image, 40, '')}" cannot be used` : 'it has no "image"'}. Put a .png, .jpg or .webp into custom/images and write its name` };
  return { wrap: { name, rarity: rank(o.rarity), price: 0, how: ['custom'], custom: true, size: 2 / (ok ? k : 1), img: address(image).href }, image, bad: ok ? [] : [`"${name}": size is a number from 0.2 to 5. 1 is normal, 2 is twice as big`] };
}
/** a song for the lobby */
export function readTrack(o) {
  const name = words(o.name, 28, 'My Music'), file = isText(o.sound) ? fileAt('sounds', o.sound, SOUND) : null, image = isText(o.image) ? fileAt('images', o.image, IMAGE) : null; if (!file) return { error: `"${name}": ${isText(o.sound) ? `sound "${words(o.sound, 40, '')}" cannot be used` : 'it has no "sound"'}. Put an .mp3 into custom/sounds and write its name` };
  return { track: { name, rarity: rank(o.rarity), price: 0, how: ['custom'], custom: true, desc: words(o.text, 90, ''), ...(image ? { cover: address(image).href } : {}) }, file, image, bad: isText(o.image) && !image ? [`"${name}": image "${words(o.image, 40, '')}" cannot be used. Put a .png, .jpg or .webp into custom/images and write its name`] : [] };
}
/** the pictures behind the pages of the menu: page -> one that comes with the game, or a file in custom/images. only the lines that say something */
export function readBackdrops(text, say) {
  const f = FILES.backs, J = text === undefined ? {} : parsed(text, f, say), L = {}; for (const k of PLACES) { const v = J?.[k]; if (!isText(v)) continue; const n = v.trim().toLowerCase(), file = COMES.includes(n) ? n : fileAt('images', v, IMAGE); if (file) L[k] = file; else say(`custom/${f}: the picture "${words(v, 40, '')}" for "${k}" cannot be used. Put a .png, .jpg or .webp into custom/images and write its name, or write one of these: ${list(COMES)}`); } return L;
}
/** a pickaxe or a glider made of one 3D file: { kind, item: for the list of the game, file, o: how it is turned and sized } or an error text */
export function readTool(o) {
  const name = words(o.name, 24, 'My Gear'), bad = [], E = t => ({ error: `"${name}": ${t}` }), kind = isText(o.kind) ? o.kind.trim().toLowerCase() : '', file = isText(o.file) ? fileAt('gear', o.file, TOOL) : null; if (isText(o.file) && /\.dfgear$/i.test(o.file)) return E(`a file of the Maker needs no entry. Call it ${TOOLS.split('/')[1]} and put it into custom/gear`);
  if (!file) return E(`${isText(o.file) ? `file "${words(o.file, 40, '')}" cannot be used` : 'it has no "file"'}. Put a .glb or .fbx file into custom/gear and write its name`); if (!KINDS.includes(kind)) return E('write "kind": "pickaxe" or "kind": "glider"');
  const t = Array.isArray(o.turn) ? o.turn : [o.turn, 0, 0], n = (k, v, a, b, d) => { if (v === undefined || v === null || v === '') return d; if (Number.isFinite(+v) && +v >= a && +v <= b) return +v; bad.push(`${k} is a number from ${a} to ${b}`); return d; }; if (isText(o.hold) && !GRIPS.includes(o.hold)) bad.push(`hold "${words(o.hold, 20, '')}" is not known. Use one of: ${list(GRIPS)}`);
  const g = cleanGear({ name, kind, rarity: rank(o.rarity), by: words(o.by, 90, ''), bright: n('bright', o.bright, .4, 4, 1), o: { yaw: n('turn', t[0], -360, 360, 0), pitch: n('turn', t[1], -360, 360, 0), roll: n('turn', t[2], -360, 360, 0), size: n('size', o.size, .2, 5, 1), lift: n('lift', o.lift, -3, 3, 0), hold: o.hold } });
  return { kind, item: itemOf(g), file, g: { ...g, clip: o.clip === false || isText(o.clip) ? o.clip : undefined }, bad: bad.map(b => `"${name}": ${b}`) };
}
const itemOf = (g, mine) => ({ name: g.name, model: '', rarity: g.rarity, price: 0, how: ['custom'], custom: true, ...(g.by ? { desc: g.by } : {}), ...(mine ? { mine: true } : {}) });
/** a map: a finished file of the Maker { pack }, or a ground and buildings { plan, need: files that have to be there, image } */
export function readMap(o) {
  const name = words(o.name, 24, 'My Map'), bad = [], E = t => ({ error: `"${name}": ${t}` }), whole = isText(o.file) ? o.file : isText(o.ground) && /\./.test(o.ground) ? o.ground : null, many = v => Array.isArray(v) ? v : isText(v) ? v.split(',') : [];
  const modes = []; for (const m of many(o.modes)) { const k = String(m).trim().toLowerCase(), id = SAME[k] || k; if (Object.hasOwn(PLAY, id)) modes.push(id); else bad.push(`mode "${words(m, 20, '?')}" is not known. Use: ${list(Object.keys(PLAY).map(k => k === 'arena' ? '1v1' : k === 'redblue' ? 'red vs blue' : k))}`); } const own = o.name !== undefined || modes.length;
  if (whole && PACK.test(whole)) { const file = fileAt('maps', whole, PACK); return file ? { pack: file, name: isText(o.name) ? name : null, modes } : E(`file "${words(whole, 40, '')}" cannot be used. Put the .dfmap file into custom/maps and write its name`); }
  const file = whole ? fileAt('maps', whole, GROUND) : null; if (whole && !file) return E(`"${words(whole, 40, '')}" cannot be used as a ground. Put a .glb, .obj, .txt or .dfmap file into custom/maps and write its name`); const kind = file ? 'file' : isText(o.ground) ? o.ground.trim().toLowerCase() : 'flat'; if (!['flat', 'hills', 'file'].includes(kind)) bad.push(`ground "${words(o.ground, 20, '')}" is not known. Use "flat", "hills" or the name of a file in custom/maps`);
  if (o.size !== undefined && !(+o.size >= SMALL && +o.size <= LARGE)) bad.push(`size is how many metres the map is wide, from ${SMALL} to ${LARGE}`); if (isText(o.look) && !Object.hasOwn(SKIES, o.look)) bad.push(`look "${words(o.look, 20, '')}" is not known. Use one of: ${list(Object.keys(SKIES))}`);
  const things = []; for (const b of many(o.buildings)) { const t = isText(b) ? { file: b, count: 1 } : b; if (!t || typeof t !== 'object') continue; const f = isText(t.file) ? fileAt('buildings', t.file, BUILDING) : null; if (!f) { bad.push(`building "${words(t.file, 40, '?')}" cannot be used. Put a .glb or .obj file into custom/buildings and write its name`); continue; } const at = Array.isArray(t.at) ? typeof t.at[0] === 'number' ? [t.at] : t.at : []; if (at.some(p => !Array.isArray(p) || !(Math.abs(+p[0]) <= 500 && Math.abs(+p[1]) <= 500))) bad.push(`building "${words(t.file, 40, '')}": a place is [metres to the east, metres to the south, degrees], for example [20, -35, 90]`); things.push({ file: f, at, count: t.count ?? (at.length ? 0 : 1), scale: t.scale }); }
  if (!file && !things.length && !isText(o.ground)) return E('it needs a "ground" (a file in custom/maps, "flat" or "hills") or "buildings"'); const marks = []; for (const [k, v] of [['place', o.places], ['spawn', o.spawns], ['chest', o.chests], ['pad', o.pads], ['van', o.vans]]) for (const p of Array.isArray(v) ? v : []) if (Array.isArray(p)) marks.push(typeof p[0] === 'string' ? [k, p[1], p[2], p[3], p[0]] : [k, p[0], p[1], p[2], typeof p[3] === 'string' ? p[3] : '']);
  const image = isText(o.image) ? fileAt('images', o.image, IMAGE) : null; if (isText(o.image) && !image) bad.push(`image "${words(o.image, 40, '')}" cannot be used. Put a .png, .jpg or .webp into custom/images and write its name`); void own;
  return { plan: cleanPlan({ ...o, name, modes, things, marks, ground: { kind: kind === 'hills' ? 'hills' : file ? 'file' : 'flat', file, high: o.high, seed: o.seed } }), need: [...new Set([file, ...things.map(t => t.file)].filter(Boolean))], ground: file, image, bad: bad.map(b => `"${name}": ${b}`) };
}
/** a file as it is written, or null when there is a typing mistake in it */
function parsed(text, file, say) { try { return typeof text === 'string' ? JSON.parse(text) : text ?? {}; } catch { say(`custom/${file} has a typing mistake, so nothing in it is used. Look at line ${lineOf(String(text))} and the end of the line above it: a comma, a quote or a bracket is missing or too much`); return null; } }
/** gives everything its place in the shop, the battle pass and the cups (stock.js). again whenever there is more or less of it than before */
let shopText; export function restall(text = shopText) { shopText = text; const file = FILES.shop, say = t => problems.push(t); problems = problems.filter(p => !p.startsWith('custom/' + file)); return stock(parsed(text, file, say), t => say(`custom/${file}: ${t}`)); }
/** everything that is switched on in one file: [[id, entry], ...]. what is off is not looked at */
function entries(text, file, key, say) {
  const J = parsed(text, file, say); if (J === null) return [[], {}];
  if (!Array.isArray(J?.[key])) { say(`custom/${file} has no list called "${key}"`); return [[], {}]; } const seen = new Set(), out = [];
  for (const o of J[key]) { if (!o || typeof o !== 'object' || o.on !== true) continue; if (out.length >= MOST) { say(`custom/${file}: only the first ${MOST} are used`); break; } let id = 'my-' + String(o.id || o.name || '').toLowerCase().replace(/^my[- ]/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28); if (id === 'my-') { say(`custom/${file}: an entry has no "id"`); continue; } if (seen.has(id)) { say(`custom/${file}: the id "${id}" is there twice, only the first one is used`); continue; } seen.add(id); out.push([id, o]); }
  return [out, J];
}
/** animations have no names of their own, the file is enough: "run.glb" in the list means the same as { "on": true, "file": "run.glb" } */
function stepsOf(text, say) {
  const f = FILES.animations; const J = parsed(text, f, say); if (J === null) return []; if (!Array.isArray(J?.animations)) { say(`custom/${f} has no list called "animations"`); return []; }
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
  problems = []; const say = t => { if (problems.length < 40) problems.push(t); }, todo = { emotes: [], skins: [], files: [], steps: [], maps: [], gear: [], music: [] }; hints = []; clearMaps();
  for (const D of [OUTFITS, LOOKS, EMOTES, LOADINGS, PICKAXES, GLIDERS, WRAPS, MUSIC]) for (const k in D) if (D[k].custom) delete D[k]; for (const k in GEAR) delete GEAR[k]; for (const k in made) delete made[k]; setStandard(null);
  const each = (file, key, read, put) => { const [L, J] = entries(T[file] ?? `{"${key}":[]}`, file, key, say); for (const [id, o] of L) { const r = read(o); if (r.error) { say(`custom/${file}, ${r.error}`); continue; } for (const b of r.bad || []) say(`custom/${file}, ${b}`); put(id, r); } return J; };
  each(FILES.skins, 'skins', readSkin, (id, r) => { OUTFITS[id] = r.outfit; LOOKS[id] = r.look; if (r.file) { todo.skins.push([id, r]); todo.files.push([r.file, () => { delete OUTFITS[id]; delete LOOKS[id]; }, t => { r.tag = t; }]); } });
  toolFiles.clear(); each(FILES.gear, 'gear', readTool, (id, r) => { toolFiles.add(r.file); KIT[r.kind][id] = { ...r.item, model: 'x:' + id }; todo.gear.push([id, r]); todo.files.push([r.file, () => { delete KIT[r.kind][id]; }]); });
  each(FILES.emotes, 'emotes', readEmote, (id, r) => { EMOTES[id] = { ...r.emote, clip: id }; made[id] = { dur: r.dur || (r.o.to > r.o.from ? (r.o.to - r.o.from) / r.o.speed : 4) }; todo.emotes.push([id, r]); if (r.file) todo.files.push([r.file, () => { delete EMOTES[id]; delete made[id]; }]); if (r.sound) { EMOTES[id].snd = id; todo.files.push([r.sound, () => { if (EMOTES[id]) EMOTES[id].snd = null; }]); } });
  { const L = T[FILES.animations] === undefined ? [] : stepsOf(T[FILES.animations], say); todo.steps = L.filter(s => s.file !== ALL || !s.off); if (!L.some(s => s.file === ALL)) todo.steps.push({ file: ALL, to: '', clip: null, auto: true }); }   // it comes last: files with one movement go before it
  for (const s of todo.steps) todo.files.push([s.file, () => { s.gone = true; }, t => { s.tag = t; if (s.auto && t[1] && t[1] * 1048576 < 400) s.gone = true; }, s.auto]);
  { const M = each(FILES.maps, 'maps', readMap, (id, r) => { todo.maps.push([id, r]); }); if (!todo.maps.some(([, r]) => r.pack === MAP)) todo.maps.push(['my-map', { pack: MAP, modes: [], auto: true }]); if (isText(M.everybody)) todo.everywhere = M.everybody.trim(); }
  for (const [id, r] of todo.maps) if (r.plan) { todo.files.push([r.ground, () => { r.gone = true; }], ...r.need.filter(f => f !== r.ground).map(f => [f, () => { r.plan.things = r.plan.things.filter(t => t.file !== f); }])); if (r.image) todo.files.push([r.image, () => { r.image = null; }]); void id; } todo.files = todo.files.filter(f => f[0]);
  each(FILES.wraps, 'wraps', readWrap, (id, r) => { WRAPS[id] = r.wrap; todo.files.push([r.image, () => { delete WRAPS[id]; }]); });
  each(FILES.music, 'music', readTrack, (id, r) => { MUSIC[id] = r.track; todo.music.push([id, r]); todo.files.push([r.file, () => { delete MUSIC[id]; }]); if (r.image) todo.files.push([r.image, () => { delete r.track.cover; }]); });
  const J = each(FILES.screens, 'screens', readScreen, (id, r) => { LOADINGS[id] = r.screen; todo.files.push([r.image, () => { delete LOADINGS[id]; }]); });
  if (isText(J.everybody)) { const v = J.everybody.trim(), id = [v, 'my-' + v.replace(/^my[- ]/, '')].find(k => Object.hasOwn(LOADINGS, k)); if (id) todo.standard = id; else say(`custom/${FILES.screens}: "everybody" names the screen "${words(v, 28, '')}", but there is none with that id switched on`); }
  { const f = FILES.token; setToken(T[f] === undefined ? null : parsed(T[f], f, say), t => say(`custom/${f}: ${t}`)); }
  { const B = readBackdrops(T[FILES.backs], say), use = {}; for (const k in B) { use[k] = COMES.includes(B[k]) ? B[k] : address(B[k]).href; if (use[k] !== B[k]) todo.files.push([B[k], () => { delete use[k]; setBackdrops(use); }]); } setBackdrops(use); }
  restall(T[FILES.shop] ?? null); return todo;
}
/** some bytes out of the middle of a file. a page that cannot do that sends all of it */
async function piece(f, from, n) { const q = await fetch(address(f), { headers: { Range: `bytes=${from}-${from + n - 1}` }, cache: 'no-cache' }); if (q.status === 404) throw new Error('gone'); if (!q.ok) throw new Error('HTTP ' + q.status); const b = new Uint8Array(await q.arrayBuffer()); return q.status === 206 ? b : b.slice(from, from + n); }
/** the finished file with pickaxes and gliders: what is in it. each one is loaded when somebody has it in their hands for the first time. bare: only the names */
async function ownTools(bare) {
  const put = (H, part, mine) => { for (const { data, ...g } of H.gear) { const D = KIT[g.kind], id = g.id; if (D[id] && !mine) { problems.push(`custom/${TOOLS}: "${id}" is in custom/${FILES.gear} already, so this one is not used`); continue; } for (const k of KINDS) delete KIT[k][id]; D[id] = { ...itemOf(g, mine), model: 'x:' + id }; if (!bare) addGear('x:' + id, PLAINLY[g.kind], async () => buildGear(openModel(await part(H.start + data[0], data[1])), g), e => broken(e, mine ? `${g.name} (only in this browser)` : TOOLS)); } };
  try { if (NODE) { const H = headOfGear(await bytes(TOOLS)); if (!H.empty) put(H); } else { let H = headOfGear(await piece(TOOLS, 0, 65536)); if (H.need) H = headOfGear(await piece(TOOLS, 0, H.need)); if (H.need) throw new Error('it is cut off. Upload it again'); if (!H.empty) put(H, (at, n) => piece(TOOLS, at, n)); } } catch (e) { if (e.message !== 'gone') problems.push(`custom/${TOOLS} cannot be used: ${e.message}`); }
  if (!bare) pageTools = KINDS.flatMap(kind => Object.keys(KIT[kind]).filter(id => KIT[kind][id].custom).map(id => ({ id, kind, name: KIT[kind][id].name })));
  // what somebody tries on in their own browser comes last and goes before everything else
  if (!bare && !NODE && globalThis.indexedDB) try { const b = await (await import('./keep.js')).kept('gear'), H = b && headOfGear(b); if (H?.gear.length) put(H, async (at, n) => b.slice(at, at + n), true); } catch (e) { console.warn('own gear', e); }
}
/** the beginning of a finished map: what it is called, what can be played on it and its picture. everything else is loaded when somebody plays it */
async function ownFile([id, r]) {
  if (!r.pack) return; try {
    let b, H; if (NODE) { b = await bytes(r.pack); H = headOf(b); } else { b = await piece(r.pack, 0, 131072); H = headOf(b); if (H.need > b.length) { b = await piece(r.pack, 0, H.need); H = headOf(b); } }
    if (H.empty) return; if (!H.plan) throw new Error('it is damaged. Save it again in the Maker'); if (LAND.test(H.plan.ground.file || '')) throw new Error('its ground is made of squares for testing, those only work in the Maker'); r.plan = H.plan; if (r.name) r.plan.name = r.name; if (r.modes.length) r.plan.modes = r.modes; if (H.pic && !NODE && globalThis.document) r.shown = URL.createObjectURL(new Blob([b.subarray(H.start + H.pic[0], H.start + H.pic[0] + H.pic[1])], { type: 'image/webp' })); let all = null, t = 0; r.get = async f => { clearTimeout(t); all ??= bytes(r.pack); try { const w = await all; return fileIn(w, headOf(w), f); } finally { t = setTimeout(() => { all = null; }, 9000); t.unref?.(); } };
  } catch (e) { if (e.message !== 'gone' || !r.auto) problems.push(e.message === 'gone' ? missing(r.pack) : `custom/${r.pack} cannot be used: ${e.message}`); } void id;
}
function putMap(id, r) { for (const f of [r.pack, ...(r.need || [])]) if (f) mapFiles.add(f); if (!r.plan || r.gone) return; addMap(id, r.plan, r.get || bytes, r.shown || (r.image ? address(r.image).href : null)); if (r.plan.everywhere) everywhere(id); }
function allOver(v) { const id = [v, 'my-' + v.toLowerCase().replace(/^my[- ]/, '').replace(/[^a-z0-9]+/g, '-')].find(k => Object.hasOwn(MAPS, k)); if (id) everywhere(id); else problems.push(`custom/${FILES.maps}: "everybody" names the map "${words(v, 28, '')}", but there is none with that id switched on`); }
const address = f => new URL(f.split('/').map(encodeURIComponent).join('/'), HOME);
async function movesOf(f) { return (await import('./files3d.js')).fetchMoves(address(f)); }
/** a file of the folder as it is */
export const fileOf = f => bytes(f);
/** every file that a map uses: what lies in custom/maps and is not in here is not in the game */
export const mapFiles = new Set();
async function bytes(f) { if (NODE) { const { readFile } = await import('node:fs/promises'); let b; try { b = await readFile(new URL(f.split('/').map(encodeURIComponent).join('/'), HOME)); } catch { throw new Error('gone'); } return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } const q = await fetch(address(f)); if (!q.ok) throw new Error('gone'); return q.arrayBuffer(); }
async function textOf(f) { if (NODE) { try { return await (await import('node:fs/promises')).readFile(new URL(f, HOME), 'utf8'); } catch { return undefined; } } const r = await fetch(new URL(f, HOME), { cache: 'no-cache' }); if (r.status === 404) return undefined; if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }
const missing = f => `custom/${f} is not there. Check the name: capital letters count, and it must be exactly the same`;

/** reads the folder. bare: only names and lengths, for a server or a match worker */
export async function loadCustom(bare = false) {
  const T = {}, late = []; await Promise.all(Object.values(FILES).map(async f => { try { T[f] = await textOf(f); } catch (e) { late.push(`custom/${f} could not be loaded: ${e.message}`); } })); const todo = readCustom(T); problems.push(...late); const maps = Promise.all([ownTools(bare), ...todo.maps.map(ownFile)]); if (bare || NODE) { await maps; for (const [id, r] of todo.maps) putMap(id, r); if (todo.everywhere) allOver(todo.everywhere); setStandard(todo.standard); restall(); return; }
  await Promise.all(todo.files.map(async ([f, gone, tag, maybe]) => { let ok = false; try { const q = await fetch(address(f), { method: 'HEAD', ...(tag ? { cache: 'no-cache' } : {}) }), mb = +q.headers.get('content-length') / 1048576; ok = q.ok; tag?.([q.headers.get('etag') || q.headers.get('last-modified') || '', mb]); if (ok && mb > 4 && (/^(skins|gear)/.test(f) || /\.(fbx|bvh)$/i.test(f)) && (MODEL.test(f) || MOVES.test(f))) hints.push(`custom/${f} is ${Math.round(mb)} MB, and every player has to load ${f.startsWith('skins') && /\.glb$/i.test(f) ? 'about half of it' : 'it'}. ${f.startsWith('animations') ? 'Save it as .glb, then the game only loads the part it needs' : `Pick it here under ${f.startsWith('skins') ? 'Skin' : f.startsWith('gear') ? 'Pickaxes & gliders' : 'Emote'}, save the small file and use that one instead`}`); } catch { /* offline */ } if (!ok) { gone(); if (!maybe) problems.push(missing(f)); } })); setStandard(todo.standard); await maps; for (const [id, r] of todo.maps) putMap(id, r); if (todo.everywhere) allOver(todo.everywhere); pageTools = pageTools.filter(t => KIT[t.kind][t.id]); steps = todo.steps.filter(s => !s.gone); stepFiles = steps.map(s => s.file); restall();
  for (const [id, r] of todo.gear) if (KIT[r.kind][id] && !KIT[r.kind][id].mine) addGear('x:' + id, PLAINLY[r.kind], async () => { const [{ gearFrom }, buf] = await Promise.all([import('./gearfile.js'), bytes(r.file)]), q = await gearFrom(buf, r.file, r.g, { dir: new URL('./', address(r.file)).href }); if (q.by && !r.g.by) KIT[r.kind][id].desc = q.by; return buildGear(q.M, { ...r.g, at: q.at, grip: q.grip }); }, e => broken(e, r.file));
  if (todo.music.length) { const { OWN } = await import('./audio.js'); for (const [id, r] of todo.music) OWN['track_' + id] = address(r.file).href; }
  if (todo.emotes.length) { const { OWN } = await import('./audio.js'); for (const [id, r] of todo.emotes) if (EMOTES[id]?.snd === id) OWN[id] = address(r.sound).href; moving = todo.emotes.filter(e => EMOTES[e[0]]); for (const [id, r] of moving) if (r.file) EMOTES[id].clip = 'twist'; } for (const [id, r] of todo.skins) if (LOOKS[id]) fromFile(id, r);
}
let moving = [], steps = [], line = Promise.resolve();
/** the animation files that are in use, and whether running ahead looks like sprinting with them */
export let stepFiles = [], ahead = true;
/** the page's own movements (custom/animations.json): from now on the game has them instead of its own, for everybody. call it when the animations of the game are there and before moves.js puts its set together. say(i, n): how far it is. what was made out of the files stays in this browser until one of them changes, so only the first visit has to wait. @returns { slot: file name } */
export async function loadSteps(say) {
  const L = steps; steps = []; ahead = true; if (!L.length) return {}; const [{ SLOTS, assign, gunOf, settle, standard }, { isSet, keepPage, keptPage, readSet }, { readFile, retarget }, { fetchMoves }, { sift }] = await Promise.all([import('./moves.js'), import('./testset.js'), import('./retarget.js'), import('./files3d.js'), import('./sift.js')]);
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
        const q = { files: { m: {}, f: {} }, names: {} }; for (const [at, id] of hits) { if (have(s, id)) continue; const C = retarget({ root: d.root, clip: at >= 0 ? d.clips[at] : d.clip }, { move: SLOTS.find(q => q.id === id).air ? 'air' : 'ground', gun: gunOf(id) }); for (const x of 'mf') q.files[x][id] = settle(id, C[x], x); } if (!to) for (const n of sift(q)) tell(s, n); add(s, q);
      } catch (e) { whole = false; notes.push(e.message === 'gone' ? missing(s.file) : e.name === 'AbortError' ? `custom/${s.file} took too long to load` : `custom/${s.file} cannot be used: ${e.message}`); } finally { clearTimeout(t); }
    }
    if (whole && tagged) keepPage(key, set, notes).catch(e => console.warn(e));
  }
  for (const n of notes) if (problems.length < 40) problems.push(n); standard(set.files); ahead = set.dash !== false && !(set.names.jog_n && !set.names.sprint); return set.names;
}
/** goes up when files are turned into moves in another way than before */
const KIND = 3;
const broken = (e, f) => { problems.push(e.message === 'gone' ? missing(f) : `custom/${f} cannot be used: ${e.message}`); console.warn(problems.at(-1)); };
/** what a file is, whatever the page says about its age: on GitHub Pages every file is a new one after every change of anything. its length and a little of its beginning, its middle and its end */
const prints = new Map(), printOf = r => { const tag = JSON.stringify(r.tag), key = r.file + tag; let p = prints.get(key); if (!p) prints.set(key, p = (async () => {
  const { keep, kept } = await import('./keep.js'), k = await kept('print ' + r.file); if (k?.tag === tag) return k.print; const some = async a => { const q = await fetch(address(r.file), { headers: { Range: `bytes=${a}-${a + 8191}` }, cache: 'no-cache' }), n = +/\/(\d+)$/.exec(q.headers.get('content-range') || '')?.[1]; if (q.status !== 206 || !n) { q.body?.cancel(); throw new Error('no parts'); } return [new Uint8Array(await q.arrayBuffer()), n]; };
  try { const [b, n] = await some(0), L = [b, ...(await Promise.all([n >> 1, Math.max(0, n - 8192)].map(some))).map(x => x[0])]; let h = 2166136261; for (const x of L) for (const c of x) h = Math.imul(h ^ c, 16777619) >>> 0; const print = `${n}-${h.toString(36)}`; keep('print ' + r.file, { tag, print }).catch(() => {}); return print; } catch { return tag; }
})()); return p; };
/** goes up when skins are made out of files in another way than before */
const CUT = 2, markOf = async r => `${CUT} ${r.o?.sex || ''} ${await printOf(r)}`, worth = r => !!r.tag?.[0] && r.tag[1] > 1.2;
/** the model of a skin: the small copy this browser made of it the last time, if the file on the page is still the same, or the part of the file that is needed */
async function bodyOf(r, fresh) {
  if (worth(r) && !fresh) { const k = await (await import('./keep.js')).kept('skin ' + r.file); if (k && k.mark === await markOf(r)) { r.kept = true; return k.bytes; } } r.kept = false; if (!/\.glb$/i.test(r.file)) return bytes(r.file); return (await import('./files3d.js')).fetchBody(address(r.file), { cache: 'no-cache' });
}
let away = Promise.resolve();
/** keeps the small copy, one at a time and never while somebody plays. a skin of ten megabytes is half a megabyte afterwards, and is ready ten times as fast */
function putAway(r, suit) { if (r.put) return; r.put = true; away = away.then(async () => { do await new Promise(y => setTimeout(y, 1500)); while (globalThis.DRIFTFALL?.game); try { const [{ packSkin }, { keep }] = await Promise.all([import('./skinfile.js'), import('./keep.js')]); await keep('skin ' + r.file, { mark: await markOf(r), bytes: await packSkin(suit, r.file) }); } catch (e) { console.warn('skin not kept:', e.message); } }); }
/** a skin made of a 3D file. it is loaded when somebody puts it on for the first time, one file after the other, and everybody who wears it changes as soon as it is there */
function fromFile(id, r) {
  const L = LOOKS[id], who = new Set(); let job = null; L.state = 'new';
  L.load = () => { if (!job) { L.state = 'loading'; job = line = line.then(async () => { try { const read = async fresh => { const [{ readSkinFile }, buf] = await Promise.all([import('./skinfile.js'), bodyOf(r, fresh)]); return readSkinFile(buf, r.file, { ...r.o, dir: new URL('./', address(r.file)).href }); }; L.suit = await read().catch(e => { if (!r.kept) throw e; return read(true); }); L.state = 'ready'; for (const c of who) c.suit(L.suit); if (worth(r) && !r.kept) putAway(r, L.suit); } catch (e) { L.state = 'broken'; broken(e, r.file); } who.clear(); }); } return job; };
  // its little pictures stay in this browser as well: a wardrobe with fifty skins is there at once the next time
  const pic = k => `pic ${k} ${id} ${r.file}`, mark = async () => `${await markOf(r)} ${r.o?.bright ?? 1}`; if (r.tag?.[0]) { L.seen = async k => { const q = await (await import('./keep.js')).kept(pic(k)); return q && q.mark === await mark() ? q.url : null; }; L.show = async (k, url) => { try { await (await import('./keep.js')).keep(pic(k), { mark: await mark(), url }); } catch { /* no room: the picture is taken again */ } }; }
  L.drop = () => { const S = L.suit; if (!S) return; L.suit = job = null; L.state = 'new'; for (const g of [S.near, S.far, S.small, S.plainly]) g.dispose(); for (const m of S.materials) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); } };
  L.dress = c => { if (L.suit) c.suit(L.suit); else if (L.state !== 'broken') { who.add(c); L.load(); } };
}
/** waits for the skins that somebody has just put on, but not longer than that many milliseconds: whoever comes later changes clothes during the match */
export const skinsReady = (ms = 8000) => Promise.race([Promise.all(Object.values(LOOKS).filter(l => l.state === 'loading').map(l => l.load())), new Promise(r => setTimeout(r, ms))]);
/** forgets loaded skins that nobody in this match wears until only so many are left: with a big wardrobe a small computer would run out of memory after some matches */
export function spareSkins(worn, most) { const L = Object.entries(LOOKS).filter(([, l]) => l.suit && l.drop); let n = L.length; for (const [k, l] of L) if (n > most && !worn.has(k) && !(l.suit.users > 0)) { l.drop(); n--; } }
/** loads every skin file that nobody wears yet, to see whether they are all right */
export const loadSkins = () => Promise.all(Object.values(LOOKS).filter(l => l.custom && l.load).map(l => l.load()));
/** the moves of the emotes, once the game's own animations are there. what cannot be read is taken out again. later: called when the files are there; without it, it waits for them. until then an emote from a file shows a dance of the game */
export async function loadMoves(later) {
  if (!moving.length) return; const [{ medley, readFile, retarget }, { anims }] = await Promise.all([import('./retarget.js'), import('./assets.js')]), L = moving; moving = [];
  const one = async ([id, r]) => { try { const C = r.moves ? medley(r.moves, r.o) : retarget(await readFile(await movesOf(r.file), r.file), r.o); for (const s of ['m', 'f']) anims[s].clips[id] = { ...C[s], loop: r.o.loop }; EMOTES[id].clip = id; if (!r.o.loop && r.dur && Math.abs(r.dur - C.m.dur) > .5) problems.push(`custom/${FILES.emotes}, "${EMOTES[id].name}": write "seconds": ${C.m.dur.toFixed(1)}, that is how long it lasts`); } catch (e) { delete EMOTES[id]; delete made[id]; broken(e, r.file || FILES.emotes); restall(); } };
  for (const e of L) if (e[1].moves) await one(e); const rest = (async () => { for (const e of L) if (!e[1].moves) await one(e); later?.(); })(); if (!later) await rest;
}
