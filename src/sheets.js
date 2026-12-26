// Pause menu, inventory and the reward screen after a match.
import { AMMO, CONSUMABLES, MATERIALS, RARITY, WEAPONS } from './config.js';
import { itemColor, itemDef, itemRarity, weaponStats } from './inventory.js';
import { levelInfo } from './progress.js';
import { badge } from './badges.js';
import { STEP, rankAt, rankSum } from './ranks.js';
import { audio } from './audio.js';
import { img, rarityVars } from './thumbs.js';
import { settingsForm } from './settings.js';
import { COSMETICS } from './config.js';
import { coin, esc, h } from './dom.js';
import { clamp, fmtTime } from './util.js';

export function pauseSheet(ui) {
  const g = ui.g; g.paused = g.role === 'local'; const el = h('div', 'sheet', `<h2>${g.paused ? 'Paused' : 'Menu'}</h2>${g.paused ? '' : '<p class="dim">The match keeps running while this is open.</p>'}<div class="stack"><button class="btn go" data-x="go">Keep playing</button><button class="btn" data-x="set">Settings</button>${g.mode.br || g.role !== 'local' ? '' : '<button class="btn" data-x="re">Restart</button>'}<button class="btn bad" data-x="out">Leave match</button></div>`), at = Date.now(); ui.open(el, e => { if (e.code === 'Escape' && Date.now() - at > 250) ui.closeSheet(); });
  el.onclick = e => { const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return; audio.ui('ui_click'); if (x === 'go') ui.closeSheet(); else if (x === 'out') ui.app.leave(); else if (x === 're') ui.app.play(g.mode.id); else if (x === 'set') { ui.open(settingsForm(ui.app, () => pauseSheet(ui)), e2 => { if (e2.code === 'Escape' && !ui.sheet.querySelector('.wait')) pauseSheet(ui); }); g.paused = g.role === 'local'; } };
}
export function inventorySheet(ui) {
  const g = ui.g, p = g.player, inv = p.inv, free = g.mode.creative || g.mode.practice, el = h('div', 'sheet'); g.builder.stop(); let sel = Math.max(0, inv.sel), rar = 3, rev = -1;
  const draw = () => {
    rev = inv.rev; const it = inv.slots[sel], d = it && itemDef(it), st = it?.type === 'weapon' ? weaponStats(it) : null; el.innerHTML = `<h2>${free ? 'Items' : 'Inventory'}</h2><div class="inv"><div><h3>Drag to rearrange, drag outside to drop</h3><div class="slots">${inv.slots.map((q, i) => q ? `<div class="slot${i === sel ? ' on' : ''}" data-i="${i}" data-r="${itemRarity(q)}" style="${rarityVars(itemRarity(q))}"><kbd>${i + 1}</kbd>${img(q.type, q.id, itemRarity(q))}<em>${q.type === 'weapon' ? q.mag : q.n}</em></div>` : `<div class="slot" data-i="${i}"><kbd>${i + 1}</kbd></div>`).join('')}</div>
      <div class="detail" style="${it ? `--c:${itemColor(it)}` : ''}">${it ? `<b>${esc(d.name)}</b>${RARITY[itemRarity(it)].name} ${esc(d.kind)}${st ? ` · ${Math.round(st.dmg * (d.pellets || 1))} damage · ${d.mag} rounds · ${st.reload.toFixed(1)} s reload${d.text ? `<br>${esc(d.text)}` : ''}` : ''}<div><button class="sm" data-x="drop">Drop</button></div>` : 'Empty slot'}</div></div>
      <div><h3>${inv.infinite ? 'Materials and ammo are endless here' : 'Carrying'}</h3>${inv.infinite ? '' : `<table>${Object.entries(MATERIALS).map(([k, m]) => `<tr><td>${m.name}</td><td>${inv.mats[k]}</td></tr>`).join('')}${Object.entries(AMMO).map(([k, m]) => `<tr><td>${m.name}</td><td>${inv.ammo[k]}</td></tr>`).join('')}</table>`}</div>
      ${free ? `<div class="pal"><div class="chips">${RARITY.map((r, i) => `<button class="chip${i === rar ? ' on' : ''}" data-q="${i}">${r.name}</button>`).join('')}</div>${Object.keys(WEAPONS).map(k => { const w = WEAPONS[k], r = w.only ?? rar; return `<button title="${w.name}${w.text ? ': ' + w.text : ''}" data-w="${k}" style="${rarityVars(r)}">${img('weapon', k, r)}</button>`; }).join('')}${Object.keys(CONSUMABLES).map(k => `<button title="${CONSUMABLES[k].name}" data-u="${k}" style="${rarityVars(CONSUMABLES[k].rarity)}">${img('item', k, CONSUMABLES[k].rarity)}</button>`).join('')}</div>` : ''}</div><div class="row"><button class="btn go" data-x="ok">Back to the match</button></div>`;
  };
  const drop = i => { if (g.act(p, 'drop', i)) audio.ui('ui_click'); draw(); };
  el.addEventListener('pointerdown', e => { const s = e.target.closest('.slot'); if (!s || e.button) return; e.preventDefault(); const i = +s.dataset.i; sel = i; if (inv.slots[i]) { const gh = s.querySelector('img').cloneNode(); gh.className = 'ghost'; document.body.append(gh); ui.drag = { i, ghost: gh, x: e.clientX, y: e.clientY }; } draw(); });
  const mv = e => { if (rev !== inv.rev && !ui.drag) draw(); if (!ui.drag) return; const D = ui.drag; if (Math.hypot(e.clientX - D.x, e.clientY - D.y) > 6) D.on = true; if (D.on) { D.ghost.style.display = 'block'; D.ghost.style.left = e.clientX + 'px'; D.ghost.style.top = e.clientY + 'px'; for (const s of el.querySelectorAll('.slot')) s.classList.toggle('over', s.contains(document.elementFromPoint(e.clientX, e.clientY))); } };
  const up = e => { const D = ui.drag; if (!D) return; ui.drag = null; D.ghost.remove(); if (!D.on) return; const t = document.elementFromPoint(e.clientX, e.clientY), s = t?.closest?.('.slot'); if (s && el.contains(s)) { const j = +s.dataset.i; if (j !== D.i) { g.act(p, 'swap', D.i, j); sel = j; audio.ui('ui_click'); } draw(); } else if (!el.contains(t)) drop(D.i); };
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x === 'ok') ui.closeSheet(); else if (b.dataset.x === 'drop') drop(sel); else if (b.dataset.q) { rar = +b.dataset.q; draw(); } else if (b.dataset.w || b.dataset.u) { const i = b.dataset.w ? g.act(p, 'give', 'weapon', b.dataset.w, rar) : g.act(p, 'give', 'item', b.dataset.u, 0); if (i >= 0) { sel = i; audio.ui('ui_click'); } draw(); } };
  ui.open(el, e => { if (e.code === 'Escape' || ui.app.input.map[e.code] === 'inv') { e.preventDefault(); ui.closeSheet(); } }); ui.sheet.addEventListener('pointermove', mv); ui.sheet.addEventListener('pointerup', up); draw();
}
/** place, statistics and rewards, with the experience bar filling up */
export function resultScreen(ui, r) {
  const g = ui.g, m = g.mode, i = ui.app.input, T = r.tally, b = r.book, acc = T.shots ? Math.round(T.hits / T.shots * 100) : 0; i.clear(); i.enabled = false; i.unlock(); ui.hud.classList.add('ended');
  const stats = [['Eliminations', r.kills], ['Damage', Math.round(T.damage)], ['Accuracy', acc + '%'], ['Headshots', T.headshots], ['Pieces built', T.builds], ...(m.br ? [['Chests', T.chests]] : []), ...(m.br && m.team > 1 ? [['Revives', T.revives], ['Reboots', T.reboots]] : []), ['Time', fmtTime(r.time)]];
  const el = ui.res = h('div', 'res' + (r.won ? ' win' : '')), me = g.player.team, foe = m.versus ? g.sideName(1 - me) : '', points = m.versus ? `${r.score[me]} : ${r.score[1 - me]} against ${esc(foe)}` : 'Session over'; el.innerHTML = `<div class="in sheet"><h2>${r.won ? 'Victory' : m.br ? `#${r.place}` : 'Defeat'}</h2><p class="sub">${m.br ? r.won ? 'Last one standing on the island' : r.by ? `Eliminated by ${esc(r.by)}` : 'The island won this one' : points}</p>
    <dl>${stats.map(([a, c]) => `<div><dt>${a}</dt><dd>${c}</dd></div>`).join('')}</dl>${b?.rank ? rankBox(b.rank) : ''}${b ? `<div class="earn"><div class="lvl"><b></b><div class="prog"><i></i></div><span></span></div><ul>${b.lines.sort((x, y) => y[2] - x[2]).slice(0, 7).map(([k, n, v]) => `<li><span>${esc(labelOf(k))}${n > 1 ? ` ×${n}` : ''}</span><b>+${Math.round(v)}</b></li>`).join('')}</ul><div class="wallet">${b.coinLines.map(([, n, t]) => `<span>${esc(t)}<b>+${n}</b></span>`).join('')}<strong>${coin}<b data-c="0">+0</b></strong></div>${b.unlocked.length ? `<p class="unl">Unlocked: ${b.unlocked.map(([s, id]) => esc(COSMETICS[s][id].name)).join(', ')}</p>` : ''}</div>` : ''}<div class="row"><button class="btn go" data-x="re">Play again</button><button class="btn" data-x="out">Lobby</button>${!r.won && m.br && g.aliveCount() > 1 ? '<button class="btn" data-x="watch">Keep watching</button>' : ''}</div></div>`; ui.root.append(el);
  el.onclick = e => { const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return; audio.ui('ui_click'); if (x === 're') ui.app.again(m.id); else if (x === 'out') ui.app.leave(); else { el.remove(); ui.res = null; ui.hud.classList.remove('ended'); ui.hud.classList.add('watching'); const back = h('button', 'btn watchout', 'Back to the lobby'); back.onclick = () => ui.app.leave(); ui.hud.append(back); } };
  if (b) fillXp(ui, el, b); if (b?.rank) fillRank(ui, el, b.rank);
}
/** ranked: where the match took you, with the reasons */
function rankBox(R) { const n = rankSum(R.lines), r = rankAt(R.from); return `<div class="rkr"><i>${badge(r.k)}</i><div><b>${r.name}</b><div class="prog"><i style="width:${r.top ? 100 : r.into / STEP * 100}%"></i></div><small>${R.lines.filter(l => l[1]).map(([t, v]) => `<span>${esc(t)} <b class="${v < 0 ? 'neg' : ''}">${v > 0 ? '+' : ''}${v}</b></span>`).join('')}</small></div><strong class="${n < 0 ? 'neg' : ''}">${n > 0 ? '+' : ''}${n}</strong></div>`; }
/** the bar runs to the new points; every step up or down changes the badge on the way */
function fillRank(ui, el, R) {
  const q = el.querySelector('.rkr'), [pic, name, bar] = [q.children[0], q.querySelector('b'), q.querySelector('.prog i')], t0 = performance.now() + 500, D = 1500; let k = rankAt(R.from).k;
  const f = t => { if (ui.res !== el) return; const u = clamp((t - t0) / D), r = rankAt(Math.round(R.from + (R.to - R.from) * (1 - (1 - u) ** 3))); bar.style.width = (r.top ? 100 : r.into / STEP * 100) + '%'; if (r.k !== k) { const up = r.k > k; k = r.k; pic.innerHTML = badge(k); name.textContent = r.name; q.classList.remove('up', 'dn'); void q.offsetWidth; q.classList.add(up ? 'up' : 'dn'); audio.play(up ? 'sting_level' : 'ui_back', { fixed: true, vol: .8 }); } if (u < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
}
import { XP } from './config.js';
const labelOf = k => XP[k]?.[1] || k;
function fillXp(ui, el, b) {
  const [lv, bar, tx] = [el.querySelector('.lvl b'), el.querySelector('.lvl i'), el.querySelector('.lvl span')], cn = el.querySelector('[data-c]'), t0 = performance.now(), D = 1900; let last = levelInfo(b.before).level;
  const f = t => { if (ui.res !== el) return; const u = Math.min(1, (t - t0) / D), e = 1 - (1 - u) ** 3, x = b.before + (b.after - b.before) * e, q = levelInfo(x); lv.textContent = 'Level ' + q.level; bar.style.width = q.into / q.need * 100 + '%'; tx.textContent = `+${Math.round(b.xp * e)} XP`; cn.textContent = '+' + Math.round(b.coins * e); if (q.level > last) { last = q.level; el.querySelector('.lvl').classList.remove('up'); void el.offsetWidth; el.querySelector('.lvl').classList.add('up'); audio.play('sting_level', { fixed: true, vol: .8 }); } if (u < 1) requestAnimationFrame(f); else if (b.coins) audio.play('coins', { fixed: true, vol: .6 }); }; requestAnimationFrame(f);
}
