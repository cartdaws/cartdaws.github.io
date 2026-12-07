// Runs before the game: fills in what an older browser lacks, and works out what this one can do.
import { DETAIL } from './three-lite.js';

const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
export const IS_PS4 = /PlayStation 4|PS4/i.test(ua);
export const IS_CONSOLE = IS_PS4 || /PlayStation|Nintendo|Xbox/i.test(ua);
const q = typeof location !== 'undefined' ? location.search : '';

// ------------------------------------------------ timing
if (!window.requestAnimationFrame) window.requestAnimationFrame = window.webkitRequestAnimationFrame || ((cb) => setTimeout(() => cb(performance.now()), 33));
if (!window.cancelAnimationFrame) window.cancelAnimationFrame = window.webkitCancelAnimationFrame || clearTimeout;
if (!window.performance) window.performance = {};
if (!performance.now) { const t0 = Date.now(); performance.now = () => Date.now() - t0; }
// ------------------------------------------------ sound
if (!window.AudioContext && window.webkitAudioContext) window.AudioContext = window.webkitAudioContext;
// ------------------------------------------------ odds and ends
if (!window.matchMedia) window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
const EP = window.Element && Element.prototype;
if (EP && !EP.matches) EP.matches = EP.webkitMatchesSelector || EP.msMatchesSelector;
if (EP && !EP.closest) EP.closest = function (sel) { let el = this; while (el && el.nodeType === 1) { if (el.matches(sel)) return el; el = el.parentElement; } return null; };
if (EP && !EP.remove) EP.remove = function () { if (this.parentNode) this.parentNode.removeChild(this); };
if (window.CharacterData && !CharacterData.prototype.remove) CharacterData.prototype.remove = EP.remove;
if (EP && !EP.setPointerCapture) { EP.setPointerCapture = function () {}; EP.releasePointerCapture = function () {}; }
const toNode = (n) => (n && n.nodeType ? n : document.createTextNode(String(n)));
[EP, window.Document && Document.prototype, window.DocumentFragment && DocumentFragment.prototype].forEach((P) => {
  if (!P) return;
  if (!P.append) P.append = function () { for (let i = 0; i < arguments.length; i++) this.appendChild(toNode(arguments[i])); };
  if (!P.prepend) P.prepend = function () { const first = this.firstChild; for (let i = 0; i < arguments.length; i++) this.insertBefore(toNode(arguments[i]), first); };
});
if (!('isConnected' in Node.prototype)) Object.defineProperty(Node.prototype, 'isConnected', { get() { return document.documentElement.contains(this); } });
// canvas: ellipses
const C2 = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
if (C2 && !C2.ellipse) C2.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) { this.save(); this.translate(x, y); this.rotate(rot); this.scale(rx, ry); this.arc(0, 0, 1, a0, a1, ccw); this.restore(); };

// ------------------------------------------------ pointer events, made from mouse and touch events
if (!window.PointerEvent) {
  let downOn = null;
  const fire = (type, src, x, y, id, kind, target) => {
    const ev = document.createEvent('Event'); ev.initEvent(type, true, true);
    ev.clientX = x; ev.clientY = y; ev.pageX = x; ev.pageY = y; ev.pointerId = id; ev.pointerType = kind;
    ev.button = src.button || 0; ev.buttons = src.buttons || 0; ev.shiftKey = !!src.shiftKey; ev.isPrimary = true;
    const t = target || src.target; if (t && t.dispatchEvent) t.dispatchEvent(ev);
    if (ev.defaultPrevented && src.cancelable) src.preventDefault();
  };
  document.addEventListener('mousedown', (e) => { downOn = e.target; fire('pointerdown', e, e.clientX, e.clientY, 1, 'mouse'); }, true);
  document.addEventListener('mousemove', (e) => fire('pointermove', e, e.clientX, e.clientY, 1, 'mouse', downOn && downOn.isConnected !== false ? null : null), true);
  document.addEventListener('mouseup', (e) => {
    fire('pointerup', e, e.clientX, e.clientY, 1, 'mouse');
    if (downOn && downOn !== e.target && !(downOn.contains && downOn.contains(e.target))) fire('pointerup', e, e.clientX, e.clientY, 1, 'mouse', downOn);
    downOn = null;
  }, true);
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget || !(e.target.contains && e.target.contains(e.relatedTarget))) fire('pointerleave', e, e.clientX, e.clientY, 1, 'mouse'); }, true);
  const touches = (type) => (e) => { for (let i = 0; i < e.changedTouches.length; i++) { const t = e.changedTouches[i]; fire(type, e, t.clientX, t.clientY, t.identifier + 2, 'touch', type === 'pointerdown' ? null : document.elementFromPoint(t.clientX, t.clientY) || e.target); } };
  document.addEventListener('touchstart', touches('pointerdown'), true);
  document.addEventListener('touchmove', touches('pointermove'), true);
  document.addEventListener('touchend', touches('pointerup'), true);
  document.addEventListener('touchcancel', touches('pointercancel'), true);
}

// ------------------------------------------------ el.animate(): a small keyframe player (transform and opacity)
if (EP && !EP.animate) {
  const NUM = /-?\d*\.?\d+(?:e-?\d+)?/g;
  const bezier = (spec) => {
    const m = /cubic-bezier\(([^)]+)\)/.exec(spec || ''), p = m ? m[1].split(',').map(Number) : spec === 'linear' ? [0, 0, 1, 1] : [0.25, 0.1, 0.25, 1];
    const [x1, y1, x2, y2] = p, B = (t, a, b) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
    return (x) => { let lo = 0, hi = 1, t = x; for (let i = 0; i < 14; i++) { t = (lo + hi) / 2; if (B(t, x1, x2) < x) lo = t; else hi = t; } return B(t, y1, y2); };
  };
  EP.animate = function (frames, opts) {
    const el = this, o = typeof opts === 'number' ? { duration: opts } : opts || {}, dur = Math.max(1, o.duration || 0), delay = o.delay || 0, fill = o.fill || 'none', ease = bezier(o.easing);
    const n = frames.length;
    const fr = frames.map((f, i) => ({ off: f.offset !== undefined ? f.offset : n > 1 ? i / (n - 1) : 1, tpl: f.transform ? f.transform.replace(NUM, '#') : null, nums: f.transform ? (f.transform.match(NUM) || []).map(Number) : null, op: f.opacity }));
    for (let i = 1; i < n - 1; i++) if (frames[i].offset === undefined) fr[i].off = i / (n - 1);
    const apply = (u) => {
      let k = 0; while (k < n - 2 && u > fr[k + 1].off) k++;
      const a = fr[k], b = fr[Math.min(n - 1, k + 1)], t = b.off > a.off ? Math.max(0, Math.min(1, (u - a.off) / (b.off - a.off))) : 1;
      if (a.tpl && b.nums && a.nums.length === b.nums.length) { let j = 0; el.style.transform = a.tpl.replace(/#/g, () => { const v = a.nums[j] + (b.nums[j] - a.nums[j]) * t; j++; return Math.round(v * 1000) / 1000; }); }
      if (a.op !== undefined && b.op !== undefined) el.style.opacity = a.op + (b.op - a.op) * t;
    };
    const anim = { onfinish: null, playState: 'running', cancel() { this.playState = 'idle'; }, finish() { this.playState = 'finished'; } };
    const t0 = performance.now();
    if (fill === 'backwards' || fill === 'both') apply(0);
    const step = () => {
      if (anim.playState === 'idle') return;
      const t = performance.now() - t0 - delay;
      if (t < 0) { requestAnimationFrame(step); return; }
      const u = anim.playState === 'finished' ? 1 : Math.min(1, t / dur);
      apply(ease(u));
      if (u < 1) { requestAnimationFrame(step); return; }
      anim.playState = 'finished';
      if (fill !== 'forwards' && fill !== 'both') { el.style.transform = ''; el.style.opacity = ''; }
      if (anim.onfinish) anim.onfinish({});
    };
    requestAnimationFrame(step);
    return anim;
  };
}

// ------------------------------------------------ what this browser can do
// spacing in flex rows ('gap') is newer than flex itself: without it, the stylesheet's margins stand in
try {
  const d = document.createElement('div'); d.style.display = 'flex'; d.style.flexDirection = 'column'; d.style.rowGap = '1px';
  d.appendChild(document.createElement('div')); d.appendChild(document.createElement('div'));
  document.body.appendChild(d); const ok = d.scrollHeight === 1; document.body.removeChild(d);
  if (!ok) document.documentElement.className += ' nogap';
} catch (e) { /* leave it */ }
const canvas2d = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext && c.getContext('2d')); } catch (e) { return false; } })();
const storage = (() => { try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return true; } catch (e) { return false; } })();
export const CAN = {
  canvas2d,
  storage,
  gamepadApi: !!(navigator.getGamepads || navigator.webkitGetGamepads),
  audio: !!window.AudioContext,
  webgl: false, // not used: this edition draws everything itself
};
if (!navigator.getGamepads && navigator.webkitGetGamepads) navigator.getGamepads = () => navigator.webkitGetGamepads();
window.__ps4 = { ps4: IS_PS4, console: IS_CONSOLE, can: CAN };
if (!canvas2d) window.__noWorldMsg = 'This browser can\'t draw the game (it has no 2D canvas). Try updating its software.';

// less detail on a console; flowers in the grass are many small things
DETAIL.k = IS_CONSOLE ? 0.85 : 1;
window.__flowerScale = IS_CONSOLE ? 0.25 : /[?&]flowers=full\b/.test(q) ? 1 : 0.45;
