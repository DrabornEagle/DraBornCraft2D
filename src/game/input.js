// Girdi: klavye, fare, dokunmatik ve oyun kolu tek duruma iner.
import { MOBILE } from '../core/env.js';
const KEY = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'roll', ShiftRight: 'roll', KeyE: 'use', KeyF: 'fold', KeyQ: 'alt' };
const MENU = { KeyI: 'bag', Tab: 'bag', KeyC: 'craft', KeyM: 'map', KeyJ: 'quest', KeyO: 'friends', Escape: 'menu', Enter: 'chat', KeyT: 'chat', KeyG: 'emote' };
export class Input {
  constructor(canvas) {
    this.k = {}; this.p = {}; this.mx = 0; this.my = 0; this.touch = MOBILE; this.mouse = { x: innerWidth / 2, y: innerHeight / 2, on: false }; this.tap = null; this.stick = { x: 0, y: 0 }; this.on = false; this.menu = null; this.slot = null; this.off = []; const L = (t, e, f, o) => { t.addEventListener(e, f, o); this.off.push(() => t.removeEventListener(e, f, o)); };
    const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '');
    L(window, 'keydown', e => { if (typing(e)) return; if (MENU[e.code] && !e.repeat) { if (this.menu?.(MENU[e.code]) !== false) e.preventDefault(); return; } if (!this.on) return; const a = KEY[e.code]; if (a) { if (!this.k[a]) this.p[a] = true; this.k[a] = true; e.preventDefault(); this.touch = false; } if (/^Digit[1-8]$/.test(e.code)) this.slot = +e.code[5] - 1; });
    L(window, 'keyup', e => { const a = KEY[e.code]; if (a) this.k[a] = false; }); L(window, 'blur', () => this.clear());
    L(canvas, 'pointermove', e => { if (e.pointerType !== 'touch') { this.mouse = { x: e.clientX, y: e.clientY, on: true }; } else if (this.tap?.id === e.pointerId) { this.tap.x = e.clientX; this.tap.y = e.clientY; } });
    L(canvas, 'pointerdown', e => { if (!this.on) return; if (e.pointerType === 'touch') { this.touch = true; this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), new: true, held: true }; } else { this.touch = false; const b = e.button === 2 ? 'alt' : e.button === 0 ? 'atk' : null; if (b) { this.k[b] = true; this.p[b] = true; } this.mouse = { x: e.clientX, y: e.clientY, on: true }; } });
    const up = e => { if (e.pointerType === 'touch') { if (this.tap?.id === e.pointerId) this.tap.held = false; } else this.k[e.button === 2 ? 'alt' : 'atk'] = false; }; L(window, 'pointerup', up); L(window, 'pointercancel', up); L(canvas, 'contextmenu', e => e.preventDefault());
    L(canvas, 'wheel', e => { if (this.on) this.wheel = Math.sign(e.deltaY); }, { passive: true });
  }
  press(a, v = true) { if (v && !this.k[a]) this.p[a] = true; this.k[a] = v; }
  poll() {
    let x = (this.k.right ? 1 : 0) - (this.k.left ? 1 : 0), y = (this.k.up ? 1 : 0) - (this.k.down ? 1 : 0); if (this.stick.x || this.stick.y) { x = this.stick.x; y = this.stick.y; }
    const g = navigator.getGamepads?.()?.find?.(q => q?.connected); if (g) { const dz = v => Math.abs(v) < .2 ? 0 : v; const gx = dz(g.axes[0] || 0), gy = -dz(g.axes[1] || 0); if (gx || gy) { x = gx; y = gy; } const M = { 0: 'jump', 1: 'roll', 2: 'atk', 3: 'use', 4: 'alt', 5: 'fold', 7: 'atk' }; this.gp ||= {}; for (const i in M) { const v = !!g.buttons[i]?.pressed; if (v !== !!this.gp[i]) { this.press(M[i], v); this.gp[i] = v; } } for (const [i, d] of [[14, -1], [15, 1]]) { const v = !!g.buttons[i]?.pressed; if (v && !this.gp[i]) this.wheel = d; this.gp[i] = v; } }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.mx = this.on ? x : 0; this.my = this.on ? y : 0;
  }
  hit(a) { const v = this.p[a]; this.p[a] = false; return this.on && v; }
  held(a) { return this.on && !!this.k[a]; }
  end() { this.p = {}; this.wheel = 0; this.slot = null; if (this.tap) { this.tap.new = false; if (!this.tap.held) this.tap = null; } }
  clear() { this.k = {}; this.p = {}; this.stick.x = this.stick.y = 0; this.tap = null; }
  dispose() { this.off.forEach(f => f()); }
}
