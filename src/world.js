// The store: an endless grid of cells, each one generated from a seed so it is
// the same every time you walk back to it. Every cell keeps a walkway along its
// edges, so the whole store is always connected.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  CELL, CEIL, INNER, MARGIN, Builder, pick, shade, DARK,
  showroom, bathroom, kids, lighting, textiles, warehouse, marketHall, cafeteria, pallets, collectionPoint, cart,
} from './furniture.js';
import { buildGrid, Nav } from './nav.js';
import { surfaceMaterial } from './surface.js';

export { CELL, CEIL, INNER, MARGIN };
const SEED = 20261207;

export function hash(x, z, salt = 0) {
  let h = SEED ^ Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(salt, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FOODS = [
  { name: 'crispbread', color: 0xd9b26b },
  { name: 'chocolate bar', color: 0x6b3b2a },
  { name: 'tin of soup', color: 0xb83b2e },
  { name: 'jar of jam', color: 0x9b2348 },
  { name: 'bag of cinnamon buns', color: 0xc8874a },
  { name: 'bottle of water', color: 0x7fb3d5 },
];
const THROWABLES = [
  { name: 'mug', color: 0xe8e4da },
  { name: 'glass vase', color: 0x9fc8d0 },
  { name: 'plate', color: 0xf4f1e8 },
  { name: 'ceramic bowl', color: 0xc8574a },
];

function makeExitTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#0b6a30'; g.fillRect(0, 0, 256, 96);
  g.fillStyle = '#eaffea';
  g.font = 'bold 58px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('EXIT →', 128, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Floor arrows are painted with a faint glow so they show in torchlight.
// They are separate meshes so they can all swing round to point at whatever
// the store wants you to find next.
const arrowGeo = (() => {
  const parts = [[0, 0, 1.2, 0.22, 0], [0.6, -0.18, 0.6, 0.18, -0.785], [0.6, 0.18, 0.6, 0.18, 0.785]].map(([u, w, l, d, rot]) => {
    const g = new THREE.BoxGeometry(l, 0.004, d).toNonIndexed();
    g.rotateY(rot); g.translate(u - 0.15, 0.003, w);
    return g;
  });
  return mergeGeometries(parts);
})();
const arrowMat = new THREE.MeshLambertMaterial({ color: 0xd8b23a, emissive: 0xffd65a, emissiveIntensity: 0 });
arrowGeo.scale(1.35, 1, 1.35);

// ---------------------------------------------------------------- one cell
function buildCell(cx, cz, exit, part) {
  const r = rng(hash(cx, cz));
  const b = new Builder();
  const X = cx * CELL, Z = cz * CELL;

  b.box('solid', X, -0.05, Z, CELL, 0.1, CELL, shade(0xb7b2a6, 0.95 + r() * 0.08), { ao: false });

  // ceiling, duct, sprinkler pipe and light panels
  b.box('solid', X, CEIL + 0.05, Z, CELL, 0.1, CELL, 0x7d7d79, { ao: false });
  b.box('solid', X, CEIL - 0.45, Z + 2, CELL, 0.5, 0.6, 0x77787a, { ao: false });
  b.box('solid', X - 2, CEIL - 0.25, Z, 0.12, 0.12, CELL, 0x6a7078, { ao: false });
  const panels = [];
  for (const sx of [-3.5, 3.5]) for (const sz of [-3.5, 3.5]) {
    b.box('panel', X + sx, CEIL - 0.04, Z + sz, 1.3, 0.05, 0.5, 0xffffff);
    b.box('solid', X + sx, CEIL - 0.01, Z + sz, 1.4, 0.03, 0.6, 0xc8c8c4, { ao: false });
    panels.push({ x: X + sx, y: CEIL - 0.3, z: Z + sz });
  }

  // pillar at the cell's corner, with a hazard band
  const px = X - CELL / 2, pz = Z - CELL / 2;
  b.box('solid', px, CEIL / 2, pz, 0.7, CEIL, 0.7, 0xdedbd2, { solid: true });
  b.box('solid', px, 0.4, pz, 0.72, 0.8, 0.72, 0xd8b23a, { ao: false });
  b.box('solid', px, 0.82, pz, 0.73, 0.04, 0.73, DARK, { ao: false });

  if (r() < 0.3) {
    const along = r() < 0.5;
    b.box('sign', along ? X : X - CELL / 2, 3.5, along ? Z - CELL / 2 : Z, along ? 1.0 : 0.06, 0.38, along ? 0.06 : 1.0, 0);
  }

  // floor arrow in the walkway
  const arrowRoll = r(), dirRoll = r(), axRoll = r(), azRoll = r();
  const arrowAt = { x: X + (axRoll - 0.5) * 6, z: Z - CELL / 2 + (azRoll - 0.5) * 1.0, ang: dirRoll < 0.5 ? 0 : Math.PI, show: arrowRoll < 0.7 };

  // a trolley someone abandoned
  if (r() < 0.14) {
    const along = r() < 0.5, off = (r() < 0.5 ? -1 : 1) * (3 + r() * 2.5);
    const side = (r() < 0.5 ? -1 : 1) * 0.9;
    if (along) cart(b, X + off, Z - CELL / 2 + side, 1);
    else cart(b, X - CELL / 2 + side, Z + off, 0);
  }

  const isStart = cx === 0 && cz === 0;
  const isExit = exit && exit.cx === cx && exit.cz === cz;
  const roll = r();
  let dept, floor = 'concrete', lit = null;
  if (isExit) { dept = collectionPoint(b, X, Z); floor = 'tile'; }
  else if (isStart) { dept = showroom(b, r, X, Z, 1); floor = 'wood'; }
  else if (roll < 0.25) { dept = showroom(b, r, X, Z); floor = 'wood'; }
  else if (roll < 0.48) dept = warehouse(b, r, X, Z, (hash(cx, cz, 3) % 80) + 1);
  else if (roll < 0.56) dept = marketHall(b, r, X, Z);
  else if (roll < 0.63) { dept = cafeteria(b, r, X, Z); floor = 'tile'; }
  else if (roll < 0.69) dept = pallets(b, r, X, Z);
  else if (roll < 0.77) { dept = lighting(b, r, X, Z); lit = 'lamps'; }
  else if (roll < 0.84) { dept = bathroom(b, r, X, Z); floor = 'tile'; }
  else if (roll < 0.92) { dept = kids(b, r, X, Z); floor = 'wood'; }
  else dept = textiles(b, r, X, Z);

  const lightRoll = rng(hash(cx, cz, 7))();
  if (isExit) lit = 'steady';
  if (!lit) lit = lightRoll < 0.12 ? 'flicker' : lightRoll < 0.18 ? 'steady' : null;

  if (dept && (isExit || r() < 0.65)) {
    b.signs.push({ text: dept, x: X, y: 3.85, z: Z, rot: r() < 0.5 ? 0 : Math.PI / 2 });
  }

  // things to pick up
  const items = [];
  const spots = b.spots.slice();
  const take = () => spots.splice(Math.floor(r() * spots.length), 1)[0];
  if (!isStart && !isExit) {
    if (spots.length && r() < 0.42) items.push({ kind: 'food', at: take(), info: pick(r, FOODS) });
    if (spots.length && r() < 0.17) items.push({ kind: 'battery', at: take() });
    if (spots.length && r() < 0.1) items.push({ kind: 'note', at: take() });
    if (spots.length && r() < 0.3) items.push({ kind: 'throwable', at: take(), info: pick(r, THROWABLES) });
  }
  if (isStart) items.push({ kind: 'throwable', at: [CELL / 2 - 2.4, 0.0, 0.8], info: THROWABLES[0] });
  // a part of the way out, flat-packed, waiting in the walkway
  if (part && part.cx === cx && part.cz === cz) {
    items.push({ kind: 'part', at: [X + 1.6, 0, Z - CELL / 2 + 0.2], info: { n: part.n, name: 'part ' + part.n }, key: 'part' + part.n });
  }
  return { b, items, panels, lit, floor, mannequins: isStart ? [] : b.mannequins, arrowAt };
}

// ---------------------------------------------------------------- shared meshes
const signCache = new Map();
function signMaterial(text) {
  if (signCache.has(text)) return signCache.get(text);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 112;
  const g = c.getContext('2d');
  const gold = text === 'COLLECTION POINT';
  g.fillStyle = gold ? '#d8b23a' : '#f1eee6'; g.fillRect(0, 0, 512, 112);
  g.fillStyle = gold ? '#1d1d1f' : '#2a2a2d';
  g.font = 'bold 50px Helvetica, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 58, 480);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.MeshLambertMaterial({ map: t });
  signCache.set(text, m);
  return m;
}
const signGeo = new THREE.BoxGeometry(2.6, 0.56, 0.05);
const wireGeo = new THREE.BoxGeometry(0.015, 1, 0.015);
const wireMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
export const ITEM_GEO = {
  food: new THREE.BoxGeometry(0.16, 0.2, 0.1),
  battery: new THREE.CylinderGeometry(0.035, 0.035, 0.13, 10),
  note: new THREE.BoxGeometry(0.21, 0.006, 0.28),
  throwable: new THREE.CylinderGeometry(0.055, 0.045, 0.11, 14),
  part: new THREE.BoxGeometry(1.0, 0.16, 0.6),
};
const ITEM_LIFT = { food: 0.1, battery: 0.065, note: 0.004, throwable: 0.055, part: 0.12 };

// A soft cone of light under a working panel, for the dark hours: brightest
// at the top, fading towards the floor and at the edges.
const shaftGeo = new THREE.CylinderGeometry(0.55, 1.9, CEIL - 0.08, 20, 1, true);
shaftGeo.translate(0, (CEIL - 0.08) / 2, 0);
function shaftMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { level: { value: 0 }, tint: { value: new THREE.Color(0xdfe8ff) } },
    vertexShader: `varying float vH; varying vec3 vN; varying vec3 vV;
      void main() { vH = position.y / ${(CEIL - 0.08).toFixed(2)};
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float level; uniform vec3 tint; varying float vH; varying vec3 vN; varying vec3 vV;
      void main() { float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float a = level * edge * smoothstep(0.0, 1.0, vH) * 0.32;
        gl_FragColor = vec4(tint * a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// The flat-pack box: cardboard, a printed number, and the store's tape.
const partMats = new Map();
function partMaterials(n) {
  if (partMats.has(n)) return partMats.get(n);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#b48a55'; g.fillRect(0, 0, 256, 160);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(60,40,20,${Math.random() * 0.08})`; g.fillRect(Math.random() * 256, Math.random() * 160, 2 + Math.random() * 6, 1); }
  g.fillStyle = '#d8b23a'; g.fillRect(0, 66, 256, 28);
  g.fillStyle = '#1d1d1f'; g.font = 'bold 54px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(`${n} / 5`, 128, 36);
  g.font = 'bold 18px Helvetica, Arial, sans-serif';
  g.fillText('EXIT · ORDER 1147', 128, 81);
  g.fillText('ASSEMBLY REQUIRED', 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const top = new THREE.MeshLambertMaterial({ map: t, emissive: 0xffe2a0, emissiveIntensity: 0.12, emissiveMap: t });
  const side = new THREE.MeshLambertMaterial({ color: 0xb48a55, emissive: 0x6b4a20, emissiveIntensity: 0.25 });
  const mats = [side, side, top, side, side, side];
  partMats.set(n, mats);
  return mats;
}

// ---------------------------------------------------------------- world
export class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();
    this.eaten = new Set();
    this.solidMat = surfaceMaterial();
    this.signMat = new THREE.MeshBasicMaterial({ map: makeExitTexture() });
    this.signMat.color.setScalar(2.2);
    this.lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.exit = null;
    this.part = null;          // {cx, cz, n}: the part of the exit waiting to be found
    this.target = null;        // {x, z}: where the floor arrows point
    this.arrowGlow = 0;
    this.shafts = true;
    this.nav = new Nav(this, CELL);
    this.onUnload = null;
    this.radius = 3; // cells loaded around the player
  }

  key(cx, cz) { return cx + ',' + cz; }

  openExit(cx, cz) {
    this.exit = { cx, cz };
    for (const k of [...this.chunks.keys()]) this.unload(k);
  }

  setPart(part) {
    const old = this.part;
    this.part = part;
    for (const p of [old, part]) {
      if (!p) continue;
      const k = this.key(p.cx, p.cz);
      if (this.chunks.has(k)) { this.unload(k); this.load(p.cx, p.cz); }
    }
  }

  // Point every arrow at the target, or let them wander if there is none.
  updateArrows(dt, night) {
    this.arrowGlow = night * 0.35;
    arrowMat.emissiveIntensity = this.arrowGlow;
    for (const c of this.chunks.values()) {
      const a = c.arrow;
      if (!a) continue;
      a.visible = c.arrowAt.show || !!this.target;
      let ang = c.arrowAt.ang;
      if (this.target) ang = Math.atan2(-(this.target.z - a.position.z), this.target.x - a.position.x);
      let d = ang - a.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      a.rotation.y += d * Math.min(1, dt * 2.5);
    }
  }

  load(cx, cz) {
    const { b, items, panels, lit, floor, mannequins, arrowAt } = buildCell(cx, cz, this.exit, this.part);
    const group = new THREE.Group();
    const panelMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const add = (list, mat, shadows) => {
      if (!b.lists[list].length) return;
      const g = mergeGeometries(b.lists[list]);
      for (const x of b.lists[list]) x.dispose();
      const m = new THREE.Mesh(g, mat);
      m.castShadow = shadows; m.receiveShadow = shadows;
      group.add(m);
    };
    add('solid', this.solidMat, true);
    add('panel', panelMat, false);
    add('sign', this.signMat, false);
    add('lamp', this.lampMat, false);
    for (const sg of b.signs) {
      const m = new THREE.Mesh(signGeo, signMaterial(sg.text));
      m.position.set(sg.x, sg.y, sg.z);
      m.rotation.y = sg.rot;
      group.add(m);
      for (const off of [-1.1, 1.1]) {
        const w = new THREE.Mesh(wireGeo, wireMat);
        const len = CEIL - sg.y - 0.28;
        w.scale.y = len;
        w.position.set(sg.x + Math.cos(sg.rot) * off, sg.y + 0.28 + len / 2, sg.z - Math.sin(sg.rot) * off);
        group.add(w);
      }
    }
    const k = this.key(cx, cz);
    const arrow = new THREE.Mesh(arrowGeo, arrowMat);
    arrow.position.set(arrowAt.x, 0, arrowAt.z);
    arrow.rotation.y = this.target ? Math.atan2(-(this.target.z - arrowAt.z), this.target.x - arrowAt.x) : arrowAt.ang;
    arrow.receiveShadow = true;
    group.add(arrow);
    let shaftMat = null;
    if (lit === 'steady' || lit === 'flicker') {
      shaftMat = shaftMaterial();
      for (const p of panels) {
        const m = new THREE.Mesh(shaftGeo, shaftMat);
        m.position.set(p.x, 0, p.z);
        m.scale.set(1, 1, 0.55);
        m.renderOrder = 2;
        m.userData.noAO = true;
        group.add(m);
      }
    }
    const chunk = {
      key: k, cx, cz, group, panelMat, shaftMat, colliders: b.colliders, hides: b.hides, panels, lit, floor,
      mannequins, phase: Math.random() * 100, level: 1, items: [], arrow, arrowAt,
      grid: buildGrid(CELL, cx, cz, b.colliders),
    };
    items.forEach((it, i) => {
      const key = it.key || k + ':' + i;
      if (this.eaten.has(key)) return;
      const color = it.info?.color ?? (it.kind === 'battery' ? 0xd8b23a : 0xf4f0e2);
      const m = new THREE.Mesh(ITEM_GEO[it.kind], it.kind === 'part' ? partMaterials(it.info.n) : new THREE.MeshLambertMaterial({
        color, emissive: color, emissiveIntensity: it.kind === 'note' ? 0.25 : 0.35,
      }));
      m.position.set(it.at[0], it.at[1] + ITEM_LIFT[it.kind], it.at[2]);
      if (it.kind === 'note') m.rotation.y = Math.random() * Math.PI;
      m.castShadow = true;
      group.add(m);
      chunk.items.push({ mesh: m, kind: it.kind, info: it.info, key, baseY: m.position.y, chunk });
    });
    this.scene.add(group);
    this.chunks.set(k, chunk);
  }

  unload(k) {
    const c = this.chunks.get(k);
    c.group.traverse((o) => {
      if (o.isMesh && o.geometry.type === 'BufferGeometry' && o.geometry !== arrowGeo && o.geometry !== shaftGeo) o.geometry.dispose(); // merged; shared ones stay
    });
    for (const it of c.items) if (it.kind !== 'part') it.mesh.material.dispose();
    c.panelMat.dispose();
    c.shaftMat?.dispose();
    this.scene.remove(c.group);
    this.chunks.delete(k);
    if (this.onUnload) this.onUnload(c);
  }

  update(px, pz, budget = 2) {
    const pcx = Math.round(px / CELL), pcz = Math.round(pz / CELL);
    const R = this.radius;
    for (const [k, c] of this.chunks)
      if (Math.abs(c.cx - pcx) > R + 1 || Math.abs(c.cz - pcz) > R + 1) this.unload(k);
    const want = [];
    for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
      if (!this.chunks.has(this.key(pcx + dx, pcz + dz))) want.push([dx * dx + dz * dz, pcx + dx, pcz + dz]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(budget, want.length); i++) this.load(want[i][1], want[i][2]);
  }

  // night = 0 (store open) .. 1 (store closed). Most panels die at night;
  // a few flicker, a few stay on, and the lighting department glows.
  setLight(night, time) {
    for (const c of this.chunks.values()) {
      let v = 1 - night * 0.98;
      if (c.lit === 'flicker') {
        const f = Math.sin(time * 23 + c.phase) * Math.sin(time * 7.3 + c.phase * 2);
        if (f > 0.55) v *= 0.15;
        if (night > 0.5) v = Math.max(v, f > 0.2 ? 0.7 : 0.04);
      } else if (c.lit === 'steady' && night > 0.5) v = Math.max(v, 0.6);
      c.level = v;
      c.panelMat.color.setScalar(v * 3);
      if (c.shaftMat) c.shaftMat.uniforms.level.value = this.shafts ? Math.max(0, night - 0.3) * v * 1.4 : 0;
    }
    this.lampMat.color.setScalar(0.8 + night * 1.6);
  }

  *nearChunks(x, z) {
    const cx = Math.round(x / CELL), cz = Math.round(z / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const c = this.chunks.get(this.key(cx + dx, cz + dz));
      if (c) yield c;
    }
  }

  chunkAt(x, z) { return this.chunks.get(this.key(Math.round(x / CELL), Math.round(z / CELL))); }

  // What is underfoot: departments have their own floors, walkways are concrete.
  surfaceAt(x, z) {
    const c = this.chunkAt(x, z);
    if (!c) return 'concrete';
    const lx = Math.abs(x - c.cx * CELL), lz = Math.abs(z - c.cz * CELL);
    return lx < INNER && lz < INNER ? c.floor : 'concrete';
  }

  // Push a circle of radius r at p {x,z} out of every collider.
  resolve(p, r) {
    for (const c of this.nearChunks(p.x, p.z)) for (const b of c.colliders) {
      if (b.h < 0.25) continue;
      const nx = Math.min(Math.max(p.x, b.x0), b.x1), nz = Math.min(Math.max(p.z, b.z0), b.z1);
      const dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x += (dx / d) * (r - d); p.z += (dz / d) * (r - d);
      } else {
        const l = p.x - b.x0, rr = b.x1 - p.x, f = p.z - b.z0, k = b.z1 - p.z;
        const m = Math.min(l, rr, f, k);
        if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r;
        else if (m === f) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    }
  }

  // Is the point inside something solid taller than y?
  solidAt(x, y, z) {
    for (const c of this.nearChunks(x, z)) for (const b of c.colliders)
      if (b.h > y && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true;
    return false;
  }

  // Line of sight: blocked by anything taller than minH.
  sightClear(ax, az, bx, bz, minH = 1.4) {
    const seen = new Set();
    for (const [sx, sz] of [[ax, az], [(ax + bx) / 2, (az + bz) / 2], [bx, bz]]) {
      for (const c of this.nearChunks(sx, sz)) {
        if (seen.has(c)) continue;
        seen.add(c);
        for (const b of c.colliders) {
          if (b.h < minH) continue;
          if (segHitsBox(ax, az, bx, bz, b)) return false;
        }
      }
    }
    return true;
  }

  isFree(x, z, r) {
    const p = { x, z };
    this.resolve(p, r);
    return Math.abs(p.x - x) < 1e-3 && Math.abs(p.z - z) < 1e-3;
  }

  items() {
    const out = [];
    for (const c of this.chunks.values()) out.push(...c.items);
    return out;
  }

  hides(x, z) {
    const out = [];
    for (const c of this.nearChunks(x, z)) out.push(...c.hides);
    return out;
  }

  // Light panels that are on right now (at night: the few that still work).
  litPanels(x, z, night) {
    const out = [];
    for (const c of this.chunks.values()) {
      if (Math.abs(c.cx * CELL - x) > 30 || Math.abs(c.cz * CELL - z) > 30) continue;
      if (c.lit === 'lamps' && night > 0.5) out.push({ x: c.cx * CELL, y: 2.6, z: c.cz * CELL, level: 1, warm: true });
      else if (c.level > 0.3 && night > 0.5) for (const p of c.panels) out.push({ ...p, level: c.level, warm: false });
    }
    return out;
  }

  take(item) {
    this.eaten.add(item.key);
    const c = item.chunk;
    c.group.remove(item.mesh);
    if (item.kind !== 'part') item.mesh.material.dispose();
    c.items = c.items.filter((i) => i !== item);
  }

  exitDoor() {
    if (!this.exit) return null;
    return { x: this.exit.cx * CELL, z: this.exit.cz * CELL - INNER + 0.6 };
  }
}

function segHitsBox(ax, az, bx, bz, b) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dz = bz - az;
  for (const [p, q] of [[-dx, ax - b.x0], [dx, b.x1 - ax], [-dz, az - b.z0], [dz, b.z1 - az]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t0 < t1;
}
