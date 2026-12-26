// The player's profile and settings on this device. Rules live in progress.js; this file adds storage and the online switch.
import * as P from './progress.js';
import { MILESTONES } from './config.js';

const KEY = 'driftfall.save.1';
export const settings = () => ({ quality: 'auto', sens: 1, adsSens: .65, fov: 74, master: .8, music: .5, sfx: .9, invert: false, shake: true, fps: false, holdCrouch: false, sight: true, camDist: 1, autoEdit: true, buildSpeed: 'normal', ranked: false, fullscreen: true, difficulty: 'medium', fill: true, online: true, fpsCap: 0, res: 1, ui: 1, view: 1, shadows: true, grass: true, server: '', keys: {} });
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };           // storage blocked or damaged: start fresh
function load() {
  const s = read(), p = P.migrate(s), d = settings(); if (s?.settings) for (const k in d) if (typeof s.settings[k] === typeof d[k]) d[k] = s.settings[k]; if (d.difficulty === 'normal') d.difficulty = 'medium'; p.settings = d; p.party = Array.isArray(s?.party) ? s.party : []; p.mode = typeof s?.mode === 'string' ? s.mode : 'solo'; p.uid = typeof s?.uid === 'string' ? s.uid : ''; P.unlocks(p); return p;
}
export const save = load();
/** while connected to a server its profile is shown instead; this device keeps its own offline profile untouched */
let offline = null, timer = 0; const LOCAL = ['settings', 'party', 'mode', 'uid'];
export const online = () => !!offline;
export function useProfile(p) { if (p) { if (!offline) { offline = {}; for (const k in save) if (!LOCAL.includes(k)) offline[k] = save[k]; } const q = P.migrate(p); for (const k in q) save[k] = q[k]; } else if (offline) { for (const k in offline) save[k] = offline[k]; offline = null; } flush(); }
function flush() { clearTimeout(timer); timer = 0; try { const o = offline ? { ...save, ...offline } : save; localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* private mode */ } }
export function persist() { clearTimeout(timer); timer = setTimeout(flush, 150); }
/** writes at once what is still waiting: the page is about to go away */
export const saveNow = () => { if (timer) flush(); };
globalThis.addEventListener?.('pagehide', saveNow);

export const level = (xp = save.xp) => P.levelInfo(xp).level;
export const owns = (slot, id) => P.owns(save, slot, id);
export const questProgress = q => P.questProgress(save, q);
export const readyQuests = () => P.readyQuests(save), passReady = () => P.passReady(save), readySeason = () => P.readySeason(save), road = () => P.road(save);
export const readyMilestones = () => MILESTONES.filter(m => !save.done[m.id] && (save.stats[m.stat] || 0) >= m.goal);
/** every change to the wallet goes through here. online the server decides and answers with the new profile */
let remote = null; export const setRemote = f => { remote = f; };
export async function act(name, ...a) { if (offline && remote) return remote(name, a); const r = P[name](save, ...a); if (r) { P.unlocks(save); persist(); } return r; }
export const bump = (k, n) => { if (offline) return; P.bump(save, k, n); persist(); };
