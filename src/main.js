import * as THREE from 'three';
import { World, CELL, hash, rng, ITEM_GEO } from './world.js';
import { Staff, Mannequin, Regular } from './enemies.js';
import { Sound, announce, staffVoice } from './audio.js';
import { makePost } from './post.js';
import { Input, isTouchDevice } from './input.js';
import * as STORY from './story.js';
import './style.css';

// ---------------------------------------------------------------- tuning
const params = new URLSearchParams(location.search);
const QUICK = params.has('quick');
const DAY_LEN = QUICK ? 40 : 180;     // seconds of open hours
const NIGHT_LEN = QUICK ? 40 : 120;   // seconds of closed hours
const WALK = 3.3, SPRINT = 6.2, CROUCH = 1.6;
const HUNGER_RATE = 100 / 300;        // empty in five minutes
const BATTERY_RATE = 100 / 170;       // a full battery lasts most of a night
const NOISE = { still: 0, crouch: 2.5, walk: 7, sprint: 18 };
const MAX_CARRY = 3;

// Storage may be missing or refuse (private mode, sandboxed frames).
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

// ---------------------------------------------------------------- renderer
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: params.has('shot'), powerPreference: 'high-performance' });
} catch (e) {
  document.getElementById('title').innerHTML = '<h2>NO 3D</h2><p class="hint">This device or browser could not start WebGL, which the game needs. Try another browser, or turn on hardware acceleration.</p>';
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 120);
camera.rotation.order = 'YXZ';
scene.add(camera);

const DAY_FOG = new THREE.Color(0xcfccc2), NIGHT_FOG = new THREE.Color(0x020203);
scene.fog = new THREE.Fog(DAY_FOG.clone(), 6, 48);
scene.background = scene.fog.color;
const hemi = new THREE.HemisphereLight(0xfffbee, 0x8d887c, 3.0);
scene.add(hemi);

// the flashlight casts real shadows
const flash = new THREE.SpotLight(0xfff0d4, 0, 32, 0.45, 0.55, 1.5);
flash.position.set(0.18, -0.12, 0.05);
flash.target.position.set(0, -0.05, -1);
flash.castShadow = true;
flash.shadow.mapSize.set(1024, 1024);
flash.shadow.camera.near = 0.15;
flash.shadow.camera.far = 32;
flash.shadow.bias = -0.0004;
flash.shadow.normalBias = 0.03;
camera.add(flash, flash.target);

// a few real lights follow the panels that still work at night
const lightPool = Array.from({ length: 4 }, () => {
  const l = new THREE.PointLight(0xdfe8ff, 0, 11, 1.6);
  scene.add(l);
  return l;
});

// dust hanging in the air
const DUST = 600;
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3).map(() => (Math.random() - 0.5) * 16), 3));
const dustMat = new THREE.PointsMaterial({ color: 0xfff6e0, size: 0.016, transparent: true, opacity: 0.35, depthWrite: false });
const dust = new THREE.Points(dustGeo, dustMat);
dust.frustumCulled = false;
scene.add(dust);

const post = makePost(renderer, scene, camera);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  post.resize(innerWidth, innerHeight);
});

// ---------------------------------------------------------------- state
const world = new World(scene);
const sound = new Sound();
const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries([
  'title', 'pause', 'death', 'win', 'hud', 'clock', 'day', 'goal', 'hunger', 'stamina', 'battery',
  'prompt', 'pa', 'death-text', 'death-sub', 'win-sub', 'note', 'note-text', 'note-count',
  'notes', 'noise', 'light', 'carry', 'hide-mask', 'best', 'sens', 'vol', 'resume', 'retry', 'newgame', 'flashout',
  'quality', 'quality-now', 'hint', 'fs1', 'fs2', 'touch', 'parts', 'progress',
].map((id) => [id.replace(/-(\w)/g, (_, c) => c.toUpperCase()), $(id)]));

const settings = { sens: 1, vol: 0.9, quality: 'auto', ...store.get('assembly-settings', {}) };
ui.sens.value = settings.sens;
ui.vol.value = settings.vol;
ui.quality.value = settings.quality;
sound.setVolume(settings.vol);
const saveSettings = () => store.set('assembly-settings', settings);
ui.sens.addEventListener('input', () => { settings.sens = +ui.sens.value; saveSettings(); });
ui.vol.addEventListener('input', () => { settings.vol = +ui.vol.value; sound.setVolume(settings.vol); saveSettings(); });
ui.quality.addEventListener('change', () => {
  settings.quality = ui.quality.value; saveSettings();
  applyQuality(settings.quality === 'auto' ? (isTouchDevice() ? 'medium' : 'high') : settings.quality);
});

// ---------------------------------------------------------------- quality
// Three tiers. "Auto" starts high on computers and medium on phones and
// tablets, then steps down if frames get slow.
const TIERS = {
  high: { pr: Math.min(devicePixelRatio, 1.5), shadows: 1024, bloom: true, radius: 3, dust: true, ao: true, shafts: true },
  medium: { pr: Math.min(devicePixelRatio, 1), shadows: 512, bloom: true, radius: 3, dust: true, ao: false, shafts: true },
  low: { pr: Math.min(devicePixelRatio, 0.75), shadows: 0, bloom: false, radius: 2, dust: false, ao: false, shafts: false },
};
let tier = 'high', Q = TIERS.high;
function applyQuality(name) {
  tier = name; Q = TIERS[name];
  renderer.setPixelRatio(Q.pr);
  post.setPixelRatio(Q.pr);
  post.bloom.enabled = Q.bloom;
  post.ao.enabled = Q.ao && !params.has('noao');
  world.shafts = Q.shafts;
  if (Q.shadows && flash.shadow.mapSize.x !== Q.shadows) {
    flash.shadow.mapSize.set(Q.shadows, Q.shadows);
    flash.shadow.map?.dispose(); flash.shadow.map = null;
  }
  world.radius = Q.radius;
  dust.visible = Q.dust;
  ui.qualityNow.textContent = settings.quality === 'auto' ? `(now ${name})` : '';
}
const frameTimes = [];
let slowSince = 0;
function autoQuality(dt) {
  if (settings.quality !== 'auto' || mode !== 'play') return;
  frameTimes.push(dt);
  if (frameTimes.length < 90) return;
  const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
  frameTimes.length = 0;
  if (avg > 0.034) { // slower than ~30 fps
    if (!slowSince) slowSince = time;
    if (time - slowSince > 2 && tier !== 'low') { applyQuality(tier === 'high' ? 'medium' : 'low'); slowSince = 0; }
  } else slowSince = 0;
}

const best = store.get('assembly-best', null);
if (best) ui.best.textContent = best.won ? `You got out in ${best.days} day${best.days === 1 ? '' : 's'}` : `Your best: ${best.parts} of ${STORY.PARTS} parts`;

const player = {
  pos: new THREE.Vector3(CELL / 2, 0, 0),
  yaw: Math.PI / 2, pitch: 0,
  stamina: 100, hunger: 100, battery: 100, exhausted: false,
  crouch: false, eyeY: 1.62, noise: 0, noiseBoost: 0,
  flash: true, bob: 0, stepAcc: 0, lit: false,
  hidden: null, hideYaw: 0,
  notes: 0, carry: 0,
};

let mode = 'title'; // title | play | pause | dying | dead | won
let time = 0;
let phaseT = 0;
let night = false, nightK = 0;
let dayNum = Number(params.get('day') || 1), nightsSurvived = dayNum - 1;
let staff = [];
let regulars = [];
let spawnTimer = 0;
let chasing = false, heartLevel = 0;
let middaySaid = false;
let finale = false;
let readingNote = null;
let noises = [], noiseId = 0;
let projectiles = [], shards = [];
let dying = null;
let checkpoint = null;
// the way out: five flat-pack parts, then assembly at the collection point
let parts = 0, partWaiting = false, partTimer = 0;
let assembly = 0, doorOpen = false, hammerT = 0, assemblingSaid = false, assemblingNow = false;
let doorModel = null;
if (params.has('night')) phaseT = DAY_LEN - 3;

// ---------------------------------------------------------------- input
const canvas = renderer.domElement;
const input = new Input(canvas, ui.touch);
input.enabled = true;
addEventListener('keydown', (e) => { if (mode === 'dead' && e.code === 'KeyR') retryDay(); });
const keyName = (a) => {
  const l = input.label(a);
  return input.device === 'keyboard' ? `[${l}]` : input.device === 'gamepad' ? `(${l})` : l;
};

// Events from any device. Outside play, "use" confirms whatever screen is up.
function handleInput(dt) {
  const inp = input.consume(dt);
  if (mode === 'play') {
    const k = settings.sens;
    player.yaw -= inp.lookX * k;
    player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - inp.lookY * k));
    if (player.hidden) { // peek, but only so far
      const d = Math.atan2(Math.sin(player.yaw - player.hideYaw), Math.cos(player.yaw - player.hideYaw));
      player.yaw = player.hideYaw + Math.max(-0.7, Math.min(0.7, d));
      player.pitch = Math.max(-0.4, Math.min(0.4, player.pitch));
    }
    for (const e of inp.events) {
      if (e === 'use') interact();
      else if (e === 'flash') toggleFlash();
      else if (e === 'throw') throwItem();
      else if (e === 'crouch' && !player.hidden) player.crouch = !player.crouch;
      else if (e === 'pause' || e === 'unlocked') { setMode('pause'); input.releaseLock(); }
    }
  } else if (inp.events.includes('use') || inp.events.includes('pause')) {
    if (mode === 'title') startGame();
    else if (mode === 'pause') resume();
    else if (mode === 'dead') retryDay();
  }
  return inp;
}

function startGame() {
  sound.init();
  setMode('play');
  input.requestLock();
  sound.chime();
  saveCheckpoint();
  pa('Welcome. The store is open. We hope you find everything you need.');
  partTimer = 8;
  if (input.device !== 'touch') setTimeout(() => {
    if (input.lockFailed && mode === 'play') showHint('Hold the left mouse button and drag to look around.');
  }, 600);
}
function resume() { sound.init(); setMode('play'); input.requestLock(); }

let hintTimer = 0, modeSince = 0;
const settled = () => performance.now() - modeSince > 450; // ignore the click that follows a tap
function showHint(text) { ui.hint.textContent = text; ui.hint.classList.add('show'); hintTimer = 6; }

// fullscreen, where the browser allows it
const canFull = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
for (const b of [ui.fs1, ui.fs2]) {
  b.hidden = !canFull;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    try {
      const el = document.documentElement;
      if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else { const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el); if (r && r.catch) r.catch(() => {}); }
    } catch { /* refused */ }
  });
}

// leave the game paused when the tab or app goes to the background
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') setMode('pause'); });

ui.title.addEventListener('click', () => { if (settled()) startGame(); });
ui.resume.addEventListener('click', (e) => { e.stopPropagation(); resume(); });
ui.pause.addEventListener('click', (e) => { if (e.target === ui.pause && settled()) resume(); });
ui.retry.addEventListener('click', (e) => { e.stopPropagation(); retryDay(); });
ui.newgame.addEventListener('click', (e) => { e.stopPropagation(); location.reload(); });
ui.win.addEventListener('click', () => { if (settled()) location.reload(); });
ui.note.addEventListener('click', () => closeNote());

function setMode(m) {
  mode = m;
  ui.title.hidden = m !== 'title';
  ui.pause.hidden = m !== 'pause';
  ui.death.hidden = m !== 'dead';
  ui.win.hidden = m !== 'won';
  ui.hud.hidden = m === 'title';
  document.body.classList.toggle('playing', m === 'play');
  document.body.dataset.mode = m;
  modeSince = performance.now();
  if (m === 'dead' || m === 'won') input.releaseLock();
}

let paTimer = 0;
function pa(text, speak = true) {
  ui.pa.textContent = text;
  ui.pa.classList.remove('voice');
  ui.pa.classList.add('show');
  paTimer = Math.max(6, text.length / 14);
  if (speak) announce(text);
}

function say(text, from) {
  const d = Math.hypot(from.pos.x - player.pos.x, from.pos.z - player.pos.z);
  staffVoice(text, 1 - d / 16);
  ui.pa.textContent = '“' + text + '”';
  ui.pa.classList.add('show', 'voice');
  paTimer = 3;
}

function noise(x, z, r) {
  noises.push({ id: ++noiseId, x, z, r, t: time });
}

// ---------------------------------------------------------------- clock and story
function clockText() {
  const minutes = night
    ? 21 * 60 + (phaseT / NIGHT_LEN) * 13 * 60
    : 10 * 60 + (phaseT / DAY_LEN) * 11 * 60;
  const m = Math.floor(minutes) % (24 * 60);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60 / 15) * 15).padStart(2, '0');
}

function advanceClock(dt) {
  if (partTimer > 0 && (partTimer -= dt) <= 0) placePart();
  if (finale) return;
  phaseT += dt;
  if (!night && !middaySaid && phaseT > DAY_LEN * 0.5) {
    middaySaid = true;
    sound.chime();
    pa(STORY.MIDDAY[(dayNum - 1) % STORY.MIDDAY.length]);
  }
  if (!night && phaseT >= DAY_LEN && !world.exit) {
    night = true; phaseT = 0;
    sound.chime();
    pa(STORY.CLOSING[Math.min(dayNum - 1, STORY.CLOSING.length - 1)]);
    wakeMannequins();
    if (partWaiting) partTimer = 9;
  } else if (night && phaseT >= NIGHT_LEN) {
    night = false; phaseT = 0; dayNum++; nightsSurvived++; middaySaid = false;
    sound.chime();
    pa(STORY.OPENING[Math.min(dayNum - 1, STORY.OPENING.length - 1)] || 'Good morning. The store is open.');
    for (const m of allMannequins()) m.alive = false;
    if (partWaiting) partTimer = 8;
    saveCheckpoint();
  }
}

// Put the next part somewhere a walk away. Night parts are further.
function placePart() {
  const n = parts + 1;
  const pcx = Math.round(player.pos.x / CELL), pcz = Math.round(player.pos.z / CELL);
  const reach = (night ? 3 : 2) + (n > 2 ? 1 : 0) + (Math.random() < 0.5 ? 1 : 0);
  let cx = pcx + reach, cz = pcz;
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2;
    cx = pcx + Math.round(Math.cos(a) * reach); cz = pcz + Math.round(Math.sin(a) * reach);
    if (!(cx === 0 && cz === 0) && Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) >= 2) break;
  }
  world.setPart({ cx, cz, n });
  partWaiting = false;
  sound.chime();
  pa(STORY.PART_READY[n - 1]);
}

function partSpot() {
  const p = world.part;
  return p ? { x: p.cx * CELL + 1.6, z: p.cz * CELL - CELL / 2 + 0.2 } : null;
}

function openExit() {
  const pcx = Math.round(player.pos.x / CELL), pcz = Math.round(player.pos.z / CELL);
  const [dx, dz] = [[4, 1], [-1, 4], [-4, -1], [1, -4]][Math.floor(Math.random() * 4)];
  world.openExit(pcx + dx, pcz + dz);
  world.update(player.pos.x, player.pos.z, 49);
  middaySaid = true;
  assembly = 0; doorOpen = false; assemblingSaid = false;
  buildDoorModel();
  pa(STORY.EXIT_OPEN);
  saveCheckpoint();
}

// The exit, flat-packed. It builds itself up in front of the light as you
// assemble it, then swings open.
const doorMat = new THREE.MeshLambertMaterial({ color: 0xd9d2c0 });
const doorDark = new THREE.MeshLambertMaterial({ color: 0x2a2a2d });
function buildDoorModel() {
  if (doorModel) scene.remove(doorModel.group);
  doorModel = null;
  const door = world.exitDoor();
  if (!door) return;
  const g = new THREE.Group();
  g.position.set(door.x, 0, door.z - 0.32);
  const piece = (w, h, d, x, y, z, mat = doorMat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  const hinge = new THREE.Group(); hinge.position.set(-0.6, 0, 0);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.22, 0.05), doorMat); leaf.position.set(0.59, 1.13, 0); leaf.castShadow = true;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.06), doorDark); handle.position.set(1.04, 1.05, 0.05);
  hinge.add(leaf, handle);
  const pieces = [
    piece(0.08, 2.32, 0.12, -0.66, 1.16, 0),
    piece(0.08, 2.32, 0.12, 0.66, 1.16, 0),
    piece(1.4, 0.08, 0.12, 0, 2.28, 0),
    hinge,
  ];
  g.add(hinge);
  const box = (i) => piece(1.0, 0.16, 0.6, -1.6 + (i % 2) * 0.1, 0.08 + i * 0.165, 0.8, doorMat);
  const boxes = [0, 1, 2, 3, 4].map(box);
  for (const b of boxes) b.material = new THREE.MeshLambertMaterial({ color: 0xb48a55 });
  scene.add(g);
  doorModel = { group: g, pieces, boxes, hinge, handle };
  updateDoorModel(0);
}
function updateDoorModel(dt) {
  if (!doorModel) return;
  // left post, right post, lintel, then the leaf, as the boxes get used up
  [0.02, 0.25, 0.5].forEach((at, i) => { doorModel.pieces[i].visible = assembly > at; });
  doorModel.boxes.forEach((b, i) => { b.visible = i >= Math.ceil(assembly * 5); });
  doorModel.hinge.visible = assembly > 0.75;
  doorModel.hinge.scale.y = Math.min(1, Math.max(0.05, (assembly - 0.75) * 4));
  const want = doorOpen ? -1.75 : 0;
  doorModel.hinge.rotation.y += (want - doorModel.hinge.rotation.y) * Math.min(1, dt * 1.5);
}

function startFinale() {
  finale = true;
  night = true; phaseT = 4;
  sound.chime();
  pa(STORY.FINALE);
  for (let i = 0; i < 4; i++) spawnStaff('clerk', true);
  wakeMannequins(0.8);
}

// ---------------------------------------------------------------- checkpoints
function saveCheckpoint() {
  checkpoint = {
    dayNum, nightsSurvived, exit: world.exit, eaten: new Set(world.eaten),
    hunger: Math.max(player.hunger, 60), battery: Math.max(player.battery, 50),
    notes: player.notes, carry: player.carry,
    x: player.pos.x, z: player.pos.z, yaw: player.yaw,
    parts, partWaiting, part: world.part,
  };
}

function retryDay() {
  if (!checkpoint) return location.reload();
  const c = checkpoint;
  for (const s of staff) { s.hum?.stop(); s.remove(); }
  staff = [];
  clearRegulars();
  for (const p of projectiles) scene.remove(p.mesh);
  for (const s of shards) scene.remove(s.mesh);
  projectiles = []; shards = []; noises = [];
  dayNum = c.dayNum; nightsSurvived = c.nightsSurvived;
  night = false; nightK = 0; phaseT = 0; finale = false; middaySaid = !!c.exit; dying = null;
  Object.assign(player, {
    hunger: c.hunger, battery: c.battery, notes: c.notes, carry: c.carry, stamina: 100,
    exhausted: false, crouch: false, hidden: null, flash: true, yaw: c.yaw, pitch: 0, noiseBoost: 0,
  });
  player.pos.set(c.x, 0, c.z);
  world.exit = c.exit;
  world.part = c.part;
  world.eaten = new Set(c.eaten);
  parts = c.parts; partWaiting = c.partWaiting; partTimer = c.partWaiting ? 7 : 0;
  assembly = 0; doorOpen = false; assemblingSaid = false; assemblingNow = false;
  for (const k of [...world.chunks.keys()]) world.unload(k);
  world.update(player.pos.x, player.pos.z, 49);
  buildDoorModel();
  closeNote();
  ui.hideMask.hidden = true;
  sound.init();
  sound.setVolume(settings.vol);
  setMode('play');
  input.requestLock();
  sound.chime();
  pa(`Day ${dayNum}. The store is open.`, false);
}

// ---------------------------------------------------------------- seeing
// Can the player see this point? Used by clerks (by day) and mannequins.
const camFwd = new THREE.Vector3();
function canSee(pos, h = 1.3) {
  if (player.hidden) return false;
  camera.updateMatrixWorld();
  camera.getWorldDirection(camFwd);
  const dx = pos.x - camera.position.x, dy = h - camera.position.y, dz = pos.z - camera.position.z;
  const d = Math.hypot(dx, dy, dz);
  const dot = (dx * camFwd.x + dy * camFwd.y + dz * camFwd.z) / d;
  if (dot < 0.62) return false; // outside the view
  if (!world.sightClear(player.pos.x, player.pos.z, pos.x, pos.z, 1.4)) return false;
  if (nightK < 0.5) return true;
  // in the dark you can only see what light falls on
  if (d < 3.2) return true;
  if (player.flash && flash.intensity > 0 && dot > 0.88 && d < 22) return true;
  for (const l of lightPool) if (l.intensity > 1 && Math.hypot(l.position.x - pos.x, l.position.z - pos.z) < 4.5) return true;
  return false;
}

// ---------------------------------------------------------------- player
const fwd = new THREE.Vector3(), right = new THREE.Vector3();

function toggleFlash() {
  if (player.battery <= 0) { player.flash = false; return; }
  player.flash = !player.flash;
  sound.flashClick();
}

function updatePlayer(dt, inp) {
  player.noiseBoost = Math.max(0, player.noiseBoost - dt * 6);
  if (player.flash) player.battery = Math.max(0, player.battery - BATTERY_RATE * dt * (night ? 1 : 0.25));
  if (player.battery <= 0) player.flash = false;

  player.hunger -= HUNGER_RATE * dt;
  if (player.hunger <= 0) die('YOU STARVED', 'Somewhere between Bedrooms and Lighting.');

  if (player.hidden) {
    const h = player.hidden;
    player.noise = 0;
    player.stamina = Math.min(100, player.stamina + 13 * dt);
    const inset = h.type === 'bed' ? 0.75 : 0.12;
    camera.position.set(h.x + h.fx * inset, h.type === 'bed' ? 0.2 : 1.55, h.z + h.fz * inset);
    camera.rotation.set(player.pitch, player.yaw, 0);
    return;
  }

  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  right.set(-fwd.z, 0, fwd.x);
  const mx = fwd.x * inp.y + right.x * inp.x, mz = fwd.z * inp.y + right.z * inp.x;
  const len = Math.hypot(mx, mz);
  const moving = len > 0.08;
  const wantSprint = inp.sprint;
  const analog = Math.min(1, len);
  if (player.stamina <= 0) player.exhausted = true;
  if (player.exhausted && player.stamina > 30) player.exhausted = false;
  const sprint = moving && wantSprint && !player.exhausted;
  if (sprint) player.crouch = false;
  const speed = sprint ? SPRINT : player.crouch ? CROUCH : WALK;
  player.stamina = Math.max(0, Math.min(100, player.stamina + (sprint ? -20 : 13) * dt));
  const base = !moving ? NOISE.still : sprint ? NOISE.sprint : player.crouch ? NOISE.crouch : NOISE.walk;
  player.noise = Math.max(base, player.noiseBoost);

  if (moving) {
    const p = { x: player.pos.x + (mx / len) * speed * analog * dt, z: player.pos.z + (mz / len) * speed * analog * dt };
    world.resolve(p, 0.3);
    const moved = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
    player.pos.x = p.x; player.pos.z = p.z;
    player.bob += moved * (sprint ? 1.9 : 2.3);
    player.stepAcc += moved;
    if (player.stepAcc > (sprint ? 0.95 : player.crouch ? 0.6 : 0.75)) {
      player.stepAcc = 0;
      sound.step(world.surfaceAt(player.pos.x, player.pos.z), sprint ? 0.32 : player.crouch ? 0.04 : 0.14);
    }
  }

  const eye = player.crouch ? 1.0 : 1.62;
  player.eyeY += (eye - player.eyeY) * Math.min(1, dt * 10);
  camera.position.set(player.pos.x, player.eyeY + Math.sin(player.bob) * 0.035, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, Math.sin(player.bob * 0.5) * 0.004);

  // standing under a working light makes you easy to see
  player.lit = false;
  if (nightK > 0.5) for (const l of lightPool)
    if (l.intensity > 1 && Math.hypot(l.position.x - player.pos.x, l.position.z - player.pos.z) < 3.8) player.lit = true;

  const door = world.exitDoor();
  assemblingNow = false;
  if (door) {
    const d = Math.hypot(door.x - player.pos.x, door.z - player.pos.z);
    if (!finale && d < 22) startFinale();
    if (!doorOpen && d < 2.6 && inp.use && !moving) {
      assemblingNow = true;
      if (!assemblingSaid) { assemblingSaid = true; pa(STORY.ASSEMBLING); }
      assembly = Math.min(1, assembly + dt / 9);
      player.noise = Math.max(player.noise, 14);
      if ((hammerT -= dt) <= 0) {
        hammerT = 0.5 + Math.random() * 0.25;
        sound.hammer();
        noise(door.x, door.z, 26);
      }
      if (assembly >= 1) {
        doorOpen = true;
        sound.door(); sound.chime();
        pa('The door is open. Go.', false);
      }
    }
    if (doorOpen && d < 1.3) win();
  }
}

// Whatever is in front of you: an item to take, or a place to hide.
function target() {
  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  let found = null, bd = 2.0;
  const consider = (x, z, thing, reach = 2.0) => {
    const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < Math.min(bd, reach) && (dx * fwd.x + dz * fwd.z) / Math.max(d, 0.01) > 0.5) { found = thing; bd = d; }
  };
  for (const it of world.items()) consider(it.mesh.position.x, it.mesh.position.z, it);
  for (const h of world.hides(player.pos.x, player.pos.z)) {
    const off = h.type === 'bed' ? 1.05 : 0.3;
    consider(h.x + h.fx * off, h.z + h.fz * off, h, 1.6);
  }
  return found;
}

function describe(t) {
  if (!t) return '';
  const k = keyName('use');
  if (t.type === 'wardrobe') return `${k} hide in the wardrobe`;
  if (t.type === 'bed') return `${k} hide under the bed`;
  if (t.kind === 'food') return `${k} eat ${t.info.name}`;
  if (t.kind === 'battery') return `${k} take batteries`;
  if (t.kind === 'throwable') return player.carry >= MAX_CARRY ? 'Your hands are full' : `${k} take the ${t.info.name}`;
  if (t.kind === 'part') return `${k} take part ${t.info.n} of ${STORY.PARTS}`;
  return `${k} read note`;
}

function interact() {
  if (readingNote) { closeNote(); return; }
  if (player.hidden) { unhide(); return; }
  const t = target();
  if (!t) return;
  if (t.type) { hide(t); return; }
  if (t.kind === 'throwable' && player.carry >= MAX_CARRY) return;
  world.take(t);
  if (t.kind === 'food') {
    player.hunger = Math.min(100, player.hunger + 40);
    player.noiseBoost = 4;
    sound.eat();
    pa('You ate the ' + t.info.name + '.', false);
  } else if (t.kind === 'battery') {
    player.battery = Math.min(100, player.battery + 55);
    sound.pickup();
    pa('Batteries. The flashlight will last longer.', false);
  } else if (t.kind === 'part') {
    parts++;
    world.part = null;
    sound.box();
    player.noiseBoost = 6;
    if (parts >= STORY.PARTS) openExit();
    else { partWaiting = true; pa(STORY.PART_TAKEN(parts, night)); }
  } else if (t.kind === 'throwable') {
    player.carry++;
    sound.pickup();
    pa(`You took the ${t.info.name}. Throw it with ${keyName('throw')} to make a noise somewhere else.`, false);
  } else {
    sound.pickup();
    openNote();
  }
}

// ---------------------------------------------------------------- throwing
const throwMat = new THREE.MeshLambertMaterial({ color: 0xe8e4da });
const shardGeo = new THREE.BoxGeometry(0.03, 0.006, 0.02);
function throwItem() {
  if (player.carry <= 0 || player.hidden) return;
  player.carry--;
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const mesh = new THREE.Mesh(ITEM_GEO.throwable, throwMat);
  mesh.position.copy(camera.position).addScaledVector(dir, 0.4);
  mesh.castShadow = true;
  scene.add(mesh);
  const v = dir.multiplyScalar(13);
  v.y += 2.5;
  projectiles.push({ mesh, v, spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, 0) });
  player.noiseBoost = Math.max(player.noiseBoost, 2);
  sound.throwWhoosh();
}

function updateProjectiles(dt) {
  projectiles = projectiles.filter((p) => {
    p.v.y -= 9.8 * dt;
    p.mesh.position.addScaledVector(p.v, dt);
    p.mesh.rotation.x += p.spin.x * dt; p.mesh.rotation.y += p.spin.y * dt;
    const { x, y, z } = p.mesh.position;
    if (y > 0.05 && !world.solidAt(x, y, z) && y < 4.4) return true;
    // smash
    scene.remove(p.mesh);
    noise(x, z, 20);
    sound.shatter3d(x, z);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(shardGeo, throwMat);
      m.position.set(x, Math.max(0.05, Math.min(y, 3)), z);
      scene.add(m);
      shards.push({ mesh: m, v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4), life: 1.2 });
    }
    return false;
  });
  shards = shards.filter((s) => {
    s.life -= dt;
    s.v.y -= 9.8 * dt;
    s.mesh.position.addScaledVector(s.v, dt);
    if (s.mesh.position.y < 0.005) { s.mesh.position.y = 0.005; s.v.set(0, 0, 0); }
    if (s.life > 0) return true;
    scene.remove(s.mesh);
    return false;
  });
  noises = noises.filter((n) => time - n.t < 1);
}

// ---------------------------------------------------------------- notes and hiding
function openNote() {
  const i = player.notes;
  const text = i < STORY.NOTES.length ? STORY.NOTES[i] : STORY.BLANK_NOTE;
  player.notes = Math.min(player.notes + 1, STORY.NOTES.length);
  ui.noteText.textContent = text;
  ui.noteCount.textContent = i < STORY.NOTES.length ? `Note ${i + 1} of ${STORY.NOTES.length}` : '';
  ui.note.hidden = false;
  readingNote = { x: player.pos.x, z: player.pos.z };
}

function closeNote() {
  ui.note.hidden = true;
  readingNote = null;
}

function hide(h) {
  if (night) { // anyone who can sense you as you climb in saw where you went
    const ctx = staffCtx(0);
    for (const s of staff) {
      const d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
      if (s.senses(ctx, d)) s.knowsHide = h;
    }
  }
  player.hidden = h;
  player.hideYaw = Math.atan2(-h.fx, -h.fz);
  player.yaw = player.hideYaw;
  player.pitch = h.type === 'bed' ? 0.05 : -0.05;
  player.crouch = false;
  sound.door();
  ui.hideMask.className = h.type;
  ui.hideMask.hidden = false;
}

function unhide() {
  const h = player.hidden;
  const off = h.type === 'bed' ? 1.4 : 0.8;
  const p = { x: h.x + h.fx * off, z: h.z + h.fz * off };
  world.resolve(p, 0.3);
  player.pos.set(p.x, 0, p.z);
  player.hidden = null;
  ui.hideMask.hidden = true;
  sound.door();
  player.noiseBoost = 5;
}

// ---------------------------------------------------------------- staff
function wanted(kind) {
  if (finale) return kind === 'clerk' ? 10 : 2;
  if (!night) return kind === 'clerk' ? 4 : 0;
  return kind === 'clerk' ? Math.min(2 + dayNum, 8) : Math.min(dayNum - 1, 2);
}

function spawnStaff(kind, anywhere = false) {
  const pcx = Math.round(player.pos.x / CELL), pcz = Math.round(player.pos.z / CELL);
  for (let tries = 0; tries < 16; tries++) {
    const ox = Math.floor(Math.random() * 5) - 2, oz = Math.floor(Math.random() * 5) - 2;
    if (Math.abs(ox) < 2 && Math.abs(oz) < 2 && !anywhere) continue;
    const vertical = Math.random() < 0.5;
    const x = (pcx + ox + (vertical ? 0.5 : 0)) * CELL;
    const z = (pcz + oz + (vertical ? 0 : 0.5)) * CELL;
    const d = Math.hypot(x - player.pos.x, z - player.pos.z);
    const far = world.radius * CELL - 5;
    if (d < (anywhere ? 10 : Math.min(18, far - 8)) || d > far) continue;
    if (canSee({ x, z }, 1.5)) continue;
    if (!world.nav.walkableAt(x, z)) continue;
    staff.push(new Staff(scene, x, z, kind));
    return;
  }
}

function staffCtx(dt) {
  return {
    dt, time, night, player, world, sound, noises, canSee,
    nightAge: night ? phaseT : 0,
    budget: { n: 2 },
    say, noise, inBeam,
    chaseSpeed: Math.min(4.6 + dayNum * 0.25, 6.0) + (finale ? 0.4 : 0),
    visionRange: (player.flash ? 24 : 11) * (player.lit ? 1.6 : 1) * (player.crouch ? 0.6 : 1),
    onCatch: (s) => startDying(s),
    onFound: (s, searched) => startDying(s, searched ? 'search' : true),
  };
}

// ---------------------------------------------------------------- regulars
// Is the flashlight beam on this point?
function inBeam(pos, h = 1.3) {
  if (!player.flash || flash.intensity <= 0 || player.hidden) return false;
  camera.getWorldDirection(camFwd);
  const dx = pos.x - camera.position.x, dy = h - camera.position.y, dz = pos.z - camera.position.z;
  const d = Math.hypot(dx, dy, dz);
  if ((dx * camFwd.x + dy * camFwd.y + dz * camFwd.z) / d < 0.93) return false;
  return world.sightClear(player.pos.x, player.pos.z, pos.x, pos.z, 1.4);
}
const wantedRegulars = () => (night && !finale && phaseT > 5 ? Math.min(1 + Math.floor((dayNum - 1) / 2), 3) : 0);
function spawnRegular() {
  const pcx = Math.round(player.pos.x / CELL), pcz = Math.round(player.pos.z / CELL);
  for (let tries = 0; tries < 12; tries++) {
    const ox = Math.floor(Math.random() * 5) - 2, oz = Math.floor(Math.random() * 5) - 2;
    const vertical = Math.random() < 0.5, along = (Math.random() - 0.5) * 9, side = (Math.random() - 0.5) * 1.6;
    const x = (pcx + ox) * CELL + (vertical ? CELL / 2 + side : along);
    const z = (pcz + oz) * CELL + (vertical ? along : CELL / 2 + side);
    const d = Math.hypot(x - player.pos.x, z - player.pos.z);
    if (d < 9 || d > world.radius * CELL - 6) continue;
    if (canSee({ x, z }, 1.5) || !world.isFree(x, z, 0.35)) continue;
    const r = new Regular(scene, x, z);
    r.yaw = Math.atan2(player.pos.x - x, player.pos.z - z) + (Math.random() - 0.5) * 2.5;
    r.rig.root.rotation.y = r.yaw;
    regulars.push(r);
    return;
  }
}
let screamsHeard = 0;
function updateRegulars(ctx) {
  let fear = 0;
  if (regulars.length < wantedRegulars() && Math.random() < 0.02) spawnRegular();
  for (const r of regulars) {
    const res = r.update(ctx);
    if (res.screamed) {
      screamsHeard++;
      if (screamsHeard === 1) setTimeout(() => pa('Attention. A customer has found someone. Staff, please assist.'), 900);
    }
    fear = Math.max(fear, res.screaming ? 1 : Math.min(1, r.stare / 1.5) * 0.8);
  }
  regulars = regulars.filter((r) => {
    const d = Math.hypot(r.pos.x - player.pos.x, r.pos.z - player.pos.z);
    const gone = r.gone || d > world.radius * CELL || (!night && r.screamT < 0);
    if (gone) r.remove();
    return !gone;
  });
  return fear;
}
function clearRegulars() { for (const r of regulars) r.remove(); regulars = []; }

// ---------------------------------------------------------------- mannequins
function allMannequins() {
  const out = [];
  for (const c of world.chunks.values()) if (c.mqs) out.push(...c.mqs);
  return out;
}

function syncMannequins() {
  for (const c of world.chunks.values()) {
    if (c.mqs || !c.mannequins.length) continue;
    const r = rng(hash(c.cx, c.cz, 11));
    c.mqs = c.mannequins.map((spot) => {
      const m = new Mannequin(scene, spot, r);
      if (night && phaseT > 0) m.alive = Math.random() < aliveChance();
      return m;
    });
  }
}
world.onUnload = (c) => { if (c.mqs) for (const m of c.mqs) m.remove(); };

function aliveChance() { return Math.min(0.3 + (dayNum - 1) * 0.1, 0.65); }
function wakeMannequins(p = aliveChance()) {
  for (const m of allMannequins()) m.alive = Math.random() < p;
}

function updateEnemies(dt) {
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    for (const kind of ['clerk', 'manager']) {
      if (staff.filter((s) => s.kind === kind).length < wanted(kind)) { spawnStaff(kind); spawnTimer = 1.2; break; }
    }
  }
  const ctx = staffCtx(dt);
  let anyChase = false, heart = 0, nearest = Infinity;
  for (const s of staff) {
    const r = s.update(ctx);
    if (mode !== 'play') return;
    if (r.chasing) anyChase = true;
    if (r.startedChase && !chasing) sound.sting();
    if (night) heart = Math.max(heart, Math.max(0, 1 - r.dist / 20) * (r.chasing ? 1 : 0.45));
    nearest = Math.min(nearest, r.dist);
  }
  for (const m of allMannequins()) {
    m.update(ctx);
    if (mode !== 'play') return;
    if (night && m.alive && !m.seen) heart = Math.max(heart, Math.max(0, 1 - Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) / 15) * 0.7);
  }
  heart = Math.max(heart, updateRegulars(ctx));
  if (mode !== 'play') return;
  chasing = anyChase;
  heartLevel = heart;
  sound.heart(time, heart);
  const breath = Math.max(player.exhausted ? 1 : (30 - player.stamina) / 30, player.hidden && nearest < 7 ? 0.7 : 0);
  sound.breathe(time, breath);

  // the three nearest wandering clerks hum the jingle at night
  const hummers = new Set(staff.filter((s) => s.kind === 'clerk' && night && s.state === 'wander')
    .sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos)).slice(0, 3));
  for (const s of staff) {
    if (s.kind !== 'clerk' || !sound.ctx) continue;
    if (!s.hum && hummers.has(s)) s.hum = sound.attachHum();
    if (s.hum) s.hum.set(s.pos.x, s.pos.z, hummers.has(s) ? 1 : 0, s.occluded(ctx), time);
  }

  // drop staff that have fallen far behind, or extras when the store opens
  const counts = { clerk: 0, manager: 0 };
  for (const s of staff) counts[s.kind]++;
  staff = staff.filter((s) => {
    const d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
    const extra = counts[s.kind] > wanted(s.kind);
    const gone = d > world.radius * CELL - 2 || (extra && s.state !== 'chase' && (d > 16 || !night));
    if (gone) { s.hum?.stop(); s.remove(); counts[s.kind]--; }
    return !gone;
  });
}

// ---------------------------------------------------------------- endings
function recordBest() {
  const old = store.get('assembly-best', null) || { parts: 0 };
  const now = mode === 'won' ? { parts: STORY.PARTS, won: true, days: dayNum } : { parts };
  const better = now.won ? (!old.won || now.days < old.days) : (!old.won && now.parts > old.parts);
  if (better) store.set('assembly-best', now);
  return better ? now : old;
}

// The catch: a moment face to face before the screen goes.
function startDying(killer, found = false) {
  if (mode !== 'play') return;
  mode = 'dying';
  if (player.hidden) { ui.hideMask.hidden = true; }
  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const from = player.hidden ? { x: camera.position.x, z: camera.position.z } : player.pos;
  killer.pos.set(from.x + fwd.x * 0.75, 0, from.z + fwd.z * 0.75);
  killer.yaw = Math.atan2(from.x - killer.pos.x, from.z - killer.pos.z);
  killer.rig.root.position.copy(killer.pos);
  killer.rig.root.rotation.y = killer.yaw;
  dying = { killer, t: 0, found };
  sound.death();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

function updateDying(dt) {
  dying.t += dt;
  const head = new THREE.Vector3();
  dying.killer.rig.head.getWorldPosition(head);
  head.y += 0.15;
  const m = new THREE.Matrix4().lookAt(camera.position, head, camera.up);
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  camera.quaternion.slerp(q, Math.min(1, dt * 10));
  camera.position.x += (Math.random() - 0.5) * 0.02;
  camera.position.y += (Math.random() - 0.5) * 0.02;
  ui.flashout.style.opacity = Math.min(1, Math.max(0, (dying.t - 0.8) * 3));
  if (dying.t > 1.3) {
    const k = dying.killer.kind;
    const [title, sub] = dying.found === 'search' ? ['THEY FOUND YOU', 'It checked the nearest hiding place. You were in it.']
      : dying.found ? ['THEY FOUND YOU', 'It watched you climb in.']
      : k === 'manager' ? ['THE MANAGER HEARD YOU', 'It does not need to see.']
        : k === 'clerk' ? ['THE STORE IS CLOSED', 'Staff assisted you.']
          : ['YOU LOOKED AWAY', 'It only moves when nobody is watching.'];
    die(title, sub);
  }
}

function die(title, sub) {
  if (mode === 'dead' || mode === 'won') return;
  setMode('dead');
  if (!dying) sound.death();
  dying = null;
  ui.flashout.style.opacity = 0;
  recordBest();
  ui.deathText.textContent = title;
  ui.deathSub.textContent = `${sub}  Parts found: ${parts} of ${STORY.PARTS}. Nights survived: ${nightsSurvived}.`;
  ui.retry.textContent = `Try day ${checkpoint?.dayNum ?? 1} again`;
}

function win() {
  if (mode !== 'play') return;
  setMode('won');
  sound.chime();
  recordBest();
  const mins = Math.floor(time / 60), secs = Math.floor(time % 60);
  ui.winSub.textContent = `You were in the store for ${dayNum} day${dayNum === 1 ? '' : 's'} (${mins}m ${secs}s of your life), survived ${nightsSurvived} night${nightsSurvived === 1 ? '' : 's'} and read ${player.notes} of ${STORY.NOTES.length} notes.`;
  announce('Thank you for shopping with us. Please come again.', 400);
}

// ---------------------------------------------------------------- lights
let lightAt = 0;
function updateLights() {
  if (time < lightAt && mode === 'play') return;
  lightAt = time + 0.2;
  const lit = world.litPanels(player.pos.x, player.pos.z, nightK)
    .map((l) => ({ ...l, d: Math.hypot(l.x - player.pos.x, l.z - player.pos.z) }))
    .sort((a, b) => a.d - b.d);
  lightPool.forEach((l, i) => {
    const p = lit[i];
    if (!p || p.d > 26) { l.intensity = 0; return; }
    l.position.set(p.x, p.y, p.z);
    l.color.set(p.warm ? 0xffc890 : 0xdfe8ff);
    l.intensity = p.level * (p.warm ? 22 : 20);
  });
}

// ---------------------------------------------------------------- frame
const tmpCol = new THREE.Color();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const inp = handleInput(dt);
  autoQuality(dt);
  if (mode === 'play') {
    time += dt;
    advanceClock(dt);
    updatePlayer(dt, inp);
    updateProjectiles(dt);
    syncMannequins();
    if (mode === 'play') updateEnemies(dt);
    sound.music(time, dayNum);
    sound.ambience(time, night, player.pos.x, player.pos.z);
    if (readingNote && Math.hypot(player.pos.x - readingNote.x, player.pos.z - readingNote.z) > 1.5) closeNote();
  } else if (mode === 'dying') {
    time += dt;
    updateDying(dt);
  } else if (mode === 'title') {
    time += dt;
    player.yaw += dt * 0.05;
    camera.position.set(player.pos.x, 1.62, player.pos.z);
    camera.rotation.set(-0.05, player.yaw, 0);
  }
  world.update(player.pos.x, player.pos.z, mode === 'title' && time < 0.1 ? 49 : 2);
  if (mode === 'title') syncMannequins();
  sound.listen(camera);

  // lighting follows the store's hours
  nightK += ((night ? 1 : 0) - nightK) * Math.min(1, dt * (finale ? 3 : 0.6));
  hemi.intensity = THREE.MathUtils.lerp(3.0, player.hidden ? 0.35 : 0.06, nightK);
  tmpCol.copy(DAY_FOG).lerp(NIGHT_FOG, nightK);
  scene.fog.color.copy(tmpCol);
  scene.fog.near = THREE.MathUtils.lerp(12, 1, nightK);
  scene.fog.far = THREE.MathUtils.lerp(world.radius === 2 ? 30 : 62, player.flash ? 26 : 16, nightK);
  const flicker = player.battery < 12 && Math.sin(time * 37) * Math.sin(time * 11) > 0.3;
  flash.intensity = player.flash && !player.hidden && !flicker ? nightK * 24 : 0;
  flash.castShadow = nightK > 0.3 && Q.shadows > 0;
  world.setLight(nightK, time);
  world.target = world.exit ? world.exitDoor() : partSpot();
  world.updateArrows(dt, nightK);
  updateDoorModel(dt);
  updateLights();
  sound.setNight(nightK);
  dustMat.opacity = 0.32 - nightK * 0.2;
  dust.position.set(Math.floor(camera.position.x / 16) * 16, 0, Math.floor(camera.position.z / 16) * 16);

  for (const it of world.items()) {
    const m = it.mesh;
    if (it.kind !== 'note') m.rotation.y += dt * 0.8;
    m.position.y = it.baseY + (it.kind === 'note' ? 0 : Math.sin(time * 2 + m.position.x) * 0.02);
  }

  if (mode === 'play') {
    ui.clock.textContent = finale ? '--:--' : clockText();
    ui.day.textContent = night ? `NIGHT ${dayNum}` : `DAY ${dayNum}`;
    ui.goal.textContent = doorOpen ? 'Go through the door'
      : world.exit ? 'Take the parts to the collection point · follow the arrows'
        : world.part ? `Find part ${world.part.n} of ${STORY.PARTS} · follow the floor arrows`
          : partWaiting ? (night ? 'Survive until morning · next part at opening' : 'Find food · next part at closing')
            : 'Wait for your order';
    ui.parts.innerHTML = Array.from({ length: STORY.PARTS }, (_, i) => `<i class="${i < parts ? 'got' : world.part && i === parts ? 'ready' : ''}"></i>`).join('');
    ui.hunger.style.width = Math.max(0, player.hunger) + '%';
    ui.stamina.style.width = player.stamina + '%';
    ui.battery.style.width = player.battery + '%';
    ui.stamina.parentElement.classList.toggle('low', player.exhausted);
    ui.hunger.parentElement.classList.toggle('low', player.hunger < 25);
    ui.battery.parentElement.classList.toggle('low', player.battery < 15);
    ui.notes.textContent = player.notes ? `NOTES ${player.notes}/${STORY.NOTES.length}` : '';
    ui.carry.textContent = player.carry ? `THROWABLES ${player.carry} · ${input.label('throw')}` : '';
    ui.noise.style.setProperty('--n', Math.min(1, player.noise / 18));
    ui.noise.textContent = player.hidden ? 'HIDDEN' : player.noise === 0 ? 'SILENT' : player.noise < 5 ? 'QUIET' : player.noise < 10 ? 'HEARD' : 'LOUD';
    ui.light.textContent = nightK > 0.5 && !player.hidden ? (player.lit ? 'IN LIGHT' : 'IN SHADOW') : '';
    ui.light.classList.toggle('lit', player.lit);
    const door = world.exitDoor();
    const nearDoor = door && !doorOpen && Math.hypot(door.x - player.pos.x, door.z - player.pos.z) < 2.6;
    ui.prompt.textContent = readingNote ? `${keyName('use')} put the note down` : player.hidden ? `${keyName('use')} come out`
      : nearDoor ? `Hold ${keyName('use')} to assemble the exit · ${Math.floor(assembly * 100)}%` : describe(target());
    ui.progress.hidden = !nearDoor || assembly <= 0;
    ui.progress.firstElementChild.style.width = assembly * 100 + '%';
    ui.progress.classList.toggle('active', assemblingNow);
    if (hintTimer > 0 && (hintTimer -= dt) <= 0) ui.hint.classList.remove('show');
    if (paTimer > 0 && (paTimer -= dt) <= 0) ui.pa.classList.remove('show', 'voice');
  }

  post.render(dt, { time, chase: chasing || mode === 'dying' ? 1 : 0, fear: heartLevel, night: nightK });
  requestAnimationFrame(frame);
}
applyQuality(settings.quality === 'auto' ? (isTouchDevice() ? 'medium' : 'high') : settings.quality);
requestAnimationFrame(frame);

// test hooks for screenshots and automated checks
window.__game = {
  start() { sound.init(); setMode('play'); saveCheckpoint(); },
  setNight(v) { night = v; phaseT = 0; nightK = v ? 1 : 0; if (v) wakeMannequins(); },
  setPhase(t) { phaseT = t; },
  player, staff: () => staff, mannequins: allMannequins, world, interact, target, hide, unhide, throwItem, retryDay,
  clearStaff() { for (const s of staff) { s.hum?.stop(); s.remove(); } staff = []; clearRegulars(); },
  spawnRegular(x, z) { const r = new Regular(scene, x, z); regulars.push(r); return r; }, regulars: () => regulars,
  spawnAt(x, z, kind) { const s = new Staff(scene, x, z, kind); staff.push(s); return s; },
  spawnMannequin(x, z) {
    const m = new Mannequin(scene, { x, z, yaw: 0 }, Math.random);
    const c = world.chunkAt(x, z); (c.mqs ||= []).push(m); m.alive = true; return m;
  },
  openExit, placePart, partSpot, state: () => ({ mode, night, dayNum, nightsSurvived, finale, parts, partWaiting, assembly, doorOpen }),
  setParts(n) { parts = n; },
  finishAssembly() { assembly = 1; doorOpen = true; },
  camera, input, applyQuality,
};
