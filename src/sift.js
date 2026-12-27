// A set of movements out of a file: every movement in it is looked at on its own. What is there and is what it says it is gets used, what is in the wrong place goes where it belongs,
// and for everything that is missing or broken the game keeps its own (moves.js: install). One bad movement never spoils the others.
import { ANGLE, DIRS, Puppet, SLOTS, gauge } from './moves.js';

const NEED = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', ...['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot'].flatMap(b => [b + '_l', b + '_r'])];
const nameOf = id => SLOTS.find(s => s.id === id)?.name || id, WORDS = { n: 'ahead', nw: 'ahead and to the left', w: 'to the left', sw: 'back and to the left', s: 'backwards', se: 'back and to the right', e: 'to the right', ne: 'ahead and to the right' }, apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** can it be played at all? @returns what is wrong, or '' */
function broken(c) {
  if (NEED.some(b => !c.rot[b])) return 'parts of the body are missing in it'; if (!(c.dur > .04 && c.dur < 90)) return 'it has no useful length'; for (const v of c.pelvis) if (!(Math.abs(v) < 6)) return 'it is damaged';
  for (const b in c.rot) { const v = c.rot[b]; for (let i = 0; i < v.length; i += 4) if (!(Math.abs(Math.hypot(v[i], v[i + 1], v[i + 2], v[i + 3]) - 1) < .08)) return 'it is damaged'; } return '';
}
/** how high the hips and the head are on average */
function height(c, sex) { const P = new Puppet(sex), step = Math.max(1, Math.floor(c.frames / 10)); let hip = 0, head = 0, n = 0; for (let i = 0; i < c.frames; i += step) { const { X } = P.read(c, i); hip += X.pelvis.y; head += X.Head.y; n++; } return { hip: hip / n, head: head / n }; }
/** is it what it is called? only what can be seen for sure: where steps go, and whether somebody stands, crouches or lies. @returns null or [what it is instead, the slot for that] */
export function unlike(id, c, sex = 'm') {
  const [, kind, d] = /^(stand|sprint|jog|walk|crouch|crawl|downed)(?:_(\w+))?$/.exec(id) || []; if (!kind) return null; const { hip, head } = height(c, sex), low = kind === 'crawl' || kind === 'downed', posture = low ? head < 1 : kind === 'crouch' ? hip < .8 && head > .85 : hip > .66 && head > 1, is = head < .9 ? 'lies on the floor' : hip < .73 ? 'crouches' : 'stands upright';
  if (SLOTS.find(s => s.id === id).kind !== 'cycle') return posture ? null : [`somebody ${is} in it`, kind === 'stand' && is === 'crouches' ? 'crouch' : kind === 'crouch' && is === 'stands upright' ? 'stand' : is === 'lies on the floor' ? 'downed' : null];
  const g = gauge(c, sex); if (g.speed < .25) return ['nobody moves ahead in it', null]; const four = is === 'lies on the floor', way = (four ? ['n', 'w', 's', 'e'] : DIRS).reduce((a, b) => apart(g.dir, ANGLE[b]) < apart(g.dir, ANGLE[a]) ? b : a), want = kind === 'sprint' ? 0 : ANGLE[d]; if (want === undefined) return null; const right = apart(g.dir, want) < 1.05; if (posture && right) return null;
  const family = four ? 'crawl' : is === 'crouches' ? 'crouch' : posture && kind !== 'sprint' ? kind : g.speed > 2.1 ? 'jog' : 'walk'; return [[right ? '' : `it goes ${WORDS[way]}`, posture ? '' : `somebody ${is} in it`].filter(Boolean).join(' and '), `${family}_${way}`];
}
/** goes through a set (testset.js: readSet) and leaves only what fits. odd: what readSet could not read. @returns what to tell about it */
export function sift(set, odd = []) {
  const F = set.files, notes = [], bad = [...odd], wrong = [], ids = () => [...new Set([...Object.keys(F.m), ...Object.keys(F.f)])], drop = id => { delete F.m[id]; delete F.f[id]; delete set.names[id]; };
  for (const id of ids()) { const why = ['m', 'f'].map(s => F[s][id] ? broken(F[s][id]) : '').find(Boolean); if (why) { bad.push([nameOf(id), why]); drop(id); continue; } const s = F.m[id] ? 'm' : 'f', u = unlike(id, F[s][id], s); if (u) wrong.push([id, ...u, { m: F.m[id], f: F.f[id] }, set.names[id], set.keep?.includes(id)]); }
  for (const [id] of wrong) drop(id); if (set.keep) set.keep = set.keep.filter(k => !wrong.some(w => w[0] === k));
  for (const [id, why, to, C, name, mine] of wrong) { const free = to && !F.m[to] && !F.f[to]; if (free) { for (const s of 'mf') if (C[s]) F[s][to] = C[s]; if (name) set.names[to] = name; if (mine) set.keep.push(to); } notes.push(`"${nameOf(id)}" is something else: ${why}. ${free ? `It is used for "${nameOf(to)}" now` : 'It is left out'}`); }
  const by = {}; for (const [n, why] of bad) (by[why] ||= []).push(n); for (const why in by) notes.push(`${by[why].map(n => `"${n}"`).join(', ')} cannot be used: ${why}`); return notes;
}
/** how many movements a set brings, and how many there are. what the game does not need without a file is not counted as missing */
export const tally = files => { const have = SLOTS.filter(s => files.m?.[s.id] || files.f?.[s.id]); return { have, missing: SLOTS.filter(s => !s.more && !have.includes(s)) }; };
