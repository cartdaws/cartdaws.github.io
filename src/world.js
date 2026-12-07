// Everything you can see: the cottage, the floors under it, and your lantern.
import * as THREE from 'three';
import { CELL, toWorld, toCell, solid, rng } from './dungeon.js';

const grad = (() => { const d = new Uint8Array([90, 160, 220, 255]); const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
export const toon = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad, ...o });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 12, hs = 1, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, hs, open);
const sph = (r, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b);
const add = (p, g, m, x = 0, y = 0, z = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; p.add(o); return o; };
const glow = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });

// little painted textures, drawn once
const hasDoc = typeof document !== 'undefined';
function tex(w, h, draw, rx = 1, ry = 1) {
  if (!hasDoc) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const R0 = rng(7);
const T = {
  grain: tex(64, 256, (c, w, h) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(90,50,20,${0.05 + R0() * 0.1})`; c.lineWidth = 1 + R0() * 2; c.beginPath(); const x = R0() * w; c.moveTo(x, 0); for (let y = 0; y <= h; y += 16) c.lineTo(x + Math.sin(y * 0.05 + i) * 3, y); c.stroke(); }
    for (let i = 0; i < 2; i++) { c.fillStyle = 'rgba(80,40,15,0.12)'; c.beginPath(); c.ellipse(R0() * w, R0() * h, 3, 6, 0, 0, 7); c.fill(); }
  }),
  stone: tex(256, 256, (c, w, h) => {
    c.fillStyle = '#7a6a64'; c.fillRect(0, 0, w, h);
    let y = 0;
    while (y < h) {
      const rh = 34 + R0() * 22; let x = -R0() * 40;
      while (x < w) {
        const rw = 44 + R0() * 50, v = 175 + R0() * 50;
        c.fillStyle = `rgb(${v},${v * 0.93},${v * 0.88})`;
        c.beginPath(); c.roundRect(x + 3, y + 3, rw - 6, Math.min(rh, h - y) - 6, 9); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.roundRect(x + 6, y + 5, rw - 14, 6, 3); c.fill();
        x += rw;
      }
      y += rh;
    }
  }),
  quilt: tex(256, 256, (c, w, h) => {
    const cols = ['#8cc7a8', '#f2b8c6', '#f6e3a8', '#b8d8f0', '#d8c4f0', '#f6efe2'];
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      c.fillStyle = cols[(i * 3 + j * 2) % cols.length]; c.fillRect(i * s, j * s, s, s);
      if ((i + j) % 3 === 0) { c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(i * s + s / 2, j * s + s / 2, s * 0.2, 0, 7); c.fill(); }
    }
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.setLineDash([5, 5]); c.lineWidth = 2;
    for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, h); c.stroke(); c.beginPath(); c.moveTo(0, i * s); c.lineTo(w, i * s); c.stroke(); }
  }),
  cork: tex(128, 128, (c, w, h) => {
    c.fillStyle = '#d0a878'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { c.fillStyle = R0() < 0.5 ? 'rgba(120,70,30,0.35)' : 'rgba(255,230,190,0.35)'; c.fillRect(R0() * w, R0() * h, 1 + R0() * 2, 1 + R0() * 2); }
  }, 2, 2),
  felt: tex(64, 64, (c, w, h) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { const v = 170 + R0() * 85; c.fillStyle = `rgba(${v},${v},${v},0.6)`; c.fillRect(R0() * w, R0() * h, 1, 1 + R0() * 2); }
  }, 2, 2),
  rug: tex(256, 256, (c, w, h) => {
    c.fillStyle = '#d8708a'; c.fillRect(0, 0, w, h);
    for (let r = 120; r > 10; r -= 18) { c.strokeStyle = r % 36 ? '#f6d0b0' : '#a84a64'; c.lineWidth = 7; c.beginPath(); c.arc(128, 128, r, 0, 7); c.stroke(); }
  }),
};

export const M = {
  wood: toon(0xd8aa78, { map: T.grain }), woodD: toon(0x9a6a44, { map: T.grain }), plaster: toon(0xf3e3cc), rug: toon(0xffffff, { map: T.rug }),
  quilt: toon(0xffffff, { map: T.quilt }), white: toon(0xfff8ee), cream: toon(0xf6ead6),
  brass: toon(0xe0b050), iron: toon(0x4a4248), paper: toon(0xf6eedc), cork: toon(0xffffff, { map: T.cork }),
  stone: toon(0xffffff, { map: T.stone }), soot: toon(0x1e1614), terracotta: toon(0xc8704a), leaf: toon(0x6aa86a),
  fire: new THREE.MeshBasicMaterial({ color: 0xffa040 }), flameA: glow(0xff7a20, 0.85), flameB: glow(0xffd060, 0.9), ember: new THREE.MeshBasicMaterial({ color: 0xff5a10 }),
  glass: new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.18, depthWrite: false }),
  rock: toon(0x5f8272), ground: toon(0x3f5d50), moss: toon(0x7fbf7a), stem: toon(0xf4ead8), rope: toon(0xc8a878, { map: T.grain }),
  glimmer: new THREE.MeshBasicMaterial({ color: 0xffe27a }), amber: new THREE.MeshBasicMaterial({ color: 0xff8a2a }),
  glimmerHalo: glow(0xffd060, 0.14), amberHalo: glow(0xff7020, 0.16),
  hole: new THREE.MeshBasicMaterial({ color: 0x000000 }), red: toon(0x8a0010), blood: new THREE.MeshBasicMaterial({ color: 0x6a0008 }),
  felt: toon(0x2a2430, { map: T.felt }), button: toon(0xf4f0e8), eye: new THREE.MeshBasicMaterial({ color: 0x0a0505 }), flesh: toon(0xb05a5a),
  thread: toon(0xe8dcc8),
  shroomCaps: [0xffb3c7, 0xb8e0ff, 0xd8c4ff, 0xfff0a8].map((c) => new THREE.MeshBasicMaterial({ color: c })),
};
// what the cottage turns into later
const ACT2 = [[M.plaster, 0xb89a8a], [M.quilt, 0x9a7a7a], [M.rug, 0x9a5060], [M.wood, 0x9a7a6a], [M.woodD, 0x7a5040], [M.cream, 0xc8b0a0], [M.leaf, 0x5a4a3a]];

// a soft flame: a teardrop turned on a lathe
const FLAME = new THREE.LatheGeometry(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return new THREE.Vector2(Math.sin(Math.PI * Math.pow(t, 0.7)) * 0.1 * (1 - t * 0.6), t * 0.45); }), 10);

// a lumpy block of rock: corners nudged so the walls look dug, not built
function rockGeo(seed) {
  const g = new THREE.BoxGeometry(CELL, 3.4, CELL, 4, 5, 4), p = g.attributes.position, r = rng(seed), seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
    if (!seen.has(k)) seen.set(k, [(r() - 0.5) * 0.36, (r() - 0.5) * 0.4, (r() - 0.5) * 0.36]);
    const [dx, dy, dz] = seen.get(k), cap = Math.abs(y) > 1.6 ? 0 : 1;
    p.setXYZ(i, x + dx, y + dy * cap, z + dz);
  }
  g.computeVertexNormals();
  return g;
}

export class World {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.5 : 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.1;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.06, 120);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.time = 0; this.act = 1; this.bright = false; this.splats = 0;
    this.player = { x: 0, z: 1.2, yaw: 0, pitch: -0.05, bob: 0, mode: 'hub' };
    this.pickables = []; this.particles = []; this.decals = [];
    this.raycaster = new THREE.Raycaster();
    this.hemi = new THREE.HemisphereLight(0xfff0dd, 0x6a5040, 0.9); this.scene.add(this.hemi);
    this.lantern = new THREE.PointLight(0xffd59a, 30, 10, 1.2); this.camera.add(this.lantern); this.lantern.position.set(0.25, -0.3, -0.5);
    this.buildHand();
    this.buildHub();
    this.floorGroup = null;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  pickable(o, info) { o.userData.pick = info; this.pickables.push(o); return o; }

  // ------------------------------------------------ your lantern, and later something to swing
  buildHand() {
    // the lantern light sits right beside these, so they're flat-coloured rather than lit
    const B = (c) => new THREE.MeshBasicMaterial({ color: c });
    const brass = B(0xb8862e), brassL = B(0xd8a848), iron = B(0x2e2a2e), wood = B(0x7a4e30), woodL = B(0x9a6a44), steel = B(0x8a8a94), edge = B(0xd0d0d8), wrap = B(0x5a2e2a);
    this.handMats = [brass, brassL, iron, wood, woodL, steel, edge, wrap];
    const g = this.hand = new THREE.Group(); g.position.set(0.32, -0.34, -0.55); this.camera.add(g);
    add(g, cyl(0.065, 0.075, 0.03, 12), brass, 0, -0.085, 0);
    add(g, cyl(0.07, 0.07, 0.012, 12), iron, 0, -0.064, 0);
    add(g, cyl(0.03, 0.068, 0.05, 12), brassL, 0, 0.1, 0);
    add(g, cyl(0.072, 0.072, 0.01, 12), iron, 0, 0.073, 0);
    add(g, cyl(0.012, 0.012, 0.02, 8), brass, 0, 0.135, 0);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; add(g, cyl(0.005, 0.005, 0.15, 5), brass, Math.cos(a) * 0.058, 0, Math.sin(a) * 0.058); }
    g.add(new THREE.Mesh(cyl(0.052, 0.052, 0.13, 14, 1, true), M.glass));
    add(g, cyl(0.012, 0.016, 0.02, 8), B(0xf0e8d8), 0, -0.045, 0);
    this.flame = add(g, sph(0.022, 10, 8), M.flameB, 0, -0.012, 0); this.flame.scale.y = 1.7;
    this.flameHalo = add(g, sph(0.05, 10, 8), glow(0xffa040, 0.25), 0, -0.01, 0);
    const bail = add(g, new THREE.TorusGeometry(0.05, 0.004, 5, 16, Math.PI), iron, 0, 0.135, 0); bail.rotation.y = 0.4;
    g.visible = false;
    // the hatchet, in the other hand
    const a = this.axe = new THREE.Group(); a.position.set(-0.36, -0.42, -0.6); a.rotation.set(0.15, 0.25, 0.35); a.scale.setScalar(0.75); this.camera.add(a);
    add(a, cyl(0.016, 0.02, 0.42, 8), woodL, 0, 0.05, 0);
    add(a, cyl(0.021, 0.021, 0.1, 8), wrap, 0, -0.1, 0);
    add(a, sph(0.024, 8, 6), wood, 0, -0.16, 0);
    const head = new THREE.Group(); head.position.set(0, 0.24, 0); a.add(head);
    add(head, box(0.05, 0.07, 0.044), iron, 0, 0, 0);
    add(head, box(0.1, 0.09, 0.014), steel, 0.065, 0, 0);
    add(head, box(0.014, 0.11, 0.016), edge, 0.118, 0, 0);
    a.visible = false;
  }
  setGear({ axe = false } = {}) { this.axe.visible = axe && this.player.mode === 'floor'; this.axeWanted = axe; }
  swingAnim() {
    if (!this.axe.visible) { this.hand.rotation.z = -0.8; setTimeout(() => (this.hand.rotation.z = 0), 160); return; }
    this.axeT = 0.28;
  }

  // ------------------------------------------------ the cottage
  buildHub() {
    const g = this.hub = new THREE.Group(); this.scene.add(g);
    const W = 7, D = 6, H = 2.6, TK = 0.12, xi = W / 2 - TK / 2, zi = D / 2 - TK / 2; // inner faces at ±xi, ±zi
    // floorboards over a dark subfloor (the gaps between boards are real gaps)
    add(g, box(W, 0.1, D), toon(0x5a3a24), 0, -0.11, 0);
    const plankM = [M.wood, toon(0xcc9c6c, { map: T.grain }), toon(0xe0b488, { map: T.grain })];
    ACT2.push([plankM[1], 0x8a6a5a], [plankM[2], 0xa08070]);
    const pw = W / 12, R = rng(11);
    for (let i = 0; i < 12; i++) {
      const cut = -D / 2 + 1 + R() * (D - 2), x = -W / 2 + pw * (i + 0.5);
      add(g, box(pw - 0.008, 0.06, cut + D / 2 - 0.004), plankM[i % 3], x, -0.03, (-D / 2 + cut - 0.004) / 2);
      add(g, box(pw - 0.008, 0.06, D / 2 - cut - 0.004), plankM[(i + 1) % 3], x, -0.03, (cut + 0.004 + D / 2) / 2);
    }
    // ceiling and beams
    add(g, box(W, 0.1, D), M.plaster, 0, H + 0.05, 0);
    for (let i = -2; i <= 2; i++) add(g, box(0.18, 0.2, D - TK), M.woodD, i * 1.4, H - 0.1, 0);
    // walls; the back one has a real hole for the window
    const wy0 = 1.0, wy1 = 2.1, wx = 0.75;
    add(g, box(W, wy0, TK), M.plaster, 0, wy0 / 2, -D / 2);
    add(g, box(W, H - wy1, TK), M.plaster, 0, (wy1 + H) / 2, -D / 2);
    for (const s of [-1, 1]) add(g, box(W / 2 - wx, wy1 - wy0, TK), M.plaster, s * (wx + (W / 2 - wx) / 2), (wy0 + wy1) / 2, -D / 2);
    add(g, box(W, H, TK), M.plaster, 0, H / 2, D / 2);
    for (const s of [-1, 1]) add(g, box(TK, H, D - TK), M.plaster, s * W / 2, H / 2, 0);
    // wainscot: panel, battens, a rail on top. Nothing shares a surface with anything else.
    const wains = (len, cx, cz, ry) => {
      const p = new THREE.Group(); p.position.set(cx, 0, cz); p.rotation.y = ry; g.add(p);
      add(p, box(len, 0.8, 0.03), M.woodD, 0, 0.4, 0.015);
      add(p, box(len, 0.06, 0.05), M.wood, 0, 0.83, 0.025);
      add(p, box(len, 0.1, 0.045), M.woodD, 0, 0.05, 0.0225);
      for (let x = -len / 2 + 0.25; x < len / 2 - 0.1; x += 0.5) add(p, box(0.04, 0.7, 0.04), M.wood, x, 0.45, 0.02);
    };
    wains(W - TK, 0, -zi, 0);
    for (const s of [-1, 1]) wains((W - TK) / 2 - 1.0, s * (1.0 + ((W - TK) / 2 - 1.0) / 2), zi, Math.PI);
    wains(D - TK - 0.1, -xi, 0, Math.PI / 2); wains(D - TK - 0.1, xi, 0, -Math.PI / 2);

    // ---- outside the window: a snowy garden and the real sky
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), new THREE.MeshBasicMaterial({ color: 0x9fd0f0 }));
    this.sky.position.set(0, 4, -14); g.add(this.sky);
    this.snow = add(g, new THREE.PlaneGeometry(40, 11), toon(0xf4f6ff), 0, 0.35, -8.5); this.snow.rotation.x = -Math.PI / 2;
    this.trees = [];
    for (let i = 0; i < 9; i++) {
      const t = new THREE.Group(), x = -7 + i * 1.8 + (R() - 0.5), z = -5.5 - R() * 6, s = 0.8 + R() * 0.8; t.position.set(x, 0.35, z); t.scale.setScalar(s); g.add(t);
      add(t, cyl(0.08, 0.1, 0.5, 6), M.woodD, 0, 0.25, 0);
      for (let k = 0; k < 3; k++) { const m = add(t, new THREE.ConeGeometry(0.7 - k * 0.18, 0.9, 7), toon(0x3a6a5a), 0, 0.7 + k * 0.45, 0); this.trees.push(m); add(t, new THREE.ConeGeometry(0.42 - k * 0.11, 0.32, 7), M.white, 0, 1.05 + k * 0.45, 0); }
    }
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 160 }, () => [(R() - 0.5) * 30, 2 + R() * 10, -13.8]).flat(), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.06 }));
    g.add(this.stars);
    this.moon = add(g, new THREE.CircleGeometry(0.6, 24), new THREE.MeshBasicMaterial({ color: 0xfff6dc }), 3, 7, -13.7);
    // the window itself: frame, sill, glazing bars, a little glass, curtains
    const zb = -D / 2;
    add(g, box(2 * wx + 0.2, 0.06, TK + 0.16), M.white, 0, wy0 - 0.01, zb + 0.02);
    add(g, box(2 * wx + 0.12, 0.08, TK + 0.04), M.white, 0, wy1 - 0.02, zb);
    for (const s of [-1, 1]) add(g, box(0.08, wy1 - wy0, TK + 0.04), M.white, s * (wx - 0.02), (wy0 + wy1) / 2, zb);
    add(g, box(0.04, wy1 - wy0, 0.04), M.white, 0, (wy0 + wy1) / 2, zb);
    add(g, box(2 * wx, 0.04, 0.04), M.white, 0, (wy0 + wy1) / 2, zb);
    add(g, new THREE.PlaneGeometry(2 * wx - 0.06, wy1 - wy0 - 0.06), new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.08, depthWrite: false }), 0, (wy0 + wy1) / 2, zb - 0.025);
    add(g, cyl(0.018, 0.018, 2.3, 8), M.brass, 0, 2.28, -zi + 0.1).rotation.z = Math.PI / 2;
    const curtM = toon(0xd8708a, { map: T.felt }); ACT2.push([curtM, 0x7a2a3a]);
    this.curtains = [];
    for (const s of [-1, 1]) {
      const c = new THREE.Group(); c.position.set(s * 0.98, 2.26, -zi + 0.1); g.add(c);
      for (let k = 0; k < 4; k++) add(c, cyl(0.055, 0.075, 1.3, 8), curtM, (k - 1.5) * 0.09, -0.65, (k % 2) * 0.03);
      this.curtains.push(c);
    }
    // a pot of something green on the sill
    add(g, cyl(0.09, 0.07, 0.14, 12), M.terracotta, -0.45, wy0 + 0.09, zb + 0.05);
    for (let k = 0; k < 6; k++) { const l = add(g, sph(0.06, 8, 6), M.leaf, -0.45 + Math.cos(k) * 0.06, wy0 + 0.22 + (k % 3) * 0.05, zb + 0.05 + Math.sin(k) * 0.05); l.scale.set(1, 1.5, 0.6); l.rotation.z = Math.cos(k * 2) * 0.6; }

    // ---- the hearth: stone pillars, a lintel, a real opening, and a fire in it
    const hz = zi - 0.25; // centre depth of the chimney breast
    const stoneP = toon(0xffffff, { map: T.stone.clone() }); stoneP.map.repeat.set(0.6, 1.4); stoneP.map.needsUpdate = true;
    const stoneL = toon(0xffffff, { map: T.stone.clone() }); stoneL.map.repeat.set(2.2, 0.6); stoneL.map.needsUpdate = true;
    const stoneB = toon(0xffffff, { map: T.stone.clone() }); stoneB.map.repeat.set(1.6, 1.4); stoneB.map.needsUpdate = true;
    ACT2.push([stoneP, 0xc8a8a0], [stoneL, 0xc8a8a0], [stoneB, 0xc8a8a0]);
    for (const s of [-1, 1]) add(g, box(0.42, 0.95, 0.5), stoneP, s * 0.66, 0.475, hz);
    add(g, box(1.74, 0.38, 0.5), stoneL, 0, 1.14, hz);
    add(g, box(2.1, 0.05, 1.0), stoneL, 0, 0.025, zi - 0.5);
    add(g, box(0.9, 0.95, 0.08), M.soot, 0, 0.475, zi - 0.04);
    add(g, box(1.4, H - 1.4, 0.38), stoneB, 0, 1.4 + (H - 1.4) / 2, zi - 0.19);
    add(g, box(2.0, 0.07, 0.62), M.woodD, 0, 1.365, zi - 0.31);
    add(g, box(1.9, 0.05, 0.05), M.wood, 0, 1.305, zi - 0.6);
    // logs and fire
    for (const s of [-1, 1]) { const l = add(g, cyl(0.065, 0.07, 0.62, 9), M.woodD, 0, 0.12, hz + 0.02); l.rotation.set(0, s * 0.35, Math.PI / 2); }
    add(g, cyl(0.05, 0.05, 0.5, 8), M.woodD, 0, 0.22, hz + 0.08).rotation.z = Math.PI / 2;
    for (let k = 0; k < 9; k++) add(g, box(0.04, 0.03, 0.04), M.ember, (R() - 0.5) * 0.5, 0.065, hz + (R() - 0.5) * 0.25);
    this.hearthFire = new THREE.Group(); this.hearthFire.position.set(0, 0.18, hz + 0.02); g.add(this.hearthFire);
    this.flames = [];
    for (let k = 0; k < 5; k++) {
      const f = add(this.hearthFire, FLAME, k % 2 ? M.flameB : M.flameA, (k - 2) * 0.08, 0.02, (k % 2) * 0.04); f.scale.setScalar(k % 2 ? 0.7 : 1); f.userData.s = f.scale.x;
      this.flames.push(f);
    }
    this.hearthLight = new THREE.PointLight(0xff9a50, 4, 7, 1.5); this.hearthLight.position.set(0, 0.6, zi - 0.95); g.add(this.hearthLight);
    // a poker, and things on the mantel
    const pk = add(g, cyl(0.01, 0.01, 0.8, 6), M.iron, 1.0, 0.4, zi - 0.62); pk.rotation.z = -0.15;
    for (const s of [-1, 1]) {
      add(g, cyl(0.03, 0.04, 0.03, 10), M.brass, s * 0.8, 1.415, zi - 0.3);
      add(g, cyl(0.022, 0.022, 0.16, 10), M.cream, s * 0.8, 1.51, zi - 0.3);
      add(g, sph(0.012, 8, 6), M.flameB, s * 0.8, 1.605, zi - 0.3).scale.y = 1.8;
    }
    // a little framed picture: two round faces under a sun
    const photo = new THREE.Group(); photo.position.set(-0.3, 1.52, zi - 0.47); photo.rotation.x = -0.12; g.add(photo);
    add(photo, box(0.26, 0.2, 0.025), M.brass, 0, 0, 0);
    add(photo, box(0.21, 0.15, 0.03), toon(0xbfe0f0), 0, 0, -0.004);
    add(photo, sph(0.03, 10, 8), toon(0xf0d8c8), -0.04, -0.02, -0.02).scale.z = 0.4;
    add(photo, sph(0.022, 10, 8), toon(0xf0d8c8), 0.045, -0.035, -0.02).scale.z = 0.4;
    add(photo, sph(0.02, 10, 8), toon(0xffe080), 0.07, 0.045, -0.02).scale.z = 0.4;
    add(g, cyl(0.05, 0.05, 0.12, 12), toon(0x8cc7a8), 0.32, 1.46, zi - 0.48);
    add(g, cyl(0.052, 0.052, 0.02, 12), M.brass, 0.32, 1.53, zi - 0.48);

    // ---- a rug, and Nan's rocking chair beside her knitting
    add(g, cyl(1.3, 1.3, 0.012, 32), M.rug, 0.3, 0.006, 1.1).scale.z = 0.72;
    const chair = this.chair = new THREE.Group(); chair.position.set(1.4, 0, 1.9); chair.rotation.y = Math.PI + 0.6; g.add(chair);
    add(chair, box(0.56, 0.05, 0.5), M.woodD, 0, 0.45, 0);
    for (const sx of [-0.24, 0.24]) for (const sz of [-0.2, 0.2]) add(chair, cyl(0.022, 0.022, 0.39, 8), M.woodD, sx, 0.26, sz);
    for (const sx of [-0.24, 0.24]) {
      const w = new THREE.Group(); w.position.set(sx, 0.95, 0); w.rotation.y = Math.PI / 2; chair.add(w);
      const r = add(w, new THREE.TorusGeometry(0.9, 0.022, 6, 24, 0.75), M.woodD); r.rotation.z = -Math.PI / 2 - 0.375;
    }
    const back = new THREE.Group(); back.position.set(0, 0.45, -0.23); back.rotation.x = -0.18; chair.add(back);
    for (const sx of [-0.25, 0.25]) add(back, cyl(0.024, 0.024, 0.75, 8), M.woodD, sx, 0.37, 0);
    add(back, box(0.58, 0.09, 0.04), M.woodD, 0, 0.72, 0);
    for (let k = 0; k < 5; k++) add(back, cyl(0.011, 0.011, 0.62, 6), M.wood, -0.16 + k * 0.08, 0.36, 0);
    add(back, box(0.46, 0.42, 0.03), M.quilt, 0, 0.4, 0.035).rotation.z = 0.05;
    for (const sx of [-0.28, 0.28]) { add(chair, box(0.05, 0.035, 0.46), M.wood, sx, 0.68, 0.02); add(chair, cyl(0.016, 0.016, 0.2, 6), M.woodD, sx, 0.57, 0.2); }
    add(chair, box(0.48, 0.07, 0.44), toon(0xf2b8c6), 0, 0.51, 0.02);
    // knitting basket
    const bk = new THREE.Group(); bk.position.set(2.05, 0, 1.5); g.add(bk);
    add(bk, cyl(0.2, 0.16, 0.22, 14, 1, true), toon(0xc8a060, { side: THREE.DoubleSide }), 0, 0.11, 0);
    add(bk, new THREE.TorusGeometry(0.2, 0.015, 5, 18), toon(0xb08848), 0, 0.22, 0).rotation.x = Math.PI / 2;
    for (const [c, x, z] of [[0xf2b8c6, -0.06, 0.03], [0x8cc7a8, 0.07, -0.02], [0xb8d8f0, 0, 0.08]]) add(bk, sph(0.09, 12, 9), toon(c, { map: T.felt }), x, 0.2, z);
    for (const s of [-1, 1]) { const n = add(bk, cyl(0.006, 0.006, 0.4, 5), M.brass, s * 0.03, 0.34, 0); n.rotation.z = s * 0.5; }

    // ---- the bed: posts, boards, mattress, patchwork quilt, two pillows
    const bed = new THREE.Group(); bed.position.set(-2.5, 0, 1.7); g.add(bed);
    for (const s of [-1, 1]) add(bed, box(0.07, 0.18, 2.0), M.woodD, s * 0.76, 0.3, 0);
    for (const sx of [-0.76, 0.76]) for (const [sz, h] of [[-1.0, 1.05], [1.0, 0.72]]) { add(bed, cyl(0.045, 0.05, h, 10), M.woodD, sx, h / 2, sz); add(bed, sph(0.065, 10, 8), M.wood, sx, h + 0.04, sz); }
    add(bed, box(1.46, 0.55, 0.05), M.wood, 0, 0.62, -1.0);
    add(bed, box(1.46, 0.28, 0.05), M.wood, 0, 0.46, 1.0);
    add(bed, box(1.4, 0.18, 1.9), M.white, 0, 0.45, 0);
    add(bed, box(1.5, 0.06, 1.42), M.quilt, 0, 0.57, 0.22);
    for (const s of [-1, 1]) add(bed, box(0.03, 0.26, 1.42), M.quilt, s * 0.765, 0.47, 0.22);
    add(bed, box(1.5, 0.08, 0.1), M.quilt, 0, 0.6, -0.5).rotation.x = 0.3;
    for (const s of [-1, 1]) { const pl = add(bed, sph(0.3, 14, 10), M.cream, s * 0.33, 0.62, -0.74); pl.scale.set(1, 0.32, 0.6); }
    this.pickable(bed, { type: 'bed' });

    // ---- the table: apron, turned legs, a runner, Nan's letter, an oil lamp, a cup of tea gone cold
    const tb = new THREE.Group(); tb.position.set(1.6, 0, -1.4); g.add(tb);
    add(tb, box(1.3, 0.05, 0.8), M.wood, 0, 0.765, 0);
    for (const s of [-1, 1]) { add(tb, box(1.12, 0.1, 0.03), M.woodD, 0, 0.69, s * 0.33); add(tb, box(0.03, 0.1, 0.62), M.woodD, s * 0.55, 0.69, 0); }
    for (const sx of [-0.57, 0.57]) for (const sz of [-0.31, 0.31]) { add(tb, cyl(0.03, 0.022, 0.74, 10), M.woodD, sx, 0.37, sz); add(tb, sph(0.038, 10, 8), M.woodD, sx, 0.5, sz); }
    add(tb, box(0.42, 0.004, 0.84), toon(0xf2b8c6), 0.3, 0.792, 0);
    this.letter = add(tb, box(0.22, 0.004, 0.3), M.paper, -0.25, 0.792, 0.05, 0.3); this.pickable(this.letter, { type: 'letter' });
    add(tb, box(0.16, 0.004, 0.11), toon(0xe8d8b8), -0.42, 0.792, -0.25, -0.2);
    add(tb, cyl(0.075, 0.09, 0.03, 14), M.brass, 0.4, 0.81, -0.15);
    add(tb, sph(0.07, 14, 10), M.brass, 0.4, 0.87, -0.15).scale.y = 0.7;
    add(tb, cyl(0.03, 0.045, 0.2, 14, 1, true), M.glass, 0.4, 1.0, -0.15);
    add(tb, sph(0.016, 8, 6), M.flameB, 0.4, 0.96, -0.15).scale.y = 2;
    this.lampHalo = add(tb, sph(0.07, 10, 8), glow(0xffb050, 0.2), 0.4, 0.97, -0.15);
    this.tableLight = new THREE.PointLight(0xffd59a, 4, 4.5, 1.5); this.tableLight.position.set(2.0, 1.15, -1.55); g.add(this.tableLight);
    add(tb, cyl(0.07, 0.07, 0.008, 16), M.white, -0.42, 0.794, 0.3);
    add(tb, cyl(0.045, 0.035, 0.06, 14), M.white, -0.42, 0.828, 0.3);
    add(tb, cyl(0.04, 0.04, 0.004, 14), toon(0x8a5a3a), -0.42, 0.853, 0.3);
    add(tb, new THREE.TorusGeometry(0.018, 0.005, 5, 10), M.white, -0.37, 0.83, 0.3);

    // ---- the board where you plan: frame, cork, pinned notes, red string
    const board = new THREE.Group(); board.position.set(xi, 1.5, -0.4); g.add(board);
    add(board, box(0.04, 1.2, 1.8), M.cork, -0.02, 0, 0);
    for (const s of [-1, 1]) { add(board, box(0.07, 0.07, 1.92), M.woodD, -0.035, s * 0.635, 0); add(board, box(0.07, 1.2, 0.06), M.woodD, -0.035, 0, s * 0.93); }
    const notes = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      if ((r + c) % 5 === 4) continue;
      const y = 0.36 - r * 0.36 + (R() - 0.5) * 0.06, z = -0.6 + c * 0.4 + (R() - 0.5) * 0.06;
      const n = add(board, box(0.004, 0.2, 0.22), [M.paper, toon(0xffd0dc), toon(0xd0f0d8), toon(0xfff0b0)][(r + c) % 4], -0.042, y, z); n.rotation.x = (R() - 0.5) * 0.2;
      add(board, sph(0.014, 8, 6), toon(0xd83040), -0.055, y + 0.08, z);
      notes.push([y + 0.08, z]);
    }
    const red = toon(0xc02030);
    for (let k = 1; k < notes.length; k += 2) {
      const [y0, z0] = notes[k - 1], [y1, z1] = notes[k], len = Math.hypot(y1 - y0, z1 - z0);
      const s = add(board, cyl(0.003, 0.003, len, 4), red, -0.056, (y0 + y1) / 2, (z0 + z1) / 2); s.rotation.x = Math.atan2(z1 - z0, y1 - y0);
    }
    this.pickable(board, { type: 'board' });

    // ---- the hatch: boards in a frame, iron straps, a ring to pull
    const hatch = this.hatch = new THREE.Group(); hatch.position.set(-1.6, 0, -1.4); g.add(hatch);
    for (let k = 0; k < 4; k++) add(hatch, box(0.235, 0.04, 0.96), M.woodD, -0.36 + k * 0.24, 0.02, 0);
    for (const s of [-1, 1]) { add(hatch, box(1.08, 0.03, 0.05), M.wood, 0, 0.015, s * 0.505); add(hatch, box(0.05, 0.03, 0.96), M.wood, s * 0.505, 0.015, 0); }
    for (const s of [-1, 1]) add(hatch, box(0.9, 0.008, 0.06), M.iron, 0, 0.044, s * 0.3);
    add(hatch, box(0.05, 0.012, 0.05), M.iron, 0.3, 0.046, 0);
    add(hatch, new THREE.TorusGeometry(0.07, 0.012, 6, 16), M.iron, 0.3, 0.054, 0).rotation.x = Math.PI / 2;
    this.pickable(hatch, { type: 'hatch' });

    // ---- Nan's trunk, locked: round lid, brass bands and corners, a number dial
    const trunk = this.trunk = new THREE.Group(); trunk.position.set(-2.9, 0, -2.3); trunk.rotation.y = 0.3; g.add(trunk);
    const tm = toon(0x7a4a6a, { map: T.grain }); ACT2.push([tm, 0x5a3040]);
    add(trunk, box(0.9, 0.45, 0.55), tm, 0, 0.225, 0);
    const lid = add(trunk, new THREE.CylinderGeometry(0.275, 0.275, 0.9, 18, 1, false, 0, Math.PI), tm, 0, 0.45, 0); lid.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      add(trunk, box(0.06, 0.462, 0.566), M.brass, s * 0.3, 0.226, 0);
      const b = add(trunk, new THREE.CylinderGeometry(0.284, 0.284, 0.06, 18, 1, true, 0, Math.PI), toon(0xe0b050, { side: THREE.DoubleSide }), s * 0.3, 0.45, 0); b.rotation.z = Math.PI / 2;
    }
    for (const sx of [-0.43, 0.43]) for (const sz of [-0.255, 0.255]) add(trunk, box(0.06, 0.06, 0.06), M.brass, sx, 0.03, sz);
    add(trunk, box(0.15, 0.17, 0.02), M.brass, 0, 0.38, 0.285);
    add(trunk, cyl(0.045, 0.045, 0.02, 16), M.iron, 0, 0.37, 0.3).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) add(trunk, box(0.1, 0.03, 0.03), M.iron, s * 0.15, 0.47, -0.28);
    this.pickable(trunk, { type: 'trunk' });

    // ---- a door, which you never use, and Nan's shawl on a hook beside it
    const door = new THREE.Group(); door.position.set(2.45, 0, -zi); g.add(door);
    add(door, box(0.96, 2.08, 0.06), M.woodD, 0, 1.04, 0.03);
    for (const [y, h] of [[0.5, 0.7], [1.45, 0.9]]) for (const s of [-1, 1]) add(door, box(0.34, h, 0.03), M.wood, s * 0.21, y, 0.07);
    add(door, sph(0.035, 10, 8), M.brass, 0.38, 1.0, 0.1);
    for (const y of [0.3, 1.75]) add(door, box(0.18, 0.04, 0.02), M.iron, -0.38, y, 0.07);
    add(g, cyl(0.012, 0.012, 0.1, 6), M.brass, 1.7, 1.75, -zi + 0.05).rotation.x = Math.PI / 2;
    this.shawl = new THREE.Group(); this.shawl.position.set(1.7, 1.72, -zi + 0.08); g.add(this.shawl);
    for (let k = 0; k < 5; k++) { const p = add(this.shawl, cyl(0.04, 0.07, 0.55 - Math.abs(k - 2) * 0.08, 7), toon(0x8cc7a8, { map: T.felt }), (k - 2) * 0.06, -0.26 + Math.abs(k - 2) * 0.04, 0.02 * (k % 2)); p.rotation.z = (k - 2) * 0.08; }

    // ---- a clock that tells the real time, with a pendulum
    this.clockCanvas = hasDoc ? document.createElement('canvas') : null;
    if (this.clockCanvas) { this.clockCanvas.width = this.clockCanvas.height = 128; }
    this.clockTex = this.clockCanvas ? new THREE.CanvasTexture(this.clockCanvas) : null;
    const ck = new THREE.Group(); ck.position.set(-xi, 1.85, 0.6); g.add(ck);
    add(ck, cyl(0.33, 0.33, 0.07, 28), M.woodD, 0.035, 0, 0).rotation.z = Math.PI / 2;
    const face = add(ck, new THREE.CircleGeometry(0.28, 28), new THREE.MeshBasicMaterial({ map: this.clockTex }), 0.08, 0, 0); face.rotation.y = Math.PI / 2;
    const rim = add(ck, new THREE.TorusGeometry(0.29, 0.025, 6, 28), M.brass, 0.08, 0, 0); rim.rotation.y = Math.PI / 2;
    add(ck, box(0.06, 0.62, 0.26), M.woodD, 0.03, -0.66, 0);
    add(ck, box(0.02, 0.5, 0.18), toon(0x4a2e1e), 0.065, -0.66, 0);
    this.pendulum = new THREE.Group(); this.pendulum.position.set(0.085, -0.4, 0); ck.add(this.pendulum);
    add(this.pendulum, cyl(0.005, 0.005, 0.36, 5), M.brass, 0, -0.18, 0);
    add(this.pendulum, cyl(0.05, 0.05, 0.012, 16), M.brass, 0, -0.38, 0).rotation.z = Math.PI / 2;
    this.pickable(face, { type: 'clock' });
    this.drawClock();

    // ---- shelves: glowing jars below, books above, dried herbs from the beam
    const sh = new THREE.Group(); sh.position.set(-xi, 0, -1.2); g.add(sh);
    for (const y of [1.3, 1.78]) {
      add(sh, box(0.26, 0.04, 1.4), M.wood, 0.13, y, 0);
      for (const s of [-1, 1]) add(sh, box(0.2, 0.14, 0.03), M.woodD, 0.1, y - 0.09, s * 0.55);
    }
    const jarC = [0xffe27a, 0xb8e0ff, 0xffb3c7, 0xd8c4ff, 0xc8f0a8];
    for (let i = 0; i < 5; i++) {
      const z = -0.55 + i * 0.27;
      add(sh, cyl(0.05, 0.05, 0.12, 12), new THREE.MeshBasicMaterial({ color: jarC[i] }), 0.13, 1.385, z);
      add(sh, cyl(0.066, 0.066, 0.17, 14, 1, true), M.glass, 0.13, 1.405, z);
      add(sh, cyl(0.07, 0.07, 0.03, 14), M.brass, 0.13, 1.505, z);
    }
    const bookC = [0xa84a5a, 0x4a6a8a, 0x6a8a4a, 0xc8a050, 0x7a4a7a, 0x3a5a5a, 0xb86a4a];
    let bz = -0.6;
    for (let i = 0; i < 11; i++) { const w = 0.05 + R() * 0.04, h = 0.2 + R() * 0.08; add(sh, box(0.17, h, w), toon(bookC[i % 7]), 0.12, 1.8 + h / 2, bz + w / 2); bz += w + 0.004; }
    const lean = add(sh, box(0.17, 0.24, 0.05), toon(0x8a5a3a), 0.12, 1.92, bz + 0.07); lean.rotation.x = -0.35;
    for (let k = 0; k < 4; k++) {
      const x = -1.4 + k * 0.22, hb = new THREE.Group(); hb.position.set(x, H, -1.4 + (k % 2) * 0.12); g.add(hb);
      add(hb, cyl(0.004, 0.004, 0.4, 4), M.rope, 0, -0.2, 0);
      for (let j = 0; j < 5; j++) { const l = add(hb, new THREE.ConeGeometry(0.035, 0.22, 5), [M.leaf, toon(0x9ab86a), toon(0xb89ac8)][k % 3], Math.cos(j * 1.3) * 0.03, -0.5, Math.sin(j * 1.3) * 0.03); l.rotation.set(Math.cos(j) * 0.25 + Math.PI, 0, Math.sin(j) * 0.25); }
    }

    this.hubBounds = { x0: -W / 2 + 0.35, x1: W / 2 - 0.35, z0: -D / 2 + 0.35, z1: D / 2 - 0.65 };
    this.hubBlocks = [[-3.3, 0.6, -1.7, 2.8], [0.95, -1.85, 2.25, -0.95], [-3.4, -2.7, -2.4, -1.9], [-1.05, 1.95, 1.05, 3], [1.15, 1.25, 2.3, 2.25]];
  }

  drawClock() {
    if (!this.clockCanvas) return;
    const c = this.clockCanvas.getContext('2d'), d = new Date();
    c.fillStyle = '#fff8ee'; c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#8a5e3c'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 3 ? 3 : 5; c.beginPath(); c.arc(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50, r, 0, 7); c.fill(); }
    const hand = (a, len, w) => { c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.sin(a) * len, 64 - Math.cos(a) * len); c.stroke(); };
    c.strokeStyle = '#4a3f45';
    hand(((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2, 30, 7);
    hand(d.getMinutes() / 60 * Math.PI * 2, 44, 4);
    c.fillStyle = '#4a3f45'; c.beginPath(); c.arc(64, 64, 5, 0, 7); c.fill();
    this.clockTex.needsUpdate = true;
  }

  setSky(night) {
    this.sky.material.color.set(this.act >= 2 ? (night ? 0x0a0204 : 0x401014) : night ? 0x14203c : 0x9fd0f0);
    this.snow.material.color.set(this.act >= 2 ? 0x3a2024 : night ? 0x8a9ac8 : 0xf4f6ff);
    for (const t of this.trees) t.material.color.set(this.act >= 2 ? 0x1a0a0c : night ? 0x1e3438 : 0x3a6a5a);
    this.stars.visible = night; this.moon.visible = night && this.act < 2;
  }

  // ------------------------------------------------ a floor
  buildFloor(L, act) {
    if (this.floorGroup) { this.scene.remove(this.floorGroup); this.floorGroup.traverse((o) => o.geometry?.dispose()); }
    this.pickables = this.pickables.filter((p) => !p.userData.floor);
    const g = this.floorGroup = new THREE.Group(); this.scene.add(g);
    this.L = L;
    const R = rng((L.floor || 1) * 977 + L.size);
    const S = L.size * CELL;
    const rockC = act === 1 ? 0x5f8272 : act === 2 ? 0x6a3a40 : 0x3a1a18;
    const groundC = new THREE.Color(act === 1 ? 0x3f5d50 : act === 2 ? 0x3a1a1e : 0x1e0c0a), mossC = new THREE.Color(act === 1 ? 0x6aa870 : act === 2 ? 0x5a1a20 : 0x401008);
    const rock = toon(rockC, { flatShading: true });
    // the ground: one sheet, painted in patches of moss
    const fg = new THREE.PlaneGeometry(S, S, L.size * 3, L.size * 3), cols = [], fp = fg.attributes.position, tmp = new THREE.Color();
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i), y = fp.getY(i), n = Math.sin(x * 0.7 + y * 0.3) * Math.sin(y * 0.6 - x * 0.2) + Math.sin(x * 2.1 + y * 1.7) * 0.3;
      tmp.copy(groundC).lerp(mossC, Math.max(0, Math.min(1, n * 0.8 + 0.3))).multiplyScalar(0.85 + R() * 0.25); cols.push(tmp.r, tmp.g, tmp.b);
    }
    fg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const fl = new THREE.Mesh(fg, toon(0xffffff, { vertexColors: true })); fl.rotation.x = -Math.PI / 2; g.add(fl);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(S, S), toon(new THREE.Color(rockC).multiplyScalar(0.7))); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.2; g.add(ceil);
    // walls: lumpy rock, only the ones next to open ground
    const walls = [];
    for (let i = 0; i < L.size; i++) for (let j = 0; j < L.size; j++) {
      if (!L.g[i][j]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => !solid(L, i + a, j + b))) walls.push([i, j]);
    }
    const d = new THREE.Object3D();
    const variants = [0, 1, 2].map((k) => new THREE.InstancedMesh(rockGeo(k * 31 + 5), rock, Math.max(1, walls.length)));
    const vc = [0, 0, 0];
    walls.forEach(([i, j]) => {
      const [x, z] = toWorld(L, i, j), v = Math.floor(R() * 3);
      d.position.set(x, 1.6, z); d.rotation.set(0, Math.floor(R() * 4) * Math.PI / 2, 0); d.scale.set(1.05, 1, 1.05); d.updateMatrix(); variants[v].setMatrixAt(vc[v]++, d.matrix);
    });
    variants.forEach((m, k) => { m.count = vc[k]; g.add(m); });
    d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
    // which wall faces are open, for things stuck to them
    const faces = [];
    for (const [i, j] of L.cells) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (solid(L, i + a, j + b)) faces.push([i, j, a, b]);
    // moss (or worse) on the walls
    const nl = Math.min(500, faces.length * 2);
    const lumps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.4, 1), act === 1 ? toon(0x7fbf7a, { flatShading: true }) : toon(0xb05a5a, { flatShading: true }), Math.max(1, nl));
    for (let k = 0; k < nl; k++) {
      const [i, j, a, b] = faces[k % faces.length]; const [x, z] = toWorld(L, i, j), along = (R() - 0.5) * 2.6;
      d.position.set(x + a * 1.5 + (b ? along : 0), R() < 0.5 ? R() * 0.4 : R() * 3, z + b * 1.5 + (a ? along : 0)); d.scale.set(0.5 + R() * 0.7, 0.4 + R() * 0.6, 0.5 + R() * 0.7); d.updateMatrix(); lumps.setMatrixAt(k, d.matrix);
    }
    d.scale.set(1, 1, 1);
    g.add(lumps);
    // roots and drips hanging from the ceiling
    const nh = Math.floor(L.cells.length * 0.8);
    const hang = new THREE.InstancedMesh(new THREE.ConeGeometry(0.09, 1, 5), toon(new THREE.Color(rockC).multiplyScalar(0.85), { flatShading: true }), Math.max(1, nh));
    for (let k = 0; k < nh; k++) {
      const [i, j] = L.cells[Math.floor(R() * L.cells.length)]; const [x, z] = toWorld(L, i, j), h = 0.25 + R() * 0.7;
      d.position.set(x + (R() - 0.5) * 2.6, 3.2 - h / 2 + 0.02, z + (R() - 0.5) * 2.6); d.rotation.set(Math.PI, R() * 6, 0); d.scale.set(0.6 + R() * 0.8, h, 0.6 + R() * 0.8); d.updateMatrix(); hang.setMatrixAt(k, d.matrix);
    }
    d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
    g.add(hang);
    // pebbles
    const peb = L.decor.filter((x) => x.kind === 'pebble');
    const pm = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.12), toon(new THREE.Color(rockC).multiplyScalar(1.3), { flatShading: true }), Math.max(1, peb.length * 3));
    let pc = 0;
    for (const p of peb) for (let k = 0; k < 3; k++) { const [x, z] = toWorld(L, p.i, p.j); d.position.set(x + p.ox + (R() - 0.5) * 0.5, 0.02, z + p.oz + (R() - 0.5) * 0.5); d.scale.set(0.6 + R(), 0.4 + R() * 0.3, 0.6 + R()); d.rotation.y = R() * 6; d.updateMatrix(); pm.setMatrixAt(pc++, d.matrix); }
    pm.count = pc; g.add(pm);
    d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
    // glowing mushrooms in little clusters: cute, and they're how you see anything at all
    const base = L.decor.filter((x) => x.kind === 'shroom'), shrooms = [];
    for (const m of base) { shrooms.push(m); if (m.s > 1.1) for (let k = 0; k < 2; k++) shrooms.push({ ...m, ox: m.ox + (R() - 0.5) * 0.5, oz: m.oz + (R() - 0.5) * 0.5, s: m.s * 0.5 }); }
    const stem = new THREE.InstancedMesh(cyl(0.035, 0.055, 1, 7), act === 1 ? M.stem : M.flesh, Math.max(1, shrooms.length));
    const capMats = act === 1 ? M.shroomCaps : M.shroomCaps.map(() => new THREE.MeshBasicMaterial({ color: act === 2 ? 0xc02040 : 0xff6020 }));
    const capGeo = new THREE.SphereGeometry(0.16, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const caps = capMats.map((m) => new THREE.InstancedMesh(capGeo, m, Math.max(1, shrooms.length)));
    const gills = new THREE.InstancedMesh(new THREE.CircleGeometry(0.155, 12), toon(act === 1 ? 0xf0e0d0 : 0x5a1018, { side: THREE.DoubleSide }), Math.max(1, shrooms.length));
    const spots = new THREE.InstancedMesh(sph(0.025, 6, 4), new THREE.MeshBasicMaterial({ color: act === 1 ? 0xffffff : 0x200008 }), Math.max(1, shrooms.length * 3));
    const counts = [0, 0, 0, 0]; let sc = 0;
    shrooms.forEach((m, k) => {
      const [x, z] = toWorld(L, m.i, m.j); const h = 0.15 + m.s * 0.25, cs = 0.6 + m.s * 0.6, px = x + m.ox, pz = z + m.oz;
      d.position.set(px, h / 2, pz); d.scale.set(1, h, 1); d.updateMatrix(); stem.setMatrixAt(k, d.matrix);
      const c = Math.min(3, Math.floor(m.hue * 4)); d.position.y = h; d.scale.setScalar(cs); d.updateMatrix(); caps[c].setMatrixAt(counts[c]++, d.matrix);
      d.rotation.x = Math.PI / 2; d.position.y = h - 0.002; d.updateMatrix(); gills.setMatrixAt(k, d.matrix); d.rotation.x = 0;
      for (let q = 0; q < 3; q++) { const a = q * 2.1 + m.hue * 6, el = 0.5 + q * 0.25; d.position.set(px + Math.cos(a) * Math.cos(el) * 0.155 * cs, h + Math.sin(el) * 0.155 * cs, pz + Math.sin(a) * Math.cos(el) * 0.155 * cs); d.scale.setScalar(cs); d.updateMatrix(); spots.setMatrixAt(sc++, d.matrix); }
    });
    stem.count = shrooms.length; gills.count = shrooms.length; spots.count = sc;
    caps.forEach((c, i) => { c.count = counts[i]; g.add(c); }); g.add(stem, gills, spots);
    d.scale.set(1, 1, 1);
    for (let k = 0; k < Math.min(10, base.length); k++) {
      const m = base[Math.floor((k / 10) * base.length)]; const [x, z] = toWorld(L, m.i, m.j);
      const l = new THREE.PointLight(act === 1 ? [0xffb3c7, 0xb8e0ff, 0xd8c4ff, 0xfff0a8][Math.min(3, Math.floor(m.hue * 4))] : 0xff2040, act === 1 ? 2.2 : 1.6, 5, 2); l.position.set(x + m.ox, 0.5, z + m.oz); g.add(l);
    }
    // drifting spores
    const sp = new Float32Array(160 * 3);
    for (let k = 0; k < 160; k++) { sp[k * 3] = (R() - 0.5) * 16; sp[k * 3 + 1] = R() * 3; sp[k * 3 + 2] = (R() - 0.5) * 16; }
    this.spores = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)), new THREE.PointsMaterial({ color: act === 1 ? 0xc8ffe0 : 0xff5030, size: 0.035, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.spores.frustumCulled = false; g.add(this.spores);
    // glimmer and amber, each with a soft glow round it
    this.items = L.pickups.map((p) => { const [x, z] = toWorld(L, p.i, p.j); return { x: x + p.ox, z: z + p.oz, kind: p.kind, got: false, ph: Math.random() * 6 }; });
    const gl = this.items.filter((x) => x.kind === 'glimmer'), am = this.items.filter((x) => x.kind === 'amber');
    const glGeo = new THREE.OctahedronGeometry(0.11); glGeo.scale(1, 1.7, 1);
    this.glMesh = new THREE.InstancedMesh(glGeo, M.glimmer, Math.max(1, gl.length)); this.glMesh.count = gl.length;
    this.glHalo = new THREE.InstancedMesh(sph(0.28, 10, 8), M.glimmerHalo, Math.max(1, gl.length)); this.glHalo.count = gl.length;
    this.amMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.16), M.amber, Math.max(1, am.length)); this.amMesh.count = am.length;
    this.amHalo = new THREE.InstancedMesh(sph(0.34, 10, 8), M.amberHalo, Math.max(1, am.length)); this.amHalo.count = am.length;
    gl.forEach((it, k) => { it.mesh = this.glMesh; it.halo = this.glHalo; it.k = k; }); am.forEach((it, k) => { it.mesh = this.amMesh; it.halo = this.amHalo; it.k = k; });
    g.add(this.glMesh, this.amMesh, this.glHalo, this.amHalo);
    // where you came in: a knotted rope down from a square of warm light
    const [sx, sz] = toWorld(L, ...L.start);
    this.ropePos = { x: sx, z: sz };
    const rope = new THREE.Group(); rope.position.set(sx, 0, sz); g.add(rope);
    add(rope, cyl(0.03, 0.03, 3.2, 7), M.rope, 0, 1.6, 0);
    for (let y = 0.4; y < 3; y += 0.55) add(rope, sph(0.055, 8, 6), M.rope, 0, y, 0).scale.y = 0.8;
    add(rope, box(0.9, 0.02, 0.9), new THREE.MeshBasicMaterial({ color: act === 1 ? 0xffd890 : 0xff6040 }), 0, 3.17, 0);
    for (const s of [-1, 1]) { add(rope, box(1.1, 0.1, 0.1), M.woodD, 0, 3.12, s * 0.5); add(rope, box(0.1, 0.1, 0.9), M.woodD, s * 0.5, 3.12, 0); }
    add(rope, cyl(0.6, 0.45, 2.9, 16, 1, true), glow(act === 1 ? 0xffe0a0 : 0xff4020, 0.05), 0, 1.65, 0);
    const ropeLight = new THREE.PointLight(0xfff0c0, 2, 4, 2); ropeLight.position.set(sx, 2.8, sz); g.add(ropeLight);
    rope.userData.floor = true; this.pickable(rope, { type: 'rope' });
    // the way down: a dark hole in a ring of stones
    this.stairsPos = null; this.stairsRing = null;
    if (L.stairs) {
      const [tx, tz] = toWorld(L, ...L.stairs); this.stairsPos = { x: tx, z: tz };
      const hole = add(g, new THREE.CircleGeometry(0.85, 24), M.hole, tx, 0.04, tz); hole.rotation.x = -Math.PI / 2;
      for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, st = add(g, new THREE.DodecahedronGeometry(0.16), toon(new THREE.Color(rockC).multiplyScalar(1.4), { flatShading: true }), tx + Math.cos(a) * 1.0, 0.06, tz + Math.sin(a) * 1.0, a); st.scale.set(1.3, 0.7, 1); }
      this.stairsRing = add(g, new THREE.TorusGeometry(0.88, 0.035, 6, 32), new THREE.MeshBasicMaterial({ color: 0x9fe0c0 }), tx, 0.07, tz); this.stairsRing.rotation.x = -Math.PI / 2;
      hole.userData.floor = true; this.pickable(hole, { type: 'stairs' });
    }
    // braziers: stone bowls on three feet
    this.braziers = L.braziers.map(([i, j]) => {
      const [x, z] = toWorld(L, i, j);
      const b = new THREE.Group(); b.position.set(x, 0, z); g.add(b);
      const sm = toon(0x7a7080, { flatShading: true });
      for (let k = 0; k < 3; k++) { const a = k * 2.094, f = add(b, cyl(0.04, 0.06, 0.55, 6), sm, Math.cos(a) * 0.18, 0.27, Math.sin(a) * 0.18); f.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); }
      add(b, new THREE.SphereGeometry(0.32, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon(0x6a6070, { side: THREE.DoubleSide, flatShading: true }), 0, 0.82, 0);
      add(b, new THREE.TorusGeometry(0.32, 0.03, 6, 18), sm, 0, 0.82, 0).rotation.x = Math.PI / 2;
      for (let k = 0; k < 6; k++) add(b, new THREE.DodecahedronGeometry(0.06), toon(0x2a2224), Math.cos(k) * 0.12, 0.66, Math.sin(k) * 0.12);
      const fire = new THREE.Group(); fire.position.y = 0.7; b.add(fire); fire.visible = false;
      for (let k = 0; k < 4; k++) add(fire, FLAME, k % 2 ? M.flameB : M.flameA, Math.cos(k * 1.6) * 0.07, 0.0, Math.sin(k * 1.6) * 0.07).scale.setScalar(k % 2 ? 0.75 : 1.05);
      const light = new THREE.PointLight(0xffa040, 0, 8, 1.5); light.position.y = 1.1; b.add(light);
      return { x, z, lit: false, fire, light };
    });
    if (this.stairsRing && this.braziers.length) this.stairsRing.material.color.set(0x604040);
    // a note, weighed down with a pebble
    this.notePos = null; this.noteMesh = null;
    if (L.note) {
      const [x, z] = toWorld(L, ...L.note);
      const n = new THREE.Group(); n.position.set(x, 0, z); n.rotation.y = R() * 3; g.add(n);
      add(n, box(0.26, 0.006, 0.34), M.paper, 0, 0.05, 0);
      for (let k = 0; k < 5; k++) add(n, box(0.18 - (k % 2) * 0.05, 0.002, 0.012), toon(0x8a7a6a), -0.01, 0.054, -0.11 + k * 0.05);
      add(n, new THREE.DodecahedronGeometry(0.05), toon(0x8a8a90, { flatShading: true }), 0.08, 0.08, 0.1).scale.y = 0.6;
      n.userData.floor = true; this.pickable(n, { type: 'note' }); this.noteMesh = n; this.notePos = { x, z };
      const gw = new THREE.PointLight(0xfff6dc, 1.5, 3, 2); gw.position.set(x, 0.6, z); g.add(gw);
    }
    g.position.y = -40;
    this.hub.visible = false;
    this.scene.background = new THREE.Color(0x000000);
    this.scene.fog = new THREE.Fog(0x000000, 2, 14);
    this.hemi.intensity = act === 1 ? 0.14 : 0.07;
    this.hemi.color.set(act === 1 ? 0x9fc0ff : 0xff6060);
    this.hand.visible = true; this.axe.visible = !!this.axeWanted;
    this.player.mode = 'floor';
    this.player.x = sx + 0.8; this.player.z = sz; this.player.yaw = Math.random() * 6; this.player.pitch = 0;
    if (!this.free(this.player.x, this.player.z)) this.player.x = sx;
  }

  goHub() {
    if (this.floorGroup) { this.scene.remove(this.floorGroup); this.floorGroup = null; }
    this.pickables = this.pickables.filter((p) => !p.userData.floor);
    this.items = null; this.braziers = []; this.stairsRing = null; this.spores = null;
    this.hub.visible = true; this.hand.visible = false; this.axe.visible = false;
    this.scene.background = new THREE.Color(0x1a1010); this.scene.fog = null;
    this.hemi.intensity = this.act === 1 ? 0.9 : 0.35; this.hemi.color.set(this.act === 1 ? 0xfff0dd : 0xffb0a0);
    this.lantern.intensity = 0;
    Object.assign(this.player, { mode: 'hub', x: -1.0, z: 0.4, yaw: -1.25, pitch: -0.15 });
    this.L = null;
  }

  // ------------------------------------------------ lantern
  setLantern(radius, frac, flicker = 0) {
    const r = radius * (0.35 + 0.65 * Math.min(1, frac * 1.6));
    this.lantern.distance = r * 2.4; this.lantern.intensity = (frac > 0 ? 3 + r * 1.2 : 0) * (1 - flicker * Math.random());
    if (this.scene.fog) { this.scene.fog.near = r * 0.4; this.scene.fog.far = r * 2.4 + 2; }
    const f = frac > 0 ? 0.4 + 0.8 * frac + Math.random() * 0.1 : 0.001;
    this.flame.scale.set(f, f * 1.7, f); this.flameHalo.scale.setScalar(f);
    return r;
  }

  // ------------------------------------------------ moving about
  free(x, z) {
    const r = 0.3;
    if (this.player.mode === 'hub') {
      const b = this.hubBounds;
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false;
      return !this.hubBlocks.some(([x0, z0, x1, z1]) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r);
    }
    const L = this.L; if (!L) return false;
    for (const [dx, dz] of [[r, r], [-r, r], [r, -r], [-r, -r]]) { const [i, j] = toCell(L, x + dx, z + dz); if (solid(L, i, j)) return false; }
    return true;
  }
  move(dt, ix, iy, speed) {
    const p = this.player;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = -fz, rz = fx;
    const mx = (fx * iy + rx * ix) * speed * dt, mz = (fz * iy + rz * ix) * speed * dt;
    if (!mx && !mz) return 0;
    if (this.free(p.x + mx, p.z + mz)) { p.x += mx; p.z += mz; }
    else if (this.free(p.x + mx, p.z)) p.x += mx;
    else if (this.free(p.x, p.z + mz)) p.z += mz;
    const m = Math.hypot(mx, mz); p.bob += m * 2.6; return m;
  }

  // collect what's within reach; returns what was picked up
  collect(r) {
    if (!this.items) return [];
    const p = this.player, out = [];
    for (const it of this.items) {
      if (it.got) continue;
      const d = Math.hypot(it.x - p.x, it.z - p.z);
      if (d < r) { it.got = true; out.push(it); }
      else if (d < r + 1.6) { it.x += (p.x - it.x) * 0.06; it.z += (p.z - it.z) * 0.06; }
    }
    return out;
  }
  left() { return this.items ? this.items.filter((x) => !x.got && x.kind === 'glimmer').length : 0; }

  // ------------------------------------------------ gore and sparkle
  burst(x, y, z, color, n = 12, speed = 2.4, size = 0.05) {
    const mat = new THREE.MeshBasicMaterial({ color }), geo = new THREE.BoxGeometry(size, size, size);
    const base = this.player.mode === 'floor' ? -40 : 0;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, base + y, z); m.rotation.set(Math.random() * 3, Math.random() * 3, 0); this.scene.add(m);
      this.particles.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed), life: 0.7 + Math.random() * 0.7, floor: base + 0.02 + Math.random() * 0.01 });
    }
    while (this.particles.length > 600) this.scene.remove(this.particles.shift().m);
  }
  // each splat sits a hair above the last, so overlapping ones never flicker
  splat(x, z, s = 1) {
    if (!this.floorGroup) return;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.4 * s + Math.random() * 0.4 * s, 12), M.blood);
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.008 + (this.splats++ % 50) * 0.0005, z); this.floorGroup.add(m);
  }

  // what the crosshair is on
  pickAt(reach = 2.6) {
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera); this.raycaster.far = reach;
    const vis = this.pickables.filter((o) => { let p = o; while (p) { if (p.visible === false) return false; p = p.parent; } return true; });
    const hits = this.raycaster.intersectObjects(vis, true);
    for (const h of hits) { let o = h.object; while (o && !o.userData.pick) o = o.parent; if (o) return o.userData.pick; }
    // things on the floor are easy to miss: count them when you're standing on them
    const p = this.player;
    if (p.mode === 'floor') {
      if (this.ropePos && Math.hypot(this.ropePos.x - p.x, this.ropePos.z - p.z) < 1.3) return { type: 'rope' };
      if (this.stairsPos && Math.hypot(this.stairsPos.x - p.x, this.stairsPos.z - p.z) < 1.4) return { type: 'stairs' };
      if (this.notePos && this.noteMesh?.visible && Math.hypot(this.notePos.x - p.x, this.notePos.z - p.z) < 1.2) return { type: 'note' };
    }
    return null;
  }

  setAct(act) {
    this.act = act;
    if (act >= 2) {
      for (const [m, c] of ACT2) m.color.set(c);
      this.hearthLight.color.set(0xff3020); this.tableLight.intensity = act >= 3 ? 0 : 1.5;
      this.lampHalo.visible = act < 3;
    }
    this.shawl.visible = act < 3;
  }

  update(dt) {
    this.time += dt;
    const p = this.player, base = p.mode === 'floor' ? -40 : 0, t = this.time;
    this.camera.position.set(p.x, base + 1.55 + Math.sin(p.bob) * 0.035, p.z);
    this.camera.rotation.set(p.pitch, p.yaw, this.camera.rotation.z * 0.85);
    this.hand.position.y = -0.34 + Math.sin(p.bob * 0.5) * 0.012;
    this.hand.rotation.x = Math.sin(t * 1.3) * 0.02;
    // the hatchet: rests low, chops across
    if (this.axe.visible) {
      this.axeT = Math.max(0, (this.axeT || 0) - dt);
      const k = this.axeT > 0 ? Math.sin((1 - this.axeT / 0.28) * Math.PI) : 0;
      this.axe.position.set(-0.36 + k * 0.3, -0.42 + Math.sin(p.bob * 0.5 + 1) * 0.012 + k * 0.08, -0.6 - k * 0.15);
      this.axe.rotation.set(0.15 - k * 1.4, 0.25 + k * 0.4, 0.35 - k * 0.9);
    }
    if (this.items) {
      const d = new THREE.Object3D();
      for (const it of this.items) {
        d.position.set(it.x, it.got ? -5 : 0.5 + Math.sin(t * 2 + it.ph) * 0.08, it.z);
        d.rotation.set(0, t * 1.5 + it.ph, 0); d.scale.setScalar(it.got ? 0 : 1); d.updateMatrix(); it.mesh.setMatrixAt(it.k, d.matrix);
        d.scale.setScalar(it.got ? 0 : 0.9 + Math.sin(t * 3 + it.ph) * 0.15); d.updateMatrix(); it.halo.setMatrixAt(it.k, d.matrix);
      }
      for (const m of [this.glMesh, this.amMesh, this.glHalo, this.amHalo]) m.instanceMatrix.needsUpdate = true;
    }
    if (this.spores) {
      const a = this.spores.geometry.attributes.position;
      for (let k = 0; k < a.count; k++) {
        let x = a.getX(k) + Math.sin(t * 0.5 + k) * dt * 0.15, y = a.getY(k) + dt * 0.08, z = a.getZ(k) + Math.cos(t * 0.4 + k * 1.3) * dt * 0.15;
        if (x - p.x > 8) x -= 16; if (x - p.x < -8) x += 16; if (z - p.z > 8) z -= 16; if (z - p.z < -8) z += 16; if (y > 3) y = 0;
        a.setXYZ(k, x, y, z);
      }
      a.needsUpdate = true;
    }
    if (this.stairsRing) this.stairsRing.scale.setScalar(1 + Math.sin(t * 3) * 0.05);
    for (const b of this.braziers || []) if (b.lit) b.fire.children.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * 12 + b.x + i * 2) * 0.2; });
    if (this.hub.visible) {
      this.flames.forEach((f, i) => { const k = f.userData.s; f.scale.set(k * (1 + Math.sin(t * 9 + i) * 0.1), k * (1 + Math.sin(t * 13 + i * 1.7) * 0.25), k); f.rotation.z = Math.sin(t * 7 + i * 2) * 0.12; });
      this.hearthLight.intensity = (this.act >= 3 ? 2 : 4) + Math.sin(t * 11) * 0.4 + Math.sin(t * 23) * 0.2;
      this.chair.rotation.x = this.act >= 2 ? Math.sin(t * 1.6) * 0.12 : 0;
      this.pendulum.rotation.x = Math.sin(t * Math.PI) * 0.25;
      this.curtains.forEach((c, i) => { c.rotation.x = Math.sin(t * 0.7 + i) * 0.015; });
    }
    for (const q of this.particles) {
      q.life -= dt; q.v.y -= 9 * dt; q.m.position.addScaledVector(q.v, dt);
      if (q.m.position.y < q.floor) { q.m.position.y = q.floor; q.v.multiplyScalar(0.3); }
      if (q.life <= 0) this.scene.remove(q.m);
    }
    this.particles = this.particles.filter((q) => q.life > 0);
    // test view: everything lit, no fog
    if (this.bright) { this.hemi.intensity = 1.6; if (this.scene.fog) { this.scene.fog.near = 400; this.scene.fog.far = 500; } }
    this.renderer.render(this.scene, this.camera);
  }
}
