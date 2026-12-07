// The greenhouse, seen in first person.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------- materials
const ramp = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 1;
  const g = c.getContext('2d');
  ['#777', '#aaa', '#ddd', '#fff'].forEach((col, i) => { g.fillStyle = col; g.fillRect(i, 0, 1, 1); });
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; return t;
})();
const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...o });
const M = {
  floor: toon(0xf3e7d3), tile: toon(0xe9d9c0), frame: toon(0xffffff), wood: toon(0xc8935e), woodD: toon(0x9a6a40),
  pot: toon(0xd9825b), soil: toon(0x5a4030), stem: toon(0x6cbf6a), leaf: toon(0x7fd37c),
  daisy: toon(0xffffff), center: toon(0xf6c443), tulip: toon(0xf47a9a), rose: toon(0xe0485e), sun: toon(0xffcc33),
  moon: toon(0xc9c3ff, { emissive: 0x30285a }), heart: toon(0xc8243a, { emissive: 0x3a0008 }), mother: toon(0x8a1a30, { emissive: 0x200004 }),
  eye: new THREE.MeshBasicMaterial({ color: 0x2a1f24 }), white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  sprout: toon(0xf6eedb), cheek: new THREE.MeshBasicMaterial({ color: 0xf7a5b5 }),
  glass: new THREE.MeshPhongMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.18, shininess: 90, depthWrite: false, side: THREE.DoubleSide }),
  paper: toon(0xf6efdc), brass: toon(0xd8b04a), flesh: toon(0xa8323c, { emissive: 0x2a0004 }), vein: toon(0x6a0a18, { emissive: 0x300008 }),
  blood: new THREE.MeshBasicMaterial({ color: 0x5a0008 }), bone: toon(0xe8dcc4), rot: toon(0x5a2a10, { emissive: 0x401000 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xfff6d0 }), bin: toon(0x8a6a48),
};
export { M };

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function add(parent, geo, mat, x, y, z, ry = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}

// ---------------------------------------------------------------- plant shapes
// Each plant type is drawn from a few instanced parts so a hundred of them cost little.
function petalRing(n, len, wid, tilt, y = 0) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.SphereGeometry(1, 8, 6); g.scale(wid, 0.02 + wid * 0.12, len);
    g.translate(0, 0, len * 0.9); g.rotateX(-tilt); g.rotateY((i / n) * Math.PI * 2); g.translate(0, y, 0);
    parts.push(g.toNonIndexed ? g.toNonIndexed() : g);
  }
  return mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p; }));
}
function cup(r, h, n = 6) { // tulip / rose style cupped bloom
  const parts = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.SphereGeometry(1, 8, 8, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(r * 0.55, h, r * 0.35);
    g.translate(0, 0, r * 0.35); g.rotateX(0.18); g.rotateY((i / n) * Math.PI * 2);
    parts.push(g.toNonIndexed()); parts[i].deleteAttribute('uv');
  }
  return mergeGeometries(parts);
}
const eyesGeo = (() => {
  const a = new THREE.SphereGeometry(0.018, 6, 6); a.translate(-0.035, 0.015, 0.06);
  const b = new THREE.SphereGeometry(0.018, 6, 6); b.translate(0.035, 0.015, 0.06);
  return mergeGeometries([a.toNonIndexed(), b.toNonIndexed()]);
})();
const teethGeo = (() => { // a ring of little teeth around the centre
  const parts = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.ConeGeometry(0.012, 0.05, 4); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.06);
    g.rotateZ((i / 12) * Math.PI * 2); parts.push(g.toNonIndexed());
  }
  const m = mergeGeometries(parts); m.rotateX(-Math.PI / 2); m.rotateX(Math.PI / 2); return m;
})();

const TYPES = {
  daisy: { base: [new THREE.CylinderGeometry(0.11, 0.08, 0.16, 10), M.pot, 0.08], stemH: 0.32, head: petalRing(12, 0.07, 0.025, 0.25), headMat: M.daisy, center: [new THREE.SphereGeometry(0.045, 10, 8), M.center], s: 1 },
  tulip: { base: [box(0.9, 0.3, 0.42), M.wood, 0.15], stemH: 0.5, multi: 3, head: cup(0.12, 0.16), headMat: M.tulip, s: 1 },
  rose: { base: [box(0.08, 2.0, 0.6), M.frame, 1.0], stemH: 1.5, multi: 3, head: cup(0.1, 0.11, 8), headMat: M.rose, s: 1 },
  sun: { base: [new THREE.CylinderGeometry(0.22, 0.18, 0.3, 10), M.pot, 0.15], stemH: 1.9, head: petalRing(18, 0.16, 0.05, 0.1), headMat: M.sun, center: [new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16).rotateX(Math.PI / 2), M.woodD], s: 1.6 },
  moon: { base: [new THREE.SphereGeometry(0.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.soil, 0], stemH: 0.7, head: petalRing(7, 0.14, 0.06, 0.6), headMat: M.moon, center: [new THREE.SphereGeometry(0.05, 8, 8), M.white], s: 1.2 },
  heart: { base: [new THREE.SphereGeometry(0.35, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.flesh, 0], stemH: 0.6, head: new THREE.SphereGeometry(0.22, 14, 12), headMat: M.heart, center: null, s: 1 },
  mother: { base: [new THREE.SphereGeometry(0.7, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.flesh, 0], stemH: 1.6, head: petalRing(9, 0.5, 0.18, 0.5), headMat: M.mother, center: [new THREE.SphereGeometry(0.2, 10, 10), M.bone], s: 1 },
};

function slotsFor(type) {
  const out = [];
  if (type === 'daisy') {
    for (const y of [0.92, 1.52]) {
      for (let i = 0; i < 9; i++) out.push([-4.55, y, -3.8 + i * 0.95, Math.PI / 2]);
      for (const z0 of [-4, 1.6]) for (let i = 0; i < 4; i++) out.push([4.55, y, z0 + i * 0.75, -Math.PI / 2]);
    }
  } else if (type === 'tulip') {
    for (let i = 0; i < 8; i++) out.push([-3.6 + i * 1.03, 0, 4.4, Math.PI]);
    for (const x of [-3.6, -2.6, 2.6, 3.6]) out.push([x, 0, -4.4, 0]);
  } else if (type === 'rose') {
    for (let i = 0; i < 19; i++) for (const sx of [-1, 1]) out.push([sx * 2.55, 0, -6.4 - i * 1.18, sx > 0 ? -Math.PI / 2 : Math.PI / 2]);
  } else if (type === 'sun') {
    for (const z of [-31, -43]) for (let i = 0; i < 12; i++) out.push([-6.6 + i * 1.2, 0, z, z > -37 ? Math.PI : 0]);
  } else if (type === 'moon') {
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; out.push([Math.cos(a) * 4.2, 0, -37 + Math.sin(a) * 4.2, -a - Math.PI / 2]); }
  } else if (type === 'heart') {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) out.push([-3 + i * 2, -7, -3 + j * 2, 0]);
  } else if (type === 'mother') {
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; out.push([Math.cos(a) * 5, -7, Math.sin(a) * 5, -a]); }
  }
  return out;
}

// ---------------------------------------------------------------- the world
export class World {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.5 : 1));
    this.renderer.shadowMap.enabled = quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.05, 400);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.time = 0;
    this.act = 1;
    this.pickables = [];
    this.blockers = [];
    this.open = { hall: false, sunroom: false, library: false, cellar: false, arena: false };
    this.player = { x: 0, y: 1.15, z: 0.3, yaw: 0, pitch: -0.25, seated: true, inCellar: false, bob: 0, vy: 0 };

    this.sky = new THREE.Color(0xbfe3f7);
    this.scene.background = this.sky.clone();
    this.scene.fog = new THREE.Fog(0xbfe3f7, 30, 140);
    this.hemi = new THREE.HemisphereLight(0xfff6e8, 0xb8d8b0, 1.6);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 1.6);
    this.sun.position.set(12, 20, 8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, far: 80 });
    this.scene.add(this.sun, this.sun.target);
    this.cellarLight = new THREE.PointLight(0xff3040, 0, 16, 1.5);
    this.cellarLight.position.set(0, -4.2, 0);
    this.scene.add(this.cellarLight);

    this.buildNursery();
    this.buildHall();
    this.buildSunroom();
    this.buildLibrary();
    this.buildCellar();
    this.buildOutside();
    this.buildPlants();
    this.sprouts = [];
    this.blightList = [];
    this.weeds = [];
    this.particles = [];
    this.raycaster = new THREE.Raycaster();
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  pickable(obj, info) { obj.userData.pick = info; this.pickables.push(obj); return obj; }
  block(x0, z0, x1, z1, area = 'top') { const b = { x0, z0, x1, z1, area }; this.blockers.push(b); return b; }

  // ---------------------------------------------------------------- rooms
  glassRoom(g, x0, z0, x1, z1, h, doors = []) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    add(g, box(w, 0.1, d), M.floor, cx, -0.05, cz);
    // walls: frames every ~1.2 m with glass between
    const walls = [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]];
    for (const [ax, az, bx, bz] of walls) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(len / 1.25));
      const ang = Math.atan2(bz - az, bx - ax);
      for (let i = 0; i <= n; i++) {
        const t = i / n, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
        add(g, box(0.08, h, 0.08), M.frame, px, h / 2, pz);
      }
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(len, h), M.glass);
      pane.position.set((ax + bx) / 2, h / 2, (az + bz) / 2); pane.rotation.y = -ang;
      g.add(pane);
      const sill = add(g, box(len, 0.35, 0.12), M.frame, (ax + bx) / 2, 0.17, (az + bz) / 2); sill.rotation.y = -ang;
      const top = add(g, box(len, 0.08, 0.1), M.frame, (ax + bx) / 2, h, (az + bz) / 2); top.rotation.y = -ang;
    }
    // pitched roof
    const roofH = 1.6;
    for (const side of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(w / 2, roofH), d), M.glass);
      r.position.set(cx + side * w / 4, h + roofH / 2, cz); r.rotation.set(0, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      r.rotateX(-Math.atan2(roofH, w / 2)); r.rotation.order = 'YXZ'; g.add(r);
      for (let i = 0; i <= Math.round(d / 1.25); i++) {
        const beam = add(g, box(Math.hypot(w / 2, roofH), 0.07, 0.07), M.frame, cx + side * w / 4, h + roofH / 2, z0 + i * (d / Math.round(d / 1.25)));
        beam.rotation.z = side * -Math.atan2(roofH, w / 2);
      }
    }
    add(g, box(0.1, 0.1, d), M.frame, cx, h + roofH, cz);
    // doors are gaps the walls leave: drawn as white frames and a door that can swing away
    for (const dr of doors) {
      const door = add(g, box(dr.w, 2.2, 0.06), M.woodD, dr.x, 1.1, dr.z, dr.ry || 0);
      add(door, box(0.08, 0.04, 0.12), M.brass, dr.w * 0.38, 0, 0.04);
      dr.mesh = door;
    }
    return { x0, z0, x1, z1 };
  }

  buildNursery() {
    const g = this.nursery = new THREE.Group(); this.scene.add(g);
    this.doorHall = { x: 0, z: -5, w: 1.6 };
    this.doorLib = { x: 5, z: 0, w: 1.6, ry: Math.PI / 2 };
    this.glassRoom(g, -5, -5, 5, 5, 3, [this.doorHall, this.doorLib]);
    // tiles
    for (let i = -4; i <= 4; i += 2) for (let j = -4; j <= 4; j += 2) if ((i + j) % 4 === 0) add(g, box(1.9, 0.012, 1.9), M.tile, i, 0.006, j);
    // the table, the chair, and the flower
    add(g, box(1.6, 0.08, 0.9), M.wood, 0, 0.78, -0.9);
    for (const [x, z] of [[-0.7, -1.25], [0.7, -1.25], [-0.7, -0.55], [0.7, -0.55]]) add(g, box(0.07, 0.78, 0.07), M.woodD, x, 0.39, z);
    add(g, box(0.5, 0.06, 0.5), M.wood, 0, 0.48, 0.3);
    for (const [x, z] of [[-0.2, 0.1], [0.2, 0.1], [-0.2, 0.5], [0.2, 0.5]]) add(g, box(0.05, 0.48, 0.05), M.woodD, x, 0.24, z);
    add(g, box(0.5, 0.55, 0.05), M.wood, 0, 0.78, 0.55);
    this.block(-0.85, -1.4, 0.85, -0.4);
    const f = this.firstFlower = new THREE.Group();
    f.position.set(0, 0.82, -0.9);
    add(f, new THREE.CylinderGeometry(0.1, 0.075, 0.15, 12), M.pot, 0, 0.075, 0);
    add(f, new THREE.CylinderGeometry(0.09, 0.09, 0.02, 12), M.soil, 0, 0.15, 0);
    add(f, new THREE.CylinderGeometry(0.008, 0.01, 0.3, 6), M.stem, 0, 0.3, 0);
    const lf = add(f, new THREE.SphereGeometry(0.05, 8, 6), M.leaf, 0.04, 0.25, 0); lf.scale.set(1, 0.2, 0.5);
    const head = this.firstHead = new THREE.Group(); head.position.set(0, 0.46, 0); head.rotation.x = 0.5; f.add(head);
    add(head, petalRing(10, 0.06, 0.024, 0.2), M.daisy, 0, 0, 0).rotation.x = Math.PI / 2;
    add(head, new THREE.SphereGeometry(0.035, 10, 8), M.center, 0, 0, 0.005);
    this.firstFace = add(head, eyesGeo, M.eye, 0, 0, -0.03); this.firstFace.scale.setScalar(0.6);
    this.firstTeeth = add(head, teethGeo, M.white, 0, 0, 0.03); this.firstTeeth.visible = false;
    g.add(f);
    this.pickable(f, { type: 'flower', first: true });
    // shelves for daisies
    for (const y of [0.85, 1.45]) {
      add(g, box(0.5, 0.04, 8.8), M.wood, -4.55, y, 0);
      add(g, box(0.5, 0.04, 3.2), M.wood, 4.55, y, -2.8);
      add(g, box(0.5, 0.04, 3.2), M.wood, 4.55, y, 2.8);
    }
    this.block(-5, -4.6, -4.25, 4.6); this.block(4.25, -4.6, 5, -1.1); this.block(4.25, 1.1, 5, 4.6);
    this.block(-4.2, 4.15, 4.2, 5); this.block(-4.2, -5, -2, -4.15); this.block(2, -5, 4.2, -4.15);
    // hatch and compost bin
    const hatch = this.hatch = add(g, box(1.0, 0.04, 1.0), M.woodD, 2.6, 0.02, 2.4);
    add(hatch, box(0.15, 0.04, 0.05), M.brass, 0.3, 0.03, 0);
    this.hatchHole = add(g, box(0.95, 0.01, 0.95), M.eye, 2.6, 0.005, 2.4); this.hatchHole.visible = false;
    this.pickable(hatch, { type: 'hatch' });
    const bin = this.bin = new THREE.Group(); bin.position.set(-3.7, 0, 3.6); g.add(bin);
    add(bin, box(0.9, 0.7, 0.7), M.bin, 0, 0.35, 0);
    for (let i = 0; i < 4; i++) add(bin, box(0.92, 0.03, 0.72), M.woodD, 0, 0.1 + i * 0.18, 0);
    this.binFill = add(bin, box(0.84, 0.04, 0.64), M.soil, 0, 0.66, 0);
    bin.visible = false;
    this.block(-4.2, 3.2, -3.2, 4.0);
    // a note
    this.addNote(g, 'nursery', 4.4, 1.48, -1.45);
  }

  addNote(g, id, x, y, z) {
    const n = add(g, box(0.2, 0.005, 0.28), M.paper, x, y, z, 0.3 + Math.random());
    this.pickable(n, { type: 'note', id });
    (this.notes ||= {})[id] = n;
  }

  buildHall() {
    const g = this.hall = new THREE.Group(); this.scene.add(g);
    this.doorSun = { x: 0, z: -29, w: 1.6 };
    this.glassRoom(g, -3, -29, 3, -5, 3.2, [this.doorSun]);
    add(g, box(1.4, 0.01, 23.6), M.tile, 0, 0.006, -17);
    this.block(-3, -29, -2.25, -5); this.block(2.25, -29, 3, -5);
    this.addNote(g, 'hall', 1.9, 0.02, -24.5);
  }

  buildSunroom() {
    const g = this.sunroom = new THREE.Group(); this.scene.add(g);
    const room = this.glassRoom(g, -8, -45, 8, -29, 3.4, []);
    this.northWall = { x0: -8, x1: 8, z: -45 };
    // the dome and its lamp
    const dome = new THREE.Mesh(new THREE.SphereGeometry(7.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.glass);
    dome.position.set(0, 3.4, -37); g.add(dome);
    for (let i = 0; i < 12; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.05, 4, 24, Math.PI), M.frame);
      rib.position.set(0, 3.4, -37); rib.rotation.y = (i / 12) * Math.PI; g.add(rib);
    }
    this.lamp = add(g, new THREE.SphereGeometry(0.9, 20, 16), M.lamp, 0, 9.2, -37);
    this.lampLight = new THREE.PointLight(0xfff0c0, 30, 26, 1.4); this.lampLight.position.set(0, 8.5, -37); g.add(this.lampLight);
    // the thing in the dome: hidden inside the lamp until you know
    this.lampEye = add(g, new THREE.SphereGeometry(0.35, 16, 12), M.eye, 0, 9.2, -36.25); this.lampEye.visible = false;
    add(g, new THREE.CylinderGeometry(0.6, 0.6, 0.45, 16), M.frame, 0, 0.22, -37);
    this.block(-0.7, -37.7, 0.7, -36.3);
    this.block(-8, -31.4, 8, -30.6); this.block(-8, -43.4, 8, -42.6);
    // a bench
    add(g, box(1.6, 0.08, 0.5), M.wood, 6, 0.45, -37);
    this.block(5.1, -37.3, 6.9, -36.7);
    this.addNote(g, 'sunroom', 6.2, 0.5, -37);
    this.pickable(this.lamp, { type: 'lamp' });
  }

  buildLibrary() {
    const g = this.library = new THREE.Group(); this.scene.add(g);
    this.glassRoom(g, 5, -4, 15, 4, 3, []);
    for (const z of [-3.6, 3.6]) for (let i = 0; i < 4; i++) {
      const sh = add(g, box(2, 2.4, 0.5), M.woodD, 7 + i * 2.2, 1.2, z);
      for (let k = 0; k < 4; k++) for (let b = 0; b < 8; b++) add(sh, box(0.2, 0.36, 0.3), toon([0xe8a0a8, 0xa8d8b0, 0xf2d48a, 0xa8c4e8][(b + k + i) % 4]), -0.85 + b * 0.24, -0.9 + k * 0.55, 0.05);
    }
    this.block(5.9, -4, 15, -3.3); this.block(5.9, 3.3, 15, 4);
    add(g, box(1.8, 0.08, 1.0), M.wood, 12, 0.8, 0);
    this.block(11.1, -0.5, 12.9, 0.5);
    this.cabinet = add(g, box(0.9, 1.4, 0.6), M.woodD, 14.4, 0.7, 0);
    add(this.cabinet, box(0.14, 0.14, 0.05), M.brass, -0.3, 0.2, 0);
    this.cabinet.rotation.y = -Math.PI / 2;
    this.block(14, -0.5, 15, 0.5);
    this.pickable(this.cabinet, { type: 'cabinet' });
    this.addNote(g, 'library', 12.3, 0.85, 0.2);
  }

  buildCellar() {
    const g = this.cellar = new THREE.Group(); this.scene.add(g);
    const Y = -7;
    add(g, box(13, 0.1, 13), M.soil, 0, Y - 0.05, 0);
    add(g, box(13, 0.1, 13), M.flesh, 0, Y + 4, 0);
    for (const [x, z, w, d] of [[0, -6.5, 13, 0.3], [0, 6.5, 13, 0.3], [-6.5, 0, 0.3, 13], [6.5, 0, 0.3, 13]]) add(g, box(w, 4, d), M.flesh, x, Y + 2, z);
    // veins over every surface
    const rnd = (a) => (Math.random() - 0.5) * a;
    this.veins = [];
    for (let i = 0; i < 26; i++) {
      const pts = []; let p = new THREE.Vector3(rnd(12), Y + 4, rnd(12));
      for (let k = 0; k < 6; k++) { pts.push(p.clone()); p = p.add(new THREE.Vector3(rnd(3), -0.6 - Math.random() * 0.4, rnd(3))); p.x = THREE.MathUtils.clamp(p.x, -6.3, 6.3); p.z = THREE.MathUtils.clamp(p.z, -6.3, 6.3); }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.05 + Math.random() * 0.07, 6), M.vein);
      g.add(tube); this.veins.push(tube);
    }
    // the root wall, which gives sap when you cut it
    this.rootWall = new THREE.Group(); this.rootWall.position.set(0, Y, -6.2); g.add(this.rootWall);
    for (let i = 0; i < 14; i++) {
      const pts = []; for (let k = 0; k < 5; k++) pts.push(new THREE.Vector3(-3 + i * 0.45 + rnd(0.4), 4 - k, rnd(0.3)));
      this.rootWall.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.16, 7), M.flesh));
    }
    this.pickable(this.rootWall, { type: 'roots' });
    // Wren, in the roots on the far wall
    const w = this.wren = new THREE.Group(); w.position.set(5.6, Y, 2); w.rotation.y = -Math.PI / 2; g.add(w);
    add(w, new THREE.CapsuleGeometry(0.2, 0.7, 4, 8), M.bone, 0, 1.4, 0);
    this.wrenHead = add(w, new THREE.SphereGeometry(0.16, 12, 10), M.bone, 0, 2.1, 0);
    add(this.wrenHead, new THREE.SphereGeometry(0.035, 6, 6), M.eye, -0.05, 0.02, 0.14);
    add(this.wrenHead, new THREE.SphereGeometry(0.035, 6, 6), M.eye, 0.05, 0.02, 0.14);
    add(this.wrenHead, box(0.08, 0.02, 0.01), M.blood, 0, -0.07, 0.15);
    add(w, box(0.12, 0.08, 0.02), M.brass, 0.08, 1.6, 0.2);
    for (let i = 0; i < 9; i++) {
      const pts = []; for (let k = 0; k < 4; k++) pts.push(new THREE.Vector3(rnd(1.2), 2.8 - k * 0.8, rnd(0.5)));
      w.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.06, 5), M.flesh));
    }
    for (let i = 0; i < 8; i++) { const b = add(g, new THREE.CircleGeometry(0.3 + Math.random() * 0.5, 12), M.blood, rnd(10), Y + 0.01, rnd(10)); b.rotation.x = -Math.PI / 2; }
    // the ladder back up
    const ladder = this.ladder = new THREE.Group(); ladder.position.set(2.6, Y, 2.4); g.add(ladder);
    for (const sx of [-0.25, 0.25]) add(ladder, box(0.05, 4, 0.05), M.woodD, sx, 2, 0);
    for (let i = 0; i < 8; i++) add(ladder, box(0.5, 0.04, 0.04), M.woodD, 0, 0.4 + i * 0.5, 0);
    this.pickable(ladder, { type: 'ladder' });
    g.visible = false;
  }

  buildOutside() {
    // gentle hills and a pastel sky, which later turn out to be something else
    const g = this.outside = new THREE.Group(); this.scene.add(g);
    this.ground = add(g, new THREE.CircleGeometry(160, 48), toon(0x9fd89a), 0, -0.12, -20);
    this.ground.rotation.x = -Math.PI / 2;
    this.hills = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, r = 60 + Math.random() * 30;
      const h = add(g, new THREE.SphereGeometry(14 + Math.random() * 10, 16, 10), toon(0x8fcf8a), Math.cos(a) * r, -6, -20 + Math.sin(a) * r);
      h.scale.y = 0.5; this.hills.push(h);
    }
    // the wall of meat pressing on the glass, revealed later
    this.meat = new THREE.Group(); g.add(this.meat); this.meat.visible = false;
    const meatGeo = new THREE.SphereGeometry(1, 10, 8);
    const pos = [[0, -5, 9], [0, -17, 4.5], [0, -37, 9.5], [-9.5, -37, 0], [9.5, -37, 0], [0, -17, -4.5], [-6.5, 0, 0], [16.5, 0, 0], [10, -5, 0], [10, 5, 0], [0, 6.5, 0], [-6.5, -5, 0]];
    for (const [x, z, k] of [[-6.5, -2, 1], [-6.5, 2, 1], [6.5, 4.5, 1], [0, 6.6, 1], [-4.6, -17, 1], [4.6, -20, 1], [-4.6, -10, 1], [4.6, -26, 1], [-9.6, -33, 1], [9.6, -40, 1], [-9.6, -41, 1], [9.6, -32, 1], [16.4, 0, 1], [10, 5.6, 1], [10, -5.6, 1]]) {
      for (let i = 0; i < 4; i++) {
        const m = add(this.meat, meatGeo, M.flesh, x + (Math.random() - 0.5) * 2, 0.6 + i * 0.8, z + (Math.random() - 0.5) * 3);
        m.scale.set(0.8 + Math.random(), 0.7 + Math.random() * 0.6, 0.8 + Math.random());
      }
    }
    void pos;
  }

  // ---------------------------------------------------------------- plants
  buildPlants() {
    const dummy = new THREE.Object3D();
    this.plants = {};
    for (const [type, T] of Object.entries(TYPES)) {
      const slots = slotsFor(type);
      const n = slots.length, multi = T.multi || 1;
      const mk = (geo, mat, count) => { const m = new THREE.InstancedMesh(geo, mat, count); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m); return m; };
      const P = {
        T, slots, multi,
        base: mk(T.base[0], T.base[1], n),
        stem: mk(new THREE.CylinderGeometry(0.012, 0.016, 1, 6), M.stem, n * multi),
        head: mk(T.head, T.headMat, n * multi),
        center: T.center ? mk(T.center[0], T.center[1], n * multi) : null,
        face: mk(eyesGeo, M.eye, n * multi),
        teeth: mk(teethGeo, M.white, n * multi),
        shown: 0, open: new Float32Array(n * multi).fill(1),
      };
      P.base.userData.pick = { type: 'plant', kind: type }; this.pickables.push(P.base);
      P.head.userData.pick = { type: 'plant', kind: type }; this.pickables.push(P.head);
      // bases never move
      slots.forEach(([x, y, z, ry], i) => {
        dummy.position.set(x, y + T.base[2], z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
        P.base.setMatrixAt(i, dummy.matrix);
      });
      this.plants[type] = P;
    }
    this._dummy = dummy;
  }

  // positions of each bloom (for picking, blight and facing)
  bloomPos(type, i, k = 0) {
    const P = this.plants[type]; const [x, y, z, ry] = P.slots[i];
    const T = P.T;
    let ox = 0, oy = 0;
    if (P.multi > 1) {
      if (type === 'tulip') ox = (k - 1) * 0.28;
      if (type === 'rose') { ox = (k - 1) * 0.18; oy = k * 0.35 - 0.2; }
    }
    const c = Math.cos(ry), s = Math.sin(ry);
    const base = T.base[2] * 2;
    return new THREE.Vector3(x + ox * c, y + base + T.stemH + oy, z - ox * s);
  }

  syncPlants(counts) {
    for (const type in this.plants) {
      const P = this.plants[type]; const n = Math.min(counts[type] || 0, P.slots.length);
      if (n === P.shown) continue;
      P.shown = n;
      P.base.count = n;
      P.base.instanceMatrix.needsUpdate = true;
      const m = n * P.multi;
      P.stem.count = P.head.count = P.face.count = P.teeth.count = m;
      if (P.center) P.center.count = m;
    }
  }

  updatePlants(dt, look) {
    const d = this._dummy, t = this.time, cam = this.camera.position;
    const act = this.act, angry = act >= 2;
    for (const type in this.plants) {
      const P = this.plants[type]; if (!P.shown) continue;
      const T = P.T;
      for (let i = 0; i < P.shown; i++) for (let k = 0; k < P.multi; k++) {
        const idx = i * P.multi + k;
        const bp = this.bloomPos(type, i, k);
        const [sx, sy, sz] = P.slots[i];
        const stemBase = sy + T.base[2] * 2;
        // stem
        d.position.set(bp.x, (stemBase + bp.y) / 2, bp.z); d.rotation.set(0, 0, 0);
        d.scale.set(T.s, bp.y - stemBase, T.s); d.updateMatrix(); P.stem.setMatrixAt(idx, d.matrix);
        // the bloom: sways by day, turns to watch you later
        let yaw, pitch;
        if (angry) {
          yaw = Math.atan2(cam.x - bp.x, cam.z - bp.z);
          pitch = -Math.atan2(cam.y - bp.y, Math.hypot(cam.x - bp.x, cam.z - bp.z));
        } else {
          yaw = P.slots[i][3] + Math.sin(t * 0.7 + idx) * 0.25;
          pitch = -0.5 + Math.sin(t * 1.1 + idx * 1.7) * 0.08;
        }
        let open = 1;
        if (type === 'moon') { P.open[idx] += ((look.moon ? 0.15 : 1) - P.open[idx]) * Math.min(1, dt * (look.moon ? 9 : 1.2)); open = P.open[idx]; }
        if (type === 'heart' || type === 'mother') open = 1 + Math.sin(t * 5 + idx) * 0.08 * (type === 'heart' ? 1 : 0.5);
        d.position.copy(bp); d.rotation.set(pitch + Math.PI / 2 * (T.head.type === 'SphereGeometry' ? 0 : 1), yaw, 0, 'YXZ');
        d.scale.setScalar(T.s * open); d.updateMatrix(); P.head.setMatrixAt(idx, d.matrix);
        if (P.center) { P.center.setMatrixAt(idx, d.matrix); }
        // the face sits in front of the centre
        d.rotation.set(pitch, yaw, 0, 'YXZ'); d.scale.setScalar(T.s * (type === 'mother' ? 4 : type === 'sun' ? 2.6 : 1.2)); d.updateMatrix();
        P.face.setMatrixAt(idx, d.matrix);
        if (angry) P.teeth.setMatrixAt(idx, d.matrix);
      }
      P.stem.instanceMatrix.needsUpdate = P.head.instanceMatrix.needsUpdate = P.face.instanceMatrix.needsUpdate = true;
      if (P.center) P.center.instanceMatrix.needsUpdate = true;
      P.teeth.visible = angry; if (angry) P.teeth.instanceMatrix.needsUpdate = true;
    }
  }

  // Is any moonbloom in view? (they only grow while unwatched)
  moonWatched() {
    const P = this.plants.moon; if (!P.shown) return false;
    const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    for (let i = 0; i < P.shown; i++) { const p = this.bloomPos('moon', i); if (p.distanceTo(this.camera.position) < 20 && f.containsPoint(p)) return true; }
    return false;
  }

  // ---------------------------------------------------------------- sprouts
  makeSprout() {
    const g = new THREE.Group();
    const body = add(g, new THREE.SphereGeometry(0.16, 14, 12), M.sprout, 0, 0.17, 0); body.scale.y = 1.1;
    const stem = add(g, new THREE.CylinderGeometry(0.008, 0.01, 0.12, 5), M.stem, 0, 0.38, 0);
    for (const s of [-1, 1]) { const l = add(g, new THREE.SphereGeometry(0.06, 8, 6), M.leaf, s * 0.05, 0.44, 0); l.scale.set(1, 0.25, 0.5); l.rotation.z = s * 0.5; }
    for (const s of [-1, 1]) {
      add(g, new THREE.SphereGeometry(0.02, 6, 6), M.eye, s * 0.055, 0.21, 0.145);
      add(g, new THREE.SphereGeometry(0.022, 6, 6), M.cheek, s * 0.09, 0.16, 0.13).scale.z = 0.3;
      const arm = add(g, new THREE.CapsuleGeometry(0.02, 0.07, 3, 6), M.sprout, s * 0.17, 0.14, 0.02); arm.rotation.z = s * 0.6;
      g.userData['arm' + s] = arm;
    }
    // a mouth that can open far too wide
    const mouth = add(g, new THREE.SphereGeometry(0.03, 10, 8), M.eye, 0, 0.13, 0.15); mouth.scale.set(1, 0.4, 0.3);
    g.userData.mouth = mouth;
    void stem;
    return g;
  }

  syncSprouts(n) {
    const want = Math.min(n, 30);
    while (this.sprouts.length < want) {
      const mesh = this.makeSprout(); const p = this.randomSpot();
      mesh.position.set(p.x, p.y, p.z); this.scene.add(mesh);
      this.sprouts.push({ mesh, target: this.randomSpot(), hop: Math.random() * 6, wait: 0, mode: 'wander' });
    }
    while (this.sprouts.length > want) { const s = this.sprouts.pop(); this.scene.remove(s.mesh); }
  }

  randomSpot() {
    const rooms = [[-4, -3.8, 4, 3.8, 0]];
    if (this.open.hall) rooms.push([-1.6, -27.5, 1.6, -6, 0]);
    if (this.open.sunroom) rooms.push([-6.5, -42, 6.5, -32, 0]);
    if (this.open.library) rooms.push([6, -2.5, 14, 2.5, 0]);
    const r = rooms[Math.floor(Math.random() * rooms.length)];
    return new THREE.Vector3(r[0] + Math.random() * (r[2] - r[0]), r[4], r[1] + Math.random() * (r[3] - r[1]));
  }

  updateSprouts(dt, night) {
    const cam = this.camera.position;
    for (const s of this.sprouts) {
      const m = s.mesh;
      if (s.mode === 'compost') {
        const tx = this.bin.position.x, tz = this.bin.position.z;
        const dx = tx - m.position.x, dz = tz - m.position.z, d = Math.hypot(dx, dz);
        if (d > 0.2) { m.position.x += dx / d * dt * 1.4; m.position.z += dz / d * dt * 1.4; m.rotation.y = Math.atan2(dx, dz); }
        s.hop += dt * 9; m.position.y = Math.abs(Math.sin(s.hop)) * 0.12 + (d < 0.5 ? (0.5 - d) * 1.8 : 0);
        if (d < 0.25) { s.done = true; }
        continue;
      }
      const watching = night || this.act >= 2 && Math.random() < 0.002;
      if (watching || s.wait > 0) {
        s.wait = Math.max(0, s.wait - dt);
        if (watching && s.wait <= 0) s.wait = 2 + Math.random() * 4;
        m.rotation.y += (Math.atan2(cam.x - m.position.x, cam.z - m.position.z) - m.rotation.y) * Math.min(1, dt * 3);
        m.position.y = 0;
        m.userData.mouth.scale.set(1, this.act >= 2 ? 2.2 : 0.4, 0.3);
        continue;
      }
      m.userData.mouth.scale.set(1, 0.4, 0.3);
      const dx = s.target.x - m.position.x, dz = s.target.z - m.position.z, d = Math.hypot(dx, dz);
      if (d < 0.3) { s.target = this.randomSpot(); s.wait = Math.random() * 3; continue; }
      m.position.x += dx / d * dt * 0.9; m.position.z += dz / d * dt * 0.9;
      m.rotation.y = Math.atan2(dx, dz);
      s.hop += dt * 8;
      m.position.y = s.target.y + Math.abs(Math.sin(s.hop)) * 0.1;
      m.userData['arm-1'].rotation.z = -0.6 - Math.sin(s.hop) * 0.4;
      m.userData.arm1.rotation.z = 0.6 + Math.sin(s.hop) * 0.4;
    }
  }

  // A sprout walks to the bin. Calls back when it's in.
  sendToCompost(cb) {
    const s = this.sprouts.find((x) => x.mode !== 'compost');
    if (!s) { cb(); return; }
    s.mode = 'compost'; s.cb = cb;
  }
  finishCompost() {
    for (const s of [...this.sprouts]) if (s.done) {
      this.scene.remove(s.mesh); this.sprouts.splice(this.sprouts.indexOf(s), 1);
      this.burst(this.bin.position.clone().setY(0.7), this.act >= 2 ? 0x8a0010 : 0x5a4030, 30);
      s.cb?.();
    }
  }

  // ---------------------------------------------------------------- particles
  burst(pos, color, n = 12, speed = 2, size = 0.04) {
    const mat = new THREE.MeshBasicMaterial({ color });
    const geo = new THREE.BoxGeometry(size, size, size);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat); m.position.copy(pos); this.scene.add(m);
      this.particles.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed), life: 0.8 + Math.random() * 0.6, floor: pos.y < -3 ? -6.98 : 0.01 });
    }
  }
  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt; p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt);
      if (p.m.position.y < p.floor) { p.m.position.y = p.floor; p.v.set(0, 0, 0); }
      if (p.life <= 0) this.scene.remove(p.m);
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // ---------------------------------------------------------------- rot and weeds
  spawnBlight() {
    const types = Object.keys(this.plants).filter((t) => this.plants[t].shown && t !== 'heart' && t !== 'mother');
    if (!types.length) return null;
    const type = types[Math.floor(Math.random() * types.length)];
    const i = Math.floor(Math.random() * this.plants[type].shown);
    const pos = this.bloomPos(type, i);
    const g = new THREE.Group(); g.position.copy(pos); this.scene.add(g);
    for (let k = 0; k < 7; k++) {
      const s = add(g, new THREE.SphereGeometry(0.05 + Math.random() * 0.05, 8, 6), M.rot, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2);
      s.userData.ph = Math.random() * 6;
    }
    const b = { g, type, age: 0, counted: false };
    this.pickable(g, { type: 'blight', b });
    this.blightList.push(b);
    return b;
  }
  removeBlight(b) {
    this.scene.remove(b.g); this.pickables = this.pickables.filter((p) => p !== b.g);
    this.blightList = this.blightList.filter((x) => x !== b);
    this.burst(b.g.position, 0x6a2a10, 16);
  }

  spawnWeed() {
    const g = new THREE.Group();
    const body = add(g, new THREE.SphereGeometry(0.22, 10, 8), M.flesh, 0, 0.2, 0); body.scale.set(1.2, 0.7, 1.4);
    for (let i = 0; i < 6; i++) { const l = add(g, new THREE.CylinderGeometry(0.02, 0.01, 0.4, 5), M.vein, Math.cos(i) * 0.2, 0.12, Math.sin(i) * 0.25); l.rotation.z = Math.cos(i) * 1.1; l.rotation.x = Math.sin(i) * 1.1; }
    add(g, new THREE.SphereGeometry(0.04, 6, 6), M.white, -0.07, 0.3, 0.26); add(g, new THREE.SphereGeometry(0.04, 6, 6), M.white, 0.07, 0.3, 0.26);
    g.position.set(2.6, 0, 2.4);
    this.scene.add(g);
    const w = { g, hp: 3, target: this.randomSpot(), eating: 0 };
    this.pickable(g, { type: 'weed', w });
    this.weeds.push(w);
    return w;
  }
  updateWeeds(dt) {
    for (const w of this.weeds) {
      const dx = w.target.x - w.g.position.x, dz = w.target.z - w.g.position.z, d = Math.hypot(dx, dz);
      if (d > 0.3) { w.g.position.x += dx / d * dt * 1.6; w.g.position.z += dz / d * dt * 1.6; w.g.rotation.y = Math.atan2(dx, dz); w.eating = 0; }
      else w.eating += dt;
      if (w.eating > 6) w.target = this.randomSpot();
      w.g.children[0].scale.y = 0.7 + Math.sin(this.time * 14) * 0.08;
    }
  }
  hitWeed(w, dmg) {
    w.hp -= dmg; this.burst(w.g.position.clone().setY(0.3), 0x8a0010, 10);
    if (w.hp <= 0) {
      this.scene.remove(w.g); this.pickables = this.pickables.filter((p) => p !== w.g);
      this.weeds = this.weeds.filter((x) => x !== w);
      this.burst(w.g.position.clone().setY(0.3), 0x6a0010, 30, 3);
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- rooms opening
  openRoom(id) {
    this.open[id] = true;
    const swing = (dr) => { if (dr.mesh) { dr.mesh.visible = false; } };
    if (id === 'hall') swing(this.doorHall);
    if (id === 'sunroom') swing(this.doorSun);
    if (id === 'library') swing(this.doorLib);
    if (id === 'cellar') { this.hatch.position.y = 0.6; this.hatch.rotation.x = -1.4; this.hatch.position.z = 1.9; this.hatchHole.visible = true; if (!this.hatchHole.userData.pick) this.pickable(this.hatchHole, { type: 'hatch' }); }
  }

  setAct(act) {
    this.act = act;
    const red = act >= 2;
    this.firstTeeth.visible = red;
    this.meat.visible = act === 2;
    this.hills.forEach((h) => (h.visible = act === 1));
    this.lampEye.visible = red;
    if (red) {
      M.daisy.color.set(0xe8d6d0); M.tulip.color.set(0xb04a64); M.rose.color.set(0x9a1828); M.sun.color.set(0xc89a30); M.stem.color.set(0x4a7a40); M.leaf.color.set(0x5a8a4a);
      M.sprout.color.set(0xd8c8b8); M.floor.color.set(0xb8a890); M.tile.color.set(0xa89878); M.frame.color.set(0xd8d0c8);
      M.lamp.color.set(0xffd0b0);
    }
    if (act === 2) { this.ground.material = toon(0x5a1a20); }
    if (act >= 3) { this.ground.material = toon(0x4a0c10); }
  }

  // ---------------------------------------------------------------- moving about
  walkable(x, z) {
    const p = this.player;
    if (p.inCellar) return Math.abs(x) < 6.1 && Math.abs(z) < 6.1;
    const r = 0.25;
    const inR = (x0, z0, x1, z1) => x > x0 + r && x < x1 - r && z > z0 + r && z < z1 - r;
    if (inR(-5, -5, 5, 5)) return true;
    if (this.open.hall && (inR(-0.8, -5.6, 0.8, -4.4) || inR(-3, -29, 3, -5))) return true;
    if (this.open.sunroom && (inR(-0.8, -29.6, 0.8, -28.4) || inR(-8, -45, 8, -29))) return true;
    if (this.open.library && (inR(4.4, -0.8, 5.6, 0.8) || inR(5, -4, 15, 4))) return true;
    if (this.open.arena && (inR(-2, -47, 2, -44) || Math.hypot(x, z + 90) < 44)) return true;
    return false;
  }
  collide(px, pz) {
    const p = { x: px, z: pz }, r = 0.28, area = this.player.inCellar ? 'cellar' : 'top';
    for (const b of this.blockers) {
      if (b.area !== area) continue;
      const nx = Math.min(Math.max(p.x, b.x0), b.x1), nz = Math.min(Math.max(p.z, b.z0), b.z1);
      const dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d < r && d > 1e-6) { p.x = nx + dx / d * r; p.z = nz + dz / d * r; }
    }
    return p;
  }
  move(dt, ix, iy, speed) {
    const p = this.player;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = -fz, rz = fx;
    const mx = (fx * iy + rx * ix) * speed * dt, mz = (fz * iy + rz * ix) * speed * dt;
    if (!mx && !mz) return 0;
    let nx = p.x + mx, nz = p.z + mz;
    const c = this.collide(nx, nz); nx = c.x; nz = c.z;
    if (this.walkable(nx, nz)) { p.x = nx; p.z = nz; }
    else if (this.walkable(nx, p.z)) p.x = nx;
    else if (this.walkable(p.x, nz)) p.z = nz;
    const moved = Math.hypot(mx, mz);
    p.bob += moved * 3;
    return moved;
  }
  goCellar(down) {
    const p = this.player;
    p.inCellar = down; this.cellar.visible = down;
    p.x = 2.6; p.z = down ? 1.4 : 1.6; p.yaw = Math.PI;
    this.cellarLight.intensity = down ? 26 : 0;
  }

  updateCamera() {
    const p = this.player;
    const eye = p.seated ? 1.15 : 1.6;
    const base = p.inCellar ? -7 : 0;
    this.camera.position.set(p.x, base + eye + Math.sin(p.bob) * 0.03, p.z);
    this.camera.rotation.set(p.pitch, p.yaw, 0);
  }

  // What the crosshair is on, within reach.
  pick(reach = 3.2, ndc = { x: 0, y: 0 }) {
    this.raycaster.setFromCamera(ndc, this.camera);
    this.raycaster.far = reach;
    const hits = this.raycaster.intersectObjects(this.pickables.filter((o) => o.visible !== false), true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.pick) o = o.parent;
      if (o) return { ...o.userData.pick, point: h.point, instanceId: h.instanceId, dist: h.distance };
    }
    return null;
  }

  update(dt) {
    this.time += dt;
    this.updateCamera();
    this.updateSprouts(dt, this.night);
    this.finishCompost();
    this.updateParticles(dt);
    this.updateWeeds(dt);
    for (const b of this.blightList) { b.age += dt; for (const s of b.g.children) s.scale.setScalar(1 + Math.sin(this.time * 6 + s.userData.ph) * 0.2 + Math.min(1.5, b.age / 20)); }
    if (this.act >= 2) { for (const v of this.veins) v.scale.setScalar(1 + Math.sin(this.time * 4) * 0.03); this.rootWall.scale.z = 1 + Math.sin(this.time * 3) * 0.1; }
    this.firstHead.rotation.y = this.act >= 2 ? Math.atan2(this.camera.position.x, this.camera.position.z + 0.9) * 0.5 : Math.sin(this.time * 0.8) * 0.2;
    this.renderer.render(this.scene, this.camera);
  }

  setNight(night) {
    this.night = night;
    const day = this.act >= 2 ? 0x2a1014 : 0xbfe3f7, nightCol = this.act >= 2 ? 0x080203 : 0x1a2340;
    const c = new THREE.Color(night ? nightCol : day);
    this.scene.background = c; this.scene.fog.color.copy(c);
    this.hemi.intensity = night ? 0.5 : this.act >= 2 ? 0.9 : 1.6;
    this.sun.intensity = night ? 0.15 : this.act >= 2 ? 0.7 : 1.6;
    this.sun.color.set(this.act >= 2 ? 0xff9a80 : 0xfff0d8);
    this.lampLight.intensity = night ? 12 : 30;
  }
}
