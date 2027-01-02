// Island Studio: islands that players make themselves. This file says what an island is, checks one that comes from somebody else, and keeps the own drafts in this browser.
// An island is data only (which things stand where, and the rules of its game), never code or files, so playing somebody else's cannot do more than the game can do anyway.
import { CONSUMABLES, DIFFICULTY, MODES, WEAPONS } from './config.js';
import { FULL, shapeOf } from './shapes.js';
import { cleanText } from './net/wire.js';

export const LIMIT = { items: 600, pieces: 900, bytes: 40000, name: 30, drafts: 20 };
/** what can be placed besides scenery. opt: what has to be chosen for it */
export const DEVICES = {
  start: ['Start pad', 'Players begin here. One side only, if you like', '#3fe08a', 'side'], check: ['Checkpoint', 'A reset field brings you back here', '#38c6ff'], finish: ['Finish line', 'First one here wins the run', '#ffd23f'], reset: ['Reset field', 'Sends you to your checkpoint', '#ff4b5c'],
  coin: ['Token', 'Collect them; can be the goal', '#ffb02e'], jump: ['Jump pad', 'Throws you high up', '#46d8ff'], boost: ['Speed strip', 'Flings you the way it points', '#b56bff'], heal: ['Healing ring', 'Restores health', '#ff7ab8'], shield: ['Shield ring', 'Charges your shield', '#4d8bff'],
  vanish: ['Fading tile', 'Gives way a moment after you step on it', '#c9d1e8'], wall: ['Light barrier', 'A wall nobody gets through', '#7cf5e1'], tele: ['Portal', 'Two with the same number are linked', '#e05cff', 'channel'],
  zone: ['Zone', 'Whoever stands in it alone holds it', '#ffd23f'], hot: ['Danger field', 'Hurts. In free play it sends you back', '#ff5a1f'], plate: ['Floor switch', 'Opens every gate with the same number', '#9fe870', 'channel'], gate: ['Gate', 'Shut until somebody steps on its switch', '#ffa24d', 'channel'],
  gun: ['Weapon stand', 'A weapon that comes back', '#ff8b3d', 'weapon'], item: ['Item stand', 'An item that comes back', '#8bd450', 'item'], loot: ['Loot drop', 'Random loot every 20 seconds', '#d9a441'], target: ['Target', 'For aiming practice', '#f4f4f4'], sign: ['Sign', 'Shows your words', '#8fa3d6', 'text'],
};
/** scenery: the objects of the island itself. names are those of props.js */
export const OBJECTS = 'oak elm maple pine fir goldoak goldelm bogelm dead palm bush flowerbush goldbush topiary conehedge flowers fern plant rock1 rock2 rock3 lamp traffic sign_stop sign_arrow hydrant bin fence_wood fence_farm fence_chain barrier cone crate barrel container gaspump silo hay windmill watertower radiotower smokestack car_sedan car_pickup car_van boat umbrella sunbed tent campfire tank pallet shelf counter billboard giantduck fountain plane cargoplane windsock floodlight stand goalpost banner brazier crane gantry derrick vat pipe digger pool ferriswheel carousel bigtop fairstall balloons lighthouse coolingtower lifeguard shipwreck hut statue pillar pillar2 logpile sawbench dome dish furrow corn pumpkin tractor wagon well beachball icecart surfboard tikitorch flamingo sandcastle jack grave coffin scarecrow ghost greatpumpkin neontower arcade holopalm neonarch speaker sphinx idol saguaro urn camel bazaar snowman xmastree gift1 gift2 gift3 candycane igloo icespike sleigh winterstall lightpole snowfort meteor starshard satellite ufo dinoskull basalt emberstone firespire blossomtree egg flowerarch lanternpost tulips beehive greattree'.split(' ');
export const GOALS = { none: 'Free play', finish: 'Race to the finish', coins: 'Collect the tokens', elims: 'Eliminations', rounds: 'Last one standing, in rounds', zone: 'Hold the zones', ladder: 'Weapon ladder' };
/** the goals that make a real match out of an island: with points, an end and AI players (rules.js). how many points win: [least, usual, most] */
export const GAMES = { elims: [1, 20, 100], rounds: [1, 5, 20], zone: [10, 100, 500], ladder: [0, 0, 0] };
/** what can be built on. map: the world of config.js */
export const BASES = { deck: ['Empty deck', 'studio'], island: ['Big island', 'island'], reload: ['Small island', 'reload'], homestead: ['Farm land', 'homestead'], crosswater: ['River island', 'crosswater'] };
/** the weapons of a weapon ladder when the maker has not picked at least three */
export const LADDER = ['ar', 'smg', 'pump', 'burst', 'dmr', 'auto', 'revolver', 'twin', 'lever', 'double', 'pistol', 'bow'];
/** sides: two, or everybody alone. size: players altogether, bots: AI players fill the empty places, level: how good they are ('' = as the player has it in the settings),
 *  time: minutes (0 = no end), back: seconds until somebody is back, kit: what everybody starts with, rare: rarity of those weapons, endless: ammo and materials never run out, siphon: 50 health for an elimination,
 *  solid: what the maker has built cannot be broken or edited */
const RULES = { win: 'none', build: true, sides: 'solo', size: 8, goal: 20, time: 0, bots: true, level: '', back: 3, kit: ['ar', 'pump', 'mini'], rare: 2, shield: 50, endless: true, siphon: false, solid: false };
const KINDS = ['wall', 'floor', 'ramp', 'roof'], MATS = ['wood', 'stone', 'metal'];
const num = (v, a, b) => Number.isFinite(+v) ? Math.max(a, Math.min(b, Math.round(+v * 100) / 100)) : 0, int = (v, a, b) => Math.round(num(v, a, b));

export const blank = (base = 'deck') => ({ v: 1, name: 'My island', base: Object.hasOwn(BASES, base) ? base : 'deck', rules: { ...RULES, kit: [...RULES.kit] }, items: [], pieces: [] });
/** rules from anywhere. what is missing is as usual, so islands from before keep working */
function cleanRules(r) {
  const o = { ...RULES }; if (!r || typeof r !== 'object') return { ...o, kit: [...o.kit] }; if (Object.hasOwn(GOALS, r.win)) o.win = r.win; for (const k of ['build', 'bots', 'endless', 'siphon', 'solid']) if (typeof r[k] === 'boolean') o[k] = r[k]; if (r.sides === 'teams') o.sides = 'teams'; if (Object.hasOwn(DIFFICULTY, r.level)) o.level = r.level;
  for (const [k, a, b] of [['size', 2, 12], ['time', 0, 20], ['back', 1, 15], ['rare', 0, 4], ['shield', 0, 100]]) if (Number.isFinite(r[k])) o[k] = int(r[k], a, b); const G = GAMES[o.win]; if (G) o.goal = Number.isFinite(r.goal) ? int(r.goal, G[0], G[2]) : G[1];
  o.kit = Array.isArray(r.kit) ? r.kit.filter(k => typeof k === 'string' && (Object.hasOwn(WEAPONS, k) || Object.hasOwn(CONSUMABLES, k))).slice(0, o.win === 'ladder' ? 20 : 5) : [...o.kit]; return o;
}
/** the extra value of a device, made safe */
export function option(type, o) {
  const kind = DEVICES[type]?.[3]; if (kind === 'channel') return int(o, 1, 9) || 1; if (kind === 'side') return int(o, 0, 2); if (kind === 'weapon') return Object.hasOwn(WEAPONS, o) ? o : 'ar'; if (kind === 'item') return Object.hasOwn(CONSUMABLES, o) ? o : Object.keys(CONSUMABLES)[0]; if (kind === 'text') return cleanText(o).slice(0, 40) || 'Welcome'; return 0;
}
/** an island from anywhere, with only what the game knows. null when it is none */
export function clean(d) {
  if (!d || typeof d !== 'object' || d.v !== 1) return null; const out = blank(d.base); /* only letters, numbers and a few signs: names of games are shown in many places */ if (typeof d.name === 'string') out.name = cleanText(d.name.slice(0, 200).replace(/[^\p{L}\p{N} _.\-!']/gu, '').trim()).slice(0, LIMIT.name) || out.name;
  out.rules = cleanRules(d.rules);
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
/** the weapons of the ladder, from the first to the last */
export const ladderOf = r => { const L = r.kit.filter(k => WEAPONS[k]); return L.length > 2 ? L : LADDER; };
/** the rules in one sentence */
export function goalText(d) {
  const r = d.rules, two = r.sides === 'teams', who = two ? 'First side' : 'First', end = r.time ? `, ${r.time} minute${r.time > 1 ? 's' : ''}${r.win === 'rounds' ? ' a round' : ''}` : '';
  return r.win === 'elims' ? `${who} to ${r.goal} elimination${r.goal > 1 ? 's' : ''}${end}` : r.win === 'rounds' ? `Last ${two ? 'side' : 'one'} standing, first to ${r.goal}${end}` : r.win === 'zone' ? `Hold the zone: ${who.toLowerCase()} to ${r.goal} points${end}` : r.win === 'ladder' ? `A new weapon for every elimination, ${ladderOf(r).length} in a row win${end}` : GOALS[r.win];
}
/** the mode of a match on this island. edit: in the editor the rules are not played */
export function modeOf(d, edit = false) {
  const r = d.rules, M = { ...MODES.studio, id: 'studio', name: d.name, map: BASES[d.base][1], nobuild: !edit && !r.build }; if (edit || !GAMES[r.win]) return M; const two = r.sides === 'teams' && r.win !== 'ladder', half = Math.max(1, Math.round(r.size / 2));
  return { ...M, made: r, sub: goalText(d), creative: false, infinite: r.endless, respawn: r.back, versus: two, ffa: !two, team: two && r.bots ? half : 1, players: two ? half * 2 : r.size, goal: r.win === 'ladder' ? ladderOf(r).length : r.goal, rounds: r.win === 'rounds', siphon: r.siphon ? 50 : 0, spill: r.win !== 'ladder' && (!r.endless || !r.kit.length) };
}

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
