// Bright Side Clinic: the clinic, the town, the plan on the wall.
import './style.css';
import * as THREE from 'three';
import * as E from './econ.js';
import { NODES, NODE, ITEMS, CUR, TOWNS, pick } from './data.js';
import * as S from './story.js';
import { fmt, fmtTime, clock } from './num.js';
import { Input, isTouchDevice } from './input.js';
import { World, itemModel, posterTex, canvasTex, TIER, basic } from './world.js';
import { Person, Threat, NAMES } from './people.js';
import { Audio } from './audio.js';

const $ = (id) => document.getElementById(id);
const body = document.body;

// ---------------------------------------------------------------- saving
const KEY = 'brightside-save', PREFS = 'brightside-prefs';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
function load() {
  const base = E.newState();
  try {
    const d = JSON.parse(store.get(KEY)); if (!d) return base;
    const s = { ...base, ...d, up: d.up || {}, flags: d.flags || {}, seen: d.seen || {} };
    s.machines = base.machines.map((m, i) => ({ ...m, ...(d.machines?.[i] || {}) }));
    return s;
  } catch { return base; }
}
let s = load();
const prefs = (() => { const p = { sens: 1, vol: 0.9, quality: isTouchDevice() ? 'low' : 'high' }; try { Object.assign(p, JSON.parse(store.get(PREFS) || '{}')); } catch { /* ignore */ } return p; })();
const savePrefs = () => store.set(PREFS, JSON.stringify(prefs));
let saveBlocked = false;
function save() {
  if (saveBlocked) return;
  s.lastSeen = Date.now();
  s.carryBody = carryBody ? { id: carryBody.id, name: carryBody.name, seed: carryBody.seed } : null;
  const ok = store.set(KEY, JSON.stringify(s));
  $('savetxt').textContent = ok ? `Last saved ${clock()}.` : 'This browser won\'t let it save.';
}

// ---------------------------------------------------------------- little page helpers
function log(text, cls = '', ttl = 9) {
  const el = $('log'), last = el.lastElementChild;
  if (last && last.dataset.text === text && !last.classList.contains('fade')) { const n = (+last.dataset.n || 1) + 1; last.dataset.n = n; last.textContent = `${text} (×${n})`; return; }
  const p = document.createElement('p'); p.dataset.text = text;
  p.textContent = text; if (cls) p.className = cls; el.appendChild(p);
  while (el.children.length > 5) el.firstChild.remove();
  setTimeout(() => p.classList.add('fade'), ttl * 1000); setTimeout(() => p.remove(), ttl * 1000 + 1600);
}
let lastSay = '';
const say = (t, who) => { if (t === lastSay) return; lastSay = t; log(S.fill(t, { name: who, town: TOWNS[Math.min(s.town, 3)] }), 'say', 8); };
let hintT = 0;
function hint(text, sec = 3) { const h = $('hint'); h.textContent = text; h.classList.add('show'); hintT = sec; }
function flash(color = '#fff', op = 1, ms = 600) { const f = $('flash'); f.style.background = color; f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = `opacity ${ms}ms`; f.style.opacity = 0; })); }
const modalOpen = () => [...document.querySelectorAll('.modal')].some((m) => !m.hidden) || !$('board').hidden || !$('ending').hidden || busy;
function openModal(id) { $(id).hidden = false; input.releaseLock(); }
for (const m of document.querySelectorAll('.modal')) for (const c of m.querySelectorAll('.close')) c.addEventListener('click', () => { m.hidden = true; audio.page(); });
function confirmBox(text, yes) { $('confirmtext').textContent = text; $('confirmyes').onclick = () => { $('confirm').hidden = true; yes(); }; openModal('confirm'); }
let busy = false, darkTimers = [];
function darkLines(lines, then, gap = 2300) {
  const d = $('dark'), dl = $('darklog'); d.classList.remove('gone'); dl.innerHTML = '';
  for (const b of d.querySelectorAll('.big')) b.remove();
  const ctx = { town: TOWNS[Math.min(s.town, 3)] };
  darkTimers.forEach(clearTimeout);
  darkTimers = lines.map((t, i) => setTimeout(() => { const p = document.createElement('p'); p.textContent = S.fill(t, ctx); dl.appendChild(p); }, 500 + i * gap));
  darkTimers.push(setTimeout(then, 500 + lines.length * gap));
}
function darkButton(text, fn) { const b = document.createElement('button'); b.className = 'big'; b.textContent = text; b.onclick = () => { b.remove(); $('dark').classList.add('gone'); fn(); }; $('dark').appendChild(b); }

// ---------------------------------------------------------------- the world
const audio = new Audio(); audio.setVolume(prefs.vol);
const input = new Input($('view'), $('touch'));
input.ignore += ', #board, #settingsbtn, #planbtn, #log, #side';
let world = null;
try { world = new World($('view'), prefs.quality); } catch (e) { console.error(e); }
const DEV = /[?&]dev\b/.test(location.search);
addEventListener('resize', () => world?.resize());
const isNight = () => { const h = new Date().getHours(); return h >= 22 || h < 6; };
let night = isNight();

let people = [], threat = null, carryBody = null;
const byId = new Map();
function addPerson(o) { const p = new Person(world, o); people.push(p); byId.set(p.id, p); return p; }
function dropPerson(p) { p.remove(); byId.delete(p.id); people = people.filter((q) => q !== p); if (p.seat) { p.seat.taken = null; p.seat = null; } }
const who = (p) => ({ id: p.id, name: p.name, seed: p.seed });

function buildWorld() {
  world.build(Math.min(s.town, 3));
  people = []; byId.clear();
  threat = new Threat(world);
  if (s.carryBody) { carryBody = addPerson({ ...s.carryBody, x: 0, z: -10 }); carryBody.makeDead(); carryBody.state = 'carried'; carryBody.g.visible = false; }
  else carryBody = null;
  world.agents = people;
  world.setTownName(TOWNS[Math.min(s.town, 3)]);
  posterAct = 0; decaySig = '';
  world.setNight(night, s.act);
  world.bright = DEV;
}

// fields the people walk along
let pField = null, pCell = '', pFieldT = 0;
const ctx = {
  playerField() { return pField; },
  exitField() { return world.field('exit', world.exit); },
  clearTo(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.3); for (let k = 1; k < n; k++) if (!world.free(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n)) return false; return true; },
  flee: 1, locks: 0, hunt: 1,
};
const goTo = (p, name, goal, arrive) => { p.state = 'goto'; p.goal = { f: world.field(name, [goal]), arrive }; };

// ---------------------------------------------------------------- chairs and what's in them
const mach = (i) => world.machines[i];
const personIn = (m) => (m.cur && m.cur.who) || m.hop.find((h) => h.who) || m.body;
const itemsWaiting = (m) => m.hop.filter((h) => !h.who).length;
const heading = (i) => people.some((p) => p.machine === i && p.state === 'goto');
function seatPerson(p, i) {
  const m = s.machines[i], w = mach(i);
  if (m.cur && !m.cur.who) { m.hop.unshift({ k: m.cur.k }); m.cur = null; }
  m.hop.unshift({ k: s.act >= 3 ? 'deep' : 'person', who: who(p) });
  if (p.seat) { p.seat.taken = null; p.seat = null; }
  p.state = 'seated'; p.machine = i;
  p.sitAt(w.sit.x, w.sit.z, w.sit.yaw, w.sitY, 'strap');
  audio.whirr();
}
// make sure everyone who should be in a chair is sitting in it (after loading, or time away)
function syncChairs() {
  for (let i = 0; i < E.MAX_CHAIRS; i++) {
    const m = s.machines[i], w = mach(i);
    const wh = personIn(m); if (!wh) continue;
    const id = wh.who ? wh.who.id : wh.id;
    if (byId.has(id)) continue;
    const info = wh.who || wh;
    const p = addPerson({ id: info.id || 'b' + i + Date.now(), name: info.name, seed: info.seed, x: w.x, z: w.z });
    p.machine = i;
    if (m.body) { p.makeDead(); p.state = 'body'; m.body = { ...info, id: p.id }; } else p.state = 'seated';
    p.sitAt(w.sit.x, w.sit.z, w.sit.yaw, w.sitY, 'strap');
  }
}
function tierColor(t) { return t.soul > 0 ? TIER.soul : t.joy > 0 ? TIER.joy : TIER.sp; }
let humNear = 99;
function drawChairs(dt) {
  const n = E.chairs(s), cap = E.stat(s, 'tank');
  humNear = 99;
  for (let i = 0; i < E.MAX_CHAIRS; i++) {
    const m = s.machines[i], w = mach(i), on = i < n;
    w.liquid.scale.y = Math.max(0.001, Math.min(1, m.tank.n / cap)); w.liquid.position.y = 0.19 + w.liquid.scale.y * 0.5;
    w.liquid.material.color.set(tierColor(m.tank));
    const working = on && m.cur && m.tank.n < cap;
    w.lamp.material.color.set(!on ? 0x333333 : m.body ? 0x8a0010 : m.tank.n >= cap ? 0xffc040 : working ? 0x60e070 : 0x9aa0a0);
    w.dial.rotation.z += working ? dt * 3 : 0;
    w.bulbs.forEach((b, k) => b.material.color.set(working && Math.floor(world.time * 6 + k) % 5 === 0 ? (m.cur.who ? 0xff8ab0 : 0xffe080) : 0x777777));
    // the dome comes down over whoever is sitting there
    const want = m.cur?.who || m.body ? 1.4 : 1.62;
    w.dome.position.y += (want - w.dome.position.y) * Math.min(1, dt * 2.5);
    w.rod.scale.y = Math.max(0.01, 1.95 - (w.dome.position.y + 0.21));
    w.bubbles.forEach((b, k) => { const top = 0.19 + w.liquid.scale.y; b.visible = working && top > 0.32; if (b.visible) { b.position.y = 0.25 + ((world.time * 0.5 + k * 0.23) % 1) * (top - 0.28); } });
    if (working) humNear = Math.min(humNear, Math.hypot(w.x - world.player.x, w.z - world.player.z));
    w.straps.visible = s.act >= 2 && (E.lvl(s, 'straps') > 0 || s.act >= 3);
    // the thing being worked on sits on the seat
    const key = on && m.cur && !m.cur.who ? m.cur.k : '';
    if (w.shown !== key) {
      while (w.seatSpot.children.length) w.seatSpot.remove(w.seatSpot.children[0]);
      if (key) { const it = itemModel(key); it.scale.setScalar(1.7); w.seatSpot.add(it); }
      w.shown = key;
    }
    if (key && w.seatSpot.children[0]) { const it = w.seatSpot.children[0], f = m.cur.t / m.cur.dur; it.rotation.y += dt * (1 + f * 4); it.scale.setScalar(1.7 * (1 - f * 0.35)); it.position.x = Math.sin(world.time * 40) * 0.004 * f; }
  }
}

// ---------------------------------------------------------------- things to pick up
const spawnT = { flower: 0, toy: 0, shroom: 0, musicbox: 0 };
const CAPS = { flower: 16, toy: 7, shroom: 7, musicbox: 1.2 };
const RATE = { flower: 3, toy: 7, shroom: 9, musicbox: 70 };
function spawnItems(dt) {
  const sp = E.stat(s, 'spawn'), rs = E.stat(s, 'respawn');
  for (const k of Object.keys(spawnT)) {
    const have = world.items.filter((it) => it.kind === k).length;
    if (have >= Math.floor(CAPS[k] * sp)) continue;
    if ((spawnT[k] += dt * rs) >= RATE[k]) { spawnT[k] = 0; world.spawnItem(k); }
  }
}
const bag = () => E.stat(s, 'bag');
function carryText() {
  if (carryBody) return `Carrying ${carryBody.name}`;
  if (!s.carry.length) return '';
  const c = {}; for (const k of s.carry) c[k] = (c[k] || 0) + 1;
  return `${s.carry.length}/${bag()} · ` + Object.entries(c).map(([k, v]) => `${ITEMS[k].name}${v > 1 ? ' ×' + v : ''}`).join(', ');
}

// ---------------------------------------------------------------- the board
const treeEl = $('tree'), svg = $('lines'), tip = $('tip'), wrap = $('treewrap');
const UNIT_X = 124, UNIT_Y = 104;
let pan = { x: 0, y: 0, z: 1 }, boardSig = '', panAct = 0, selected = null, lastPtr = 'mouse';
function nodePos(n) { return [(n.x + 7) * UNIT_X, (-n.y + 0.8) * UNIT_Y]; }
const applyPan = () => { treeEl.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${pan.z})`; };
function centreBoard() {
  const r = wrap.getBoundingClientRect(), cx = s.act === 1 ? 0.5 : s.act === 2 ? 5 : 9;
  pan.z = r.width < 560 ? 0.72 : r.width < 900 ? 0.85 : 1;
  pan.x = r.width / 2 - (cx + 7) * UNIT_X * pan.z; pan.y = 40 * pan.z; applyPan();
}
function openBoard() {
  input.releaseLock(); $('board').hidden = false; audio.page();
  if (panAct !== s.act) { panAct = s.act; centreBoard(); }
  $('boardclose').textContent = input.device === 'touch' ? 'Back' : 'Back (Esc)';
  $('boardfoot').textContent = input.device === 'touch' ? 'Tap a card to see it, then Buy. Drag to look around, pinch to zoom.' : 'Click a card to buy it. Shift-click for up to ten. Drag to look around, scroll to zoom.';
  boardSig = ''; renderBoard();
}
function closeBoard() { $('board').hidden = true; tip.hidden = true; $('detail').hidden = true; selected = null; save(); }
function renderBoard() {
  if ($('board').hidden) return;
  $('bw-sp').textContent = fmt(s.sparkle); $('bw-joy').textContent = fmt(s.joy); $('bw-soul').textContent = fmt(s.soul); $('bw-fi').textContent = fmt(s.findings);
  $('bw-joyw').hidden = s.act < 2; $('bw-soulw').hidden = s.act < 3; $('bw-fiw').hidden = !s.moves && !s.findings;
  const vis = NODES.filter((n) => E.nodeVisible(s, n) && (n.req.length === 0 || n.req.some((r) => E.lvl(s, r) > 0)));
  const sig = s.act + vis.map((n) => n.id + E.lvl(s, n.id) + (E.canBuy(s, n) ? 1 : 0)).join('') + selected;
  if (selected) showDetail(selected);
  if (sig === boardSig) return;
  boardSig = sig;
  let lines = '';
  for (const n of vis) for (const r of n.req) { const m = NODE[r]; if (!vis.includes(m)) continue; const [x1, y1] = nodePos(n), [x2, y2] = nodePos(m); lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${E.lvl(s, r) ? '#e0607a' : 'rgba(0,0,0,.25)'}" stroke-width="2.5" stroke-dasharray="${E.lvl(s, n.id) ? '' : '5 5'}"/>`; }
  svg.innerHTML = lines;
  for (const el of [...treeEl.querySelectorAll('.nd')]) el.remove();
  for (const n of vis) {
    const el = document.createElement('div');
    const l = E.lvl(s, n.id), unlocked = E.nodeUnlocked(s, n), max = l >= n.max, cost = E.nodeCost(s, n);
    el.className = `nd ${n.cur}${!unlocked ? ' locked' : max ? ' max' : s[n.cur] < cost ? ' poor' : ' ready'}${n.keep && n.cur !== 'findings' ? ' gate' : ''}${selected === n.id ? ' sel' : ''}`;
    el.dataset.id = n.id;
    const [x, y] = nodePos(n); el.style.left = x + 'px'; el.style.top = y + 'px';
    el.innerHTML = `<div class="nm">${unlocked ? pick(n.name, s.act) : '???'}</div><div class="lv">${n.max > 1 ? `${l} / ${n.max}` : l ? 'done' : ''}</div><div class="cs">${max ? '✓' : unlocked ? `${fmt(cost)} ${CUR[n.cur]}` : ''}</div>`;
    treeEl.appendChild(el);
  }
}
function buyNode(id, times = 1) {
  let n = 0;
  for (let i = 0; i < times; i++) if (E.buy(s, id)) n++; else break;
  if (n) { audio.buy(); applyBuy(id); boardSig = ''; renderBoard(); treeEl.querySelector(`[data-id="${id}"]`)?.classList.add('bought'); }
  else audio.no();
  return n;
}
treeEl.addEventListener('click', (e) => {
  const el = e.target.closest('.nd'); if (!el || dragMoved > 10) return;
  const id = el.dataset.id;
  if (lastPtr !== 'mouse') { selected = id; boardSig = ''; renderBoard(); audio.page(); return; }
  if (buyNode(id, e.shiftKey ? 10 : 1)) showTip(id, e);
});
function tipHtml(id) {
  const n = NODE[id], unlocked = E.nodeUnlocked(s, n);
  return unlocked ? `<b>${pick(n.name, s.act)}</b><br>${pick(n.desc, s.act)}${n.max > 1 ? `<br><small>${E.lvl(s, id)} of ${n.max}</small>` : ''}${n.keep ? '<br><small>Kept when the clinic moves.</small>' : ''}` : '<b>???</b><br>Buy what it hangs from first.';
}
function showTip(id, e) {
  if (!NODE[id] || lastPtr !== 'mouse') return;
  tip.innerHTML = tipHtml(id);
  tip.hidden = false; tip.style.left = Math.min(innerWidth - 270, e.clientX + 14) + 'px'; tip.style.top = Math.min(innerHeight - 110, e.clientY + 14) + 'px';
}
function showDetail(id) {
  const n = NODE[id], d = $('detail'); if (!n) return;
  const unlocked = E.nodeUnlocked(s, n), l = E.lvl(s, id), max = l >= n.max, cost = E.nodeCost(s, n);
  $('dtext').innerHTML = tipHtml(id) + (unlocked && !max ? `<br><span class="cost">${fmt(cost)} ${CUR[n.cur]}</span>` : '');
  $('dbuy').disabled = !unlocked || max || !E.canBuy(s, n); $('dbuy').textContent = max ? 'Done' : 'Buy';
  $('dbuy10').hidden = n.max <= 1 || max; $('dbuy10').disabled = !E.canBuy(s, n);
  d.hidden = false;
}
$('dbuy').addEventListener('click', () => { if (selected) buyNode(selected, 1); });
$('dbuy10').addEventListener('click', () => { if (selected) buyNode(selected, 10); });
$('dclose').addEventListener('click', () => { selected = null; $('detail').hidden = true; boardSig = ''; renderBoard(); });
treeEl.addEventListener('mousemove', (e) => { const el = e.target.closest('.nd'); if (el) showTip(el.dataset.id, e); else tip.hidden = true; });
treeEl.addEventListener('mouseleave', () => { tip.hidden = true; });
// drag to pan; pinch or scroll to zoom
let drag = null, dragMoved = 0, pinch = null;
const ptrs = new Map();
const local = (x, y) => { const r = wrap.getBoundingClientRect(); return [x - r.left, y - r.top]; };
function zoomAt(cx, cy, z) { z = Math.max(0.4, Math.min(1.6, z)); const wx = (cx - pan.x) / pan.z, wy = (cy - pan.y) / pan.z; pan.z = z; pan.x = cx - wx * z; pan.y = cy - wy * z; applyPan(); }
wrap.addEventListener('pointerdown', (e) => {
  lastPtr = e.pointerType || 'mouse';
  ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 1) { drag = { x: e.clientX - pan.x, y: e.clientY - pan.y }; dragMoved = 0; }
  else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const [mx, my] = local((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: pan.z, wx: (mx - pan.x) / pan.z, wy: (my - pan.y) / pan.z }; drag = null; dragMoved = 99; }
});
addEventListener('pointermove', (e) => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()], [mx, my] = local((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    pan.z = Math.max(0.4, Math.min(1.6, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d));
    pan.x = mx - pinch.wx * pan.z; pan.y = my - pinch.wy * pan.z; applyPan();
  } else if (drag) { const nx = e.clientX - drag.x, ny = e.clientY - drag.y; dragMoved += Math.abs(nx - pan.x) + Math.abs(ny - pan.y); pan.x = nx; pan.y = ny; applyPan(); }
});
const ptrEnd = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!ptrs.size) drag = null; };
addEventListener('pointerup', ptrEnd); addEventListener('pointercancel', ptrEnd);
wrap.addEventListener('wheel', (e) => { e.preventDefault(); const [cx, cy] = local(e.clientX, e.clientY); zoomAt(cx, cy, pan.z * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
$('boardclose').addEventListener('click', closeBoard);
$('planbtn').addEventListener('click', () => { if (busy) return; if ($('board').hidden) { if (!modalOpen()) openBoard(); } else closeBoard(); });

function applyBuy(id) {
  const l = E.lvl(s, id);
  if (id === 'machine') log('A new chair is ready in the back room.', 'good', 6);
  if (id === 'self' && l === 1) log('The test chair is set up in the back room. Just a little tingle.', 'good', 8);
  if (id === 'chute' && l === 1) log('The drop chute is in reception, by the door to the back.', 'good', 7);
  if (id === 'pipes' && l === 1) log('Copper pipes now run from every chair to the big jar in reception.', 'good', 7);
  if (id === 'box' && l === 1) log('There\'s a donation box outside the front door now.', 'good', 7);
  if (id === 'furnace') log('The old boiler in the back room is lit.', 'bad', 7);
  if (id === 'invite') log(`You can invite people you meet in town now. ${input.device === 'touch' ? 'Tap them' : `Look at them and ${ctl().use}`}.`, 'good', 8);
  if (id === 'study') { closeBoard(); actChange(2); }
  if (id === 'deep') { closeBoard(); actChange(3); }
  if (id === 'final') { closeBoard(); s.flags.final = 1; darkLines(S.FINAL_INTRO, () => darkButton('Go to the back room', () => { busy = false; input.enabled = true; save(); }), 2600); busy = true; }
  showBought();
  save();
}
function showBought() {
  if (!world) return;
  world.testChair.visible = E.stat(s, 'self') > 0;
  world.chute.visible = E.stat(s, 'chute') > 0;
  world.reservoir.visible = E.stat(s, 'pipes') > 0;
  world.furnace.visible = s.act >= 3;
  world.donation.visible = E.stat(s, 'box') > 0;
  world.van.visible = E.canMove(s);
  if (world.van.visible && !s.seen['van' + s.town]) { s.seen['van' + s.town] = 1; log('A moving van is parked on the road outside. The clinic can move to a new town whenever you like.', s.act >= 3 ? 'bad' : 'good', 10); }
}
function actChange(a) {
  busy = true; input.releaseLock();
  s.act = a; save();
  darkLines(a === 2 ? S.ACT2 : S.ACT3, () => darkButton(a === 2 ? 'Open the doors' : 'Keep going', () => { busy = false; input.enabled = true; applyAct(); save(); }));
}
function applyAct() {
  body.classList.toggle('act1', s.act === 1); body.classList.toggle('act2', s.act === 2); body.classList.toggle('act3', s.act >= 3);
  audio.act = s.act; audio.setMode(s.act >= 3 ? 'floor' : 'hub');
  world?.setNight(night, s.act);
  showBought();
}

// ---------------------------------------------------------------- the world getting worse
let posterAct = 0, decaySig = '';
function flyerTex(name) {
  return canvasTex(128, 176, (c, w) => {
    c.fillStyle = '#f4f0e6'; c.fillRect(0, 0, w, 176); c.fillStyle = '#222'; c.textAlign = 'center';
    c.font = 'bold 22px sans-serif'; c.fillText('MISSING', w / 2, 26);
    c.fillStyle = '#ccc'; c.fillRect(24, 36, 80, 90); c.fillStyle = '#888'; c.beginPath(); c.arc(64, 70, 18, 0, 7); c.fill(); c.fillRect(40, 92, 48, 34);
    c.fillStyle = '#222'; c.font = 'bold 18px sans-serif'; c.fillText(name, w / 2, 148); c.font = '11px sans-serif'; c.fillText('Please call if seen', w / 2, 166);
  });
}
function decay() {
  if (!world) return;
  if (posterAct !== s.act) {
    posterAct = s.act;
    world.posters.forEach((p, k) => { const [lines, face] = S.POSTERS[s.act - 1][k % 5]; p.material.map?.dispose(); p.material.map = posterTex(lines, face, s.act >= 3 ? '#e8dcd0' : '#fff6e8', s.act >= 3 ? '#8a1020' : '#e0607a'); p.material.needsUpdate = true; });
    for (const pl of world.plants) pl.leafM.color.set(s.act >= 3 ? 0x6a5a3a : s.act === 2 ? 0x7a9a5a : 0x5f9e62);
    if (world.snowman) { world.snowNose.visible = s.act < 2; world.snowHead.visible = s.act < 3; }
    world.leafMat?.color.set(new THREE.Color(world.pal.leaf).lerp(new THREE.Color(0x5a5040), s.act >= 3 ? 0.6 : s.act === 2 ? 0.25 : 0));
    world.wallMats.lowM.color.set(s.act >= 3 ? 0x9aa898 : s.act === 2 ? 0xb0d0c4 : 0xbfe6d6);
    world.wallMats.wallM.color.set(s.act >= 3 ? 0xd8ccc0 : s.act === 2 ? 0xf2e6da : 0xfff2e4);
    world.wallMats.wallT.color.set(s.act >= 3 ? 0xc8ccc4 : s.act === 2 ? 0xdceae6 : 0xeaf6f2);
  }
  const gone = s.act >= 2 ? s.drained * 1.5 + s.fear * 0.5 : 0;
  const boards = s.act >= 3 ? Math.min(16, 2 + Math.floor(gone / 2)) : Math.min(6, Math.floor(gone / 4));
  const flyers = s.act >= 2 ? Math.min(world.lamps.length, Math.floor(gone / 2)) : 0;
  const broken = s.act >= 3 ? Math.min(world.lamps.length - 2, Math.floor(gone / 3)) : 0;
  const sig = `${boards}.${flyers}.${broken}.${s.act}.${night}`;
  if (sig === decaySig) return; decaySig = sig;
  let k = 0;
  for (const H of world.houses) for (const w of H.windows) w.boards.visible = (k++ * 7) % 16 < boards;
  world.lamps.forEach((L, i) => {
    const show = (i * 5) % world.lamps.length < flyers;
    if (show && !L.flyer.visible) { L.flyer.material = new THREE.MeshToonMaterial({ map: flyerTex(NAMES[(i * 7 + s.town * 3) % NAMES.length]) }); }
    L.flyer.visible = show; L.broken = (i * 3) % world.lamps.length < broken;
  });
  world.setNight(night, s.act);
}

// ---------------------------------------------------------------- using things
const PROMPT = {
  board: () => 'Look at the clinic plan',
  clock: () => `It's ${clock()}`,
  chute: () => (s.carry.length ? `Drop ${s.carry.length} in the chute` : `Chute (${s.chute.length} waiting)`),
  donation: () => (s.box.length ? `Take from the box (${s.box.length})` : 'Donation box (empty)'),
  test: () => (s.flags.final ? 'Sit down' : s.selfT > 0 ? `Test chair (${Math.ceil(s.selfT)}s)` : 'Sit in the test chair'),
  furnace: () => (carryBody ? `Put ${carryBody.name} in` : 'The boiler is warm'),
  van: () => `Move the clinic (+${E.findingsFor(s)} findings)`,
  machine: (h) => machinePrompt(h.i),
};
function machinePrompt(i) {
  const m = s.machines[i];
  if (i >= E.chairs(s)) return 'Not set up yet';
  if (m.body) return carryBody ? 'Someone is still in the chair' : `Take ${m.body.name} out`;
  const parts = [];
  if (m.tank.n) parts.push(`Empty the jar (${m.tank.n})`);
  const f = followers();
  if (f.length && !personIn(m)) parts.push(`Seat ${f[0].name}`);
  else if (s.carry.length && itemsWaiting(m) < E.stat(s, 'hopper') + (m.cur ? 0 : 1)) parts.push(`Load ${ITEMS[s.carry[0]].name}`);
  if (parts.length) return parts.join(' · ');
  if (m.cur) return `${m.cur.who ? m.cur.who.name : ITEMS[m.cur.k].name}: ${Math.ceil(m.cur.dur - m.cur.t)}s${m.tank.n >= E.stat(s, 'tank') ? ' · jar full' : ''}`;
  return 'Empty chair';
}
const followers = () => people.filter((p) => p.state === 'follow');
const _v3 = new THREE.Vector3();
function lookPerson(ndc = null) {
  const p = world.player, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  let best = null, bs = -1e9;
  for (const q of people) {
    if (!['wander', 'waiting', 'escape', 'linger', 'goto'].includes(q.state) || q.gone) continue;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    if (d > E.stat(s, 'reach') + (ndc ? 2 : 1.2)) continue;
    if (ndc) {
      // how close the tap was to them on screen
      let m = 1e9;
      for (const hy of [0.6, 1.1, 1.5]) { _v3.set(q.x, q.y + (q.state === 'waiting' ? hy * 0.7 : hy), q.z).project(world.camera); if (_v3.z < 1) m = Math.min(m, Math.hypot((_v3.x - ndc[0]) * world.camera.aspect, _v3.y - ndc[1])); }
      if (m > 0.32) continue;
      const sc = -m - d * 0.02; if (sc > bs) { bs = sc; best = q; }
    } else {
      const dot = (dx * fx + dz * fz) / (d || 1); if (dot < 0.8) continue;
      const sc = dot - d * 0.05; if (sc > bs) { bs = sc; best = q; }
    }
  }
  return best;
}
function personPrompt(q) {
  if (q.state === 'escape') return `Grab ${q.name}`;
  if (followers().length >= E.stat(s, 'sack')) return `${q.name}`;
  if (q.state === 'waiting' || (q.state === 'goto' && q.volunteer)) return `Bring ${q.name} with you`;
  if (q.pale) return `${q.name} (there's nothing left)`;
  if (E.stat(s, 'invite')) return `Invite ${q.name}`;
  return q.name;
}
function useOnPerson(q) {
  if (q.state === 'escape') { q.state = 'follow'; q.slot = followers().length - 1; q.fought = false; s.caught++; audio.hurt(); say(S.rand(['"No!"', '"Please, let go!"', '"I just want to go home."']), q.name); return; }
  if (followers().length >= E.stat(s, 'sack')) { hint('You can\'t bring any more at once.', 2); return; }
  if (q.state === 'waiting' || q.volunteer) { if (q.seat) { q.seat.taken = null; q.seat = null; } q.state = 'follow'; q.slot = followers().length - 1; say(S.rand(['"Oh! My turn?"', '"Lead the way, doctor."', '"Is it going to hurt?"']), q.name); return; }
  if (q.pale) { say(S.rand(['"..."', '"I already went."', '"Hello doctor."']), q.name); return; }
  if (E.stat(s, 'invite')) { q.state = 'follow'; q.volunteer = true; q.slot = followers().length - 1; say(S.rand(['"The clinic? Sure, why not!"', '"I have heard good things!"', '"Well... alright."', '"My friend went there. I haven\'t seen her since."']), q.name); }
  else say(S.rand(['"Morning!"', '"Lovely day for it."', '"Is that the new clinic?"']), q.name);
}
function use(ndc = null) {
  if (!world) return;
  const h = world.pickAt(E.stat(s, 'reach') + 1.0, ndc);
  const q = lookPerson(ndc);
  if (q && (!h || h.type === 'machine' && !followers().length)) { useOnPerson(q); return; }
  if (!h) return;
  switch (h.type) {
    case 'board': openBoard(); break;
    case 'clock': log(`It's ${clock()} on ${S.fill('{day}')}.`, '', 5); break;
    case 'chute': if (s.carry.length) { s.chute.push(...s.carry); s.carry = []; audio.pick(3); } break;
    case 'donation': { const room = bag() - s.carry.length; if (!s.box.length) break; if (room <= 0) { hint('Your pockets are full.', 2); break; } s.carry.push(...s.box.splice(0, room)); audio.pick(2); break; }
    case 'test': {
      if (s.flags.final) { ending(); break; }
      const v = E.selfTest(s);
      if (v) { audio.whirr(); audio.giggle(); flash(s.act >= 3 ? '#600' : '#ffe890', 0.5, 700); log(selfLine(), s.act >= 3 ? 'bad' : 'good', 6); world.burst(-2.4, 1.4, -15, 0xffd860, 20, 2); }
      else audio.no();
      break;
    }
    case 'furnace': if (!carryBody) { hint(s.act >= 3 ? 'It\'s warm. It wants feeding.' : 'An old boiler. It\'s warm.', 2); break; } {
      const got = E.stat(s, 'furnace') ? 3 * E.stat(s, 'soulMult') : 0;
      E.earn(s, { sp: 0, joy: 0, soul: got }); dropPerson(carryBody); carryBody = null;
      audio.boom(); world.furnaceLight.intensity = 14; world.burst(2.6, 0.8, -14.4, 0xff6020, 30, 3);
      if (got) log(`+${fmt(got)} souls`, 'bad', 4);
    } break;
    case 'van': confirmBox(`Move the clinic to a new town? You keep your findings, joy and souls, and everything marked "kept". The rest of the plan, and your sparkle, stay here. (+${E.findingsFor(s)} findings)`, moveTown); break;
    case 'machine': useMachine(h.i); break;
  }
}
function selfLine() {
  const n = s.selfUses;
  if (s.act >= 3) return S.rand(['You feel nothing at all.', 'It takes something. You don\'t know what. You don\'t miss it.', 'Your hands have stopped shaking. They used to shake.']);
  if (s.act === 2) return S.rand(['A warm buzz. A little less warm than last time.', 'You forget, briefly, why you started.', 'It tingles. You don\'t smile.']);
  return n < 3 ? 'Ooh! A lovely tingle!' : S.rand(['Wheee!', 'A little tingle. You feel great!', 'Fizzy!']);
}
function useMachine(i) {
  const m = s.machines[i], w = mach(i);
  if (i >= E.chairs(s)) { hint('Buy another chair on the clinic plan.', 2.5); return; }
  if (m.body) {
    if (carryBody) { hint('Your hands are full.', 2); return; }
    const p = byId.get(m.body.id); m.body = null;
    if (p) { carryBody = p; p.state = 'carried'; p.g.visible = false; p.machine = -1; }
    audio.squelch(); world.stain(w.x + w.f * 0.6, w.z + (Math.random() - 0.5), 1.2);
    hint(E.stat(s, 'furnace') ? 'The boiler is at the back.' : 'The old boiler at the back will take it.', 3);
    return;
  }
  let did = false;
  if (m.tank.n) {
    const got = E.empty(s, m); did = true; audio.pour(); audio.amber();
    world.burst(w.x - w.f * 0.9, 1.2, w.z, tierColor(got), 14, 2);
    const parts = []; if (got.sp) parts.push(`+${fmt(got.sp)} sparkle`); if (got.joy) parts.push(`+${fmt(got.joy)} joy`); if (got.soul) parts.push(`+${fmt(got.soul)} souls`);
    hint(parts.join('  '), 1.6);
  }
  const f = followers();
  if (f.length && !personIn(m)) {
    const near = f.find((q) => Math.hypot(q.x - w.x, q.z - w.z) < 4.5);
    if (near) { seatPerson(near, i); followers().forEach((q, k) => { q.slot = k; }); return; }
    if (!did) { hint(`Wait for ${f[0].name} to catch up.`, 2); return; }
  }
  const room = E.stat(s, 'hopper') + (m.cur ? 0 : 1) - itemsWaiting(m);
  if (s.carry.length && room > 0) { for (const k of s.carry.splice(0, room)) m.hop.push({ k }); audio.pick(1); did = true; }
  if (!did && !m.cur) hint(s.carry.length ? 'It\'s full up.' : 'Find something to put in it.', 2);
}

// ---------------------------------------------------------------- the people
let arrT = 10, folkT = 0, escT = 0;
function townsfolk(dt) {
  if ((folkT -= dt) > 0) return; folkT = 1.5;
  const want = Math.round((s.act === 1 ? 7 : s.act === 2 ? 7 : 4) * (s.act >= 2 ? E.willing(s) : 1));
  const walkers = people.filter((p) => p.state === 'wander' && !p.pale);
  const p = world.player;
  if (walkers.length < want) {
    const loop = world.walkLoop; let best = loop[0], bd = -1;
    for (const pt of loop) { const d = Math.hypot(pt[0] - p.x, pt[1] - p.z) + Math.random() * 6; if (d > bd) { bd = d; best = pt; } }
    const q = addPerson({ x: best[0], z: best[1] }); q.wp = loop.indexOf(best);
  } else if (walkers.length > want + 1) {
    const far = walkers.find((q) => Math.hypot(q.x - p.x, q.z - p.z) > 18); if (far) dropPerson(far);
  }
  const pale = people.filter((q) => q.state === 'wander' && q.pale);
  if (pale.length > 12) dropPerson(pale[0]);
}
function arrivals(dt) {
  if (s.act < 2) return;
  if ((arrT -= dt) > 0) return;
  arrT = E.arrivalEvery(s) * (0.7 + Math.random() * 0.6);
  const seats = world.seats.slice(0, E.stat(s, 'waiting'));
  const coming = people.filter((p) => p.volunteer && (p.state === 'goto' || p.state === 'waiting')).length;
  if (coming >= seats.length) return;
  const q = addPerson({ x: (Math.random() - 0.5) * 2, z: 43.5 }); q.volunteer = true;
  goTo(q, 'door', [0, -2.5], (p) => findSeat(p));
  if (!s.seen.firstVol) { s.seen.firstVol = 1; log('Someone is walking up the road towards the clinic.', 'good', 8); }
}
function findSeat(p) {
  const seat = world.seats.slice(0, E.stat(s, 'waiting')).find((st) => !st.taken);
  if (!seat) { p.state = 'wander'; p.volunteer = false; return; }
  seat.taken = p.id; p.seat = seat;
  goTo(p, 'seat' + world.seats.indexOf(seat), [seat.front.x, seat.front.z], (q) => { q.state = 'waiting'; q.sitAt(seat.x - Math.sin(seat.yaw) * 0.07, seat.z - Math.cos(seat.yaw) * 0.07, seat.yaw, seat.top); });
}
function checkin() {
  if (!E.stat(s, 'checkin')) return;
  for (const p of people) {
    if (p.state !== 'waiting') continue;
    const i = s.machines.findIndex((m, k) => k < E.chairs(s) && !personIn(m) && !heading(k));
    if (i < 0) return;
    if (p.seat) { p.seat.taken = null; p.seat = null; }
    p.machine = i;
    goTo(p, 'm' + i, [mach(i).front.x, mach(i).front.z], (q) => { if (personIn(s.machines[i])) { q.machine = -1; findSeat(q); } else seatPerson(q, i); });
  }
}
function escapes(dt) {
  if (s.act < 2) return;
  if ((escT -= dt) > 0) return; escT = 1;
  const rate = 0.005 * E.stat(s, 'escape') * (s.act >= 3 ? 1.5 : 1);
  for (let i = 0; i < E.chairs(s); i++) {
    const m = s.machines[i];
    if (!m.cur?.who || Math.random() > rate) continue;
    const p = byId.get(m.cur.who.id); m.cur = null;
    if (!p) continue;
    p.state = 'escape'; p.machine = -1; p.fought = false; p.timer = 0;
    p.x = mach(i).front.x; p.z = mach(i).front.z;
    audio.scream(); say(S.rand(S.RUNNING), p.name);
    if (!s.seen.firstEsc) { s.seen.firstEsc = 1; hint('Someone got out of their chair! Catch them before they reach the road out of town.', 5); }
  }
}
function finished(e) {
  const w = mach(e.i);
  if (!e.who) {
    world.burst(w.x, 1.0, w.z, e.k === 'shroom' ? 0x9fe8ff : 0xffe080, 10, 1.8); audio.drip();
    const L = S.LINES[e.k]?.[s.act - 1]; if (L && L.length && Math.random() < 0.18) log(S.fill(S.rand(L)), '', 6);
    return;
  }
  const p = byId.get(e.who.id);
  const L = S.LINES[e.k][Math.min(2, s.act - 1)];
  if (L.length && Math.random() < 0.6) say(S.rand(L), e.who.name);
  if (e.k === 'deep') {
    audio.squelch();
    for (let k = 0; k < 3; k++) world.stain(w.x + w.f * (0.3 + Math.random() * 0.9), w.z + (Math.random() - 0.5) * 1.4, 1 + Math.random());
    world.stain(-w.f * 7.85, w.z + (Math.random() - 0.5) * 1.2, 1.3, w.f * Math.PI / 2);
    if (p) { p.makeDead(); p.state = 'body'; p.sitKind = 'dead'; s.machines[e.i].body = { ...e.who, id: p.id }; }
    return;
  }
  if (p) {
    p.makePale(); p.machine = -1; p.volunteer = false;
    p.x = w.front.x; p.z = w.front.z;
    if (Math.random() < 0.5) say(S.rand(S.LEAVING), p.name);
    goTo(p, 'out', [0, 5], (q) => { q.state = 'wander'; q.wp = 3; });
  }
}

// ---------------------------------------------------------------- moving town
function moveTown() {
  busy = true; input.releaseLock();
  darkLines(S.MOVE, () => {
    for (const p of [...people]) dropPerson(p);
    carryBody = null; s.carryBody = null;
    const got = E.move(s);
    buildWorld(); syncChairs(); applyAct(); decay();
    world.player.x = 4.2; world.player.z = -3.4; world.player.yaw = Math.PI * 0.62;
    darkButton(`Open up in ${TOWNS[Math.min(s.town, 3)]}`, () => { busy = false; input.enabled = true; log(`+${got} findings. The clinic plan has a new corner for them.`, 'good', 10); save(); });
  }, 2400);
}

// ---------------------------------------------------------------- caught
function caught() {
  audio.roar(); flash('#400', 1, 1500);
  log(S.rand(S.CAUGHT), 'bad', 8);
  s.carry = [];
  if (carryBody) { dropPerson(carryBody); carryBody = null; }
  for (const f of followers()) { f.state = 'wander'; f.volunteer = false; }
  world.player.x = 4.2; world.player.z = -3.4;
  threat.despawn(70);
}

// ---------------------------------------------------------------- the end
function ending() {
  busy = true; input.releaseLock(); s.flags.ended = true; save();
  audio.silence(120);
  const el = $('ending'); el.hidden = false; el.innerHTML = '';
  S.ENDING.forEach((line, i) => setTimeout(() => { const p = document.createElement('p'); p.textContent = S.fill(line); el.appendChild(p); }, 1500 + i * 4000));
  setTimeout(() => {
    const p = document.createElement('p'); p.className = 'small';
    p.textContent = `You ran the Bright Side Clinic for ${fmtTime(s.playTime)}, starting ${s.firstDate}. ${s.people} people. ${s.moves + 1} town${s.moves ? 's' : ''}. ${s.escapes} got away.`;
    el.appendChild(p);
    const b = document.createElement('button'); b.className = 'big'; b.textContent = 'Start again';
    b.onclick = () => { saveBlocked = true; store.del(KEY); location.reload(); };
    el.appendChild(b);
  }, 1500 + S.ENDING.length * 4000 + 1000);
}

// ---------------------------------------------------------------- settings
$('settingsbtn').addEventListener('click', () => {
  $('sens').value = prefs.sens; $('vol').value = prefs.vol; $('quality').value = prefs.quality;
  $('controls').textContent = input.device === 'touch' ? 'Drag to look, left thumb to walk (push to the edge to hurry), tap things or press Use to use them, Plan for the clinic plan.' : input.device === 'gamepad' ? 'Left stick to walk, right stick to look, A to use, Y for the clinic plan, left trigger to hurry.' : 'WASD to walk, mouse to look, Shift to hurry, E or click to use, Tab for the clinic plan.';
  openModal('settings');
});
$('sens').addEventListener('input', (e) => { prefs.sens = +e.target.value; savePrefs(); });
$('vol').addEventListener('input', (e) => { prefs.vol = +e.target.value; audio.setVolume(prefs.vol); savePrefs(); });
$('quality').addEventListener('change', (e) => { prefs.quality = e.target.value; savePrefs(); hint('Takes effect next time the game opens.', 3); });
$('wipe').addEventListener('click', () => { $('settings').hidden = true; confirmBox('Start again from the very beginning? Everything will be gone.', () => { saveBlocked = true; store.del(KEY); location.reload(); }); });
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !$('board').hidden) closeBoard();
  if (e.code === 'Tab') { e.preventDefault(); if ($('board').hidden && !modalOpen()) openBoard(); else if (!$('board').hidden) closeBoard(); }
});

// ---------------------------------------------------------------- guidance
const CTL = {
  keyboard: { look: 'Click to look around', walk: 'WASD to walk', use: 'press E', key: 'E', plan: 'press Tab' },
  touch: { look: 'Drag to look around', walk: 'left thumb to walk', use: 'tap it', key: 'tap', plan: 'tap Plan' },
  gamepad: { look: 'Right stick to look', walk: 'left stick to walk', use: 'press A', key: 'A', plan: 'press Y' },
};
const ctl = () => CTL[input.device] || CTL.keyboard;
function guide() {
  const g = s.seen, c = ctl();
  if (!g.g1 && !world.inside()) { g.g1 = 1; hint('Things are lying about town. Walk near them to pick them up.', 5); }
  else if (!g.g2 && s.carry.length) { g.g2 = 1; hint(`Take them to the chair in the back room of the clinic and ${c.use}.`, 5); }
  else if (!g.g3 && s.machines[0].tank.n) { g.g3 = 1; hint(`Empty the chair's jar (${c.key}) to collect the sparkle.`, 5); }
  else if (!g.g4 && s.sparkle >= 10) { g.g4 = 1; hint(`Spend sparkle on the clinic plan, on the wall in reception (or ${c.plan}).`, 6); }
}
// one line saying what to do next
function goalText() {
  if (s.flags.final) return 'Go to the back room';
  if (carryBody) return 'Take them to the boiler at the back';
  const f = followers();
  if (f.length) return `Take ${f[0].name} to an empty chair`;
  if (s.machines.some((m, i) => i < E.chairs(s) && m.tank.n >= E.stat(s, 'tank'))) return 'A jar is full. Empty it';
  if (s.carry.length >= bag()) return 'Pockets full. Load a chair in the back room';
  const cheap = NODES.filter((n) => E.nodeVisible(s, n) && E.nodeUnlocked(s, n) && E.lvl(s, n.id) < n.max && n.cur !== 'findings').map((n) => [n, E.nodeCost(s, n)]).filter(([n, c]) => s[n.cur] >= c);
  if (cheap.length && s.sparkle >= 10) return 'Something on the clinic plan is ready to buy';
  if (s.act >= 2 && people.some((q) => q.state === 'waiting') && !E.stat(s, 'checkin')) return 'Someone is waiting in reception';
  if (s.carry.length) return 'Load what you carry into a chair';
  if (E.canMove(s) && E.willing(s) < 0.35) return 'The van outside can move the clinic';
  const gate = NODE[s.act === 1 ? 'study' : s.act === 2 ? 'deep' : 'final'];
  if (s.act === 1 && s.sparkle < 10 && !Object.keys(s.up).length) return 'Find things around town';
  return `Work towards: ${pick(gate.name, s.act)}`;
}

// ---------------------------------------------------------------- every frame
const trail = {}; let doorNear = false;
let saveT = 10, uiT = 0, promptT = 0, nightT = 30, collectT = 0, guideT = 1, decayT = 0, heartT = 0, flickT = 0, chatT = 50;
function frame(dt) {
  if (!world) return;
  const paused = modalOpen();
  const k = input.consume(dt);
  const p = world.player;
  // the clinic keeps running, even with the board open
  const ev = E.step(s, dt);
  for (const e of ev) if (e.type === 'done') finished(e); else if (e.type === 'piped') { world.resLiquid.scale.y = Math.min(2.4, world.resLiquid.scale.y + 0.25); }
  world.resLiquid.scale.y = Math.max(0.5, world.resLiquid.scale.y - dt * 0.15); world.resLiquid.position.y = 0.2 + world.resLiquid.scale.y * 0.5 * 0.6;
  world.resLiquid.material.color.set(s.act >= 3 ? TIER.soul : s.act === 2 ? TIER.joy : TIER.sp);
  if (!paused && input.enabled) {
    p.yaw -= k.lookX * prefs.sens; p.pitch = Math.max(-1.4, Math.min(1.4, p.pitch - k.lookY * prefs.sens));
    let speed = 3.4 * E.stat(s, 'walk') * (k.sprint ? 1.4 : 1) * (carryBody ? 0.8 : 1);
    const moved = world.move(dt, k.x, k.y, speed);
    if (moved && Math.floor(p.bob / Math.PI) !== Math.floor((p.bob - moved * 2.6) / Math.PI)) audio.step2();
    for (const e of k.events) if (e === 'use') use(); else if (e?.tap) use(e.tap);
  }
  for (const e of k.events) if (e === 'plan' && !busy) { if (!$('board').hidden) closeBoard(); else if (!modalOpen()) openBoard(); }
  // a trail, while you carry someone
  if (carryBody && Math.hypot(p.x - (trail.x ?? p.x), p.z - (trail.z ?? p.z)) > 0.7) { trail.x = p.x; trail.z = p.z; if (Math.random() < 0.7) world.stain(p.x + (Math.random() - 0.5) * 0.3, p.z + (Math.random() - 0.5) * 0.3, 0.45); }
  else if (!carryBody) { trail.x = p.x; trail.z = p.z; }
  // picking things up as you walk past
  if ((collectT -= dt) <= 0) {
    collectT = 0.1;
    const room = carryBody ? 0 : bag() - s.carry.length;
    if (room > 0) for (const it of world.collectNear(E.stat(s, 'reach'), room)) { s.carry.push(it.kind); audio.pick(s.carry.length); }
  }
  spawnItems(dt);
  // the player field, for things that follow you
  const pc = world.cell(p.x, p.z).join(',');
  if ((pFieldT -= dt) <= 0 && (pc !== pCell || !pField)) { pCell = pc; pFieldT = 0.25; pField = world.bfs([[p.x, p.z]]); }
  ctx.flee = E.stat(s, 'flee'); ctx.locks = E.stat(s, 'locks'); ctx.hunt = E.stat(s, 'hunt');
  townsfolk(dt); arrivals(dt); escapes(dt);
  if ((guideT -= dt) <= 0) { guideT = 1; guide(); checkin(); syncChairs(); showBought(); }
  for (const q of [...people]) {
    if (q.state === 'carried' || q.gone) continue;
    q.update(dt, ctx);
    if (q.state === 'escaped') { E.escaped(s); dropPerson(q); log(`${q.name} got away. The town will hear about this.`, 'bad', 8); }
  }
  // the thing under the floor
  let near = 99;
  if (s.act >= 3 && threat) {
    if (!threat.active && (threat.cool -= dt) <= 0 && s.drained >= 2) { threat.spawn(); audio.roar(); if (!s.seen.threat) { s.seen.threat = 1; log('Something is coming up through the hatch in the back room. It\'s made of them.', 'bad', 10); } }
    const r = threat.update(dt, ctx); near = r.d;
    if (r.caught) caught();
    if (threat.active && Math.hypot(threat.x - p.x, threat.z - p.z) > 45) threat.despawn(30);
  }
  if (near < 10 && (heartT -= dt) <= 0) { heartT = 0.35 + near * 0.08; audio.heart(Math.min(1, 1.4 - near / 10)); }
  $('dim').style.opacity = near < 6 ? (6 - near) / 8 : 0;
  // flickering lights, later on
  if (s.act >= 2 && (flickT -= dt) <= 0) {
    flickT = s.act >= 3 ? 0.05 + Math.random() * 0.4 : 0.5 + Math.random() * 3;
    world.lights.forEach((l, i) => { const off = Math.random() < (s.act >= 3 ? 0.25 : 0.05); l.intensity = off ? 0.4 : s.act >= 3 ? 3 : 5; for (const j of [[0, 1], [2, 3, 6], [4, 5]][i]) world.ceilLights[j].panel.material.color.set(off ? 0x6a6a60 : 0xfffdf0); });
  }
  world.furnaceLight.intensity = Math.max(s.act >= 3 ? 2 + Math.sin(world.time * 7) * 0.6 : 0, world.furnaceLight.intensity - dt * 8);
  world.testLight.material.color.set(s.flags.final ? (Math.floor(world.time * 3) % 2 ? 0xff2020 : 0x400000) : s.selfT > 0 ? 0xc04040 : 0x7ad87a);
  drawChairs(dt);
  world.agents = people; world.doorLocked = E.stat(s, 'locks') > 0;
  world.setHeld(s.carry, !!carryBody);
  const wasNear = doorNear; doorNear = Math.hypot(p.x, p.z) < 2.4; if (doorNear && !wasNear && s.act < 3) audio.chime();
  world.update(dt);
  audio.tick(night);
  audio.setHum(humNear < 8 ? 1 - humNear / 8 : 0);
  audio.setWind(world.inside() ? 0 : s.act >= 3 ? 1 : 0.5);
  // what you're looking at
  if ((promptT -= dt) <= 0) {
    promptT = 0.12;
    let text = '', hot = false;
    if (!paused) {
      const h = world.pickAt(E.stat(s, 'reach') + 1.0), q = lookPerson();
      if (q && (!h || h.type === 'machine' && !followers().length)) { text = personPrompt(q); hot = true; }
      else if (h) { const f = PROMPT[h.type]; text = f ? f(h) : ''; hot = true; }
    }
    $('prompt').textContent = text; $('crosshair').classList.toggle('hot', hot);
    $('clicktolook').hidden = input.locked || input.lockFailed || input.device === 'touch' || paused || !input.enabled;
  }
  if ((uiT -= dt) <= 0) {
    uiT = 0.2;
    $('sp').textContent = fmt(s.sparkle);
    $('r-joy').hidden = s.act < 2; $('joy').textContent = fmt(s.joy);
    $('r-soul').hidden = s.act < 3; $('soul').textContent = fmt(s.soul);
    $('r-fi').hidden = !s.moves && !s.findings; $('fi').textContent = fmt(s.findings);
    const ct = carryText(); $('carry').textContent = ct; $('carry').hidden = !ct;
    const gl = goalText(); $('goal').textContent = gl; $('goal').hidden = !gl;
    const fl = followers(); $('follow').hidden = !fl.length; $('follow').textContent = fl.length ? `With you: ${fl.map((q) => q.name).join(', ')}` : '';
    $('mood').hidden = s.act < 2; $('moodbar').style.width = E.willing(s) * 100 + '%';
    $('moodtxt').textContent = s.act < 2 ? '' : E.willing(s) > 0.7 ? 'The town is happy to help' : E.willing(s) > 0.35 ? 'The town is getting nervous' : E.canMove(s) ? 'The town is afraid. Time to move on?' : 'The town is afraid';
    renderBoard();
  }
  if ((decayT -= dt) <= 0) { decayT = 2; decay(); }
  if ((nightT -= dt) <= 0) {
    nightT = 30; world.drawClock();
    const n = isNight(); if (n !== night) { night = n; world.setNight(n, s.act); }
    const key = 'night' + new Date().toDateString();
    if (n && !s.seen[key]) { s.seen[key] = 1; log(S.fill(S.rand(S.NIGHT)), s.act >= 2 ? 'bad' : '', 10); }
  }
  // now and then, someone in a chair talks to you
  if (s.act >= 2 && (chatT -= dt) <= 0) {
    chatT = 70 + Math.random() * 80;
    const sat = people.filter((q) => q.state === 'seated');
    if (sat.length) { const q = S.rand(sat); const L = S.LINES[s.act >= 3 ? 'deep' : 'person'][Math.min(2, s.act - 1)]; if (L.length) say(S.rand(L), q.name); }
  }
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').classList.remove('show');
  if ((saveT -= dt) <= 0) { saveT = 10; save(); }
}

// ---------------------------------------------------------------- time away
let hiddenAt = 0, last = performance.now();
function cameBack(secs) {
  if (secs < 5) return;
  const got = E.offline(s, secs);
  for (const e of got.done) if (e.who && e.k === 'person') { const p = byId.get(e.who.id); if (p) dropPerson(p); }
  syncChairs();
  const parts = [];
  if (got.sp >= 1) parts.push(`${fmt(got.sp)} sparkle`); if (got.joy >= 1) parts.push(`${fmt(got.joy)} joy`); if (got.soul >= 1) parts.push(`${fmt(got.soul)} souls`);
  if (secs >= 60 && parts.length) log(S.fill(S.AWAY[Math.min(2, s.act - 1)], { away: fmtTime(secs) }) + ` (+${parts.join(', ')})`, s.act === 1 ? 'good' : 'bad', 14);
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
async function boot() {
  if (!world) { darkLines(['This game needs WebGL, which this browser has turned off.'], () => {}); return; }
  // the signs and posters are painted with the game's font, so wait (briefly) for it
  try { await Promise.race([Promise.all(['bold 30px Fredoka', '600 22px Fredoka'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]); } catch { /* draw with what we have */ }
  buildWorld();
  applyAct();
  const away = (Date.now() - (s.lastSeen || Date.now())) / 1000;
  syncChairs();
  // seed the town with a few things to find
  for (let k = 0; k < 10; k++) world.spawnItem('flower');
  for (let k = 0; k < 3; k++) world.spawnItem('toy');
  if (s.flags.ended) { ending(); requestAnimationFrame(loop); return; }
  if (!s.seen.intro) {
    darkLines(S.INTRO, () => darkButton('Open the clinic', () => { s.seen.intro = 1; input.enabled = true; audio.init(); audio.setMode('hub'); { const c = ctl(); hint(input.device === 'touch' ? 'Drag to look around · left thumb to walk · tap things to use them' : `${c.look} · ${c.walk} · ${c.use} to use things`, 7); } save(); }), 2300);
  } else {
    $('dark').classList.add('gone'); input.enabled = true;
    if (s.flags.final) log('The test chair is waiting for you.', 'bad', 8);
  }
  cameBack(away);
  window.__ready = true;
  document.fonts?.ready.then(() => { world.drawSign(); world.setTownName(TOWNS[Math.min(s.town, 3)]); posterAct = 0; decay(); boardSig = ''; });
  requestAnimationFrame(loop);
}
boot();
addEventListener('pointerdown', () => audio.init(), { once: true });

// for testing
window.__game = {
  get s() { return s; }, E, get world() { return world; }, get people() { return people; }, get threat() { return threat; }, audio, input,
  give(sp = 1e6, joy = 0, soul = 0, findings = 0) { s.sparkle += sp; s.joy += joy; s.soul += soul; s.findings += findings; },
  buy(id, n = 1) { let k = 0; for (let i = 0; i < n; i++) { const nd = NODE[id]; s[nd.cur] += E.nodeCost(s, nd); if (E.buy(s, id)) { k++; applyBuy(id); } } return k; },
  setAct(a) { s.act = a; applyAct(); posterAct = 0; decay(); },
  use, lookPerson, openBoard, closeBoard, save, moveTown, ending, caught, seatPerson, addPerson, followers, decay,
  look(x, z, yaw, pitch = 0) { const p = world.player; p.x = x; p.z = z; p.yaw = yaw; p.pitch = pitch; },
  tick(n = 100, dt = 0.1) { world.noRender = true; try { for (let i = 0; i < n; i++) frame(dt); } finally { world.noRender = false; } },
  get carryBody() { return carryBody; },
  skipIntro() { darkTimers.forEach(clearTimeout); s.seen.intro = 1; busy = false; $('dark').classList.add('gone'); input.enabled = true; },
};
void basic;
