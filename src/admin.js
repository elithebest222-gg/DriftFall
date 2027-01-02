// Admins: the people who run this page. Their account owns everything, and in matches against bots they may switch on powers.
// All of this happens on the admin's own computer. It reaches nobody else: powers do not exist in Arena, in tournaments or in matches with other people.
import { COSMETICS } from './config.js';
import { save, persist, online, level } from './save.js';
import { addXp, grant, levelInfo, levelXp, transact } from './progress.js';
import { audio } from './audio.js';
import { HUB } from './custom.js';
import { coin, h, ICON } from './dom.js';
import { FIND, findsIn, tokenRules } from './token.js';

/** who is one: SHA-256 of "driftfall-admin:" and the account name in small letters (ACCOUNTS.md). only accounts that are kept online count, because nobody else can have their name */
export const ADMINS = new Set(['e1dc6efd121a254fe776fb6ecb036f08427e9247c41876808b3202f02794d7c1', '98354d506bd0bb739ed3f4b769c4b8fa6e34f0d0fef5e22da60fb2d2ef365148']);
export async function isAdmin(me) { if (!me?.online || !globalThis.crypto?.subtle) return false; const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('driftfall-admin:' + me.name.toLowerCase())); return ADMINS.has([...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('')); }

export const things = () => Object.values(COSMETICS).reduce((n, s) => n + Object.keys(s).length, 0);
/** everything there is to wear. also what a later version adds. @returns how many were new */
export function gift() { if (online()) return 0; let n = 0; for (const slot in COSMETICS) for (const id in COSMETICS[slot]) if (grant(save, slot, id)) n++; if (n) persist(); return n; }

export const POWERS = { god: ['God mode', 'Nothing can hurt you'], gear: ['Every weapon', 'Pick any weapon in your inventory. Ammo and materials never run out'], freeze: ['Freeze the bots', 'Everybody against you stands still'], storm: ['Stop the storm', 'The circle stays where it is'] };
const COINS = 10000, LEVELS = 10;

/** the admin window, in the lobby and in a match. back: called by the button at the bottom */
export function adminSheet(app, back) {
  const el = h('div', 'sheet adm'), g = app.game, can = !g || g.mayBoost; let said = '';
  const draw = () => {
    el.innerHTML = `<h2>${ICON.crown}Admin</h2>${g ? '' : online() ? '<p class="dim">You are on a game server that keeps its own progress. Go offline to use this for your account.</p>' : `<p>All ${things()} items are yours. New ones are added by themselves.</p><div class="give"><button class="btn" data-g="coins">${coin}+${COINS.toLocaleString('en')} coins</button><button class="btn" data-g="levels">${ICON.bolt}+${LEVELS} levels</button></div><p class="dim" role="status">${said || `Level ${level()}, ${save.coins.toLocaleString('en')} coins`}</p>`}
      <h3>Powers against bots</h3>${can ? Object.entries(POWERS).map(([k, [n, d]]) => `<button class="sw${app.powers[k] ? ' on' : ''}" role="switch" aria-checked="${!!app.powers[k]}" data-p="${k}"><i></i><span>${n}<small>${d}</small></span></button>`).join('') : ''}
      ${g && can && g.loot && g.player?.alive ? `<button class="btn" data-g="token">${ICON.token}Find a DriftFall token</button><button class="btn" data-g="find">${ICON.gift}Find something in a chest</button>` : ''}<p class="dim">DriftFall token: ${tokenRules().on ? `in one of ${tokenRules().oneIn.toLocaleString('en')} chests` : 'switched off'}.${findsIn() ? ` Something to wear: in one of ${findsIn()}.` : ''} Change it in <a href="${HUB ? HUB + '/edit/main/custom/token.json' : 'custom/token.json'}" target="_blank" rel="noopener">custom/token.json</a>.</p>${g && said ? `<p class="dim" role="status">${said}</p>` : ''}
      <p class="dim">${can ? 'A match with a power gives no XP, coins or quests. ' : ''}Powers never work in Arena, in tournaments or with other people.</p><div class="row"><button class="btn go" data-x="ok">${g ? 'Back' : 'Close'}</button></div>`;
  };
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.x) { back(); return; } audio.ui('ui_click'); const { p, g: give } = b.dataset;
    if (p) app.powers[p] = !app.powers[p]; else if (give === 'coins') { said = transact(save, 'admin:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), 'admin', COINS, 'Admin') ? `+${COINS.toLocaleString('en')}: you have ${save.coins.toLocaleString('en')} coins` : 'That did not work'; persist(); }
    else if (give === 'levels') { const l = levelInfo(save.xp); addXp(save, levelXp(l.level + LEVELS) - save.xp + l.into); persist(); said = `You are level ${level()} now`; }
    else if (give === 'token' || give === 'find') { const P = g.player, near = g.loot.boxes.filter(b => b.kind === 'chest').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; const b = near && Math.hypot(near.x - P.x, near.z - P.z) < 15 ? near : null; if (give === 'token') g.onToken(P, b); else { const K = Object.keys(FIND).slice(0, 5); g.onFind(P, b, K[Math.floor(Math.random() * K.length)], ':' + Date.now().toString(36)); } said = 'Close this window to see it'; }
    draw(); el.querySelector(p ? `[data-p="${p}"]` : `[data-g="${give}"]`)?.focus();
  };
  draw(); return el;
}
