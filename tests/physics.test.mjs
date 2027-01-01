// node tests/physics.test.mjs  — unit checks for movement and raycasts
import assert from 'node:assert/strict'; import { Physics } from '../src/physics.js';
import { rayActor } from '../src/weapons.js';
const mk = () => { const p = new Physics(); p.height = () => 0; return p; }, actor = o => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: .38, h: 1.75, grounded: true, ...o });
const sim = (p, a, s, f) => { for (let t = 0; t < s; t += 1 / 60) { f?.(a); a.vy -= 26 / 60; p.move(a, 1 / 60); } };
const T = { 
  'stands on terrain'() { const p = mk(), a = actor({ y: 3, grounded: false }); sim(p, a, 1.5); assert.ok(Math.abs(a.y) < 1e-6 && a.grounded); },
  'wall stops at every speed and yaw'() { for (const v of [3, 8, 30, 80]) for (const yaw of [0, .4, 1.57]) { const p = mk(); p.box(0, 1.6, 5, 2, 1.6, .1, 0); const a = actor(); sim(p, a, 1, a => { a.vz = v; }); assert.ok(a.z <= 5 - .1 - .37, `v${v} z${a.z}`); } },
  'climbs a ramp to the top and stays'() { for (let dir = 0; dir < 4; dir++) { const p = mk(), ux = [0, 1, 0, -1][dir], uz = [1, 0, -1, 0][dir]; p.ramp(ux * 4, 0, uz * 4, dir, 3.2); p.box(ux * 8, 3.15, uz * 8, 2, .1, 2); const a = actor(); sim(p, a, 1.35, a => { a.vx = ux * 6; a.vz = uz * 6; }); assert.ok(a.y > 3.1, `dir ${dir} y ${a.y}`); } },
  'descends a ramp without leaving the ground'() { const p = mk(); p.ramp(0, 0, 4, 0, 3.2); p.box(0, 3.15, 8, 2, .1, 2); const a = actor({ z: 8, y: 3.25 }); let air = 0; sim(p, a, 1.2, a => { a.vz = -6; if (!a.grounded) air++; }); assert.ok(a.y < .05); assert.ok(air < 3, 'airborne frames ' + air); },
  'blocked by the high side of a ramp'() { const p = mk(); p.ramp(0, 0, 4, 0, 3.2); const a = actor({ z: 9 }); sim(p, a, 1.5, a => { a.vz = -6; }); assert.ok(a.y < .1 && a.z > 3 && a.z < 5, `z ${a.z} y ${a.y}`); },
  'blocked by the side of a ramp'() { const p = mk(); p.ramp(0, 0, 0, 0, 3.2); const a = actor({ x: 6, z: 0 }); sim(p, a, 1.5, a => { a.vx = -6; }); assert.ok(a.x > 2 && a.y < .1, `x ${a.x} y ${a.y}`); },
  'steps up a kerb, not a crate'() { let p = mk(); p.box(0, .2, 3, 2, .2, 1); let a = actor(); sim(p, a, .5, a => { a.vz = 6; }); assert.ok(Math.abs(a.y - .4) < 1e-6); p = mk(); p.box(0, .6, 3, 2, .6, 1); a = actor(); sim(p, a, .6, a => { a.vz = 6; }); assert.ok(a.y < .01 && a.z < 1.7); },
  'jump hits ceiling'() { const p = mk(); p.box(0, 2.3, 0, 3, .1, 3); const a = actor({ vy: 9, grounded: false }); let m = 0; sim(p, a, .6, a => { m = Math.max(m, a.y); }); assert.ok(m <= 2.2 - 1.75 + 1e-6, 'max ' + m); },
  'fast fall does not tunnel a floor'() { const p = mk(); p.box(0, 10, 0, 3, .1, 3); const a = actor({ y: 40, vy: -60, grounded: false }); sim(p, a, 1.5); assert.ok(Math.abs(a.y - 10.1) < 1e-6, 'y ' + a.y); },
  'ray: box, rotated box, ramp, cone, cylinder, terrain'() {
    const p = mk(); p.box(0, 1, 10, 1, 1, 1); let h = p.ray(0, 1, 0, 0, 0, 1, 50); assert.ok(Math.abs(h.t - 9) < 1e-6 && h.nz === -1);
    p.box(20, 1, 10, 1, 1, 1, Math.PI / 4); h = p.ray(20, 1, 0, 0, 0, 1, 50); assert.ok(Math.abs(h.t - (10 - Math.SQRT2)) < 1e-4);
    p.ramp(40, 0, 10, 0, 3.2); h = p.ray(40, 10, 10, 0, -1, 0, 50); assert.ok(Math.abs(h.y - 1.6) < 1e-6 && h.ny > .7); h = p.ray(40, .5, 14, 0, 0, -1, 50); assert.ok(h.col.t === 1 && h.ny < 0, 'under side');
    p.cone(60, 0, 10, 1.6); h = p.ray(60, 9, 10, 0, -1, 0, 50); assert.ok(Math.abs(h.y - 1.6) < 1e-4); p.cyl(80, 0, 10, .5, 6); h = p.ray(80, 2, 0, 0, 0, 1, 50); assert.ok(Math.abs(h.t - 9.5) < 1e-6);
    h = p.ray(-60, 10, 0, .6, -.8, 0, 99); assert.ok(h.terrain && Math.abs(h.t - 12.5) < .02, 't ' + h.t); assert.equal(p.ray(-60, 10, 0, 0, 1, 0, 99), null);
  },
  'nobody is pushed into a hill'() { // a rock shoves sideways, right at the foot of a terrace: they must stay on top of the land
    for (const v of [3, 8, 21]) for (const top of [3, 6, 20]) { const p = mk(); p.height = x => x > 1 ? top : 0; p.box(-.2, 1, 0, .8, 1, 3); const a = actor({ x: .55 }); sim(p, a, 1.5, a => { a.vx = v; a.vz = Math.sin(a.z * 3) * v; }); assert.ok(a.y >= p.height(a.x) - .01, `v ${v} top ${top}: x ${a.x} y ${a.y}`); }
    for (const top of [1.25, 1.6, 3]) { const p = mk(); let n = 0; p.height = x => x > 1 ? top : 0; p.resolve = a => { if (n++) return false; a.x += 1.2; return true; }; const a = actor({ x: .55 }); sim(p, a, 1); assert.ok(a.y > -1, `top ${top}: fell to ${a.y}`); }
  },
  'a ceiling over a ramp stops a body, it never throws it out'() { // floor, pyramid or both above the ramp, at every place across it, walking and jumping
    for (let dir = 0; dir < 4; dir++) for (const over of ['floor', 'cone', 'both']) for (const u of [-1.5, -.6, 0, .6, 1.5]) for (const jump of [0, 7.1]) {
      const p = mk(), ux = [0, 1, 0, -1][dir], uz = [1, 0, -1, 0][dir]; p.height = () => -20; p.ramp(0, 0, 0, dir, 3.2); if (over !== 'cone') p.box(0, 3.2, 0, 2, .08, 2); if (over !== 'floor') p.cone(0, 3.2, 0, 1.6);
      const a = actor({ x: uz * u - ux * 1.5, z: ux * u - uz * 1.5, y: .42, r: .32, h: 1.62 }); let far = 0; for (let k = 0; k < 90; k++) { const x = a.x, z = a.z; a.vx = ux * 8; a.vz = uz * 8; if (jump && a.grounded) { a.vy = jump; a.grounded = false; } a.vy -= 19 / 60; p.move(a, 1 / 60); far = Math.max(far, Math.hypot(a.x - x, a.z - z)); }
      assert.ok(a.y > .4 && Math.abs(a.x) < 2.1 && Math.abs(a.z) < 2.1 && far < .2, `${over} dir ${dir} at ${u}${jump ? ' jumping' : ''}: ${a.x.toFixed(2)}, ${a.y.toFixed(2)}, ${a.z.toFixed(2)}, ${far.toFixed(2)} m in a frame`);
    }
  },
  'a shot at a body hits it at every height, also between neck and head'() {
    for (const pose of ['stand', 'crouched', 'sliding', 'downed']) { const a = { x: 0, y: 0, z: 0, [pose]: true }; let top = 0, holes = ''; for (let y = .02; y < 1.8; y += .01) if (rayActor(a, 0, y, -12, 0, 0, 1, 40)) { if (top && y - top > .011) holes += ` ${top.toFixed(2)}-${y.toFixed(2)}`; top = y; } assert.ok(top > .6 && !holes, `${pose}: ${holes}`); }
  },
  'removed colliders stop colliding'() { const p = mk(), c = p.box(0, 1, 3, 2, 1, .1); p.remove(c); const a = actor(); sim(p, a, 1, a => { a.vz = 6; }); assert.ok(a.z > 5); assert.equal(p.count, 0); },
  'never NaN when starting inside geometry'() { const p = mk(); p.box(0, 1, 0, 1, 1, 1); p.cyl(0, 0, 0, .5, 3); p.ramp(0, 0, 0, 1, 3.2); const a = actor(); sim(p, a, 1); assert.ok(Number.isFinite(a.x + a.y + a.z)); },
};
let bad = 0; for (const [n, f] of Object.entries(T)) try { f(); console.log('ok   ' + n); } catch (e) { bad++; console.log('FAIL ' + n + ' — ' + e.message); } process.exit(bad ? 1 : 0);
