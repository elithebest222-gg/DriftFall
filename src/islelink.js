// Games on their way from one player to another: as a link, as a file, and the file with the games of this page (custom/games/my-games.dfgames).
// Everything that comes in goes through clean(), so a made-up link or file can only ever put known things on an island.
import { LIMIT, clean } from './islands.js';

const FILE = new URL('../custom/games/my-games.dfgames', import.meta.url);
export const FILE_NAME = 'my-games.dfgames', KIND = /\.(dfgames?|json)$/i, LONGEST = 7000;
/** one or more games as the text of a file */
export const toFile = list => JSON.stringify({ driftfall: 'games', games: list.map(clean).filter(Boolean) });
/** the games in the text of a file */
export function fromFile(text) { let d; try { d = JSON.parse(text); } catch { throw new Error('This is not a file with games'); } const L = (Array.isArray(d?.games) ? d.games : [d]).slice(0, 60).map(clean).filter(Boolean); if (!L.length && !Array.isArray(d?.games)) throw new Error('This is not a file with games'); return L; }
const through = async (bytes, S) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(S)).arrayBuffer());
export async function toLink(d) { let s = ''; for (const b of await through(new TextEncoder().encode(JSON.stringify(clean(d))), new CompressionStream('deflate-raw'))) s += String.fromCharCode(b); return `${location.origin}${location.pathname}#game=${btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`; }
/** the game in an address, or null. a small text can unpack to a huge one, so it is read bit by bit */
export async function fromLink(hash) {
  const m = /^#game=([\w-]{8,60000})$/.exec(hash || ''); if (!m) return null; try {
    const R = new Blob([Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await R.read(); if (done) break; if ((n += value.length) > LIMIT.bytes * 2) { R.cancel(); return null; } parts.push(value); } return clean(JSON.parse(await new Blob(parts).text()));
  } catch { return null; }
}
let page = null;
/** the games the owner of this page has put into the folder custom/games */
export const pageGames = () => page ??= fetch(FILE, { cache: 'no-cache' }).then(r => r.ok ? r.text() : '{"games":[]}').then(fromFile).catch(e => { console.warn('custom/games: ' + e.message); return []; });
/** hands a text to the browser as a file to keep */
export function give(text, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
