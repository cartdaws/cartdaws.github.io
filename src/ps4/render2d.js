// A software 3D renderer on a Canvas 2D context: no WebGL, no shaders.
//  - Every face is a flat-shaded polygon (smoothly shaded sun, sky/ground light, a few point lights, fog).
//  - Faces are painted back to front (a bucket sort, so it costs the same however they're ordered).
//    Floors are painted first, lowest first; ceilings before that; everything else by depth.
//  - Big still meshes are cut into chunks, so whole chunks behind you or out of sight are skipped.
//  - Rooms joined by doorways (portals): a room you're not in is only drawn where its doorway shows.
//  - Words and pictures (signs, posters, the TV) are drawn as images when near; otherwise their average colour.
//  - The picture is drawn small and scaled up, and the size adapts to keep the frame rate up.

const NB = 4096; // depth buckets
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// linear -> sRGB byte
const L2S = new Uint8Array(4097);
for (let i = 0; i <= 4096; i++) { const c = i / 4096; L2S[i] = Math.round(255 * (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }
// colour strings, cached at 6 bits a channel
const CS = new Array(1 << 18);
const css = (r, g, b) => { const k = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2); return CS[k] || (CS[k] = 'rgb(' + (((r >> 2) << 2) | 2) + ',' + (((g >> 2) << 2) | 2) + ',' + (((b >> 2) << 2) | 2) + ')'); };
// three's ACES filmic curve, then to sRGB bytes
const TM = new Float32Array(3);
function tone(r, g, b, k) {
  r *= k; g *= k; b *= k;
  let x = 0.59719 * r + 0.35458 * g + 0.04823 * b, y = 0.076 * r + 0.90834 * g + 0.01566 * b, z = 0.0284 * r + 0.13383 * g + 0.83777 * b;
  x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
  y = (y * (y + 0.0245786) - 0.000090537) / (y * (0.983729 * y + 0.432951) + 0.238081);
  z = (z * (z + 0.0245786) - 0.000090537) / (z * (0.983729 * z + 0.432951) + 0.238081);
  TM[0] = L2S[(clamp01(1.60475 * x - 0.53108 * y - 0.07367 * z) * 4096) | 0];
  TM[1] = L2S[(clamp01(-0.10208 * x + 1.10813 * y - 0.00605 * z) * 4096) | 0];
  TM[2] = L2S[(clamp01(-0.00327 * x - 0.07276 * y + 1.07602 * z) * 4096) | 0];
  if (GS !== 1 || GC !== 1) {
    // the later acts look a little washed out (saturation) and harder (contrast)
    const l = 0.299 * TM[0] + 0.587 * TM[1] + 0.114 * TM[2];
    for (let i = 0; i < 3; i++) { const v = ((l + (TM[i] - l) * GS) - 128) * GC + 128; TM[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
  }
}
let GS = 1, GC = 1;
const toneCss = (c, k) => { tone(c.r, c.g, c.b, k); return [TM[0], TM[1], TM[2]]; };

// ------------------------------------------------ preparing geometry: flat arrays, big faces cut up, big meshes chunked
const SUB = 2.6; // the longest a wall panel may be, so painting back to front works
const SUBF = 6; // floors are painted lowest first, so they can be bigger
// where to cut an edge of length len into pieces no longer than step (as fractions 0..1)
const steps = (len, step) => { const n = Math.min(16, Math.max(1, Math.ceil(len / step))), out = []; for (let i = 0; i <= n; i++) out.push(i / n); return out; };
const tidy = (list) => { const l = list.filter((v) => v >= 0 && v <= 1).sort((p, q) => p - q), out = []; for (const v of l) if (!out.length || v - out[out.length - 1] > 0.004) out.push(v); if (out[out.length - 1] < 1) out.push(1); if (out[0] > 0) out.unshift(0); out[out.length - 1] = 1; return out; };
// faces lying flat on a room's wall (the wall itself, and anything hung on it, by how far it stands out): rooms are boxes,
// so these are always behind whatever else is in the room, and are painted first, nearest the wall first
// Faces inside a wall that face the room (the backs of the outside brick, of window panes...) can never be seen, and
// would be painted over the wall: they're marked -2 and left out (except where the wall has a doorway in it: holes).
const WALL_OFF = 0.09;
function wallOffsets(P, fo, fv, nf, mw, bounds, holes) {
  const e = mw.elements, out = new Float32Array(nf).fill(-1), wx = [], wy = [], wz = [];
  for (let k = 0; k < nf; k++) {
    const s0 = fo[k], n = fo[k + 1] - s0;
    let nx = 0, ny = 0, nz = 0;
    for (let j = 0; j < n; j++) {
      const i = fv[s0 + j] * 3, x = P[i], y = P[i + 1], z = P[i + 2];
      wx[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; wy[j] = e[1] * x + e[5] * y + e[9] * z + e[13]; wz[j] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    for (let j = 0; j < n; j++) { const j2 = (j + 1) % n; nx += (wy[j] - wy[j2]) * (wz[j] + wz[j2]); ny += (wz[j] - wz[j2]) * (wx[j] + wx[j2]); nz += (wx[j] - wx[j2]) * (wy[j] + wy[j2]); }
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz); if (nl < 1e-9) continue;
    nx /= nl; nz /= nl;
    for (const b of bounds) {
      // b: [x0, x1, z0, z1]; the four walls, each facing into the room
      const planes = [[nx, b[0], 0, 1], [-nx, -b[1], 0, -1], [nz, b[2], 2, 1], [-nz, -b[3], 2, -1]];
      for (const [dot, v, axis, sg] of planes) {
        if (dot < 0.9) continue;
        let ok = true, inside = true, sum = 0, olo = 1e9, ohi = -1e9, ylo = 1e9, yhi = -1e9, along = 0;
        for (let j = 0; j < n; j++) {
          const off = (axis === 0 ? wx[j] : wz[j]) * sg - v, ox = axis === 0 ? wz[j] : wx[j], lo = axis === 0 ? b[2] : b[0], hi = axis === 0 ? b[3] : b[1];
          const lat = ox >= lo - 0.12 && ox <= hi + 0.12 && wy[j] >= -0.1 && wy[j] <= 3.2;
          if (off < -0.005 || off > WALL_OFF || !lat) ok = false; else sum += off;
          if (off > -0.005 || off < -0.45) inside = false;
          if (ox < olo) olo = ox; if (ox > ohi) ohi = ox; if (wy[j] < ylo) ylo = wy[j]; if (wy[j] > yhi) yhi = wy[j]; along += axis === 0 ? wx[j] : wz[j];
        }
        if (ok) { out[k] = Math.max(0, sum / n); break; }
        // (a face buried in the wall needs only to overlap the room: the brick skin runs past its corners and above its ceiling)
        const lo = axis === 0 ? b[2] : b[0], hi = axis === 0 ? b[3] : b[1];
        if (inside && ohi > lo && olo < hi && yhi > 0 && ylo < 3.2) {
          along /= n;
          let hole = false;
          // (the doorways are 2.4 high: brick above one can't be seen through it, only painted over the wall above the door)
          for (const h of holes || []) if (axis === 2 && Math.abs(along - h[2]) < 0.45 && ohi > h[0] && olo < h[1] && ylo < 2.42) hole = true;
          if (!hole) { out[k] = -2; break; }
        }
      }
      if (out[k] !== -1) break;
    }
  }
  return out;
}

function compile(geo, mw, cellOf, isSkinned, cuts, bounds, holes) {
  const pa = geo.attributes.position; if (!pa) return null;
  const src = pa.array, col = geo.attributes.color, uvA = geo.attributes.uv, si = geo.attributes.skinIndex;
  let faces = geo.faces;
  if (!faces) { faces = []; if (geo.index) { const ix = geo.index.array; for (let i = 0; i + 2 < ix.length; i += 3) faces.push([ix[i], ix[i + 1], ix[i + 2]]); } else for (let i = 0; i + 2 < pa.count; i += 3) faces.push([i, i + 1, i + 2]); }
  const pos = Array.from(src), uv = uvA ? Array.from(uvA.array) : null, vc = col ? Array.from(col.array) : null, vb = si ? [] : null;
  if (si) for (let i = 0; i < pa.count; i++) vb.push(si.array[i * si.itemSize]);
  const out = [];
  const addV = (x, y, z, u, v, from) => {
    const n = pos.length / 3; pos.push(x, y, z);
    if (uv) uv.push(u, v);
    if (vc) vc.push(vc[from * 3], vc[from * 3 + 1], vc[from * 3 + 2]);
    if (vb) vb.push(vb[from]);
    return n;
  };
  for (const f of faces) {
    if (f.length !== 4 || isSkinned) { out.push(f); continue; }
    const [a, b, c, d] = f, P = (i, k) => pos[i * 3 + k];
    const e1 = Math.hypot(P(b, 0) - P(a, 0), P(b, 1) - P(a, 1), P(b, 2) - P(a, 2)), e2 = Math.hypot(P(d, 0) - P(a, 0), P(d, 1) - P(a, 1), P(d, 2) - P(a, 2));
    const ux = P(b, 0) - P(a, 0), uy = P(b, 1) - P(a, 1), uz = P(b, 2) - P(a, 2), wx = P(d, 0) - P(a, 0), wy = P(d, 1) - P(a, 1), wz = P(d, 2) - P(a, 2);
    const ny = uz * wx - ux * wz, nl = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx) || 1;
    const low = Math.max(P(a, 1), P(b, 1), P(c, 1)) < 0.35, floor = ny / nl > 0.95 && low;
    if (ny / nl < -0.95 && low) { out.push(f); continue; } // the underside of the ground: never seen
    // floors are painted lowest first, so they can be in bigger pieces; they're also cut where rooms begin (cuts)
    const step = floor ? SUBF : SUB;
    const ss = steps(e1, step), ts = steps(e2, step);
    if (floor && cuts && mw) {
      const e = mw.elements, W = (i, k) => { const x = P(i, 0), y = P(i, 1), z = P(i, 2); return k === 0 ? e[0] * x + e[4] * y + e[8] * z + e[12] : e[2] * x + e[6] * y + e[10] * z + e[14]; };
      const ax = W(a, 0), az = W(a, 2), bx = W(b, 0) - ax, bz = W(b, 2) - az, dx = W(d, 0) - ax, dz = W(d, 2) - az;
      for (const X of cuts.x || []) { if (Math.abs(bx) > 0.01 && Math.abs(dx) < 0.01) ss.push((X - ax) / bx); if (Math.abs(dx) > 0.01 && Math.abs(bx) < 0.01) ts.push((X - ax) / dx); }
      for (const Z of cuts.z || []) { if (Math.abs(bz) > 0.01 && Math.abs(dz) < 0.01) ss.push((Z - az) / bz); if (Math.abs(dz) > 0.01 && Math.abs(bz) < 0.01) ts.push((Z - az) / dz); }
    }
    const S = tidy(ss), T = tidy(ts);
    if (S.length === 2 && T.length === 2) { out.push(f); continue; }
    const nu = S.length - 1, nw = T.length - 1, grid = [];
    for (let j = 0; j <= nw; j++) {
      const row = [], t = T[j];
      for (let i = 0; i <= nu; i++) {
        const s = S[i];
        if ((i === 0 || i === nu) && (j === 0 || j === nw)) { row.push(i === 0 ? (j === 0 ? a : d) : (j === 0 ? b : c)); continue; }
        // bilinear across the quad a-b-c-d
        const L = (k) => (P(a, k) * (1 - s) + P(b, k) * s) * (1 - t) + (P(d, k) * (1 - s) + P(c, k) * s) * t;
        const U = (k) => (uv ? (uv[a * 2 + k] * (1 - s) + uv[b * 2 + k] * s) * (1 - t) + (uv[d * 2 + k] * (1 - s) + uv[c * 2 + k] * s) * t : 0);
        row.push(addV(L(0), L(1), L(2), U(0), U(1), a));
      }
      grid.push(row);
    }
    for (let j = 0; j < nw; j++) for (let i = 0; i < nu; i++) out.push([grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]);
  }
  const nf = out.length, nv = pos.length / 3;
  let tot = 0; for (const f of out) tot += f.length;
  const fo = new Int32Array(nf + 1), fv = new Int32Array(tot), fc = new Float32Array(nf * 3), fs = new Float32Array(nf);
  let o = 0;
  for (let k = 0; k < nf; k++) {
    const f = out[k]; fo[k] = o;
    let sz = 0;
    for (let j = 0; j < f.length; j++) {
      fv[o + j] = f[j];
      const a = f[j] * 3, b = f[(j + 1) % f.length] * 3, dx = pos[a] - pos[b], dy = pos[a + 1] - pos[b + 1], dz = pos[a + 2] - pos[b + 2], l = dx * dx + dy * dy + dz * dz;
      if (l > sz) sz = l;
    }
    fs[k] = Math.sqrt(sz);
    if (vc) { const i = f[0] * 3; fc[k * 3] = vc[i]; fc[k * 3 + 1] = vc[i + 1]; fc[k * 3 + 2] = vc[i + 2]; } else { fc[k * 3] = fc[k * 3 + 1] = fc[k * 3 + 2] = 1; }
    o += f.length;
  }
  fo[nf] = o;
  const P = new Float32Array(pos);
  const sphere = (fl, vl) => {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < vl.length; i++) { const k = vl[i] * 3, x = P[k], y = P[k + 1], z = P[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2; let r = 0;
    for (let i = 0; i < vl.length; i++) { const k = vl[i] * 3, dx = P[k] - cx, dy = P[k + 1] - cy, dz = P[k + 2] - cz, d = dx * dx + dy * dy + dz * dz; if (d > r) r = d; }
    let fz = 0; for (let k = 0; k < fl.length; k++) fz += fs[fl[k]];
    return { f: fl, v: vl, x: cx, y: cy, z: cz, r: Math.sqrt(r) || 0.001, cell: -1, fsz: fl.length ? fz / fl.length : 1 };
  };
  const all = new Int32Array(nf); for (let k = 0; k < nf; k++) all[k] = k;
  const allV = new Int32Array(nv); for (let i = 0; i < nv; i++) allV[i] = i;
  const whole = sphere(all, allV);
  let chunks = [whole];
  // a big still mesh: chunks of about 4m (if it has many faces), split by the rooms each face touches
  const grid = nf > 48 && whole.r > 3.5;
  if (!isSkinned && (grid || (cellOf && whole.r >= 2.5))) {
    const groups = new Map(), e = mw.elements;
    for (let k = 0; k < nf; k++) {
      let cx = 0, cy = 0, cz = 0; const n = fo[k + 1] - fo[k];
      for (let j = fo[k]; j < fo[k + 1]; j++) { const i = fv[j] * 3; cx += P[i]; cy += P[i + 1]; cz += P[i + 2]; }
      cx /= n; cy /= n; cz /= n;
      let mask = 0;
      if (cellOf) for (let j = fo[k]; j < fo[k + 1]; j++) {
        const i = fv[j] * 3, x = P[i], y = P[i + 1], z = P[i + 2];
        mask |= 1 << cellOf(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      }
      const key = mask * 1e6 + (grid ? (Math.floor(cx / 4) + 500) * 1000 + (Math.floor(cz / 4) + 500) : 0);
      let g = groups.get(key); if (!g) { g = { mask, f: [] }; groups.set(key, g); }
      g.f.push(k);
    }
    chunks = [];
    const mark = new Int32Array(nv).fill(-1);
    let gi = 0;
    groups.forEach((g) => {
      const vl = [];
      for (const k of g.f) for (let j = fo[k]; j < fo[k + 1]; j++) { const i = fv[j]; if (mark[i] !== gi) { mark[i] = gi; vl.push(i); } }
      const c = sphere(Int32Array.from(g.f), Int32Array.from(vl)); c.mask = g.mask; chunks.push(c); gi++;
    });
  }
  const fw = bounds && bounds.length && mw && !isSkinned ? wallOffsets(P, fo, fv, nf, mw, bounds, holes) : null;
  return { P, nv, nf, fo, fv, fc, fs, fw, uv: uv ? new Float32Array(uv) : null, vb: vb ? Uint16Array.from(vb) : null, chunks, whole, version: geo.version, static: chunks.length > 1 };
}

// ------------------------------------------------ the renderer
export class CanvasRenderer {
  constructor(opts = {}) {
    this.domElement = opts.canvas || (typeof document !== 'undefined' ? document.createElement('canvas') : null);
    this.ctx = this.domElement ? this.domElement.getContext('2d', { alpha: false }) : null;
    this.autoClear = true; this.toneMapping = 4; this.toneMappingExposure = 1; this.outputColorSpace = 'srgb'; this.shadowMap = { enabled: false };
    this.info = { render: { triangles: 0, calls: 0 }, memory: {} };
    this.cssW = 300; this.cssH = 150; this.W = 300; this.H = 150;
    this.cfg = { minH: 200, maxH: 540, h: 360, maxFar: 64, farCap: 64, adapt: true, seams: 0.55, minArea: 0.6, minFace: 1.1, texArea: 90, budget: 40,
      patterns: true, patFar: 22, patArea: 30, patLevels: 5, patMax: 300, smooth: true, smoothArea: 160, keepH: 400 };
    this.h = this.cfg.h; this.target = null;
    this.cellOf = null; this.portals = null;
    this.stats = { prims: 0, ms: 0, fps: 0, h: 0 };
    this.cache = new WeakMap();
    // per-frame scratch
    this.cap = 0; this.grow(4096);
    this.pcap = 0; this.growPrims(8192);
    this.frameT = 0; this.ema = 33; this.adaptT = 0; this.lod = 0; this.upAt = 0;
    this.skyKey = ''; this.sky = null;
    // surface detail (brick, tiles, grass) is laid over the flat colour with 'hard-light' blending, where the browser has it
    this.canHL = false;
    try { const c = this.ctx; c.globalCompositeOperation = 'hard-light'; this.canHL = c.globalCompositeOperation === 'hard-light'; c.globalCompositeOperation = 'source-over'; } catch (e) { /* no blending */ }
  }
  grow(n) {
    if (n <= this.cap) return;
    const c = this.cap = Math.max(n, this.cap * 2);
    this.VX = new Float32Array(c); this.VY = new Float32Array(c); this.VZ = new Float32Array(c); this.SX = new Float32Array(c); this.SY = new Float32Array(c);
  }
  growPrims(n) {
    if (n <= this.pcap) return;
    const c = Math.max(n, this.pcap * 2), old = this.pcap ? this : null;
    const D = new Float32Array(c), L = new Uint8Array(c), A = new Float32Array(c), F = new Uint8Array(c), O = new Int32Array(c), N = new Uint8Array(c), S2 = new Array(c), X = new Array(c);
    if (old) { D.set(this.oD); L.set(this.oL); A.set(this.oA); F.set(this.oF); O.set(this.oO); N.set(this.oN); for (let i = 0; i < this.pcap; i++) { S2[i] = this.oS[i]; X[i] = this.oX[i]; } }
    this.oD = D; this.oL = L; this.oA = A; this.oF = F; this.oO = O; this.oN = N; this.oS = S2; this.oX = X; this.pcap = c;
    if (!this.PXY) this.PXY = new Float32Array(c * 8);
  }
  growXY(n) { if (n <= this.PXY.length) return; const a = new Float32Array(Math.max(n, this.PXY.length * 2)); a.set(this.PXY); this.PXY = a; }

  // ------------------------------------------------ the three-like surface
  setPixelRatio() {}
  getPixelRatio() { return this.W / Math.max(1, this.cssW); }
  setSize(w, h) { this.cssW = Math.max(1, w); this.cssH = Math.max(1, h); this.applyRes(); }
  getSize(v) { return v ? v.set(this.cssW, this.cssH) : { width: this.cssW, height: this.cssH }; }
  getDrawingBufferSize(v) { return v ? v.set(this.W, this.H) : { width: this.W, height: this.H }; }
  setClearColor() {} clear() {} clearDepth() {} clearColor() {} dispose() {} compile() {} setAnimationLoop() {}
  getRenderTarget() { return this.target; }
  setRenderTarget(rt) { this.target = rt || null; }
  readRenderTargetPixels(rt, x, y, w, h, buf) {
    // like WebGL: rows from the bottom up
    const img = rt.canvas.getContext('2d').getImageData(x, y, w, h).data;
    for (let r = 0; r < h; r++) buf.set(img.subarray((h - 1 - r) * w * 4, (h - r) * w * 4), r * w * 4);
  }
  applyRes() {
    if (!this.domElement) return;
    const H = Math.round(Math.max(this.cfg.minH, Math.min(this.cfg.maxH, this.h, this.cssH)));
    const k = H / this.cssH, W = Math.max(1, Math.round(this.cssW * k));
    if (W !== this.domElement.width || H !== this.domElement.height) { this.domElement.width = W; this.domElement.height = H; }
    this.W = W; this.H = H;
  }
  // a texture's average colour, for when it's too far off to draw as a picture
  avgOf(t) {
    if (t._avg && (t._avgV === t.version || now() - t._avgT < 1500)) return t._avg;
    let r = 1, g = 1, b = 1;
    const img = t.image;
    try {
      if (img && img.getContext && img.width) {
        const d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data, n = d.length / 4, step = Math.max(1, Math.floor(n / 2048));
        let sr = 0, sg = 0, sb = 0, sa = 0;
        for (let i = 0; i < n; i += step) { const a = d[i * 4 + 3] / 255; sr += d[i * 4] * a; sg += d[i * 4 + 1] * a; sb += d[i * 4 + 2] * a; sa += a; }
        if (sa > 0) { r = Math.pow(sr / sa / 255, 2.2); g = Math.pow(sg / sa / 255, 2.2); b = Math.pow(sb / sa / 255, 2.2); }
      }
    } catch (e) { /* tainted or unreadable: plain white */ }
    t._avg = [r, g, b]; t._avgV = t.version; t._avgT = now();
    return t._avg;
  }
  geo(mesh) {
    const g = mesh.geometry; let c = this.cache.get(g);
    if (!c || c.version !== g.version) { c = compile(g, mesh.matrixWorld, this.cellOf, !!mesh.isSkinnedMesh, this.cuts, this.bounds, this.holes); this.cache.set(g, c); }
    return c;
  }

  // ------------------------------------------------ drawing a scene
  render(scene, camera) {
    const t0 = now();
    GS = this.grade ? this.grade.s : 1; GC = this.grade ? this.grade.c : 1;
    const rt = this.target, cv = rt ? rt.canvas : this.domElement; if (!cv) return;
    const ctx = rt ? cv.getContext('2d') : this.ctx;
    const W = rt ? cv.width : this.W, H = rt ? cv.height : this.H;
    const main = !rt && !!scene.fog;
    // walk the scene: matrices, and what there is to draw
    const meshes = [], points = [], lights = { hemi: null, sun: null, pts: [] };
    let sky = null;
    const walk = (o, pm) => {
      if (!o.visible) return;
      if (o.matrixAutoUpdate) o.updateMatrix();
      if (pm) o.matrixWorld.multiplyMatrices(pm, o.matrix); else o.matrixWorld.copy(o.matrix);
      if (o.isCamera) o.matrixWorldInverse.copy(o.matrixWorld).invert();
      if (o.isMesh) { const m = o.material; if (m && m.isShaderMaterial && m.uniforms && m.uniforms.top) sky = m; else if (m && m.visible !== false) meshes.push(o); }
      else if (o.isPoints) points.push(o);
      else if (o.isLight) { if (o.isHemisphereLight) lights.hemi = o; else if (o.isDirectionalLight) lights.sun = o; else if (o.isPointLight && o.intensity > 0) lights.pts.push(o); }
      const c = o.children; for (let i = 0; i < c.length; i++) walk(c[i], o.matrixWorld);
    };
    walk(scene, null);
    if (!camera.parent || !scene.children.includes(camera)) { camera.updateWorldMatrix(true, false); }
    const V = camera.matrixWorldInverse.elements, CW = camera.matrixWorld.elements;
    const near = camera.near, fov = camera.fov * Math.PI / 180, f = (H / 2) / Math.tan(fov / 2), cx = W / 2, cy = H / 2;
    this._f = f; this._cx = cx; this._cy = cy; this._near = near; this._leaves = 0; this._leavesF = 0;
    const tanX = cx / f, tanY = cy / f, secX = Math.sqrt(1 + tanX * tanX), secY = Math.sqrt(1 + tanY * tanY);
    // fog, and how far to draw at all
    const fog = scene.fog;
    let fogN = 1e9, fogF = 1e9;
    if (fog) { fogF = Math.min(fog.far, this.cfg.maxFar); fogN = Math.min(fog.near, fogF * 0.6); }
    const farCull = fog ? fogF : camera.far;
    this._fogN = fogN; this._fogF = fogF;
    // (lod: how much surface detail the frame rate allows: 0 all, 1 half, 2 no textures, 3 no smooth lamplight either)
    const cfg = this.cfg, lod = this.lod, patOn = cfg.patterns && this.canHL && lod < 2, smoothOn = cfg.smooth && lod < 3;
    this._patMax = cfg.patMax * (lod === 1 ? 0.65 : 1);
    const exp = (this.toneMappingExposure || 1) / 0.6;
    // the background: a sky gradient, a flat colour, or nothing (drawn over what's there)
    let fogS = [200, 200, 200];
    if (sky) {
      const top = toneCss(sky.uniforms.top.value, exp), bot = toneCss(sky.uniforms.bot.value, exp); fogS = bot;
      const key = top.join() + bot.join() + Math.round(CW[9] * 400) + Math.round(CW[5] * 400) + H;
      if (key !== this.skyKey) {
        this.skyKey = key;
        const g = ctx.createLinearGradient(0, 0, 0, H);
        for (let s = 0; s <= 6; s++) {
          const y = s / 6 * H, dy = (cy - y) / f, wy = CW[5] * dy - CW[9], len = Math.sqrt(dy * dy + 1);
          const h = clamp01(wy / len * 1.8 + 0.05);
          g.addColorStop(s / 6, 'rgb(' + Math.round(bot[0] + (top[0] - bot[0]) * h) + ',' + Math.round(bot[1] + (top[1] - bot[1]) * h) + ',' + Math.round(bot[2] + (top[2] - bot[2]) * h) + ')');
        }
        this.sky = g;
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = this.sky; ctx.fillRect(0, 0, W, H);
    } else if (scene.background && scene.background.isColor) {
      const b = toneCss(scene.background, 1); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = 'rgb(' + b[0] + ',' + b[1] + ',' + b[2] + ')'; ctx.fillRect(0, 0, W, H);
    }
    if (fog && !sky) fogS = toneCss(fog.color, exp);
    // lights, turned into view space
    const hemi = lights.hemi, sun = lights.sun;
    const upx = V[4], upy = V[5], upz = V[6];
    const hs = hemi ? hemi.color : null, hg = hemi ? hemi.groundColor : null, hi = hemi ? hemi.intensity : 0;
    const skR = hs ? hs.r * hi : 0, skG = hs ? hs.g * hi : 0, skB = hs ? hs.b * hi : 0, grR = hg ? hg.r * hi : 0, grG = hg ? hg.g * hi : 0, grB = hg ? hg.b * hi : 0;
    let sdx = 0, sdy = 1, sdz = 0, snR = 0, snG = 0, snB = 0;
    if (sun) {
      const e = sun.matrixWorld.elements; let x = e[12], y = e[13], z = e[14]; const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
      sdx = V[0] * x + V[4] * y + V[8] * z; sdy = V[1] * x + V[5] * y + V[9] * z; sdz = V[2] * x + V[6] * y + V[10] * z;
      snR = sun.color.r * sun.intensity; snG = sun.color.g * sun.intensity; snB = sun.color.b * sun.intensity;
    }
    const PL = [];
    for (const l of lights.pts) {
      const e = l.matrixWorld.elements, x = e[12], y = e[13], z = e[14];
      PL.push({ x: V[0] * x + V[4] * y + V[8] * z + V[12], y: V[1] * x + V[5] * y + V[9] * z + V[13], z: V[2] * x + V[6] * y + V[10] * z + V[14], wx: x, wy: y, wz: z, r: l.color.r * l.intensity, g: l.color.g * l.intensity, b: l.color.b * l.intensity, d: l.distance || 1e9, decay: l.decay });
    }
    // rooms: which can be seen, and where on screen
    const cellOf = main ? this.cellOf : null;
    let camCell = -1, rects = null;
    if (cellOf && this.portals) { camCell = cellOf(CW[12], CW[13], CW[14]); rects = this.cellRects(camCell, V, f, cx, cy, W, H, near); }
    // the doorways out of this room: anything of this room's group that's beyond one (behind the building, seen through
    // the door from outside) is painted before the room seen through that doorway, which then covers it
    const doors = [];
    if (rects) for (let i = 0; i < this.portals.length; i++) {
      const p = this.portals[i], other = p.a === camCell ? p.b : p.b === camCell ? p.a : -1;
      if (other < 0 || !rects[other] || rects[other].full) continue;
      const c0 = p.c[0], c1 = p.c[1], c2 = p.c[2];
      const ax = c1[0] - c0[0], ay = c1[1] - c0[1], az = c1[2] - c0[2], bx = c2[0] - c0[0], by = c2[1] - c0[1], bz = c2[2] - c0[2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const side = (CW[12] - c0[0]) * nx + (CW[13] - c0[1]) * ny + (CW[14] - c0[2]) * nz;
      doors.push({ x: c0[0], y: c0[1], z: c0[2], nx: side > 0 ? -nx : nx, ny: side > 0 ? -ny : ny, nz: side > 0 ? -nz : nz, rc: rects[other] });
    }
    // indoors, nothing facing down above the ceiling can be seen (the roof's underside)
    const roofY = camCell > 0 && this.ceilingY ? this.ceilingY : 1e9;
    let np = 0, xy = 0;
    const seams = main ? this.cfg.seams : 0.35, minA = this.cfg.minArea, texA = this.cfg.texArea;
    const MV = new Float64Array(16);
    const visRect = (wx, wy, wz, r, cell) => {
      if (!rects || cell === camCell || cell < 0) return true;
      const rc = rects[cell]; if (!rc) return false;
      if (rc.full) return true;
      const vx = V[0] * wx + V[4] * wy + V[8] * wz + V[12], vy = V[1] * wx + V[5] * wy + V[9] * wz + V[13], d = -(V[2] * wx + V[6] * wy + V[10] * wz + V[14]);
      if (d <= r + near) return true;
      const k = f / d, sx = cx + vx * k, sy = cy - vy * k, rr = r * k * 1.2;
      return sx + rr >= rc.x0 && sx - rr <= rc.x1 && sy + rr >= rc.y0 && sy - rr <= rc.y1;
    };

    // ------------------------------------------------ meshes
    for (let mi = 0; mi < meshes.length; mi++) {
      const mesh = meshes[mi], mat = mesh.material, cg = this.geo(mesh); if (!cg || !cg.nf) continue;
      this.grow(cg.nv);
      const VX = this.VX, VY = this.VY, VZ = this.VZ, SX = this.SX, SY = this.SY;
      const MW = mesh.matrixWorld.elements;
      // view * world
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) MV[c * 4 + r] = V[r] * MW[c * 4] + V[4 + r] * MW[c * 4 + 1] + V[8 + r] * MW[c * 4 + 2] + V[12 + r] * MW[c * 4 + 3];
      const sc = Math.sqrt(Math.max(MW[0] * MW[0] + MW[1] * MW[1] + MW[2] * MW[2], MW[4] * MW[4] + MW[5] * MW[5] + MW[6] * MW[6], MW[8] * MW[8] + MW[9] * MW[9] + MW[10] * MW[10]));
      if (sc < 1e-3) continue;
      const skinned = mesh.isSkinnedMesh && mesh.skeleton && cg.vb;
      let BM = null, bvis = null;
      if (skinned) {
        // each bone: view * bone * inverse bind
        const bones = mesh.skeleton.bones, inv = mesh.skeleton.boneInverses, nb = bones.length;
        BM = this.BM && this.BM.length >= nb * 12 ? this.BM : (this.BM = new Float64Array(Math.max(nb * 12, 64 * 12)));
        bvis = this.BV && this.BV.length >= nb ? this.BV : (this.BV = new Uint8Array(Math.max(nb, 64)));
        const T = this.T1 || (this.T1 = new Float64Array(16));
        for (let b = 0; b < nb; b++) {
          const be = bones[b].matrixWorld.elements, ie = inv[b].elements;
          for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) T[c * 4 + r] = be[r] * ie[c * 4] + be[4 + r] * ie[c * 4 + 1] + be[8 + r] * ie[c * 4 + 2] + be[12 + r] * ie[c * 4 + 3];
          const o = b * 12;
          for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) BM[o + c * 3 + r] = V[r] * T[c * 4] + V[4 + r] * T[c * 4 + 1] + V[8 + r] * T[c * 4 + 2] + (c === 3 ? V[12 + r] : 0);
          // parts scaled away to nothing (mouths not showing, things not held) are skipped
          bvis[b] = T[0] * T[0] + T[1] * T[1] + T[2] * T[2] > 1e-4 ? 1 : 0;
        }
      }
      // material
      const lit = mat.lit !== false, cr = mat.color ? mat.color.r : 1, cgc = mat.color ? mat.color.g : 1, cb = mat.color ? mat.color.b : 1;
      const em = mat.emissive, er = em ? em.r : 0, eg = em ? em.g : 0, eb = em ? em.b : 0;
      const dbl = mat.side === 2, add = mat.blending === 2, alpha = mat.transparent || add ? (mat.opacity === undefined ? 1 : mat.opacity) : 1;
      const map = mat.map, radial = map && map.radial, detail = map && !map.plain && !map.tile && !radial && map.image && map.image.getContext && map.repeat.x === 1 && map.repeat.y === 1 && cg.uv;
      let tr = 1, tg = 1, tb = 1;
      if (map && !radial) { const a = this.avgOf(map.src || map); tr = a[0]; tg = a[1]; tb = a[2]; }
      const bias = mat.polygonOffset ? 0.05 : 0;
      const patI = patOn && map && !radial && !detail && !add && alpha >= 1 && cg.uv && map.image && map.image.getContext ? this.patOf(map.src || map) : null;
      const rpx = map ? map.repeat.x : 1, rpy = map ? map.repeat.y : 1, ofx = map && map.offset ? map.offset.x : 0, ofy = map && map.offset ? map.offset.y : 0;
      const piw = patI ? patI.w : 0, pih = patI ? patI.h : 0;
      const usesFog = fog && mat.fog !== false;
      const chunks = cg.chunks;
      for (let ci = 0; ci < chunks.length; ci++) {
        const ch = chunks[ci];
        // the chunk's bounding sphere, in view space
        const bx = ch.x, by = ch.y, bz = ch.z;
        const vx = MV[0] * bx + MV[4] * by + MV[8] * bz + MV[12], vy = MV[1] * bx + MV[5] * by + MV[9] * bz + MV[13], vz = MV[2] * bx + MV[6] * by + MV[10] * bz + MV[14];
        const r = (skinned && mesh.boundingSphere ? mesh.boundingSphere.radius * 1.2 : ch.r) * sc, d = -vz;
        if (d + r < near || d - r > farCull) continue;
        if (vx - d * tanX > r * secX || -vx - d * tanX > r * secX || vy - d * tanY > r * secY || -vy - d * tanY > r * secY) continue;
        if (d > r && r * f / d < 0.45) continue; // too small to see
        if (d > r && ch.fsz * sc * f / d < this.cfg.minFace) continue; // a chunk of tiny things (wildflowers), far off
        let grp = 0; // 0: the room you're in (or anywhere); otherwise another room, drawn first, inside its doorway
        if (rects && (ch.mask || r < 2.5)) { // (big moving things are always drawn)
          const wx = MW[0] * bx + MW[4] * by + MW[8] * bz + MW[12], wy = MW[1] * bx + MW[5] * by + MW[9] * bz + MW[13], wz = MW[2] * bx + MW[6] * by + MW[10] * bz + MW[14];
          let cell = -1;
          if (ch.mask) {
            // still scenery: of the rooms its faces touch, the nearest one that can be seen from here
            const ord = rects.order;
            for (let k = 0; k < ord.length; k++) if (ch.mask & (1 << ord[k])) { cell = ord[k]; break; }
            if (cell < 0) continue;
          } else cell = cellOf(wx, wy, wz);
          if (!visRect(wx, wy, wz, r, cell)) continue;
          if (cell !== camCell && rects[cell] && !rects[cell].full) grp = cell + 1;
        }
        // point lights near enough to matter
        let pl = null;
        if (lit && PL.length) for (const L of PL) { const dx = L.x - vx, dy = L.y - vy, dz = L.z - vz; if (dx * dx + dy * dy + dz * dz < (L.d + r) * (L.d + r)) (pl || (pl = [])).push(L); }
        // the vertices
        const vl = ch.v, P = cg.P;
        if (skinned) {
          const vb = cg.vb;
          for (let k = 0; k < vl.length; k++) {
            const i = vl[k], b = vb[i], o = b * 12, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
            const X = BM[o] * x + BM[o + 3] * y + BM[o + 6] * z + BM[o + 9], Y = BM[o + 1] * x + BM[o + 4] * y + BM[o + 7] * z + BM[o + 10], Z = BM[o + 2] * x + BM[o + 5] * y + BM[o + 8] * z + BM[o + 11];
            VX[i] = X; VY[i] = Y; VZ[i] = bvis[b] ? Z : 1e9;
            if (Z < -near) { const k2 = f / -Z; SX[i] = cx + X * k2; SY[i] = cy - Y * k2; }
          }
        } else {
          const m0 = MV[0], m1 = MV[1], m2 = MV[2], m4 = MV[4], m5 = MV[5], m6 = MV[6], m8 = MV[8], m9 = MV[9], m10 = MV[10], m12 = MV[12], m13 = MV[13], m14 = MV[14];
          for (let k = 0; k < vl.length; k++) {
            const i = vl[k], j = i * 3, x = P[j], y = P[j + 1], z = P[j + 2];
            const X = m0 * x + m4 * y + m8 * z + m12, Y = m1 * x + m5 * y + m9 * z + m13, Z = m2 * x + m6 * y + m10 * z + m14;
            VX[i] = X; VY[i] = Y; VZ[i] = Z;
            if (Z < -near) { const k2 = f / -Z; SX[i] = cx + X * k2; SY[i] = cy - Y * k2; }
          }
        }
        // the faces
        const fl = ch.f, fo = cg.fo, fv = cg.fv, fc = cg.fc, fs = cg.fs, fw = main ? cg.fw : null;
        if (np + fl.length + 8 > this.pcap) this.growPrims(np + fl.length + 64);
        this.growXY(xy + fl.length * 24 + 64);
        const XY = this.PXY, oD = this.oD, oL = this.oL, oA = this.oA, oO = this.oO, oN = this.oN, oS = this.oS, oX = this.oX, oF = this.oF;
        for (let q = 0; q < fl.length; q++) {
          const fi = fl[q], s0 = fo[fi], n = fo[fi + 1] - s0;
          let behind = 0, hidden = false;
          for (let j = 0; j < n; j++) { const z = VZ[fv[s0 + j]]; if (z > 1e8) { hidden = true; break; } if (z > -near) behind++; }
          if (hidden || behind === n || (fw && fw[fi] === -2)) continue;
          let clipped = null;
          if (behind) clipped = this.clipNear(fv, s0, n, near, f, cx, cy);
          // the polygon on screen: which way it faces, how big it is, whether it's on screen at all
          let area = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, m = n;
          if (clipped) {
            m = clipped.length / 2;
            for (let j = 0; j < m; j++) { const ax = clipped[j * 2], ay = clipped[j * 2 + 1], j2 = (j + 1) % m; area += ax * clipped[j2 * 2 + 1] - clipped[j2 * 2] * ay; if (ax < x0) x0 = ax; if (ax > x1) x1 = ax; if (ay < y0) y0 = ay; if (ay > y1) y1 = ay; }
          } else {
            for (let j = 0; j < n; j++) { const a = fv[s0 + j], b = fv[s0 + (j + 1) % n], ax = SX[a], ay = SY[a]; area += ax * SY[b] - SX[b] * ay; if (ax < x0) x0 = ax; if (ax > x1) x1 = ax; if (ay < y0) y0 = ay; if (ay > y1) y1 = ay; }
          }
          if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) continue;
          let back = false;
          if (!(area < 0)) { if (!dbl) continue; back = true; }
          if (area > -minA && area < minA) continue;
          // normal, in view space
          const ia = fv[s0], ib = fv[s0 + 1], ic = fv[s0 + 2];
          const ux = VX[ib] - VX[ia], uy = VY[ib] - VY[ia], uz = VZ[ib] - VZ[ia], wx = VX[ic] - VX[ia], wy = VY[ic] - VY[ia], wz = VZ[ic] - VZ[ia];
          let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
          const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
          if (nl > 1e-12) { const s = back ? -1 / nl : 1 / nl; nx *= s; ny *= s; nz *= s; } else { nx = 0; ny = 0; nz = 1; }
          // depth: big faces by their far edge (so things in front of walls stay in front), others by their middle
          let zs = 0, zmax = 0, zmin = 1e9, mx = 0, my = 0, mz = 0;
          for (let j = 0; j < n; j++) { const i = fv[s0 + j], z = -VZ[i]; zs += z; if (z > zmax) zmax = z; if (z < zmin) zmin = z; mx += VX[i]; my += VY[i]; mz += VZ[i]; }
          mx /= n; my /= n; mz /= n;
          const depth = (fs[fi] * sc > 1.2 ? zmax : zs / n) - bias;
          // world height of the middle, for floors and ceilings
          const wyM = CW[1] * mx + CW[5] * my + CW[9] * mz + CW[13];
          const upn = nx * upx + ny * upy + nz * upz;
          if (wyM > roofY && upn < -0.3) continue;
          // layers: 0 ceilings, 1 floors, 2 the room's walls (and what hangs flat on them), 3 everything else
          let layer = 3, key = depth;
          if (main && upn > 0.95 && wyM < 0.3) { layer = 1; key = wyM; } else if (main && upn < -0.95 && wyM > 2.9 && wyM < 3.06) { layer = 0; key = wyM; } else if (fw && fw[fi] >= 0) { layer = 2; key = fw[fi]; }
          // colour: material x vertex colour x texture, lit
          let r0 = cr * fc[fi * 3] * tr, g0 = cgc * fc[fi * 3 + 1] * tg, b0 = cb * fc[fi * 3 + 2] * tb, lum = 1, grad = null;
          const fogK = usesFog && depth > fogN ? clamp01((depth - fogN) / (fogF - fogN)) : 0;
          if (lit) {
            const hw = upn * 0.5 + 0.5;
            let lr = grR + (skR - grR) * hw, lg = grG + (skG - grG) * hw, lb = grB + (skB - grB) * hw;
            const qs = clamp01((nx * sdx + ny * sdy + nz * sdz) * 0.85 + 0.15); // (smooth sunlight, a little wrapped round, rather than bands)
            lr += snR * qs; lg += snG * qs; lb += snB * qs;
            // lamplight across a big face: lit at its corners, painted as a gradient (instead of steps from panel to panel)
            if (pl && smoothOn && !clipped && n <= 8 && -area > cfg.smoothArea) {
              let jlo = 0, jhi = 0, slo = 1e9, shi = -1e9, lr0 = 0, lg0 = 0, lb0 = 0, lr1 = 0, lg1 = 0, lb1 = 0;
              for (let j = 0; j < n; j++) {
                const i = fv[s0 + j], px = VX[i], py = VY[i], pz = VZ[i];
                let ar = 0, ag = 0, ab = 0;
                for (let k = 0; k < pl.length; k++) {
                  const L = pl[k], dx = L.x - px, dy = L.y - py, dz = L.z - pz, dd = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-3;
                  if (dd > L.d) continue;
                  const u = dd / L.d, cut = (1 - u * u * u * u), att = cut * cut / Math.max(Math.pow(dd, L.decay), 0.01);
                  const qp = clamp01((nx * dx + ny * dy + nz * dz) / dd * 0.8 + 0.2);
                  ar += L.r * att * qp; ag += L.g * att * qp; ab += L.b * att * qp;
                }
                const sm = ar + ag + ab;
                if (sm < slo) { slo = sm; jlo = j; lr0 = ar; lg0 = ag; lb0 = ab; }
                if (sm > shi) { shi = sm; jhi = j; lr1 = ar; lg1 = ag; lb1 = ab; }
              }
              if (shi - slo > 0.15) {
                const il = fv[s0 + jlo], ih = fv[s0 + jhi];
                const c0 = this.litCss(r0, g0, b0, lr + lr0, lg + lg0, lb + lb0, er, eg, eb, exp, fogK, fogS), c1 = this.litCss(r0, g0, b0, lr + lr1, lg + lg1, lb + lb1, er, eg, eb, exp, fogK, fogS);
                if (c0 !== c1) grad = [SX[il], SY[il], c0, SX[ih], SY[ih], c1];
              }
            }
            if (pl) for (let k = 0; k < pl.length; k++) {
              const L = pl[k], dx = L.x - mx, dy = L.y - my, dz = L.z - mz, dd = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-3;
              if (dd > L.d) continue;
              const u = dd / L.d, cut = (1 - u * u * u * u), att = cut * cut / Math.max(Math.pow(dd, L.decay), 0.01);
              const qp = clamp01((nx * dx + ny * dy + nz * dz) / dd * 0.8 + 0.2);
              lr += L.r * att * qp; lg += L.g * att * qp; lb += L.b * att * qp;
            }
            r0 = r0 * lr * 0.3183 + er; g0 = g0 * lg * 0.3183 + eg; b0 = b0 * lb * 0.3183 + eb;
            lum = (lr + lg + lb) * 0.3183 * 0.63;
          }
          tone(r0, g0, b0, exp);
          let R8 = TM[0], G8 = TM[1], B8 = TM[2];
          if (fogK > 0) { R8 += (fogS[0] - R8) * fogK; G8 += (fogS[1] - G8) * fogK; B8 += (fogS[2] - B8) * fogK; }
          let fg = grp;
          if (doors.length && grp === 0 && layer === 3) {
            const wx = CW[0] * mx + CW[4] * my + CW[8] * mz + CW[12], wz = CW[2] * mx + CW[6] * my + CW[10] * mz + CW[14];
            for (let k = 0; k < doors.length; k++) {
              const dd = doors[k];
              if ((wx - dd.x) * dd.nx + (wyM - dd.y) * dd.ny + (wz - dd.z) * dd.nz > 0.05 && x1 >= dd.rc.x0 && x0 <= dd.rc.x1 && y1 >= dd.rc.y0 && y0 <= dd.rc.y1) { fg = 5; break; }
            }
          }
          // write it out
          const o = np++;
          oD[o] = layer === 3 ? depth : key; oL[o] = layer + fg * 4; oA[o] = alpha; oO[o] = xy;
          let flags = add ? 1 : 0, ex = null;
          if (radial && !clipped && n >= 3) { flags |= 16; ex = this.radialOf(cg, fv, s0, n, mat, add); }
          else if (detail && !clipped && -area > texA * 2 && n <= 8) { flags |= 2; ex = { img: map.image, uv: cg.uv, fv, s0, n, shade: 1 - Math.min(1, lum), fog: fogK, fogS }; }
          else {
            // surface detail: the corners in view space, with where they fall on the texture
            let pex = null;
            if (patI && zmin < cfg.patFar && -area > cfg.patArea && n <= 8) {
              const uv = cg.uv, vs = [];
              for (let j = 0; j < n; j++) { const i = fv[s0 + j]; vs.push([VX[i], VY[i], VZ[i], (uv[i * 2] * rpx + ofx) * piw, (1 - (uv[i * 2 + 1] * rpy + ofy)) * pih]); }
              pex = { t: patI, v: vs, fog: usesFog, floor: layer === 1 };
            }
            if (grad || pex) { flags |= (grad ? 128 : 0) | (pex ? 64 : 0); ex = { g: grad, p: pex }; }
          }
          oX[o] = ex; oF[o] = flags; oS[o] = css(R8 | 0, G8 | 0, B8 | 0);
          // the screen polygon, nudged out a little so neighbours meet without hairline gaps; back faces wound the front way
          const e = alpha < 1 || add ? 0 : seams;
          if (clipped) {
            let ax = 0, ay = 0; for (let j = 0; j < m; j++) { ax += clipped[j * 2]; ay += clipped[j * 2 + 1]; } ax /= m; ay /= m;
            for (let j = 0; j < m; j++) { const jj = back ? m - 1 - j : j, px = clipped[jj * 2], py = clipped[jj * 2 + 1], dx = px - ax, dy = py - ay, l = (dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy) || 1; XY[xy++] = px + dx / l * e; XY[xy++] = py + dy / l * e; }
            oN[o] = m;
          } else {
            let ax = 0, ay = 0; for (let j = 0; j < n; j++) { const i = fv[s0 + j]; ax += SX[i]; ay += SY[i]; } ax /= n; ay /= n;
            for (let j = 0; j < n; j++) { const i = fv[s0 + (back ? n - 1 - j : j)], px = SX[i], py = SY[i], dx = px - ax, dy = py - ay, l = (dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy) || 1; XY[xy++] = px + dx / l * e; XY[xy++] = py + dy / l * e; }
            oN[o] = n;
          }
        }
      }
    }

    // ------------------------------------------------ points: petals, sparkles, glints, smoke
    for (const pt of points) {
      const g = pt.geometry, pa = g.attributes.position; if (!pa) continue;
      const mat = pt.material, MW = pt.matrixWorld.elements, A = pa.array;
      const start = g.drawRange.start || 0, end = Math.min(pa.count, start + (g.drawRange.count === Infinity ? pa.count : g.drawRange.count));
      const shader = mat.isShaderMaterial, sizeA = g.attributes.size, alphaA = g.attributes.alpha, colA = mat.vertexColors ? g.attributes.color : null;
      const map = shader ? mat.uniforms.map && mat.uniforms.map.value : mat.map;
      const col = shader ? mat.uniforms.color.value : mat.color, add = mat.blending === 2, star = !!(add && map && !map.radial);
      const base = mat.opacity === undefined ? 1 : mat.opacity, size = mat.size || 1;
      tone(col.r, col.g, col.b, exp); const baseS = css(TM[0] | 0, TM[1] | 0, TM[2] | 0);
      if (np + (end - start) + 8 > this.pcap) this.growPrims(np + (end - start) + 64);
      this.growXY(xy + (end - start) * 2 + 16);
      const XY = this.PXY;
      for (let i = start; i < end; i++) {
        const x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2]; if (y < -10) continue;
        const wx = MW[0] * x + MW[4] * y + MW[8] * z + MW[12], wy = MW[1] * x + MW[5] * y + MW[9] * z + MW[13], wz = MW[2] * x + MW[6] * y + MW[10] * z + MW[14];
        const vz = V[2] * wx + V[6] * wy + V[10] * wz + V[14], d = -vz; if (d < near || d > farCull) continue;
        const vx = V[0] * wx + V[4] * wy + V[8] * wz + V[12], vy = V[1] * wx + V[5] * wy + V[9] * wz + V[13], k = f / d, sx = cx + vx * k, sy = cy - vy * k;
        if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) continue;
        let a = base;
        if (alphaA) { a = alphaA.array[i] * 0.5; if (a < 0.02) continue; }
        const px = (sizeA ? sizeA.array[i] * f : size * H / 2) / d;
        if (px < 0.7) continue;
        let grp = 0;
        if (rects && cellOf) { const c = cellOf(wx, wy, wz); if (c !== camCell) { if (!visRect(wx, wy, wz, 0.05, c)) continue; if (rects[c] && !rects[c].full) grp = c + 1; } }
        const o = np++;
        this.oD[o] = d; this.oL[o] = 3 + grp * 4; this.oA[o] = Math.min(1, a); this.oO[o] = xy; this.oN[o] = 1;
        XY[xy++] = sx; XY[xy++] = sy;
        let s = baseS;
        if (colA) { const c = colA.array; tone(c[i * 3], c[i * 3 + 1], c[i * 3 + 2], exp); s = css(TM[0] | 0, TM[1] | 0, TM[2] | 0); }
        this.oS[o] = s; this.oF[o] = (add ? 1 : 0) | (shader ? 8 : star ? 32 : 4); this.oX[o] = px;
      }
    }

    // ------------------------------------------------ sort and paint
    this.stats.prims = np;
    const order = this.order && this.order.length >= np ? this.order : (this.order = new Int32Array(Math.max(np, 8192)));
    const L = this.oL, D = this.oD;
    // other rooms first (the furthest first), each only inside its doorway; then the room you're in
    const groups = [5];
    if (rects && rects.order) for (let k = rects.order.length - 1; k >= 0; k--) { const c = rects.order[k]; if (c !== camCell && rects[c] && !rects[c].full) groups.push(c + 1); }
    groups.push(0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi], base = g * 4;
      let no = 0;
      // ceilings, highest first; floors, lowest first; walls, nearest the wall first; then everything else, furthest first
      for (let i = 0; i < np; i++) if (L[i] === base) order[no++] = i;
      bucketSort(order, 0, no, D, this, false);
      const ng0 = no;
      for (let i = 0; i < np; i++) if (L[i] === base + 1) order[no++] = i;
      bucketSort(order, ng0, no, D, this, true);
      const nw0 = no;
      for (let i = 0; i < np; i++) if (L[i] === base + 2) order[no++] = i;
      bucketSort(order, nw0, no, D, this, true);
      const ngEnd = no;
      for (let i = 0; i < np; i++) if (L[i] === base + 3) order[no++] = i;
      bucketSort(order, ngEnd, no, D, this, false);
      if (!no || this.dbgSkip === g) continue;
      if (g && g < 5) { const rc = rects[g - 1]; ctx.save(); ctx.beginPath(); ctx.rect(rc.x0, rc.y0, rc.x1 - rc.x0, rc.y1 - rc.y0); ctx.clip(); this._clip = [rc.x0, rc.y0, rc.x1, rc.y1]; } else this._clip = [0, 0, W, H];
      // the far ground fades into the haze, under the walls and everything else (indoors there's no far ground to fade)
      if (!g && sky && fog && fogN < 1e8 && camCell <= 0) { this.paint(ctx, order, 0, nw0); this.groundFog(ctx, W, H, f, cy, CW, fogN, fogF, fogS); this.paint(ctx, order, nw0, no); }
      else this.paint(ctx, order, 0, no);
      if (g && g < 5) ctx.restore();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // keep the frame rate up by drawing fewer pixels (or less far)
    const t1 = now();
    if (main) {
      this.stats.ms = t1 - t0; this.stats.leaves = this._leaves;
      if (this.frameT) { const dt = Math.min(200, t1 - this.frameT); this.ema += (dt - this.ema) * 0.1; this.stats.fps = 1000 / this.ema; }
      this.frameT = t1;
      if (cfg.adapt && t1 - this.adaptT > 1000) {
        // too slow: a smaller picture down to keepH, then less surface detail, then smaller still, then not so far;
        // time to spare: the same steps back (detail only after a few seconds, so it doesn't flicker on and off)
        this.adaptT = t1;
        const b = cfg.budget, keep = Math.max(cfg.minH, Math.min(cfg.maxH, cfg.keepH || 360));
        const size = (k, lim) => { this.h = k < 1 ? Math.max(lim, this.h * k) : Math.min(lim, this.h * k); this.applyRes(); this.skyKey = ''; };
        if (this.ema > b * 1.12) {
          if (this.h > keep + 1) size(0.88, keep);
          else if (this.lod < 3) { this.lod++; this.upAt = t1 + 5000; }
          else if (this.h > cfg.minH + 1) size(0.88, cfg.minH);
          else if (cfg.maxFar > 34) cfg.maxFar -= 6;
        } else if (this.ema < b * 0.7) {
          if (cfg.maxFar < (cfg.farCap || 64)) cfg.maxFar += 4;
          else if (this.h < keep - 1) size(1.07, keep);
          else if (this.lod > 0) { if (t1 > this.upAt) { this.lod--; this.upAt = t1 + 3000; } }
          else if (this.h < cfg.maxH - 1) size(1.07, cfg.maxH);
        }
        this.stats.lod = this.lod;
      }
      this.stats.h = this.H;
    }
  }

  // paint a run of the sorted list, joining runs of the same colour into one fill
  paint(ctx, order, a, b) {
    const XY = this.PXY, F = this.oF, S = this.oS, A = this.oA, O = this.oO, N = this.oN, X = this.oX;
    let style = '', alpha = -1, op = 0, open = false;
    ctx.globalCompositeOperation = 'source-over';
    for (let k = a; k < b; k++) {
      const i = order[k], fl = F[i], st = S[i], al = A[i], wantOp = fl & 1;
      if (open && (st !== style || al !== alpha || wantOp !== op || (fl & 254))) { ctx.fill(); open = false; }
      if (al !== alpha) { ctx.globalAlpha = alpha = al; }
      if (wantOp !== op) { ctx.globalCompositeOperation = wantOp ? 'lighter' : 'source-over'; op = wantOp; }
      if (st !== style) { ctx.fillStyle = style = st; }
      const o = O[i], n = N[i];
      if (fl & 254) {
        if (fl & 2) { this.drawTex(ctx, X[i], XY, o, n); style = ''; alpha = -1; continue; }
        if (fl & 16) { this.drawRadial(ctx, X[i], XY, o, n); style = ''; alpha = -1; continue; }
        if (fl & 192) {
          const ex = X[i];
          ctx.beginPath(); ctx.moveTo(XY[o], XY[o + 1]); for (let j = 1; j < n; j++) ctx.lineTo(XY[o + j * 2], XY[o + j * 2 + 1]); ctx.closePath();
          if (ex.g) { const g = ex.g, gr = ctx.createLinearGradient(g[0], g[1], g[3], g[4]); gr.addColorStop(0, g[2]); gr.addColorStop(1, g[5]); ctx.fillStyle = gr; } else ctx.fillStyle = st;
          ctx.fill(); style = '';
          if (ex.p) { this.drawPat(ctx, ex.p); ctx.globalAlpha = alpha = al; }
          continue;
        }
        const px = X[i], x = XY[o], y = XY[o + 1];
        if (fl & 8) { // a soft puff
          ctx.beginPath(); ctx.arc(x, y, px * 0.5, 0, 6.2832); ctx.fill();
        } else if (fl & 32) { // a twinkle
          const s = px * 0.5, w = Math.max(1, px * 0.09);
          ctx.fillRect(x - s, y - w, s * 2, w * 2); ctx.fillRect(x - w, y - s, w * 2, s * 2); ctx.fillRect(x - w * 2, y - w * 2, w * 4, w * 4);
        } else { const s = Math.min(px, 6); ctx.fillRect(x - s / 2, y - s / 2, s, s); }
        continue;
      }
      if (!open) { ctx.beginPath(); open = true; }
      ctx.moveTo(XY[o], XY[o + 1]);
      for (let j = 1; j < n; j++) ctx.lineTo(XY[o + j * 2], XY[o + j * 2 + 1]);
      ctx.closePath();
    }
    if (open) ctx.fill();
  }

  litCss(r, g, b, lr, lg, lb, er, eg, eb, exp, fogK, fogS) {
    tone(r * lr * 0.3183 + er, g * lg * 0.3183 + eg, b * lb * 0.3183 + eb, exp);
    let R = TM[0], G = TM[1], B = TM[2];
    if (fogK > 0) { R += (fogS[0] - R) * fogK; G += (fogS[1] - G) * fogK; B += (fogS[2] - B) * fogK; }
    return css(R | 0, G | 0, B | 0);
  }
  // a texture turned into a detail pattern: mid-grey where it matches its own average, lighter or darker where it doesn't
  patOf(t) {
    if (t._hl !== undefined && t._hlV === t.version) return t._hl;
    let res = null;
    try {
      const img = t.image, w = img.width, h = img.height;
      if (w && h && w * h <= 512 * 512) {
        const px = img.getContext('2d').getImageData(0, 0, w, h).data, n = w * h;
        let sr = 0, sg = 0, sb = 0;
        for (let i = 0; i < n; i++) { sr += px[i * 4]; sg += px[i * 4 + 1]; sb += px[i * 4 + 2]; }
        const kr = 127.5 / Math.max(1, sr / n), kg = 127.5 / Math.max(1, sg / n), kb = 127.5 / Math.max(1, sb / n);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const cc = c.getContext('2d'), o = cc.createImageData(w, h), q = o.data;
        let spread = 0;
        for (let i = 0; i < n * 4; i += 4) {
          const r = Math.min(255, px[i] * kr), g = Math.min(255, px[i + 1] * kg), b = Math.min(255, px[i + 2] * kb);
          q[i] = r; q[i + 1] = g; q[i + 2] = b; q[i + 3] = 255;
          const d = Math.abs(r - 127.5) + Math.abs(g - 127.5) + Math.abs(b - 127.5); if (d > spread) spread = d;
        }
        if (spread > 6) { cc.putImageData(o, 0, 0); res = { pat: this.ctx.createPattern(c, 'repeat'), w, h, noisy: !!t.plain || Math.max(t.repeat.x, t.repeat.y) >= 6 }; }
      }
    } catch (e) { res = null; }
    t._hl = res; t._hlV = t.version;
    return res;
  }
  drawPat(ctx, p) {
    // (floors may use only part of the frame's budget, so walls get theirs too)
    const all = this._leaves; if (p.floor && this._leavesF > this._patMax * 0.4) return;
    ctx.globalCompositeOperation = 'hard-light'; ctx.fillStyle = p.t.pat; this._bend = (p.t.noisy ? 2.6 : 1.45) * (p.floor ? 1 : this.cfg.patBend || 1);
    const v = p.v;
    for (let j = 1; j + 1 < v.length; j++) this.patTri(ctx, v[0], v[j], v[j + 1], 0, p.fog);
    if (p.floor) this._leavesF += this._leaves - all;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over';
  }
  // a triangle of a textured face, split until each piece is shallow enough that a flat (affine) mapping looks right
  patTri(ctx, a, b, c, lvl, fog) {
    const cfg = this.cfg, near = this._near * 1.05, za = -a[2], zb = -b[2], zc = -c[2];
    const zmin = Math.min(za, zb, zc), zmax = Math.max(za, zb, zc);
    if (zmax < near || zmin > cfg.patFar || this._leaves > this._patMax * 1.5) return;
    if (zmin >= near) {
      const f = this._f, cx = this._cx, cy = this._cy, q = this._clip;
      const sa = cx + a[0] * f / za, sb = cx + b[0] * f / zb, sc = cx + c[0] * f / zc, ta = cy - a[1] * f / za, tb = cy - b[1] * f / zb, tc = cy - c[1] * f / zc;
      if (Math.max(sa, sb, sc) < q[0] || Math.min(sa, sb, sc) > q[2] || Math.max(ta, tb, tc) < q[1] || Math.min(ta, tb, tc) > q[3]) return;
      var big = Math.max(sa, sb, sc) - Math.min(sa, sb, sc) + Math.max(ta, tb, tc) - Math.min(ta, tb, tc) > 60;
    } else if (lvl >= 3) return; // (right under you: rarely in view)
    const bend = this._bend;
    if (lvl < cfg.patLevels && this._leaves < this._patMax && (zmin < near || (big && zmax > zmin * bend))) {
      const m = (p, q) => [(p[0] + q[0]) * 0.5, (p[1] + q[1]) * 0.5, (p[2] + q[2]) * 0.5, (p[3] + q[3]) * 0.5, (p[4] + q[4]) * 0.5];
      const ab = m(a, b), bc = m(b, c), ca = m(c, a);
      this.patTri(ctx, a, ab, ca, lvl + 1, fog); this.patTri(ctx, ab, b, bc, lvl + 1, fog); this.patTri(ctx, ca, bc, c, lvl + 1, fog); this.patTri(ctx, ab, bc, ca, lvl + 1, fog);
      return;
    }
    if (zmin < near || zmax > zmin * bend * 1.8) return;
    // fade with distance (and fog), so detail doesn't pop in
    const zm = (za + zb + zc) / 3, far = cfg.patFar;
    let al = clamp01((far - zm) / (far * 0.3));
    if (fog && zm > this._fogN) al *= 1 - clamp01((zm - this._fogN) / (this._fogF - this._fogN));
    if (al < 0.03) return;
    this._leaves++;
    const f = this._f, cx = this._cx, cy = this._cy;
    let x0 = cx + a[0] * f / za, y0 = cy - a[1] * f / za, x1 = cx + b[0] * f / zb, y1 = cy - b[1] * f / zb, x2 = cx + c[0] * f / zc, y2 = cy - c[1] * f / zc;
    const u0 = a[3], v0 = a[4], u1 = b[3], v1 = b[4], u2 = c[3], v2 = c[4];
    const den = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1); if (Math.abs(den) < 1e-9) return;
    const A = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / den, C = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / den;
    const E = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / den;
    const B = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / den, D = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / den;
    const F = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / den;
    // nudged out a touch so the pieces meet
    const mx = (x0 + x1 + x2) / 3, my = (y0 + y1 + y2) / 3, grow = (x, y) => { const dx = x - mx, dy = y - my, l = Math.sqrt(dx * dx + dy * dy) || 1; return 0.35 / l; };
    let g = grow(x0, y0); x0 += (x0 - mx) * g; y0 += (y0 - my) * g; g = grow(x1, y1); x1 += (x1 - mx) * g; y1 += (y1 - my) * g; g = grow(x2, y2); x2 += (x2 - mx) * g; y2 += (y2 - my) * g;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath();
    ctx.setTransform(A, B, C, D, E, F);
    ctx.globalAlpha = al;
    ctx.fill();
  }
  // a picture on a face (a sign, a poster, the TV): an image drawn under an affine map, a triangle at a time
  drawTex(ctx, ex, XY, o, n) {
    const img = ex.img, iw = img.width, ih = img.height, uv = ex.uv, fv = ex.fv, s0 = ex.s0;
    for (let j = 1; j + 1 < n; j++) {
      const a = 0, b = j, c = j + 1;
      const x0 = XY[o + a * 2], y0 = XY[o + a * 2 + 1], x1 = XY[o + b * 2], y1 = XY[o + b * 2 + 1], x2 = XY[o + c * 2], y2 = XY[o + c * 2 + 1];
      const ia = fv[s0 + a], ib = fv[s0 + b], ic = fv[s0 + c];
      const u0 = uv[ia * 2] * iw, v0 = (1 - uv[ia * 2 + 1]) * ih, u1 = uv[ib * 2] * iw, v1 = (1 - uv[ib * 2 + 1]) * ih, u2 = uv[ic * 2] * iw, v2 = (1 - uv[ic * 2 + 1]) * ih;
      const den = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1); if (Math.abs(den) < 1e-6) continue;
      const A = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / den, C = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / den;
      const E = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / den;
      const B = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / den, D = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / den;
      const F = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / den;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath(); ctx.clip();
      ctx.setTransform(A, B, C, D, E, F);
      try { ctx.drawImage(img, 0, 0); } catch (e) { /* not ready */ }
      ctx.restore();
    }
    // light and fog over the top
    const sh = Math.max(0, Math.min(0.85, ex.shade));
    if (sh > 0.06 || ex.fog > 0.02) {
      ctx.beginPath(); ctx.moveTo(XY[o], XY[o + 1]); for (let j = 1; j < n; j++) ctx.lineTo(XY[o + j * 2], XY[o + j * 2 + 1]); ctx.closePath();
      if (sh > 0.06) { ctx.globalAlpha = sh; ctx.fillStyle = '#000'; ctx.fill(); }
      if (ex.fog > 0.02) { ctx.globalAlpha = ex.fog; ctx.fillStyle = 'rgb(' + (ex.fogS[0] | 0) + ',' + (ex.fogS[1] | 0) + ',' + (ex.fogS[2] | 0) + ')'; ctx.fill(); }
      ctx.globalAlpha = 1;
    }
  }
  // a soft round thing on a flat face (shadows, pools of lamplight): an ellipse through the face's uv circle
  radialOf(cg, fv, s0, n, mat, add) {
    const uv = cg.uv; if (!uv) return null;
    const a = 0, b = Math.floor(n / 3), c = Math.floor(2 * n / 3) || 1;
    return { uv, fv, s0, n, a, b: b === a ? 1 : b, c: c === b ? 2 : c, col: add ? mat.color : null };
  }
  drawRadial(ctx, ex, XY, o) {
    if (!ex) return;
    const uv = ex.uv, fv = ex.fv, s0 = ex.s0;
    const ia = fv[s0 + ex.a], ib = fv[s0 + ex.b], ic = fv[s0 + ex.c];
    const x0 = XY[o + ex.a * 2], y0 = XY[o + ex.a * 2 + 1], x1 = XY[o + ex.b * 2], y1 = XY[o + ex.b * 2 + 1], x2 = XY[o + ex.c * 2], y2 = XY[o + ex.c * 2 + 1];
    const u0 = uv[ia * 2], v0 = uv[ia * 2 + 1], u1 = uv[ib * 2], v1 = uv[ib * 2 + 1], u2 = uv[ic * 2], v2 = uv[ic * 2 + 1];
    const den = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1); if (Math.abs(den) < 1e-9) return;
    const A = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / den, C = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / den;
    const E = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / den;
    const B = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / den, D = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / den;
    const F = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / den;
    ctx.save();
    ctx.setTransform(A, B, C, D, E, F);
    if (ex.col) { const c = ex.col; ctx.fillStyle = 'rgb(' + L2S[(clamp01(c.r) * 4096) | 0] + ',' + L2S[(clamp01(c.g) * 4096) | 0] + ',' + L2S[(clamp01(c.b) * 4096) | 0] + ')'; ctx.globalAlpha *= 0.55; }
    else { ctx.fillStyle = '#000'; ctx.globalAlpha = 0.2; }
    ctx.beginPath(); ctx.arc(0.5, 0.5, 0.42, 0, 6.2832); ctx.fill();
    if (!ex.col) { ctx.globalAlpha = 0.14; ctx.beginPath(); ctx.arc(0.5, 0.5, 0.26, 0, 6.2832); ctx.fill(); }
    ctx.restore();
  }
  // fog over the floor: on flat ground, distance is a matter of how far up the screen
  groundFog(ctx, W, H, f, cy, CW, n, fa, fogS) {
    const camY = CW[13];
    if (camY <= 0.05) return;
    // the horizon row
    const stops = [];
    let top = -1;
    for (let s = 0; s <= 16; s++) {
      const y = s / 16 * H, dy = (cy - y) / f, wy = CW[5] * dy - CW[9];
      if (wy >= -1e-4) { top = y; continue; }
      const t = camY / -wy; // view depth to the ground along this row
      stops.push([y, clamp01((t - n) / (fa - n))]);
    }
    if (!stops.length || stops[0][1] < 0.01) return;
    const y0 = Math.max(0, top), g = ctx.createLinearGradient(0, y0, 0, H), c = (fogS[0] | 0) + ',' + (fogS[1] | 0) + ',' + (fogS[2] | 0);
    g.addColorStop(0, 'rgba(' + c + ',1)');
    for (const [y, k] of stops) if (y >= y0) g.addColorStop(clamp01((y - y0) / Math.max(1, H - y0)), 'rgba(' + c + ',' + k.toFixed(3) + ')');
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = g; ctx.fillRect(0, y0, W, H - y0);
  }
  // a polygon cut at the near plane: screen points
  clipNear(fv, s0, n, near, f, cx, cy) {
    const VX = this.VX, VY = this.VY, VZ = this.VZ, out = [], zc = -near;
    for (let j = 0; j < n; j++) {
      const a = fv[s0 + j], b = fv[s0 + (j + 1) % n], za = VZ[a], zb = VZ[b], ina = za <= zc, inb = zb <= zc;
      if (ina) { const k = f / -za; out.push(cx + VX[a] * k, cy - VY[a] * k); }
      if (ina !== inb) {
        const t = (zc - za) / (zb - za), x = VX[a] + (VX[b] - VX[a]) * t, y = VY[a] + (VY[b] - VY[a]) * t, k = f / near;
        out.push(cx + x * k, cy - y * k);
      }
    }
    return out.length >= 6 ? out : null;
  }
  // for each room, the part of the screen its doorway (or chain of doorways) shows; null if none
  cellRects(cam, V, f, cx, cy, W, H, near) {
    const rects = { order: [cam] }; rects[cam] = { full: true };
    const proj = (p) => {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, behind = 0;
      for (const c of p.c) {
        const vx = V[0] * c[0] + V[4] * c[1] + V[8] * c[2] + V[12], vy = V[1] * c[0] + V[5] * c[1] + V[9] * c[2] + V[13], vz = V[2] * c[0] + V[6] * c[1] + V[10] * c[2] + V[14];
        if (vz > -near * 4) { behind++; continue; }
        const k = f / -vz, sx = cx + vx * k, sy = cy - vy * k;
        if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
      }
      if (behind === p.c.length) return null;
      if (behind) return { x0: 0, y0: 0, x1: W, y1: H };
      if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) return null;
      return { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(W, x1), y1: Math.min(H, y1) };
    };
    // walk out from the room you're in, through doorways, narrowing as you go
    const queue = [[cam, { x0: 0, y0: 0, x1: W, y1: H }, -1]];
    while (queue.length) {
      const [cell, rc, via] = queue.shift();
      for (let i = 0; i < this.portals.length; i++) {
        if (i === via) continue;
        const p = this.portals[i]; let next = -1;
        if (p.a === cell) next = p.b; else if (p.b === cell) next = p.a; else continue;
        if (rects[next] && rects[next].full) continue;
        const pr = proj(p); if (!pr) continue;
        const r2 = { x0: Math.max(rc.x0, pr.x0), y0: Math.max(rc.y0, pr.y0), x1: Math.min(rc.x1, pr.x1), y1: Math.min(rc.y1, pr.y1) };
        if (r2.x1 <= r2.x0 || r2.y1 <= r2.y0) continue;
        const old = rects[next];
        if (old) { old.x0 = Math.min(old.x0, r2.x0); old.y0 = Math.min(old.y0, r2.y0); old.x1 = Math.max(old.x1, r2.x1); old.y1 = Math.max(old.y1, r2.y1); }
        else { rects[next] = r2; rects.order.push(next); queue.push([next, r2, i]); }
      }
    }
    return rects;
  }
}

// by bucket: largest key first (or smallest first, asc)
function bucketSort(order, a, b, D, R, asc) {
  const n = b - a; if (n < 2) return;
  let lo = 1e9, hi = -1e9;
  for (let i = a; i < b; i++) { const d = D[order[i]]; if (d < lo) lo = d; if (d > hi) hi = d; }
  const span = hi - lo || 1, sc = (NB - 1) / span;
  const cnt = R.cnt || (R.cnt = new Int32Array(NB + 1)); cnt.fill(0);
  const tmp = R.tmp && R.tmp.length >= n ? R.tmp : (R.tmp = new Int32Array(Math.max(n, 8192)));
  const flip = asc ? 0 : NB - 1, sg = asc ? 1 : -1;
  for (let i = a; i < b; i++) cnt[flip + sg * (((D[order[i]] - lo) * sc) | 0)]++;
  let s = 0; for (let k = 0; k < NB; k++) { const c = cnt[k]; cnt[k] = s; s += c; }
  for (let i = a; i < b; i++) { const v = order[i], k = flip + sg * (((D[v] - lo) * sc) | 0); tmp[cnt[k]++] = v; }
  for (let i = 0; i < n; i++) order[a + i] = tmp[i];
}
