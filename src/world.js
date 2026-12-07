// Everything you can see: the cottage, the floors under it, and your lantern.
import * as THREE from 'three';
import { CELL, toWorld, toCell, solid } from './dungeon.js';

const grad = (() => { const d = new Uint8Array([90, 160, 220, 255]); const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
export const toon = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad, ...o });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const add = (p, g, m, x = 0, y = 0, z = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; p.add(o); return o; };

export const M = {
  wood: toon(0xc89a6a), woodD: toon(0x8a5e3c), plaster: toon(0xf3e3cc), rug: toon(0xd8708a), quilt: toon(0x8cc7a8), white: toon(0xfff8ee),
  brass: toon(0xe0b050), paper: toon(0xf6eedc), cork: toon(0xc8a070), fire: new THREE.MeshBasicMaterial({ color: 0xffa040 }),
  rock: toon(0x5f8272), ground: toon(0x3f5d50), moss: toon(0x7fbf7a), stem: toon(0xf4ead8), rope: toon(0xc8a878),
  glimmer: new THREE.MeshBasicMaterial({ color: 0xffe27a }), amber: new THREE.MeshBasicMaterial({ color: 0xff8a2a }),
  hole: new THREE.MeshBasicMaterial({ color: 0x000000 }), red: toon(0x8a0010), blood: new THREE.MeshBasicMaterial({ color: 0x6a0008 }),
  felt: toon(0x2a2430), button: toon(0xf4f0e8), eye: new THREE.MeshBasicMaterial({ color: 0x0a0505 }), flesh: toon(0xb05a5a),
  shroomCaps: [0xffb3c7, 0xb8e0ff, 0xd8c4ff, 0xfff0a8].map((c) => new THREE.MeshBasicMaterial({ color: c })),
};

export class World {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.5 : 1));
    this.renderer.shadowMap.enabled = quality === 'high';
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.1;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 200);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.time = 0; this.act = 1;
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

  // ------------------------------------------------ your lantern, in your hand
  buildHand() {
    const g = this.hand = new THREE.Group(); g.position.set(0.32, -0.34, -0.55); this.camera.add(g);
    add(g, new THREE.CylinderGeometry(0.06, 0.07, 0.03, 10), M.brass, 0, -0.08, 0);
    add(g, new THREE.CylinderGeometry(0.05, 0.06, 0.03, 10), M.brass, 0, 0.08, 0);
    this.flame = add(g, new THREE.SphereGeometry(0.03, 8, 6), M.fire, 0, 0, 0);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.25 })); g.add(glass);
    add(g, new THREE.TorusGeometry(0.04, 0.006, 4, 12, Math.PI), M.brass, 0, 0.1, 0);
    g.visible = false;
  }

  // ------------------------------------------------ the cottage
  buildHub() {
    const g = this.hub = new THREE.Group(); this.scene.add(g);
    const W = 7, D = 6, H = 2.6;
    add(g, box(W, 0.1, D), M.wood, 0, -0.05, 0);
    for (let i = 0; i < 9; i++) add(g, box(0.02, 0.005, D), M.woodD, -W / 2 + 0.4 + i * 0.78, 0.003, 0);
    add(g, box(W, 0.1, D), M.plaster, 0, H + 0.05, 0);
    for (let i = -2; i <= 2; i++) add(g, box(0.18, 0.18, D), M.woodD, i * 1.4, H - 0.09, 0);
    const wall = (w, x, z, ry) => { add(g, box(w, H, 0.12), M.plaster, x, H / 2, z, ry); add(g, box(w, 0.8, 0.14), M.woodD, x, 0.4, z, ry); };
    wall(W, 0, -D / 2, 0); wall(W, 0, D / 2, 0); wall(D, -W / 2, 0, Math.PI / 2); wall(D, W / 2, 0, Math.PI / 2);
    // the window, with the real sky behind it
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshBasicMaterial({ color: 0x9fd0f0 }));
    this.sky.position.set(0, 1.55, -D / 2 + 0.07); g.add(this.sky);
    add(g, box(1.55, 0.08, 0.1), M.white, 0, 1.03, -D / 2 + 0.1); add(g, box(1.55, 0.08, 0.1), M.white, 0, 2.07, -D / 2 + 0.1);
    add(g, box(0.06, 1.0, 0.1), M.white, 0, 1.55, -D / 2 + 0.1); add(g, box(1.4, 0.05, 0.1), M.white, 0, 1.55, -D / 2 + 0.1);
    for (const sx of [-0.95, 0.95]) add(g, box(0.4, 1.4, 0.05), M.rug, sx, 1.5, -D / 2 + 0.14);
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 90 }, (_, i) => [((i * 37) % 30) / 30 * 1.3 - 0.65, ((i * 53) % 23) / 23 * 0.9 - 0.45 + 1.55, -D / 2 + 0.075]).flat(), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.012 }));
    g.add(this.stars);
    // the hearth
    add(g, box(1.6, 1.3, 0.5), toon(0xb0786a), 0, 0.65, D / 2 - 0.3);
    add(g, box(0.9, 0.7, 0.3), M.hole, 0, 0.4, D / 2 - 0.4);
    this.hearthFire = add(g, new THREE.ConeGeometry(0.22, 0.5, 8), M.fire, 0, 0.3, D / 2 - 0.45);
    this.hearthLight = new THREE.PointLight(0xff9a50, 4, 6, 1.5); this.hearthLight.position.set(0, 0.8, D / 2 - 0.9); g.add(this.hearthLight);
    add(g, box(1.8, 0.08, 0.6), M.woodD, 0, 1.34, D / 2 - 0.3);
    // a rug and Nan's rocking chair
    const rug = add(g, new THREE.CylinderGeometry(1.3, 1.3, 0.02, 24), M.rug, 0.3, 0.01, 1.2); rug.scale.z = 0.7;
    const chair = this.chair = new THREE.Group(); chair.position.set(1.4, 0, 1.9); chair.rotation.y = Math.PI + 0.6; g.add(chair);
    add(chair, box(0.6, 0.06, 0.55), M.woodD, 0, 0.45, 0); add(chair, box(0.6, 0.7, 0.05), M.woodD, 0, 0.8, -0.26);
    for (const sx of [-0.28, 0.28]) { const r = add(chair, new THREE.TorusGeometry(0.5, 0.025, 4, 16, 1.4), M.woodD, sx, 0.5, 0); r.rotation.set(Math.PI, Math.PI / 2, 0.85); }
    add(chair, box(0.45, 0.12, 0.4), M.quilt, 0, 0.53, 0.02);
    // the bed
    const bed = new THREE.Group(); bed.position.set(-2.5, 0, 1.7); g.add(bed);
    add(bed, box(1.6, 0.35, 2.1), M.woodD, 0, 0.2, 0); add(bed, box(1.5, 0.15, 1.6), M.quilt, 0, 0.45, 0.2);
    add(bed, box(1.0, 0.14, 0.45), M.white, 0, 0.45, -0.75); add(bed, box(1.6, 0.9, 0.1), M.woodD, 0, 0.45, -1.05);
    this.pickable(bed, { type: 'bed' });
    // the table, Nan's letter, and a lamp
    add(g, box(1.3, 0.06, 0.8), M.wood, 1.6, 0.76, -1.4);
    for (const [x, z] of [[1.0, -1.75], [2.2, -1.75], [1.0, -1.05], [2.2, -1.05]]) add(g, box(0.06, 0.76, 0.06), M.woodD, x, 0.38, z);
    this.letter = add(g, box(0.22, 0.005, 0.3), M.paper, 1.4, 0.8, -1.35, 0.3); this.pickable(this.letter, { type: 'letter' });
    add(g, new THREE.CylinderGeometry(0.07, 0.09, 0.2, 10), M.brass, 2.0, 0.89, -1.55);
    this.tableLight = new THREE.PointLight(0xffd59a, 4, 4, 1.5); this.tableLight.position.set(2.0, 1.1, -1.55); g.add(this.tableLight);
    add(g, new THREE.SphereGeometry(0.06, 8, 6), M.fire, 2.0, 1.03, -1.55);
    // the board where you plan
    const board = add(g, box(0.05, 1.2, 1.8), M.cork, W / 2 - 0.09, 1.5, -0.4);
    for (let i = 0; i < 10; i++) add(board, box(0.01, 0.16 + (i % 3) * 0.04, 0.2), [M.paper, toon(0xffd0dc), toon(0xd0f0d8)][i % 3], -0.03, -0.4 + (i % 4) * 0.25, -0.7 + Math.floor(i / 4) * 0.55 + (i % 2) * 0.1);
    this.pickable(board, { type: 'board' });
    // the hatch
    const hatch = this.hatch = add(g, box(1.0, 0.04, 1.0), M.woodD, -1.6, 0.02, -1.4);
    add(hatch, new THREE.TorusGeometry(0.08, 0.015, 4, 12), M.brass, 0.3, 0.03, 0).rotation.x = Math.PI / 2;
    this.pickable(hatch, { type: 'hatch' });
    // Nan's trunk, locked
    const trunk = this.trunk = new THREE.Group(); trunk.position.set(-2.9, 0, -2.3); trunk.rotation.y = 0.3; g.add(trunk);
    add(trunk, box(0.9, 0.5, 0.55), toon(0x7a4a6a), 0, 0.25, 0); add(trunk, box(0.92, 0.06, 0.57), M.brass, 0, 0.5, 0);
    add(trunk, box(0.12, 0.14, 0.04), M.brass, 0, 0.35, 0.29);
    this.pickable(trunk, { type: 'trunk' });
    // a clock that tells the real time
    this.clockCanvas = document.createElement('canvas'); this.clockCanvas.width = this.clockCanvas.height = 128;
    this.clockTex = new THREE.CanvasTexture(this.clockCanvas);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), new THREE.MeshBasicMaterial({ map: this.clockTex }));
    face.position.set(-W / 2 + 0.07, 1.85, 0.6); face.rotation.y = Math.PI / 2; g.add(face);
    add(g, new THREE.TorusGeometry(0.29, 0.03, 6, 24), M.woodD, -W / 2 + 0.07, 1.85, 0.6, Math.PI / 2);
    this.pickable(face, { type: 'clock' });
    this.drawClock();
    // shelves with jars
    add(g, box(0.3, 0.04, 1.4), M.wood, -W / 2 + 0.2, 1.3, -1.2);
    for (let i = 0; i < 5; i++) add(g, new THREE.CylinderGeometry(0.07, 0.07, 0.18, 10), new THREE.MeshBasicMaterial({ color: [0xffe27a, 0xb8e0ff, 0xffb3c7, 0xd8c4ff, 0xc8f0a8][i], transparent: true, opacity: 0.8 }), -W / 2 + 0.2, 1.42, -1.75 + i * 0.27);
    this.hubBounds = { x0: -W / 2 + 0.35, x1: W / 2 - 0.35, z0: -D / 2 + 0.35, z1: D / 2 - 0.65 };
    this.hubBlocks = [[-3.3, 0.6, -1.7, 2.8], [0.95, -1.85, 2.25, -0.95], [-3.4, -2.7, -2.4, -1.9], [-0.8, 2.4, 0.8, 3]];
  }

  drawClock() {
    const c = this.clockCanvas.getContext('2d'), d = new Date();
    c.fillStyle = '#fff8ee'; c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#8a5e3c'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.fillRect(64 + Math.sin(a) * 50 - 3, 64 - Math.cos(a) * 50 - 3, 6, 6); }
    const hand = (a, len, w) => { c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.sin(a) * len, 64 - Math.cos(a) * len); c.stroke(); };
    c.strokeStyle = '#4a3f45';
    hand(((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2, 30, 7);
    hand(d.getMinutes() / 60 * Math.PI * 2, 44, 4);
    this.clockTex.needsUpdate = true;
  }

  setSky(night) {
    this.sky.material.color.set(this.act >= 2 ? (night ? 0x0a0204 : 0x401014) : night ? 0x14203c : 0x9fd0f0);
    this.stars.visible = night;
  }

  // ------------------------------------------------ a floor
  buildFloor(L, act) {
    if (this.floorGroup) { this.scene.remove(this.floorGroup); this.floorGroup.traverse((o) => o.geometry?.dispose()); }
    this.pickables = this.pickables.filter((p) => !p.userData.floor);
    const g = this.floorGroup = new THREE.Group(); this.scene.add(g);
    this.L = L;
    const S = L.size * CELL;
    const tint = act === 1 ? null : act === 2 ? 0x6a3a40 : 0x3a1a18;
    const rock = tint ? toon(tint) : M.rock, ground = tint ? toon(act === 2 ? 0x3a1a1e : 0x1e0c0a) : M.ground;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(S, S), ground); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; g.add(fl);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(S, S), rock); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.2; g.add(ceil);
    // walls: only the ones next to open ground
    const walls = [];
    for (let i = 0; i < L.size; i++) for (let j = 0; j < L.size; j++) {
      if (!L.g[i][j]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => !solid(L, i + a, j + b))) walls.push([i, j]);
    }
    const wm = new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, 3.2, CELL), rock, Math.max(1, walls.length));
    const d = new THREE.Object3D();
    walls.forEach(([i, j], k) => { const [x, z] = toWorld(L, i, j); d.position.set(x, 1.6, z); d.updateMatrix(); wm.setMatrixAt(k, d.matrix); });
    wm.receiveShadow = true; g.add(wm);
    // lumps of moss (or worse) on the walls
    const lumps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6), act === 1 ? M.moss : M.flesh, Math.max(1, Math.min(400, walls.length)));
    for (let k = 0; k < Math.min(400, walls.length); k++) {
      const [i, j] = walls[k]; const [x, z] = toWorld(L, i, j);
      d.position.set(x + (Math.random() - 0.5) * 3, Math.random() * 3, z + (Math.random() - 0.5) * 3); d.scale.setScalar(0.4 + Math.random() * 0.8); d.updateMatrix(); lumps.setMatrixAt(k, d.matrix);
    }
    d.scale.setScalar(1);
    g.add(lumps);
    // glowing mushrooms: cute, and they're how you see anything at all
    const shrooms = L.decor.filter((x) => x.kind === 'shroom');
    const stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.05, 1, 6), act === 1 ? M.stem : M.flesh, Math.max(1, shrooms.length));
    const capMats = act === 1 ? M.shroomCaps : M.shroomCaps.map(() => new THREE.MeshBasicMaterial({ color: act === 2 ? 0xc02040 : 0xff6020 }));
    const caps = capMats.map((m) => new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), m, Math.max(1, shrooms.length)));
    const counts = [0, 0, 0, 0];
    shrooms.forEach((m, k) => {
      const [x, z] = toWorld(L, m.i, m.j); const h = 0.15 + m.s * 0.25;
      d.position.set(x + m.ox, h / 2, z + m.oz); d.scale.set(1, h, 1); d.updateMatrix(); stem.setMatrixAt(k, d.matrix);
      const c = Math.min(3, Math.floor(m.hue * 4)); d.position.y = h; d.scale.setScalar(0.6 + m.s * 0.6); d.updateMatrix(); caps[c].setMatrixAt(counts[c]++, d.matrix);
    });
    stem.count = shrooms.length;
    caps.forEach((c, i) => { c.count = counts[i]; g.add(c); }); g.add(stem);
    for (let k = 0; k < Math.min(10, shrooms.length); k++) {
      const m = shrooms[Math.floor((k / 10) * shrooms.length)]; const [x, z] = toWorld(L, m.i, m.j);
      const l = new THREE.PointLight(act === 1 ? [0xffb3c7, 0xb8e0ff, 0xd8c4ff, 0xfff0a8][Math.min(3, Math.floor(m.hue * 4))] : 0xff2040, act === 1 ? 2.2 : 1.6, 5, 2); l.position.set(x + m.ox, 0.5, z + m.oz); g.add(l);
    }
    // glimmer and amber
    this.items = L.pickups.map((p) => { const [x, z] = toWorld(L, p.i, p.j); return { x: x + p.ox, z: z + p.oz, kind: p.kind, got: false, ph: Math.random() * 6 }; });
    const gl = this.items.filter((x) => x.kind === 'glimmer'), am = this.items.filter((x) => x.kind === 'amber');
    this.glMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.13), M.glimmer, Math.max(1, gl.length)); this.glMesh.count = gl.length;
    this.amMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.16), M.amber, Math.max(1, am.length)); this.amMesh.count = am.length;
    gl.forEach((it, k) => { it.mesh = this.glMesh; it.k = k; }); am.forEach((it, k) => { it.mesh = this.amMesh; it.k = k; });
    g.add(this.glMesh, this.amMesh);
    // where you came in: a rope up to the cottage
    const [sx, sz] = toWorld(L, ...L.start);
    this.ropePos = { x: sx, z: sz };
    const rope = add(g, new THREE.CylinderGeometry(0.035, 0.035, 3.2, 6), M.rope, sx, 1.6, sz);
    const ropeLight = new THREE.PointLight(0xfff0c0, 2, 4, 2); ropeLight.position.set(sx, 2.8, sz); g.add(ropeLight);
    rope.userData.floor = true; this.pickable(rope, { type: 'rope' });
    // the way down
    this.stairsPos = null; this.stairsRing = null;
    if (L.stairs) {
      const [tx, tz] = toWorld(L, ...L.stairs); this.stairsPos = { x: tx, z: tz };
      const hole = add(g, new THREE.CircleGeometry(0.85, 20), M.hole, tx, 0.01, tz); hole.rotation.x = -Math.PI / 2;
      this.stairsRing = add(g, new THREE.TorusGeometry(0.9, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: 0x9fe0c0 }), tx, 0.03, tz); this.stairsRing.rotation.x = -Math.PI / 2;
      hole.userData.floor = true; this.pickable(hole, { type: 'stairs' });
    }
    // braziers
    this.braziers = L.braziers.map(([i, j]) => {
      const [x, z] = toWorld(L, i, j);
      const b = new THREE.Group(); b.position.set(x, 0, z); g.add(b);
      add(b, new THREE.CylinderGeometry(0.25, 0.15, 0.7, 8), toon(0x6a6070), 0, 0.35, 0);
      const fire = add(b, new THREE.ConeGeometry(0.18, 0.4, 8), M.fire, 0, 0.9, 0); fire.visible = false;
      const light = new THREE.PointLight(0xffa040, 0, 8, 1.5); light.position.y = 1.1; b.add(light);
      return { x, z, lit: false, fire, light };
    });
    if (this.stairsRing && this.braziers.length) this.stairsRing.material.color.set(0x604040);
    // a note
    this.notePos = null; this.noteMesh = null;
    if (L.note) {
      const [x, z] = toWorld(L, ...L.note);
      const n = add(g, box(0.25, 0.01, 0.32), M.paper, x, 0.02, z, Math.random() * 3);
      n.userData.floor = true; this.pickable(n, { type: 'note' }); this.noteMesh = n; this.notePos = { x, z };
      const glow = new THREE.PointLight(0xfff6dc, 1.5, 3, 2); glow.position.set(x, 0.6, z); g.add(glow);
    }
    g.position.y = -40;
    this.hub.visible = false;
    this.scene.background = new THREE.Color(0x000000);
    this.scene.fog = new THREE.Fog(0x000000, 2, 14);
    this.hemi.intensity = act === 1 ? 0.14 : 0.07;
    this.hemi.color.set(act === 1 ? 0x9fc0ff : 0xff6060);
    this.hand.visible = true;
    this.player.mode = 'floor';
    this.player.x = sx + 0.8; this.player.z = sz; this.player.yaw = Math.random() * 6; this.player.pitch = 0;
    if (!this.free(this.player.x, this.player.z)) this.player.x = sx;
  }

  goHub() {
    if (this.floorGroup) { this.scene.remove(this.floorGroup); this.floorGroup = null; }
    this.pickables = this.pickables.filter((p) => !p.userData.floor);
    this.items = null; this.braziers = []; this.stairsRing = null;
    this.hub.visible = true; this.hand.visible = false;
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
    this.flame.scale.setScalar(0.4 + 0.8 * frac + Math.random() * 0.1);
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
      const m = new THREE.Mesh(geo, mat); m.position.set(x, base + y, z); this.scene.add(m);
      this.particles.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed), life: 0.7 + Math.random() * 0.7, floor: base + 0.02 });
    }
    while (this.particles.length > 600) this.scene.remove(this.particles.shift().m);
  }
  splat(x, z, s = 1) {
    if (!this.floorGroup) return;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.4 * s + Math.random() * 0.4 * s, 10), M.blood);
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.015 + Math.random() * 0.005, z); this.floorGroup.add(m);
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
      M.plaster.color.set(0xb89a8a); M.quilt.color.set(0x7a5a5a); M.rug.color.set(0x8a2a3a); M.wood.color.set(0x8a6a5a);
      this.hearthLight.color.set(0xff3020); this.tableLight.intensity = act >= 3 ? 0 : 1.5;
    }
  }

  update(dt) {
    this.time += dt;
    const p = this.player, base = p.mode === 'floor' ? -40 : 0;
    this.camera.position.set(p.x, base + 1.55 + Math.sin(p.bob) * 0.035, p.z);
    this.camera.rotation.set(p.pitch, p.yaw, this.camera.rotation.z * 0.85);
    this.hand.position.y = -0.34 + Math.sin(p.bob * 0.5) * 0.012;
    if (this.items) {
      const d = new THREE.Object3D();
      for (const it of this.items) {
        d.position.set(it.x, it.got ? -5 : 0.45 + Math.sin(this.time * 2 + it.ph) * 0.08, it.z);
        d.rotation.set(0, this.time * 1.5 + it.ph, 0); d.scale.setScalar(it.got ? 0 : 1); d.updateMatrix(); it.mesh.setMatrixAt(it.k, d.matrix);
      }
      this.glMesh.instanceMatrix.needsUpdate = true; this.amMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.stairsRing) this.stairsRing.scale.setScalar(1 + Math.sin(this.time * 3) * 0.05);
    for (const b of this.braziers || []) if (b.lit) b.fire.scale.y = 1 + Math.sin(this.time * 12 + b.x) * 0.15;
    this.hearthFire.scale.set(1 + Math.sin(this.time * 9) * 0.08, 1 + Math.sin(this.time * 13) * 0.15, 1);
    this.hearthLight.intensity = (this.act >= 3 ? 2 : 4) + Math.sin(this.time * 11) * 0.5;
    this.chair.rotation.x = this.act >= 2 ? Math.sin(this.time * 1.6) * 0.12 : 0;
    for (const q of this.particles) {
      q.life -= dt; q.v.y -= 9 * dt; q.m.position.addScaledVector(q.v, dt);
      if (q.m.position.y < q.floor) { q.m.position.y = q.floor; q.v.multiplyScalar(0.3); }
      if (q.life <= 0) this.scene.remove(q.m);
    }
    this.particles = this.particles.filter((q) => q.life > 0);
    this.renderer.render(this.scene, this.camera);
  }
}
