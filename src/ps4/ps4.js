// The console edition's glue, run after the game has started:
//  - the renderer's settings (rooms and doorways, picture size for a slow machine)
//  - a DualShock 4 (or any pad) finding its way round menus and the clinic plan
//  - Circle / Back on a PS4 goes back a menu instead of leaving the page
//  - on-screen buttons, pressed with the browser's own cursor, when the page can't see the pad
//  - a word about anything this browser can't do
import { IS_PS4, IS_CONSOLE, CAN } from './compat.js';

const G = window.__game;
const $ = (id) => document.getElementById(id);
const now = () => performance.now();
const arr = (list) => Array.prototype.slice.call(list || []);
const PREF_KEY = 'brightside-ps4';
const store = {
  get() { try { return JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}; } catch (e) { return {}; } },
  set(v) { try { localStorage.setItem(PREF_KEY, JSON.stringify(v)); } catch (e) { /* not saved */ } },
};
const opts = Object.assign({ pad: 'auto' }, store.get());

document.body.classList.add('ps4ed');
if (IS_CONSOLE) document.body.classList.add('console');

if (G && G.world) setup();
else if (G) arr(document.querySelectorAll('#ps4pad')).forEach((e) => e.remove());

function setup() {
  const input = G.input, world = G.world, R = world.renderer;

  // ------------------------------------------------ the renderer
  // rooms: outside (0), reception (1), the back room (2); the two doorways join them
  // (and 3: under the clinic's floor, which is never seen)
  // (the rooms reach out to the face of the outside brick, so the insides of the walls are never painted over it)
  R.cellOf = (x, y, z) => (y < 0.015 && x > -8.21 && x < 8.21 && z > -16.21 && z < 0.21 ? 3 : x > -8.2 && x < 8.2 && z > -16.2 && z < 0.2 && y <= 3.15 ? (z > -6 ? 1 : 2) : 0);
  R.cuts = { x: [-8.2, 8.2], z: [0.2, -16.2] }; // the ground is cut along the clinic's walls, so the part under it can be left out
  R.ceilingY = 3.02;
  // each room's inside walls [x0, x1, z0, z1]: painted before the room's contents
  R.bounds = [[-7.85, 7.85, -5.85, -0.15], [-7.85, 7.85, -15.85, -6.15]];
  R.holes = [[-1.0, 1.0, 0], [-1.2, 1.2, -6]]; // the doorways in those walls [x0, x1, z]
  R.portals = [
    // (a little bigger than the openings, so their frames are never trimmed)
    { a: 0, b: 1, c: [[-1.2, 0, 0.2], [1.2, 0, 0.2], [1.2, 2.6, 0.2], [-1.2, 2.6, 0.2]] },
    { a: 1, b: 2, c: [[-1.35, 0, -6], [1.35, 0, -6], [1.35, 2.55, -6], [-1.35, 2.55, -6]] },
  ];
  const picture = () => {
    // (High by default, even on a console: if it can't keep up, the renderer drops the surface detail by itself)
    let q = 'high'; try { q = JSON.parse(localStorage.getItem('brightside-prefs') || '{}').quality || 'high'; } catch (e) { /* default */ }
    const fast = q === 'low';
    // a console's processor is slow: less surface detail, a smaller picture that grows if there's time to spare
    if (IS_CONSOLE) Object.assign(R.cfg, { minH: 200, maxH: fast ? 340 : 540, budget: fast ? 40 : 46, farCap: fast ? 46 : 56, minArea: 0.9, texArea: 140, minFace: 1.4,
      patterns: !fast, patFar: 14, patLevels: 4, patMax: 110, patArea: 260, patBend: 1.35, smooth: true, smoothArea: 400, keepH: 300 });
    else Object.assign(R.cfg, { minH: 240, maxH: fast ? 480 : 720, budget: fast ? 30 : 34, farCap: 64, patterns: true, patFar: fast ? 14 : 22, patMax: fast ? 90 : 200, keepH: fast ? 360 : 420 });
    R.h = Math.min(R.h, R.cfg.maxH); R.cfg.maxFar = Math.min(R.cfg.maxFar, R.cfg.farCap); R.applyRes();
  };
  picture();
  $('quality').addEventListener('change', () => { picture(); setTimeout(() => { const h = $('hint'); if (h) h.textContent = 'Picture changed.'; }, 0); });
  // the later acts are drawn a little greyer (done in the renderer: a CSS filter on the whole screen is slow)
  const grade = () => { const b = document.body.className; R.grade = /\bact3\b/.test(b) ? { s: 0.7, c: 1.08 } : /\bact2\b/.test(b) ? { s: 0.85, c: 1 } : null; };
  grade(); setInterval(grade, 700);

  // ------------------------------------------------ naming the buttons
  const PS = { use: '✕', plan: '△', files: '□', run: 'L2', back: '○', menu: 'OPTIONS', zoom: 'L1/R1' };
  const XB = { use: 'A', plan: 'Y', files: 'X', run: 'LT', back: 'B', menu: 'Menu', zoom: 'LB/RB' };
  let names = IS_PS4 ? PS : XB;
  const nameButtons = (id) => {
    names = IS_PS4 || /054c|sony|playstation|dualshock|wireless controller|ps4|ps5|dualsense/i.test(id || '') ? PS : XB;
    input.padLabels = { use: names.use, plan: names.plan };
    Object.assign(G.CTL.gamepad, { look: 'Right stick to look', walk: 'left stick to walk', use: 'press ' + names.use, key: names.use, plan: 'press ' + names.plan });
    G.CTL_TEXT.gamepad = 'Left stick to walk, right stick to look, ' + names.use + ' to use, ' + names.plan + ' for the clinic plan, ' + names.files + ' for the files, ' + names.run + ' to hurry, ' + names.menu + ' for settings. In menus: the stick or D-pad to move, ' + names.use + ' to choose, ' + names.back + ' to go back.';
  };
  nameButtons('');
  input.padMap.plan = [3]; // (Options opens settings instead)
  if (IS_CONSOLE) input.turnKeys = true; // no mouse to look with: the arrow keys turn

  // ------------------------------------------------ menus with a pad
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const centre = (el) => { const r = el.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, r }; };
  // the menu on top, if any
  const layer = () => {
    if (!$('confirm').hidden) return $('confirm');
    const ids = ['cheats', 'settings', 'files'];
    for (let i = 0; i < ids.length; i++) if (!$(ids[i]).hidden) return $(ids[i]);
    if (!$('board').hidden) return $('board');
    if (!$('ending').hidden && $('ending').querySelector('button')) return $('ending');
    const dk = $('dark'); if (!dk.classList.contains('gone') && dk.querySelector('button')) return dk;
    return null;
  };
  const focusables = (L) => {
    const sel = L.id === 'board' ? ($('detail').hidden ? '.nd, #boardclose' : '#detail button') : 'button, input, select';
    return arr(L.querySelectorAll(sel)).filter((el) => !el.disabled && visible(el));
  };
  let cur = null, curLayer = null, focusKey = {};
  const keyOf = (el) => (el.dataset && el.dataset.id ? 'id:' + el.dataset.id : el.id ? '#' + el.id : null);
  const setFocus = (el, L) => {
    if (cur && cur !== el) cur.classList.remove('padfocus');
    cur = el; curLayer = L;
    if (!el) return;
    el.classList.add('padfocus');
    const k = keyOf(el); if (k) focusKey[L.id] = k;
    if (L.id === 'board' && el.classList.contains('nd')) { G.panTo(el); G.tipFor(el); }
    else { if (L.id === 'board') G.tipFor(null); reveal(el); }
  };
  // scroll a long menu so the chosen thing shows
  const reveal = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (p.scrollHeight > p.clientHeight + 4) {
        const r = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
        if (r.top < pr.top + 8) p.scrollTop -= pr.top + 8 - r.top; else if (r.bottom > pr.bottom - 8) p.scrollTop += r.bottom - pr.bottom + 8;
        break;
      }
    }
  };
  const firstFocus = (L, list) => {
    const k = focusKey[L.id];
    if (k) { const el = list.filter((e) => keyOf(e) === k)[0]; if (el) return el; }
    if (L.id === 'confirm') return L.querySelector('.close');
    if (L.id === 'board') {
      const w = $('treewrap').getBoundingClientRect(), mx = (w.left + w.right) / 2, my = (w.top + w.bottom) / 2;
      let best = null, bd = 1e9;
      list.forEach((el) => { const c = centre(el), d = Math.abs(c.x - mx) + Math.abs(c.y - my) * 1.3 - (el.classList.contains('ready') ? 400 : 0); if (d < bd) { bd = d; best = el; } });
      return best;
    }
    if (L.id === 'dark' || L.id === 'ending') return list[list.length - 1];
    return list[0];
  };
  // the nearest thing in a direction
  const step = (dx, dy) => {
    const L = curLayer; if (!L || !cur) return;
    const list = focusables(L), a = centre(cur);
    let best = null, bs = 1e9;
    list.forEach((el) => {
      if (el === cur) return;
      const b = centre(el), vx = b.x - a.x, vy = b.y - a.y, along = vx * dx + vy * dy, across = Math.abs(vx * dy - vy * dx);
      if (along < 6) return;
      const s = along + across * (L.id === 'board' ? 1.6 : 2.4);
      if (s < bs) { bs = s; best = el; }
    });
    if (best) { setFocus(best, L); click(); }
  };
  const click = () => { try { const a = G.audio; if (a.ctx) a.tone(1500, a.at(), 0.03, 0.02, 'sine'); } catch (e) { /* quiet */ } };
  const fire = (el, type) => { const ev = document.createEvent('Event'); ev.initEvent(type, true, true); el.dispatchEvent(ev); };
  const nudge = (el, dir) => {
    if (el.tagName === 'INPUT' && el.type === 'range') {
      const st = +el.step || 1, lo = +el.min, hi = +el.max, v = Math.max(lo, Math.min(hi, +el.value + dir * st * 2));
      el.value = String(Math.round(v / st) * st); fire(el, 'input'); fire(el, 'change'); return true;
    }
    if (el.tagName === 'SELECT') { const n = el.options.length; el.selectedIndex = (el.selectedIndex + dir + n) % n; fire(el, 'change'); return true; }
    return false;
  };
  const choose = (el, times) => {
    if (!el) return;
    if (el.classList.contains('nd')) {
      const id = el.dataset.id;
      G.buyNode(id, times || 1);
      // the cards are redrawn after a purchase: find this one again
      setTimeout(() => { const L = layer(); if (L && L.id === 'board') { const again = $('tree').querySelector('[data-id="' + id + '"]'); if (again) setFocus(again, L); } }, 0);
      return;
    }
    if (nudge(el, 1) && el.tagName === 'INPUT') return;
    if (el.tagName !== 'SELECT') el.click();
  };
  const back = () => {
    const L = layer(); if (!L) return false;
    if (L.id === 'board') { if (!$('detail').hidden) $('dclose').click(); else G.closeBoard(); return true; }
    const c = L.querySelector('.close'); if (c) { c.click(); return true; }
    return false;
  };
  const openSettings = () => { if (!$('settings').hidden) { $('settings').querySelector('.close').click(); return; } if (!G.modalOpen()) $('settingsbtn').click(); };

  // ------------------------------------------------ reading the pad (alongside the game's own reading, which walks and looks)
  const pad = { prev: [], rep: { x: 0, y: 0, t: 0 }, active: 0, id: '', was: null, seen: false };
  let backAt = 0;
  const getPad = () => {
    let list = []; try { list = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { /* none */ }
    for (let i = 0; i < (list ? list.length : 0); i++) { const p = list[i]; if (p && p.connected !== false && p.buttons && p.buttons.length) return p; }
    return null;
  };
  let lastT = now();
  const poll = () => {
    requestAnimationFrame(poll);
    const t = now(), dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
    heldPad(dt);
    const p = getPad(), L = layer();
    if (L !== curLayer || (cur && (!cur.isConnected && !document.body.contains(cur)))) { if (cur) cur.classList.remove('padfocus'); cur = null; curLayer = L; }
    if (!p) { pad.was = L; return; }
    const B = (i) => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5));
    const edge = (i) => B(i) && !pad.prev[i];
    const ax = (i) => { const v = p.axes[i] || 0; return Math.abs(v) > 0.3 ? v : 0; };
    let any = false; for (let i = 0; i < p.buttons.length; i++) if (B(i)) { any = true; break; }
    if (any || ax(0) || ax(1) || ax(2) || ax(3)) {
      pad.active = t;
      if (!pad.seen || pad.id !== p.id) { pad.seen = true; pad.id = p.id; nameButtons(p.id); showPad(); }
    }
    // only act on a press that started while this menu was already open (so the press that opened it doesn't also choose something)
    if (L && pad.was === L) {
      if (!cur || !visible(cur)) { const list = focusables(L); if (list.length) setFocus(firstFocus(L, list), L); }
      // move: the left stick or the D-pad, repeating while held
      let dx = (B(15) ? 1 : 0) - (B(14) ? 1 : 0), dy = (B(13) ? 1 : 0) - (B(12) ? 1 : 0);
      if (!dx && !dy) { const x = ax(0), y = ax(1); if (Math.abs(x) > 0.55 && Math.abs(x) > Math.abs(y)) dx = x > 0 ? 1 : -1; else if (Math.abs(y) > 0.55) dy = y > 0 ? 1 : -1; }
      const r = pad.rep;
      if (dx !== r.x || dy !== r.y) { r.x = dx; r.y = dy; r.t = t + 380; if (dx || dy) move(dx, dy); }
      else if ((dx || dy) && t > r.t) { r.t = t + 120; move(dx, dy); }
      if (edge(0)) { choose(cur); input.pad.prev.use = true; }
      if (edge(1) && t - backAt > 400) { backAt = t; back(); }
      if (edge(2) && cur && cur.classList.contains('nd')) choose(cur, 10);
      if (L.id === 'board') {
        const rx = ax(2), ry = ax(3);
        if (rx || ry) G.panBy(-rx * 900 * dt, -ry * 900 * dt);
        if (B(4)) G.zoomBy(Math.pow(0.4, dt)); if (B(5)) G.zoomBy(Math.pow(2.5, dt));
        if (input.device === 'gamepad') {
          const foot = 'Move between cards with the stick or D-pad. ' + names.use + ' buys one, ' + names.files + ' buys ten. Right stick moves the plan, ' + names.zoom + ' zoom, ' + names.back + ' to go back.';
          if ($('boardfoot').textContent !== foot) { $('boardfoot').textContent = foot; $('boardclose').textContent = 'Back (' + names.back + ')'; }
        }
      } else {
        const ry = ax(3); if (ry) { const sh = L.querySelector('.sheet'); if (sh) sh.scrollTop += ry * 700 * dt; }
      }
    } else if (!L && pad.was === null) {
      if (edge(9)) openSettings();
    }
    if (L && L.id === 'settings' && edge(9) && pad.was === L) openSettings();
    for (let i = 0; i < p.buttons.length; i++) pad.prev[i] = B(i);
    pad.was = L;
  };
  // left and right change a slider or a list rather than leaving it
  const move = (dx, dy) => {
    if (cur && dx && !dy && (cur.tagName === 'SELECT' || (cur.tagName === 'INPUT' && cur.type === 'range'))) { nudge(cur, dx); return; }
    step(dx, dy);
  };

  // a press of Circle can arrive as a 'back' in the browser's history as well as on the pad: keep the page, close a menu
  if (IS_CONSOLE && history.pushState) {
    try { history.pushState({ bsc: 1 }, ''); } catch (e) { /* not allowed */ }
    addEventListener('popstate', () => {
      if (now() - backAt > 400) { backAt = now(); back(); }
      try { history.pushState({ bsc: 1 }, ''); } catch (e) { /* not allowed */ }
    });
  }
  // while the pad is being used, the browser's own copies of its presses (as keys, or cursor clicks) are ignored
  const padBusy = () => now() - pad.active < 1200;
  addEventListener('keydown', (e) => {
    if (!padBusy()) return;
    const k = e.key || '', c = e.keyCode;
    if (/^(Enter|Escape|Backspace| |Arrow)/.test(k) || c === 13 || c === 27 || c === 8 || c === 32 || (c >= 37 && c <= 40)) { e.stopPropagation(); if (c !== 27) e.preventDefault(); }
  }, true);
  addEventListener('mousedown', (e) => { if (padBusy() && e.target === $('view')) e.stopPropagation(); }, true);
  requestAnimationFrame(poll);

  // ------------------------------------------------ on-screen buttons, for the browser's cursor (or touch)
  const box = document.createElement('div'); box.id = 'ps4pad';
  box.innerHTML = '<div class="dpad"><button data-p="fwd" aria-label="Walk forward">▲</button><button data-p="left" aria-label="Turn left">◀</button><button data-p="right" aria-label="Turn right">▶</button><button data-p="back" aria-label="Walk back">▼</button></div>' +
    '<div class="look"><button data-p="up" aria-label="Look up">⌃</button><button data-p="down" aria-label="Look down">⌄</button></div>' +
    '<div class="acts"><button data-p="use" class="big1">Use</button><button data-p="run">Hurry</button></div>';
  document.body.appendChild(box);
  const held = {};
  let hurry = false;
  const press = (k, on) => {
    held[k] = on;
    const b = box.querySelector('[data-p="' + k + '"]'); if (b) b.classList.toggle('down', !!on);
    if (on && k === 'use') input.emit('use');
    if (on && k === 'run') { hurry = !hurry; b.classList.toggle('on', hurry); }
  };
  arr(box.querySelectorAll('button')).forEach((b) => {
    const k = b.getAttribute('data-p');
    const down = (e) => { e.preventDefault(); e.stopPropagation(); press(k, true); };
    b.addEventListener('mousedown', down); b.addEventListener('touchstart', down);
    b.addEventListener('mouseleave', () => press(k, false));
    b.addEventListener('touchend', (e) => { e.preventDefault(); press(k, false); });
  });
  addEventListener('mouseup', () => { for (const k in held) if (held[k]) press(k, false); });
  addEventListener('blur', () => { for (const k in held) if (held[k]) press(k, false); });
  function heldPad(dt) {
    const e = input.ext;
    e.y = (held.fwd ? 1 : 0) - (held.back ? 1 : 0); e.x = 0;
    e.turn = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    e.run = hurry; e.use = !!held.use;
    if (held.up) input.lookY -= 1.1 * dt; if (held.down) input.lookY += 1.1 * dt;
  }
  function showPad() {
    const mode = opts.pad, on = mode === 'on' || (mode === 'auto' && IS_CONSOLE && !pad.seen);
    document.body.classList.toggle('padbtns', on);
  }
  showPad();

  // ------------------------------------------------ settings: the on-screen buttons, and what this browser can do
  const sheet = $('settings').querySelector('.sheet'), small = sheet.querySelector('p.small');
  const row = document.createElement('label');
  row.innerHTML = 'On-screen buttons <select id="padmode"><option value="auto">Automatic</option><option value="on">Always</option><option value="off">Never</option></select>';
  sheet.insertBefore(row, small);
  const status = document.createElement('p'); status.className = 'small'; status.id = 'ps4status';
  sheet.insertBefore(status, small.nextSibling);
  const pm = row.querySelector('select'); pm.value = opts.pad;
  pm.addEventListener('change', () => { opts.pad = pm.value; store.set(opts); showPad(); });
  const describe = () => {
    const p = getPad(), st = R.stats || {};
    const ctl = !CAN.gamepadApi ? 'this browser doesn\'t pass the controller to games, so use the on-screen buttons' : p ? (names === PS ? 'DualShock 4' : 'controller') + ' connected' : 'none yet (press a button on it)';
    status.textContent = 'Console edition: drawn without WebGL. Controller: ' + ctl + '. Saving: ' + (CAN.storage ? 'on' : 'off (this browser won\'t keep it)') + '. Picture: ' + R.W + '×' + R.H + (st.fps ? ', ' + Math.round(st.fps) + ' frames a second' : '') + '.';
  };
  $('settingsbtn').addEventListener('click', describe);
  setInterval(() => { if (!$('settings').hidden) describe(); }, 1000);

  // ------------------------------------------------ a word, at the start, about anything missing
  const notes = [];
  if (!CAN.storage) notes.push('This browser won\'t let the game save, so progress will be lost when the page closes.');
  if (!CAN.audio) notes.push('No sound in this browser.');
  if (IS_CONSOLE && !CAN.gamepadApi) notes.push('This browser doesn\'t pass the controller to the game: use the on-screen buttons with the cursor.');
  if (notes.length) {
    const n = document.createElement('div'); n.id = 'ps4note'; n.textContent = notes.join(' ');
    document.body.appendChild(n); setTimeout(() => n.classList.add('gone'), 12000);
    n.addEventListener('click', () => n.classList.add('gone'));
  }
}
