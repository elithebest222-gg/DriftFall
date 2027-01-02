// The picture behind every loading bar: one of those in custom/loading-screens.json, chosen in the locker.
import { LOADINGS } from './config.js';

/** the pictures there are, or the plain one while there are none */
export const screens = () => { const L = Object.keys(LOADINGS).filter(k => LOADINGS[k].custom); return L.length ? L : ['plain']; };
/** who has not chosen a picture sees the one that custom/loading-screens.json names under "everybody", or else the first one */
let standard = null; export const setStandard = id => { standard = id; };
export const screenOf = id => id !== 'plain' && Object.hasOwn(LOADINGS, id) ? id : Object.hasOwn(LOADINGS, standard) ? standard : screens()[0];
export const loadingURL = id => LOADINGS[screenOf(id)].img || '';
/** as a background. behind the picture is the evening sky, for as long as it loads */
export const loadingBack = id => { const u = loadingURL(id); return `${u ? `url("${u.replace(/["'()\\<>&\s]/g, encodeURIComponent)}"), ` : ''}var(--dusk)`; };
export const loadingStyle = id => `background-image:${loadingBack(id).replace(/"/g, '&quot;')}`;
export const TIPS = ['Cut your parachute to drop faster, then open it again before you land', 'A knocked teammate can be revived by holding the interact key', 'Hold the reload key next to a knocked teammate to carry them to safety', 'Reboot vans bring back teammates whose card you carry', 'Harvest trees and crates for materials: no wood, no walls', 'Hit the glowing spot with your pickaxe for extra damage', 'Right-click while editing resets a piece', 'Chests hum. Follow the sound', 'High ground wins fights', 'Shield first, then health', 'Knock out the lowest wall and the tower comes down', 'Run at a ledge and keep holding forward to pull yourself up', 'A launch pad throws you high enough to open your parachute again', 'Shockwaves throw everybody, also you. They never hurt', 'Throw a shockwave at your own feet to leave a fight', 'Hold the emote key for the wheel, tap it for the last dance'];
let last = -1; export const tip = () => { let i; do i = Math.floor(Math.random() * TIPS.length); while (i === last); return TIPS[last = i]; };
