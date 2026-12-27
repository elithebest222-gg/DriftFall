// The pictures behind the loading bar and on the cards of the modes, taken in the game itself. usage: node tools/pictures.cjs OUT_DIR [names...]   (needs Playwright with Chromium and ffmpeg)
// Nobody is in them: the characters of the game are the ones in custom/skins.json, they change, and they are not for a picture that stays. The folder custom/ is not read here at all.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), ROOT = path.join(__dirname, '..');
const CARD = [704, 376];
/** the things that n players have put down, side by side on an open piece of road: x, z of the place, camera from the front */
const camps = (S, x, z, L, { gap = 1.95, k = 1.6 } = {}) => L.forEach(([pick, back, gun, rarity], i) => { const u = (i - (L.length - 1) / 2) * gap; S.camp(x + u, z - Math.abs(u) * .28, { pick, back, gun, rarity, k, yaw: -u * .08 }); });
/** one pickaxe for each player of a team, spread out like a hand of cards. they are high up: the lower half of a card is under its name */
const fan = (S, x, y, z, L, { k = 1.5, r = 2.2, step = .42 } = {}) => L.forEach((p, i) => { const a = (i - (L.length - 1) / 2) * step; S.gear('p_' + p, x + Math.sin(a) * r, y - r + Math.cos(a) * r, z - Math.abs(a) * .15, { yaw: 1.4, pitch: a, k }); });
/** each picture: the season of the island (null = the regular look), the map and what stands in front of the camera. S = studio, T = three */
const P = {
  drop: { run: S => {
    const x = 40, z = 90, y = 112; const b = S.thing('v_bus', x - 1.5, y + 2, z - 10, .95, 1); b.root.rotation.z = -.05; S.look([x + 3.4, y + 4.6, z + 10.5], [x - .6, y - .6, z - 8], 60, .06); S.run(.6, 1 / 30, false);
  } },
  squad: { run: S => {
    const [x, z] = S.spot(74, -6, 80, 9), h = S.h(x, z); camps(S, x, z, [['neon', null, 'smg', 3], ['default', null, 'ar', 4], ['ice', null, 'sniper', 4], ['hammer', null, 'pump', 4]], { gap: 1.7, k: 1.75 }); S.look([x + .3, h + .95, z + 4.7], [x, h + 1.45, z], 56, .02); S.run(.2, 1 / 30, false);
  } },
  builds: { run: (S, T) => {
    const i = 1, j = 18, x = i * 4 + 2, z = j * 4 + 2, L = Math.round(S.h(x, z) / 3.2 + .3), Y = (L + 1) * 3.2 + .06; for (let k = 0; k < 2; k++) { S.build('ramp', i, L + k, j - k, { dir: 2, mat: k ? 'stone' : 'wood' }); S.build('wall', i, L, j - k, { ax: 0, mat: 'wood' }); }
    for (let l = 0; l < 4; l++) { for (const [a, b, ax] of [[0, 1, 0], [0, 0, 1], [1, 0, 1]]) S.build('wall', i + a, L + l, j - 3 + b, { ax, mat: ['metal', 'stone', 'wood', 'metal'][l], mask: l === 2 && !ax ? 0b111101111 : undefined }); S.build('floor', i, L + l + 1, j - 3, { mat: 'wood' }); } S.build('ramp', i + 1, L + 1, j - 3, { dir: 3, mat: 'metal' }); S.build('floor', i + 1, L + 1, j - 2, { mat: 'metal' }); S.build('wall', i + 1, L, j - 2, { ax: 0, mat: 'metal' }); S.build('ramp', i - 1, L + 1, j - 3, { dir: 1, mat: 'stone' });
    S.look([x + 2.6, Y + 1.9, z + 3.2], [x + .3, Y + 3.2, z - 9], 58, -.05); S.run(.3, 1 / 30, false); S.fx.explosion(new T.Vector3(x + 2.7, (L + 2) * 3.2 + .8, z - 8.6), .8); S.run(.12, .03, false); S.tracer([x + .1, (L + 2) * 3.2 + 1.5, z - 9.7], [x + 1.7, Y + 1.7, z + 2.4]); S.run(.016, .016, false);
  } },
  rush: { map: 'reload', run: S => {
    const [x, z] = S.at, h = S.h(x, z), c = S.gear('c_chest', x, h, z - .2, { yaw: .12, k: 1.35 }); if (c.lid) c.lid.rotation.x = -1.15; for (let i = 0; i < 5; i++) S.fx.sparkle(x + (i - 2) * .5, h + 1 + (i % 2) * .5, z - .5, [2.4, 1.8, .5], 7); S.gun('pump', x - 1.25, h + 1.75, z + .5, { yaw: 1.25, pitch: -.35, roll: .1, k: 1.6 }); S.gun('ar', x + .5, h + 2.25, z + .3, { yaw: 1.4, pitch: -.12, k: 1.6 }); S.gear('i_shield', x + 1.5, h + 1.2, z + .5, { roll: -.25, k: 1.7, rarity: 2 }); S.gear('i_shock', x - 1.3, h + .5, z + .9, { k: 1.6, rarity: 3 });
    S.look([x + .4, h + .85, z + 4.6], [x, h + 1.35, z - 2], 58, .05); S.run(.35, 1 / 30, false);
  } },
  launch: { run: S => {
    const q = S.world.pads.map(p => [p, Math.hypot(p.x - 74, p.z + 6)]).sort((a, b) => a[1] - b[1])[0][0], a = 3.3, X = q.x, Z = q.z; S.gear('g_wing', X - Math.sin(a) * 3.2, q.y + 7, Z - Math.cos(a) * 3.2, { yaw: a + 2.7, pitch: -.35, roll: .3, k: 1.25 });
    S.look([X + Math.sin(a) * 6.4, q.y + 1.5, Z + Math.cos(a) * 6.4], [X - Math.sin(a) * 2, q.y + 3.3, Z - Math.cos(a) * 2], 64, .06); for (let i = 0; i < 7; i++) { S.fx.pad(X, q.y, Z); S.run(.07, .035, false); }
  } },
  storm: { run: S => {
    const x = -20, z = 80, h = S.h(x, z), i = Math.floor((x - 5) / 4), j = Math.floor((z - 9) / 4), L = Math.round(S.h(i * 4 + 2, j * 4 + 2) / 3.2 + .2); S.storm(x - 6, z + 100, 121); S.storm(x + 4, z + 110, 134); for (let l = 0; l < 2; l++) for (const [a, b, ax] of [[0, 1, 0], [0, 0, 1], [1, 0, 1]]) S.build('wall', i + a, L + l, j + b, { ax, mat: l ? 'wood' : 'stone', mask: l && !ax ? 0b111101111 : undefined }); S.build('roof', i, L + 1, j, { mat: 'wood' });
    camps(S, x + .9, z + .4, [['default', 'jet', 'ar', 4]], { k: 1.8 }); S.look([x + .9, h + .9, z + 5.4], [x, h + 1.9, z - 4], 62, -.05); S.run(.3, 1 / 30, false);
  } },
  snow: { season: 'winterfest', run: S => {
    const m = S.world.landmark, a = Math.PI * .25, at = (r, s) => [m.x + Math.sin(a) * r + Math.cos(a) * s, m.z + Math.cos(a) * r - Math.sin(a) * s], [cx, cz] = at(18.5, -2.6), [lx, lz] = at(2, 0), h = S.h(cx, cz), [px, pz] = at(14.6, -1.2); S.camp(px, pz, { pick: 'ice', back: null, gun: 'frost', k: 1.5, yaw: a }); S.look([cx, h + 1.2, cz], [lx, h + 4.6, lz], 62, .03); S.run(3, 1 / 20, false);
  } },
  night: { season: 'neonnights', run: S => {
    const [x, z] = S.spot(74, -6), h = S.h(x, z); S.gun('rail', x + .1, h + 1.95, z + .8, { yaw: 1.25, pitch: -.2, k: 1.9 }); S.gear('p_neon', x - .9, h + .95, z + 1, { yaw: .5, roll: 2.9, k: 1.6 }); S.gun('gale', x + .7, h + .9, z + 1.1, { yaw: 1.8, pitch: -.12, k: 1.6 }); for (let i = 0; i < 6; i++) S.fx.sparkle(x + (i - 2.5) * .6, h + 1.4 + (i % 3) * .4, z - .2, i % 2 ? [.4, 1.8, 2.6] : [2.4, .5, 2], 5); S.look([x - .3, h + .8, z + 4.2], [x, h + 1.6, z - 1], 56, .03); S.run(.4, 1 / 30, false);
  } },
  dance: { season: 'neonnights', run: (S, T) => {
    const m = S.world.landmark, a = Math.PI * .25, at = (r, s) => [m.x + Math.sin(a) * r + Math.cos(a) * s, m.z + Math.cos(a) * r - Math.sin(a) * s], [x, z] = at(12, 0), h = S.h(x, z); S.gear('b_boombox', x, h + .95, z, { yaw: a, k: 2.6 }); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const [u, v] = at(11.4 - i * .4, s * (2.1 + i * 1.5)); S.gear('b_amp', u, S.h(u, v) + .7 + i * .1, v, { yaw: a + s * .25, k: 2.1 }); }
    const [cx, cz] = at(16.2, -1.2), [lx, lz] = at(8, .1); S.look([cx, h + 1, cz], [lx, h + 2.6, lz], 62, .03); S.run(1, 1 / 20, false); for (let i = 0; i < 16; i++) { const [u, v] = at(11.6, (Math.random() - .5) * 6); S.fx.sparkle(u, h + 1.6 + Math.random() * 2.2, v, [[2.4, .6, 2], [.4, 1.8, 2.6], [2.4, 1.8, .4]][i % 3], 7); } S.run(.25, 1 / 30, false); void T;
  } },
  sixty: { map: 'reload', run: S => {
    const h = Math.max(6, S.h(0, 0)); S.storm(0, -30, 92); const b = S.thing('v_bus', -5, h + 37, -18, 1.25, 1); b.root.rotation.z = .05; [[11, 32, -26, 'g_manta', -.4], [16, 38, -44, 'g_canopy', .2], [4, 29, -34, 'g_wing', .3]].forEach(([u, y, v, g, w]) => S.gear(g, u, h + y, v, { yaw: w, roll: w * .3, k: 1.1 })); S.look([1.2, h + 36, 6], [0, h + 28.5, -22], 62, .05); S.run(.4, 1 / 20, false);
  } },
  sweat: { run: (S, T) => {
    const x = 26, z = 62, j = 15, L = Math.round(S.h(x, z) / 3.2 + .3); [[6, 0, 4], [8, -1, 3], [4, -2, 5], [7, -4, 4], [3, 1, 2]].forEach(([i, d, n], q) => { for (let l = 0; l < n; l++) { for (const [a, b, ax] of [[0, 1, 0], [0, 0, 0], [0, 0, 1], [1, 0, 1]]) S.build('wall', i + a, L + l, j + d + b, { ax, mat: ['metal', 'stone', 'wood'][(l + q) % 3], mask: l === n - 1 && !ax && b ? 0b111101111 : undefined }); S.build('floor', i, L + l + 1, j + d, { mat: 'metal' }); } S.build('roof', i, L + n - 1, j + d, { mat: 'wood' }); });
    const y = L * 3.2; S.storm(x - 4, z + 46, 78); S.look([x + 1.5, y + 7.4, z + 14.5], [x - .6, y + 7.9, z - 3], 60, -.04); S.run(.2, 1 / 20, false); S.fx.explosion(new T.Vector3(x - 1.5, y + 9.6, z + 2.6), .9); S.run(.1, .025, false); S.tracer([x + 6.5, y + 8, z - 1.4], [x - 2, y + 10, z + 2]); S.tracer([x - 7.5, y + 14, z - 5], [x + 5, y + 7.4, z + 1]); S.run(.016, .016, false);
  } },
  crown: { run: S => {
    const [x, z] = S.spot(320, 126, 60), h = S.h(x, z); S.gun('solar', x, h + 1.9, z + .4, { yaw: 1.35, pitch: -.2, k: 1.8 }); S.gun('rail', x - 1.15, h + 1.05, z + .1, { yaw: 1.15, pitch: -.42, k: 1.6 }); S.gun('ember', x + 1.15, h + 1.02, z + .2, { yaw: 2, pitch: -.35, k: 1.5 }); for (let k = 0; k < 14; k++) S.fx.sparkle(x + (Math.random() - .5) * 6, h + 1.4 + Math.random() * 1.9, z - .8, [2.4, 1.7, .5], 12); S.look([x + .1, h + .9, z + 4.5], [x, h + 1.55, z], 52); S.run(.35, 1 / 30, false);
  } },
  example: { season: 'goldensands', run: S => { const m = S.world.landmark, a = Math.PI * .2, x = m.x + Math.sin(a) * 14, z = m.z + Math.cos(a) * 14, h = S.h(x, z); S.look([x, h + 1.4, z], [m.x, h + 5.5, m.z], 62, .03); S.run(1.2, 1 / 20, false); } },
  // ---- the cards of the modes
  blitz: { size: [640, 360], map: 'reload', run: S => { const h = Math.max(6, S.h(0, 0)); S.storm(0, -26, 74); S.gear('g_canopy', -3.4, h + 31.5, -8, { yaw: .3, k: 1.15 }); S.gear('g_wing', 4.6, h + 30.4, -10, { yaw: -.5, roll: -.2, k: 1.2 }); S.look([1.2, h + 32.6, 6], [0, h + 27.6, -14], 58, .06); S.run(.3, 1 / 20, false); } },
  solo: { size: CARD, run: S => { const [x, z] = S.spot(320, 126, 60), h = S.h(x, z); fan(S, x, h + 2.15, z, ['default'], { k: 2.2 }); S.look([x + .15, h + 1.5, z + 4.4], [x, h + 1.85, z], 50, .02); S.run(.2, 1 / 20, false); } },
  duos: { size: CARD, run: S => { const [x, z] = S.spot(74, -6, 80, 9), h = S.h(x, z); fan(S, x, h + 2.2, z, ['default', 'neon'], { k: 2 }); S.look([x + .15, h + 1.5, z + 4.4], [x, h + 1.85, z], 50, .02); S.run(.2, 1 / 20, false); } },
  trios: { size: CARD, run: S => { const [x, z] = S.spot(230, -90, 60, 6), h = S.h(x, z); fan(S, x, h + 2.25, z, ['ice', 'default', 'neon'], { k: 1.8 }); S.look([x + .15, h + 1.5, z + 4.4], [x, h + 1.85, z], 50, .02); S.run(.2, 1 / 20, false); } },
  squads: { size: CARD, run: S => { const [x, z] = S.spot(74, -6), h = S.h(x, z); fan(S, x, h + 2.4, z, ['hammer', 'ice', 'default', 'neon'], { k: 1.7 }); S.look([x + .15, h + 1.5, z + 4.4], [x, h + 1.85, z], 50, .02); S.run(.2, 1 / 20, false); } },
  reload: { size: CARD, map: 'reload', run: S => { const h = Math.max(6, S.h(0, 0)); [[-9, 24, 4, 'g_canopy', .2], [0, 26.5, -4, 'g_wing', -.2], [9.5, 23.5, 2, 'g_manta', -.5]].forEach(([u, y, v, g, w]) => S.gear(g, u, h + y, v, { yaw: w, roll: w * .3, k: 1.1 })); S.look([.5, h + 27, 22], [0, h + 17, -8], 58, .02); S.run(.3, 1 / 20, false); } },
  redblue: { size: CARD, map: 'field', run: S => { const h = S.h(0, 0); S.world.showScore?.(['Blue', 'Red'], [12, 9], 30); S.gun('ar', -.95, h + 7.25, 21.6, { yaw: 1.2, pitch: -.45, k: 1.8 }); S.gun('pump', .95, h + 7.25, 21.6, { yaw: -1.2, pitch: -.45, k: 1.8 }); S.look([0, h + 7, 25], [0, h + 4.6, 0], 56); S.run(.2, 1 / 20, false); } },
  arena: { size: CARD, map: 'arena', run: S => { const h = S.h(0, 0); S.world.showScore?.(['Blue', 'Red'], [2, 2], 5); S.gun('ar', -.85, h + 2.05, 6.2, { yaw: 1.2, pitch: -.45, k: 1.8 }); S.gun('pump', .85, h + 2.05, 6.2, { yaw: -1.2, pitch: -.45, k: 1.8 }); S.look([0, h + 1.3, 9.6], [0, h + 1.9, 0], 56, .02); S.run(.2, 1 / 20, false); } },
  boxfight: { size: CARD, map: 'box', run: S => { const h = S.h(0, 0), L = Math.round(h / 3.2); S.world.showScore?.(['Blue', 'Red'], [4, 3], 5); for (const [i, j, m] of [[-2, -1, 'wood'], [1, -1, 'metal']]) { for (const [a, b, ax] of [[0, 1, 0], [0, 0, 1], [1, 0, 1]]) S.build('wall', i + a, L, j + b, { ax, mat: m, mask: ax ? undefined : 0b111101111 }); S.build('roof', i, L, j, { mat: m }); } S.look([1.5, h + 2.1, 9.5], [0, h + 1.9, -2], 62, .02); S.run(.2, 1 / 20, false); } },
  practice: { size: CARD, map: 'range', run: S => { const h = S.h(0, 2); S.gun('sniper', -.55, h + 2.5, 3.4, { yaw: 1.15, pitch: -.22, k: 1.6 }); S.look([-1.2, h + 2.3, 0], [.3, h + 1.9, 20], 56); S.run(.2, 1 / 20, false); } },
  creative: { size: CARD, run: S => {
    const i = 1, j = 14, x = i * 4 + 2, z = j * 4 + 2, L = Math.round(S.h(x, z) / 3.2 + .3); for (let l = 0; l < 2; l++) for (const [a, b, ax] of [[0, 1, 0], [1, 1, 0], [0, 0, 1], [2, 0, 1]]) S.build('wall', i + a, L + l, j + b, { ax, mat: l ? 'wood' : 'stone', mask: ax ? undefined : l ? 0b111101111 : a ? 0b111101101 : undefined }); for (const a of [0, 1]) { S.build('floor', i + a, L + 1, j, { mat: 'wood' }); S.build('roof', i + a, L + 1, j, { mat: 'metal' }); } S.build('ramp', i - 1, L, j, { dir: 1, mat: 'wood' });
    const y = L * 3.2; S.look([x + 6.5, y + 3.6, z + 12.5], [x + 1.6, y + 3.1, z], 54, .02); S.run(.2, 1 / 20, false);
  } },
};
if (require.main === module) (async () => {
  const [out, ...want] = process.argv.slice(2), K = +process.env.SCALE || 1, TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml' }; let theme = null; fs.mkdirSync(out, { recursive: true });
  const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u === '/' ? 'index.html' : u); if (u.startsWith('/custom/')) { s.writeHead(/\.json$/.test(u) ? 200 : 404, { 'Content-Type': 'application/json' }); return s.end(/\.json$/.test(u) ? '{}' : ''); } fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } if (/seasons\.json$/.test(f)) { const J = JSON.parse(d); for (const x of J.seasons) x.on = x.id === theme; d = JSON.stringify(J); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(d); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const n of want.length ? want : Object.keys(P)) try {
    const d = P[n], [w, h] = (d.size || [1600, 900]).map(v => Math.round(v * K)); theme = d.season || null; const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); p.on('pageerror', e => console.log(n, e.message));
    await p.addInitScript(() => localStorage.setItem('driftfall.save.1', JSON.stringify({ settings: { quality: 'epic', online: false } }))); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction('window.DRIFTFALL&&(DRIFTFALL.ready||DRIFTFALL.dead)', null, { timeout: 9e4 });
    await p.evaluate(async ([src, map, help]) => { const G = DRIFTFALL; G.manual = true; const { Studio, THREE } = await import('/tools/studio.js'), S = window.S = new Studio(G, map); for (const [k, f] of Object.entries(help)) window[k] = (0, eval)(`(${f})`); (0, eval)(`(${src})`)(S, THREE); document.head.insertAdjacentHTML('beforeend', '<style>body>*:not(canvas){visibility:hidden!important}canvas{visibility:visible!important}</style>'); S.draw(); S.draw(); }, [d.run.toString(), d.map || 'island', { camps: camps.toString(), fan: fan.toString() }]);
    const png = path.join(out, n + '.png'); await p.screenshot({ path: png }); await p.close(); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', 'eq=contrast=1.05:saturation=1.1' + (d.size ? '' : ',vignette=PI/6'), '-c:v', 'libwebp', '-quality', d.size ? '84' : '80', '-compression_level', '6', path.join(out, n + '.webp')]); console.log(n, Math.round(fs.statSync(path.join(out, n + '.webp')).size / 1024) + ' KB');
  } catch (e) { console.log(n, 'FAILED', e.message.slice(0, 400)); process.exitCode = 1; }
  await b.close(); srv.close();
})();
module.exports = { P };
