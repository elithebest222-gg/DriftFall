// The locker: everything that is on as tiles around the character, the saved presets, and the page on which one thing is chosen.
import { COLLECTIONS, COSMETICS, EMOTES, EMOTE_CATS, RARITY, skinFor, wardrobe } from './config.js';
import { save, owns } from './save.js';
import { PRESETS, howText } from './progress.js';
import { img, pic, rarityVars } from './thumbs.js';
import { ICON, esc, h } from './dom.js';
import { STYLE } from './animation.js';
import { screenOf, screens } from './loading.js';
import { SIGNS, TINTS, flag, flagName, readFlag } from './banners.js';

export const WHEEL = 8, GEAR = ['outfit', 'back', 'pickaxe', 'glider', 'emote', 'wrap', 'loading', 'music'], ONE = { outfit: 'Skin', back: 'Back bling', pickaxe: 'Pickaxe', glider: 'Glider', emote: 'Emote', loading: 'Loading screen', wrap: 'Wrap', music: 'Music track', banner: 'Banner' };
const GICON = { outfit: 'body', back: 'bag', pickaxe: 'axe', glider: 'glide', emote: 'smile', loading: 'image', wrap: 'wrap', music: 'note', banner: 'pin' }, MANY = { outfit: 'skins', back: 'back blings', pickaxe: 'pickaxes', glider: 'gliders', emote: 'emotes', loading: 'loading screens', wrap: 'wraps', music: 'music tracks' };
/** what can be made on maker.html and put into the custom folder. the button is there for admins only: it is made for the people who run the game */
const MAKE = { outfit: 'skin', emote: 'emote', loading: 'screen', pickaxe: 'gear', glider: 'gear' };
/** everything there is of one kind (the plain figure and the plain loading screen only while there are no others), and the one that is on */
export const listOf = s => s === 'banner' ? Object.keys(SIGNS) : s === 'outfit' ? wardrobe() : s === 'loading' ? screens() : Object.keys(COSMETICS[s]);
export const inUse = s => s === 'outfit' ? skinFor(save.look[s]) : s === 'loading' ? screenOf(save.look[s]) : save.look[s];
const fav = (s, id) => save.fav.includes(s + ':' + id), look = id => COSMETICS[id[0]][id[1]];

/** the small text with the kind and the rarity, and the name under it */
export const nameTag = (s, id) => { if (s === 'banner') return `<span>${ONE.banner}</span><b>${flagName(id)}</b>`; const d = COSMETICS[s]?.[id]; return d ? `<span>${ONE[s]} <i style="${rarityVars(d.rarity)}">${RARITY[d.rarity].name}</i></span><b>${d.name}</b>` : ''; };
const tile = (s, id, cls = '', more = '') => { const d = COSMETICS[s][id]; return `<button class="lt k-${s} ${cls}" style="${rarityVars(d.rarity)}" data-slot="${s}" data-tip="${s}:${id}"${more} aria-label="Change ${ONE[s].toLowerCase()}: ${d.name}">${s === 'outfit' ? img('outfit', id) : pic(s, id, d.rarity)}</button>`; };

/** the page "Locker" */
export function lockerPage(L) {
  if (L.choosing) return choosePage(L);
  const e = i => { const id = save.emotes[i], m = ` data-nr="${i}"`; return EMOTES[id] ? tile('emote', id, '', m) : `<button class="lt k-emote none" data-slot="emote"${m} aria-label="Add an emote">${ICON.plus}</button>`; };
  return `<section class="pane lk"><div class="lrow big">${GEAR.slice(0, 4).map(s => tile(s, inUse(s))).join('')}</div><div class="lrow">${Array.from({ length: WHEEL }, (_, i) => e(i)).join('')}</div><div class="lrow">${tile('wrap', inUse('wrap'))}${tile('loading', inUse('loading'), 'wide')}${tile('music', inUse('music'))}<button class="lt k-banner" data-slot="banner" data-tip="banner:${save.look.banner}" aria-label="Change banner: ${flagName(save.look.banner)}">${flag(save.look.banner)}</button></div><button class="btn slim" data-a="reset">${ICON.spin}Reset outfit</button></section>
    <aside class="lp2"><h3>Presets</h3><button class="btn" data-a="presets" data-go="load">Load</button><button class="btn" data-a="presets" data-go="save">Save</button><button class="btn" data-a="shuffle">Shuffle</button></aside><div class="lname">${nameTag('outfit', inUse('outfit'))}</div>`;
}

/** one kind of thing to choose from: the list on the left, the character with it on, and what it is on the right */
const kinds = s => `<div class="pkk">${[...GEAR, 'banner'].map(k => `<button class="${s === k ? 'on' : ''}" data-slot="${k}" aria-label="${ONE[k]}" title="${ONE[k]}">${ICON[GICON[k]]}</button>`).join('')}</div>`;
/** the banner: a sign and a colour */
function bannerPage(L) {
  const id = L.pick?.slot === 'banner' ? L.pick.id : save.look.banner, [s, t] = readFlag(id) || ['drop', 0];
  return `<section class="pane pk"><div class="pkh"><h2>Selecting</h2><span>Banner${ICON[GICON.banner]}</span></div>${kinds('banner')}<div class="tints">${TINTS.map(([n, a, b], i) => `<button class="${i === t ? 'on' : ''}" data-pick="banner:${s}-${i}" style="--a:${a};--b:${b}" aria-label="${n}" title="${n}"></button>`).join('')}</div>
      <div class="sc"><div class="grid">${Object.keys(SIGNS).map(k => `<button class="item k-banner${readFlag(save.look.banner)?.[0] === k ? ' on' : ''}${k === s ? ' cur' : ''}" data-pick="banner:${k}-${t}" aria-label="${SIGNS[k][0]}">${flag(`${k}-${t}`)}<b>${SIGNS[k][0]}</b></button>`).join('')}</div></div><div class="pkb"><button class="btn dark" data-a="lockless">Back</button><button class="btn sv" data-a="equip">Save and exit</button></div></section>
    <aside class="sel flagsel"><p class="sk"><b>Banner</b></p><h3>${flagName(id)}</h3><div>${flag(id)}<p>Everybody sees it next to your name: in the lobby, in the party list, in your squad and when they watch you.</p></div></aside>`;
}
function choosePage(L) {
  if (L.slot === 'banner') return bannerPage(L); const s = L.slot, D = COSMETICS[s], id = L.pick?.slot === s ? L.pick.id : s === 'emote' ? save.emotes[L.nr] || save.emotes[0] : inUse(s), own = owns(s, id), all = listOf(s), n = all.filter(k => owns(s, k)).length, mine = s !== 'outfit' && s !== 'loading' && Object.values(D).some(d => d.custom), sets = s === 'emote' ? { ...EMOTE_CATS } : mine ? {} : null, d = D[id]; if (sets) { delete sets.custom; if (mine) sets.custom = 'Custom'; }
  const link = MAKE[s] && L.app.admin ? `<a class="btn slim" href="maker.html#${MAKE[s]}" target="_blank" rel="noopener">${ICON.plus}Make your own</a>` : '', test = s === 'outfit' && L.app.admin ? '<a class="btn slim" href="test.html">Test movements</a>' : '', off = s === 'emote' && save.emotes[L.nr] && save.emotes.length > 1;
  return `<section class="pane pk"><div class="pkh"><h2>Selecting</h2><span>${ONE[s]}${s === 'emote' ? ` ${Math.min(L.nr, save.emotes.length) + 1}` : ''}${ICON[GICON[s]]}</span></div>${kinds(s)}
      <div class="tools"><label class="find">${ICON.find}<input type="text" id="find" placeholder="Search ${MANY[s]}" maxlength="20" autocomplete="off" spellcheck="false" value="${esc(L.find)}"></label><select id="sort" aria-label="Order">${[['own', 'Unlocked first'], ['rare', 'Rarest first'], ['name', 'By name']].map(([k, t]) => `<option value="${k}"${L.sort === k ? ' selected' : ''}>${t}</option>`).join('')}</select><button class="tick${L.set === 'fav' ? ' on' : ''}" data-set="${L.set === 'fav' ? 'all' : 'fav'}" aria-label="Only favourites" title="Only favourites">${ICON.star}</button></div>
      ${sets ? `<div class="chips lite">${[['all', 'All'], ...Object.entries(sets)].map(([k, t]) => `<button class="chip${L.set === k ? ' on' : ''}" data-set="${k}">${t}</button>`).join('')}</div>` : ''}<div class="sc"><div class="grid">${gridOf(L)}</div></div>
      <div class="pkb">${link}${test}${off ? '<button class="btn dark" data-a="unemote">Take off</button>' : ''}<button class="btn dark" data-a="lockless">Back</button><button class="btn sv" data-a="equip" ${own ? '' : 'disabled'}>Save and exit</button></div></section>
    <aside class="sel" style="${rarityVars(d.rarity)}"><p class="sk"><b>${RARITY[d.rarity].name}</b> | ${ONE[s]}</p><h3>${d.name}<button class="fv${fav(s, id) ? ' on' : ''}" data-fav="${s}:${id}" aria-label="Favourite" title="Favourite">${ICON.star}</button></h3><div>${s === 'music' ? pic(s, id) : ''}${d.desc ? `<p>${d.desc}</p>` : ''}<small>${[d.set ? COLLECTIONS[d.set] : s === 'emote' ? `${EMOTE_CATS[d.cat]}${d.move ? ', keep walking' : ''}` : '', `${n} of ${all.length} ${MANY[s]} are yours`].filter(Boolean).join(' · ')}</small>${own ? '' : `<p class="how">${ICON.lock}${howText(s, id)}</p>`}</div></aside>`;
}
/** the tiles to choose from: also redrawn alone while typing in the search field */
export function gridOf(L) {
  const s = L.slot, D = COSMETICS[s], f = L.find.trim().toLowerCase(), ids = listOf(s).filter(k => (L.set === 'all' || (L.set === 'fav' ? fav(s, k) : L.set === 'custom' ? D[k].custom : (D[k].set || D[k].cat) === L.set)) && (!f || D[k].name.toLowerCase().includes(f))).sort((a, b) => L.sort === 'name' ? D[a].name.localeCompare(D[b].name) : L.sort === 'rare' ? D[b].rarity - D[a].rarity : fav(s, b) - fav(s, a) || owns(s, b) - owns(s, a) || D[a].rarity - D[b].rarity), sel = L.pick?.slot === s ? L.pick.id : s === 'emote' ? save.emotes[L.nr] : inUse(s);
  return ids.length ? ids.map(k => { const own = owns(s, k), eq = s === 'emote' ? save.emotes.includes(k) : inUse(s) === k; return `<button class="item k-${s}${eq ? ' on' : ''}${sel === k ? ' cur' : ''}${own ? '' : ' unowned'}" style="${rarityVars(D[k].rarity)}" data-pick="${s}:${k}" aria-label="${D[k].name}, ${RARITY[D[k].rarity].name}${eq ? ', in use' : own ? '' : ', locked'}">${pic(s, k, D[k].rarity)}${eq ? `<u>${ICON.check}</u>` : own ? '' : `<u class="lo">${ICON.lock}</u>`}${fav(s, k) ? `<i>${ICON.star}</i>` : ''}<b>${D[k].name}</b></button>`; }).join('') : '<p class="none">Nothing here. Press the star on things you like, or change the search.</p>';
}

/** puts on what is being looked at: an emote goes into the place of the wheel that was opened, and trades places if it was on it already */
export function putOn(L) {
  const { slot, id } = L.pick || {}; if (slot === 'banner') { if (readFlag(id)) save.look.banner = id; return true; } if (!slot || !owns(slot, id)) return false; if (slot !== 'emote') { if (slot === 'outfit' && STYLE.skin) { STYLE.skin = null; STYLE.off?.(); } save.look[slot] = id; return true; }
  const E = save.emotes, at = Math.min(L.nr, E.length, WHEEL - 1), i = E.indexOf(id); if (i === at) return true; if (i < 0) E[at] = id; else if (at < E.length) [E[i], E[at]] = [E[at], E[i]]; return true;
}

// ---------------------------------------------------------------- presets
const some = l => l[Math.floor(Math.random() * l.length)];
/** something else of everything that is in the locker */
export function shuffle() {
  if (STYLE.skin) { STYLE.skin = null; STYLE.off?.(); } for (const s of GEAR) { if (s === 'music') continue; /* nobody wants to be surprised by a song */ const l = listOf(s).filter(k => owns(s, k)); if (!l.length) continue; if (s !== 'emote') { const other = l.filter(k => k !== inUse(s)); save.look[s] = some(other.length ? other : l); } else save.emotes = l.map(k => [Math.random(), k]).sort((a, b) => a[0] - b[0]).slice(0, WHEEL).map(x => x[1]); }
}
/** wears a saved set. what is not in the locker any more stays as it is now */
export function wearPreset(i) { const P = save.presets[i]; if (!P) return false; if (STYLE.skin) { STYLE.skin = null; STYLE.off?.(); } for (const s in save.look) if (COSMETICS[s]?.[P.look[s]] && owns(s, P.look[s])) save.look[s] = P.look[s]; if (readFlag(P.look.banner)) save.look.banner = P.look.banner; const e = P.emotes.filter(k => EMOTES[k] && owns('emote', k)); if (e.length) save.emotes = e.slice(0, WHEEL); return true; }
/** keeps what is on right now, at a new place or instead of an older set */
export function keepPreset(i = save.presets.length) { if (i >= PRESETS) return false; save.presets[i] = { look: { ...save.look }, emotes: [...save.emotes] }; return true; }
/** the window for loading and saving. done(): something was chosen */
export function presetSheet(mode, done) {
  const el = h('div', 'sheet pres'), on = P => ['outfit', 'back', 'pickaxe', 'glider'].map(s => [s, P.look[s]]).filter(look), card = (P, i) => `<div class="pc"><button data-set-nr="${i}" aria-label="${mode === 'load' ? 'Wear' : 'Replace'} preset ${i + 1}">${on(P).map(([s, id]) => `<span class="k-${s}" style="${rarityVars(COSMETICS[s][id].rarity)}">${pic(s, id, COSMETICS[s][id].rarity)}</span>`).join('')}<b>Preset ${i + 1}</b></button><button class="pd" data-drop="${i}" aria-label="Delete preset ${i + 1}" title="Delete">${ICON.x}</button></div>`;
  const draw = () => { const P = save.presets; el.innerHTML = `<h2>${mode === 'load' ? 'Load a preset' : 'Save as a preset'}</h2><div class="pgrid">${mode === 'save' && P.length < PRESETS ? `<div class="pc"><button class="nw" data-set-nr="${P.length}">${ICON.plus}<b>New preset</b></button></div>` : ''}${P.map(card).join('')}</div>${P.length ? mode === 'save' ? '<p>Choose a set to replace it with what you have on.</p>' : '' : mode === 'load' ? '<p>Nothing saved yet. Put on what you like and press Save.</p>' : ''}<div class="row"><button class="btn go" data-close>Close</button></div>`; };
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.drop) { save.presets.splice(+b.dataset.drop, 1); done('drop'); draw(); } else if (b.dataset.setNr) done(mode, +b.dataset.setNr); else done('close'); }); draw(); return el;
}
