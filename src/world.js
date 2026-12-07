// Everything you can see: the clinic, the town around it, and the things lying about.
import * as THREE from 'three';

// ------------------------------------------------ materials and little painted textures
const grad = (() => { const d = new Uint8Array([90, 160, 220, 255]); const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
export const toon = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad, ...o });
export const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
export const glow = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, s = 12, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);
export const sph = (r, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b);
export const cap = (r, l, a = 4, b = 8) => new THREE.CapsuleGeometry(r, l, a, b);
export const add = (p, g, m, x = 0, y = 0, z = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; p.add(o); return o; };

const hasDoc = typeof document !== 'undefined';
let seed = 7; export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export function canvasTex(w, h, draw, rx = 1, ry = 1) {
  if (!hasDoc) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const tiles = (a, b, n = 8) => canvasTex(256, 256, (c, w) => { const s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { c.fillStyle = (i + j) % 2 ? a : b; c.fillRect(i * s, j * s, s, s); } c.strokeStyle = 'rgba(0,0,0,0.08)'; for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, w); c.moveTo(0, i * s); c.lineTo(w, i * s); c.stroke(); } });
const grain = canvasTex(64, 256, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 24; i++) { c.strokeStyle = `rgba(90,50,20,${0.05 + rnd() * 0.1})`; c.lineWidth = 1 + rnd() * 2; c.beginPath(); const x = rnd() * w; c.moveTo(x, 0); for (let y = 0; y <= h; y += 16) c.lineTo(x + Math.sin(y * 0.05 + i) * 3, y); c.stroke(); } });
const brick = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#ccc'; c.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) { const v = 215 + rnd() * 40; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(k * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28); } }, 2, 2);
const feltT = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { const v = 180 + rnd() * 75; c.fillStyle = `rgba(${v},${v},${v},0.6)`; c.fillRect(rnd() * w, rnd() * h, 1, 1 + rnd() * 2); } }, 2, 2);
const corkT = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#d0a878'; c.fillRect(0, 0, w, h); for (let i = 0; i < 600; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(120,70,30,0.35)' : 'rgba(255,230,190,0.35)'; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } }, 2, 2);

export const M = {
  white: toon(0xfaf6ee), cream: toon(0xf3e6d0), wood: toon(0xd8aa78, { map: grain }), woodD: toon(0x9a6a44, { map: grain }),
  steelD: toon(0x7a808a), chrome: toon(0xe8ecf2), dark: toon(0x2e2a30), rubber: toon(0x3a3438), vinyl: toon(0x7ac4c0),
  cork: toon(0xffffff, { map: corkT }), paper: toon(0xf6eedc), plant: toon(0x6aa86a), pot: toon(0xc8704a), brass: toon(0xe0b050),
  glass: new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.32, depthWrite: false }),
  blood: basic(0x6a0008), bloodW: basic(0x8a0010),
};
export const felt = (c) => toon(c, { map: feltT });
export const TIER = { sp: 0xffd860, joy: 0xff8ab0, soul: 0x8a1020 };

// a poster painted onto a canvas
export function posterTex(lines, face = 'smile', bg = '#fff6e8', fg = '#e0607a') {
  return canvasTex(256, 360, (c, w) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, 360);
    c.strokeStyle = fg; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, 340);
    c.fillStyle = fg; c.textAlign = 'center'; c.font = 'bold 34px Fredoka, sans-serif';
    lines.forEach((l, i) => c.fillText(l, w / 2, 70 + i * 40));
    const cx = w / 2, cy = 250;
    c.fillStyle = '#ffd860'; c.beginPath(); c.arc(cx, cy, 70, 0, 7); c.fill();
    c.fillStyle = '#4a3a30'; c.beginPath(); c.arc(cx - 24, cy - 16, 8, 0, 7); c.arc(cx + 24, cy - 16, 8, 0, 7); c.fill();
    c.strokeStyle = '#4a3a30'; c.lineWidth = 7; c.beginPath();
    if (face === 'smile') c.arc(cx, cy + 6, 34, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (face === 'flat') { c.moveTo(cx - 30, cy + 26); c.lineTo(cx + 30, cy + 26); }
    else if (face === 'sad') c.arc(cx, cy + 60, 34, 1.2 * Math.PI, 1.8 * Math.PI);
    c.stroke();
    if (face === 'wide') { c.fillStyle = '#5a0008'; c.beginPath(); c.ellipse(cx, cy + 28, 44, 22, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(cx - 38 + i * 9, cy + 12); c.lineTo(cx - 34 + i * 9, cy + 24); c.lineTo(cx - 30 + i * 9, cy + 12); c.fill(); } c.fillStyle = '#8a0010'; c.fillRect(cx - 26, cy - 8, 4, 30); c.fillRect(cx + 22, cy - 8, 4, 22); }
  });
}

// ------------------------------------------------ the things lying about
export function itemModel(kind) {
  const g = new THREE.Group();
  if (kind === 'flower') {
    add(g, cyl(0.012, 0.012, 0.3, 5), toon(0x5a9a5a), 0, 0.15, 0);
    const col = [0xff8ab0, 0xffd860, 0xb8a0ff, 0xffffff][Math.floor(rnd() * 4)];
    for (let i = 0; i < 6; i++) { const p = add(g, sph(0.045, 8, 6), toon(col), Math.cos(i) * 0.05, 0.32, Math.sin(i) * 0.05); p.scale.y = 0.4; }
    add(g, sph(0.03, 8, 6), toon(0xffc040), 0, 0.33, 0);
    const l = add(g, sph(0.04, 6, 4), toon(0x5a9a5a), 0.03, 0.12, 0); l.scale.set(1, 0.3, 0.5);
  } else if (kind === 'toy') {
    const m = felt([0xc89060, 0xf2b8c6, 0x9ac8e8][Math.floor(rnd() * 3)]);
    add(g, sph(0.11, 12, 10), m, 0, 0.13, 0).scale.y = 1.1;
    add(g, sph(0.085, 12, 10), m, 0, 0.3, 0);
    for (const s of [-1, 1]) { add(g, sph(0.035, 8, 6), m, s * 0.06, 0.38, 0); add(g, sph(0.04, 8, 6), m, s * 0.11, 0.15, 0.02); add(g, sph(0.045, 8, 6), m, s * 0.06, 0.04, 0.05); add(g, sph(0.012, 6, 4), basic(0x1a1010), s * 0.03, 0.32, 0.075); }
    add(g, sph(0.025, 8, 6), toon(0xf6e0d0), 0, 0.29, 0.08);
  } else if (kind === 'shroom') {
    for (const [x, z, s] of [[0, 0, 1], [0.08, 0.05, 0.6]]) {
      add(g, cyl(0.03 * s, 0.045 * s, 0.18 * s, 7), toon(0xf4ead8), x, 0.09 * s, z);
      add(g, new THREE.SphereGeometry(0.12 * s, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), basic(0x9fe8ff), x, 0.17 * s, z);
    }
    add(g, sph(0.22, 10, 8), glow(0x9fe8ff, 0.14), 0, 0.2, 0);
  } else if (kind === 'musicbox') {
    add(g, box(0.22, 0.14, 0.16), M.woodD, 0, 0.07, 0);
    add(g, box(0.23, 0.03, 0.17), M.brass, 0, 0.155, 0);
    add(g, cyl(0.005, 0.005, 0.08, 4), M.brass, 0.13, 0.08, 0).rotation.z = Math.PI / 2;
    add(g, sph(0.26, 10, 8), glow(0xffe080, 0.12), 0, 0.12, 0);
  }
  return g;
}

// ------------------------------------------------ the map: solid boxes, and a walking grid made from them
const GX0 = -32, GZ0 = -18, GS = 0.5, GW = 128, GH = 128;

export class World {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.5 : 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.06, 140); this.camera.rotation.order = 'YXZ';
    this.player = { x: 4.2, z: -3.4, yaw: Math.PI * 0.62, pitch: -0.05, bob: 0 };
    this.time = 0; this.bright = false; this.act = 1;
    this.raycaster = new THREE.Raycaster();
    this.resize();
  }
  resize() { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  // build (or rebuild, after moving town) everything
  build(town = 0) {
    if (this.scene) this.scene.traverse((o) => o.geometry?.dispose());
    this.scene = new THREE.Scene(); this.scene.add(this.camera);
    this.town = town; this.solids = []; this.pickables = []; this.items = []; this.particles = []; this.fields = {};
    this.pal = [
      { ground: 0xf2f4fa, sky: 0xbfdcf2, leaf: 0x3a6a5a, snow: true, fogC: 0xd8e6f2, house: [0xf6c4cc, 0xbfe6d6, 0xf6e3a8, 0xc8d8f6] },
      { ground: 0x9aa86a, sky: 0xf2d8b8, leaf: 0xd8803a, snow: false, fogC: 0xe8d0b0, house: [0xe8b890, 0xd8c8a0, 0xc8a8a0, 0xb8c8a8] },
      { ground: 0x6a7a6a, sky: 0x9aa4ac, leaf: 0x4a5a4a, snow: false, fogC: 0x8a949a, house: [0xa8a49a, 0x9aa0a4, 0xb0a090, 0x8a9490] },
      { ground: 0x8a8070, sky: 0x6a6460, leaf: 0x3a3a30, snow: false, fogC: 0x5a5450, house: [0x8a8078, 0x7a7470, 0x908070, 0x706a68] },
    ][Math.min(town, 3)];
    this.hemi = new THREE.HemisphereLight(0xfff4e8, 0x8a7a6a, 0.85); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0dd, 0.9); this.sun.position.set(10, 20, 6); this.scene.add(this.sun);
    this.scene.background = new THREE.Color(this.pal.sky);
    this.scene.fog = new THREE.Fog(this.pal.fogC, 30, 75);
    this.buildClinic();
    this.buildTown();
    this.buildGrid();
  }

  solid(x0, z0, x1, z1) { this.solids.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); }
  pickable(o, info) { o.userData.pick = info; this.pickables.push(o); return o; }

  // ------------------------------------------------ the clinic
  buildClinic() {
    const g = this.clinic = new THREE.Group(); this.scene.add(g);
    const H = 3, T = 0.3;
    const wallM = toon(0xfff2e4), wallT = toon(0xeaf6f2), lowM = toon(0xbfe6d6), outM = toon(0xf6eee6, { map: brick });
    this.wallMats = { wallM, wallT, lowM };
    // walls: a box each (and a solid each), with a coloured band a little proud of both faces
    const wall = (x0, z0, x1, z1, inner = wallM) => {
      const w = Math.abs(x1 - x0) || T, d = Math.abs(z1 - z0) || T, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      add(g, box(w, H, d), inner, cx, H / 2, cz);
      add(g, box(w === T ? T + 0.04 : w, 1.0, d === T ? T + 0.04 : d), lowM, cx, 0.5, cz);
      this.solid(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2);
    };
    wall(-8, 0, -1, 0); wall(1, 0, 8, 0);
    wall(-8.15, -16, 8.15, -16); wall(-8, -15.85, -8, -0.15); wall(8, -15.85, 8, -0.15);
    wall(-7.85, -6, -1.2, -6, wallT); wall(1.2, -6, 7.85, -6, wallT);
    add(g, box(2, H - 2.4, T), wallM, 0, 2.4 + (H - 2.4) / 2, 0);
    add(g, box(2.4, H - 2.4, T), wallT, 0, 2.4 + (H - 2.4) / 2, -6);
    // brick skin outside, set just off the outer faces, with a gap for the door
    const skin = (w, d, x, z, h = H + 0.3, y = (H + 0.3) / 2) => add(g, box(w, h, d), outM, x, y, z);
    skin(7.2, 0.04, -4.6, 0.19); skin(7.2, 0.04, 4.6, 0.19); skin(2.0, 0.04, 0, 0.19, H + 0.3 - 2.4, 2.4 + (H + 0.3 - 2.4) / 2);
    skin(16.5, 0.04, 0, -16.19); skin(0.04, 16.5, -8.19, -8); skin(0.04, 16.5, 8.19, -8);
    // roof, with a lip
    add(g, box(16.8, 0.3, 16.8), toon(0x8a6a6a), 0, H + 0.25, -8);
    add(g, box(17.2, 0.12, 17.2), toon(0xe0607a), 0, H + 0.46, -8);
    // floors and ceiling
    add(g, box(15.7, 0.04, 5.7), toon(0xffffff, { map: tiles('#fff0e0', '#bfe6d6', 6) }), 0, 0.02, -3).material.map.repeat.set(3, 1);
    add(g, box(15.7, 0.04, 9.7), toon(0xffffff, { map: tiles('#ffffff', '#e4eef0', 8) }), 0, 0.02, -11).material.map.repeat.set(2, 1.2);
    add(g, box(2.4, 0.04, 0.3), toon(0xe8e0d0), 0, 0.02, -6);
    add(g, box(2, 0.04, 0.34), toon(0xe8e0d0), 0, 0.02, 0);
    add(g, box(15.7, 0.1, 15.7), toon(0xfffaf4), 0, H + 0.05, -8);
    // ceiling lights
    this.ceilLights = [];
    for (const [x, z] of [[-4, -3], [4, -3], [-4, -9], [4, -9], [-4, -13.5], [4, -13.5], [0, -11]]) {
      const panel = add(g, box(1.2, 0.04, 0.6), basic(0xfffdf0), x, H - 0.02, z);
      const l = new THREE.PointLight(0xfff4e0, 3, 9, 1.4); l.position.set(x, H - 0.4, z); g.add(l);
      this.ceilLights.push({ panel, l });
    }
    // the sign over the door, and a little porch roof
    const sign = canvasTex(512, 128, (c, w) => { c.fillStyle = '#fff6e8'; c.fillRect(0, 0, w, 128); c.fillStyle = '#e0607a'; c.font = 'bold 60px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('Bright Side Clinic', w / 2, 82); c.fillStyle = '#ffd860'; c.beginPath(); c.arc(34, 64, 22, 0, 7); c.arc(w - 34, 64, 22, 0, 7); c.fill(); });
    this.signTex = sign;
    add(g, box(4.4, 0.9, 0.12), toon(0xffffff, { map: sign }), 0, 3.65, 0.3);
    add(g, box(3.2, 0.08, 1.2), toon(0xe0607a), 0, 2.7, 0.85);
    for (const s of [-1, 1]) add(g, cyl(0.05, 0.05, 2.66, 8), M.white, s * 1.45, 1.33, 1.35);
    this.porchLight = new THREE.PointLight(0xffe0a0, 0, 7, 1.5); this.porchLight.position.set(0, 2.5, 1.0); g.add(this.porchLight);
    this.buildReception(g);
    this.buildTreatment(g);
  }

  buildReception(g) {
    // desk: an L of counter with a computer, a bell, a plant
    const pinkM = toon(0xf6c4cc);
    add(g, box(2.7, 1.05, 0.6), pinkM, 6.35, 0.525, -1.85);
    add(g, box(2.8, 0.06, 0.7), M.wood, 6.35, 1.08, -1.85);
    add(g, box(0.6, 1.05, 2.0), pinkM, 5.3, 0.525, -3.15);
    add(g, box(0.7, 0.06, 2.1), M.wood, 5.3, 1.08, -3.15);
    add(g, box(0.5, 0.36, 0.4), toon(0xe8e0d0), 6.6, 1.29, -2.5);
    this.screen = add(g, box(0.36, 0.24, 0.01), basic(0x7ad8c0), 6.6, 1.31, -2.295);
    add(g, sph(0.05, 10, 8), M.brass, 5.7, 1.14, -1.75).scale.y = 0.6;
    add(g, cyl(0.1, 0.08, 0.16, 12), M.pot, 7.4, 1.19, -1.8);
    for (let k = 0; k < 6; k++) add(g, sph(0.07, 8, 6), M.plant, 7.4 + Math.cos(k) * 0.06, 1.35 + (k % 2) * 0.05, -1.8 + Math.sin(k) * 0.06).scale.y = 1.4;
    add(g, box(0.5, 0.06, 0.5), M.dark, 6.6, 0.5, -3.3); add(g, cyl(0.03, 0.03, 0.45, 6), M.steelD, 6.6, 0.24, -3.3);
    this.solid(5.0, -4.2, 7.85, -1.5);
    // waiting chairs: ten seats
    this.seats = [];
    const seat = (x, z, yaw) => {
      const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = yaw; g.add(c);
      add(c, box(0.5, 0.08, 0.48), M.vinyl, 0, 0.46, 0); add(c, box(0.5, 0.5, 0.07), M.vinyl, 0, 0.75, -0.22);
      for (const sx of [-0.22, 0.22]) for (const sz of [-0.2, 0.2]) add(c, cyl(0.018, 0.018, 0.44, 6), M.chrome, sx, 0.22, sz);
      this.seats.push({ x, z, yaw, taken: null, g: c, front: { x: x + Math.sin(yaw) * 0.7, z: z + Math.cos(yaw) * 0.7 } });
    };
    for (let k = 0; k < 4; k++) seat(-7.45, -4.6 + k * 0.62, Math.PI / 2);
    for (let k = 0; k < 4; k++) seat(-6.6 + k * 0.62, -5.5, 0);
    seat(-6.6, -0.55, Math.PI); seat(-5.98, -0.55, Math.PI);
    this.solid(-7.85, -5.0, -7.15, -2.4); this.solid(-6.95, -5.85, -4.6, -5.2); this.solid(-6.95, -0.15, -5.65, -0.85);
    // a little table with magazines, a rug, a water cooler, plants
    add(g, box(1.0, 0.05, 0.6), M.wood, -5.2, 0.42, -3.2); for (const sx of [-0.45, 0.45]) for (const sz of [-0.25, 0.25]) add(g, cyl(0.02, 0.02, 0.4, 6), M.woodD, -5.2 + sx, 0.2, -3.2 + sz);
    for (let k = 0; k < 3; k++) add(g, box(0.22, 0.008, 0.3), toon([0xe0607a, 0x7ac4c0, 0xffd860][k]), -5.4 + k * 0.18, 0.449 + k * 0.009, -3.2, k * 0.4);
    this.solid(-5.75, -3.55, -4.65, -2.85);
    add(g, cyl(1.2, 1.2, 0.01, 32), toon(0xf6c4cc), -4.6, 0.045, -2.8).scale.z = 0.6;
    const wc = new THREE.Group(); wc.position.set(2.2, 0, -0.6); g.add(wc);
    add(wc, box(0.36, 1.0, 0.36), M.white, 0, 0.5, 0); add(wc, cyl(0.15, 0.15, 0.4, 14), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.6 }), 0, 1.2, 0); add(wc, box(0.08, 0.06, 0.06), M.steelD, 0, 0.8, 0.2);
    this.solid(1.95, -0.85, 2.45, -0.3);
    this.plants = [];
    for (const [x, z] of [[-7.4, -1.4], [7.4, -5.4], [-1.6, -5.5]]) {
      const pg = new THREE.Group(); pg.position.set(x, 0, z); g.add(pg);
      add(pg, cyl(0.22, 0.17, 0.4, 12), M.pot, 0, 0.2, 0);
      for (let k = 0; k < 9; k++) { const l = add(pg, sph(0.12, 8, 6), M.plant, Math.cos(k * 1.7) * 0.12, 0.6 + (k % 3) * 0.15, Math.sin(k * 1.7) * 0.12); l.scale.set(0.8, 1.6, 0.8); l.rotation.z = Math.cos(k) * 0.4; }
      this.plants.push(pg);
      this.solid(x - 0.25, z - 0.25, x + 0.25, z + 0.25);
    }
    // posters: cheerful, for now
    this.posters = [];
    const poster = (x, z, yaw) => { const p = add(g, new THREE.PlaneGeometry(0.7, 1.0), toon(0xffffff), x, 1.75, z, yaw); this.posters.push(p); };
    poster(-3.2, -0.17, Math.PI); poster(-7.83, -3.4, Math.PI / 2); poster(7.83, -5.0, -Math.PI / 2); poster(-7.83, -10, Math.PI / 2); poster(7.83, -10, -Math.PI / 2);
    // the clinic plan: a corkboard on the inner wall
    const board = new THREE.Group(); board.position.set(5.0, 1.65, -5.82); g.add(board);
    add(board, box(2.6, 1.4, 0.04), M.cork, 0, 0, 0);
    for (const s of [-1, 1]) { add(board, box(2.72, 0.07, 0.07), M.woodD, 0, s * 0.735, 0.015); add(board, box(0.07, 1.4, 0.07), M.woodD, s * 1.335, 0, 0.015); }
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) { if ((r * 5 + c) % 4 === 3) continue; const n = add(board, box(0.3, 0.26, 0.004), [M.paper, toon(0xffd0dc), toon(0xd0f0d8), toon(0xfff0b0)][(r + c) % 4], -0.95 + c * 0.48, 0.42 - r * 0.42, 0.022); n.rotation.z = (rnd() - 0.5) * 0.15; add(board, sph(0.018, 8, 6), toon(0xd83040), -0.95 + c * 0.48, 0.52 - r * 0.42, 0.035); }
    this.pickable(board, { type: 'board' });
    // the clock: real time
    this.clockCanvas = hasDoc ? document.createElement('canvas') : null;
    if (this.clockCanvas) this.clockCanvas.width = this.clockCanvas.height = 128;
    this.clockTex = this.clockCanvas ? new THREE.CanvasTexture(this.clockCanvas) : null;
    const ck = new THREE.Group(); ck.position.set(-5.4, 2.3, -0.15); ck.rotation.y = Math.PI; g.add(ck);
    add(ck, cyl(0.3, 0.3, 0.06, 28), M.white, 0, 0, 0.03).rotation.x = Math.PI / 2;
    const face = add(ck, new THREE.CircleGeometry(0.26, 28), new THREE.MeshBasicMaterial({ map: this.clockTex }), 0, 0, 0.07);
    add(ck, new THREE.TorusGeometry(0.28, 0.025, 6, 28), toon(0xe0607a), 0, 0, 0.07);
    this.pickable(face, { type: 'clock' }); this.drawClock();
    // the chute and the big jar (they appear when bought)
    this.chute = new THREE.Group(); this.chute.position.set(2.3, 0, -5.4); g.add(this.chute);
    add(this.chute, cyl(0.35, 0.18, 0.5, 16, true), toon(0xe0b050, { side: THREE.DoubleSide }), 0, 1.2, 0);
    add(this.chute, cyl(0.17, 0.17, 0.95, 14), toon(0xe0b050), 0, 0.48, 0);
    add(this.chute, new THREE.TorusGeometry(0.35, 0.03, 6, 20), M.brass, 0, 1.45, 0).rotation.x = Math.PI / 2;
    add(this.chute, cyl(0.18, 0.18, 0.02, 16), basic(0x2a2020), 0, 0.96, 0);
    this.pickable(this.chute, { type: 'chute' });
    this.reservoir = new THREE.Group(); this.reservoir.position.set(-2.4, 0, -5.35); g.add(this.reservoir);
    add(this.reservoir, cyl(0.4, 0.45, 0.2, 18), M.steelD, 0, 0.1, 0);
    add(this.reservoir, cyl(0.38, 0.38, 1.5, 18, true), M.glass, 0, 0.95, 0);
    this.resLiquid = add(this.reservoir, cyl(0.36, 0.36, 1, 18), basic(TIER.sp), 0, 0.2, 0); this.resLiquid.scale.y = 0.5; this.resLiquid.position.y = 0.45;
    add(this.reservoir, cyl(0.42, 0.4, 0.15, 18), M.steelD, 0, 1.775, 0);
    for (const s of [-1, 1]) add(this.reservoir, cyl(0.04, 0.04, 1.15, 8), toon(0xc87a40), s * 0.22, 2.42, -0.15);
    this.solid(-2.85, -5.85, -1.95, -4.9); this.solid(1.9, -5.85, 2.7, -5.0);
    this.reservoir.visible = this.chute.visible = false;
    // the donation box, outside by the door
    const db = this.donation = new THREE.Group(); db.position.set(2.2, 0, 1.0); g.add(db);
    add(db, box(0.6, 0.7, 0.5), toon(0xffd860), 0, 0.35, 0); add(db, box(0.64, 0.05, 0.54), toon(0xe0607a), 0, 0.725, 0);
    add(db, box(0.3, 0.04, 0.02), M.dark, 0, 0.6, 0.26);
    const dt = canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#ffd860'; c.fillRect(0, 0, w, h); c.fillStyle = '#e0607a'; c.font = 'bold 22px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('Donations', w / 2, 26); c.fillText('thank you!', w / 2, 52); });
    add(db, new THREE.PlaneGeometry(0.5, 0.25), toon(0xffffff, { map: dt }), 0, 0.38, 0.256);
    this.boxPile = new THREE.Group(); this.boxPile.position.y = 0.75; db.add(this.boxPile);
    this.pickable(db, { type: 'donation' }); this.solid(1.85, 0.7, 2.55, 1.3);
  }

  buildTreatment(g) {
    // six extraction chairs, three on each side
    this.machines = [];
    const slots = [[-6.3, -8.4, 1], [6.3, -8.4, -1], [-6.3, -11.2, 1], [6.3, -11.2, -1], [-6.3, -14.0, 1], [6.3, -14.0, -1]];
    slots.forEach(([x, z, f], i) => this.machines.push(this.buildChair(g, x, z, f, i)));
    // the test chair, at the back
    const tc = this.testChair = new THREE.Group(); tc.position.set(-2.4, 0, -15.0); g.add(tc);
    this.chairModel(tc, toon(0xffd860));
    const halo = add(tc, new THREE.TorusGeometry(0.2, 0.03, 6, 18), M.chrome, 0, 1.55, -0.2); halo.rotation.x = Math.PI / 2;
    add(tc, cyl(0.03, 0.03, 0.5, 6), M.chrome, 0, 1.3, -0.4);
    this.testLight = add(tc, sph(0.05, 8, 6), basic(0x7ad87a), 0.42, 1.0, 0.25);
    this.pickable(tc, { type: 'test' }); this.solid(-2.9, -15.6, -1.9, -14.4); tc.visible = false;
    // the old boiler
    const fu = this.furnace = new THREE.Group(); fu.position.set(2.6, 0, -15.2); g.add(fu);
    add(fu, box(1.5, 1.7, 1.1), toon(0x5a5258), 0, 0.85, 0);
    add(fu, cyl(0.18, 0.18, 1.3, 10), toon(0x5a5258), 0.4, 2.35, -0.2);
    this.furnaceMouth = add(fu, box(0.7, 0.5, 0.04), basic(0x2a0a04), 0, 0.6, 0.57);
    add(fu, box(0.8, 0.06, 0.06), M.steelD, 0, 0.9, 0.58);
    this.furnaceLight = new THREE.PointLight(0xff6020, 0, 5, 1.6); this.furnaceLight.position.set(0, 0.7, 1.1); fu.add(this.furnaceLight);
    this.pickable(fu, { type: 'furnace' }); this.solid(1.8, -15.85, 3.4, -14.6); fu.visible = false;
    // a hatch in the floor
    this.hatch = new THREE.Group(); this.hatch.position.set(0, 0.055, -11.5); g.add(this.hatch);
    for (let k = 0; k < 4; k++) add(this.hatch, box(0.29, 0.03, 1.2), M.woodD, -0.45 + k * 0.3, 0, 0);
    add(this.hatch, new THREE.TorusGeometry(0.06, 0.012, 6, 14), M.steelD, 0.3, 0.025, 0).rotation.x = Math.PI / 2;
    this.hatch.visible = false;
    // cabinets, a sink, a trolley
    for (let k = 0; k < 3; k++) { add(g, box(0.9, 1.0, 0.55), M.white, -6.9 + k * 0.92, 0.5, -15.5); add(g, box(0.5, 0.04, 0.03), M.steelD, -6.9 + k * 0.92, 0.85, -15.21); }
    add(g, box(2.9, 0.05, 0.62), toon(0xbfe6d6), -6.0, 1.025, -15.5);
    this.solid(-7.85, -15.85, -4.5, -15.2);
    add(g, box(0.72, 0.8, 0.52), M.white, 6.9, 0.4, -15.5); add(g, box(0.7, 0.18, 0.5), M.chrome, 6.9, 0.89, -15.5); add(g, cyl(0.015, 0.015, 0.3, 6), M.chrome, 6.9, 1.13, -15.66);
    this.solid(6.5, -15.85, 7.3, -15.2);
    const tr = new THREE.Group(); tr.position.set(0, 0, -8.0); g.add(tr);
    add(tr, box(0.7, 0.03, 0.45), M.chrome, 0, 0.85, 0); add(tr, box(0.7, 0.03, 0.45), M.chrome, 0, 0.35, 0);
    for (const sx of [-0.32, 0.32]) for (const sz of [-0.2, 0.2]) add(tr, cyl(0.012, 0.012, 0.85, 6), M.chrome, sx, 0.425, sz);
    this.vials = [];
    for (let k = 0; k < 4; k++) this.vials.push(add(tr, cyl(0.025, 0.025, 0.1, 8), basic([0xffd860, 0x9fd8ff, 0xff8ab0, 0xffffff][k]), -0.24 + k * 0.16, 0.915, 0));
    this.solid(-0.4, -8.3, 0.4, -7.7);
    // decals: added as things get worse
    this.gore = new THREE.Group(); g.add(this.gore); this.goreN = 0;
  }

  // a padded chair with a headrest
  chairModel(c, vinyl) {
    add(c, cyl(0.25, 0.32, 0.12, 14), M.steelD, 0, 0.06, 0);
    add(c, cyl(0.07, 0.07, 0.38, 10), M.chrome, 0, 0.31, 0);
    add(c, box(0.62, 0.12, 0.6), vinyl, 0, 0.56, 0);
    const back = add(c, box(0.62, 0.85, 0.12), vinyl, 0, 1.0, -0.34); back.rotation.x = -0.18;
    add(c, box(0.62, 0.1, 0.5), vinyl, 0, 0.42, 0.5).rotation.x = 0.6;
    for (const s of [-1, 1]) { add(c, box(0.08, 0.06, 0.5), vinyl, s * 0.36, 0.78, 0.02); add(c, cyl(0.02, 0.02, 0.18, 6), M.chrome, s * 0.36, 0.68, 0.2); }
    add(c, box(0.26, 0.16, 0.08), vinyl, 0, 1.5, -0.46).rotation.x = -0.18;
  }
  buildChair(g, x, z, f, i) {
    // f = +1: against the left wall facing +x; -1: against the right wall facing -x
    const st = new THREE.Group(); st.position.set(x, 0, z); st.rotation.y = f * Math.PI / 2; g.add(st);
    const vinyl = toon(0x7ac4c0); this.chairModel(st, vinyl);
    // the stand and the dome that comes down over the head
    add(st, cyl(0.04, 0.04, 2.0, 8), M.chrome, -0.5, 1.0, -0.55);
    add(st, box(0.06, 0.06, 0.6), M.chrome, -0.5, 2.0, -0.27);
    add(st, box(0.36, 0.06, 0.06), M.chrome, -0.32, 2.0, 0.0);
    const dome = new THREE.Group(); dome.position.set(-0.08, 1.95, 0.0); st.add(dome);
    add(dome, new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.chrome, 0, -0.02, 0);
    add(dome, new THREE.TorusGeometry(0.22, 0.025, 6, 20), toon(0xe0607a), 0, -0.02, 0).rotation.x = Math.PI / 2;
    const bulbs = [];
    for (let k = 0; k < 5; k++) bulbs.push(add(dome, sph(0.024, 6, 4), basic(0x888888), Math.cos(k * 1.25) * 0.17, 0.08, Math.sin(k * 1.25) * 0.17));
    // the tank beside it, with a coloured liquid that rises
    const tank = new THREE.Group(); tank.position.set(0.15, 0, -1.0); st.add(tank);
    add(tank, cyl(0.32, 0.36, 0.18, 16), M.steelD, 0, 0.09, 0);
    add(tank, cyl(0.28, 0.28, 1.3, 16, true), M.glass, 0, 0.83, 0);
    const liquid = add(tank, cyl(0.26, 0.26, 1, 16), basic(TIER.sp), 0, 0.19, 0); liquid.scale.y = 0.001;
    add(tank, cyl(0.32, 0.3, 0.12, 16), M.steelD, 0, 1.54, 0);
    const tube = add(st, new THREE.TorusGeometry(0.45, 0.03, 6, 14, Math.PI * 0.75), toon(0xc8e8f0), 0.0, 1.75, -0.55); tube.rotation.set(0, Math.PI / 2, Math.PI * 0.1);
    // a little control box with a light and a dial
    add(st, box(0.3, 0.4, 0.2), M.white, 0.6, 0.95, -0.85);
    const lamp = add(st, sph(0.04, 8, 6), basic(0x444444), 0.6, 1.2, -0.74);
    const dial = add(st, cyl(0.05, 0.05, 0.02, 12), toon(0xe0607a), 0.6, 0.95, -0.74); dial.rotation.x = Math.PI / 2;
    // the thing being worked on sits on the seat
    const seatSpot = new THREE.Group(); seatSpot.position.set(0, 0.62, 0.05); st.add(seatSpot);
    // straps, for later
    const straps = new THREE.Group(); st.add(straps); straps.visible = false;
    for (const [y, zz] of [[0.83, 0.02], [0.66, 0.42]]) add(straps, box(0.68, 0.04, 0.08), toon(0x5a3a2a), 0, y, zz);
    this.pickable(st, { type: 'machine', i });
    this.solid(x - 0.55, z - 0.5, x + 0.55, z + 0.5);
    this.solid(x - f * 1.0 - 0.38, z - 0.5, x - f * 1.0 + 0.38, z + 0.38);
    return { g: st, x, z, f, liquid, lamp, dial, dome, bulbs, seatSpot, straps, vinyl, front: { x: x + f * 1.15, z }, sit: { x: x + f * 0.02, z, yaw: f * Math.PI / 2 }, shown: null, active: false };
  }

  // ------------------------------------------------ the town
  buildTown() {
    const g = this.townG = new THREE.Group(); this.scene.add(g);
    const P = this.pal;
    add(g, box(70, 0.2, 70), toon(P.ground), 0, -0.1, 14);
    const asphalt = toon(0x6a6a72), pave = toon(0xd8d4cc);
    add(g, box(64, 0.03, 4), asphalt, 0, 0.015, 10);
    add(g, box(4, 0.03, 34), asphalt, 0, 0.015, 29);
    for (let x = -30; x < 30; x += 3) if (Math.abs(x + 0.75) > 2.5) add(g, box(1.4, 0.006, 0.15), M.white, x + 0.75, 0.033, 10);
    add(g, box(64, 0.12, 2), pave, 0, 0.06, 7);
    add(g, box(29, 0.12, 2), pave, -16.5, 0.06, 13); add(g, box(29, 0.12, 2), pave, 16.5, 0.06, 13);
    add(g, box(2, 0.08, 5.6), toon(0xe8dcc8), 0, 0.04, 3.2);
    this.houses = [];
    for (const [hx, i] of [[-22, 0], [-12, 1], [8, 2], [18, 3]]) this.houses.push(this.buildHouse(g, hx, 18.5, P.house[i]));
    const trunk = toon(0x7a5a3a), leaf = toon(P.leaf);
    this.leafMat = leaf;
    const tree = (x, z, s = 1) => {
      const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s); g.add(t);
      add(t, cyl(0.15, 0.2, 1.2, 7), trunk, 0, 0.6, 0);
      for (let k = 0; k < 3; k++) { add(t, new THREE.ConeGeometry(1.3 - k * 0.32, 1.5, 8), leaf, 0, 1.6 + k * 0.75, 0); if (P.snow) add(t, new THREE.ConeGeometry(0.75 - k * 0.2, 0.5, 8), M.white, 0, 2.15 + k * 0.75, 0); }
      this.solid(x - 0.3 * s, z - 0.3 * s, x + 0.3 * s, z + 0.3 * s);
    };
    for (const [x, z] of [[-27, 2], [-22, 4.6], [-16, 2.2], [-12, 4.6], [26, 1.6], [12, 1.8], [-29, -6], [-14, -12], [14, -4], [24, -12], [-24, -14], [28, -2], [-12, -3], [20, -7]]) tree(x, z, 0.9 + rnd() * 0.4);
    for (let k = 0; k < 40; k++) { const x = -29 + rnd() * 58, z = 25 + rnd() * 17; if (Math.abs(x) < 3.5) continue; tree(x, z, 0.8 + rnd() * 0.6); }
    // a playground: swings, a slide, a sandpit
    const pg = new THREE.Group(); pg.position.set(20, 0, 3.6); g.add(pg);
    for (const s of [-1, 1]) for (const d of [-0.5, 0.5]) { const l = add(pg, cyl(0.05, 0.05, 2.3, 6), toon(0xe0607a), s * 1.15, 1.1, d * 0.6); l.rotation.x = d * 0.5; }
    add(pg, cyl(0.05, 0.05, 2.4, 6), toon(0xe0607a), 0, 2.2, 0).rotation.z = Math.PI / 2;
    this.swings = [];
    for (const s of [-0.5, 0.5]) { const sw = new THREE.Group(); sw.position.set(s, 2.2, 0); pg.add(sw); for (const r of [-0.18, 0.18]) add(sw, cyl(0.008, 0.008, 1.6, 4), M.steelD, r, -0.8, 0); add(sw, box(0.45, 0.05, 0.2), toon(0xffd860), 0, -1.6, 0); this.swings.push(sw); }
    this.solid(18.7, 3.2, 21.3, 4.0);
    const sl = new THREE.Group(); sl.position.set(25.5, 0, 3.6); g.add(sl);
    add(sl, box(0.8, 1.6, 0.8), toon(0x7ac4c0), 0, 0.8, -0.8); const ramp = add(sl, box(0.6, 0.06, 2.4), toon(0xffd860), 0, 0.85, 0.55); ramp.rotation.x = 0.62;
    this.solid(25.0, 2.3, 26.0, 4.8);
    add(g, box(3, 0.15, 2), toon(0xe8d8a8), 14.5, 0.075, 3.8);
    // benches and lamp posts
    for (const x of [-20, -8, 12]) { const b = new THREE.Group(); b.position.set(x, 0, 5.4); g.add(b); add(b, box(1.6, 0.06, 0.45), M.wood, 0, 0.45, 0); add(b, box(1.6, 0.4, 0.05), M.wood, 0, 0.7, -0.22); for (const s of [-0.7, 0.7]) add(b, box(0.06, 0.45, 0.4), M.dark, s, 0.225, 0); this.solid(x - 0.8, 5.15, x + 0.8, 5.65); }
    this.lamps = [];
    for (let x = -28; x <= 28; x += 8) for (const z of [7.9, 12.1]) {
      const lp = new THREE.Group(); lp.position.set(x, 0, z); g.add(lp);
      add(lp, cyl(0.06, 0.08, 3.2, 8), M.dark, 0, 1.6, 0);
      const bulb = add(lp, sph(0.18, 10, 8), basic(0xfff0c0), 0, 3.3, 0);
      add(lp, new THREE.ConeGeometry(0.3, 0.25, 10), M.dark, 0, 3.52, 0);
      const light = new THREE.PointLight(0xffe0a0, 0, 10, 1.4); light.position.y = 3.1; lp.add(light);
      const flyer = add(lp, new THREE.PlaneGeometry(0.4, 0.55), toon(0xffffff), 0, 1.5, z > 10 ? -0.085 : 0.085, z > 10 ? Math.PI : 0); flyer.visible = false;
      this.lamps.push({ lp, bulb, light, flyer, broken: false });
      this.solid(x - 0.12, z - 0.12, x + 0.12, z + 0.12);
    }
    // fences all round, and the road out of town
    const fm = toon(0xf6efe2);
    const fence = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 1.2), ang = Math.atan2(x1 - x0, z1 - z0);
      for (let k = 0; k <= n; k++) add(g, box(0.1, 1.0, 0.1), fm, x0 + (x1 - x0) * k / n, 0.5, z0 + (z1 - z0) * k / n);
      for (const y of [0.4, 0.8]) add(g, box(0.05, 0.08, len), fm, (x0 + x1) / 2, y, (z0 + z1) / 2, ang);
      this.solid(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1);
    };
    fence(-31, -17, -31, 45); fence(31, -17, 31, 45); fence(-31, -17, 31, -17); fence(-31, 45, -2.2, 45); fence(2.2, 45, 31, 45);
    this.townSign = add(g, box(1.6, 0.8, 0.06), toon(0xffffff), 3.4, 1.6, 40, Math.PI); add(g, cyl(0.04, 0.04, 1.6, 6), M.dark, 3.4, 0.8, 40.06);
    this.exit = [[-1.5, 44.5], [-0.5, 44.5], [0.5, 44.5], [1.5, 44.5]];
    // the moving van, for when it's time to go
    const van = this.van = new THREE.Group(); van.position.set(6, 0, 9.6); g.add(van);
    add(van, box(4.2, 1.9, 1.9), M.white, 0, 1.3, 0); add(van, box(1.3, 1.3, 1.9), toon(0xe0607a), 2.75, 1.0, 0);
    add(van, box(0.05, 0.6, 1.5), basic(0x9fc8e8), 3.42, 1.3, 0);
    for (const x of [-1.3, 1.3, 2.7]) for (const s of [-1, 1]) add(van, cyl(0.35, 0.35, 0.2, 14), M.rubber, x, 0.35, s * 0.95).rotation.x = Math.PI / 2;
    const vt = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#e0607a'; c.font = 'bold 32px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('Happy Movers', w / 2, 44); });
    add(van, new THREE.PlaneGeometry(2.6, 0.65), toon(0xffffff, { map: vt }), 0, 1.45, -0.96, Math.PI);
    this.pickable(van, { type: 'van' }); van.visible = false;
    // falling snow, in the first town
    if (P.snow) {
      const n = 600, pos = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) { pos[k * 3] = (rnd() - 0.5) * 40; pos[k * 3 + 1] = rnd() * 10; pos[k * 3 + 2] = (rnd() - 0.5) * 40; }
      this.snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.06 }));
      this.snow.frustumCulled = false; g.add(this.snow);
    } else this.snow = null;
    // where things turn up
    this.zones = {
      flower: [[-29, 1, -10, 5.6], [-28, 14.6, -3, 15.3], [3, 14.6, 26, 15.3], [10, 1, 13, 5.6]],
      toy: [[13, 1, 29, 5.8], [-26, 14.6, -3, 15.3], [3, 14.6, 22, 15.3]],
      shroom: [[-29, 24, -3, 43], [3, 24, 29, 43]],
      musicbox: [[-29, 1, 29, 5.6], [-29, 24, -3, 43], [3, 24, 29, 43]],
    };
    // where townsfolk stroll: a loop along the pavements
    this.walkLoop = [[-28, 7], [-10, 7], [-3, 7], [3, 7], [12, 7], [28, 7], [28, 13], [12, 13], [3, 13], [-3, 13], [-12, 13], [-28, 13]];
  }

  buildHouse(g, x, z, color) {
    const h = new THREE.Group(); h.position.set(x, 0, z); g.add(h);
    const W = 7, D = 6, Hh = 3.2;
    add(h, box(W, Hh, D), toon(color, { map: brick }), 0, Hh / 2, 0);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 4.95, 2.2, 4, 1), toon(0x8a4a4a)); roof.position.set(0, Hh + 1.1, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(1.04, 1, 0.9); h.add(roof);
    add(h, box(0.6, 1.4, 0.6), toon(0x9a5a4a), 1.8, Hh + 1.3, 0.8);
    add(h, box(1.1, 2.1, 0.08), toon(0x6a4a3a), 0, 1.05, -D / 2 - 0.04);
    add(h, sph(0.05, 8, 6), M.brass, 0.38, 1.0, -D / 2 - 0.12);
    add(h, box(1.6, 0.12, 0.9), toon(0xd8d4cc), 0, 0.06, -D / 2 - 0.45);
    const windows = [];
    for (const [wx, wy] of [[-2.2, 1.5], [2.2, 1.5], [-2.2, 2.6], [2.2, 2.6]]) {
      const w = add(h, box(1.0, 0.8, 0.06), basic(0x9fc8e8), wx, wy, -D / 2 - 0.03);
      add(h, box(1.12, 0.08, 0.12), M.white, wx, wy - 0.44, -D / 2 - 0.06);
      add(h, box(0.06, 0.8, 0.08), M.white, wx, wy, -D / 2 - 0.08);
      const boards = new THREE.Group(); boards.position.set(wx, wy, -D / 2 - 0.15); h.add(boards); boards.visible = false;
      for (const [r, y] of [[0.3, 0.15], [-0.25, -0.15]]) add(boards, box(1.3, 0.16, 0.04), toon(0x8a6a4a), 0, y, (r > 0 ? 0 : 0.045)).rotation.z = r;
      windows.push({ w, boards });
    }
    this.solid(x - W / 2, z - D / 2, x + W / 2, z + D / 2);
    return { h, windows };
  }

  // ------------------------------------------------ the walking grid
  buildGrid() {
    this.grid = new Uint8Array(GW * GH);
    const r = 0.3;
    for (const [x0, z0, x1, z1] of this.solids) {
      const i0 = Math.max(0, Math.floor((x0 - r - GX0) / GS)), i1 = Math.min(GW - 1, Math.floor((x1 + r - GX0) / GS));
      const j0 = Math.max(0, Math.floor((z0 - r - GZ0) / GS)), j1 = Math.min(GH - 1, Math.floor((z1 + r - GZ0) / GS));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) this.grid[i + j * GW] = 1;
    }
  }
  cell(x, z) { return [Math.max(0, Math.min(GW - 1, Math.floor((x - GX0) / GS))), Math.max(0, Math.min(GH - 1, Math.floor((z - GZ0) / GS)))]; }
  cellPos(i, j) { return [GX0 + (i + 0.5) * GS, GZ0 + (j + 0.5) * GS]; }
  bfs(goals) {
    const d = new Int16Array(GW * GH).fill(-1), q = new Int32Array(GW * GH); let h = 0, t = 0;
    for (const [x, z] of goals) {
      // goals can sit inside furniture: start from the nearest open cell
      let [i, j] = this.cell(x, z);
      if (this.grid[i + j * GW]) { let best = null, bd = 1e9; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH || this.grid[ni + nj * GW]) continue; const dd = a * a + b * b; if (dd < bd) { bd = dd; best = [ni, nj]; } } if (best) [i, j] = best; }
      const k = i + j * GW; if (d[k] < 0) { d[k] = 0; q[t++] = k; }
    }
    while (h < t) {
      const k = q[h++], i = k % GW, j = (k / GW) | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
        const nk = ni + nj * GW; if (d[nk] >= 0 || this.grid[nk]) continue;
        d[nk] = d[k] + 1; q[t++] = nk;
      }
    }
    return d;
  }
  field(name, goals) { return this.fields[name] || (this.fields[name] = this.bfs(goals)); }
  // which way to step to go downhill on a field
  downhill(f, x, z) {
    const [i, j] = this.cell(x, z), here = f[i + j * GW];
    let best = null, bd = here < 0 ? 1e9 : here;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
      const v = f[ni + nj * GW]; if (v < 0) continue;
      if (a && b && (this.grid[ni + j * GW] || this.grid[i + nj * GW])) continue;
      const vv = v + (a && b ? 0.4 : 0);
      if (vv < bd) { bd = vv; best = this.cellPos(ni, nj); }
    }
    return { here, next: best };
  }

  // ------------------------------------------------ moving you about
  free(x, z) {
    const r = 0.3;
    for (const [x0, z0, x1, z1] of this.solids) if (x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r) return false;
    return x > -30.7 && x < 30.7 && z > -16.7 && z < 44.7;
  }
  move(dt, ix, iy, speed) {
    const p = this.player, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = -fz, rz = fx;
    const mx = (fx * iy + rx * ix) * speed * dt, mz = (fz * iy + rz * ix) * speed * dt;
    if (!mx && !mz) return 0;
    if (this.free(p.x + mx, p.z + mz)) { p.x += mx; p.z += mz; } else if (this.free(p.x + mx, p.z)) p.x += mx; else if (this.free(p.x, p.z + mz)) p.z += mz;
    const m = Math.hypot(mx, mz); p.bob += m * 2.6; return m;
  }
  inside(x = this.player.x, z = this.player.z) { return x > -8 && x < 8 && z > -16 && z < 0.1; }

  // ------------------------------------------------ things to pick up
  spawnItem(kind) {
    const zs = this.zones[kind];
    for (let t = 0; t < 12; t++) {
      const [x0, z0, x1, z1] = zs[Math.floor(rnd() * zs.length)], x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (!this.free(x, z)) continue;
      const m = itemModel(kind); m.position.set(x, 0.05, z); m.rotation.y = rnd() * 6; this.townG.add(m);
      const it = { kind, x, z, m, ph: rnd() * 6 }; this.items.push(it); return it;
    }
    return null;
  }
  collectNear(r, max) {
    const p = this.player, out = [];
    for (const it of this.items) { if (out.length >= max) break; if (Math.hypot(it.x - p.x, it.z - p.z) < r) out.push(it); }
    for (const it of out) { this.townG.remove(it.m); this.items.splice(this.items.indexOf(it), 1); this.burst(it.x, 0.3, it.z, it.kind === 'shroom' ? 0x9fe8ff : 0xffe080, 8, 1.5); }
    return out;
  }

  pickAt(reach = 2.6) {
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera); this.raycaster.far = reach;
    const vis = this.pickables.filter((o) => { let p = o; while (p) { if (p.visible === false) return false; p = p.parent; } return true; });
    for (const h of this.raycaster.intersectObjects(vis, true)) { let o = h.object; while (o && !o.userData.pick) o = o.parent; if (o) return o.userData.pick; }
    return null;
  }

  // ------------------------------------------------ sparkle and worse
  burst(x, y, z, color, n = 12, speed = 2.4, size = 0.05) {
    const mat = basic(color), geo = box(size, size, size);
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); this.scene.add(m); this.particles.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed), life: 0.6 + Math.random() * 0.6 }); }
    while (this.particles.length > 500) this.scene.remove(this.particles.shift().m);
  }
  // a stain on the floor or a wall; each sits a hair above the last, so none flicker
  stain(x, z, s = 1, wallYaw = null) {
    const m = new THREE.Mesh(new THREE.CircleGeometry((0.12 + Math.random() * 0.14) * s, 12), Math.random() < 0.5 ? M.blood : M.bloodW);
    const k = (this.goreN++ % 60) * 0.0006;
    if (wallYaw !== null) { m.position.set(x, 0.3 + Math.random() * 1.8, z); m.rotation.y = wallYaw; m.translateZ(0.025 + k); }
    else { m.rotation.x = -Math.PI / 2; m.position.set(x, 0.045 + k, z); }
    this.gore.add(m);
    if (this.gore.children.length > 160) this.gore.remove(this.gore.children[0]);
  }

  drawClock() {
    if (!this.clockCanvas) return;
    const c = this.clockCanvas.getContext('2d'), d = new Date();
    c.fillStyle = '#fff8ee'; c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#e0607a'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.beginPath(); c.arc(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50, i % 3 ? 3 : 5, 0, 7); c.fill(); }
    const hand = (a, len, w) => { c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.sin(a) * len, 64 - Math.cos(a) * len); c.stroke(); };
    c.strokeStyle = '#4a3f45'; hand(((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2, 30, 7); hand(d.getMinutes() / 60 * Math.PI * 2, 44, 4);
    this.clockTex.needsUpdate = true;
  }

  // night, by the real clock; and gloom, by how far along you are
  setNight(n, act) {
    this.night = n; this.act = act;
    const grim = act >= 3;
    const sky = n ? (grim ? 0x0a0406 : 0x14182c) : grim ? 0x5a4a4a : act === 2 ? new THREE.Color(this.pal.sky).lerp(new THREE.Color(0x8a8a90), 0.4).getHex() : this.pal.sky;
    this.scene.background.set(sky); this.scene.fog.color.set(sky);
    this.scene.fog.near = grim ? 14 : 30; this.scene.fog.far = grim ? 50 : 75;
    this.sun.intensity = n ? 0.05 : grim ? 0.35 : 0.9;
    this.hemi.intensity = n ? 0.28 : grim ? 0.5 : 0.85;
    this.porchLight.intensity = n || grim ? 5 : 0;
    for (const L of this.lamps) { const on = n && !L.broken; L.light.intensity = on ? 6 : 0; L.bulb.material.color.set(on ? 0xfff0c0 : 0x6a6a6a); }
    for (const H of this.houses) for (const w of H.windows) w.w.material.color.set(w.boards.visible ? 0x2a2a30 : n ? 0xffd890 : 0x8ab0c8);
  }

  update(dt) {
    this.time += dt;
    const p = this.player, t = this.time;
    this.camera.position.set(p.x, 1.6 + Math.sin(p.bob) * 0.035, p.z);
    this.camera.rotation.set(p.pitch, p.yaw, this.camera.rotation.z * 0.85);
    for (const it of this.items) { it.m.position.y = 0.05 + Math.sin(t * 2 + it.ph) * 0.03; it.m.rotation.y += dt * 0.6; }
    for (const sw of this.swings) sw.rotation.x = Math.sin(t * 1.4 + sw.position.x * 3) * (this.act >= 3 ? 0.6 : 0.12);
    if (this.snow) {
      const a = this.snow.geometry.attributes.position;
      for (let k = 0; k < a.count; k++) { let x = a.getX(k), y = a.getY(k) - dt * 0.8, z = a.getZ(k); if (y < 0) y = 10; if (x - p.x > 20) x -= 40; if (x - p.x < -20) x += 40; if (z - p.z > 20) z -= 40; if (z - p.z < -20) z += 40; a.setXYZ(k, x + Math.sin(t + k) * dt * 0.2, y, z); }
      a.needsUpdate = true;
    }
    for (const q of this.particles) { q.life -= dt; q.v.y -= 9 * dt; q.m.position.addScaledVector(q.v, dt); if (q.m.position.y < 0.05) { q.m.position.y = 0.05; q.v.multiplyScalar(0.3); } if (q.life <= 0) this.scene.remove(q.m); }
    this.particles = this.particles.filter((q) => q.life > 0);
    if (this.bright) { this.hemi.intensity = Math.max(this.hemi.intensity, 1.0); this.scene.fog.near = 400; this.scene.fog.far = 500; }
    if (!this.noRender) this.renderer.render(this.scene, this.camera);
  }
}
