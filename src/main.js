// Bright Side Clinic: the clinic, the town, the plan on the wall.
import './style.css';
import * as THREE from 'three';
import * as E from './econ.js';
import { NODES, NODE, ITEMS, CUR, TOWNS, pick, GROW_TIME } from './data.js';
import { Helper } from './helper.js';
import * as J from './jobs.js';
import * as S from './story.js';
import { fmt, fmtTime, clock } from './num.js';
import { Input, isTouchDevice } from './input.js';
import { World, itemModel, posterTex, canvasTex, TIER, basic } from './world.js';
import { Person, Threat, NAMES, personModel, femName } from './people.js';
import { Town, newRoster } from './town.js';
import * as C from './chatter.js';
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
    s.spin = base.spin.map((m, i) => ({ ...m, ...(d.spin?.[i] || {}) }));
    s.still = { ...base.still, ...(d.still || {}) };
    s.flyers = d.flyers || {};
    if (!d.spin) {
      // (a save from before the centrifuges: things waiting in chairs go to the centrifuge, jars to the still)
      if (s.up.machine) s.up.spinner = Math.min(3, s.up.machine);
      if (s.act < 2) delete s.up.machine;
      for (const m of s.machines) {
        for (const h of [m.cur, ...m.hop]) if (h && !h.who) s.spin[0].hop.push({ k: h.k });
        if (m.cur && !m.cur.who) m.cur = null;
        m.hop = m.hop.filter((h) => h.who);
        if (m.tank.n && !m.tank.joy && !m.tank.soul) { s.still.ready += m.tank.sp; m.tank = { n: 0, sp: 0, joy: 0, soul: 0 }; }
      }
    }
    return s;
  } catch { return base; }
}
let s = load();
if (!Array.isArray(s.res) || !s.res.length) s.res = newRoster(s.town);
if (!s.flyers) s.flyers = {};
const prefs = (() => { const p = { sens: 1, vol: 0.9, music: 0.8, quality: isTouchDevice() ? 'low' : 'high' }; try { Object.assign(p, JSON.parse(store.get(PREFS) || '{}')); } catch { /* ignore */ } return p; })();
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
// ---------------------------------------------------------------- juice: numbers that float up, coins that fly to the counters, confetti
const fxEl = $('fx');
const _sv = new THREE.Vector3();
function screenOf(x, y, z) {
  if (!world) return null;
  _sv.set(x, y, z).project(world.camera);
  if (_sv.z > 1 || Math.abs(_sv.x) > 1.1 || Math.abs(_sv.y) > 1.1) return null;
  const r = world.canvas.getBoundingClientRect();
  return [r.left + (_sv.x + 1) / 2 * r.width, r.top + (1 - _sv.y) / 2 * r.height];
}
const at = (pos) => (Array.isArray(pos) ? pos : pos ? screenOf(pos.x, pos.y, pos.z) : null);
function floatText(pos, text, cls = '', delay = 0) {
  const p = at(pos); if (!p) return;
  const el = document.createElement('div'); el.className = 'float ' + cls; el.textContent = text;
  el.style.left = p[0] + 'px'; el.style.top = p[1] + 'px'; el.style.animationDelay = delay + 's';
  fxEl.appendChild(el); el.addEventListener('animationend', () => el.remove());
  const all = fxEl.querySelectorAll('.float'); if (all.length > 16) all[0].remove();
}
const CUR_EL = { sp: 'sp', sparkle: 'sp', joy: 'joy', soul: 'soul', fi: 'fi', findings: 'fi' };
function bump(cur) { const el = $(CUR_EL[cur])?.parentElement; if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function popEl(el, cls = 'bump') { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
let coinsLive = 0;
function coins(pos, cur, n = 6) {
  const tEl = $(CUR_EL[cur]); if (!tEl || tEl.closest('[hidden]')) return;
  const p = at(pos) || [innerWidth / 2, innerHeight / 2], tr = tEl.getBoundingClientRect();
  const tx = tr.left + tr.width / 2, ty = tr.top + tr.height / 2;
  n = Math.min(n, 18 - coinsLive); if (n <= 0) { bump(cur); return; }
  for (let k = 0; k < n; k++) {
    const c = document.createElement('div'); c.className = 'coin ' + (CUR_EL[cur] || 'sp'); fxEl.appendChild(c); coinsLive++;
    const ox = p[0] + (Math.random() - 0.5) * 90, oy = p[1] - 20 - Math.random() * 60;
    const a = c.animate([
      { transform: `translate(${p[0]}px, ${p[1]}px) scale(0.3)`, opacity: 0 },
      { transform: `translate(${ox}px, ${oy}px) scale(1)`, opacity: 1, offset: 0.32 },
      { transform: `translate(${tx}px, ${ty}px) scale(0.5)`, opacity: 0.85 },
    ], { duration: 650 + Math.random() * 250, delay: k * 45, easing: 'cubic-bezier(.35,.05,.55,1)', fill: 'backwards' });
    a.onfinish = () => { c.remove(); coinsLive--; bump(cur); if (k % 2 === 0) audio.coin(k); };
  }
}
function confetti(rect, n = 28) {
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  const cols = s.act >= 3 ? ['#8a1020', '#4a0a10', '#c8b8a8', '#2a1a14'] : ['#ffd860', '#e0607a', '#7ac4c0', '#b8a0ff', '#ffffff', '#ff9a6a'];
  for (let k = 0; k < n; k++) {
    const c = document.createElement('div'); c.className = 'confetti'; c.style.background = cols[k % cols.length]; fxEl.appendChild(c);
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 120, dx = Math.cos(a) * v, dy = Math.sin(a) * v - 60, r = (Math.random() - 0.5) * 720;
    c.animate([
      { transform: `translate(${cx}px, ${cy}px) rotate(0deg) scale(1)`, opacity: 1 },
      { transform: `translate(${cx + dx}px, ${cy + dy}px) rotate(${r * 0.6}deg) scale(1)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${cx + dx * 1.3}px, ${cy + dy + 140}px) rotate(${r}deg) scale(0.6)`, opacity: 0 },
    ], { duration: 1200 + Math.random() * 700, easing: 'cubic-bezier(.2,.6,.4,1)' }).onfinish = () => c.remove();
  }
}
// what a jar or a test gave you, floating up from where it came from, and flying to the counters
function showGain(pos, got, big = 1) {
  const list = [['sp', got.sp, 'sparkle', ''], ['joy', got.joy, 'joy', 'joy'], ['soul', got.soul, 'souls', 'soul']].filter((x) => x[1] >= 0.5);
  list.forEach(([cur, v, name, cls], i) => {
    floatText(pos, `+${fmt(v)} ${name}`, cls, i * 0.12);
    coins(pos, cur, Math.round(Math.min(10, 3 + Math.log10(1 + v) * 1.6) * big));
  });
}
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
const audio = new Audio(); audio.setVolume(prefs.vol); audio.setMusicVolume(prefs.music);
const input = new Input($('view'), $('touch'));
input.ignore += ', #board, #settingsbtn, #planbtn, #log, #side';
let world = null;
try { world = new World($('view'), prefs.quality); } catch (e) { console.error(e); }
const DEV = /[?&]dev\b/.test(location.search);
addEventListener('resize', () => world?.resize());
// the time of day follows the real clock (unless the cheats say otherwise)
let hourOverride = null;
const hourNow = () => { if (hourOverride !== null) return hourOverride; const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
const isNight = () => { const h = hourNow(); return h >= 22 || h < 6; };
let night = isNight();

let people = [], threat = null, carryBody = null;
const byId = new Map();
function addPerson(o) { const p = new Person(world, o); people.push(p); byId.set(p.id, p); return p; }
function dropPerson(p) { if (p.chat) town.endChat(p.chat, false); p.remove(); byId.delete(p.id); people = people.filter((q) => q !== p); if (p.seat) { p.seat.taken = null; p.seat = null; } if (p.task?.seat) p.task.seat.taken = null; if (p.task?.sw) p.task.sw.userData.rider = null; }
const who = (p) => ({ id: p.id, name: p.name, seed: p.seed, rid: p.rid });
const res = (p) => (p && p.rid >= 0 ? s.res[p.rid] : null);
// a name for someone from out of town that nobody here already has
const visitorName = () => { const used = new Set([...s.res.map((r) => r.n), ...people.map((p) => p.name)]); const free = NAMES.filter((n) => !used.has(n)); return free[Math.floor(Math.random() * free.length)] || 'Someone'; };

function buildWorld() {
  world.build(Math.min(s.town, 3));
  people = []; byId.clear();
  threat = new Threat(world);
  if (s.carryBody) { carryBody = addPerson({ ...s.carryBody, x: 0, z: -10 }); carryBody.makeDead(); carryBody.state = 'carried'; carryBody.g.visible = false; }
  else carryBody = null;
  world.agents = people;
  world.setTownName(TOWNS[Math.min(s.town, 3)]);
  town.reset();
  posterAct = 0; decaySig = '';
  world.setNight(night, s.act);
  world.bright = DEV;
  helper.reset(); shownOnce = false; showBought();
}

// fields the people walk along
let pField = null, pCell = '', pFieldT = 0;
const ctx = {
  playerField() { return pField; },
  exitField() { return world.field('exit', world.exit); },
  clearTo(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.3); for (let k = 1; k < n; k++) if (!world.free(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n)) return false; return true; },
  flee: 1, locks: 0, hunt: 1, people: [],
};
const goTo = (p, name, goal, arrive) => { p.state = 'goto'; p.goal = { f: world.field(name, [goal]), arrive }; };

// ---------------------------------------------------------------- speech bubbles
let clockT = 0;
const bubbles = [];
const _hv = new THREE.Vector3();
// someone says something: a bubble over their head, if you're close enough to hear
function bubbleSay(p, text, kind = '') {
  if (!p || p.gone || !world) return false;
  text = S.fill(text, { name: p.name, town: TOWNS[Math.min(s.town, 3)] });
  const pl = world.player, d = Math.hypot(p.x - pl.x, p.z - pl.z);
  const heard = kind === 'shout' ? 22 : kind === 'whisper' ? 7 : 14;
  if (d > heard || (world.inside(p.x, p.z) !== world.inside() && d > 7)) return false;
  for (const b of bubbles.filter((b) => b.p === p)) { b.el.remove(); bubbles.splice(bubbles.indexOf(b), 1); }
  const el = document.createElement('div'); el.className = 'bubble' + (kind ? ' ' + kind : '') + (p.pale ? ' pale' : '');
  const nm = document.createElement('b'); nm.textContent = p.name; const tx = document.createElement('span'); tx.textContent = text.replace(/^"|"$/g, '');
  el.append(nm, tx); $('bubbles').appendChild(el);
  bubbles.push({ el, p, t: Math.min(6, 2.2 + text.length * 0.06), w: el.offsetWidth, h: el.offsetHeight });
  while (bubbles.length > 7) bubbles.shift().el.remove();
  if (!p.pale || Math.random() < 0.4) audio.babble(p.seed, Math.max(2, Math.round(text.length / 7)), d, p.pale ? 'pale' : kind);
  return true;
}
// story lines go in a bubble if you can see them, and in the log if you can't
const speak = (p, text, kind) => { if (!bubbleSay(p, text, kind)) say(text, p.name); };
function drawBubbles(dt) {
  const W = innerWidth, H = innerHeight, shown = [];
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if ((b.t -= dt) <= 0 || b.p.gone) { b.el.remove(); bubbles.splice(i, 1); continue; }
    const J = b.p.J;
    if (J?.head) { J.head.getWorldPosition(_hv); _hv.y += 0.42; } else _hv.set(b.p.x, b.p.y + 2.1, b.p.z);
    const d = _hv.distanceTo(world.camera.position);
    _hv.project(world.camera);
    const off = _hv.z > 1 || Math.abs(_hv.x) > 1.1 || Math.abs(_hv.y) > 1.2;
    b.el.style.display = off ? 'none' : '';
    if (off) continue;
    b.sc = Math.max(0.6, Math.min(1.1, 4.5 / d)); b.d = d;
    b.sx = (_hv.x * 0.5 + 0.5) * W; b.sy = (-_hv.y * 0.5 + 0.5) * H;
    shown.push(b);
  }
  // the nearest speaker keeps their spot; anyone whose bubble would cover theirs moves up
  shown.sort((a, b) => a.d - b.d);
  const placed = [];
  for (const b of shown) {
    const w = b.w * b.sc, h = b.h * b.sc;
    for (let n = 0; n < 6; n++) {
      const hit = placed.find((o) => Math.abs(o.sx - b.sx) < (o.pw + w) / 2 && b.sy > o.sy - o.ph - 2 && b.sy - h < o.sy + 2);
      if (!hit) break;
      b.sy = hit.sy - hit.ph - 4;
    }
    b.pw = w; b.ph = h; placed.push(b);
    b.el.style.transform = `translate(${b.sx.toFixed(1)}px, ${b.sy.toFixed(1)}px) translate(-50%, -100%) scale(${b.sc.toFixed(3)})`;
    b.el.style.opacity = Math.min(1, b.t * 2, 1.6 - b.d / 16).toFixed(2);
  }
}

// ---------------------------------------------------------------- the town
function pinFlyer(i, name) {
  const L = world.lamps[i]; if (!L) return;
  s.flyers[i] = name;
  const r = s.res.find((q) => q.n === name);
  L.flyer.material = new THREE.MeshToonMaterial({ map: flyerTex(name, r) }); L.flyer.visible = true;
}
const town = new Town({
  get s() { return s; }, get world() { return world; },
  people: () => people, add: (o) => addPerson(o), drop: (p) => dropPerson(p),
  say: (p, text, kind) => bubbleSay(p, text, kind),
  log: (t, cls) => log(t, cls, 8),
  now: () => clockT, hour: hourNow, night: () => night,
  willing: () => (s.act >= 2 ? E.willing(s) : 1),
  boxOpen: () => E.stat(s, 'box') > 0,
  donate: (p) => { if (s.box.length < 40) s.box.push(E.boxItem()); world.burst(1.85, 0.7, 1.15, 0xffe080, 6, 1); void p; },
  pinFlyer, fear: (n) => { if (s.act >= 2) s.fear += n; },
  sound: (kind, p) => { const d = Math.hypot(p.x - world.player.x, p.z - world.player.z); if (kind === 'door') audio.door(d); },
  townName: () => TOWNS[Math.min(s.town, 3)],
  tea: () => E.lvl(s, 'tea') > 0, ctx: () => ctx,
});

// the wind-up helper
const helper = new Helper({
  world: () => world, s: () => s,
  near: (x, z) => Math.hypot(x - world.player.x, z - world.player.z),
  sound: (k, n) => { if (k === 'pick') audio.pick(n); },
  deposit: (kinds) => { for (const k of kinds) if (s.box.length < 40) s.box.push(k); if (Math.hypot(world.player.x - 1.85, world.player.z - 1.5) < 12) audio.drip(); },
});

// ---------------------------------------------------------------- files: everyone in town, with a picture
const portraits = new Map();
function portraitOf(r) {
  const look = r.st === 'pale' ? 'pale' : 'alive', key = r.seed + look;
  if (!portraits.has(key)) {
    const m = personModel(r.seed, look, femName(r.n));
    let url = '';
    try { url = world.portrait(m.g, look); } catch (e) { console.error(e); }
    m.g.traverse((o) => o.geometry?.dispose());
    portraits.set(key, url);
  }
  return portraits.get(key);
}
function openFiles() {
  const list = $('filelist'); list.innerHTML = '';
  const order = ['clinic', 'ok', 'pale', 'fled', 'missing'];
  const rows = s.res.map((r, i) => ({ r, i })).sort((a, b) => (b.r.met ? 1 : 0) - (a.r.met ? 1 : 0) || order.indexOf(a.r.st) - order.indexOf(b.r.st) || a.r.home - b.r.home);
  for (const { r } of rows) {
    const card = document.createElement('div'); card.className = 'file st-' + r.st + (r.met ? '' : ' unmet');
    const img = document.createElement('img'); img.alt = ''; img.src = portraitOf(r);
    const body = document.createElement('div');
    const h = document.createElement('h4'); h.textContent = r.n;
    const chip = document.createElement('span'); chip.className = 'chip'; chip.textContent = C.STATUS[r.st] || r.st; h.appendChild(chip);
    const meta = document.createElement('p'); meta.className = 'meta';
    const fr = s.res[r.fr];
    meta.textContent = `Lives at No. ${r.home * 2 + 2} · friends with ${fr ? fr.n : 'nobody'}`;
    const bio = document.createElement('p'); bio.textContent = r.met || s.act >= 2 ? C.BIOS[r.bio].t : 'Haven\'t met yet.';
    body.append(h, meta, bio);
    if (r.notes.length) { const ul = document.createElement('ul'); for (const n of r.notes) { const li = document.createElement('li'); li.textContent = n; ul.appendChild(li); } body.appendChild(ul); }
    card.append(img, body); list.appendChild(card);
  }
  const met = s.res.filter((r) => r.met).length;
  $('filesub').textContent = `${TOWNS[Math.min(s.town, 3)]} · ${met} of ${s.res.length} met` + (s.lost ? ` · ${s.lost} from out of town, not on file` : '');
  $('filestitle').textContent = s.act >= 2 ? 'Patient files' : 'Neighbours';
  openModal('files');
}
const toggleFiles = () => { if (!$('files').hidden) { $('files').hidden = true; return; } if (!modalOpen()) openFiles(); };
$('filesbtn').addEventListener('click', () => { audio.page(); toggleFiles(); });
$('jobs').addEventListener('click', () => { $('jobs').classList.toggle('open'); audio.page(); drawJobs(); });

// ---------------------------------------------------------------- chairs and what's in them
const mach = (i) => world.machines[i];
const personIn = (m) => (m.cur && m.cur.who) || m.hop.find((h) => h.who) || m.body;
const itemsWaiting = (m) => m.hop.filter((h) => !h.who).length;
const heading = (i) => people.some((p) => p.machine === i && p.state === 'goto');
function seatPerson(p, i) {
  const m = s.machines[i], w = mach(i);
  if (m.cur && !m.cur.who) { m.hop.unshift({ k: m.cur.k }); m.cur = null; }
  m.hop.unshift({ k: s.act >= 3 ? 'deep' : 'person', who: who(p), gift: p.gift || 0 });
  if (p.seat) { p.seat.taken = null; p.seat = null; }
  if (p.chat) town.endChat(p.chat, false);
  p.state = 'seated'; p.machine = i; p.hold(null); p.gest = null; p.task = null; p.plan = [];
  p.sitAt(w.sit.x, w.sit.z, w.sit.yaw, w.sitY, 'strap');
  const r = res(p); if (r && r.st !== 'clinic') { r.st = 'clinic'; town.note(p.rid, 'vol'); }
  audio.whirr(); job('seat'); world.squash(w.g, 0.05);
}
// make sure everyone who should be in a chair is sitting in it (after loading, or time away)
function syncChairs() {
  for (let i = 0; i < E.MAX_CHAIRS; i++) {
    const m = s.machines[i], w = mach(i);
    const wh = personIn(m); if (!wh) continue;
    const id = wh.who ? wh.who.id : wh.id;
    if (byId.has(id)) continue;
    const info = wh.who || wh;
    const p = addPerson({ id: info.id || 'b' + i + Date.now(), name: info.name, seed: info.seed, rid: info.rid ?? -1, x: w.x, z: w.z });
    p.machine = i;
    if (p.rid >= 0 && !m.body) s.res[p.rid].st = 'clinic';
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
    const lv = Math.max(0.001, Math.min(1, m.tank.n / cap));
    w.lv = w.lv === undefined ? lv : w.lv + (lv - w.lv) * Math.min(1, dt * (lv < w.lv ? 2.6 : 5));
    w.wob = Math.max(0, (w.wob || 0) - dt * 1.4);
    const wb = Math.sin(world.time * 21 + i) * w.wob * 0.07;
    w.liquid.scale.set(1 + wb, Math.max(0.001, w.lv * (1 - wb * 0.5)), 1 - wb); w.liquid.position.y = 0.19 + w.liquid.scale.y * 0.5;
    w.liquid.material.color.set(tierColor(m.tank));
    const working = on && m.cur && m.tank.n < cap;
    w.lamp.material.color.set(!on ? 0x333333 : m.body ? 0x8a0010 : m.tank.n >= cap ? 0xffc040 : working ? 0x60e070 : 0x9aa0a0);
    w.dial.rotation.y -= working ? dt * 3 : 0; // (spin flat, about its own axis)
    w.bulbs.forEach((b, k) => b.material.color.set(working && Math.floor(world.time * 6 + k) % 5 === 0 ? (m.cur.who ? 0xff8ab0 : 0xffe080) : 0x777777));
    // the dome comes down over whoever is sitting there
    const want = m.cur?.who || m.body ? 1.4 : 1.62;
    w.dome.position.y += (want - w.dome.position.y) * Math.min(1, dt * 2.5);
    if (w.domeX === undefined) w.domeX = w.dome.position.x;
    w.dome.position.x = w.domeX + (working ? Math.sin(world.time * 53 + i * 2) * 0.004 : 0);
    w.dome.rotation.z = working ? Math.sin(world.time * 41 + i) * 0.008 : 0;
    w.rod.scale.y = Math.max(0.01, 1.95 - (w.dome.position.y + 0.21));
    w.bubbles.forEach((b, k) => { const top = 0.19 + w.liquid.scale.y; b.visible = working && top > 0.32; if (b.visible) { b.position.y = 0.25 + ((world.time * 0.5 + k * 0.23) % 1) * (top - 0.28); } });
    if (working) humNear = Math.min(humNear, Math.hypot(w.x - world.player.x, w.z - world.player.z));
    if (m.cur?.who) { const q = byId.get(m.cur.who.id); if (q) q.face = s.act >= 3 ? 'scared' : m.cur.t / m.cur.dur > 0.6 ? 'worried' : 'happy'; }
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
const CAPS = { flower: 26, toy: 7, shroom: 7, musicbox: 1.2 };
const RATE = { flower: 2.2, toy: 7, shroom: 9, musicbox: 70 };
function spawnItems(dt) {
  const sp = E.stat(s, 'spawn'), rs = E.stat(s, 'respawn');
  for (const k of Object.keys(spawnT)) {
    const have = world.items.filter((it) => it.kind === k).length;
    if (have >= Math.floor(CAPS[k] * sp)) continue;
    if ((spawnT[k] += dt * rs) >= RATE[k]) { spawnT[k] = 0; world.spawnItem(k !== 'musicbox' && Math.random() < E.goldChance(s) ? E.goldOf(k) : k); }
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
const seenNodes = new Set();
function renderBoard() {
  if ($('board').hidden) return;
  $('bw-sp').textContent = fmt(s.sparkle); $('bw-joy').textContent = fmt(s.joy); $('bw-soul').textContent = fmt(s.soul); $('bw-fi').textContent = fmt(s.findings);
  $('bw-joyw').hidden = s.act < 2; $('bw-soulw').hidden = s.act < 3; $('bw-fiw').hidden = !s.moves && !s.findings;
  const vis = NODES.filter((n) => E.nodeVisible(s, n) && (n.req.length === 0 || n.req.some((r) => E.lvl(s, r) > 0)));
  const sig = s.act + vis.map((n) => n.id + E.lvl(s, n.id) + (E.canBuy(s, n) ? 1 : 0) + (E.afford(s, n) ? 1 : 0)).join('') + selected;
  if (selected) showDetail(selected);
  if (sig === boardSig) return;
  boardSig = sig;
  let lines = '';
  for (const n of vis) for (const r of n.req) { const m = NODE[r]; if (!vis.includes(m)) continue; const [x1, y1] = nodePos(n), [x2, y2] = nodePos(m); lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${E.lvl(s, r) ? '#e0607a' : 'rgba(0,0,0,.25)'}" stroke-width="2.5" stroke-dasharray="${E.lvl(s, n.id) ? '' : '5 5'}"/>`; }
  svg.innerHTML = lines;
  for (const el of [...treeEl.querySelectorAll('.nd')]) el.remove();
  const fresh = seenNodes.size > 0;
  for (const n of vis) {
    const el = document.createElement('div');
    const l = E.lvl(s, n.id), unlocked = E.nodeUnlocked(s, n), max = l >= n.max, cost = E.nodeCost(s, n), c2 = E.nodeCost2(s, n);
    el.className = `nd ${n.cur}${!unlocked ? ' locked' : max ? ' max' : !E.afford(s, n) ? ' poor' : ' ready'}${n.keep && n.cur !== 'findings' ? ' gate' : ''}${selected === n.id ? ' sel' : ''}${fresh && !seenNodes.has(n.id + unlocked) ? ' new' : ''}`;
    seenNodes.add(n.id + unlocked);
    el.dataset.id = n.id;
    const [x, y] = nodePos(n); el.style.left = x + 'px'; el.style.top = y + 'px';
    el.innerHTML = `<div class="nm">${unlocked ? pick(n.name, s.act) : '???'}</div><div class="lv">${n.max > 1 ? `${l} / ${n.max}` : l ? 'done' : ''}</div><div class="cs">${max ? '✓' : unlocked ? `${fmt(cost)} ${CUR[n.cur]}${c2 ? ` + ${fmt(c2)} ✦` : ''}` : ''}</div>`;
    treeEl.appendChild(el);
  }
}
function buyNode(id, times = 1) {
  let n = 0;
  for (let i = 0; i < times; i++) if (E.buy(s, id)) n++; else break;
  if (n) {
    audio.buy(); applyBuy(id); boardSig = ''; renderBoard();
    const card = treeEl.querySelector(`[data-id="${id}"]`); card?.classList.add('bought');
    if (card) confetti(card.getBoundingClientRect(), NODE[id].keep ? 60 : 26);
    job('buy', n);
  }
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
  const c2 = E.nodeCost2(s, n);
  $('dtext').innerHTML = tipHtml(id) + (unlocked && !max ? `<br><span class="cost">${fmt(cost)} ${CUR[n.cur]}${c2 ? ` and ${fmt(c2)} sparkle` : ''}</span>` : '');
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
  if (id === 'spinner') log('A new centrifuge is spinning up in the back room.', 'good', 6);
  if (id === 'still' && l === 1) log('The still bubbles away faster now.', 'good', 6);
  if (id === 'bottler') log('The still bottles its own sparkle now. No more carrying bottles!', 'good', 8);
  if (id === 'waiting') log('Two more seats are ready in reception.', 'good', 6);
  if (id === 'garden' && l === 1) log('Two flower beds are out front. Plant something in them!', 'good', 8);
  if (id === 'helper' && l === 1) log('A little tin helper is waiting by the donation box. It\'ll tidy up the town for you.', 'good', 8);
  if (id === 'self' && l === 1) log('The test chair is set up in the back room. Just a little tingle.', 'good', 8);
  if (id === 'chute' && l === 1) log('The drop chute is in reception, by the door to the back.', 'good', 7);
  if (id === 'pipes' && l === 1) log('Copper pipes now run from every centrifuge to the still. No more carrying jars!', 'good', 7);
  if (id === 'box' && l === 1) log('There\'s a donation box outside the front door now.', 'good', 7);
  if (id === 'furnace') log('The old boiler in the back room is lit.', 'bad', 7);
  if (id === 'invite') log(`You can invite people you meet in town now. ${input.device === 'touch' ? 'Tap them' : `Look at them and ${ctl().use}`}.`, 'good', 8);
  if (id === 'study') { closeBoard(); actChange(2); }
  if (id === 'deep') { closeBoard(); actChange(3); }
  if (id === 'final') { closeBoard(); s.flags.final = 1; darkLines(S.FINAL_INTRO, () => darkButton('Go to the back room', () => { busy = false; input.enabled = true; save(); }), 2600); busy = true; }
  showBought();
  save();
}
let shownOnce = false;
function showBought() {
  if (!world) return;
  const want = { testChair: E.stat(s, 'self') > 0, chute: E.stat(s, 'chute') > 0, stillPipes: E.stat(s, 'pipes') > 0, furnace: s.act >= 3, donation: E.stat(s, 'box') > 0, van: E.canMove(s) };
  let changed = false;
  const show = (o, v, d = 0.05) => { if (o.visible === v) return; if (v && shownOnce) world.popIn(o, d); o.visible = v; changed = true; };
  for (const [k, v] of Object.entries(want)) show(world[k], v);
  // only the chairs you've bought are in the back room, and only the seats you've bought in reception
  const nc = E.chairs(s), nw = E.stat(s, 'waiting');
  world.machines.forEach((m, i) => show(m.g, i < nc, 0.1));
  world.spinners.forEach((m, i) => show(m.g, i < E.spins(s), 0.1));
  world.seats.forEach((st, i) => { if (st.g && (i - 4) % 2 === 0) show(st.g, i < nw, 0.05); });
  // (what's there to bump into has changed: work out the ways round again)
  if (changed) world.regrid();
  world.setBeds(E.beds(s), s.beds, shownOnce);
  shownOnce = true;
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
function flyerTex(name, r) {
  const t = canvasTex(128, 176, (c, w) => {
    c.fillStyle = '#f4f0e6'; c.fillRect(0, 0, w, 176); c.fillStyle = '#222'; c.textAlign = 'center';
    c.font = 'bold 22px sans-serif'; c.fillText('MISSING', w / 2, 26);
    c.fillStyle = '#ccc'; c.fillRect(24, 36, 80, 90); c.fillStyle = '#888'; c.beginPath(); c.arc(64, 70, 18, 0, 7); c.fill(); c.fillRect(40, 92, 48, 34);
    c.fillStyle = '#222'; c.font = 'bold 18px sans-serif'; c.fillText(name, w / 2, 148); c.font = '11px sans-serif'; c.fillText('Please call if seen', w / 2, 166);
  });
  // their face, from the files
  const url = r && portraitOf({ ...r, st: 'ok' });
  if (url && t) { const im = new Image(); im.onload = () => t.redraw((c) => { c.filter = 'grayscale(1) contrast(1.1)'; c.drawImage(im, 14, 2, 100, 100, 24, 36, 80, 90); c.filter = 'none'; }); im.src = url; }
  return t;
}
function decay() {
  if (!world) return;
  if (posterAct !== s.act) {
    posterAct = s.act;
    world.posters.forEach((p, k) => { const [lines, face] = S.POSTERS[s.act - 1][k % 5]; p.material.map?.dispose(); p.material.map = posterTex(lines, face, s.act >= 3 ? '#e8dcd0' : '#fff6e8', s.act >= 3 ? '#8a1020' : '#e0607a'); p.material.needsUpdate = true; });
    for (const pl of world.plants) pl.leafM.color.set(s.act >= 3 ? 0x6a5a3a : s.act === 2 ? 0x7a9a5a : 0x5f9e62);
    // the flowers wilt
    const wilt = s.act >= 3 ? 0.65 : s.act === 2 ? 0.2 : 0;
    world.flowerMat?.color.set(new THREE.Color(0xffffff).lerp(new THREE.Color(0x6a5a48), wilt));
    world.bloomMat?.color.set(new THREE.Color(0xffffff).lerp(new THREE.Color(0x6a5a48), wilt));
    world.blossomMat?.color.set(new THREE.Color(0xf6b8cc).lerp(new THREE.Color(0x8a7a6a), wilt));
    world.blossomMat2?.color.set(new THREE.Color(0xfcd8e2).lerp(new THREE.Color(0x9a8a7a), wilt));
    if (world.bloomTulips) { world.bloomTulips.scale.y = 1 - wilt * 0.45; world.bloomTulips.rotation.z = wilt * 0.08; }
    world.leafMat?.color.set(new THREE.Color(world.pal.leaf).lerp(new THREE.Color(0x5a5040), s.act >= 3 ? 0.6 : s.act === 2 ? 0.25 : 0));
    world.wallMats.lowM.color.set(s.act >= 3 ? 0x9aa898 : s.act === 2 ? 0xb0d0c4 : 0xbfe6d6);
    world.wallMats.wallM.color.set(s.act >= 3 ? 0xd8ccc0 : s.act === 2 ? 0xf2e6da : 0xfff2e4);
    world.wallMats.wallT.color.set(s.act >= 3 ? 0xc8ccc4 : s.act === 2 ? 0xdceae6 : 0xeaf6f2);
  }
  const gone = s.act >= 2 ? s.drained * 1.5 + s.fear * 0.5 : 0;
  const boards = s.act >= 3 ? Math.min(16, 2 + Math.floor(gone / 2)) : Math.min(6, Math.floor(gone / 4));
  const broken = s.act >= 3 ? Math.min(world.lamps.length - 2, Math.floor(gone / 3)) : 0;
  // somebody puts up a poster for the missing, now and then, even when you're not there to see it
  const missing = s.res.filter((r) => r.st === 'missing'), pinned = new Set(Object.values(s.flyers));
  const unpinned = missing.filter((r) => !pinned.has(r.n));
  if (unpinned.length && Math.random() < 0.04) { const i = town.flyerSpot(); if (i !== null) pinFlyer(i, unpinned[0].n); }
  const flyers = Object.keys(s.flyers).join(',');
  const sig = `${boards}.${flyers}.${broken}.${s.act}.${night}`;
  if (sig === decaySig) return; decaySig = sig;
  let k = 0;
  for (const H of world.houses) for (const w of H.windows) w.boards.visible = (k++ * 7) % 16 < boards;
  world.lamps.forEach((L, i) => {
    const name = s.flyers[i];
    if (name && L.flyerName !== name) { L.flyerName = name; L.flyer.material = new THREE.MeshToonMaterial({ map: flyerTex(name, s.res.find((r) => r.n === name)) }); }
    L.flyer.visible = !!name; L.broken = (i * 3) % world.lamps.length < broken;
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
  spinner: (h) => spinnerPrompt(h.i),
  still: () => stillPrompt(),
  bed: (h) => bedPrompt(h.i),
  helper: () => (helper.boost > 0 ? 'Your helper (wound up!)' : `Wind up your helper${helper.carry.length ? ` (${helper.carry.length} found)` : ''}`),
};
function growLeft(b) { return Math.max(1, Math.ceil((1 - b.p) * GROW_TIME / E.stat(s, 'grow'))); }
function bedPrompt(i) {
  const b = s.beds[i];
  if (!b) return s.act >= 3 ? 'Plant something' : 'Plant some seeds';
  if (b.p < 1) return `Growing: ${Math.floor(b.p * 100)}% (${fmtTime(growLeft(b))})`;
  return `Pick ${b.n ?? E.bedYield(s)} ${ITEMS[b.k].name}${(b.n ?? E.bedYield(s)) > 1 ? 's' : ''}`;
}
// the flower beds: plant, wait, pick (and it plants itself again)
const cropKind = () => (Math.random() < (s.act >= 3 ? 0.5 : 0.28) ? 'shroom' : 'flower');
function useBed(i) {
  const b = s.beds[i], B = world.beds[i];
  if (!b) {
    s.beds[i] = { k: cropKind(), p: 0 }; audio.plant(); world.squash(B.g, 0.12); world.burst(B.x, 0.45, B.z, 0x8a6a4a, 12, 1.4);
    floatText({ x: B.x, y: 0.9, z: B.z }, 'Planted!', 'small'); job('plant');
    if (!s.seen.planted) { s.seen.planted = 1; hint('It\'ll grow while you do other things. Even while you\'re away.', 4); }
    showBought(); return;
  }
  if (b.p < 1) { hint(`Not ready yet. About ${fmtTime(growLeft(b))} to go.`, 1.6); world.squash(B.g, 0.04); return; }
  const room = bag() - s.carry.length;
  if (room <= 0) { hint('Your pockets are full.', 2); return; }
  if (b.n === undefined) b.n = E.bedYield(s);
  const take = Math.min(room, b.n), got = [];
  for (let k = 0; k < take; k++) got.push(Math.random() < E.goldChance(s) * 1.5 ? E.goldOf(b.k) : b.k);
  s.carry.push(...got); b.n -= take; job('harvest', take);
  audio.pick(s.carry.length); world.squash(B.g, 0.12);
  got.forEach((k, j) => world.fly(k, new THREE.Vector3(B.x - 0.44 + (j % 5) * 0.22, B.g.position.y + 0.45, B.z), 'hand', 0.34, () => world.kick(0.5), 0.35, j * 0.07));
  if (got.some((k) => E.golden(k))) { audio.gold(); floatText({ x: B.x, y: 1.0, z: B.z }, 'Golden!', 'gold'); job('gold'); s.golds++; }
  if (b.n <= 0) { s.beds[i] = { k: cropKind(), p: 0 }; world.burst(B.x, 0.45, B.z, 0x8a6a4a, 8, 1.2); }
  showBought();
}

// ---------------------------------------------------------------- little jobs
let jobsSig = '', jobsShown = false;
function job(t, n = 1) {
  if (!jobsShown) return;
  for (const j of s.jobs) if (j.t === t && !j.done) j.n = Math.min(j.goal, j.n + n);
}
function checkJobs() {
  if (!jobsShown) { if (Object.keys(s.up).length || s.jobsDone) { jobsShown = true; J.fill(s); if (!s.seen.jobs) { s.seen.jobs = 1; log('Little jobs are up on the left. Do them for a bonus!', 'good', 9); } } else return; }
  for (const j of s.jobs) {
    if (j.done || j.n < j.goal) continue;
    j.done = true; s.jobsDone++;
    const row = document.querySelector(`#joblist [data-id="${j.id}"]`), r = row?.getBoundingClientRect();
    E.earn(s, { sp: j.cur === 'sparkle' ? j.reward : 0, joy: j.cur === 'joy' ? j.reward : 0, soul: j.cur === 'soul' ? j.reward : 0 });
    audio.fanfare();
    if (row) { row.classList.add('done'); confetti(r, 18); coins([r.left + r.width * 0.8, r.top + r.height / 2], j.cur, 8); }
    log(`${s.act >= 3 ? 'Quota met' : 'Job done'}: +${fmt(j.reward)} ${CUR[j.cur === 'soul' ? 'soul' : j.cur]}`, s.act >= 3 ? 'bad' : 'good', 5);
    setTimeout(() => { s.jobs = s.jobs.filter((q) => q !== j); J.fill(s); }, 1500);
  }
  // swap out jobs that can't be done any more
  if (s.jobs.some((j) => !j.done && !J.JOBS[j.t].ok(s))) J.fill(s);
}
function drawJobs() {
  const el = $('jobs'); el.hidden = !jobsShown || busy; if (el.hidden) return;
  $('jobshead').textContent = s.act >= 3 ? 'Quota' : s.act === 2 ? 'Jobs' : 'Little jobs';
  const sig = s.jobs.map((j) => j.id).join() + s.act;
  if (sig !== jobsSig) {
    jobsSig = sig; const list = $('joblist'); const had = new Set([...list.children].map((c) => c.dataset.id)); list.innerHTML = '';
    for (const j of s.jobs) {
      const row = document.createElement('div'); row.className = 'job' + (had.size && !had.has(j.id) ? ' new' : '') + (j.done ? ' done' : ''); row.dataset.id = j.id;
      const sym = j.cur === 'sparkle' ? '✦' : j.cur === 'joy' ? '♥' : '●';
      row.innerHTML = `<div class="jt"><span></span><b class="${j.cur}">+${fmt(j.reward)} ${sym}</b></div><div class="jb"><i></i></div>`;
      row.querySelector('span').textContent = J.JOBS[j.t].text(j.goal, s.act, fmt);
      list.appendChild(row);
    }
  }
  // (folded on a phone: just the job nearest done)
  const top = [...s.jobs].sort((a, b) => (b.done ? 2 : b.n / b.goal) - (a.done ? 2 : a.n / a.goal))[0];
  $('jobscount').textContent = $('jobs').classList.contains('open') ? '▴' : `${s.jobs.length} ▾`;
  for (const j of s.jobs) {
    const row = document.querySelector(`#joblist [data-id="${j.id}"]`); if (!row) continue;
    row.classList.toggle('top', j === top);
    row.querySelector('i').style.width = (j.n / j.goal * 100) + '%';
    const sp = row.querySelector('span'), txt = J.JOBS[j.t].text(j.goal, s.act, fmt) + (j.goal > 1 && !j.done ? ` (${fmt(j.n)}/${fmt(j.goal)})` : '');
    if (sp.textContent !== txt) sp.textContent = txt;
  }
}
function machinePrompt(i) {
  const m = s.machines[i];
  if (i >= E.chairs(s)) return 'Not set up yet';
  if (m.body) return carryBody ? 'Someone is still in the chair' : `Take ${m.body.name} out`;
  const parts = [];
  if (m.tank.n) parts.push(`Empty the jar (${m.tank.n})`);
  const f = followers();
  if (f.length && !personIn(m)) parts.push(`Seat ${f[0].name}`);
  if (parts.length) return parts.join(' · ');
  if (!m.cur && s.carry.length) return 'Chairs are for people. Things go in a centrifuge';
  if (m.cur) return `${m.cur.who ? m.cur.who.name : ITEMS[m.cur.k].name}: ${Math.ceil(m.cur.dur - m.cur.t)}s${m.tank.n >= E.stat(s, 'tank') ? ' · jar full' : ''}`;
  return 'Empty chair';
}
const followers = () => people.filter((p) => p.state === 'follow');
const _v3 = new THREE.Vector3();
function lookPerson(ndc = null) {
  const p = world.player, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  let best = null, bs = -1e9;
  for (const q of people) {
    if (!['life', 'waiting', 'escape', 'goto'].includes(q.state) || q.gone || q.wantsGone) continue;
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
  if (q.state === 'waiting' && q.wish && !q.gift) return hasWish(q) >= 0 ? `Give ${q.name} the ${wishName(q.wish)}` : `Bring ${q.name} with you (would love ${/^[aeiou]/.test(wishName(q.wish)) ? 'an' : 'a'} ${wishName(q.wish)})`;
  if (q.state === 'waiting' || (q.state === 'goto' && q.volunteer)) return `Bring ${q.name} with you`;
  if (q.pale) return `${q.name}`;
  if (E.stat(s, 'invite') && s.act >= 2) return `Invite ${q.name}`;
  return `Talk to ${q.name}`;
}
function useOnPerson(q) {
  const follow = () => { if (q.chat) town.endChat(q.chat, false); if (q.seat) { q.seat.taken = null; q.seat = null; } if (q.task?.seat) q.task.seat.taken = null; if (q.task?.sw) q.task.sw.userData.rider = null; q.task = null; q.plan = []; q.state = 'follow'; q.slot = followers().length - 1; q.hold(null); };
  if (q.state === 'escape') { follow(); q.fought = false; q.grabbed = true; s.caught++; audio.hurt(); bubbleSay(q, S.rand(['"No!"', '"Please, let go!"', '"I just want to go home."']), 'shout'); town.witness('grab', q.name); return; }
  if (q.state === 'waiting' && q.wish && !q.gift && giveGift(q)) return;
  if (followers().length >= E.stat(s, 'sack')) { hint('You can\'t bring any more at once.', 2); return; }
  if (q.state === 'waiting' || q.volunteer) { follow(); bubbleSay(q, S.rand(['"Oh! My turn?"', '"Lead the way, doctor."', '"Is it going to hurt?"'])); return; }
  if (q.pale) { town.talkTo(q); return; }
  if (E.stat(s, 'invite') && s.act >= 2) { follow(); q.volunteer = true; q.face = 'happy'; bubbleSay(q, S.rand(['"The clinic? Sure, why not!"', '"I have heard good things!"', '"Well... alright."', '"My friend went there. I haven\'t seen them since."'])); return; }
  const item = town.talkTo(q);
  if (!q.helloJob) { q.helloJob = 1; job('talk'); }
  if (item) {
    if (s.carry.length < bag()) { s.carry.push(item); audio.pick(s.carry.length); hint(`${q.name} gave you a ${ITEMS[item].name}.`, 2.5); town.note(q.rid, 'gift', { item: ITEMS[item].name }); }
    else hint(`${q.name} wants to give you something, but your pockets are full.`, 2.5);
  }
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
    case 'chute': if (s.carry.length) {
      const items = s.carry.splice(0); s.chute.push(...items); audio.pick(3); job('chute', items.length); job('load', items.length);
      const top = new THREE.Vector3(2.3, 1.45, -5.4);
      items.slice(0, 8).forEach((k, j) => world.fly(k, 'hand', top.clone(), 0.34, () => { world.burst(top.x, top.y, top.z, 0xffe080, 4, 1); if (j === Math.min(8, items.length) - 1) world.squash(world.chute, 0.14); }, 0.35, j * 0.06));
      floatText(top, `${items.length} in`, 'small');
    } break;
    case 'donation': {
      const room = bag() - s.carry.length; if (!s.box.length) { world.squash(world.donation, 0.06); break; }
      if (room <= 0) { hint('Your pockets are full.', 2); break; }
      const got = s.box.splice(0, room); s.carry.push(...got); audio.pick(2); job('box');
      if (got.some((k) => E.golden(k))) { audio.gold(); job('gold'); }
      world.squash(world.donation, 0.14);
      const from = new THREE.Vector3(1.85, 0.85, 1.05);
      got.slice(0, 8).forEach((k, j) => world.fly(k, from.clone(), 'hand', 0.3, () => world.kick(0.5), 0.35, j * 0.055));
      break;
    }
    case 'bed': useBed(h.i); break;
    case 'helper': helper.wind(); audio.windup(); world.burst(helper.x, 0.8, helper.z, 0xffe080, 10, 1.6); floatText({ x: helper.x, y: 1.1, z: helper.z }, 'Wind wind wind!', 'small'); job('wind'); break;
    case 'test': {
      if (s.flags.final) { ending(); break; }
      const v = E.selfTest(s);
      if (v) { audio.whirr(); audio.giggle(); flash(s.act >= 3 ? '#600' : '#ffe890', 0.5, 700); log(selfLine(), s.act >= 3 ? 'bad' : 'good', 6); world.burst(-2.4, 1.4, -15, 0xffd860, 20, 2); world.squash(world.testChair, 0.1); showGain([innerWidth / 2, innerHeight * 0.55], v); job('self'); }
      else audio.no();
      break;
    }
    case 'furnace': if (!carryBody) { hint(s.act >= 3 ? 'It\'s warm. It wants feeding.' : 'An old boiler. It\'s warm.', 2); break; } {
      const got = E.stat(s, 'furnace') ? 3 * E.stat(s, 'soulMult') : 0;
      E.earn(s, { sp: 0, joy: 0, soul: got }); dropPerson(carryBody); carryBody = null;
      audio.boom(); world.furnaceLight.intensity = 14; world.burst(2.6, 0.8, -14.4, 0xff6020, 30, 3);
      if (got) { floatText({ x: 2.6, y: 1.4, z: -14.6 }, `+${fmt(got)} souls`, 'soul'); coins({ x: 2.6, y: 1.4, z: -14.6 }, 'soul', 6); }
    } break;
    case 'van': confirmBox(`Move the clinic to a new town? You keep your findings, joy and souls, and everything marked "kept". The rest of the plan, and your sparkle, stay here. (+${E.findingsFor(s)} findings)`, moveTown); break;
    case 'machine': useMachine(h.i); break;
    case 'spinner': useSpinner(h.i); break;
    case 'still': useStill(); break;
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
    w.wob = 1; showGain({ x: w.x - w.f * 0.9, y: 1.5, z: w.z }, got); job('empty');
  }
  const f = followers();
  if (f.length && !personIn(m)) {
    const near = f.find((q) => Math.hypot(q.x - w.x, q.z - w.z) < 4.5);
    if (near) { seatPerson(near, i); followers().forEach((q, k) => { q.slot = k; }); return; }
    if (!did) { hint(`Wait for ${f[0].name} to catch up.`, 2); return; }
  }
  if (!did && !m.cur) hint(s.carry.length ? 'Chairs are for people. Put things in a centrifuge.' : s.act >= 3 ? 'Bring someone.' : 'Bring a volunteer from reception.', 2.5);
}

// ---------------------------------------------------------------- the centrifuges and the still
const spun = (i) => world.spinners[i];
function spinnerPrompt(i) {
  const m = s.spin[i], cap = E.stat(s, 'tank');
  if (i >= E.spins(s)) return 'Not set up yet';
  const parts = [];
  if (m.tank.n) parts.push(m.tank.n >= cap ? 'Take the full jar' : `Take the jar (${m.tank.n}/${cap})`);
  const room = E.stat(s, 'hopper') + (m.cur ? 0 : 1) - m.hop.length;
  if (s.carry.length && room > 0) parts.push(`Put in ${Math.min(room, s.carry.length) > 1 ? Math.min(room, s.carry.length) + ' things' : 'a ' + ITEMS[s.carry[0]].name}`);
  if (parts.length) return parts.join(' · ');
  if (m.cur) return `Spinning a ${ITEMS[m.cur.k].name}: ${Math.ceil(m.cur.dur - m.cur.t)}s${m.hop.length ? ` (${m.hop.length} waiting)` : ''}`;
  if (m.tank.n >= cap) return 'Jar full';
  return s.carry.length ? 'It\'s full up' : 'Centrifuge (empty)';
}
function useSpinner(i) {
  const m = s.spin[i], w = spun(i), cap = E.stat(s, 'tank');
  if (i >= E.spins(s)) { hint('Buy another centrifuge on the clinic plan.', 2.5); return; }
  let did = false;
  if (m.tank.n) {
    const full = m.tank.n >= cap; E.takeJar(s, m); did = true; audio.pour(); job('jar');
    world.burst(w.x - w.f * 0.0, 0.7, w.z - w.f * 0.64, TIER.sp, 10, 1.4); world.squash(w.g, 0.05); world.kick(0.4);
    floatText({ x: w.x, y: 1.3, z: w.z - w.f * 0.64 }, full ? 'Full jar!' : 'Jar', 'small');
    if (!s.seen.jar) { s.seen.jar = 1; log(E.stat(s, 'pipes') ? 'Carry the jar to the still in reception.' : 'Carry the jar to the still in reception, by the door. Pour it in and it turns into sparkle.', 'good', 8); }
  }
  const room = E.stat(s, 'hopper') + (m.cur ? 0 : 1) - m.hop.length;
  if (s.carry.length && room > 0) {
    const items = s.carry.splice(0, room); for (const k of items) m.hop.push({ k }); audio.pick(1); did = true; job('load', items.length);
    const to = new THREE.Vector3(w.funnel.x, w.funnel.y, w.funnel.z);
    items.forEach((k, j) => world.fly(k, 'hand', to.clone(), 0.32, () => { world.burst(to.x, to.y, to.z, E.golden(k) ? 0xffd040 : 0xffe080, 5, 1); if (j === items.length - 1) world.squash(w.g, 0.04); }, 0.35, j * 0.07));
    world.kick(-0.4);
  }
  if (!did) hint(s.carry.length ? (m.tank.n >= cap ? 'The jar is full. Take it first.' : 'It\'s full up. Wait for it to finish.') : 'Find things around town to put in it.', 2.5);
}
function stillPrompt() {
  const st = s.still;
  if (s.flask) return `Pour in ${s.flask.j > 1 ? s.flask.j + ' jars' : 'the jar'}`;
  if (st.ready >= 0.5 && !E.stat(s, 'bottler')) return `Take the bottles (${fmt(st.ready)} sparkle)`;
  if (st.q > 0.5) return 'The still is bubbling…';
  return E.stat(s, 'bottler') ? 'Sparkle still (bottles itself)' : 'Sparkle still (bring a jar)';
}
const STILL = { x: -2.4, z: -5.35 };
function useStill() {
  const st = s.still;
  if (s.flask) {
    const n = s.flask.j || 1; E.pour(s); audio.pour(); audio.amber(); job('pour', n);
    world.burst(STILL.x, 1.9, STILL.z, TIER.sp, 16, 2); world.squash(world.reservoir, 0.06); stillWob = 1;
    floatText({ x: STILL.x, y: 2.1, z: STILL.z }, n > 1 ? `${n} jars in` : 'Glug glug', 'small');
    if (!s.seen.pour) { s.seen.pour = 1; log(E.stat(s, 'bottler') ? 'The still will bottle it.' : 'Give it a moment. Bottles of sparkle will fill on the shelf beside it.', 'good', 7); }
    return;
  }
  if (st.ready >= 0.5) {
    const got = E.collect(s); audio.coin(2); audio.amber(); job('bottle');
    const at = { x: STILL.x - 1.15, y: 1.0, z: STILL.z - 0.38 };
    world.burst(at.x, at.y, at.z, TIER.sp, 14, 1.6); showGain(at, { sp: got, joy: 0, soul: 0 });
    return;
  }
  hint(st.q > 0.5 ? 'Nearly ready. The bottles fill as it bubbles.' : 'Take a jar from a centrifuge and pour it in here.', 2.5);
}
let stillWob = 0, dropT = 0;
function drawSpinners(dt) {
  const n = E.spins(s), cap = E.stat(s, 'tank');
  for (let i = 0; i < E.MAX_SPIN; i++) {
    const m = s.spin[i], w = spun(i);
    if (!w.g.visible) continue;
    const lv = Math.max(0.001, Math.min(1, m.tank.n / cap));
    w.lv = w.lv === undefined ? lv : w.lv + (lv - w.lv) * Math.min(1, dt * (lv < w.lv ? 3 : 5));
    w.liquid.scale.y = Math.max(0.001, w.lv * 0.48); w.liquid.position.y = 0.09 + w.liquid.scale.y / 2;
    const working = i < n && m.cur && m.tank.n < cap;
    w.spd += ((working ? 18 : 0) - w.spd) * Math.min(1, dt * (working ? 1.6 : 0.7));
    w.rotor.rotation.y += w.spd * dt; w.dial.rotation.y -= w.spd * dt * 0.15;
    w.lamp.material.color.set(m.tank.n >= cap ? (Math.floor(world.time * 3) % 2 ? 0xffc040 : 0x8a6a20) : working ? 0x60e070 : 0x9aa0a0);
    w.S.position.x = working ? Math.sin(world.time * 61 + i) * 0.003 : 0;
    world.spinShow(i, [m.cur?.k, ...m.hop.map((h) => h.k)].filter(Boolean));
    const it = w.items.children[0];
    if (it && m.cur) it.scale.setScalar(0.7 * (1 - Math.min(1, m.cur.t / m.cur.dur) * 0.5));
    if (w.spd > 1) humNear = Math.min(humNear, Math.hypot(w.x - world.player.x, w.z - world.player.z));
  }
}
function drawStill(dt) {
  const st = s.still, tot = st.q + st.ready;
  const want = Math.min(1.4, 0.06 + Math.log10(1 + tot / 5) * 0.45);
  stillWob = Math.max(0, stillWob - dt * 1.2);
  const L = world.resLiquid, wb = Math.sin(world.time * 19) * stillWob * 0.05;
  L.scale.y += (want - L.scale.y) * Math.min(1, dt * 2); L.scale.x = L.scale.z = 1 + wb;
  L.position.y = 0.21 + L.scale.y * 0.5;
  const on = st.q > 0.01;
  world.stillFlame.material.color.set(on ? (Math.sin(world.time * 23) > 0 ? 0xff8a30 : 0xffa040) : 0x6a3a20);
  // a drip from the tap while it works
  const d = world.stillDrop;
  if (on || d.visible) { dropT += dt * 2.2; if (dropT >= 1) { dropT = 0; d.visible = on; } d.position.y = 0.68 - dropT * dropT * 0.2; }
  const nb = st.ready >= 0.5 ? Math.min(6, 1 + Math.floor(Math.log2(1 + st.ready / 10))) : 0;
  world.bottles.forEach((b, k) => { const v = k < nb; if (b.visible !== v) { b.visible = v; if (v) world.popIn(b, 0, false); } });
  if (on) humNear = Math.min(humNear, Math.hypot(STILL.x - world.player.x, STILL.z - world.player.z) + 2);
}

// ---------------------------------------------------------------- the people
let arrT = 10, escT = 0, witT = 0;
function arrivals(dt) {
  if (s.act < 2) return;
  if ((arrT -= dt) > 0) return;
  arrT = E.arrivalEvery(s) * (0.7 + Math.random() * 0.6);
  const seats = world.seats.slice(0, E.stat(s, 'waiting'));
  const coming = people.filter((p) => p.volunteer && (p.state === 'goto' || p.state === 'waiting')).length;
  if (coming >= seats.length) return;
  const now = clockT, cand = s.res.map((_, i) => i).filter((i) => { const r = s.res[i], inst = town.instance(i); return r.st === 'ok' && (inst ? inst.state === 'life' && !inst.going : !(town.road.has(i) && (town.away.get(i) || 0) > now)); });
  let q;
  if (cand.length && Math.random() < (s.act >= 3 ? 0.2 : 0.65)) {
    const i = cand[Math.floor(Math.random() * cand.length)];
    q = town.instance(i);
    if (q) { if (q.chat) town.endChat(q.chat, false); if (q.task?.seat) q.task.seat.taken = null; if (q.task?.sw) q.task.sw.userData.rider = null; } else q = town.comeOut(i);
    q.task = null; q.plan = []; q.hold(null);
  } else q = addPerson({ x: (Math.random() - 0.5) * 2, z: 43.5, name: visitorName() });
  q.volunteer = true;
  goTo(q, 'door', [0, -2.5], (p) => findSeat(p));
  if (!s.seen.firstVol) { s.seen.firstVol = 1; log('Someone is walking up the road towards the clinic.', 'good', 8); }
}
function findSeat(p) {
  const seat = world.seats.slice(0, E.stat(s, 'waiting')).find((st) => !st.taken);
  if (!seat) { p.state = 'life'; p.volunteer = false; p.plan = []; p.task = null; return; }
  seat.taken = p.id; p.seat = seat;
  goTo(p, 'seat' + world.seats.indexOf(seat), [seat.front.x, seat.front.z], (q) => { q.state = 'waiting'; q.sitAt(seat.x - Math.sin(seat.yaw) * 0.07, seat.z - Math.cos(seat.yaw) * 0.07, seat.yaw, seat.top); startWaiting(q); });
}
// everyone waiting in reception would love a little something: a gift makes their session worth far more
// (and they won't run off). They won't wait for ever, though.
const WISHES = ['flower', 'flower', 'flower', 'toy', 'toy', 'toy', 'shroom', 'shroom', 'musicbox'];
const patience = () => (s.act >= 3 ? 75 : 95);
const wishName = (k) => ITEMS[k].name;
const hasWish = (q) => s.carry.findIndex((k) => k === q.wish || (E.golden(k) && k.slice(1) === q.wish));
function wishLine(q) {
  const n = wishName(q.wish), a = /^[aeiou]/.test(n) ? 'an' : 'a';
  if (s.act >= 3) return S.rand([`"Could I hold ${a} ${n}? Just to hold."`, `"Is there ${a} ${n}? It would help."`, `"I'd feel better with ${a} ${n}."`]);
  return S.rand([`"Ooh, I'd love ${a} ${n} while I wait!"`, `"Is there ${a} ${n} anywhere? I love those."`, `"${n[0].toUpperCase() + n.slice(1)}s make me so happy."`, `"I don't suppose you have ${a} ${n}?"`]);
}
function startWaiting(q) {
  if (q.wish === undefined) { q.wish = WISHES[Math.floor(Math.random() * (s.act >= 2 ? WISHES.length : 8))]; q.gift = 0; }
  q.waitT = q.waitT || 0; q.wishT = 0;
  bubbleSay(q, wishLine(q));
  if (!s.seen.wish) { s.seen.wish = 1; log(`${q.name} would love ${/^[aeiou]/.test(wishName(q.wish)) ? 'an' : 'a'} ${wishName(q.wish)}. Bring one from town and give it to them: a happy volunteer gives twice the joy and never runs off.`, 'good', 12); }
}
function waitingRoom(dt) {
  for (const q of people) {
    if (q.state !== 'waiting' || q.wish === undefined) continue;
    q.waitT += dt; q.wishT += dt;
    const left = patience() - q.waitT;
    if (!q.gift) q.face = left < patience() * 0.35 ? 'worried' : 'neutral';
    if (!q.gift && q.wishT > 16 && left > 0) { q.wishT = 0; if (Math.random() < 0.6) bubbleSay(q, left < 25 ? S.rand(['"I can\'t wait much longer."', '"Is it nearly my turn?"', '"Maybe I should go..."']) : wishLine(q)); }
    if (left <= 0 && !q.gift) {
      // tired of waiting: off home
      if (q.seat) { q.seat.taken = null; q.seat = null; }
      q.volunteer = false; q.face = 'sad'; speak(q, S.rand(['"I\'ve waited long enough."', '"Maybe another day."', '"Nobody even said hello."']));
      if (q.rid >= 0) town.note(q.rid, 'tired');
      goTo(q, 'out', [0, 5], (z) => { z.state = 'life'; z.plan = []; z.task = null; z.outT = 0; z.outFor = 120; });
      s.left = (s.left || 0) + 1;
      if (!s.seen.left) { s.seen.left = 1; log(`${q.name} got tired of waiting and went home. Seat people sooner, or give them what they'd like.`, 'bad', 9); }
    }
  }
}
function giveGift(q) {
  const i = hasWish(q); if (i < 0) return false;
  const k = s.carry.splice(i, 1)[0], gold = E.golden(k);
  q.gift = q.wish === 'musicbox' ? 4 : gold ? 3 : 2; q.face = 'laugh'; q.waitT = 0;
  world.fly(k, 'hand', new THREE.Vector3(q.x, 1.0, q.z), 0.35, () => world.burst(q.x, 1.2, q.z, 0xff8ab0, 12, 1.6), 0.4);
  audio.giggle(); audio.chime(); job('gift');
  bubbleSay(q, S.rand(s.act >= 3 ? ['"Thank you. Thank you."', '"I\'ll hold on to it."', '"It smells like home."'] : ['"For me? Oh, thank you!"', '"I love it!"', '"You\'re the nicest doctor."', '"This is the best clinic ever!"']));
  floatText({ x: q.x, y: 1.6, z: q.z }, `×${q.gift} joy`, 'joy');
  return true;
}
function checkin() {
  if (!E.stat(s, 'checkin')) return;
  for (const p of people) {
    if (p.state !== 'waiting') continue;
    if (!p.gift && (p.waitT || 0) < 35) continue; // (they wait a little while in case you've something for them)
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
    if (!m.cur?.who || m.cur.gift || Math.random() > rate) continue;
    const p = byId.get(m.cur.who.id); m.cur = null;
    if (!p) continue;
    p.state = 'escape'; p.machine = -1; p.fought = false; p.timer = 0; p.face = 'scared';
    p.x = mach(i).front.x; p.z = mach(i).front.z;
    audio.scream(); speak(p, S.rand(S.RUNNING), 'shout');
    if (!s.seen.firstEsc) { s.seen.firstEsc = 1; hint('Someone got out of their chair! Catch them before they reach the road out of town.', 5); }
  }
}
function finished(e) {
  const w = mach(e.i);
  world.squash(w.dome, e.who ? 0.16 : 0.08); w.wob = Math.max(w.wob || 0, 0.5);
  if (!e.who) {
    world.burst(w.x, 1.0, w.z, e.k === 'shroom' ? 0x9fe8ff : E.golden(e.k) ? 0xffd040 : 0xffe080, 10, 1.8); audio.drip();
    const L = S.LINES[e.k]?.[s.act - 1]; if (L && L.length && Math.random() < 0.18) log(S.fill(S.rand(L)), '', 6);
    return;
  }
  const p = byId.get(e.who.id);
  const L = S.LINES[e.k][Math.min(2, s.act - 1)];
  if (L.length && Math.random() < 0.6) { if (p) speak(p, S.rand(L)); else say(S.rand(L), e.who.name); }
  if (e.k === 'deep') {
    audio.squelch();
    for (let k = 0; k < 3; k++) world.stain(w.x + w.f * (0.3 + Math.random() * 0.9), w.z + (Math.random() - 0.5) * 1.4, 1 + Math.random());
    world.stain(-w.f * 7.85, w.z + (Math.random() - 0.5) * 1.2, 1.3, w.f * Math.PI / 2);
    if (p) { p.makeDead(); p.state = 'body'; p.sitKind = 'dead'; s.machines[e.i].body = { ...e.who, id: p.id }; }
    const rid = e.who.rid ?? -1;
    if (rid >= 0) { town.setStatus(rid, 'missing'); town.note(rid, 'missing'); } else s.lost = (s.lost || 0) + 1;
    return;
  }
  const rid = e.who.rid ?? -1;
  if (rid >= 0) { town.setStatus(rid, 'pale'); town.note(rid, 'drained'); }
  if (p) {
    p.makePale(); p.machine = -1; p.volunteer = false;
    p.x = w.front.x; p.z = w.front.z;
    if (Math.random() < 0.5) speak(p, S.rand(S.LEAVING), 'pale');
    goTo(p, 'out', [0, 5], (q) => { q.state = 'life'; q.plan = []; q.task = null; q.outT = 0; q.outFor = 200; });
  }
}

function spinDone(e) {
  const w = spun(e.i); if (!w?.g.visible) return;
  world.squash(w.g, 0.05); world.burst(w.x, 1.0, w.z, e.k.includes('shroom') ? 0x9fe8ff : E.golden(e.k) ? 0xffd040 : 0xffe080, 8, 1.4);
  if (Math.hypot(world.player.x - w.x, world.player.z - w.z) < 12) audio.drip();
  const L = S.LINES[e.k]?.[s.act - 1]; if (L && L.length && Math.random() < 0.15) log(S.fill(S.rand(L)), '', 6);
  const m = s.spin[e.i]; if (m.tank.n >= E.stat(s, 'tank') && !E.stat(s, 'pipes') && !s.seen.fulljar) { s.seen.fulljar = 1; log('A centrifuge jar is full. Take it to the still in reception.', 'good', 8); }
}

// ---------------------------------------------------------------- moving town
function moveTown() {
  busy = true; input.releaseLock();
  darkLines(S.MOVE, () => {
    for (const p of [...people]) dropPerson(p);
    carryBody = null; s.carryBody = null;
    const got = E.move(s);
    s.res = newRoster(s.town); s.flyers = {}; s.lost = 0; J.fill(s);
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
  for (const f of followers()) { f.state = 'life'; f.volunteer = false; f.plan = []; f.task = null; }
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
  $('sens').value = prefs.sens; $('vol').value = prefs.vol; $('musvol').value = prefs.music; $('quality').value = prefs.quality;
  $('controls').textContent = CTL_TEXT[input.device] || CTL_TEXT.keyboard;
  openModal('settings');
});
$('sens').addEventListener('input', (e) => { prefs.sens = +e.target.value; savePrefs(); });
$('vol').addEventListener('input', (e) => { prefs.vol = +e.target.value; audio.setVolume(prefs.vol); savePrefs(); });
$('musvol').addEventListener('input', (e) => { prefs.music = +e.target.value; audio.setMusicVolume(prefs.music); savePrefs(); });
$('quality').addEventListener('change', (e) => { prefs.quality = e.target.value; savePrefs(); hint('Takes effect next time the game opens.', 3); });
$('wipe').addEventListener('click', () => { $('settings').hidden = true; confirmBox('Start again from the very beginning? Everything will be gone.', () => { saveBlocked = true; store.del(KEY); location.reload(); }); });
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !$('board').hidden) closeBoard();
  if (e.code === 'Tab') { e.preventDefault(); if ($('board').hidden && !modalOpen()) openBoard(); else if (!$('board').hidden) closeBoard(); }
});

// ---------------------------------------------------------------- cheats
let fastWalk = false;
function cheatAct(a) {
  s.up.study = a >= 2 ? 1 : 0; s.up.deep = a >= 3 ? 1 : 0; if (a < 3) s.flags.final = 0;
  s.act = a; applyAct(); posterAct = 0; decaySig = ''; decay(); boardSig = '';
}
const CHEATS = [
  ['Money', [
    ['+1M sparkle', () => { s.sparkle += 1e6; }],
    ['+1B sparkle', () => { s.sparkle += 1e9; }],
    ['+1K joy', () => { s.joy += 1e3; }],
    ['+100 souls', () => { s.soul += 100; }],
    ['+10 findings', () => { s.findings += 10; }],
  ]],
  ['Story', [
    ['Act 1', () => cheatAct(1)], ['Act 2', () => cheatAct(2)], ['Act 3', () => cheatAct(3)],
    ['Move town now', () => { $('cheats').hidden = true; if (s.act < 2) cheatAct(2); s.drained = Math.max(s.drained, 6); moveTown(); }],
  ]],
  ['Time of day', [
    ['Real time', () => { hourOverride = null; nightT = 0; }, () => hourOverride === null],
    ['Morning', () => { hourOverride = 9; nightT = 0; }, () => hourOverride === 9],
    ['Afternoon', () => { hourOverride = 14; nightT = 0; }, () => hourOverride === 14],
    ['Evening', () => { hourOverride = 19; nightT = 0; }, () => hourOverride === 19],
    ['Night', () => { hourOverride = 23; nightT = 0; }, () => hourOverride === 23],
    ['Skip an hour away', () => { cameBack(3600); }],
  ]],
  ['Clinic', [
    ['Finish every chair', () => { for (const m of [...s.machines, ...s.spin]) if (m.cur) m.cur.t = m.cur.dur; }],
    ['Fill the still', () => { s.still.ready += 200 * E.stat(s, 'spMult'); }],
    ['Fill every jar', () => { const cap = E.stat(s, 'tank'); s.spin.forEach((m, i) => { if (i < E.spins(s) && !m.tank.n) { m.tank.n = cap; m.tank.sp = 10 * cap; } }); s.machines.forEach((m, i) => { if (i < E.chairs(s) && !m.tank.n) { m.tank.n = cap; m.tank.sp = 50 * cap; m.tank.joy = s.act >= 2 ? 2 * cap : 0; m.tank.soul = s.act >= 3 ? cap : 0; } }); }],
    ['Fill pockets', () => { while (s.carry.length < bag()) s.carry.push(S.rand(['flower', 'toy', 'shroom'])); }],
    ['Send a volunteer', () => { if (s.act < 2) { hint('Nobody volunteers until the clinic starts its study.', 3); return; } arrT = 0; }],
    ['Grow the beds', () => { for (let i = 0; i < E.beds(s); i++) { if (!s.beds[i]) s.beds[i] = { k: 'flower', p: 0 }; s.beds[i].p = 1; } showBought(); }],
    ['Finish my jobs', () => { for (const j of s.jobs) j.n = j.goal; }],
    ['Golden things', () => { for (let k = 0; k < 6; k++) world.spawnItem(S.rand(['gflower', 'gtoy', 'gshroom'])); hint('Golden things are lying about town.', 3); }],
    ['Calm the town', () => { s.fear = 0; }],
    ['Scare the town', () => { s.fear = E.fearCap(s) * 0.8; }],
  ]],
  ['You', [
    ['Walk fast', () => { fastWalk = !fastWalk; }, () => fastWalk],
    ['Meet everyone', () => { s.res.forEach((r, i) => { if (!r.met) { r.met = 1; town.note(i, 'met'); } }); }],
    ['Back to the clinic', () => { world.player.x = 0; world.player.z = -2.5; world.player.yaw = 0; }],
  ]],
];
function drawCheats() {
  const g = $('cheatgrid'); g.innerHTML = '';
  for (const [title, list] of CHEATS) {
    const h = document.createElement('h5'); h.textContent = title; g.appendChild(h);
    for (const [label, fn, on] of list) {
      const b = document.createElement('button'); b.textContent = label; if (on?.()) b.classList.add('on');
      b.onclick = () => { fn(); audio.buy(); drawCheats(); save(); };
      g.appendChild(b);
    }
  }
}
function toggleCheats() { if (!$('cheats').hidden) { $('cheats').hidden = true; return; } if (modalOpen() && $('settings').hidden) return; $('settings').hidden = true; drawCheats(); openModal('cheats'); }
$('cheatsbtn').addEventListener('click', toggleCheats);

// ---------------------------------------------------------------- guidance
const CTL_TEXT = {
  touch: 'Drag to look, left thumb to walk (push to the edge to hurry), tap things or press Use to use them, Plan for the clinic plan.',
  gamepad: 'Left stick to walk, right stick to look, A to use, Y for the clinic plan, left trigger to hurry.',
  keyboard: 'WASD to walk, mouse to look, Shift to hurry, E or click to use, Tab for the clinic plan.',
};
const CTL = {
  keyboard: { look: 'Click to look around', walk: 'WASD to walk', use: 'press E', key: 'E', plan: 'press Tab' },
  touch: { look: 'Drag to look around', walk: 'left thumb to walk', use: 'tap it', key: 'tap', plan: 'tap Plan' },
  gamepad: { look: 'Right stick to look', walk: 'left stick to walk', use: 'press A', key: 'A', plan: 'press Y' },
};
const ctl = () => CTL[input.device] || CTL.keyboard;
function guide() {
  const g = s.seen, c = ctl();
  if (!g.g1 && !world.inside()) { g.g1 = 1; hint('Things are lying about town. Walk near them to pick them up.', 5); }
  else if (!g.g2 && s.carry.length) { g.g2 = 1; hint(`Take them to the centrifuge in the back room of the clinic and ${c.use}.`, 5); }
  else if (!g.g3 && s.spin[0].tank.n && !s.flask) { g.g3 = 1; hint(`Its jar is filling with sparkle. Take the jar (${c.key}) to the still in reception.`, 6); }
  else if (!g.g5 && s.still.ready >= 0.5 && !E.stat(s, 'bottler')) { g.g5 = 1; hint(`Bottles of sparkle are on the shelf by the still. ${c.use === 'tap it' ? 'Tap' : 'Use'} the still to take them.`, 6); }
  else if (!g.g4 && s.sparkle >= 10) { g.g4 = 1; hint(`Spend sparkle on the clinic plan, on the wall in reception (or ${c.plan}).`, 6); }
}
// one line saying what to do next
function goalText() {
  if (s.flags.final) return 'Go to the back room';
  if (carryBody) return 'Take them to the boiler at the back';
  const f = followers();
  if (f.length) return `Take ${f[0].name} to an empty chair`;
  if (s.flask) return 'Pour the jar into the still in reception';
  if (s.machines.some((m, i) => i < E.chairs(s) && m.tank.n >= E.stat(s, 'tank'))) return 'A chair\'s jar is full. Empty it';
  if (s.spin.some((m, i) => i < E.spins(s) && m.tank.n >= E.stat(s, 'tank'))) return 'A centrifuge jar is full. Take it to the still';
  if (s.still.ready >= 1 && !E.stat(s, 'bottler') && s.still.q < 0.5) return `Bottles are ready at the still (${fmt(s.still.ready)} sparkle)`;
  if (s.carry.length >= bag()) return 'Pockets full. Load a centrifuge in the back room';
  const cheap = NODES.filter((n) => E.nodeVisible(s, n) && E.nodeUnlocked(s, n) && E.lvl(s, n.id) < n.max && n.cur !== 'findings').map((n) => [n, E.nodeCost(s, n)]).filter(([n, c]) => s[n.cur] >= c);
  if (cheap.length && s.sparkle >= 10) return 'Something on the clinic plan is ready to buy';
  if (s.act >= 2) {
    const wq = people.find((q) => q.state === 'waiting' && q.wish && !q.gift && hasWish(q) >= 0);
    if (wq) return `Give ${wq.name} the ${wishName(wq.wish)} in reception`;
    const wq2 = people.filter((q) => q.state === 'waiting' && q.wish && !q.gift).sort((a, b) => b.waitT - a.waitT)[0];
    if (wq2) return `${wq2.name} would love ${/^[aeiou]/.test(wishName(wq2.wish)) ? 'an' : 'a'} ${wishName(wq2.wish)} (${Math.max(0, Math.ceil(patience() - wq2.waitT))}s)`;
    if (people.some((q) => q.state === 'waiting') && !E.stat(s, 'checkin')) return 'Someone is waiting in reception';
  }
  if (s.carry.length) return 'Put what you carry in a centrifuge';
  if (s.spin.some((m, i) => i < E.spins(s) && m.tank.n > 0) && !E.stat(s, 'pipes')) return 'Take a jar from a centrifuge to the still';
  if (E.canMove(s) && E.willing(s) < 0.35) return 'The van outside can move the clinic';
  const gate = NODE[s.act === 1 ? 'study' : s.act === 2 ? 'deep' : 'final'];
  if (s.act === 1 && s.sparkle < 10 && !Object.keys(s.up).length) return 'Find things around town';
  return `Work towards: ${pick(gate.name, s.act)}`;
}

// ---------------------------------------------------------------- every frame
const trail = {}; let doorNear = false;
let saveT = 10, uiT = 0, promptT = 0, nightT = 30, collectT = 0, guideT = 1, decayT = 0, heartT = 0, flickT = 0, chatT = 50;
const piped = { sp: 0, joy: 0, soul: 0 }; let pipedT = 1.4;
const shown = { sp: null, joy: null, soul: null, fi: null }, shownTxt = {};
let lastLifeSp = null, lastCarry = 0, lastGoal = '';
function ripe(i) {
  const B = world.beds[i]; if (!B) return;
  world.burst(B.x, 0.8, B.z, 0xffe080, 14, 1.6); world.squash(B.g, 0.1);
  if (Math.hypot(world.player.x - B.x, world.player.z - B.z) < 14) audio.chime();
  if (!s.seen.ripe) { s.seen.ripe = 1; log(s.act >= 3 ? 'Something has come up in the plots out front.' : 'A flower bed out front is ready to pick!', 'good', 7); }
  world.setCrop(B, s.beds[i]);
}
// counters roll up and down instead of jumping
function rollCounters(dt) {
  for (const [k, key] of [['sp', 'sparkle'], ['joy', 'joy'], ['soul', 'soul'], ['fi', 'findings']]) {
    const v = s[key]; let d = shown[k] ?? v;
    d += (v - d) * Math.min(1, dt * 6); if (Math.abs(v - d) < Math.max(0.5, Math.abs(v) * 0.002)) d = v;
    shown[k] = d; const tx = fmt(d); if (shownTxt[k] !== tx) { shownTxt[k] = tx; $(k).textContent = tx; }
  }
}
function frame(dt) {
  if (!world) return;
  const paused = modalOpen();
  const k = input.consume(dt);
  const p = world.player;
  // the clinic keeps running, even with the board open
  const ev = E.step(s, dt);
  for (const e of ev) {
    if (e.type === 'done') finished(e);
    else if (e.type === 'spun') spinDone(e);
    else if (e.type === 'piped') { stillWob = Math.max(stillWob, 0.4); if (!e.spin) for (const k of ['sp', 'joy', 'soul']) piped[k] += e.got[k]; }
    else if (e.type === 'bottled') piped.sp += e.got.sp;
    else if (e.type === 'ripe') ripe(e.i);
  }
  if ((pipedT -= dt) <= 0) {
    pipedT = 1.4;
    if (piped.sp + piped.joy + piped.soul > 0) {
      const R = { x: -2.4, y: 2.1, z: -5.35 };
      if (world.inside() && Math.hypot(p.x - R.x, p.z - R.z) < 14) { showGain(R, piped, 0.5); world.squash(world.reservoir, 0.05); }
      else { bump('sp'); }
      piped.sp = piped.joy = piped.soul = 0;
    }
  }
  if (!paused && input.enabled) {
    p.yaw -= k.lookX * prefs.sens; p.pitch = Math.max(-1.4, Math.min(1.4, p.pitch - k.lookY * prefs.sens));
    let speed = 3.4 * E.stat(s, 'walk') * (k.sprint ? 1.4 : 1) * (carryBody ? 0.8 : 1) * (fastWalk ? 2.5 : 1);
    const moved = world.move(dt, k.x, k.y, speed);
    world.sprint = !!k.sprint && moved > 0;
    if (moved && Math.floor(p.bob / Math.PI) !== Math.floor((p.bob - moved * 2.6) / Math.PI)) audio.step2();
    for (const e of k.events) if (e === 'use') use(); else if (e?.tap) use(e.tap);
  }
  for (const e of k.events) {
    if (e === 'plan' && !busy) { if (!$('board').hidden) closeBoard(); else if (!modalOpen()) openBoard(); }
    else if (e === 'files' && !busy && $('board').hidden) toggleFiles();
    else if (e === 'cheats' && !busy && $('board').hidden) toggleCheats();
  }
  // a trail, while you carry someone
  if (carryBody && Math.hypot(p.x - (trail.x ?? p.x), p.z - (trail.z ?? p.z)) > 0.7) { trail.x = p.x; trail.z = p.z; if (Math.random() < 0.7) world.stain(p.x + (Math.random() - 0.5) * 0.3, p.z + (Math.random() - 0.5) * 0.3, 0.45); }
  else if (!carryBody) { trail.x = p.x; trail.z = p.z; }
  // picking things up as you walk past
  if ((collectT -= dt) <= 0) {
    collectT = 0.1;
    const room = carryBody ? 0 : bag() - s.carry.length;
    if (room > 0) {
      const got = world.collectNear(E.stat(s, 'reach'), room);
      for (const it of got) {
        s.carry.push(it.kind); audio.pick(s.carry.length);
        if (E.golden(it.kind)) { audio.gold(); s.golds++; job('gold'); floatText({ x: it.x, y: it.y + 0.7, z: it.z }, 'Golden!', 'gold'); if (!s.seen.gold) { s.seen.gold = 1; log('A golden one! Worth eight times as much in a chair.', 'good', 7); } }
      }
      if (got.length) job('collect', got.length);
    }
  }
  spawnItems(dt);
  // the player field, for things that follow you
  const pc = world.cell(p.x, p.z).join(',');
  if ((pFieldT -= dt) <= 0 && (pc !== pCell || !pField)) { pCell = pc; pFieldT = 0.25; pField = world.bfs([[p.x, p.z]]); }
  ctx.flee = E.stat(s, 'flee'); ctx.locks = E.stat(s, 'locks'); ctx.hunt = E.stat(s, 'hunt');
  clockT += dt; ctx.people = people;
  town.update(dt); arrivals(dt); escapes(dt); waitingRoom(dt); helper.update(dt);
  // carrying someone through town is noticed
  if (carryBody && !world.inside() && (witT -= dt) <= 0) { witT = 1; town.witness('body', carryBody.name); }
  if ((guideT -= dt) <= 0) { guideT = 1; guide(); checkin(); syncChairs(); showBought(); }
  for (const q of [...people]) {
    if (q.state === 'carried' || q.gone) continue;
    q.update(dt, ctx);
    if (q.state === 'escaped') { E.escaped(s); if (q.rid >= 0) { town.setStatus(q.rid, 'fled'); town.note(q.rid, 'fled'); } dropPerson(q); log(`${q.name} got away. The town will hear about this.`, 'bad', 8); }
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
  drawChairs(dt); drawSpinners(dt); drawStill(dt);
  world.agents = people; world.doorLocked = E.stat(s, 'locks') > 0;
  world.setHeld(s.carry, !!carryBody, s.flask ? s.flask.j || 1 : 0);
  const wasNear = doorNear; doorNear = Math.hypot(p.x, p.z) < 2.4; if (doorNear && !wasNear && s.act < 3) audio.chime();
  world.covered2d = !$('board').hidden; // the plan covers the whole screen: no need to draw the town under it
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
  rollCounters(dt);
  if (lastLifeSp !== null && s.life.sp > lastLifeSp) job('earn', s.life.sp - lastLifeSp);
  lastLifeSp = s.life.sp;
  if ((uiT -= dt) <= 0) {
    uiT = 0.2;
    $('r-joy').hidden = s.act < 2;
    $('r-soul').hidden = s.act < 3;
    $('r-fi').hidden = !s.moves && !s.findings;
    const ct = carryText(); $('carry').textContent = ct; $('carry').hidden = !ct;
    if (s.carry.length > lastCarry) popEl($('carry')); lastCarry = s.carry.length;
    const gl = goalText(); $('goal').textContent = gl; $('goal').hidden = !gl;
    if (gl !== lastGoal && lastGoal) popEl($('goal'), 'flashy'); lastGoal = gl;
    $('planbtn').classList.toggle('ready', s.sparkle >= 8 && NODES.some((n) => n.cur !== 'findings' && E.canBuy(s, n)));
    checkJobs(); drawJobs();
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
    if (sat.length) { const q = S.rand(sat); const L = S.LINES[s.act >= 3 ? 'deep' : 'person'][Math.min(2, s.act - 1)]; if (L.length) speak(q, S.rand(L)); }
  }
  drawBubbles(dt);
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').classList.remove('show');
  if ((saveT -= dt) <= 0) { saveT = 10; save(); }
}

// ---------------------------------------------------------------- time away
let hiddenAt = 0, last = performance.now();
function cameBack(secs) {
  if (secs < 5) return;
  const got = E.offline(s, secs);
  for (const e of got.done) {
    if (!e.who) continue;
    const rid = e.who.rid ?? -1;
    if (e.k === 'person') { const p = byId.get(e.who.id); if (p) dropPerson(p); if (rid >= 0) { town.setStatus(rid, 'pale'); town.note(rid, 'drained'); } }
    else if (e.k === 'deep') { if (rid >= 0) { town.setStatus(rid, 'missing'); town.note(rid, 'missing'); } else s.lost = (s.lost || 0) + 1; }
  }
  syncChairs();
  const parts = [];
  if (got.sp >= 1) parts.push(`${fmt(got.sp)} sparkle`); if (got.joy >= 1) parts.push(`${fmt(got.joy)} joy`); if (got.soul >= 1) parts.push(`${fmt(got.soul)} souls`);
  if (secs >= 60 && parts.length) log(S.fill(S.AWAY[Math.min(2, s.act - 1)], { away: fmtTime(secs) }) + ` (+${parts.join(', ')})`, s.act === 1 ? 'good' : 'bad', 14);
  if (secs >= 60 && s.beds.slice(0, E.beds(s)).some((b) => b && b.p >= 1)) log(s.act >= 3 ? 'Something has come up in the plots out front.' : 'Your flower beds are ready to pick.', 'good', 10);
  if (secs >= 60 && E.stat(s, 'helper') && s.box.length) log(`Your helper filled the donation box while you were gone (${s.box.length} things).`, s.act >= 3 ? '' : 'good', 10);
  if (world) showBought();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); save(); }
  else if (hiddenAt) { cameBack((Date.now() - hiddenAt) / 1000); hiddenAt = 0; last = performance.now(); }
});
addEventListener('pagehide', save);

function loop(now) {
  requestAnimationFrame(loop);
  const dt = window.__dt ?? Math.min(0.1, (now - last) / 1000); last = now; // __dt: tests can hold time still
  try { frame(dt); } catch (e) { console.error(e); }
}
async function boot() {
  if (!world) { darkLines(['This game needs WebGL, which this browser can\'t use. Try Chrome, Edge, Safari or Firefox on a computer or phone.'], () => {}); return; }
  // the signs and posters are painted with the game's font, so wait (briefly) for it
  try { await Promise.race([Promise.all(['bold 30px Fredoka', '600 22px Fredoka'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]); } catch { /* draw with what we have */ }
  buildWorld();
  applyAct();
  const away = (Date.now() - (s.lastSeen || Date.now())) / 1000;
  syncChairs();
  // anyone the files say is at the clinic, but isn't in a chair, went home
  s.res.forEach((r, i) => { if (r.st === 'clinic' && !s.machines.some((m) => [m.cur, ...m.hop].some((h) => h?.who?.rid === i))) r.st = 'ok'; });
  // seed the town with a few things to find
  for (let k = 0; k < 18; k++) world.spawnItem('flower');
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
  use, lookPerson, openBoard, closeBoard, save, moveTown, ending, caught, seatPerson, addPerson, followers, decay, useSpinner, useStill, PROMPT,
  look(x, z, yaw, pitch = 0) { const p = world.player; p.x = x; p.z = z; p.yaw = yaw; p.pitch = pitch; },
  tick(n = 100, dt = 0.1) { world.noRender = true; try { for (let i = 0; i < n; i++) frame(dt); } finally { world.noRender = false; } },
  get carryBody() { return carryBody; }, town, bubbleSay, openFiles, toggleCheats, cheatAct, cameBack, helper, useBed, showBought, floatText, coins, confetti, checkJobs,
  setHour(h) { hourOverride = h; },
  // for other ways to play (a controller finding its way round the plan)
  CTL, CTL_TEXT, modalOpen, buyNode, get busy() { return busy; },
  panBy(dx, dy) { pan.x += dx; pan.y += dy; applyPan(); },
  zoomBy(k) { const r = wrap.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, pan.z * k); },
  panTo(el) { const r = wrap.getBoundingClientRect(), e = el.getBoundingClientRect(), mx = r.width * 0.18, my = r.height * 0.2; let dx = 0, dy = 0; if (e.left < r.left + mx) dx = r.left + mx - e.left; else if (e.right > r.right - mx) dx = r.right - mx - e.right; if (e.top < r.top + my) dy = r.top + my - e.top; else if (e.bottom > r.bottom - my) dy = r.bottom - my - e.bottom; if (dx || dy) { pan.x += dx; pan.y += dy; applyPan(); } },
  tipFor(el) { if (!el) { tip.hidden = true; return; } const b = el.getBoundingClientRect(); showTip(el.dataset.id, { clientX: b.right, clientY: b.top }); },
  skipIntro() { darkTimers.forEach(clearTimeout); s.seen.intro = 1; busy = false; $('dark').classList.add('gone'); input.enabled = true; },
};
void basic;
