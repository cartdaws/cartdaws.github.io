// A dress-up game with one model: pick her clothes, hair, glasses, jewellery and makeup,
// strike a pose, take a photo, or take on a style challenge.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCharacter, disposeCharacter, animate, PIVOTS, DEFAULT_OUTFIT } from './character.js';
import { TABS, SCENES, THEMES, rate } from './wardrobe.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');

// ---------- outfit state ----------
const SAVE = 'dressup-outfit';
const START = { ...DEFAULT_OUTFIT, scene: 'bedroom' };
let outfit = { ...START };
try { outfit = { ...START, ...JSON.parse(localStorage.getItem(SAVE) || '{}') }; } catch {}

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe9d6c6, 9, 24);
const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 100);
camera.position.set(0.6, 1.25, 3.55);

const hemi = new THREE.HemisphereLight(0xfff4ea, 0x8a6a5a, 1.3);
const sun = new THREE.DirectionalLight(0xffe6cc, 2.6);
sun.position.set(2.2, 4.5, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 6;

Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.6, bottom: -0.6, near: 0.5, far: 12 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
const fill = new THREE.DirectionalLight(0xc8d8ff, 0.6);
fill.position.set(-3, 1.5, 2);
const rim = new THREE.DirectionalLight(0xffd0e0, 1.6);
rim.position.set(-2, 3, -3.5);
scene.add(hemi, sun, fill, rim);

// a spotlight for the runway
const spot = new THREE.SpotLight(0xfff0f8, 0, 9, 0.38, 0.6, 1.2);
spot.position.set(0, 5.5, 1.5);
spot.target.position.set(0, 0.8, 0);
scene.add(spot, spot.target);

const gradientCanvas = document.createElement('canvas');
gradientCanvas.width = 32; gradientCanvas.height = 512;
const bgTex = new THREE.CanvasTexture(gradientCanvas);
bgTex.colorSpace = THREE.SRGBColorSpace;
scene.background = bgTex;
const floorCanvas = document.createElement('canvas');
floorCanvas.width = floorCanvas.height = 256;
const floorTex = new THREE.CanvasTexture(floorCanvas);
floorTex.colorSpace = THREE.SRGBColorSpace;
const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshStandardMaterial({ map: floorTex, transparent: true, roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.061;
floor.receiveShadow = true;
const plinthMat = new THREE.MeshStandardMaterial({ color: 0xd9b8a8, flatShading: true, roughness: 0.9 });
const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.95, 0.06, 10), plinthMat);
plinth.position.y = -0.031;
plinth.receiveShadow = true;
scene.add(floor, plinth);

function setScene(id) {
  const S = SCENES[id] || SCENES.bedroom;
  // the backdrop is a tall strip: a straight gradient, or (for a glow from the middle) one that is lightest a little above centre
  const g = gradientCanvas.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  if (S.kind === 'radial') {
    const st = S.stops;
    gr.addColorStop(0, st[2][1]); gr.addColorStop(0.18, st[1][1]); gr.addColorStop(0.4, st[0][1]); gr.addColorStop(0.62, st[1][1]); gr.addColorStop(1, st[2][1]);
  } else for (const [t, c] of S.stops) gr.addColorStop(t, c);
  g.fillStyle = gr; g.fillRect(0, 0, 32, 512);
  bgTex.needsUpdate = true;
  const f = floorCanvas.getContext('2d'), fg = f.createRadialGradient(128, 128, 0, 128, 128, 128);
  fg.addColorStop(0, S.floor); fg.addColorStop(0.55, S.floor); fg.addColorStop(1, S.floor + '00');
  f.clearRect(0, 0, 256, 256); f.fillStyle = fg; f.fillRect(0, 0, 256, 256);
  floorTex.needsUpdate = true;
  plinthMat.color.set(S.plinth);
  scene.fog.color.set(S.fog);
  spot.intensity = S.spot ? 40 : 0;
  hemi.intensity = S.spot ? 0.7 : 1.3;
  sun.intensity = S.spot ? 1.6 : 2.6;
}

// ---------- camera, with a gentle glide to whatever part of her you're dressing ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 0.5;
controls.maxDistance = 6;
controls.maxPolarAngle = Math.PI * 0.52;
controls.enablePan = false;
const FOCUS = {
  body: [new THREE.Vector3(0, 0.9, 0), 3.6],
  head: [new THREE.Vector3(0, 1.68, 0), 1.25],
  face: [new THREE.Vector3(0, 1.64, 0), 0.9],
  chest: [new THREE.Vector3(0, 1.5, 0), 1.35],
  feet: [new THREE.Vector3(0, 0.25, 0), 1.6],
};
let glide = null;
function focus(id) {
  const [target, dist] = FOCUS[id] || FOCUS.body;
  const dir = camera.position.clone().sub(controls.target).normalize();
  dir.y = THREE.MathUtils.clamp(dir.y, 0.02, 0.35);
  dir.normalize();
  glide = { t: 0, fromP: camera.position.clone(), fromT: controls.target.clone(), toT: target.clone(), toP: target.clone().add(dir.multiplyScalar(dist)) };
}
controls.addEventListener('start', () => { glide = null; });

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // keep all of her in view on narrow screens
  camera.fov = w / h < 0.8 ? 46 : 36;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

// ---------- the model ----------
let J = null;
function dressHer(sparkle = true) {
  const next = buildCharacter(outfit);
  if (J) {
    // carry the pose across, so changing clothes doesn't make her jump
    const a = PIVOTS(J), b = PIVOTS(next);
    a.forEach((p, i) => { b[i].rotation.copy(p.rotation); b[i].position.copy(p.position); });
    next.root.rotation.copy(J.root.rotation);
    scene.remove(J.root);
    disposeCharacter(J);
  }
  J = next;
  scene.add(J.root);
  localStorage.setItem(SAVE, JSON.stringify(outfit));
  if (sparkle) burst(14);
}

// ---------- wardrobe panel ----------
let tab = TABS[0];
function drawTabs() {
  $('tabs').innerHTML = '';
  for (const t of TABS) {
    const b = document.createElement('button');
    b.className = 'tab' + (t === tab ? ' on' : '');
    b.innerHTML = `<span>${t.icon}</span>${t.label}`;
    b.onclick = () => { tab = t; drawTabs(); drawRows(); focus(t.focus); };
    $('tabs').append(b);
  }
}
function drawRows() {
  const box = $('rows');
  box.innerHTML = '';
  for (const row of tab.rows) {
    const h = document.createElement('h3');
    h.textContent = row.title || (row.styles ? 'Style' : 'Colour');
    if (row.key === 'pattern') h.textContent = 'Pattern';
    box.append(h);
    if (row.styles) {
      const wrap = document.createElement('div');
      wrap.className = 'chips';
      for (const [id, label] of row.styles) {
        const b = document.createElement('button');
        b.className = 'chip' + (outfit[row.key] === id ? ' on' : '');
        b.textContent = label;
        b.onclick = () => choose(row.key, id);
        wrap.append(b);
      }
      box.append(wrap);
    } else {
      const wrap = document.createElement('div');
      wrap.className = 'swatches' + (row.label ? ' named' : '');
      for (const c of row.colors) {
        const b = document.createElement('button');
        const fillC = row.swatch ? row.swatch(c) : c;
        b.className = 'sw' + (outfit[row.key] === c ? ' on' : '') + (fillC === 'transparent' ? ' none' : '');
        b.style.background = fillC === 'transparent' ? '#fff' : fillC;
        b.title = row.label ? row.label(c) : c;
        if (row.label) b.innerHTML = `<small>${row.label(c)}</small>`;
        b.onclick = () => choose(row.key, c);
        wrap.append(b);
      }
      box.append(wrap);
    }
  }
}
function choose(key, value) {
  if (outfit[key] === value) return;
  outfit[key] = value;
  if (key === 'scene') { setScene(value); localStorage.setItem(SAVE, JSON.stringify(outfit)); }
  else dressHer();
  drawRows();
}

// ---------- poses ----------
let pose = 'pose', twirl = null;
document.querySelectorAll('[data-pose]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.pose === 'twirl') { twirl = { t: 0, from: J.root.rotation.y }; burst(10); return; }
  pose = b.dataset.pose;
  document.querySelectorAll('[data-pose]').forEach((x) => x.classList.toggle('on', x.dataset.pose === pose));
}));
const setPose = (p) => { pose = p; document.querySelectorAll('[data-pose]').forEach((x) => x.classList.toggle('on', x.dataset.pose === p)); };

// ---------- buttons ----------
const pick = (a) => a[Math.floor(Math.random() * a.length)];
$('random').onclick = () => {
  for (const t of TABS) for (const row of t.rows) {
    if (row.key === 'scene') continue;
    outfit[row.key] = row.styles ? pick(row.styles)[0] : pick(row.colors);
  }
  // keep a few things sensible: a bare face is fine, but not too often
  if (Math.random() < 0.5) outfit.hat = 'none';
  if (Math.random() < 0.4) outfit.shadow = 'none';
  dressHer(); drawRows();
  twirl = { t: 0, from: J.root.rotation.y };
};
$('reset').onclick = () => { outfit = { ...START, scene: outfit.scene }; dressHer(); drawRows(); toast('Back to her own look 💛'); };
$('photo').onclick = () => {
  renderer.render(scene, camera);
  const a = document.createElement('a');
  a.href = renderer.domElement.toDataURL('image/png');
  a.download = 'my-look.png';
  a.click();
  flash();
};

// ---------- style challenge ----------
let theme = null;
function newChallenge() {
  let t; do t = pick(THEMES); while (THEMES.length > 1 && t === theme);
  theme = t;
  $('theme').textContent = `${t.icon} Dress her for: ${t.name}`;
  $('banner').hidden = false;
  $('result').hidden = true;
  outfit.scene = t.scene; setScene(t.scene); drawRows();
  localStorage.setItem(SAVE, JSON.stringify(outfit));
}
const PIECES = { dress: 'a different outfit', pattern: 'another pattern', coat: 'a different coat', shoes: 'different shoes', hat: 'a different hat', glasses: 'different glasses', earrings: 'different earrings', necklace: 'a different necklace' };
const CHEERS = ['', 'Oh no, that\'s not the vibe at all!', 'Hmm, not quite right.', 'Cute! A few swaps would make it perfect.', 'Looking great!', 'Perfect! She looks amazing!'];
$('challenge').onclick = newChallenge;
$('skip').onclick = () => { $('banner').hidden = true; theme = null; };
$('done').onclick = () => {
  if (!theme) return;
  const r = rate(outfit, theme);
  $('rtitle').textContent = `${theme.icon} ${theme.name}`;
  $('stars').textContent = '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars);
  let msg = CHEERS[r.stars];
  // point at the piece that matters most: one that clashes, or else a big piece that doesn't help
  const order = ['dress', 'coat', 'shoes', 'hat', 'pattern', 'glasses', 'necklace', 'earrings'];
  const fix = order.find((k) => r.bad.includes(k)) || order.find((k) => r.meh.includes(k));
  if (r.stars < 5 && fix) msg += ` Maybe try ${PIECES[fix]}.`;
  else if (r.stars < 5) msg += ` Try something more ${theme.want[0]}.`;
  $('rmsg').textContent = msg;
  $('result').hidden = false;
  if (r.stars >= 4) { setPose('cheer'); burst(40, ['🎉', '✨', '⭐', '💖']); setTimeout(() => { if (pose === 'cheer') setPose('pose'); }, 3500); }
};
$('keep').onclick = () => { $('result').hidden = true; };
$('result').onclick = (e) => { if (e.target.id === 'result') $('result').hidden = true; };
$('again').onclick = newChallenge;

// ---------- little effects ----------
function burst(n, set = ['✨', '💖', '⭐', '✨']) {
  const fx = $('fx'), w = stage.clientWidth, h = stage.clientHeight;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('div');
    s.className = 'spark';
    s.textContent = pick(set);
    const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 160;
    s.style.left = w / 2 + (Math.random() - 0.5) * 80 + 'px';
    s.style.top = h * 0.45 + (Math.random() - 0.5) * 160 + 'px';
    s.style.setProperty('--dx', Math.cos(a) * d + 'px');
    s.style.setProperty('--dy', Math.sin(a) * d - 40 + 'px');
    s.style.setProperty('--r', (Math.random() - 0.5) * 720 + 'deg');
    fx.append(s);
    setTimeout(() => s.remove(), 950);
  }
}
let toastTimer;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 1800); }
function flash() {
  const f = document.createElement('div');
  f.style.cssText = 'position:absolute;inset:0;background:#fff;opacity:.85;transition:opacity .5s;pointer-events:none';
  stage.append(f);
  requestAnimationFrame(() => { f.style.opacity = 0; });
  setTimeout(() => f.remove(), 600);
  toast('Saved my-look.png 📸');
}

// ---------- go ----------
setScene(outfit.scene);
dressHer(false);
drawTabs();
drawRows();
resize();
controls.target.copy(FOCUS.body[0]);

const timer = new THREE.Timer();
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.05), t = timer.getElapsed();
  animate(J, pose, t, dt);
  if (twirl) {
    twirl.t = Math.min(1, twirl.t + dt / 1.1);
    const e = twirl.t < 0.5 ? 4 * twirl.t ** 3 : 1 - (-2 * twirl.t + 2) ** 3 / 2;
    J.root.rotation.y = twirl.from + e * Math.PI * 2;
    if (twirl.t >= 1) { J.root.rotation.y = twirl.from; twirl = null; }
  }
  if (glide) {
    glide.t = Math.min(1, glide.t + dt / 0.7);
    const e = 1 - (1 - glide.t) ** 3;
    camera.position.lerpVectors(glide.fromP, glide.toP, e);
    controls.target.lerpVectors(glide.fromT, glide.toT, e);
    if (glide.t >= 1) glide = null;
  }
  controls.update();
  renderer.render(scene, camera);
});
window.__dress = { get J() { return J; }, outfit: () => outfit, choose, camera, controls, focus, setPose };
