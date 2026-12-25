// The settings form, shared by the lobby and the pause menu.
import { save, persist } from './save.js';
import { BINDS, keyLabel, keyOf } from './input.js';
import { audio } from './audio.js';

const R = [['sens', 'Mouse speed', .2, 3, .05], ['adsSens', 'Aim speed', .2, 1.5, .05], ['fov', 'Field of view', 60, 95, 1]], A = [['master', 'Master'], ['music', 'Music'], ['sfx', 'Effects']];
const C = [['invert', 'Invert look'], ['shake', 'Camera shake'], ['holdCrouch', 'Hold to crouch'], ['editRelease', 'Confirm edits on mouse release'], ['fps', 'Show FPS'], ['fullscreen', 'Full screen in matches']];
/** app: { input, applySettings() } */
export function settingsForm(app, done) {
  const S = save.settings, el = document.createElement('div'); el.className = 'sheet'; const pc = v => Math.round(v * 100) + '%';
  const draw = () => {
    el.innerHTML = `<h2>Settings</h2><div class="set"><h3>Player</h3><label>Name<input type="text" id="s_name" maxlength="14"></label><label>Bot difficulty<select data-s="difficulty"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option><option value="expert">Expert</option></select></label><label>Winterfest<select data-s="winter"><option value="auto">With the season</option><option value="on">Always on</option><option value="off">Off</option></select></label><label>Game server<input type="text" id="s_srv" placeholder="wss://play.example.com" maxlength="120"></label>
      <h3>Picture</h3><label>Quality<select data-s="quality"><option value="auto">Auto (matches your computer)</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="epic">Epic</option></select></label><label>Field of view<input type="range" data-r="fov" min="60" max="95" step="1"><output></output></label>
      <h3>Mouse and feel</h3>${R.slice(0, 2).map(([k, n, a, b, s]) => `<label>${n}<input type="range" data-r="${k}" min="${a}" max="${b}" step="${s}"><output></output></label>`).join('')}${C.map(([k, n]) => `<label>${n}<input type="checkbox" data-c="${k}"></label>`).join('')}
      <h3>Sound</h3>${A.map(([k, n]) => `<label>${n}<input type="range" data-r="${k}" min="0" max="1" step=".05"><output></output></label>`).join('')}
      <h3>Controls: click a key to change it</h3>${Object.entries(BINDS).filter(([a]) => a !== 'pause').map(([a, [, n]]) => `<div class="bind">${n}<button data-b="${a}">${keyLabel(a)}</button></div>`).join('')}</div><div class="row"><button class="btn go" data-x="ok">Done</button><button class="btn" data-x="keys">Reset keys</button></div>`;
    const nm = el.querySelector('#s_name'); nm.value = save.name; nm.oninput = () => { save.name = nm.value.replace(/[^\p{L}\p{N} _.\-]/gu, '').trim() || 'You'; persist(); }; nm.onkeydown = e => e.stopPropagation(); nm.onchange = () => app.net?.sync(); const sv = el.querySelector('#s_srv'); sv.value = S.server; sv.onchange = () => { S.server = sv.value.trim(); persist(); app.reconnect?.(); }; sv.onkeydown = e => e.stopPropagation();
    for (const i of el.querySelectorAll('[data-r]')) { const k = i.dataset.r, o = i.nextElementSibling, t = () => { o.textContent = k === 'fov' ? S[k] + '°' : k in { master: 1, music: 1, sfx: 1 } ? pc(S[k]) : S[k].toFixed(2); }; i.value = S[k]; t(); i.oninput = () => { S[k] = +i.value; t(); audio.volumes(); persist(); }; }
    for (const i of el.querySelectorAll('[data-c]')) { i.checked = S[i.dataset.c]; i.onchange = () => { S[i.dataset.c] = i.checked; persist(); }; } for (const i of el.querySelectorAll('[data-s]')) { i.value = S[i.dataset.s]; i.onchange = () => { S[i.dataset.s] = i.value; persist(); if (i.dataset.s === 'quality') app.applyQuality(); if (i.dataset.s === 'winter') app.winterChanged?.(); }; }
    for (const b of el.querySelectorAll('[data-b]')) b.onclick = () => { for (const q of el.querySelectorAll('.wait')) { q.classList.remove('wait'); q.textContent = keyLabel(q.dataset.b); } b.classList.add('wait'); b.textContent = 'Press a key'; b.blur(); capture(b.dataset.b); };
    el.querySelector('[data-x=ok]').onclick = () => { stop(); audio.ui('ui_back'); done(); }; el.querySelector('[data-x=keys]').onclick = () => { S.keys = {}; app.input.rebind(); persist(); draw(); };
  };
  let off = null; const stop = () => { off?.(); off = null; };
  function capture(a) {
    stop(); const h = e => { e.preventDefault(); e.stopImmediatePropagation(); stop(); if (e.code !== 'Escape') { const old = keyOf(a); for (const k in BINDS) if (k !== a && keyOf(k) === e.code) S.keys[k] = old; S.keys[a] = e.code; app.input.rebind(); persist(); audio.ui('ui_click'); } const sc = el.scrollTop; draw(); el.scrollTop = sc; };
    addEventListener('keydown', h, { capture: true }); off = () => removeEventListener('keydown', h, { capture: true });
  }
  draw(); return el;
}
