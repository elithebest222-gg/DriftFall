// Island Studio: islands that players make themselves. This file says what an island is, checks one that comes from somebody else, and keeps the own drafts in this browser.
// An island is data only (which things stand where), never code or files, so playing somebody else's cannot do more than the game can do anyway.
import { CONSUMABLES, MODES, WEAPONS } from './config.js';
import { FULL, shapeOf } from './shapes.js';
import { cleanName, cleanText } from './net/wire.js';

export const LIMIT = { items: 600, pieces: 900, bytes: 40000, name: 30, drafts: 20 };
/** what can be placed besides scenery. opt: what has to be chosen for it */
export const DEVICES = {
  start: ['Start pad', 'Players begin here', '#3fe08a'], check: ['Checkpoint', 'A reset field brings you back here', '#38c6ff'], finish: ['Finish line', 'First one here wins the run', '#ffd23f'], reset: ['Reset field', 'Sends you to your checkpoint', '#ff4b5c'],
  coin: ['Token', 'Collect them; can be the goal', '#ffb02e'], jump: ['Jump pad', 'Throws you high up', '#46d8ff'], boost: ['Speed strip', 'Flings you the way it points', '#b56bff'], heal: ['Healing ring', 'Restores health', '#ff7ab8'], shield: ['Shield ring', 'Charges your shield', '#4d8bff'],
  vanish: ['Fading tile', 'Gives way a moment after you step on it', '#c9d1e8'], wall: ['Light barrier', 'A wall nobody gets through', '#7cf5e1'], tele: ['Portal', 'Two with the same number are linked', '#e05cff', 'channel'],
  gun: ['Weapon stand', 'A weapon that comes back', '#ff8b3d', 'weapon'], item: ['Item stand', 'An item that comes back', '#8bd450', 'item'], loot: ['Loot drop', 'Random loot every 20 seconds', '#d9a441'], target: ['Target', 'For aiming practice', '#f4f4f4'], sign: ['Sign', 'Shows your words', '#8fa3d6', 'text'],
};
/** scenery: the objects of the island itself. names are those of props.js */
export const OBJECTS = 'oak elm maple pine fir dead palm bush flowerbush flowers fern plant rock1 rock2 rock3 lamp traffic sign_stop sign_arrow hydrant bin fence_wood fence_farm fence_chain barrier cone crate barrel container gaspump silo hay windmill watertower radiotower smokestack car_sedan car_pickup car_van boat umbrella sunbed tent campfire tank pallet shelf counter billboard giantduck fountain plane cargoplane windsock floodlight stand goalpost banner brazier crane digger pool ferriswheel carousel bigtop fairstall balloons lighthouse shipwreck hut statue pillar pillar2 logpile sawbench dome dish furrow corn tractor wagon well beachball icecart surfboard tikitorch flamingo sandcastle jack grave coffin scarecrow ghost greatpumpkin neontower arcade holopalm neonarch speaker sphinx idol saguaro urn camel bazaar snowman xmastree gift1 gift2 gift3 candycane igloo icespike sleigh winterstall lightpole snowfort meteor starshard satellite ufo dinoskull basalt emberstone firespire blossomtree egg flowerarch lanternpost tulips beehive greattree'.split(' ');
export const GOALS = { none: 'Free play', finish: 'Race to the finish', coins: 'Collect the tokens' };
const KINDS = ['wall', 'floor', 'ramp', 'roof'], MATS = ['wood', 'stone', 'metal'];
const num = (v, a, b) => Number.isFinite(+v) ? Math.max(a, Math.min(b, Math.round(+v * 100) / 100)) : 0, int = (v, a, b) => Math.round(num(v, a, b));

export const blank = (base = 'deck') => ({ v: 1, name: 'My island', base: base === 'island' ? 'island' : 'deck', rules: { win: 'none', build: true }, items: [], pieces: [] });
/** the extra value of a device, made safe */
export function option(type, o) {
  const kind = DEVICES[type]?.[3]; if (kind === 'channel') return int(o, 1, 9) || 1; if (kind === 'weapon') return Object.hasOwn(WEAPONS, o) ? o : 'ar'; if (kind === 'item') return Object.hasOwn(CONSUMABLES, o) ? o : Object.keys(CONSUMABLES)[0]; if (kind === 'text') return cleanText(o).slice(0, 40) || 'Welcome'; return 0;
}
/** an island from anywhere, with only what the game knows. null when it is none */
export function clean(d) {
  if (!d || typeof d !== 'object' || d.v !== 1) return null; const out = blank(d.base); out.name = d.name ? cleanName(String(d.name).slice(0, LIMIT.name)) : out.name; if (typeof d.name === 'string' && out.name !== 'Player') out.name = d.name.replace(/[^\p{L}\p{N} _.\-!']/gu, '').trim().slice(0, LIMIT.name) && cleanText(d.name).slice(0, LIMIT.name) || out.name;
  out.rules = { win: Object.hasOwn(GOALS, d.rules?.win) ? d.rules.win : 'none', build: d.rules?.build !== false };
  for (const e of Array.isArray(d.items) ? d.items.slice(0, LIMIT.items) : []) {
    if (!Array.isArray(e) || typeof e[0] !== 'string') continue; const [type, x, y, z, yaw, o] = e; if (!Object.hasOwn(DEVICES, type) && !(type.startsWith('o:') && OBJECTS.includes(type.slice(2)))) continue;
    out.items.push([type, num(x, -500, 500), num(y, -10, 150), num(z, -500, 500), num(yaw, -7, 7), option(type, o)]);
  }
  for (const p of Array.isArray(d.pieces) ? d.pieces.slice(0, LIMIT.pieces) : []) {
    if (!Array.isArray(p)) continue; const [kind, i, L, j, ax, dir, mat, mask] = p; if (!KINDS.includes(kind) || !MATS.includes(mat)) continue;
    out.pieces.push([kind, int(i, -130, 130), int(L, -3, 40), int(j, -130, 130), int(ax, 0, 1), int(dir, 0, 3), mat, Number.isInteger(mask) && mask > 0 && mask < 512 && shapeOf(kind, mask) ? mask : FULL[kind]]);
  }
  return out;
}
export const sizeOf = d => JSON.stringify(d).length;
/** the mode of a match on this island: on an island of its own, or on the big one */
export const modeOf = d => ({ ...MODES.studio, id: 'studio', map: d.base === 'island' ? 'island' : 'studio', nobuild: !d.rules.build });

// ---------------------------------------------------------------- drafts, kept in this browser. one of them is open
const KEY = 'driftfall.islands';
const read = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); const list = (d.list || []).map(q => ({ id: String(q.id), sent: q.sent, data: clean(q.data) })).filter(q => q.data); return { list, open: d.open }; } catch { return { list: [], open: '' }; } };
export class Drafts {
  constructor() { Object.assign(this, read()); }
  keep() { try { localStorage.setItem(KEY, JSON.stringify({ list: this.list, open: this.open })); return true; } catch { return false; /* storage blocked or full */ } }
  get current() { return this.list.find(q => q.id === this.open) || null; }
  find(id) { return this.list.find(q => q.id === id); }
  add(data) { if (this.list.length >= LIMIT.drafts) return null; const q = { id: Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), data: clean(data) || blank() }; this.list.push(q); this.open = q.id; this.keep(); return q; }
  remove(id) { this.list = this.list.filter(q => q.id !== id); this.keep(); }
}
