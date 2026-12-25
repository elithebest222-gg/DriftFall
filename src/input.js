// Keyboard + mouse with rebindable actions, pointer lock and a fallback when the browser refuses to lock.
import { save } from './save.js';

export const BINDS = {
  fwd: ['KeyW', 'Move forward'], back: ['KeyS', 'Move back'], left: ['KeyA', 'Move left'], right: ['KeyD', 'Move right'], jump: ['Space', 'Jump / leave bus / glider'], sprint: ['ShiftLeft', 'Sprint'], crouch: ['ControlLeft', 'Crouch / slide'], walk: ['AltLeft', 'Walk quietly'],
  use: ['KeyE', 'Interact'], reload: ['KeyR', 'Reload / rotate piece'], pickaxe: ['KeyT', 'Pickaxe'], slot1: ['Digit1', 'Slot 1'], slot2: ['Digit2', 'Slot 2'], slot3: ['Digit3', 'Slot 3'], slot4: ['Digit4', 'Slot 4'], slot5: ['Digit5', 'Slot 5'],
  build: ['KeyQ', 'Build mode'], wall: ['KeyZ', 'Wall'], floor: ['KeyX', 'Floor'], ramp: ['KeyC', 'Ramp'], roof: ['KeyV', 'Roof'], edit: ['KeyF', 'Edit piece'], mat: ['KeyG', 'Change material'], inv: ['Tab', 'Inventory'], map: ['KeyM', 'Map'], emote: ['KeyB', 'Emote'], drop: ['KeyH', 'Drop item'], pause: ['Escape', 'Pause'],
};
export const keyOf = a => save.settings.keys[a] || BINDS[a][0];
export const keyLabel = a => { const k = keyOf(a); return ({ Space: 'SPACE', ShiftLeft: 'SHIFT', ControlLeft: 'CTRL', AltLeft: 'ALT', Tab: 'TAB', Escape: 'ESC', Backquote: '`' })[k] || k.replace(/^Key|^Digit|^Numpad/, '').replace('Arrow', '').toUpperCase(); };

export class Input {
  constructor(el) {
    this.el = el; this.held = new Set(); this.edge = new Set(); this.dx = 0; this.dy = 0; this.wheel = 0; this.mouse = [false, false, false]; this.medge = [false, false, false]; this.enabled = false; this.locked = false; this.free = false; this.onLock = null; this.map = {}; this.rebind();
    const off = () => { this.held.clear(); this.mouse = [false, false, false]; };
    addEventListener('keydown', e => { if (!this.enabled) { this.onRawKey?.(e); return; } const a = this.map[e.code]; if (a || e.code === 'Tab' || (e.ctrlKey && /^Key[ASDFRZXCVEQGPT]$/.test(e.code))) e.preventDefault(); if (e.repeat) return; if (a) { this.held.add(a); this.edge.add(a); } }, { passive: false });
    addEventListener('keyup', e => { const a = this.map[e.code]; if (a) this.held.delete(a); if (e.code === 'AltLeft' && this.enabled) e.preventDefault(); }); addEventListener('blur', off);
    el.addEventListener('mousedown', e => { if (!this.enabled) return; if (!this.locked && !this.free) { this.lock(); return; } if (e.button < 3) { this.mouse[e.button] = this.medge[e.button] = true; } e.preventDefault(); });
    addEventListener('mouseup', e => { if (e.button < 3) this.mouse[e.button] = false; }); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (this.enabled && (this.locked || this.free)) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { this.dx += e.movementX; this.dy += e.movementY; } } });
    el.addEventListener('wheel', e => { if (this.enabled) { this.wheel += Math.sign(e.deltaY); e.preventDefault(); } }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked) { off(); this.onLock?.(false); } else if (this.locked) { this.free = false; this.had = true; this.fails = 0; this.onLock?.(true); } });
    document.addEventListener('pointerlockerror', () => this.refused()); addEventListener('mousemove', e => { this.mx = e.clientX; });
  }
  rebind() { this.map = {}; for (const a in BINDS) this.map[keyOf(a)] = a; }
  lock() { if (this.locked || this.free) return; const f = this.el.requestPointerLock; if (!f) { this.free = true; return; } try { f.call(this.el, { unadjustedMovement: true })?.catch?.(e => { if (e?.name === 'NotSupportedError') this.el.requestPointerLock()?.catch?.(() => {}); }); } catch { this.refused(); } }
  /** some embeds never allow pointer lock: after repeated refusals steer with the plain cursor instead */
  refused() { this.fails = (this.fails || 0) + 1; if (!this.had && this.fails >= 3) this.free = true; }
  /** without pointer lock, resting the cursor at the screen edge keeps turning */
  tick(dt) { if (!this.free || !this.enabled || this.mx === undefined) return; const m = innerWidth * .06, l = m - this.mx, r = this.mx - (innerWidth - m); if (l > 0) this.dx -= l / m * 900 * dt; if (r > 0) this.dx += r / m * 900 * dt; }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  down(a) { return this.held.has(a); }
  hit(a) { return this.edge.has(a); }
  /** call once per rendered frame after the game consumed the input */
  end() { this.edge.clear(); this.medge = [false, false, false]; this.dx = this.dy = this.wheel = 0; }
  clear() { this.held.clear(); this.mouse = [false, false, false]; this.end(); }
}
