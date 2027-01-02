// The tab "Shop" of the Maker: a list of everything there is to wear. The owner of the page says with the mouse what is sold for how much, what is in the battle pass and what a cup gives away.
// It writes the whole file custom/shop.json. The rules themselves are in stock.js, and this page runs them on every change, so what stands under a thing is what the game will say.
import { COSMETICS, PASS, priceOf } from './config.js';
import { CUPS, prizeOf } from './cups.js';
import { FILES, customProblems, restall } from './custom.js';
import { howText } from './progress.js';
import { nightOf, offers } from './shop.js';
import { CUP_NAMES, HIGH, KIND, LEVELS, REST, slug, usualPrice } from './stock.js';
import { initThumbs, pic, tickThumbs } from './thumbs.js';

const TAB = { outfit: 'Skins', pickaxe: 'Pickaxes', glider: 'Gliders', back: 'Back bling', emote: 'Emotes', loading: 'Loading screens', wrap: 'Wraps', music: 'Music' }, NIGHT = { outfit: 4, pickaxe: 3, back: 3, glider: 2, emote: 4, loading: 1, wrap: 2, music: 1 }, SEE = { outfit: 'skin', emote: 'emote', loading: 'screen', pickaxe: 'gear', glider: 'gear' }, wait = ms => new Promise(r => setTimeout(r, ms));
/** what the page gives: { renderer, say, redraw, esc, send, current: the text of the file on GitHub } */
export function shopTab(P) {
  const { esc, say } = P; let J = null, wrong = '', kind = 'outfit', T = { rest: { ...REST }, per: {}, rows: new Map() }, off = [], lost = [], on = false, shooting = false, find = '';
  const thing = k => { const [s, id] = k.split(':'); return COSMETICS[s]?.[id]; }, mine = k => !!thing(k)?.custom;
  /** the file as it is now, taken apart. entries that are switched off and those for things that are not there stay in it */
  async function begin() {
    const t = await P.current(); try { J = t.trim() ? JSON.parse(t) : {}; } catch { J = {}; wrong = `custom/${FILES.shop} has a typing mistake, so this starts with an empty one. What you copy here replaces the broken file.`; }
    if (!J || typeof J !== 'object' || Array.isArray(J)) J = {}; const L = Array.isArray(J.items) ? J.items : []; off = L.filter(o => o && typeof o === 'object' && o.on !== true); T = restall(JSON.stringify(J)); const known = new Set([...T.rows.keys()].flatMap(k => [slug(k.split(':')[1]), slug(thing(k).name)])); lost = L.filter(o => o && typeof o === 'object' && o.on === true && !known.has(slug(o.id || o.name)));
  }
  /** one entry the way people write it */
  const entry = (k, r) => { const [s, id] = k.split(':'); return { on: true, id: id.replace(/^my-/, ''), kind: KIND[s], ...(r.free ? { free: true } : {}), ...(r.shop !== undefined ? { shop: r.shop } : {}), ...(r.always ? { always: true } : {}), ...(r.pass !== undefined ? { pass: r.pass || false } : {}), ...(r.cup !== undefined ? { cup: Array.isArray(r.cup) && r.cup.length === 1 ? r.cup[0] : r.cup } : {}) }; };
  const whole = () => { const { help, night, rest, items, ...more } = J || {}; void night; void rest; void items; return { ...(help ? { help } : {}), night: Object.fromEntries(Object.keys(NIGHT).filter(s => T.per[s] !== undefined || (s !== 'wrap' && s !== 'music')).map(s => [KIND[s], T.per[s] ?? NIGHT[s]])), rest: { shop: T.rest.shop, cup: T.rest.cup, pass: T.rest.pass }, ...more, items: [...[...T.rows].filter(x => Object.keys(x[1]).length).map(([k, r]) => entry(k, r)), ...lost, ...off] }; };
  /** one thing in one line, so that a person can find and change it by hand as well */
  const line = o => `{ ${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`;
  const text = () => { const W = whole(); return `{\n${Object.entries(W).map(([k, v]) => `  ${JSON.stringify(k)}: ${Array.isArray(v) ? v.length ? `[\n${v.map(x => '    ' + (x && typeof x === 'object' && !Array.isArray(x) ? line(x) : JSON.stringify(x))).join(',\n')}\n  ]` : '[]' : v && typeof v === 'object' ? line(v) : JSON.stringify(v)}`).join(',\n\n')}\n}\n`; };
  /** the game's own rules look at the text, not at what this page thinks it means */
  const run = () => { const t = text(); T = restall(t); return t; };
  const bad = () => customProblems().filter(p => p.startsWith('custom/' + FILES.shop)), auto = k => { const i = PASS.findIndex(x => x.item?.join(':') === k); return i < 0 ? '' : i + 1; };
  const opt = (L, v) => L.map(([a, b]) => `<option value="${esc(a)}"${a === v ? ' selected' : ''}>${esc(b)}</option>`).join(''), wayOf = r => r.free ? 'free' : r.shop === false ? 'no' : r.always ? 'always' : typeof r.shop === 'number' ? 'price' : r.shop === true ? 'yes' : '', cupOf = r => r.cup === undefined ? '' : r.cup === true ? 'any' : r.cup === false ? 'no' : r.cup.join(',');
  function row(k) {
    const [s, id] = k.split(':'), c = thing(k), r = T.rows.get(k) || {}, w = wayOf(r), v = cupOf(r), many = v.includes(',') ? [[v, r.cup.map(x => CUP_NAMES[x]).join(', ')]] : [], see = c.custom && SEE[s] ? ` data-see="${SEE[s]}:${id}"` : '';
    return `<div class="good${w || v || r.pass !== undefined ? ' set' : ''}" data-key="${k}"><button class="gp"${see} aria-label="Look at ${esc(c.name)}">${pic(s, id, c.rarity)}</button><div><b>${esc(c.name)}</b><small data-how>${esc(howText(s, id))}</small>
      <div class="gf"><label>Shop<select data-g="way">${opt([['', 'As usual'], ['yes', 'Sold, usual price'], ['price', 'My own price'], ['always', 'Every night'], ['no', 'Not sold'], ['free', 'Free for everybody']], w)}</select></label><label>Price<input type="number" data-g="price" min="1" max="${HIGH}" step="50" value="${typeof r.shop === 'number' ? r.shop : ''}" placeholder="${c.how?.[0] === 'shop' ? c.how[1] : usualPrice(s, c)}"${w === 'price' || w === 'always' ? '' : ' disabled'}></label><label>Pass level<input type="number" data-g="pass" min="0" max="${LEVELS}" value="${r.pass ?? ''}" placeholder="${auto(k) || '-'}"${w === 'free' ? ' disabled' : ''}></label><label>Cup<select data-g="cup">${opt([['', 'As usual'], ['any', 'Any cup'], ['no', 'No cup'], ...many, ...Object.entries(CUP_NAMES)], v)}</select></label></div></div></div>`;
  }
  const names = L => L.map(x => esc(COSMETICS[x[0]][x[1]].name)).join(', ');
  /** what comes out of it */
  const sums = () => { const O = offers(), N = offers(nightOf() + 1), pair = L => L.map(x => [x.s, x.id]), P = PASS.map((x, i) => [i + 1, x.item]).filter(x => x[1]); return `${bad().map(p => `<p class="bad">${esc(p)}</p>`).join('')}<p><b>In the shop tonight:</b> ${names(pair([...O.top, ...O.day]))}</p><p><b>Tomorrow night:</b> ${names(pair([...N.top, ...N.day]))}</p><p><b>Battle pass, ${PASS.length} levels:</b> ${P.map(([n, x]) => `${n} ${esc(COSMETICS[x[0]][x[1]].name)}`).join(', ')}</p><p><b>Cups today:</b> ${CUPS.map(c => `${esc(CUP_NAMES[c].replace(/ Cup$/, ''))}: ${esc(COSMETICS[prizeOf(c)[0]][prizeOf(c)[1]].name)}`).join(', ')}</p>`; };
  const list = () => { const w = slug(find), K = Object.keys(COSMETICS[kind]).filter(id => !(kind === 'outfit' && id === 'ranger') && id !== 'none' && !(kind === 'loading' && id === 'plain') && !COSMETICS[kind][id].mine && (!w || slug(COSMETICS[kind][id].name).includes(w))).map(id => kind + ':' + id), own = K.filter(mine), game = K.filter(k => !mine(k)); return `${own.length ? `<h2>Yours</h2>${own.map(row).join('')}` : ''}${game.length ? `<h2>From the game</h2>${game.map(row).join('')}` : ''}` || '<p>Nothing here.</p>'; };
  const n = (k, v, a, b, t) => `<label class="fld"><b>${t}</b><span><input type="number" data-g="${k}" min="${a}" max="${b}" step="1" value="${v}"></span></label>`;
  function page() {
    if (!J) return '<p>Reading the list</p>'; return `<p>Everything you put into the game is sold by itself, can be won in the cups, and some skins are in the battle pass. Here you change that: pick what you want to be different, copy the text and put it on GitHub.</p>${wrong ? `<p class="bad">${esc(wrong)}</p>` : ''}
    <details class="put"><summary>For the whole shop</summary><p>How many of each are in the shop every night:</p><div class="trio">${Object.keys(NIGHT).map(s => n('night:' + s, T.per[s] ?? NIGHT[s], 0, 12, TAB[s])).join('')}</div><p>Everything you did not change below:</p><div class="chips"><label><input type="checkbox" data-g="rest:shop"${T.rest.shop ? ' checked' : ''}>is sold in the shop</label><label><input type="checkbox" data-g="rest:cup"${T.rest.cup ? ' checked' : ''}>can be won in the cups</label></div><div class="trio">${n('rest:pass', T.rest.pass, 0, LEVELS, 'Skins in the battle pass')}</div></details>
    <div class="chips" role="group" aria-label="Kind">${Object.entries(TAB).map(([s, t]) => `<button class="b${s === kind ? '' : ' q'}" data-kind="${s}" aria-pressed="${s === kind}">${t}</button>`).join('')}</div><label class="fld"><b>Search</b><span><input type="text" data-g="find" maxlength="24" value="${esc(find)}"></span></label><div class="goods">${list()}</div>
    <details open><summary>What comes out of it</summary><div class="sums">${sums()}</div></details>${P.send()}`;
  }
  const box = () => { const e = document.querySelector('#out'); if (e && J) e.value = text(); const h = document.querySelector('#hint2'); if (h) h.textContent = `This is the whole file custom/${FILES.shop}. It replaces what is in there.`; };
  /** something was changed: only the texts are written again, so that nobody loses the field they are typing in */
  function after() { run(); box(); for (const e of document.querySelectorAll('.good')) { const k = e.dataset.key, [s, id] = k.split(':'), r = T.rows.get(k) || {}, w = wayOf(r), c = thing(k); e.querySelector('[data-how]').textContent = howText(s, id); e.classList.toggle('set', Object.keys(r).length > 0); const p = e.querySelector('[data-g=price]'), l = e.querySelector('[data-g=pass]'); if (e !== document.activeElement?.closest('.good')) p.disabled = w !== 'price' && w !== 'always'; l.placeholder = String(auto(k) || '-'); p.placeholder = String(priceOf(s, id) || usualPrice(s, c)); } const q = document.querySelector('.sums'); if (q) q.innerHTML = sums(); }
  function changed(e) {
    const t = e.target, g = t.dataset.g; if (!g || !J) return; const [a, b] = g.split(':'), whole = v => v.trim() !== '' && Number.isInteger(+v) ? +v : null;
    if (g === 'find') { find = t.value; document.querySelector('.goods').innerHTML = list(); return; } if (a === 'night') { const v = whole(t.value); if (v !== null && v >= 0 && v <= 12) T.per[b] = v; after(); return; } if (a === 'rest') { if (b === 'pass') { const v = whole(t.value); if (v !== null && v >= 0 && v <= LEVELS) T.rest.pass = v; } else T.rest[b] = t.checked; after(); return; }
    const k = t.closest('.good').dataset.key, r = { ...T.rows.get(k) }, p = t.closest('.good').querySelector('[data-g=price]');
    if (g === 'way') { const w = t.value; delete r.free; delete r.always; delete r.shop; if (w === 'free') { r.free = true; delete r.pass; } if (w === 'no') r.shop = false; if (w === 'yes') r.shop = true; if (w === 'always') r.always = true; if (w === 'price') r.shop = +p.placeholder || usualPrice(k.split(':')[0], thing(k)); p.disabled = w !== 'price' && w !== 'always'; p.value = w === 'price' ? r.shop : ''; }
    if (g === 'price') { const v = whole(t.value); if (v !== null && v > 0 && v <= HIGH) r.shop = v; else if (r.always) delete r.shop; else return; } if (g === 'pass') { const v = whole(t.value); if (v === null) delete r.pass; else if (v >= 0 && v <= LEVELS) r.pass = v; else return; } if (g === 'cup') { const v = t.value; if (v === '') delete r.cup; else r.cup = v === 'any' ? true : v === 'no' ? false : v.split(','); }
    if (Object.keys(r).length) T.rows.set(k, r); else T.rows.delete(k); after();
  }
  function click(b) { if (!b.dataset.kind) return false; kind = b.dataset.kind; find = ''; P.redraw(); return true; }
  /** the little pictures are taken with the renderer of the page while the tab is open. only of what can be seen, because every skin has to be loaded for it */
  async function pictures() { if (shooting || !P.renderer()) return; shooting = true; initThumbs(P.renderer()); while (on) await wait(tickThumbs(1) ? 40 : 250); shooting = false; }
  async function show(v) { on = v; if (!v) return; if (!J) { await begin(); if (on) P.redraw(); say(''); } pictures(); }
  return { page, changed, click, show, box, text, again: async () => { J = null; await begin(); P.redraw(); }, get rows() { return T.rows; } };
}
