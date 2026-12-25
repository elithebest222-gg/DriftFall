// Everything that survives between sessions: wallet, cosmetics, progress and settings.
import { XP_PER_LEVEL, QUESTS, COSMETICS, PASS } from './config.js';

const KEY = 'driftfall.save.1';
const fresh = () => ({
  name: 'You', coins: 600, xp: 0, passClaimed: 0, owned: { outfit: ['ranger', 'nova'], hair: ['default', 'midnight'], back: ['none', 'pack'], pickaxe: ['default'], glider: ['canopy'], emote: ['wave', 'groove'] },
  look: { outfit: 'ranger', hair: 'default', back: 'pack', pickaxe: 'default', glider: 'canopy' }, emotes: ['wave', 'groove'], stats: {}, questBase: {}, party: [], mode: 'solo', best: {},
  settings: { quality: 'auto', sens: 1, adsSens: .65, fov: 74, master: .8, music: .5, sfx: .9, invert: false, shake: true, fps: false, holdCrouch: false, fullscreen: true, difficulty: 'normal', keys: {} },
});
function load() {
  const d = fresh(); try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') { for (const k in d) if (s[k] !== undefined && typeof s[k] === typeof d[k]) d[k] = (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) ? { ...d[k], ...s[k] } : s[k]; } } catch { /* storage blocked or damaged: start fresh */ }
  for (const slot in d.look) if (!COSMETICS[slot]?.[d.look[slot]]) d.look[slot] = fresh().look[slot]; return d;
}
export const save = load();
let timer = 0;
export function persist() { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ } }, 150); }
export const level = (xp = save.xp) => Math.floor(xp / XP_PER_LEVEL) + 1;
export const owns = (slot, id) => save.owned[slot]?.includes(id);
export function grant(slot, id) { if (!owns(slot, id)) save.owned[slot].push(id); if (slot === 'emote' && !save.emotes.includes(id) && save.emotes.length < 6) save.emotes.push(id); persist(); }
export function bump(stat, n = 1) { save.stats[stat] = (save.stats[stat] || 0) + n; persist(); }
export const questProgress = q => Math.min(q.goal, Math.floor((save.stats[q.stat] || 0) - (save.questBase[q.id] || 0)));
export function claimQuest(q) { if (questProgress(q) < q.goal) return false; save.questBase[q.id] = save.stats[q.stat] || 0; save.xp += q.xp; save.coins += q.coins; persist(); return true; }
export const readyQuests = () => QUESTS.filter(q => questProgress(q) >= q.goal).length;
export const passReady = () => Math.max(0, Math.min(level(), PASS.length) - save.passClaimed);
export function claimPass() { if (!passReady()) return null; const r = PASS[save.passClaimed++]; if (r.coins) save.coins += r.coins; else if (owns(...r.item)) save.coins += 200; else grant(...r.item); persist(); return r; }
