// The crosshairs. One small drawing in the middle of the screen: what is in the hands decides its shape, the spread of the gun how wide it opens.
import { WEAPONS } from './config.js';

const ARC = Math.PI * .325, f = n => n.toFixed(1), pt = (r, a) => `${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`;
/** a piece of a circle from angle a to b */
const arc = (r, a, b) => `M${pt(r, a)}A${f(r)} ${f(r)} 0 0 1 ${pt(r, b)}`, both = r => arc(r, -ARC, ARC) + arc(r, Math.PI - ARC, Math.PI + ARC), spot = r => `M${f(-r)} 0A${f(r)} ${f(r)} 0 1 1 ${f(r)} 0A${f(r)} ${f(r)} 0 1 1 ${f(-r)} 0Z`;
const box = (x, y, s) => `M${f(x - s)} ${f(y - s)}h${f(2 * s)}v${f(2 * s)}h${f(-2 * s)}z`;
/** r: size of the round ones. g: half the width of the spread. both in pixels. each gives [lines, filled parts] */
const DRAW = {
  /** pickaxe, things to eat and throw: two arcs and a dot */
  hand: r => [both(r), spot(r * .115)],
  /** plans: an arrow down onto a ring */
  build: r => [both(r) + `M${f(-r * .56)} ${f(r * .30)}A${f(r * .56)} ${f(r * .15)} 0 1 1 ${f(r * .56)} ${f(r * .30)}A${f(r * .56)} ${f(r * .15)} 0 1 1 ${f(-r * .56)} ${f(r * .30)}Z`, `M${f(-r * .09)} ${f(-r * .64)}h${f(r * .18)}v${f(r * .46)}l${f(r * .17)} ${f(-r * .17)}v${f(r * .22)}L0 ${f(r * .20)}L${f(-r * .26)} ${f(-r * .13)}v${f(-r * .22)}l${f(r * .17)} ${f(r * .17)}z`],
  /** editing: the nine tiles */
  edit: r => [both(r), [-1, 0, 1].map(x => [-1, 0, 1].map(y => box(x * r * .30, y * r * .30, r * .115)).join('')).join('')],
  /** shotguns: four cut corners around the pellets */
  shot: (r, g) => { const w = Math.max(r * .9, g), h = w * .84, c = w * .30, l = w * .24; return [[[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => `M${f(x * (w - c - l))} ${f(y * h)}h${f(x * l)}l${f(x * c)} ${f(-y * c)}v${f(-y * l)}`).join(''), spot(r * .07)]; },
  /** rifles, pistols and single shots: four lines */
  line: (r, g) => { const a = Math.max(r * .30, g), b = a + r * .62; return [`M0 ${f(-a)}V${f(-b)}M0 ${f(a)}V${f(b)}M${f(-a)} 0H${f(-b)}M${f(a)} 0H${f(b)}`, '']; },
  /** SMGs and everything that sprays: a broken ring */
  ring: (r, g) => { const R = Math.max(r * .55, g); return [[.25, .75, 1.25, 1.75].map(k => arc(R, Math.PI * k - .46, Math.PI * k + .46)).join(''), spot(r * .07)]; },
  /** rockets, grenades and bolts that fall: arcs with marks below for the distance */
  drop: (r, g) => { const R = Math.max(r, g); return [both(R) + [.42, .70, .98].map((k, i) => `M${f(-r * (.26 - i * .06))} ${f(R * k)}H${f(r * (.26 - i * .06))}`).join(''), spot(r * .09)]; },
};
/** which of them fits what is in the hands. w: the gun or null */
export const shapeOf = (w, building, editing) => editing ? 'edit' : building ? 'build' : !w ? 'hand' : w.pellets ? 'shot' : w.projectile && w.projectile !== 'bullet' ? 'drop' : /SMG|Minigun|Machine|Submachine/i.test(w.kind) ? 'ring' : 'line';
export class Crosshair {
  constructor(el) { this.el = el; el.innerHTML = '<svg viewBox="-100 -100 200 200" aria-hidden="true"><path class="o"/><path class="a"/><path class="b"/></svg>'; [this.o, this.a, this.b] = el.querySelectorAll('path'); this.key = ''; }
  /** gap: pixels from the middle to the edge of the spread. rem: the size of the letters, the crosshair grows with it */
  draw(shape, gap, rem) { const g = Math.min(96, Math.round(gap)), r = Math.round(rem * 1.18 * 2) / 2, key = shape + (shape === 'hand' || shape === 'build' || shape === 'edit' ? '' : g) + '/' + r; if (key === this.key) return; this.key = key; const [l, s] = DRAW[shape](r, g); this.el.dataset.shape = shape; this.o.setAttribute('d', l + s); this.a.setAttribute('d', l); this.b.setAttribute('d', s); this.el.style.setProperty('--w', Math.max(1.4, r * .085).toFixed(2)); }
}
export const SHAPES = Object.keys(DRAW), gunsOf = shape => Object.keys(WEAPONS).filter(k => shapeOf(WEAPONS[k]) === shape);
