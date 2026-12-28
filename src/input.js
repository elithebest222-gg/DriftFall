// Keyboard + mouse with rebindable actions, pointer lock and a fallback when the browser refuses to lock.
import { save } from './save.js';
import { onPad } from './trackpad.js';

/** action: [standard key, name, second key] */
export const BINDS = {
  fwd: ['KeyW', 'Move forward', 'ArrowUp'], back: ['KeyS', 'Move back', 'ArrowDown'], left: ['KeyA', 'Move left', 'ArrowLeft'], right: ['KeyD', 'Move right', 'ArrowRight'], jump: ['Space', 'Jump / mantle / glider'], sprint: ['ShiftLeft', 'Sprint'], crouch: ['ControlLeft', 'Crouch / slide'], auto: ['Equal', 'Auto-run'], walk: ['Backquote', 'Walk quietly'],
  reload: ['KeyR', 'Reload / rotate piece'], use: ['KeyE', 'Interact'], pickaxe: ['KeyF', 'Pickaxe'], slot1: ['Digit1', 'Slot 1'], slot2: ['Digit2', 'Slot 2'], slot3: ['Digit3', 'Slot 3'], slot4: ['Digit4', 'Slot 4'], slot5: ['Digit5', 'Slot 5'], drop: ['KeyU', 'Drop item'],
  build: ['KeyQ', 'Build mode'], wall: ['KeyZ', 'Wall'], floor: ['KeyX', 'Floor'], ramp: ['KeyC', 'Ramp'], roof: ['KeyV', 'Roof'], trap: ['KeyT', 'Trap'], repair: ['KeyH', 'Repair / upgrade'], edit: ['KeyG', 'Edit piece'], mat: ['KeyP', 'Change material'],
  inv: ['Tab', 'Inventory', 'KeyI'], map: ['KeyM', 'Map'], emote: ['KeyB', 'Emote'], ping: ['AltLeft', 'Marker'], talk: ['KeyY', 'Microphone / push to talk'], chat: ['Enter', 'Chat'],
  fire: ['Slash', 'Shoot / place, also with a key'], aim: ['ShiftRight', 'Aim, also with a key'], turn: ['KeyN', 'Turn around'], lookl: ['KeyJ', 'Look left'], lookr: ['KeyL', 'Look right'], looku: ['KeyO', 'Look up'], lookd: ['KeyK', 'Look down'], pause: ['Escape', 'Pause'],
};
/** whole layouts to choose from: what is different from the standard keys. in "old" the pickaxe and the wall share F1: in build mode it is the wall */
export const LAYOUTS = {
  std: ['Standard', {}], one: ['Pickaxe on 1', { pickaxe: 'Digit1', slot1: 'Digit2', slot2: 'Digit3', slot3: 'Digit4', slot4: 'Digit5', slot5: 'Digit6' }], old: ['Old School', { pickaxe: 'F1', wall: 'F1', floor: 'F2', ramp: 'F3', roof: 'F4', trap: 'F5' }],
};
/** the key an action has as long as nobody chose another one */
export const usual = a => LAYOUTS[save.settings.layout]?.[1][a] || BINDS[a][0];
/** a key that somebody chose may be the standard key of something else. that one then gets the key that has become free, or another one nobody needs */
let given = {}; const SPARE = ['BracketLeft', 'BracketRight', 'Semicolon', 'Quote', 'Comma', 'Period', 'Backslash', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus'], ARROWS = { lookl: 'ArrowLeft', lookr: 'ArrowRight', looku: 'ArrowUp', lookd: 'ArrowDown' };
function arrange() {
  const own = save.settings.keys, all = Object.keys(BINDS), taken = new Map(all.filter(a => own[a]).map(a => [own[a], a])), used = new Set(taken.keys()), lost = []; given = {}; for (const a of all) if (!own[a]) { const k = usual(a); if (taken.has(k)) lost.push([a, taken.get(k)]); else used.add(k); }
  for (const [a, by] of lost) { const k = [usual(by), ...SPARE].find(k => !used.has(k)); if (k) { given[a] = k; used.add(k); } }
}
export const keyOf = a => save.settings.keys[a] || given[a] || usual(a);
/** the second key of an action. the arrow keys walk, or look around for somebody without a mouse */
export const second = a => save.settings.arrows === 'look' ? ARROWS[a] || (BINDS[a][2]?.startsWith('Arrow') ? null : BINDS[a][2]) : BINDS[a][2];
export const codeLabel = k => ({ Space: 'SPACE', ShiftLeft: 'SHIFT', ControlLeft: 'CTRL', AltLeft: 'ALT', ShiftRight: 'RIGHT SHIFT', ControlRight: 'RIGHT CTRL', AltRight: 'RIGHT ALT', Tab: 'TAB', Escape: 'ESC', Backquote: '`', Equal: '=', Minus: '-', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.' })[k] || k.replace(/^Key|^Digit|^Numpad/, '').replace('Arrow', '').toUpperCase(), keyLabel = a => codeLabel(keyOf(a));
/** two actions that a finger on the trackpad would do with its buttons */
const BUTTON = { fire: 0, aim: 2 };

export class Input {
  constructor(el) {
    this.el = el; this.held = new Set(); this.edge = new Set(); this.dx = 0; this.dy = 0; this.wheel = 0; this.mouse = [false, false, false]; this.medge = [false, false, false]; this.enabled = false; this.locked = false; this.free = false; this.onLock = null; this.keys = {}; this.since = [0, 0, 0]; this.late = [false, false, false]; this.rebind();
    const off = () => { this.held.clear(); this.mouse = [false, false, false]; this.late = [false, false, false]; };
    addEventListener('keydown', e => { if (!this.enabled) { this.onRawKey?.(e); return; } const L = this.keys[e.code]; if (L || e.code === 'Tab' || (e.ctrlKey && /^Key[A-Z]$/.test(e.code))) e.preventDefault(); if (e.repeat || !L) return; for (const a of L) { this.held.add(a); this.edge.add(a); if (a in BUTTON) this.press(BUTTON[a]); } }, { passive: false });
    addEventListener('keyup', e => { for (const a of this.keys[e.code] || []) { this.held.delete(a); if (a in BUTTON) this.release(BUTTON[a]); } if (e.code.startsWith('Alt') && this.enabled) e.preventDefault(); }); addEventListener('blur', off);
    el.addEventListener('mousedown', e => { if (!this.enabled) return; if (!this.locked && !this.free) { this.lock(); return; } if (e.button < 3) this.press(e.button); e.preventDefault(); });
    addEventListener('mouseup', e => { if (e.button < 3) this.release(e.button); }); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (this.enabled && (this.locked || this.free)) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { this.dx += e.movementX; this.dy += e.movementY; } } });
    el.addEventListener('wheel', e => { if (this.enabled) { this.scroll(e); e.preventDefault(); } }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked) { off(); this.onLock?.(false); } else if (this.locked) { this.free = false; this.had = true; this.fails = 0; this.onLock?.(true); } });
    document.addEventListener('pointerlockerror', () => this.refused()); addEventListener('mousemove', e => { this.mx = e.clientX; });
  }
  /** keys: what every key does, usually one thing. a second key only counts where nothing else is */
  rebind() { arrange(); this.keys = {}; for (const a in BINDS) (this.keys[keyOf(a)] ||= []).push(a); for (const a in BINDS) { const k = second(a); if (k && !this.keys[k]) this.keys[k] = [a]; } this.held.clear(); }
  /** the key does this action */
  is(code, a) { return !!this.keys[code]?.includes(a); }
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
