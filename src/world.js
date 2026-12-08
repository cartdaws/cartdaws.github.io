// Everything you can see: the clinic, the town around it, and the things lying about.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildScenery, updateScenery, sceneryNight } from './scenery.js';
import { makePost } from './post.js';

// ------------------------------------------------ materials and shapes
// (a texture with a relief map brings it along)
// Surfaces are lit the way real ones are (rough or shiny, metal or not, with light from the sky all round them):
// rough and metal say what a surface is like.
export const toon = (c, o = {}) => {
  const { rough = 0.82, metal = 0, ...rest } = o;
  return new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, ...(o.map && o.map.normal && !o.normalMap ? { normalMap: o.map.normal, normalScale: new THREE.Vector2(0.9, 0.9) } : {}), ...rest });
};
export const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
export const glow = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const rbox = (w, h, d, r = 0.03, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.max(0.002, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002)));
export const cyl = (rt, rb, h, s = 12, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);
export const sph = (r, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b);
export const cap = (r, l, a = 4, b = 8) => new THREE.CapsuleGeometry(r, l, a, b);
// a lumpy, leafy clump (a tree's crown): a ball pushed in and out by noise, its shading kept soft and round
let blobN = 0; // (its own count, so the town's layout, which comes from rnd, stays the same)
export function blob(r, seg = 9, lump = 0.32) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(r, 3).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position, o = (blobN++ * 7.31) % 50, v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); n.copy(v).normalize();
    const k = 1 + (vnoise(n.x * 2.3 + o, n.y * 2.1 + n.z * 1.7) - 0.5) * lump + (vnoise(n.x * 6 + o, n.z * 6 + n.y * 4) - 0.5) * lump * 0.45 - Math.max(0, -n.y) * 0.18;
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  // shade it mostly as a ball, a little as its lumps
  const N = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); n.fromBufferAttribute(N, i).lerp(v, 0.55).normalize(); N.setXYZ(i, n.x, n.y, n.z);
    uv[i * 2] = Math.atan2(v.z, v.x) / Math.PI * 1.5 + 1.5; uv[i * 2 + 1] = v.y * 1.2;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
export const add = (p, g, m, x = 0, y = 0, z = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; p.add(o); return o; };
export const VC = toon(0xffffff, { vertexColors: true, rough: 0.7 });

const hasDoc = typeof document !== 'undefined';
let seed = 7; export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export function canvasTex(w, h, draw, rx = 1, ry = 1) {
  if (!hasDoc) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.redraw = (fn) => { fn(c.getContext('2d'), w, h); t.needsUpdate = true; };
  return t;
}
// two pictures drawn together: the colours, and a height map (lighter is higher) for a relief map
function tex2(w, h, draw, rx = 1, ry = 1, strength = 2.2) {
  if (!hasDoc) return { map: null, normal: null };
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const hc = document.createElement('canvas'); hc.width = w; hc.height = h;
  draw(c.getContext('2d'), hc.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(rx, ry); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  map.redraw = (fn) => { fn(c.getContext('2d'), w, h); map.needsUpdate = true; };
  const normal = normalTex(hc, strength, rx, ry);
  if (normal) { normal.repeat = map.repeat; normal.offset = map.offset; } // (one repeat for both, set on either)
  return { map, normal };
}
function normalTex(src, strength, rx, ry) {
  const w = src.width, h = src.height, sd = src.getContext('2d').getImageData(0, 0, w, h).data;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const cx = c.getContext('2d'), out = cx.createImageData(w, h), od = out.data;
  const H = (x, y) => sd[((((y % h) + h) % h) * w + (((x % w) + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.sqrt(dx * dx + dy * dy + 1), i = (y * w + x) * 4;
    od[i] = (-dx / l * 0.5 + 0.5) * 255; od[i + 1] = (dy / l * 0.5 + 0.5) * 255; od[i + 2] = (1 / l * 0.5 + 0.5) * 255; od[i + 3] = 255;
  }
  cx.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  return t;
}
// texture coordinates from where each corner is, so a pattern keeps its size on any wall (su, sv: metres per repeat)
export function uvw(geo, ox, oy, oz, su = 1, sv = su) {
  const p = geo.attributes.position, uv = geo.attributes.uv; if (!p || !uv) return geo;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.normal.array, a = p.array;
  const faceN = (i) => [n[i * 3], n[i * 3 + 1], n[i * 3 + 2]];
  for (let i = 0; i < p.count; i++) {
    const x = a[i * 3] + ox, y = a[i * 3 + 1] + oy, z = a[i * 3 + 2] + oz, [nx, ny, nz] = faceN(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = nx > 0 ? -z : z; v = y; } else { u = nz > 0 ? x : -x; v = y; }
    uv.array[i * 2] = u / su; uv.array[i * 2 + 1] = v / sv;
  }
  uv.needsUpdate = true;
  return geo;
}
const tiles = (a, b, n = 8) => {
  const T = tex2(512, 512, (c, hc, w) => {
    const s = w / n, g = 3;
    c.fillStyle = '#ddd6cc'; c.fillRect(0, 0, w, w); hc.fillStyle = '#2a2a2a'; hc.fillRect(0, 0, w, w);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = i * s + g / 2, y = j * s + g / 2, q = s - g;
      c.fillStyle = (i + j) % 2 ? a : b; c.fillRect(x, y, q, q);
      c.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${rnd() * 0.1})` : `rgba(80,60,50,${rnd() * 0.05})`; c.fillRect(x, y, q, q);
      const gr = c.createLinearGradient(x, y, x + q, y + q); gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.04)');
      c.fillStyle = gr; c.fillRect(x, y, q, q);
      for (let k = 0; k < 14; k++) { c.fillStyle = `rgba(120,100,90,${0.04 + rnd() * 0.05})`; c.fillRect(x + rnd() * q, y + rnd() * q, 1 + rnd() * 2, 1); }
      hc.fillStyle = '#b0b0b0'; hc.fillRect(x, y, q, q); hc.fillStyle = '#d8d8d8'; hc.fillRect(x + 2, y + 2, q - 4, q - 4);
    }
  }, 1, 1, 3);
  T.map.normal = T.normal; return T.map;
};
// wood: fine grain running along u (one repeat is 1.1m along the grain, 0.28m across it), in soft bands, with a knot or two.
// (its own random numbers; the shared ones are used up as before, so the town's layout, which comes from rnd, stays the same)
if (hasDoc) for (let i = 0; i < 214; i++) rnd();
const grain = canvasTex(512, 128, (c, w, h) => {
  let q = 5; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) { const y = r() * h, bh = 5 + r() * 16; c.fillStyle = r() < 0.55 ? `rgba(130,80,40,${0.04 + r() * 0.07})` : `rgba(255,244,228,${0.05 + r() * 0.08})`; for (const oy of [-h, 0, h]) c.fillRect(0, y + oy, w, bh); }
  for (let i = 0; i < 80; i++) {
    const y0 = r() * h, a = 0.8 + r() * 2.6, k = 1 + Math.floor(r() * 3), ph = r() * 6.28;
    c.strokeStyle = `rgba(95,55,25,${0.05 + r() * 0.13})`; c.lineWidth = 0.5 + r() * 1.3;
    for (const oy of [-h, 0, h]) { c.beginPath(); for (let x = 0; x <= w; x += 8) { const y = y0 + oy + Math.sin(x / w * Math.PI * 2 * k + ph) * a; if (x) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }
  }
  for (let n = 0; n < 2; n++) { const x = 80 + r() * (w - 160), y = 24 + r() * (h - 48); for (let s = 2; s < 13; s += 2.2) { c.strokeStyle = `rgba(95,55,25,${0.2 - s * 0.013})`; c.lineWidth = 1; c.beginPath(); c.ellipse(x, y, s * 2.4, s * 0.7, 0, 0, 7); c.stroke(); } c.fillStyle = 'rgba(95,55,25,0.25)'; c.beginPath(); c.ellipse(x, y, 3.5, 1.6, 0, 0, 7); c.fill(); }
});
// wood's texture coordinates, worked out when it's merged: the grain runs along the piece's longest side, at a real size
function woodUV(g, s, cylinder) {
  const p = g.attributes.position.array, n = g.attributes.normal?.array, uv = g.attributes.uv?.array; if (!n || !uv) return;
  if (cylinder) { const P = cylinder; for (let i = 0; i < uv.length; i += 2) { const u = uv[i], v = uv[i + 1]; uv[i] = v * P.height * s.y / 1.1; uv[i + 1] = u * Math.PI * (P.radiusTop + P.radiusBottom) * s.x / 0.28; } return; }
  g.computeBoundingBox(); const b = g.boundingBox, sz = [(b.max.x - b.min.x) * s.x, (b.max.y - b.min.y) * s.y, (b.max.z - b.min.z) * s.z], sc = [s.x, s.y, s.z];
  const L = sz[0] >= sz[1] && sz[0] >= sz[2] ? 0 : sz[1] >= sz[2] ? 1 : 2;
  for (let i = 0; i < p.length / 3; i++) {
    const ax = Math.abs(n[i * 3]), ay = Math.abs(n[i * 3 + 1]), az = Math.abs(n[i * 3 + 2]), d = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
    const k = [0, 1, 2].filter((j) => j !== d), a = k.includes(L) ? L : k[0], o = k[0] === a ? k[1] : k[0];
    uv[i * 2] = p[i * 3 + a] * sc[a] / 1.1; uv[i * 2 + 1] = p[i * 3 + o] * sc[o] / 0.28 + d * 0.37;
  }
}
// bricks, each a little different, in mortar (tinted by the wall's colour); used with world coordinates: 2m x 1.6m a repeat
const brickT = tex2(512, 512, (c, hc, w, h) => {
  c.fillStyle = '#c4bcb2'; c.fillRect(0, 0, w, h); hc.fillStyle = '#202020'; hc.fillRect(0, 0, w, h);
  const rows = 8, cols = 4, bh = h / rows, bw = w / cols, m = 6, tone = [];
  for (let r = 0; r < rows; r++) { tone.push([]); for (let k = 0; k < cols; k++) tone[r].push([222 + rnd() * 32, (rnd() - 0.5) * 12, rnd()]); }
  for (let r = 0; r < rows; r++) for (let k = -1; k <= cols; k++) {
    const [v, warm, chip] = tone[r][(k + cols) % cols];
    const x = k * bw + (r % 2) * bw / 2 + m / 2, y = r * bh + m / 2, ww = bw - m, hh = bh - m;
    c.fillStyle = `rgb(${(v + warm) | 0},${(v - 3) | 0},${(v - 9 - warm) | 0})`; c.fillRect(x, y, ww, hh);
    for (let i = 0; i < 50; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(110,90,80,0.12)'; c.fillRect(x + rnd() * ww, y + rnd() * hh, 1 + rnd() * 3, 1 + rnd() * 2); }
    c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x, y, ww, 2); c.fillStyle = 'rgba(80,60,50,0.16)'; c.fillRect(x, y + hh - 3, ww, 3); c.fillRect(x + ww - 2, y, 2, hh);
    if (chip > 0.85) { c.fillStyle = '#c4bcb2'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 9, y); c.lineTo(x, y + 7); c.fill(); }
    hc.fillStyle = '#a0a0a0'; hc.fillRect(x, y, ww, hh); hc.fillStyle = '#d0d0d0'; hc.fillRect(x + 2, y + 2, ww - 4, hh - 4); hc.fillStyle = '#e4e4e4'; hc.fillRect(x + 5, y + 4, ww - 10, hh - 8);
  }
  for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(90,80,70,${rnd() * 0.06})`; c.fillRect(rnd() * w, rnd() * h, 1, 1); }
}, 1, 1, 2.6);
const brick = brickT.map; if (brick) brick.normal = brickT.normal;
const feltT = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { const v = 180 + rnd() * 75; c.fillStyle = `rgba(${v},${v},${v},0.6)`; c.fillRect(rnd() * w, rnd() * h, 1, 1 + rnd() * 2); } }, 2, 2);
const corkT = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#d0a878'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(120,70,30,0.35)' : 'rgba(255,230,190,0.35)'; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } }, 2, 2);
// grass: soft patches, short blades, and a few flowers
const speckle = (base, dots) => canvasTex(512, 512, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  const blob = (x, y, r, col) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } };
  for (let i = 0; i < 26; i++) blob(rnd() * w, rnd() * h, 30 + rnd() * 70, rnd() < 0.5 ? 'rgba(255,255,200,0.10)' : 'rgba(30,60,20,0.09)');
  const greens = dots.slice(0, 3);
  for (let i = 0; i < 3200; i++) { const x = rnd() * w, y = rnd() * h, l = 3 + rnd() * 6, a = -Math.PI / 2 + (rnd() - 0.5) * 0.9; c.strokeStyle = greens[i % greens.length]; c.globalAlpha = 0.35 + rnd() * 0.5; c.lineWidth = 1 + rnd(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  c.globalAlpha = 1;
  for (let i = 0; i < 260; i++) { c.fillStyle = dots[3 + (i % Math.max(1, dots.length - 3))] || dots[i % dots.length]; const s = 1.5 + rnd() * 2.5; c.beginPath(); c.arc(rnd() * w, rnd() * h, s / 2, 0, 7); c.fill(); }
}, 14, 14);
// road: grit, patches and a few cracks
const asphaltT = canvasTex(256, 256, (c, w, h) => {
  c.fillStyle = '#66666e'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '40,40,46' : '120,120,128'},0.07)`; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 20 + rnd() * 40, 10 + rnd() * 25, rnd() * 3, 0, 7); c.fill(); }
  for (let i = 0; i < 2600; i++) { const v = 70 + rnd() * 80; c.fillStyle = `rgba(${v},${v},${v + 6},0.55)`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  c.strokeStyle = 'rgba(30,30,34,0.5)'; c.lineWidth = 1.2;
  for (let k = 0; k < 4; k++) { let x = rnd() * w, y = rnd() * h; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 7; j++) { x += (rnd() - 0.5) * 30; y += (rnd() - 0.3) * 18; c.lineTo(x, y); } c.stroke(); }
}, 16, 2);
// roof tiles, in overlapping rows (tinted by the roof's colour)
const shingleT = tex2(256, 256, (c, hc, w, h) => {
  const rows = 4, cols = 4, rh = h / rows, cw = w / cols;
  c.fillStyle = '#c8c0bc'; c.fillRect(0, 0, w, h); hc.fillStyle = '#000'; hc.fillRect(0, 0, w, h);
  for (let r = rows; r >= -1; r--) for (let k = -1; k <= cols; k++) {
    const x = k * cw + (r % 2) * cw / 2, y = r * rh, v = 215 + rnd() * 40;
    c.fillStyle = `rgb(${v | 0},${(v - 4) | 0},${(v - 6) | 0})`; c.strokeStyle = 'rgba(60,40,40,0.35)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x + 1, y); c.lineTo(x + cw - 1, y); c.lineTo(x + cw - 1, y + rh * 0.7); c.quadraticCurveTo(x + cw / 2, y + rh * 1.15, x + 1, y + rh * 0.7); c.closePath(); c.fill(); c.stroke();
    const g = hc.createLinearGradient(0, y, 0, y + rh); g.addColorStop(0, '#404040'); g.addColorStop(1, '#f0f0f0'); hc.fillStyle = g;
    hc.beginPath(); hc.moveTo(x + 1, y); hc.lineTo(x + cw - 1, y); hc.lineTo(x + cw - 1, y + rh * 0.7); hc.quadraticCurveTo(x + cw / 2, y + rh * 1.15, x + 1, y + rh * 0.7); hc.closePath(); hc.fill();
  }
}, 16, 5, 1.8);
export const shingle = shingleT.map; if (shingle) shingle.normal = shingleT.normal;
// paving slabs for the pavements
const paveT = tex2(256, 256, (c, hc, w, h) => {
  c.fillStyle = '#bdb6ac'; c.fillRect(0, 0, w, h); hc.fillStyle = '#303030'; hc.fillRect(0, 0, w, h);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = i * 128 + 3, y = j * 128 + 3, v = 212 + rnd() * 18; c.fillStyle = `rgb(${v | 0},${(v - 4) | 0},${(v - 10) | 0})`; c.fillRect(x, y, 122, 122);
    for (let k = 0; k < 160; k++) { c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.15)' : 'rgba(90,80,70,0.1)'; c.fillRect(x + rnd() * 122, y + rnd() * 122, 1 + rnd() * 2, 1 + rnd() * 2); }
    hc.fillStyle = '#c8c8c8'; hc.fillRect(x, y, 122, 122);
  }
}, 1, 1, 2);
export const paving = paveT.map; if (paving) paving.normal = paveT.normal;
// wallpaper: cream with little pink flowers (the clinic's walls), and soft mint stripes (the wall between the rooms)
const wallpaperT = canvasTex(256, 256, (c, w, h) => {
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 32) { c.fillStyle = 'rgba(246,196,204,0.2)'; c.fillRect(x, 0, 10, h); }
  const flower = (x, y, s, col) => { c.fillStyle = col; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; c.beginPath(); c.arc(x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.8, 0, 7); c.fill(); } c.fillStyle = '#ffd860'; c.beginPath(); c.arc(x, y, s * 0.6, 0, 7); c.fill(); };
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * 64 + (j % 2) * 32 + 16, y = j * 64 + 32; flower(x, y, 5, j % 2 ? 'rgba(224,96,122,0.38)' : 'rgba(122,196,192,0.4)'); c.fillStyle = 'rgba(95,158,98,0.3)'; c.beginPath(); c.ellipse(x + 9, y + 8, 5, 2.2, 0.6, 0, 7); c.fill(); }
});
const stripeT = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { c.fillStyle = 'rgba(122,196,192,0.2)'; c.fillRect(x, 0, 14, h); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x + 15, 0, 2, h); } });
// leaves: clumps of light and dark green (hedges, bushes)
const leafT = canvasTex(128, 128, (c, w, h) => {
  c.fillStyle = '#d8d8d8'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const x = rnd() * w, y = rnd() * h, r = 3 + rnd() * 6, v = rnd() < 0.5 ? 255 : 150 + rnd() * 50; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { c.fillStyle = `rgba(${v},${v},${v},0.55)`; c.beginPath(); c.ellipse(x + ox, y + oy, r, r * 0.6, rnd() * 3, 0, 7); c.fill(); } }
}, 1, 1);
export { leafT };
// a breeze: leaves, flowers and grass lean and sway (worked out on the graphics card)
export const windU = { value: 0 };
// mode 'up': the higher above base, the more it moves (trees, grass); 'down': the further below base (washing on a line);
// 'flag': rippling along x from base (a flag on a pole)
export function sway(mat, amt = 0.05, base = 1.2, mode = 'up') {
  if (!mat) return mat;
  const b = base.toFixed(3), a = amt.toFixed(3);
  const body = mode === 'flag'
    ? `float k = max(0.0, wp.x - ${b}); transformed.z += sin(uWind * 5.0 - k * 4.0) * ${a} * k; transformed.y += sin(uWind * 3.0 - k * 2.0) * ${a} * 0.3 * k;`
    : `float k = ${mode === 'down' ? `max(0.0, ${b} - wp.y)` : `max(0.0, wp.y - ${b})`};
        float g = sin(uWind * 0.5 + wp.x * 0.05) * 0.5 + 0.7;
        transformed.x += (sin(uWind * 1.7 + wp.x * 0.45 + wp.z * 0.3) + 0.4) * ${a} * k * g;
        transformed.z += cos(uWind * 1.3 + wp.z * 0.4 + wp.x * 0.2) * ${(amt * 0.6).toFixed(3)} * k * g;`;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windU;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 wp = modelMatrix * vec4(transformed, 1.0); ${body} }`);
  };
  mat.customProgramCacheKey = () => 'sway' + mode + amt + '/' + base;
  return mat;
}
// the ground: a grid of squares, lighter and darker in soft patches
function vnoise(x, z) {
  const h = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
function groundMesh(mat) {
  const NX = 28, NZ = 22, SX = 140, SZ = 110, cx = 0, cz = 14, pos = [], col = [], uv = [], nor = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = cx - SX / 2 + i * SX / NX, z = cz - SZ / 2 + j * SZ / NZ;
    pos.push(x, 0, z); nor.push(0, 1, 0); uv.push(x / 70 + 0.5, z / 70);
    const n = vnoise(x * 0.11, z * 0.11) * 0.6 + vnoise(x * 0.27 + 7, z * 0.27 + 3) * 0.4, warm = vnoise(x * 0.05 + 3, z * 0.05 + 9) - 0.5;
    const k = 1 + (n - 0.5) * 0.26;
    col.push(k * (1 + 0.08 * warm), k, k * (1 - 0.1 * warm));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  const id = (i, j) => j * (NX + 1) + i, ix = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = id(i, j), b = id(i, j + 1), c = id(i + 1, j + 1), d = id(i + 1, j); ix.push(a, b, c, a, c, d); }
  geo.setIndex(ix);
  const m = new THREE.Mesh(geo, mat); m.userData.keep = true; m.userData.noCast = true;
  return m;
}
const softDot = canvasTex(64, 64, (c, w) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
const star = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,250,220,0.8)'); g.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(30, 4, 4, 56); c.fillRect(4, 30, 56, 4); });
export const shadowTex = canvasTex(64, 64, (c, w) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(0.6, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
if (softDot) softDot.wrapS = softDot.wrapT = THREE.ClampToEdgeWrapping;
if (shadowTex) shadowTex.wrapS = shadowTex.wrapT = THREE.ClampToEdgeWrapping;
// hints for renderers that can't draw every texture as a picture: soft round blobs, and plain surface grain
export const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });

export const M = {
  white: toon(0xfaf6ee, { rough: 0.6 }), cream: toon(0xf3e6d0, { rough: 0.7 }), wood: toon(0xd8aa78, { map: grain, rough: 0.62 }), woodD: toon(0x9a6a44, { map: grain, rough: 0.58 }),
  steelD: toon(0x8a9098, { rough: 0.38, metal: 0.8 }), chrome: toon(0xe4e8ee, { rough: 0.16, metal: 1 }), alu: toon(0xc4c8ce, { rough: 0.6, metal: 0.85 }), dark: toon(0x2e2a30, { rough: 0.55 }), rubber: toon(0x3a3438, { rough: 0.95 }), vinyl: toon(0x7ac4c0, { rough: 0.42 }),
  cork: toon(0xffffff, { map: corkT, rough: 0.95 }), paper: toon(0xf6eedc, { rough: 0.92 }), plant: toon(0x5f9e62, { rough: 0.6 }), plantD: toon(0x467e4c, { rough: 0.6 }), pot: toon(0xc8704a, { rough: 0.85 }), brass: toon(0xe0b050, { rough: 0.3, metal: 1 }),
  soil: toon(0x5a3e2c, { rough: 1 }), pink: toon(0xe0607a, { rough: 0.5 }), pinkL: toon(0xf6c4cc, { rough: 0.6 }), mint: toon(0xbfe6d6, { rough: 0.7 }), leather: toon(0x5a3a2a, { rough: 0.5 }), iron: toon(0x4a4448, { rough: 0.5, metal: 0.7 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xe4f0f6, transparent: true, opacity: 0.16, roughness: 0.06, metalness: 0, specularIntensity: 0.2, envMapIntensity: 7, depthWrite: false }),
  // (round glass, for jars: both sides of it, a touch more there, so it reads as glass with something in it)
  jar: new THREE.MeshPhysicalMaterial({ color: 0xeef6fa, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0, specularIntensity: 0.7, depthWrite: false, side: THREE.DoubleSide }),
  steel: toon(0xdfe3e8, { rough: 0.56, metal: 0.5 }),
  blood: basic(0x5a0008, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), bloodW: basic(0x7a000e, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
};
export const felt = (c) => toon(c, { map: feltT });
export const TIER = { sp: 0xffd860, joy: 0xff8ab0, soul: 0x8a1020 };

// Many small shapes painted with vertex colours, merged into one mesh (cheap to draw)
const _gc = new THREE.Color();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
export class Parts {
  constructor() { this.list = []; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    g.applyMatrix4(_m);
    _c.set(color); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.list.push(g); return this;
  }
  mesh(mat = VC) { if (!this.list.length) return new THREE.Group(); const g = mergeGeometries(this.list, false); for (const x of this.list) x.dispose(); this.list = []; return new THREE.Mesh(g, mat); }
}

// Merge every still, visible mesh under root into one mesh per material. Anything marked keep is left alone.
export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), groups = new Map(), dead = [];
  const walk = (o) => {
    for (const c of o.children) {
      if (c.userData.keep || c.visible === false || c.isPoints || c.isLight) continue;
      if (c.isMesh) {
        const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        else if (grain && c.material.map === grain) woodUV(g, c.scale, c.geometry.type === 'CylinderGeometry' && c.geometry.parameters);
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld));
        if (!groups.has(c.material)) groups.set(c.material, []);
        groups.get(c.material).push(g); dead.push(c);
      }
      walk(c);
    }
  };
  walk(root);
  for (const c of dead) c.parent?.remove(c);
  for (const [mat, gs] of groups) root.add(new THREE.Mesh(mergeGeometries(gs, false), mat));
}
const keep = (o) => { o.userData.keep = true; return o; };
let _spinLabel = null;
const spinLabel = () => _spinLabel || (_spinLabel = canvasTex(256, 56, (c, w, h) => { c.fillStyle = '#fff6e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a8a80'; c.font = 'bold 32px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Centrifuge', w / 2, 30); }));

// a poster painted onto a canvas
export function posterTex(lines, face = 'smile', bg = '#fff6e8', fg = '#e0607a') {
  return canvasTex(256, 360, (c, w) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, 360);
    c.strokeStyle = fg; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, 340);
    c.fillStyle = fg; c.textAlign = 'center'; c.font = 'bold 34px Fredoka, sans-serif';
    lines.forEach((l, i) => c.fillText(l, w / 2, 62 + i * 38));
    const cx = w / 2, cy = 252;
    c.fillStyle = '#ffd860'; c.beginPath(); c.arc(cx, cy, 66, 0, 7); c.fill();
    c.fillStyle = '#4a3a30'; c.beginPath(); c.arc(cx - 23, cy - 16, 8, 0, 7); c.arc(cx + 23, cy - 16, 8, 0, 7); c.fill();
    c.strokeStyle = '#4a3a30'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath();
    if (face === 'smile') c.arc(cx, cy + 4, 32, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (face === 'flat') { c.moveTo(cx - 28, cy + 24); c.lineTo(cx + 28, cy + 24); }
    else if (face === 'sad') c.arc(cx, cy + 58, 32, 1.2 * Math.PI, 1.8 * Math.PI);
    c.stroke();
    if (face === 'wide') { c.fillStyle = '#5a0008'; c.beginPath(); c.ellipse(cx, cy + 26, 42, 22, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(cx - 36 + i * 8.5, cy + 10); c.lineTo(cx - 32 + i * 8.5, cy + 22); c.lineTo(cx - 28 + i * 8.5, cy + 10); c.fill(); } c.fillStyle = '#8a0010'; c.fillRect(cx - 25, cy - 8, 4, 30); c.fillRect(cx + 21, cy - 8, 4, 22); }
  });
}

// ------------------------------------------------ the things lying about (each is one cheap mesh)
const goldM = toon(0xffc828, { emissive: 0x6a4200 });
export function itemModel(kind, r = rnd) {
  // golden things: the same thing, gilded, with a warm glow round it
  if (kind.length > 1 && kind[0] === 'g' && ['gflower', 'gtoy', 'gshroom'].includes(kind)) {
    const g = itemModel(kind.slice(1), r);
    g.traverse((o) => { if (!o.isMesh) return; o.material = o.material.blending === THREE.AdditiveBlending ? glow(0xffd040, 0.12) : goldM; });
    g.userData.kind = kind;
    return g;
  }
  const P = new Parts(), g = new THREE.Group();
  if (kind === 'flower') {
    const col = [0xff8ab0, 0xffd860, 0xb8a0ff, 0xffffff, 0xff9a6a][Math.floor(r() * 5)];
    for (const [x, z, h, tilt] of [[0, 0, 0.32, 0], [0.06, 0.04, 0.26, 0.2], [-0.05, 0.05, 0.22, -0.25]]) {
      P.add(cyl(0.008, 0.01, h, 5), 0x5a9a5a, x, h / 2, z, tilt, 0, tilt * 0.5);
      const hx = x + Math.sin(tilt * 0.5) * -h * 0.5, hz = z + Math.sin(tilt) * h * 0.5;
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; P.add(sph(0.032, 7, 5), col, hx + Math.cos(a) * 0.035, h, hz + Math.sin(a) * 0.035, 0, a, 0, 1, 0.35, 0.7); }
      P.add(sph(0.022, 7, 5), 0xffc040, hx, h + 0.008, hz);
    }
    for (let i = 0; i < 4; i++) { const a = i * 1.7; P.add(sph(0.05, 6, 4), 0x5f9e62, Math.cos(a) * 0.05, 0.015, Math.sin(a) * 0.05, 0, a, 0, 1, 0.25, 0.45); }
  } else if (kind === 'toy') {
    const c = [0xc89060, 0xf2b8c6, 0x9ac8e8, 0xe8d8a0][Math.floor(r() * 4)], cl = 0xf6e6d6;
    P.add(sph(0.1, 12, 10), c, 0, 0.12, 0, 0, 0, 0, 1, 1.1, 0.92);
    P.add(sph(0.06, 10, 8), cl, 0, 0.12, 0.06, 0, 0, 0, 1, 1.1, 0.5);
    P.add(sph(0.085, 12, 10), c, 0, 0.29, 0.01);
    P.add(sph(0.038, 10, 8), cl, 0, 0.27, 0.08, 0, 0, 0, 1.1, 0.85, 0.9);
    P.add(sph(0.014, 6, 5), 0x2a1a14, 0, 0.285, 0.115);
    for (const s of [-1, 1]) {
      P.add(sph(0.034, 8, 6), c, s * 0.062, 0.36, 0, 0, 0, 0, 1, 1, 0.6); P.add(sph(0.02, 6, 5), cl, s * 0.062, 0.36, 0.014, 0, 0, 0, 1, 1, 0.5);
      P.add(sph(0.012, 6, 5), 0x1a1010, s * 0.032, 0.31, 0.077);
      P.add(cap(0.032, 0.07, 3, 6), c, s * 0.1, 0.14, 0.03, 0.5, 0, s * 0.5);
      P.add(cap(0.04, 0.06, 3, 6), c, s * 0.055, 0.04, 0.07, Math.PI / 2, 0, 0);
      P.add(sph(0.026, 6, 5), cl, s * 0.055, 0.04, 0.115, 0, 0, 0, 1, 1, 0.4);
    }
    P.add(box(0.12, 0.025, 0.02), [0xe0607a, 0x7ac4c0, 0xffd860][Math.floor(r() * 3)], 0, 0.215, 0.075);
  } else if (kind === 'shroom') {
    for (const [x, z, s] of [[0, 0, 1], [0.08, 0.05, 0.6], [-0.07, 0.06, 0.45]]) {
      P.add(cyl(0.028 * s, 0.042 * s, 0.18 * s, 8), 0xf4ead8, x, 0.09 * s, z);
      P.add(new THREE.SphereGeometry(0.12 * s, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), 0x8fe0ff, x, 0.165 * s, z, 0, 0, 0, 1, 0.8, 1);
      P.add(cyl(0.11 * s, 0.11 * s, 0.012, 14), 0xd8f4ff, x, 0.168 * s, z);
      for (let i = 0; i < 4; i++) { const a = i * 1.6 + x * 10; P.add(sph(0.016 * s, 5, 4), 0xffffff, x + Math.cos(a) * 0.07 * s, 0.24 * s, z + Math.sin(a) * 0.07 * s, 0, 0, 0, 1, 0.5, 1); }
    }
    const halo = add(g, sph(0.2, 10, 8), glow(0x9fe8ff, 0.12), 0, 0.15, 0); halo.scale.y = 0.7;
  } else if (kind === 'musicbox') {
    P.add(rbox(0.22, 0.13, 0.16, 0.015), 0x8a5a3a, 0, 0.065, 0);
    P.add(box(0.226, 0.02, 0.166), 0xe0b050, 0, 0.12, 0);
    P.add(rbox(0.22, 0.02, 0.16, 0.008), 0x8a5a3a, 0, 0.2, -0.1, -1.1, 0, 0);
    P.add(box(0.2, 0.01, 0.14), 0xd84a6a, 0, 0.131, 0);
    P.add(cyl(0.004, 0.004, 0.05, 4), 0xe0b050, 0, 0.16, 0.02);
    P.add(sph(0.016, 8, 6), 0xffd0dc, 0, 0.2, 0.02); P.add(new THREE.ConeGeometry(0.028, 0.03, 10), 0xffb0c8, 0, 0.18, 0.02);
    P.add(cyl(0.004, 0.004, 0.06, 4), 0xe0b050, 0.125, 0.07, 0, 0, 0, Math.PI / 2);
    add(g, sph(0.24, 10, 8), glow(0xffe080, 0.1), 0, 0.12, 0);
  }
  const m = P.mesh(); g.add(m); g.userData.kind = kind;
  return g;
}

// ------------------------------------------------ the map: solid boxes, and a walking grid made from them
const GX0 = -32, GZ0 = -18, GS = 0.5, GW = 128, GH = 128;

export class World {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas; this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.5 : 1.25));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.95;
    this.renderer.autoClear = false;
    // real shadows from the sun, on the best picture setting
    this.shadows = quality === 'high' && !!this.renderer.shadowMap;
    if (this.shadows) { this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; }
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.06, 150); this.camera.rotation.order = 'YXZ';
    this.player = { x: 4.2, z: -3.4, y: 0.04, yaw: Math.PI * 0.62, pitch: -0.05, bob: 0 };
    this.time = 0; this.bright = false; this.act = 1; this.agents = []; this.doorLocked = false;
    this.raycaster = new THREE.Raycaster();
    // things in your hands, drawn over everything
    this.heldScene = new THREE.Scene(); this.heldCam = new THREE.PerspectiveCamera(60, 1, 0.02, 5);
    this.heldHemi = new THREE.HemisphereLight(0xfff4e8, 0x8a7a6a, 1.4); this.heldScene.add(this.heldHemi); const hl = this.heldDir = new THREE.DirectionalLight(0xffffff, 0.8); hl.position.set(1, 2, 1); this.heldScene.add(hl);
    this.held = new THREE.Group(); this.heldScene.add(this.held); this.heldSig = '';
    this.resize();
  }
  resize() { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = this.heldCam.aspect = w / h; this.baseFov = this.camera.fov = w / h < 0.8 ? 82 : 72; this.camera.updateProjectionMatrix(); this.heldCam.updateProjectionMatrix(); this.post?.resize(w, h); }

  // build (or rebuild, after moving town) everything
  build(town = 0) {
    if (this.scene) this.scene.traverse((o) => { o.geometry?.dispose(); });
    this.scene = new THREE.Scene(); this.scene.add(this.camera);
    this.town = town; this.solids = []; this.pickables = []; this.items = []; this.fields = {}; this.raised = []; this.hedgeM = null;
    this.pal = [
      { name: 'spring', ground: 0x7cb85a, gdots: ['#6aa64c', '#94c86c', '#86bc60', '#f6f0a0', '#ffffff', '#f6b0c8'], top: 0x5aa6e8, bot: 0xdcebf0, leaf: 0x5aa85a, snow: false, bloom: true, house: [0xf6c4cc, 0xbfe6d6, 0xf6e3a8, 0xc8d8f6], tree: 'blossom' },
      { name: 'autumn', ground: 0x92a262, gdots: ['#8a9a5a', '#b0b878', '#c89a4a'], top: 0x86b4dc, bot: 0xf0dcc4, leaf: 0xd8803a, snow: false, house: [0xe8b890, 0xd8c8a0, 0xc8a8a0, 0xb8c8a8], tree: 'round' },
      { name: 'grey', ground: 0x6a7a6a, gdots: ['#5a6a5a', '#7a8a78', '#6a6a60'], top: 0x8a949c, bot: 0xb8bcc0, leaf: 0x4a5a4a, snow: false, house: [0xa8a49a, 0x9aa0a4, 0xb0a090, 0x8a9490], tree: 'pine' },
      { name: 'dead', ground: 0x8a8070, gdots: ['#7a7060', '#9a8a78', '#6a6050'], top: 0x5a5250, bot: 0x8a7a70, leaf: 0x3a3a30, snow: false, house: [0x8a8078, 0x7a7470, 0x908070, 0x706a68], tree: 'bare' },
    ][Math.min(town, 3)];
    this.hemi = new THREE.HemisphereLight(0xfff4e8, 0x8a7a6a, 0.85); this.scene.add(this.hemi);
    this.sunDir = new THREE.Vector3(12, 14, 9).normalize();
    this.sun = new THREE.DirectionalLight(0xfff0dd, 0.95); this.sun.position.copy(this.sunDir).multiplyScalar(30); this.scene.add(this.sun);
    if (this.shadows) {
      const sh = this.sun.shadow, c = sh.camera; this.sun.castShadow = true; sh.mapSize.set(2048, 2048);
      c.left = c.bottom = -26; c.right = c.top = 26; c.near = 2; c.far = 90; sh.bias = -0.0006; sh.normalBias = 0.04; sh.radius = 2.5; c.updateProjectionMatrix();
      this.scene.add(this.sun.target);
    }
    // a gradient sky that follows you about
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(this.pal.top) }, bot: { value: new THREE.Color(this.pal.bot) }, sunD: { value: this.sunDir }, sunK: { value: 1 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // the gradient, a haze low down, and the sun with a soft glow round it
      fragmentShader: 'uniform vec3 top; uniform vec3 bot; uniform vec3 sunD; uniform float sunK; varying vec3 vP; void main(){ vec3 d = normalize(vP); float h = clamp(d.y * 1.8 + 0.05, 0.0, 1.0); vec3 c = mix(bot, top, pow(h, 0.8)); c = mix(c, bot * 1.05, (1.0 - smoothstep(-0.02, 0.18, d.y)) * 0.35); float s = max(dot(d, sunD), 0.0); c += vec3(1.0, 0.9, 0.7) * (smoothstep(0.9993, 0.9996, s) * 1.6 + pow(s, 14.0) * 0.22 + pow(s, 3.0) * 0.05) * sunK; gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(110, 24, 12), this.skyMat); this.sky.renderOrder = -1; this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog(this.pal.bot, 34, 115);
    this.buildClinic();
    this.buildTown();
    buildScenery(this);
    // low branches: solid, now that everything placed at random has been placed
    for (const [x0, z0, x1, z1] of this.treeLow) this.solid(x0 + 0.12, z0 + 0.12, x1 - 0.12, z1 - 0.12);
    this.buildFx();
    this.buildAnim();
    this.buildGrid();
    this.shadowPass();
    this.makeEnv();
    // the after-effects, on the best picture setting
    if (this.quality === 'high') { if (!this.post) { try { this.post = makePost(this.renderer, this.scene, this.camera); } catch (e) { console.error(e); this.post = null; } } else this.post.set(this.scene, this.camera); }
  }
  // light from the whole sky (and the ground) all round, for surfaces to pick up and reflect: made from the sky as it is now
  makeEnv() {
    if (!this.renderer.capabilities) return;
    if (!this.pmrem) {
      this.pmrem = new THREE.PMREMGenerator(this.renderer); this.envScene = new THREE.Scene();
      this.envMat = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, gnd: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3() }, sunK: { value: 1 } },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 top, bot, gnd, sunD; uniform float sunK; varying vec3 vP; void main(){ vec3 d = normalize(vP); vec3 c = d.y > 0.0 ? mix(bot, top, pow(clamp(d.y * 1.6, 0.0, 1.0), 0.7)) : mix(bot * 0.7, gnd, smoothstep(0.0, 0.25, -d.y)); float s = max(dot(d, sunD), 0.0); c += vec3(1.0, 0.92, 0.8) * (pow(s, 200.0) * 5.0 + pow(s, 12.0) * 0.35) * sunK; gl_FragColor = vec4(c, 1.0); }',
      });
      this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.envMat));
    }
    const U = this.envMat.uniforms, S = this.skyMat.uniforms;
    U.top.value.copy(S.top.value); U.bot.value.copy(S.bot.value); U.sunD.value.copy(this.sunDir); U.sunK.value = S.sunK.value;
    U.gnd.value.set(this.pal.ground).lerp(_gc.set(0x8a7c6c), 0.55).multiplyScalar(this.night ? 0.04 : this.act >= 3 ? 0.25 : 0.45);
    const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 50);
    this.envRT?.dispose(); this.envRT = rt;
    // and the inside of the clinic, for when you're in it: papered walls with a mint band, a pale floor, a ceiling with
    // its light panels, and the front windows bright with the sky (so metal and glass in there show the room, not the sky)
    if (!this.envInMat) {
      this.envInScene = new THREE.Scene();
      this.envInMat = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { wall: { value: new THREE.Color(0xfff2e4) }, low: { value: new THREE.Color(0xbfe6d6) }, flo: { value: new THREE.Color(0xf2ece4) }, ceil: { value: new THREE.Color(0xfffaf4) }, win: { value: new THREE.Color() }, lamp: { value: 1 } },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 wall, low, flo, ceil, win; uniform float lamp; varying vec3 vP;
          void main(){
            vec3 d = normalize(vP);
            vec3 c = d.y > 0.0 ? mix(wall, ceil, smoothstep(0.3, 0.42, d.y)) : mix(low, flo, smoothstep(-0.22, -0.3, d.y));
            c *= 0.35 + 0.65 * lamp;
            if (d.y > 0.36) { vec2 q = d.xz / d.y; vec2 f = abs(fract(q * vec2(0.42, 0.62) + 0.5) - 0.5); c = mix(c, vec3(1.0, 0.97, 0.9) * 5.0 * lamp, (1.0 - smoothstep(0.1, 0.13, f.x)) * (1.0 - smoothstep(0.1, 0.13, f.y))); }
            float w = smoothstep(0.62, 0.68, d.z) * (1.0 - smoothstep(0.17, 0.21, abs(d.y - 0.08))) * smoothstep(0.03, 0.06, abs(fract(d.x * 1.4) - 0.5));
            c = mix(c, win, w);
            gl_FragColor = vec4(c, 1.0);
          }`,
      });
      this.envInScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), this.envInMat));
    }
    const I = this.envInMat.uniforms;
    I.lamp.value = this.act >= 3 ? 0.6 : 1;
    I.win.value.copy(S.bot.value).lerp(S.top.value, 0.3).multiplyScalar(this.night ? 0.25 : 1.6);
    const rtIn = this.pmrem.fromScene(this.envInScene, 0, 0.1, 50);
    this.envInRT?.dispose(); this.envInRT = rtIn;
    const env = this.inK > 0.5 ? rtIn.texture : rt.texture;
    this.scene.environment = env; this.heldScene.environment = env;
  }
  // which things cast and catch the sun's shadows (run again now and then, for people and things added later)
  shadowPass() {
    if (!this.shadows) return;
    this.scene.traverse((o) => {
      if (!o.isMesh || o.userData.sh) return; o.userData.sh = 1;
      const m = o.material; if (!m || Array.isArray(m)) return;
      const lit = !!(m.isMeshToonMaterial || m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);
      o.receiveShadow = lit; o.castShadow = lit && !m.transparent && !o.userData.noCast;
    });
  }

  // a box you can't walk through. With a gate (the thing it belongs to), it's only there while that thing is shown:
  // something you haven't bought yet doesn't block the way
  solid(x0, z0, x1, z1, gate) { const b = [Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]; if (gate) b.push(gate); this.solids.push(b); return b; }
  // after something appears or goes: the walking map and every route worked out on it start again
  regrid() { this.buildGrid(); this.fields = {}; }
  raise(x0, z0, x1, z1, h) { this.raised.push([x0, z0, x1, z1, h]); }
  groundY(x, z) { let y = 0; for (const [x0, z0, x1, z1, h] of this.raised) if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && h > y) y = h; return y; }
  pickable(o, info) { o.userData.pick = info; o.userData.keep = true; this.pickables.push(o); return o; }

  // ------------------------------------------------ the clinic
  buildClinic() {
    const g = this.clinic = new THREE.Group(); this.scene.add(g);
    const S = new THREE.Group(); g.add(S); // still things, merged at the end
    const H = 3, T = 0.3;
    // papered walls above a painted band, skirting below, a moulding at the top
    const wallM = toon(0xfff2e4, { map: wallpaperT }), wallT = toon(0xeaf6f2, { map: stripeT }), lowM = toon(0xbfe6d6), trimM = toon(0xf6efe4), outM = toon(0xf6eee6, { map: brick });
    this.wallMats = { wallM, wallT, lowM };
    const skirtM = toon(0xffffff), cornM = toon(0xfffaf2);
    // walls: a box each (and a solid each), with a coloured band a touch proud of every face and end
    // (hole: [x0, x1, y0, y1], an opening right through a wall that runs along x, for a real window)
    const holed = (w, h, d, cx, cy, cz, hole, mat, su, sv) => {
      const piece = (x0, x1, y0, y1) => { const pw = x1 - x0, ph = y1 - y0, px = (x0 + x1) / 2, py = (y0 + y1) / 2; if (pw > 0.001 && ph > 0.001) add(S, uvw(box(pw, ph, d), px, py, cz, su, sv), mat, px, py, cz); };
      const [a, b, y0, y1] = hole, L = cx - w / 2, R = cx + w / 2, B = cy - h / 2, Tp = cy + h / 2;
      piece(L, a, B, Tp); piece(b, R, B, Tp); piece(a, b, B, y0); piece(a, b, y1, Tp);
    };
    const wall = (x0, z0, x1, z1, inner = wallM, hole = null) => {
      const w = Math.abs(x1 - x0) || T, d = Math.abs(z1 - z0) || T, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (hole) holed(w, H, d, cx, H / 2, cz, hole, inner, 1.1, 1.1);
      else add(S, uvw(box(w, H, d), cx, H / 2, cz, 1.1, 1.1), inner, cx, H / 2, cz);
      add(S, box(w + 0.04, 1.0, d + 0.04), lowM, cx, 0.5, cz);
      add(S, box(w + 0.05, 0.05, d + 0.05), trimM, cx, 1.02, cz);
      add(S, box(w + 0.06, 0.12, d + 0.06), skirtM, cx, 0.1, cz);
      add(S, box(w + 0.08, 0.08, d + 0.08), cornM, cx, H - 0.06, cz);
      this.solid(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2);
    };
    // (the front windows are real openings with glass in, to see what's through them)
    const winHole = (x) => [x - 0.75, x + 0.75, 1.15, 2.15];
    wall(-8, 0, -1, 0, wallM, winHole(-4.6)); wall(1, 0, 8, 0, wallM, winHole(4.6));
    wall(-8.15, -16, 8.15, -16); wall(-8, -15.85, -8, -0.15); wall(8, -15.85, 8, -0.15);
    wall(-7.85, -6, -1.2, -6, wallT); wall(1.2, -6, 7.85, -6, wallT);
    add(S, box(2, H - 2.4, T), wallM, 0, 2.4 + (H - 2.4) / 2, 0);
    add(S, box(2.4, H - 2.4, T), wallT, 0, 2.4 + (H - 2.4) / 2, -6);
    // door frames
    for (const s of [-1, 1]) { add(S, box(0.115, 2.42, T + 0.06), trimM, s * 1.0225, 1.21, 0); add(S, box(0.115, 2.42, T + 0.06), trimM, s * 1.2225, 1.21, -6); }
    add(S, box(2.16, 0.1, T + 0.06), trimM, 0, 2.43, 0); add(S, box(2.56, 0.1, T + 0.06), trimM, 0, 2.43, -6);
    // brick skin outside, set just off the outer faces, with a gap for the door
    const skin = (w, d, x, z, h = H + 0.3, y = (H + 0.3) / 2) => add(S, uvw(box(w, h, d), x, y, z, 2, 1.6), outM, x, y, z);
    for (const s of [-1, 1]) holed(7.12, H + 0.3, 0.04, s * 4.64, (H + 0.3) / 2, 0.19, winHole(s * 4.6), outM, 2, 1.6);
    skin(1.96, 0.04, 0, 0.19, H + 0.3 - 2.48, 2.48 + (H + 0.3 - 2.48) / 2);
    skin(16.5, 0.04, 0, -16.19); skin(0.04, 16.5, -8.19, -8); skin(0.04, 16.5, 8.19, -8);
    add(S, box(7.14, 0.3, 0.1), toon(0xe8dcd0), -4.65, 0.15, 0.26); add(S, box(7.14, 0.3, 0.1), toon(0xe8dcd0), 4.65, 0.15, 0.26); // plinth
    // roof, with a lip, and a little box on top
    add(S, box(16.8, 0.3, 16.8), toon(0x8a6a6a), 0, H + 0.25, -8);
    add(S, box(17.2, 0.12, 17.2), M.pink, 0, H + 0.46, -8);
    add(S, rbox(1.4, 0.7, 1.0, 0.05), M.steelD, 4, H + 0.87, -10); add(S, cyl(0.25, 0.25, 0.05, 16), M.dark, 4, H + 1.245, -10);
    this.chimney = add(S, cyl(0.16, 0.16, 1.4, 10), M.iron, 2.6, H + 1.2, -15.2);
    // floors and ceiling
    add(S, box(15.7, 0.04, 5.7), toon(0xffffff, { map: tiles('#fff0e0', '#bfe6d6', 6) }), 0, 0.02, -3).material.map.repeat.set(3, 1);
    add(S, box(15.7, 0.04, 9.7), toon(0xffffff, { map: tiles('#ffffff', '#e4eef0', 8) }), 0, 0.02, -11).material.map.repeat.set(2, 1.2);
    add(S, box(2.4, 0.04, 0.3), toon(0xe8e0d0), 0, 0.02, -6);
    add(S, box(2, 0.04, 0.32), toon(0xe8e0d0), 0, 0.02, 0.01);
    add(S, box(15.7, 0.1, 15.7), toon(0xfffaf4), 0, H + 0.05, -8);
    this.raise(-7.9, -15.9, 7.9, -0.14, 0.04); this.raise(-1.05, -0.16, 1.05, 0.18, 0.04);
    // ceiling lights: glowing panels, and only a few real lights (phones thank us)
    this.ceilLights = [];
    for (const [x, z] of [[-4, -3], [4, -3], [-4, -9], [4, -9], [-4, -13.5], [4, -13.5], [0, -11]]) {
      add(S, box(1.3, 0.03, 0.7), trimM, x, H - 0.015, z);
      const panel = keep(add(g, box(1.2, 0.02, 0.6), basic(0xfffdf0), x, H - 0.035, z));
      this.ceilLights.push({ panel });
    }
    this.lights = [];
    for (const [x, z, i] of [[0, -3, 5], [0, -9.6, 5], [0, -13.8, 4]]) { const l = new THREE.PointLight(0xfff4e0, i, 13, 1.2); l.position.set(x, H - 0.5, z); g.add(l); this.lights.push(l); }
    // the sign over the door, a striped awning, planters
    this.signTex = canvasTex(512, 128, () => {});
    this.drawSign();
    // (stood up on the roof, clear of its edge, on two posts)
    add(S, rbox(4.5, 1.0, 0.14, 0.05), M.white, 0, 4.12, 0.36);
    add(S, box(4.3, 0.84, 0.01), toon(0xffffff, { map: this.signTex }), 0, 4.12, 0.435);
    for (const x of [-1.6, 1.6]) { add(S, box(0.08, 0.7, 0.08), M.steelD, x, 3.8, 0.22); add(S, box(0.06, 0.06, 0.5), M.steelD, x, 3.6, 0.05).rotation.x = -0.5; }
    const stripes = canvasTex(256, 64, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff6ee' : '#e0607a'; c.fillRect(i * 32, 0, 32, h); } });
    const aw = add(S, box(3.4, 0.06, 1.3), toon(0xffffff, { map: stripes }), 0, 2.78, 0.86); aw.rotation.x = 0.18;
    const awEdge = canvasTex(256, 32, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff6ee' : '#e0607a'; c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + 32, 0); c.lineTo(i * 32 + 16, h); c.fill(); } });
    add(S, box(3.4, 0.16, 0.01), toon(0xffffff, { map: awEdge, transparent: true, alphaTest: 0.5 }), 0, 2.6, 1.51);
    for (const s of [-1, 1]) {
      add(S, rbox(1.2, 0.45, 0.5, 0.04), M.white, s * 2.45, 0.225, 1.25);
      add(S, box(1.1, 0.02, 0.4), M.soil, s * 2.45, 0.452, 1.25);
      for (let k = 0; k < 5; k++) { const x = s * 2.45 - 0.44 + k * 0.22; add(S, cyl(0.008, 0.008, 0.2, 4), toon(0x5a9a5a), x, 0.53, 1.25); add(S, sph(0.05, 7, 5), toon([0xff8ab0, 0xffd860, 0xffffff][k % 3]), x, 0.64, 1.25).scale.y = 0.6; }
      this.solid(s * 2.45 - 0.6, 1.0, s * 2.45 + 0.6, 1.5);
    }
    this.solid(-8.25, 0.15, -1.0, 0.32); this.solid(1.0, 0.15, 8.25, 0.32);
    // windows: clear glass that catches the sky, the sides of the opening lined, and a frame on both sides of the wall
    for (const x of [-4.6, 4.6]) {
      add(g, box(1.5, 1.0, 0.012), M.glass, x, 1.65, 0.03).userData.noCast = true;
      for (const [w, h, dx, dy] of [[1.5, 0.024, 0, -0.488], [1.5, 0.024, 0, 0.488], [0.024, 1.0, -0.738, 0], [0.024, 1.0, 0.738, 0]]) add(S, box(w, h, 0.37), trimM, x + dx, 1.65 + dy, 0.03);
      for (const side of [-1, 1]) { // -1 inside, +1 outside
        const z = side < 0 ? -0.15 : 0.21;
        for (const [w, h, dx, dy] of [[1.66, 0.08, 0, 0.54], [1.66, 0.1, 0, -0.55], [0.08, 1.16, 0.79, 0], [0.08, 1.16, -0.79, 0], [0.05, 1.0, 0, 0], [1.5, 0.05, 0, 0]]) add(S, box(w, h, 0.05), trimM, x + dx, 1.65 + dy, z + side * 0.025);
      }
      add(S, box(1.7, 0.06, 0.16), trimM, x, 1.08, 0.29);
    }
    // sliding glass doors
    this.doors = [];
    for (const s of [-1, 1]) {
      const d = keep(new THREE.Group()); d.position.set(s * 0.5, 0, 0); g.add(d);
      add(d, box(0.94, 2.3, 0.02), M.glass, 0, 1.2, 0);
      for (const [w, h, x, y] of [[1.0, 0.06, 0, 2.36], [1.0, 0.08, 0, 0.08], [0.05, 2.36, 0.475, 1.2], [0.05, 2.36, -0.475, 1.2]]) add(d, box(w, h, 0.05), M.alu, x, y, 0);
      add(d, box(0.02, 0.3, 0.06), M.steelD, -s * 0.4, 1.1, 0);
      this.doors.push({ g: d, s, open: 0 });
    }
    this.buildReception(g, S);
    this.buildTreatment(g, S);
    mergeStatic(S);
  }
  drawSign() {
    this.signTex?.redraw((c, w) => { c.fillStyle = '#fff6e8'; c.fillRect(0, 0, w, 128); c.fillStyle = '#e0607a'; let fs = 58; c.font = `bold ${fs}px Fredoka, sans-serif`; while (fs > 30 && c.measureText('Bright Side Clinic').width > w - 150) { fs -= 2; c.font = `bold ${fs}px Fredoka, sans-serif`; } c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Bright Side Clinic', w / 2, 66); c.fillStyle = '#ffd860'; for (const x of [34, w - 34]) { c.beginPath(); c.arc(x, 64, 22, 0, 7); c.fill(); c.strokeStyle = '#ffd860'; c.lineWidth = 4; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; c.beginPath(); c.moveTo(x + Math.cos(a) * 26, 64 + Math.sin(a) * 26); c.lineTo(x + Math.cos(a) * 32, 64 + Math.sin(a) * 32); c.stroke(); } } });
  }

  buildReception(g, S) {
    // the desk: an L of counter with a computer, a bell, papers and a plant
    const pinkM = M.pinkL;
    add(S, rbox(2.7, 1.05, 0.6, 0.04), pinkM, 6.35, 0.525, -1.85);
    add(S, rbox(0.6, 1.05, 2.0, 0.04), pinkM, 5.3, 0.525, -3.15);
    add(S, rbox(2.8, 0.06, 0.7, 0.025), M.wood, 6.35, 1.08, -1.85);
    add(S, rbox(0.7, 0.06, 1.98, 0.025), M.wood, 5.3, 1.072, -3.2);
    add(S, box(2.62, 0.12, 0.02), M.pink, 6.35, 0.85, -1.54);
    add(S, box(0.02, 0.12, 2.6), M.pink, 4.99, 0.85, -2.86);
    add(S, rbox(0.46, 0.34, 0.06, 0.02), toon(0xe8e0d0), 6.6, 1.36, -1.8);
    add(S, cyl(0.03, 0.03, 0.12, 8), toon(0xe8e0d0), 6.6, 1.17, -1.74); add(S, rbox(0.22, 0.02, 0.16, 0.01), toon(0xe8e0d0), 6.6, 1.12, -1.74);
    this.screen = keep(add(g, box(0.4, 0.28, 0.01), basic(0x7ad8c0), 6.6, 1.37, -1.835));
    add(S, rbox(0.4, 0.02, 0.14, 0.008), toon(0xe8e0d0), 6.6, 1.12, -2.05);
    add(S, cyl(0.045, 0.045, 0.025, 14), M.brass, 5.75, 1.123, -1.7); add(S, sph(0.045, 12, 8), M.brass, 5.75, 1.136, -1.7).scale.y = 0.55; add(S, sph(0.012, 6, 4), M.brass, 5.75, 1.17, -1.7);
    add(S, cyl(0.04, 0.035, 0.1, 12), toon(0xffffff), 7.2, 1.16, -2.05); add(S, new THREE.TorusGeometry(0.03, 0.008, 6, 10), toon(0xffffff), 7.245, 1.16, -2.05);
    for (let k = 0; k < 3; k++) add(S, box(0.22, 0.004, 0.3), M.paper, 5.3, 1.104 + k * 0.005, -3.4 + k * 0.03, k * 0.2);
    add(S, cyl(0.1, 0.08, 0.16, 12), M.pot, 7.45, 1.19, -1.75); add(S, cyl(0.09, 0.09, 0.01, 12), M.soil, 7.45, 1.273, -1.75);
    for (let k = 0; k < 7; k++) { const a = k * 0.9; const l = add(S, sph(0.06, 7, 5), M.plant, 7.45 + Math.cos(a) * 0.06, 1.33 + (k % 3) * 0.05, -1.75 + Math.sin(a) * 0.06); l.scale.set(0.6, 1.6, 0.6); l.rotation.set(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); }
    // the chair behind it
    add(S, rbox(0.48, 0.07, 0.46, 0.03), M.dark, 6.6, 0.5, -3.3); add(S, rbox(0.46, 0.5, 0.06, 0.03), M.dark, 6.6, 0.8, -3.53);
    add(S, cyl(0.03, 0.03, 0.4, 8), M.steelD, 6.6, 0.26, -3.3);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; add(S, box(0.3, 0.03, 0.04), M.steelD, 6.6 + Math.cos(a) * 0.14, 0.055, -3.3 + Math.sin(a) * 0.14, -a); add(S, sph(0.03, 6, 4), M.dark, 6.6 + Math.cos(a) * 0.28, 0.07, -3.3 + Math.sin(a) * 0.28); }
    this.solid(5.0, -4.2, 7.85, -1.5);
    // a hanging "Reception" sign
    const rt = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#e0607a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 36px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Reception', w / 2, 34); });
    add(S, rbox(1.3, 0.34, 0.05, 0.02), M.pink, 6.35, 2.42, -1.85);
    for (const s of [1, -1]) add(S, box(1.2, 0.3, 0.005), toon(0xffffff, { map: rt }), 6.35, 2.42, -1.85 + s * 0.028, s > 0 ? 0 : Math.PI);
    for (const s of [-0.5, 0.5]) add(S, cyl(0.005, 0.005, 0.42, 4), M.steelD, 6.35 + s, 2.8, -1.85);
    // waiting seats, on chrome frames: four to start with, and two more with each 'more chairs in reception'
    // (the extra ones come in pairs, each pair its own group, only there once it's been bought)
    this.seats = [];
    const pairs = [0, 1, 2].map(() => { const pg = keep(new THREE.Group()); S.add(pg); return pg; });
    const seatG = (x, z, yaw) => {
      const k = this.seats.length, pg = k < 4 ? null : pairs[(k - 4) >> 1];
      const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = yaw; (pg || S).add(c);
      add(c, rbox(0.5, 0.08, 0.46, 0.035), M.vinyl, 0, 0.4, 0.01);
      const b = add(c, rbox(0.5, 0.46, 0.07, 0.035), M.vinyl, 0, 0.72, -0.21); b.rotation.x = -0.08;
      for (const sx of [-0.21, 0.21]) { add(c, cyl(0.016, 0.016, 0.38, 6), M.chrome, sx, 0.21, 0.17); add(c, cyl(0.016, 0.016, 0.38, 6), M.chrome, sx, 0.21, -0.17); add(c, cyl(0.014, 0.014, 0.36, 6), M.chrome, sx, 0.56, -0.2); }
      // (its own box, so a seat you haven't got yet isn't in the way)
      const side = Math.abs(Math.sin(yaw)) > 0.5, hx = side ? 0.27 : 0.28, hz = side ? 0.28 : 0.27;
      this.solid(x - hx, z - hz, x + hx, z + hz, pg);
      this.seats.push({ x, z, yaw, g: pg, taken: null, top: 0.44, front: { x: x + Math.sin(yaw) * 0.75, z: z + Math.cos(yaw) * 0.75 } });
    };
    for (let k = 0; k < 4; k++) seatG(-7.45, -4.6 + k * 0.62, Math.PI / 2);
    for (let k = 0; k < 4; k++) seatG(-6.6 + k * 0.62, -5.5, 0);
    seatG(-6.6, -0.55, Math.PI); seatG(-5.98, -0.55, Math.PI);
    for (const pg of pairs) mergeStatic(pg);
    
    // a low table with magazines, a rug, a water cooler, a coat stand, plants
    add(S, rbox(1.0, 0.05, 0.6, 0.02), M.wood, -5.2, 0.42, -3.2);
    for (const sx of [-0.44, 0.44]) for (const sz of [-0.24, 0.24]) add(S, cyl(0.022, 0.018, 0.38, 6), M.woodD, -5.2 + sx, 0.23, -3.2 + sz);
    for (let k = 0; k < 3; k++) add(S, box(0.22, 0.008, 0.3), toon([0xe0607a, 0x7ac4c0, 0xffd860][k]), -5.42 + k * 0.2, 0.449 + k * 0.009, -3.2, k * 0.4);
    this.solid(-5.75, -3.55, -4.65, -2.85);
    add(S, cyl(1.2, 1.2, 0.012, 32), M.pinkL, -4.6, 0.047, -2.8).scale.z = 0.6;
    add(S, cyl(1.05, 1.05, 0.004, 32), toon(0xfff2e4), -4.6, 0.055, -2.8).scale.z = 0.6;
    const wc = new THREE.Group(); wc.position.set(2.2, 0.04, -0.6); S.add(wc);
    const water = new THREE.MeshStandardMaterial({ color: 0x8fd0f8, transparent: true, opacity: 0.62, roughness: 0.08, metalness: 0, depthWrite: false });
    add(wc, rbox(0.38, 1.0, 0.38, 0.04), M.white, 0, 0.5, 0); add(wc, cyl(0.15, 0.15, 0.4, 16), water, 0, 1.2, 0);
    add(wc, cyl(0.06, 0.15, 0.06, 16), water, 0, 1.43, 0);
    add(wc, box(0.06, 0.05, 0.06), M.pink, -0.07, 0.8, 0.2); add(wc, box(0.06, 0.05, 0.06), toon(0x6ab0e0), 0.07, 0.8, 0.2); add(wc, box(0.2, 0.02, 0.1), M.steelD, 0, 0.62, 0.22);
    add(wc, cyl(0.035, 0.035, 0.25, 10), toon(0xffffff), 0.215, 0.85, 0);
    this.solid(1.95, -0.85, 2.45, -0.3);
    const cs = new THREE.Group(); cs.position.set(-1.8, 0.04, -0.65); S.add(cs);
    add(cs, cyl(0.025, 0.025, 1.8, 8), M.woodD, 0, 0.9, 0); add(cs, cyl(0.2, 0.22, 0.04, 14), M.woodD, 0, 0.02, 0);
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2; const hk = add(cs, cyl(0.012, 0.012, 0.18, 5), M.woodD, Math.cos(a) * 0.07, 1.72, Math.sin(a) * 0.07); hk.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); }
    // a coat on one hook (its collar over the hook, hanging down), a striped scarf on another, a hat on top
    {
      const coatM = toon(0xd8687a, { rough: 0.92 }), cg = new THREE.Group(); cg.position.set(0.17, 1.74, 0); cg.rotation.z = 0.05; cs.add(cg);
      add(cg, rbox(0.13, 0.7, 0.34, 0.05), coatM, 0.02, -0.4, 0);
      add(cg, rbox(0.12, 0.12, 0.38, 0.05), coatM, 0, -0.08, 0);
      for (const s of [-1, 1]) { const sl = add(cg, rbox(0.1, 0.56, 0.1, 0.045), coatM, 0.01, -0.36, s * 0.22); sl.rotation.x = s * 0.06; add(cg, rbox(0.09, 0.07, 0.09, 0.03), toon(0xc85a6c, { rough: 0.9 }), 0.01, -0.66, s * 0.235); }
      add(cg, rbox(0.06, 0.07, 0.2, 0.025), toon(0xc85a6c, { rough: 0.9 }), -0.01, -0.01, 0);
      for (let k = 0; k < 3; k++) add(cg, sph(0.013, 6, 4), M.cream, 0.088, -0.22 - k * 0.17, 0.0);
      for (const s of [-1, 1]) add(cg, box(0.01, 0.1, 0.11), toon(0xc85a6c, { rough: 0.9 }), 0.087, -0.56, s * 0.09);
      const sc = new THREE.Group(); sc.position.set(-0.15, 1.75, 0); sc.rotation.z = -0.05; cs.add(sc);
      for (const [dz, len] of [[-0.056, 0.5], [0.056, 0.42]]) for (let k = 0; k < Math.round(len / 0.07); k++) add(sc, box(0.025, 0.07, 0.11), k % 2 ? toon(0xf6eedc, { rough: 0.95 }) : toon(0x7ac4c0, { rough: 0.95 }), -0.02, -0.04 - k * 0.07, dz);
      add(cs, cyl(0.15, 0.15, 0.012, 18), toon(0x6a5a4e, { rough: 0.9 }), 0, 1.81, 0); add(cs, cyl(0.085, 0.095, 0.1, 16), toon(0x6a5a4e, { rough: 0.9 }), 0, 1.865, 0); add(cs, cyl(0.097, 0.097, 0.025, 16), toon(0xe0607a, { rough: 0.8 }), 0, 1.83, 0);
    }
    this.solid(-2.05, -0.9, -1.55, -0.4);
    this.plants = [];
    for (const [x, z] of [[-7.4, -1.4], [7.4, -5.4], [3.3, -5.55]]) {
      const pg = keep(new THREE.Group()); pg.position.set(x, 0.04, z); g.add(pg);
      add(pg, cyl(0.22, 0.17, 0.42, 14), M.pot, 0, 0.21, 0); add(pg, cyl(0.235, 0.235, 0.05, 14), M.pot, 0, 0.42, 0); add(pg, cyl(0.21, 0.21, 0.01, 14), M.soil, 0, 0.449, 0);
      const leafM = toon(0x5f9e62);
      for (let k = 0; k < 11; k++) { const a = k * 2.4, r = 0.05 + (k % 3) * 0.04; const l = add(pg, sph(0.1, 8, 6), leafM, Math.cos(a) * r, 0.62 + (k % 4) * 0.13, Math.sin(a) * r); l.scale.set(0.45, 1.5, 0.22); l.rotation.set(Math.sin(a) * 0.5, -a, Math.cos(a) * 0.5); }
      add(pg, cyl(0.015, 0.02, 0.5, 5), M.woodD, 0, 0.62, 0);
      mergeStatic(pg); pg.leafM = leafM;
      this.plants.push(pg);
      this.solid(x - 0.25, z - 0.25, x + 0.25, z + 0.25);
    }
    // posters: cheerful, for now
    this.posters = [];
    const poster = (x, z, yaw) => { const p = keep(add(g, new THREE.PlaneGeometry(0.7, 0.98), toon(0xffffff), x, 1.75, z, yaw)); this.posters.push(p); add(S, box(0.76, 1.04, 0.012), toon(0xd8c8b0), x - Math.sin(yaw) * 0.007, 1.75, z - Math.cos(yaw) * 0.007, yaw); };
    poster(-2.6, -0.165, Math.PI); poster(-4.75, -5.835, 0); poster(7.835, -5.0, -Math.PI / 2); poster(-7.835, -10, Math.PI / 2); poster(7.835, -10, -Math.PI / 2);
    // a television on the wall
    this.tvCanvas = hasDoc ? document.createElement('canvas') : null;
    if (this.tvCanvas) { this.tvCanvas.width = 256; this.tvCanvas.height = 144; }
    this.tvTex = this.tvCanvas ? new THREE.CanvasTexture(this.tvCanvas) : null; if (this.tvTex) this.tvTex.colorSpace = THREE.SRGBColorSpace;
    add(S, rbox(0.06, 0.66, 1.1, 0.02), M.dark, -7.82, 2.05, -3.6);
    this.tv = keep(add(g, new THREE.PlaneGeometry(1.0, 0.56), new THREE.MeshBasicMaterial({ map: this.tvTex }), -7.788, 2.05, -3.6, Math.PI / 2));
    // the clinic plan: a corkboard on the inner wall
    const board = new THREE.Group(); board.position.set(5.0, 1.65, -5.81); g.add(board);
    add(board, box(2.6, 1.4, 0.04), M.cork, 0, 0, 0);
    for (const s of [-1, 1]) { add(board, box(2.72, 0.07, 0.07), M.woodD, 0, s * 0.735, 0.015); add(board, box(0.07, 1.4, 0.07), M.woodD, s * 1.335, 0, 0.015); }
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) { if ((r * 5 + c) % 4 === 3) continue; const n = add(board, box(0.3, 0.26, 0.004), [M.paper, toon(0xffd0dc), toon(0xd0f0d8), toon(0xfff0b0)][(r + c) % 4], -0.95 + c * 0.48, 0.38 - r * 0.4, 0.022 + c * 0.0005); n.rotation.z = (rnd() - 0.5) * 0.15; add(board, sph(0.018, 8, 6), toon(0xd83040), -0.95 + c * 0.48, 0.48 - r * 0.4, 0.036); }
    const bt = canvasTex(256, 48, (c, w, h) => { c.fillStyle = '#fff6e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#e0607a'; c.font = 'bold 30px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Clinic plan', w / 2, 26); });
    add(board, box(0.9, 0.17, 0.01), toon(0xffffff, { map: bt }), 0, 0.84, 0.03);
    mergeStatic(board);
    this.pickable(board, { type: 'board' });
    // the clock: real time
    this.clockCanvas = hasDoc ? document.createElement('canvas') : null;
    if (this.clockCanvas) this.clockCanvas.width = this.clockCanvas.height = 128;
    this.clockTex = this.clockCanvas ? new THREE.CanvasTexture(this.clockCanvas) : null;
    if (this.clockTex) this.clockTex.colorSpace = THREE.SRGBColorSpace;
    const ck = new THREE.Group(); ck.position.set(-6.4, 2.3, -0.15); ck.rotation.y = Math.PI; g.add(ck);
    add(ck, cyl(0.3, 0.3, 0.06, 28), M.white, 0, 0, 0.03).rotation.x = Math.PI / 2;
    add(ck, new THREE.CircleGeometry(0.26, 28), new THREE.MeshBasicMaterial({ map: this.clockTex }), 0, 0, 0.062);
    add(ck, new THREE.TorusGeometry(0.28, 0.025, 6, 28), M.pink, 0, 0, 0.06);
    this.pickable(ck, { type: 'clock' }); this.drawClock();
    // the drop chute (it appears when bought)
    this.chute = new THREE.Group(); this.chute.position.set(2.3, 0.04, -5.4); g.add(this.chute);
    add(this.chute, cyl(0.36, 0.18, 0.5, 18, true), toon(0xe0b050, { side: THREE.DoubleSide }), 0, 1.2, 0);
    add(this.chute, cyl(0.17, 0.2, 0.95, 16), toon(0xe0b050), 0, 0.475, 0);
    add(this.chute, new THREE.TorusGeometry(0.36, 0.03, 6, 22), M.brass, 0, 1.45, 0).rotation.x = Math.PI / 2;
    add(this.chute, cyl(0.17, 0.17, 0.02, 16), basic(0x2a2020), 0, 0.97, 0);
    add(this.chute, cyl(0.24, 0.26, 0.06, 18), M.brass, 0, 0.03, 0);
    const ct = canvasTex(128, 48, (c, w, h) => { c.fillStyle = '#fff6e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#c08a10'; c.font = 'bold 26px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Drop here', w / 2, 25); });
    add(this.chute, new THREE.CylinderGeometry(0.1815, 0.1815, 0.11, 16, 1, true, -0.85, 1.7), toon(0xffffff, { map: ct }), 0, 0.7, 0);
    mergeStatic(this.chute);
    this.pickable(this.chute, { type: 'chute' });
    // the still: jars from the centrifuges are poured in, it bubbles, and bottles of sparkle drip out onto the shelf
    const R = this.reservoir = keep(new THREE.Group()); R.position.set(-2.4, 0.04, -5.35); g.add(R);
    const rs = new THREE.Group(); R.add(rs);
    const copper = toon(0xc87a40, { rough: 0.35, metal: 0.7 });
    add(rs, cyl(0.42, 0.46, 0.2, 20), M.steelD, 0, 0.1, 0);
    add(rs, cyl(0.39, 0.39, 1.5, 20, true), M.jar, 0, 0.95, 0);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; add(rs, cyl(0.015, 0.015, 1.52, 6), M.steelD, Math.cos(a) * 0.402, 0.95, Math.sin(a) * 0.402); }
    add(rs, cyl(0.43, 0.41, 0.15, 20), M.steelD, 0, 1.775, 0);
    add(rs, new THREE.SphereGeometry(0.3, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), copper, 0, 1.85, 0);
    // the swan neck, over to the cooling coil, and the coil down to a little tap
    add(rs, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 2.1, 0), new THREE.Vector3(-0.1, 2.24, -0.04), new THREE.Vector3(-0.42, 2.12, -0.1), new THREE.Vector3(-0.58, 1.62, -0.12)]), 16, 0.035, 8), copper);
    const helix = []; for (let k = 0; k <= 80; k++) { const u = k / 80, a = u * Math.PI * 10; helix.push(new THREE.Vector3(-0.58 + Math.cos(a) * 0.13, 1.6 - u * 0.86, -0.12 + Math.sin(a) * 0.13)); }
    add(rs, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 160, 0.022, 6), copper);
    add(rs, cyl(0.02, 0.02, 1.62, 6), M.steelD, -0.58, 0.81, -0.12); add(rs, cyl(0.12, 0.13, 0.03, 12), M.steelD, -0.58, 0.015, -0.12);
    add(rs, cyl(0.02, 0.02, 0.22, 8), copper, -0.69, 0.72, -0.12).rotation.z = Math.PI / 2;
    add(rs, cyl(0.035, 0.03, 0.05, 8), M.brass, -0.58, 0.74, -0.12);
    // the bottle shelf against the wall, and its sign
    const sx = -1.15, sz = -0.38;
    for (const y of [0.42, 0.92]) add(rs, box(0.72, 0.03, 0.28), M.wood, sx, y, sz);
    for (const s of [-1, 1]) add(rs, box(0.03, 1.02, 0.28), M.woodD, sx + s * 0.36, 0.51, sz);
    add(rs, box(0.72, 1.02, 0.02), M.woodD, sx, 0.51, sz - 0.13);
    add(rs, box(0.72, 0.06, 0.02), M.woodD, sx, 0.47, sz + 0.13); add(rs, box(0.72, 0.06, 0.02), M.woodD, sx, 0.97, sz + 0.13);
    const stT = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#fff6e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#c08a10'; c.font = 'bold 34px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Sparkle still', w / 2, 34); });
    add(rs, box(0.7, 0.18, 0.012), toon(0xffffff, { map: stT }), sx, 1.5, -0.53);
    add(rs, box(0.74, 0.22, 0.008), M.brass, sx, 1.5, -0.538);
    mergeStatic(rs);
    this.resLiquid = add(R, cyl(0.37, 0.37, 1, 20), basic(TIER.sp), 0, 0.2, 0); this.resLiquid.scale.y = 0.1; this.resLiquid.position.y = 0.25;
    this.stillFlame = add(R, new THREE.TorusGeometry(0.3, 0.025, 6, 24), basic(0x6a3a20), 0, 0.215, 0); this.stillFlame.rotation.x = Math.PI / 2;
    this.stillDrop = add(R, sph(0.02, 6, 5), basic(TIER.sp), -0.8, 0.68, -0.12); this.stillDrop.visible = false;
    // bottles, three to a shelf: they appear as the still makes sparkle
    const bvc = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.bottles = [];
    for (const y of [0.92, 0.42]) for (const dx of [-0.2, 0, 0.2]) {
      const P = new Parts();
      P.add(cyl(0.06, 0.06, 0.17, 12), TIER.sp, 0, 0.085, 0); P.add(sph(0.06, 12, 6), TIER.sp, 0, 0.17, 0, 0, 0, 0, 1, 0.5, 1);
      P.add(cyl(0.024, 0.024, 0.07, 8), 0xfff2c0, 0, 0.22, 0); P.add(cyl(0.028, 0.024, 0.035, 8), 0x9a6a3a, 0, 0.27, 0);
      const b = P.mesh(bvc); b.position.set(sx + dx, y + 0.015, sz + 0.02); R.add(b);
      b.visible = false; this.bottles.push(b);
    }
    // copper pipes up into the ceiling, for when the centrifuges are piped to it
    this.stillPipes = keep(new THREE.Group()); R.add(this.stillPipes);
    for (const s of [-1, 1]) add(this.stillPipes, cyl(0.04, 0.04, 1.15, 8), copper, s * 0.22, 2.42, 0.15);
    this.stillPipes.visible = false;
    this.pickable(R, { type: 'still' });
    this.solid(-3.2, -5.85, -1.95, -4.9); this.solid(-3.92, -5.92, -3.18, -5.55); this.solid(1.95, -5.85, 2.65, -5.0, this.chute);
    this.chute.visible = false;
    // the donation box, outside by the door
    const db = this.donation = new THREE.Group(); db.position.set(1.85, 0, 1.05); g.add(db);
    add(db, rbox(0.6, 0.7, 0.5, 0.04), toon(0xffd860), 0, 0.35, 0); add(db, rbox(0.66, 0.06, 0.56, 0.025), M.pink, 0, 0.72, 0);
    add(db, box(0.3, 0.012, 0.04), M.dark, 0, 0.756, 0.1);
    const dt = canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#ffd860'; c.fillRect(0, 0, w, h); c.fillStyle = '#e0607a'; c.font = 'bold 22px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('Donations', w / 2, 26); c.fillText('thank you!', w / 2, 52); });
    add(db, new THREE.PlaneGeometry(0.5, 0.25), toon(0xffffff, { map: dt }), 0, 0.38, 0.252);
    mergeStatic(db);
    this.boxPile = keep(new THREE.Group()); this.boxPile.position.y = 0.75; db.add(this.boxPile);
    this.pickable(db, { type: 'donation' }); this.solid(1.5, 0.75, 2.2, 1.35, db);
    this.buildBeds(); this.buildHelper();
  }

  buildTreatment(g, S) {
    // six extraction chairs, three on each side
    this.machines = [];
    const slots = [[-6.3, -8.4, 1], [6.3, -8.4, -1], [-6.3, -11.2, 1], [6.3, -11.2, -1], [-6.3, -14.0, 1], [6.3, -14.0, -1]];
    slots.forEach(([x, z, f], i) => this.machines.push(this.buildChair(g, x, z, f, i)));
    // four centrifuges down the middle, for things (the first is there from the start)
    this.spinners = [[-2.6, -9.8], [2.6, -9.8], [-2.6, -12.8], [2.6, -12.8]].map(([x, z], i) => this.buildSpinner(g, x, z, i));
    // the test chair, at the back
    const tc = this.testChair = new THREE.Group(); tc.position.set(-2.4, 0.04, -15.0); g.add(tc);
    const ts = new THREE.Group(); tc.add(ts); this.chairModel(ts, toon(0xffd860));
    add(ts, cyl(0.035, 0.035, 1.95, 8), M.chrome, -0.52, 0.975, -0.27); add(ts, cyl(0.15, 0.16, 0.04, 14), M.steelD, -0.52, 0.02, -0.27);
    add(ts, box(0.57, 0.05, 0.05), M.chrome, -0.26, 1.95, -0.27);
    add(ts, cyl(0.012, 0.012, 0.36, 5), M.chrome, 0, 1.77, -0.27);
    add(ts, new THREE.TorusGeometry(0.17, 0.03, 8, 22), M.chrome, 0, 1.58, -0.27).rotation.x = Math.PI / 2;
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; add(ts, sph(0.025, 6, 5), toon(0xffd860), Math.cos(a) * 0.17, 1.6, -0.27 + Math.sin(a) * 0.17); }
    add(ts, cyl(0.02, 0.02, 0.85, 6), M.chrome, 0.5, 0.425, 0.15); add(ts, rbox(0.16, 0.12, 0.1, 0.02), M.white, 0.5, 0.9, 0.15);
    mergeStatic(ts);
    this.testLight = keep(add(tc, sph(0.035, 8, 6), basic(0x7ad87a), 0.5, 0.92, 0.205));
    this.pickable(tc, { type: 'test' }); this.solid(-2.95, -15.6, -1.85, -14.4, tc); tc.visible = false;
    // the old boiler
    const fu = this.furnace = new THREE.Group(); fu.position.set(2.6, 0.04, -15.2); g.add(fu);
    const fs = new THREE.Group(); fu.add(fs);
    add(fs, rbox(1.5, 1.6, 1.1, 0.12), M.iron, 0, 0.8, 0); add(fs, rbox(1.6, 0.12, 1.2, 0.04), M.dark, 0, 0.06, 0);
    add(fs, cyl(0.17, 0.17, 1.42, 12), M.iron, 0.4, 2.29, -0.2); add(fs, cyl(0.21, 0.21, 0.08, 12), M.dark, 0.4, 1.62, -0.2);
    add(fs, rbox(0.82, 0.62, 0.05, 0.03), M.dark, 0, 0.62, 0.55);
    for (let k = 0; k < 6; k++) add(fs, box(0.6, 0.025, 0.02), M.steelD, 0, 0.4 + k * 0.085, 0.585);
    add(fs, cyl(0.1, 0.1, 0.04, 16), M.brass, 0.5, 1.3, 0.56).rotation.x = Math.PI / 2;
    add(fs, cyl(0.08, 0.08, 0.01, 16), toon(0xfff8e8), 0.5, 1.3, 0.582).rotation.x = Math.PI / 2;
    for (const [x, y] of [[-0.68, 1.5], [0.68, 1.5], [-0.68, 0.2], [0.68, 0.2]]) add(fs, sph(0.025, 6, 4), M.steelD, x, y, 0.56);
    mergeStatic(fs);
    this.furnaceMouth = keep(add(fu, box(0.6, 0.45, 0.01), basic(0x2a0a04), 0, 0.62, 0.579));
    this.furnaceLight = new THREE.PointLight(0xff6020, 0, 5, 1.6); this.furnaceLight.position.set(0, 0.7, 1.1); fu.add(this.furnaceLight);
    this.pickable(fu, { type: 'furnace' }); this.solid(1.8, -15.85, 3.4, -14.6, fu); fu.visible = false;
    // a hatch in the floor
    this.hatch = keep(new THREE.Group()); this.hatch.position.set(0, 0.04, -11.5); g.add(this.hatch);
    add(this.hatch, box(1.3, 0.012, 1.3), M.dark, 0, 0.006, 0);
    for (let k = 0; k < 4; k++) add(this.hatch, box(0.28, 0.025, 1.2), M.woodD, -0.45 + k * 0.3, 0.0245, 0);
    add(this.hatch, new THREE.TorusGeometry(0.06, 0.012, 6, 14), M.steelD, 0.3, 0.05, 0).rotation.x = Math.PI / 2;
    this.hatch.visible = false;
    // cabinets with a sink, a wall cupboard, a scale, a trolley, an eye chart
    for (let k = 0; k < 3; k++) { add(S, rbox(0.9, 0.94, 0.55, 0.02), M.white, -6.9 + k * 0.92, 0.51, -15.5); add(S, box(0.4, 0.035, 0.03), M.steelD, -6.9 + k * 0.92, 0.85, -15.215); }
    add(S, box(0.92 * 3 + 0.06, 0.06, 0.62), M.mint, -6.0, 1.01, -15.5);
    add(S, box(0.5, 0.012, 0.36), M.steelD, -6.0, 1.046, -15.5); add(S, cyl(0.014, 0.014, 0.3, 6), M.chrome, -6.0, 1.19, -15.74); add(S, cyl(0.012, 0.012, 0.14, 6), M.chrome, -6.0, 1.33, -15.68).rotation.x = Math.PI / 2;
    add(S, box(1.8, 0.7, 0.02), M.white, -6.0, 2.1, -15.83);
    for (const y of [1.765, 2.435]) add(S, box(1.8, 0.03, 0.32), M.white, -6.0, y, -15.68);
    for (const x of [-6.885, -5.115]) add(S, box(0.03, 0.64, 0.32), M.white, x, 2.1, -15.68);
    add(S, box(1.74, 0.02, 0.28), M.white, -6.0, 2.1, -15.68);
    add(S, box(1.76, 0.62, 0.008), new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.25, depthWrite: false }), -6.0, 2.1, -15.515);
    for (let k = 0; k < 6; k++) add(S, cyl(0.035, 0.035, 0.14, 8), toon([0xffd860, 0x9fd8ff, 0xff8ab0, 0xffffff, 0x9ae8a0, 0xffb070][k]), -6.7 + k * 0.28, 1.85, -15.68);
    for (let k = 0; k < 4; k++) add(S, rbox(0.22, 0.16, 0.16, 0.015), toon([0xf6c4cc, 0xbfe6d6, 0xfff0b0, 0xffffff][k]), -6.6 + k * 0.38, 2.19, -15.7);
    this.solid(-7.85, -15.85, -4.5, -15.2);
    add(S, rbox(0.5, 0.06, 0.4, 0.02), M.white, 6.9, 0.07, -15.45); add(S, cyl(0.03, 0.03, 1.2, 8), M.chrome, 6.9, 0.7, -15.6); add(S, rbox(0.3, 0.2, 0.06, 0.02), M.white, 6.9, 1.34, -15.6);
    this.solid(6.6, -15.85, 7.2, -15.2);
    const ec = canvasTex(128, 180, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#222'; c.textAlign = 'center'; const L = ['E', 'F P', 'T O Z', 'L P E D', 'P E C F D', 'E D F C Z P']; L.forEach((l, i) => { c.font = `bold ${36 - i * 5}px sans-serif`; c.fillText(l, w / 2, 34 + i * 26); }); });
    add(S, box(0.5, 0.7, 0.01), toon(0xffffff, { map: ec }), 0, 1.75, -15.84);
    const tr = new THREE.Group(); tr.position.set(0, 0.04, -8.0); S.add(tr);
    add(tr, rbox(0.7, 0.03, 0.45, 0.01), M.steel, 0, 0.85, 0); add(tr, rbox(0.7, 0.03, 0.45, 0.01), M.steel, 0, 0.35, 0);
    for (const sx of [-0.32, 0.32]) for (const sz of [-0.2, 0.2]) { add(tr, cyl(0.012, 0.012, 0.81, 6), M.steel, sx, 0.445, sz); add(tr, sph(0.025, 6, 4), M.dark, sx, 0.025, sz); }
    for (let k = 0; k < 4; k++) add(tr, cyl(0.025, 0.025, 0.1, 8), toon([0xffd860, 0x9fd8ff, 0xff8ab0, 0xffffff][k]), -0.24 + k * 0.16, 0.915, 0);
    add(tr, box(0.25, 0.008, 0.18), M.paper, 0.1, 0.369, 0.05, 0.3);
    this.solid(-0.4, -8.3, 0.4, -7.7);
    // stains: added as things get worse
    this.gore = keep(new THREE.Group()); g.add(this.gore); this.goreN = 0;
  }

  // a centrifuge: things go in the funnel, spin round under the glass lid, and sparkle drips into the jar at its side (forward is +z)
  buildSpinner(g, x, z, i) {
    const f = x < 0 ? 1 : -1;
    const sg = new THREE.Group(); sg.position.set(x, 0.04, z); sg.rotation.y = f * Math.PI / 2; g.add(sg);
    const S = new THREE.Group(); sg.add(S);
    add(S, rbox(0.86, 0.62, 0.86, 0.08), M.white, 0, 0.39, 0);
    add(S, rbox(0.88, 0.08, 0.88, 0.03), M.mint, 0, 0.5, 0);
    for (const ax of [-0.34, 0.34]) for (const az of [-0.34, 0.34]) add(S, cyl(0.05, 0.06, 0.08, 8), M.steelD, ax, 0.04, az);
    // the drum, under a glass lid
    add(S, cyl(0.38, 0.4, 0.08, 24), M.steelD, 0, 0.74, 0);
    add(S, cyl(0.34, 0.34, 0.01, 24), M.dark, 0, 0.785, 0);
    add(S, new THREE.SphereGeometry(0.35, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2), M.jar, 0, 0.78, 0);
    add(S, new THREE.TorusGeometry(0.36, 0.02, 6, 26), M.pink, 0, 0.785, 0).rotation.x = Math.PI / 2;
    add(S, sph(0.035, 8, 6), M.pink, 0, 1.13, 0);
    // a funnel at the back corner to drop things into
    add(S, cyl(0.05, 0.05, 0.3, 10), M.steelD, -0.3, 0.84, -0.3);
    add(S, cyl(0.17, 0.05, 0.2, 16, true), toon(0xe0b050, { side: THREE.DoubleSide }), -0.3, 1.08, -0.3);
    add(S, new THREE.TorusGeometry(0.17, 0.015, 6, 18), M.brass, -0.3, 1.18, -0.3).rotation.x = Math.PI / 2;
    // the front: a name plate, a light and a dial
    add(S, box(0.4, 0.09, 0.008), toon(0xffffff, { map: spinLabel() }), 0, 0.62, 0.434);
    add(S, rbox(0.62, 0.16, 0.03, 0.01), M.mint, 0, 0.32, 0.43);
    // the jar at its side, with a little pipe from the drum
    add(S, cyl(0.17, 0.19, 0.08, 16), M.steelD, 0.64, 0.04, 0.04);
    add(S, cyl(0.15, 0.15, 0.5, 16, true), M.jar, 0.64, 0.33, 0.04);
    add(S, cyl(0.165, 0.15, 0.05, 16), M.steelD, 0.64, 0.605, 0.04);
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.3; add(S, cyl(0.01, 0.01, 0.5, 5), M.steelD, 0.64 + Math.cos(a) * 0.158, 0.33, 0.04 + Math.sin(a) * 0.158); }
    for (const y of [0.22, 0.44]) add(S, new THREE.TorusGeometry(0.153, 0.006, 4, 22), M.steelD, 0.64, y, 0.04).rotation.x = Math.PI / 2;
    add(S, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.38, 0.72, 0.02), new THREE.Vector3(0.52, 0.8, 0.03), new THREE.Vector3(0.64, 0.74, 0.04), new THREE.Vector3(0.64, 0.63, 0.04)]), 10, 0.02, 6), toon(0xc8e8f0));
    mergeStatic(S);
    const liquid = keep(add(sg, cyl(0.135, 0.135, 1, 16), basic(TIER.sp), 0.64, 0.09, 0.04)); liquid.scale.y = 0.001;
    const lamp = keep(add(sg, sph(0.03, 8, 6), basic(0x9aa0a0), -0.2, 0.32, 0.455));
    const dial = keep(add(sg, cyl(0.045, 0.045, 0.02, 12), M.pink, 0.18, 0.32, 0.452)); dial.rotation.x = Math.PI / 2;
    add(dial, box(0.012, 0.006, 0.038), M.white, 0, 0.012, 0.016);
    // the rotor: a hub and four cups, and whatever is being spun sits in them
    const rotor = keep(new THREE.Group()); rotor.position.set(0, 0.79, 0); sg.add(rotor);
    const RP = new Parts();
    RP.add(cyl(0.05, 0.06, 0.07, 12), 0xc8ccd2, 0, 0.035, 0);
    for (let k = 0; k < 2; k++) RP.add(box(0.5, 0.015, 0.035), 0xc8ccd2, 0, 0.02, 0, 0, k * Math.PI / 2, 0);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; RP.add(cyl(0.065, 0.05, 0.04, 12, true), 0xe0607a, Math.cos(a) * 0.22, 0.03, Math.sin(a) * 0.22); }
    rotor.add(RP.mesh(toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide, rough: 0.4 })));
    const items = new THREE.Group(); rotor.add(items);
    this.pickable(sg, { type: 'spinner', i });
    this.solid(x - 0.47, z + (f > 0 ? -0.8 : -0.45), x + 0.47, z + (f > 0 ? 0.45 : 0.8), sg);
    return { g: sg, S, x, z, f, liquid, lamp, dial, rotor, items, funnel: { x: x - f * 0.3, y: 1.25, z: z + f * 0.3 }, front: { x: x + f * 0.95, z }, spd: 0, shown: null };
  }
  // fill a centrifuge's cups with what's in it
  spinShow(i, kinds) {
    const w = this.spinners[i], sig = kinds.slice(0, 4).join(',');
    if (w.shown === sig) return; w.shown = sig;
    while (w.items.children.length) w.items.remove(w.items.children[0]);
    kinds.slice(0, 4).forEach((k, j) => { const m = itemModel(k, () => ((j * 37 + 11) % 100) / 100); m.scale.setScalar(0.7); const a = j * Math.PI / 2; m.position.set(Math.cos(a) * 0.22, 0.03, Math.sin(a) * 0.22); m.rotation.y = -a; w.items.add(m); });
  }

  // a padded chair with a headrest (forward is +z)
  chairModel(c, vinyl) {
    add(c, cyl(0.26, 0.32, 0.1, 18), M.steelD, 0, 0.05, 0);
    add(c, cyl(0.06, 0.07, 0.4, 12), M.chrome, 0, 0.3, 0);
    add(c, rbox(0.66, 0.14, 0.62, 0.05), vinyl, 0, 0.55, 0);
    const back = add(c, rbox(0.62, 0.72, 0.13, 0.05), vinyl, 0, 0.94, -0.33); back.rotation.x = -0.18;
    const rest = add(c, rbox(0.6, 0.1, 0.52, 0.04), vinyl, 0, 0.42, 0.5); rest.rotation.x = 0.6;
    for (const s of [-1, 1]) { add(c, rbox(0.09, 0.07, 0.5, 0.03), vinyl, s * 0.37, 0.8, 0.02); add(c, cyl(0.018, 0.018, 0.22, 8), M.chrome, s * 0.345, 0.67, 0.18); add(c, cyl(0.018, 0.018, 0.22, 8), M.chrome, s * 0.345, 0.67, -0.14); }
    const head = add(c, rbox(0.28, 0.17, 0.1, 0.04), vinyl, 0, 1.38, -0.45); head.rotation.x = -0.18;
  }
  buildChair(g, x, z, f, i) {
    // f = +1: against the left wall facing +x; -1: against the right wall facing -x
    const st = new THREE.Group(); st.position.set(x, 0.04, z); st.rotation.y = f * Math.PI / 2; g.add(st);
    const S = new THREE.Group(); st.add(S);
    const vinyl = toon(0x7ac4c0); this.chairModel(S, vinyl);
    // the stand and its arm; the dome hangs from the arm on a rod
    add(S, cyl(0.035, 0.035, 1.95, 8), M.chrome, -0.52, 0.975, -0.27); add(S, cyl(0.15, 0.16, 0.04, 14), M.steelD, -0.52, 0.02, -0.27);
    add(S, box(0.57, 0.05, 0.05), M.chrome, -0.26, 1.95, -0.27);
    add(S, sph(0.04, 8, 6), M.chrome, -0.52, 1.95, -0.27);
    const dome = keep(new THREE.Group()); dome.position.set(0, 1.62, -0.27); st.add(dome);
    add(dome, new THREE.SphereGeometry(0.22, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.chrome, 0, 0, 0);
    add(dome, new THREE.TorusGeometry(0.215, 0.024, 6, 22), M.pink, 0, 0, 0).rotation.x = Math.PI / 2;
    const rodG = cyl(0.014, 0.014, 1, 6); rodG.translate(0, 0.5, 0);
    const rod = add(dome, rodG, M.chrome, 0, 0.21, 0);
    const bulbs = [];
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; bulbs.push(add(dome, sph(0.022, 6, 4), basic(0x888888), Math.cos(a) * 0.15, 0.17, Math.sin(a) * 0.15)); }
    // the jar beside it, with a coloured liquid that rises
    const tank = new THREE.Group(); tank.position.set(0.2, 0, -0.98); S.add(tank);
    add(tank, cyl(0.32, 0.36, 0.18, 18), M.steelD, 0, 0.09, 0);
    add(tank, cyl(0.3, 0.3, 1.3, 18, true), M.jar, 0, 0.83, 0);
    add(tank, cyl(0.32, 0.3, 0.12, 18), M.steelD, 0, 1.54, 0);
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; add(tank, cyl(0.013, 0.013, 1.32, 6), M.steelD, Math.cos(a) * 0.312, 0.83, Math.sin(a) * 0.312); }
    for (const y of [0.5, 0.9, 1.3]) add(tank, new THREE.TorusGeometry(0.305, 0.008, 4, 24), M.steelD, 0, y, 0).rotation.x = Math.PI / 2;
    const liquid = keep(add(st, cyl(0.28, 0.28, 1, 18), basic(TIER.sp), 0.2, 0.19, -0.98)); liquid.scale.y = 0.001;
    const bubbles = [];
    for (let k = 0; k < 5; k++) bubbles.push(keep(add(st, sph(0.022, 6, 4), basic(0xffffff, { transparent: true, opacity: 0.7 }), 0.2 + Math.cos(k * 2) * 0.14, 0.3, -0.98 + Math.sin(k * 2) * 0.14)));
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.52, 1.97, -0.3), new THREE.Vector3(-0.35, 2.12, -0.62), new THREE.Vector3(0.1, 1.95, -0.98), new THREE.Vector3(0.2, 1.6, -0.98)]);
    add(S, new THREE.TubeGeometry(curve, 20, 0.024, 6), toon(0xc8e8f0));
    // a little control box on a post, with a light and a dial
    add(S, cyl(0.025, 0.025, 0.8, 8), M.chrome, 0.62, 0.4, -0.7); add(S, cyl(0.12, 0.13, 0.03, 12), M.steelD, 0.62, 0.015, -0.7);
    add(S, rbox(0.3, 0.38, 0.2, 0.03), M.white, 0.62, 0.99, -0.7);
    add(S, box(0.2, 0.06, 0.01), toon(0x3a4a4a), 0.62, 1.08, -0.596);
    const lamp = keep(add(st, sph(0.035, 8, 6), basic(0x444444), 0.62, 1.12, -0.6));
    const dial = keep(add(st, cyl(0.045, 0.045, 0.02, 12), M.pink, 0.62, 0.92, -0.59)); dial.rotation.x = Math.PI / 2;
    add(dial, box(0.012, 0.006, 0.038), M.white, 0, 0.012, 0.016); // a pointer, so you can see it turn
    // straps, for later
    const straps = keep(new THREE.Group()); st.add(straps); straps.visible = false;
    const lm = M.leather;
    for (const s of [-1, 1]) { add(straps, box(0.12, 0.03, 0.09), lm, s * 0.37, 0.845, 0.08); add(straps, box(0.1, 0.035, 0.02), M.brass, s * 0.37, 0.85, 0.13); }
    add(straps, box(0.44, 0.025, 0.08), lm, 0, 0.752, 0.1); for (const s of [-1, 1]) add(straps, box(0.025, 0.14, 0.08), lm, s * 0.22, 0.69, 0.1);
    add(straps, box(0.08, 0.035, 0.03), M.brass, 0, 0.754, 0.14);
    const ls = add(straps, box(0.42, 0.025, 0.07), lm, 0, 0.49, 0.66); ls.rotation.x = 0.6;
    for (const s of [-1, 1]) { const sd = add(straps, box(0.025, 0.12, 0.07), lm, s * 0.21, 0.44, 0.66); sd.rotation.x = 0.6; }
    mergeStatic(S);
    const seatSpot = keep(new THREE.Group()); seatSpot.position.set(0, 0.62, 0.02); st.add(seatSpot);
    this.pickable(st, { type: 'machine', i });
    this.solid(x - 0.55, z - 0.5, x + 0.55, z + 0.5, st);
    this.solid(x - f * 0.98 - 0.36, z - f * 0.2 - 0.36, x - f * 0.98 + 0.36, z - f * 0.2 + 0.36, st);
    this.solid(x - f * 0.7 - 0.15, z - f * 0.62 - 0.15, x - f * 0.7 + 0.15, z - f * 0.62 + 0.15, st);
    this.solid(x - f * 0.27 - 0.1, z + f * 0.52 - 0.1, x - f * 0.27 + 0.1, z + f * 0.52 + 0.1, st);
    return { g: st, x, z, f, liquid, lamp, dial, dome, rod, bulbs, bubbles, seatSpot, straps, vinyl, front: { x: x + f * 1.15, z }, sitY: 0.66, sit: { x: x - f * 0.14, z, yaw: f * Math.PI / 2 }, shown: null };
  }

  // ------------------------------------------------ the town
  buildTown() {
    const g = this.townG = new THREE.Group(); this.scene.add(g);
    const S = new THREE.Group(); g.add(S);
    const P = this.pal;
    // the ground: grass, in patches lighter and darker (vertex colours) under a detailed texture
    g.add(this.ground = groundMesh(toon(0xffffff, { map: speckle('#' + new THREE.Color(P.ground).getHexString(), P.gdots), vertexColors: true, rough: 1, envMapIntensity: 0.6 })));
    const asphalt = toon(0xffffff, { map: asphaltT }), pave = toon(0xe8e4dc, { map: paving }), curb = toon(0xc8c2b8);
    const paveBox = (w, h, d, x, y, z) => add(S, uvw(box(w, h, d), x, y, z, 2, 2), pave, x, y, z);
    add(S, box(124, 0.03, 4), toon(0xffffff, { map: (() => { const t = asphaltT.clone(); t.repeat.set(31, 2); t.needsUpdate = true; return t; })() }), 0, 0.015, 10); this.raise(-32, 8, 32, 12, 0.03);
    const at2 = asphaltT.clone(); at2.repeat.set(1, 8); at2.needsUpdate = true;
    add(S, box(4, 0.03, 34), toon(0xffffff, { map: at2 }), 0, 0.015, 29); this.raise(-2, 12, 2, 46, 0.03);
    for (let x = -60; x < 60; x += 3) if (Math.abs(x + 0.75) > 2.5 && Math.abs(Math.abs(x + 0.75) - 28) > 2.2) add(S, box(1.4, 0.006, 0.15), M.white, x + 0.75, 0.033, 10);
    for (let z = 14; z < 44; z += 3) add(S, box(0.15, 0.006, 1.4), M.white, 0, 0.033, z + 0.75);
    paveBox(64, 0.12, 2, 0, 0.06, 7); this.raise(-32, 6, 32, 8, 0.12);
    add(S, box(64, 0.125, 0.14), curb, 0, 0.0625, 7.95);
    for (const s of [-1, 1]) { paveBox(29, 0.12, 2, s * 16.5, 0.06, 13); add(S, box(29, 0.125, 0.14), curb, s * 16.5, 0.0625, 12.05); this.raise(s < 0 ? -31 : 2, 12, s < 0 ? -2 : 31, 14, 0.12); }
    add(S, box(2, 0.06, 5.83), toon(0xe8dcc8), 0, 0.03, 3.085); this.raise(-1, 0.17, 1, 6, 0.06);
    // houses
    this.houses = [];
    for (const [hx, i] of [[-22, 0], [-12, 1], [8, 2], [18, 3]]) this.houses.push(this.buildHouse(g, S, hx, 18.5, P.house[i], i));
    // trees
    const LF = { map: leafT, rough: 0.78 }, trunk = toon(0x7a5a3a, { map: grain, rough: 0.95 }), leaf = sway(toon(P.leaf, LF), 0.035, 1.5), leaf2 = sway(toon(new THREE.Color(P.leaf).multiplyScalar(0.8).getHex(), LF), 0.035, 1.5);
    const leaf3 = sway(toon(new THREE.Color(P.leaf).lerp(new THREE.Color(0xfff0a0), 0.25).getHex(), LF), 0.035, 1.5);
    this.leafMat = leaf;
    this.blossomMat = sway(toon(0xf6b8cc, LF), 0.035, 1.5); this.blossomMat2 = sway(toon(0xfcd8e2, LF), 0.035, 1.5); this.blossomMat3 = sway(toon(0xee98b4, LF), 0.035, 1.5);
    // a crown of leafy clumps round a few branches
    const crown = (t, mats, h, spread, n, seg) => {
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + rnd(), br = add(t, cyl(0.04, 0.08, 1.0, 5), trunk, Math.cos(a) * 0.28, h - 0.55, Math.sin(a) * 0.28); br.rotation.set(Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75); }
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2 + rnd() * 0.6, rr = k === 0 ? 0 : spread * (0.45 + rnd() * 0.55), y = h + (k === 0 ? 0.35 : (rnd() - 0.35) * 0.9), r = k === 0 ? 0.85 : 0.42 + rnd() * 0.3;
        const c = add(t, blob(r, seg), mats[k % mats.length], Math.cos(a) * rr, y, Math.sin(a) * rr); c.scale.y = 0.85; c.rotation.y = rnd() * 3;
      }
    };
    const tree = (x, z, s = 1, far = false) => {
      const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s); t.rotation.y = rnd() * 6; S.add(t);
      if (P.tree === 'pine') {
        add(t, cyl(0.13, 0.2, 1.2, 7), trunk, 0, 0.6, 0);
        for (let k = 0; k < 3; k++) {
          const R = 1.3 - k * 0.32, y = 1.55 + k * 0.75;
          add(t, new THREE.ConeGeometry(R, 1.5, 9), k % 2 ? leaf2 : leaf, 0, y, 0);
          if (P.snow) { const f = k === 2 ? 0.42 : 0.3; add(t, new THREE.ConeGeometry(R * f + 0.02, 1.5 * f, 9), M.white, 0, y + 0.75 - 1.5 * f / 2 + 0.03, 0); }
        }
      } else if (P.tree === 'blossom') {
        add(t, cyl(0.12, 0.22, 1.8, 8), trunk, 0, 0.9, 0); add(t, cyl(0.22, 0.3, 0.16, 8), trunk, 0, 0.08, 0);
        const pink = rnd() < 0.55;
        crown(t, pink ? [this.blossomMat, this.blossomMat2, this.blossomMat3] : [leaf, leaf2, leaf3], 2.35, 0.8, far ? 7 : 9, 9);
      } else if (P.tree === 'round') {
        add(t, cyl(0.12, 0.22, 1.9, 8), trunk, 0, 0.95, 0); add(t, cyl(0.22, 0.3, 0.16, 8), trunk, 0, 0.08, 0);
        crown(t, [leaf, leaf2, leaf3], 2.45, 0.85, far ? 7 : 9, 9);
      } else {
        add(t, cyl(0.1, 0.18, 2.4, 6), trunk, 0, 1.2, 0);
        for (let k = 0; k < 5; k++) { const br = add(t, cyl(0.025, 0.06, 1.1, 5), trunk, Math.cos(k * 1.3) * 0.3, 1.6 + k * 0.18, Math.sin(k * 1.3) * 0.3); br.rotation.set(Math.sin(k * 1.3) * 0.8, 0, -Math.cos(k * 1.3) * 0.8); }
      }
      this.solid(x - 0.3 * s, z - 0.3 * s, x + 0.3 * s, z + 0.3 * s);
      // (leaves and branches low enough to walk into: they're added to the solids once the town is laid out)
      t.updateMatrixWorld(true);
      const lo = [1e9, 1e9, -1e9, -1e9], v = new THREE.Vector3();
      for (const m of t.children) {
        const pos = m.geometry?.attributes.position; if (!pos) continue;
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); if (v.y > 0.3 && v.y < 1.75) { lo[0] = Math.min(lo[0], v.x); lo[1] = Math.min(lo[1], v.z); lo[2] = Math.max(lo[2], v.x); lo[3] = Math.max(lo[3], v.z); } }
      }
      if (lo[2] - lo[0] > 0.8 * s) this.treeLow.push(lo);
    };
    this.treeLow = [];
    for (const [x, z] of [[-27, 2], [-22, 4.6], [-15, 2.2], [-12, 4.6], [26, 1.6], [12, 1.8], [-29, -6], [-14, -12], [14, -4], [24, -12], [-24, -14], [28, -2], [-12, -3], [20, -7], [-20, -9], [11, -13], [27, -15]]) tree(x, z, 0.9 + rnd() * 0.4);
    for (let k = 0; k < 44; k++) { const x = -29 + rnd() * 58, z = 25 + rnd() * 17; if (Math.abs(x) < 3.5) continue; tree(x, z, 0.8 + rnd() * 0.6, true); }
    // a playground: swings, a slide, a sandpit
    const pg = new THREE.Group(); pg.position.set(20, 0, 3.6); g.add(pg); const pgS = new THREE.Group(); pg.add(pgS);
    for (const s of [-1, 1]) for (const d of [-0.5, 0.5]) { const l = add(pgS, cyl(0.05, 0.05, 2.3, 8), M.pink, s * 1.15, 1.11, d * 0.6); l.rotation.x = -d * 0.5; }
    add(pgS, cyl(0.055, 0.055, 2.42, 8), M.pink, 0, 2.2, 0).rotation.z = Math.PI / 2;
    mergeStatic(pgS);
    this.swings = [];
    for (const s of [-0.5, 0.5]) { const sw = keep(new THREE.Group()); sw.position.set(s, 2.2, 0); pg.add(sw); for (const r of [-0.18, 0.18]) add(sw, cyl(0.008, 0.008, 1.6, 4), M.steelD, r, -0.8, 0); add(sw, rbox(0.45, 0.05, 0.2, 0.02), toon(0xffd860), 0, -1.6, 0); this.swings.push(sw); }
    this.solid(18.7, 3.2, 21.3, 4.0);
    const sl = new THREE.Group(); sl.position.set(25.5, 0, 3.6); S.add(sl);
    for (const sx of [-0.35, 0.35]) for (const sz of [-1.15, -0.45]) add(sl, cyl(0.04, 0.04, 1.6, 6), M.mint, sx, 0.8, sz);
    add(sl, rbox(0.8, 0.08, 0.8, 0.03), toon(0x7ac4c0), 0, 1.6, -0.8);
    for (let k = 0; k < 5; k++) add(sl, cyl(0.02, 0.02, 0.7, 5), M.steelD, 0, 0.3 + k * 0.28, -1.15).rotation.z = Math.PI / 2;
    const ramp = add(sl, rbox(0.6, 0.06, 2.3, 0.03), toon(0xffd860), 0, 0.86, 0.45); ramp.rotation.x = 0.68;
    for (const sx of [-0.31, 0.31]) { const rr = add(sl, box(0.04, 0.12, 2.3), toon(0xffd860), sx, 0.92, 0.45); rr.rotation.x = 0.68; }
    this.solid(25.0, 2.3, 26.0, 4.8);
    add(S, rbox(3.1, 0.15, 2.1, 0.05), toon(0xe0c8a0), 14.5, 0.075, 3.8); add(S, box(2.8, 0.01, 1.8), toon(0xf0dca8), 14.5, 0.152, 3.8);
    add(S, cyl(0.15, 0.2, 0.2, 8), toon(0xff8ab0), 14.0, 0.257, 3.6); add(S, box(0.04, 0.2, 0.04), toon(0x7ac4c0), 15.1, 0.23, 4.0).rotation.z = 0.5;
    this.solid(13.0, 2.8, 16.0, 4.8);
    // a round flower bed on the green, with the town's pride and joy in it
    this.bloom = null;
    if (P.bloom) {
      const bd = keep(new THREE.Group()); bd.position.set(-19, 0, 2.2); g.add(bd);
      const bs = new THREE.Group(); bd.add(bs);
      add(bs, cyl(1.15, 1.2, 0.28, 24), toon(0xd8d0c4), 0, 0.14, 0); add(bs, cyl(1.02, 1.02, 0.02, 24), M.soil, 0, 0.28, 0);
      const sg = new THREE.Group(); sg.position.set(0, 0, 1.25); bs.add(sg);
      add(sg, cyl(0.03, 0.03, 0.8, 6), M.woodD, -0.35, 0.4, 0); add(sg, cyl(0.03, 0.03, 0.8, 6), M.woodD, 0.35, 0.4, 0);
      this.bloomSign = canvasTex(256, 96, () => {});
      add(sg, rbox(0.9, 0.36, 0.04, 0.015), M.white, 0, 0.72, 0); add(sg, box(0.84, 0.3, 0.005), toon(0xffffff, { map: this.bloomSign }), 0, 0.72, 0.022);
      mergeStatic(bs);
      this.bloomMat = sway(toon(0xffffff, { vertexColors: true }), 0.12, 0.3);
      const tp = new Parts();
      for (let ring = 0; ring < 3; ring++) {
        const n = [7, 13, 19][ring], rr = [0.25, 0.55, 0.85][ring];
        for (let k = 0; k < n; k++) {
          const a = k / n * Math.PI * 2 + ring * 0.3, x = Math.cos(a) * rr, z = Math.sin(a) * rr, c = [0xe0304a, 0xffd040, 0xff8ab0, 0xb070e0, 0xffffff, 0xff7a30][(k + ring * 2) % 6];
          tp.add(cyl(0.008, 0.008, 0.3, 4), 0x4a8a3a, x, 0.43, z);
          tp.add(cyl(0.045, 0.028, 0.08, 7), c, x, 0.6, z);
          tp.add(sph(0.03, 5, 3), 0x5aa04a, x + 0.03, 0.36, z, 0, 0, 0.6, 1.6, 0.4, 0.8);
        }
      }
      this.bloomTulips = tp.mesh(this.bloomMat); this.bloomTulips.position.y = 0; bd.add(this.bloomTulips);
      // paper windmills, turning in the breeze
      this.pinwheels = [];
      for (const [px, pz, h, cols] of [[-0.45, -0.3, 1.0, [0xff8ab0, 0xffd860, 0x8ac0ff, 0xb8f0a0]], [0.5, 0.15, 0.85, [0xffd860, 0xe0607a, 0xffffff, 0xb070e0]]]) {
        add(bd, cyl(0.012, 0.012, h, 5), M.white, px, 0.28 + h / 2, pz);
        const pw = new THREE.Group(); pw.position.set(px, 0.28 + h, pz + 0.03); bd.add(pw);
        const P = new Parts();
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.02, Math.cos(a + 0.9) * 0.1, Math.sin(a + 0.9) * 0.1, 0], 3)); tri.computeVertexNormals(); P.add(tri, cols[k], 0, 0, 0); }
        P.add(sph(0.018, 6, 5), 0xffffff, 0, 0, 0.02);
        pw.add(P.mesh(toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }))); this.pinwheels.push(pw);
      }
      this.solid(-20.2, 1.0, -17.8, 3.6);
      this.drawBloomSign(this.townName || '');
      this.bloom = bd;
    }
    this.snowman = null;
    // benches, a hydrant, bins
    this.benches = [];
    for (const x of [-20, -8, 12]) { this.benches.push({ x, z: 5.0, seats: [-0.42, 0.42].map((o) => ({ x: x + o, z: 5.04, yaw: 0, top: 0.48, taken: null, front: { x: x + o, z: 5.7 } })) }); const b = new THREE.Group(); b.position.set(x, 0, 5.0); S.add(b); add(b, rbox(1.6, 0.06, 0.45, 0.02), M.wood, 0, 0.45, 0); add(b, rbox(1.6, 0.36, 0.05, 0.02), M.wood, 0, 0.72, -0.21); for (const s of [-0.7, 0.7]) { add(b, box(0.06, 0.42, 0.06), M.dark, s, 0.21, 0.15); add(b, box(0.06, 0.9, 0.06), M.dark, s, 0.45, -0.18); } this.solid(x - 0.8, 4.75, x + 0.8, 5.25); }
    const hy = new THREE.Group(); hy.position.set(5.6, 0.12, 6.5); S.add(hy); add(hy, cyl(0.12, 0.14, 0.55, 12), toon(0xd83a3a), 0, 0.275, 0); add(hy, sph(0.13, 12, 8), toon(0xd83a3a), 0, 0.55, 0).scale.y = 0.7; for (const s of [-1, 1]) add(hy, cyl(0.05, 0.05, 0.12, 8), toon(0xd83a3a), s * 0.15, 0.38, 0).rotation.z = Math.PI / 2; add(hy, cyl(0.17, 0.17, 0.04, 12), toon(0xd83a3a), 0, 0.02, 0);
    this.solid(5.4, 6.3, 5.8, 6.7);
    for (const [x, z] of [[-5.6, 6.5], [14, 6.5], [-16, 13.6]]) { const bn = new THREE.Group(); bn.position.set(x, 0.12, z); S.add(bn); add(bn, cyl(0.24, 0.2, 0.7, 12), toon(0x5a8a6a), 0, 0.35, 0); add(bn, cyl(0.27, 0.27, 0.06, 12), toon(0x4a7a5a), 0, 0.72, 0); this.solid(x - 0.25, z - 0.25, x + 0.25, z + 0.25); }
    // lamp posts
    this.lamps = [];
    const lampM = toon(0x46545c);
    const poolMat = new THREE.MeshBasicMaterial({ map: softDot, color: 0xffd890, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    for (let x = -28; x <= 28; x += 8) for (const z of [7.9, 12.1]) {
      const lp = new THREE.Group(); lp.position.set(x, 0.12, z); g.add(lp);
      const ls = new THREE.Group(); lp.add(ls);
      const az = z > 10 ? 0.3 : -0.3;
      add(ls, cyl(0.12, 0.14, 0.2, 10), lampM, 0, 0.1, 0);
      add(ls, cyl(0.05, 0.07, 3.3, 8), lampM, 0, 1.75, 0);
      add(ls, box(0.04, 0.04, 0.34), lampM, 0, 3.4, az / 2);
      add(ls, new THREE.ConeGeometry(0.26, 0.2, 10), lampM, 0, 3.52, az);
      add(ls, cyl(0.012, 0.012, 0.08, 4), lampM, 0, 3.4, az);
      mergeStatic(ls);
      const bulb = keep(add(lp, sph(0.12, 10, 8), basic(0xfff0c0), 0, 3.33, az));
      const pool = keep(add(g, new THREE.CircleGeometry(1, 20), poolMat, x, 0.122, z > 10 ? 13 : 7)); pool.rotation.x = -Math.PI / 2; pool.scale.set(2.6, 0.95, 1); pool.visible = false;
      // (a poster on the post faces the pavement, where people walk and stop to read it)
      const flyer = keep(add(lp, new THREE.PlaneGeometry(0.4, 0.55), toon(0xffffff), 0, 1.5, z > 10 ? 0.068 : -0.068, z > 10 ? 0 : Math.PI)); flyer.visible = false;
      this.lamps.push({ lp, bulb, pool, flyer, broken: false });
      this.solid(x - 0.14, z - 0.14, x + 0.14, z + 0.14);
    }
    // fences all round, and the road out of town
    const fm = toon(0xf6efe2);
    const fence = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 1.2), ang = Math.atan2(x1 - x0, z1 - z0);
      for (let k = 0; k <= n; k++) { add(S, box(0.1, 1.0, 0.1), fm, x0 + (x1 - x0) * k / n, 0.5, z0 + (z1 - z0) * k / n); add(S, new THREE.ConeGeometry(0.075, 0.12, 4), fm, x0 + (x1 - x0) * k / n, 1.06, z0 + (z1 - z0) * k / n, Math.PI / 4); }
      for (const y of [0.35, 0.75]) add(S, box(0.04, 0.08, len), fm, (x0 + x1) / 2 + Math.cos(ang) * 0.07, y, (z0 + z1) / 2 - Math.sin(ang) * 0.07, ang);
      this.solid(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1);
    };
    // (the side fences have a gap for the road; cars come and go there, but nobody walks out)
    fence(-31, -17, -31, 7.6); fence(-31, 12.4, -31, 45); fence(31, -17, 31, 7.6); fence(31, 12.4, 31, 45);
    this.solid(-31.15, 7.5, -30.85, 12.5); this.solid(30.85, 7.5, 31.15, 12.5); fence(-31, -17, 31, -17); fence(-31, 45, -2.2, 45); fence(2.2, 45, 31, 45);
    this.townSignTex = canvasTex(256, 128, () => {});
    const sgn = new THREE.Group(); sgn.position.set(3.4, 0, 40); sgn.rotation.y = Math.PI; S.add(sgn);
    add(sgn, cyl(0.04, 0.04, 1.6, 6), M.dark, -0.7, 0.8, 0); add(sgn, cyl(0.04, 0.04, 1.6, 6), M.dark, 0.7, 0.8, 0);
    add(sgn, rbox(1.7, 0.85, 0.05, 0.02), M.white, 0, 1.55, 0); add(sgn, box(1.6, 0.76, 0.01), toon(0xffffff, { map: this.townSignTex }), 0, 1.55, 0.03);
    // (and a welcome on the back, for anyone coming in)
    this.townSignTex2 = canvasTex(256, 128, () => {});
    add(sgn, box(1.6, 0.76, 0.01), toon(0xffffff, { map: this.townSignTex2 }), 0, 1.55, -0.03, Math.PI);
    this.solid(2.6, 39.9, 4.2, 40.1);
    this.exit = [[-1.5, 44.5], [-0.5, 44.5], [0.5, 44.5], [1.5, 44.5]];
    // the moving van, for when it's time to go
    const van = this.van = new THREE.Group(); van.position.set(6, 0.03, 9.6); g.add(van);
    this.solid(6 - 2.62, 9.6 - 1.05, 6 + 3.4, 9.6 + 1.05, van);
    add(van, rbox(4.2, 2.0, 2.0, 0.12), M.white, -0.4, 1.4, 0);
    add(van, rbox(1.5, 1.4, 1.95, 0.15), M.pink, 2.45, 1.1, 0);
    // (glass that takes the light and catches the sky, not a flat colour that glows in the dark)
    const vanGlass = toon(0x4a6478, { rough: 0.1 });
    add(van, box(0.05, 0.6, 1.6), vanGlass, 3.2, 1.45, 0);
    for (const s of [-1, 1]) add(van, box(0.7, 0.5, 0.02), vanGlass, 2.5, 1.45, s * 0.98);
    add(van, rbox(0.15, 0.25, 2.0, 0.04), M.steelD, 3.25, 0.5, 0); add(van, rbox(0.15, 0.25, 2.0, 0.04), M.steelD, -2.55, 0.5, 0);
    for (const s of [-0.7, 0.7]) add(van, sph(0.1, 8, 6), basic(0xfff8d0), 3.22, 0.85, s);
    for (const x of [-1.6, 1.0, 2.5]) for (const s of [-1, 1]) { add(van, cyl(0.37, 0.37, 0.22, 16), M.rubber, x, 0.37, s * 0.92).rotation.x = Math.PI / 2; add(van, cyl(0.18, 0.18, 0.23, 12), M.chrome, x, 0.37, s * 0.92).rotation.x = Math.PI / 2; }
    const vt = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#e0607a'; c.font = 'bold 34px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Happy Movers', w / 2, 34); });
    for (const s of [-1, 1]) add(van, new THREE.PlaneGeometry(2.8, 0.7), toon(0xffffff, { map: vt }), -0.4, 1.5, s * 1.006, s > 0 ? 0 : Math.PI);
    mergeStatic(van);
    this.pickable(van, { type: 'van' }); van.visible = false;
    mergeStatic(S);
    // wildflowers in the grass
    this.flowerMat = sway(toon(0xffffff, { vertexColors: true }), 0.3, 0);
    if (P.bloom || P.name === 'autumn') {
      const fp = new Parts(), n = Math.round((P.bloom ? 900 : 260) * ((typeof window !== 'undefined' && window.__flowerScale) || 1));
      const cols = P.bloom ? [0xffffff, 0xfff2a0, 0xffd040, 0xff8ab0, 0xb8a0ff, 0xf6f0ff, 0xff6a6a, 0x8ac0ff] : [0xd8a050, 0xc87a40, 0xe8d090];
      const grass = (x, z) => !(z > 5.4 && z < 14.4) && !(Math.abs(x) < 2.8 && z > 12) && !(x > -9 && x < 9 && z > -17 && z < 1.8) && !(Math.abs(x) < 1.3 && z < 6.5) && this.free(x, z, 0.12);
      let made = 0;
      for (let tries = 0; made < n && tries < n * 6; tries++) {
        const cx = -30 + rnd() * 60, cz = -16 + rnd() * 60;
        if (!grass(cx, cz)) continue;
        const k = 1 + Math.floor(rnd() * 4), c = cols[Math.floor(rnd() * cols.length)];
        for (let j = 0; j < k && made < n; j++) {
          const x = cx + (rnd() - 0.5) * 0.5, z = cz + (rnd() - 0.5) * 0.5; if (!grass(x, z)) continue;
          const h = 0.1 + rnd() * 0.14;
          fp.add(cyl(0.006, 0.006, h, 3), 0x4a8a3a, x, h / 2, z);
          if (rnd() < 0.3) fp.add(cyl(0.032, 0.02, 0.05, 6), c, x, h + 0.02, z);
          else { fp.add(sph(0.026, 5, 3), c, x, h + 0.01, z, 0, 0, 0, 1.25, 0.45, 1.25); fp.add(sph(0.011, 4, 3), 0xffc020, x, h + 0.022, z); }
          made++;
        }
      }
      // and borders of flowers along the house fronts
      for (const H of this.houses) for (const s2 of [-1, 1]) for (let k = 0; k < 9; k++) {
        const x = H.x + s2 * (1.3 + k * 0.24), z = H.z - 3 - 1.02 + (k % 2) * 0.08, c = cols[(k + H.i) % cols.length];
        fp.add(cyl(0.007, 0.007, 0.3, 3), 0x4a8a3a, x, 0.15, z); fp.add(sph(0.04, 6, 4), c, x, 0.32, z, 0, 0, 0, 1, 0.6, 1);
      }
      if (fp.list.length) S.add(fp.mesh(this.flowerMat));
    }
    // falling snow, in the first town
    if (P.snow || P.bloom) {
      const n = P.bloom ? 520 : 700, pos = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) { pos[k * 3] = (rnd() - 0.5) * 40; pos[k * 3 + 1] = rnd() * 10; pos[k * 3 + 2] = (rnd() - 0.5) * 40; }
      this.fall = P.bloom ? 0.35 : 0.8;
      this.snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ color: P.bloom ? 0xffc8d8 : 0xffffff, size: P.bloom ? 0.06 : 0.07, map: softDot, transparent: true, depthWrite: false }));
      this.snow.frustumCulled = false; g.add(this.snow);
    } else this.snow = null;
    // where things turn up
    this.zones = {
      flower: [[-29, 1, -10, 4.5], [-28, 14.4, -3, 15.3], [3, 14.4, 26, 15.3], [9.5, 1, 13, 4.5], [-29, -15, 29, -1]],
      toy: [[13, 1, 29, 4.6], [-26, 14.4, -3, 15.3], [3, 14.4, 22, 15.3], [-29, 1, -10, 4.5]],
      shroom: [[-29, 24, -3, 43], [3, 24, 29, 43], [-29, -15, -9, -2], [9, -15, 29, -2]],
      musicbox: [[-29, 1, 29, 4.5], [-29, 24, -3, 43], [3, 24, 29, 43]],
    };
    // where townsfolk stroll: a loop along the pavements
    this.walkLoop = [[-28, 7], [-10, 7], [-3, 7], [3, 7], [12, 7], [28, 7], [28, 13], [12, 13], [3, 13], [-3, 13], [-12, 13], [-28, 13]];
  }
  drawBloomSign(name) {
    this.bloomSign?.redraw((c, w, h) => { c.fillStyle = '#fffaf2'; c.fillRect(0, 0, w, h); c.fillStyle = '#4a8a5a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 30px Fredoka, sans-serif'; c.fillText(name || 'Our town', w / 2, 34); c.fillStyle = '#e0607a'; c.font = '600 24px Fredoka, sans-serif'; c.fillText('in Bloom', w / 2, 70); });
  }
  setTownName(name) {
    this.townName = name; this.drawBloomSign(name);
    this.townSignTex?.redraw((c, w, h) => { c.fillStyle = '#fffaf2'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a6a5a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 22px Fredoka, sans-serif'; c.fillText('You are leaving', w / 2, 30); c.font = 'bold 38px Fredoka, sans-serif'; c.fillText(name, w / 2, 70); c.font = '600 20px Fredoka, sans-serif'; c.fillText('Come back soon!', w / 2, 106); });
    this.townSignTex2?.redraw((c, w, h) => { c.fillStyle = '#fffaf2'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a6a5a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 22px Fredoka, sans-serif'; c.fillText('Welcome to', w / 2, 30); c.font = 'bold 38px Fredoka, sans-serif'; c.fillText(name, w / 2, 70); c.fillStyle = '#e0607a'; c.font = '600 18px Fredoka, sans-serif'; c.fillText('Please drive carefully', w / 2, 106); });
  }

  buildHouse(g, S, x, z, color, i) {
    const h = new THREE.Group(); h.position.set(x, 0, z); S.add(h);
    const W = 7, D = 6, Hh = 3.2, front = -D / 2;
    add(h, uvw(box(W, Hh, D), x, Hh / 2, z, 2, 1.6), toon(color, { map: brick }), 0, Hh / 2, 0);
    add(h, box(W + 0.1, 0.25, D + 0.1), toon(0xe8dcd0), 0, 0.125, 0);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 4.95, 2.2, 4, 1), toon([0xb06060, 0x7488b0, 0xa07a60, 0x6a9078][i], { map: shingle })); roof.position.set(0, Hh + 1.11, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(1.06, 1, 0.92); h.add(roof);
    add(h, box(W + 0.3, 0.1, D + 0.3), toon(0xf6efe4), 0, Hh + 0.04, 0);
    if (this.pal.snow) { const sr = new THREE.Mesh(new THREE.CylinderGeometry(0.01 * 0.525, 2.6, 2.2 * 2.6 / 4.95, 4, 1), M.white); sr.position.set(0, Hh + 0.01 + 2.2 * (1 - 2.6 / 4.95) + 0.03 + 1.1 * 2.6 / 4.95, 0); sr.rotation.y = Math.PI / 4; sr.scale.set(1.06, 1, 0.92); h.add(sr); }
    add(h, box(0.6, 1.5, 0.6), toon(0x9a5a4a), 1.8, Hh + 1.35, 0.8); add(h, box(0.7, 0.1, 0.7), toon(0x7a4a3a), 1.8, Hh + 2.12, 0.8);
    // a door with a frame, a step, a path
    const doorway = keep(add(h, box(1.06, 2.06, 0.006), basic(0x2a2220), 0, 1.28, front - 0.004));
    const hinge = keep(new THREE.Group()); hinge.position.set(-0.55, 0, front - 0.04); h.add(hinge);
    add(hinge, box(1.1, 2.1, 0.08), toon([0x6a4a3a, 0xe0607a, 0x3a6a8a, 0x4a7a4a][i]), 0.55, 1.3, 0);
    add(hinge, sph(0.05, 8, 6), M.brass, 0.93, 1.25, -0.07);
    add(h, box(1.3, 0.1, 0.12), M.white, 0, 2.4, front - 0.06); for (const s of [-1, 1]) add(h, box(0.1, 2.1, 0.12), M.white, s * 0.6, 1.35, front - 0.06);
    add(h, rbox(1.6, 0.25, 0.9, 0.03), toon(0xd8d4cc), 0, 0.125, front - 0.45);
    add(h, box(1.2, 0.03, 1.4), toon(0xd8d4cc), 0, 0.015, front - 1.6);
    this.raise(x - 0.6, z + front - 2.3, x + 0.6, z + front - 0.9, 0.03);
    this.raise(x - 0.8, z + front - 0.9, x + 0.8, z + front + 0.4, 0.25);
    // windows, each with its own glass so it can light up
    const windows = [];
    for (const [wx, wy] of [[-2.2, 1.45], [2.2, 1.45], [-2.2, 2.55], [2.2, 2.55]]) {
      const w = add(h, box(1.0, 0.8, 0.04), basic(0x9fc8e8), wx, wy, front - 0.02);
      for (const [ww, hh, dx, dy] of [[1.14, 0.07, 0, 0.435], [1.2, 0.08, 0, -0.44], [0.07, 0.8, 0.535, 0], [0.07, 0.8, -0.535, 0], [0.05, 0.8, 0, 0], [1.0, 0.04, 0, 0]]) add(h, box(ww, hh, 0.07), M.white, wx + dx, wy + dy, front - 0.045);
      // a window box: soil, a row of leafy plants, and little flowers dotted over them
      if (wy < 2) {
        const FM = this.boxFlowerM || (this.boxFlowerM = { leaf: [toon(0x4a8a4a, { rough: 0.7 }), toon(0x5fa05a, { rough: 0.7 })], fl: [0xff8ab0, 0xffd860, 0xb8a0ff, 0xffffff, 0xff6a7a].map((c) => toon(c, { rough: 0.6 })), mid: toon(0xffc040, { rough: 0.6 }) });
        add(h, rbox(1.1, 0.18, 0.22, 0.03), M.pot, wx, wy - 0.57, front - 0.13); add(h, box(1.02, 0.01, 0.15), M.soil, wx, wy - 0.478, front - 0.13);
        for (let k = 0; k < 7; k++) add(h, sph(0.075, 8, 6), FM.leaf[k % 2], wx - 0.42 + k * 0.14, wy - 0.45 + (k % 2) * 0.012, front - 0.13 + ((k * 3) % 2 - 0.5) * 0.04).scale.set(1.25, 0.75, 1);
        for (let k = 0; k < 11; k++) { const fx = wx - 0.45 + k * 0.09, fy = wy - 0.395 + ((k * 5) % 3) * 0.018, fz = front - 0.13 + ((k * 7) % 3 - 1) * 0.05; add(h, sph(0.032, 7, 5), FM.fl[(k + i * 2) % 5], fx, fy, fz).scale.y = 0.6; add(h, sph(0.012, 5, 4), FM.mid, fx, fy + 0.016, fz); }
      }
      const boards = keep(new THREE.Group()); boards.position.set(x + wx, wy, z + front - 0.12); g.add(boards); boards.visible = false;
      for (const [rz, y, dz] of [[0.3, 0.15, 0], [-0.25, -0.15, -0.04]]) { const b = add(boards, box(1.3, 0.16, 0.035), toon(0x8a6a4a), 0, y, dz); b.rotation.z = rz; }
      windows.push({ w, boards });
    }
    // a hedge and a mailbox
    for (const s of [-1, 1]) { add(h, uvw(rbox(1.8, 0.7, 0.6, 0.2), 0, 0, 0, 0.6), this.hedgeM || (this.hedgeM = sway(toon(new THREE.Color(this.pal.leaf).lerp(new THREE.Color(0x3a6a3a), this.pal.name === 'autumn' ? 0.85 : 0.6).getHex(), { map: leafT }), 0.02, 0.2)), s * 2.3, 0.35, front - 0.6); this.solid(x + s * 2.3 - 0.9, z + front - 0.9, x + s * 2.3 + 0.9, z + front - 0.3); }
    const mb = new THREE.Group(); mb.position.set(1.1, 0, front - 2.0); h.add(mb);
    add(mb, cyl(0.04, 0.04, 1.0, 6), M.woodD, 0, 0.5, 0); add(mb, rbox(0.22, 0.24, 0.42, 0.06), toon([0x3a6a8a, 0xe0607a, 0x6a6a6a, 0x4a7a4a][i]), 0, 1.1, 0); add(mb, box(0.02, 0.18, 0.04), toon(0xd83a3a), 0.12, 1.2, 0.1);
    this.solid(x + 0.95, z + front - 2.15, x + 1.25, z + front - 1.85);
    this.solid(x - W / 2, z - D / 2 - 0.15, x + W / 2, z + D / 2);
    return { h, windows, i, x, z, door: { hinge, doorway, open: 0, want: 0 }, front: [x, z + front - 0.55], step: [x, z + front - 1.3], home: 0, garden: [[x - 2.2, z + front - 0.45], [x + 2.2, z + front - 0.45]] };
  }
  // who's home shows in the windows at night
  houseLights() {
    const n = this.night;
    for (const H of this.houses) {
      const lit = n && H.home > 0;
      // (unlit, a window shows the sky it reflects: blue on a fine day, greyer as the weather turns, dim under the gloom)
      const day = this.act >= 3 ? 0x4c4650 : this.act === 2 ? 0x8aa2b4 : 0x9fc8e8;
      H.windows.forEach((w, k) => w.w.material.color.set(w.boards.visible ? 0x2a2a30 : lit && (k < 2 || H.home > 1) ? 0xffd890 : n ? 0x1a2030 : day));
      H.door.doorway.material.color.set(lit ? 0x8a6a40 : 0x2a2220);
    }
  }
  // a portrait of someone, for the files: render their head and shoulders into a picture
  portrait(model, look = 'alive') {
    const R = this.renderer, size = 128;
    if (!this.pScene) {
      this.pScene = new THREE.Scene(); this.pScene.background = new THREE.Color(0xf4ece0);
      this.pScene.add(new THREE.HemisphereLight(0xffffff, 0xb0a090, 1.6)); const d = new THREE.DirectionalLight(0xffffff, 1.2); d.position.set(1, 2, 3); this.pScene.add(d);
      this.pCam = new THREE.PerspectiveCamera(24, 1, 0.1, 10);
      this.pRT = new THREE.WebGLRenderTarget(size, size); this.pRT.texture.colorSpace = THREE.SRGBColorSpace; this.pBuf = new Uint8Array(size * size * 4);
      this.pCanvas = document.createElement('canvas'); this.pCanvas.width = this.pCanvas.height = size;
    }
    this.pScene.background.set(look === 'dead' ? 0xc8c4bc : look === 'pale' ? 0xe4e2dc : 0xf4ece0);
    this.pScene.add(model); model.updateMatrixWorld(true);
    const head = new THREE.Vector3(); model.getObjectByProperty('isSkinnedMesh', true)?.skeleton.bones.find((b) => b.name === 'head')?.getWorldPosition(head);
    const hy = head.y || 1.5;
    this.pCam.position.set(0.25, hy + 0.12, 1.55); this.pCam.lookAt(0, hy + 0.05, 0);
    const prevRT = R.getRenderTarget();
    R.setRenderTarget(this.pRT); R.clear(); R.render(this.pScene, this.pCam);
    R.readRenderTargetPixels(this.pRT, 0, 0, size, size, this.pBuf);
    R.setRenderTarget(prevRT);
    this.pScene.remove(model);
    const c = this.pCanvas.getContext('2d'), img = c.createImageData(size, size);
    for (let y = 0; y < size; y++) img.data.set(this.pBuf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    c.putImageData(img, 0, 0);
    return this.pCanvas.toDataURL('image/png');
  }

  // ------------------------------------------------ sparkles, glints and stains
  buildFx() {
    const N = this.pN = 700;
    this.pPos = new Float32Array(N * 3); this.pCol = new Float32Array(N * 3); this.pVel = new Float32Array(N * 3); this.pLife = new Float32Array(N); this.pNext = 0;
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    for (let i = 0; i < N; i++) this.pPos[i * 3 + 1] = -50;
    this.parts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, map: softDot, transparent: true, depthWrite: false }));
    this.parts.frustumCulled = false; this.scene.add(this.parts);
    const G = 80; this.gPos = new Float32Array(G * 3);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(this.gPos, 3));
    this.glints = new THREE.Points(gg, new THREE.PointsMaterial({ size: 0.28, map: star, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff2c0 }));
    this.glints.frustumCulled = false; this.scene.add(this.glints);
  }
  burst(x, y, z, color, n = 12, speed = 2.4) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.pNext; this.pNext = (this.pNext + 1) % this.pN;
      this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y; this.pPos[i * 3 + 2] = z;
      this.pVel[i * 3] = (Math.random() - 0.5) * speed; this.pVel[i * 3 + 1] = Math.random() * speed; this.pVel[i * 3 + 2] = (Math.random() - 0.5) * speed;
      this.pCol[i * 3] = c.r; this.pCol[i * 3 + 1] = c.g; this.pCol[i * 3 + 2] = c.b; this.pLife[i] = 0.6 + Math.random() * 0.6;
    }
  }
  // a stain on the floor or a wall; each sits a hair above the last, so none flicker
  stain(x, z, s = 1, wallYaw = null, floorY = null) {
    const m = new THREE.Mesh(new THREE.CircleGeometry((0.12 + Math.random() * 0.14) * s, 12), Math.random() < 0.5 ? M.blood : M.bloodW);
    const k = (this.goreN++ % 60) * 0.0004;
    if (wallYaw !== null) { m.position.set(x, 0.25 + Math.random() * 1.8, z); m.rotation.y = wallYaw; m.translateZ(0.032 + k); }
    else { m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * 6; m.scale.y = 0.6 + Math.random() * 0.6; m.position.set(x, (floorY ?? this.groundY(x, z)) + 0.004 + k, z); }
    this.gore.add(m);
    if (this.gore.children.length > 180) { const o = this.gore.children[0]; o.geometry.dispose(); this.gore.remove(o); }
  }

  // ------------------------------------------------ what you're holding
  setHeld(kinds, body, jars = 0) {
    const sig = (body ? 'B' : '') + 'J' + Math.min(3, jars) + kinds.slice(0, 10).join(',');
    if (sig === this.heldSig) return; this.heldSig = sig;
    while (this.held.children.length) this.held.remove(this.held.children[0]);
    // jars of sparkle, carried in the other arm
    if (jars && !body) {
      const jg = new THREE.Group(); jg.position.set(-0.34, -0.29, -0.74); jg.rotation.set(0.35, 0.3, -0.05); jg.scale.setScalar(0.75); this.held.add(jg);
      const P = new Parts();
      for (let k = 0; k < Math.min(3, jars); k++) {
        const x = (k - (Math.min(3, jars) - 1) / 2) * 0.15;
        P.add(cyl(0.066, 0.066, 0.16, 14), TIER.sp, x, 0.0, 0); P.add(cyl(0.074, 0.074, 0.03, 14), 0x8a9098, x, 0.11, 0); P.add(cyl(0.07, 0.07, 0.02, 14), 0x8a9098, x, -0.09, 0);
      }
      jg.add(P.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })));
      for (let k = 0; k < Math.min(3, jars); k++) { const gl = new THREE.Mesh(cyl(0.075, 0.075, 0.2, 14, true), M.jar); gl.position.set((k - (Math.min(3, jars) - 1) / 2) * 0.15, 0.0, 0); jg.add(gl); }
      const hand = new Parts(); hand.add(sph(0.05, 8, 6), 0xf2d2b8, 0, -0.12, 0.06, 0, 0, 0, 1.2, 0.8, 1); jg.add(hand.mesh());
    }
    if (body) {
      const P = new Parts();
      P.add(cap(0.16, 0.55, 4, 10), 0xe8e4dc, 0.18, -0.36, -0.62, 0.15, 0.3, 1.35);
      P.add(sph(0.16, 10, 8), 0xe8e4dc, -0.12, -0.31, -0.68);
      for (const [x, y, z, r] of [[0.1, -0.24, -0.5, 0.05], [0.3, -0.32, -0.5, 0.035], [-0.05, -0.22, -0.55, 0.03]]) P.add(sph(r, 7, 5), 0x7a0a10, x, y, z, 0, 0, 0, 1, 1, 0.3);
      P.add(cap(0.03, 0.2, 3, 6), 0xc8ccc4, 0.44, -0.5, -0.5, 0.2, 0, 0.3);
      P.add(sph(0.035, 6, 5), 0xc8ccc4, 0.47, -0.64, -0.48);
      for (const s of [-1, 1]) P.add(box(0.06, 0.06, 0.4), 0x8a0a10, s * 0.15, -0.26, -0.62, 0, 0, 1.35);
      this.held.add(P.mesh());
    } else if (kinds.length) {
      const b = new THREE.Group(); b.position.set(0.27, -0.33, -0.62); b.rotation.set(0.25, -0.35, 0.05); this.held.add(b);
      const P = new Parts();
      P.add(cyl(0.17, 0.13, 0.15, 14, true), 0xd8a868, 0, 0, 0); P.add(cyl(0.13, 0.13, 0.01, 14), 0xc8985a, 0, -0.072, 0);
      P.add(new THREE.TorusGeometry(0.17, 0.014, 6, 18), 0xe0607a, 0, 0.075, 0, Math.PI / 2);
      P.add(new THREE.TorusGeometry(0.15, 0.012, 6, 16, Math.PI), 0xc8985a, 0, 0.075, 0, 0, Math.PI / 2, 0);
      for (let k = 0; k < 4; k++) P.add(new THREE.TorusGeometry(0.155, 0.006, 4, 18), 0xb8884a, 0, -0.045 + k * 0.03, 0, Math.PI / 2);
      b.add(P.mesh(toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide })));
      kinds.slice(0, 8).forEach((k, i) => { const m = itemModel(k, () => ((i * 37 + 11) % 100) / 100); m.scale.setScalar(0.55); m.position.set(Math.cos(i * 2.3) * 0.07 * (i ? 1 : 0), -0.066 + Math.floor(i / 4) * 0.04, Math.sin(i * 2.3) * 0.07 * (i ? 1 : 0)); m.rotation.y = i; b.add(m); });
      const hand = new Parts(); hand.add(sph(0.05, 8, 6), 0xf2d2b8, 0.0, 0.05, 0.13, 0, 0, 0, 1, 0.8, 1.2); b.add(hand.mesh());
    }
  }

  // ------------------------------------------------ little animations: things popping in, flying about, smoke
  buildAnim() {
    this.anims = []; this.flying = []; this.hp = 0; this.hv = 0; this.sprint = false;
    const N = this.smN = 72;
    this.smPos = new Float32Array(N * 3).fill(-50); this.smSize = new Float32Array(N); this.smA = new Float32Array(N);
    this.smLife = new Float32Array(N); this.smMax = new Float32Array(N); this.smVel = new Float32Array(N * 3); this.smNext = 0; this.smT = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.smPos, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.smSize, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(this.smA, 1));
    this.smMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: softDot }, color: { value: new THREE.Color(0xf6f2ee) }, px: { value: 400 } },
      vertexShader: 'attribute float size; attribute float alpha; varying float vA; uniform float px; void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * px / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 color; varying float vA; void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(color, a); }',
      transparent: true, depthWrite: false,
    });
    this.smoke = new THREE.Points(g, this.smMat); this.smoke.frustumCulled = false; this.scene.add(this.smoke);
  }
  // something appears with a bounce (and a puff of sparkles)
  popIn(o, delay = 0, sparkle = true) {
    if (!o) return;
    if (!o.userData.base) o.userData.base = o.scale.clone();
    o.scale.setScalar(0.001);
    this.anims = this.anims.filter((a) => a.o !== o);
    this.anims.push({ o, t: -delay, dur: 0.65, type: 'pop' });
    if (sparkle) { const v = new THREE.Vector3(); o.getWorldPosition(v); setTimeout(() => this.burst(v.x, v.y + 0.6, v.z, 0xffe080, 18, 2.2), delay * 1000); }
  }
  // a quick squash and stretch, for something that just had something done to it
  squash(o, amt = 0.18) {
    if (!o) return;
    if (!o.userData.base) o.userData.base = o.scale.clone();
    this.anims = this.anims.filter((a) => a.o !== o);
    this.anims.push({ o, t: 0, dur: 0.45, type: 'squash', amt });
  }
  // a thing flies along an arc, from a place (or your hand) to a place (or your hand)
  handPos(v) { const c = this.camera; v.set(0.26, -0.34, -0.6).applyQuaternion(c.quaternion).add(c.position); return v; }
  fly(m, from, to, dur = 0.4, done = null, s1 = 0.35, delay = 0) {
    if (typeof m === 'string') { m = itemModel(m); m.scale.setScalar(0.6); }
    if (!m.parent) this.scene.add(m);
    const f = new THREE.Vector3(), tt = new THREE.Vector3();
    if (from === 'hand') this.handPos(f); else f.copy(from);
    if (delay > 0) m.visible = false;
    this.flying.push({ m, from: f, fromHand: from === 'hand', to, toV: tt, t: -delay, dur, done, s0: m.scale.x, s1: m.scale.x * s1, spin: (Math.random() - 0.5) * 8 });
  }
  // your basket bounces when something lands in it
  kick(v = 1) { this.hv -= v * 3.2; }
  // smoke from the chimneys of houses with someone home
  puff(x, y, z, big = 1) {
    const i = this.smNext = (this.smNext + 1) % this.smN, j = i * 3;
    this.smPos[j] = x + (Math.random() - 0.5) * 0.15; this.smPos[j + 1] = y; this.smPos[j + 2] = z + (Math.random() - 0.5) * 0.15;
    this.smVel[j] = 0.18 + Math.random() * 0.1; this.smVel[j + 1] = 0.45 + Math.random() * 0.2; this.smVel[j + 2] = 0.06;
    this.smLife[i] = this.smMax[i] = 4.5 + Math.random() * 1.5; this.smSize[i] = 0.35 * big;
  }
  updateAnim(dt) {
    const t = this.time;
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i]; a.t += dt;
      const u = Math.max(0, Math.min(1, a.t / a.dur)), b = a.o.userData.base;
      if (a.type === 'pop') { const e = u < 1 ? 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2 : 1; a.o.scale.set(b.x * Math.max(0.001, e), b.y * Math.max(0.001, e), b.z * Math.max(0.001, e)); }
      else if (a.type === 'squash') { const w = Math.sin(u * Math.PI * 2.5) * (1 - u) * a.amt; a.o.scale.set(b.x * (1 + w * 0.6), b.y * (1 - w), b.z * (1 + w * 0.6)); }
      if (u >= 1) { a.o.scale.copy(b); this.anims.splice(i, 1); }
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]; f.t += dt;
      if (f.t < 0) { if (f.fromHand) this.handPos(f.from); continue; }
      f.m.visible = true;
      const u = Math.min(1, f.t / f.dur), e = u * u * (3 - 2 * u);
      if (f.to === 'hand') this.handPos(f.toV); else f.toV.copy(f.to);
      f.m.position.lerpVectors(f.from, f.toV, e); f.m.position.y += Math.sin(u * Math.PI) * 0.45 * Math.min(1, f.from.distanceTo(f.toV));
      f.m.rotation.y += f.spin * dt; f.m.scale.setScalar(f.s0 + (f.s1 - f.s0) * e);
      if (u >= 1) { f.m.parent?.remove(f.m); f.m.traverse((o) => o.geometry?.dispose()); this.flying.splice(i, 1); f.done?.(); }
    }
    // the basket on a spring
    this.hv += (-this.hp * 90 - this.hv * 11) * dt; this.hp += this.hv * dt;
    // chimney smoke
    if ((this.smT -= dt) <= 0) {
      this.smT = 0.3;
      for (const H of this.houses || []) if (H.home > 0 || this.act === 1) this.puff(H.x + 1.8, 5.45, H.z + 0.8, this.act >= 3 ? 1.3 : 1);
    }
    this.smMat.uniforms.color.value.set(this.act >= 3 ? 0x6a605c : this.night ? 0x8a90a0 : 0xf6f2ee);
    for (let i = 0; i < this.smN; i++) {
      if (this.smLife[i] <= 0) { this.smA[i] = 0; continue; }
      this.smLife[i] -= dt; const j = i * 3, u = 1 - this.smLife[i] / this.smMax[i];
      this.smPos[j] += this.smVel[j] * dt; this.smPos[j + 1] += this.smVel[j + 1] * dt; this.smPos[j + 2] += this.smVel[j + 2] * dt;
      this.smSize[i] += dt * 0.32; this.smA[i] = Math.min(1, u * 6) * (1 - u) * 0.55;
    }
    const ga = this.smoke.geometry.attributes; ga.position.needsUpdate = ga.size.needsUpdate = ga.alpha.needsUpdate = true;
    this.smMat.uniforms.px.value = this.renderer.getPixelRatio() * (this.canvas.clientHeight || innerHeight) / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    this.updateBeds(dt);
    for (const pw of this.pinwheels || []) pw.rotation.z -= dt * (3 + Math.sin(t * 0.4) * 2.2 + Math.sin(t * 1.7) * 0.8);
    // a wider view while you hurry
    const fov = this.baseFov + (this.sprint ? 5 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 6); this.camera.updateProjectionMatrix(); }
  }

  // ------------------------------------------------ flower beds out front (they appear when bought)
  buildBeds() {
    this.beds = [];
    const spots = [[-3.75, 3.3], [3.75, 3.3], [-5.45, 3.3], [5.45, 3.3], [-7.15, 3.3], [7.15, 3.3]];
    const woodM = toon(0xc8885a, { map: grain }), trim = toon(0xf6eedc);
    spots.forEach(([x, z], i) => {
      const g = keep(new THREE.Group()); g.position.set(x, this.groundY(x, z), z); this.scene.add(g);
      const base = new THREE.Group(); g.add(base);
      add(base, rbox(1.3, 0.3, 0.72, 0.05), woodM, 0, 0.15, 0);
      for (const s of [-1, 1]) { add(base, rbox(1.38, 0.06, 0.08, 0.02), trim, 0, 0.31, s * 0.35); add(base, rbox(0.08, 0.06, 0.78, 0.02), trim, s * 0.65, 0.31, 0); }
      add(base, box(1.22, 0.03, 0.62), M.soil, 0, 0.3, 0);
      for (let k = 0; k < 9; k++) add(base, sph(0.05, 6, 4), toon(0x4a3224), -0.52 + k * 0.13, 0.315, ((k * 7) % 3 - 1) * 0.16).scale.y = 0.35;
      // a little seed-packet sign on a stick
      add(base, cyl(0.012, 0.012, 0.42, 5), M.woodD, 0.56, 0.42, 0.3);
      const sg = canvasTex(64, 80, (c, w, h) => { c.fillStyle = '#fff6e8'; c.fillRect(0, 0, w, h); c.fillStyle = ['#ff8ab0', '#ffd860', '#b8a0ff'][i % 3]; c.beginPath(); c.arc(32, 34, 18, 0, 7); c.fill(); c.fillStyle = '#ffc040'; c.beginPath(); c.arc(32, 34, 7, 0, 7); c.fill(); c.fillStyle = '#5a9a5a'; c.fillRect(30, 52, 4, 20); });
      add(base, box(0.13, 0.16, 0.01), toon(0xffffff, { map: sg }), 0.56, 0.66, 0.31);
      mergeStatic(base);
      const crop = keep(new THREE.Group()); crop.position.y = 0.31; g.add(crop);
      const mat = toon(0xffffff, { vertexColors: true });
      g.visible = false;
      this.pickable(g, { type: 'bed', i });
      this.beds.push({ g, crop, x, z, mat, kind: '', p: -1, solid: false, ripeT: 0 });
    });
  }
  // show the first n beds; bed i holds {k, p} (a crop and how grown it is) or nothing
  setBeds(n, list, pop = false) {
    let grid = false;
    this.beds.forEach((B, i) => {
      const on = i < n;
      if (on && !B.g.visible && pop) this.popIn(B.g, i * 0.08);
      B.g.visible = on;
      if (on && !B.solid) { B.solid = true; this.solid(B.x - 0.65, B.z - 0.36, B.x + 0.65, B.z + 0.36); grid = true; }
      this.setCrop(B, on ? list[i] : null);
    });
    if (grid) { this.buildGrid(); this.fields = {}; }
  }
  setCrop(B, b) {
    const kind = b ? b.k : '';
    if (kind !== B.kind) {
      while (B.crop.children.length) { const o = B.crop.children[0]; B.crop.remove(o); o.traverse((q) => q.geometry?.dispose()); }
      B.kind = kind; B.slots = [];
      if (kind) for (let k = 0; k < 5; k++) {
        const s = new THREE.Group(); s.position.set(-0.44 + k * 0.22, 0, (k % 2 - 0.5) * 0.22); B.crop.add(s);
        const sp = new Parts(); for (const a of [-0.6, 0.6]) sp.add(sph(0.05, 6, 4), 0x6abf5a, Math.sin(a) * 0.04, 0.05, 0, 0, 0, a, 0.5, 1, 0.3);
        sp.add(cyl(0.006, 0.008, 0.06, 4), 0x5a9a5a, 0, 0.03, 0);
        const sprout = sp.mesh(); s.add(sprout);
        const it = itemModel(kind, () => ((k * 37 + B.x * 13) % 100 + 100) % 100 / 100); it.rotation.y = k * 1.3;
        it.traverse((o) => { if (o.isMesh && o.material.blending !== THREE.AdditiveBlending && !kind.startsWith('g')) o.material = B.mat; });
        s.add(it); B.slots.push({ s, sprout, it });
      }
    }
    B.p = b ? b.p : -1;
    B.mat.color.set(this.act >= 3 ? 0x8a8480 : this.act === 2 ? 0xe0d4d4 : 0xffffff);
  }
  updateBeds(dt) {
    const t = this.time;
    for (const B of this.beds || []) {
      if (!B.g.visible || !B.slots) continue;
      const p = Math.max(0, B.p), ripe = p >= 1;
      B.slots.forEach((S, k) => {
        const sp = Math.min(1, p / 0.25), grow = Math.max(0, Math.min(1, (p - 0.2) / 0.8));
        S.sprout.scale.setScalar(Math.max(0.001, sp * (1 - grow * 0.9)) * 1.4);
        const e = grow * grow * (3 - 2 * grow);
        S.it.scale.setScalar(Math.max(0.001, e * 1.25 * (ripe ? 1 + Math.sin(t * 3 + k) * 0.04 : 1)));
        S.it.rotation.z = Math.sin(t * 1.4 + k * 1.7) * 0.06 * e;
      });
    }
  }

  // ------------------------------------------------ the wind-up helper: a little tin toy that tidies the town
  buildHelper() {
    const g = this.helper = keep(new THREE.Group()); g.visible = false; this.scene.add(g);
    const bodyM = this.helperM = toon(0x7ac4c0), cream = toon(0xf6eedc), red = toon(0xe0607a), dark = toon(0x2e2a30), brass = M.brass;
    const rig = new THREE.Group(); g.add(rig); this.hRig = rig;
    const torso = new THREE.Group(); torso.position.y = 0.2; rig.add(torso); this.hTorso = torso;
    add(torso, rbox(0.34, 0.32, 0.26, 0.06), bodyM, 0, 0.17, 0);
    add(torso, cyl(0.07, 0.07, 0.02, 14), cream, 0, 0.19, 0.131).rotation.x = Math.PI / 2;
    const dial = add(torso, box(0.012, 0.05, 0.005), red, 0, 0.205, 0.143); this.hDial = dial;
    for (const s of [-1, 1]) add(torso, sph(0.018, 6, 5), toon(0xffd860), s * 0.11, 0.28, 0.13);
    const head = new THREE.Group(); head.position.y = 0.34; torso.add(head); this.hHead = head;
    add(head, rbox(0.26, 0.2, 0.22, 0.05), cream, 0, 0.1, 0);
    this.hEyes = [];
    const eyeM = toon(0x2e2a30);
    for (const s of [-1, 1]) { const e = add(head, sph(0.032, 10, 8), eyeM, s * 0.06, 0.11, 0.105); e.scale.z = 0.5; this.hEyes.push(e); add(head, sph(0.009, 5, 4), M.white, s * 0.06 + 0.01, 0.125, 0.122); }
    for (let k = 0; k < 3; k++) add(head, box(0.012, 0.03, 0.01), dark, -0.025 + k * 0.025, 0.045, 0.11);
    add(head, cyl(0.008, 0.008, 0.12, 5), M.steelD, 0, 0.26, 0);
    this.hBall = add(head, sph(0.028, 8, 6), red, 0, 0.33, 0);
    // a key in its back, which turns
    const key = new THREE.Group(); key.position.set(0, 0.18, -0.14); torso.add(key); this.hKey = key;
    add(key, cyl(0.014, 0.014, 0.1, 6), brass, 0, 0, -0.05).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { const l = add(key, new THREE.TorusGeometry(0.04, 0.014, 6, 12), brass, s * 0.045, 0, -0.1); l.rotation.y = Math.PI / 2; l.scale.set(1, 1, 1); }
    // legs and arms
    this.hLegs = [-1, 1].map((s) => { const L = new THREE.Group(); L.position.set(s * 0.08, 0.2, 0); rig.add(L); add(L, cyl(0.03, 0.03, 0.14, 8), M.steelD, 0, -0.08, 0); add(L, rbox(0.08, 0.05, 0.13, 0.02), red, 0, -0.17, 0.02); return L; });
    this.hArms = [-1, 1].map((s) => { const A = new THREE.Group(); A.position.set(s * 0.19, 0.29, 0); torso.add(A); add(A, cyl(0.022, 0.022, 0.16, 6), M.steelD, 0, -0.08, 0.02).rotation.x = 0.6; add(A, sph(0.035, 8, 6), red, 0, -0.14, 0.1); return A; });
    // a little basket held out in front, for what it has found
    const bk = new THREE.Group(); bk.position.set(0, 0.1, 0.2); torso.add(bk); this.hBasket = bk;
    add(bk, cyl(0.11, 0.08, 0.08, 12, true), toon(0xd8a868, { side: THREE.DoubleSide }), 0, 0, 0);
    add(bk, cyl(0.08, 0.08, 0.01, 12), toon(0xc8985a), 0, -0.04, 0);
    this.hLoad = new THREE.Group(); bk.add(this.hLoad);
    const sh = add(g, new THREE.PlaneGeometry(0.6, 0.6), shadowMat, 0, 0.02, 0); sh.rotation.x = -Math.PI / 2;
    this.pickable(g, { type: 'helper' });
    this.hWalk = 0; this.hSpin = 0; this.hLoadSig = '';
  }
  // place and animate the helper; h = {x, z, yaw, speed, carry, boost, hop}
  drawHelper(h, dt) {
    const g = this.helper; if (!g) return;
    g.visible = !!h; if (!h) return;
    const y = this.groundY(h.x, h.z);
    g.position.set(h.x, y, h.z); g.rotation.y = h.yaw;
    const mv = Math.min(1, h.speed / 1.2);
    this.hWalk += dt * (4 + h.speed * 9);
    const w = Math.sin(this.hWalk);
    this.hLegs[0].rotation.x = w * 0.6 * mv; this.hLegs[1].rotation.x = -w * 0.6 * mv;
    this.hArms[0].rotation.x = -w * 0.35 * mv; this.hArms[1].rotation.x = w * 0.35 * mv;
    this.hRig.position.y = Math.abs(Math.cos(this.hWalk)) * 0.025 * mv + (h.hop || 0);
    this.hRig.rotation.z = w * 0.07 * mv;
    this.hTorso.rotation.x = mv * 0.08;
    this.hHead.rotation.y = Math.sin(this.time * 0.9) * 0.35 * (1 - mv); this.hHead.rotation.z = Math.sin(this.time * 1.3) * 0.05;
    this.hSpin += dt * (2 + mv * 5 + (h.boost > 0 ? 18 : 0)); this.hKey.rotation.z = this.hSpin;
    this.hDial.rotation.z = this.hSpin * 0.3;
    this.hBall.position.x = Math.sin(this.time * 6) * 0.01 * (0.4 + mv);
    const grim = this.act >= 3;
    this.helperM.color.set(grim ? 0x7a6a62 : 0x7ac4c0);
    for (const e of this.hEyes) e.material.color.set(grim ? 0xa01020 : 0x2e2a30);
    const sig = h.carry.join(',');
    if (sig !== this.hLoadSig) {
      this.hLoadSig = sig;
      while (this.hLoad.children.length) this.hLoad.remove(this.hLoad.children[0]);
      h.carry.slice(0, 6).forEach((k, i) => { const m = itemModel(k, () => ((i * 41 + 7) % 100) / 100); m.scale.setScalar(0.45); m.position.set(Math.cos(i * 2.4) * 0.04 * (i ? 1 : 0), -0.03 + Math.floor(i / 3) * 0.04, Math.sin(i * 2.4) * 0.04 * (i ? 1 : 0)); this.hLoad.add(m); });
    }
  }
  helperHand(v) { this.hBasket.getWorldPosition(v); return v; }

  // ------------------------------------------------ the walking grid
  buildGrid() {
    this.grid = new Uint8Array(GW * GH);
    const r = 0.3;
    for (const [x0, z0, x1, z1, gate] of this.solids) {
      if (gate && !gate.visible) continue;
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
      let [i, j] = this.cell(x, z);
      if (this.grid[i + j * GW]) { let best = null, bd = 1e9; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH || this.grid[ni + nj * GW]) continue; const dd = a * a + b * b; if (dd < bd) { bd = dd; best = [ni, nj]; } } if (best) [i, j] = best; }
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
    // stood somewhere the map counts as blocked (just up from a chair, say): head for the nearest open square
    if (!best && here < 0) {
      for (let r = 2; r <= 5 && !best; r++) {
        let bdd = 1e9;
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
          const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
          const v = f[ni + nj * GW]; if (v < 0) continue;
          const dd = a * a + b * b + v * 0.05; if (dd < bdd) { bdd = dd; best = this.cellPos(ni, nj); }
        }
      }
    }
    return { here, next: best };
  }

  // ------------------------------------------------ moving you about
  free(x, z, r = 0.3) {
    for (const [x0, z0, x1, z1, gate] of this.solids) if (x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r && (!gate || gate.visible)) return false;
    return x > -30.7 && x < 30.7 && z > -16.7 && z < 44.7 && !this.carAt(x, z, r);
  }
  // a car or the bus on the road here (they move, so they aren't in the solids)
  carAt(x, z, r = 0) {
    if (z < 7.5 || z > 12.5) return null;
    for (const c of this.sc?.cars || []) if (c.on && Math.abs(x - c.x) < c.L / 2 + r && Math.abs(z - c.lane) < c.Wd / 2 + r) return c;
    return null;
  }
  // somebody in the way: you can't walk through people, but you can always step back from them
  personIn(x, z) {
    const p = this.player;
    for (const a of this.agents || []) {
      if (a.gone || a.state === 'follow' || a.state === 'carried' || a.state === 'seated' || a.state === 'body' || (a.g && !a.g.visible)) continue;
      const dx = x - a.x, dz = z - a.z, d2 = dx * dx + dz * dz;
      if (d2 < 0.25 && d2 < (p.x - a.x) ** 2 + (p.z - a.z) ** 2) return a;
    }
    return null;
  }
  move(dt, ix, iy, speed) {
    const p = this.player, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = -fz, rz = fx;
    const mx = (fx * iy + rx * ix) * speed * dt, mz = (fz * iy + rz * ix) * speed * dt;
    if (!mx && !mz) return 0;
    // (if something has ended up on top of you, a car pulling up say, you can always walk out of it)
    const stuck = !this.free(p.x, p.z);
    const ok = (x, z) => (stuck || this.free(x, z)) && !this.personIn(x, z);
    if (ok(p.x + mx, p.z + mz)) { p.x += mx; p.z += mz; } else if (ok(p.x + mx, p.z)) p.x += mx; else if (ok(p.x, p.z + mz)) p.z += mz;
    const m = Math.hypot(mx, mz); p.bob += m * 2.6; return m;
  }
  // a car that has rolled into you nudges you to the side of the road
  carNudge(dt) {
    const p = this.player, c = this.carAt(p.x, p.z, 0.3); if (!c) return;
    for (const side of p.z < c.lane ? [-1, 1] : [1, -1]) {
      const tz = c.lane + side * (c.Wd / 2 + 0.34);
      if (this.free(p.x, tz) || side === (p.z < c.lane ? 1 : -1)) { p.z += (tz - p.z) * Math.min(1, dt * 10); return; }
    }
  }
  inside(x = this.player.x, z = this.player.z) { return x > -8 && x < 8 && z > -16 && z < 0.1; }
  // under a roof: the clinic, its awning, or a house (weather stops here)
  covered(x, y, z) {
    if (y < 3.6 && x > -8.7 && x < 8.7 && z > -16.7 && z < 0.7) return true;
    if (y < 2.95 && x > -1.8 && x < 1.8 && z > 0.1 && z < 1.6) return true;
    if (y < 5.45) for (const { h } of this.houses) if (Math.abs(x - h.position.x) < 3.8 && Math.abs(z - h.position.z) < 3.4) return true;
    return false;
  }

  // ------------------------------------------------ things to pick up
  spawnItem(kind) {
    const zs = this.zones[kind] || this.zones[kind.slice(1)];
    for (let t = 0; t < 14; t++) {
      const [x0, z0, x1, z1] = zs[Math.floor(rnd() * zs.length)], x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (!this.free(x, z, 0.35) || this.inside(x, z) || (x > -8.6 && x < 8.6 && z > -16.6 && z < 1.6) || this.items.some((it) => Math.hypot(it.x - x, it.z - z) < 0.8)) continue;
      const m = itemModel(kind); const y = this.groundY(x, z); m.position.set(x, y, z); m.rotation.y = rnd() * 6; this.townG.add(m);
      const it = { kind, x, z, y, m, ph: rnd() * 6 }; this.items.push(it); return it;
    }
    return null;
  }
  collectNear(r, max) {
    const p = this.player, out = [];
    for (const it of this.items) { if (out.length >= max) break; if (Math.hypot(it.x - p.x, it.z - p.z) < r) out.push(it); }
    for (const it of out) {
      this.items.splice(this.items.indexOf(it), 1); this.burst(it.x, it.y + 0.3, it.z, it.kind === 'shroom' ? 0x9fe8ff : it.kind.startsWith('g') ? 0xffd040 : 0xffe080, 10, 1.6);
      this.fly(it.m, it.m.position.clone(), 'hand', 0.32, () => this.kick(0.6));
    }
    return out;
  }

  // what's under the crosshair (or under a tap); if nothing is, the nearest useful thing roughly in front
  pickAt(reach = 2.6, ndc = null) {
    const vis = this.pickables.filter((o) => { let p = o; while (p) { if (p.visible === false) return false; p = p.parent; } return true; });
    this.camera.updateMatrixWorld();
    const at = ndc ? { x: ndc.x ?? ndc[0], y: ndc.y ?? ndc[1] } : { x: 0, y: 0 };
    if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return null;
    this.raycaster.setFromCamera(at, this.camera); this.raycaster.far = reach + (ndc ? 0.8 : 0);
    for (const h of this.raycaster.intersectObjects(vis, true)) { let o = h.object; while (o && !o.userData.pick) o = o.parent; if (o) return o.userData.pick; }
    if (ndc) return null;
    const cam = this.camera, fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), v = new THREE.Vector3(), cp = new THREE.Vector3(), box3 = new THREE.Box3();
    let best = null, bs = -1;
    for (const o of vis) {
      box3.setFromObject(o); box3.getCenter(v);
      box3.clampPoint(cam.position, cp); const d = cp.distanceTo(cam.position);
      if (d > reach) continue;
      const dot = v.sub(cam.position).normalize().dot(fwd);
      if (dot < (d < 1.2 ? 0.62 : 0.78)) continue; // (something low right in front of you counts too)
      const sc = dot - d * 0.05; if (sc > bs) { bs = sc; best = o.userData.pick; }
    }
    return best;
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
  drawTv() {
    if (!this.tvCanvas) return;
    const c = this.tvCanvas.getContext('2d'), t = this.time, a = this.act;
    if (a >= 3 && Math.floor(t * 0.5) % 4 === 3) {
      const im = c.createImageData(256, 144); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 200; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } c.putImageData(im, 0, 0);
    } else {
      c.fillStyle = a >= 3 ? '#2a0a0e' : a === 2 ? '#e8c8d0' : '#ffe8ee'; c.fillRect(0, 0, 256, 144);
      const bx = 128 + Math.sin(t * 1.3) * 70, by = 66 - Math.abs(Math.sin(t * 2.6)) * 18;
      c.fillStyle = '#ffd860'; c.beginPath(); c.arc(bx, by, 30, 0, 7); c.fill();
      c.fillStyle = '#4a3a30'; c.beginPath(); c.arc(bx - 10, by - 7, 4, 0, 7); c.arc(bx + 10, by - 7, 4, 0, 7); c.fill();
      c.strokeStyle = '#4a3a30'; c.lineWidth = 4; c.beginPath();
      if (a >= 3) { c.fillStyle = '#5a0008'; c.ellipse(bx, by + 10, 16, 8, 0, 0, 7); c.fill(); } else if (a === 2) { c.moveTo(bx - 12, by + 10); c.lineTo(bx + 12, by + 10); c.stroke(); } else { c.arc(bx, by + 2, 14, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke(); }
      c.fillStyle = a >= 3 ? '#e8c8c0' : '#e0607a'; c.font = 'bold 20px Fredoka, sans-serif'; c.textAlign = 'center';
      const msgs = a >= 3 ? ['KEEP STILL', 'IT IS ALMOST OVER', 'WE SEE YOU'] : a === 2 ? ['Volunteers welcome', 'Biscuits provided', 'Please remain seated'] : ['Look on the bright side!', 'Every little bit helps', 'Smile! It\'s free'];
      c.fillText(msgs[Math.floor(t / 4) % msgs.length], 128, 130);
    }
    this.tvTex.needsUpdate = true;
  }

  // night, by the real clock; and gloom, by how far along you are
  setNight(n, act) {
    this.night = n; this.act = act;
    const grim = act >= 3;
    const top = new THREE.Color(this.pal.top), bot = new THREE.Color(this.pal.bot);
    if (act === 2) { top.lerp(new THREE.Color(0x8a8a96), 0.35); bot.lerp(new THREE.Color(0xb8b0b0), 0.35); }
    if (grim) { top.set(0x3a3034); bot.set(0x6a5a58); }
    if (n) { top.set(grim ? 0x050203 : 0x0c1024); bot.set(grim ? 0x1a0c0c : 0x24304c); }
    this.skyMat.uniforms.top.value.copy(top); this.skyMat.uniforms.bot.value.copy(bot);
    this.scene.fog.color.copy(bot);
    this.scene.fog.near = grim ? 14 : 34; this.scene.fog.far = grim ? 52 : 115;
    this.skyMat.uniforms.sunK.value = n ? 0 : grim ? 0.15 : act === 2 ? 0.6 : 1;
    if (this.shadows) this.sun.castShadow = !n;
    if (this.snow && this.pal.bloom) this.snow.material.color.set(grim ? 0x8a8480 : act === 2 ? 0xead0d6 : 0xffc8d8);
    // (with light from the whole sky as well, it needs less flat fill and a stronger sun)
    const SK = 2.4, HK = 0.4;
    this.sun.intensity = (n ? 0.05 : grim ? 0.35 : 0.9) * SK;
    this.hemi.intensity = this.hemiBase = (n ? 0.3 : grim ? 0.5 : 0.85) * HK;
    for (const L of this.lamps) { const on = n && !L.broken; L.pool.visible = on; L.bulb.material.color.set(on ? 0xfff0c0 : L.broken ? 0x3a3a3a : 0xd8d4c8); }
    this.houseLights();
    sceneryNight(this, n, act);
    if (this.scene.environment !== undefined) this.makeEnv();
  }

  update(dt) {
    this.time += dt;
    const p = this.player, t = this.time;
    const gy = this.groundY(p.x, p.z); p.y += (gy - p.y) * Math.min(1, dt * 14);
    this.camera.position.set(p.x, p.y + 1.6 + Math.sin(p.bob) * 0.035, p.z);
    this.camera.rotation.set(p.pitch, p.yaw, this.camera.rotation.z * 0.85);
    this.sky.position.copy(this.camera.position);
    let gi = 0;
    for (const it of this.items) { if (gi >= 80) break; const tw = Math.sin(t * 3 + it.ph); this.gPos[gi * 3] = it.x; this.gPos[gi * 3 + 1] = it.y + 0.5 + tw * 0.05; this.gPos[gi * 3 + 2] = it.z; gi++; if (it.kind === 'flower' || it.kind === 'gflower') it.m.rotation.z = Math.sin(t * 1.5 + it.ph) * 0.05; if (it.kind[0] === 'g') { it.m.rotation.y += 0.016; it.m.position.y = it.y + 0.04 + Math.sin(t * 2.4 + it.ph) * 0.04; } }
    for (const B of this.beds || []) { if (gi >= 80) break; if (B.g.visible && B.p >= 1) { const k = Math.floor(t * 0.7 + B.x) % 5; this.gPos[gi * 3] = B.x - 0.44 + k * 0.22; this.gPos[gi * 3 + 1] = B.g.position.y + 0.75 + Math.sin(t * 3 + B.x) * 0.05; this.gPos[gi * 3 + 2] = B.z; gi++; } }
    this.glints.geometry.setDrawRange(0, gi); this.glints.geometry.attributes.position.needsUpdate = true;
    this.glints.material.size = 0.24 + Math.sin(t * 4) * 0.05;
    for (const sw of this.swings) {
      const u = sw.userData; if (!u.rider) u.amp = Math.max(this.act >= 3 ? 0.6 : 0.12, (u.amp || 0.12) - dt * 0.05);
      u.ph = (u.ph ?? sw.position.x * 3) + dt * 1.6; sw.rotation.x = Math.sin(u.ph) * (u.amp || 0.12);
    }
    for (const H of this.houses) { const d = H.door; d.open += (d.want - d.open) * Math.min(1, dt * 4); d.hinge.rotation.y = d.open * 1.35; }
    if (this.snow) {
      const a = this.snow.geometry.attributes.position;
      for (let k = 0; k < a.count; k++) {
        let x = a.getX(k), y = a.getY(k) - dt * this.fall, z = a.getZ(k);
        if (x - p.x > 20) x -= 40; if (x - p.x < -20) x += 40; if (z - p.z > 20) z -= 40; if (z - p.z < -20) z += 40;
        if (y < 0 || this.covered(x, y, z)) y = 10;
        a.setXYZ(k, x + Math.sin(t * 0.7 + k) * dt * (this.pal.bloom ? 0.5 : 0.2), y, z + Math.cos(t * 0.5 + k) * dt * (this.pal.bloom ? 0.3 : 0));
      }
      a.needsUpdate = true;
    }
    for (let i = 0; i < this.pN; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= dt;
      const j = i * 3; this.pVel[j + 1] -= 9 * dt;
      this.pPos[j] += this.pVel[j] * dt; this.pPos[j + 1] += this.pVel[j + 1] * dt; this.pPos[j + 2] += this.pVel[j + 2] * dt;
      if (this.pPos[j + 1] < 0.06) { this.pPos[j + 1] = 0.06; this.pVel[j] *= 0.3; this.pVel[j + 2] *= 0.3; this.pVel[j + 1] = 0; }
      if (this.pLife[i] <= 0) this.pPos[j + 1] = -50;
    }
    this.parts.geometry.attributes.position.needsUpdate = true; this.parts.geometry.attributes.color.needsUpdate = true;
    let near = Math.hypot(p.x, p.z) < 2.4;
    if (!near) for (const a of this.agents) if (Math.hypot(a.x, a.z) < 2.2 && !(this.doorLocked && a.fleeing)) { near = true; break; }
    for (const d of this.doors) { d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 5); d.g.position.x = d.s * (0.5 + d.open * 0.95); }
    if ((this.tvT = (this.tvT || 0) - dt) <= 0) { this.tvT = 0.1; this.drawTv(); }
    this.updateAnim(dt);
    this.held.position.set(Math.sin(p.bob * 0.5) * 0.014, Math.abs(Math.cos(p.bob * 0.5)) * -0.014 + this.hp * 0.05, 0);
    this.held.rotation.set(this.hp * 0.25, Math.sin(p.bob * 0.5) * 0.02, Math.sin(p.bob * 0.5) * 0.015);
    windU.value += dt;
    updateScenery(this, dt); this.carNudge(dt);
    if (this.shadows) {
      // the sun's shadow box follows you about (in steps, so the edges don't crawl)
      const sx = Math.round(p.x / 3) * 3, sz = Math.round(p.z / 3) * 3;
      this.sun.target.position.set(sx, 0, sz); this.sun.position.set(sx + this.sunDir.x * 40, this.sunDir.y * 40, sz + this.sunDir.z * 40); this.sun.target.updateMatrixWorld();
      if ((this.shT = (this.shT || 0) - dt) <= 0) { this.shT = 2; this.shadowPass(); }
    }
    if (this.bright) { this.hemi.intensity = Math.max(this.hemi.intensity, 1.0); this.scene.fog.near = 400; this.scene.fog.far = 500; }
    if (this.noRender || this.covered2d) return;
    // less light from the sky indoors
    // (indoors the sky only comes in at the windows: less of it, and more plain fill from the lights instead)
    const inside = p.x > -8 && p.x < 8 && p.z < 0.15 && p.z > -16;
    this.inK = (this.inK ?? (inside ? 1 : 0)) + ((inside ? 1 : 0) - (this.inK ?? 0)) * Math.min(1, dt * 3);
    const day = this.hemiBase !== undefined ? this.hemiBase / 0.34 : 1;
    // (what's in your hand is lit like where you're standing: dimmer at dusk and after dark, unless you're indoors under the lights)
    const lk = this.bright ? 1 : Math.max(0.4, day) + ((this.act >= 3 ? 0.8 : 1) - Math.max(0.4, day)) * this.inK;
    this.heldHemi.intensity = 1.4 * lk; this.heldDir.intensity = 0.8 * lk; this.heldScene.environmentIntensity = lk;
    if (this.scene.environment) {
      // (inside, the light all round comes from the room itself: its walls, ceiling and lamps)
      const envT = this.inK > 0.5 && this.envInRT ? this.envInRT.texture : this.envRT?.texture;
      if (envT && this.scene.environment !== envT) this.scene.environment = this.heldScene.environment = envT;
      this.scene.environmentIntensity = 0.52 + (0.2 * day - 0.52) * this.inK;
      if (!this.bright && this.hemiBase !== undefined) { this.hemi.intensity = this.hemiBase * (1 + this.inK * 0.42); this.hemi.groundColor.copy(this.hemiG0 || (this.hemiG0 = this.hemi.groundColor.clone())).lerp(_gc.set(0xe8dccc), this.inK); }
    }
    // on a slower machine, give up the costliest after-effects one by one rather than the frame rate
    if (this.post && !window.__noAdapt) {
      const A = this.adapt || (this.adapt = { t: -6, slow: 0, step: 0 });
      A.t += dt; if (A.t > 0 && dt > 0.026) A.slow += dt;
      if (A.t > 4) {
        if (A.slow / A.t > 0.55 && A.step < 3) { A.step++; if (A.step === 1) this.post.ao.enabled = false; else if (A.step === 2) { this.renderer.setPixelRatio(1); this.resize(); } else this.post.bloom.enabled = false; }
        A.t = 0; A.slow = 0;
      }
    }
    if (this.post) this.post.render(dt);
    else { this.renderer.clear(); this.renderer.render(this.scene, this.camera); }
    if (this.held.children.length) { this.renderer.clearDepth(); this.renderer.render(this.heldScene, this.heldCam); }
  }
}
