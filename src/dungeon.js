// Floors under the cottage: rooms joined by tunnels, made fresh every trip.
export const CELL = 3;

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function genFloor(floor, seed, opts = {}) {
  const R = rng(seed);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const size = opts.boss ? 15 : Math.min(23, 13 + Math.floor(floor / 3) * 2);
  const g = Array.from({ length: size }, () => new Uint8Array(size).fill(1));
  const rooms = [];
  if (opts.boss) {
    rooms.push({ x: 1, y: size - 4, w: 3, h: 3 });
    rooms.push({ x: 2, y: 2, w: size - 4, h: size - 8 });
  } else {
    const want = 6 + Math.floor(size / 3);
    for (let t = 0; t < 200 && rooms.length < want; t++) {
      const w = ri(2, 4 + (opts.arena ? 3 : 0)), h = ri(2, 4 + (opts.arena ? 3 : 0));
      const x = ri(1, size - w - 1), y = ri(1, size - h - 1);
      if (rooms.some((r) => x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y)) continue;
      rooms.push({ x, y, w, h });
    }
  }
  for (const r of rooms) for (let i = r.x; i < r.x + r.w; i++) for (let j = r.y; j < r.y + r.h; j++) g[i][j] = 0;
  const centre = (r) => [r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2)];
  const dig = (a, b) => {
    let [x, y] = a; const [tx, ty] = b;
    const xFirst = R() < 0.5;
    const step = () => { if (xFirst ? x !== tx : y === ty) x += Math.sign(tx - x); else y += Math.sign(ty - y); };
    while (x !== tx || y !== ty) { step(); g[x][y] = 0; }
  };
  // join rooms in a chain, then add a few loops so there are ways around
  const order = rooms.map((r, i) => i).sort(() => R() - 0.5);
  for (let i = 1; i < order.length; i++) dig(centre(rooms[order[i - 1]]), centre(rooms[order[i]]));
  for (let k = 0; k < Math.floor(rooms.length / 3); k++) dig(centre(rooms[ri(0, rooms.length - 1)]), centre(rooms[ri(0, rooms.length - 1)]));

  // where you arrive, and the way down: as far apart as the tunnels allow
  const start = centre(rooms[opts.boss ? 0 : order[0]]);
  const dist = bfs(g, start);
  let stairs = start, far = -1;
  const cells = [];
  for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) if (!g[i][j]) {
    cells.push([i, j]);
    if (dist[i][j] > far) { far = dist[i][j]; stairs = [i, j]; }
  }
  if (opts.boss) stairs = null;

  // glimmer, mostly away from where you arrive
  const pickups = [];
  const n = opts.pickups || 30;
  for (let k = 0; k < n * 4 && pickups.length < n; k++) {
    const [i, j] = cells[ri(0, cells.length - 1)];
    if (dist[i][j] < 2) continue;
    if (R() > 0.35 + dist[i][j] / far) continue;
    pickups.push({ i, j, ox: (R() - 0.5) * 1.8, oz: (R() - 0.5) * 1.8, kind: 'glimmer' });
  }
  if (opts.amber) for (let k = 0; k < opts.amber; k++) { const [i, j] = cells[ri(0, cells.length - 1)]; if (dist[i][j] > 3) pickups.push({ i, j, ox: 0, oz: 0, kind: 'amber' }); }

  // braziers: every fifth floor the way down is shut until they are lit
  const braziers = [];
  if (opts.braziers) {
    const pool = cells.filter(([i, j]) => dist[i][j] > far * 0.3 && (i !== stairs[0] || j !== stairs[1]));
    for (let k = 0; k < opts.braziers && pool.length; k++) braziers.push(pool.splice(ri(0, pool.length - 1), 1)[0]);
  }
  // a note, sometimes
  let note = null;
  if (opts.note) { const pool = cells.filter(([i, j]) => dist[i][j] > 3); note = pool[ri(0, pool.length - 1)] || cells[0]; }
  // mushrooms and roots for looks
  const decor = [];
  for (const [i, j] of cells) if (R() < 0.35) decor.push({ i, j, ox: (R() - 0.5) * 2.4, oz: (R() - 0.5) * 2.4, s: 0.5 + R(), kind: R() < 0.7 ? 'shroom' : 'pebble', hue: R() });

  return { floor, size, g, start, stairs, cells, pickups, braziers, note, decor, rooms, dist, far };
}

export function bfs(g, from) {
  const size = g.length;
  const d = Array.from({ length: size }, () => new Int16Array(size).fill(-1));
  const q = [from]; d[from[0]][from[1]] = 0;
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size || g[nx][ny] || d[nx][ny] >= 0) continue;
      d[nx][ny] = d[x][y] + 1; q.push([nx, ny]);
    }
  }
  return d;
}

export const toWorld = (L, i, j) => [(i - L.size / 2 + 0.5) * CELL, (j - L.size / 2 + 0.5) * CELL];
export const toCell = (L, x, z) => [Math.floor(x / CELL + L.size / 2), Math.floor(z / CELL + L.size / 2)];
export const solid = (L, i, j) => i < 0 || j < 0 || i >= L.size || j >= L.size || L.g[i][j] === 1;
