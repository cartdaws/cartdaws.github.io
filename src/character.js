// A low-poly player character, modelled from a photo:
// mustard ribbed button-front dress, long brown teddy coat, red square glasses,
// dark hair up in two buns, gold hoops, a septum ring and layered chains.
// The body is sculpted from lathes bent by a few soft bumps; the face is painted on.
// It hangs on a small hierarchy of pivots, so it can pose, idle and walk.
import * as THREE from 'three';

export const COLORS = {
  skin: '#b97f5c',
  blush: 'rgba(196, 84, 72, 0.28)',
  lip: '#8c4a44',
  mouth: '#4a1a18',
  hair: '#221612',
  buns: '#4f2419',
  glasses: '#d0314c',
  dress: '#d49a22',
  dressRib: '#b8811a',
  button: '#3a2a1a',
  coat: '#7a4a2c',
  coatLight: '#8e5a36',
  coatDark: '#55331f',
  gold: '#e3b955',
  silver: '#d4d6da',
  shoe: '#3a2620',
  iris: '#3a2216',
  white: '#f6efe8',
};

// ---------- materials ----------
const cache = new Map();
const std = (color, o = {}) => {
  const key = color + JSON.stringify(o);
  if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, metalness: 0, ...o }));
  return cache.get(key);
};
const metal = (c) => std(c, { metalness: 0.85, roughness: 0.28, flatShading: false });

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

// fine vertical ribs for the knit dress
const ribTex = () => canvasTex(256, 16, (g, w, h) => {
  g.fillStyle = COLORS.dress; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) { g.fillStyle = COLORS.dressRib; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,230,150,0.25)'; g.fillRect(x + 4, 0, 1, h); }
}, [5, 1]);
// little curls for the teddy coat
const teddyTex = () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = COLORS.coat; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    const x = rnd() * w, y = rnd() * h, r = 1.5 + rnd() * 2.5;
    g.fillStyle = rnd() < 0.5 ? COLORS.coatLight : COLORS.coatDark;
    g.globalAlpha = 0.2 + rnd() * 0.3;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}, [6, 6]);

// ---------- geometry helpers ----------
const G = (d, w) => Math.exp(-((d / w) ** 2));
// a smooth curve through [radius, height] points, as a function of height
function profileFn(profile) {
  const pts = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(80);
  return (y) => { for (const v of pts) if (v.y >= y) return v.x; return pts[pts.length - 1].x; };
}
// a lathe through a smooth curve of [radius, height] points, with every vertex then moved by shape(r, y, angle)
// angle 0 faces front (+z), and grows toward +x
function sculpt(profile, rings, segs, shape, phiStart = 0, phiLength = Math.PI * 2) {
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
const DRESS = [[0.215, 0.45], [0.25, 0.56], [0.285, 0.68], [0.31, 0.8], [0.315, 0.88], [0.3, 0.98], [0.278, 1.08], [0.27, 1.15], [0.28, 1.23], [0.275, 1.31], [0.255, 1.37], [0.22, 1.41]];
const dressR = profileFn(DRESS);
// where the front of the body is, at a height and angle (for chains and buttons)
const surface = (y, a = 0) => ellipse(dressR(y), a, DEPTH) + curves(y, a);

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

// ---------- the painted face ----------
// The head is a sphere whose texture wraps all the way round, with the front (+z) a quarter of the way across.
// Features are placed by angle: ax across (+ toward the viewer's right), ay down, both in radians from the front.
function faceTex() {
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
    mouth(); g.strokeStyle = COLORS.lip; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
  });
}

// ---------- the character ----------
export function buildCharacter() {
  const C = COLORS;
  seed = 11;
  const root = new THREE.Group();
  root.name = 'Character';
  const J = { root };
  const skin = std(C.skin), skinSmooth = std(C.skin, { flatShading: false });

  // ---- hips and legs ----
  J.hips = pivot(root, 'hips', 0, 0.86, 0);
  const leg = (s) => {
    const side = s > 0 ? 'L' : 'R';
    const thigh = pivot(J.hips, 'thigh_' + side, s * 0.115, 0, 0);
    mesh(thigh, sculpt([[0.088, -0.44], [0.108, -0.32], [0.125, -0.15], [0.128, -0.02], [0.1, 0.05]], 8, 10, (r, y, a) => [ellipse(r, a, 0.9), y]), skin);
    const shin = pivot(thigh, 'shin_' + side, 0, -0.43, 0);
    // a shapely calf
    mesh(shin, sculpt([[0.046, -0.4], [0.052, -0.34], [0.078, -0.21], [0.086, -0.13], [0.082, -0.03], [0.088, 0.03]], 10, 10,
      (r, y, a) => [r + 0.012 * G(y + 0.16, 0.08) * G(Math.abs(a) - Math.PI, 1), y]), skin);
    const foot = pivot(shin, 'foot_' + side, 0, -0.4, 0);
    // simple flats
    mesh(foot, new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), std(C.shoe), 0, -0.035, 0.045, 0, 0, 0, 0.068, 0.06, 0.135);
    mesh(foot, new THREE.CylinderGeometry(1, 1, 1, 12), std('#241612'), 0, -0.038, 0.045, 0, 0, 0, 0.069, 0.012, 0.136);
    return { thigh, shin, foot };
  };
  J.L = leg(1);
  J.R = leg(-1);

  // ---- body: built at world height, hung off the torso ----
  J.torso = pivot(J.hips, 'torso', 0, 0.06, 0);
  const body = pivot(J.torso, 'body', 0, -0.92, 0);
  const dressMat = new THREE.MeshStandardMaterial({ map: ribTex(), flatShading: true, roughness: 0.92 });
  // the dress, with a scooped neckline
  mesh(body, sculpt(DRESS, 26, 22, (r, y, a) => {
    const scoop = y > 1.25 ? 0.085 * Math.max(0, Math.cos(a)) ** 2 * ((y - 1.25) / 0.16) : 0;
    return [ellipse(r, a, DEPTH) + curves(y, a), y - scoop];
  }), dressMat);
  // ribbed hem
  mesh(body, sculpt([[0.218, 0.44], [0.222, 0.47]], 1, 22, (r, y, a) => [ellipse(r, a, DEPTH) + curves(y, a) + 0.004, y]), std(C.dressRib));
  // buttons down the front
  for (let y = 0.52; y < 1.3; y += 0.07) mesh(body, new THREE.SphereGeometry(0.011, 6, 4), std(C.button, { roughness: 0.4 }), 0, y, surface(y) + 0.004, 0, 0, 0, 1, 1, 0.5);
  // shoulders and chest above the neckline, and the neck
  mesh(body, sculpt(CHEST, 14, 18,
    (r, y, a) => [y < 1.45 ? ellipse(r, a, DEPTH) + curves(y, a, 0.9) - 0.004 : ellipse(r, a, 0.92), y]), skinSmooth);
  // the dress's wide straps over the shoulders
  for (const s of [-1, 1]) mesh(body, new THREE.CylinderGeometry(1, 1, 1, 10, 1, false, 0, Math.PI), dressMat, s * 0.19, 1.385, 0.0, Math.PI / 2, 0, s * 0.55, 0.075, 0.2, 0.035);

  // layered chains: closed loops lying on the skin and dress, snug at the back of the neck, draping down the front
  const chestR = profileFn(CHEST);
  const skinAt = (y, a) => (y < 1.45 ? ellipse(chestR(y), a, DEPTH) + curves(y, a, 0.9) : ellipse(chestR(y), a, 0.92));
  const bodyAt = (y, a) => Math.max(skinAt(y, a), y < 1.36 ? surface(y, a) : 0);
  const chain = (drop, back, color, thick) => {
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 - Math.PI, sag = Math.max(0, Math.cos(a)) ** 1.6;
      const y = back - drop * sag - 0.03 * Math.max(0, Math.cos(a)) * (1 - sag);
      const r = bodyAt(y, a) + thick + 0.004;
      pts.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r));
    }
    mesh(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 128, thick, 4, true), metal(color));
  };
  chain(0.06, 1.535, C.silver, 0.0045);
  chain(0.1, 1.525, C.gold, 0.0055);
  chain(0.2, 1.515, C.silver, 0.0065);
  chain(0.32, 1.505, C.silver, 0.009);

  // ---- the teddy coat: open down the front, to mid-calf ----
  const coatOut = new THREE.MeshStandardMaterial({ map: teddyTex(), flatShading: true, roughness: 1 });
  const coatIn = new THREE.MeshStandardMaterial({ color: C.coatDark, flatShading: true, roughness: 1, side: THREE.BackSide });
  const gap = 1.55;
  const coatProfile = [[0.325, 0.3], [0.335, 0.5], [0.35, 0.72], [0.36, 0.88], [0.345, 1.04], [0.33, 1.18], [0.33, 1.3], [0.31, 1.39], [0.24, 1.46], [0.14, 1.5]];
  const coatR = profileFn(coatProfile);
  const coatShape = (r, y, a) => [ellipse(r, a, DEPTH + 0.06) + curves(y, a, 0.85) * (Math.abs(a) > 0.9 ? 1 : 0.3), y];
  const coatGeo = sculpt(coatProfile, 24, 22, coatShape, gap / 2, Math.PI * 2 - gap);
  mesh(body, coatGeo, coatOut);
  mesh(body, coatGeo, coatIn);
  // thick front edges and wide lapels
  for (const s of [-1, 1]) {
    const a = s * gap / 2, pts = [];
    for (let y = 0.3; y <= 1.37; y += 0.07) { const [r] = coatShape(coatR(y), y, a); pts.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)); }
    mesh(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.022, 6, false), coatOut);
    const lap = roundRect(new THREE.Shape(), 0.13, 0.34, 0.04);
    mesh(body, new THREE.ExtrudeGeometry(lap, { depth: 0.025, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 3 }), coatOut,
      s * 0.2, 1.27, 0.2, -0.22, s * 0.62, s * -0.3);
  }
  // a fuzzy collar round the back of the neck
  mesh(body, new THREE.TorusGeometry(0.14, 0.05, 6, 14, Math.PI * 1.25), coatOut, 0, 1.47, -0.03, Math.PI / 2 + 0.25, 0, Math.PI * 0.875);

  // ---- arms in big fluffy sleeves ----
  const arm = (s) => {
    const side = s > 0 ? 'L' : 'R';
    const up = pivot(J.torso, 'upperArm_' + side, s * 0.31, 0.45, -0.01);
    mesh(up, new THREE.SphereGeometry(0.118, 10, 8), coatOut, s * -0.005, -0.02, 0, 0, 0, 0, 1, 1, 0.95);
    mesh(up, sculpt([[0.1, -0.32], [0.108, -0.2], [0.115, -0.08], [0.112, 0.0]], 6, 10, (r, y, a) => [ellipse(r, a, 0.92), y]), coatOut);
    const fore = pivot(up, 'forearm_' + side, 0, -0.3, 0);
    mesh(fore, new THREE.SphereGeometry(0.1, 10, 6), coatOut);
    mesh(fore, sculpt([[0.108, -0.27], [0.1, -0.2], [0.095, -0.1], [0.098, 0.0]], 6, 10, (r, y, a) => [ellipse(r, a, 0.92), y]), coatOut);
    mesh(fore, new THREE.TorusGeometry(0.1, 0.018, 5, 12), std(C.coatDark), 0, -0.265, 0, Math.PI / 2);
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
  mesh(H, headGeo, new THREE.MeshStandardMaterial({ map: faceTex(), roughness: 0.75 }), 0, 0, 0, 0, 0, 0, ...HS);
  // nose
  mesh(H, new THREE.SphereGeometry(1, 10, 8), skinSmooth, 0, -0.03, HR * 0.97, 0, 0, 0, 0.026, 0.022, 0.022);
  mesh(H, new THREE.CylinderGeometry(0.009, 0.016, 0.06, 6), skinSmooth, 0, 0.0, HR * 0.95, -0.35, 0, 0);
  // septum ring
  mesh(H, new THREE.TorusGeometry(0.009, 0.0024, 5, 12), metal(C.silver), 0, -0.048, HR * 1.04, 0.1, 0, 0);
  // ears and gold hoops
  for (const s of [-1, 1]) {
    mesh(H, new THREE.SphereGeometry(1, 8, 6), skinSmooth, s * HR * 0.94, -0.01, -0.005, 0, 0, s * -0.15, 0.014, 0.034, 0.024);
    mesh(H, new THREE.TorusGeometry(0.03, 0.006, 6, 16), metal(C.gold), s * HR * 0.98, -0.065, 0.0, 0, Math.PI / 2, 0);
  }
  // square red glasses
  {
    const frame = std(C.glasses, { flatShading: false, roughness: 0.35 });
    const lensGlass = new THREE.MeshStandardMaterial({ color: '#e8f2f6', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.3 });
    const w = 0.088, h = 0.074, t = 0.011;
    const ring = roundRect(new THREE.Shape(), w, h, 0.018);
    ring.holes.push(roundRect(new THREE.Path(), w - 2 * t, h - 2 * t, 0.01));
    const ringGeo = new THREE.ExtrudeGeometry(ring, { depth: 0.008, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1, curveSegments: 4 });
    const lensGeo = new THREE.ShapeGeometry(roundRect(new THREE.Shape(), w - 2 * t, h - 2 * t, 0.01), 4);
    const y = 0.012, z = HR * 1.02;
    for (const s of [-1, 1]) {
      const g = pivot(H, 'lens', s * 0.053, y, z - 0.004);
      g.rotation.y = s * 0.16;
      mesh(g, ringGeo, frame, 0, 0, -0.004);
      mesh(g, lensGeo, lensGlass);
      // arms back to the ears
      mesh(H, new THREE.BoxGeometry(0.008, 0.009, 0.13), frame, s * 0.133, y + 0.02, z - 0.075, 0, s * 0.06, 0);
    }
    mesh(H, new THREE.CylinderGeometry(0.005, 0.005, 0.024, 6), frame, 0, y + 0.02, z + 0.008, 0, 0, Math.PI / 2);
  }
  // hair: pulled back off the face, a little volume at the back, and two buns up top
  {
    const hair = std(C.hair, { roughness: 0.6, side: THREE.DoubleSide, flatShading: false });
    const cap = new THREE.SphereGeometry(HR * 1.05, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
    mesh(H, cap, hair, 0, 0.004, -0.004, -0.6, 0, 0, HS[0] * 1.01, HS[1], HS[2]);
    mesh(H, new THREE.SphereGeometry(HR * 0.96, 16, 10), hair, 0, 0.03, -0.03, 0, 0, 0, 1.0, 1.02, 0.98);
    // a few lines combed back
    const lines = std('#3a261c', { roughness: 0.5 });
    for (const x of [-0.06, -0.02, 0.02, 0.06]) {
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8, el = 0.64 + t * 0.75, az = x * 4 * (1 - t * 0.5), rr = HR * 1.07;
        pts.push(new THREE.Vector3(Math.sin(az) * Math.cos(el) * rr * HS[0], Math.sin(el) * rr * HS[1], Math.cos(az) * Math.cos(el) * rr));
      }
      mesh(H, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0025, 3, false), lines);
    }
    const bun = std(C.buns, { roughness: 0.65, flatShading: false });
    for (const s of [-1, 1]) {
      const b = pivot(H, 'bun', s * 0.07, HR * HS[1] * 0.98, -0.035);
      b.rotation.z = s * -0.35;
      mesh(b, new THREE.SphereGeometry(0.058, 12, 8), bun, 0, 0.03, 0, 0, 0, 0, 1, 0.82, 1);
      mesh(b, new THREE.TorusGeometry(0.042, 0.017, 6, 12), bun, 0, 0.012, 0, Math.PI / 2, 0, 0);
      mesh(b, new THREE.TorusGeometry(0.03, 0.013, 6, 12), std('#5c2c1f', { roughness: 0.6 }), 0, 0.058, 0, Math.PI / 2, 0, 0.6);
    }
  }

  root.traverse((o) => { if (o.isMesh && !o.name) o.name = `${o.parent.name}_part`; });
  return J;
}

// ---------- posing ----------
const lerp = (a, b, t) => a + (b - a) * t;
const R = (o, x, y, z, k) => { o.rotation.x = lerp(o.rotation.x, x, k); o.rotation.y = lerp(o.rotation.y, y, k); o.rotation.z = lerp(o.rotation.z, z, k); };

// mode: 'pose' (hand on hip, like the photo), 'idle', or 'walk'. speed is 0..1 for walking.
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
  J.hips.position.y = lerp(J.hips.position.y, 0.86, k);
  R(J.L.shin, 0, 0, 0, k); R(J.R.shin, 0, 0, 0, k);
  if (mode === 'pose') {
    // weight on one hip, the other hand on it, head tipped, big smile
    R(J.hips, 0, -0.15, -0.05, k);
    R(J.torso, -0.03 + breathe, 0.05, 0.08, k);
    R(J.L.thigh, 0.04, 0, 0.05, k);
    R(J.R.thigh, -0.08, 0.15, -0.03, k);
    R(J.L.foot, 0, 0, -0.05, k); R(J.R.foot, 0, -0.25, 0.03, k);
    R(J.armL.up, 0.2, 0.15, 0.72, k);
    R(J.armL.fore, -0.3, 0.2, -1.6, k);
    R(J.armL.hand, 0, -0.9, 0.2, k);
    R(J.armR.up, 0.05, 0, -0.16, k);
    R(J.armR.fore, -0.12, 0, 0.05, k);
    R(J.armR.hand, 0, 0.3, 0, k);
    R(J.neck, 0.02, 0.1, -0.1, k);
    R(J.head, -0.06 + Math.sin(t * 1.3) * 0.015, 0.06, -0.18, k);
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
