import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildCharacter, animate } from './character.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe9d6c6, 9, 24);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 100);
camera.position.set(0.7, 1.3, 3.0);

// soft warm key, cool fill, and a rim to pick out the silhouette
scene.add(new THREE.HemisphereLight(0xfff4ea, 0x8a6a5a, 1.3));
const sun = new THREE.DirectionalLight(0xffe6cc, 2.6);
sun.position.set(2.2, 4.5, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 6;
sun.shadow.blurSamples = 16;
Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -1, near: 0.5, far: 12 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xc8d8ff, 0.6);
fill.position.set(-3, 1.5, 2);
const rim = new THREE.DirectionalLight(0xffd0e0, 1.6);
rim.position.set(-2, 3, -3.5);
scene.add(fill, rim);

// a round stage that fades into the background
const stageTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, '#f2dfcf'); gr.addColorStop(0.55, '#e9d2c0'); gr.addColorStop(1, 'rgba(233,214,198,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshStandardMaterial({ map: stageTex, transparent: true, roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.061;
floor.receiveShadow = true;
scene.add(floor);
const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.95, 0.06, 10), new THREE.MeshStandardMaterial({ color: 0xd9b8a8, flatShading: true, roughness: 0.9 }));
plinth.position.y = -0.031; plinth.receiveShadow = true;
scene.add(plinth);

const J = buildCharacter();
scene.add(J.root);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.0, 0);
controls.enableDamping = true;
controls.minDistance = 0.6;
controls.maxDistance = 9;
controls.maxPolarAngle = Math.PI * 0.49;

let mode = 'pose', spin = false;
const buttons = document.querySelectorAll('[data-mode]');
const setMode = (m) => { mode = m; buttons.forEach((b) => b.classList.toggle('on', b.dataset.mode === m)); };
buttons.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
document.getElementById('spin').addEventListener('click', (e) => { spin = !spin; e.target.classList.toggle('on', spin); });

document.getElementById('glb').addEventListener('click', () => {
  new GLTFExporter().parse(J.root, (glb) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
    a.download = 'character.glb';
    a.click();
  }, (err) => console.error(err), { binary: true });
});

const keys = new Set();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const clock = new THREE.Clock();
let rest = mode, speed = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  // walk relative to the camera
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  if (f || s) {
    if (mode !== 'walk' || speed === 0) { if (mode !== 'walk') rest = mode; }
    const fwd = new THREE.Vector3().subVectors(controls.target, camera.position).setY(0).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, THREE.Object3D.DEFAULT_UP);
    const dir = fwd.multiplyScalar(f).add(right.multiplyScalar(s)).normalize();
    const step = dir.clone().multiplyScalar(1.4 * dt);
    J.root.position.add(step);
    camera.position.add(step);
    controls.target.add(step);
    const want = Math.atan2(dir.x, dir.z);
    let d = want - J.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    J.root.rotation.y += d * Math.min(1, dt * 10);
    speed = 1;
    animate(J, 'walk', t, dt, speed);
  } else {
    speed = 0;
    if (spin) J.root.rotation.y += dt * 0.6;
    animate(J, mode === 'walk' ? 'walk' : mode, t, dt, 1);
  }
  sun.position.set(J.root.position.x + 2.5, 5, J.root.position.z + 3.5);
  sun.target.position.copy(J.root.position);
  controls.update();
  renderer.render(scene, camera);
});
window.__view = { J, camera, controls };
