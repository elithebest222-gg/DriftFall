// The DriftFall token: hardly ever, a chest has one in it. Whoever opens it gets the item shop for the whole team: everything in it is free for two weeks.
// custom/token.json says how rare it is, for how many days it counts and whether there is one at all. Servers and match workers read the same file (custom.js).
const USUAL = { on: true, oneIn: 137500, days: 14 }; let rules = { ...USUAL };
export const tokenRules = () => rules;
/** J: what is in custom/token.json. say: tells the owner of the page what cannot be used. the usual number takes the place of a wrong one */
export function setToken(J, say = () => {}) {
  const num = (k, a, b) => { const v = J?.[k]; if (v === undefined) return USUAL[k]; if (Number.isFinite(v) && v >= a && v <= b) return Math.round(v); say(`"${k}" is a number from ${a.toLocaleString('en')} to ${b.toLocaleString('en')}, so the usual ${USUAL[k].toLocaleString('en')} is used`); return USUAL[k]; };
  return rules = { on: J?.on !== false, oneIn: num('oneIn', 1, 1e8), days: num('days', 1, 60) };
}
/** is there one in this chest? whoever hosts the match decides it at the moment the lid opens, so nobody can know before */
export const luck = (roll = Math.random) => rules.on && roll() * rules.oneIn < 1;
/** how long something still lasts: "13 days 4 hours" */
export function lasts(ms) { const h = Math.max(0, Math.ceil(ms / 36e5)), d = Math.floor(h / 24), n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'}`; return d ? n(d, 'day') + (h % 24 ? ' ' + n(h % 24, 'hour') : '') : n(h, 'hour'); }
