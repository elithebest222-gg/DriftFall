// Shared constants and data tables. No game logic lives here.
/** the start island before a battle royale (startisle.js). isle: seconds until the bus takes off, 0 = straight into the bus. crowd: how many players there are at most, people first, and on a small computer */
export const START = { isle: 30, crowd: 18, lite: 9 };
export const TILE = 4, STOREY = 3.2, WORLD = 1000, HALF = WORLD / 2;
/** people are drawn and simulated at this scale: a wall is well over twice as tall as a person, a floor four times as wide */
export const BODY = .8;
export const SLOT_KEYS = ['1', '2', '3', '4', '5'];

export const RARITY = [
  { id: 'common', name: 'Common', color: '#9aa4b2', dark: '#59626f', mul: 1.0 },
  { id: 'uncommon', name: 'Uncommon', color: '#4fd34a', dark: '#1f7f2b', mul: 1.05 },
  { id: 'rare', name: 'Rare', color: '#35a7ff', dark: '#155ca8', mul: 1.1 },
  { id: 'epic', name: 'Epic', color: '#b45cff', dark: '#6525a8', mul: 1.16 },
  { id: 'legendary', name: 'Legendary', color: '#ffab2e', dark: '#a85a10', mul: 1.22 },
];

export const AMMO = {
  light: { name: 'Light Ammo', model: 'a_light', max: 999, drop: 36, color: '#ffd23f' },
  medium: { name: 'Medium Ammo', model: 'a_medium', max: 999, drop: 30, color: '#5fd35a' },
  heavy: { name: 'Heavy Ammo', model: 'a_heavy', max: 999, drop: 8, color: '#8f6bff' },
  shells: { name: 'Shells', model: 'a_shells', max: 999, drop: 10, color: '#ff5a4a' },
  rockets: { name: 'Rockets', model: 'a_rockets', max: 999, drop: 3, color: '#ff8a1f' },
};

// rate = shots per second, spread in degrees, kick = camera recoil in degrees, falloff = [start, end, min multiplier]
export const WEAPONS = {
  ar: { name: 'Ranger AR', kind: 'Assault Rifle', model: 'w_ar', ammo: 'medium', dmg: 31, head: 1.75, rate: 5.6, auto: true, mag: 30, reload: 2.2, spread: .35, moveSpread: 1.0, bloom: .28, kick: [.55, .28], range: 260, falloff: [55, 130, .62], struct: 31, zoom: 46, sight: true, snd: 'shot_ar', hold: 'rifle', shake: .5 },
  burst: { name: 'Trident Burst', kind: 'Burst Rifle', model: 'w_burst', ammo: 'medium', dmg: 30, head: 1.75, rate: 2.1, burst: 3, burstGap: .075, auto: true, mag: 24, reload: 2.4, spread: .22, moveSpread: .8, bloom: .16, kick: [.42, .2], range: 280, falloff: [65, 150, .65], struct: 30, zoom: 40, sight: true, snd: 'shot_burst', hold: 'rifle', shake: .45 },
  smg: { name: 'Hornet SMG', kind: 'SMG', model: 'w_smg', ammo: 'light', dmg: 18, head: 1.6, rate: 11.5, auto: true, mag: 35, reload: 1.9, spread: .8, moveSpread: .8, bloom: .2, kick: [.32, .3], range: 140, falloff: [22, 60, .5], struct: 18, zoom: 58, snd: 'shot_smg', hold: 'rifle', shake: .32 },
  pump: { name: 'Bulwark Pump', kind: 'Shotgun', model: 'w_pump', ammo: 'shells', dmg: 10.4, pellets: 10, head: 1.7, rate: 1.0, mag: 5, reload: .62, perShell: true, spread: 2.5, moveSpread: .5, bloom: 0, kick: [3.4, .8], range: 60, falloff: [9, 28, .22], struct: 9, zoom: 60, snd: 'shot_pump', hold: 'shotgun', pump: true, shake: 1.5 },
  auto: { name: 'Rumble Auto', kind: 'Auto Shotgun', model: 'w_auto', ammo: 'shells', dmg: 8.1, pellets: 10, head: 1.5, rate: 1.8, auto: true, mag: 8, reload: .5, perShell: true, spread: 3.0, moveSpread: .5, bloom: .2, kick: [2.2, .6], range: 55, falloff: [8, 25, .22], struct: 8, zoom: 60, snd: 'shot_auto', hold: 'shotgun', shake: 1.1 },
  sniper: { name: 'Longview Sniper', kind: 'Sniper Rifle', model: 'w_sniper', ammo: 'heavy', dmg: 105, head: 2.5, rate: .5, mag: 1, reload: 2.7, spread: .02, hipSpread: 3.2, moveSpread: .4, bloom: 0, kick: [4.2, .6], range: 700, struct: 90, zoom: 16, scope: true, projectile: 'bullet', speed: 340, gravity: 9, snd: 'shot_sniper', hold: 'rifle', bolt: true, shake: 1.7 },
  pistol: { name: 'Dash Pistol', kind: 'Pistol', model: 'w_pistol', ammo: 'light', dmg: 25, head: 1.9, rate: 5.4, mag: 16, reload: 1.35, spread: .45, moveSpread: .7, bloom: .5, kick: [.85, .3], range: 160, falloff: [30, 80, .55], struct: 24, zoom: 56, snd: 'shot_pistol', hold: 'pistol', shake: .45 },
  launcher: { name: 'Comet Launcher', kind: 'Rocket Launcher', model: 'w_launcher', ammo: 'rockets', dmg: 105, head: 1, rate: .75, mag: 1, reload: 2.9, spread: .2, moveSpread: .4, bloom: 0, kick: [3, .5], range: 400, struct: 330, splash: 4.2, zoom: 52, projectile: 'rocket', speed: 44, gravity: 0, snd: 'shot_launcher', hold: 'launcher', shake: 1.6 },
  revolver: { name: 'Marshal Revolver', kind: 'Revolver', model: 'w_revolver', ammo: 'medium', dmg: 54, head: 2, rate: 1.7, mag: 6, reload: 2.0, spread: .3, moveSpread: .8, bloom: .5, kick: [2.1, .5], range: 220, falloff: [35, 95, .6], struct: 48, zoom: 50, snd: 'shot_revolver', hold: 'pistol', shake: .95, text: 'Hits hard, six at a time' },
  dmr: { name: 'Sentry Marksman', kind: 'Marksman Rifle', model: 'w_dmr', ammo: 'medium', dmg: 46, head: 2.1, rate: 2.8, mag: 14, reload: 2.4, spread: .12, moveSpread: 1.0, bloom: .55, kick: [1.2, .35], range: 420, falloff: [110, 240, .75], struct: 40, zoom: 24, sight: true, snd: 'shot_dmr', hold: 'rifle', shake: .7, text: 'One precise shot per click, strong far away' },
  lmg: { name: 'Goliath LMG', kind: 'Light Machine Gun', model: 'w_lmg', ammo: 'medium', dmg: 24, head: 1.5, rate: 8.5, auto: true, mag: 80, reload: 4.2, spread: .8, moveSpread: 1.5, bloom: .14, kick: [.42, .34], range: 240, falloff: [45, 110, .6], struct: 34, zoom: 50, sight: true, snd: 'shot_lmg', hold: 'rifle', shake: .5, text: 'Eighty rounds, tears builds apart' },
  double: { name: 'Twinshot', kind: 'Double-Barrel Shotgun', model: 'w_double', ammo: 'shells', dmg: 11, pellets: 12, head: 1.4, rate: 2.6, mag: 2, reload: 2.1, spread: 4.2, moveSpread: .4, bloom: .3, kick: [4.2, 1.1], range: 40, falloff: [6, 19, .15], struct: 11, zoom: 62, snd: 'shot_double', hold: 'shotgun', shake: 1.8, text: 'Two huge shots, only up close' },
  quiet: { name: 'Whisper SMG', kind: 'Silenced SMG', model: 'w_quiet', ammo: 'light', dmg: 21, head: 1.7, rate: 8.5, auto: true, mag: 30, reload: 1.9, spread: .5, moveSpread: .7, bloom: .16, kick: [.3, .2], range: 170, falloff: [30, 75, .55], struct: 19, zoom: 50, sight: true, quiet: true, snd: 'shot_quiet', hold: 'rifle', shake: .22, text: 'Almost silent, bots far away do not hear it' },
  bow: { name: 'Falcon Crossbow', kind: 'Crossbow', model: 'w_bow', ammo: 'heavy', dmg: 82, head: 2.2, rate: 1.2, mag: 1, reload: 1.35, spread: .04, hipSpread: 1.1, moveSpread: .4, bloom: 0, kick: [1.2, .3], range: 420, struct: 60, zoom: 26, sight: true, quiet: true, projectile: 'bolt', speed: 125, gravity: 13, snd: 'shot_bow', hold: 'rifle', shake: .6, text: 'Silent bolts that drop with distance' },
  anvil: { name: 'Anvil', kind: 'Heavy Assault Rifle', model: 'w_heavy', ammo: 'medium', dmg: 42, head: 1.7, rate: 3.6, auto: true, mag: 22, reload: 2.6, spread: .3, moveSpread: 1.1, bloom: .4, kick: [.95, .36], range: 280, falloff: [65, 150, .66], struct: 44, zoom: 44, sight: true, snd: 'shot_heavy', hold: 'rifle', shake: .75, text: 'Slow and heavy, every bullet counts' },
  twin: { name: 'Twin Vipers', kind: 'Dual Pistols', model: 'w_twin', each: 'w_viper', ammo: 'light', dmg: 22, head: 1.75, rate: 7.6, auto: true, mag: 26, reload: 2.1, spread: .85, moveSpread: .6, bloom: .26, kick: [.5, .34], range: 150, falloff: [24, 65, .5], struct: 20, zoom: 58, snd: 'shot_twin', hold: 'dual', shake: .38, text: 'One in each hand, they fire in turn' },
  wasp: { name: 'Wasp', kind: 'Machine Pistol', model: 'w_wasp', ammo: 'light', dmg: 14.5, head: 1.55, rate: 14, auto: true, mag: 26, reload: 1.5, spread: 1.05, moveSpread: .6, bloom: .17, kick: [.3, .36], range: 110, falloff: [15, 42, .45], struct: 14, zoom: 60, snd: 'shot_wasp', hold: 'pistol', shake: .28, text: 'Empty in two seconds, terrible for anybody close' },
  spin: { name: 'Cyclone', kind: 'Minigun', model: 'w_spin', ammo: 'light', dmg: 16, head: 1.4, rate: 14, auto: true, mag: 120, reload: 4.6, spread: 1.15, moveSpread: 1.5, bloom: .05, kick: [.2, .24], range: 200, falloff: [32, 90, .5], struct: 27, zoom: 58, wind: .8, snd: 'shot_spin', hold: 'low', shake: .34, text: 'Needs a moment to spin up, then nothing stays standing. Aim to keep it spinning' },
  hunt: { name: 'Timberline', kind: 'Hunting Rifle', model: 'w_hunt', ammo: 'heavy', dmg: 86, head: 2.2, rate: 1.2, mag: 1, reload: 1.5, spread: .03, hipSpread: .9, moveSpread: .5, bloom: 0, kick: [3.2, .5], range: 600, struct: 70, zoom: 38, sight: true, projectile: 'bullet', speed: 300, gravity: 10, snd: 'shot_hunt', hold: 'rifle', bolt: true, shake: 1.4, text: 'One strong bullet, no scope, quickly loaded again' },
  semi: { name: 'Echo', kind: 'Semi-Auto Sniper', model: 'w_semi', ammo: 'heavy', dmg: 64, head: 2.2, rate: 1.4, mag: 5, reload: 3, spread: .03, hipSpread: 3, moveSpread: .5, bloom: .5, kick: [2.7, .55], range: 650, struct: 62, zoom: 18, scope: true, projectile: 'bullet', speed: 320, gravity: 9, snd: 'shot_semi', hold: 'rifle', shake: 1.2, text: 'Five shots through the scope before it needs a new magazine' },
  lever: { name: 'Frontier', kind: 'Lever-Action Rifle', model: 'w_lever', ammo: 'medium', dmg: 54, head: 2, rate: 1.75, mag: 8, reload: .42, perShell: true, spread: .14, moveSpread: .9, bloom: .5, kick: [1.8, .4], range: 330, falloff: [80, 180, .7], struct: 46, zoom: 36, sight: true, snd: 'shot_lever', hold: 'rifle', lever: true, shake: .95, text: 'Loads bullet by bullet and can shoot in between' },
  nade: { name: 'Skipper', kind: 'Grenade Launcher', model: 'w_nade', ammo: 'rockets', dmg: 74, head: 1, rate: 1.15, mag: 4, reload: .8, perShell: true, spread: .3, moveSpread: .5, bloom: .2, kick: [2, .5], range: 90, struct: 230, splash: 3.8, zoom: 58, projectile: 'lob', speed: 31, gravity: 17, fuse: 1.7, snd: 'shot_nade', hold: 'rifle', shake: 1, text: 'Grenades that bounce round corners. They go off when they touch somebody' },
  charge: { name: 'Hammerfall', kind: 'Charge Shotgun', model: 'w_charge', ammo: 'shells', dmg: 11, pellets: 10, head: 1.55, rate: 1.25, mag: 4, reload: .68, perShell: true, spread: 3, moveSpread: .5, bloom: 0, kick: [3.6, .8], range: 60, falloff: [10, 30, .22], struct: 10, zoom: 60, charge: .95, snd: 'shot_charge', hold: 'shotgun', pump: true, shake: 1.6, text: 'Hold to charge, let go to fire. Full charge hits twice as hard' },
  // only ever legendary, each with something no other weapon can do
  rail: { name: 'Stormlance', kind: 'Lightning Rifle', only: 4, model: 'w_rail', ammo: 'heavy', dmg: 78, head: 1.8, rate: .75, mag: 4, reload: 3, spread: .05, hipSpread: 1.4, moveSpread: .5, bloom: 0, kick: [3.4, .6], range: 420, struct: 120, zoom: 34, sight: true, pierce: 4, trace: 'bolt', flash: [.5, 1.5, 2.6], snd: 'shot_rail', hold: 'rifle', shake: 1.5, text: 'Lightning goes straight through walls' },
  ember: { name: 'Cinder Maw', kind: 'Fire Shotgun', only: 4, model: 'w_ember', ammo: 'shells', dmg: 7.4, pellets: 10, head: 1.4, rate: 1.15, mag: 6, reload: .55, perShell: true, spread: 3.2, moveSpread: .5, bloom: .1, kick: [2.8, .7], range: 34, falloff: [8, 24, .25], struct: 8, zoom: 60, burn: 4, flash: [2.6, 1, .25], snd: 'shot_ember', hold: 'shotgun', pump: true, shake: 1.4, text: 'Sets people on fire, wood burns fast' },
  frost: { name: 'Glacier', kind: 'Frost Rifle', only: 4, model: 'w_frost', ammo: 'medium', dmg: 20, head: 1.6, rate: 7.2, auto: true, mag: 32, reload: 2.2, spread: .4, moveSpread: .9, bloom: .2, kick: [.42, .24], range: 240, falloff: [50, 120, .6], struct: 24, zoom: 46, sight: true, chill: 1.6, flash: [.9, 1.7, 2.4], snd: 'shot_frost', hold: 'rifle', shake: .42, text: 'Every hit slows the target down' },
  solar: { name: 'Solaris', kind: 'Golden Rifle', only: 4, model: 'w_solar', ammo: 'medium', dmg: 30, head: 1.8, rate: 6.2, auto: true, mag: 35, reload: 2.1, spread: .3, moveSpread: .9, bloom: .24, kick: [.5, .24], range: 280, falloff: [65, 150, .65], struct: 32, zoom: 42, sight: true, leech: 4, flash: [2.6, 1.9, .5], snd: 'shot_solar', hold: 'rifle', shake: .5, text: 'Every hit gives you 4 shield' },
  gale: { name: 'Gale Cannon', kind: 'Air Cannon', only: 4, model: 'w_gale', ammo: 'air', dmg: 14, head: 1, rate: 1.1, mag: 3, reload: 3.2, spread: .3, moveSpread: .3, bloom: 0, kick: [2.2, .5], range: 200, struct: 0, splash: 5.4, zoom: 60, projectile: 'gust', speed: 62, gravity: 0, flash: [1.2, 2.2, 2.2], snd: 'shot_gale', hold: 'rifle', shake: 1.1, text: 'Blows everybody away. Aim at your feet to jump. Needs no ammo' },
  pull: { name: 'Undertow', kind: 'Gravity Cannon', only: 4, model: 'w_pull', ammo: 'air', dmg: 5, head: 1, rate: .9, mag: 2, reload: 3.8, spread: .2, moveSpread: .3, bloom: 0, kick: [2.4, .5], range: 200, struct: 0, splash: 7, zoom: 58, projectile: 'orb', speed: 40, gravity: 0, hum: 1.7, flash: [1.7, .6, 2.6], snd: 'shot_pull', hold: 'rifle', shake: 1.1, text: 'Pulls everybody close by into one spot. Needs no ammo' },
  bounce: { name: 'Prism', kind: 'Crystal Rifle', only: 4, model: 'w_bounce', ammo: 'medium', dmg: 27, head: 1.7, rate: 5.4, auto: true, mag: 30, reload: 2.2, spread: .25, moveSpread: .8, bloom: .2, kick: [.5, .24], range: 240, falloff: [60, 140, .65], struct: 26, zoom: 46, sight: true, bounce: 3, flash: [2.2, .9, 2.2], snd: 'shot_bounce', hold: 'rifle', shake: .46, text: 'Shots bounce off walls, up to three times, and get stronger' },
  swarm: { name: 'Firefly', kind: 'Swarm Launcher', only: 4, model: 'w_swarm', ammo: 'heavy', dmg: 21, head: 1, rate: .62, burst: 4, burstGap: .13, mag: 8, reload: 3.1, spread: 2.2, moveSpread: .3, bloom: 0, kick: [.9, .5], range: 220, struct: 60, splash: 2.1, zoom: 52, projectile: 'mite', speed: 36, gravity: 0, seek: 3.1, flash: [2.4, 1.6, .5], snd: 'shot_swarm', hold: 'launcher', shake: .6, text: 'Four small rockets that fly after whoever you aim at' },
};

export const CONSUMABLES = {
  medkit: { name: 'Med Kit', kind: 'Heals to full', model: 'i_medkit', time: 6, stack: 3, rarity: 1, heal: 100, snd: 'bandage' },
  bandage: { name: 'Bandage', kind: 'Heals 15, up to 75', model: 'i_bandage', time: 2.6, stack: 15, rarity: 0, heal: 15, cap: 75, snd: 'bandage', drop: 5 },
  mini: { name: 'Mini Shield', kind: '+25 shield, up to 50', model: 'i_mini', time: 1.9, stack: 6, rarity: 1, shield: 25, cap: 50, snd: 'drink', drop: 3 },
  shield: { name: 'Shield Potion', kind: '+50 shield', model: 'i_shield', time: 4, stack: 3, rarity: 2, shield: 50, snd: 'drink' },
  grenade: { name: 'Grenade', kind: 'Throwable', model: 'i_grenade', time: 0, stack: 6, rarity: 0, throwable: true, dmg: 90, struct: 260, splash: 4.4, drop: 3 },
  shock: { name: 'Shockwave', kind: 'Throws everybody close by, no damage', model: 'i_shock', time: 0, stack: 6, rarity: 3, throwable: true, push: 25, lift: 16, splash: 5.6, drop: 2 },
};

/** a trap lies on a wall, a floor or under a ceiling. arm, wait, reload: seconds until it is ready, from the click to the spikes, and until it can do it again */
export const TRAPS = {
  spikes: { name: 'Spike Trap', kind: 'Goes on walls, floors and ceilings', model: 'm_trap', rarity: 2, drop: 1, max: 10, dmg: 150, arm: 1, wait: .42, reload: 5 },
};

export const MATERIALS = {
  wood: { name: 'Wood', model: 'm_wood', hp: 150, start: 70, grow: 3.5, color: '#d9944a', icon: '🪵', hit: ['hit_wood1', 'hit_wood2'], pick: ['pick_wood1', 'pick_wood2', 'pick_wood3'] },
  stone: { name: 'Stone', model: 'm_stone', hp: 300, start: 85, grow: 9, color: '#c2b6a5', icon: '🧱', hit: ['hit_stone1', 'hit_stone2'], pick: ['pick_stone1', 'pick_stone2', 'pick_stone3'] },
  metal: { name: 'Metal', model: 'm_metal', hp: 450, start: 95, grow: 16, color: '#8ea9c6', icon: '🔩', hit: ['hit_metal1', 'hit_metal2'], pick: ['pick_metal1', 'pick_metal2'] },
};
export const MAT_MAX = 999, BUILD_COST = 10;

// ---------------------------------------------------------------- cosmetics (all original designs)
// The characters are the ones of the page: whatever is in custom/skins.json (custom.js puts it in here). The game itself only has this plain figure, which steps in while there are none.
// how: how a thing is unlocked. free | shop (price) | pass (battle pass) | level (n) | stat (goal of a counter) | season (reward road of a season, see seasons.js) | gone (nobody can get it right now).
// What belongs to the page itself is given its place in stock.js, which can also move the things of the game: cup (true: a prize in any cup, or the names of cups), always (in the shop every night)
export const COLLECTIONS = { custom: 'Custom' };
export const OUTFITS = {
  ranger: { name: 'Drifter', sex: 'm', rarity: 0, how: ['free'], desc: 'Stands in until this page has skins of its own.' },
};
/** who can be worn */
export const wardrobe = () => { const L = Object.keys(OUTFITS).filter(k => OUTFITS[k].custom); return L.length ? L : ['ranger']; };
/** the character everybody has */
export const starter = () => { const L = wardrobe(); return L.find(k => OUTFITS[k].how?.[0] === 'free') || L[0]; };
/** the character that is shown for an id: the same one if it is there, otherwise the one everybody has */
export const skinFor = id => Object.hasOwn(OUTFITS, id) && OUTFITS[id].custom ? id : starter();
/** AI friend number i, dummy number i: they share out what there is */
export const skinNo = i => { const L = wardrobe(); return L[i % L.length]; };
export const BACKBLING = {
  none: { name: 'None', rarity: 0, price: 0 }, pack: { name: 'Field Pack', model: 'b_pack', rarity: 0, price: 0 }, shield: { name: 'Sun Shield', model: 'b_shield', rarity: 1, price: 300 }, drone: { name: 'Buddy Drone', model: 'b_drone', rarity: 2, price: 500 },
  jet: { name: 'Twin Jet', model: 'b_jet', rarity: 3, price: 700 }, wings: { name: 'Prism Wings', model: 'b_wings', rarity: 4, price: 1000 },
  shell: { name: 'Slow Shell', model: 'b_shell', rarity: 1, price: 300 }, books: { name: 'Late Returns', model: 'b_books', rarity: 1, price: 300 }, tyre: { name: 'Spare Tyre', model: 'b_tyre', rarity: 2, price: 500 }, hive: { name: 'Hive Mind', model: 'b_hive', rarity: 2, price: 500 }, buckler: { name: 'Shield Wall', model: 'b_buckler', rarity: 2, price: 500 },
  cub: { name: 'Little Bamboo', model: 'b_cub', rarity: 3, price: 700 }, tank: { name: 'Deep Breath', model: 'b_tank', rarity: 3, price: 700 }, amp: { name: 'Feedback', model: 'b_amp', rarity: 3, price: 700 },
  basket: { name: 'Egg Basket', model: 'b_basket', rarity: 1, price: 0, how: ['season'] }, float: { name: 'Pool Float', model: 'b_float', rarity: 1, price: 0, how: ['season'] }, coffin: { name: 'Night Case', model: 'b_coffin', rarity: 1, price: 0, how: ['season'] }, boombox: { name: 'Boombox', model: 'b_boombox', rarity: 1, price: 0, how: ['season'] },
  volcano: { name: 'Pocket Volcano', model: 'b_volcano', rarity: 2, price: 0, how: ['season'] }, saturn: { name: 'Ringed World', model: 'b_saturn', rarity: 2, price: 0, how: ['season'] }, scarab: { name: 'Scarab', model: 'b_scarab', rarity: 2, price: 0, how: ['season'] },
};
export const PICKAXES = {
  default: { name: 'Prospector', model: 'p_default', rarity: 0, price: 0 }, hammer: { name: 'Bell Ringer', model: 'p_hammer', rarity: 2, price: 500 }, ice: { name: 'Glacier Pick', model: 'p_ice', rarity: 3, price: 0, how: ['season'] }, neon: { name: 'Neon Edge', model: 'p_neon', rarity: 4, price: 1200 },
  stop: { name: 'Full Stop', model: 'p_stop', rarity: 1, price: 300 }, pencil: { name: 'Number Two', model: 'p_pencil', rarity: 1, price: 300 }, pan: { name: 'Cast Iron', model: 'p_pan', rarity: 2, price: 500 }, wrench: { name: 'Torque', model: 'p_wrench', rarity: 2, price: 500 }, lolly: { name: 'Sweet Tooth', model: 'p_lolly', rarity: 2, price: 500 },
  dipper: { name: 'Honey Dipper', model: 'p_dipper', rarity: 3, price: 800 }, battleaxe: { name: 'Raider', model: 'p_battleaxe', rarity: 3, price: 800 }, trident: { name: 'Tidecaller', model: 'p_trident', rarity: 3, price: 800 }, staff: { name: 'Moonstaff', model: 'p_staff', rarity: 4, price: 1200 }, axe: { name: 'Stage Diver', model: 'p_axe', rarity: 4, price: 1200 },
  crowbar: { name: 'Pry Day', model: 'p_crowbar', rarity: 0, price: 0 }, broom: { name: 'Clean Sweep', model: 'p_broom', rarity: 1, price: 300 }, grill: { name: 'Extra Mustard', model: 'p_grill', rarity: 2, price: 500 }, golf: { name: 'Hole in One', model: 'p_golf', rarity: 2, price: 500 }, pony: { name: 'Hobby Horse', model: 'p_pony', rarity: 2, price: 500 },
  drill: { name: 'Deep Dig', model: 'p_drill', rarity: 3, price: 800 }, icicle: { name: 'Cold Snap', model: 'p_icicle', rarity: 3, price: 800 }, rocket: { name: 'Lift Off', model: 'p_rocket', rarity: 4, price: 1200 }, volt: { name: 'Short Circuit', model: 'p_volt', rarity: 4, price: 1200 },
  bloom: { name: 'First Bloom', model: 'p_bloom', rarity: 2, price: 0, how: ['season'] }, paddle: { name: 'Paddle Out', model: 'p_paddle', rarity: 2, price: 0, how: ['season'] }, scythe: { name: 'Midnight Reaper', model: 'p_scythe', rarity: 3, price: 0, how: ['season'] }, keytar: { name: 'Keytar', model: 'p_keytar', rarity: 3, price: 0, how: ['season'] },
  magma: { name: 'Moltenbite', model: 'p_magma', rarity: 3, price: 0, how: ['season'] }, star: { name: 'Wishmaker', model: 'p_star', rarity: 3, price: 0, how: ['season'] }, khopesh: { name: 'Khopesh', model: 'p_khopesh', rarity: 3, price: 0, how: ['season'] },
};
export const GLIDERS = {
  canopy: { name: 'Regatta Canopy', model: 'g_canopy', rarity: 0, price: 0 }, wing: { name: 'Delta Wing', model: 'g_wing', rarity: 2, price: 500 }, manta: { name: 'Sky Manta', model: 'g_manta', rarity: 4, price: 1200 },
  paper: { name: 'Paper Plane', model: 'g_paper', rarity: 1, price: 300 }, leaf: { name: 'Autumn Leaf', model: 'g_leaf', rarity: 2, price: 500 }, balloons: { name: 'Party Lift', model: 'g_balloons', rarity: 2, price: 500 }, biplane: { name: 'Red Biplane', model: 'g_biplane', rarity: 3, price: 800 }, jelly: { name: 'Moon Jelly', model: 'g_jelly', rarity: 3, price: 800 },
  dragon: { name: 'Festival Dragon', model: 'g_dragon', rarity: 4, price: 1200 },
  trooper: { name: 'First Flight', model: 'g_trooper', rarity: 0, price: 0 }, hen: { name: 'Early Bird', model: 'g_hen', rarity: 3, price: 800 }, owl: { name: 'Night Owl', model: 'g_owl', rarity: 3, price: 800 }, wyrm: { name: 'Gilded Wyrm', model: 'g_wyrm', rarity: 4, price: 1200 },
  kite: { name: 'Petal Kite', model: 'g_kite', rarity: 2, price: 0, how: ['season'] }, parasol: { name: 'Beach Parasol', model: 'g_parasol', rarity: 2, price: 0, how: ['season'] }, bat: { name: 'Night Wings', model: 'g_bat', rarity: 3, price: 0, how: ['season'] }, hover: { name: 'Nightrider', model: 'g_hover', rarity: 3, price: 0, how: ['season'] },
  phoenix: { name: 'Phoenix', model: 'g_phoenix', rarity: 4, price: 0, how: ['season'] }, saucer: { name: 'Flying Saucer', model: 'g_saucer', rarity: 4, price: 0, how: ['season'] }, carpet: { name: 'Flying Carpet', model: 'g_carpet', rarity: 3, price: 0, how: ['season'] },
};
// loop: repeats until cancelled. move: legs keep walking while the upper body performs. snd: emote sound, looped with the dance. The moves are recorded from real dancers (tools/mocap.py)
export const EMOTE_CATS = { dance: 'Dances', funny: 'Funny', celebrate: 'Celebration', victory: 'Victory', idle: 'Idle', social: 'Social' };
const em = (name, clip, cat, icon, rarity, price, snd, o) => ({ name, clip, cat, icon, rarity, price, snd, loop: true, ...o }), ONCE = { loop: false }, earn = (...how) => ({ how });
export const EMOTES = {
  hello: em('Hey There', 'hello', 'social', '👋', 0, 0, 'e_hey', ONCE), twist: em('Old School Twist', 'twist', 'dance', '🕺', 0, 0, 'e_twist'), jacks: em('Jumping Jacks', 'jacks', 'celebrate', '🏋️', 0, 0, 'e_drill'), curtain: em('Take a Bow', 'curtain', 'social', '🎭', 0, 0, 'e_tada', ONCE),
  boxer: em('Shadow Boxer', 'boxer', 'celebrate', '🥊', 1, 300, 'e_ring'), taichi: em('Slow Flow', 'taichi', 'idle', '🧘', 1, 300, 'e_calm'), monkey: em('Monkey Business', 'monkey', 'funny', '🐒', 2, 500, 'e_monkey'), barnyard: em('Barnyard Bop', 'barnyard', 'funny', '🐔', 2, 500, 'e_barn'), zombiemarch: em('Zombie March', 'zombiemarch', 'funny', '🧟', 2, 500, 'e_zombie', { move: true }),
  boogie: em('Boogie Down', 'boogie', 'dance', '🪩', 2, 500, 'e_boogie'), pumpstep: em('Side Pump', 'pumpstep', 'dance', '👟', 2, 500, 'e_pump'), handy: em('Hands On', 'handy', 'dance', '🙌', 2, 500, 'e_hands'), stomp: em('Big Stomp', 'stomp', 'dance', '🦍', 2, 500, 'e_stomp'), whirl: em('Whirlwind', 'whirl', 'dance', '🌀', 2, 500, 'e_whirl'), charleston: em('Roaring Steps', 'charleston', 'dance', '🎷', 2, 500, 'e_swing'), cartwheel: em('Cartwheel', 'cartwheel', 'celebrate', '🎡', 2, 500, 'e_cheer', ONCE),
  cartoon: em('Toon Time', 'cartoon', 'dance', '🎩', 3, 800, 'e_toon'), temple: em('Temple Dance', 'temple', 'dance', '🏯', 3, 800, 'e_temple'), cruise: em('Cruise Control', 'cruise', 'dance', '🚗', 3, 800, 'e_cruise'), festival: em('Festival Steps', 'festival', 'dance', '🪔', 3, 800, 'e_fest'), salsa: em('Salsa Night', 'salsa', 'dance', '💃', 3, 800, 'e_salsa'), backslide: em('Backslide', 'backslide', 'dance', '🌙', 3, 800, 'e_slide'), sideflip: em('Side Flip', 'sideflip', 'victory', '🤾', 3, 800, 'e_tada', ONCE), backflip: em('Backflip', 'backflip', 'celebrate', '🤸', 3, 800, 'e_tada', ONCE),
  streetspin: em('Street Spin', 'streetspin', 'dance', '🧢', 4, 1200, 'e_spin'), breaks: em('Floor Breaker', 'breaks', 'dance', '🔥', 4, 1200, 'e_break'), handstand: em('Upside Down', 'handstand', 'dance', '🙃', 4, 1200, 'e_hand'), hero: em('Hero Time', 'hero', 'victory', '🏆', 4, 0, 'e_hero', earn('stat', 'wins', 3, 'Win 3 matches')),
  penguin: em('Penguin Waddle', 'penguin', 'funny', '🐧', 2, 0, 'e_waddle', earn('season')), bear: em('Polar Bear Boogie', 'bear', 'dance', '🐻', 3, 0, 'e_bear', earn('season')), icedance: em('Ice Dancer', 'icedance', 'victory', '⛸️', 3, 0, 'e_ice', { loop: false, how: ['season'] }),
};
/** the pictures behind the loading bar all come out of custom/loading-screens.json. without any there is only the evening sky */
export const LOADINGS = { plain: { name: 'Evening Sky', rarity: 0, price: 0 } };
/** patterns for the guns, drawn in wraps.js. size: how often it repeats in a metre, flow: how fast it moves. own ones come out of custom/wraps.json */
const wr = (name, rarity, size, flow) => ({ name, rarity, price: [0, 200, 300, 500, 700][rarity], size, ...(flow ? { flow } : {}) });
export const WRAPS = {
  none: { name: 'No Wrap', rarity: 0, price: 0 }, camo: wr('Backcountry', 1, 2.2), candy: wr('Candy Stripe', 1, 2.4), dots: wr('Gumballs', 1, 2.6), check: wr('Pit Stop', 2, 2.4), tiger: wr('Big Cat', 2, 2.2), comb: wr('Honeycomb', 2, 2.6),
  board: wr('Circuit', 2, 2), tide: wr('High Tide', 3, 2.6), scale: wr('Wyrmscale', 3, 2.8), space: wr('Deep Space', 3, 1.8, [.012, .006]), molten: wr('Lava Flow', 4, 2, [.03, .012]), gold: wr('Golden Facets', 4, 2.4), slick: wr('Oil Slick', 4, 1.5, [.05, .03]),
};
/** songs for the lobby (assets/audio/track_*.mp3). it is silent there until somebody has one and chooses it. own ones come out of custom/music.json */
const mu = (name, rarity, desc) => ({ name, rarity, price: [0, 200, 300, 500, 700][rarity], desc });
export const MUSIC = {
  none: { name: 'No Music', rarity: 0, price: 0, desc: 'The lobby stays quiet.' }, rain: mu('Rainy Window', 1, 'Slow and soft, for a quiet evening.'), coast: mu('Coastline', 1, 'An easy beat for a sunny day.'), route: mu('Bus Route', 2, 'Funk with horns and a busy bass.'), score: mu('High Score', 2, 'An old arcade machine with a new beat.'),
  mile: mu('Neon Mile', 3, 'A synth drive through the night.'), circle: mu('Last Circle', 3, 'Deep bass for when it gets close.'), summit: mu('Summit', 4, 'An orchestra climbs a mountain.'), lift: mu('Ready for Launch', 4, 'The song of the trailer.'),
};
export const COSMETICS = { outfit: OUTFITS, back: BACKBLING, pickaxe: PICKAXES, glider: GLIDERS, emote: EMOTES, loading: LOADINGS, wrap: WRAPS, music: MUSIC };
export const COSMETIC_LABEL = { outfit: 'Characters', back: 'Back Bling', pickaxe: 'Pickaxes', glider: 'Gliders', emote: 'Emotes', loading: 'Loading Screens', wrap: 'Wraps', music: 'Music' };

/** what a thing costs in the shop, or null when it is earned another way */
export const priceOf = (slot, id) => { const c = COSMETICS[slot][id]; return c.how ? c.how[0] === 'shop' ? c.how[1] : null : c.price; };
export const CURRENCY = 'Drift Coins';

// battle pass: one reward per level
export const PASS = [
  { coins: 100 }, { item: ['emote', 'boxer'] }, { coins: 100 }, { coins: 150 }, { item: ['back', 'shield'] }, { coins: 150 }, { coins: 300 }, { coins: 200 }, { item: ['glider', 'wing'] }, { coins: 200 },
  { item: ['pickaxe', 'hammer'] }, { item: ['emote', 'boogie'] }, { coins: 300 }, { coins: 200 }, { item: ['back', 'drone'] }, { coins: 250 }, { item: ['emote', 'barnyard'] }, { coins: 300 }, { item: ['pickaxe', 'neon'] }, { coins: 500 },
  { coins: 200 }, { item: ['emote', 'streetspin'] }, { coins: 200 }, { item: ['back', 'wings'] }, { item: ['glider', 'manta'] },
];

// ---------------------------------------------------------------- experience: [xp, label shown in the match]
export const XP = {
  chest: [100, 'Chest searched'], ammo: [25, 'Ammo box opened'], elim: [250, 'Elimination'], knock: [50, 'Opponent knocked'], revive: [200, 'Teammate revived'], reboot: [300, 'Teammate rebooted'], card: [50, 'Reboot card collected'], win: [500, 'Match victory'], circle: [60, 'Storm circle survived'],
  place: [75, 'New place discovered'], land: [25, 'Landed'], collect: [5, 'Item collected'], rare: [40, 'Rare find'], find: [50, 'Season find'], build: [2, 'Building'], heads: [20, 'Headshot'], round: [50, 'Round won'], target: [4, 'Target hit'], top: [150, 'Top ten finish'], quest: [0, 'Challenge complete'],
};
export const COINS = { elim: 12, win: 120, place: [40, 25, 15, 10, 5], round: 6, duel: 30, max: 400 };

// repeatable challenges and milestones that pay once. the challenges of a season are in seasons.js
export const QUESTS = [
  { id: 'elims', text: 'Eliminate opponents', stat: 'elims', goal: 10, xp: 1500, coins: 100 }, { id: 'chests', text: 'Open chests', stat: 'chests', goal: 12, xp: 1000, coins: 75 }, { id: 'builds', text: 'Build structures', stat: 'builds', goal: 100, xp: 1200, coins: 75 },
  { id: 'edits', text: 'Edit your builds', stat: 'edits', goal: 20, xp: 800, coins: 60 }, { id: 'revives', text: 'Revive teammates', stat: 'revives', goal: 3, xp: 1200, coins: 100 }, { id: 'reboots', text: 'Reboot a teammate', stat: 'reboots', goal: 1, xp: 1500, coins: 120 },
  { id: 'harvest', text: 'Harvest materials', stat: 'harvest', goal: 1500, xp: 1000, coins: 75 }, { id: 'heads', text: 'Land headshots', stat: 'headshots', goal: 15, xp: 1200, coins: 100 }, { id: 'top10', text: 'Finish in the top 10', stat: 'top10', goal: 3, xp: 1500, coins: 100 },
  { id: 'places', text: 'Discover named places', stat: 'places', goal: 5, xp: 900, coins: 60 }, { id: 'win', text: 'Win a match', stat: 'wins', goal: 1, xp: 3000, coins: 300 }, { id: 'dist', text: 'Travel on foot (m)', stat: 'distance', goal: 5000, xp: 800, coins: 50 }, { id: 'range', text: 'Break practice targets', stat: 'targets', goal: 30, xp: 600, coins: 50 },
];
export const MILESTONES = [
  { id: 'm_elim25', text: 'Eliminate 25 opponents', stat: 'elims', goal: 25, coins: 150 }, { id: 'm_elim100', text: 'Eliminate 100 opponents', stat: 'elims', goal: 100, coins: 400 }, { id: 'm_win1', text: 'Win your first match', stat: 'wins', goal: 1, coins: 200 }, { id: 'm_win10', text: 'Win 10 matches', stat: 'wins', goal: 10, coins: 800 },
  { id: 'm_chest100', text: 'Open 100 chests', stat: 'chests', goal: 100, coins: 300 }, { id: 'm_play10', text: 'Play 10 matches', stat: 'matches', goal: 10, coins: 150 }, { id: 'm_play50', text: 'Play 50 matches', stat: 'matches', goal: 50, coins: 500 }, { id: 'm_rev10', text: 'Revive 10 teammates', stat: 'revives', goal: 10, coins: 250 },
];
/** how good the AI players are. the same for everybody and nothing to choose: they only fill the places that no real player takes */
export const BOT_LEVEL = 'medium';
/** the names of all levels, for whoever makes an island of their own */
export const DIFFICULTY = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
export const TEAM_COLORS = ['#38d6ff', '#ffc93c', '#7dff6b', '#ff8bd8'];
/** the two sides of a versus match */
export const SIDES = [{ name: 'Blue', color: '#2f7dff', soft: '#7db4ff' }, { name: 'Red', color: '#ff3d47', soft: '#ff8c92' }];

/** br: battle royale. lives: whoever is out comes back after `respawn` seconds as long as somebody of the squad stands, until storm circle number `lives` is marked;
 *  quick: a match of one minute. everybody hangs on a parachute `drop` metres above the same place and is armed already (storm.js has the circles), pay: share of the usual XP and coins, because it is over so soon.
 *  siphon: health and shield for an elimination, cap: how much of each material fits in the bag, harvest: how much faster materials come in, wait: seconds before the bus leaves. versus: two sides, red and blue. rounds: a side that is down loses a point, otherwise every elimination is one.
 *  online: strangers meet in it. friends: online only together with a party, alone it runs in this browser */
export const MODES = {
  solo: { name: 'Solo', sub: '100 players, last one standing', map: 'island', team: 1, players: 100, br: true, online: true },
  duos: { name: 'Duos', sub: '50 teams of two', map: 'island', team: 2, players: 100, br: true, online: true },
  trios: { name: 'Trios', sub: '33 teams of three', map: 'island', team: 3, players: 99, br: true, online: true },
  squads: { name: 'Squads', sub: '25 teams of four', map: 'island', team: 4, players: 100, br: true, online: true },
  cwsolo: { name: 'Crosswater Solo', sub: 'New island: rivers, docks, snowy peaks', map: 'crosswater', fresh: true, team: 1, players: 100, br: true, online: true },
  cwduos: { name: 'Crosswater Duos', sub: 'The island of rivers, 50 teams of two', map: 'crosswater', fresh: true, team: 2, players: 100, br: true, online: true },
  cwtrios: { name: 'Crosswater Trios', sub: 'The island of rivers, 33 teams of three', map: 'crosswater', fresh: true, team: 3, players: 99, br: true, online: true },
  cwsquads: { name: 'Crosswater Squads', sub: 'The island of rivers, 25 teams of four', map: 'crosswater', fresh: true, team: 4, players: 100, br: true, online: true },
  homestead: { name: 'Homestead', sub: 'Farms, green hills, 15 squads', map: 'homestead', fresh: true, team: 4, players: 60, br: true, online: true },
  reload: { name: 'Reload', sub: 'Small map, back in 15 seconds', map: 'reload', team: 4, players: 24, br: true, online: true, respawn: 15, lives: 4, wait: 4, siphon: 50, harvest: 1.6 },
  blitz: { name: 'Blitz', sub: 'One minute, everybody armed', map: 'reload', team: 4, players: 20, br: true, online: true, quick: true, drop: 34, siphon: 50, harvest: 2, pay: .4 },
  redblue: { name: 'Red vs Blue', sub: '4v4, two bases over the sea, first to 30', map: 'field', team: 4, players: 8, versus: true, goal: 30, infinite: true, respawn: 3, online: true },
  arena: { name: '1v1', sub: 'Steel deck over the sea, first to 5', map: 'arena', team: 1, players: 2, versus: true, rounds: true, goal: 5, infinite: true, respawn: 2, online: true },
  boxfight: { name: 'Box Fight', sub: 'A yard full of boxes, first to 5', map: 'box', team: 1, players: 2, versus: true, rounds: true, goal: 5, infinite: true, respawn: 2, online: true },
  practice: { name: 'Practice Range', sub: 'Targets, dummies, every weapon, respawns', map: 'range', team: 4, players: 4, infinite: true, respawn: 2, practice: true, online: true, friends: true },
  studio: { name: 'Island Studio', sub: 'An island a player made', map: 'studio', team: 4, players: 4, infinite: true, respawn: 1.5, creative: true, studio: true, online: true, friends: true },
  creative: { name: 'Creative', sub: 'The whole island, no storm, endless materials', map: 'island', team: 4, players: 4, infinite: true, respawn: 1.5, creative: true, online: true, friends: true },
};
/** Arena: the same battle royale matches, but each one moves the Arena points (ranks.js), an elimination heals, 500 of each material is the most, and they have a queue and best results of their own */
for (const k of ['solo', 'duos', 'trios', 'squads']) MODES['r_' + k] = { ...MODES[k], name: 'Arena ' + MODES[k].name, base: k, ranked: true, siphon: 50, cap: 500 };
/**
 * Tournaments (cups.js): `cup` matches with the same players. An elimination is worth `point`, and `steps` says what the place is worth: [still that many teams left, points]; a victory is always 100.
 * event: its name in a profile, base: the mode it is made from. Some have rules of their own: guns / rare: the only weapons (rare: the legendary ones), gold: every weapon is legendary,
 * nobuild: nobody can build, shield: what everybody starts with
 */
const cup = (id, base, title, steps, rules = {}) => { MODES['c_' + id] = { ...MODES[base], name: title + ' Cup', title, base, event: id, cup: 3, point: 10, steps: [...steps, [1, 100]], ...rules }; };
cup('solo', 'solo', 'Solo', [[50, 10], [25, 15], [10, 25]]);
cup('blitz', 'blitz', 'Blitz', [[8, 20], [4, 30]], { sub: 'Three matches of one minute', team: 1 });
cup('sniper', 'solo', 'Sniper', [[50, 10], [25, 15], [10, 25]], { sub: 'Only sniper rifles, crossbows and revolvers', guns: ['sniper', 'dmr', 'bow', 'revolver', 'hunt', 'semi'], rare: ['rail'], shield: 50 });
cup('shotgun', 'solo', 'Shotgun', [[50, 10], [25, 15], [10, 25]], { sub: 'Only shotguns. Get close', guns: ['pump', 'auto', 'double', 'charge'], rare: ['ember'], shield: 50 });
cup('gold', 'solo', 'Gold', [[50, 10], [25, 15], [10, 25]], { sub: 'Every weapon is legendary', gold: true, shield: 50 });
cup('nobuild', 'solo', 'No Build', [[50, 10], [25, 15], [10, 25]], { sub: 'Nobody can build, everybody starts with a shield', nobuild: true, shield: 50 });
cup('duos', 'duos', 'Duos', [[25, 10], [12, 15], [5, 25]]);
cup('trios', 'trios', 'Trios', [[16, 10], [8, 15], [4, 25]]);
cup('squads', 'squads', 'Squads', [[12, 10], [6, 15], [3, 25]]);
cup('reload', 'reload', 'Reload', [[3, 30]]);
/** knocked and rebooted: every number in one place */
/** carrying a knocked teammate. lift, drop: seconds, near: seconds to step up to whoever is lifted, speed: metres per second. lies: how far in front somebody lies who is lifted, looking back, and laid: where they end up, in sizes of a person */
export const CARRY = { lift: 1, drop: .75, near: .32, speed: 4.3, lies: 1.02, laid: { yaw: Math.PI / 2, x: .1, z: .85 } };
export const TEAMPLAY = { bleed: 2, crawl: 1.35, revive: 5, reviveHp: 30, reach: 2.2, cardLife: 150, reboot: 6, vanCool: 90 };
/** landing speed (m/s) to damage. 17.5 m/s is a drop of about 8 m, 29 m/s (22 m) is always fatal */
export const fallDamage = v => v <= 17.5 ? 0 : Math.round((v - 17.5) * 8.7);

export const BOT_NAMES = [
  'Juniper', 'Tango', 'Mossy', 'Quill', 'Bramble', 'Ziggy', 'Pepper', 'Nimbus', 'Rook', 'Sable', 'Waffle', 'Comet', 'Domino', 'Fizz', 'Gadget', 'Hazel', 'Indigo', 'Jinx', 'Koda', 'Lark',
  'Maple', 'Noodle', 'Onion', 'Pogo', 'Quartz', 'Rumble', 'Sprout', 'Toffee', 'Umber', 'Velcro', 'Widget', 'Yonder', 'Zephyr', 'Biscuit', 'Cinder', 'Dapple', 'Ember', 'Fennel', 'Acorn', 'Almond',
  'Amber', 'Anchor', 'Aspen', 'Badger', 'Bandit', 'Banjo', 'Basil', 'Beacon', 'Birch', 'Blip', 'Bolt', 'Bongo', 'Breezy', 'Brick', 'Bubbles', 'Button', 'Cactus', 'Caramel', 'Cedar', 'Chestnut',
  'Chilli', 'Clover', 'Cobalt', 'Cocoa', 'Copper', 'Coral', 'Cricket', 'Crumble', 'Dash', 'Denim', 'Dizzy', 'Dusty', 'Echo', 'Falcon', 'Feather', 'Ferret', 'Flint', 'Flick', 'Fox', 'Ginger',
  'Glitch', 'Granite', 'Gravel', 'Hopper', 'Hush', 'Icicle', 'Ivy', 'Jasper', 'Jellybean', 'Jolt', 'Karma', 'Kettle', 'Kiwi', 'Lemon', 'Lucky', 'Lynx', 'Magnet', 'Mango', 'Marble', 'Marlin',
  'Meadow', 'Mint', 'Mocha', 'Nacho', 'Nectar', 'Nova', 'Nutmeg', 'Oakley', 'Olive', 'Orbit', 'Otter', 'Paprika', 'Patch', 'Peach', 'Pebble', 'Pickle', 'Pixel', 'Plum', 'Pretzel', 'Pudding',
  'Puffin', 'Radish', 'Ripple', 'Rocket', 'Rusty', 'Saffron', 'Scooter', 'Shadow', 'Skipper', 'Sorbet', 'Sparrow', 'Spud', 'Static', 'Storm', 'Sunny', 'Tater', 'Thistle', 'Thunder', 'Tofu', 'Topaz',
  'Truffle', 'Tulip', 'Turbo', 'Twig', 'Vapor', 'Walnut', 'Whisker', 'Willow', 'Wobble', 'Yeti', 'Zigzag', 'Zuzu',
];
export const FRIENDS = [
  { id: 'maple', name: 'Maple', note: 'Loves shotguns, builds a lot' }, { id: 'rook', name: 'Rook', note: 'Holds the high ground' }, { id: 'ziggy', name: 'Ziggy', note: 'Rushes everything' },
  { id: 'koda', name: 'Koda', note: 'Careful, good with a sniper' }, { id: 'sable', name: 'Sable', note: 'Quiet flanker' },
];
