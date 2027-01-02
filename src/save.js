// The player's profile and settings on this device. Rules live in progress.js; this file adds storage, one place per account (accounts.js) and the online switch.
import * as P from './progress.js';
import { MILESTONES } from './config.js';
import { tokenRules } from './token.js';
import { cleanCup, cleanSeries } from './cups.js';

const KEY = 'driftfall.save.1', NOW = 'driftfall.now', get = k => { try { return localStorage.getItem(k); } catch { return null; } }, set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } };
export const settings = () => ({ quality: 'auto', sens: 1, adsSens: .65, viewWide: 80, master: .8, music: .5, sfx: .9, invert: false, shake: true, autoSprint: true, fps: false, holdCrouch: false, lens: false, camDist: 1, autoEdit: true, autoDoors: false, buildSpeed: 'normal', pad: 'auto', padSens: 1.5, aimHelp: true, autoFire: false, ranked: false, fullscreen: true, fill: true, online: true, listed: true, stats: true, fpsCap: 0, res: 1, ui: 1, view: 1, shadows: true, grass: true, server: '', layout: 'std', arrows: 'move', chat: true, voice: true, voiceVol: 1, talkMode: 'open', talkTo: 'party', micGate: .5, micId: '', keys: {} });
/** what belongs to the computer and not to the player: how it draws, trackpad or mouse, its microphone, how it connects, and whether its visits are counted. everything else travels with the account */
const HERE = new Set(['quality', 'fpsCap', 'res', 'ui', 'fullscreen', 'view', 'shadows', 'grass', 'pad', 'micId', 'server', 'online', 'stats']), FIT = { string: v => /^[\w.-]{0,24}$/.test(v), number: Number.isFinite, boolean: () => true };
export const travels = k => !HERE.has(k);
const keysOf = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([a, k]) => /^\w{1,16}$/.test(a) && a !== '__proto__' && typeof k === 'string' && /^\w{2,20}$/.test(k)).sort(([a], [b]) => a < b ? -1 : 1).slice(0, 80));
/** the settings that travel, as far as they are not the usual ones */
export function prefs(S = save.settings) { const D = settings(), o = {}; for (const k in D) if (travels(k) && k !== 'keys' && S[k] !== D[k]) o[k] = S[k]; const q = keysOf(S.keys); if (Object.keys(q).length) o.keys = q; return o; }
/** the settings of an account are used from now on. f hears which ones are different now */
let worn = null; export const onPrefs = f => { worn = f; };
function usePrefs(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return; const D = settings(), S = save.settings, now = new Set(); for (const k in D) { if (!travels(k)) continue; const v = k === 'keys' ? keysOf(o.keys) : typeof o[k] === typeof D[k] && FIT[typeof D[k]](o[k]) ? o[k] : D[k]; if (k === 'keys' ? JSON.stringify(v) !== JSON.stringify(keysOf(S.keys)) : v !== S[k]) { S[k] = v; now.add(k); } } if (now.size) worn?.(now);
}
/** joins what was changed on two computers. base: what both had before, if that is known. what this computer has changed counts, the rest is taken from the account */
export function joinPrefs(base, mine, theirs) { if (!theirs) return mine; const o = { ...mine, ...theirs }; if (!base) return o; const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y); for (const k of new Set([...Object.keys(base), ...Object.keys(o)])) { const v = eq(mine[k], base[k]) ? theirs[k] : mine[k]; if (v === undefined) delete o[k]; else o[k] = v; } return o; }
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };           // storage blocked or damaged: start fresh
function load() {
  const s = read(), p = P.migrate(s), d = settings(); if (s?.settings) for (const k in d) if (typeof s.settings[k] === typeof d[k]) d[k] = s.settings[k]; p.settings = d; p.party = Array.isArray(s?.party) ? s.party : []; p.mode = typeof s?.mode === 'string' ? s.mode : 'solo'; p.uid = typeof s?.uid === 'string' ? s.uid : ''; p.acct = tagOf(s?.acct); p.cup = { open: cleanSeries(s?.cup?.open, p.acct.id), last: cleanCup(s?.cup?.last) }; set(NOW, p.acct.id); P.unlocks(p); return p;
}
/** whose progress this is ('' = nobody logged in) and what the online copy looked like when both last agreed */
function tagOf(a) { const t = (v, z) => typeof v === 'string' ? v : z, l = v => Array.isArray(v) ? v : []; return { id: t(a?.id, ''), base: t(a?.base, null), time: t(a?.time, null), revs: l(a?.revs).filter(x => typeof x === 'string').slice(-40), sent: l(a?.sent).filter(x => typeof x?.rev === 'string' && typeof x.text === 'string').slice(-3) }; }
export const save = load();
/** while connected to a server its profile is shown instead; this device keeps its own offline profile untouched */
let offline = null, timer = 0; const LOCAL = ['settings', 'party', 'mode', 'uid', 'acct', 'cup'];
export const online = () => !!offline;
export function useProfile(p) { if (p) { if (!offline) { offline = {}; for (const k in save) if (!LOCAL.includes(k)) offline[k] = save[k]; } const q = P.migrate(p); for (const k in q) save[k] = q[k]; } else if (offline) { for (const k in offline) save[k] = offline[k]; offline = null; } flush(); }
function flush() { clearTimeout(timer); timer = 0; if ((get(NOW) ?? save.acct.id) !== save.acct.id) return stash(); /* another tab has changed the account meanwhile: this one keeps to its own place */ return set(KEY, JSON.stringify(offline ? { ...save, ...offline } : save)); }
export function persist() { clearTimeout(timer); timer = setTimeout(flush, 150); heard?.(); }
/** writes at once what is still waiting: the page is about to go away */
export const saveNow = () => { if (timer) flush(); };
globalThis.addEventListener?.('pagehide', saveNow);

/** once the custom folder has been read (custom.js) */
export const trimSave = () => { P.trim(save); if (!offline) P.unlocks(save); };
export const level = (xp = save.xp) => P.levelInfo(xp).level;
export const owns = (slot, id) => P.owns(save, slot, id);
export const questProgress = q => P.questProgress(save, q);
export const readyQuests = () => P.readyQuests(save), passReady = () => P.passReady(save), readySeason = () => P.readySeason(save), road = () => P.road(save);
export const readyMilestones = () => MILESTONES.filter(m => !save.done[m.id] && (save.stats[m.stat] || 0) >= m.goal);
/** every change to the wallet goes through here. online the server decides and answers with the new profile */
let remote = null; export const setRemote = f => { remote = f; };
export async function act(name, ...a) { if (offline && remote) return remote(name, a); const r = P[name](save, ...a); if (r) { P.unlocks(save); persist(); } return r; }
/** a place this profile has been to, for the big map. true the first time */
export function discover(k) { if (save.found.includes(k)) return false; for (const s of new Set([save, offline || save])) if (Array.isArray(s.found) && !s.found.includes(k)) s.found.push(k); persist(); return true; }
/** a DriftFall token found in a match of this device. a game server books it itself and sends the new profile */
export function foundToken(match) { if (offline) return 0; const t = P.bookToken(save, match, tokenRules().days); if (t) persist(); return t; }
/** something to wear out of a chest, in a match of this device. a game server books that itself as well */
export function foundThing(match, kind, r) { if (offline) return null; const f = P.bookFind(save, match, kind, r); if (f) persist(); return f; }
/** until when everything in the shop is free, and what something costs now */
export const freeShop = () => P.freeShop(save), costOf = (slot, id) => P.costOf(save, slot, id);
export const bump = (k, n) => { if (offline) return; P.bump(save, k, n); persist(); };

// ---------------------------------------------------------------- one place per account. the one in use is part of the save above, the others wait in their own
let heard = null; export const onSave = f => { heard = f; };
const place = id => 'driftfall.slot.' + (id || 'guest');
/** the profile that belongs to this device or its account, also while a game server shows another one, with the settings of the player at its end */
export function own() { const s = offline || save, o = {}; for (const k in s) if (!LOCAL.includes(k)) o[k] = s[k]; o.prefs = prefs(); return o; }
/** a profile without settings (older, or from a save code) leaves them as they are */
export function setOwn(p) { const q = P.migrate(p); P.unlocks(q); Object.assign(offline || save, q); usePrefs(p?.prefs); flush(); }
function stash() { return set(place(save.acct.id), JSON.stringify({ profile: own(), acct: save.acct })); }
/** puts the progress in use away and takes out that of another account. fresh: start that one with this profile */
export function swap(id, fresh = null) {
  if (id === save.acct.id) return; if (!stash() && get(NOW) !== null) throw new Error('This browser has no room left to save'); let s = null; try { s = JSON.parse(get(place(id)) || 'null'); } catch { /* damaged: start new */ }
  if (fresh) s = { profile: fresh }; save.acct = tagOf({ ...s?.acct, id }); set(NOW, id); setOwn(s?.profile || null); set(place(id), null);
}
/** gives the progress in use to an account that has just been made. a guest starts over afterwards */
export function adopt(id) { const was = save.acct; save.acct = tagOf({ id }); set(NOW, id); if (flush()) return; save.acct = was; set(NOW, was.id); throw new Error('This browser does not keep anything: private window, or no room left'); }
/** the tournament this player has begun on this device and not finished yet */
export const openCup = mode => { const c = save.cup.open; return c && c.who === save.acct.id && (!mode || c.mode === mode) ? c : null; };
/** forget: removes a place. waiting: is there one? stale: has another tab changed the account? */
export const forget = id => set(place(id), null), waiting = id => get(place(id)) !== null, stale = () => (get(NOW) ?? save.acct.id) !== save.acct.id, keep = flush;
