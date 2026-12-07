import * as THREE from 'three';
import { World, CELL } from './world.js';
import { Staff } from './staff.js';
import { Sound, announce } from './audio.js';
import './style.css';

// ---------------------------------------------------------------- tuning
const DAY_LEN = 180;     // seconds of open hours
const NIGHT_LEN = 120;   // seconds of closed hours
const WALK = 3.3, SPRINT = 6.2;
const HUNGER_RATE = 100 / 300; // empty in five minutes
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 120);
camera.rotation.order = 'YXZ';
scene.add(camera);

const DAY_FOG = new THREE.Color(0xcfccc2), NIGHT_FOG = new THREE.Color(0x030304);
scene.fog = new THREE.Fog(DAY_FOG.clone(), 6, 48);
scene.background = scene.fog.color;
const hemi = new THREE.HemisphereLight(0xfffbee, 0x8d887c, 3.2);
scene.add(hemi);
const flash = new THREE.SpotLight(0xfff0d4, 0, 30, 0.42, 0.6, 1.6);
flash.position.set(0.15, -0.1, 0);
flash.target.position.set(0, -0.05, -1);
camera.add(flash, flash.target);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------------------------------------------------------------- state
const world = new World(scene);
const sound = new Sound();
const $ = (id) => document.getElementById(id);
const ui = {
  title: $('title'), pause: $('pause'), death: $('death'), hud: $('hud'),
  clock: $('clock'), day: $('day'), hunger: $('hunger'), stamina: $('stamina'),
  prompt: $('prompt'), pa: $('pa'), vignette: $('vignette'), deathText: $('death-text'), deathSub: $('death-sub'),
};

const player = {
  pos: new THREE.Vector3(CELL / 2, 0, 0),
  yaw: Math.PI / 2, pitch: 0,
  stamina: 100, hunger: 100, exhausted: false,
  loud: false, flash: true, bob: 0, stepAcc: 0,
};

let mode = 'title'; // title | play | pause | dead
let time = 0;       // seconds since start
let phaseT = params.has('night') ? DAY_LEN - 3 : 0;
let night = false, nightK = 0;
let dayNum = 1, nightsSurvived = 0;
let staff = [];
let spawnTimer = 0;
let chasing = false;

const keys = new Set();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (mode !== 'play') return;
  if (e.code === 'KeyF') player.flash = !player.flash;
  if (e.code === 'KeyE') tryEat();
});
addEventListener('keyup', (e) => keys.delete(e.code));

const canvas = renderer.domElement;
addEventListener('mousemove', (e) => {
  if (mode !== 'play' || document.pointerLockElement !== canvas) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - e.movementY * 0.0022));
});

function lock() { canvas.requestPointerLock?.(); }
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && mode === 'play') setMode('pause');
});

ui.title.addEventListener('click', () => {
  sound.init();
  setMode('play');
  lock();
  sound.chime();
  pa('Welcome. The store is open. We hope you find everything you need.');
});
ui.pause.addEventListener('click', () => { setMode('play'); lock(); });
ui.death.addEventListener('click', () => location.reload());

function setMode(m) {
  mode = m;
  ui.title.hidden = m !== 'title';
  ui.pause.hidden = m !== 'pause';
  ui.death.hidden = m !== 'dead';
  ui.hud.hidden = m === 'title';
  if (m === 'dead') document.exitPointerLock?.();
}

let paTimer = 0;
function pa(text, speak = true) {
  ui.pa.textContent = text;
  ui.pa.classList.add('show');
  paTimer = 7;
  if (speak) announce(text);
}

// ---------------------------------------------------------------- clock
function clockText() {
  const minutes = night
    ? 21 * 60 + (phaseT / NIGHT_LEN) * 13 * 60
    : 10 * 60 + (phaseT / DAY_LEN) * 11 * 60;
  const m = Math.floor(minutes) % (24 * 60);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60 / 15) * 15).padStart(2, '0');
}

function advanceClock(dt) {
  phaseT += dt;
  if (!night && phaseT >= DAY_LEN) {
    night = true; phaseT = 0;
    sound.chime();
    pa('Attention. The store is now closed. Please make your way to the nearest exit. Staff will assist you.');
  } else if (night && phaseT >= NIGHT_LEN) {
    night = false; phaseT = 0; dayNum++; nightsSurvived++;
    sound.chime();
    pa('Good morning. The store is now open. Thank you for staying with us.');
  }
}

// ---------------------------------------------------------------- player
const fwd = new THREE.Vector3(), right = new THREE.Vector3();

function updatePlayer(dt) {
  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  right.set(-fwd.z, 0, fwd.x);
  let mx = 0, mz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) { mx += fwd.x; mz += fwd.z; }
  if (keys.has('KeyS') || keys.has('ArrowDown')) { mx -= fwd.x; mz -= fwd.z; }
  if (keys.has('KeyD') || keys.has('ArrowRight')) { mx += right.x; mz += right.z; }
  if (keys.has('KeyA') || keys.has('ArrowLeft')) { mx -= right.x; mz -= right.z; }
  const len = Math.hypot(mx, mz);
  const moving = len > 0;
  const wantSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (player.stamina <= 0) player.exhausted = true;
  if (player.exhausted && player.stamina > 30) player.exhausted = false;
  const sprint = moving && wantSprint && !player.exhausted;
  const speed = sprint ? SPRINT : WALK;
  player.stamina = Math.max(0, Math.min(100, player.stamina + (sprint ? -20 : 13) * dt));
  player.loud = sprint;

  if (moving) {
    const p = { x: player.pos.x + (mx / len) * speed * dt, z: player.pos.z + (mz / len) * speed * dt };
    world.resolve(p, 0.3);
    const moved = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
    player.pos.x = p.x; player.pos.z = p.z;
    player.bob += moved * (sprint ? 1.9 : 2.3);
    player.stepAcc += moved;
    if (player.stepAcc > (sprint ? 0.95 : 0.75)) {
      player.stepAcc = 0;
      sound.step(sprint ? 0.22 : 0.1, 0, 1.2);
    }
  }

  player.hunger -= HUNGER_RATE * dt;
  if (player.hunger <= 0) die('YOU STARVED', 'Somewhere between bedding and lighting.');

  camera.position.set(player.pos.x, 1.62 + Math.sin(player.bob) * 0.035, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, Math.sin(player.bob * 0.5) * 0.004);
}

function nearestFood() {
  let best = null, bd = 2.0;
  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  for (const c of world.items()) {
    const p = c.item.mesh.position;
    const dx = p.x - player.pos.x, dz = p.z - player.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < bd && (dx * fwd.x + dz * fwd.z) / Math.max(d, 0.01) > 0.5) { best = c; bd = d; }
  }
  return best;
}

function tryEat() {
  const c = nearestFood();
  if (!c) return;
  const food = world.eat(c);
  player.hunger = Math.min(100, player.hunger + 40);
  sound.eat();
  pa('You ate the ' + food.name + '.', false);
}

// ---------------------------------------------------------------- staff
function wantedStaff() {
  return night ? Math.min(3 + dayNum, 10) : 4;
}

function spawnStaff() {
  const pcx = Math.round(player.pos.x / CELL), pcz = Math.round(player.pos.z / CELL);
  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  for (let tries = 0; tries < 12; tries++) {
    const ox = Math.floor(Math.random() * 5) - 2, oz = Math.floor(Math.random() * 5) - 2;
    if (Math.abs(ox) < 2 && Math.abs(oz) < 2) continue;
    // middle of a walkway segment: always clear
    const vertical = Math.random() < 0.5;
    const x = (pcx + ox + (vertical ? 0.5 : 0)) * CELL;
    const z = (pcz + oz + (vertical ? 0 : 0.5)) * CELL;
    const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < 18 || d > 36) continue;
    if (night && (dx * fwd.x + dz * fwd.z) / d > 0.3 && world.sightClear(player.pos.x, player.pos.z, x, z)) continue;
    if (!world.isFree(x, z, 0.4)) continue;
    staff.push(new Staff(scene, x, z));
    return;
  }
}

function updateStaff(dt) {
  spawnTimer -= dt;
  if (staff.length < wantedStaff() && spawnTimer <= 0) { spawnStaff(); spawnTimer = 1.2; }
  const ctx = {
    dt, time, night, player, world, sound,
    nightAge: night ? phaseT : 0,
    chaseSpeed: Math.min(4.6 + dayNum * 0.25, 6.0),
    visionRange: player.flash ? 24 : 11,
    onCatch: () => die('THE STORE IS CLOSED', 'Staff assisted you.'),
  };
  let anyChase = false;
  for (const s of staff) {
    const r = s.update(ctx);
    if (r.chasing) anyChase = true;
    if (r.startedChase && !chasing) sound.sting();
  }
  chasing = anyChase;
  // drop staff that have fallen far behind, or extras once morning comes
  staff = staff.filter((s) => {
    const d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
    const far = d > 40 || (staff.length > wantedStaff() && d > 20 && s.state !== 'chase');
    if (far) s.remove();
    return !far;
  });
}

function die(title, sub) {
  if (mode === 'dead') return;
  setMode('dead');
  sound.death();
  const best = Math.max(nightsSurvived, Number(localStorage.getItem('flatpack-best') || 0));
  localStorage.setItem('flatpack-best', best);
  ui.deathText.textContent = title;
  ui.deathSub.textContent = `${sub}  Nights survived: ${nightsSurvived}. Best: ${best}.`;
}

// ---------------------------------------------------------------- frame
const tmpCol = new THREE.Color();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (mode === 'play') {
    time += dt;
    advanceClock(dt);
    updatePlayer(dt);
    updateStaff(dt);
  } else if (mode === 'title') {
    time += dt;
    player.yaw += dt * 0.05;
    camera.position.set(player.pos.x, 1.62, player.pos.z);
    camera.rotation.set(-0.05, player.yaw, 0);
  }
  world.update(player.pos.x, player.pos.z, mode === 'title' && time < 0.1 ? 49 : 2);

  // lighting follows the store's hours
  nightK += ((night ? 1 : 0) - nightK) * Math.min(1, dt * 0.6);
  hemi.intensity = THREE.MathUtils.lerp(3.2, 0.08, nightK);
  tmpCol.copy(DAY_FOG).lerp(NIGHT_FOG, nightK);
  scene.fog.color.copy(tmpCol);
  scene.fog.near = THREE.MathUtils.lerp(6, 1, nightK);
  scene.fog.far = THREE.MathUtils.lerp(48, player.flash ? 24 : 14, nightK);
  flash.intensity = player.flash ? nightK * 30 : 0;
  world.setLight(nightK, time);
  sound.setNight(nightK);

  for (const c of world.items()) {
    const m = c.item.mesh;
    m.rotation.y += dt * 0.8;
    m.position.y = c.item.baseY + Math.sin(time * 2 + m.position.x) * 0.02;
  }

  if (mode === 'play') {
    ui.clock.textContent = clockText();
    ui.day.textContent = night ? `NIGHT ${dayNum}` : `DAY ${dayNum}`;
    ui.hunger.style.width = Math.max(0, player.hunger) + '%';
    ui.stamina.style.width = player.stamina + '%';
    ui.stamina.parentElement.classList.toggle('low', player.exhausted);
    ui.hunger.parentElement.classList.toggle('low', player.hunger < 25);
    const food = nearestFood();
    ui.prompt.textContent = food ? `[E] eat ${food.item.food.name}` : '';
    ui.vignette.classList.toggle('on', chasing);
    if (paTimer > 0 && (paTimer -= dt) <= 0) ui.pa.classList.remove('show');
  }

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// test hooks for screenshots
window.__game = {
  start() { sound.init(); setMode('play'); },
  setNight(v) { night = v; phaseT = 0; nightK = v ? 1 : 0; },
  player, staff: () => staff, world,
  clearStaff() { for (const s of staff) s.remove(); staff = []; },
  spawnAt(x, z) { const s = new Staff(scene, x, z); staff.push(s); return s; },
};
