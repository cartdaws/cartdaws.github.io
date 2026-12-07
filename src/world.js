// The store: an endless grid of cells, each one generated from a seed so it is
// the same every time you walk back to it. Every cell keeps a walkway along its
// edges, so the whole store is always connected.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const CELL = 14;          // metres per cell
export const CEIL = 4.6;         // ceiling height
const MARGIN = 1.8;              // walkway half-width along every cell edge
const INNER = CELL / 2 - MARGIN; // half-size of the area a cell may fill
const SEED = 20261207;
const RADIUS = 3;                // cells loaded around the player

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

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const shade = (hex, k) => {
  const c = new THREE.Color(hex);
  return c.multiplyScalar(k).getHex();
};

// ---------------------------------------------------------------- palettes
const SOFA = [0x6b7b8c, 0x8a6f5a, 0x4f5d4a, 0xb8b0a2, 0x7a3b3b, 0x3c4656];
const WOOD = [0xc9a87c, 0xb08d62, 0xe0c9a4, 0x8a6a4a];
const PAINT = [0xe8e4da, 0xd9d2c3, 0xc7cfc9, 0xd8c8b8, 0xb9c2c9, 0xe2d7c1];
const FABRIC = [0x9fb3c8, 0xc89f9f, 0xa3b89a, 0xd8cfae, 0x8f8fa8];
const BOXES = [0xa47c52, 0xb38a5e, 0x96714a, 0xc19a6b];
const WHITE = 0xeeeae2;
const DARK = 0x2d2d30;

const FOODS = [
  { name: 'crispbread', color: 0xd9b26b },
  { name: 'chocolate bar', color: 0x6b3b2a },
  { name: 'tin of soup', color: 0xb83b2e },
  { name: 'jar of jam', color: 0x9b2348 },
  { name: 'bag of cinnamon buns', color: 0xc8874a },
  { name: 'bottle of water', color: 0x7fb3d5 },
];

// ---------------------------------------------------------------- exit sign texture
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

// ---------------------------------------------------------------- builder
const tmpColor = new THREE.Color();

class Builder {
  constructor() {
    this.lists = { solid: [], panel: [], sign: [], lamp: [] };
    this.colliders = [];
    this.spots = [];
    this.hides = [];
    this.signs = [];
  }

  // Box centred at x,y,z. rot is a multiple of 90 degrees.
  box(list, x, y, z, w, h, d, color, { rot = 0, solid = false, ao = true } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rot) g.rotateY(rot);
    g.translate(x, y, z);
    if (list !== 'sign') {
      const pos = g.attributes.position;
      const col = new Float32Array(pos.count * 3);
      tmpColor.set(color);
      for (let i = 0; i < pos.count; i++) {
        let k = 1;
        if (ao && list === 'solid') {
          const py = pos.getY(i);
          k = py < 0.4 ? 0.7 + (Math.max(py, 0) / 0.4) * 0.3 : 1; // cheap contact shadow
        }
        col[i * 3] = tmpColor.r * k;
        col[i * 3 + 1] = tmpColor.g * k;
        col[i * 3 + 2] = tmpColor.b * k;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    this.lists[list].push(g);
    if (solid) this.collider(x, z, w, d, y + h / 2, rot);
  }

  // Invisible blocker: footprint w x d, top at height h.
  collider(x, z, w, d, h, rot = 0) {
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
    const ex = (c * w + s * d) / 2, ez = (s * w + c * d) / 2;
    this.colliders.push({ x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, h });
  }
}

// A placer puts furniture in local coordinates (front faces +z) into the world.
// Heights are given from the bottom of the box.
function placer(b, ox, oz, q) {
  const rot = (q * Math.PI) / 2;
  const c = Math.round(Math.cos(rot)), s = Math.round(Math.sin(rot));
  const toWorld = (lx, lz) => [ox + lx * c + lz * s, oz - lx * s + lz * c];
  const p = (lx, y0, lz, w, h, d, color, solid = false, list = 'solid') => {
    const [x, z] = toWorld(lx, lz);
    b.box(list, x, y0 + h / 2, z, w, h, d, color, { rot, solid });
  };
  p.col = (lx, lz, w, d, h) => { const [x, z] = toWorld(lx, lz); b.collider(x, z, w, d, h, rot); };
  p.hide = (type, lx, lz) => { const [x, z] = toWorld(lx, lz); b.hides.push({ type, x, z, fx: s, fz: c }); };
  p.spot = (lx, y, lz) => { const [x, z] = toWorld(lx, lz); b.spots.push([x, y, z]); };
  p.sub = (lx, lz, dq = 0) => { const [x, z] = toWorld(lx, lz); return placer(b, x, z, (q + dq) & 3); };
  return p;
}

// ---------------------------------------------------------------- furniture
const legs4 = (p, w, d, h, t, col, y0 = 0) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    p(sx * (w / 2 - t / 2), y0, sz * (d / 2 - t / 2), t, h, t, col);
};

const F = {
  sofa(p, r) {
    const c = pick(r, SOFA);
    p(0, 0.08, 0, 2.2, 0.36, 0.95, shade(c, 0.85), true);
    p(0, 0, 0, 2.1, 0.08, 0.85, DARK);
    p(-0.5, 0.44, 0.08, 0.98, 0.14, 0.72, c);
    p(0.5, 0.44, 0.08, 0.98, 0.14, 0.72, c);
    p(0, 0.44, -0.36, 2.2, 0.52, 0.22, c);
    p(-1.0, 0.44, 0, 0.2, 0.24, 0.95, c);
    p(1.0, 0.44, 0, 0.2, 0.24, 0.95, c);
    p(-0.7, 0.58, -0.2, 0.4, 0.34, 0.12, pick(r, FABRIC));
  },
  bed(p, r) {
    const wood = pick(r, WOOD);
    p(0, 0, 0, 1.7, 0.35, 2.1, wood, true);
    p(0, 0.35, 0.03, 1.6, 0.2, 2.0, WHITE);
    p(0, 0.55, 0.35, 1.62, 0.06, 1.3, pick(r, FABRIC));
    p(0, 0, -1.07, 1.7, 1.05, 0.08, wood, true);
    p(-0.4, 0.55, -0.75, 0.6, 0.14, 0.38, WHITE);
    p(0.4, 0.55, -0.75, 0.6, 0.14, 0.38, WHITE);
    p.spot(0.6, 0.62, 0.6);
    p.hide('bed', 0, 0);
  },
  nightstand(p, r) {
    const c = pick(r, [WHITE, ...WOOD]);
    p(0, 0, 0, 0.45, 0.55, 0.4, c, true);
    p(0, 0.3, 0.2, 0.36, 0.01, 0.01, DARK);
    p(0, 0.55, 0, 0.12, 0.3, 0.12, DARK);
    p(0, 0.85, 0, 0.3, 0.2, 0.3, 0xffe2b0, false, 'lamp');
    p.spot(0.12, 0.55, 0.08);
  },
  wardrobe(p, r) {
    const c = pick(r, [WHITE, WHITE, ...WOOD]);
    p(0, 0, 0, 1.5, 2.1, 0.6, c, true);
    p(0, 0.05, 0.301, 0.012, 2.0, 0.01, shade(c, 0.6));
    p(-0.08, 1.0, 0.31, 0.03, 0.3, 0.03, DARK);
    p(0.08, 1.0, 0.31, 0.03, 0.3, 0.03, DARK);
    p.hide('wardrobe', 0, 0);
  },
  table(p, r, chairs = 4) {
    const wood = pick(r, WOOD);
    p(0, 0.72, 0, 1.5, 0.05, 0.85, wood, true);
    legs4(p, 1.4, 0.75, 0.72, 0.06, wood);
    const cc = pick(r, [WHITE, DARK, ...WOOD]);
    const seats = [[-0.4, 0.65, 2], [0.4, 0.65, 2], [-0.4, -0.65, 0], [0.4, -0.65, 0]].slice(0, chairs);
    for (const [x, z, q] of seats) F.chair(p.sub(x, z, q), cc);
    p.spot(r() * 0.8 - 0.4, 0.77, 0.1);
  },
  chair(p, c) {
    p(0, 0.44, 0, 0.44, 0.05, 0.44, c);
    legs4(p, 0.4, 0.4, 0.44, 0.04, c);
    p(0, 0.49, -0.2, 0.44, 0.5, 0.04, c);
  },
  cubeShelf(p, r) {
    const c = pick(r, [WHITE, WHITE, DARK, ...WOOD]);
    const n = 4, s = 0.37, t = 0.03, W = n * s + t;
    for (let i = 0; i <= n; i++) {
      p(-W / 2 + t / 2 + i * s, 0, 0, t, W, 0.39, c, i === 0);
      p(0, i * s, 0, W, t, 0.39, c);
    }
    p.col(0, 0, W, 0.39, W);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if (r() < 0.4) p(-W / 2 + s / 2 + i * s + t / 2, j * s + t, 0.02, s - 0.06, s - 0.07, 0.33, pick(r, FABRIC));
      else if (r() < 0.15) p.spot(-W / 2 + s / 2 + i * s, j * s + t, 0.05);
    }
  },
  bookcase(p, r) {
    const c = pick(r, [WHITE, ...WOOD]);
    p(0, 0, -0.14, 0.8, 2.0, 0.02, c, true);
    p(-0.39, 0, 0, 0.02, 2.0, 0.3, c, true);
    p(0.39, 0, 0, 0.02, 2.0, 0.3, c);
    for (let i = 0; i < 6; i++) {
      p(0, i * 0.39, 0, 0.78, 0.02, 0.3, c);
      let x = -0.36;
      while (i < 5 && x < 0.3 && r() < 0.85) {
        const bw = 0.03 + r() * 0.04, bh = 0.2 + r() * 0.12;
        p(x + bw / 2, i * 0.39 + 0.02, 0, bw, bh, 0.22, pick(r, [...FABRIC, ...SOFA, WHITE]));
        x += bw + 0.005;
      }
      if (i < 5 && r() < 0.2) p.spot(0.25, i * 0.39 + 0.02, 0.02);
    }
  },
  coffeeTable(p, r) {
    const c = pick(r, [WHITE, DARK, ...WOOD]);
    p(0, 0.38, 0, 1.0, 0.05, 0.55, c, true);
    p(0, 0.08, 0, 0.92, 0.02, 0.47, c);
    legs4(p, 0.95, 0.5, 0.38, 0.05, c);
    p.spot(0.2, 0.43, 0.05);
  },
  rug(p, r, w = 2.2, d = 1.6) { p(0, 0, 0, w, 0.012, d, pick(r, FABRIC)); },
  floorLamp(p, r) {
    p(0, 0, 0, 0.3, 0.03, 0.3, DARK);
    p(0, 0, 0, 0.04, 1.5, 0.04, DARK);
    p(0, 1.45, 0, 0.36, 0.3, 0.36, pick(r, [0xffe2b0, 0xffd9a0, 0xfff0d8]), false, 'lamp');
  },
  plant(p, r) {
    p(0, 0, 0, 0.35, 0.35, 0.35, pick(r, [WHITE, 0xb26b4a, DARK]), true);
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++)
      p((r() - 0.5) * 0.3, 0.35 + i * 0.12, (r() - 0.5) * 0.3, 0.3 - i * 0.03, 0.18, 0.3 - i * 0.03, shade(0x4b7a3c, 0.8 + r() * 0.4));
  },
  tvBench(p, r) {
    const c = pick(r, [WHITE, DARK, ...WOOD]);
    p(0, 0, 0, 1.8, 0.45, 0.42, c, true);
    p(0, 0.45, -0.05, 1.1, 0.65, 0.05, 0x111114);
    p(0, 0.45, 0, 0.3, 0.02, 0.2, 0x111114);
    p.spot(0.7, 0.45, 0.05);
  },
  counter(p, r, col, top) {
    p(0, 0, 0, 2.4, 0.88, 0.62, col, true);
    p(0, 0.88, 0.01, 2.42, 0.04, 0.64, top);
    for (let i = 0; i < 4; i++) p(-0.9 + i * 0.6, 0.06, 0.315, 0.56, 0.78, 0.01, shade(col, 0.92));
    p(0, 1.45, -0.13, 2.4, 0.7, 0.35, col);
    p.spot(r() * 1.6 - 0.8, 0.92, 0.05);
  },
  desk(p, r) {
    const c = pick(r, [WHITE, DARK, ...WOOD]);
    p(0, 0.72, 0, 1.4, 0.04, 0.7, c, true);
    p(-0.5, 0, 0, 0.4, 0.72, 0.65, c, true);
    p(0.67, 0, 0, 0.04, 0.72, 0.65, c);
    p(0.3, 0.76, -0.2, 0.12, 0.35, 0.12, DARK);
    F.chair(p.sub(0, 0.6, 2), pick(r, [DARK, WHITE]));
    p.spot(0.35, 0.76, 0.1);
  },
};

// ---------------------------------------------------------------- cell types
function showroom(b, r, cx, cz, forcedQ) {
  const q = forcedQ ?? Math.floor(r() * 4);
  const p = placer(b, cx, cz, q);
  const wall = pick(r, PAINT);
  const kind = pick(r, ['living', 'bedroom', 'kitchen', 'office', 'living', 'bedroom']);
  const L = INNER * 2;

  p(0, 0, 0, L, 0.006, L, pick(r, [0xb08d62, 0xc9a87c, 0x9a9488, 0xcfc8b8]));
  p(0, 0, -INNER + 0.06, L, 2.7, 0.12, wall, true);
  p(0, 2.7, -INNER + 0.06, L + 0.04, 0.06, 0.16, WHITE);
  if (r() < 0.75) p(-INNER + 0.06, 0, -INNER + 3.2, 0.12, 2.7, 6.4, wall, true);
  if (r() < 0.4) p(INNER - 0.06, 0, -INNER + 2.2, 0.12, 2.7, 4.4, wall, true);

  const back = -INNER + 0.12;
  if (kind === 'living') {
    F.sofa(p.sub(0, back + 0.6), r);
    F.rug(p.sub(0, back + 2.3), r, 3, 2.2);
    F.coffeeTable(p.sub(0, back + 2.2), r);
    F.tvBench(p.sub(0, back + 4.8, 2), r);
    F.floorLamp(p.sub(1.5, back + 0.3), r);
    F.cubeShelf(p.sub(-INNER + 0.4, -1.0, 1), r);
    F.plant(p.sub(-1.6, back + 0.3), r);
    if (r() < 0.5) F.sofa(p.sub(2.9, back + 2.4, 3), r);
  } else if (kind === 'bedroom') {
    F.bed(p.sub(0, back + 1.08), r);
    F.nightstand(p.sub(-1.2, back + 0.25), r);
    F.nightstand(p.sub(1.2, back + 0.25), r);
    F.rug(p.sub(0, back + 2.9), r, 2.4, 1.4);
    F.wardrobe(p.sub(-INNER + 0.45, -0.8, 1), r);
    if (r() < 0.6) F.desk(p.sub(3.2, back + 0.4), r);
    else F.bookcase(p.sub(3.2, back + 0.2), r);
  } else if (kind === 'kitchen') {
    const col = pick(r, [WHITE, 0x5b6b5a, 0x3e4a5c, 0xc9b79c, WHITE]);
    const top = pick(r, [0x8a6a4a, 0x2b2b2e, 0xd8d4cc]);
    for (const x of [-2.4, 0, 2.4]) F.counter(p.sub(x, back + 0.31), r, col, top);
    F.table(p.sub(0, back + 3.2), r);
    F.plant(p.sub(-INNER + 0.4, 1.2), r);
  } else {
    F.desk(p.sub(-1.8, back + 0.5), r);
    F.desk(p.sub(1.8, back + 0.5), r);
    F.bookcase(p.sub(-INNER + 0.3, -1.6, 1), r);
    F.bookcase(p.sub(-INNER + 0.3, -0.7, 1), r);
    F.cubeShelf(p.sub(0, back + 3.6, 2), r);
    F.plant(p.sub(3.5, back + 3.4), r);
  }
  return { living: 'LIVING ROOMS', bedroom: 'BEDROOMS', kitchen: 'KITCHENS', office: 'WORKSPACES' }[kind];
}

function rack(b, r, x, z, alongX, len) {
  const steel = 0x4a5a6e, beam = 0xd2702c, D = 1.1, H = 3.6;
  const levels = [0.12, 1.3, 2.5];
  const P = (u, y0, v, lu, h, lv, col, solid) => {
    const [px, pz, w, d] = alongX ? [x + u, z + v, lu, lv] : [x + v, z + u, lv, lu];
    b.box('solid', px, y0 + h / 2, pz, w, h, d, col, { solid });
  };
  if (alongX) b.collider(x, z, len, D, H); else b.collider(x, z, D, len, H);
  const bays = Math.round(len / 2.5);
  for (let i = 0; i <= bays; i++) {
    const u = -len / 2 + (i * len) / bays;
    for (const v of [-D / 2, D / 2]) P(u, 0, v, 0.08, H, 0.08, steel);
  }
  for (const y of levels) {
    for (const v of [-D / 2, D / 2]) P(0, y, v, len, 0.1, 0.06, beam);
    P(0, y + 0.1, 0, len, 0.02, D, 0x7a7a74);
    let u = -len / 2 + 0.1;
    while (u < len / 2 - 0.4) {
      const bw = 0.4 + r() * 0.9;
      if (u + bw > len / 2 - 0.1) break;
      if (r() < 0.82) {
        const bh = Math.min(0.25 + r() * 0.75, 1.05);
        const bd = 0.6 + r() * 0.45;
        const v = (r() - 0.5) * (D - bd);
        P(u + bw / 2, y + 0.122, v, bw - 0.04, bh, bd, pick(r, BOXES));
        if (r() < 0.3) { const side = r() < 0.5 ? 1 : -1; P(u + bw / 2, y + 0.12 + bh * 0.4, v + side * (bd / 2 + 0.003), bw * 0.5, 0.12, 0.004, 0xf2f0e8); }
      } else if (y < 2 && r() < 0.5) {
        const [sx, sz] = alongX ? [x + u + bw / 2, z] : [x, z + u + bw / 2];
        b.spots.push([sx, y + 0.12, sz]);
      }
      u += bw;
    }
  }
  // aisle number plate on the end
  const [ex, ez] = alongX ? [x + len / 2 + 0.03, z] : [x, z + len / 2 + 0.03];
  b.box('solid', ex, 3.3, ez, alongX ? 0.02 : 0.6, 0.4, alongX ? 0.6 : 0.02, 0xd8b23a);
}

function warehouse(b, r, cx, cz) {
  const alongX = r() < 0.5;
  const len = INNER * 2;
  const offs = r() < 0.5 ? [-2.6, 2.6] : [-3.6, 0, 3.6];
  for (const o of offs) {
    if (alongX) rack(b, r, cx, cz + o, true, len);
    else rack(b, r, cx + o, cz, false, len);
  }
  b.box('solid', cx, 0.003, cz, len, 0.006, len, 0x8f8b82, { ao: false });
  return `SELF SERVE \u00b7 AISLE ${(hash(cx, cz, 3) % 80) + 1}`;
}

function marketHall(b, r, cx, cz) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = cx + sx * 2.6, z = cz + sz * 2.6;
    const col = pick(r, [0x7a7a74, DARK, WHITE]);
    b.box('solid', x, 0.35, z, 1.6, 0.7, 1.6, col, { solid: true });
    const item = pick(r, [...FABRIC, 0xd8b23a, 0xc8574a, 0x4a8ac8, WHITE]);
    for (let i = 0; i < 9; i++) {
      const s = 0.2 + r() * 0.2;
      b.box('solid', x + (r() - 0.5) * 1.2, 0.7 + s / 2, z + (r() - 0.5) * 1.2, s, s, s, shade(item, 0.85 + r() * 0.3));
    }
    b.box('solid', x, 1.2, z + 0.8, 0.02, 1.0, 0.02, DARK);
    b.box('solid', x, 1.8, z + 0.8, 0.5, 0.3, 0.02, 0xd8b23a);
    if (r() < 0.4) b.spots.push([x + 0.5, 0.7, z - 0.5]);
  }
  return 'MARKET HALL';
}

function cafeteria(b, r, cx, cz) {
  b.box('solid', cx, 0.003, cz, INNER * 2, 0.006, INNER * 2, 0xcfc8b8, { ao: false });
  for (const [sx, sz] of [[-2.8, -2.8], [2.8, -2.8], [-2.8, 2.8], [2.8, 2.8], [0, 0]]) {
    F.table(placer(b, cx + sx, cz + sz, Math.floor(r() * 2)), r);
  }
  return 'RESTAURANT';
}

function pallets(b, r, cx, cz) {
  const n = 2 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const x = cx + (r() - 0.5) * 7, z = cz + (r() - 0.5) * 7;
    b.box('solid', x, 0.07, z, 1.2, 0.14, 1.0, 0xb59a6a, { solid: true });
    let y = 0.14;
    const layers = 1 + Math.floor(r() * 4);
    for (let k = 0; k < layers; k++) {
      const h = 0.3 + r() * 0.3;
      b.box('solid', x, y + h / 2, z, 1.15, h, 0.95, pick(r, BOXES), { solid: true });
      y += h;
    }
    if (r() < 0.3) b.spots.push([x, y, z]);
  }
  return 'WAREHOUSE';
}

// The one way out. It only exists once you have survived long enough.
function collectionPoint(b, cx, cz) {
  b.box('solid', cx, 0.003, cz, INNER * 2, 0.006, INNER * 2, 0xd8d4cc, { ao: false });
  // counter
  b.box('solid', cx, 0.5, cz - 1, 4.4, 1.0, 0.8, 0xd8b23a, { solid: true });
  b.box('solid', cx, 1.02, cz - 1, 4.5, 0.04, 0.9, WHITE);
  // back wall with the real door
  b.box('solid', cx, 1.6, cz - INNER + 0.1, INNER * 2, 3.2, 0.2, WHITE, { solid: true });
  b.box('solid', cx, 1.2, cz - INNER + 0.21, 1.4, 2.4, 0.02, DARK);
  b.box('panel', cx, 1.2, cz - INNER + 0.23, 1.2, 2.25, 0.02, 0xfff6e0);
  b.box('sign', cx, 2.75, cz - INNER + 0.26, 1.2, 0.42, 0.06, 0);
  for (const sx of [-3, 3]) b.box('panel', cx + sx, 3.0, cz - INNER + 0.22, 1.6, 0.5, 0.02, 0xd8b23a);
}

// ---------------------------------------------------------------- chunk
function arrow(b, ax, az, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const at = (u, v) => [ax + u * c - v * s, az - u * s - v * c];
  const piece = (u, v, w, d, extra) => {
    const [x, z] = at(u, v);
    b.box('solid', x, 0.002, z, w, 0.003, d, 0xe9e6dc, { rot: ang + extra, ao: false });
  };
  piece(0, 0, 1.2, 0.22, 0);
  piece(0.6, 0.18, 0.6, 0.18, -0.785);
  piece(0.6, -0.18, 0.6, 0.18, 0.785);
}

function buildCell(cx, cz, exit) {
  const r = rng(hash(cx, cz));
  const b = new Builder();
  const X = cx * CELL, Z = cz * CELL;

  // floor: walkways lighter than the departments
  b.box('solid', X, -0.05, Z, CELL, 0.1, CELL, shade(0xb7b2a6, 0.95 + r() * 0.08), { ao: false });
  for (let i = 0; i < 6; i++) {
    const t = -CELL / 2 + (i + 0.5) * (CELL / 6);
    b.box('solid', X + t, 0.001, Z, 0.01, 0.002, CELL, 0xa29d92, { ao: false });
    b.box('solid', X, 0.001, Z + t, CELL, 0.002, 0.01, 0xa29d92, { ao: false });
  }

  // ceiling, duct and light panels
  b.box('solid', X, CEIL + 0.05, Z, CELL, 0.1, CELL, 0x7d7d79, { ao: false });
  b.box('solid', X, CEIL - 0.45, Z + 2, CELL, 0.5, 0.6, 0x77787a, { ao: false });
  for (const sx of [-3.5, 3.5]) for (const sz of [-3.5, 3.5]) {
    b.box('panel', X + sx, CEIL - 0.04, Z + sz, 1.3, 0.05, 0.5, 0xffffff);
    b.box('solid', X + sx, CEIL - 0.01, Z + sz, 1.4, 0.03, 0.6, 0xc8c8c4, { ao: false });
  }

  // pillar at the cell's corner, with a hazard band
  const px = X - CELL / 2, pz = Z - CELL / 2;
  b.box('solid', px, CEIL / 2, pz, 0.7, CEIL, 0.7, 0xdedbd2, { solid: true });
  b.box('solid', px, 0.4, pz, 0.72, 0.8, 0.72, 0xd8b23a, { ao: false });

  // exit signs that lead nowhere
  if (r() < 0.3) {
    const along = r() < 0.5;
    b.box('sign', along ? X : X - CELL / 2, 3.5, along ? Z - CELL / 2 : Z, along ? 1.0 : 0.06, 0.38, along ? 0.06 : 1.0, 0);
  }

  // floor arrows in the walkway
  // once the way out exists, every arrow points to it
  const arrowRoll = r(), dirRoll = r(), axRoll = r(), azRoll = r();
  if (arrowRoll < 0.55 || exit) {
    const ax = X + (axRoll - 0.5) * 8, az = Z - CELL / 2 + (azRoll - 0.5) * 1.2;
    let ang = dirRoll < 0.5 ? 0 : Math.PI;
    if (exit) ang = Math.atan2(-(exit.cz * CELL - az), exit.cx * CELL - ax);
    arrow(b, ax, az, ang);
  }

  // department
  const isStart = cx === 0 && cz === 0;
  const isExit = exit && exit.cx === cx && exit.cz === cz;
  const roll = r();
  let dept;
  if (isExit) { collectionPoint(b, X, Z); dept = 'COLLECTION POINT'; }
  else if (isStart) dept = showroom(b, r, X, Z, 1);
  else if (roll < 0.38) dept = showroom(b, r, X, Z);
  else if (roll < 0.68) dept = warehouse(b, r, X, Z);
  else if (roll < 0.8) dept = marketHall(b, r, X, Z);
  else if (roll < 0.9) dept = cafeteria(b, r, X, Z);
  else dept = pallets(b, r, X, Z);

  // hanging department sign
  if (dept && (isExit || r() < 0.6)) {
    const rotQ = r() < 0.5 ? 0 : Math.PI / 2;
    b.signs.push({ text: dept, x: X, y: 3.85, z: Z, rot: rotQ });
  }

  // things to pick up: food, batteries, and notes left by earlier shoppers
  const items = [];
  const spots = b.spots.slice();
  const take = () => spots.splice(Math.floor(r() * spots.length), 1)[0];
  if (!isStart && !isExit) {
    if (spots.length && r() < 0.42) items.push({ kind: 'food', at: take(), food: pick(r, FOODS) });
    if (spots.length && r() < 0.17) items.push({ kind: 'battery', at: take() });
    if (spots.length && r() < 0.1) items.push({ kind: 'note', at: take() });
  }
  return { b, items };
}

// ---------------------------------------------------------------- sign textures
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
const ITEM_GEO = {
  food: new THREE.BoxGeometry(0.16, 0.2, 0.1),
  battery: new THREE.CylinderGeometry(0.035, 0.035, 0.13, 10),
  note: new THREE.BoxGeometry(0.21, 0.006, 0.28),
};

// ---------------------------------------------------------------- world
export class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();
    this.eaten = new Set();
    this.solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.signMat = new THREE.MeshBasicMaterial({ map: makeExitTexture() });
    this.lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.exit = null; // { cx, cz } once the way out exists
  }

  // Put the way out in a cell and rebuild everything so the arrows point to it.
  openExit(cx, cz) {
    this.exit = { cx, cz };
    for (const k of [...this.chunks.keys()]) this.unload(k);
  }

  key(cx, cz) { return cx + ',' + cz; }

  load(cx, cz) {
    const { b, items } = buildCell(cx, cz, this.exit);
    const group = new THREE.Group();
    const panelMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const add = (list, mat) => {
      if (!b.lists[list].length) return;
      const g = mergeGeometries(b.lists[list]);
      for (const x of b.lists[list]) x.dispose();
      group.add(new THREE.Mesh(g, mat));
    };
    add('solid', this.solidMat);
    add('panel', panelMat);
    add('sign', this.signMat);
    add('lamp', this.lampMat);
    for (const sg of b.signs) {
      const m = new THREE.Mesh(signGeo, signMaterial(sg.text));
      m.position.set(sg.x, sg.y, sg.z);
      m.rotation.y = sg.rot;
      group.add(m);
      for (const off of [-1.1, 1.1]) {
        const w = new THREE.Mesh(wireGeo, wireMat);
        const ox = Math.cos(sg.rot) * off, oz = -Math.sin(sg.rot) * off;
        const len = CEIL - sg.y - 0.28;
        w.scale.y = len;
        w.position.set(sg.x + ox, sg.y + 0.28 + len / 2, sg.z + oz);
        group.add(w);
      }
    }
    const k = this.key(cx, cz);
    const chunk = {
      cx, cz, group, panelMat, colliders: b.colliders, hides: b.hides,
      flicker: rng(hash(cx, cz, 7))() < 0.12, phase: Math.random() * 100,
      items: [],
    };
    items.forEach((it, i) => {
      const key = k + ':' + i;
      if (this.eaten.has(key)) return;
      const color = it.kind === 'food' ? it.food.color : it.kind === 'battery' ? 0xd8b23a : 0xf4f0e2;
      const m = new THREE.Mesh(ITEM_GEO[it.kind], new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: it.kind === 'note' ? 0.25 : 0.35 }));
      const h = it.kind === 'food' ? 0.1 : it.kind === 'battery' ? 0.065 : 0.004;
      m.position.set(it.at[0], it.at[1] + h, it.at[2]);
      if (it.kind === 'note') m.rotation.y = Math.random() * Math.PI;
      group.add(m);
      chunk.items.push({ mesh: m, kind: it.kind, food: it.food, key, baseY: m.position.y, chunk });
    });
    this.scene.add(group);
    this.chunks.set(k, chunk);
  }

  unload(k) {
    const c = this.chunks.get(k);
    c.group.traverse((o) => {
      if (!o.isMesh) return;
      if (o.geometry.type === 'BufferGeometry') o.geometry.dispose(); // merged per chunk; shared ones stay
    });
    for (const it of c.items) it.mesh.material.dispose();
    c.panelMat.dispose();
    this.scene.remove(c.group);
    this.chunks.delete(k);
  }

  update(px, pz, budget = 2) {
    const pcx = Math.round(px / CELL), pcz = Math.round(pz / CELL);
    for (const [k, c] of this.chunks)
      if (Math.abs(c.cx - pcx) > RADIUS + 1 || Math.abs(c.cz - pcz) > RADIUS + 1) this.unload(k);
    const want = [];
    for (let dx = -RADIUS; dx <= RADIUS; dx++) for (let dz = -RADIUS; dz <= RADIUS; dz++) {
      if (!this.chunks.has(this.key(pcx + dx, pcz + dz))) want.push([dx * dx + dz * dz, pcx + dx, pcz + dz]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(budget, want.length); i++) this.load(want[i][1], want[i][2]);
  }

  // night = 0 (store open) .. 1 (store closed). Most panels die at night.
  setLight(night, time) {
    for (const c of this.chunks.values()) {
      let v = 1 - night * 0.97;
      if (c.flicker) {
        const f = Math.sin(time * 23 + c.phase) * Math.sin(time * 7.3 + c.phase * 2);
        if (f > 0.55) v *= 0.15;
        if (night > 0.5) v = Math.max(v, f > 0.2 ? 0.55 : 0.05);
      }
      c.panelMat.color.setScalar(v);
    }
    this.lampMat.color.setScalar(0.75 + night * 0.9);
  }

  *nearChunks(x, z) {
    const cx = Math.round(x / CELL), cz = Math.round(z / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const c = this.chunks.get(this.key(cx + dx, cz + dz));
      if (c) yield c;
    }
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

  // Line of sight at eye height: blocked by anything taller than 1.4 m.
  sightClear(ax, az, bx, bz, minH = 1.4) {
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const seen = new Set();
    for (const [sx, sz] of [[ax, az], [mx, mz], [bx, bz]]) {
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

  take(item) {
    this.eaten.add(item.key);
    const c = item.chunk;
    c.group.remove(item.mesh);
    item.mesh.material.dispose();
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

export const STORE = { CELL, INNER, MARGIN };
