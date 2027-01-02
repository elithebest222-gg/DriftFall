// What AI players build in a battle royale: a wall against shots, a ramp behind it to shoot over the top, stairs up to somebody, a closed box to heal in, and a small fort
// late in the match. They pay with the materials they have knocked down themselves, and every piece goes through the same action as one of a person.
// Aiming has nothing to do with it: while they build they cannot shoot.
import { BUILD_COST, STOREY as H, TILE as T } from './config.js';
import { clamp, wrap } from './util.js';
import { shapeOf } from './shapes.js';

const R = Math.random, rr = (a, b) => a + R() * (b - a), HP = Math.PI / 2, UX = [0, 1, 0, -1], UZ = [1, 0, -1, 0];
const DOOR = (() => { for (let m = 1; m < 512; m++) if (shapeOf('wall', m)?.id === 'door') return m; })();
/** what they may be busy with while they stay on their ramp. helping a friend or running from the storm comes first */
const HERE = new Set(['fight', 'heal', 'camp']);
/** 0 to 3: the side of a tile that lies in this direction */
const sideOf = yaw => (Math.round(yaw / HP) % 4 + 4) % 4;

export class Mason {
  constructor(bot) { this.b = bot; const D = bot.D; this.k = clamp(D.wall * rr(.8, 1.15)); this.lag = D.lag; this.rise = Math.max(1, Math.round(D.rise)); this.hitAt = -99; this.next = 0; this.clear(); }
  /** forget every plan. what stands stays */
  clear() { this.jobs = []; this.nest = null; this.climb = null; this.box = null; this.hands = 0; }
  get pieces() { const m = this.b.a.inv.mats; return this.b.a.inv.infinite ? 99 : Math.floor(m.wood / BUILD_COST) + Math.floor(m.stone / BUILD_COST) + Math.floor(m.metal / BUILD_COST); }
  get now() { return this.b.g.time; }
  /** how much they want to have before they stop knocking down trees */
  get wish() { return 70 + 110 * this.k; }
  /** is there room to build upwards here? */
  open(up = 2) { const a = this.b.a; return this.b.g.world.physics.clear(a.x, a.y + 1, a.z, a.x, a.y + 1 + H * up, a.z); }
  later(t, f) { this.jobs.push({ t: this.now + t, f }); }
  put(kind, yaw, turn = 0) { const p = this.b.put(kind, yaw, 0, turn); if (p) this.hands = this.now + .32; return p; }

  // ---------------------------------------------------------------- plans
  /** a wall towards the shooter, and if there is enough left, a ramp behind it */
  guard(f, d) {
    const b = this.b; this.next = this.now + rr(3.5, 7); const more = this.pieces >= 3 && d > 8 && R() < .35 + this.k * .4, yaw = () => b.yawTo(f);
    this.later(this.lag * rr(.6, 1.3), () => { const y = yaw(), w = this.put('wall', y); if (!w) return; if (more && this.open(1.6)) this.later(rr(.16, .34), () => { const r = this.put('ramp', y); if (r) this.settle(r, w, rr(6, 12)); }); else if (this.pieces > 1 && R() < this.k * .5) this.later(rr(.15, .3), () => this.put('wall', y, R() < .5 ? 1 : 3)); });
  }
  /** stairs in the direction of somebody, a wall in front of each step when there is enough */
  stairs(f, n) { const a = this.b.a; this.climb = { n: Math.min(n, this.pieces), side: sideOf(this.b.yawTo(f)), wall: this.pieces >= n * 2 && R() < this.k, t: 0, end: this.now + 1.2, last: null, y: a.y }; this.next = this.now + rr(9, 16); }
  /** four walls and a roof, or with a ramp inside a fort to look out of */
  house(fort) {
    const a = this.b.a, i = Math.floor(a.x / T), j = Math.floor(a.z / T), box = this.box = { i, j, fort, t: this.now }; this.next = this.now + 8; let t = 0; const s0 = Math.floor(R() * 4), here = () => this.box === box && Math.floor(a.x / T) === i && Math.floor(a.z / T) === j;
    for (let k = 0; k < 4; k++) this.later(t += rr(.14, .3), () => { if (here()) this.put('wall', ((s0 + k) % 4) * HP); });
    this.later(t += rr(.16, .32), () => { if (!here()) return; const p = this.put(fort ? 'ramp' : 'roof', s0 * HP); if (fort && p) this.settle(p, null, rr(16, 34), true); });
  }
  /** stay on this ramp: down to hide, up to shoot. all: closed on all sides, so it does not matter where they come from */
  settle(ramp, wall, secs, all = false) { this.nest = { ramp, wall, all, side: ramp.dir, x: ramp.i * T + T / 2, z: ramp.j * T + T / 2, end: this.now + secs, up: true, turn: this.now + rr(1.4, 2.4), seen: this.now, turned: this.now, off: rr(-.9, .9) }; this.b.goal = null; }

  // ---------------------------------------------------------------- every frame
  update() {
    const b = this.b, a = b.a, now = this.now; if (a.downed || a.mode !== 'ground' || a.load || b.g.phase !== 'play') { if (this.jobs.length || this.nest || this.climb) this.clear(); return; }
    while (this.jobs.length && this.jobs[0].t <= now) this.jobs.shift().f(); if (this.climb) this.step(); if (this.nest && !this.stands()) this.nest = null; if (this.box && !this.jobs.length) this.leave();
  }
  /** the next step of the stairs, as soon as the one under the feet is high enough */
  step() {
    const c = this.climb, b = this.b, a = b.a, now = this.now, yaw = c.side * HP; b.upT = .12; b.upY = yaw; if (now > c.end || !b.foe) { this.climb = null; if (c.last) this.settle(c.last, null, rr(4, 8)); return; }
    if (now < c.t) return; c.t = now + .09; if (!c.n) { const r = c.last, u = (a.x - r.i * T - T / 2) * UX[c.side] + (a.z - r.j * T - T / 2) * UZ[c.side]; if (u > .9 && a.y > r.L * H + H * .55) { this.climb = null; this.settle(r, c.cover, rr(5, 10)); } return; }
    const r = this.put('ramp', yaw); if (!r) return; c.n--; c.last = r; c.end = now + 1.6; if (c.wall) this.later(.13, () => { c.cover = this.put('wall', yaw) || null; });
  }
  /** is the place they are on still worth staying at? */
  stands() {
    const n = this.nest, b = this.b, a = b.a, f = b.foe, S = b.g.storm; if (!HERE.has(b.st) || this.now > n.end || n.ramp.dead || (n.wall && n.wall.dead) || Math.hypot(a.x - n.x, a.z - n.z) > 3.6 || a.y < n.ramp.L * H - 1 || (S && S.outside(a.x, a.z) > -2)) return false; if (b.vis) n.seen = this.now;
    if (n.all) return true; if (f && Math.abs(wrap(b.yawTo(f) - n.side * HP)) < 1.25) n.turned = this.now; return !!f?.alive && this.now - n.seen < 5 && this.now - n.turned < 1.4;
  }
  /** out of a closed box: a door in the wall on the way */
  leave() {
    const b = this.b, a = b.a, x = this.box; if (this.nest || a.use || (b.st === 'heal' && this.now - x.t < 25)) return; if (Math.floor(a.x / T) !== x.i || Math.floor(a.z / T) !== x.j) { this.box = null; return; } if (x.fort) { this.box = null; b.upT = 1.1; b.upY = a.floor.ref?.ref?.kind === 'ramp' ? a.floor.ref.ref.dir * HP : a.yaw; return; }   // over the wall
    const to = b.goal || b.last || b.g.storm?.next; if (!to || this.now < (x.wait || 0)) return; x.wait = this.now + .4; const S = b.g.world.structures, L = Math.floor((a.y + .9) / H), yaw = Math.atan2(to.x - a.x, to.z - a.z); let best = null, bs = 9;
    for (let d = 0; d < 4; d++) { const w = b.g.nav.wall(x.i, x.j, d, L) || b.g.nav.wall(x.i, x.j, d, L - 1), s = Math.abs(wrap(yaw - d * HP)); if (!w) { this.box = null; return; } if (w.world || w.owner?.team !== a.team || s >= bs) continue; const ex = a.x + UX[d] * 4, ez = a.z + UZ[d] * 4; if (Math.abs(S.w.heightAt(ex, ez) - a.y) > 2) continue; best = w; bs = s; }
    if (best && b.g.act(a, 'edit', best.key, DOOR, 0)) { b.path = null; b.pathT = 0; } this.box = null;
  }

  // ---------------------------------------------------------------- decisions, asked by the brain a few times a second
  /** in a fight. true: building or standing on something built has the say, not the usual running about */
  fight(d, hit, low) {
    const b = this.b, a = b.a, f = b.foe, now = this.now; if (this.climb) return true; if (this.nest) return this.peek(d, low); if (this.jobs.length || now < this.next || !a.grounded || this.pieces < 1) return false;
    if (hit && a.lastHurt > this.hitAt + 1) { this.hitAt = a.lastHurt; if (a.hurtBy === f && d > 4 && R() < this.k) { this.guard(f, d); return false; } }
    if (d > 9 && d < 42 && this.pieces >= 2 && !low) { const above = f.y > a.y + 2.4; if (R() < this.k * (above ? .2 : d < 30 ? .035 : .018) && this.open()) { this.stairs(f, above ? Math.ceil((f.y - a.y) / H + .2) : 1 + Math.floor(R() * this.rise)); return true; } }
    return false;
  }
  /** on the ramp: up for a few shots, down to reload, to drink something or to catch breath */
  peek(d, low) {
    const b = this.b, a = b.a, n = this.nest, now = this.now, it = a.inv.current(), dry = a.reloadT > .25 || (it?.type === 'weapon' && it.mag <= 0), hurt = now - a.lastHurt < .5, h = low && !b.vis && now - a.lastHurt > 1 ? b.heals() : null; b.goal = null; b.adv = 0; b.hop = b.duck = false;
    if (h) { n.up = false; n.turn = now + 1; b.sel(h.i); b.wantUse = true; return true; } b.wantUse = false; if (it?.type === 'weapon' && it.mag <= 0) a.ctl.reload = true; if (dry || (hurt && n.up && R() < .3)) { n.up = false; n.turn = Math.max(n.turn, now + rr(.5, 1)); } else if (now > n.turn) { n.up = !n.up; n.turn = now + (n.up ? rr(1.8, 3.4) : rr(.7, 1.5)); if (n.up) n.off = rr(-1, 1); } return true;
  }
  /** where to stand on the ramp, or null */
  get spot() { const n = this.nest; if (!n) return null; const u = n.up ? 1.45 : -1.3; return { x: n.x + UX[n.side] * u + UZ[n.side] * n.off, z: n.z + UZ[n.side] * u + UX[n.side] * n.off }; }
  /** before a bandage or a shield potion: closed on all sides, when somebody has just been shooting */
  shelter() { const a = this.b.a; if (this.box || this.nest || this.jobs.length || this.now < (this.healT || 0) || this.pieces < 4 || !a.grounded) return; this.healT = this.now + 14; if (this.now - a.lastHurt < 20 && R() < this.k && this.open(1)) this.house(false); }
  /** late in the match, with nothing to do until the circle moves on */
  camp() {
    const b = this.b, S = b.g.storm, a = b.a; if (this.nest?.all) { if (S.state === 'shrink' && S.outside(a.x, a.z) > -8) this.nest = null; return !!this.nest; } if (this.box?.fort || b.foe || S.phase < 2 || S.phase === this.camped || S.state !== 'wait' || S.t < 12 || this.pieces < 5 || !a.grounded || this.jobs.length) return !!this.box?.fort;
    this.camped = S.phase; if (R() > this.k * .6 || a.floor.ref || !this.open(1.6)) return false; this.house(true); return true;
  }
  /** something is in the way, or the bank is too steep: a ramp over it */
  over(to) { const b = this.b, a = b.a; if (this.pieces < 1 || !a.grounded || this.climb || this.nest || this.box || !to || to.y < a.y + .8 || R() > this.k || !this.open(1)) return false; const y = Math.atan2(to.x - a.x, to.z - a.z), r = this.put('ramp', y); if (!r) return false; b.upT = 1; b.upY = r.dir * HP; return true; }
}
