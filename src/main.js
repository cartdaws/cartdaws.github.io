// Mossbottom: the cottage, the trips downstairs, the board, and the story.
import './style.css';
import * as E from './econ.js';
import { NODES, NODE, LAST_FLOOR } from './data.js';
import * as S from './story.js';
import { fmt, clock } from './num.js';
import { Input } from './input.js';
import { World } from './world.js';
import { Audio } from './audio.js';
import { Hush } from './enemies.js';
import { genFloor, toCell, toWorld } from './dungeon.js';

const $ = (id) => document.getElementById(id);
const body = document.body;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- saving
const KEY = 'mossbottom-save', PREFS = 'mossbottom-prefs';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
function load() {
  const base = E.newState();
  try { const d = JSON.parse(store.get(KEY)); if (!d) return base; return { ...base, ...d, up: d.up || {}, flags: d.flags || {}, notes: d.notes || {}, seen: d.seen || {} }; } catch { return base; }
}
let s = load();
const prefs = (() => { const p = { sens: 1, vol: 0.9, quality: 'high' }; try { Object.assign(p, JSON.parse(store.get(PREFS) || '{}')); } catch { /* ignore */ } return p; })();
const savePrefs = () => store.set(PREFS, JSON.stringify(prefs));
let saveBlocked = false;
function save() {
  if (saveBlocked) return;
  s.lastSeen = Date.now();
  // leaving mid-trip counts as the lantern going out
  if (trip && !trip.over) s.flags.pending = { g: trip.glimmer * keepFrac('blackout'), a: trip.amber * keepFrac('blackout') };
  else delete s.flags.pending;
  const ok = store.set(KEY, JSON.stringify(s));
  $('savetxt').textContent = ok ? `Last saved ${clock()}.` : 'This browser won\'t let it save.';
}

// ---------------------------------------------------------------- little page helpers
function log(text, cls = '', ttl = 9) {
  const el = $('log'), p = document.createElement('p');
  p.textContent = text; if (cls) p.className = cls; el.appendChild(p);
  while (el.children.length > 5) el.firstChild.remove();
  setTimeout(() => p.classList.add('fade'), ttl * 1000); setTimeout(() => p.remove(), ttl * 1000 + 1600);
}
let hintT = 0;
function hint(text, sec = 3) { const h = $('hint'); h.textContent = text; h.classList.add('show'); hintT = sec; }
function flash(op = 1, ms = 600) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = `opacity ${ms}ms`; f.style.opacity = 0; })); }
const modalOpen = () => [...document.querySelectorAll('.modal')].some((m) => !m.hidden) || !$('board').hidden || !$('ending').hidden;
function openModal(id) { $(id).hidden = false; input.releaseLock(); }
for (const m of document.querySelectorAll('.modal')) for (const c of m.querySelectorAll('.close')) c.addEventListener('click', () => { m.hidden = true; audio.page(); });
function paper(text, scrawl = false) { $('papertext').textContent = S.fill(text); $('paper').querySelector('.sheet').classList.toggle('scrawl', scrawl); openModal('paper'); audio.page(); }
function confirmBox(text, yes) { $('confirmtext').textContent = text; $('confirmyes').onclick = () => { $('confirm').hidden = true; yes(); }; openModal('confirm'); }

// ---------------------------------------------------------------- the world
const audio = new Audio(); audio.setVolume(prefs.vol);
const input = new Input($('view'), $('touch'));
input.ignore += ', #board, #settingsbtn, #log';
let world = null;
try { world = new World($('view'), prefs.quality); } catch (e) { console.error(e); }
const hush = world ? new Hush(world, audio) : null;
// a test view: add ?dev to the address for full light and a lantern that never runs dry
const DEV = { infinite: /[?&]dev\b/.test(location.search) };
if (world) world.bright = DEV.infinite;
addEventListener('resize', () => world?.resize());
const isNight = () => { const h = new Date().getHours(); return h >= 22 || h < 6; };
let night = isNight();

// ---------------------------------------------------------------- Nan's letters
function letter(key) { const L = (s.flags.letters ||= []); if (!L.includes(key)) { L.push(key); s.flags.unread = true; if (performance.now() - (letter.t || -1e9) > 5000) { letter.t = performance.now(); log('There\'s a new letter on the table.', 'nan', 7); } } }
function currentLetter() {
  if (s.act >= 3) return { text: S.NAN3[Math.min((s.flags.letters3 || 0), S.NAN3.length - 1)], scrawl: true };
  if (s.act === 2) return { text: S.NAN2[Math.min(s.flags.nan2 || 0, S.NAN2.length - 1)], scrawl: true };
  const L = s.flags.letters || ['hello'];
  return { text: S.NAN[L[L.length - 1]], scrawl: false };
}
function storyChecks() {
  if (s.act !== 1) return;
  if (s.trips >= 1) letter('first');
  if (s.flags.metHush) letter('hush');
  if (E.lvl(s, 'sprites') > 0) letter('sprites');
  if (s.best >= 5) letter('deep');
  if (s.sleeps >= 1) letter('sleep');
  if (s.best >= 8) letter('eight');
  if (s.flags.trunk) letter('trunk');
}

// ---------------------------------------------------------------- trips downstairs
let trip = null;
function keepFrac(why) {
  const k = Math.min(1, E.stat(s, 'keep'));
  if (why === 'rope') return 1;
  if (why === 'caught') return s.act === 1 ? k * 0.5 : k;
  return k;
}
function startTrip(floor) {
  if (!world) return;
  audio.init();
  const final = floor >= LAST_FLOOR;
  trip = {
    floor, oilMax: E.stat(s, 'oil') * (final ? 3 : 1), glimmer: 0, amber: 0, flares: E.stat(s, 'flares'),
    flareT: 0, hp: E.stat(s, 'hp'), hpMax: E.stat(s, 'hp'), combo: 0, comboT: 0, dark: 0, atk: 0, alt: 0, over: false, visited: new Set(), hurtT: 0,
  };
  trip.oil = trip.oilMax;
  body.classList.add('trip');
  audio.setMode('floor');
  world.setGear({ axe: s.act >= 2 && E.stat(s, 'hatchet') > 0 });
  enterFloor(floor);
}
function enterFloor(floor) {
  trip.floor = floor;
  const boss = floor >= LAST_FLOOR;
  const L = genFloor(floor, (Date.now() ^ (floor * 7919)) >>> 0, {
    pickups: E.pickupsOn(s, floor), amber: floor >= 10 ? 6 : 0, braziers: !boss && floor % 5 === 0 ? 3 : 0,
    note: S.NOTES[floor] && !s.notes[floor], arena: s.act >= 3, boss,
  });
  trip.L = L; trip.visited = new Set();
  world.buildFloor(L, s.act);
  hush.reset(L, floor, s.act, night);
  if (boss) { hush.startBoss(); log(S.BOSS, 'bad', 16); audio.roar(); }
  if (floor > s.best) s.best = floor;
  if (floor > s.cycleBest) s.cycleBest = floor;
  hint(`Floor ${floor}`, 1.8);
  if (floor >= 3 && s.act === 1 && !s.flags.metHush) { s.flags.metHush = true; setTimeout(() => trip && hint('Something is moving out there. Stay in the light.', 4), 9000); }
  if (L.braziers.length) setTimeout(() => trip && hint('The way down is shut. Light the three braziers.', 4), 2000);
  // the story moves on at certain depths
  if (s.act === 1 && floor >= 10) { endTrip('rope', true); crash1(); return; }
  if (s.act === 2 && floor >= 20) { endTrip('rope', true); crash2(); return; }
  drawMap(true);
}
function descend() {
  if (!trip.L.stairs) return;
  if (world.braziers.some((b) => !b.lit)) { hint('It won\'t open. The braziers aren\'t lit.'); audio.no(); return; }
  if (trip.floor + 1 >= LAST_FLOOR && !E.lvl(s, 'end')) { hint('Something is holding the way shut from below.'); audio.no(); return; }
  audio.step2();
  enterFloor(trip.floor + 1);
}
function endTrip(why, quiet = false) {
  if (!trip || trip.over) return;
  trip.over = true;
  const k = keepFrac(why);
  const g = trip.glimmer * k, a = Math.floor(trip.amber * k);
  E.gain(s, g); s.amber += a; s.trips++;
  if (why === 'caught') s.deaths++;
  hush.clear(); audio.burn(false);
  world.goHub(); body.classList.remove('trip'); audio.setMode('hub');
  trip = null;
  if (!quiet) {
    const lost = k < 1 ? ` (you dropped ${Math.round((1 - k) * 100)}% on the way)` : '';
    log(`Back home with ${fmt(g)} glimmer${a ? ` and ${fmt(a)} amber` : ''}${lost}.`, 'good', 8);
  }
  storyChecks(); save();
}

async function caught() {
  if (!trip || trip.over) return;
  trip.over = true;
  input.releaseLock();
  if (s.act === 1) {
    blackout(); crashEl.innerHTML = HUSH_FACE; audio.scream();
    await wait(500);
    blackout();
    await wait(1200);
    crashEl.hidden = true;
    trip.over = false; endTrip('caught', true);
    log(S.CAUGHT[Math.floor(Math.random() * S.CAUGHT.length)], 'bad', 9);
    log(`You kept ${Math.round(keepFrac('caught') * 100)}% of what you found.`, 'bad', 9);
  } else {
    flash(0.8, 1200); audio.hurt();
    trip.over = false; endTrip('caught', true);
    log('They dragged you to the rope and pushed you up it. They want you to come back.', 'bad', 9);
  }
}

// ---------------------------------------------------------------- the minimap and compass
const mm = $('minimap'), mctx = mm.getContext('2d');
function drawMap(force = false) {
  if (!trip || !E.stat(s, 'map')) { mm.hidden = true; return; }
  mm.hidden = false;
  const L = trip.L, p = world.player, [ci, cj] = toCell(L, p.x, p.z);
  let added = false;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (ci + a) * 100 + cj + b; if (!trip.visited.has(k)) { trip.visited.add(k); added = true; } }
  if (!added && !force && Math.random() > 0.2) return;
  const c = 170 / L.size;
  mctx.clearRect(0, 0, 170, 170);
  for (const k of trip.visited) { const i = Math.floor(k / 100), j = k % 100; if (i < 0 || j < 0 || i >= L.size || j >= L.size || L.g[i][j]) continue; mctx.fillStyle = s.act === 1 ? '#6a8a7a' : '#7a3a40'; mctx.fillRect(i * c, j * c, c + 0.5, c + 0.5); }
  const mark = (i, j, col, r = 3) => { if (!trip.visited.has(i * 100 + j)) return; mctx.fillStyle = col; mctx.beginPath(); mctx.arc((i + 0.5) * c, (j + 0.5) * c, r, 0, 7); mctx.fill(); };
  mark(...L.start, '#fff0c0', 4);
  if (L.stairs) mark(...L.stairs, '#9fe0c0', 4);
  mctx.fillStyle = '#ffd76a'; mctx.beginPath(); mctx.arc((p.x / 3 + L.size / 2) * c, (p.z / 3 + L.size / 2) * c, 3, 0, 7); mctx.fill();
}

// ---------------------------------------------------------------- the board
const treeEl = $('tree'), svg = $('lines'), tip = $('tip');
const UNIT_X = 128, UNIT_Y = 112;
let pan = { x: 0, y: 0 }, boardSig = '';
const curLabel = { glimmer: 'glimmer', amber: 'amber', dreams: 'dreams' };
function nodePos(n) { return [(n.x + 7) * UNIT_X, (n.y + 5.8) * UNIT_Y]; }
let panned = false;
function openBoard() {
  input.releaseLock(); $('board').hidden = false; audio.page();
  if (!panned) { panned = true; const r = $('treewrap').getBoundingClientRect(); pan = { x: r.width / 2 - 7 * UNIT_X, y: Math.min(40, r.height - 6.7 * UNIT_Y) }; }
  boardSig = ''; renderBoard();
}
function closeBoard() { $('board').hidden = true; tip.hidden = true; save(); }
function renderBoard() {
  if ($('board').hidden) return;
  $('bg').textContent = fmt(s.glimmer); $('ba').textContent = fmt(s.amber); $('bd').textContent = fmt(s.dreams);
  $('ba-w').hidden = s.act < 2 && !s.amber; $('bd-w').hidden = !s.sleeps && !s.dreams;
  const vis = NODES.filter((n) => E.nodeVisible(s, n) && (n.req.length === 0 || n.req.some((r) => E.lvl(s, r) > 0)));
  const sig = vis.map((n) => n.id + E.lvl(s, n.id) + (E.canBuy(s, n) ? 1 : 0)).join('');
  treeEl.style.transform = `translate(${pan.x}px, ${pan.y}px)`;
  if (sig === boardSig) return;
  boardSig = sig;
  let lines = '';
  for (const n of vis) for (const r of n.req) { const m = NODE[r]; if (!vis.includes(m)) continue; const [x1, y1] = nodePos(n), [x2, y2] = nodePos(m); lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${E.lvl(s, r) ? '#e04a5a' : 'rgba(0,0,0,.3)'}" stroke-width="2" stroke-dasharray="${E.lvl(s, n.id) ? '' : '4 4'}"/>`; }
  svg.innerHTML = lines;
  for (const el of [...treeEl.querySelectorAll('.nd')]) el.remove();
  for (const n of vis) {
    const el = document.createElement('div');
    const l = E.lvl(s, n.id), unlocked = E.nodeUnlocked(s, n), max = l >= n.max, cost = E.nodeCost(s, n);
    el.className = `nd ${n.cur}${!unlocked ? ' locked' : max ? ' max' : s[n.cur] < cost ? ' poor' : ''}`;
    el.dataset.id = n.id;
    const [x, y] = nodePos(n); el.style.left = x + 'px'; el.style.top = y + 'px';
    el.innerHTML = `<div class="nm">${unlocked ? n.name : '???'}</div><div class="lv">${n.max > 1 ? `${l} / ${n.max}` : l ? 'pinned' : ''}</div><div class="cs">${max ? 'done' : unlocked ? `${fmt(cost)} ${curLabel[n.cur]}` : ''}</div>`;
    treeEl.appendChild(el);
  }
}
treeEl.addEventListener('click', (e) => {
  const el = e.target.closest('.nd'); if (!el || dragMoved > 5) return;
  const id = el.dataset.id; let n = 0;
  for (let i = 0; i < (e.shiftKey ? 10 : 1); i++) if (E.buy(s, id)) n++; else break;
  if (n) { audio.buy(); applyBuy(id); boardSig = ''; renderBoard(); treeEl.querySelector(`[data-id="${id}"]`)?.classList.add('bought'); showTip(id, e); }
  else audio.no();
});
function showTip(id, e) {
  const n = NODE[id]; if (!n) return;
  const unlocked = E.nodeUnlocked(s, n);
  tip.innerHTML = unlocked ? `<b>${n.name}</b><br>${n.desc}${n.max > 1 ? `<br><small>Pinned ${E.lvl(s, id)} of ${n.max}</small>` : ''}` : '<b>???</b><br>Pin up what it hangs from first.';
  tip.hidden = false; tip.style.left = Math.min(innerWidth - 270, e.clientX + 14) + 'px'; tip.style.top = Math.min(innerHeight - 100, e.clientY + 14) + 'px';
}
treeEl.addEventListener('mousemove', (e) => { const el = e.target.closest('.nd'); if (el) showTip(el.dataset.id, e); else tip.hidden = true; });
treeEl.addEventListener('mouseleave', () => { tip.hidden = true; });
let drag = null, dragMoved = 0;
$('treewrap').addEventListener('pointerdown', (e) => { drag = { x: e.clientX - pan.x, y: e.clientY - pan.y }; dragMoved = 0; });
addEventListener('pointermove', (e) => { if (!drag) return; const nx = e.clientX - drag.x, ny = e.clientY - drag.y; dragMoved += Math.abs(nx - pan.x) + Math.abs(ny - pan.y); pan = { x: nx, y: ny }; treeEl.style.transform = `translate(${pan.x}px, ${pan.y}px)`; });
addEventListener('pointerup', () => { drag = null; });
$('boardclose').addEventListener('click', closeBoard);
function applyBuy(id) {
  if (id === 'sprites' && E.lvl(s, 'sprites') === 1) log('A moss sprite moved into the jar on the shelf. It waved.', 'good', 8);
  if (id === 'end') log('The hatch is breathing. Go down to her when you\'re ready.', 'bad', 10);
  if (id === 'map' || id === 'compass') hint('You\'ll have it next time you go down.', 2.5);
  storyChecks();
}

// ---------------------------------------------------------------- the trunk
const digits = [...document.querySelectorAll('.digits input')];
digits.forEach((d, i) => d.addEventListener('input', () => { d.value = d.value.replace(/\D/g, '').slice(-1); if (d.value && digits[i + 1]) digits[i + 1].focus(); }));
$('dialtry').addEventListener('click', () => {
  if (digits.map((d) => d.value).join('') === S.CODE) {
    $('dial').hidden = true; s.flags.trunk = true; audio.roar(); storyChecks(); save();
    setTimeout(() => paper(S.TRUNK_OPEN), 300);
  } else { audio.no(); $('dialhint').textContent = 'Click. It doesn\'t open.'; digits.forEach((d) => (d.value = '')); digits[0].focus(); }
});

// ---------------------------------------------------------------- using things
const PROMPT = {
  bed: () => (E.dreamsFor(s) > 0 ? `Sleep (+${E.dreamsFor(s)} dreams)` : 'Bed'), letter: 'Read', board: 'Look at the board', hatch: () => (E.lvl(s, 'end') ? 'Go down to her' : `Go down (floor ${E.startFloor(s)})`),
  trunk: () => (s.flags.trunk ? 'Look inside' : 'Locked'), clock: () => `It's ${clock()}`, rope: 'Climb up the rope (keep everything)', stairs: 'Go down', note: 'Read',
};
function use() {
  if (!world || modalOpen() || busy) return;
  const h = world.pickAt(2.6); if (!h) return;
  switch (h.type) {
    case 'board': openBoard(); break;
    case 'letter': { const L = currentLetter(); s.flags.unread = false; paper(L.text, L.scrawl); if (s.act === 2) s.flags.nan2 = Math.min((s.flags.nan2 || 0) + 1, S.NAN2.length - 1); break; }
    case 'bed': {
      const d = E.dreamsFor(s);
      if (!d) { hint(s.best >= 6 ? 'You\'re not tired. Go deeper first.' : 'You\'re not tired yet. (Reach floor 6.)', 3); break; }
      confirmBox(`Go to sleep? You'll forget everything pinned on the board with glimmer, and all your glimmer. You'll keep your dreams: +${d}.`, () => {
        const got = E.sleep(s); flash(1, 2500); audio.page();
        log(`You slept for a long time. You dreamed ${got} dreams. The board is bare again.`, 'good', 10);
        if (s.sleeps === 1) log('The board has a new corner for dreams.', 'good', 10);
        storyChecks(); save();
      });
      break;
    }
    case 'hatch': startTrip(E.lvl(s, 'end') && s.act >= 3 ? LAST_FLOOR : E.startFloor(s)); break;
    case 'trunk':
      if (s.flags.trunk) paper(S.TRUNK_OPEN);
      else { $('dialhint').textContent = S.TRUNK_HINT; digits.forEach((d) => (d.value = '')); openModal('dial'); setTimeout(() => digits[0].focus(), 50); }
      break;
    case 'clock': hint(`It's ${clock()}${night ? '. You should be asleep.' : '.'}`, 3); break;
    case 'rope': endTrip('rope'); break;
    case 'stairs': descend(); break;
    case 'note': { const f = trip.floor; s.notes[f] = 1; world.noteMesh.visible = false; paper(S.NOTES[f], f >= 10); break; }
  }
}
function attack() {
  if (!trip || s.act < 2 || !E.stat(s, 'hatchet') || trip.atk > 0) return false;
  trip.atk = 0.42;
  const n = hush.swing(30 * E.stat(s, 'dmg'));
  audio.swing(); if (n) audio.squelch();
  world.camera.rotation.z = 0.06;
  world.swingAnim();
  return true;
}
function fire() {
  if (!trip || s.act < 2 || !E.stat(s, 'flaregun') || trip.alt > 0) return;
  trip.alt = 1.1; hush.fire(60 * E.stat(s, 'dmg')); audio.flare();
}
function lightFlare() {
  if (!trip || trip.flares <= 0) { if (trip) hint('No flares left.'); return; }
  trip.flares--; trip.flareT = 8; hush.scatter(8); audio.flare(); flash(0.5, 1500);
}

// pointer: first click captures the mouse; after that, left click swings (later) or uses
const canvas = $('view');
addEventListener('pointerdown', (e) => {
  if (e.target !== canvas && !(e.target.id === 'touch' && e.pointerType === 'mouse')) return;
  audio.init();
  if (e.button !== 0 || busy || modalOpen()) return;
  if (!input.locked && !input.lockFailed && input.device !== 'touch') return; // this click is for capturing
  if (!attack()) use();
});

// ---------------------------------------------------------------- crashes
const crashEl = $('crash');
let busy = false;
function crashWindow(title, msg, buttons) {
  crashEl.className = ''; crashEl.hidden = false;
  crashEl.innerHTML = `<div class="win"><div class="tb">${title}</div><div class="body"><div class="ico">✕</div><div>${msg}</div></div><div class="btns">${buttons.map((b, i) => `<button data-i="${i}">${b}</button>`).join('')}</div></div>`;
  return new Promise((res) => { crashEl.onclick = (e) => { const b = e.target.closest('button'); if (b) { crashEl.onclick = null; res(+b.dataset.i); } }; });
}
function blackout(cls = 'black') { crashEl.hidden = false; crashEl.className = cls; crashEl.innerHTML = ''; }
const HUSH_FACE = (() => {
  let teeth = '';
  for (let i = 0; i < 14; i++) { const x = 112 + i * 12.5, h = 18 + (i % 3) * 7; teeth += `<path d="M${x} 232 l6 ${h} l6 -${h}z" fill="#fff6e0"/><path d="M${x} 318 l6 -${h - 4} l6 ${h - 4}z" fill="#fff6e0"/>`; }
  let fuzz = ''; for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; fuzz += `<circle cx="${200 + Math.cos(a) * 165}" cy="${210 + Math.sin(a) * 160}" r="${26 + (i % 4) * 6}" fill="#2a2430"/>`; }
  const btn = (cx) => `<circle cx="${cx}" cy="160" r="38" fill="#f4f0e8" stroke="#c8c0b0" stroke-width="4"/>${[[-10, -10], [10, -10], [-10, 10], [10, 10]].map(([a, b]) => `<circle cx="${cx + a}" cy="${160 + b}" r="5" fill="#0a0505"/>`).join('')}<path d="M${cx - 14} 146 L${cx + 14} 174 M${cx + 14} 146 L${cx - 14} 174" stroke="#3a2a2a" stroke-width="3"/>`;
  return `<svg class="scare" viewBox="0 0 400 400">${fuzz}<circle cx="200" cy="210" r="165" fill="#2a2430"/>${btn(140)}${btn(260)}` +
    `<path d="M100 228 Q200 214 300 228 Q312 280 290 330 Q200 350 110 330 Q88 280 100 228z" fill="#5a0008"/>${teeth}` +
    `<path d="M100 228 l-12 -8 M300 228 l12 -8 M110 330 l-10 8 M290 330 l10 8" stroke="#e8e0d0" stroke-width="3"/>` +
    `<path d="M160 340 q4 30 0 52 q-4 -22 0 -52z M236 342 q5 34 0 50 q-5 -16 0 -50z" fill="#8a0010"/></svg>`;
})();

function darkLines(lines, then, gap = 2000) {
  const d = $('dark'), dl = $('darklog'); d.classList.remove('gone'); dl.innerHTML = '';
  for (const b of d.querySelectorAll('.big')) b.remove();
  lines.forEach((t, i) => setTimeout(() => { const p = document.createElement('p'); p.textContent = S.fill(t); dl.appendChild(p); }, 500 + i * gap));
  setTimeout(then, 500 + lines.length * gap);
}
function darkButton(text, fn) { const b = document.createElement('button'); b.className = 'big'; b.textContent = text; b.onclick = () => { b.remove(); $('dark').classList.add('gone'); fn(); }; $('dark').appendChild(b); }

async function crash1() {
  busy = true; input.releaseLock(); input.enabled = false; audio.silence(60);
  await wait(1200);
  const pick = await crashWindow(S.TITLE, `<b>${S.CRASH}</b><br><br>If you close the program, you might lose information.`, ['Close the program', 'Wait for the program to respond']);
  if (pick === 1) { crashEl.querySelector('.tb').textContent = `${S.TITLE} (Not Responding)`; await wait(2600); }
  blackout('black glitch'); audio.glitch();
  await wait(900);
  blackout(); crashEl.innerHTML = HUSH_FACE; audio.scream();
  await wait(450);
  blackout();
  s.act = 2; s.flags.nan2 = 0; save();
  await wait(1800);
  crashEl.hidden = true;
  darkLines(S.AFTER_CRASH, () => darkButton('Get up', () => { applyAct(); busy = false; input.enabled = true; log(S.ACT2, 'bad', 14); audio.setMode('hub'); save(); }), 2300);
}
async function crash2() {
  busy = true; input.releaseLock(); input.enabled = false; audio.silence(60);
  flash(1, 1600); audio.roar();
  await wait(1400);
  await crashWindow(S.TITLE, `<b>${S.CRASH2}</b><br><br>A problem caused the program to stop working correctly. Please close the program.`, ['Close program']);
  blackout('black glitch'); audio.glitch();
  await wait(1500);
  s.act = 3; save();
  crashEl.hidden = true;
  darkLines(S.ACT3, () => darkButton('Light the lantern', () => { applyAct(); busy = false; input.enabled = true; startTrip(20); save(); }), 2400);
}
function ending() {
  busy = true; input.releaseLock(); s.flags.ended = true;
  setTimeout(() => { if (trip) { trip.over = false; endTrip('rope', true); } save(); }, 100);
  const el = $('ending'); el.hidden = false; el.innerHTML = '';
  S.ENDING.forEach((line, i) => setTimeout(() => { const p = document.createElement('p'); p.textContent = S.fill(line); el.appendChild(p); }, 2000 + i * 4200));
  setTimeout(() => {
    const p = document.createElement('p'); p.className = 'small';
    const h = Math.floor(s.playTime / 3600), m = Math.floor((s.playTime % 3600) / 60);
    p.textContent = `You spent ${h ? h + 'h ' : ''}${m}m in the Mossbottom, starting ${s.firstDate}. ${s.trips} trips down. ${fmt(s.kills)} Hushes set free.`;
    el.appendChild(p);
    const b = document.createElement('button'); b.className = 'big'; b.textContent = 'Stay a while';
    b.onclick = () => { el.hidden = true; busy = false; input.enabled = true; };
    el.appendChild(b);
  }, 2000 + S.ENDING.length * 4200 + 1000);
}

function applyAct() {
  body.classList.toggle('act1', s.act === 1); body.classList.toggle('act2', s.act === 2); body.classList.toggle('act3', s.act >= 3);
  world?.setAct(s.act); audio.act = s.act;
  world?.setSky(night);
}

// ---------------------------------------------------------------- settings
$('settingsbtn').addEventListener('click', () => { $('sens').value = prefs.sens; $('vol').value = prefs.vol; $('quality').value = prefs.quality; $('wipe').textContent = s.act === 1 ? 'Start over completely' : 'Forget everything'; openModal('settings'); });
$('sens').addEventListener('input', (e) => { prefs.sens = +e.target.value; savePrefs(); });
$('vol').addEventListener('input', (e) => { prefs.vol = +e.target.value; audio.setVolume(prefs.vol); savePrefs(); });
$('quality').addEventListener('change', (e) => { prefs.quality = e.target.value; savePrefs(); hint('Takes effect next time the game opens.', 3); });
$('wipe').addEventListener('click', () => { $('settings').hidden = true; confirmBox(s.act === 1 ? 'Start again from the very beginning? Everything will be gone.' : 'Forget everything? You can. She won\'t.', () => { saveBlocked = true; store.del(KEY); location.reload(); }); });
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !$('board').hidden) closeBoard();
  if (e.code === 'Tab') e.preventDefault();
});

// ---------------------------------------------------------------- every frame
let saveT = 10, uiT = 0, promptT = 0, nightT = 30, chatT = 40, heartT = 0, dripT = 3, burning = false;
function frame(dt) {
  E.tick(s, dt);
  if (busy || !world) return;
  const k = input.consume(dt);
  const p = world.player;
  const paused = modalOpen();
  if (!paused) {
    p.yaw -= k.lookX * prefs.sens; p.pitch = Math.max(-1.4, Math.min(1.4, p.pitch - k.lookY * prefs.sens));
    let speed = trip ? E.stat(s, 'speed') : 2.6;
    if (k.sprint) speed *= 1.35;
    if (trip && trip.dark > 0) speed *= 0.6;
    const moved = world.move(dt, k.x, k.y, speed);
    if (moved && Math.floor(p.bob / Math.PI) !== Math.floor((p.bob - moved * 2.6) / Math.PI)) audio.step2();
    for (const ev of k.events) {
      if (ev === 'use') use();
      if (ev === 'flash') lightFlare();
      if (ev === 'throw') fire();
    }
  }
  if (trip && !trip.over && !paused) tripFrame(dt, k);
  world.update(dt);
  audio.tick(night);
  // what you're looking at
  if ((promptT -= dt) <= 0) {
    promptT = 0.12;
    const h = paused ? null : world.pickAt(2.6);
    const pr = h ? PROMPT[h.type] : '';
    $('prompt').textContent = typeof pr === 'function' ? pr() : pr || '';
    $('crosshair').classList.toggle('hot', !!h);
    $('clicktolook').hidden = input.locked || input.lockFailed || input.device === 'touch' || paused || !input.enabled;
  }
  // upstairs numbers
  if ((uiT -= dt) <= 0) {
    uiT = 0.2;
    $('bar').hidden = !!trip;
    $('trip').hidden = !trip;
    $('glimmer').textContent = fmt(s.glimmer);
    const ir = E.idleRate(s); $('gps').textContent = ir ? `+${fmt(ir)}/s` : '';
    $('r-amber').hidden = s.act < 2 && !s.amber; $('amber').textContent = fmt(s.amber);
    $('r-dreams').hidden = !s.sleeps && !s.dreams; $('dreams').textContent = fmt(s.dreams);
    renderBoard();
  }
  // the real clock
  if ((nightT -= dt) <= 0) {
    nightT = 30; world.drawClock();
    const n = isNight(); if (n !== night) { night = n; world.setSky(n); }
    if (n && !s.seen['night' + new Date().toDateString()]) { s.seen['night' + new Date().toDateString()] = 1; log(S.nightText(s.act), 'bad', 10); }
  }
  // the sprites
  if (!trip && (chatT -= dt) <= 0) { chatT = 35 + Math.random() * 40; if (E.lvl(s, 'sprites') || s.sleeps) { const L = s.act === 1 ? S.SPRITE_LINES : S.SPRITE_LINES_2; log(L[Math.floor(Math.random() * L.length)], '', 6); audio.giggle(); } }
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').classList.remove('show');
  if ((saveT -= dt) <= 0) { saveT = 10; save(); }
}

function tripFrame(dt, k) {
  const t = trip;
  t.atk -= dt; t.alt -= dt; t.flareT -= dt; t.comboT -= dt;
  if (t.comboT <= 0) t.combo = 0;
  // the lantern
  const boss = t.floor >= LAST_FLOOR;
  t.oil = DEV.infinite ? t.oilMax : Math.max(0, t.oil - dt);
  const frac = t.oil / t.oilMax;
  const light = t.oil > 0 ? world.setLantern(E.stat(s, 'radius'), frac, frac < 0.15 ? 0.4 : 0) : world.setLantern(E.stat(s, 'radius'), 0);
  if (t.oil <= 0) {
    t.dark += dt;
    if (t.dark > 5) { log(S.BLACKOUT, 'bad', 8); endTrip('blackout'); return; }
  }
  // picking things up
  for (const it of world.collect(E.stat(s, 'magnet'))) {
    if (it.kind === 'glimmer') { t.glimmer += E.glimmerValue(s, t.floor); t.combo++; t.comboT = 1.2; audio.pick(t.combo); }
    else { t.amber += E.amberValue(s, t.floor); audio.amber(); }
  }
  // braziers
  for (const b of world.braziers) if (!b.lit && Math.hypot(b.x - world.player.x, b.z - world.player.z) < 1.4 && t.oil > 3) {
    b.lit = true; b.fire.visible = true; b.light.intensity = 6; t.oil -= 3; audio.flare();
    const left = world.braziers.filter((x) => !x.lit).length;
    hint(left ? `${left} more` : 'Something below opens.', 2);
    if (!left && world.stairsRing) world.stairsRing.material.color.set(0x9fe0c0);
  }
  // the things in the dark
  const fighting = s.act >= 2;
  const holding = input.held && fighting && E.stat(s, 'hatchet');
  if (holding) attack();
  const burn = fighting ? E.stat(s, 'burn') : 0;
  const ev = hush.update(dt, { light: t.oil > 0 ? light : 0, oilFrac: frac, flare: t.flareT, burn, burnR: E.stat(s, 'burnR') * 0.9, dmg: E.stat(s, 'dmg'), armour: E.stat(s, 'armour'), fireflies: fighting ? E.stat(s, 'fireflies') : 0, thorns: 0 });
  const burningNow = burn > 0 && hush.list.some((e) => Math.hypot(e.x - world.player.x, e.z - world.player.z) < light * E.stat(s, 'burnR') * 0.9);
  if (burningNow !== burning) { burning = burningNow; audio.burn(burning); }
  for (const kd of ev.kills) {
    s.kills++; audio.squelch();
    if (kd.boss) { ending(); return; }
    const a = Math.max(1, Math.round(E.amberValue(s, Math.max(10, t.floor)) * 0.6));
    t.amber += a;
    t.oil = Math.min(t.oilMax, t.oil + E.stat(s, 'thirst'));
  }
  if (ev.hurt > 0) { t.hp -= ev.hurt; t.hurtT = 0.35; audio.hurt(); world.camera.rotation.z = (Math.random() - 0.5) * 0.1; }
  t.hp = Math.min(t.hpMax, t.hp + E.stat(s, 'regen') * dt);
  t.hurtT -= dt;
  if (ev.caught || t.hp <= 0) { caught(); return; }
  // heartbeat when they're close
  if (ev.near < 6 && (heartT -= dt) <= 0) { heartT = 0.4 + ev.near * 0.12; audio.heart(Math.min(1, 1.6 - ev.near / 5)); }
  if ((dripT -= dt) <= 0) { dripT = 1 + Math.random() * 4; audio.drip(); }
  $('dim').style.opacity = t.hurtT > 0 ? 0.8 : s.act === 1 && ev.near < 3 ? (3 - ev.near) / 4 : t.oil <= 0 ? 0.6 : 0;
  // boss taunts
  if (boss && Math.random() < dt / 9) log(`"${S.BOSS_TAUNTS[Math.floor(Math.random() * S.BOSS_TAUNTS.length)]}"`, 'bad', 6);
  // hud
  $('floor').textContent = `Floor ${t.floor}`;
  $('flares').textContent = t.flares ? `${t.flares} flare${t.flares > 1 ? 's' : ''} (F)` : '';
  $('oilbar').style.width = frac * 100 + '%'; $('oiltxt').textContent = `${Math.ceil(t.oil)}s of oil`;
  $('oilbar').parentElement.classList.toggle('low', frac < 0.2);
  $('hpwrap').hidden = s.act < 2; $('hpbar').style.width = Math.max(0, t.hp / t.hpMax) * 100 + '%';
  $('tg').textContent = fmt(t.glimmer); $('ta-wrap').hidden = !t.amber; $('ta').textContent = fmt(t.amber);
  drawMap();
  const cp = $('compass');
  cp.hidden = !E.stat(s, 'compass') || !world.stairsPos;
  if (!cp.hidden) { const dx = world.stairsPos.x - world.player.x, dz = world.stairsPos.z - world.player.z; const a = Math.atan2(-dx, -dz) - world.player.yaw; cp.firstElementChild.style.transform = `rotate(${-a}rad)`; }
  void k;
}

// ---------------------------------------------------------------- time away
let hiddenAt = 0, last = performance.now();
function cameBack(secs) {
  if (secs < 5) return;
  const got = E.offline(s, secs);
  if (secs >= 60 && got > 0) log(S.awayText(s.act, secs, fmt(got)), s.act === 1 ? 'nan' : 'bad', 14);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); save(); }
  else if (hiddenAt) { cameBack((Date.now() - hiddenAt) / 1000); hiddenAt = 0; last = performance.now(); }
});
addEventListener('pagehide', save);

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  try { frame(dt); } catch (e) { console.error(e); }
}
function boot() {
  applyAct();
  if (s.flags.pending) { E.gain(s, s.flags.pending.g || 0); s.amber += Math.floor(s.flags.pending.a || 0); delete s.flags.pending; log('You must have dozed off down there. You woke up in bed, holding some of what you found.', 'bad', 9); }
  const away = (Date.now() - (s.lastSeen || Date.now())) / 1000;
  if (!world) { darkLines(['Something is wrong with your eyes.', 'This game needs WebGL, which this browser has turned off.'], () => {}); return; }
  world.goHub(); world.setSky(night);
  if (!s.seen.intro) {
    darkLines(S.INTRO, () => darkButton('Go inside', () => { s.seen.intro = 1; input.enabled = true; audio.init(); audio.setMode('hub'); hint('Click to look around · WASD to walk · E to use', 6); save(); }), 2300);
  } else {
    $('dark').classList.add('gone'); input.enabled = true;
    if (s.act === 1 && s.best >= 10) setTimeout(crash1, 1000);
    if (s.flags.unread) log('There\'s a letter on the table.', 'nan', 7);
  }
  cameBack(away);
  storyChecks();
  requestAnimationFrame(loop);
}
boot();
addEventListener('pointerdown', () => audio.init(), { once: true });

// for testing
window.__game = {
  dev(bright = true, infinite = true) { DEV.infinite = infinite; if (world) world.bright = bright; },
  get s() { return s; }, E, get world() { return world; }, hush, audio, get trip() { return trip; },
  give(g = 1e6, a = 0, d = 0) { E.gain(s, g); s.amber += a; s.dreams += d; },
  startTrip, enterFloor, endTrip, use, openBoard, closeBoard, crash1, crash2, save, toWorld,
};
