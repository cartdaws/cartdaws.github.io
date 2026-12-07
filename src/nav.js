// Navigation. Every loaded cell keeps a walkability grid (0.5 m squares)
// built from its colliders, inflated by the walker's radius. A* runs over the
// grids of all loaded cells, then the path is pulled tight so walkers cut
// corners naturally instead of zig-zagging square to square.

export const RES = 0.5;          // metres per nav square
const AGENT = 0.36;              // clearance kept from furniture
const MAX_EXPAND = 3500;         // A* search budget per request

// Build the grid for one cell. Returns a Uint8Array, 1 = blocked.
export function buildGrid(cell, cx, cz, colliders) {
  const n = Math.round(cell / RES);
  const grid = new Uint8Array(n * n);
  const ox = cx * cell - cell / 2, oz = cz * cell - cell / 2;
  for (const b of colliders) {
    if (b.h < 0.25) continue;
    const i0 = Math.max(0, Math.floor((b.x0 - AGENT - ox) / RES));
    const i1 = Math.min(n - 1, Math.floor((b.x1 + AGENT - ox) / RES));
    const j0 = Math.max(0, Math.floor((b.z0 - AGENT - oz) / RES));
    const j1 = Math.min(n - 1, Math.floor((b.z1 + AGENT - oz) / RES));
    for (let i = i0; i <= i1; i++) {
      const x = ox + (i + 0.5) * RES;
      const dx = x < b.x0 ? b.x0 - x : x > b.x1 ? x - b.x1 : 0;
      for (let j = j0; j <= j1; j++) {
        const z = oz + (j + 0.5) * RES;
        const dz = z < b.z0 ? b.z0 - z : z > b.z1 ? z - b.z1 : 0;
        if (dx * dx + dz * dz < AGENT * AGENT) grid[i * n + j] = 1;
      }
    }
  }
  return grid;
}

// Minimal binary heap keyed on f.
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(node) {
    const a = this.a;
    a.push(node);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

export class Nav {
  constructor(world, cell) {
    this.world = world;
    this.cell = cell;
    this.n = Math.round(cell / RES);
  }

  // Global square coordinates.
  g(v) { return Math.floor(v / RES); }

  walkable(gx, gz) {
    const n = this.n, half = n / 2;
    const cx = Math.floor((gx + half) / n), cz = Math.floor((gz + half) / n);
    const c = this.world.chunks.get(cx + ',' + cz);
    if (!c) return false;
    const i = gx - (cx * n - half), j = gz - (cz * n - half);
    return c.grid[i * n + j] === 0;
  }

  walkableAt(x, z) { return this.walkable(this.g(x), this.g(z)); }

  // Can a walker go in a straight line from a to b?
  lineClear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(d / (RES * 0.5));
    for (let s = 0; s <= steps; s++) {
      const t = steps ? s / steps : 0;
      if (!this.walkableAt(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }

  nearestWalkable(gx, gz, r = 4) {
    if (this.walkable(gx, gz)) return [gx, gz];
    for (let k = 1; k <= r; k++)
      for (let dx = -k; dx <= k; dx++) for (let dz = -k; dz <= k; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
        if (this.walkable(gx + dx, gz + dz)) return [gx + dx, gz + dz];
      }
    return null;
  }

  // A* from (ax,az) to (bx,bz). Returns world points, or null.
  find(ax, az, bx, bz) {
    const s = this.nearestWalkable(this.g(ax), this.g(az), 3);
    const e = this.nearestWalkable(this.g(bx), this.g(bz), 4);
    if (!s || !e) return null;
    const key = (x, z) => (x + 32768) * 65536 + (z + 32768);
    const goal = key(e[0], e[1]);
    const open = new Heap();
    const gScore = new Map();
    const from = new Map();
    const h = (x, z) => {
      const dx = Math.abs(x - e[0]), dz = Math.abs(z - e[1]);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    const sk = key(s[0], s[1]);
    gScore.set(sk, 0);
    open.push({ x: s[0], z: s[1], k: sk, f: h(s[0], s[1]) });
    let expanded = 0, found = false, best = null, bestH = Infinity;
    while (open.size && expanded < MAX_EXPAND) {
      const cur = open.pop();
      const gc = gScore.get(cur.k);
      if (cur.f - h(cur.x, cur.z) > gc + 1e-6) continue; // stale entry
      expanded++;
      const hc = h(cur.x, cur.z);
      if (hc < bestH) { bestH = hc; best = cur; }
      if (cur.k === goal) { found = true; best = cur; break; }
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const nx = cur.x + dx, nz = cur.z + dz;
        if (!this.walkable(nx, nz)) continue;
        if (dx && dz && (!this.walkable(cur.x + dx, cur.z) || !this.walkable(cur.x, cur.z + dz))) continue;
        const nk = key(nx, nz);
        const ng = gc + (dx && dz ? 1.414 : 1);
        if (ng < (gScore.get(nk) ?? Infinity)) {
          gScore.set(nk, ng);
          from.set(nk, cur);
          open.push({ x: nx, z: nz, k: nk, f: ng + h(nx, nz) });
        }
      }
    }
    if (!best) return null;
    // walk back; if the goal was not reached, head for the closest square found
    const squares = [];
    let c = best;
    while (c) { squares.push(c); c = from.get(c.k); }
    squares.reverse();
    const pts = squares.map((q) => ({ x: (q.x + 0.5) * RES, z: (q.z + 0.5) * RES }));
    if (found) pts.push({ x: bx, z: bz });
    return this.smooth(ax, az, pts);
  }

  // Pull the path tight: from each point jump to the furthest point in sight.
  smooth(ax, az, pts) {
    const out = [];
    let cx = ax, cz = az, i = 0;
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 40);
      while (j > i && !this.lineClear(cx, cz, pts[j].x, pts[j].z)) j--;
      out.push(pts[j]);
      cx = pts[j].x; cz = pts[j].z;
      i = j + 1;
    }
    return out;
  }
}
