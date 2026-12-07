// The people of the town, and what they do.
import * as THREE from 'three';
import { box, rbox, cyl, sph, cap, Parts, VC, glow, shadowMat } from './world.js';

const SKIN = [0xf6d2b8, 0xeec0a0, 0xe0aa84, 0xc8916a, 0xa87250, 0x8a5a3c, 0x6a4430, 0xf2c8a8];
const HAIR = [0x2a1e18, 0x4a3022, 0x6a4428, 0x8a5a30, 0xc89a5a, 0xe0c080, 0xa8442a, 0x9a9a9a, 0xd8d8d4, 0x1a1414];
const EYE = [0x3a2a1e, 0x4a6a8a, 0x4a7a4a, 0x2a2a2a, 0x7a5a3a];
const TOP = [0xe0607a, 0x7ac4c0, 0xffd860, 0x8a9ae8, 0x6aa86a, 0xf2f0ea, 0x5ab0e0, 0x9a6ab8, 0xf27aa0, 0x5a7aa8, 0xa8d8b8, 0xd85a4a];
const COAT = [0x8a5a3a, 0x3a4a6a, 0x7a2a3a, 0x5a6a4a, 0xc8a878, 0x4a4a52, 0xd8c8a8];
const LEGS = [0x3a4a6a, 0x5a4a3a, 0x2e2a30, 0x7a7a80, 0x4a5a3a, 0x6a5a8a, 0xc8b898];
const SKIRT = [0x7a3a5a, 0x3a5a7a, 0xd8a848, 0x5a3a2a, 0x8a8ab8, 0xe08a8a];
const SHOE = [0x2a2224, 0x5a3a2a, 0xe8e4dc, 0x8a2a2a, 0x3a3a48];
export const NAMES = ['Ada', 'Bert', 'Clara', 'Dev', 'Edie', 'Frank', 'Gwen', 'Hal', 'Iris', 'Jonah', 'Kit', 'Lou', 'Mabel', 'Ned', 'Olive', 'Pip', 'Rosa', 'Sam', 'Tess', 'Vic', 'Wren', 'Yusuf', 'Zara', 'Otto', 'June', 'Mo', 'Bea', 'Cass', 'Dot', 'Elif', 'Arlo', 'Nia', 'Ruth', 'Theo', 'Ivy', 'Kofi', 'Lena', 'Milo', 'Priya', 'Saul'];

// a little seeded random, so the same person always looks the same
const rng = (seed) => { seed = Math.abs(Math.floor(seed)) % 2147483646 + 1; return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; };
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

// body sizes (before each person's own height is applied)
const HIP = 0.94, THIGH = 0.42, SHIN = 0.42, SOLE = 0.06, SIT_HIP = 0.115;

function mesh(P) { const m = P.mesh(VC); return m; }
function pivot(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

// build a person's body: a little tree of joints, each holding one merged, vertex-coloured mesh
export function personModel(seed, look = 'alive') {
  const r = rng(seed * 7919 + 13), pk = (a) => a[Math.floor(r() * a.length)];
  const h = 0.9 + r() * 0.12, w = 0.9 + r() * 0.22;
  const longish = r() < 0.5;
  let skin = pk(SKIN), hair = pk(HAIR), eye = pk(EYE), top = pk(TOP), legs = pk(LEGS), shoe = pk(SHOE);
  const coat = r() < 0.28, coatC = pk(COAT), skirt = !coat && r() < (longish ? 0.45 : 0.04), skirtC = pk(SKIRT);
  const sleeves = coat || r() < 0.55, stripes = !coat && r() < 0.25, stripeC = pk(TOP);
  const scarf = r() < 0.22, scarfC = pk(TOP), beanie = r() < 0.16, beanieC = pk(TOP);
  const glasses = r() < 0.25, beard = !longish && r() < 0.32, belly = r() < 0.2;
  const style = longish ? pk([1, 1, 2, 3, 0, 5]) : pk([0, 0, 4, 5, 0, 1]);
  const tights = skirt ? pk([skin, 0x2a2a30, 0x6a4a5a]) : legs;
  // drained, and worse
  const cloth = (c) => (look === 'alive' ? c : mix(c, look === 'dead' ? 0x7a7874 : 0xa8a8a4, look === 'dead' ? 0.6 : 0.5));
  if (look !== 'alive') { skin = mix(skin, look === 'dead' ? 0xb4bcb0 : 0xdcdad4, look === 'dead' ? 0.8 : 0.7); hair = mix(hair, 0x9a9a98, 0.4); eye = look === 'dead' ? 0x140404 : 0xd0d0cc; }
  top = cloth(top); legs = cloth(legs); shoe = cloth(shoe);
  const coatK = cloth(coatC), skirtK = cloth(skirtC), stripeK = cloth(stripeC), scarfK = cloth(scarfC), beanieK = cloth(beanieC), tightsK = tights === legs ? legs : skirt && tights !== skin ? cloth(tights) : skin;
  const upper = coat ? coatK : top, sleeveC = coat ? coatK : top, foreC = sleeves ? sleeveC : skin;
  const blood = 0x6a0008;

  const g = new THREE.Group(), root = pivot(g); root.scale.setScalar(h);
  const J = { root, h, w };
  // hips
  J.hips = pivot(root, 0, HIP, 0);
  let P = new Parts();
  P.add(rbox(0.29, 0.17, 0.19, 0.06), coat ? coatK : skirt ? skirtK : legs, 0, 0, 0, 0, 0, 0, w, 1, 1);
  if (!coat && !skirt) P.add(box(0.29 * w + 0.012, 0.03, 0.2), cloth(0x4a3020), 0, 0.07, 0);
  if (skirt) P.add(cyl(0.16, 0.22, 0.2, 14), skirtK, 0, -0.04, 0, 0, 0, 0, w, 1, 0.78);
  if (coat) P.add(cyl(0.17, 0.2, 0.26, 14), coatK, 0, -0.05, 0, 0, 0, 0, w, 1, 0.74);
  J.hips.add(mesh(P));
  // legs
  const leg = (s) => {
    const thigh = pivot(J.hips, s * 0.09 * w, -0.04, 0);
    P = new Parts();
    P.add(sph(0.08, 10, 8), skirt ? tightsK : legs, 0, 0, 0);
    P.add(cyl(0.078, 0.062, THIGH, 10), skirt ? tightsK : legs, 0, -THIGH / 2, 0);
    if (skirt) P.add(cyl(0.104, 0.11, 0.24, 10), skirtK, 0, -0.1, 0);
    if (coat) P.add(cyl(0.1, 0.106, 0.3, 10), coatK, 0, -0.13, 0);
    thigh.add(mesh(P));
    const shin = pivot(thigh, 0, -THIGH, 0);
    P = new Parts();
    P.add(sph(0.064, 10, 8), tightsK, 0, 0, 0);
    P.add(cyl(0.06, 0.047, SHIN, 10), tightsK, 0, -SHIN / 2, 0);
    if (!skirt) P.add(cyl(0.056, 0.056, 0.03, 10), mix(legs, 0x000000, 0.15), 0, -SHIN + 0.025, 0);
    shin.add(mesh(P));
    const foot = pivot(shin, 0, -SHIN, 0);
    P = new Parts();
    P.add(rbox(0.105, 0.075, 0.25, 0.03), shoe, 0, -0.0225, 0.045);
    P.add(box(0.11, 0.016, 0.256), mix(shoe, 0x000000, 0.35), 0, -0.053, 0.045);
    foot.add(mesh(P));
    return { thigh, shin, foot };
  };
  J.L = leg(-1); J.R = leg(1);
  // body
  J.torso = pivot(J.hips, 0, 0.07, 0);
  P = new Parts();
  P.add(cyl(0.165, 0.135, 0.42, 14), upper, 0, 0.21, 0, 0, 0, 0, w, 1, 0.62);
  P.add(sph(0.165, 14, 8), upper, 0, 0.41, 0, 0, 0, 0, w * 1.02, 0.36, 0.64);
  if (belly) P.add(sph(0.15, 12, 8), upper, 0, 0.13, 0.03, 0, 0, 0, w, 0.85, 0.7);
  P.add(cyl(0.05, 0.055, 0.12, 10), skin, 0, 0.5, 0);
  if (stripes) for (const y of [0.11, 0.21, 0.31]) { const rr = 0.135 + 0.03 * (y / 0.42) + 0.004; P.add(cyl(rr, rr - 0.002, 0.045, 14), stripeK, 0, y, 0, 0, 0, 0, w, 1, 0.62); }
  if (coat) {
    for (const y of [0.12, 0.22, 0.32]) { const rr = (0.135 + 0.03 * (y / 0.42)) * 0.62; P.add(sph(0.012, 6, 4), mix(coatK, 0x000000, 0.4), 0, y, rr + 0.004); }
    P.add(new THREE.TorusGeometry(0.075, 0.025, 6, 14), coatK, 0, 0.46, 0, Math.PI / 2, 0, 0, w, 1, 0.9);
  } else if (!scarf) P.add(sph(0.04, 8, 6), skin, 0, 0.44, 0.087, 0, 0, 0, 1, 1.2, 0.35);
  if (scarf) {
    P.add(new THREE.TorusGeometry(0.068, 0.032, 8, 16), scarfK, 0, 0.47, 0, Math.PI / 2);
    P.add(rbox(0.07, 0.22, 0.03, 0.012), scarfK, 0.05, 0.36, 0.112, -0.12, 0, 0.08);
  }
  if (look === 'dead') for (const [x, y, rr] of [[0, 0.3, 0.07], [0.06, 0.18, 0.05], [-0.07, 0.36, 0.04], [0.02, 0.08, 0.06]]) P.add(sph(rr, 8, 6), blood, x, y, 0.1 - y * 0.03, 0, 0, 0, 1, 1, 0.28);
  J.torso.add(mesh(P));
  // arms
  const arm = (s) => {
    const up = pivot(J.torso, s * (0.165 * w + 0.022), 0.41, 0);
    P = new Parts();
    P.add(sph(0.06, 10, 8), sleeveC, 0, 0, 0);
    P.add(cyl(0.056, 0.047, 0.32, 10), sleeveC, 0, -0.16, 0);
    up.add(mesh(P));
    const fore = pivot(up, 0, -0.32, 0);
    P = new Parts();
    P.add(sph(0.048, 10, 8), foreC, 0, 0, 0);
    P.add(cyl(0.046, 0.037, 0.27, 10), foreC, 0, -0.135, 0);
    if (sleeves) P.add(cyl(0.05, 0.05, 0.03, 10), mix(sleeveC, 0x000000, 0.15), 0, -0.255, 0);
    P.add(sph(0.047, 10, 8), skin, 0, -0.31, 0.005, 0, 0, 0, 0.55, 1.15, 0.75);
    P.add(sph(0.018, 6, 5), skin, -s * 0.012, -0.29, 0.036);
    if (look === 'dead') P.add(sph(0.04, 6, 5), blood, 0, -0.3, 0.01, 0, 0, 0, 0.6, 0.8, 0.8);
    fore.add(mesh(P));
    return { up, fore };
  };
  J.LA = arm(-1); J.RA = arm(1);
  // head
  J.head = pivot(J.torso, 0, 0.52, 0);
  P = new Parts();
  P.add(sph(0.118, 16, 12), skin, 0, 0.125, 0, 0, 0, 0, 0.92, 1.06, 1);
  P.add(sph(0.085, 12, 10), skin, 0, 0.065, 0.022, 0, 0, 0, 1, 0.85, 1);
  P.add(sph(0.022, 8, 6), mix(skin, 0x000000, 0.04), 0, 0.106, 0.12, 0, 0, 0, 0.85, 1.1, 1);
  if (style !== 1 || beanie) for (const s of [-1, 1]) P.add(sph(0.03, 8, 6), skin, s * 0.108, 0.115, -0.005, 0, 0, 0, 0.5, 1, 0.75);
  for (const s of [-1, 1]) P.add(box(0.04, 0.009, 0.012), hair, s * 0.044, look === 'alive' ? 0.172 : 0.168, 0.101, 0, 0, -s * (look === 'alive' ? 0.1 : -0.15));
  if (look === 'alive') {
    for (const s of [-1, 1]) P.add(sph(0.02, 8, 6), 0xf09a9a, s * 0.06, 0.085, 0.091, 0, 0, 0, 1, 0.6, 0.25);
    P.add(box(0.026, 0.008, 0.01), 0x8a3a3a, 0, 0.058, 0.106);
    for (const s of [-1, 1]) P.add(box(0.014, 0.008, 0.01), 0x8a3a3a, s * 0.018, 0.062, 0.104, 0, 0, s * 0.5);
  } else if (look === 'pale') {
    P.add(box(0.036, 0.007, 0.01), 0x6a5a5a, 0, 0.058, 0.106);
    for (const s of [-1, 1]) P.add(sph(0.018, 8, 6), 0x8a7a8a, s * 0.042, 0.114, 0.1, 0, 0, 0, 1.1, 0.5, 0.3);
  } else {
    P.add(sph(0.022, 8, 6), 0x140404, 0, 0.052, 0.1, 0, 0, 0, 1, 1.4, 0.5);
    for (const s of [-1, 1]) P.add(box(0.008, 0.05, 0.006), blood, s * 0.042, 0.1, 0.109);
    P.add(box(0.01, 0.06, 0.006), blood, 0.008, 0.02, 0.098);
  }
  // hair
  const capHair = () => P.add(new THREE.SphereGeometry(0.127, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hair, 0, 0.128, -0.006, -0.6, 0, 0, 0.95, 1.06, 1.06);
  if (beanie) {
    P.add(new THREE.SphereGeometry(0.136, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), beanieK, 0, 0.175, -0.005, -0.15, 0, 0, 0.96, 1, 1.02);
    P.add(cyl(0.137, 0.137, 0.045, 16), mix(beanieK, 0xffffff, 0.25), 0, 0.175, -0.005, -0.15, 0, 0, 0.96, 1, 1.02);
    P.add(sph(0.04, 8, 6), 0xf6f0e6, 0, 0.31, -0.03);
  } else if (style !== 4) capHair();
  if (style === 1) { P.add(rbox(0.23, 0.26, 0.06, 0.03), hair, 0, 0.04, -0.1); for (const s of [-1, 1]) P.add(rbox(0.04, 0.2, 0.09, 0.02), hair, s * 0.112, 0.07, -0.03); }
  if (style === 2 && !beanie) P.add(sph(0.055, 10, 8), hair, 0, 0.245, -0.07);
  if (style === 3) { P.add(cap(0.035, 0.14, 3, 8), hair, 0, 0.06, -0.15, 0.35, 0, 0); P.add(cyl(0.038, 0.038, 0.02, 8), 0xe0607a, 0, 0.13, -0.13, 0.35, 0, 0); }
  if (style === 4 && !beanie) P.add(new THREE.SphereGeometry(0.122, 16, 4, Math.PI - 0.3, Math.PI + 0.6, Math.PI * 0.32, Math.PI * 0.24), hair, 0, 0.125, 0, 0, 0, 0, 0.94, 1.06, 1.02);
  if (style === 5 && !beanie) for (let k = 0; k < 10; k++) { const a = k * 2.4, el = 0.35 + (k % 3) * 0.3; P.add(sph(0.045, 7, 5), hair, Math.cos(a) * Math.sin(el) * 0.11, 0.13 + Math.cos(el) * 0.12, Math.sin(a) * Math.sin(el) * 0.1 - 0.02); }
  if (beard) { P.add(sph(0.075, 12, 8), hair, 0, 0.03, 0.035, 0, 0, 0, 1.15, 0.85, 1); P.add(box(0.05, 0.013, 0.014), hair, 0, 0.076, 0.11); }
  if (glasses) {
    for (const s of [-1, 1]) { P.add(new THREE.TorusGeometry(0.025, 0.0045, 6, 14), 0x2a2224, s * 0.042, 0.135, 0.124); P.add(box(0.006, 0.006, 0.12), 0x2a2224, s * 0.0875, 0.14, 0.065, 0, s * 0.28, 0); }
    P.add(box(0.03, 0.006, 0.006), 0x2a2224, 0, 0.14, 0.126);
  }
  J.head.add(mesh(P));
  // eyes on their own, so they can blink
  J.eyes = pivot(J.head, 0, 0.135, 0);
  P = new Parts();
  for (const s of [-1, 1]) {
    P.add(sph(0.021, 10, 8), look === 'dead' ? 0x1a0606 : 0xffffff, s * 0.042, 0, 0.104, 0, 0, 0, 1, 1.1, 0.5);
    if (look !== 'dead') P.add(sph(0.0125, 8, 6), eye, s * 0.042, -0.002, 0.111, 0, 0, 0, look === 'pale' ? 0.7 : 1, look === 'pale' ? 0.7 : 1, 0.5);
    if (look === 'alive') P.add(sph(0.004, 5, 4), 0xffffff, s * 0.042 - 0.004, 0.004, 0.1175);
  }
  J.eyes.add(mesh(P));
  return { g, J };
}

// how far below the hip joint the lowest bit of a foot is
function legDrop(t, s, f) {
  const u = t + s + f;
  return THIGH * Math.cos(t) + SHIN * Math.cos(t + s) + Math.max(SOLE * Math.cos(u) - 0.08 * Math.sin(u), SOLE * Math.cos(u) + 0.17 * Math.sin(u));
}
const set = (o, x = 0, y = 0, z = 0) => o.rotation.set(x, y, z);

function pose(p, kind, t = 0) {
  const J = p.J;
  if (kind === 'walk' || kind === 'run') {
    const run = kind === 'run', A = run ? 0.8 : 0.48, K = run ? 1.3 : 0.75;
    const leg = (L, ph) => {
      const a = Math.sin(ph) * A, sw = Math.cos(ph) < 0, s = Math.max(0, -Math.cos(ph)) * K + (run ? 0.25 : 0.05);
      const f = sw ? -(a + s) * 0.5 : -(a + s);
      set(L.thigh, a); set(L.shin, s); set(L.foot, f);
      return legDrop(a, s, f);
    };
    const d = Math.max(leg(J.L, t), leg(J.R, t + Math.PI));
    J.hips.position.set(0, 0.04 + d, 0);
    set(J.hips, 0, Math.sin(t) * 0.08, 0);
    const a = Math.sin(t) * A;
    set(J.LA.up, -a * 0.9, 0, -0.07); set(J.RA.up, a * 0.9, 0, 0.07);
    set(J.LA.fore, run ? -1.3 : -0.25 - Math.max(0, a) * 0.4); set(J.RA.fore, run ? -1.3 : -0.25 - Math.max(0, -a) * 0.4);
    set(J.torso, run ? 0.22 : 0.04, -Math.sin(t) * 0.1, 0); set(J.head, run ? -0.12 : -0.03, Math.sin(t) * 0.06, 0);
  } else if (kind === 'stand') {
    for (const L of [J.L, J.R]) { set(L.thigh); set(L.shin); set(L.foot); }
    J.hips.position.set(0, HIP + Math.sin(t * 1.6) * 0.003, 0); set(J.hips);
    set(J.LA.up, Math.sin(t * 0.7) * 0.03, 0, -0.07); set(J.RA.up, -Math.sin(t * 0.7) * 0.03, 0, 0.07); set(J.LA.fore, -0.12); set(J.RA.fore, -0.12);
    set(J.torso, Math.sin(t * 0.5) * 0.01); set(J.head, 0, Math.sin(t * 0.3) * 0.35, 0);
  } else {
    // sitting of some kind; the chair gives the seat height and the floor below it
    set(J.hips);
    const strap = kind === 'strap' || kind === 'squirm' || kind === 'dead';
    J.hips.position.set(0, strap ? SIT_HIP - 0.025 : SIT_HIP, 0);
    if (strap) {
      for (const L of [J.L, J.R]) { set(L.thigh, -1.57); set(L.shin, 0.6); set(L.foot, 0); }
    } else {
      const phi = 1.42, D = SIT_HIP - 0.04 + p.seatDrop / J.h;
      const c = Math.max(-1, Math.min(1, (D - THIGH * Math.cos(phi) - SOLE) / SHIN)), th = -Math.acos(c);
      for (const [L, s] of [[J.L, 1], [J.R, -1]]) { set(L.thigh, -phi, s * 0.06, 0); set(L.shin, th + phi); set(L.foot, -th); }
    }
    if (kind === 'sit') {
      set(J.torso, -0.08); set(J.head, 0.04, Math.sin(t * 0.4) * 0.3, 0);
      set(J.LA.up, -0.25, 0, 0.12); set(J.RA.up, -0.25, 0, -0.12); set(J.LA.fore, -0.6); set(J.RA.fore, -0.6);
    } else if (strap) {
      const w = kind === 'squirm' ? Math.sin(t * 9) * 0.12 : kind === 'dead' ? 0 : Math.sin(t * 2) * 0.02;
      set(J.torso, -0.22 + w * 0.5, w, kind === 'dead' ? 0.1 : 0);
      if (kind === 'dead') { set(J.head, 0.55, 0.2, 0.45); set(J.LA.up, 0.1, 0, -0.35); set(J.RA.up, 0.1, 0, 0.35); set(J.LA.fore, -0.9); set(J.RA.fore, -0.9); }
      else { set(J.head, -0.15 + w, w * 2, w); set(J.LA.up, 0.05, 0, -0.5 + w); set(J.RA.up, 0.05, 0, 0.5 - w); set(J.LA.fore, -1.35); set(J.RA.fore, -1.35); }
    }
  }
}

let nextId = 1;
export class Person {
  constructor(world, opt = {}) {
    this.world = world;
    this.id = opt.id || `p${Date.now().toString(36)}${nextId++}`;
    this.seed = opt.seed || Math.floor(Math.random() * 1e6) + 1;
    this.name = opt.name || NAMES[this.seed % NAMES.length];
    this.look = opt.look || 'alive';
    this.g = new THREE.Group(); world.scene.add(this.g);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), shadowMat); this.shadow.rotation.x = -Math.PI / 2; this.g.add(this.shadow);
    this.build();
    this.x = opt.x ?? 0; this.z = opt.z ?? 0; this.y = world.groundY(this.x, this.z); this.yaw = 0; this.t = Math.random() * 6;
    this.state = opt.state || 'wander'; this.wp = Math.floor(Math.random() * 12); this.speed = 1.25 + Math.random() * 0.35;
    this.goal = null; this.seat = null; this.machine = -1; this.timer = 0; this.dead = false; this.sitY = 0; this.seatDrop = 0.4;
    this.blink = 2 + Math.random() * 3; this.lookYaw = 0;
    this.place();
  }
  build() {
    if (this.model) { this.g.remove(this.model); this.model.traverse((o) => o.geometry?.dispose()); }
    const m = personModel(this.seed, this.look); this.model = m.g; this.J = m.J; this.g.add(this.model);
  }
  get pale() { return this.look !== 'alive'; }
  makePale() { if (this.look === 'alive') { this.look = 'pale'; this.build(); } }
  makeDead() { this.look = 'dead'; this.dead = true; this.build(); }
  place(y = null) {
    const gy = this.world.groundY(this.x, this.z);
    this.g.position.set(this.x, y ?? this.y, this.z); this.g.rotation.y = this.yaw;
    this.shadow.position.y = gy - this.g.position.y + 0.006;
  }
  remove() { this.world.scene.remove(this.g); this.model.traverse((o) => o.geometry?.dispose()); this.shadow.geometry.dispose(); this.gone = true; }
  face(dx, dz, dt, k = 10) { const want = Math.atan2(dx, dz); let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * k); }
  // walk straight at a point (used when the way is clear)
  stepTo(x, z, dt, speed) {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    const s = Math.min(d, speed * dt); this.x += dx / d * s; this.z += dz / d * s; this.face(dx, dz, dt);
    return d < 0.15;
  }
  // walk along a field (downhill towards its goal). Returns true on arrival.
  follow(f, dt, speed) {
    const w = this.world, { here, next } = w.downhill(f, this.x, this.z);
    if (here === 0 || !next) return true;
    this.stepTo(next[0], next[1], dt, speed);
    return false;
  }
  // sit on a seat whose top is at y
  sitAt(x, z, yaw, y, kind = 'sit') { this.x = x; this.z = z; this.yaw = yaw; this.sitY = y; this.seatDrop = y - this.world.groundY(x, z); this.place(y); this.sitKind = kind; }
  update(dt, ctx) {
    this.t += dt;
    const w = this.world, sp = this.speed;
    let moving = false, run = false;
    switch (this.state) {
      case 'wander': {
        const loop = w.walkLoop, [x, z] = loop[this.wp];
        if (this.stepTo(x, z, dt, sp * (this.pale ? 0.55 : 0.8))) this.wp = (this.wp + 1) % loop.length;
        moving = true; break;
      }
      case 'linger': { this.timer -= dt; if (this.timer <= 0) this.state = 'wander'; break; }
      case 'goto': { // along a named field; then onArrive
        if (this.follow(this.goal.f, dt, sp)) { const g = this.goal; this.goal = null; g.arrive(this); } else moving = true;
        break;
      }
      case 'follow': {
        const p = w.player, d = Math.hypot(p.x - this.x, p.z - this.z);
        if (d > 1.4 + (this.slot || 0) * 0.7) {
          if (d < 3 && ctx.clearTo(this.x, this.z, p.x, p.z)) this.stepTo(p.x, p.z, dt, sp * 2.4);
          else this.follow(ctx.playerField(), dt, sp * 2.4);
          moving = true; run = d > 4;
        } else this.face(p.x - this.x, p.z - this.z, dt, 4);
        if (d > 30) { this.x = p.x + 1; this.z = p.z; }
        break;
      }
      case 'escape': {
        const sp2 = 3.0 * ctx.flee;
        if (this.timer > 0) { this.timer -= dt; this.squirmAtDoor = true; } else {
          this.squirmAtDoor = false;
          if (this.follow(ctx.exitField(), dt, sp2)) { this.state = 'escaped'; break; }
          if (ctx.locks && this.z > -1.0 && this.z < 0.6 && Math.abs(this.x) < 1.2 && !this.fought) { this.fought = true; this.timer = 4; }
        }
        moving = this.timer <= 0; run = true;
        break;
      }
      case 'seated': case 'waiting': case 'body': break;
    }
    this.fleeing = this.state === 'escape';
    const sitting = this.state === 'seated' || this.state === 'waiting' || this.state === 'body';
    if (!sitting) { const gy = w.groundY(this.x, this.z); this.y += (gy - this.y) * Math.min(1, dt * 12); }
    this.place(sitting ? this.sitY : this.y);
    if (this.state === 'seated') pose(this, this.sitKind || 'strap', this.t);
    else if (this.state === 'waiting') pose(this, 'sit', this.t);
    else if (this.state === 'body') pose(this, 'dead', 0);
    else if (this.squirmAtDoor) { pose(this, 'stand', this.t); this.J.torso.rotation.z = Math.sin(this.t * 9) * 0.15; this.J.LA.up.rotation.x = this.J.RA.up.rotation.x = -2.2 + Math.sin(this.t * 11) * 0.3; }
    else if (moving) { this.walkT = (this.walkT || 0) + dt * (run ? 10 : 6.2) * (this.pale && !run ? 0.75 : 1); pose(this, run ? 'run' : 'walk', this.walkT); }
    else pose(this, 'stand', this.t);
    // drained ones stoop, and watch you go by
    const J = this.J;
    if (this.pale && !this.dead && this.state !== 'seated') {
      J.torso.rotation.x += 0.22; J.head.rotation.x += 0.3;
      const p = w.player, d = Math.hypot(p.x - this.x, p.z - this.z);
      let want = 0;
      if (d < 9) { want = Math.atan2(p.x - this.x, p.z - this.z) - this.yaw; want = Math.atan2(Math.sin(want), Math.cos(want)); want = Math.max(-1.2, Math.min(1.2, want)); }
      this.lookYaw += (want - this.lookYaw) * Math.min(1, dt * 3);
      J.head.rotation.y = this.lookYaw; J.head.rotation.x -= Math.abs(this.lookYaw) * 0.1;
    }
    // blinking
    if (!this.dead) {
      this.blink -= dt;
      J.eyes.scale.y = this.blink < 0.12 ? 0.12 : 1;
      if (this.blink < 0) this.blink = (this.pale ? 5 : 2) + Math.random() * 4;
    }
    return moving;
  }
}
export const makePale = (p) => p.makePale();
export const makeDead = (p) => p.makeDead();

// ------------------------------------------------ the thing that comes up through the floor
export class Threat {
  constructor(world) {
    this.world = world; const g = this.g = new THREE.Group();
    const skins = [0xd8d0c4, 0xc8a890, 0xe0c8b0, 0xa88a6a, 0xd0c0b8], seam = 0x4a0408, red = 0x6a0008, dark = 0x140404;
    const root = new THREE.Group(); root.scale.setScalar(1.15); g.add(root); this.root = root;
    this.hips = new THREE.Group(); root.add(this.hips);
    // a tall stack of what's left: torsos sewn together, too many arms and legs, more than one face
    let P = new Parts();
    P.add(rbox(0.62, 0.22, 0.28, 0.08), skins[0], 0, 0, 0);
    for (let k = 0; k < 3; k++) {
      const y = 0.26 + k * 0.4, x = Math.sin(k * 2) * 0.05, rz = Math.sin(k * 1.7) * 0.12;
      P.add(cyl(0.21 - k * 0.015, 0.17 - k * 0.01, 0.44, 12), skins[(k + 1) % 5], x, y, 0, 0, 0, rz, 1, 1, 0.68);
      P.add(cyl(0.2 - k * 0.015, 0.2 - k * 0.015, 0.035, 12), seam, x, y + 0.2, 0, 0, 0, rz, 1, 1, 0.7);
      for (let st = 0; st < 6; st++) P.add(box(0.012, 0.06, 0.012), dark, x - 0.12 + st * 0.05, y + 0.2, 0.13 - k * 0.008, 0, 0, rz);
    }
    P.add(sph(0.2, 12, 8), skins[4], 0, 1.32, 0, 0, 0, 0, 1.3, 0.5, 0.7);
    for (const [x, y, z, rr] of [[0.08, 0.5, 0.13, 0.05], [-0.1, 0.9, 0.12, 0.06], [0.05, 1.15, 0.11, 0.04], [-0.05, 0.2, 0.14, 0.05]]) P.add(sph(rr, 8, 6), red, x, y, z, 0, 0, 0, 1, 1.4, 0.3);
    this.body = P.mesh(); this.hips.add(this.body);
    // legs: four, two pairs, walking out of step
    this.legs = [];
    for (const [x, ph] of [[-0.24, 0], [0.24, Math.PI], [-0.09, Math.PI * 0.5], [0.09, Math.PI * 1.5]]) {
      const thigh = new THREE.Group(); thigh.position.set(x, -0.06, 0); this.hips.add(thigh);
      P = new Parts(); P.add(sph(0.08, 8, 6), skins[Math.abs(Math.round(x * 10)) % 5], 0, 0, 0); P.add(cyl(0.075, 0.06, THIGH, 8), skins[Math.abs(Math.round(x * 10)) % 5], 0, -THIGH / 2, 0); thigh.add(P.mesh());
      const shin = new THREE.Group(); shin.position.y = -THIGH; thigh.add(shin);
      P = new Parts(); P.add(sph(0.062, 8, 6), skins[2], 0, 0, 0); P.add(cyl(0.058, 0.045, SHIN, 8), skins[2], 0, -SHIN / 2, 0); P.add(rbox(0.1, 0.07, 0.22, 0.03), skins[3], 0, -SHIN - 0.025, 0.04); shin.add(P.mesh());
      this.legs.push({ thigh, shin, ph });
    }
    // arms all the way up
    this.arms = [];
    for (let k = 0; k < 8; k++) {
      const s = k % 2 ? 1 : -1, a = new THREE.Group(); a.position.set(s * 0.2, 0.35 + Math.floor(k / 2) * 0.32, 0); this.hips.add(a);
      P = new Parts();
      P.add(cyl(0.045, 0.038, 0.4, 7), skins[k % 5], 0, -0.2, 0);
      P.add(cyl(0.038, 0.03, 0.36, 7), skins[(k + 2) % 5], 0, -0.52, 0.1, -0.5, 0, 0);
      P.add(sph(0.045, 7, 5), skins[(k + 2) % 5], 0, -0.68, 0.19, 0, 0, 0, 0.7, 1.1, 0.7);
      P.add(sph(0.03, 6, 4), red, 0, -0.68, 0.2, 0, 0, 0, 1, 1, 0.5);
      a.add(P.mesh()); a.rotation.z = s * (0.5 + (k % 3) * 0.25); this.arms.push(a);
    }
    // faces
    this.heads = [];
    for (const [x, y, z] of [[0, 1.5, 0.02], [-0.2, 1.24, 0.12], [0.22, 0.72, 0.17]]) {
      const hd = new THREE.Group(); hd.position.set(x, y, z); this.hips.add(hd);
      P = new Parts();
      P.add(sph(0.13, 12, 9), skins[4], 0, 0, 0, 0, 0, 0, 0.9, 1.1, 1);
      P.add(sph(0.09, 10, 8), skins[4], 0, -0.06, 0.03, 0, 0, 0, 1, 0.85, 1);
      for (const s of [-1, 1]) P.add(sph(0.026, 6, 5), dark, s * 0.045, 0.02, 0.112, 0, 0, 0, 1, 1.2, 0.5);
      P.add(sph(0.035, 8, 6), dark, 0, -0.07, 0.11, 0, 0, 0, 1, 1.5, 0.5);
      P.add(box(0.008, 0.08, 0.006), red, -0.045, -0.03, 0.124);
      P.add(box(0.008, 0.06, 0.006), red, 0.045, -0.02, 0.122);
      hd.add(P.mesh()); this.heads.push(hd);
    }
    this.halo = new THREE.Mesh(sph(1.0, 10, 8), glow(0x400008, 0.16)); this.halo.position.y = 1.6; g.add(this.halo);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.7, 16), shadowMat); this.shadow.rotation.x = -Math.PI / 2; g.add(this.shadow);
    this.x = 0; this.z = -11.5; this.active = false; this.cool = 30; this.t = 0; this.rise = 0; this.walkT = 0;
    g.visible = false; world.scene.add(g);
    void VC;
  }
  spawn() { this.active = true; this.x = 0; this.z = -11.5; this.rise = 0; this.g.visible = true; this.world.hatch.visible = true; }
  despawn(cool = 60) { this.active = false; this.g.visible = false; this.cool = cool; }
  // returns distance to the player, and whether it caught them
  update(dt, ctx) {
    if (!this.active) return { d: 99, caught: false };
    this.t += dt;
    const w = this.world, p = w.player;
    this.rise = Math.min(1, this.rise + dt * 0.4);
    const speed = (this.rise < 1 ? 0 : 3.1) * ctx.hunt;
    if (speed) {
      const { here, next } = w.downhill(ctx.playerField(), this.x, this.z);
      const d0 = Math.hypot(p.x - this.x, p.z - this.z);
      let tx = next ? next[0] : p.x, tz = next ? next[1] : p.z;
      if (here <= 2 || d0 < 1.5) { tx = p.x; tz = p.z; }
      const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz) || 1;
      this.x += dx / d * speed * dt; this.z += dz / d * speed * dt;
      this.g.rotation.y = Math.atan2(p.x - this.x, p.z - this.z);
      this.walkT += dt * 7;
    }
    // legs walk, and whichever foot is lowest stays on the ground
    let drop = 0;
    for (const L of this.legs) {
      const ph = this.walkT + L.ph, a = speed ? Math.sin(ph) * 0.5 : 0, s = speed ? Math.max(0, -Math.cos(ph)) * 0.9 + 0.05 : 0.05;
      L.thigh.rotation.x = a; L.shin.rotation.x = s;
      drop = Math.max(drop, THIGH * Math.cos(a) + SHIN * Math.cos(a + s) + 0.06);
    }
    this.hips.position.y = 0.06 + drop;
    const gy = w.groundY(this.x, this.z);
    this.g.position.set(this.x, gy + (this.rise - 1) * 3, this.z);
    this.shadow.visible = this.rise > 0.9; this.shadow.position.y = 0.007;
    this.arms.forEach((a, k) => { a.rotation.x = Math.sin(this.t * 6 + k) * 0.8 - 0.3; });
    this.heads.forEach((h, k) => { h.rotation.z = Math.sin(this.t * 2 + k * 2) * 0.4; h.rotation.y = Math.sin(this.t * 1.3 + k) * 0.6; });
    this.body.rotation.z = Math.sin(this.t * 3) * 0.05;
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    return { d, caught: this.rise >= 1 && d < 0.9 };
  }
}
