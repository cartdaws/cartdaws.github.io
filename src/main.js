// Bloomhaven: wires the economy, the page, the world and the story together.
import './style.css';
import * as E from './econ.js';
import { BUILDINGS, B, UP, UPGRADES } from './data.js';
import * as S from './story.js';
import { fmt, clock } from './num.js';
import { Input } from './input.js';
import { World } from './world.js';
import { Audio } from './audio.js';
import { Combat } from './combat.js';

const $ = (id) => document.getElementById(id);
const body = document.body;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- saving
const KEY = 'bloomhaven-save', PREFS = 'bloomhaven-prefs';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
function load() {
  const base = E.newState();
  try {
    const raw = store.get(KEY); if (!raw) return base;
    const d = JSON.parse(raw);
    return { ...base, ...d, b: { ...base.b, ...d.b }, up: d.up || {}, flags: d.flags || {}, notes: d.notes || {}, seen: d.seen || {} };
  } catch { return base; }
}
let s = load();
const prefs = (() => { try { return { sens: 1, vol: 0.9, quality: 'high', ...JSON.parse(store.get(PREFS) || '{}') }; } catch { return { sens: 1, vol: 0.9, quality: 'high' }; } })();
const savePrefs = () => store.set(PREFS, JSON.stringify(prefs));
let saveBlocked = false;
function save() {
  if (saveBlocked) return;
  s.lastSeen = Date.now();
  if (world) { const p = world.player; s.flags.pos = [p.x, p.z, p.yaw, p.inCellar ? 1 : 0]; }
  const ok = store.set(KEY, JSON.stringify(s));
  const t = clock();
  $('savetxt').textContent = !ok ? 'Could not save here' : s.act === 1 ? `Mother remembers · ${t}` : s.act === 2 ? 'She remembers.' : `${t}`;
}

// ---------------------------------------------------------------- page helpers
function log(text, cls = '', ttl = 9) {
  const el = $('log'); const p = document.createElement('p');
  p.textContent = text; if (cls) p.className = cls; el.appendChild(p);
  while (el.children.length > 6) el.firstChild.remove();
  setTimeout(() => p.classList.add('fade'), ttl * 1000);
  setTimeout(() => p.remove(), ttl * 1000 + 1600);
}
let hintT = 0;
function hint(text, sec = 3) { const h = $('hint'); h.textContent = text; h.classList.add('show'); hintT = sec; }
function floatText(text, x, y) {
  const f = document.createElement('div'); f.className = 'float'; f.textContent = text;
  f.style.left = x + 'px'; f.style.top = y + 'px'; document.body.appendChild(f);
  setTimeout(() => f.remove(), 1000);
}
function flash(op = 1, ms = 600) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => { f.style.transition = `opacity ${ms}ms`; f.style.opacity = 0; }); }
function journal(key) { const j = (s.flags.journal ||= []); if (!j.includes(key)) { j.push(key); jdirty = true; } }
function mother(k, extra = '') {
  if (s.seen['m:' + k]) return;
  s.seen['m:' + k] = 1; journal('m:' + k);
  if (extra) s.flags['mx_' + k] = extra;
  log(S.MOTHER[k] + extra, 'mother', 14); audio.page();
}
const modalOpen = () => [...document.querySelectorAll('.modal')].some((m) => !m.hidden);
function openModal(id) { $(id).hidden = false; input.releaseLock(); }
for (const m of document.querySelectorAll('.modal')) for (const c of m.querySelectorAll('.close')) c.addEventListener('click', () => { m.hidden = true; audio.page(); });
function paper(text) { $('papertext').textContent = text; openModal('paper'); audio.page(); }
function confirmBox(text, yes) { $('confirmtext').textContent = text; $('confirmyes').onclick = () => { $('confirm').hidden = true; yes(); }; openModal('confirm'); }

// ---------------------------------------------------------------- the world
const audio = new Audio(); audio.setVolume(prefs.vol);
const input = new Input($('view'), $('touch'));
let world = null, combat = null, busy = false, night = false;
try { world = new World($('view'), prefs.quality); } catch (e) { console.error(e); }
addEventListener('resize', () => world?.resize());

function breakNorthWall() {
  for (const c of world.sunroom.children) if (Math.abs(c.position.z + 45) < 0.25 && c.position.y < 4) c.visible = false;
  world.blockers = world.blockers.filter((b) => b.z0 !== -43.4);
  world.block(-8, -43.4, -1.4, -42.6); world.block(1.4, -43.4, 8, -42.6);
  world.open.arena = true;
}
function startCombat() {
  if (combat) return;
  combat = new Combat(world, audio, {
    onKill(ash) { s.ash += ash; s.kills++; },
    onWave(w) { s.wave = Math.max(s.wave, w); hint(`Wave ${w}`, 2.5); if (w % 3 === 0) log(S.MOTHER3[(w / 3 - 1) % S.MOTHER3.length], 'mother', 8); },
    onDeath() { const lost = Math.floor(s.ash * 0.2); s.ash -= lost; audio.sting(); flash(0.8, 1500); log(`You wake up in the Sun Room. The garden kept ${fmt(lost)} ash.`, 'bad', 10); },
    onBossDead() { ending(); },
  });
  combat.build();
}

// Make the world match the save.
function applyWorld() {
  body.classList.toggle('act1', s.act === 1); body.classList.toggle('act2', s.act === 2); body.classList.toggle('act3', s.act >= 3);
  for (const k of ['sight', 'hearing', 'color', 'legs', 'touch']) body.classList.toggle(k, !!s.up[k]);
  body.classList.toggle('blind', !s.up.sight);
  if (!world) return;
  world.setAct(s.act); audio.setAct(s.act);
  for (const [up, room] of [['room_hall', 'hall'], ['room_sunroom', 'sunroom'], ['room_library', 'library'], ['cellar', 'cellar']]) if (s.up[up] && !world.open[room]) world.openRoom(room);
  world.bin.visible = !!s.up.compost || s.composted > 0;
  world.player.seated = !s.up.legs;
  if (s.act >= 3) { breakNorthWall(); startCombat(); $('hp').hidden = false; }
  const pos = s.flags.pos;
  if (pos && s.up.legs) { world.player.x = pos[0]; world.player.z = pos[1]; world.player.yaw = pos[2]; if (pos[3] && world.open.cellar) world.goCellar(true), world.player.x = pos[0], world.player.z = pos[1]; }
  if (!world.walkable(world.player.x, world.player.z)) { world.player.x = 0; world.player.z = 1.5; if (world.player.inCellar) world.goCellar(false); }
  setNight(isNight());
  for (const k in s.notes) if (world.notes?.[k]) world.notes[k].material = world.notes[k].material; // notes stay where they are
}
const isNight = () => { const h = new Date().getHours(); return h >= 22 || h < 6; };
function setNight(n) { night = n; world?.setNight(n); }

// ---------------------------------------------------------------- senses and rooms
function applyUpgrade(id) {
  const u = UP[id]; const f = u.fx;
  if (f.sense) {
    body.classList.add(f.sense);
    if (f.sense === 'sight') reveal();
    else log(S.SENSE[f.sense], '', 8);
    if (f.sense === 'hearing') { audio.init(); audio.enable(); }
    if (f.sense === 'legs') { world.player.seated = false; hint('WASD to walk · drag or click to look around', 6); }
    if (f.sense === 'touch') hint('Click any flower to water it', 4);
  }
  if (f.room) {
    world?.openRoom(f.room); log(S.ROOM[f.room], '', 10);
    if (S.MOTHER[f.room]) setTimeout(() => mother(f.room), 2500);
    if (f.room === 'cellar') hint('The hatch is open', 3);
  }
  if (id === 'compost') { world.bin.visible = true; mother('compost'); $('compostctl').hidden = false; }
  if (id === 'trowel') mother('trowel');
  if (id === 'shears') mother('shears');
  if (id === 'breakglass') crash2();
  if (id === 'final' && combat) { combat.startBoss(); log(S.BOSS, 'bad', 14); }
  if (id === 'moonseed') hint('Moonblooms grow faster when nobody is looking at them', 5);
}

// ---------------------------------------------------------------- the dark
let darkTimers = [];
function darkLines(lines, then, gap = 1700) {
  const dl = $('darklog'); dl.innerHTML = '';
  darkTimers.forEach(clearTimeout); darkTimers = [];
  lines.forEach((line, i) => darkTimers.push(setTimeout(() => { const p = document.createElement('p'); p.textContent = line; dl.appendChild(p); }, 600 + i * gap)));
  darkTimers.push(setTimeout(then, 600 + lines.length * gap));
}
function darkButton(text, onClick) {
  const b = document.createElement('button'); b.className = 'big upg'; b.textContent = text;
  b.onclick = () => { b.remove(); onClick(); }; $('dark').appendChild(b); return b;
}
let sightBtn = null;
function startDark(lines) {
  body.classList.remove('sight'); body.classList.add('blind');
  $('panel').hidden = true; $('hud').hidden = true;
  darkLines(lines, () => { $('bigwater').hidden = false; maybeSight(); });
}
$('bigwater').addEventListener('click', () => {
  audio.init();
  E.click(s); audio.water();
  const said = S.DARK[s.clicks]; if (said) { const p = document.createElement('p'); p.textContent = said; $('darklog').appendChild(p); }
  $('darkcount').textContent = `${fmt(s.petals)} petal${Math.floor(s.petals) === 1 ? '' : 's'}`;
  maybeSight();
});
function maybeSight() {
  if (s.totalPetals >= 5 && !sightBtn && !s.up.sight) {
    sightBtn = darkButton(`${UP.sight.name} (${UP.sight.cost} petals)`, () => {
      if (E.buyUpgrade(s, 'sight')) { audio.buy(); applyUpgrade('sight'); save(); } else { sightBtn = null; maybeSight(); }
    });
  }
  if (sightBtn) sightBtn.disabled = s.petals < UP.sight.cost;
}

function reveal() {
  body.classList.add('sight'); body.classList.remove('blind');
  $('bigwater').hidden = true; $('darkcount').textContent = '';
  $('panel').hidden = false; $('hud').hidden = false; $('paneltoggle').hidden = false;
  input.enabled = true;
  if (!s.seen['sense:sight']) { s.seen['sense:sight'] = 1; log(S.SENSE.sight, '', 8); }
  const day = new Date().toLocaleDateString('en', { weekday: 'long' });
  setTimeout(() => mother('first', ` (P.S. Happy ${day}!)`), 3500);
  dirty = true;
}

// ---------------------------------------------------------------- the shop
let tab = 'grow', dirty = true, jdirty = true, lastSig = '';
const curName = { petals: 'petals', sap: 'sap', seeds: 'seeds', ash: 'ash' };
const costText = (cost, cur, sap) => `${fmt(cost)} ${curName[cur]}${sap ? ` + ${fmt(sap)} sap` : ''}`;
function item({ id, name, cost, cur = 'petals', sap = 0, desc, count, ok }) {
  return `<div class="item${ok ? '' : ' no'}" data-buy="${id}"><div class="n">${name}</div>${count !== undefined ? `<div class="k">${count}</div>` : `<div class="c">${cost === 0 && !sap ? 'Free' : costText(cost, cur, sap)}</div>`}${count !== undefined ? `<div class="c" style="grid-column:1/-1;text-align:left">${costText(cost, cur, sap)}</div>` : ''}<div class="d">${desc}</div></div>`;
}
function growHTML() {
  const out = []; let sig = 'g';
  for (const b of BUILDINGS) {
    if (!E.bldVisible(s, b.id)) continue;
    const c = E.bldCost(s, b.id), ok = s.petals >= c; sig += b.id + s.b[b.id] + (ok ? 1 : 0);
    const each = E.bldRate(s, b.id);
    out.push(item({ id: 'b:' + b.id, name: b.name, cost: c, count: s.b[b.id], ok, desc: `${s.act >= 2 ? b.desc2 : b.desc} <b>+${fmt(each)}/s</b> each${b.sap ? `, ${fmt(b.sap * (s.up.graft_tongues ? 3 : 1))} sap/s` : ''}.` }));
  }
  if (s.b.tulip >= 1 || s.sprouts > 0) {
    const c = E.sproutCost(s), ok = s.petals >= c; sig += 'sp' + s.sprouts + (ok ? 1 : 0);
    out.push(item({ id: 's:sprout', name: 'Sprout', cost: c, count: s.sprouts, ok, desc: s.act >= 2 ? 'It looks up at you. It is so small. It waters the flowers so you don\'t have to.' : 'A little helper! Waters the flowers for you, half as well as you do.' }));
  }
  if (!out.length) out.push('<p class="empty">Water the flower. Something will grow.</p>');
  return [out.join(''), sig];
}
function upgradesHTML(filter) {
  const list = UPGRADES.filter((u) => filter(u) && E.upVisible(s, u)).sort((a, b) => a.cost - b.cost);
  let sig = filter.name;
  const html = list.map((u) => { const ok = E.canAfford(s, u); sig += u.id + (ok ? 1 : 0); return item({ id: 'u:' + u.id, name: u.name, cost: u.cost, cur: u.cur, sap: u.sapCost, desc: u.desc, ok }); }).join('');
  return [html || '<p class="empty">Nothing yet. Keep growing.</p>', sig];
}
const isNormal = (u) => u.cur === 'petals' || (u.cur === 'sap');
const isHeir = (u) => u.cur === 'seeds';
const isAsh = (u) => u.cur === 'ash';
function journalHTML() {
  const j = [...(s.flags.journal || [])].reverse();
  if (!j.length) return '<p class="empty">Letters and notes you find will be kept here.</p>';
  return '<div class="journal">' + j.map((k) => {
    const [t, id] = k.split(':');
    if (t === 'm') return `<p><i>${S.MOTHER[id]}${s.flags['mx_' + id] || ''}</i></p>`;
    if (t === 'w') return `<p>${S.WREN[id].text}</p>`;
    if (t === 'c') return `<p>${S.CABINET_OPEN}</p>`;
    return '';
  }).join('') + '</div>';
}
function renderPanel(force = false) {
  // which tabs exist
  const tabs = { grow: s.act < 3, upgrades: s.act < 3, heirlooms: s.act === 2 && (s.replants >= 1 || s.seeds > 0), ash: s.act >= 3, journal: true };
  for (const b of document.querySelectorAll('#tabs button')) b.hidden = !tabs[b.dataset.tab];
  if (!tabs[tab]) setTab(s.act >= 3 ? 'ash' : 'grow');
  let html, sig;
  if (tab === 'grow') [html, sig] = growHTML();
  else if (tab === 'upgrades') [html, sig] = upgradesHTML(isNormal);
  else if (tab === 'heirlooms') [html, sig] = upgradesHTML(isHeir);
  else if (tab === 'ash') [html, sig] = upgradesHTML(isAsh);
  else { if (!jdirty && !force) return; html = journalHTML(); sig = 'j' + (s.flags.journal || []).length; jdirty = false; }
  if (sig === lastSig && !force) return;
  lastSig = sig;
  $('tab-' + tab).innerHTML = html;
  // the replant button and compost toggle
  const can = E.canReplant(s);
  $('replant').hidden = !can; if (can) $('replant').textContent = `Replant (+${E.seedsFor(s)} seeds)`;
  $('compostctl').hidden = !s.up.compost || s.act >= 3;
}
function setTab(t) {
  tab = t; lastSig = '';
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === t);
  for (const d of document.querySelectorAll('.tab')) d.hidden = d.id !== 'tab-' + t;
  if (t === 'journal') jdirty = true;
  renderPanel(true);
}
$('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { setTab(b.dataset.tab); audio.pop(); } });
$('panel').addEventListener('click', (e) => {
  const it = e.target.closest('[data-buy]'); if (!it) return;
  const [k, id] = it.dataset.buy.split(':');
  let ok = false;
  if (k === 'b') ok = E.buyBuilding(s, id, e.shiftKey ? 10 : 1) > 0;
  if (k === 's') { ok = E.buySprout(s); if (ok && e.shiftKey) for (let i = 0; i < 9 && E.buySprout(s); i++); }
  if (k === 'u') { ok = E.buyUpgrade(s, id); if (ok) applyUpgrade(id); }
  if (ok) { audio.buy(); it.classList.add('new'); if (k === 's') mother('sprout'); renderPanel(true); }
  else audio.pop();
});
$('compostOn').addEventListener('change', (e) => { s.compostOn = e.target.checked; });
$('replant').addEventListener('click', () => confirmBox(S.REPLANT_ASK, () => {
  E.replant(s); s.flags.rewake = true; s.flags.pos = null; save(); saveBlocked = true;
  try { location.reload(); } catch { saveBlocked = false; }
}));
$('paneltoggle').addEventListener('click', () => $('panel').classList.toggle('closed'));

// settings
$('settingsbtn').addEventListener('click', () => {
  $('sens').value = prefs.sens; $('vol').value = prefs.vol; $('quality').value = prefs.quality;
  $('wipe').textContent = s.act === 1 ? 'Start over completely' : 'Forget everything';
  openModal('settings');
});
$('sens').addEventListener('input', (e) => { prefs.sens = +e.target.value; savePrefs(); });
$('vol').addEventListener('input', (e) => { prefs.vol = +e.target.value; audio.setVolume(prefs.vol); savePrefs(); });
$('quality').addEventListener('change', (e) => { prefs.quality = e.target.value; savePrefs(); hint('Takes effect next time the game opens', 3); });
$('wipe').addEventListener('click', () => { $('settings').hidden = true; confirmBox(s.act === 1 ? 'Start a brand new garden? Everything will be gone.' : 'Forget everything? You can. She won\'t.', () => { saveBlocked = true; store.del(KEY); location.reload(); }); });

// the dial on the cabinet
const digits = [...document.querySelectorAll('.digits input')];
digits.forEach((d, i) => d.addEventListener('input', () => { d.value = d.value.replace(/\D/g, '').slice(-1); if (d.value && digits[i + 1]) digits[i + 1].focus(); }));
$('dialtry').addEventListener('click', () => {
  const code = digits.map((d) => d.value).join('');
  if (code === S.CODE) {
    $('dial').hidden = true; s.flags.libraryOpen = true; journal('c:cabinet'); audio.sting();
    setTimeout(() => paper(S.CABINET_OPEN), 300);
  } else { audio.hit(); $('dialhint').textContent = 'Click. Nothing. "' + S.CABINET_HINT.split('"')[1] + '"'; digits.forEach((d) => (d.value = '')); digits[0].focus(); }
});

// ---------------------------------------------------------------- clicking in the world
const PROMPT = {
  flower: 'Water it', plant: () => (s.up.touch ? 'Water it' : 'Too far to reach'), note: 'Read', cabinet: () => (s.flags.libraryOpen ? 'Look inside' : 'Locked'),
  hatch: () => (s.up.cellar ? 'Climb down' : 'Locked'), ladder: 'Climb up', roots: 'Cut the roots (sap)', blight: 'Pull out the rot', weed: 'Hit it', lamp: 'Look at it',
};
function water(h, sx, sy) {
  const v = E.click(s); audio.water();
  floatText('+' + fmt(v), sx, sy);
  if (h?.point) world.burst(h.point, s.act >= 2 && Math.random() < 0.3 ? 0x8a0010 : 0x8fd0ff, 6, 1.2, 0.025);
  if (s.act >= 2 && Math.random() < 0.06) audio.squelch();
}
let atkCool = 0, altCool = 0;
function doClick(ndc, sx, sy) {
  if (busy || modalOpen() || !world || !s.up.sight) return;
  if (s.act >= 3 && combat && combat.inArena()) { attack(); return; }
  const h = world.pick(s.up.legs ? 3.2 : 2.4, ndc);
  if (!h) return;
  switch (h.type) {
    case 'flower': water(h, sx, sy); break;
    case 'plant': if (s.up.touch) water(h, sx, sy); else hint('Your hands don\'t know how yet'); break;
    case 'note': { const n = S.WREN[h.id]; s.notes[h.id] = 1; journal('w:' + h.id); paper(n.text); break; }
    case 'cabinet':
      if (s.flags.libraryOpen) paper(S.CABINET_OPEN);
      else { $('dialhint').textContent = S.CABINET_HINT; digits.forEach((d) => (d.value = '')); openModal('dial'); setTimeout(() => digits[0].focus(), 50); }
      break;
    case 'hatch':
      if (s.up.cellar && s.act === 2) { world.goCellar(true); audio.heart(1); if (!s.seen.cellar) { s.seen.cellar = 1; setTimeout(() => log(S.WREN_CELLAR, 'bad', 12), 3000); } }
      else hint(s.act === 1 ? 'It\'s locked. The wood is warm.' : 'It\'s open a crack.');
      break;
    case 'ladder': world.goCellar(false); break;
    case 'roots': {
      const amt = 1 + E.sapRate(s) * 2; s.sap += amt; audio.squelch();
      world.burst(h.point, 0x8a0010, 14, 2.5, 0.04); floatText('+' + fmt(amt) + ' sap', sx, sy); break;
    }
    case 'blight': world.removeBlight(h.b); if (h.b.counted) s.blights = Math.max(0, s.blights - 1); audio.pop(); break;
    case 'weed': if (world.hitWeed(h.w, s.up.trowel ? 3 : 1)) audio.squelch(); else audio.hit(); break;
    case 'lamp':
      if (s.act === 1) { flash(0.95, 2500); hint('Too bright.'); }
      else { hint('It blinks.'); if (!s.seen.lamp) { s.seen.lamp = 1; audio.sting(); } }
      break;
  }
}
function attack() {
  if (atkCool > 0) return;
  atkCool = 0.45 / E.rateMult(s);
  combat.swing(s);
  world.camera.rotation.z = 0.05;
}
function shoot() {
  if (!E.has(s, 'seedgun') || altCool > 0 || !combat) return;
  altCool = 0.6 / E.rateMult(s);
  const cam = world.camera, dir = new (cam.position.constructor)(0, 0, -1).applyQuaternion(cam.quaternion);
  combat.shoot(s, cam.position.clone().addScaledVector(dir, 0.6), dir, 30 * E.dmgMult(s), true, 26, 0.12, 3.5);
  audio.pop();
}

// pointer: click picks at the cursor; once the pointer is locked, at the crosshair
let down = null, mouseX = -1, mouseY = -1;
const canvas = $('view');
const ndcAt = (x, y) => { const r = canvas.getBoundingClientRect(); return { x: ((x - r.left) / r.width) * 2 - 1, y: -((y - r.top) / r.height) * 2 + 1 }; };
addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !(e.target === canvas || (e.target.id === 'touch' && e.pointerType === 'mouse'))) return;
  audio.init();
  down = { x: e.clientX, y: e.clientY, locked: input.locked };
  if (input.locked) { const r = canvas.getBoundingClientRect(); doClick({ x: 0, y: 0 }, r.left + r.width / 2, r.top + r.height / 2); down = null; }
});
addEventListener('pointerup', (e) => {
  if (e.button !== 0 || !down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  if (moved < 6) doClick(ndcAt(e.clientX, e.clientY), e.clientX, e.clientY);
  down = null;
});
addEventListener('pointermove', (e) => { mouseX = e.clientX; mouseY = e.clientY; });
// taps on the touch layer (it covers the canvas once you can walk)
let tap = null;
$('touch').addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') tap = { x: e.clientX, y: e.clientY, t: performance.now() }; });
$('touch').addEventListener('pointerup', (e) => {
  if (tap && performance.now() - tap.t < 300 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12 && e.clientX > innerWidth * 0.42) doClick(ndcAt(e.clientX, e.clientY), e.clientX, e.clientY);
  tap = null;
});

// ---------------------------------------------------------------- crashes
const crashEl = $('crash');
function crashWindow(title, msg, buttons) {
  crashEl.className = ''; crashEl.hidden = false;
  crashEl.innerHTML = `<div class="win"><div class="tb">${title}</div><div class="body"><div class="ico">✕</div><div>${msg}</div></div><div class="btns">${buttons.map((b, i) => `<button data-i="${i}">${b}</button>`).join('')}</div></div>`;
  return new Promise((res) => { crashEl.onclick = (e) => { const b = e.target.closest('button'); if (b) { crashEl.onclick = null; res(+b.dataset.i); } }; });
}
function blackout(cls = 'black') { crashEl.hidden = false; crashEl.className = cls; crashEl.innerHTML = ''; }


// a face, for half a second
const SCARE = (() => {
  let petals = '';
  for (let i = 0; i < 14; i++) petals += `<ellipse cx="200" cy="62" rx="34" ry="78" fill="#f4e6e0" stroke="#c9a9a0" stroke-width="3" transform="rotate(${i * (360 / 14)} 200 200)"/>`;
  let teeth = '';
  for (let i = 0; i < 13; i++) { const x = 128 + i * 11.5; teeth += `<path d="M${x} 228 l5.5 ${16 + (i % 3) * 6} l5.5 -${16 + (i % 3) * 6}z" fill="#fffbe8"/><path d="M${x} 292 l5.5 -${14 + (i % 2) * 7} l5.5 ${14 + (i % 2) * 7}z" fill="#fffbe8"/>`; }
  return `<svg class="scare" viewBox="0 0 400 400">${petals}<circle cx="200" cy="200" r="112" fill="#f2c35b"/>` +
    `<ellipse cx="160" cy="168" rx="22" ry="30" fill="#120000"/><ellipse cx="240" cy="168" rx="22" ry="30" fill="#120000"/>` +
    `<circle cx="165" cy="160" r="5" fill="#fff"/><circle cx="245" cy="160" r="5" fill="#fff"/>` +
    `<path d="M120 226 Q200 216 280 226 Q290 262 270 296 Q200 312 130 296 Q110 262 120 226z" fill="#5a0008"/>${teeth}` +
    `<path d="M150 300 q3 30 0 50 q-3 -20 0 -50z M232 302 q4 40 0 70 q-4 -30 0 -70z" fill="#8a0010"/>` +
    `<ellipse cx="128" cy="212" rx="14" ry="7" fill="#f7b7c5" opacity=".8"/><ellipse cx="272" cy="212" rx="14" ry="7" fill="#f7b7c5" opacity=".8"/></svg>`;
})();

async function crash1() {
  if (busy) return; busy = true;
  input.releaseLock(); input.enabled = false;
  audio.silence(60);
  await wait(1400);
  const pick = await crashWindow(S.TITLE, `<b>${S.CRASH1}</b><br><br>If you close the program, you might lose information.`, ['Close the program', 'Wait for the program to respond']);
  if (pick === 1) { crashEl.querySelector('.tb').textContent = `${S.TITLE} (Not Responding)`; await wait(2600); }
  blackout('black glitch'); audio.glitch();
  await wait(900);
  // something is very close
  s.act = 2; world.setAct(2); body.classList.remove('act1'); body.classList.add('act2');
  blackout('black'); crashEl.innerHTML = SCARE; audio.scream();
  await wait(450);
  blackout('black');
  await wait(2200);
  body.classList.remove('sight');
  crashEl.hidden = true;
  save();
  darkLines(S.AFTER_CRASH, () => darkButton('Open your eyes', startAct2), 2200);
}
function startAct2() {
  applyWorld(); audio.setAct(2); audio.silence(1);
  body.classList.add('sight'); input.enabled = true; busy = false;
  world.player.x = 0; world.player.z = 0.3; world.player.seated = !s.up.legs; world.player.yaw = 0; world.player.pitch = -0.25;
  s.flags.replantKnown = true;
  log(S.ACT2_START, 'bad', 14);
  setTimeout(() => mother('act2'), 5000);
  dirty = true; save();
}

async function crash2() {
  if (busy) return; busy = true;
  input.releaseLock(); input.enabled = false;
  audio.glass(); flash(1, 1800);
  await wait(1300);
  await crashWindow(S.TITLE, `<b>${S.TITLE} has stopped working</b><br><br>A problem caused the program to stop working correctly. Please close the program.`, ['Close program']);
  blackout('black glitch'); audio.glitch(); audio.roar();
  await wait(1500);
  s.act = 3; save();
  body.classList.remove('sight'); crashEl.hidden = true;
  darkLines(S.ACT3_START, () => darkButton('Pick up the shears', startAct3), 2400);
}
function startAct3() {
  applyWorld();
  body.classList.add('sight'); input.enabled = true; busy = false;
  Object.assign(world.player, { x: 0, z: -40, yaw: 0, pitch: 0, seated: false });
  if (world.player.inCellar) world.goCellar(false);
  hint('North. Through the glass.', 5);
  setTab('ash'); dirty = true; save();
}

function ending() {
  busy = true; input.releaseLock(); s.flags.ended = true; save();
  const el = $('ending'); el.hidden = false; el.innerHTML = '';
  S.ENDING.forEach((line, i) => setTimeout(() => { const p = document.createElement('p'); p.textContent = line; el.appendChild(p); }, 1500 + i * 3800));
  setTimeout(() => {
    const p = document.createElement('p'); p.className = 'small';
    const h = Math.floor(s.playTime / 3600), m = Math.floor((s.playTime % 3600) / 60);
    p.textContent = `You kept the garden for ${h ? h + 'h ' : ''}${m}m, since ${s.firstDate}. ${fmt(s.kills)} things put to rest.`;
    el.appendChild(p);
    const b = document.createElement('button'); b.className = 'big'; b.textContent = 'Stay a while';
    b.onclick = () => { el.hidden = true; busy = false; input.enabled = true; };
    el.appendChild(b);
  }, 1500 + S.ENDING.length * 3800 + 1000);
}

// ---------------------------------------------------------------- timers for things that happen on their own
let chatT = 20, blightT = 90, weedT = 120, nightCheck = 0, saveT = 10, uiT = 0, heartT = 0, promptT = 0, burning = false;
function chatter() {
  if (!s.sprouts || !s.up.sight || s.act >= 3) return;
  let lines = s.act >= 2 ? S.SPROUT_LINES_2 : S.SPROUT_LINES;
  if (night) lines = S.SPROUT_NIGHT(clock());
  log(`"${lines[Math.floor(Math.random() * lines.length)]}"`, 'sprout', 7);
  audio.chirp(s.act >= 2);
}

function onEvents(ev) {
  for (const e of ev) if (e === 'composted') {
    const t = s.act === 1 ? S.COMPOST[Math.min(s.composted - 1, S.COMPOST.length - 1)] : S.COMPOST_2[Math.floor(Math.random() * S.COMPOST_2.length)];
    log(t, s.act === 1 && s.composted < 3 ? '' : 'bad', 9);
    if (s.act === 1 && s.composted >= 3) setTimeout(crash1, 6000);
  }
}

function frame(dt) {
  if (busy) return;
  const playing = s.up.sight;
  // the economy
  onEvents(E.tick(s, dt));
  // compost: a sprout walks over just before its time
  if (world && s.up.compost && s.compostOn && s.sprouts > 0 && s.compostT > 33 && !world.sprouts.some((x) => x.mode === 'compost')) world.sendToCompost(() => audio.crunch());
  // controls
  const k = input.consume(dt);
  if (world && playing && !modalOpen()) {
    const p = world.player, sens = prefs.sens;
    p.yaw -= k.lookX * sens; p.pitch -= k.lookY * sens;
    if (p.seated) { p.yaw = Math.max(-1.1, Math.min(1.1, p.yaw)); p.pitch = Math.max(-1.1, Math.min(0.5, p.pitch)); }
    else p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch));
    if (!p.seated) {
      const fast = s.act >= 3 ? (k.sprint ? 9 : 6) : (k.sprint ? 5.5 : 3.2);
      world.move(dt, k.x, k.y, fast);
    }
    for (const e of k.events) {
      if (e === 'use') { const r = canvas.getBoundingClientRect(); doClick({ x: 0, y: 0 }, r.left + r.width / 2, r.top + r.height / 2); }
      if (e === 'throw' && s.act >= 3) shoot();
    }
  }
  // fighting
  if (combat && s.act >= 3) {
    atkCool -= dt; altCool -= dt;
    const fighting = combat.inArena() && !modalOpen();
    const holding = (input.held || k.use) && fighting;
    const burn = holding && E.has(s, 'burner');
    if (burn) combat.burn(s, dt); else if (holding) attack();
    if (burn !== burning) { burning = burn; audio.burner(burn); }
    combat.update(dt, s, s.act);
    $('hp').firstElementChild.style.width = Math.max(0, (combat.hp / combat.maxHp) * 100) + '%';
    $('vignette').style.opacity = combat.hurtT > 0 ? 1 : combat.hp < 30 ? 0.5 : 0;
    world.camera.rotation.z *= 0.8;
  }
  // act two: rot, weeds and heartbeats
  if (s.act === 2 && playing && world) {
    if ((blightT -= dt) <= 0) { blightT = 70 + Math.random() * 60; if (world.spawnBlight()) { if (!s.seen.blight) { s.seen.blight = 1; log(S.BLIGHT, 'bad', 10); } else hint('Something is rotting', 2.5); } }
    const limit = E.has(s, 'eyes') ? 50 : 25;
    for (const b of world.blightList) if (!b.counted && b.age > limit) { b.counted = true; s.blights++; log('The rot spread. Everything grows a little slower.', 'bad', 8); }
    if ((weedT -= dt) <= 0) {
      weedT = 90 + Math.random() * 70;
      if (world.weeds.length < 4) { world.spawnWeed(); if (!s.flags.weedSeen) { s.flags.weedSeen = true; log(S.WEED, 'bad', 10); } }
    }
    for (const w of world.weeds) if (w.eating > 0) s.petals = Math.max(0, s.petals - E.pps(s) * 0.04 * dt);
    if (world.player.inCellar && (heartT -= dt) <= 0) { heartT = 0.9; audio.heart(0.8); }
    // Wren, in the roots
    if (world.player.inCellar && !s.seen.wrenTurn) {
      const wp = world.wren.position, p = world.player;
      const d = Math.hypot(wp.x - p.x, wp.z - p.z);
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      if (d < 3.2 && ((wp.x - p.x) * fx + (wp.z - p.z) * fz) / d > 0.85) {
        s.seen.wrenTurn = 1; world.wrenHead.rotation.y = 1.2; world.wrenHead.rotation.z = 0.4;
        audio.sting(); $('vignette').style.opacity = 1; setTimeout(() => ($('vignette').style.opacity = 0), 700);
      }
    }
  }
  // moonblooms
  if (world && playing) s.moonWatched = world.moonWatched();
  // story milestones
  if (s.b.moon >= 1) mother('moon');
  if (s.b.heart >= 1) mother('heart');
  if (s.replants >= 1 && s.up.sight) mother('replant');
  // sprouts talk
  if ((chatT -= dt) <= 0) { chatT = 18 + Math.random() * 20; chatter(); }
  // real time
  if ((nightCheck -= dt) <= 0) {
    nightCheck = 30; const n = isNight();
    if (n !== night) setNight(n);
    if (n && playing && !s.seen['night' + new Date().toDateString()]) { s.seen['night' + new Date().toDateString()] = 1; log(S.nightText(new Date().getHours()), 'bad', 10); }
  }
  // the world
  if (world && playing) {
    if (!world.sprouts.some((x) => x.mode === 'compost')) world.syncSprouts(s.act >= 3 ? 0 : s.sprouts);
    world.syncPlants(s.b);
    world.updatePlants(dt, { moon: s.moonWatched });
    world.update(dt);
    if (s.act === 2 && night) audio.music(1); else audio.music(night ? 0.6 : 0);
    // what is under the crosshair
    if ((promptT -= dt) <= 0) {
      promptT = 0.12;
      const ndc = input.locked || mouseX < 0 ? { x: 0, y: 0 } : ndcAt(mouseX, mouseY);
      const h = combat?.inArena() ? null : world.pick(s.up.legs ? 3.2 : 2.4, ndc);
      const pr = h ? PROMPT[h.type] : '';
      $('prompt').textContent = typeof pr === 'function' ? pr() : pr || '';
      $('crosshair').classList.toggle('hot', !!h);
      $('prompt').style.display = input.locked ? '' : 'none';
      canvas.style.cursor = h ? 'pointer' : 'default';
    }
  }
  // the bar and the panel
  if ((uiT -= dt) <= 0) {
    uiT = 0.2;
    $('petals').textContent = fmt(s.petals);
    $('pps').textContent = `+${fmt(E.pps(s) + E.sproutPps(s))}/s`;
    $('r-sap').hidden = s.act < 2; $('sap').textContent = fmt(s.sap); $('sps').textContent = E.sapRate(s) ? `+${fmt(E.sapRate(s), 2)}/s` : '';
    $('r-seeds').hidden = !s.seedsTotal; $('seeds').textContent = fmt(s.seeds);
    $('r-ash').hidden = s.act < 3; $('ash').textContent = fmt(s.ash);
    $('r-sprouts').hidden = !s.sprouts || s.act >= 3; $('sproutn').textContent = s.sprouts;
    $('r-petals').hidden = s.act >= 3;
    if (playing) renderPanel(dirty); dirty = false;
    body.classList.toggle('locked', input.locked);
  }
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').classList.remove('show');
  if ((saveT -= dt) <= 0) { saveT = 10; save(); }
}

// ---------------------------------------------------------------- time away
let hiddenAt = 0;
function cameBack(secs, quiet = false) {
  if (secs < 5) return;
  const got = E.offline(s, secs);
  if (secs < 60 || quiet) return;
  const text = S.awayText(s.act, secs, fmt(got.petals));
  if (s.up.sight) log(text, s.act >= 2 ? 'bad' : 'mother', 14);
  else { const p = document.createElement('p'); p.textContent = text; $('darklog').appendChild(p); }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); save(); }
  else if (hiddenAt) { cameBack((Date.now() - hiddenAt) / 1000); hiddenAt = 0; last = performance.now(); }
});
addEventListener('pagehide', save);

// ---------------------------------------------------------------- start
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  try { frame(dt); } catch (e) { console.error(e); }
}
function boot() {
  applyWorld();
  const away = (Date.now() - (s.lastSeen || Date.now())) / 1000;
  if (!world) {
    startDark(['Something is wrong with your eyes.', 'This game needs WebGL, which this browser has turned off.']);
    return;
  }
  if (s.flags.rewake) {
    delete s.flags.rewake;
    const lines = S.REWAKE[Math.min(s.replants, S.REWAKE.length - 1)];
    if (s.up.sight) { body.classList.remove('sight'); darkLines(lines, () => darkButton('Open your eyes', () => { reveal(); save(); }), 1900); }
    else startDark(lines);
  } else if (!s.up.sight) {
    startDark(s.totalPetals > 0 ? ['You are still here.', 'The flower is still here.'] : S.INTRO);
  } else if (s.act === 1 && s.composted >= 3) {
    reveal(); setTimeout(crash1, 1500);
  } else {
    reveal();
    if (s.act >= 3 && s.flags.ended) hint('The garden is quiet.', 4);
  }
  cameBack(away);
  if (s.act >= 3) setTab('ash');
  renderPanel(true);
  requestAnimationFrame(loop);
}
boot();

// for testing
window.__game = {
  get s() { return s; }, E, get world() { return world; }, get combat() { return combat; }, audio,
  give(p = 1e6, sap = 0) { E.gain(s, p); s.sap += sap; dirty = true; },
  buy(id) { const ok = E.buyUpgrade(s, id); if (ok) applyUpgrade(id); dirty = true; return ok; },
  crash1, crash2, save, frame, doClick, setTab,
};
void B;
