// The pictures behind the loading bar and on the Blitz card, taken in the game itself. usage: node tools/pictures.cjs OUT_DIR [names...]   (needs Playwright with Chromium and cwebp or ffmpeg)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), ROOT = path.join(__dirname, '..');
/** each picture: the season of the island (null = the regular look), the map and what stands in front of the camera. S = studio, T = three */
const P = {
  drop: { run: (S, T) => {
    const x = 40, z = 90, y = 118; S.thing('v_bus', x - 13, y + 8, z - 26, .8); S.man('apex', x + 2.3, z + 7.2, .35, { y: y + 2.5, dive: true, rx: .25, rz: .28 }); S.man('flick', x + 5.6, z + .5, .5, { y: y + 2.4, glider: 'wing' }); S.man('totality', x - 4.6, z + 1.5, .1, { y: y + 1.6, glider: 'manta' }); S.man('popcorn', x + 7.5, z - 6, .6, { y: y + 6, dive: true, rx: .5 }); S.man('ghosted', x - 9, z - 9, .2, { y: y + 4.6, dive: true, rx: .3, rz: -.3 });
    S.look([x + 1.2, y + 3.9, z + 11.4], [x - .2, y + .7, z], 60, .06); S.run(.6, 1 / 30, false); void T;
  } },
  squad: { run: S => {
    const [x, z] = S.spot(230, -90, 60), h = S.h(x, z); [['blackfeather', -1.75, -.3, ['ar', 4]], ['slipstream', -.6, .35, ['smg', 3]], ['apex', .65, .45, ['pump', 4]], ['mossback', 1.95, -.3, ['sniper', 4]]].forEach(([o, u, v, g], i) => S.man(o, x + u, z + v, (i - 1.5) * -.16, { gun: g, aim: 0 })); S.look([x + .2, h + .85, z + 4.3], [x, h + 1.28, z], 50, .02);
  } },
  builds: { run: (S, T) => {
    const i = 1, j = 18, x = i * 4 + 2, z = j * 4 + 2, L = Math.round(S.h(x, z) / 3.2 + .3), Y = (L + 1) * 3.2 + .06; for (let k = 0; k < 2; k++) { S.build('ramp', i, L + k, j - k, { dir: 2, mat: k ? 'stone' : 'wood' }); S.build('wall', i, L, j - k, { ax: 0, mat: 'wood' }); }
    for (let l = 0; l < 3; l++) { for (const [a, b, ax] of [[0, 1, 0], [0, 0, 1], [1, 0, 1]]) S.build('wall', i + a, L + l, j - 3 + b, { ax, mat: ['metal', 'stone', 'wood'][l], mask: l === 2 && !ax ? 0b111101111 : undefined }); S.build('floor', i, L + l + 1, j - 3, { mat: 'wood' }); } S.build('ramp', i + 1, L + 1, j - 3, { dir: 3, mat: 'metal' }); S.build('floor', i + 1, L + 1, j - 2, { mat: 'metal' }); S.build('wall', i + 1, L, j - 2, { ax: 0, mat: 'metal' });
    const a = S.man('slipstream', x - .4, z - 1.6, Math.PI - .1, { y: Y + .9, gun: ['ar', 4], s: { pitch: .12 } }), b = S.man('afterimage', x + .3, z - 10.7, .05, { y: (L + 2) * 3.2 + .06, gun: ['pump', 4], s: { pitch: -.2 } }); S.look([x + 1.9, Y + 2.5, z + 1.7], [x + .5, Y + 2.35, z - 9], 50, -.05); S.run(.3, 1 / 30, false); S.shoot(a, new T.Vector3(x + .6, (L + 2) * 3.2 + 1.9, z - 9.9)); S.shoot(b, new T.Vector3(x + 3, Y + 1.6, z + 2)); S.run(.02, .02, false);
  } },
  rush: { map: 'reload', run: (S, T) => {
    const x = S.at[0], z = S.at[1], h = S.h(x, z); S.man('noscope', x, z, .1, { gun: ['pump', 4], s: { speed: 8 } }); S.man('ghosted', x - 1.9, z - 2.4, .25, { gun: ['smg', 4], s: { speed: 7, sprint: true }, aim: 0 }); const c = S.man('rolled', x + 1.8, z - 1.7, -.2, { gun: ['ar', 3], y: h + .75, s: { grounded: false, vy: 2 } });
    S.look([x + .5, h + .75, z + 2.9], [x, h + 1.3, z - 2], 62, .07); S.shoot(c, new T.Vector3(x + 1.6, h + 1.9, z + 9)); S.run(.034, .034, false);
  } },
  launch: { run: S => {
    const q = S.world.pads.map(p => [p, Math.hypot(p.x - 74, p.z + 6)]).sort((a, b) => a[1] - b[1])[0][0], a = 2.4, X = q.x, Z = q.z; S.man('wobble', X, Z, a, { y: q.y + 6, s: { grounded: false, vy: 9 }, rx: -.55 }); S.man('apex', X + Math.sin(a + 1.2) * 3, Z + Math.cos(a + 1.2) * 3, a + 3.4, { gun: ['smg', 4], aim: 0, s: { speed: 7, sprint: true } });
    S.look([X + Math.sin(a + .1) * 2.9, q.y + 8.6, Z + Math.cos(a + .1) * 2.9], [X - Math.sin(a) * 1.2, q.y + 5.6, Z - Math.cos(a) * 1.2], 70, .1); for (let i = 0; i < 6; i++) { S.fx.pad(X, q.y, Z); S.run(.07, .035, false); }
  } },
  storm: { run: S => {
    const x = -20, z = 80, h = S.h(x, z); S.storm(x - 6, z + 100, 121); S.storm(x + 4, z + 110, 134); S.man('flick', x, z, .25, { gun: ['ar', 4], aim: 0, s: { speed: 8.5, sprint: true } }); S.man('bathtime', x - 1.7, z - 1.6, .3, { s: { speed: 8.5, sprint: true } }); S.man('rolled', x + 1.9, z - 2.2, .1, { gun: ['smg', 2], aim: 0, s: { speed: 8, sprint: true } });
    S.look([x + .7, h + 1.05, z + 3.1], [x + .1, h + 1.35, z - 2], 60, -.06); S.run(.3, 1 / 30, false);
  } },
  snow: { season: 'winterfest', run: S => {
    const [x, z] = S.spot(74, -6), h = S.h(x, z); [['glacia', -1.25, 0, .2], ['jingle', 0, .5, .02], ['summit', 1.35, -.05, -.2]].forEach(([o, u, v, a]) => S.man(o, x + u, z + v, a, { gun: [u ? u < 0 ? 'frost' : 'sniper' : 'pump', 4], aim: 0 })); S.look([x + .2, h + .85, z + 3.9], [x, h + 1.3, z], 50); S.run(3, 1 / 20, false);
  } },
  night: { season: 'neonnights', run: S => {
    const [x, z] = S.spot(74, -6), h = S.h(x, z); S.man('synth', x - .8, z, .2, { gun: ['smg', 4], aim: 0 }); S.man('afterimage', x + .75, z + .2, -.2, { gun: ['rail', 4], aim: 0 }); S.look([x - .3, h + .75, z + 3.4], [x, h + 1.4, z - 1], 52, .03); S.run(1, 1 / 20, false);
  } },
  dance: { season: 'neonnights', run: S => {
    const [x, z] = S.spot(74, -6), h = S.h(x, z); [['popcorn', 0, .8, 'boogie', 2.2], ['bathtime', -1.5, .1, 'whirl', 1.1], ['wobble', 1.6, .1, 'festival', 1.7], ['rolled', -2.9, -1.5, 'salsa', 1.4], ['robot', 3, -1.5, 'handy', 2]].forEach(([o, u, v, e, at]) => S.man(o, x + u, z + v, -u * .1, { emote: e, at })); S.look([x + .3, h + .75, z + 5], [x, h + 1.2, z], 52, .03); S.run(.6, 1 / 20, false);
  } },
  sixty: { map: 'reload', run: (S, T) => {
    const x = 0, z = 0, h = Math.max(6, S.h(x, z)); [['blackfeather', 0, 0, 0, 'wing'], ['noscope', -7, 3, -9, 'manta'], ['tailspin', 8, 1, -7, 'canopy'], ['ghosted', -3.6, 6.5, -16, 'biplane'], ['flick', 13, 6, -18, 'jelly'], ['mossback', -15, 1.5, -16, 'canopy']].forEach(([o, u, y, v, g], i) => S.man(o, x + u, z + v, .1 - u * .02, { y: h + 30 + y, glider: g, rz: (i % 2 ? .1 : -.1) })); S.storm(x, z - 40, 95);
    S.look([x + 1.2, h + 29.8, z + 7.4], [x, h + 32.2, z - 4], 62, .05); S.run(.4, 1 / 20, false); void T;
  } },
  sweat: { run: S => {
    const i = 6, j = 15, x = i * 4 + 2, z = j * 4 + 2, L = Math.round(S.h(x, z) / 3.2 + .3); for (let l = 0; l < 3; l++) { for (const [a, b, ax] of [[0, 1, 0], [0, 0, 0], [0, 0, 1], [1, 0, 1]]) S.build('wall', i + a, L + l, j + b, { ax, mat: ['metal', 'stone', 'wood'][l] }); S.build('floor', i, L + l + 1, j, { mat: 'metal' }); } S.build('ramp', i + 1, L + 2, j, { dir: 3, mat: 'wood' });
    const y = (L + 3) * 3.2 + .06; S.man('flick', x - 1.15, z + .7, .22, { y, gun: ['smg', 4], aim: 0 }); S.man('ghosted', x, z + 1.15, 0, { y, pick: 'default' }); S.man('afterimage', x + 1.2, z + .6, -.22, { y, gun: ['pump', 4], aim: 0 }); S.look([x - .15, y + .55, z + 4.6], [x, y + 1.25, z], 48, -.03); S.run(.2, 1 / 20, false);
  } },
  crown: { run: (S, T) => {
    const [x, z] = S.spot(320, 126, 60), h = S.h(x, z); S.man('totality', x, z + .5, 0, { gun: ['ember', 4], aim: 0 }); S.man('topone', x - 1.5, z - .5, .25, { gun: ['solar', 4], aim: 0 }); S.man('undefeated', x + 1.5, z - .5, -.25, { gun: ['rail', 4], aim: 0 }); for (let k = 0; k < 14; k++) S.fx.sparkle(x + (Math.random() - .5) * 6, h + 1.6 + Math.random() * 1.6, z - .8, [2.4, 1.7, .5], 12);
    S.look([x + .1, h + .7, z + 3.9], [x, h + 1.4, z], 50); S.run(.35, 1 / 30, false); void T;
  } },
  example: { run: S => {
    const [x, z] = S.spot(-18, 358, 60), h = S.h(x, z); S.man('bathtime', x, z + .4, .1, { emote: 'penguin' }); S.man('popcorn', x - 1.5, z - .9, .3, { emote: 'jacks', at: .4 }); S.man('wobble', x + 1.6, z - .9, -.3, { emote: 'hello', at: .8 }); S.look([x + .2, h + .8, z + 3.9], [x, h + 1.15, z], 52, -.04); S.run(.2, 1 / 20, false);
  } },
  blitz: { size: [640, 360], map: 'reload', run: (S, T) => {
    const x = 0, z = 0, h = Math.max(6, S.h(x, z)); S.man('noscope', x, z, .3, { y: h + 30, glider: 'canopy' }); S.man('apex', x - 5, z - 9, .1, { y: h + 33, glider: 'wing' }); S.man('rolled', x + 7, z - 11, -.1, { y: h + 32, glider: 'manta' }); S.storm(x, z - 40, 95); S.look([x + 1.8, h + 30.3, z + 6.4], [x + .2, h + 31.6, z - 3], 56, .07); S.run(.3, 1 / 20, false); void T;
  } },
};
if (require.main === module) (async () => {
  const [out, ...want] = process.argv.slice(2), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml' }; let theme = null; fs.mkdirSync(out, { recursive: true });
  const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u === '/' ? 'index.html' : u), sea = /^\/_([a-z]+)\//.exec(u)?.[1]; void sea; fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } if (/seasons\.json$/.test(f)) { const J = JSON.parse(d); for (const x of J.seasons) x.on = x.id === theme; d = JSON.stringify(J); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(d); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const n of want.length ? want : Object.keys(P)) {
    const d = P[n], [w, h] = d.size || [1600, 900]; theme = d.season || null; const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); p.on('pageerror', e => console.log(n, e.message));
    await p.addInitScript(() => localStorage.setItem('driftfall.save.1', JSON.stringify({ settings: { quality: 'epic', online: false } }))); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction('window.DRIFTFALL&&(DRIFTFALL.ready||DRIFTFALL.dead)', null, { timeout: 9e4 });
    await p.evaluate(async ([src, map]) => { const G = DRIFTFALL; G.manual = true; const { Studio, THREE } = await import('/tools/studio.js'), S = window.S = new Studio(G, map); (0, eval)(`(${src})`)(S, THREE); document.head.insertAdjacentHTML('beforeend', '<style>body>*:not(canvas){visibility:hidden!important}canvas{visibility:visible!important}</style>'); S.draw(); S.draw(); }, [d.run.toString(), d.map || 'island']);
    const png = path.join(out, n + '.png'); await p.screenshot({ path: png }); await p.close(); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', 'eq=contrast=1.05:saturation=1.1,vignette=PI/6', '-c:v', 'libwebp', '-quality', n === 'blitz' ? '82' : '80', '-compression_level', '6', path.join(out, n + '.webp')]); console.log(n, Math.round(fs.statSync(path.join(out, n + '.webp')).size / 1024) + ' KB');
  }
  await b.close(); srv.close();
})();
module.exports = { P };
