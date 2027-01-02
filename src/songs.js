// The covers of the music tracks: small drawings, one for every song. An own track (custom/music.json) brings its own picture, or gets a record in a colour of its own.
import { MUSIC } from './config.js';
import { assetURL } from './assets.js';
import { OWN } from './audio.js';

const P = (d, f, o = '') => `<path d="${d}" fill="${f}"${o}/>`, L = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`, C = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const ART = {
  none: ['#2b3c66', P('M24 20h6v24h-6zM34 20h6v24h-6z', '#8fa6dc')],
  rain: ['#2b3a67', P('M0 44h64v20H0z', '#1b2547') + P('M6 30h9v34H6zM19 22h10v42H19zM47 26h11v38H47z', '#3c4f88') + C(42, 16, 7, '#ffe2a0') + P('M9 35h3v3H9zM22 28h4v3h-4zM50 33h4v3h-4zM22 38h4v3h-4z', '#ffd76a') + L('M5 4l-3 9M17 8l-3 9M31 3l-3 9M54 5l-3 9M37 30l-3 9M60 36l-3 9M12 50l-3 9M44 47l-3 9', '#a9c8ff', 1.6)],
  coast: ['#ffb457', C(32, 30, 14, '#fff0b0') + P('M0 36h64v28H0z', '#1fa7c9') + P('M0 42q8-5 16 0t16 0 16 0 16 0v22H0z', '#1583ad') + P('M0 52q8-5 16 0t16 0 16 0 16 0v12H0z', '#f4d79a') + P('M50 48l-2-20 4-1 2 21z', '#7a4a24') + P('M50 28c-8-6-14-3-16 2 6-2 10-2 16 0 6-3 10-1 14 3 0-7-7-11-14-5z', '#2f9a4a')],
  route: ['#ff6a3d', P('M0 0h64v22H0z', '#ffd257') + P('M8 24h44a5 5 0 0 1 5 5v18H8z', '#2459c9') + P('M12 29h9v8h-9zM24 29h9v8h-9zM36 29h9v8h-9zM48 29h6v8h-6z', '#d8efff') + C(19, 48, 5.5, '#1a1f33') + C(46, 48, 5.5, '#1a1f33') + C(19, 48, 2, '#fff') + C(46, 48, 2, '#fff') + P('M8 41h49v2H8z', '#fff') + P('M0 54h64v10H0z', '#5b2a4c')],
  score: ['#20133d', P('M16 12h32v4H16zM12 16h40v4H12zM8 20h48v14H8zM12 34h8v4h-8zM28 34h8v4h-8zM44 34h8v4h-8z', '#7dff6a') + P('M18 22h8v8h-8zM38 22h8v8h-8z', '#20133d') + P('M8 46h6v6H8zM20 46h6v6h-6zM32 46h6v6h-6zM44 46h6v6h-6z', '#ff4fa0') + P('M0 58h64v2H0z', '#3be0ff')],
  mile: ['#1a0b3f', P('M0 0h64v36H0z', '#35106b') + C(32, 28, 14, '#ff5aa8') + P('M17 26h30v2H17zM17 31h30v2.5H17z', '#35106b') + P('M0 36h64v28H0z', '#12082e') + L('M32 36v28M22 36L4 64M42 36l18 28M12 36l-20 20M52 36l20 20M0 40h64M0 46h64M0 55h64', '#35e6ff', 1.3)],
  circle: ['#3b1c66', C(32, 32, 27, '#5b2a9c') + C(32, 32, 19, '#8f45d6') + C(32, 32, 11, '#f0f4ff') + L('M32 2v12M32 50v12M2 32h12M50 32h12', '#e9d2ff', 2.4) + P('M32 25l5 7-5 7-5-7z', '#3b1c66')],
  summit: ['#8fc8ff', C(50, 13, 6, '#fff6cf') + P('M-4 60L22 18l12 18 8-11 26 35z', '#4a5f8e') + P('M22 18l7 11-4 3-4-3-4 4-4-1zM42 25l6 8-4 2-4-3-2-2z', '#fff') + P('M0 52l18-8 16 7 14-6 16 6v13H0z', '#274060') + L('M22 18V8', '#26324f', 1.5) + P('M22 8l9 3-9 3z', '#ff4b4b')],
  lift: ['#1577ff', P('M32 6c8 8 10 18 8 30H24C22 24 24 14 32 6z', '#fff') + C(32, 22, 4.5, '#1577ff') + P('M24 27l-8 10v6l9-5zM40 27l8 10v6l-9-5z', '#ffc52e') + P('M26 38h12l-6 20z', '#ff6a2a') + P('M29 38h6l-3 12z', '#ffe27a') + P('M4 54h12v10H4zM48 54h12v10H48zM14 58h36v6H14z', '#d7e9ff')],
};
/** the cover of a track, for any place a picture goes to */
export function cover(id) {
  const t = MUSIC[id]; if (t?.cover) return `<span class="cov" style="background-image:url(&quot;${t.cover}&quot;)"></span>`; let a = ART[id]; if (!a) { const h = [...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7); a = [`hsl(${h} 70% 45%)`, C(32, 32, 24, '#14182b') + C(32, 32, 18, '#1d2340') + C(32, 32, 8.5, `hsl(${h} 90% 65%)`) + C(32, 32, 2, '#14182b')]; }
  return `<span class="cov"><svg viewBox="0 0 64 64" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><path d="M0 0h64v64H0z" fill="${a[0]}"/>${a[1]}</svg></span>`;
}
/** what the music player calls a track, null for none */
export const songOf = id => Object.hasOwn(MUSIC, id || '') && id !== 'none' ? 'track_' + id : null;
export const songFile = id => OWN['track_' + id] || assetURL(`audio/track_${id}.mp3`);
