// Keyboard + mouse with rebindable actions, pointer lock and a fallback when the browser refuses to lock.
import { save } from './save.js';
import { onPad } from './trackpad.js';

export const BINDS = {
  fwd: ['KeyW', 'Move forward'], back: ['KeyS', 'Move back'], left: ['KeyA', 'Move left'], right: ['KeyD', 'Move right'], jump: ['Space', 'Jump / leave bus / glider'], sprint: ['ShiftLeft', 'Sprint'], crouch: ['ControlLeft', 'Crouch / slide'], walk: ['AltLeft', 'Walk quietly'],
  use: ['KeyE', 'Interact'], reload: ['KeyR', 'Reload / rotate piece'], pickaxe: ['KeyT', 'Pickaxe'], slot1: ['Digit1', 'Slot 1'], slot2: ['Digit2', 'Slot 2'], slot3: ['Digit3', 'Slot 3'], slot4: ['Digit4', 'Slot 4'], slot5: ['Digit5', 'Slot 5'],
  build: ['KeyQ', 'Build mode'], wall: ['KeyZ', 'Wall'], floor: ['KeyX', 'Floor'], ramp: ['KeyC', 'Ramp'], roof: ['KeyV', 'Roof'], edit: ['KeyF', 'Edit piece'], mat: ['KeyG', 'Change material'], inv: ['Tab', 'Inventory'], map: ['KeyM', 'Map'], emote: ['KeyB', 'Emote'], drop: ['KeyH', 'Drop item'], fire: ['Enter', 'Shoot / place, also with a key'], aim: ['ShiftRight', 'Aim, also with a key'], turn: ['KeyN', 'Turn around'], lookl: ['ArrowLeft', 'Look left'], lookr: ['ArrowRight', 'Look right'], looku: ['ArrowUp', 'Look up'], lookd: ['ArrowDown', 'Look down'], pause: ['Escape', 'Pause'],
};
export const keyOf = a => save.settings.keys[a] || BINDS[a][0];
export const codeLabel = k => ({ Space: 'SPACE', ShiftLeft: 'SHIFT', ControlLeft: 'CTRL', AltLeft: 'ALT', ShiftRight: 'RIGHT SHIFT', ControlRight: 'RIGHT CTRL', AltRight: 'RIGHT ALT', Tab: 'TAB', Escape: 'ESC', Backquote: '`' })[k] || k.replace(/^Key|^Digit|^Numpad/, '').replace('Arrow', '').toUpperCase(), keyLabel = a => codeLabel(keyOf(a));
/** two actions that a finger on the trackpad would do with its buttons */
const BUTTON = { fire: 0, aim: 2 };

export class Input {
  constructor(el) {
    this.el = el; this.held = new Set(); this.edge = new Set(); this.dx = 0; this.dy = 0; this.wheel = 0; this.mouse = [false, false, false]; this.medge = [false, false, false]; this.enabled = false; this.locked = false; this.free = false; this.onLock = null; this.map = {}; this.since = [0, 0, 0]; this.late = [false, false, false]; this.rebind();
    const off = () => { this.held.clear(); this.mouse = [false, false, false]; this.late = [false, false, false]; };
    addEventListener('keydown', e => { if (!this.enabled) { this.onRawKey?.(e); return; } const a = this.map[e.code]; if (a || e.code === 'Tab' || (e.ctrlKey && /^Key[ASDFRZXCVEQGPT]$/.test(e.code))) e.preventDefault(); if (e.repeat) return; if (a) { this.held.add(a); this.edge.add(a); if (a in BUTTON) this.press(BUTTON[a]); } }, { passive: false });
    addEventListener('keyup', e => { const a = this.map[e.code]; if (a) { this.held.delete(a); if (a in BUTTON) this.release(BUTTON[a]); } if (e.code === 'AltLeft' && this.enabled) e.preventDefault(); }); addEventListener('blur', off);
    el.addEventListener('mousedown', e => { if (!this.enabled) return; if (!this.locked && !this.free) { this.lock(); return; } if (e.button < 3) this.press(e.button); e.preventDefault(); });
    addEventListener('mouseup', e => { if (e.button < 3) this.release(e.button); }); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (this.enabled && (this.locked || this.free)) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { this.dx += e.movementX; this.dy += e.movementY; } } });
    el.addEventListener('wheel', e => { if (this.enabled) { this.scroll(e); e.preventDefault(); } }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked) { off(); this.onLock?.(false); } else if (this.locked) { this.free = false; this.had = true; this.fails = 0; this.onLock?.(true); } });
    document.addEventListener('pointerlockerror', () => this.refused()); addEventListener('mousemove', e => { this.mx = e.clientX; });
  }
  /** a key that somebody chose goes before the standard keys */
  rebind() { this.map = {}; for (const own of [false, true]) for (const a in BINDS) if (!!save.settings.keys[a] === own) this.map[keyOf(a)] = a; }
  press(b) { this.mouse[b] = this.medge[b] = true; this.late[b] = false; this.since[b] = performance.now(); }
  /** a tap on a trackpad is down and up again before the next picture is drawn: the button stays down until the game has seen it, with a trackpad for a tenth of a second */
  release(b) { if (this.medge[b] || (onPad() && performance.now() - this.since[b] < 100)) this.late[b] = true; else this.mouse[b] = false; }
  /** a mouse wheel clicks, a trackpad streams: dozens of small steps for one swipe, and it rolls on when the fingers are gone. one swipe is one step, the next one counts when it gets faster again or turns back */
  scroll(e) {
    if (e.ctrlKey && !this.held.has('crouch')) return; const d = e.shiftKey && !e.deltaY ? e.deltaX : e.deltaY, n = Math.abs(d), s = Math.sign(d), W = this.w ||= { t: -1e9, n: 0, s: 0, sum: 0, low: 0, step: -1e9, ready: true }, t = e.timeStamp, gap = t - W.t; if (!n) return; const same = n === W.n; W.t = t; W.n = n;
    if (e.deltaMode || (n >= 50 && (same || gap > 200 || !onPad()))) { W.ready = false; W.sum = 0; W.s = s; W.step = t; W.low = n; this.wheel += s; return; }
    if (gap > 200 || s !== W.s) { W.ready = true; W.sum = 0; W.s = s; } else if (!W.ready) { if (t - W.step < 180) W.low = n; else if (n > W.low * 2 + 6) { W.ready = true; W.sum = 0; } else W.low = Math.min(W.low, n); }
    if (W.ready && Math.abs(W.sum += d) >= 16) { W.ready = false; W.step = t; W.low = n; this.wheel += s; }
  }
  lock() { if (this.locked || this.free) return; const f = this.el.requestPointerLock; if (!f) { this.free = true; return; } try { f.call(this.el, { unadjustedMovement: !onPad() /* the raw numbers of a trackpad are slow, the system makes them quicker for a quick finger */ })?.catch?.(e => { if (e?.name === 'NotSupportedError') this.el.requestPointerLock()?.catch?.(() => {}); }); } catch { this.refused(); } }
  /** some embeds never allow pointer lock: after repeated refusals steer with the plain cursor instead */
  refused() { this.fails = (this.fails || 0) + 1; if (!this.had && this.fails >= 3) this.free = true; }
  /** without pointer lock, resting the cursor at the screen edge keeps turning */
  tick(dt) { if (!this.free || !this.enabled || this.mx === undefined) return; const m = innerWidth * .06, l = m - this.mx, r = this.mx - (innerWidth - m); if (l > 0) this.dx -= l / m * 900 * dt; if (r > 0) this.dx += r / m * 900 * dt; }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  down(a) { return this.held.has(a); }
  hit(a) { return this.edge.has(a); }
  /** call once per rendered frame after the game consumed the input */
  end() { this.edge.clear(); this.medge = [false, false, false]; this.dx = this.dy = this.wheel = 0; if (this.late.includes(true)) { const now = performance.now(), hold = onPad() ? 100 : 0; this.late.forEach((l, b) => { if (l && now - this.since[b] >= hold) this.mouse[b] = this.late[b] = false; }); } }
  clear() { this.held.clear(); this.mouse = [false, false, false]; this.late = [false, false, false]; this.end(); }
}
