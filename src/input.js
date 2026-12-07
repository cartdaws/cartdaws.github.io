// One input layer for every device.
//  - Keyboard and mouse. Pointer lock when the page allows it; when it doesn't
//    (some embedded frames refuse it), hold the left button and drag to look.
//  - Touch: a joystick that appears where your left thumb lands, drag anywhere
//    on the right to look, and on-screen buttons.
//  - Touch: a quick tap uses whatever is under your finger.
//  - Gamepad: left stick move, right stick look, A use, Y or Start for the plan, left trigger to hurry.
// The game reads it once per frame with consume().

const DEAD = 0.16;

export class Input {
  constructor(canvas, touchLayer) {
    this.canvas = canvas;
    this.keys = new Set();
    this.events = [];
    this.lookX = 0; this.lookY = 0;
    this.device = 'keyboard';       // keyboard | touch | gamepad: what was used last
    this.locked = false;
    this.lockFailed = false;
    this.dragging = false;
    this.enabled = false;
    this.held = false;
    this.ignore = 'button, input, select, label, [data-btn], .modal, #panel, #dark, #crash, #ending, #paneltoggle, #bar';
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.lookTouch = { id: null, x: 0, y: 0, sx: 0, sy: 0, t: 0, moved: 0 };
    this.touchRun = false;
    this.pad = { prev: [], move: { x: 0, y: 0 }, run: false };
    this.touchLayer = touchLayer;
    this.bindKeyboard();
    this.bindMouse();
    this.bindTouch();
  }

  emit(e) { if (this.enabled) this.events.push(e); }

  // ------------------------------------------------ keyboard
  bindKeyboard() {
    const map = { KeyE: 'use', Enter: 'use', KeyF: 'files', Backquote: 'cheats' };
    addEventListener('keydown', (e) => {
      this.device = 'keyboard';
      if (e.repeat) return;
      this.keys.add(e.code);
      if (map[e.code]) this.emit(map[e.code]);
      if (e.code === 'Escape' && !this.locked) this.emit('pause');
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  // ------------------------------------------------ mouse
  bindMouse() {
    const c = this.canvas;
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === c;
      if (was && !this.locked) this.emit('unlocked');
    });
    document.addEventListener('pointerlockerror', () => { this.lockFailed = true; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousedown', (e) => {
      if (!this.enabled || e.target.closest?.(this.ignore)) return;
      this.device = 'keyboard';
      if (e.button === 0) this.held = true;
      if (e.button === 0 && this.locked) this.emit('use');
      if (e.button === 0 && !this.locked) {
        this.requestLock();
        this.dragging = true;
      }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) { this.dragging = false; this.held = false; } });
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked || this.dragging) { this.lookX += e.movementX * 0.0022; this.lookY += e.movementY * 0.0022; }
    });
  }

  // Must be called from a click or tap. Never throws.
  requestLock() {
    if (this.device === 'touch' || this.lockFailed || this.locked) return;
    try {
      const r = this.canvas.requestPointerLock?.();
      if (r && r.catch) r.catch(() => { this.lockFailed = true; });
      if (!this.canvas.requestPointerLock) this.lockFailed = true;
    } catch { this.lockFailed = true; }
  }

  releaseLock() { try { if (this.locked) document.exitPointerLock(); } catch { /* ignore */ } }

  // ------------------------------------------------ touch
  bindTouch() {
    const L = this.touchLayer;
    const knob = L.querySelector('.knob'), base = L.querySelector('.stick');
    const toTouch = () => { this.device = 'touch'; document.body.classList.add('touch'); };
    if (isTouchDevice()) document.body.classList.add('touch');
    addEventListener('touchstart', toTouch, { passive: true });
    L.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      this.device = 'touch';
      document.body.classList.add('touch');
      L.setPointerCapture?.(e.pointerId);
      if (e.clientX < innerWidth * 0.42 && this.stick.id === null) {
        Object.assign(this.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, t: performance.now(), moved: 0 });
        base.style.transform = `translate(${e.clientX - 60}px, ${e.clientY - 60}px)`;
        knob.style.transform = 'translate(0px, 0px)';
        base.classList.add('on');
      } else if (this.lookTouch.id === null) {
        Object.assign(this.lookTouch, { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0 });
      }
      e.preventDefault();
    });
    L.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stick.id) {
        let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy;
        const d = Math.hypot(dx, dy), max = 55;
        this.stick.moved = Math.max(this.stick.moved, d);
        if (d > max) { dx *= max / d; dy *= max / d; }
        this.stick.x = dx / max; this.stick.y = dy / max;
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
      } else if (e.pointerId === this.lookTouch.id) {
        this.lookX += (e.clientX - this.lookTouch.x) * 0.0055;
        this.lookY += (e.clientY - this.lookTouch.y) * 0.0055;
        this.lookTouch.x = e.clientX; this.lookTouch.y = e.clientY;
        this.lookTouch.moved = Math.max(this.lookTouch.moved, Math.hypot(e.clientX - this.lookTouch.sx, e.clientY - this.lookTouch.sy));
      }
      e.preventDefault();
    });
    // a quick tap that barely moved uses whatever is under the finger
    const tap = (t0, moved, e) => { if (e.type === 'pointerup' && moved < 14 && performance.now() - t0 < 350) this.emit({ tap: [e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1] }); };
    const end = (e) => {
      if (e.pointerId === this.stick.id) {
        tap(this.stick.t, this.stick.moved, e);
        this.stick.id = null; this.stick.x = 0; this.stick.y = 0;
        base.classList.remove('on');
        base.style.transform = ''; knob.style.transform = '';
      }
      if (e.pointerId === this.lookTouch.id) { tap(this.lookTouch.t, this.lookTouch.moved, e); this.lookTouch.id = null; }
    };
    L.addEventListener('pointerup', end);
    L.addEventListener('pointercancel', end);

    // on-screen buttons
    for (const b of document.querySelectorAll('[data-btn]')) {
      const action = b.dataset.btn;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault();
        this.device = 'touch';
        if (action === 'run') this.touchRun = true;
        else this.emit(action);
        if (action === 'use') this.touchUse = true;
        b.classList.add('down');
      });
      const up = () => {
        if (action === 'run') this.touchRun = false;
        if (action === 'use') this.touchUse = false;
        b.classList.remove('down');
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
    }
  }

  // ------------------------------------------------ gamepad
  pollPad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = [...pads].find((g) => g && g.connected);
    this.pad.move.x = 0; this.pad.move.y = 0; this.pad.run = false;
    if (!p) return;
    const ax = (i) => (Math.abs(p.axes[i] || 0) > DEAD ? p.axes[i] : 0);
    const pressed = (i) => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5));
    const mx = ax(0), my = ax(1), lx = ax(2), ly = ax(3);
    if (mx || my || lx || ly || p.buttons.some((b) => b.pressed)) this.device = 'gamepad';
    this.pad.move.x = mx; this.pad.move.y = -my;
    // ease the look so small tilts give fine aim
    this.lookX += Math.sign(lx) * lx * lx * 2.8 * dt;
    this.lookY += Math.sign(ly) * ly * ly * 2.0 * dt;
    this.pad.run = pressed(6) || pressed(10);
    const edges = { 0: 'use', 3: 'plan', 9: 'plan', 8: 'files', 2: 'files' };
    for (const [i, ev] of Object.entries(edges)) {
      const now = pressed(+i);
      if (now && !this.pad.prev[i]) this.emit(ev);
      this.pad.prev[i] = now;
    }
  }

  // What happened since last frame.
  consume(dt) {
    this.pollPad(dt);
    const k = this.keys;
    let x = 0, y = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    x += this.stick.x + this.pad.move.x;
    y += -this.stick.y + this.pad.move.y;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    const sprint = k.has('ShiftLeft') || k.has('ShiftRight') || this.touchRun || this.pad.run ||
      Math.hypot(this.stick.x, this.stick.y) > 0.97;
    const use = k.has('KeyE') || !!this.touchUse || !!this.pad.prev[0];
    const out = { x, y, sprint, use, lookX: this.lookX, lookY: this.lookY, events: this.events };
    this.lookX = 0; this.lookY = 0; this.events = [];
    return out;
  }

  // How to name a button for whatever device was used last.
  label(action) {
    const L = {
      keyboard: { use: 'E', plan: 'Tab' },
      touch: { use: 'Use', plan: 'Plan' },
      gamepad: { use: 'A', plan: 'Y' },
    };
    return L[this.device][action];
  }
}

export const isTouchDevice = () =>
  matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
