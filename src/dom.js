// Tiny DOM helpers that skip the work when nothing changed.
import { keyLabel } from './input.js';
export const h = (t, c, html) => { const e = document.createElement(t); if (c) e.className = c; if (html !== undefined) e.innerHTML = html; return e; };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const put = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } };
export const htm = (e, t) => { if (e._t !== t) { e._t = t; e.innerHTML = t; } };
export const vis = (e, v) => { v = !!v; if (e._v !== v) { e._v = v; e.hidden = !v; } };
export const sty = (e, k, v) => { const q = '_' + k; if (e[q] !== v) { e[q] = v; k.startsWith('--') ? e.style.setProperty(k, v) : e.style[k] = v; } };
export const cls = (e, k, v) => { const q = '_c' + k; v = !!v; if (e[q] !== v) { e[q] = v; e.classList.toggle(k, v); } };
export const key = a => `<kbd>${keyLabel(a)}</kbd>`;
export const coin = '<i class="coin"></i>';
const S = (p, v = 24) => `<svg viewBox="0 0 ${v} ${v}" aria-hidden="true">${p}</svg>`;
export const ICON = {
  clock: S('<path d="M12 2l7 3 3 7-3 7-7 3-7-3-3-7 3-7z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 6.500V12l4 2.500" fill="none" stroke="currentColor" stroke-width="2.4"/>'), man: S('<path d="M12 2l4 2.500v4L12 11 8 8.500v-4zM5 22l1.500-7L12 12.500 17.500 15 19 22z" fill="currentColor"/>'), elim: S('<path d="M12 5l7 7-7 7-7-7z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6" stroke="currentColor" stroke-width="2.4"/>'),
  down: S('<path d="M12 21l-8-9 3-8 5 3 5-3 3 8z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 9v8M8.500 13.500L12 17l3.500-3.500" fill="none" stroke="currentColor" stroke-width="2.4"/>'), card: S('<path d="M5 3h11l3 3v15H5z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2.6"/>'), heart: S('<path d="M12 21l-9-10 3-6 6 2 6-2 3 6z" fill="currentColor"/>'), van: S('<path d="M2 17V8l3-3h11l5 6v6z" fill="currentColor"/><path d="M6 20l-2-2 2-2 2 2zM17 20l-2-2 2-2 2 2z" fill="#fff"/>'),
  gear: S('<path d="M10 2h4l.6 3 2.600 1.500L20 5.500l2 3.400-2.300 2.100v2l2.300 2.100-2 3.400-2.800-1-2.600 1.500-.6 3h-4l-.6-3L6.800 17.500l-2.800 1-2-3.400L4.300 13v-2L2 8.900l2-3.400 2.800 1L9.400 5z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9l3 3-3 3-3-3z" fill="currentColor"/>'), snow: S('<path d="M12 1v22M2.500 6.500l19 11M21.500 6.500l-19 11M9 3l3 3 3-3M9 21l3-3 3 3" fill="none" stroke="currentColor" stroke-width="2"/>'), check: S('<path d="M3 12l6 6L21 5" fill="none" stroke="currentColor" stroke-width="3.400"/>'), lock: S('<path d="M5 11h14v10H5z" fill="currentColor"/><path d="M8 11V6l4-3 4 3v5" fill="none" stroke="currentColor" stroke-width="2.4"/>'), star: S('<path d="M12 1l3.300 7 7.700 1-5.600 5.300L19 22l-7-3.800L5 22l1.600-7.700L1 9l7.700-1z" fill="currentColor"/>'), heartline: S('<path d="M12 21l-9-10 3-6 6 2 6-2 3 6z" fill="none" stroke="currentColor" stroke-width="2.4"/>'),
};
const B = p => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor" stroke="#12263a" stroke-width="1.4" stroke-linejoin="round">${p}</svg>`;
export const PIECE_ICON = { wall: B('<path d="M5 8l22-4v20L5 28z"/><path d="M5 15l22-3M5 21l22-3M16 6v20" fill="none"/>'), floor: B('<path d="M16 9l13 7-13 7L3 16z"/><path d="M9.500 12.500l13 7M22.500 12.500l-13 7" fill="none"/>'), ramp: B('<path d="M3 25L22 6l7 4-15 18z"/><path d="M9.500 18.500l9 4M16 12l8.500 4" fill="none"/>'), roof: B('<path d="M16 6l13 14-13 7L3 20z"/><path d="M16 6v21" fill="none"/>') };
