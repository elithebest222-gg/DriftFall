// The pictures behind the pages of the menu. They are PNG files: two come with the game, and whoever owns the page can put own ones
// into custom/images and write their names into custom/backgrounds.json.
const OWN = { meadow: '../assets/ui/back-meadow.png', blue: '../assets/ui/back-blue.png' };
/** which picture a page has as long as nobody says anything else. a season with its own room in the lobby keeps that room */
const PLAIN = { lobby: 'meadow', locker: 'blue', pass: 'blue', shop: 'blue', compete: 'blue', career: 'blue' };
export const PLACES = Object.keys(PLAIN), COMES = Object.keys(OWN);
/** the pages of the menu that share one picture */
const OF = { play: 'lobby', quests: 'lobby', modes: 'lobby', road: 'pass', profile: 'career' }, place = tab => OF[tab] || (PLAIN[tab] ? tab : 'lobby');
let chosen = {}, pics = {};
/** L: place -> name of a picture of the game or the address of an own one */
export function setBackdrops(L) { chosen = { ...L }; }
/** did the owner choose this one? */
export const picked = tab => !!chosen[place(tab)];
const load = url => pics[url] ??= (() => { const p = { url, img: null, bad: false }; if (!globalThis.Image) return p; const i = new Image(); p.wait = new Promise(done => { i.onload = () => { p.img = i; done(p); }; i.onerror = () => { p.bad = true; done(p); }; }); i.decoding = 'async'; i.src = url; return p; })();
/** the picture of a page: { url, img }, img is null until it is there. one that cannot be loaded gives way to the one of the game */
export function backdrop(tab) { const k = place(tab), at = n => load(OWN[n] ? new URL(OWN[n], import.meta.url).href : n), p = at(chosen[k] || PLAIN[k]); return p.bad ? at(PLAIN[k]) : p; }
/** the one of the lobby is there before the lobby opens, but nobody waits long for it */
export const firstBackdrop = (ms = 5000) => Promise.race([backdrop('play').wait, new Promise(r => setTimeout(r, ms))]);
/** fills a drawing of W x H with the picture, without stretching it. what does not fit is cut off at the sides, or above and below so that the horizon stays where it is */
export function cover(x, img, W, H, at = .57) { const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k; x.drawImage(img, (W - w) / 2, (H - h) * at, w, h); }
