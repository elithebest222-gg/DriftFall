// Pause menu and the short screen after a tournament match.
import { backToEdit, toolsSheet } from './studioui.js';
import { RARITY, WEAPONS } from './config.js';
import { audio } from './audio.js';
import { img, rarityVars } from './thumbs.js';
import { flag, flagOf } from './banners.js';
import { settingsForm } from './settings.js';
import { adminSheet } from './admin.js';
import { esc, h } from './dom.js';

const AIM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="12" r="7.500"/><path d="M12 1v7M12 16v7M1 12h7M16 12h7"/></svg>';

/** the maker tries the rules of an own game */
const testing = ui => !!ui.g.studio && ui.g.role === 'local' && !!ui.app.island?.test;
export function pauseSheet(ui) {
  const g = ui.g; g.paused = g.role === 'local'; const el = h('div', 'sheet', `<h2>${g.paused ? 'Paused' : 'Menu'}</h2>${g.paused ? '' : '<p class="dim">The match keeps running while this is open.</p>'}<div class="stack"><button class="btn go" data-x="go">Keep playing</button>${g.role === 'client' ? '<button class="btn" data-x="soc">Social and voice</button>' : ''}<button class="btn" data-x="set">Settings</button>${g.mayBoost ? '<button class="btn" data-x="adm">Admin</button>' : ''}${g.studio?.edit ? '<button class="btn grn" data-x="rules">Rules of the game</button>' : testing(ui) ? '<button class="btn grn" data-x="edit">Back to editing</button>' : ''}${g.mode.br || g.role !== 'local' ? '' : '<button class="btn" data-x="re">Restart</button>'}<button class="btn bad" data-x="out">Leave match</button></div>`), at = Date.now(); ui.open(el, e => { if (e.code === 'Escape' && Date.now() - at > 250) ui.closeSheet(); });
  el.onclick = e => { const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return; audio.ui('ui_click'); if (x === 'go') ui.closeSheet(); else if (x === 'out') ui.app.leave(); else if (x === 'soc') ui.app.social.open(); else if (x === 're') ui.app.play(g.mode.id); else if (x === 'rules') toolsSheet(ui, 'set'); else if (x === 'edit') backToEdit(ui.app); else if (x === 'adm') { ui.open(adminSheet(ui.app, () => { audio.ui('ui_back'); pauseSheet(ui); }), e2 => { if (e2.code === 'Escape') pauseSheet(ui); }); g.paused = true; } else if (x === 'set') { ui.open(settingsForm(ui.app, () => pauseSheet(ui)), e2 => { if (e2.code === 'Escape' && !ui.sheet.querySelector('.wait')) pauseSheet(ui); }); g.paused = g.role === 'local'; } };
}
/** out of a tournament match: the place, and who did it with what, while the camera looks at them. then(): the table. it comes by itself after a few seconds */
export function outScreen(ui, r, then, secs = 6) {
  const i = ui.app.input, o = r.out, id = o?.what && Object.keys(WEAPONS).find(k => WEAPONS[k].name === o.what), name = o?.name || (o?.why ? '' : r.by), why = o?.why === 'was their own worst enemy' ? 'That was your own doing' : o?.why ? 'You ' + o.why.replace(/^was /, 'were ') : 'The island won this one', rar = id ? WEAPONS[id].only ?? o.rar ?? 0 : null, t0 = performance.now();
  i.clear(); i.enabled = false; i.unlock(); ui.hud.classList.add('ended'); const el = ui.fell = h('div', 'fell'); el.innerHTML = `<h2>You placed <b>#${r.place}</b></h2><section>${name ? `<div><small>Eliminated by</small><strong>${flag(flagOf(ui.g?.actors.find(a => a.name === name)?.look, name))}${esc(name)}${o?.name ? `<span title="Eliminations">${AIM}${o.kills}</span>` : ''}</strong></div>${o?.what ? `<figure${id ? ` style="${rarityVars(rar)}"` : ''}>${id ? `<i>${img('weapon', id, rar)}</i>` : ''}<figcaption><small>With</small><b>${esc(o.what)}</b>${id ? `<em>${RARITY[rar].name}</em>` : ''}</figcaption></figure>` : ''}` : `<div><strong>${esc(why)}</strong></div>`}</section><button class="btn">Continue <span></span></button>`; ui.root.append(el);
  const go = () => { if (ui.fell !== el) return; el.shut(); audio.ui('ui_click'); then(); }, key = e => { if (!e.repeat && /^(Space|Enter|NumpadEnter|Escape)$/.test(e.code) && performance.now() - t0 > 900) { e.preventDefault(); e.stopPropagation(); go(); } }, count = n => { if (ui.fell !== el) return; if (n < 1) { go(); return; } el.querySelector('button span').textContent = `(${n})`; ui.wait(() => count(n - 1), 1000); };
  el.shut = () => { ui.fell = null; el.remove(); removeEventListener('keydown', key, true); }; addEventListener('keydown', key, true); el.querySelector('button').onclick = go; count(secs);   /* keys count only after a moment: whoever was just fighting still has them down */
}
