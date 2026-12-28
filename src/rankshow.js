// The scene after a ranked match: the screen takes the colour of the rank, the badge lands in a ring, the ring fills up, and at 100 % the badge
// breaks open and the next one is there. Drawn with CSS and SVG, only while it is seen.
import { badge } from './badges.js';
import { STEP, TIERS, rankAt } from './ranks.js';
import { clamp, rng } from './util.js';

// each tier: dark, middle, bright, and the colour of what this match added to the ring
const TONE = [['#4a2410', '#a85a26', '#f0a766', '#ffd23a'], ['#38455f', '#7488ad', '#dfe9ff', '#38c8ff'], ['#7a4300', '#dd9412', '#ffe277', '#fff8d8'], ['#07464d', '#1e9d97', '#a5fff0', '#ffe14a'], ['#0a2c86', '#2f7ff0', '#bdeaff', '#ffffff'], ['#350a58', '#8a30c6', '#f2abff', '#ff4fd0'], ['#7d1408', '#dd4a14', '#ffb52e', '#ffef6a'], ['#140a48', '#4b34d6', '#a9d4ff', '#ff8df2']];
const O = v => 1 - (1 - v) ** 3, IO = v => v < .5 ? 4 * v ** 3 : 1 - (2 - 2 * v) ** 3 / 2, RING = 2 * Math.PI * 46;
/** jagged lines from the middle outwards, each one a path of length 1 */
function bolts(seed) { const R = rng(seed); return Array.from({ length: 9 }, (_, i) => { let a = i / 9 * 6.283 + R.range(-.25, .25), r = 6, d = `M${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`; const far = R.range(44, 78); while (r < far) { r += R.range(6, 13); a += R.range(-.2, .2); d += `L${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`; } return `<path d="${d}" pathLength="1"/>`; }).join(''); }
const shards = seed => { const R = rng(seed); return Array.from({ length: 16 }, () => { const a = R() * 6.283, s = R.range(.5, 1.7); return `<i style="--x:${(Math.cos(a) * R.range(28, 62)).toFixed(1)}vmin;--y:${(Math.sin(a) * R.range(16, 44)).toFixed(1)}vmin;--s:${s.toFixed(2)};--r:${R.range(-420, 420).toFixed(0)}deg;--t:${R.range(1.3, 2.6).toFixed(2)}s"></i>`; }).join(''); };

/** R: { from, to } as rankMatch gives it. o: { by: who did it, play(name, pitch): a sound, cover(yes): nothing behind it can be seen, calm: without flashes }. @returns { el, done: Promise, skip() } */
export function rankShow(host, R, o = {}) {
  const el = document.createElement('div'), sum = R.to - R.from, one = R.from === R.to, play = o.play || (() => {}), S = [], add = (d, f, go) => S.push({ d, f, go }); el.className = 'rks'; el.setAttribute('role', 'status'); let k = rankAt(R.from).k, i = 0, t0 = null, raf = 0, end; const done = new Promise(r => { end = r; });
  el.innerHTML = `${o.by ? '<p class="out"><small>Eliminated by</small><b></b></p>' : ''}<div class="bg"><i class="hot"></i></div><div class="mid"><div class="orb"><i class="halo"></i><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="t" cx="50" cy="50" r="46"/><circle class="a" cx="50" cy="50" r="46"/><circle class="b" cx="50" cy="50" r="46"/></svg><div class="bdg"></div><svg class="crack" viewBox="0 0 100 100" aria-hidden="true">${bolts(R.from + 7)}</svg></div><b class="pc"></b><em></em><strong></strong></div><div class="fly">${shards(R.to + 3)}</div><i class="flash"></i><small class="skip">Click to skip</small>`;
  const q = s => el.querySelector(s), [bg, hot, mid, orb, halo, A, B, bdg, crack, pc, em, name, flash] = ['.bg', '.hot', '.mid', '.orb', '.halo', '.a', '.b', '.bdg', '.crack', '.pc', 'em', 'strong', '.flash'].map(q); if (o.by) q('.out b').textContent = o.by;
  /** another rank: badge, name and colours */
  const wear = (r, dark) => { k = r.k; const T = TONE[r.tier]; ['--a', '--b', '--c', '--d'].forEach((v, n) => el.style.setProperty(v, T[n])); bdg.innerHTML = badge(r.k); name.textContent = r.name; el.classList.toggle('dark', !!dark); };
  /** the ring: `from` was there before the match, `now` is where it stands. both 0 to 1 */
  const ring = (from, now, r, points) => { const lo = Math.min(from, now), hi = Math.max(from, now); A.style.strokeDasharray = `${lo * RING} ${RING}`; B.style.strokeDasharray = `0 ${lo * RING} ${(hi - lo) * RING} ${RING}`; el.classList.toggle('less', now < from); pc.textContent = r.top ? `${points} points` : `${Math.floor(now * 100 + 1e-6)}%`; };
  const light = u => { hot.style.opacity = u * .9; halo.style.opacity = .15 + u * .85; halo.style.transform = `scale(${.6 + u * .5})`; bdg.style.filter = u > .02 ? `brightness(${(1 + u * .4).toFixed(2)}) drop-shadow(0 0 ${(u * 1.6).toFixed(2)}rem var(--c))` : ''; };
  const part = p => { const r = rankAt(p); return r.top ? 1 : r.into / STEP; }, warm = v => clamp((v - .5) * 2) ** 2; wear(rankAt(R.from)); ring(part(R.from), part(R.from), rankAt(R.from), rankAt(R.from).into); light(warm(part(R.from)) * .5);
  if (o.by) add(1.25, u => { q('.out').style.transform = `translateX(${(1 - O(clamp(u * 4))) * -110}%)`; });
  const cover = v => o.cover?.(v); add(.35, u => { bg.style.opacity = u; }, () => { play('rank_in'); }); add(.6, u => { const e = O(u); mid.style.opacity = clamp(u * 3); bdg.style.transform = `scale(${3.4 - 2.4 * e})`; orb.style.setProperty('--ring', clamp(u * 2 - 1)); }, () => cover(true));
  // through every step between the two numbers
  const up = R.to > R.from; let at = R.from, last = null; for (let n = 0; at !== R.to && n < 6; n++) {
    const r = rankAt(at), base = r.k * STEP, a = at, b = r.top ? up ? R.to : Math.max(R.to, base) : up ? Math.min(R.to, base + STEP) : Math.max(R.to, base), f0 = r.top ? 1 : (a - base) / STEP, f1 = r.top ? 1 : (b - base) / STEP, cross = !r.top && up && b === base + STEP, fall = up ? false : b === base && R.to < base;
    add(clamp(.8 + Math.abs(b - a) / STEP * 2.2, .9, 2.6), u => { const e = IO(u), v = f0 + (f1 - f0) * e; ring(f0, v, r, Math.round(a + (b - a) * e) - base); light(warm(v) * (cross ? 1 : .75)); el.style.setProperty('--shake', cross ? clamp(u * 3 - 2) : 0); }, () => { if (up) play('rank_fill', cross ? 1 : .9); });
    if (cross) { const nxt = rankAt(b), final = b === R.to || rankAt(R.to).k === nxt.k; add(.42, u => { crack.style.opacity = 1; crack.style.setProperty('--u', 1 - O(u)); }, () => { play('rank_crack'); }); if (!o.calm) add(.14, u => { flash.style.opacity = u; }); add(.02, () => {}, () => { wear(nxt, true); last = nxt; crack.style.opacity = 0; el.style.setProperty('--shake', 0); em.textContent = 'Rank up!'; el.classList.add('up'); el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); light(.35); play('rank_up'); });
      add(final ? 2.3 : 1.3, u => { flash.style.opacity = o.calm ? 0 : 1 - clamp(u * 3.2); const e = O(clamp(u * 2.4)); bdg.style.transform = `scale(${.55 + e * .75 + Math.sin(u * 7) * .012})`; }); if (!final) add(.4, u => { bdg.style.transform = `scale(${1.3 - .3 * u})`; }, () => { el.classList.remove('up', 'go', 'dark'); em.textContent = ''; ring(0, 0, nxt, 0); light(0); }); at = b; if (final) break; }
    else if (fall) { const low = rankAt(base - 1); add(.5, u => { bdg.style.transform = `translateY(${u * u * 60}%) scale(${1 - u * .5}) rotate(${u * 14}deg)`; bdg.style.opacity = 1 - u; }, () => play('rank_down')); add(.6, u => { const e = O(u); bdg.style.transform = `scale(${1.5 - .5 * e})`; bdg.style.opacity = e; }, () => { wear(low); em.textContent = 'Rank down'; ring(1, 1, low, 0); last = low; }); at = base - 1; if (at < R.to) at = R.to; }
    else at = b;
  }
  if (one) add(.5, () => {}); if (!last || rankAt(R.to).k !== last.k || !up) add(1.25, () => {}, () => { if (sum && !em.textContent) em.textContent = `${sum > 0 ? '+' : ''}${sum} points`; }); add(.35, u => { el.style.opacity = 1 - u; }, () => cover(false));
  const close = () => { if (!end) return; cancelAnimationFrame(raf); cover(false); removeEventListener('keydown', key, true); el.remove(); end(); end = null; };
  const tick = t => { if (!end) return; if (!el.isConnected) { close(); return; } if (t0 === null) { t0 = t; S[0].go?.(); } while (i < S.length) { const u = (t - t0) / 1000 / S[i].d; S[i].f(clamp(u)); if (u < 1) break; t0 += S[i].d * 1000; if (++i < S.length) S[i].go?.(); } if (i < S.length) raf = requestAnimationFrame(tick); else close(); };
  const key = e => { if (['Space', 'Enter', 'Escape'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); close(); } }; addEventListener('keydown', key, true); el.addEventListener('click', close); host.append(el); raf = requestAnimationFrame(tick);
  return { el, done, skip: close, long: S.reduce((s, x) => s + x.d, 0) };
}
export const tone = t => TONE[clamp(t, 0, TIERS.length - 1)];
