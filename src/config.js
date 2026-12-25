// Shared constants and data tables. No game logic lives here.
export const TILE = 4, STOREY = 3.2, WORLD = 800, HALF = WORLD / 2;
/** people are drawn and simulated at this scale: a wall is twice as tall as a person */
export const BODY = .9;
export const SLOT_KEYS = ['1', '2', '3', '4', '5'];

export const RARITY = [
  { id: 'common', name: 'Common', color: '#9aa4b2', dark: '#59626f', mul: 1.0 },
  { id: 'uncommon', name: 'Uncommon', color: '#4fd34a', dark: '#1f7f2b', mul: 1.05 },
  { id: 'rare', name: 'Rare', color: '#35a7ff', dark: '#155ca8', mul: 1.1 },
  { id: 'epic', name: 'Epic', color: '#b45cff', dark: '#6525a8', mul: 1.16 },
  { id: 'legendary', name: 'Legendary', color: '#ffab2e', dark: '#a85a10', mul: 1.22 },
];

export const AMMO = {
  light: { name: 'Light Ammo', model: 'a_light', max: 480, drop: 36, color: '#ffd23f' },
  medium: { name: 'Medium Ammo', model: 'a_medium', max: 480, drop: 30, color: '#5fd35a' },
  heavy: { name: 'Heavy Ammo', model: 'a_heavy', max: 60, drop: 8, color: '#8f6bff' },
  shells: { name: 'Shells', model: 'a_shells', max: 80, drop: 10, color: '#ff5a4a' },
  rockets: { name: 'Rockets', model: 'a_rockets', max: 12, drop: 3, color: '#ff8a1f' },
};

// rate = shots per second, spread in degrees, kick = camera recoil in degrees, falloff = [start, end, min multiplier]
export const WEAPONS = {
  ar: { name: 'Ranger AR', kind: 'Assault Rifle', model: 'w_ar', ammo: 'medium', dmg: 31, head: 1.75, rate: 5.6, auto: true, mag: 30, reload: 2.2, spread: .35, moveSpread: 1.0, bloom: .28, kick: [.55, .28], range: 260, falloff: [55, 130, .62], struct: 31, zoom: 48, snd: 'shot_ar', hold: 'rifle', shake: .5 },
  burst: { name: 'Trident Burst', kind: 'Burst Rifle', model: 'w_burst', ammo: 'medium', dmg: 30, head: 1.75, rate: 2.1, burst: 3, burstGap: .075, auto: true, mag: 24, reload: 2.4, spread: .22, moveSpread: .8, bloom: .16, kick: [.42, .2], range: 280, falloff: [65, 150, .65], struct: 30, zoom: 42, snd: 'shot_burst', hold: 'rifle', shake: .45 },
  smg: { name: 'Hornet SMG', kind: 'SMG', model: 'w_smg', ammo: 'light', dmg: 18, head: 1.6, rate: 11.5, auto: true, mag: 35, reload: 1.9, spread: .8, moveSpread: .8, bloom: .2, kick: [.32, .3], range: 140, falloff: [22, 60, .5], struct: 18, zoom: 58, snd: 'shot_smg', hold: 'rifle', shake: .32 },
  pump: { name: 'Bulwark Pump', kind: 'Shotgun', model: 'w_pump', ammo: 'shells', dmg: 10.4, pellets: 10, head: 1.7, rate: 1.0, mag: 5, reload: .62, perShell: true, spread: 2.5, moveSpread: .5, bloom: 0, kick: [3.4, .8], range: 60, falloff: [9, 28, .22], struct: 9, zoom: 60, snd: 'shot_pump', hold: 'shotgun', pump: true, shake: 1.5 },
  auto: { name: 'Rumble Auto', kind: 'Auto Shotgun', model: 'w_auto', ammo: 'shells', dmg: 8.1, pellets: 10, head: 1.5, rate: 1.8, auto: true, mag: 8, reload: .5, perShell: true, spread: 3.0, moveSpread: .5, bloom: .2, kick: [2.2, .6], range: 55, falloff: [8, 25, .22], struct: 8, zoom: 60, snd: 'shot_auto', hold: 'shotgun', shake: 1.1 },
  sniper: { name: 'Longview Sniper', kind: 'Sniper Rifle', model: 'w_sniper', ammo: 'heavy', dmg: 105, head: 2.5, rate: .5, mag: 1, reload: 2.7, spread: .02, hipSpread: 3.2, moveSpread: .4, bloom: 0, kick: [4.2, .6], range: 700, struct: 90, zoom: 16, scope: true, projectile: 'bullet', speed: 340, gravity: 9, snd: 'shot_sniper', hold: 'rifle', bolt: true, shake: 1.7 },
  pistol: { name: 'Dash Pistol', kind: 'Pistol', model: 'w_pistol', ammo: 'light', dmg: 25, head: 1.9, rate: 5.4, mag: 16, reload: 1.35, spread: .45, moveSpread: .7, bloom: .5, kick: [.85, .3], range: 160, falloff: [30, 80, .55], struct: 24, zoom: 56, snd: 'shot_pistol', hold: 'pistol', shake: .45 },
  launcher: { name: 'Comet Launcher', kind: 'Rocket Launcher', model: 'w_launcher', ammo: 'rockets', dmg: 105, head: 1, rate: .75, mag: 1, reload: 2.9, spread: .2, moveSpread: .4, bloom: 0, kick: [3, .5], range: 400, struct: 330, splash: 4.2, zoom: 52, projectile: 'rocket', speed: 44, gravity: 0, snd: 'shot_launcher', hold: 'launcher', shake: 1.6 },
};

export const CONSUMABLES = {
  medkit: { name: 'Med Kit', kind: 'Heals to full', model: 'i_medkit', time: 6, stack: 3, rarity: 1, heal: 100, snd: 'bandage' },
  bandage: { name: 'Bandage', kind: 'Heals 15, up to 75', model: 'i_bandage', time: 2.6, stack: 15, rarity: 0, heal: 15, cap: 75, snd: 'bandage', drop: 5 },
  mini: { name: 'Mini Shield', kind: '+25 shield, up to 50', model: 'i_mini', time: 1.9, stack: 6, rarity: 1, shield: 25, cap: 50, snd: 'drink', drop: 3 },
  shield: { name: 'Shield Potion', kind: '+50 shield', model: 'i_shield', time: 4, stack: 3, rarity: 2, shield: 50, snd: 'drink' },
  grenade: { name: 'Grenade', kind: 'Throwable', model: 'i_grenade', time: 0, stack: 6, rarity: 0, throwable: true, dmg: 90, struct: 260, splash: 4.4, drop: 3 },
};

export const MATERIALS = {
  wood: { name: 'Wood', model: 'm_wood', hp: 150, start: 70, grow: 3.5, color: '#d9944a', icon: '🪵', hit: ['hit_wood1', 'hit_wood2'] },
  stone: { name: 'Stone', model: 'm_stone', hp: 300, start: 85, grow: 9, color: '#c2b6a5', icon: '🧱', hit: ['hit_stone1', 'hit_stone2'] },
  metal: { name: 'Metal', model: 'm_metal', hp: 450, start: 95, grow: 16, color: '#8ea9c6', icon: '🔩', hit: ['hit_metal1', 'hit_metal2'] },
};
export const MAT_MAX = 500, BUILD_COST = 10;

// ---------------------------------------------------------------- cosmetics (all original designs)
export const OUTFITS = {
  ranger: { name: 'Trailblazer', sex: 'm', skin: 'dark', rarity: 0, price: 0, desc: 'Scouts the island before the Skyliner even lands.' },
  nova: { name: 'Nova', sex: 'f', skin: 'dark', rarity: 0, price: 0, desc: 'Test pilot. Always lands on her feet.' },
  frost: { name: 'Frostbite', sex: 'm', skin: 'light', rarity: 1, price: 500, desc: 'Parka up. The peaks get cold.' },
  blaze: { name: 'Blaze', sex: 'f', skin: 'light', rarity: 2, price: 800, desc: 'First in, last out.' },
  pixel: { name: 'Pixel', sex: 'f', skin: 'light', rarity: 2, price: 800, desc: 'High score or bust.' },
  onyx: { name: 'Onyx', sex: 'f', skin: 'dark', rarity: 3, price: 1200, desc: 'Moves like a shadow at noon.' },
  brine: { name: 'Captain Brine', sex: 'm', skin: 'light', rarity: 3, price: 1200, desc: 'Knows every cove on the coast.' },
  ironclad: { name: 'Ironclad', sex: 'm', skin: 'dark', rarity: 4, price: 1600, desc: 'Forged in the foundry. Sworn to the circle.' },
};
export const HAIRS = {
  default: { name: 'Outfit Style', color: null, rarity: 0, price: 0 }, midnight: { name: 'Midnight', color: '#23263a', rarity: 0, price: 0 }, copper: { name: 'Copper', color: '#c05a22', rarity: 1, price: 150 },
  platinum: { name: 'Platinum', color: '#efe6cf', rarity: 1, price: 150 }, bubblegum: { name: 'Bubblegum', color: '#ff6fb5', rarity: 2, price: 250 }, aqua: { name: 'Aqua', color: '#2fd6d0', rarity: 2, price: 250 }, violet: { name: 'Violet', color: '#8a55ff', rarity: 3, price: 350 },
};
export const BACKBLING = {
  none: { name: 'None', rarity: 0, price: 0 }, pack: { name: 'Field Pack', model: 'b_pack', rarity: 0, price: 0 }, shield: { name: 'Sun Shield', model: 'b_shield', rarity: 1, price: 300 }, drone: { name: 'Buddy Drone', model: 'b_drone', rarity: 2, price: 500 },
  jet: { name: 'Twin Jet', model: 'b_jet', rarity: 3, price: 700 }, wings: { name: 'Prism Wings', model: 'b_wings', rarity: 4, price: 1000 },
};
export const PICKAXES = {
  default: { name: 'Prospector', model: 'p_default', rarity: 0, price: 0 }, hammer: { name: 'Bell Ringer', model: 'p_hammer', rarity: 2, price: 500 }, ice: { name: 'Glacier Pick', model: 'p_ice', rarity: 3, price: 800 }, neon: { name: 'Neon Edge', model: 'p_neon', rarity: 4, price: 1200 },
};
export const GLIDERS = {
  canopy: { name: 'Regatta Canopy', model: 'g_canopy', rarity: 0, price: 0 }, wing: { name: 'Delta Wing', model: 'g_wing', rarity: 2, price: 500 }, manta: { name: 'Sky Manta', model: 'g_manta', rarity: 4, price: 1200 },
};
export const EMOTES = {
  wave: { name: 'Big Wave', clip: 'wave', icon: '👋', rarity: 0, price: 0 }, groove: { name: 'Easy Groove', clip: 'groove', icon: '🕺', rarity: 0, price: 0 }, hype: { name: 'Hype Hop', clip: 'hype', icon: '🙌', rarity: 1, price: 200 },
  disco: { name: 'Point Taken', clip: 'disco', icon: '🪩', rarity: 2, price: 500 }, pump: { name: 'Pump It', clip: 'pump', icon: '💪', rarity: 2, price: 500 }, robot: { name: 'Tin Shuffle', clip: 'robot', icon: '🤖', rarity: 3, price: 800 },
};
export const COSMETICS = { outfit: OUTFITS, hair: HAIRS, back: BACKBLING, pickaxe: PICKAXES, glider: GLIDERS, emote: EMOTES };
export const COSMETIC_LABEL = { outfit: 'Outfits', hair: 'Hairstyles', back: 'Back Bling', pickaxe: 'Pickaxes', glider: 'Gliders', emote: 'Emotes' };

// battle pass: one reward per level
export const PASS = [
  { coins: 100 }, { item: ['emote', 'hype'] }, { coins: 100 }, { item: ['hair', 'copper'] }, { item: ['back', 'shield'] }, { coins: 150 }, { item: ['outfit', 'frost'] }, { item: ['hair', 'aqua'] }, { item: ['glider', 'wing'] }, { coins: 200 },
  { item: ['pickaxe', 'hammer'] }, { item: ['emote', 'pump'] }, { item: ['outfit', 'pixel'] }, { coins: 200 }, { item: ['back', 'drone'] }, { item: ['hair', 'violet'] }, { item: ['emote', 'robot'] }, { coins: 300 }, { item: ['pickaxe', 'neon'] }, { item: ['outfit', 'ironclad'] },
];
export const XP_PER_LEVEL = 1000;

export const QUESTS = [
  { id: 'elims', text: 'Eliminate opponents', stat: 'elims', goal: 10, xp: 1500, coins: 100 }, { id: 'chests', text: 'Open chests', stat: 'chests', goal: 12, xp: 1000, coins: 75 }, { id: 'builds', text: 'Build structures', stat: 'builds', goal: 100, xp: 1200, coins: 75 },
  { id: 'harvest', text: 'Harvest materials', stat: 'harvest', goal: 1500, xp: 1000, coins: 75 }, { id: 'heads', text: 'Land headshots', stat: 'headshots', goal: 15, xp: 1200, coins: 100 }, { id: 'top10', text: 'Finish in the top 10', stat: 'top10', goal: 3, xp: 1500, coins: 100 },
  { id: 'win', text: 'Win a match', stat: 'wins', goal: 1, xp: 3000, coins: 300 }, { id: 'dist', text: 'Travel on foot (m)', stat: 'distance', goal: 5000, xp: 800, coins: 50 }, { id: 'range', text: 'Break practice targets', stat: 'targets', goal: 30, xp: 600, coins: 50 },
];

export const MODES = {
  solo: { name: 'Solo', sub: '30 players · last one standing', map: 'island', team: 1, players: 30, br: true },
  duos: { name: 'Duos', sub: '30 players · you and an AI teammate', map: 'island', team: 2, players: 30, br: true },
  squads: { name: 'Squads', sub: '32 players · you and three AI teammates', map: 'island', team: 4, players: 32, br: true },
  arena: { name: '1v1 Arena', sub: 'Neon cage · first to 5 · build fast', map: 'arena', team: 1, players: 2, goal: 5, infinite: true, respawn: 2 },
  boxfight: { name: 'Box Fight', sub: 'Tight box · first to 5', map: 'box', team: 1, players: 2, goal: 5, infinite: true, respawn: 2 },
  practice: { name: 'Practice Range', sub: 'Targets, dummies, every weapon, respawns', map: 'range', team: 1, players: 5, infinite: true, respawn: 2, practice: true },
  creative: { name: 'Creative', sub: 'The whole island, no storm, endless materials', map: 'island', team: 1, players: 1, infinite: true, respawn: 1.5, creative: true },
};

export const BOT_NAMES = ['Juniper', 'Tango', 'Mossy', 'Quill', 'Bramble', 'Ziggy', 'Pepper', 'Nimbus', 'Rook', 'Sable', 'Waffle', 'Comet', 'Domino', 'Fizz', 'Gadget', 'Hazel', 'Indigo', 'Jinx', 'Koda', 'Lark', 'Maple', 'Noodle', 'Onion', 'Pogo', 'Quartz', 'Rumble', 'Sprout', 'Toffee', 'Umber', 'Velcro', 'Widget', 'Yonder', 'Zephyr', 'Biscuit', 'Cinder', 'Dapple', 'Ember', 'Fennel'];
export const FRIENDS = [
  { id: 'maple', name: 'Maple', outfit: 'nova', note: 'Loves shotguns, builds a lot' }, { id: 'rook', name: 'Rook', outfit: 'ironclad', note: 'Holds the high ground' }, { id: 'ziggy', name: 'Ziggy', outfit: 'pixel', note: 'Rushes everything' },
  { id: 'koda', name: 'Koda', outfit: 'frost', note: 'Careful, good with a sniper' }, { id: 'sable', name: 'Sable', outfit: 'onyx', note: 'Quiet flanker' },
];
