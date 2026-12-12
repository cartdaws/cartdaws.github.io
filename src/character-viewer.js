import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildCharacter, animate } from './character.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2b2430);
scene.fog = new THREE.Fog(0x2b2430, 8, 22);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 100);
camera.position.set(0.9, 1.35, 3.2);

scene.add(new THREE.HemisphereLight(0xfff0dc, 0x4a3a44, 1.4));
const sun = new THREE.DirectionalLight(0xffe2c0, 2.4);
sun.position.set(2.5, 5, 3.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0xc8b0ff, 1.1);
rim.position.set(-3, 2.5, -3);
scene.add(rim);

// a low-poly floor with a few scattered stones
const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 10), new THREE.MeshStandardMaterial({ color: 0x6b5a62, flatShading: true, roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
for (let i = 0; i < 26; i++) {
  const a = i * 2.4, d = 2 + (i * 0.37) % 7;
  const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + (i % 4) * 0.05, 0), new THREE.MeshStandardMaterial({ color: [0x8a7a80, 0x7a6a70, 0x9a8a78][i % 3], flatShading: true }));
  s.position.set(Math.cos(a) * d, 0.03, Math.sin(a) * d);
  s.castShadow = s.receiveShadow = true;
  scene.add(s);
}

const J = buildCharacter();
scene.add(J.root);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.05, 0);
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
