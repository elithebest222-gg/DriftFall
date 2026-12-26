// The Sweats: slim, clean and sporty. Little on them that moves or sticks out, so the view past the shoulder stays free.
import { c, torso, arms, hands, legs, shoes, belt, neck, collar, straps, face, HAIR, HAT } from './body.js';
import { col, shade } from '../lowpoly.js';

const p = h => col(h, 'plain'), g = h => col(h, 'glow'), mt = h => col(h, 'metal'), gl = h => col(h, 'glass'), PI = Math.PI;
const bands = (...a) => t => { for (let i = 0; i < a.length; i += 2) if (t < a[i]) return a[i + 1]; return a[a.length - 1]; };
const basics = (l, s, f) => { neck(l, s); face(l, s, f); };
/** blocky digits: which of the seven strokes a digit has (top, upper left, upper right, middle, lower left, lower right, bottom) */
const SEG = { 0: '1110111', 1: '0010010', 7: '1010010', 9: '1111011', 3: '1011011', 8: '1111111' };
const digits = (l, n, y, z, h, k) => { const w = h * .52, t = h * .19, S = String(n); [...S].forEach((d, i) => { const X = (i - (S.length - 1) / 2) * (w + t * .9), q = SEG[d]; const bar = (on, x, yy, a, b) => { if (on === '1') l.box(X + x, y + yy, z, a, b, .012, k); }; bar(q[0], 0, h / 2 - t / 2, w, t); bar(q[3], 0, 0, w, t); bar(q[6], 0, -h / 2 + t / 2, w, t); for (const [o, s, v] of [[1, -1, 1], [2, 1, 1], [4, -1, -1], [5, 1, -1]]) bar(q[o], s * (w / 2 - t / 2), v * h / 4, t, h / 2); }); };
/** a number on the chest and a big one on the back */
const number = (l, n, k, front = .075) => l.chest(() => { if (front) digits(l, n, .055, .121, front, k); l.at(0, 0, 0, { ry: PI }, () => digits(l, n, .04, .118, .15, k)); });
const zip = (l, k) => { l.on('spine_02'); l.box(0, l.B.spine_02[1] - .01, .094, .012, .2, .012, k); l.chest(() => l.box(0, .06, .118, .012, .13, .012, k)); };
const wrist = (l, side, k, w = .035) => { const d = side === 'l' ? 1 : -1; l.on('lowerarm_' + side); l.at((l.B.hand_l[0] - .035) * d, l.shY, l.B.hand_l[2], { rz: -d * PI / 2 }, () => l.loft([[-w / 2, .043, .046], [w / 2, .041, .044]], k)); };
/** thin line down the outside of both sleeves */
const sleeveLine = (l, k) => l.both((b, d) => { l.armW(b); const y = l.shY + .053, z = l.B.upperarm_l[2] + .004, x0 = l.sh + .02, x1 = l.B.lowerarm_l[0], x2 = l.B.hand_l[0] - .03; l.box((x0 + x1) / 2 * d, y - .002, z, x1 - x0, .012, .024, k, { rz: -d * .06 }); l.box((x1 + x2) / 2 * d, y - .014, z, x2 - x1, .012, .02, k, { rz: -d * .05 }); });

export const LOOKS3 = {
  crisp: { sex: 'f', skin: 'light', hair: '#1f1b22', make(l, s) {
    const W = c('#fafafa'), K = c('#2c2f3a'); torso(l, (q, i) => q === 0 ? K : W, { b: .97 }); arms(l, W, s, { cut: .3, r: .98 }); legs(l, t => t < .1 ? shade(K, 1.5) : K, { r: .93 }); shoes(l, W, W, { r: .98, lace: c('#c9ccd4') }); hands(l, s); collar(l, W, { h: .022, r: .98 }); wrist(l, 'l', K); l.chest(() => l.box(.06, .095, .121, .03, .012, .01, K)); basics(l, s, { mouth: 'flat', eye: '#3a2a22', lash: true });
    l.head(() => HAIR.highpony(l)); } },
  lowkey: { sex: 'm', skin: 'tan', hair: '#241b18', make(l, s) {
    const K = c('#282b35'), D = c('#373b48'), W = c('#f4f5f8'); torso(l, (q, i) => q === 0 ? D : i === 2 || i === 6 ? D : K, { b: .95 }); arms(l, K, s, { r: .96, cuff: D }); sleeveLine(l, W); legs(l, K, { r: .94, side: W }); shoes(l, W, W, { lace: c('#aeb3bf') }); hands(l, s); collar(l, D, { h: .055 }); zip(l, W); basics(l, s, { mouth: 'flat', brow: '#1b1412' });
    l.head(() => HAIR.fade(l)); } },
  clutch: { sex: 'f', skin: 'brown', hair: '#b3202f', make(l, s) {
    const R = c('#e02638'), K = c('#2a2c36'), W = c('#ffffff'); torso(l, (q, i) => q < 2 ? K : i === 2 || i === 6 ? K : q === 5 ? K : R, { b: .97 }); arms(l, bands(.3, R, .34, W, K), s, { r: .95 }); legs(l, K, { r: .92, side: R }); shoes(l, R, W, { t: K, lace: W }); hands(l, K); collar(l, K, { h: .045 }); l.chest(() => l.at(0, .055, .121, () => { l.box(-.018, 0, 0, .014, .07, .01, W, { rz: -.35 }); l.box(.018, 0, 0, .014, .07, .01, W, { rz: -.35 }); })); basics(l, s, { mouth: 'smile', lash: true, brow: '#6b1520' });
    l.head(() => { HAIR.bob(l); HAT.phones(l, K, R); l.beam([-.13, .08, .02], [-.075, .015, .135], .008, .007, 4, K); l.box(-.07, .012, .138, .03, .018, .02, R); }); } },
  ninety: { sex: 'm', skin: 'dark', hair: '#ecd9a4', make(l, s) {
    const O = c('#ff7a1f'), W = c('#ffffff'), K = c('#2b2e39'); torso(l, (q, i) => q === 0 || i === 2 || i === 6 ? W : O, { b: .98, hem: .05 }); arms(l, bands(.13, O, K), s, { r: .96 }); legs(l, K, { cut: .48, low: t => t > .1 ? shade(K, 1.35) : W, r: 1.02, side: O }); shoes(l, O, W, { lace: W, t: W }); hands(l, s); number(l, 90, W); wrist(l, 'r', O, .05); basics(l, s, { mouth: 'grin', brow: '#2a1c16' });
    l.head(() => { HAIR.fade(l); HAT.headband(l, W, true); }); } },
  offside: { sex: 'f', skin: 'pale', hair: '#f0cf72', make(l, s) {
    const B = c('#3aa7ff'), N = c('#12356e'), W = c('#ffffff'); torso(l, (q, i) => q === 0 ? N : i === 0 || i === 4 ? (q === 3 ? N : B) : B, { b: .96, hem: .03 }); arms(l, bands(.22, B, N), s, { cut: .3 }); legs(l, W, { cut: .62, low: t => t < .38 ? B : t < .42 ? W : s, side: N, r: 1 }); shoes(l, c('#ffe03a'), W, { t: c('#ffe03a') }); hands(l, s); collar(l, N, { h: .028 }); number(l, 10, W); l.on('upperarm_l'); l.at(l.sh + .1, l.shY, l.B.upperarm_l[2] + .004, { rz: -PI / 2 }, () => l.loft([[-.024, .072, .076], [.024, .068, .072]], c('#ffd23f'))); basics(l, s, { eye: '#2a6fc0', brow: '#b98f3a', lash: true, mouth: 'smile' });
    l.head(() => { HAIR.highpony(l); HAT.headband(l, N); }); } },
  fullsend: { sex: 'm', skin: 'light', hair: '#4b2d1c', make(l, s) {
    const K = c('#2a2c36'), Y = c('#f2b92c'), W = c('#ffffff'); torso(l, (q, i) => q === 0 ? Y : i % 2 ? Y : K, { b: .96, hem: .03 }); arms(l, bands(.24, K, Y), s, { cut: .32 }); legs(l, K, { cut: .58, low: t => t < .4 ? (t > .3 && t < .36 ? K : Y) : s, side: Y, r: 1.02 }); shoes(l, W, K, { t: Y }); hands(l, s); collar(l, Y, { h: .026 }); number(l, 7, W); wrist(l, 'l', W); basics(l, s, { mouth: 'grin', eye: '#4a3a1a' });
    l.head(() => HAIR.swept(l)); } },
  scrim: { sex: 'f', skin: 'tan', hair: '#8b5cff', make(l, s) {
    const L = c('#c9b2ff'), V = c('#7a4df0'), K = c('#2b2836'), W = c('#ffffff'); torso(l, (q, i) => q === 0 ? K : q === 1 ? V : i === 0 ? K : L, { b: .99 }); arms(l, bands(.3, L, .36, W, .9, L, V), s, { r: 1.02 }); legs(l, K, { r: .92 }); shoes(l, W, L, { r: 1.06, h: .05, t: W, lace: V }); hands(l, s); collar(l, V, { h: .05 }); l.chest(() => l.box(0, .06, .121, .05, .05, .01, V, { rz: PI / 4 })); basics(l, s, { eye: '#5a34b8', brow: '#5a3aa8', lash: true, mouth: 'smile' });
    l.head(() => { HAIR.long(l); l.box(.1, .2, .1, .012, .05, .03, W, { rz: .2 }); l.box(.1, .165, .1, .012, .05, .03, W, { rz: .2 }); }); } },
  prefire: { sex: 'm', skin: 'pale', hair: '#eef1f6', make(l, s) {
    const W = c('#f3f5f9'), G = c('#cfd5df'), K = c('#2a2d37'), C = p('#ff3d4f'); torso(l, (q, i) => q === 0 ? K : i % 2 ? G : W, { b: .97 }); arms(l, bands(.55, W, .6, C, W), s, { r: .98, cuff: K }); legs(l, t => t < .12 ? shade(K, 1.4) : K, { r: .96 }); shoes(l, W, C, { h: .06, cuff: K }); hands(l, K); straps(l, K); belt(l, K, C, { h: .034 }); neck(l, K); face(l, s, { mouth: null, brow: '#c9ccd6', eye: '#5a7fae' });
    l.head(() => { HAIR.swept(l); HAT.mask(l, K); l.box(.112, .045, .075, .012, .05, .022, C, { ry: .5 }); }); } },
  nodelay: { sex: 'f', skin: 'dark', hair: '#14141c', make(l, s) {
    const K = c('#252833'), D = c('#343948'), C = g('#35e8ff'); torso(l, (q, i) => i === 2 || i === 6 || q === 0 ? D : K, { b: .95 }); arms(l, bands(.48, K, .515, C, D), s, { r: .93 }); legs(l, bands(.44, D, .465, C, K), { r: .9 }); shoes(l, K, C, { h: .05, cuff: D }); hands(l, K); collar(l, D, { h: .06 }); belt(l, D, C, { h: .026, b: .98 }); neck(l, K);
    l.chest(() => { for (const d of [-1, 1]) l.box(.045 * d, .07, .12, .012, .1, .01, C, { rz: d * .5 }); l.at(0, .05, -.122, () => { l.box(0, 0, 0, .014, .2, .012, C); }); }); face(l, s, { mouth: 'flat', eye: '#0f8fa8', lash: true });
    l.head(() => { HAIR.highpony(l, C); HAT.visor(l, K, gl('#35e8ff')); }); } },
  finals: { sex: 'm', skin: 'brown', hair: '#1b1514', make(l, s) {
    const W = c('#fbf8f0'), Y = c('#e9b430'), N = c('#1c2340'), M = mt('#ffd25a'); torso(l, (q, i) => q === 0 ? Y : q > 4 ? N : i === 2 || i === 6 ? Y : W, { b: .98 }); arms(l, bands(.16, N, .2, Y, .84, W, .88, Y, N), s, { r: 1 }); sleeveLine(l, Y); legs(l, N, { r: .97, side: Y }); shoes(l, W, Y, { lace: Y, t: W }); hands(l, s); collar(l, N, { h: .055 }); zip(l, Y); basics(l, s, { mouth: 'grin' });
    l.chest(() => { for (const d of [-1, 1]) l.beam([.07 * d, .16, .1], [0, .035, .131], .011, .011, 4, c('#d23b3b')); l.at(0, .02, .134, { rx: PI / 2 }, () => l.rings([[-.008, .034], [.008, .034]], 8, M)); }); l.head(() => { HAIR.fade(l); HAT.headband(l, Y); }); } },
  // the champions: won in tournaments (cups.js), nowhere else. the same clean cut, with gold on it
  standard: { sex: 'm', skin: 'brown', hair: '#17120f', make(l, s) {
    const K = c('#22242e'), G = c('#e8b02e'), M = mt('#ffd25a'), W = c('#fff7e2'); torso(l, (q, i) => q === 0 ? G : i === 2 || i === 6 ? G : q > 4 ? G : K, { b: .97 }); arms(l, bands(.14, G, .42, K, .47, G, .86, K, G), s, { r: .97 }); sleeveLine(l, G); legs(l, K, { r: .95, side: G }); shoes(l, G, W, { t: K, lace: K, cuff: K }); hands(l, s); collar(l, G, { h: .055 }); zip(l, M); basics(l, s, { mouth: 'grin' });
    l.chest(() => { for (const d of [-1, 1]) l.beam([.062 * d, .165, .1], [0, .045, .13], .012, .012, 4, M); l.at(0, .03, .134, { rx: PI / 2 }, () => l.rings([[-.009, .036], [.009, .036]], 6, M)); }); l.head(() => { HAIR.fade(l); HAT.headband(l, G); l.box(0, .147, .118, .035, .035, .012, M, { rz: PI / 4 }); }); } },
  podium: { sex: 'f', skin: 'tan', hair: '#2a1a14', make(l, s) {
    const W = c('#fbfbfd'), B = c('#2456e6'), G = c('#eab838'), N = c('#18224d'); torso(l, (q, i) => q === 0 ? B : q > 4 ? B : i === 2 || i === 6 ? G : W, { b: .97 }); arms(l, bands(.15, B, .19, G, .82, W, .86, G, B), s, { r: .98 }); legs(l, N, { r: .93, side: G }); shoes(l, W, G, { lace: G, t: W }); hands(l, s); collar(l, B, { h: .055 }); zip(l, G); number(l, 1, G, 0); l.chest(() => l.box(.062, .09, .122, .045, .03, .01, G)); basics(l, s, { mouth: 'smile', lash: true });
    l.head(() => { HAIR.highpony(l, G); HAT.headband(l, B); }); } },
  topone: { sex: 'm', skin: 'light', hair: '#2b2130', make(l, s) {
    const V = c('#6a2df0'), K = c('#23212f'), G = c('#ffc93c'), W = c('#ffffff'); torso(l, (q, i) => q === 0 ? K : i === 2 || i === 6 ? K : V, { b: .98, hem: .05 }); arms(l, bands(.2, V, .24, G, K), s, { r: .96 }); legs(l, K, { r: .95, side: V }); shoes(l, V, W, { lace: G, t: K, h: .05 }); hands(l, K); collar(l, G, { h: .026 }); number(l, 1, G, .1); wrist(l, 'l', G, .045); wrist(l, 'r', G, .045); basics(l, s, { mouth: 'flat', eye: '#5a34b8' });
    l.head(() => { HAIR.swept(l); l.at(0, .035, 0, () => HAT.crown(l, mt('#ffd25a'), gl('#b06bff'))); }); } },
  extratime: { sex: 'f', skin: 'pale', hair: '#ff5a3c', make(l, s) {
    const R = c('#ff4a2e'), O = c('#ffa62b'), K = c('#262631'), W = c('#ffffff'); torso(l, (q, i) => q === 0 ? K : q < 3 ? O : i === 2 || i === 6 ? O : R, { b: .97, hem: .03 }); arms(l, bands(.18, R, .3, O, K), s, { r: .95 }); legs(l, t => t < .1 ? O : K, { r: .92, side: R }); shoes(l, O, W, { t: R, lace: W }); hands(l, K); collar(l, K, { h: .045 }); number(l, 90, W); wrist(l, 'l', W, .045); basics(l, s, { mouth: 'grin', lash: true, brow: '#a33418', eye: '#2f7a4a' });
    l.head(() => { HAIR.bob(l); HAT.phones(l, K, O); }); } },
  lastcircle: { sex: 'm', skin: 'pale', hair: '#d9d3ff', make(l, s) {
    const K = c('#1e1a33'), D = c('#332a5c'), S = g('#b06bff'), P = c('#7b3ff2'); torso(l, (q, i) => q === 0 ? D : i === 0 || i === 4 ? D : K, { b: .97 }); arms(l, bands(.3, K, .335, S, .62, D, .655, S, K), s, { r: .97, cuff: D }); legs(l, K, { r: .95, side: P }); shoes(l, K, S, { h: .06, cuff: D }); hands(l, K); belt(l, P, S, { h: .034 }); collar(l, D, { h: .06 }); neck(l, K); face(l, s, { mouth: null, eye: '#7b3ff2', brow: '#8f86c9' });
    l.chest(() => { l.at(0, .055, .122, { rx: PI / 2 }, () => { l.rings([[-.006, .052], [.006, .052]], 10, S); l.rings([[-.009, .036], [.009, .036]], 10, K); }); l.at(0, .04, -.122, { rx: PI / 2 }, () => { l.rings([[-.006, .085], [.006, .085]], 12, S); l.rings([[-.009, .066], [.009, .066]], 12, K); l.rings([[-.011, .02], [.011, .02]], 8, S); }); }); l.head(() => { HAIR.swept(l); HAT.mask(l, K); l.box(0, .045, .146, .05, .012, .01, S); }); } },
  sweep: { sex: 'f', skin: 'dark', hair: '#0f1a1c', make(l, s) {
    const T = c('#12c2b0'), W = c('#fafcfc'), K = c('#20303a'), G = c('#ffc93c'); torso(l, (q, i) => q === 0 ? K : q === 1 ? W : i === 2 || i === 6 ? W : T, { b: .97, hem: .03 }); arms(l, bands(.26, T, .3, W, .34, G), s, { cut: .34 }); legs(l, W, { cut: .55, low: t => t < .36 ? K : t < .41 ? G : s, side: T, r: 1.01 }); shoes(l, G, W, { t: K, lace: W }); hands(l, s); collar(l, W, { h: .028 }); number(l, 3, W); wrist(l, 'r', G); wrist(l, 'l', T); basics(l, s, { mouth: 'grin', lash: true, eye: '#0c6f66' });
    l.head(() => { HAIR.buns(l); HAT.headband(l, G); }); } },
  undefeated: { sex: 'm', skin: 'tan', hair: '#20150f', make(l, s) {
    const R = c('#c81e33'), K = c('#211f29'), G = c('#f0bd3a'), M = mt('#ffd25a'), W = c('#ffffff'); torso(l, (q, i) => q === 0 ? K : i === 0 ? K : i === 1 || i === 7 ? G : R, { b: .99, hem: .04 }); arms(l, bands(.8, R, .85, G, K), s, { r: 1.02 }); legs(l, K, { cut: .6, low: t => t < .5 ? K : s, side: G, r: 1.05 }); shoes(l, K, G, { h: .1, cuff: G, lace: G }); hands(l, W, { r: 1.05 }); belt(l, G, M, { h: .07, b: 1.03 }); l.on('pelvis'); l.at(0, l.hipY + .09, .13, { rx: PI / 2 }, () => { l.rings([[-.012, .062], [.012, .058]], 8, M); l.rings([[-.018, .03], [.018, .026]], 6, R); }); collar(l, G, { h: .035 }); number(l, 0, G, 0); basics(l, s, { mouth: 'flat', beard: '#20150f' });
    l.head(() => { HAIR.fade(l); }); } },
};
