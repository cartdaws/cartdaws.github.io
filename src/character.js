// A low-poly character, modelled from a photo, who can wear different outfits.
// Her own look: a mustard ribbed button-front dress, a long brown teddy coat, red square glasses,
// dark hair up in two buns, gold hoops, a septum ring and layered chains.
// The body is sculpted from lathes bent by a few soft bumps; the face is painted on.
// It hangs on a small hierarchy of pivots, so it can pose, idle and walk.
import * as THREE from 'three';

export const COLORS = {
  skin: '#b97f5c',
  blush: 'rgba(196, 84, 72, 0.28)',
  mouth: '#4a1a18',
  button: '#3a2a1a',
  iris: '#3a2216',
  white: '#f6efe8',
  silver: '#d4d6da',
};

export const HAIR_COLORS = {
  dark: ['#221612', '#4f2419'],
  black: ['#121010', '#2a1c1a'],
  auburn: ['#5a2416', '#8a3a22'],
  honey: ['#7a4e24', '#b88446'],
  pink: ['#c8567e', '#ec86aa'],
  lilac: ['#7e68b8', '#ad94dc'],
  blue: ['#2a4a9a', '#4c7cd2'],
  silver: ['#a8a8b0', '#d4d4dc'],
};
export const METALS = { gold: '#e3b955', silver: '#d4d6da', rose: '#e2a088' };

// what she wore in the photo
export const DEFAULT_OUTFIT = {
  dress: 'button', dressColor: '#d49a22', pattern: 'ribbed',
  coat: 'teddy', coatColor: '#7a4a2c',
  hair: 'buns', hairColor: 'dark',
  glasses: 'square', glassesColor: '#d0314c',
  earrings: 'hoops', necklace: 'chains', metal: 'gold',
  shoes: 'flats', shoesColor: '#3a2620',
  hat: 'none', hatColor: '#c0392b',
  lips: '#8c4a44', shadow: 'none',
};

// ---------- materials ----------
const cache = new Map();
const std = (color, o = {}) => {
  const key = color + JSON.stringify(o);
  if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, metalness: 0, ...o }));
  return cache.get(key);
};
const metal = (c) => std(c, { metalness: 0.85, roughness: 0.28, flatShading: false });
const col = (c) => new THREE.Color(c);
const shade = (c, k) => '#' + col(c).multiplyScalar(k).getHexString();
const tint = (c, t, k) => '#' + col(c).lerp(col(t), k).getHexString();
const bright = (c) => { const x = col(c); return 0.3 * x.r + 0.59 * x.g + 0.11 * x.b; };

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------- fabric textures ----------
function fabricTex(color, pattern) {
  const accent = bright(color) > 0.55 ? shade(color, 0.55) : tint(color, '#fff8ee', 0.8);
  const dark = shade(color, 0.82);
  switch (pattern) {
    case 'ribbed':
      return canvasTex(256, 16, (g, w, h) => {
        g.fillStyle = color; g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 8) { g.fillStyle = dark; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,240,200,0.2)'; g.fillRect(x + 4, 0, 1, h); }
      }, [5, 1]);
    case 'dots':
      return canvasTex(64, 64, (g, w) => {
        g.fillStyle = color; g.fillRect(0, 0, w, w); g.fillStyle = accent;
        for (const [x, y] of [[16, 16], [48, 48]]) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); }
      }, [12, 6]);
    case 'stripes':
      return canvasTex(16, 64, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = accent; g.fillRect(0, 0, w, 22); }, [1, 12]);
    case 'gingham':
      return canvasTex(32, 32, (g, w) => {
        g.fillStyle = tint(color, '#ffffff', 0.55); g.fillRect(0, 0, w, w);
        g.globalAlpha = 0.6; g.fillStyle = color; g.fillRect(0, 0, 16, 32); g.fillRect(0, 0, 32, 16);
        g.globalAlpha = 1;
      }, [16, 9]);
    case 'floral':
      return canvasTex(128, 128, (g, w) => {
        g.fillStyle = color; g.fillRect(0, 0, w, w);
        const flower = (x, y, r, c) => {
          g.fillStyle = shade(accent === color ? '#ffffff' : '#4a8a4a', 1); g.beginPath(); g.ellipse(x + r * 1.4, y + r * 0.6, r * 0.9, r * 0.4, 0.5, 0, Math.PI * 2); g.fill();
          g.fillStyle = c;
          for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, r * 0.55, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#f6c84a'; g.beginPath(); g.arc(x, y, r * 0.35, 0, Math.PI * 2); g.fill();
        };
        flower(30, 34, 12, accent); flower(92, 90, 12, accent); flower(96, 26, 7, '#f6a0b8'); flower(28, 100, 7, '#f6a0b8');
      }, [7, 4]);
    default:
      return canvasTex(8, 8, (g, w) => { g.fillStyle = color; g.fillRect(0, 0, w, w); }, [1, 1]);
  }
}
const teddyTex = (c) => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = c; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    const x = rnd() * w, y = rnd() * h, r = 1.5 + rnd() * 2.5;
    g.fillStyle = rnd() < 0.5 ? tint(c, '#ffffff', 0.18) : shade(c, 0.72);
    g.globalAlpha = 0.2 + rnd() * 0.3;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}, [6, 6]);
const denimTex = (c) => canvasTex(64, 64, (g, w) => {
  g.fillStyle = c; g.fillRect(0, 0, w, w);
  g.strokeStyle = tint(c, '#ffffff', 0.25); g.globalAlpha = 0.35; g.lineWidth = 1;
  for (let k = -w; k < w; k += 4) { g.beginPath(); g.moveTo(k, w); g.lineTo(k + w, 0); g.stroke(); }
  g.globalAlpha = 1;
}, [10, 8]);
const knitTex = (c) => canvasTex(64, 32, (g, w, h) => {
  g.fillStyle = c; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) for (let y = 0; y < h; y += 8) {
    g.fillStyle = shade(c, 0.8); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + 8); g.lineTo(x + 8, y); g.lineTo(x + 4, y + 3); g.fill();
  }
}, [12, 8]);

// ---------- geometry helpers ----------
const G = (d, w) => Math.exp(-((d / w) ** 2));
// a smooth curve through [radius, height] points, as a function of height
function profileFn(profile) {
  const pts = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(80);
  return (y) => { for (const v of pts) if (v.y >= y) return v.x; return pts[pts.length - 1].x; };
}
// a lathe through a smooth curve of [radius, height] points, with every vertex then moved by shape(r, y, angle)
// angle 0 faces front (+z), and grows toward +x
function sculpt(profile, rings, segs, shape, phiStart = Math.PI, phiLength = Math.PI * 2) {
  const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
  const geo = new THREE.LatheGeometry(curve.getPoints(rings), segs, phiStart, phiLength);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 1e-5) continue;
    const a = Math.atan2(x, z);
    const [nr, ny] = shape(r, y, a);
    p.setXYZ(i, Math.sin(a) * nr, ny, Math.cos(a) * nr);
  }
  geo.computeVertexNormals();
  return geo;
}
// an ellipse, deeper side to side than front to back
const ellipse = (r, a, depth) => r / Math.sqrt(Math.sin(a) ** 2 + (Math.cos(a) / depth) ** 2);
// lumpy round things (afro, puffs)
function lumpy(r, detail, amt, s) {
  seed = s;
  const geo = new THREE.IcosahedronGeometry(r, detail);
  const p = geo.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    if (!seen.has(k)) seen.set(k, 1 + (rnd() - 0.5) * amt);
    const f = seen.get(k);
    p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
  }
  geo.computeVertexNormals();
  return geo;
}

const DEPTH = 0.78;
// the curves of the body, as extra radius at a height and angle
function curves(y, a, k = 1) {
  const aa = Math.abs(a);
  return k * (
    0.105 * G(y - 1.2, 0.085) * G(aa - 0.42, 0.4) // bust
    + 0.085 * G(y - 0.97, 0.1) * G(a, 0.8) // tummy
    + 0.06 * G(y - 0.8, 0.13) * G(aa - Math.PI, 0.95) // seat
    + 0.02 * G(y - 0.86, 0.1) * G(aa - Math.PI / 2, 0.5) // hips
  );
}
const CHEST = [[0.24, 1.22], [0.265, 1.32], [0.25, 1.38], [0.2, 1.44], [0.12, 1.49], [0.082, 1.53], [0.078, 1.62]];
const chestR = profileFn(CHEST);
const skinAt = (y, a) => (y < 1.45 ? ellipse(chestR(y), a, DEPTH) + curves(y, a, 0.9) : ellipse(chestR(y), a, 0.92));
const BODICE = [[0.278, 1.08], [0.27, 1.15], [0.28, 1.23], [0.275, 1.31], [0.255, 1.37], [0.22, 1.41]];
// the body's own outline, for coats to hang from
const BODY = profileFn([[0.215, 0.45], [0.25, 0.56], [0.285, 0.68], [0.31, 0.8], [0.315, 0.88], [0.3, 0.98], ...BODICE]);

// each dress: its outline from hem up, how its neckline is cut, and its straps
const DRESSES = {
  button: { profile: [[0.215, 0.45], [0.25, 0.56], [0.285, 0.68], [0.31, 0.8], [0.315, 0.88], [0.3, 0.98], ...BODICE], neck: 'scoop', straps: 'wide', buttons: true },
  slip: { profile: [[0.34, 0.27], [0.335, 0.4], [0.327, 0.6], [0.32, 0.8], [0.318, 0.88], [0.302, 0.98], ...BODICE.slice(0, 4), [0.268, 1.345]], neck: 'vee', straps: 'thin', satin: true },
  skater: { profile: [[0.47, 0.56], [0.45, 0.62], [0.4, 0.74], [0.345, 0.88], [0.3, 0.99], ...BODICE], neck: 'scoop', straps: 'wide', belt: true },
  maxi: { profile: [[0.42, 0.09], [0.4, 0.25], [0.37, 0.5], [0.34, 0.72], [0.32, 0.88], [0.302, 0.98], ...BODICE], neck: 'scoop', straps: 'mid' },
  tee: { profile: [[0.335, 0.76], [0.33, 0.84], [0.31, 0.96], ...BODICE.slice(0, 4), [0.258, 1.38], [0.208, 1.44], [0.128, 1.49], [0.092, 1.515]], neck: 'crew', straps: 'none', jeans: true },
};

function mesh(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function pivot(parent, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.name = name; g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function roundRect(s, w, h, r) {
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function heart(s, k) {
  s.moveTo(0, -0.032 * k);
  s.bezierCurveTo(-0.01 * k, -0.02 * k, -0.045 * k, 0.0, -0.042 * k, 0.018 * k);
  s.bezierCurveTo(-0.04 * k, 0.038 * k, -0.012 * k, 0.04 * k, 0, 0.022 * k);
  s.bezierCurveTo(0.012 * k, 0.04 * k, 0.04 * k, 0.038 * k, 0.042 * k, 0.018 * k);
  s.bezierCurveTo(0.045 * k, 0.0, 0.01 * k, -0.02 * k, 0, -0.032 * k);
  return s;
}
function star(s, r, n = 5) {
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return s;
}
const extrude = (shape, depth, bevel = 0.002) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 6 });

// ---------- the painted face ----------
// The head is a sphere whose texture wraps all the way round, with the front (+z) a quarter of the way across.
// Features are placed by angle: ax across (+ toward the viewer's right), ay down, both in radians from the front.
function faceTex(lips, eyeshadow) {
  const W = 1024, H = 512, K = W / (Math.PI * 2);
  return canvasTex(W, H, (g) => {
    const P = (ax, ay) => [W / 4 + ax * K, H / 2 + ay * K];
    g.fillStyle = COLORS.skin; g.fillRect(0, 0, W, H);
    // soft shading under the jaw
    let gr = g.createLinearGradient(0, H / 2 + 0.8 * K, 0, H / 2 + 1.3 * K);
    gr.addColorStop(0, 'rgba(120,70,45,0)'); gr.addColorStop(1, 'rgba(120,70,45,0.18)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // blush
    for (const s of [-1, 1]) {
      const [x, y] = P(s * 0.48, 0.22);
      gr = g.createRadialGradient(x, y, 0, x, y, 34);
      gr.addColorStop(0, COLORS.blush); gr.addColorStop(1, 'rgba(196,84,72,0)');
      g.fillStyle = gr; g.fillRect(x - 40, y - 40, 80, 80);
    }
    // eyes, a little squinted by the smile
    for (const s of [-1, 1]) {
      const [x, y] = P(s * 0.37, -0.08);
      g.save(); g.translate(x, y); g.scale(1.2, 1.2); g.translate(-x, -y);
      if (eyeshadow && eyeshadow !== 'none') {
        const c = col(eyeshadow);
        gr = g.createRadialGradient(x + s * 4, y - 8, 2, x + s * 4, y - 8, 24);
        gr.addColorStop(0, `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},0.85)`); gr.addColorStop(1, `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},0)`);
        g.fillStyle = gr; g.beginPath(); g.ellipse(x + s * 3, y - 7, 24, 13, 0, 0, Math.PI * 2); g.fill();
      }
      const eye = () => {
        g.beginPath();
        g.moveTo(x - 19, y + 2);
        g.bezierCurveTo(x - 10, y - 13, x + 10, y - 13, x + 19, y + 1);
        g.bezierCurveTo(x + 9, y + 7, x - 9, y + 7, x - 19, y + 2);
      };
      g.save();
      eye(); g.fillStyle = COLORS.white; g.fill(); g.clip();
      g.fillStyle = COLORS.iris; g.beginPath(); g.arc(x + s, y - 2, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0e0705'; g.beginPath(); g.arc(x + s, y - 2, 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 3, y - 6, 3, 0, Math.PI * 2); g.fill();
      g.restore();
      // lashes, with a little flick at the outer corner
      g.strokeStyle = '#1a0f0a'; g.lineWidth = 4.5; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      if (s > 0) { g.moveTo(x - 20, y + 2); g.bezierCurveTo(x - 10, y - 14, x + 10, y - 14, x + 20, y + 1); g.lineTo(x + 25, y - 4); }
      else { g.moveTo(x + 20, y + 1); g.bezierCurveTo(x + 10, y - 14, x - 10, y - 14, x - 20, y + 2); g.lineTo(x - 25, y - 3); }
      g.stroke();
      // a crease above, and the smile lifting the cheek below
      g.strokeStyle = 'rgba(90,50,35,0.55)'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(x - 15, y - 15); g.quadraticCurveTo(x, y - 24, x + 16, y - 14); g.stroke();
      g.strokeStyle = 'rgba(90,50,35,0.25)'; g.beginPath(); g.moveTo(x - 12, y + 11); g.quadraticCurveTo(x, y + 7, x + 12, y + 11); g.stroke();
      g.restore();
    }
    // brows: full and arched
    for (const s of [-1, 1]) {
      const [x, y] = P(s * 0.38, -0.4);
      g.fillStyle = '#1e130e';
      g.beginPath();
      g.moveTo(x - s * 26, y + 6);
      g.quadraticCurveTo(x - s * 4, y - 12, x + s * 30, y + 2);
      g.quadraticCurveTo(x - s * 4, y - 4, x - s * 26, y + 12);
      g.fill();
    }
    // nostrils, and the fold from nose to mouth
    for (const s of [-1, 1]) {
      const [x, y] = P(s * 0.07, 0.24);
      g.fillStyle = 'rgba(70,35,25,0.8)'; g.beginPath(); g.ellipse(x, y, 4, 2.5, s * 0.4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(110,60,40,0.14)'; g.lineWidth = 3;
      const [lx, ly] = P(s * 0.17, 0.3);
      g.beginPath(); g.moveTo(lx, ly); g.quadraticCurveTo(lx + s * 12, ly + 18, lx + s * 6, ly + 34); g.stroke();
    }
    // a big open smile
    const [x, y] = P(0, 0.44);
    const mouth = () => {
      g.beginPath();
      g.moveTo(x - 42, y - 8);
      g.bezierCurveTo(x - 18, y - 2, x + 18, y - 2, x + 44, y - 10);
      g.bezierCurveTo(x + 32, y + 26, x - 30, y + 28, x - 42, y - 8);
    };
    mouth(); g.fillStyle = COLORS.mouth; g.fill();
    g.save(); mouth(); g.clip();
    g.fillStyle = COLORS.white; g.fillRect(x - 50, y - 12, 100, 15);
    g.fillStyle = '#b05a5a'; g.beginPath(); g.ellipse(x, y + 22, 26, 10, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    mouth(); g.strokeStyle = lips; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke();
  });
}

// ---------- the character ----------
export function buildCharacter(outfit = DEFAULT_OUTFIT) {
  const O = { ...DEFAULT_OUTFIT, ...outfit };
  seed = 11;
  const root = new THREE.Group();
  root.name = 'Character';
  const J = { root, outfit: O };
  const skin = std(COLORS.skin), skinSmooth = std(COLORS.skin, { flatShading: false });
  const metalC = METALS[O.metal] || METALS.gold;
  const D = DRESSES[O.dress] || DRESSES.button;
  const dressFn = profileFn(D.profile);
  const dressTop = D.neck === 'crew' ? 1.5 : 1.36;
  const dressAt = (y, a = 0) => ellipse(dressFn(y), a, DEPTH) + curves(y, a);
  const bodyAt = (y, a) => Math.max(skinAt(y, a), y < dressTop ? dressAt(y, a) : 0);
  const fabric = fabricTex(O.dressColor, O.pattern);
  const dressMat = new THREE.MeshStandardMaterial({ map: fabric, flatShading: !D.satin, roughness: D.satin ? 0.45 : 0.92, metalness: 0 });
  const jeansMat = new THREE.MeshStandardMaterial({ map: denimTex('#3d5a8a'), flatShading: true, roughness: 0.95 });

  // ---- hips and legs ----
  J.hips = pivot(root, 'hips', 0, 0.86, 0);
  const shoeC = O.shoesColor;
  const leg = (s) => {
    const side = s > 0 ? 'L' : 'R';
    const thigh = pivot(J.hips, 'thigh_' + side, s * 0.115, 0, 0);
    const legMat = D.jeans ? jeansMat : skin, pad = D.jeans ? 0.008 : 0;
    mesh(thigh, sculpt([[0.088, -0.44], [0.108, -0.32], [0.125, -0.15], [0.128, -0.02], [0.1, 0.05]], 8, 10, (r, y, a) => [ellipse(r + pad, a, 0.9), y]), legMat);
    const shin = pivot(thigh, 'shin_' + side, 0, -0.43, 0);
    // a shapely calf
    mesh(shin, sculpt([[0.046, -0.4], [0.052, -0.34], [0.078, -0.21], [0.086, -0.13], [0.082, -0.03], [0.088, 0.03]], 10, 10,
      (r, y, a) => [(D.jeans ? Math.max(r, 0.07) + 0.008 : r) + 0.012 * G(y + 0.16, 0.08) * G(Math.abs(a) - Math.PI, 1), y]), legMat);
    if (D.jeans) mesh(shin, new THREE.TorusGeometry(0.076, 0.012, 5, 12), jeansMat, 0, -0.35, 0, Math.PI / 2);
    const foot = pivot(shin, 'foot_' + side, 0, -0.4, 0);
    const shoe = std(shoeC), sole = std(shade(shoeC, 0.55));
    const half = (seg = 12) => new THREE.SphereGeometry(1, seg, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    if (O.shoes === 'sneakers') {
      mesh(foot, new THREE.CylinderGeometry(1, 1, 1, 14), std('#f4f1ea'), 0, -0.032, 0.045, 0, 0, 0, 0.074, 0.032, 0.145);
      mesh(foot, half(), shoe, 0, -0.018, 0.04, 0, 0, 0, 0.068, 0.07, 0.135);
      mesh(foot, half(), std('#f4f1ea'), 0, -0.018, 0.105, 0, 0, 0, 0.05, 0.032, 0.07);
      for (let k = 0; k < 3; k++) mesh(foot, new THREE.BoxGeometry(0.05, 0.006, 0.008), std('#ffffff'), 0, 0.03 - k * 0.006, 0.03 + k * 0.022, 0.6);
      mesh(foot, new THREE.TorusGeometry(0.05, 0.012, 5, 12), shoe, 0, 0.035, -0.005, Math.PI / 2);
    } else if (O.shoes === 'boots') {
      mesh(shin, sculpt([[0.066, -0.42], [0.072, -0.34], [0.093, -0.21], [0.098, -0.13], [0.095, -0.06]], 8, 12, (r, y, a) => [r, y]), std(shoeC, { roughness: 0.45 }));
      mesh(shin, new THREE.TorusGeometry(0.096, 0.01, 5, 14), sole, 0, -0.06, 0, Math.PI / 2);
      mesh(foot, half(), std(shoeC, { roughness: 0.45 }), 0, -0.03, 0.045, 0, 0, 0, 0.072, 0.075, 0.14);
      mesh(foot, new THREE.CylinderGeometry(1, 1, 1, 12), sole, 0, -0.035, 0.045, 0, 0, 0, 0.073, 0.014, 0.141);
      mesh(foot, new THREE.BoxGeometry(0.06, 0.03, 0.05), sole, 0, -0.03, -0.06);
    } else if (O.shoes === 'heels') {
      mesh(foot, half(), std(shoeC, { roughness: 0.3, flatShading: false }), 0, -0.035, 0.055, 0, 0, 0, 0.058, 0.055, 0.14);
      mesh(foot, half(), skin, 0, -0.012, 0.0, 0, 0, 0, 0.05, 0.035, 0.07);
      mesh(foot, new THREE.CylinderGeometry(0.008, 0.012, 0.05, 6), sole, 0, -0.035, -0.055);
      mesh(foot, new THREE.TorusGeometry(0.052, 0.006, 4, 12), std(shoeC, { roughness: 0.3 }), 0, 0.01, -0.005, Math.PI / 2);
    } else if (O.shoes === 'sandals') {
      mesh(foot, half(), skin, 0, -0.03, 0.045, 0, 0, 0, 0.056, 0.04, 0.125);
      mesh(foot, new THREE.CylinderGeometry(1, 1, 1, 12), std(shade(shoeC, 0.8)), 0, -0.035, 0.045, 0, 0, 0, 0.065, 0.016, 0.14);
      for (const z of [0.09, 0.03]) mesh(foot, new THREE.TorusGeometry(1, 0.12, 4, 12, Math.PI), shoe, 0, -0.03, z, 0, Math.PI / 2, 0, 1, 0.045, 0.06);
      mesh(foot, new THREE.TorusGeometry(0.052, 0.006, 4, 12), shoe, 0, 0.02, -0.005, Math.PI / 2);
    } else {
      // simple flats
      mesh(foot, half(), shoe, 0, -0.035, 0.045, 0, 0, 0, 0.068, 0.06, 0.135);
      mesh(foot, new THREE.CylinderGeometry(1, 1, 1, 12), sole, 0, -0.038, 0.045, 0, 0, 0, 0.069, 0.012, 0.136);
    }
    return { thigh, shin, foot };
  };
  J.L = leg(1);
  J.R = leg(-1);

  // ---- body: built at world height, hung off the torso ----
  J.torso = pivot(J.hips, 'torso', 0, 0.06, 0);
  const body = pivot(J.torso, 'body', 0, -0.92, 0);
  const neckCut = (y, a) => {
    if (D.neck === 'crew' || y < 1.2) return 0;
    if (D.neck === 'vee') return 0.1 * Math.max(0, Math.cos(a)) ** 4 * Math.max(0, (y - 1.2) / 0.145);
    return y > 1.25 ? 0.085 * Math.max(0, Math.cos(a)) ** 2 * ((y - 1.25) / 0.16) : 0;
  };
  mesh(body, sculpt(D.profile, 30, 24, (r, y, a) => [ellipse(r, a, DEPTH) + curves(y, a), y - neckCut(y, a)]), dressMat);
  const hem = D.profile[0];
  mesh(body, sculpt([[hem[0] + 0.003, hem[1] - 0.01], [hem[0] + 0.001, hem[1] + 0.02]], 1, 24, (r, y, a) => [ellipse(r, a, DEPTH) + curves(y, a) + 0.004, y]), std(shade(O.dressColor, 0.85)));
  if (D.buttons) for (let y = hem[1] + 0.07; y < 1.3; y += 0.07) mesh(body, new THREE.SphereGeometry(0.011, 6, 4), std(COLORS.button, { roughness: 0.4 }), 0, y, dressAt(y) + 0.004, 0, 0, 0, 1, 1, 0.5);
  if (D.belt) mesh(body, sculpt([[0.3, 1.0], [0.298, 1.04]], 1, 24, (r, y, a) => [ellipse(dressFn(y), a, DEPTH) + curves(y, a) + 0.006, y]), std(shade(O.dressColor, 0.45), { roughness: 0.4 }));
  if (D.jeans) {
    mesh(body, sculpt([[0.2, 0.6], [0.255, 0.7], [0.292, 0.8], [0.29, 0.86]], 10, 22, (r, y, a) => [ellipse(r, a, DEPTH) + curves(y, a) + 0.004, y]), jeansMat);
  }
  // shoulders and chest above the neckline, and the neck
  mesh(body, sculpt(CHEST, 14, 18, (r, y, a) => [y < 1.45 ? ellipse(r, a, DEPTH) + curves(y, a, 0.9) - 0.004 : ellipse(r, a, 0.92), y]), skinSmooth);
  // straps over the shoulders
  for (const s of [-1, 1]) {
    if (D.straps === 'wide' || D.straps === 'mid') {
      const w = D.straps === 'wide' ? 0.075 : 0.05;
      mesh(body, new THREE.CylinderGeometry(1, 1, 1, 10, 1, false, 0, Math.PI), dressMat, s * 0.19, 1.385, 0.0, Math.PI / 2, 0, s * 0.55, w, 0.2, 0.035);
    } else if (D.straps === 'thin') {
      const pts = [];
      for (let k = 0; k <= 10; k++) { const a = Math.PI * (k / 10) - Math.PI / 2, x = s * 0.15; const z = Math.sin(a) * 0.16, y = 1.33 + Math.cos(a) * 0.12; pts.push(new THREE.Vector3(x, y, z * (a > 0 ? 1.0 : 1.05))); }
      mesh(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.006, 4, false), std(O.dressColor, { roughness: 0.3, flatShading: false }));
    }
  }

  // ---- necklaces: closed loops lying on the skin and clothes ----
  const loop = (drop, back, lift) => {
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 - Math.PI, sag = Math.max(0, Math.cos(a)) ** 1.6;
      const y = back - drop * sag - 0.03 * Math.max(0, Math.cos(a)) * (1 - sag);
      const r = bodyAt(y, a) + lift + 0.004;
      pts.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r));
    }
    return new THREE.CatmullRomCurve3(pts, true);
  };
  const chain = (drop, back, color, thick) => mesh(body, new THREE.TubeGeometry(loop(drop, back, thick), 128, thick, 4, true), metal(color));
  if (O.necklace === 'chains') {
    chain(0.06, 1.535, COLORS.silver, 0.0045);
    chain(0.1, 1.525, metalC, 0.0055);
    chain(0.2, 1.515, COLORS.silver, 0.0065);
    chain(0.32, 1.505, COLORS.silver, 0.009);
  } else if (O.necklace === 'pearls') {
    const c = loop(0.16, 1.52, 0.011), pearl = std('#f6f0e6', { roughness: 0.25, metalness: 0.1, flatShading: false });
    for (let i = 0; i < 60; i++) { const p = c.getPointAt(i / 60); mesh(body, new THREE.SphereGeometry(0.011, 8, 6), pearl, p.x, p.y, p.z); }
  } else if (O.necklace === 'choker') {
    mesh(body, new THREE.TorusGeometry(0.087, 0.011, 6, 24), std('#1c161c', { roughness: 0.6, flatShading: false }), 0, 1.545, 0.004, Math.PI / 2, 0, 0, 1, 0.92, 1);
    mesh(body, new THREE.SphereGeometry(0.011, 8, 6), metal(metalC), 0, 1.53, 0.088);
  } else if (O.necklace === 'pendant') {
    const c = loop(0.2, 1.52, 0.004);
    mesh(body, new THREE.TubeGeometry(c, 96, 0.0035, 4, true), metal(metalC));
    const p = c.getPointAt(0.5);
    mesh(body, extrude(heart(new THREE.Shape(), 0.75), 0.008, 0.003), metal(metalC), p.x, p.y - 0.026, p.z - 0.002);
  }

  // ---- outerwear ----
  const C = O.coat;
  const coatSpec = {
    teddy: { hem: 0.3, gap: 1.55, tex: teddyTex, rough: 1, lapel: [0.13, 0.34], collar: 'fuzzy', sleeve: 0.11 },
    denim: { hem: 0.98, gap: 1.3, tex: denimTex, rough: 0.95, collar: 'flat', sleeve: 0.092, pockets: true },
    cardigan: { hem: 0.62, gap: 1.15, tex: knitTex, rough: 1, sleeve: 0.094, band: true },
    puffer: { hem: 0.95, gap: 0.7, tex: null, rough: 0.35, collar: 'stand', sleeve: 0.12, puffy: true },
  }[C];
  let sleeveMat = null, sleeveR = 0;
  if (coatSpec) {
    const S = coatSpec;
    const outMat = S.tex
      ? new THREE.MeshStandardMaterial({ map: S.tex(O.coatColor), flatShading: true, roughness: S.rough })
      : new THREE.MeshStandardMaterial({ color: O.coatColor, flatShading: false, roughness: S.rough });
    const inMat = new THREE.MeshStandardMaterial({ color: shade(O.coatColor, 0.65), flatShading: true, roughness: 1, side: THREE.BackSide });
    sleeveMat = outMat; sleeveR = S.sleeve;
    // it hangs straight down from the widest point below
    const fits = (yy) => Math.max(BODY(yy), yy >= D.profile[0][1] ? dressFn(yy) : 0);
    const outline = (y) => { let m = fits(y); for (let yy = y; yy <= 1.05; yy += 0.02) m = Math.max(m, fits(yy)); return m + 0.045; };
    const prof = [];
    for (let y = S.hem; y < 1.22; y += 0.08) prof.push([outline(y), y]);
    prof.push([0.33, 1.3], [0.31, 1.39], [0.24, 1.46], [0.14, 1.5]);
    const puff = (y) => (S.puffy ? 0.02 * Math.abs(Math.sin(((y - S.hem) / 0.11) * Math.PI)) : 0);
    const shape = (r, y, a) => [ellipse(r, a, DEPTH + 0.06) + curves(y, a) * (Math.abs(a) > 0.9 ? 0.9 : 1) + puff(y), y];
    const geo = sculpt(prof, S.puffy ? 40 : 24, 22, shape, S.gap / 2, Math.PI * 2 - S.gap);
    mesh(body, geo, outMat);
    mesh(body, geo, inMat);
    const coatR = profileFn(prof);
    for (const s of [-1, 1]) {
      const a = s * S.gap / 2, pts = [];
      for (let y = S.hem; y <= 1.37; y += 0.05) { const [r] = shape(coatR(y), y, a); pts.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)); }
      mesh(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, S.band ? 0.028 : 0.02, 6, false), S.band ? std(tint(O.coatColor, '#ffffff', 0.2)) : outMat);
      if (S.lapel) {
        const [w, h] = S.lapel;
        mesh(body, new THREE.ExtrudeGeometry(roundRect(new THREE.Shape(), w, h, Math.min(w, h) * 0.3), { depth: 0.022, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 3 }), outMat,
          s * (0.2 + (0.13 - w) * 0.3), 1.44 - h / 2 - 0.0, 0.2 + (0.34 - h) * 0.12, -0.22, s * 0.62, s * -0.3);
      }
      if (S.pockets) {
        const pa = a + s * 0.3, [pr] = shape(coatR(1.19), 1.19, pa);
        mesh(body, new THREE.BoxGeometry(0.075, 0.07, 0.012), std(shade(O.coatColor, 0.85)), Math.sin(pa) * (pr + 0.004), 1.19, Math.cos(pa) * (pr + 0.004), -0.1, pa, 0);
        mesh(body, new THREE.SphereGeometry(0.008, 6, 4), metal(METALS.silver), Math.sin(pa) * (pr + 0.012), 1.21, Math.cos(pa) * (pr + 0.012));
      }
      if (S.band) for (let y = 0.72; y < 1.3; y += 0.12) { const [r] = shape(coatR(y), y, a); mesh(body, new THREE.SphereGeometry(0.012, 6, 4), std(shade(O.coatColor, 0.5)), Math.sin(a) * (r + 0.02), y, Math.cos(a) * (r + 0.02)); }
    }
    if (S.collar === 'fuzzy') mesh(body, new THREE.TorusGeometry(0.14, 0.05, 6, 14, Math.PI * 1.25), outMat, 0, 1.47, -0.03, Math.PI / 2 + 0.25, 0, Math.PI * 0.875);
    if (S.collar === 'flat') mesh(body, new THREE.TorusGeometry(0.13, 0.025, 5, 14, Math.PI * 1.3), outMat, 0, 1.48, -0.02, Math.PI / 2 + 0.3, 0, Math.PI * 0.85);
    if (S.collar === 'stand') mesh(body, new THREE.CylinderGeometry(0.115, 0.13, 0.09, 16, 1, true, Math.PI * 0.2, Math.PI * 1.6), std(O.coatColor, { flatShading: false, roughness: 0.35, side: THREE.DoubleSide }), 0, 1.5, -0.01, 0, Math.PI, 0);
  }

  // ---- arms ----
  const arm = (s) => {
    const side = s > 0 ? 'L' : 'R';
    const up = pivot(J.torso, 'upperArm_' + side, s * 0.31, 0.45, -0.01);
    const fore = pivot(up, 'forearm_' + side, 0, -0.3, 0);
    const bumps = (r, y) => r + (coatSpec?.puffy ? 0.015 * Math.abs(Math.sin((y / 0.1) * Math.PI)) : 0);
    if (sleeveMat) {
      const R = sleeveR;
      mesh(up, new THREE.SphereGeometry(R + 0.008, 10, 8), sleeveMat, s * -0.005, -0.02, 0, 0, 0, 0, 1, 1, 0.95);
      mesh(up, sculpt([[R - 0.01, -0.32], [R - 0.002, -0.2], [R + 0.005, -0.08], [R + 0.002, 0.0]], 8, 10, (r, y, a) => [ellipse(bumps(r, y), a, 0.92), y]), sleeveMat);
      mesh(fore, new THREE.SphereGeometry(R - 0.01, 10, 6), sleeveMat);
      mesh(fore, sculpt([[R - 0.002, -0.27], [R - 0.01, -0.2], [R - 0.015, -0.1], [R - 0.012, 0.0]], 8, 10, (r, y, a) => [ellipse(bumps(r, y), a, 0.92), y]), sleeveMat);
      mesh(fore, new THREE.TorusGeometry(R - 0.01, 0.016, 5, 12), std(shade(O.coatColor, 0.7)), 0, -0.265, 0, Math.PI / 2);
    } else {
      // bare arms (with a short sleeve for a tee)
      mesh(up, new THREE.SphereGeometry(0.098, 14, 10), skinSmooth, s * -0.012, -0.035, 0);
      mesh(up, sculpt([[0.07, -0.32], [0.085, -0.22], [0.098, -0.1], [0.098, -0.03]], 8, 12, (r, y, a) => [ellipse(r, a, 0.95), y]), skinSmooth);
      mesh(fore, new THREE.SphereGeometry(0.07, 12, 8), skinSmooth);
      mesh(fore, sculpt([[0.044, -0.26], [0.058, -0.15], [0.069, 0.0]], 6, 12, (r, y, a) => [ellipse(r, a, 0.95), y]), skinSmooth);
      if (D.neck === 'crew') {
        mesh(up, new THREE.SphereGeometry(0.108, 14, 10), dressMat, s * -0.012, -0.035, 0);
        mesh(up, sculpt([[0.104, -0.17], [0.107, -0.08], [0.108, -0.03]], 3, 12, (r, y, a) => [ellipse(r, a, 0.95), y]), dressMat);
      }
    }
    // a rounded hand with a thumb
    const hand = pivot(fore, 'hand_' + side, 0, -0.27, 0);
    mesh(hand, new THREE.CylinderGeometry(0.033, 0.036, 0.05, 8), skinSmooth, 0, 0.0, 0);
    mesh(hand, new THREE.SphereGeometry(1, 10, 8), skinSmooth, 0, -0.06, 0.004, 0, 0, 0, 0.045, 0.07, 0.024);
    mesh(hand, new THREE.CapsuleGeometry(0.013, 0.035, 3, 6), skinSmooth, s * -0.038, -0.06, 0.016, 0.2, 0, s * 0.5);
    return { up, fore, hand };
  };
  J.armL = arm(1);
  J.armR = arm(-1);

  // ---- head ----
  J.neck = pivot(J.torso, 'neck', 0, 0.63, 0);
  J.head = pivot(J.neck, 'head', 0, 0.085, 0.012);
  const H = J.head, HR = 0.15, HS = [0.94, 1.06, 1.0];
  // a round face, fuller in the cheeks and jaw
  const headGeo = new THREE.SphereGeometry(HR, 24, 18);
  {
    const p = headGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const low = Math.max(0, -y / HR);
      x *= 1 + 0.1 * Math.sin(low * Math.PI); // cheeks
      if (z > 0) z *= 1 + 0.06 * Math.sin(low * Math.PI);
      if (y < -0.6 * HR) y = -0.6 * HR + (y + 0.6 * HR) * 0.85; // softer chin
      p.setXYZ(i, x, y, z);
    }
    headGeo.computeVertexNormals();
  }
  mesh(H, headGeo, new THREE.MeshStandardMaterial({ map: faceTex(O.lips, O.shadow), roughness: 0.75 }), 0, 0, 0, 0, 0, 0, ...HS);
  // nose and septum ring
  mesh(H, new THREE.SphereGeometry(1, 10, 8), skinSmooth, 0, -0.03, HR * 0.97, 0, 0, 0, 0.026, 0.022, 0.022);
  mesh(H, new THREE.CylinderGeometry(0.009, 0.016, 0.06, 6), skinSmooth, 0, 0.0, HR * 0.95, -0.35, 0, 0);
  mesh(H, new THREE.TorusGeometry(0.009, 0.0024, 5, 12), metal(COLORS.silver), 0, -0.048, HR * 1.04, 0.1, 0, 0);
  // ears and earrings
  for (const s of [-1, 1]) {
    mesh(H, new THREE.SphereGeometry(1, 8, 6), skinSmooth, s * HR * 0.94, -0.01, -0.005, 0, 0, s * -0.15, 0.014, 0.034, 0.024);
    const ex = s * HR * 0.98;
    if (O.earrings === 'hoops') mesh(H, new THREE.TorusGeometry(0.03, 0.006, 6, 16), metal(metalC), ex, -0.065, 0.0, 0, Math.PI / 2, 0);
    if (O.earrings === 'big') mesh(H, new THREE.TorusGeometry(0.055, 0.005, 6, 24), metal(metalC), ex + s * 0.004, -0.09, 0.0, 0, Math.PI / 2, 0);
    if (O.earrings === 'studs') mesh(H, new THREE.SphereGeometry(0.012, 10, 8), std('#f6f0e6', { roughness: 0.25, flatShading: false }), ex + s * 0.006, -0.035, 0.005);
    if (O.earrings === 'stars') {
      mesh(H, new THREE.CylinderGeometry(0.0018, 0.0018, 0.03, 4), metal(metalC), ex + s * 0.004, -0.05, 0.0);
      mesh(H, extrude(star(new THREE.Shape(), 0.02), 0.005, 0.001), metal(metalC), ex + s * 0.004, -0.08, 0.0, 0, s * 0.5, 0);
    }
  }
  // glasses
  if (O.glasses !== 'none') {
    const frameC = O.glasses === 'shades' && O.glassesColor === DEFAULT_OUTFIT.glassesColor ? '#1c181c' : O.glassesColor;
    const frame = O.glasses === 'round' ? metal(frameC) : std(frameC, { flatShading: false, roughness: 0.35 });
    const lensMat = O.glasses === 'shades' ? new THREE.MeshStandardMaterial({ color: '#16141c', transparent: true, opacity: 0.88, roughness: 0.08, metalness: 0.5 })
      : O.glasses === 'hearts' ? new THREE.MeshStandardMaterial({ color: '#ff6a9a', transparent: true, opacity: 0.55, roughness: 0.1 })
        : new THREE.MeshStandardMaterial({ color: '#e8f2f6', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.3 });
    let ringGeo, lensGeo;
    if (O.glasses === 'round') {
      ringGeo = new THREE.TorusGeometry(0.038, 0.0042, 6, 24);
      lensGeo = new THREE.CircleGeometry(0.037, 20);
    } else if (O.glasses === 'hearts') {
      const ring = heart(new THREE.Shape(), 1.15); ring.holes.push(heart(new THREE.Path(), 0.82));
      ringGeo = extrude(ring, 0.008); lensGeo = new THREE.ShapeGeometry(heart(new THREE.Shape(), 0.85), 6);
    } else {
      const w = O.glasses === 'cateye' ? 0.086 : 0.088, h = O.glasses === 'cateye' ? 0.06 : 0.074, t = 0.011;
      const ring = roundRect(new THREE.Shape(), w, h, 0.018);
      ring.holes.push(roundRect(new THREE.Path(), w - 2 * t, h - 2 * t, 0.01));
      ringGeo = extrude(ring, 0.008);
      lensGeo = new THREE.ShapeGeometry(roundRect(new THREE.Shape(), w - 2 * t + (O.glasses === 'shades' ? 0.006 : 0), h - 2 * t + (O.glasses === 'shades' ? 0.006 : 0), 0.01), 4);
    }
    const y = 0.012, z = HR * 1.02;
    for (const s of [-1, 1]) {
      const g = pivot(H, 'lens', s * 0.053, y, z - 0.004);
      g.rotation.y = s * 0.16;
      mesh(g, ringGeo, frame, 0, 0, O.glasses === 'round' ? 0 : -0.004);
      mesh(g, lensGeo, lensMat, 0, 0, 0.001);
      if (O.glasses === 'cateye') {
        const wing = new THREE.Shape(); wing.moveTo(0, 0); wing.lineTo(s * 0.026, 0.026); wing.lineTo(s * 0.004, 0.02); wing.lineTo(0, 0);
        mesh(g, extrude(wing, 0.008), frame, s * 0.03, 0.012, -0.004);
      }
      mesh(H, new THREE.BoxGeometry(0.008, 0.009, 0.13), frame, s * 0.133, y + 0.02, z - 0.075, 0, s * 0.06, 0);
    }
    mesh(H, new THREE.CylinderGeometry(0.005, 0.005, 0.024, 6), frame, 0, y + 0.02, z + 0.008, 0, 0, Math.PI / 2);
  }

  // ---- hair ----
  const [hairC, accentC] = HAIR_COLORS[O.hairColor] || HAIR_COLORS.dark;
  const hair = std(hairC, { roughness: 0.6, side: THREE.DoubleSide, flatShading: false });
  const accent = std(accentC, { roughness: 0.65, flatShading: false });
  const hatted = O.hat === 'beanie' || O.hat === 'sunhat' || O.hat === 'beret';
  // pulled back off the face, with a little volume at the back
  mesh(H, new THREE.SphereGeometry(HR * 1.05, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.004, -0.004, -0.6, 0, 0, HS[0] * 1.01, HS[1], HS[2]);
  mesh(H, new THREE.SphereGeometry(HR * 0.96, 16, 10), hair, 0, 0.03, -0.03, 0, 0, 0, 1.0, 1.02, 0.98);
  const lines = std(tint(hairC, '#ffffff', 0.12), { roughness: 0.5 });
  for (const x of [-0.06, -0.02, 0.02, 0.06]) {
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, el = 0.64 + t * 0.75, az = x * 4 * (1 - t * 0.5), rr = HR * 1.07;
      pts.push(new THREE.Vector3(Math.sin(az) * Math.cos(el) * rr * HS[0], Math.sin(el) * rr * HS[1], Math.cos(az) * Math.cos(el) * rr));
    }
    mesh(H, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0025, 3, false), lines);
  }
  let top = HR * HS[1];
  if (O.hair === 'buns' && !hatted) {
    for (const s of [-1, 1]) {
      const b = pivot(H, 'bun', s * 0.07, HR * HS[1] * 0.98, -0.035);
      b.rotation.z = s * -0.35;
      mesh(b, new THREE.SphereGeometry(0.058, 12, 8), accent, 0, 0.03, 0, 0, 0, 0, 1, 0.82, 1);
      mesh(b, new THREE.TorusGeometry(0.042, 0.017, 6, 12), accent, 0, 0.012, 0, Math.PI / 2, 0, 0);
      mesh(b, new THREE.TorusGeometry(0.03, 0.013, 6, 12), std(tint(accentC, '#ffffff', 0.1), { roughness: 0.6 }), 0, 0.058, 0, Math.PI / 2, 0, 0.6);
    }
  } else if (O.hair === 'puff' && !hatted) {
    mesh(H, lumpy(0.1, 3, 0.1, 5), std(accentC, { roughness: 1 }), 0, HR * HS[1] + 0.04, -0.05, 0, 0, 0, 1.1, 0.9, 1);
    mesh(H, new THREE.TorusGeometry(0.05, 0.01, 5, 14), std(O.hatColor, { roughness: 0.5 }), 0, HR * HS[1] - 0.01, -0.05, Math.PI / 2 - 0.3, 0, 0);
    top += 0.12;
  } else if (O.hair === 'ponytail') {
    const tie = new THREE.Vector3(0, 0.12, -0.12);
    mesh(H, new THREE.TorusGeometry(0.03, 0.01, 5, 12), std(O.hatColor, { roughness: 0.5 }), tie.x, tie.y, tie.z, 0.9, 0, 0);
    const c = new THREE.CatmullRomCurve3([tie, new THREE.Vector3(0, 0.14, -0.2), new THREE.Vector3(0, 0.02, -0.24), new THREE.Vector3(0, -0.14, -0.22), new THREE.Vector3(0, -0.26, -0.2)]);
    for (let i = 0; i <= 14; i++) { const t = i / 14, p = c.getPointAt(t), r = 0.045 * (1 - t * 0.7) + 0.01 * Math.sin(t * Math.PI); mesh(H, new THREE.SphereGeometry(r, 10, 8), accent, p.x, p.y, p.z); }
  } else if (O.hair === 'curls') {
    seed = 77;
    for (let i = 0; i < 120; i++) {
      const a = (rnd() < 0.5 ? -1 : 1) * (1.15 + rnd() * (Math.PI - 1.15)), y = 0.12 - rnd() * 0.4;
      const rr = 0.145 + (0.12 - y) * 0.16 + rnd() * 0.02;
      mesh(H, new THREE.SphereGeometry(0.026 + rnd() * 0.016, 8, 6), rnd() < 0.35 ? accent : hair, Math.sin(a) * rr, y, Math.cos(a) * rr - 0.02);
    }
    if (!hatted) for (let i = 0; i < 18; i++) { const a = -1.4 + (i / 17) * 2.8, el = 0.75 + rnd() * 0.5; mesh(H, new THREE.SphereGeometry(0.03 + rnd() * 0.012, 8, 6), accent, Math.sin(a) * Math.cos(el) * 0.165, Math.sin(el) * 0.17, Math.cos(a) * Math.cos(el) * 0.16 - 0.02); }
    top += 0.02;
  } else if (O.hair === 'afro') {
    mesh(H, lumpy(0.215, 4, 0.06, 9), std(hairC, { roughness: 1 }), 0, 0.07, -0.075, 0, 0, 0, 1.12, 1, 1);
    top = 0.07 + 0.215 * 1.02;
  } else if (O.hair === 'braids') {
    seed = 31;
    const braidMat = std(hairC, { roughness: 0.55 });
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const a = s * (1.75 + i * 0.17), el = 0.15 - rnd() * 0.1;
      const start = new THREE.Vector3(Math.sin(a) * HR * 0.98, el * HR + 0.02, Math.cos(a) * HR * 0.95);
      const out = new THREE.Vector3(Math.sin(a) * 0.2, -0.12, Math.cos(a) * 0.2 - 0.04);
      const end = new THREE.Vector3(Math.sin(a) * 0.2 * (1.1 + rnd() * 0.3), -0.55 - rnd() * 0.08, Math.cos(a) * 0.17 - 0.18);
      const c = new THREE.CatmullRomCurve3([start, out, end]);
      mesh(H, new THREE.TubeGeometry(c, 20, 0.012, 5, false), braidMat);
      if (i % 3 === 0) { const p = c.getPointAt(0.85); mesh(H, new THREE.CylinderGeometry(0.015, 0.015, 0.02, 8), metal(metalC), p.x, p.y, p.z); }
    }
    if (!hatted) mesh(H, new THREE.SphereGeometry(0.06, 12, 8), accent, 0, HR * HS[1] + 0.01, -0.06, 0, 0, 0, 1.1, 0.8, 1);
  }

  // ---- hats ----
  const hc = O.hatColor;
  const big = O.hair === 'afro' ? 1.45 : 1;
  const hy = O.hair === 'afro' ? top - 0.12 : 0;
  if (O.hat === 'beanie') {
    const g = pivot(H, 'hat', 0, hy + 0.02, -0.02); g.rotation.x = -0.25; g.scale.setScalar(big);
    mesh(g, new THREE.SphereGeometry(0.168, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ map: fabricTex(hc, 'ribbed'), roughness: 1, flatShading: true }), 0, 0.02, 0, 0, 0, 0, 0.98, 1.05, 1.02);
    mesh(g, new THREE.TorusGeometry(0.163, 0.022, 6, 22), std(shade(hc, 0.85)), 0, 0.025, 0, Math.PI / 2);
    mesh(g, lumpy(0.045, 1, 0.3, 4), std(tint(hc, '#ffffff', 0.5)), 0, 0.2, 0);
  } else if (O.hat === 'beret') {
    const g = pivot(H, 'hat', -0.02, hy + 0.12, -0.02); g.rotation.set(-0.15, 0, 0.3); g.scale.setScalar(big);
    mesh(g, new THREE.SphereGeometry(0.17, 20, 10), std(hc, { flatShading: false, roughness: 0.9 }), 0, 0, 0, 0, 0, 0, 1.12, 0.36, 1.12);
    mesh(g, new THREE.TorusGeometry(0.135, 0.01, 5, 20), std(shade(hc, 0.8)), 0, -0.035, 0, Math.PI / 2);
    mesh(g, new THREE.CylinderGeometry(0.006, 0.01, 0.025, 6), std(shade(hc, 0.7)), 0, 0.065, 0);
  } else if (O.hat === 'sunhat') {
    const g = pivot(H, 'hat', 0, hy + 0.08, -0.02); g.rotation.set(-0.12, 0, 0.08); g.scale.setScalar(big);
    const straw = std(hc, { roughness: 0.95 });
    mesh(g, new THREE.CylinderGeometry(0.13, 0.165, 0.11, 18), straw, 0, 0.04, 0);
    mesh(g, new THREE.SphereGeometry(0.13, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2), straw, 0, 0.095, 0, 0, 0, 0, 1, 0.4, 1);
    mesh(g, new THREE.CylinderGeometry(0.36, 0.38, 0.012, 28), straw, 0, -0.01, 0);
    mesh(g, new THREE.CylinderGeometry(0.168, 0.168, 0.03, 18), std(bright(hc) > 0.5 ? '#2a2a3a' : '#f3ece0'), 0, 0.005, 0);
  } else if (O.hat === 'bow') {
    const g = pivot(H, 'hat', 0.05, (O.hair === 'afro' ? top : HR * HS[1]) + 0.01, 0.02); g.rotation.set(-0.3, 0, -0.25);
    const m = std(hc, { flatShading: false, roughness: 0.4 });
    for (const s of [-1, 1]) mesh(g, new THREE.ConeGeometry(0.05, 0.09, 12), m, s * 0.045, 0, 0, 0, 0, s * Math.PI / 2, 1, 1, 0.45);
    mesh(g, new THREE.SphereGeometry(0.022, 10, 8), m);
  } else if (O.hat === 'crown') {
    // a little tiara, resting on the hair just behind the hairline
    const g = pivot(H, 'hat', 0, O.hair === 'afro' ? top - 0.06 : 0.098, O.hair === 'afro' ? 0.02 : 0.004); g.rotation.x = -0.18;
    const gold = metal(metalC), rr = O.hair === 'afro' ? 0.15 : 0.122;
    mesh(g, new THREE.TorusGeometry(rr, 0.006, 5, 24, 1.8), gold, 0, 0, 0, -Math.PI / 2, 0, Math.PI / 2 - 0.9);
    for (let i = 0; i < 5; i++) {
      const a = -0.7 + (i / 4) * 1.4, h = i === 2 ? 0.048 : i % 2 ? 0.032 : 0.024;
      mesh(g, new THREE.ConeGeometry(0.013, h, 6), gold, Math.sin(a) * rr, h / 2, Math.cos(a) * rr, 0, 0, 0, 1, 1, 0.5);
      mesh(g, new THREE.OctahedronGeometry(0.008), std(['#e84a7a', '#4ac0e8', '#f0d040'][i % 3], { roughness: 0.1, metalness: 0.3 }), Math.sin(a) * (rr + 0.005), 0.006, Math.cos(a) * (rr + 0.005));
    }
  }

  root.traverse((o) => { if (o.isMesh && !o.name) o.name = `${o.parent.name}_part`; });
  return J;
}

// free what one build made (shared materials stay for the next)
export function disposeCharacter(J) {
  const shared = new Set(cache.values());
  J.root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    if (!shared.has(o.material)) { o.material.map?.dispose(); o.material.dispose(); }
  });
}

// ---------- posing ----------
const lerp = (a, b, t) => a + (b - a) * t;
const R = (o, x, y, z, k) => { o.rotation.x = lerp(o.rotation.x, x, k); o.rotation.y = lerp(o.rotation.y, y, k); o.rotation.z = lerp(o.rotation.z, z, k); };
export const PIVOTS = (J) => [J.hips, J.torso, J.neck, J.head, J.L.thigh, J.L.shin, J.L.foot, J.R.thigh, J.R.shin, J.R.foot, J.armL.up, J.armL.fore, J.armL.hand, J.armR.up, J.armR.fore, J.armR.hand];

// mode: 'pose' (hand on hip, like the photo), 'idle', 'walk', 'wave' or 'cheer'. speed is 0..1 for walking.
export function animate(J, mode, t, dt, speed = 1) {
  const k = 1 - Math.exp(-dt * 10);
  const breathe = Math.sin(t * 2.2) * 0.012;
  if (mode === 'walk') {
    const ph = t * 7.5 * Math.max(0.6, speed), sw = Math.sin(ph), a = 0.5 * speed;
    J.hips.position.y = lerp(J.hips.position.y, 0.86 + Math.abs(Math.cos(ph)) * 0.022, k);
    R(J.hips, 0, sw * 0.12, sw * 0.04, k);
    R(J.torso, 0.04, -sw * 0.16, -sw * 0.02, k);
    R(J.L.thigh, -sw * a, 0, 0.02, k);
    R(J.R.thigh, sw * a, 0, -0.02, k);
    R(J.L.shin, Math.max(0, sw) * a * 1.2, 0, 0, k);
    R(J.R.shin, Math.max(0, -sw) * a * 1.2, 0, 0, k);
    R(J.L.foot, 0, 0, 0, k); R(J.R.foot, 0, 0, 0, k);
    R(J.armL.up, sw * a * 0.7, 0, 0.22, k);
    R(J.armR.up, -sw * a * 0.7, 0, -0.22, k);
    R(J.armL.fore, -0.35, 0, 0, k); R(J.armR.fore, -0.35, 0, 0, k);
    R(J.armL.hand, 0, 0, 0, k); R(J.armR.hand, 0, 0, 0, k);
    R(J.neck, -0.03, sw * 0.08, 0, k); R(J.head, 0, 0, 0, k);
    return;
  }
  J.hips.position.y = lerp(J.hips.position.y, mode === 'cheer' ? 0.86 + Math.abs(Math.sin(t * 6)) * 0.03 : 0.86, k);
  R(J.L.shin, 0, 0, 0, k); R(J.R.shin, 0, 0, 0, k);
  if (mode === 'pose' || mode === 'wave') {
    // weight on one hip, the other hand on it, head tipped, big smile
    R(J.hips, 0, -0.15, -0.05, k);
    R(J.torso, -0.03 + breathe, 0.05, 0.08, k);
    R(J.L.thigh, 0.04, 0, 0.05, k);
    R(J.R.thigh, -0.08, 0.15, -0.03, k);
    R(J.L.foot, 0, 0, -0.05, k); R(J.R.foot, 0, -0.25, 0.03, k);
    R(J.armL.up, 0.2, 0.15, 0.72, k);
    R(J.armL.fore, -0.3, 0.2, -1.6, k);
    R(J.armL.hand, 0, -0.9, 0.2, k);
    if (mode === 'wave') {
      R(J.armR.up, 0.1, 0, -2.45, k);
      R(J.armR.fore, 0, 0, -0.35 + Math.sin(t * 9) * 0.4, k);
      R(J.armR.hand, 0, 0, 0, k);
    } else {
      R(J.armR.up, 0.05, 0, -0.16, k);
      R(J.armR.fore, -0.12, 0, 0.05, k);
      R(J.armR.hand, 0, 0.3, 0, k);
    }
    R(J.neck, 0.02, 0.1, -0.1, k);
    R(J.head, -0.06 + Math.sin(t * 1.3) * 0.015, 0.06, -0.18, k);
    return;
  }
  if (mode === 'cheer') {
    const b = Math.sin(t * 6) * 0.08;
    R(J.hips, 0, 0, 0, k);
    R(J.torso, -0.06, 0, 0, k);
    R(J.L.thigh, 0, 0, 0.06, k); R(J.R.thigh, 0, 0, -0.06, k);
    R(J.L.foot, 0, 0, 0, k); R(J.R.foot, 0, 0, 0, k);
    R(J.armL.up, 0, 0, 2.55 + b, k); R(J.armR.up, 0, 0, -2.55 - b, k);
    R(J.armL.fore, 0, 0, 0.35, k); R(J.armR.fore, 0, 0, -0.35, k);
    R(J.armL.hand, 0, 0, 0, k); R(J.armR.hand, 0, 0, 0, k);
    R(J.neck, -0.1, 0, 0, k); R(J.head, -0.12, 0, Math.sin(t * 3) * 0.1, k);
    return;
  }
  // idle: standing easy, breathing, a little sway
  const s = Math.sin(t * 0.9);
  R(J.hips, 0, s * 0.03, s * 0.015, k);
  R(J.torso, breathe, 0, -s * 0.015, k);
  R(J.L.thigh, 0, 0, 0.02, k); R(J.R.thigh, 0, 0, -0.02, k);
  R(J.L.foot, 0, 0, 0, k); R(J.R.foot, 0, 0, 0, k);
  R(J.armL.up, 0.02, 0, 0.2 + breathe, k); R(J.armR.up, 0.02, 0, -0.2 - breathe, k);
  R(J.armL.fore, -0.15, 0, 0, k); R(J.armR.fore, -0.15, 0, 0, k);
  R(J.armL.hand, 0, 0, 0, k); R(J.armR.hand, 0, 0, 0, k);
  R(J.neck, 0, Math.sin(t * 0.5) * 0.15, 0, k); R(J.head, 0, 0, 0, k);
}
