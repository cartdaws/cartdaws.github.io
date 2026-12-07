import * as THREE from 'three';
import { World, CELL } from './world.js';
import { Staff } from './staff.js';
import { Sound, announce, staffVoice } from './audio.js';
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

// dust hanging in the air
const DUST = 500;
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3).map(() => (Math.random() - 0.5) * 16), 3));
const dustMat = new THREE.PointsMaterial({ color: 0xfff6e0, size: 0.018, transparent: true, opacity: 0.35, depthWrite: false });
const dust = new THREE.Points(dustGeo, dustMat);
dust.frustumCulled = false;
scene.add(dust);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------------------------------------------------------------- state
const world = new World(scene);
const sound = new Sound();
const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries([
  'title', 'pause', 'death', 'win', 'hud', 'clock', 'day', 'goal', 'hunger', 'stamina', 'battery',
  'prompt', 'pa', 'vignette', 'death-text', 'death-sub', 'win-sub', 'note', 'note-text', 'note-count',
  'notes', 'noise', 'hide-mask', 'best', 'sens', 'vol', 'resume', 'grain',
].map((id) => [id.replace(/-(\w)/g, (_, c) => c.toUpperCase()), $(id)]));

const settings = { sens: 1, vol: 0.9, ...JSON.parse(localStorage.getItem('flatpack-settings') || '{}') };
ui.sens.value = settings.sens;
ui.vol.value = settings.vol;
sound.setVolume(settings.vol);
const saveSettings = () => localStorage.setItem('flatpack-settings', JSON.stringify(settings));
ui.sens.addEventListener('input', () => { settings.sens = +ui.sens.value; saveSettings(); });
ui.vol.addEventListener('input', () => { settings.vol = +ui.vol.value; sound.setVolume(settings.vol); saveSettings(); });

const best = Number(localStorage.getItem('flatpack-best') || 0);
if (best > 0) ui.best.textContent = `Your best: ${best} night${best === 1 ? '' : 's'}`;

const player = {
  pos: new THREE.Vector3(CELL / 2, 0, 0),
  yaw: Math.PI / 2, pitch: 0,
  stamina: 100, hunger: 100, battery: 100, exhausted: false,
  crouch: false, eyeY: 1.62, noise: 0, noiseBoost: 0,
  flash: true, bob: 0, stepAcc: 0,
  hidden: null, hideYaw: 0,
  notes: 0,
};

let mode = 'title'; // title | play | pause | dead | won
let time = 0;       // seconds since start
let phaseT = 0;
let night = false, nightK = 0;
let dayNum = Number(params.get('day') || 1), nightsSurvived = dayNum - 1;
let staff = [];
let spawnTimer = 0;
let chasing = false;
let middaySaid = false;
let finale = false;
let readingNote = null;
if (params.has('night')) phaseT = DAY_LEN - 3;

// ---------------------------------------------------------------- input
const keys = new Set();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (mode !== 'play') return;
  if (e.code === 'KeyF') toggleFlash();
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyC' && !player.hidden) player.crouch = !player.crouch;
});
addEventListener('keyup', (e) => keys.delete(e.code));

const canvas = renderer.domElement;
addEventListener('mousemove', (e) => {
  if (mode !== 'play' || document.pointerLockElement !== canvas) return;
  const k = 0.0022 * settings.sens;
  player.yaw -= e.movementX * k;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - e.movementY * k));
  if (player.hidden) { // peek, but only so far
    const d = Math.atan2(Math.sin(player.yaw - player.hideYaw), Math.cos(player.yaw - player.hideYaw));
    player.yaw = player.hideYaw + Math.max(-0.7, Math.min(0.7, d));
    player.pitch = Math.max(-0.4, Math.min(0.4, player.pitch));
  }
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
ui.resume.addEventListener('click', () => { setMode('play'); lock(); });
ui.death.addEventListener('click', () => location.reload());
ui.win.addEventListener('click', () => location.reload());
ui.note.addEventListener('click', () => closeNote());

function setMode(m) {
  mode = m;
  ui.title.hidden = m !== 'title';
  ui.pause.hidden = m !== 'pause';
  ui.death.hidden = m !== 'dead';
  ui.win.hidden = m !== 'won';
  ui.hud.hidden = m === 'title';
  if (m === 'dead' || m === 'won') document.exitPointerLock?.();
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

// ---------------------------------------------------------------- clock and story
function clockText() {
  const minutes = night
    ? 21 * 60 + (phaseT / NIGHT_LEN) * 13 * 60
    : 10 * 60 + (phaseT / DAY_LEN) * 11 * 60;
  const m = Math.floor(minutes) % (24 * 60);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60 / 15) * 15).padStart(2, '0');
}

function advanceClock(dt) {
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
  } else if (night && phaseT >= NIGHT_LEN) {
    night = false; phaseT = 0; dayNum++; nightsSurvived++; middaySaid = false;
    sound.chime();
    if (nightsSurvived >= STORY.NIGHTS_TO_SURVIVE) openExit();
    else pa(STORY.OPENING[Math.min(dayNum - 1, STORY.OPENING.length - 1)]);
  }
}

function openExit() {
  const pcx = Math.round(player.pos.x / CELL), pcz = Math.round(player.pos.z / CELL);
  const a = Math.floor(Math.random() * 4);
  const [dx, dz] = [[4, 1], [-1, 4], [-4, -1], [1, -4]][a];
  world.openExit(pcx + dx, pcz + dz);
  world.update(player.pos.x, player.pos.z, 49);
  middaySaid = true;
  pa(STORY.EXIT_OPEN);
}

function startFinale() {
  finale = true;
  night = true; phaseT = 4; // only a moment of grace
  sound.chime();
  pa(STORY.FINALE);
  for (let i = 0; i < 4; i++) spawnStaff('clerk', true);
}

// ---------------------------------------------------------------- player
const fwd = new THREE.Vector3(), right = new THREE.Vector3();

function toggleFlash() {
  if (player.battery <= 0) { player.flash = false; return; }
  player.flash = !player.flash;
  sound.click(0.15, 0);
}

function updatePlayer(dt) {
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
  if (sprint) player.crouch = false;
  const speed = sprint ? SPRINT : player.crouch ? CROUCH : WALK;
  player.stamina = Math.max(0, Math.min(100, player.stamina + (sprint ? -20 : 13) * dt));
  const base = !moving ? NOISE.still : sprint ? NOISE.sprint : player.crouch ? NOISE.crouch : NOISE.walk;
  player.noise = Math.max(base, player.noiseBoost);

  if (moving) {
    const p = { x: player.pos.x + (mx / len) * speed * dt, z: player.pos.z + (mz / len) * speed * dt };
    world.resolve(p, 0.3);
    const moved = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
    player.pos.x = p.x; player.pos.z = p.z;
    player.bob += moved * (sprint ? 1.9 : 2.3);
    player.stepAcc += moved;
    if (player.stepAcc > (sprint ? 0.95 : player.crouch ? 0.6 : 0.75)) {
      player.stepAcc = 0;
      sound.step(sprint ? 0.22 : player.crouch ? 0.03 : 0.1, 0, 1.2);
    }
  }

  const eye = player.crouch ? 1.0 : 1.62;
  player.eyeY += (eye - player.eyeY) * Math.min(1, dt * 10);
  camera.position.set(player.pos.x, player.eyeY + Math.sin(player.bob) * 0.035, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, Math.sin(player.bob * 0.5) * 0.004);

  // the way out
  const door = world.exitDoor();
  if (door) {
    const d = Math.hypot(door.x - player.pos.x, door.z - player.pos.z);
    if (!finale && d < 22) startFinale();
    if (d < 1.3) win();
  }
}

// Whatever is in front of you: an item to take, or a place to hide.
function target() {
  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  let best = null, bd = 2.0;
  const consider = (x, z, thing, reach = 2.0) => {
    const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < Math.min(bd, reach) && (dx * fwd.x + dz * fwd.z) / Math.max(d, 0.01) > 0.5) { best = thing; bd = d; }
  };
  for (const it of world.items()) consider(it.mesh.position.x, it.mesh.position.z, it);
  for (const h of world.hides(player.pos.x, player.pos.z)) {
    const off = h.type === 'bed' ? 1.05 : 0.3;
    consider(h.x + h.fx * off, h.z + h.fz * off, h, 1.6);
  }
  return best;
}

function describe(t) {
  if (!t) return '';
  if (t.type === 'wardrobe') return '[E] hide in the wardrobe';
  if (t.type === 'bed') return '[E] hide under the bed';
  if (t.kind === 'food') return `[E] eat ${t.food.name}`;
  if (t.kind === 'battery') return '[E] take batteries';
  return '[E] read note';
}

function interact() {
  if (readingNote) { closeNote(); return; }
  if (player.hidden) { unhide(); return; }
  const t = target();
  if (!t) return;
  if (t.type) { hide(t); return; }
  world.take(t);
  if (t.kind === 'food') {
    player.hunger = Math.min(100, player.hunger + 40);
    player.noiseBoost = 4;
    sound.eat();
    pa('You ate the ' + t.food.name + '.', false);
  } else if (t.kind === 'battery') {
    player.battery = Math.min(100, player.battery + 55);
    sound.pickup();
    pa('Batteries. The flashlight will last longer.', false);
  } else {
    sound.pickup();
    openNote();
  }
}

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
  // anyone who can sense you as you climb in saw where you went
  if (night) {
    const ctx = staffCtx(0);
    for (const s of staff) {
      const d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
      if (s.senses(ctx, d)) s.knowsHide = h;
    }
  }
  player.hidden = h;
  player.hideYaw = Math.atan2(-h.fx, -h.fz); // look out of the front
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
  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  for (let tries = 0; tries < 16; tries++) {
    const ox = Math.floor(Math.random() * 5) - 2, oz = Math.floor(Math.random() * 5) - 2;
    if (Math.abs(ox) < 2 && Math.abs(oz) < 2 && !anywhere) continue;
    // the middle of a walkway segment is always clear
    const vertical = Math.random() < 0.5;
    const x = (pcx + ox + (vertical ? 0.5 : 0)) * CELL;
    const z = (pcz + oz + (vertical ? 0 : 0.5)) * CELL;
    const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < (anywhere ? 10 : 18) || d > 36) continue;
    if ((dx * fwd.x + dz * fwd.z) / d > 0.3 && world.sightClear(player.pos.x, player.pos.z, x, z)) continue;
    if (!world.isFree(x, z, 0.4)) continue;
    staff.push(new Staff(scene, x, z, kind));
    return;
  }
}

function staffCtx(dt) {
  return {
    dt, time, night, player, world, sound,
    nightAge: night ? phaseT : 0,
    say: () => {},
    chaseSpeed: Math.min(4.6 + dayNum * 0.25, 6.0) + (finale ? 0.4 : 0),
    visionRange: (player.flash ? 24 : 11) * (player.crouch ? 0.6 : 1),
    onCatch: (s) => s.kind === 'manager'
      ? die('THE MANAGER HEARD YOU', 'It does not need to see.')
      : die('THE STORE IS CLOSED', 'Staff assisted you.'),
    onFound: () => die('THEY FOUND YOU', 'It watched you climb in.'),
  };
}

function updateStaff(dt) {
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    for (const kind of ['clerk', 'manager']) {
      if (staff.filter((s) => s.kind === kind).length < wanted(kind)) { spawnStaff(kind); spawnTimer = 1.2; break; }
    }
  }
  const ctx = staffCtx(dt);
  let anyChase = false, heart = 0;
  for (const s of staff) {
    ctx.say = (text) => say(text, s);
    const r = s.update(ctx);
    if (r.chasing) anyChase = true;
    if (r.startedChase && !chasing) sound.sting();
    if (night) heart = Math.max(heart, Math.max(0, 1 - r.dist / 20) * (r.chasing ? 1 : 0.45));
  }
  chasing = anyChase;
  sound.heart(time, heart);
  // drop staff that have fallen far behind, or extras when the store opens
  const counts = { clerk: 0, manager: 0 };
  for (const s of staff) counts[s.kind]++;
  staff = staff.filter((s) => {
    const d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
    const extra = counts[s.kind] > wanted(s.kind);
    const gone = d > 40 || (extra && s.state !== 'chase' && (d > 16 || !night));
    if (gone) { s.remove(); counts[s.kind]--; }
    return !gone;
  });
}

// ---------------------------------------------------------------- endings
function recordBest() {
  const b = Math.max(nightsSurvived, Number(localStorage.getItem('flatpack-best') || 0));
  localStorage.setItem('flatpack-best', b);
  return b;
}

function die(title, sub) {
  if (mode === 'dead' || mode === 'won') return;
  setMode('dead');
  sound.death();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  const b = recordBest();
  ui.deathText.textContent = title;
  ui.deathSub.textContent = `${sub}  Nights survived: ${nightsSurvived}. Best: ${b}.`;
}

function win() {
  if (mode !== 'play') return;
  setMode('won');
  sound.chime();
  recordBest();
  const mins = Math.floor(time / 60), secs = Math.floor(time % 60);
  ui.winSub.textContent = `You were in the store for ${mins}m ${secs}s and read ${player.notes} of ${STORY.NOTES.length} notes.`;
  announce('Thank you for shopping with us. Please come again.', 400);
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
    sound.music(time, dayNum);
    if (readingNote && Math.hypot(player.pos.x - readingNote.x, player.pos.z - readingNote.z) > 1.5) closeNote();
  } else if (mode === 'title') {
    time += dt;
    player.yaw += dt * 0.05;
    camera.position.set(player.pos.x, 1.62, player.pos.z);
    camera.rotation.set(-0.05, player.yaw, 0);
  }
  world.update(player.pos.x, player.pos.z, mode === 'title' && time < 0.1 ? 49 : 2);

  // lighting follows the store's hours
  nightK += ((night ? 1 : 0) - nightK) * Math.min(1, dt * (finale ? 3 : 0.6));
  hemi.intensity = THREE.MathUtils.lerp(3.2, player.hidden ? 0.4 : 0.1, nightK); // eyes adjust while hiding
  tmpCol.copy(DAY_FOG).lerp(NIGHT_FOG, nightK);
  scene.fog.color.copy(tmpCol);
  scene.fog.near = THREE.MathUtils.lerp(6, 1, nightK);
  scene.fog.far = THREE.MathUtils.lerp(48, player.flash ? 24 : 14, nightK);
  const dying = player.battery < 12 && Math.sin(time * 37) * Math.sin(time * 11) > 0.3;
  flash.intensity = player.flash && !player.hidden && !dying ? nightK * 30 : 0;
  world.setLight(nightK, time);
  sound.setNight(nightK);
  dustMat.opacity = 0.35 - nightK * 0.22;
  dust.position.set(Math.floor(camera.position.x / 16) * 16, 0, Math.floor(camera.position.z / 16) * 16);

  for (const it of world.items()) {
    const m = it.mesh;
    if (it.kind !== 'note') m.rotation.y += dt * 0.8;
    m.position.y = it.baseY + (it.kind === 'note' ? 0 : Math.sin(time * 2 + m.position.x) * 0.02);
  }

  if (mode === 'play') {
    ui.clock.textContent = finale ? '--:--' : clockText();
    ui.day.textContent = night ? `NIGHT ${dayNum}` : `DAY ${dayNum}`;
    ui.goal.textContent = world.exit
      ? 'Follow the arrows to the collection point'
      : night ? `Survive until morning · ${nightsSurvived} of ${STORY.NIGHTS_TO_SURVIVE} nights`
        : `Find food · ${nightsSurvived} of ${STORY.NIGHTS_TO_SURVIVE} nights survived`;
    ui.hunger.style.width = Math.max(0, player.hunger) + '%';
    ui.stamina.style.width = player.stamina + '%';
    ui.battery.style.width = player.battery + '%';
    ui.stamina.parentElement.classList.toggle('low', player.exhausted);
    ui.hunger.parentElement.classList.toggle('low', player.hunger < 25);
    ui.battery.parentElement.classList.toggle('low', player.battery < 15);
    ui.notes.textContent = player.notes ? `NOTES ${player.notes}/${STORY.NOTES.length}` : '';
    ui.noise.style.setProperty('--n', Math.min(1, player.noise / 18));
    ui.noise.textContent = player.hidden ? 'HIDDEN' : player.noise === 0 ? 'SILENT' : player.noise < 5 ? 'QUIET' : player.noise < 10 ? 'HEARD' : 'LOUD';
    ui.prompt.textContent = readingNote ? '[E] put the note down' : player.hidden ? '[E] come out' : describe(target());
    ui.vignette.classList.toggle('on', chasing);
    if (paTimer > 0 && (paTimer -= dt) <= 0) ui.pa.classList.remove('show', 'voice');
  }

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// film grain
{
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d');
  const img = g.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  ui.grain.style.backgroundImage = `url(${c.toDataURL()})`;
}

// test hooks for screenshots and automated checks
window.__game = {
  start() { sound.init(); setMode('play'); },
  setNight(v) { night = v; phaseT = 0; nightK = v ? 1 : 0; },
  setPhase(t) { phaseT = t; },
  player, staff: () => staff, world, interact, target, hide, unhide,
  clearStaff() { for (const s of staff) s.remove(); staff = []; },
  spawnAt(x, z, kind) { const s = new Staff(scene, x, z, kind); staff.push(s); return s; },
  openExit, state: () => ({ mode, night, dayNum, nightsSurvived, finale }),
};
