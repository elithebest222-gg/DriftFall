// Banners: the flag of a player. A sign on a colour, both free to choose, shown next to the name. No picture files: every sign is drawn here.
const round = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`, star = (n, r, k, c = 50) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const a = i / n * Math.PI - Math.PI / 2, q = i % 2 ? r * k : r; return `${(50 + Math.cos(a) * q).toFixed(1)} ${(c + Math.sin(a) * q).toFixed(1)}`; }).join('L') + 'Z';
/** id -> [name, path in a square of 100]. holes: a path inside another one */
export const SIGNS = {
  drop: ['Drop', 'M50 8C64 30 80 46 80 62a30 30 0 0 1-60 0C20 46 36 30 50 8Z'], flame: ['Flame', 'M52 6c4 20 28 28 28 54 0 20-13 34-30 34S20 80 20 62c0-13 7-20 11-29 2 9 6 13 10 14-2-17 3-29 11-41Z M50 84c8 0 13-6 13-13 0-9-6-13-9-21-6 8-17 12-17 22 0 7 5 12 13 12Z'],
  bolt: ['Bolt', 'M60 4 20 56h22l-8 40 46-56H56Z'], star: ['Star', star(5, 46, .42, 54)], crown: ['Crown', 'M16 70 8 24l24 20L50 12l18 32 24-20-8 46Z M16 78h68v10H16Z'], heart: ['Heart', 'M50 90C18 66 8 50 8 34c0-14 10-22 21-22 9 0 17 5 21 14 4-9 12-14 21-14 11 0 21 8 21 22 0 16-10 32-42 56Z'],
  peak: ['Peak', 'M4 86 38 18l17 30 9-13 32 51Z M38 34l-10 20 8 6 6-6 8 5Z'], leaf: ['Leaf', 'M88 8C40 8 12 30 12 62c0 7 1 12 3 16C28 56 44 42 64 32 46 48 32 64 22 90l9 2c3-6 6-10 8-13 36 4 54-24 49-71Z'], wave: ['Wave', 'M4 70c14-2 14-46 52-46 22 0 36 14 36 30 0 12-8 20-18 20-9 0-15-6-15-14 0-6 4-10 9-11-12-7-26 2-26 15 0 8 6 14 16 14h38v10H4Z'],
  anchor: ['Anchor', 'M44 32v46c-14-2-22-11-24-22l10 2-14-20L4 58l8-2c3 23 18 38 38 38s35-15 38-38l8 2-12-20-14 20 10-2c-2 11-10 20-24 22V32h14V22H59a13 13 0 1 0-18 0H30v10Z M50 8a5 5 0 1 1-.1 0Z'], moon: ['Moon', 'M60 6a46 46 0 1 0 32 64A38 38 0 0 1 60 6Z'], sun: ['Sun', star(12, 47, .66) + round(50, 50, 24) + round(50, 50, 18)],
  target: ['Target', round(50, 50, 44) + round(50, 50, 33) + round(50, 50, 22) + round(50, 50, 10)], pick: ['Pickaxe', 'M10 40C28 10 66 4 94 24 72 20 60 24 54 30l34 50-12 9L42 39C34 44 28 52 28 66 18 58 10 52 10 40Z'], skull: ['Skull', 'M50 6C24 6 8 24 8 46c0 14 7 24 18 28v18h12V80h7v12h10V80h7v12h12V74c11-4 18-14 18-28C92 24 76 6 50 6Z ' + round(33, 46, 10) + round(67, 46, 10) + 'M50 56l-6 11h12Z'],
  paw: ['Paw', 'M50 44c16 0 30 18 30 32 0 10-8 14-16 12-10-3-18-3-28 0-8 2-16-2-16-12 0-14 14-32 30-32Z M22 30a10 13 0 1 1-.1 0Z M78 30a10 13 0 1 1-.1 0Z M39 8a10 14 0 1 1-.1 0Z M61 8a10 14 0 1 1-.1 0Z'], fish: ['Fish', 'M4 52c16-24 42-30 62-14l28-20c-6 22-6 46 0 66L66 66C46 82 20 76 4 52Z ' + round(26, 48, 5)], clover: ['Clover', round(50, 27, 19) + round(28, 54, 19) + round(72, 54, 19) + 'M46 40h8v28l8 26H48l2-26Z M40 40h20v16H40Z'],
  gem: ['Gem', 'M24 14h52l20 26-46 50L4 40Z M26 44l24 34 24-34Z'], key: ['Key', 'M32 22a26 26 0 1 0 25 34h17v14h12V56h10V44H57A26 26 0 0 0 32 22Z ' + round(32, 48, 10)], pine: ['Pine', 'M50 2 24 34h12L16 60h14L8 84h34v14h16V84h34L70 60h14L64 34h12Z'], rocket: ['Rocket', 'M50 2c17 14 22 32 22 48l12 16v18L64 76H36L16 84V66l12-16C28 34 33 16 50 2Z M40 82h20L50 99Z ' + round(50, 38, 9)],
  cat: ['Cat', 'M10 8l22 16h36L90 8v46c0 22-17 38-40 38S10 76 10 54Z ' + round(33, 50, 7) + round(67, 50, 7) + 'M50 62l-7 8h14Z'], rank: ['Chevrons', 'M50 6 90 42v20L50 28 10 62V42Z M50 44 90 80v18L50 64 10 98V80Z'], cube: ['Cube', 'M50 3 92 26v48L50 97 8 74V26Z M50 14 22 30l28 16 28-16Z'], tune: ['Note', 'M34 16 86 4v62a16 13 0 1 1-11-12V28l-30 7v43a16 13 0 1 1-11-12Z'],
  parasol: ['Parasol', 'M54 10V3h-8v7C20 12 4 32 4 54c9-8 20-8 29 0 4-5 8-6 12-6v34c0 5-9 5-9 0h-9c0 17 27 17 27 0V48c4 0 9 1 13 6 9-8 20-8 29 0 0-22-16-42-42-44Z'], eye: ['Eye', 'M4 50c12-20 28-30 46-30s34 10 46 30C84 70 68 80 50 80S16 70 4 50Z ' + round(50, 50, 20) + round(50, 50, 10)],
};
/** the colours: [name, light, dark, sign] */
export const TINTS = [['Blue', '#2f9dff', '#0f58cf'], ['Navy', '#2b4a9c', '#101f55'], ['Teal', '#35d3cf', '#0d8a98'], ['Green', '#54d465', '#1b8a3b'], ['Lime', '#c3ea3c', '#6fa80f'], ['Yellow', '#ffdd3c', '#e09a00', '#4a2f00'], ['Orange', '#ff9a35', '#d0540a'], ['Red', '#ff5a52', '#b3131f'], ['Pink', '#ff8ac6', '#d23a8f'], ['Purple', '#b36bff', '#6a24c0'], ['Brown', '#b98556', '#6c4020'], ['Grey', '#a9b4c8', '#5d6880'], ['Black', '#3c4150', '#14161e'], ['White', '#ffffff', '#cfdaee', '#16307a']];
const IDS = Object.keys(SIGNS);
export const PLAIN_FLAG = 'drop-0';
/** the sign and the colour of a banner, or null when it is none */
export function readFlag(id) { const m = typeof id === 'string' && /^([a-z]{2,12})-(\d{1,2})$/.exec(id); return m && Object.hasOwn(SIGNS, m[1]) && TINTS[+m[2]] ? [m[1], +m[2]] : null; }
export const flagName = id => { const f = readFlag(id) || readFlag(PLAIN_FLAG); return `${TINTS[f[1]][0]} ${SIGNS[f[0]][0].toLowerCase()}`; };
/** the banner of somebody: the chosen one, or one that always belongs to this name (AI players, older versions) */
export function flagOf(look, name = '') { if (readFlag(look?.banner)) return look.banner; let h = 7; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `${IDS[h % IDS.length]}-${(h >>> 8) % TINTS.length}`; }
/** the banner as an SVG picture */
export function flag(id) {
  const [s, t] = readFlag(id) || readFlag(PLAIN_FLAG), [, a, b, c = '#fff'] = TINTS[t];
  return `<svg class="flag" viewBox="0 0 100 118" aria-hidden="true"><path d="M3 2h94v88L50 116 3 90Z" fill="#fff"/><path d="M9 8h82v78.500L50 109 9 86.500Z" fill="${b}"/><path d="M9 8h82v46L9 78Z" fill="${a}"/><path transform="translate(21.500 16.500) scale(.57)" d="${SIGNS[s][1]}" fill="${c}" fill-rule="evenodd"/></svg>`;
}
