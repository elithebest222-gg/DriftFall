// What a chest can have in it besides the loot: hardly ever a DriftFall token, which opens the whole item shop for two weeks, and now and then something to wear, for free.
// custom/token.json says how rare everything is and whether there is anything at all. Servers and match workers read the same file (custom.js).
/** the kinds as people write them, and the list each one is taken from */
export const FIND = { back: 'back', pickaxe: 'pickaxe', music: 'music', screen: 'loading', wrap: 'wrap', glider: 'glider', emote: 'emote', skin: 'outfit' };
const USUAL = { on: true, oneIn: 2000, days: 14 }, FINDS = { back: 150, pickaxe: 150, music: 150, screen: 150, wrap: 250, glider: 0, emote: 0, skin: 0 }, MOST = 1e8; let rules = { ...USUAL, finds: { ...FINDS } };
/** { on, oneIn, days: of the token, finds: kind -> in one of how many chests, 0 = never } */
export const tokenRules = () => rules, n0 = n => n.toLocaleString('en');
/** J: what is in custom/token.json. say: tells the owner of the page what cannot be used. the usual number takes the place of a wrong one */
export function setToken(J, say = () => {}) {
  const num = (O, k, d, a, b, name = k) => { const v = O?.[k]; if (v === undefined) return d; if (a === 0 && v === false) return 0; if (Number.isFinite(v) && v >= a && v <= b) return Math.round(v); say(`"${name}" is a number from ${n0(a)} to ${n0(b)}, so the usual ${n0(d)} is used`); return d; };
  const F = J?.finds, off = F === false, O = F && typeof F === 'object' && !Array.isArray(F) ? F : null; if (F !== undefined && !off && !O) say('"finds" is a list like { "back": 150, "pickaxe": 150 }, or false'); for (const k in O || {}) if (!Object.hasOwn(FIND, k)) say(`"finds": there is no kind "${String(k).replace(/[<>&"]/g, '').slice(0, 20)}". Use: ${Object.keys(FIND).join(', ')}`);
  return rules = { on: J?.on !== false, oneIn: num(J, 'oneIn', USUAL.oneIn, 1, MOST), days: num(J, 'days', USUAL.days, 1, 60), finds: Object.fromEntries(Object.keys(FIND).map(k => [k, off ? 0 : num(O, k, FINDS[k], 0, MOST, `finds: ${k}`)])) };
}
/** what is in this chest besides the loot: 'token', a kind of FIND or null. whoever hosts the match decides it at the moment the lid opens, so nobody can know before */
export function luck(roll = Math.random) { let r = roll(); for (const [k, n] of [['token', rules.on ? rules.oneIn : 0], ...Object.entries(rules.finds)]) if (n && (r -= 1 / n) < 0) return k; return null; }
/** in one of how many chests there is something to wear, 0 if there never is */
export const findsIn = () => { const s = Object.values(rules.finds).reduce((a, n) => a + (n ? 1 / n : 0), 0); return s ? Math.max(1, Math.round(1 / s)) : 0; };
/** can a thing of this list be in a chest? */
export const inChests = slot => Object.keys(FIND).some(k => FIND[k] === slot && rules.finds[k] > 0);
/** how long something still lasts: "13 days 4 hours" */
export function lasts(ms) { const h = Math.max(0, Math.ceil(ms / 36e5)), d = Math.floor(h / 24), n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'}`; return d ? n(d, 'day') + (h % 24 ? ' ' + n(h % 24, 'hour') : '') : n(h, 'hour'); }
