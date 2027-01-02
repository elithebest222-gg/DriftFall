// A chest had a DriftFall token or something to wear in it: a golden tile flies out of the chest, spins, and bursts into the sign of the game or the picture of the thing, with a big headline.
// Everything here is HTML and CSS that only moves and fades, so it costs a slow computer next to nothing. The light on the chest itself is Effects.gold.
import { COSMETICS } from './config.js';
import { ONE } from './lockerview.js';
import { pic, rarityVars } from './thumbs.js';
import { ICON, h, esc } from './dom.js';

/** when something happens, in milliseconds after the lid has opened */
export const AT = { rise: 2300, small: 7200, gone: 11000 };
/** from: where the chest is on the screen, as parts of its width and height. by: the teammate who opened it, '' if it was you. item: { s, id } or { coins } if it was not a token */
export function tokenShow({ by = '', days = 14, team = false, from = null, item = null }) {
  const d = item?.s && COSMETICS[item.s][item.id], kind = d ? ONE[item.s] : item ? 'Coins' : 'DriftFall Token', name = d ? d.name : item ? `${item.coins} coins` : 'DriftFall Token', a = item?.coins ? '' : /^[aeiou]/i.test(kind) ? ' an' : ' a', what = item ? a + ' ' + (d ? kind.toLowerCase() : 'bag of coins') : ' a';
  const sign = d ? `<span class="sign thing k-${item.s}" style="${rarityVars(d.rarity)}"><u>${pic(item.s, item.id, d.rarity)}</u></span>` : item ? '<span class="sign thing"><u><i class="coin big"></i></u></span>' : `<span class="sign">${ICON.token}</span>`, line = d ? by ? 'Your team gets something too: it is in your locker now' : 'It is in your locker now, and yours for good' : item ? 'You have everything that can be in a chest already' : `The item shop is free for ${days} day${days === 1 ? '' : 's'}${team ? ', for your whole team' : ''}`;
  const [x, y] = from || [.5, 1.05], bits = Array.from({ length: 26 }, (_, i) => { const a = i / 26 * 6.283 + Math.random() * .2, d = 15 + Math.random() * 25; return `<i style="--x:${(Math.cos(a) * d * 1.25).toFixed(1)}rem;--y:${(Math.sin(a) * d * .85 + 7).toFixed(1)}rem;--r:${Math.random() * 900 - 450 | 0}deg;--k:${(.5 + Math.random()).toFixed(2)}"></i>`; }).join('');
  return h('div', 'tkn', `<div class="warm"></div><div class="edge"></div><div class="all"><h1 aria-hidden="true">${kind}</h1><div class="rays"></div><div class="tile" style="--fx:${((x - .5) * 100).toFixed(1)}vw;--fy:${((y - .24) * 100).toFixed(1)}vh"><b><i></i></b></div><div class="sun"></div><div class="hoop"></div><div class="bits">${bits}</div>
    <div class="told" role="status">${sign}<div class="band"><small>${by ? esc(by) : 'You'} found${what}</small><strong>${name}</strong></div><p>${line}</p></div></div>`);
}
