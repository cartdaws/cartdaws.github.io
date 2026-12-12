// A low-poly player character, modelled from a photo:
// mustard ribbed button-front dress, long brown teddy coat, red square glasses,
// dark hair up in two buns, gold hoops, a septum ring and layered chains.
// Built from flat-shaded primitives on a small hierarchy of pivots, so it can pose, idle and walk.
import * as THREE from 'three';

export const COLORS = {
  skin: 0xb07a58,
  skinShade: 0x9a6648,
  lip: 0x8e4a46,
  hair: 0x2a1c16,
  buns: 0x5a2c22,
  glasses: 0xd23a54,
  dress: 0xd29a26,
  dressRib: 0xb9851c,
  button: 0x2a2018,
  coat: 0x7a5034,
  coatDark: 0x5e3c26,
  gold: 0xe2b858,
  silver: 0xcfd2d6,
  shoe: 0x4a3426,
  eye: 0x241812,
  white: 0xf4efe8,
};

const mats = new Map();
// one flat-shaded material per colour, shared
const mat = (c, extra = {}) => {
  const key = c + JSON.stringify(extra);
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.85, metalness: 0, ...extra }));
  return mats.get(key);
};
const metal = (c) => mat(c, { metalness: 0.75, roughness: 0.3 });

// nudge every vertex a little, for a hand-made faceted (and, on the coat, fuzzy) look
function jitter(geo, amt, seed = 1) {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
  geo = geo.index ? geo.toNonIndexed() : geo;
  const p = geo.attributes.position, cache = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    if (!cache.has(k)) cache.set(k, [r() * amt, r() * amt, r() * amt]);
    const d = cache.get(k);
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

function mesh(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function pivot(parent, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// a ribbed knit: vertical stripes on a small canvas
function ribTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 8;
  const g = c.getContext('2d');
  const a = new THREE.Color(COLORS.dress).getStyle(), b = new THREE.Color(COLORS.dressRib).getStyle();
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 8, 0, i % 2 ? 3 : 5, 8); g.fillStyle = a; g.fillRect(i * 8 + (i % 2 ? 3 : 5), 0, i % 2 ? 5 : 3, 8); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(9, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

// the dress's silhouette, from hem to neckline: [radius, height]
const DRESS = [
  [0.2, 0.46], [0.235, 0.56], [0.27, 0.7], [0.295, 0.83], [0.3, 0.9], [0.292, 0.98],
  [0.27, 1.06], [0.255, 1.12], [0.27, 1.2], [0.27, 1.27], [0.245, 1.33], [0.235, 1.35],
];
const DEPTH = 0.82; // how much shallower front to back than side to side
// the dress's radius at a height, for putting things on its surface
function dressR(y) {
  for (let i = 1; i < DRESS.length; i++) {
    const [r0, y0] = DRESS[i - 1], [r1, y1] = DRESS[i];
    if (y <= y1) return r0 + (r1 - r0) * ((y - y0) / (y1 - y0));
  }
  return DRESS[DRESS.length - 1][0];
}

export function buildCharacter() {
  const C = COLORS;
  const root = new THREE.Group();
  root.name = 'Character';
  const J = { root };

  // ---- hips and legs ----
  J.hips = pivot(root, 'hips', 0, 0.86, 0);
  const leg = (s) => {
    const thigh = pivot(J.hips, s > 0 ? 'thigh_L' : 'thigh_R', s * 0.12, 0, 0);
    mesh(thigh, new THREE.CylinderGeometry(0.115, 0.085, 0.42, 7), mat(C.skin), 0, -0.21, 0);
    const shin = pivot(thigh, s > 0 ? 'shin_L' : 'shin_R', 0, -0.42, 0);
    mesh(shin, new THREE.IcosahedronGeometry(0.085, 0), mat(C.skin), 0, 0, 0.005);
    mesh(shin, new THREE.CylinderGeometry(0.083, 0.052, 0.38, 7), mat(C.skin), 0, -0.19, 0);
    const foot = pivot(shin, s > 0 ? 'foot_L' : 'foot_R', 0, -0.38, 0);
    mesh(foot, new THREE.CylinderGeometry(0.06, 0.068, 0.06, 7), mat(C.shoe), 0, -0.03, 0.02);
    mesh(foot, new THREE.BoxGeometry(0.11, 0.055, 0.2), mat(C.shoe), 0, -0.035, 0.07);
    return { thigh, shin, foot };
  };
  J.L = leg(1);
  J.R = leg(-1);

  // ---- body (dress), built at world height then hung off the hips ----
  J.torso = pivot(J.hips, 'torso', 0, 0.06, 0);
  const body = pivot(J.torso, 'body', 0, -0.92, 0);
  const rib = ribTexture();
  const dressMat = new THREE.MeshStandardMaterial({ map: rib, flatShading: true, roughness: 0.9 });
  const dressGeo = new THREE.LatheGeometry(DRESS.map(([r, y]) => new THREE.Vector2(r, y)), 12);
  mesh(body, dressGeo, dressMat, 0, 0, 0, 0, 0, 0, 1, 1, DEPTH);
  // a full bust
  for (const s of [-1, 1]) mesh(body, new THREE.IcosahedronGeometry(0.135, 1), dressMat, s * 0.1, 1.2, 0.12, 0, 0, 0, 1, 0.92, 0.85);
  // a round tummy
  mesh(body, new THREE.IcosahedronGeometry(0.22, 1), dressMat, 0, 0.98, 0.07, 0, 0, 0, 1.1, 0.75, 0.75);
  // hem band
  mesh(body, new THREE.CylinderGeometry(0.202, 0.205, 0.025, 12, 1, true), mat(C.dressRib, { side: THREE.DoubleSide }), 0, 0.47, 0, 0, 0, 0, 1, 1, DEPTH);
  // buttons down the front
  for (let y = 0.52; y < 1.33; y += 0.075) {
    let z = dressR(y) * DEPTH + 0.004;
    if (y > 0.86 && y < 1.1) z = Math.max(z, 0.07 + 0.165 * Math.sqrt(Math.max(0, 1 - ((y - 0.98) / 0.165) ** 2)));
    if (y > 1.1) z = Math.max(z, 0.12 + 0.115 * Math.sqrt(Math.max(0, 1 - ((y - 1.2) / 0.124) ** 2)) * 0.85 - 0.06);
    mesh(body, new THREE.IcosahedronGeometry(0.011, 0), mat(C.button), 0, y, z);
  }
  // shoulders and chest above the scoop neckline
  const chest = new THREE.LatheGeometry([[0.235, 1.34], [0.235, 1.38], [0.2, 1.43], [0.11, 1.47], [0.07, 1.49]].map(([r, y]) => new THREE.Vector2(r, y)), 10);
  mesh(body, chest, mat(C.skin), 0, 0, 0, 0, 0, 0, 1, 1, DEPTH);
  // dress straps
  for (const s of [-1, 1]) mesh(body, new THREE.BoxGeometry(0.06, 0.03, 0.26), dressMat, s * 0.18, 1.4, 0, 0.0, 0, s * -0.45);
  // neck
  mesh(body, new THREE.CylinderGeometry(0.078, 0.088, 0.1, 7), mat(C.skin), 0, 1.52, 0);
  // layered chains: silver ones close and long, a gold rope in between
  // how far forward the front of the body is at a height (chest, bust, tummy, dress)
  const CHEST = [[0.235, 1.34], [0.235, 1.38], [0.2, 1.43], [0.11, 1.47], [0.07, 1.49]];
  const frontZ = (y) => {
    let r = dressR(y);
    if (y > 1.34) for (let i = 1; i < CHEST.length; i++) if (y <= CHEST[i][1]) { const [r0, y0] = CHEST[i - 1], [r1, y1] = CHEST[i]; r = r0 + (r1 - r0) * ((y - y0) / (y1 - y0)); break; }
    let z = r * DEPTH;
    const bust = 1 - ((y - 1.2) / 0.124) ** 2, tum = 1 - ((y - 0.98) / 0.165) ** 2;
    if (bust > 0) z = Math.max(z, 0.12 + 0.115 * Math.sqrt(bust) - 0.01);
    if (tum > 0) z = Math.max(z, 0.07 + 0.165 * Math.sqrt(tum));
    return z;
  };
  // each chain is a closed loop: snug round the back of the neck, draping down the front
  const chain = (drop, width, c, thick) => {
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, f = Math.cos(a), sag = Math.max(0, f) ** 1.5;
      const y = 1.5 - drop * sag;
      const z = f > 0 ? Math.max(f * width * 0.9, frontZ(y) * Math.min(1, f * 1.6)) + 0.012 : f * 0.085;
      pts.push(new THREE.Vector3(Math.sin(a) * width, y, z));
    }
    mesh(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 48, thick, 3, true), metal(c));
  };
  chain(0.07, 0.095, C.silver, 0.005);
  chain(0.11, 0.1, C.gold, 0.006);
  chain(0.22, 0.11, C.silver, 0.007);
  chain(0.36, 0.12, C.silver, 0.009);

  // ---- the teddy coat: open at the front, falls to below the knee ----
  const coatProfile = [[0.31, 0.34], [0.33, 0.5], [0.355, 0.75], [0.36, 0.92], [0.345, 1.06], [0.335, 1.2], [0.33, 1.32], [0.3, 1.4], [0.2, 1.47], [0.13, 1.49]];
  const open = 1.5; // radians left open down the front
  const coatGeo = jitter(new THREE.LatheGeometry(coatProfile.map(([r, y]) => new THREE.Vector2(r, y)), 14, open / 2, Math.PI * 2 - open), 0.018, 7);
  // the lathe goes round from +z, so starting half the gap in leaves the gap at the front
  mesh(body, coatGeo, mat(C.coat, { side: THREE.DoubleSide }), 0, 0, 0, 0, 0, 0, 1, 1, DEPTH + 0.05);
  // wide lapels and a fuzzy collar
  for (const s of [-1, 1]) {
    mesh(body, jitter(new THREE.BoxGeometry(0.13, 0.38, 0.04, 2, 3, 1), 0.015, 3 + s), mat(C.coat), s * 0.19, 1.25, 0.235, -0.18, s * 0.22, s * -0.32);
  }
  mesh(body, jitter(new THREE.TorusGeometry(0.15, 0.055, 5, 10, Math.PI * 1.35), 0.015, 5), mat(C.coat), 0, 1.48, -0.02, Math.PI / 2, 0, Math.PI * 0.82);

  // ---- arms in fluffy sleeves ----
  const arm = (s) => {
    const up = pivot(J.torso, s > 0 ? 'upperArm_L' : 'upperArm_R', s * 0.33, 0.42, -0.01);
    mesh(up, jitter(new THREE.IcosahedronGeometry(0.115, 1), 0.015, 21 + s), mat(C.coat), 0, -0.02, 0);
    mesh(up, jitter(new THREE.CylinderGeometry(0.105, 0.095, 0.3, 8, 2), 0.016, 23 + s), mat(C.coat), 0, -0.16, 0);
    const fore = pivot(up, s > 0 ? 'forearm_L' : 'forearm_R', 0, -0.3, 0);
    mesh(fore, jitter(new THREE.IcosahedronGeometry(0.095, 0), 0.012, 25 + s), mat(C.coat), 0, 0, 0);
    mesh(fore, jitter(new THREE.CylinderGeometry(0.095, 0.105, 0.25, 8, 2), 0.016, 27 + s), mat(C.coatDark), 0, -0.13, 0);
    const hand = pivot(fore, s > 0 ? 'hand_L' : 'hand_R', 0, -0.27, 0);
    mesh(hand, new THREE.BoxGeometry(0.075, 0.1, 0.045), mat(C.skin), 0, -0.04, 0);
    mesh(hand, new THREE.BoxGeometry(0.05, 0.06, 0.04), mat(C.skin), 0, -0.11, 0.004);
    mesh(hand, new THREE.BoxGeometry(0.025, 0.06, 0.03), mat(C.skin), s * -0.045, -0.06, 0.02, 0, 0, s * 0.4);
    return { up, fore, hand };
  };
  J.armL = arm(1);
  J.armR = arm(-1);

  // ---- head ----
  J.neck = pivot(J.torso, 'neck', 0, 0.6, 0);
  J.head = pivot(J.neck, 'head', 0, 0.0, 0);
  J.head.scale.setScalar(1.1);
  const H = J.head;
  mesh(H, new THREE.IcosahedronGeometry(0.135, 1), mat(C.skin), 0, 0.12, 0.005, 0, 0, 0, 0.92, 1.06, 0.98);
  // fuller cheeks and jaw
  mesh(H, new THREE.IcosahedronGeometry(0.1, 1), mat(C.skin), 0, 0.06, 0.03, 0, 0, 0, 1.12, 0.8, 0.95);
  // ears
  for (const s of [-1, 1]) mesh(H, new THREE.IcosahedronGeometry(0.03, 0), mat(C.skinShade), s * 0.125, 0.11, -0.005, 0, 0, 0, 0.5, 1, 0.8);
  // nose
  mesh(H, new THREE.ConeGeometry(0.03, 0.06, 4), mat(C.skinShade), 0, 0.1, 0.135, -0.3, Math.PI / 4, 0, 1, 1, 0.7);
  // eyes and brows
  for (const s of [-1, 1]) {
    mesh(H, new THREE.BoxGeometry(0.03, 0.022, 0.01), mat(C.white), s * 0.048, 0.14, 0.122);
    mesh(H, new THREE.BoxGeometry(0.016, 0.02, 0.01), mat(C.eye), s * 0.048, 0.14, 0.127);
    mesh(H, new THREE.BoxGeometry(0.05, 0.012, 0.012), mat(C.hair), s * 0.05, 0.18, 0.118, 0, 0, s * -0.12);
  }
  // a big open smile
  mesh(H, new THREE.BoxGeometry(0.075, 0.03, 0.02), mat(C.lip), 0, 0.045, 0.122);
  mesh(H, new THREE.BoxGeometry(0.06, 0.012, 0.01), mat(C.white), 0, 0.05, 0.132);
  // septum ring
  mesh(H, new THREE.TorusGeometry(0.009, 0.0025, 4, 8), metal(C.silver), 0, 0.072, 0.14, 0.2, 0, 0);
  // red square glasses
  const G = mat(C.glasses);
  for (const s of [-1, 1]) {
    const x = s * 0.052, y = 0.14, z = 0.145, w = 0.07, h = 0.064, t = 0.009;
    mesh(H, new THREE.BoxGeometry(w, t, t), G, x, y + h / 2, z);
    mesh(H, new THREE.BoxGeometry(w, t, t), G, x, y - h / 2, z);
    mesh(H, new THREE.BoxGeometry(t, h + t, t), G, x - w / 2, y, z);
    mesh(H, new THREE.BoxGeometry(t, h + t, t), G, x + w / 2, y, z);
    mesh(H, new THREE.BoxGeometry(t * 0.8, t, 0.13), G, s * 0.118, y + 0.02, z - 0.065);
    mesh(H, new THREE.PlaneGeometry(w, h), mat(0xe8f0f4, { transparent: true, opacity: 0.18, roughness: 0.1, metalness: 0.2 }), x, y, z + 0.002);
  }
  mesh(H, new THREE.BoxGeometry(0.035, 0.009, 0.009), G, 0, 0.152, 0.147);
  // gold hoops
  for (const s of [-1, 1]) mesh(H, new THREE.TorusGeometry(0.028, 0.006, 4, 10), metal(C.gold), s * 0.126, 0.07, 0.0, 0, s * 1.3, 0);
  // hair pulled back tight, and two buns up top
  const hairCap = new THREE.IcosahedronGeometry(0.142, 1);
  mesh(H, hairCap, mat(C.hair), 0, 0.15, -0.012, -0.35, 0, 0, 0.95, 0.98, 0.98);
  mesh(H, new THREE.IcosahedronGeometry(0.1, 0), mat(C.hair), 0, 0.13, -0.07, 0, 0, 0, 1.2, 1, 0.9);
  for (const s of [-1, 1]) {
    mesh(H, jitter(new THREE.IcosahedronGeometry(0.058, 1), 0.012, 31 + s), mat(C.buns), s * 0.07, 0.29, -0.03, 0, 0, 0, 1, 0.85, 1);
    mesh(H, new THREE.CylinderGeometry(0.035, 0.045, 0.03, 6), mat(C.hair), s * 0.068, 0.255, -0.03, 0, 0, s * -0.3);
  }

  root.traverse((o) => { if (o.isMesh) o.name = o.name || `${o.parent.name}_part`; });
  return J;
}

// ---- posing ----
const lerp = (a, b, t) => a + (b - a) * t;
const R = (o, x, y, z, k) => { o.rotation.x = lerp(o.rotation.x, x, k); o.rotation.y = lerp(o.rotation.y, y, k); o.rotation.z = lerp(o.rotation.z, z, k); };

// mode: 'pose' (hand on hip, like the photo), 'idle', or 'walk'. speed is 0..1 for walking.
export function animate(J, mode, t, dt, speed = 1) {
  const k = 1 - Math.exp(-dt * 10);
  const breathe = Math.sin(t * 2.2) * 0.012;
  if (mode === 'walk') {
    const ph = t * 8 * Math.max(0.6, speed), sw = Math.sin(ph), a = 0.55 * speed;
    J.hips.position.y = lerp(J.hips.position.y, 0.86 + Math.abs(Math.cos(ph)) * 0.025, k);
    R(J.hips, 0, sw * 0.12, Math.sin(ph) * 0.04, k);
    R(J.torso, 0.05, -sw * 0.18, 0, k);
    R(J.L.thigh, -sw * a, 0, 0, k);
    R(J.R.thigh, sw * a, 0, 0, k);
    R(J.L.shin, Math.max(0, sw) * a * 1.3, 0, 0, k);
    R(J.R.shin, Math.max(0, -sw) * a * 1.3, 0, 0, k);
    R(J.L.foot, 0, 0, 0, k); R(J.R.foot, 0, 0, 0, k);
    R(J.armL.up, sw * a * 0.8, 0, 0.18, k);
    R(J.armR.up, -sw * a * 0.8, 0, -0.18, k);
    R(J.armL.fore, -0.35, 0, 0, k); R(J.armR.fore, -0.35, 0, 0, k);
    R(J.neck, -0.04, sw * 0.1, 0, k); R(J.head, 0, 0, 0, k);
    return;
  }
  J.hips.position.y = lerp(J.hips.position.y, 0.86, k);
  R(J.L.shin, 0, 0, 0, k); R(J.R.shin, 0, 0, 0, k);
  if (mode === 'pose') {
    // weight on one hip, the other hand on it, head tipped, big smile
    R(J.hips, 0, -0.18, -0.06, k);
    R(J.torso, -0.04 + breathe, 0.06, 0.1, k);
    R(J.L.thigh, 0.05, 0, 0.06, k);
    R(J.R.thigh, -0.08, 0.15, -0.02, k);
    R(J.L.foot, 0, 0, -0.06, k); R(J.R.foot, 0, -0.2, 0.02, k);
    R(J.armL.up, 0.15, 0.1, 0.78, k);
    R(J.armL.fore, -0.25, 0.3, -1.65, k);
    R(J.armL.hand, 0, -0.6, 0.4, k);
    R(J.armR.up, 0.05, 0, -0.2, k);
    R(J.armR.fore, -0.12, 0, 0.05, k);
    R(J.armR.hand, 0, 0, 0, k);
    R(J.neck, 0.04, 0.12, -0.12, k);
    R(J.head, -0.04 + Math.sin(t * 1.3) * 0.02, 0.05, -0.2, k);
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
