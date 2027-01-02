// The test version (?test): a set of movements and a character that whoever tests has picked on test.html. If they want, the normal game uses it as well.
// Everything stays in this browser: nothing is uploaded, nothing gets into the save, and everybody else sees the normal character.
import { OUTFITS } from './config.js';
import { LOOKS } from './models/people.js';
import { PLAIN, madeLook } from './models/made.js';
import { STYLE } from './animation.js';
import { SLOTS, install } from './moves.js';
import { readSkinFile } from './skinfile.js';

const MAGIC = 'DFMOVES1', CORE = /^(root|pelvis|spine_0\d|neck_01|Head|(clavicle|upperarm|lowerarm|hand|thigh|calf|foot|ball)_[lr])$/, enc = new TextEncoder(), dec = new TextDecoder();
export const SKIN = 'test-skin', MOST = 12;

/** a set = { files: { m: { slot: clip }, f: {...} }, names: { slot: file name }, skins: [{ sex, name, bytes, own: it came as a file of its own, from: which file }], at: the one that is worn or -1, dash: running ahead looks like sprinting, keep: the slots that are only for whoever has the files } -> one small file */
export function packSet(set) {
  const parts = [], J = { v: 1, names: set.names || {}, clips: [], skins: [], at: set.at ?? -1, dash: set.dash !== false, ...(set.keep?.length ? { keep: set.keep } : {}) }; let at = 0; const put = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), o = at; parts.push([o, b]); at += b.length + 3 & ~3; return o; }, short = v => Int16Array.from(v, x => Math.round(Math.max(-1, Math.min(1, x)) * 32767));
  for (const sex of ['m', 'f']) for (const id in set.files[sex] || {}) { const c = set.files[sex][id], b = []; for (const k in c.rot) { if (!CORE.test(k)) continue; const v = c.rot[k]; let still = true; for (let i = 4; i < v.length && still; i++) if (Math.abs(v[i] - v[i % 4]) > 2e-4) still = false; b.push([k, put(short(still ? v.subarray(0, 4) : v)), still ? 1 : 0]); } J.clips.push({ sex, id, dur: c.dur, frames: c.frames, loop: c.loop, speed: c.speed, dir: c.dir, beat: c.beat, p: put(new Float32Array(c.pelvis)), b, ...(c.gun ? { g: put(new Float32Array(c.gun)), mag: c.mag } : {}) }); }
  for (const s of set.skins || []) J.skins.push({ sex: s.sex, name: s.name, at: put(new Uint8Array(s.bytes)), size: s.bytes.byteLength, own: !!s.own, from: s.from || '' }); const head = enc.encode(JSON.stringify(J)), start = 12 + head.length + 3 & ~3, out = new Uint8Array(start + at); out.set(enc.encode(MAGIC)); new DataView(out.buffer).setUint32(8, head.length, true); out.set(head, 12); for (const [o, b] of parts) out.set(b, start + o); return out;
}
/** the character of a set that is worn */
export const chosen = set => set?.skins[set.at] || null;
export const isSet = buf => buf.byteLength > 12 && dec.decode(new Uint8Array(buf, 0, 8)) === MAGIC;
/** odd: a list for the movements that are broken, [name, why]. without it one broken movement is a reason to refuse the file */
export function readSet(buf, odd) {
  const wrong = () => { throw new Error('this file is damaged'); }; if (!isSet(buf)) wrong(); const size = new DataView(buf).getUint32(8, true), start = 12 + size + 3 & ~3; if (start > buf.byteLength) wrong(); let J; try { J = JSON.parse(dec.decode(new Uint8Array(buf, 12, size))); } catch { wrong(); } if (J?.v !== 1 || !Array.isArray(J.clips)) wrong();
  const cut = (T, at, n) => { const o = start + at, b = n * T.BYTES_PER_ELEMENT; if (!(Number.isInteger(at) && at >= 0 && n > 0 && o + b <= buf.byteLength)) wrong(); return new T(buf.slice(o, o + b)); }, set = { files: { m: {}, f: {} }, names: {}, skins: [], at: -1, dash: J.dash !== false, keep: Array.isArray(J.keep) ? J.keep.filter(k => typeof k === 'string') : [] };
  const one = c => { if (/^(slide|roll|fall|jump_fall)$/.test(c.id)) return; /* these movements are not in the game any more */ if (c.id === 'crawl') { c.id = 'crawl_n'; if (J.names?.crawl) J.names.crawl_n ??= J.names.crawl; }   /* files from before 4.5 had one crawl */ const S = SLOTS.find(s => s.id === c.id); if (!S || !/^[mf]$/.test(c.sex) || !(c.frames > 1 && c.frames < 20000 && c.dur > 0) || !Array.isArray(c.b) || S.kind === 'cycle' && !(c.speed > 0)) wrong(); const rot = {}; for (const [k, at, still] of c.b) { if (!CORE.test(k)) wrong(); rot[k] = Float32Array.from(cut(Int16Array, at, still ? 4 : c.frames * 4), v => v / 32767); } set.files[c.sex][c.id] = { dur: c.dur, frames: c.frames, loop: !!c.loop, times: Float32Array.from({ length: c.frames }, (_, i) => i / (c.frames - 1) * c.dur), rot, pelvis: cut(Float32Array, c.p, c.frames * 3), own: true, ...(c.g !== undefined ? { gun: cut(Float32Array, c.g, c.frames * 9), mag: Array.isArray(c.mag) && c.mag.length === 3 && c.mag.every(Number.isFinite) ? c.mag : null } : {}), ...(c.speed > 0 ? { speed: c.speed, dir: +c.dir || 0, beat: +c.beat || 0 } : {}) }; if (typeof J.names?.[c.id] === 'string') set.names[c.id] = J.names[c.id].slice(0, 80); };
  const lame = new Set(); for (const c of J.clips) try { one(c); } catch (e) { if (!odd) throw e; lame.add(String(c?.id).slice(0, 30)); } for (const id of lame) { const S = SLOTS.find(s => s.id === id); odd.push([S?.name || id, S ? 'it is damaged' : 'the game has no movement with this name']); delete set.files.m[id]; delete set.files.f[id]; delete set.names[id]; }
  const L = Array.isArray(J.skins) ? J.skins.slice(0, MOST) : J.skin ? [J.skin] : [];   // earlier files had room for one
  for (const s of L) try { set.skins.push({ sex: s.sex === 'f' ? 'f' : 'm', name: String(s.name || '').slice(0, 40), bytes: cut(Uint8Array, s.at, s.size).buffer, own: !!s.own, from: String(s.from || '').slice(0, 120) }); } catch (e) { if (!odd) throw e; odd.push([String(s?.name || 'A character').slice(0, 40), 'it is damaged']); } set.at = Array.isArray(J.skins) ? Number.isInteger(J.at) && J.at >= 0 && J.at < set.skins.length ? J.at : -1 : set.skins.length - 1; return set;
}

// ---------------------------------------------------------------- kept in this browser
const open = () => new Promise((y, n) => { const q = indexedDB.open('driftfall-test', 1); q.onupgradeneeded = () => q.result.createObjectStore('set'); q.onsuccess = () => y(q.result); q.onerror = () => n(q.error); });
async function store(mode, f) { const db = await open(); try { return await new Promise((y, n) => { const t = db.transaction('set', mode), q = f(t.objectStore('set')); t.oncomplete = () => y(q.result); t.onerror = t.onabort = () => n(t.error); }); } finally { db.close(); } }
export const keepSet = set => store('readwrite', s => s.put(packSet(set).buffer, 'one')), dropSet = () => store('readwrite', s => s.delete('one'));
export async function keptSet() { try { const b = await store('readonly', s => s.get('one')); return b ? readSet(b) : null; } catch (e) { console.warn('test set:', e); return null; } }

/** the movements of the page (custom.js: loadSteps), ready made. key: which files they were made of, notes: what there was to tell about them */
export const keepPage = (key, set, notes = []) => store('readwrite', s => s.put({ key, bytes: packSet(set).buffer, notes }, 'page'));
export async function keptPage(key) { try { const p = await store('readonly', s => s.get('page')); return p?.key === key ? { ...readSet(p.bytes), notes: p.notes || [] } : null; } catch (e) { console.warn('own animations:', e); return null; } }

/** the character of a set as something that can be worn. it is not on any list, so it never gets into the locker or the save */
export async function wearable(skin) {
  const suit = await readSkinFile(skin.bytes.slice(0), 'test.glb', { sex: skin.sex }), put = (D, v) => Object.defineProperty(D, SKIN, { value: v, configurable: true, enumerable: false });
  put(OUTFITS, { name: skin.name || 'Test character', sex: skin.sex, set: 'custom', rarity: 3, how: ['custom'], custom: true, desc: '' }); put(LOOKS, { ...madeLook({ ...PLAIN, body: skin.sex }), custom: true, dress: c => c.suit(suit) }); return suit;
}
/** should the normal game use the set as well? the game looks at this before it loads anything of it (main.js) */
export const setMine = on => { try { on ? localStorage.setItem('driftfall.mine', '1') : localStorage.removeItem('driftfall.mine'); } catch { /* storage is blocked: then only the test version has it */ } }, isMine = () => { try { return localStorage.getItem('driftfall.mine') === '1'; } catch { return false; } };
/** puts the kept set on */
async function putOn(app) { const set = await keptSet(), skin = chosen(set); if (Object.keys(set?.files.m || {}).length) install(set.files); if (set) STYLE.dash = set.dash !== false; if (skin) try { await wearable(skin); STYLE.skin = SKIN; } catch (e) { console.warn(e); app.net.say('Your character cannot be used: ' + e.message); } return set; }
/** a line at the edge of the screen: what is on, the way to the files, and a button for the next character */
function bar(app, title, set) {
  const el = document.createElement('div'), b = document.createElement('b'), i = document.createElement('span'), a = document.createElement('a'), c = document.createElement('button'), label = () => { c.textContent = `Character: ${chosen(set)?.name || 'normal'}`; }; el.className = 'testing'; b.textContent = title; a.href = 'test.html'; a.textContent = 'Files'; el.append(b, i, a); if (set?.skins.length) { label(); STYLE.off = () => { set.at = -1; label(); keepSet(set).catch(e => console.warn(e)); }; c.title = 'The next one'; c.onclick = async () => { if (app.game) { app.note('You can change the character in the lobby'); return; } set.at = set.at + 1 < set.skins.length ? set.at + 1 : -1; await keepSet(set); location.reload(); }; el.append(c); } app.uiRoot.before(el); return [el, i];
}
/** called by the normal game when somebody wants their own files in it */
export async function startMine(app) { const set = await putOn(app); if (!set) { setMine(false); return; } const [el, i] = bar(app, 'Yours', set); el.classList.add('mine'); i.textContent = 'Only you see this'; }
/** called by the game when its address ends with ?test */
export async function startTest(app) {
  const set = await putOn(app), n = Object.keys(set?.files.m || {}).length, text = n ? `New movements, ${n} of them yours` : 'New movements', [, i] = bar(app, 'Test', set), show = () => { i.textContent = STYLE.fresh ? `${text}. O: old` : 'Old movements. O: new'; }; show();
  addEventListener('keydown', e => { if (e.code !== 'KeyO' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return; STYLE.fresh = !STYLE.fresh; show(); });
}
