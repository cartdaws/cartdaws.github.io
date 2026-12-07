// Characters. Each one is a jointed rig (hips, knees, ankles, shoulders,
// elbows, wrists, fingers, neck, head) built from capsules and spheres, so the
// walk can bend knees and elbows, necks can stretch and heads can turn too far.
import * as THREE from 'three';

const geoCache = new Map();
function geo(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}
const capsule = (r, len) => geo(`cap${r}:${len}`, () => new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 10));
const sphere = (r) => geo(`sph${r}`, () => new THREE.SphereGeometry(r, 20, 14));
const box = (w, h, d) => geo(`box${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt, rb, h, s = 14) => geo(`cyl${rt}:${rb}:${h}:${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));

const phong = (color, opts = {}) => new THREE.MeshPhongMaterial({ color, shininess: 12, specular: 0x111111, ...opts });

export const MATERIALS = {
  skin: phong(0xcfc6bb, { emissive: 0x1a1714, shininess: 30, specular: 0x222222 }),
  skinGrey: phong(0xb9b4ad, { emissive: 0x121212, shininess: 40, specular: 0x333333 }),
  shirt: phong(0x8e2a22),
  apron: phong(0x3b4048),
  pants: phong(0x2c2e35, { emissive: 0x060607 }),
  shoes: phong(0x111112, { shininess: 60, specular: 0x444444 }),
  suit: phong(0x121214, { shininess: 25, specular: 0x222222 }),
  white: phong(0xf4f1e8),
  tie: phong(0x5a1414),
  smile: new THREE.MeshBasicMaterial({ color: 0x2a1512 }),
  plastic: phong(0xe9e3d8, { shininess: 110, specular: 0x666666, emissive: 0x0d0c0b }),
  badge: phong(0xd8b23a, { shininess: 80, specular: 0x555555 }),
};

function mesh(g, m, parent, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  parent.add(o);
  return o;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// Build a rig. p holds proportions and materials.
function buildRig(p) {
  const root = new THREE.Group();
  const legH = p.thigh + p.shin + 0.08;
  const hips = group(root, 0, legH, 0);
  const r = { root, hips, legs: [], arms: [], p };

  for (const side of [-1, 1]) {
    const thigh = group(hips, side * p.hipW, 0, 0);
    mesh(capsule(p.legR, p.thigh), p.pants, thigh, 0, -p.thigh / 2, 0);
    const knee = group(thigh, 0, -p.thigh, 0);
    if (p.joints) mesh(sphere(p.legR * 1.05), p.joints, knee);
    mesh(capsule(p.legR * 0.85, p.shin), p.shins || p.pants, knee, 0, -p.shin / 2, 0);
    const ankle = group(knee, 0, -p.shin, 0);
    mesh(box(p.legR * 2.1, 0.08, p.footL), p.shoes, ankle, 0, -0.04, p.footL * 0.3);
    r.legs.push({ thigh, knee, ankle, side });
    if (p.joints) mesh(sphere(p.legR * 1.15), p.joints, thigh);
  }

  const spine = group(hips, 0, 0, 0);
  r.spine = spine;
  p.torso(spine);
  const chest = group(spine, 0, p.torsoH, 0);
  r.chest = chest;

  for (const side of [-1, 1]) {
    const shoulder = group(chest, side * p.shoulderW, -0.04, 0);
    if (p.sleeve) mesh(capsule(p.armR * 1.35, p.sleeve), p.sleeveMat, shoulder, 0, -p.sleeve / 2 + 0.02, 0);
    mesh(capsule(p.armR, p.upper), p.upperMat || p.skinMat, shoulder, 0, -p.upper / 2, 0);
    if (p.joints) mesh(sphere(p.armR * 1.25), p.joints, shoulder);
    const elbow = group(shoulder, 0, -p.upper, 0);
    if (p.joints) mesh(sphere(p.armR * 1.05), p.joints, elbow);
    mesh(capsule(p.armR * 0.85, p.fore), p.foreMat || p.skinMat, elbow, 0, -p.fore / 2, 0);
    const wrist = group(elbow, 0, -p.fore, 0);
    mesh(box(p.armR * 2.2, 0.09, p.armR * 1.1), p.skinMat, wrist, 0, -0.045, 0);
    const fingers = [];
    if (p.finger > 0) {
      for (let f = 0; f < 4; f++) {
        const fg = group(wrist, (f - 1.5) * p.armR * 0.55, -0.085, 0);
        mesh(capsule(0.009, p.finger * (f === 0 || f === 3 ? 0.8 : 1)), p.skinMat, fg, 0, -p.finger / 2, 0);
        fingers.push(fg);
      }
    }
    r.arms.push({ shoulder, elbow, wrist, fingers, side });
  }

  const neck = group(chest, 0, 0, 0);
  const neckMesh = mesh(capsule(p.neckR, p.neck), p.neckMat || p.skinMat, neck, 0, p.neck / 2, 0);
  const head = group(neck, 0, p.neck, 0);
  const skull = mesh(sphere(p.headR), p.headMat || p.skinMat, head, 0, p.headR * p.headScale[1] * 0.8, 0);
  skull.scale.set(...p.headScale);
  r.neck = neck; r.neckMesh = neckMesh; r.head = head; r.skull = skull;
  if (p.decorate) p.decorate(r);
  return r;
}

// ---------------------------------------------------------------- clerk
export function makeClerk(rand = Math.random) {
  const M = MATERIALS;
  const shirt = rand() < 0.15 ? phong(0x7a2620) : M.shirt;
  const r = buildRig({
    thigh: 0.5, shin: 0.5, hipW: 0.11, legR: 0.075, footL: 0.26,
    torsoH: 0.66, shoulderW: 0.25, armR: 0.045, upper: 0.36, fore: 0.5, finger: 0.13,
    sleeve: 0.2, sleeveMat: shirt,
    neck: 0.24, neckR: 0.05, headR: 0.16, headScale: [1, 1.28, 1.08],
    pants: M.pants, shoes: M.shoes, skinMat: M.skin,
    torso(spine) {
      const t = mesh(cyl(0.24, 0.2, 0.68, 16), shirt, spine, 0, 0.34, 0);
      t.scale.z = 0.62;
      const apron = mesh(box(0.36, 0.78, 0.02), M.apron, spine, 0, 0.16, 0.135);
      apron.rotation.x = -0.04;
      mesh(box(0.08, 0.05, 0.012), M.badge, spine, 0.1, 0.5, 0.15);
      mesh(box(0.012, 0.36, 0.01), M.apron, spine, -0.08, 0.6, 0.14).rotation.z = 0.15;
      mesh(box(0.012, 0.36, 0.01), M.apron, spine, 0.08, 0.6, 0.14).rotation.z = -0.15;
    },
    decorate(r) {
      // no face, only a small polite smile
      const smile = mesh(geo('smile', () => new THREE.TorusGeometry(0.05, 0.006, 4, 18, Math.PI)), M.smile, r.head, 0, 0.12, 0.163);
      smile.rotation.z = Math.PI;
      smile.castShadow = false;
      const collar = mesh(geo('collar', () => new THREE.TorusGeometry(0.075, 0.02, 6, 16)), shirt, r.neck, 0, 0.02, 0);
      collar.rotation.x = Math.PI / 2;
      if (rand() < 0.35) { // store cap
        mesh(cyl(0.16, 0.165, 0.09, 16), shirt, r.head, 0, 0.3, 0);
        mesh(box(0.2, 0.015, 0.12), shirt, r.head, 0, 0.26, 0.17);
      }
    },
  });
  const s = 0.95 + rand() * 0.15;
  r.root.scale.setScalar(s);
  return r;
}

// ---------------------------------------------------------------- night manager
export function makeManager() {
  const M = MATERIALS;
  return buildRig({
    thigh: 0.66, shin: 0.66, hipW: 0.09, legR: 0.06, footL: 0.3,
    torsoH: 0.74, shoulderW: 0.22, armR: 0.04, upper: 0.48, fore: 0.62, finger: 0.22,
    upperMat: M.suit, foreMat: M.suit,
    neck: 0.42, neckR: 0.04, headR: 0.14, headScale: [0.9, 1.75, 1.0],
    pants: M.suit, shoes: M.shoes, skinMat: M.skinGrey,
    torso(spine) {
      const t = mesh(box(0.4, 0.76, 0.2), M.suit, spine, 0, 0.38, 0);
      t.scale.x = 1;
      mesh(box(0.1, 0.6, 0.01), M.white, spine, 0, 0.46, 0.102);
      mesh(box(0.035, 0.46, 0.012), M.tie, spine, 0, 0.44, 0.11);
      for (const side of [-1, 1]) {
        const lapel = mesh(box(0.07, 0.36, 0.012), M.suit, spine, side * 0.07, 0.56, 0.112);
        lapel.rotation.z = side * 0.35;
      }
    },
  });
}

// ---------------------------------------------------------------- mannequin
export function makeMannequin(rand = Math.random) {
  const M = MATERIALS;
  const dressed = rand() < 0.5 ? phong([0x6b7b8c, 0x8a6f5a, 0x4f5d4a, 0xc89f9f, 0xd8cfae][Math.floor(rand() * 5)]) : null;
  const r = buildRig({
    thigh: 0.46, shin: 0.46, hipW: 0.1, legR: 0.065, footL: 0.22,
    torsoH: 0.6, shoulderW: 0.21, armR: 0.04, upper: 0.32, fore: 0.3, finger: 0,
    neck: 0.16, neckR: 0.045, headR: 0.13, headScale: [0.92, 1.25, 1.0],
    pants: M.plastic, shoes: M.plastic, skinMat: M.plastic, joints: M.plastic,
    upperMat: dressed || M.plastic,
    torso(spine) {
      mesh(cyl(0.15, 0.17, 0.2, 16), M.plastic, spine, 0, 0.05, 0).scale.z = 0.7;
      const chest = mesh(cyl(0.22, 0.14, 0.42, 16), dressed || M.plastic, spine, 0, 0.38, 0);
      chest.scale.z = 0.62;
    },
  });
  r.root.scale.setScalar(0.98 + rand() * 0.08);
  return r;
}

// ---------------------------------------------------------------- regular
// Someone who came in shopping a long time ago and stopped. Ordinary clothes
// gone grey with dust, a paper bag still in one hand, head bowed.
export function makeRegular(rand = Math.random) {
  const M = MATERIALS;
  const coat = phong([0x4a4f45, 0x5b4a3c, 0x3d4652, 0x6a5f55, 0x55394a][Math.floor(rand() * 5)], { emissive: 0x050505 });
  const jeans = phong(0x2f3a4c);
  const skin = phong(0xb7b0a4, { emissive: 0x0c0b0a, shininess: 6 });
  const r = buildRig({
    thigh: 0.47, shin: 0.48, hipW: 0.1, legR: 0.072, footL: 0.25,
    torsoH: 0.62, shoulderW: 0.23, armR: 0.045, upper: 0.33, fore: 0.32, finger: 0.09,
    sleeve: 0.62, sleeveMat: coat,
    neck: 0.12, neckR: 0.05, headR: 0.125, headScale: [0.95, 1.12, 1.05],
    pants: jeans, shoes: M.shoes, skinMat: skin, foreMat: coat,
    torso(spine) {
      const t = mesh(cyl(0.23, 0.21, 0.74, 16), coat, spine, 0, 0.3, 0);
      t.scale.z = 0.66;
      mesh(box(0.012, 0.66, 0.01), M.shoes, spine, 0, 0.3, 0.155);
    },
    decorate(r) {
      for (const side of [-1, 1]) {
        const eye = mesh(sphere(0.022), M.smile, r.head, side * 0.045, 0.11, 0.115);
        eye.scale.z = 0.4; eye.castShadow = false;
      }
      // hair
      const hair = mesh(sphere(0.13), phong([0x2a2420, 0x6b6157, 0xbab2a6][Math.floor(rand() * 3)]), r.head, 0, 0.15, -0.02);
      hair.scale.set(1.0, 0.9, 1.05);
      // a paper bag
      const bag = mesh(box(0.26, 0.3, 0.14), phong(0x9c7a52), r.arms[1].wrist, 0, -0.24, 0);
      bag.rotation.y = 0.2;
    },
  });
  r.root.scale.setScalar(0.94 + rand() * 0.12);
  return r;
}

// ---------------------------------------------------------------- animation
// A procedural walk. phase advances with distance; amt 0..1 is how much of a
// stride to take; style tweaks the gait.
export function animate(r, { phase = 0, amt = 0, dt = 0.016, time = 0, reach = 0, stretch = 0, lean = 0, headTurn = 0, headTilt = 0, run = 0 }) {
  const k = Math.min(1, dt * 10);
  const stride = 0.55 + run * 0.35;
  for (const leg of r.legs) {
    const ph = phase + (leg.side < 0 ? 0 : Math.PI);
    const swing = Math.sin(ph) * stride * amt;
    const bend = Math.max(0, Math.sin(ph + 1.2)) * (0.9 + run * 0.6) * amt;
    leg.thigh.rotation.x += (-swing - lean * 0.3 - bend * 0.25 - leg.thigh.rotation.x) * k;
    leg.knee.rotation.x += (bend + lean * 0.2 - leg.knee.rotation.x) * k;
    leg.ankle.rotation.x += (-bend * 0.4 - leg.ankle.rotation.x) * k;
  }
  r.hips.position.y = (r.p.thigh + r.p.shin + 0.08) * (1 - lean * 0.08) + Math.abs(Math.cos(phase)) * 0.035 * amt;
  r.spine.rotation.x += (lean - r.spine.rotation.x) * k;
  r.spine.rotation.y = Math.sin(phase) * 0.08 * amt;
  for (const arm of r.arms) {
    const ph = phase + (arm.side < 0 ? Math.PI : 0);
    const swing = Math.sin(ph) * 0.45 * amt;
    const targetS = reach ? -1.35 * reach + swing * 0.15 : -swing;
    arm.shoulder.rotation.x += (targetS - arm.shoulder.rotation.x) * k;
    arm.shoulder.rotation.z += ((reach ? arm.side * 0.12 : arm.side * 0.06) - arm.shoulder.rotation.z) * k;
    const elbow = reach ? -0.15 : -0.15 - Math.max(0, -Math.sin(ph)) * 0.5 * amt;
    arm.elbow.rotation.x += (elbow - arm.elbow.rotation.x) * k;
    arm.fingers.forEach((f, i) => {
      const spread = reach ? (i - 1.5) * 0.18 : (i - 1.5) * 0.05;
      f.rotation.z += (spread - f.rotation.z) * k;
      f.rotation.x += ((reach ? -0.3 - Math.sin(time * 8 + i) * 0.2 : -0.15) - f.rotation.x) * k;
    });
  }
  // necks stretch when they hunt
  const ns = 1 + stretch * 0.9;
  r.neckMesh.scale.y += (ns - r.neckMesh.scale.y) * k;
  r.neckMesh.position.y = r.p.neck * r.neckMesh.scale.y / 2;
  r.head.position.y = r.p.neck * r.neckMesh.scale.y;
  r.head.rotation.y += (headTurn - r.head.rotation.y) * Math.min(1, dt * 6);
  r.head.rotation.z += (headTilt - r.head.rotation.z) * Math.min(1, dt * 6);
}

// A frozen, random display pose for mannequins.
export function randomPose(r, rand = Math.random) {
  for (const leg of r.legs) {
    leg.thigh.rotation.x = (rand() - 0.5) * 0.8;
    leg.knee.rotation.x = rand() * 0.6;
  }
  for (const arm of r.arms) {
    arm.shoulder.rotation.x = (rand() - 0.7) * 2.2;
    arm.shoulder.rotation.z = arm.side * rand() * 0.9;
    arm.elbow.rotation.x = -rand() * 1.4;
  }
  r.head.rotation.y = (rand() - 0.5) * 1.6;
  r.head.rotation.z = (rand() - 0.5) * 0.5;
  r.spine.rotation.y = (rand() - 0.5) * 0.4;
}
