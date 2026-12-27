// The picture behind every loading bar: chosen in the locker, made by the game or added in custom/loading-screens.json.
import { LOADINGS } from './config.js';

const HOME = new URL('../assets/ui/load/', import.meta.url).href;
/** custom/loading-screens.json may name a picture that everybody sees who has not chosen another one */
let standard = 'drop'; export const setStandard = id => { standard = id in LOADINGS ? id : 'drop'; };
export const loadingURL = id => { let d = LOADINGS[id]; if (!d || id === 'drop' && standard !== 'drop') d = LOADINGS[id = standard]; return d.img || `${HOME}${id}.webp`; };
/** as a style for an element. the quotes and brackets of an address cannot end the style early */
export const loadingStyle = id => `background-image:url(&quot;${loadingURL(id).replace(/["'()\\<>&\s]/g, encodeURIComponent)}&quot;)`;
export const TIPS = ['Cut your parachute to drop faster, then open it again before you land', 'A knocked teammate can be revived by holding the interact key', 'Reboot vans bring back teammates whose card you carry', 'Downhill slides beat sprinting', 'Harvest trees and crates for materials: no wood, no walls', 'Hit the glowing spot with your pickaxe for extra damage', 'Slide downhill to keep your speed', 'Right-click while editing resets a piece', 'Chests hum. Follow the sound', 'High ground wins fights', 'Shield first, then health', 'Knock out the lowest wall and the tower comes down', 'Run at a ledge and keep holding forward to pull yourself up', 'A launch pad throws you high enough to open your parachute again', 'Shockwaves throw everybody, also you. They never hurt', 'Throw a shockwave at your own feet to leave a fight', 'A new picture for this screen is waiting in the locker', 'Hold the emote key for the wheel, tap it for the last dance'];
let last = -1; export const tip = () => { let i; do i = Math.floor(Math.random() * TIPS.length); while (i === last); return TIPS[last = i]; };
