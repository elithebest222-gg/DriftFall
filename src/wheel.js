// The emote wheel: a ring of eight fields with a white figure in the pose of each emote. The match and the lobby use the same one.
import { EMOTES } from './config.js';
import { carried } from './progress.js';
import { save } from './save.js';
import { audio } from './audio.js';
import { img } from './thumbs.js';
import { h } from './dom.js';

const N = 8, IN = 84, OUT = 190, GAP = 2.4, SLIDE = 9, MOUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="6" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M12 6v4.500" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg>';
/** one field of the ring. the gap beside it is as wide inside as outside */
const field = (() => {
  const at = (r, a) => `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`; return k => { const m = k / N * 2 * Math.PI, w = Math.PI / N, o = w - GAP / OUT, i = w - GAP / IN; return `M${at(IN, m - i)}L${at(OUT, m - o)}A${OUT} ${OUT} 0 0 1 ${at(OUT, m + o)}L${at(IN, m + i)}A${IN} ${IN} 0 0 0 ${at(IN, m - i)}Z`; };
})();
/** what is on the pages: first the emotes chosen in the locker, then the others you own */
export const pages = () => { const on = save.emotes.filter(id => EMOTES[id]), rest = carried(save).slice(on.length), P = [Array.from({ length: N }, (_, i) => on[i] || null)]; for (let i = 0; i < rest.length; i += N) P.push(Array.from({ length: N }, (_, k) => rest[i + k] || null)); return P; };
export class Wheel {
  constructor() { this.el = h('div', 'wheel'); this.el.hidden = true; this.page = 0; this.sel = -1; this.list = []; }
  open(page = 0) { this.all = pages(); this.sel = -1; this.show(page); this.el.hidden = false; audio.ui('ui_open'); }
  close() { this.el.hidden = true; this.sel = -1; }
  get id() { return this.list[this.sel] || null; }
  show(p) {
    this.page = p = (p + this.all.length) % this.all.length; this.list = this.all[p]; const many = this.all.length > 1; this.el.innerHTML = `<h3>${many ? MOUSE : ''}<span>${p ? 'More emotes' : 'Locker emotes'}</span>${many ? MOUSE : ''}</h3><div class="ring"><svg viewBox="-200 -200 400 400" aria-hidden="true">${this.list.map((id, k) => { const a = k / N * 2 * Math.PI; return `<path d="${field(k)}" class="${id ? '' : 'no'}" style="--x:${(Math.sin(a) * SLIDE).toFixed(1)}px;--y:${(-Math.cos(a) * SLIDE).toFixed(1)}px"/>`; }).join('')}</svg>${this.list.map((id, k) => { const a = k / N * 2 * Math.PI, r = (IN + OUT) / 2 / 4 + .8; return `<b style="left:${(50 + Math.sin(a) * r).toFixed(2)}%;top:${(50 - Math.cos(a) * r).toFixed(2)}%;--x:${(Math.sin(a) * SLIDE).toFixed(1)}px;--y:${(-Math.cos(a) * SLIDE).toFixed(1)}px">${id ? img('emote', id) : ''}</b>`; }).join('')}</div><p></p>${many ? `<i>${this.all.map((_, i) => `<u class="${i === p ? 'on' : ''}"></u>`).join('')}</i>` : ''}`;
    this.paths = [...this.el.querySelectorAll('.ring path')]; this.figs = [...this.el.querySelectorAll('.ring b')]; const s = this.sel; this.sel = -1; this.pick(s);
  }
  turn(d) { if (this.all.length < 2 || !d) return; audio.ui('ui_tab'); this.show(this.page + Math.sign(d)); }
  /** where the pointer is, seen from the middle. closer than r0 is nothing */
  aim(x, y, r0) { this.pick(Math.hypot(x, y) > r0 ? Math.round((Math.atan2(x, -y) + 2 * Math.PI) / (2 * Math.PI) * N) % N : -1); }
  pick(k) { if (k === this.sel) return; this.sel = k; for (const L of [this.paths, this.figs]) L.forEach((e, i) => e.classList.toggle('on', i === k)); /* the chosen one lies on top of its neighbours */ if (k >= 0) this.paths[k].parentNode.append(this.paths[k]); const id = this.id; this.el.querySelector('p').textContent = id ? EMOTES[id].name : ''; if (id) audio.ui('ui_hover'); }
}
/** the wheel over the lobby. hold the key, point and let go, or press it once and click */
export class LobbyWheel {
  constructor(play) {
    this.play = play; this.w = new Wheel(); this.back = h('div', 'wheelback'); this.back.append(this.w.el); this.t = performance.now(); document.querySelector('#ui').append(this.back); this.w.open(); this.sum = 0;
    this.on = { pointermove: e => this.move(e), pointerdown: e => { e.preventDefault(); e.stopPropagation(); this.move(e); this.done(); }, wheel: e => { e.preventDefault(); this.sum += e.deltaY; if (Math.abs(this.sum) > 30 && performance.now() - (this.st || 0) > 220) { this.st = performance.now(); this.w.turn(this.sum); this.sum = 0; } } };
    for (const k in this.on) this.back.addEventListener(k, this.on[k], { passive: false });
  }
  move(e) { const b = this.w.el.querySelector('.ring').getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2; this.w.aim(x, y, b.width * .13); }
  /** the key goes up. a short tap leaves the wheel open for a click */
  up() { if (this.w.id || performance.now() - this.t > 350) this.done(); }
  done() { const id = this.w.id; this.close(); if (id) this.play(id); else audio.ui('ui_back'); }
  close() { this.back.remove(); this.gone = true; }
}
