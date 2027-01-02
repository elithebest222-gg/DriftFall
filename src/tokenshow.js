// A chest had a DriftFall token in it: a golden tile flies out of the chest, spins, and bursts into the sign of the game and a big headline.
// Everything here is HTML and CSS that only moves and fades, so it costs a slow computer next to nothing. The light on the chest itself is Effects.gold.
import { ICON, h, esc } from './dom.js';

/** when something happens, in milliseconds after the lid has opened */
export const AT = { rise: 2300, small: 7200, gone: 11000 };
/** from: where the chest is on the screen, as parts of its width and height. by: the teammate who opened it, '' if it was you */
export function tokenShow({ by = '', days = 14, team = false, from = null }) {
  const [x, y] = from || [.5, 1.05], bits = Array.from({ length: 26 }, (_, i) => { const a = i / 26 * 6.283 + Math.random() * .2, d = 15 + Math.random() * 25; return `<i style="--x:${(Math.cos(a) * d * 1.25).toFixed(1)}rem;--y:${(Math.sin(a) * d * .85 + 7).toFixed(1)}rem;--r:${Math.random() * 900 - 450 | 0}deg;--k:${(.5 + Math.random()).toFixed(2)}"></i>`; }).join('');
  return h('div', 'tkn', `<div class="warm"></div><div class="edge"></div><div class="all"><h1 aria-hidden="true">DriftFall Token</h1><div class="rays"></div><div class="tile" style="--fx:${((x - .5) * 100).toFixed(1)}vw;--fy:${((y - .24) * 100).toFixed(1)}vh"><b><i></i></b></div><div class="sun"></div><div class="hoop"></div><div class="bits">${bits}</div>
    <div class="told" role="status"><span class="sign">${ICON.token}</span><div class="band"><small>${by ? `${esc(by)} found a` : 'You found a'}</small><strong>DriftFall Token</strong></div><p>The item shop is free for ${days} day${days === 1 ? '' : 's'}${team ? ', for your whole team' : ''}</p></div></div>`);
}
