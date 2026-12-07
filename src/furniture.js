// Furniture and departments. Everything is built from boxes (some rounded)
// into a Builder, which the world merges into one mesh per material per cell.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const CELL = 14;          // metres per cell
export const CEIL = 4.6;         // ceiling height
export const MARGIN = 1.8;       // walkway half-width along every cell edge
export const INNER = CELL / 2 - MARGIN;

export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
export const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();

// ---------------------------------------------------------------- palettes
export const SOFA = [0x6b7b8c, 0x8a6f5a, 0x4f5d4a, 0xb8b0a2, 0x7a3b3b, 0x3c4656, 0x9a8c74];
export const WOOD = [0xc9a87c, 0xb08d62, 0xe0c9a4, 0x8a6a4a];
export const PAINT = [0xe8e4da, 0xd9d2c3, 0xc7cfc9, 0xd8c8b8, 0xb9c2c9, 0xe2d7c1, 0xa9b5a0];
export const FABRIC = [0x9fb3c8, 0xc89f9f, 0xa3b89a, 0xd8cfae, 0x8f8fa8, 0xd0a878];
export const BOXES = [0xa47c52, 0xb38a5e, 0x96714a, 0xc19a6b];
export const TOYS = [0xd0443a, 0x3a7fd0, 0xe8c040, 0x48a860, 0xe88a3a, 0x9a5ac8];
export const WHITE = 0xeeeae2;
export const DARK = 0x2d2d30;
export const GOLD = 0xd8b23a;

// ---------------------------------------------------------------- builder
const tmpColor = new THREE.Color();

export class Builder {
  constructor() {
    this.lists = { solid: [], panel: [], sign: [], lamp: [] };
    this.colliders = [];
    this.spots = [];       // surfaces items can sit on
    this.hides = [];       // wardrobes and beds
    this.signs = [];       // hanging department signs
    this.mannequins = [];  // display figures
  }

  // Box centred at x,y,z. rot is a multiple of 90 degrees.
  box(list, x, y, z, w, h, d, color, { rot = 0, solid = false, ao = true, round = 0 } = {}) {
    // rounded boxes come out non-indexed, so every box is, to merge together
    const g = round
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001))
      : new THREE.BoxGeometry(w, h, d).toNonIndexed();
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
          k = py < 0.4 ? 0.62 + (Math.max(py, 0) / 0.4) * 0.38 : 1; // contact shadow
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
export function placer(b, ox, oz, q) {
  const rot = (q * Math.PI) / 2;
  const c = Math.round(Math.cos(rot)), s = Math.round(Math.sin(rot));
  const toWorld = (lx, lz) => [ox + lx * c + lz * s, oz - lx * s + lz * c];
  const p = (lx, y0, lz, w, h, d, color, solid = false, list = 'solid', round = 0) => {
    const [x, z] = toWorld(lx, lz);
    b.box(list, x, y0 + h / 2, z, w, h, d, color, { rot, solid, round });
  };
  p.r = (lx, y0, lz, w, h, d, color, round, solid = false) => p(lx, y0, lz, w, h, d, color, solid, 'solid', round);
  p.col = (lx, lz, w, d, h) => { const [x, z] = toWorld(lx, lz); b.collider(x, z, w, d, h, rot); };
  p.hide = (type, lx, lz) => { const [x, z] = toWorld(lx, lz); b.hides.push({ type, x, z, fx: s, fz: c }); };
  p.spot = (lx, y, lz) => { const [x, z] = toWorld(lx, lz); b.spots.push([x, y, z]); };
  p.mannequin = (lx, lz) => { const [x, z] = toWorld(lx, lz); b.mannequins.push({ x, z, yaw: rot }); };
  p.sub = (lx, lz, dq = 0) => { const [x, z] = toWorld(lx, lz); return placer(b, x, z, (q + dq) & 3); };
  p.rot = rot;
  return p;
}

const legs4 = (p, w, d, h, t, col, y0 = 0) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    p(sx * (w / 2 - t / 2), y0, sz * (d / 2 - t / 2), t, h, t, col);
};

// ---------------------------------------------------------------- furniture
export const F = {
  sofa(p, r) {
    const c = pick(r, SOFA);
    p(0, 0.08, 0, 2.2, 0.34, 0.95, shade(c, 0.85), true);
    p(0, 0, 0, 2.1, 0.08, 0.85, DARK);
    p.r(-0.5, 0.4, 0.08, 0.98, 0.18, 0.74, c, 0.07);
    p.r(0.5, 0.4, 0.08, 0.98, 0.18, 0.74, c, 0.07);
    p.r(-0.5, 0.42, -0.34, 0.98, 0.52, 0.24, c, 0.08);
    p.r(0.5, 0.42, -0.34, 0.98, 0.52, 0.24, c, 0.08);
    p.r(-1.0, 0.36, 0, 0.2, 0.32, 0.95, shade(c, 0.95), 0.07);
    p.r(1.0, 0.36, 0, 0.2, 0.32, 0.95, shade(c, 0.95), 0.07);
    p.r(-0.7, 0.58, -0.18, 0.4, 0.36, 0.12, pick(r, FABRIC), 0.05);
    if (r() < 0.5) p.r(0.75, 0.58, -0.18, 0.36, 0.34, 0.12, pick(r, FABRIC), 0.05);
  },
  armchair(p, r) {
    const c = pick(r, SOFA);
    p(0, 0.08, 0, 0.85, 0.32, 0.85, shade(c, 0.85), true);
    p.r(0, 0.38, 0.06, 0.6, 0.16, 0.68, c, 0.06);
    p.r(0, 0.38, -0.32, 0.85, 0.6, 0.2, c, 0.08);
    p.r(-0.38, 0.36, 0, 0.14, 0.3, 0.85, c, 0.06);
    p.r(0.38, 0.36, 0, 0.14, 0.3, 0.85, c, 0.06);
    legs4(p, 0.75, 0.75, 0.08, 0.04, DARK);
  },
  bed(p, r, kids = false) {
    const wood = pick(r, WOOD);
    const W = kids ? 1.0 : 1.7, L = kids ? 1.9 : 2.1;
    p(0, 0.12, 0, W, 0.23, L, wood, true);
    legs4(p, W, L, 0.12, 0.07, wood);
    p.r(0, 0.35, 0.03, W - 0.1, 0.22, L - 0.1, WHITE, 0.06);
    p.r(0, 0.53, 0.35, W - 0.06, 0.07, L * 0.6, pick(r, FABRIC), 0.03);
    p(0, 0, -L / 2 - 0.04, W, 1.05, 0.08, wood, true);
    if (kids) p.r(0, 0.58, -0.75, 0.6, 0.14, 0.36, WHITE, 0.06);
    else {
      p.r(-0.4, 0.57, -0.75, 0.6, 0.15, 0.38, WHITE, 0.07);
      p.r(0.4, 0.57, -0.75, 0.6, 0.15, 0.38, WHITE, 0.07);
    }
    p.spot(W * 0.3, 0.62, 0.6);
    p.hide('bed', 0, 0);
  },
  bunkBed(p, r) {
    const c = pick(r, [WHITE, ...WOOD]);
    F.bed(p, r, true);
    for (const sx of [-0.52, 0.52]) for (const sz of [-1.0, 1.0]) p(sx, 0, sz, 0.06, 1.75, 0.06, c, sx < 0 && sz < 0);
    p(0, 1.15, 0, 1.08, 0.12, 2.0, c);
    p.r(0, 1.27, 0, 0.98, 0.16, 1.9, WHITE, 0.05);
    p.r(0, 1.43, 0.3, 1.0, 0.05, 1.2, pick(r, TOYS), 0.02);
    p(0, 1.43, 1.0, 1.08, 0.25, 0.04, c);
    for (let i = 0; i < 5; i++) p(0.56, 0.2 + i * 0.28, 0.6, 0.04, 0.03, 0.4, c);
  },
  nightstand(p, r) {
    const c = pick(r, [WHITE, ...WOOD]);
    p.r(0, 0, 0, 0.45, 0.55, 0.4, c, 0.015, true);
    p(0, 0.3, 0.2, 0.36, 0.01, 0.01, DARK);
    p(0, 0.55, 0, 0.12, 0.03, 0.12, DARK);
    p(0, 0.58, 0, 0.025, 0.27, 0.025, DARK);
    p(0, 0.85, 0, 0.3, 0.2, 0.3, 0xffe2b0, false, 'lamp');
    p.spot(0.12, 0.55, 0.08);
  },
  wardrobe(p, r) {
    const c = pick(r, [WHITE, WHITE, ...WOOD]);
    p.r(0, 0, 0, 1.5, 2.1, 0.6, c, 0.02, true);
    p(0, 0.05, 0.301, 0.012, 2.0, 0.01, shade(c, 0.6));
    p(-0.08, 1.0, 0.31, 0.03, 0.3, 0.03, DARK);
    p(0.08, 1.0, 0.31, 0.03, 0.3, 0.03, DARK);
    p(0, 2.1, 0, 1.52, 0.04, 0.62, shade(c, 0.9));
    p.hide('wardrobe', 0, 0);
  },
  table(p, r, chairs = 4) {
    const wood = pick(r, WOOD);
    p.r(0, 0.72, 0, 1.5, 0.05, 0.85, wood, 0.015, true);
    legs4(p, 1.4, 0.75, 0.72, 0.06, wood);
    const cc = pick(r, [WHITE, DARK, ...WOOD]);
    const seats = [[-0.4, 0.65, 2], [0.4, 0.65, 2], [-0.4, -0.65, 0], [0.4, -0.65, 0]].slice(0, chairs);
    for (const [x, z, q] of seats) F.chair(p.sub(x, z, q), cc);
    if (r() < 0.5) { // place setting
      p(0.3, 0.77, 0.15, 0.24, 0.01, 0.24, WHITE);
      p(-0.3, 0.77, -0.15, 0.24, 0.01, 0.24, WHITE);
    }
    p.spot(r() * 0.8 - 0.4, 0.77, 0.1);
  },
  chair(p, c) {
    p.r(0, 0.44, 0, 0.44, 0.05, 0.44, c, 0.015);
    legs4(p, 0.4, 0.4, 0.44, 0.04, c);
    p.r(0, 0.49, -0.2, 0.44, 0.5, 0.04, c, 0.015);
  },
  cubeShelf(p, r) {
    const c = pick(r, [WHITE, WHITE, DARK, ...WOOD]);
    const n = 4, s = 0.37, t = 0.03, W = n * s + t;
    for (let i = 0; i <= n; i++) {
      p(-W / 2 + t / 2 + i * s, 0, 0, t, W, 0.39, c);
      p(0, i * s, 0, W, t, 0.39, c);
    }
    p.col(0, 0, W, 0.39, W);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = -W / 2 + s / 2 + i * s + t / 2, y = j * s + t;
      const roll = r();
      if (roll < 0.35) p.r(x, y, 0.02, s - 0.06, s - 0.07, 0.33, pick(r, FABRIC), 0.03);
      else if (roll < 0.5) { p(x - 0.08, y, 0, 0.04, 0.25, 0.2, pick(r, SOFA)); p(x - 0.03, y, 0, 0.04, 0.22, 0.2, pick(r, FABRIC)); }
      else if (roll < 0.62) p.spot(x, y, 0.05);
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
    p.r(0, 0.38, 0, 1.0, 0.05, 0.55, c, 0.02, true);
    p(0, 0.08, 0, 0.92, 0.02, 0.47, c);
    legs4(p, 0.95, 0.5, 0.38, 0.05, c);
    p.spot(0.2, 0.43, 0.05);
  },
  rug(p, r, w = 2.2, d = 1.6) {
    const c = pick(r, FABRIC);
    p(0, 0, 0, w, 0.012, d, c);
    p(0, 0.002, 0, w - 0.3, 0.012, d - 0.3, shade(c, 0.85));
  },
  floorLamp(p, r) {
    p(0, 0, 0, 0.3, 0.03, 0.3, DARK);
    p(0, 0, 0, 0.04, 1.5, 0.04, DARK);
    p(0, 1.45, 0, 0.36, 0.3, 0.36, pick(r, [0xffe2b0, 0xffd9a0, 0xfff0d8]), false, 'lamp');
  },
  plant(p, r, tall = false) {
    p.r(0, 0, 0, 0.35, 0.35, 0.35, pick(r, [WHITE, 0xb26b4a, DARK]), 0.04, true);
    const n = tall ? 7 : 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++)
      p.r((r() - 0.5) * 0.3, 0.35 + i * 0.14, (r() - 0.5) * 0.3, 0.34 - i * 0.025, 0.2, 0.34 - i * 0.025, shade(0x4b7a3c, 0.75 + r() * 0.45), 0.06);
  },
  tvBench(p, r) {
    const c = pick(r, [WHITE, DARK, ...WOOD]);
    p.r(0, 0, 0, 1.8, 0.45, 0.42, c, 0.015, true);
    p(0, 0.45, -0.05, 1.1, 0.65, 0.05, 0x111114);
    p(0, 0.45, 0, 0.3, 0.02, 0.2, 0x111114);
    p.spot(0.7, 0.45, 0.05);
  },
  counter(p, r, col, top) {
    p(0, 0, 0, 2.4, 0.88, 0.62, col, true);
    p(0, 0.88, 0.01, 2.42, 0.04, 0.64, top);
    for (let i = 0; i < 4; i++) {
      p(-0.9 + i * 0.6, 0.06, 0.315, 0.56, 0.78, 0.01, shade(col, 0.92));
      p(-0.9 + i * 0.6, 0.7, 0.325, 0.2, 0.02, 0.02, DARK);
    }
    p(0, 1.45, -0.13, 2.4, 0.7, 0.35, col);
    p.spot(r() * 1.6 - 0.8, 0.92, 0.05);
  },
  desk(p, r) {
    const c = pick(r, [WHITE, DARK, ...WOOD]);
    p.r(0, 0.72, 0, 1.4, 0.04, 0.7, c, 0.01, true);
    p(-0.5, 0, 0, 0.4, 0.72, 0.65, c, true);
    p(0.67, 0, 0, 0.04, 0.72, 0.65, c);
    p(0.3, 0.76, -0.2, 0.12, 0.03, 0.12, DARK);
    p(0.3, 0.79, -0.2, 0.02, 0.3, 0.02, DARK);
    p(0.3, 1.05, -0.12, 0.16, 0.08, 0.16, 0xffe2b0, false, 'lamp');
    F.chair(p.sub(0, 0.6, 2), pick(r, [DARK, WHITE]));
    p.spot(0.35, 0.76, 0.1);
  },
  picture(p, r, lx, y, lz) {
    const w = 0.5 + r() * 0.6, h = 0.4 + r() * 0.5;
    p(lx, y, lz, w, h, 0.03, pick(r, [DARK, WHITE, ...WOOD]));
    p(lx, y + 0.05, lz + 0.016, w - 0.1, h - 0.1, 0.005, pick(r, [...FABRIC, ...SOFA, 0x6a8ab0, 0xd8a050]));
  },
  clock(p, lx, y, lz) {
    p.r(lx, y, lz, 0.34, 0.34, 0.04, WHITE, 0.16);
    p(lx, y + 0.17, lz + 0.022, 0.012, 0.12, 0.005, DARK);        // hour hand at nine
    p(lx - 0.05, y + 0.165, lz + 0.022, 0.1, 0.012, 0.005, DARK); // minute hand on the hour
  },
  priceTag(p, r) {
    p(0, 0, 0, 0.25, 0.02, 0.25, DARK);
    p(0, 0, 0, 0.025, 1.1, 0.025, DARK);
    p(0, 1.1, 0, 0.42, 0.3, 0.02, GOLD);
    p(0, 1.2, 0.011, 0.3, 0.06, 0.002, DARK);
    p(0, 1.15, 0.011, 0.2, 0.025, 0.002, DARK);
  },
  // bathroom
  vanity(p, r) {
    const c = pick(r, [WHITE, DARK, ...WOOD]);
    p.r(0, 0.3, 0, 1.0, 0.5, 0.48, c, 0.015, true);
    p.r(0, 0.8, 0.02, 0.9, 0.08, 0.44, WHITE, 0.03);
    p(0, 0.86, 0.05, 0.5, 0.02, 0.3, 0xc8c8c4);
    p(0, 0.88, -0.17, 0.03, 0.18, 0.03, 0xb8b8b8);
    p(0, 1.15, -0.22, 0.85, 0.75, 0.02, 0x9fb3bf);
    p.spot(0.35, 0.88, 0.05);
  },
  bathtub(p) {
    p.r(0, 0, 0, 0.8, 0.58, 1.7, WHITE, 0.08, true);
    p(0, 0.38, 0, 0.62, 0.21, 1.5, 0xc9cdd0);
  },
  toilet(p) {
    p.r(0, 0, 0.05, 0.38, 0.42, 0.55, WHITE, 0.1, true);
    p.r(0, 0.36, -0.2, 0.4, 0.42, 0.18, WHITE, 0.04);
  },
  // children's
  toyBox(p, r) {
    p.r(0, 0, 0, 0.7, 0.42, 0.45, pick(r, TOYS), 0.03, true);
    for (let i = 0; i < 4; i++) p.r((r() - 0.5) * 0.4, 0.42, (r() - 0.5) * 0.2, 0.12, 0.12, 0.12, pick(r, TOYS), 0.04);
  },
  plush(p, r) {
    const c = pick(r, [0xb08d62, 0xd8cfae, 0x8a6a4a, 0xc89f9f]);
    p.r(0, 0, 0, 0.26, 0.26, 0.2, c, 0.1);
    p.r(0, 0.24, 0, 0.2, 0.18, 0.18, c, 0.08);
    p.r(-0.07, 0.4, 0, 0.06, 0.06, 0.04, c, 0.03);
    p.r(0.07, 0.4, 0, 0.06, 0.06, 0.04, c, 0.03);
  },
};

// ---------------------------------------------------------------- departments
// Each returns the department name for its hanging sign.
function roomShell(p, r, wallCol, floorCol) {
  const L = INNER * 2;
  p(0, 0, 0, L, 0.006, L, floorCol);
  p(0, 0, -INNER + 0.06, L, 2.7, 0.12, wallCol, true);
  p(0, 2.7, -INNER + 0.06, L + 0.04, 0.06, 0.16, WHITE);
  p(0, 0, -INNER + 0.13, L, 0.1, 0.02, shade(wallCol, 0.8));
  if (r() < 0.75) p(-INNER + 0.06, 0, -INNER + 3.2, 0.12, 2.7, 6.4, wallCol, true);
  if (r() < 0.4) p(INNER - 0.06, 0, -INNER + 2.2, 0.12, 2.7, 4.4, wallCol, true);
  return -INNER + 0.12;
}

export function showroom(b, r, cx, cz, forcedQ) {
  const q = forcedQ ?? Math.floor(r() * 4);
  const p = placer(b, cx, cz, q);
  const wall = pick(r, PAINT);
  const kind = pick(r, ['living', 'bedroom', 'kitchen', 'office', 'living', 'bedroom']);
  const back = roomShell(p, r, wall, pick(r, [0xb08d62, 0xc9a87c, 0x9a9488, 0xcfc8b8]));

  // wall dressing
  const nPics = Math.floor(r() * 3);
  for (let i = 0; i < nPics; i++) F.picture(p, r, -3.5 + i * 2.4 + r(), 1.3 + r() * 0.3, back + 0.01);
  if (r() < 0.5) F.clock(p, 3.6, 1.9, back + 0.01);
  F.priceTag(p.sub(INNER - 0.6, INNER - 0.4), r);
  if (r() < 0.45) p.mannequin(-1.5 + r() * 3, INNER - 1.4);

  if (kind === 'living') {
    F.sofa(p.sub(0, back + 0.6), r);
    F.rug(p.sub(0, back + 2.3), r, 3, 2.2);
    F.coffeeTable(p.sub(0, back + 2.2), r);
    F.tvBench(p.sub(0, back + 4.8, 2), r);
    F.floorLamp(p.sub(1.5, back + 0.3), r);
    F.cubeShelf(p.sub(-INNER + 0.4, -1.0, 1), r);
    F.plant(p.sub(-1.6, back + 0.3), r, true);
    if (r() < 0.5) F.sofa(p.sub(2.9, back + 2.4, 3), r);
    else F.armchair(p.sub(2.6, back + 2.2, 3), r);
  } else if (kind === 'bedroom') {
    F.bed(p.sub(0, back + 1.08), r);
    F.nightstand(p.sub(-1.2, back + 0.25), r);
    F.nightstand(p.sub(1.2, back + 0.25), r);
    F.rug(p.sub(0, back + 2.9), r, 2.4, 1.4);
    F.wardrobe(p.sub(-INNER + 0.45, -0.8, 1), r);
    if (r() < 0.6) F.desk(p.sub(3.2, back + 0.4), r);
    else F.bookcase(p.sub(3.2, back + 0.2), r);
    if (r() < 0.5) F.armchair(p.sub(3.0, back + 3.0, 3), r);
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
    F.plant(p.sub(3.5, back + 3.4), r, true);
  }
  return { living: 'LIVING ROOMS', bedroom: 'BEDROOMS', kitchen: 'KITCHENS', office: 'WORKSPACES' }[kind];
}

export function bathroom(b, r, cx, cz) {
  const p = placer(b, cx, cz, Math.floor(r() * 4));
  const back = roomShell(p, r, pick(r, [0xe8ecec, 0xc7d4d8, 0xd8d2c8]), 0xcfd2d2);
  // tiled back wall
  for (let i = 0; i < 12; i++) p(-INNER + 0.45 + i * 0.86, 0.1, back + 0.005, 0.01, 2.0, 0.01, 0xb0b8ba);
  F.vanity(p.sub(-2.5, back + 0.25), r);
  F.vanity(p.sub(-1.2, back + 0.25), r);
  F.bathtub(p.sub(2.6, back + 0.95, 0));
  F.toilet(p.sub(0.6, back + 0.3));
  p(1.4, 0, back + 0.4, 0.04, 1.0, 0.3, 0xb8b8b8); // towel rail
  p.r(1.4, 0.55, back + 0.42, 0.06, 0.5, 0.36, pick(r, FABRIC), 0.02);
  F.priceTag(p.sub(INNER - 0.6, INNER - 0.4), r);
  F.plant(p.sub(-INNER + 0.5, 1.5), r);
  return 'BATHROOMS';
}

export function kids(b, r, cx, cz) {
  const p = placer(b, cx, cz, Math.floor(r() * 4));
  const back = roomShell(p, r, pick(r, [0xd8e4c8, 0xe8d0d0, 0xc8d8e8, 0xf0e0b0]), 0xc9a87c);
  F.bunkBed(p.sub(-2.6, back + 1.05), r);
  F.rug(p.sub(1, 0), r, 3, 2.4);
  F.toyBox(p.sub(0.4, back + 0.3), r);
  F.toyBox(p.sub(-INNER + 0.4, 2.0, 1), r);
  const t = p.sub(1.6, 0.4);
  t.r(0, 0.48, 0, 0.8, 0.04, 0.6, pick(r, TOYS), 0.015, true);
  legs4(t, 0.75, 0.55, 0.48, 0.04, WHITE);
  for (const [x, z, q] of [[-0.55, 0, 1], [0.55, 0, 3]]) {
    const c = t.sub(x, z, q);
    c.r(0, 0.28, 0, 0.3, 0.03, 0.3, pick(r, TOYS), 0.01);
    legs4(c, 0.28, 0.28, 0.28, 0.03, WHITE);
  }
  for (let i = 0; i < 3; i++) F.plush(p.sub(-1.0 + i * 0.4 + r() * 0.2, back + 0.25), r);
  F.cubeShelf(p.sub(3.6, back + 0.25), r);
  F.priceTag(p.sub(INNER - 0.6, INNER - 0.4), r);
  if (r() < 0.6) p.mannequin(2.5, 2.5);
  return 'CHILDREN’S';
}

export function lighting(b, r, cx, cz) {
  // pendant lamps over display tables; at night this is the brightest place in the store
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const x = cx + (i - 1) * 3.4, z = cz + (j - 1) * 3.4;
    if (i === 1 && j === 1) {
      b.box('solid', x, 0.4, z, 1.6, 0.8, 1.6, WHITE, { solid: true, round: 0.02 });
      for (let k = 0; k < 4; k++) {
        const lx = x + (k % 2 - 0.5) * 0.9, lz = z + (Math.floor(k / 2) - 0.5) * 0.9;
        b.box('solid', lx, 0.82, lz, 0.14, 0.04, 0.14, DARK);
        b.box('solid', lx, 0.98, lz, 0.025, 0.3, 0.025, DARK);
        b.box('lamp', lx, 1.2, lz, 0.24, 0.18, 0.24, pick(r, [0xffe2b0, 0xfff0d8, 0xffd090]), { round: 0.05 });
      }
      b.spots.push([x + 0.3, 0.8, z + 0.3]);
    } else {
      const h = 2.1 + r() * 0.8, s = 0.25 + r() * 0.35;
      b.box('solid', x, (CEIL + h) / 2, z, 0.012, CEIL - h, 0.012, DARK, { ao: false });
      b.box('lamp', x, h - s / 2, z, s, s * 0.7, s, pick(r, [0xffe2b0, 0xfff0d8, 0xffd090, 0xffc8a0]), { round: s * 0.3 });
      if (r() < 0.5) { F.floorLamp(placer(b, x + 0.8, z + 0.6, 0), r); }
    }
  }
  return 'LIGHTING';
}

export function textiles(b, r, cx, cz) {
  for (const [sx, sz] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]) {
    const x = cx + sx, z = cz + sz;
    b.box('solid', x, 0.4, z, 1.8, 0.8, 1.1, pick(r, WOOD), { solid: true, round: 0.02 });
    let y = 0.8;
    for (let k = 0; k < 4 + Math.floor(r() * 5); k++) {
      const h = 0.05 + r() * 0.04;
      const c = pick(r, [...FABRIC, WHITE, ...SOFA]);
      b.box('solid', x - 0.45, y + h / 2, z, 0.7, h, 0.5, c, { round: 0.02, ao: false });
      b.box('solid', x + 0.45, y + h / 2, z, 0.7, h, 0.5, pick(r, [...FABRIC, WHITE]), { round: 0.02, ao: false });
      y += h;
    }
    b.spots.push([x, y, z + 0.35]);
  }
  // rug display rails
  const along = r() < 0.5;
  for (let k = -2; k <= 2; k++) {
    const x = cx + (along ? k * 0.35 : 0), z = cz + (along ? 0 : k * 0.35);
    b.box('solid', x, 1.25, z, along ? 0.02 : 1.6, 2.1, along ? 1.6 : 0.02, pick(r, FABRIC), { ao: false });
  }
  b.collider(cx, cz, along ? 1.6 : 1.8, along ? 1.8 : 1.6, 2.3);
  b.box('solid', cx, 2.32, cz, along ? 1.8 : 1.7, 0.05, along ? 1.7 : 1.8, DARK);
  if (r() < 0.8) b.mannequins.push({ x: cx + 1.2, z: cz, yaw: r() * 6.28 });
  if (r() < 0.6) b.mannequins.push({ x: cx - 1.2, z: cz + 1.3, yaw: r() * 6.28 });
  return 'TEXTILES';
}

function rack(b, r, x, z, alongX, len) {
  const steel = 0x4a5a6e, beam = 0xd2702c, D = 1.1, H = 3.6;
  const levels = [0.12, 1.3, 2.5];
  const P = (u, y0, v, lu, h, lv, col, opts = {}) => {
    const [px, pz, w, d] = alongX ? [x + u, z + v, lu, lv] : [x + v, z + u, lv, lu];
    b.box('solid', px, y0 + h / 2, pz, w, h, d, col, opts);
  };
  if (alongX) b.collider(x, z, len, D, H); else b.collider(x, z, D, len, H);
  const bays = Math.round(len / 2.5);
  for (let i = 0; i <= bays; i++) {
    const u = -len / 2 + (i * len) / bays;
    for (const v of [-D / 2, D / 2]) P(u, 0, v, 0.08, H, 0.08, steel);
    P(u, 0.6, 0, 0.03, 0.03, D, steel);
    P(u, 1.9, 0, 0.03, 0.03, D, steel);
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
        P(u + bw / 2, y + 0.122, v, bw - 0.04, bh, bd, pick(r, BOXES), { round: 0.01 });
        if (r() < 0.35) { const side = r() < 0.5 ? 1 : -1; P(u + bw / 2, y + 0.12 + bh * 0.4, v + side * (bd / 2 + 0.003), bw * 0.5, 0.12, 0.004, 0xf2f0e8); }
        if (r() < 0.2) P(u + bw / 2, y + 0.122 + bh, v, bw * 0.3, 0.004, bd + 0.01, 0xc8b070); // tape
      } else if (y < 2 && r() < 0.5) {
        const [sx, sz] = alongX ? [x + u + bw / 2, z] : [x, z + u + bw / 2];
        b.spots.push([sx, y + 0.12, sz]);
      }
      u += bw;
    }
  }
  const [ex, ez] = alongX ? [x + len / 2 + 0.03, z] : [x, z + len / 2 + 0.03];
  b.box('solid', ex, 3.3, ez, alongX ? 0.02 : 0.6, 0.4, alongX ? 0.6 : 0.02, GOLD);
}

export function warehouse(b, r, cx, cz, aisle) {
  const alongX = r() < 0.5;
  const len = INNER * 2;
  const offs = r() < 0.5 ? [-2.6, 2.6] : [-3.6, 0, 3.6];
  for (const o of offs) {
    if (alongX) rack(b, r, cx, cz + o, true, len);
    else rack(b, r, cx + o, cz, false, len);
  }
  b.box('solid', cx, 0.003, cz, len, 0.006, len, 0x8f8b82, { ao: false });
  // a forgotten pallet jack
  if (r() < 0.3) {
    const o = offs[0] + (offs[1] - offs[0]) / 2;
    const [x, z] = alongX ? [cx + (r() - 0.5) * 6, cz + o] : [cx + o, cz + (r() - 0.5) * 6];
    b.box('solid', x, 0.06, z, alongX ? 1.1 : 0.5, 0.08, alongX ? 0.5 : 1.1, 0xc84030);
    b.box('solid', x, 0.6, z + (alongX ? 0 : 0.5), 0.05, 1.1, 0.05, DARK);
  }
  return `SELF SERVE · AISLE ${aisle}`;
}

export function marketHall(b, r, cx, cz) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = cx + sx * 2.6, z = cz + sz * 2.6;
    const col = pick(r, [0x7a7a74, DARK, WHITE]);
    b.box('solid', x, 0.35, z, 1.6, 0.7, 1.6, col, { solid: true, round: 0.02 });
    const item = pick(r, [...FABRIC, GOLD, 0xc8574a, 0x4a8ac8, WHITE]);
    for (let i = 0; i < 11; i++) {
      const s = 0.2 + r() * 0.2;
      b.box('solid', x + (r() - 0.5) * 1.2, 0.7 + s / 2, z + (r() - 0.5) * 1.2, s, s, s, shade(item, 0.85 + r() * 0.3), { round: s * 0.2, ao: false });
    }
    b.box('solid', x, 1.2, z + 0.8, 0.02, 1.0, 0.02, DARK);
    b.box('solid', x, 1.8, z + 0.8, 0.5, 0.3, 0.02, GOLD);
    if (r() < 0.4) b.spots.push([x + 0.5, 0.7, z - 0.5]);
  }
  return 'MARKET HALL';
}

export function cafeteria(b, r, cx, cz) {
  b.box('solid', cx, 0.003, cz, INNER * 2, 0.006, INNER * 2, 0xcfc8b8, { ao: false });
  for (const [sx, sz] of [[-2.8, -2.8], [2.8, -2.8], [-2.8, 2.8], [2.8, 2.8], [0, 0]]) {
    F.table(placer(b, cx + sx, cz + sz, Math.floor(r() * 2)), r);
  }
  return 'RESTAURANT';
}

export function pallets(b, r, cx, cz) {
  const n = 2 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const x = cx + (r() - 0.5) * 7, z = cz + (r() - 0.5) * 7;
    b.box('solid', x, 0.07, z, 1.2, 0.14, 1.0, 0xb59a6a, { solid: true });
    let y = 0.14;
    const layers = 1 + Math.floor(r() * 4);
    for (let k = 0; k < layers; k++) {
      const h = 0.3 + r() * 0.3;
      b.box('solid', x, y + h / 2, z, 1.15, h, 0.95, pick(r, BOXES), { solid: true, round: 0.01 });
      y += h;
    }
    if (r() < 0.4) b.box('solid', x, y / 2 + 0.07, z, 1.17, y - 0.1, 0.97, 0xdfe4e8, { ao: false }); // shrink wrap
    if (r() < 0.3) b.spots.push([x, y, z]);
  }
  return 'WAREHOUSE';
}

// The one way out. It only exists once you have survived long enough.
export function collectionPoint(b, cx, cz) {
  b.box('solid', cx, 0.003, cz, INNER * 2, 0.006, INNER * 2, 0xd8d4cc, { ao: false });
  b.box('solid', cx, 0.5, cz - 1, 4.4, 1.0, 0.8, GOLD, { solid: true });
  b.box('solid', cx, 1.02, cz - 1, 4.5, 0.04, 0.9, WHITE);
  b.box('solid', cx, 1.6, cz - INNER + 0.1, INNER * 2, 3.2, 0.2, WHITE, { solid: true });
  b.box('solid', cx, 1.2, cz - INNER + 0.21, 1.4, 2.4, 0.02, DARK);
  b.box('panel', cx, 1.2, cz - INNER + 0.23, 1.2, 2.25, 0.02, 0xfff6e0);
  b.box('sign', cx, 2.75, cz - INNER + 0.26, 1.2, 0.42, 0.06, 0);
  for (const sx of [-3, 3]) b.box('panel', cx + sx, 3.0, cz - INNER + 0.22, 1.6, 0.5, 0.02, GOLD);
  return 'COLLECTION POINT';
}

// A shopping trolley left in a walkway.
export function cart(b, x, z, rot) {
  const p = placer(b, x, z, rot);
  const g = 0x8a8f96;
  p(0, 0.08, 0, 0.55, 0.04, 0.85, g, true);
  p(0, 0.45, 0, 0.55, 0.03, 0.85, g);
  p(0, 0.88, 0, 0.58, 0.03, 0.9, g);
  for (const sx of [-0.28, 0.28]) {
    p(sx, 0.45, 0, 0.02, 0.45, 0.88, g);
    for (const sz of [-0.38, 0.38]) { p(sx, 0, sz, 0.05, 0.08, 0.05, DARK); p(sx, 0.08, sz, 0.025, 0.82, 0.025, g); }
  }
  p(0, 0.45, 0.43, 0.56, 0.45, 0.02, g);
  p(0, 0.95, -0.5, 0.56, 0.04, 0.04, 0xc84030);
  p.col(0, 0, 0.6, 0.9, 1.0);
}
