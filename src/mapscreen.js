// The big map on M: it fills the screen and has two tabs, Map and Quests.
// Map: the wheel zooms where the cross is, dragging moves the map, a click sets a marker. Land nobody of this profile has been to is grey until it is discovered.
import { Atlas, MiniVeil } from './mapimage.js';
import { drawMap } from './mapview.js';
import { MILESTONES, QUESTS } from './config.js';
import { questProgress, save } from './save.js';
import { season } from './seasons.js';
import { audio } from './audio.js';
import { clamp, damp, fmtTime } from './util.js';
import { coin, esc, h, htm, key, questIcon, sty, vis } from './dom.js';

const MAXZOOM = 7, KBD = t => `<kbd>${t}</kbd>`, n0 = n => Math.round(n).toLocaleString('en-US');
/** the sharp pictures of the last islands, so that the second match does not paint them again */
const atlases = new Map();
/** what a profile remembers about a place */
export const placeKey = (W, name) => `${W.kind}:${name}`.slice(0, 39);

export class MapScreen {
  constructor(ui, g) {
    this.ui = ui; this.g = g; this.open = false; this.tab = 'map'; const E = this.el = h('div', 'bigmap', `<canvas></canvas><section class="mq" hidden></section><aside></aside><i class="mapat"></i><header><b data-t="map">Map</b><b data-t="quests">Quests</b><span>${key('inv')}</span></header><footer></footer>`); E.hidden = true; [this.cv, this.list, this.side, this.cross, this.head, this.foot] = E.children; this.tabs = [...this.head.querySelectorAll('b')];
    this.fog = !!(g.mode.br && g.world.field && g.world.places?.length && !g.world.own); this.reset(true); this.x = this.y = .5; this.hold = null; this.corner = this.fog ? new MiniVeil(g.world, p => this.knows(p)) : null;
  }
  get span() { return this.g.world.map.span; }
  /** back to the whole island */
  reset(now) { this.goal = { x: 0, z: 0, s: 1 }; if (now) this.at = { ...this.goal }; }
  toggle(tab) { this.show(!this.open, tab); }
  show(on, tab = 'map') {
    if (on === this.open) return; this.open = on; vis(this.el, on); this.hold = null; this.dirty = 0; audio.ui(on ? 'ui_open' : 'ui_back'); if (!on) return; this.reset(true); this.x = this.y = .5; this.size(); this.pick(tab, true);
    const W = this.g.world, k = W.key + (this.fog ? '+' : ''); let A = atlases.get(k); if (A?.W !== W) { A = null; } if (!A) { for (const q of [...atlases.keys()].slice(0, -1)) atlases.delete(q); atlases.delete(k); A = new Atlas(W, this.fog ? p => this.knows(p) : null); atlases.set(k, A); } else if (A.learn()) { A = new Atlas(W, p => this.knows(p)); atlases.set(k, A); } this.atlas = A;
  }
  knows(p) { return save.found.includes(placeKey(this.g.world, p.name)); }
  size() { const d = Math.min(this.g.quality?.lite ? 1 : 1.5, devicePixelRatio || 1); this.w = innerWidth || 1; this.h = innerHeight || 1; this.cv.width = Math.round(this.w * d); this.cv.height = Math.round(this.h * d); this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; }
  /** CSS pixels per metre: at zoom 1 the whole island fits between the two bars */
  k(s = this.at.s) { return (this.h - 6.4 * this.rem) / this.span * s; }
  pick(tab, quiet) { this.tab = tab; for (const b of this.tabs) b.classList.toggle('on', b.dataset.t === tab); vis(this.list, tab === 'quests'); vis(this.cv, tab === 'map'); vis(this.side, tab === 'map'); if (!quiet) audio.ui('ui_click'); if (tab === 'quests') this.quests(); this.foot.innerHTML = (tab === 'map' ? [[KBD('CLICK'), 'Place marker'], [KBD('RIGHT CLICK'), 'Remove marker'], [KBD('DRAG'), 'Pan'], [KBD('SCROLL'), 'Zoom'], [key('reload'), 'Reset']] : [[KBD('SCROLL'), 'More quests']]).map(([a, b]) => `<span>${a}${b}</span>`).join('') + `<span class="out">${key('map')}Exit</span>`; }
  /** the zoom changes, the spot under the cross stays where it is */
  zoom(f) { const G = this.goal, s = clamp(G.s * f, 1, MAXZOOM), u = (this.x - .5) * this.w, v = (this.y - .5) * this.h, a = this.k(G.s), b = this.k(s); G.x += u / a - u / b; G.z += v / a - v / b; G.s = s; this.keep(G); if (s === 1) { G.x = G.z = 0; } }
  keep(G) { const k = this.k(G.s), L = this.span / 2, x = Math.max(0, L - this.w / k / 2 + 30), z = Math.max(0, L - this.h / k / 2 + 30); if (G.s > 1.001) { G.x = clamp(G.x, -x, x); G.z = clamp(G.z, -z, z); } }
  /** before the match is updated: mouse and keys belong to the map. the buttons are given back afterwards (done), so that the page still knows what is held */
  keys(i) {
    const { ui, g } = this, b = this.btn = [...i.mouse], tap = (...L) => { for (const a of L) { i.edge.delete(a); i.held.delete(a); } }; let dx = i.dx, dy = i.dy; i.dx = i.dy = 0; this.x = clamp(this.x + dx / this.w); this.y = clamp(this.y + dy / this.h); const wheel = i.wheel; i.wheel = 0; for (const c of i.rolled) for (const a of i.keys[c] || []) tap(a);
    if (i.hit('inv')) { tap('inv'); this.pick(this.tab === 'map' ? 'quests' : 'map'); } const click = i.medge[0], over = click && this.tabs.find(t => { const r = t.getBoundingClientRect(); return this.x * this.w > r.left - 4 && this.x * this.w < r.right + 4 && this.y * this.h < r.bottom + 6; });
    if (over) this.pick(over.dataset.t); else if (this.tab === 'quests') { if (wheel) this.list.scrollTop += wheel * this.h * .16; } else {
      if (wheel) this.zoom(wheel < 0 ? 1.32 : 1 / 1.32); if (i.hit('reload')) { tap('reload'); this.reset(); audio.ui('ui_click'); } const H = this.hold;
      if (H && b[0]) { H.way += Math.hypot(dx, dy); if (H.way > 7) this.drag(dx, dy); } else if (H) { if (H.way <= 7) this.mark(); this.hold = null; }
      if (click) { if (b[0]) this.hold = { way: 0 }; else this.mark(); } if (!this.hold && this.at.s > 1.01) { const e = .004, px = (this.x <= e && dx < 0) || (this.x >= 1 - e && dx > 0) ? dx : 0, pz = (this.y <= e && dy < 0) || (this.y >= 1 - e && dy > 0) ? dy : 0; if (px || pz) this.drag(-px, -pz); }   // at the edge of the screen the map moves along
      if (i.medge[1] || i.hit('ping')) this.mark(); else if (i.medge[2] && ui.marks.by.has(g.player.id)) g.act(g.player, 'ping', 'off', 0, 0, 0, 0);
    }
    tap('ping', 'fire', 'aim'); i.medge = [false, false, false]; i.mouse = [false, false, false]; sty(this.cross, 'left', (this.x * 100).toFixed(2) + '%'); sty(this.cross, 'top', (this.y * 100).toFixed(2) + '%');
  }
  drag(dx, dy) { const G = this.goal, k = this.k(G.s); if (G.s <= 1.001) return; G.x -= dx / k; G.z -= dy / k; this.keep(G); this.at.x = G.x; this.at.z = G.z; }
  mark() { const k = this.k(), x = this.at.x + (this.x - .5) * this.w / k, z = this.at.z + (this.y - .5) * this.h / k, L = this.span / 2; if (Math.abs(x) < L && Math.abs(z) < L) this.ui.marks.onMap(this.g, x, z); }
  done(i) { if (this.btn) { i.mouse = this.btn; this.btn = null; } }
  /** once per picture while it is open */
  draw(dt, f) {
    const { g, at, goal } = this, lite = g.quality?.lite, e = dt * 14; if (Math.abs(this.w - innerWidth) + Math.abs(this.h - innerHeight) > 1) this.size(); if (f % 15 === 0) { if (this.tab === 'map') this.facts(); else this.quests(); } if (this.tab !== 'map') return;
    this.atlas.step(lite ? 5 : 8, at.x, at.z); if (at.s !== goal.s || at.x !== goal.x || at.z !== goal.z) { const u = 1 - Math.exp(-e); at.s += (goal.s - at.s) * u; at.x += (goal.x - at.x) * u; at.z += (goal.z - at.z) * u; if (Math.abs(at.s - goal.s) < .002 && Math.hypot(at.x - goal.x, at.z - goal.z) < .05) Object.assign(at, goal); this.dirty = 2; }
    if (this.dirty-- <= 0 && f % (lite ? 5 : 3)) return; const H = this.cv.height, v = g.view?.alive ? g.view : g.player, q = this.h / this.k(); drawMap(this.ui, this.cv.getContext('2d'), H, g, at.x, at.z, q, v, true, { W: this.cv.width, pic: this.atlas.c, sea: this.atlas.sea, name: p => !this.fog || this.knows(p) ? p.name.toUpperCase() : '???', zoom: at.s });
  }
  /** the box on the left: storm, eliminations, players */
  facts() {
    const g = this.g, s = g.storm, me = g.player, T = g.mode.br ? g.actors.filter(a => a.team === me.team) : [me], row = (t, b) => `<p><span>${t}</span><b>${b}</b></p>`, L = [`<h3>${esc(g.mode.name)}</h3>`]; if (s) { const n = s.phases.length, bus = g.bus && !(g.bus.frac > .9); L.push(row(`Storm ${Math.min(n, s.phase + 1)} of ${n}`, bus ? 'Bus' : s.state === 'done' ? '0:00' : fmtTime(s.t)), `<p class="lil"><span>${s.state === 'shrink' ? 'The circle is closing' : s.state === 'done' ? 'No circle left' : 'Until the circle closes'}</span></p>`, `<p class="lil"><span>Storm damage</span><b>${s.dmg} a second</b></p>`); }
    L.push('<h4>Elims</h4>', ...T.slice(0, 5).map(a => `<p class="who${a.alive ? '' : ' out'}"><i style="background:${a === me ? '#fff' : a.color || '#fff'}"></i><span>${esc(a.name)}</span><b>${a.kills || 0}</b></p>`)); if (g.mode.br) L.push('<h4>Players left</h4>', `<p class="big">${g.aliveCount()}${g.mode.team > 1 ? `<small>${g.teamsLeft().size} teams</small>` : ''}</p>`); L.push('<h4>Coins</h4>', `<p class="big">${coin}${n0(save.coins)}</p>`); if (this.fog) { const P = g.world.places; L.push('<h4>Discovered</h4>', `<p class="big">${P.filter(p => this.knows(p)).length}<small>of ${P.length} places</small></p>`); } htm(this.side, L.join(''));
  }
  /** everything that can be worked on right now, with its progress. rewards are collected in the lobby */
  quests() {
    const S = season(), row = (q, have, done, pay) => `<li class="${done ? 'done' : have >= q.goal ? 'ready' : ''}"><i>${questIcon(q)}</i><b>${esc(q.text)}</b><small>${done ? 'Done' : have >= q.goal ? 'Claim it in the lobby' : `${n0(have)} / ${n0(q.goal)}`}</small><u style="--v:${clamp(done ? 1 : have / q.goal).toFixed(3)}"></u><em>${pay}</em></li>`, part = (t, L) => `<h3>${esc(t)}</h3><ul>${L.join('')}</ul>`, order = L => [...L].sort((a, b) => (questProgress(b) < b.goal) - (questProgress(a) < a.goal) || questProgress(b) / b.goal - questProgress(a) / a.goal), out = [];
    if (S?.quests?.length) out.push(part(S.name, order(S.quests).map(q => row(q, questProgress(q), q.stars && save.done[q.id], `+${n0(q.xp)} XP`)))); out.push(part('Challenges', order(QUESTS).map(q => row(q, questProgress(q), false, `+${n0(q.xp)} XP`)))); out.push(part('Milestones', MILESTONES.filter(m => !save.done[m.id]).map(m => row(m, Math.min(m.goal, save.stats[m.stat] || 0), false, `${coin}${m.coins}`)))); htm(this.list, out.join(''));
  }
}
