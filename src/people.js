// The people of the town (and the thing that's made of them).
// Each person is one skinned mesh: a little tree of bones, every part of the body glued rigidly to one bone.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, rbox, cyl, sph, cap, Parts, VC, glow, shadowMat, basic } from './world.js';

const SKIN = [0xf6d2b8, 0xeec0a0, 0xe0aa84, 0xc8916a, 0xa87250, 0x8a5a3c, 0x6a4430, 0xf2c8a8];
const HAIR = [0x2a1e18, 0x4a3022, 0x6a4428, 0x8a5a30, 0xc89a5a, 0xe0c080, 0xa8442a, 0x9a9a9a, 0xd8d8d4, 0x1a1414];
const EYE = [0x3a2a1e, 0x4a6a8a, 0x4a7a4a, 0x2a2a2a, 0x7a5a3a];
const TOP = [0xe0607a, 0x7ac4c0, 0xffd860, 0x8a9ae8, 0x6aa86a, 0xf2f0ea, 0x5ab0e0, 0x9a6ab8, 0xf27aa0, 0x5a7aa8, 0xa8d8b8, 0xd85a4a];
const COAT = [0x8a5a3a, 0x3a4a6a, 0x7a2a3a, 0x5a6a4a, 0xc8a878, 0x4a4a52, 0xd8c8a8];
const LEGS = [0x3a4a6a, 0x5a4a3a, 0x2e2a30, 0x7a7a80, 0x4a5a3a, 0x6a5a8a, 0xc8b898];
const SKIRT = [0x7a3a5a, 0x3a5a7a, 0xd8a848, 0x5a3a2a, 0x8a8ab8, 0xe08a8a];
const SHOE = [0x2a2224, 0x5a3a2a, 0xe8e4dc, 0x8a2a2a, 0x3a3a48];
// first names, split so that everyone's looks go with their name
export const FEM_NAMES = ['Ada', 'Clara', 'Edie', 'Gwen', 'Iris', 'Mabel', 'Olive', 'Rosa', 'Tess', 'Zara', 'June', 'Bea', 'Dot', 'Elif', 'Nia', 'Ruth', 'Ivy', 'Lena', 'Priya', 'Agnes', 'Hazel', 'Maud', 'Nora', 'Pearl', 'Vera', 'Elsie', 'Freya', 'Greta', 'Hattie', 'Lottie', 'Maeve', 'Esme', 'Peggy', 'Sadie', 'Amara', 'Mei', 'Anya', 'Leila'];
export const MASC_NAMES = ['Bert', 'Dev', 'Frank', 'Hal', 'Jonah', 'Ned', 'Yusuf', 'Otto', 'Arlo', 'Theo', 'Kofi', 'Milo', 'Saul', 'Albert', 'Cyril', 'Doug', 'Ernest', 'Felix', 'George', 'Harold', 'Ivan', 'Jack', 'Leon', 'Murray', 'Norman', 'Oscar', 'Percy', 'Ray', 'Stan', 'Walter', 'Rafi', 'Tomas', 'Hugo', 'Kenji', 'Omar', 'Basil', 'Clive', 'Wilf'];
export const NAMES = [...FEM_NAMES, ...MASC_NAMES];
// names from older saves that could go either way, and how they were taken
const OLD = { Kit: 1, Lou: 1, Pip: 1, Wren: 1, Cass: 1, Sam: 0, Vic: 0, Mo: 0 };
const FEM_SET = new Set(FEM_NAMES), MASC_SET = new Set(MASC_NAMES);
// true for a woman's name, false for a man's, undefined for anything else
export const femName = (n) => (FEM_SET.has(n) ? true : MASC_SET.has(n) ? false : n in OLD ? !!OLD[n] : undefined);
// someone's name, if nobody gave them one: a woman's or a man's, by their seed
export const nameFor = (seed) => { const L = rng(seed * 104729 + 3)() < 0.5 ? FEM_NAMES : MASC_NAMES; return L[seed % L.length]; };

// a little seeded random, so the same person always looks the same
export const rng = (seed) => { seed = Math.abs(Math.floor(seed)) % 2147483646 + 1; return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; };
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

// body sizes (before each person's own height is applied)
const HIP = 0.94, THIGH = 0.42, SHIN = 0.42, SOLE = 0.06, SIT_HIP = 0.115;
const OFF = 0.0001; // the scale of a part that isn't showing

// what someone's face does, by mood: [mouth, brows]
const FACE = {
  happy: ['smile', 'calm'], neutral: ['flat', 'calm'], worried: ['frown', 'worried'], sad: ['frown', 'worried'], scared: ['O', 'up'],
  angry: ['flat', 'cross'], laugh: ['grin', 'up'], surprised: ['O', 'up'], blank: ['flat', 'calm'],
};
export const PROPS = ['bag', 'case', 'cup', 'phone', 'paper', 'news', 'shovel', 'broom', 'can', 'flyers', 'flowers', 'candle'];
// how the arms hold each thing, when they aren't doing anything else
const HOLD = { cup: 'R', flowers: 'R', candle: 'R', phone: 'phone', flyers: 'L', shovel: 'low', broom: 'low', news: 'read', can: 'can' };

// build a person's body: bones, and one merged, vertex-coloured, skinned mesh over them
export function personModel(seed, look = 'alive', femIn) {
  const r = rng(seed * 7919 + 13), pk = (a) => a[Math.floor(r() * a.length)];
  const h0 = 0.9 + r() * 0.12, w0 = 0.9 + r() * 0.22;
  const coin = r(), fem = femIn ?? coin < 0.5;
  // women a touch shorter and narrower in the shoulder; most have longer hair
  const h = fem ? h0 * 0.965 : h0 * 1.01, w = fem ? 0.88 + (w0 - 0.9) * 0.7 : w0 + 0.03;
  const longish = fem && (coin * 7.31) % 1 < 0.86;
  let skin = pk(SKIN), hair = pk(HAIR), eye = pk(EYE), top = pk(TOP), legs = pk(LEGS), shoe = pk(SHOE);
  const coat = r() < 0.28, coatC = pk(COAT), skirt = !coat && r() < (fem ? 0.45 : 0), skirtC = pk(SKIRT);
  const sleeves = coat || r() < 0.55, stripes = !coat && r() < 0.25, stripeC = pk(TOP);
  const scarf = r() < 0.22, scarfC = pk(TOP), beanie = r() < 0.16, beanieC = pk(TOP);
  const glasses = r() < 0.25, beard = !fem && r() < 0.34, belly = r() < (fem ? 0.1 : 0.22);
  const style = longish ? pk([1, 1, 2, 3, 1, 5]) : fem ? pk([0, 5, 0]) : pk([0, 0, 4, 5, 0, 0]);
  const tights = skirt ? pk([skin, 0x2a2a30, 0x6a4a5a]) : legs;
  const bagC = pk([0xc8a070, 0xe0607a, 0x7ac4c0, 0xf2f0ea, 0x5a7aa8]);
  // drained, and worse
  const cloth = (c) => (look === 'alive' ? c : mix(c, look === 'dead' ? 0x7a7874 : 0xa8a8a4, look === 'dead' ? 0.6 : 0.5));
  if (look !== 'alive') { skin = mix(skin, look === 'dead' ? 0xb4bcb0 : 0xdcdad4, look === 'dead' ? 0.8 : 0.7); hair = mix(hair, 0x9a9a98, 0.4); eye = look === 'dead' ? 0x140404 : 0xd0d0cc; }
  top = cloth(top); legs = cloth(legs); shoe = cloth(shoe);
  const coatK = cloth(coatC), skirtK = cloth(skirtC), stripeK = cloth(stripeC), scarfK = cloth(scarfC), beanieK = cloth(beanieC), tightsK = tights === legs ? legs : skirt && tights !== skin ? cloth(tights) : skin;
  const upper = coat ? coatK : top, sleeveC = coat ? coatK : top, foreC = sleeves ? sleeveC : skin;
  const blood = 0x6a0008, lip = look === 'alive' ? (fem ? 0xb04656 : 0x8a3a3a) : 0x6a5a5a, brow = hair;

  const bones = [], glued = [];
  const bone = (parent, x = 0, y = 0, z = 0) => { const b = new THREE.Bone(); b.position.set(x, y, z); if (parent) parent.add(b); bones.push(b); return b; };
  const glue = (b, P) => { glued.push([b, P.list]); P.list = []; };
  const root = bone(null); root.scale.setScalar(h);
  const J = { root, h, w, fem, mouth: {}, brows: {}, props: {} };
  // hips
  J.hips = bone(root, 0, HIP, 0);
  let P = new Parts();
  P.add(rbox(0.29, 0.17, 0.19, 0.06), coat ? coatK : skirt ? skirtK : legs, 0, 0, 0, 0, 0, 0, w * (fem ? 1.07 : 1), 1, 1);
  if (!coat && !skirt) P.add(box(0.29 * w + 0.012, 0.03, 0.2), cloth(0x4a3020), 0, 0.07, 0);
  if (skirt) P.add(cyl(0.16, 0.22, 0.2, 14), skirtK, 0, -0.04, 0, 0, 0, 0, w, 1, 0.78);
  if (coat) P.add(cyl(0.17, 0.2, 0.26, 14), coatK, 0, -0.05, 0, 0, 0, 0, w, 1, 0.74);
  glue(J.hips, P);
  // legs
  const leg = (s) => {
    const thigh = bone(J.hips, s * 0.09 * w, -0.04, 0);
    P = new Parts();
    P.add(sph(0.08, 10, 8), skirt ? tightsK : legs, 0, 0, 0);
    P.add(cyl(0.078, 0.062, THIGH, 10), skirt ? tightsK : legs, 0, -THIGH / 2, 0);
    if (skirt) P.add(cyl(0.104, 0.11, 0.24, 10), skirtK, 0, -0.1, 0);
    if (coat) P.add(cyl(0.1, 0.106, 0.3, 10), coatK, 0, -0.13, 0);
    glue(thigh, P);
    const shin = bone(thigh, 0, -THIGH, 0);
    P = new Parts();
    P.add(sph(0.064, 10, 8), tightsK, 0, 0, 0);
    P.add(cyl(0.06, 0.047, SHIN, 10), tightsK, 0, -SHIN / 2, 0);
    if (!skirt) P.add(cyl(0.056, 0.056, 0.03, 10), mix(legs, 0x000000, 0.15), 0, -SHIN + 0.025, 0);
    glue(shin, P);
    const foot = bone(shin, 0, -SHIN, 0);
    P = new Parts();
    P.add(rbox(0.105, 0.075, 0.25, 0.03), shoe, 0, -0.0225, 0.045);
    P.add(box(0.11, 0.016, 0.256), mix(shoe, 0x000000, 0.35), 0, -0.053, 0.045);
    glue(foot, P);
    return { thigh, shin, foot };
  };
  J.L = leg(-1); J.R = leg(1);
  // body
  J.torso = bone(J.hips, 0, 0.07, 0);
  P = new Parts();
  P.add(fem ? cyl(0.158, 0.126, 0.42, 14) : cyl(0.165, 0.138, 0.42, 14), upper, 0, 0.21, 0, 0, 0, 0, w, 1, 0.62);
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
  glue(J.torso, P);
  // an open newspaper, held up in front
  J.props.news = bone(J.torso, 0, 0.3, 0.3);
  P = new Parts();
  P.add(box(0.52, 0.36, 0.008), 0xf2efe6, 0, 0, 0, -0.35, 0, 0);
  for (let k = 0; k < 5; k++) P.add(box(0.2, 0.012, 0.004), 0x6a6a70, -0.13, 0.12 - k * 0.05, -0.006 + k * 0.0168 * 0.36, -0.35, 0, 0);
  P.add(box(0.2, 0.12, 0.004), 0xa8b0c0, 0.13, 0.06, -0.009, -0.35, 0, 0);
  glue(J.props.news, P);
  // arms
  const arm = (s) => {
    const up = bone(J.torso, s * (0.165 * w + 0.022), 0.41, 0);
    P = new Parts();
    P.add(sph(0.06, 10, 8), sleeveC, 0, 0, 0);
    P.add(cyl(0.056, 0.047, 0.32, 10), sleeveC, 0, -0.16, 0);
    glue(up, P);
    const fore = bone(up, 0, -0.32, 0);
    P = new Parts();
    P.add(sph(0.048, 10, 8), foreC, 0, 0, 0);
    P.add(cyl(0.046, 0.037, 0.27, 10), foreC, 0, -0.135, 0);
    if (sleeves) P.add(cyl(0.05, 0.05, 0.03, 10), mix(sleeveC, 0x000000, 0.15), 0, -0.255, 0);
    P.add(sph(0.047, 10, 8), skin, 0, -0.31, 0.005, 0, 0, 0, 0.55, 1.15, 0.75);
    P.add(sph(0.018, 6, 5), skin, -s * 0.012, -0.29, 0.036);
    if (look === 'dead') P.add(sph(0.04, 6, 5), blood, 0, -0.3, 0.01, 0, 0, 0, 0.6, 0.8, 0.8);
    glue(fore, P);
    return { up, fore };
  };
  J.LA = arm(-1); J.RA = arm(1);
  // things to hold. With the forearm held out in front, the hand's +z points up and its -y points ahead.
  const prop = (name, A, fn) => { const b = bone(A.fore, 0, -0.31, 0.01); P = new Parts(); fn(P); glue(b, P); J.props[name] = b; return b; };
  prop('bag', J.LA, (Q) => {
    Q.add(rbox(0.26, 0.26, 0.12, 0.02), bagC, 0, -0.2, 0);
    Q.add(new THREE.TorusGeometry(0.07, 0.008, 4, 10, Math.PI), mix(bagC, 0x000000, 0.3), 0, -0.07, 0);
    Q.add(cyl(0.022, 0.022, 0.3, 6), 0xe0b070, 0.05, -0.08, 0.01, 0, 0, 0.25);
    Q.add(sph(0.05, 6, 5), 0x6aa86a, -0.06, -0.06, 0.02);
  });
  prop('case', J.RA, (Q) => { Q.add(rbox(0.36, 0.25, 0.09, 0.02), 0x5a3a2a, 0, -0.17, 0); Q.add(box(0.1, 0.03, 0.03), 0x2a1a14, 0, -0.035, 0); Q.add(box(0.36, 0.012, 0.092), 0xc8a050, 0, -0.12, 0); });
  prop('cup', J.RA, (Q) => { Q.add(cyl(0.036, 0.03, 0.1, 10), 0xf6f2ea, 0, -0.03, 0.05, Math.PI / 2, 0, 0); Q.add(cyl(0.038, 0.038, 0.04, 10), 0xe0607a, 0, -0.03, 0.05, Math.PI / 2, 0, 0); Q.add(cyl(0.039, 0.039, 0.012, 10), 0x4a3a34, 0, -0.03, 0.104, Math.PI / 2, 0, 0); });
  prop('phone', J.RA, (Q) => { Q.add(rbox(0.07, 0.13, 0.014, 0.008), 0x22222a, 0, -0.06, 0.02); Q.add(box(0.058, 0.11, 0.002), 0x7ab0e0, 0, -0.06, 0.028); });
  prop('paper', J.RA, (Q) => { Q.add(box(0.025, 0.24, 0.16), 0xf2efe6, 0, -0.1, 0.03); Q.add(box(0.027, 0.04, 0.12), 0x6a6a70, 0, -0.02, 0.03); });
  prop('shovel', J.RA, (Q) => { Q.add(cyl(0.016, 0.016, 0.9, 6), 0x8a5a3a, 0, -0.3, 0); Q.add(rbox(0.26, 0.24, 0.025, 0.01), 0xd83a3a, 0, -0.84, 0.05, 0.3, 0, 0); Q.add(box(0.1, 0.02, 0.02), 0x2a2224, 0, 0.14, 0); });
  prop('broom', J.RA, (Q) => { Q.add(cyl(0.015, 0.015, 0.95, 6), 0xc8a070, 0, -0.32, 0); Q.add(rbox(0.12, 0.2, 0.12, 0.02), 0xe0c070, 0, -0.85, 0); Q.add(cyl(0.065, 0.065, 0.04, 8), 0xe0607a, 0, -0.75, 0); });
  prop('can', J.RA, (Q) => { Q.add(cyl(0.08, 0.09, 0.16, 10), 0x6aa86a, 0, -0.16, 0.06); Q.add(cyl(0.012, 0.018, 0.22, 6), 0x6aa86a, 0, -0.18, 0.2, 1.0, 0, 0); Q.add(new THREE.TorusGeometry(0.06, 0.01, 4, 10, Math.PI), 0x4a8a4a, 0, -0.06, 0.06); });
  prop('flyers', J.LA, (Q) => { Q.add(box(0.17, 0.23, 0.035), 0xf4f0e6, 0, -0.08, 0.035); Q.add(box(0.1, 0.06, 0.037), 0x9a9a9a, 0, -0.04, 0.035); });
  prop('flowers', J.RA, (Q) => {
    Q.add(cyl(0.03, 0.012, 0.18, 8), 0xf2f0ea, 0, -0.02, 0.06, Math.PI / 2, 0, 0);
    for (let k = 0; k < 5; k++) { const a = k * 1.26; Q.add(sph(0.032, 7, 5), [0xff8ab0, 0xffd860, 0xb8a0ff, 0xffffff, 0xe0607a][k], Math.cos(a) * 0.03, -0.02 + Math.sin(a) * 0.03, 0.17 + (k % 2) * 0.02); }
    Q.add(sph(0.04, 6, 5), 0x6aa86a, 0, -0.02, 0.12, 0, 0, 0, 1, 1, 0.6);
  });
  const candle = prop('candle', J.RA, (Q) => { Q.add(cyl(0.022, 0.022, 0.12, 8), 0xf6f0e0, 0, -0.03, 0.08, Math.PI / 2, 0, 0); Q.add(cyl(0.05, 0.05, 0.01, 10), 0xd8d4cc, 0, -0.03, 0.02, Math.PI / 2, 0, 0); });
  // head
  J.head = bone(J.torso, 0, 0.52, 0); J.head.name = 'head';
  P = new Parts();
  P.add(sph(0.118, 16, 12), skin, 0, 0.125, 0, 0, 0, 0, 0.92, 1.06, 1);
  P.add(sph(0.085, 12, 10), skin, 0, 0.065, 0.022, 0, 0, 0, 1, 0.85, 1);
  P.add(sph(0.022, 8, 6), mix(skin, 0x000000, 0.04), 0, 0.106, 0.12, 0, 0, 0, 0.85, 1.1, 1);
  if (style !== 1 || beanie) for (const s of [-1, 1]) P.add(sph(0.03, 8, 6), skin, s * 0.108, 0.115, -0.005, 0, 0, 0, 0.5, 1, 0.75);
  if (look === 'alive') for (const s of [-1, 1]) P.add(sph(0.02, 8, 6), 0xf09a9a, s * 0.06, 0.085, 0.091, 0, 0, 0, 1, 0.6, 0.25);
  if (look === 'pale') for (const s of [-1, 1]) P.add(sph(0.018, 8, 6), 0x8a7a8a, s * 0.042, 0.114, 0.1, 0, 0, 0, 1.1, 0.5, 0.3);
  if (look === 'dead') {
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
  glue(J.head, P);
  // mouths and brows, one of each showing at a time
  if (look !== 'dead') {
    const my = beard ? 0.06 : 0.058, mz = 0.106;
    const mouth = (name, fn) => { const b = bone(J.head, 0, my, mz); P = new Parts(); fn(P); glue(b, P); J.mouth[name] = b; };
    mouth('smile', (Q) => { Q.add(box(0.026, 0.008, 0.01), lip, 0, 0, 0); for (const s of [-1, 1]) Q.add(box(0.014, 0.008, 0.01), lip, s * 0.018, 0.004, -0.002, 0, 0, s * 0.5); });
    mouth('flat', (Q) => { Q.add(box(0.036, 0.007, 0.01), lip, 0, 0, 0); });
    mouth('frown', (Q) => { Q.add(box(0.024, 0.008, 0.01), lip, 0, 0.002, 0); for (const s of [-1, 1]) Q.add(box(0.014, 0.008, 0.01), lip, s * 0.017, -0.003, -0.002, 0, 0, -s * 0.55); });
    mouth('open', (Q) => { Q.add(sph(0.017, 8, 6), 0x5a1a1a, 0, -0.002, -0.002, 0, 0, 0, 1.05, 0.7, 0.35); });
    mouth('O', (Q) => { Q.add(sph(0.017, 8, 6), 0x4a1212, 0, -0.004, -0.002, 0, 0, 0, 0.85, 1.25, 0.35); });
    mouth('grin', (Q) => { Q.add(new THREE.SphereGeometry(0.022, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0x5a1a1a, 0, 0.004, -0.004, 0, 0, 0, 1.2, 0.95, 0.4); Q.add(box(0.034, 0.006, 0.006), 0xffffff, 0, 0.001, 0.003); });
    const by = look === 'alive' ? 0.172 : 0.168;
    const brows = (name, dy, tilt) => { const b = bone(J.head, 0, by + dy, 0.101); P = new Parts(); for (const s of [-1, 1]) P.add(box(0.04, 0.009, 0.012), brow, s * 0.044, 0, 0, 0, 0, -s * tilt); glue(b, P); J.brows[name] = b; };
    brows('calm', 0, look === 'alive' ? 0.1 : -0.15); brows('worried', 0.004, -0.38); brows('cross', -0.004, 0.42); brows('up', 0.014, 0.05);
  } else P.add(box(0.036, 0.007, 0.01), lip, 0, 0.058, 0.106);
  // eyes on their own, so they can blink; and the bits in the middle, so they can look about
  J.eyes = bone(J.head, 0, 0.135, 0);
  P = new Parts();
  for (const s of [-1, 1]) P.add(sph(0.021, 10, 8), look === 'dead' ? 0x1a0606 : 0xffffff, s * 0.042, 0, 0.104, 0, 0, 0, 1, 1.1, 0.5);
  if (fem && look !== 'dead') for (const s of [-1, 1]) P.add(box(0.03, 0.006, 0.006), 0x1e1418, s * 0.045, 0.018, 0.111, 0, 0, -s * 0.22);
  glue(J.eyes, P);
  J.pupils = bone(J.eyes, 0, 0, 0);
  P = new Parts();
  if (look !== 'dead') for (const s of [-1, 1]) {
    P.add(sph(0.0125, 8, 6), eye, s * 0.042, -0.002, 0.111, 0, 0, 0, look === 'pale' ? 0.7 : 1, look === 'pale' ? 0.7 : 1, 0.5);
    if (look === 'alive') P.add(sph(0.004, 5, 4), 0xffffff, s * 0.042 - 0.004, 0.004, 0.1175);
  }
  glue(J.pupils, P);

  // glue everything onto its bone and make one mesh
  root.updateMatrixWorld(true);
  const geos = [];
  for (const [b, list] of glued) {
    const bi = bones.indexOf(b);
    for (const geo of list) {
      geo.applyMatrix4(b.matrixWorld);
      const n = geo.attributes.position.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
      geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      geos.push(geo);
    }
  }
  const merged = mergeGeometries(geos, false); for (const geo of geos) geo.dispose();
  const geo = mergeVertices(merged, 1e-4); merged.dispose();
  const m = new THREE.SkinnedMesh(geo, VC);
  m.add(root); m.bind(new THREE.Skeleton(bones));
  m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7);
  // a candle flame needs to glow, so it's its own little mesh
  J.flame = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 6), basic(0xffd060)); J.flame.position.set(0, -0.03, 0.16); J.flame.rotation.x = Math.PI / 2; J.flame.visible = false; candle.add(J.flame);
  for (const k of PROPS) J.props[k].scale.setScalar(OFF);
  const g = new THREE.Group(); g.add(m); J.mesh = m;
  return { g, J };
}

// how far below the hip joint the lowest bit of a foot is
function legDrop(t, s, f) {
  const u = t + s + f;
  return THIGH * Math.cos(t) + SHIN * Math.cos(t + s) + Math.max(SOLE * Math.cos(u) - 0.08 * Math.sin(u), SOLE * Math.cos(u) + 0.17 * Math.sin(u));
}
const set = (o, x = 0, y = 0, z = 0) => o.rotation.set(x, y, z);
const ease = (u) => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };
// one pose part way to another (s: 0 all a, 1 all b)
const MIX = new Float32Array(40);
function poseMix(p, a, b, s, ta, tb) {
  const B = p.blendB || (p.blendB = bonesOf(p.J));
  pose(p, a, ta);
  for (let i = 0; i < B.length; i++) { const r = B[i].rotation; MIX[i * 3] = r.x; MIX[i * 3 + 1] = r.y; MIX[i * 3 + 2] = r.z; }
  const hy = p.J.hips.position.y;
  pose(p, b, tb ?? ta);
  for (let i = 0; i < B.length; i++) { const r = B[i].rotation; r.x = MIX[i * 3] + (r.x - MIX[i * 3]) * s; r.y = MIX[i * 3 + 1] + (r.y - MIX[i * 3 + 1]) * s; r.z = MIX[i * 3 + 2] + (r.z - MIX[i * 3 + 2]) * s; }
  p.J.hips.position.y = hy + (p.J.hips.position.y - hy) * s;
}
const bonesOf = (J) => [J.hips, J.torso, J.head, J.LA.up, J.LA.fore, J.RA.up, J.RA.fore, J.L.thigh, J.L.shin, J.L.foot, J.R.thigh, J.R.shin, J.R.foot];

// the body under everything else: legs, hips and a resting upper body
function pose(p, kind, t = 0) {
  const J = p.J;
  if (kind === 'walk' || kind === 'run') {
    const run = kind === 'run', st = p.stride ?? 1, A = (run ? 0.8 : 0.5) * st, K = (run ? 1.3 : 0.78) * (0.6 + st * 0.4);
    const leg = (L, ph) => {
      const a = Math.sin(ph) * A, sw = Math.cos(ph) < 0, s = Math.max(0, -Math.cos(ph)) * K + (run ? 0.25 : 0.05);
      const f = sw ? -(a + s) * 0.5 : -(a + s);
      set(L.thigh, a); set(L.shin, s); set(L.foot, f);
      return legDrop(a, s, f);
    };
    const d = Math.max(leg(J.L, t), leg(J.R, t + Math.PI));
    J.hips.position.set(0, 0.04 + d, 0);
    const bob = Math.cos(t * 2);
    set(J.hips, run ? 0.06 : 0, Math.sin(t) * (run ? 0.14 : 0.1), Math.sin(t) * 0.045);
    const a = Math.sin(t) * A;
    set(J.LA.up, -a * (run ? 1.1 : 0.95), 0, -0.08 - Math.max(0, a) * 0.05); set(J.RA.up, a * (run ? 1.1 : 0.95), 0, 0.08 + Math.max(0, -a) * 0.05);
    set(J.LA.fore, run ? -1.45 + a * 0.2 : -0.22 - Math.max(0, a) * 0.5); set(J.RA.fore, run ? -1.45 - a * 0.2 : -0.22 - Math.max(0, -a) * 0.5);
    set(J.torso, (run ? 0.26 : 0.05) + bob * 0.015, -Math.sin(t) * (run ? 0.18 : 0.13), -Math.sin(t) * 0.03);
    set(J.head, (run ? -0.16 : -0.05) - bob * 0.012, Math.sin(t) * 0.08, Math.sin(t) * 0.02);
  } else if (kind === 'stand') {
    // weight shifts from foot to foot, now and then
    const sh = Math.sin(t * 0.37 + p.seed) * 0.5 + Math.sin(t * 0.13) * 0.5, lean = Math.max(-1, Math.min(1, sh * 2)) * 0.035;
    for (const L of [J.L, J.R]) { set(L.thigh); set(L.shin); set(L.foot); }
    const rest = lean > 0 ? J.L : J.R, a = Math.abs(lean) * 3; set(rest.thigh, -a); set(rest.shin, a * 2); set(rest.foot, -a);
    J.hips.position.set(0, HIP + Math.sin(t * 1.6) * 0.003, 0); set(J.hips, 0, 0, lean * 0.5);
    set(J.LA.up, Math.sin(t * 0.7) * 0.03, 0, -0.07); set(J.RA.up, -Math.sin(t * 0.7) * 0.03, 0, 0.07); set(J.LA.fore, -0.12); set(J.RA.fore, -0.12);
    set(J.torso, Math.sin(t * 0.5) * 0.01 + Math.sin(t * 1.6) * 0.008, 0, -lean * 0.6); set(J.head, 0, 0, lean * 0.3);
  } else if (kind === 'crouch') {
    const tt = -1.25, ss = 2.25, ff = -1.0;
    for (const [L, s] of [[J.L, 1], [J.R, -1]]) { set(L.thigh, tt, 0, s * 0.12); set(L.shin, ss); set(L.foot, ff); }
    J.hips.position.set(0, 0.03 + legDrop(tt, ss, ff), 0); set(J.hips);
    set(J.torso, 0.45); set(J.head, -0.3);
    set(J.LA.up, -0.5, 0, -0.2); set(J.RA.up, -0.5, 0, 0.2); set(J.LA.fore, -0.6); set(J.RA.fore, -0.6);
  } else if (kind === 'swing') {
    // sitting on a swing seat, legs going with the swing
    set(J.hips); J.hips.position.set(0, SIT_HIP, 0);
    const k = Math.sin(p.swingPh || 0);
    for (const L of [J.L, J.R]) { set(L.thigh, -1.45); set(L.shin, 0.9 - k * 0.7); set(L.foot, -0.2); }
    set(J.torso, -0.05 + k * 0.15); set(J.head, 0.05 - k * 0.1);
    set(J.LA.up, -2.5, 0, 0.08); set(J.RA.up, -2.5, 0, -0.08); set(J.LA.fore, -0.25); set(J.RA.fore, -0.25);
  } else {
    // sitting of some kind; the chair gives the seat height and the floor below it
    set(J.hips);
    const strap = kind === 'strap' || kind === 'squirm' || kind === 'dead';
    J.hips.position.set(0, strap ? SIT_HIP - 0.025 : SIT_HIP, 0);
    if (strap) {
      for (const L of [J.L, J.R]) { set(L.thigh, -1.57); set(L.shin, 0.6); set(L.foot, 0); }
    } else {
      // shins nearly upright with the feet just ahead of the knees; the thigh tips up or down to suit the seat height
      const D = SIT_HIP - 0.04 + p.seatDrop / J.h;
      const phi = Math.acos(Math.max(-0.3, Math.min(0.35, (D - SOLE - SHIN * Math.cos(0.2)) / THIGH)));
      const c = Math.max(-1, Math.min(1, (D - THIGH * Math.cos(phi) - SOLE) / SHIN)), th = -Math.acos(c);
      for (const [L, s] of [[J.L, 1], [J.R, -1]]) { set(L.thigh, -phi, s * 0.06, 0); set(L.shin, th + phi); set(L.foot, -th); }
    }
    if (kind === 'sit') {
      set(J.torso, -0.08 + Math.sin(t * 1.5) * 0.006); set(J.head, 0.04, Math.sin(t * 0.4) * 0.3, 0);
      set(J.LA.up, -0.25, 0, 0.12); set(J.RA.up, -0.25, 0, -0.12); set(J.LA.fore, -0.6); set(J.RA.fore, -0.6);
    } else if (strap) {
      const w = kind === 'squirm' ? Math.sin(t * 9) * 0.12 : kind === 'dead' ? 0 : Math.sin(t * 2) * 0.02;
      set(J.torso, -0.22 + w * 0.5, w, kind === 'dead' ? 0.1 : 0);
      if (kind === 'dead') { set(J.head, 0.55, 0.2, 0.45); set(J.LA.up, 0.1, 0, -0.35); set(J.RA.up, 0.1, 0, 0.35); set(J.LA.fore, -0.9); set(J.RA.fore, -0.9); }
      else { set(J.head, -0.15 + w, w * 2, w); set(J.LA.up, 0.05, 0, -0.5 + w); set(J.RA.up, 0.05, 0, 0.5 - w); set(J.LA.fore, -1.35); set(J.RA.fore, -1.35); }
    }
  }
}

// things the upper body does on top of that. T(bone, x, y, z) eases a bone towards an angle; null leaves an axis alone.
const ARMS = (J, s) => (s > 0 ? J.RA : J.LA);
export const GESTURES = {
  wave(J, t, T) { T(J.RA.up, -0.15, 0, 1.95); T(J.RA.fore, 0, 0, 1.1 + Math.sin(t * 11) * 0.38); T(J.head, -0.06, null, 0.08); },
  talk(J, t, T) { const a = Math.sin(t * 3.1), b = Math.sin(t * 2.3 + 1); T(J.RA.up, -0.3 + a * 0.12, -0.25, 0.16); T(J.RA.fore, -1.05 + b * 0.32); T(J.LA.up, -0.18 + b * 0.08, 0.2, -0.12); T(J.LA.fore, -0.75 - a * 0.25); T(J.head, null, null, Math.sin(t * 1.7) * 0.06); },
  nod(J, t, T) { T(J.head, 0.12 + Math.sin(t * 7) * 0.13); },
  shake(J, t, T) { T(J.head, 0.05, Math.sin(t * 9) * 0.35); },
  laugh(J, t, T) { const b = Math.sin(t * 15); T(J.head, -0.32 + b * 0.05); T(J.torso, -0.06 + b * 0.025); T(J.LA.up, -0.35, 0.3, -0.18); T(J.LA.fore, -1.5); T(J.RA.up, -0.1, 0, 0.12); },
  cross(J, t, T) { for (const s of [-1, 1]) { const A = ARMS(J, s); T(A.up, -0.38, -s * 0.95, s * 0.16); T(A.fore, -1.85); } },
  hips(J, t, T) { for (const s of [-1, 1]) { const A = ARMS(J, s); T(A.up, 0.15, -s * 1.4, s * 0.7); T(A.fore, -1.65); } },
  watch(J, t, T) { T(J.LA.up, -0.4, 0.75, -0.08); T(J.LA.fore, -1.65); T(J.head, 0.5, -0.3); },
  scratch(J, t, T) { T(J.RA.up, -1.1, 0.3, 1.25); T(J.RA.fore, -2.1 + Math.sin(t * 16) * 0.12); T(J.head, 0.1, 0.1, -0.12); },
  stretch(J, t, T) { for (const s of [-1, 1]) { const A = ARMS(J, s); T(A.up, -0.2, 0, s * 2.85); T(A.fore, 0, 0, s * 0.2); } T(J.torso, -0.12, null, Math.sin(t * 2) * 0.05); T(J.head, -0.3); },
  phone(J, t, T) { T(J.RA.up, -0.55, -0.35, 0.12); T(J.RA.fore, -1.75); T(J.head, 0.42, 0.06); },
  drink(J, t, T) { const sip = Math.max(0, Math.sin(t * 1.2)); T(J.RA.up, -0.35 - sip * 0.25, -0.25, 0.1); T(J.RA.fore, -1.3 - sip * 0.95); T(J.head, -0.12 * sip); },
  read(J, t, T) { for (const s of [-1, 1]) { const A = ARMS(J, s); T(A.up, -0.55, s * -0.35, s * 0.12); T(A.fore, -1.25); } T(J.head, 0.3, Math.sin(t * 0.8) * 0.12); },
  call(J, t, T) { for (const s of [-1, 1]) { const A = ARMS(J, s); T(A.up, -0.75, -s * 0.5, s * 0.35); T(A.fore, -2.25); } T(J.head, -0.25 + Math.sin(t * 2) * 0.05, Math.sin(t * 0.9) * 0.4); },
  sob(J, t, T) { const sh = Math.sin(t * 12) * 0.03; for (const s of [-1, 1]) { const A = ARMS(J, s); T(A.up, -0.95 + sh, -s * 0.45, s * 0.2); T(A.fore, -2.35); } T(J.head, 0.55); T(J.torso, 0.25 + sh); },
  cower(J, t, T) { for (const s of [-1, 1]) { const A = ARMS(J, s); T(A.up, -1.05, -s * 0.3, s * 0.45); T(A.fore, -1.75); } T(J.torso, -0.12); T(J.head, 0.15, 0.5); },
  point(J, t, T) { T(J.RA.up, -1.45, 0, 0.12); T(J.RA.fore, -0.1); T(J.head, 0, null); },
  pin(J, t, T) { T(J.RA.up, -2.65 + Math.sin(t * 9) * 0.06, 0, 0.1); T(J.RA.fore, -0.45); T(J.head, -0.4); T(J.LA.up, -0.35); T(J.LA.fore, -1.3); },
  shovel(J, t, T) { const a = Math.sin(t * 2.6); T(J.RA.up, -0.75 - a * 0.35, 0, 0.12); T(J.RA.fore, -0.55); T(J.LA.up, -1.0 - a * 0.35, 0.5, -0.05); T(J.LA.fore, -0.8); T(J.torso, 0.4 + a * 0.15, a * 0.15); T(J.head, -0.2); },
  sweep(J, t, T) { const a = Math.sin(t * 3); T(J.RA.up, -0.55, 0, 0.15 + a * 0.2); T(J.RA.fore, -0.5); T(J.LA.up, -0.85, 0.5, -0.05 + a * 0.2); T(J.LA.fore, -0.9); T(J.torso, 0.25, a * 0.25); T(J.head, 0.15, -a * 0.2); },
  water(J, t, T) { T(J.RA.up, -0.85, 0, 0.1); T(J.RA.fore, -0.2, 0, -0.5 - Math.sin(t * 1.5) * 0.15); T(J.head, 0.3); },
  clap(J, t, T) { const c = Math.abs(Math.sin(t * 9)); for (const s of [-1, 1]) { const A = ARMS(J, s); T(A.up, -0.6, -s * (0.55 + c * 0.25), s * 0.1); T(A.fore, -1.3); } T(J.head, -0.12); },
  shrug(J, t, T) { const k = Math.min(1, Math.sin(Math.min(t * 3, Math.PI))); for (const s of [-1, 1]) { const A = ARMS(J, s); T(A.up, -0.15, s * 0.3, s * (0.25 + k * 0.2)); T(A.fore, -1.4 + k * 0.2, s * 0.8); } T(J.head, 0, 0, 0.18 * k); },
  think(J, t, T) { T(J.RA.up, -0.6, -0.6, 0.2); T(J.RA.fore, -2.2); T(J.LA.up, -0.25, -0.9, -0.05); T(J.LA.fore, -1.6); T(J.head, -0.12, 0.2, 0.1); },
  bow(J, t, T) { T(J.head, 0.62); T(J.torso, 0.12); },
  stare(J, t, T) { T(J.head, -0.05); T(J.LA.up, 0, 0, -0.04); T(J.RA.up, 0, 0, 0.04); T(J.LA.fore, -0.02); T(J.RA.fore, -0.02); },
  tie(J, t, T) { T(J.RA.up, -1.0, 0, 0.1); T(J.RA.fore, -0.5 + Math.sin(t * 10) * 0.15); T(J.LA.up, -1.0, 0, -0.1); T(J.LA.fore, -0.5 - Math.sin(t * 10) * 0.15); T(J.head, 0.5); },
  pat(J, t, T) { T(J.RA.up, -1.1, 0, 0.15); T(J.RA.fore, -0.6 + Math.abs(Math.sin(t * 6)) * 0.25); },
  console(J, t, T) { T(J.RA.up, -1.2, -0.3, 0.1); T(J.RA.fore, -0.35); T(J.head, 0.2, null, 0.15); },
  beckon(J, t, T) { T(J.RA.up, -1.1, 0, 0.2); T(J.RA.fore, -0.9 - Math.max(0, Math.sin(t * 8)) * 0.9); },
};

let nextId = 1;
const _v = new THREE.Vector3();
export class Person {
  constructor(world, opt = {}) {
    this.world = world;
    this.id = opt.id || `p${Date.now().toString(36)}${nextId++}`;
    this.seed = opt.seed || Math.floor(Math.random() * 1e6) + 1;
    this.name = opt.name || nameFor(this.seed); this.fem = opt.fem ?? femName(this.name);
    this.look = opt.look || 'alive';
    this.rid = opt.rid ?? -1;
    this.g = new THREE.Group(); world.scene.add(this.g);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), shadowMat); this.shadow.rotation.x = -Math.PI / 2; this.g.add(this.shadow);
    this.prop = null; this.face = 'happy'; this.mouthNow = '';
    this.build();
    this.x = opt.x ?? 0; this.z = opt.z ?? 0; this.y = world.groundY(this.x, this.z); this.yaw = opt.yaw ?? 0; this.t = Math.random() * 6;
    this.state = opt.state || 'life';
    const r = rng(this.seed * 31 + 7);
    this.speed = 1.1 + r() * 0.35; this.cur = 0;
    this.plan = []; this.task = null;
    this.goal = null; this.seat = null; this.machine = -1; this.timer = 0; this.dead = false; this.sitY = 0; this.seatDrop = 0.4;
    this.blink = 2 + Math.random() * 3; this.lookYaw = 0; this.lookPitch = 0; this.lookAt = null; this.eyeX = 0;
    this.gest = null; this.gestT = 0; this.gestEnd = 0; this.gestW = 0; this.gestPrev = null;
    this.talkT = 0; this.mouthT = 0; this.walkT = 0; this.aim = null; this.aimT = 0;
    this.place();
  }
  build() {
    if (this.model) { this.g.remove(this.model); this.J.mesh.geometry.dispose(); this.J.mesh.skeleton.dispose(); }
    const m = personModel(this.seed, this.look, this.fem); this.model = m.g; this.J = m.J; this.g.add(this.model);
    this.blendB = null; this.prevRot = null;
    const p = this.prop; this.prop = null; this.hold(p); this.mouthNow = '';
  }
  get pale() { return this.look !== 'alive'; }
  makePale() { if (this.look === 'alive') { this.look = 'pale'; this.build(); } }
  makeDead() { this.look = 'dead'; this.dead = true; this.hold(null); this.build(); }
  // something in their hands (or nothing)
  hold(name) {
    if (name === this.prop || !this.J) return;
    if (this.prop && this.J.props[this.prop]) this.J.props[this.prop].scale.setScalar(OFF);
    this.prop = name && this.J.props[name] ? name : null;
    if (this.prop) { this.J.props[this.prop].scale.setScalar(0.2); this.propT = 0; }
    this.J.flame.visible = this.prop === 'candle';
  }
  // an arm or head movement, for dur seconds (or until another one starts)
  gesture(name, dur = 2.5) { if (this.gest !== name) { if (this.gest) { this.gestPrev = this.gest; this.gestPrevT = this.gestT; this.gestPrevW = this.gestW || 1; } this.gestT = 0; } this.gest = name; this.gestEnd = dur; }
  say(sec) { this.talkT = sec; }
  place(y = null) {
    const ty = y ?? this.y;
    // sitting down or getting up glides the body over, rather than jumping
    if (this.vx === undefined || (!this.tr && Math.hypot(this.x - this.vx, this.z - this.vz) > 2.5)) { this.vx = this.x; this.vz = this.z; this.vy = ty; this.vyaw = this.yaw; }
    const tr = this.tr;
    if (tr) {
      // sitting down: turn round on the spot, then lower back onto the seat. Getting up: lean, rise and step out
      const u = Math.min(1, tr.t / tr.dur);
      const m = tr.up ? ease(u / 0.8) : ease((u - 0.3) / 0.7), a = tr.up ? ease((u - 0.35) / 0.65) : ease(u / 0.42);
      this.vx = tr.x0 + (this.x - tr.x0) * m; this.vz = tr.z0 + (this.z - tr.z0) * m;
      this.vy = tr.y0 + (ty - tr.y0) * (tr.up ? ease(u / 0.7) : ease((u - 0.35) / 0.6));
      let d = this.yaw - tr.yaw0; d = Math.atan2(Math.sin(d), Math.cos(d)); this.vyaw = tr.yaw0 + d * a;
    } else if (this.glide > 0) {
      const k = Math.min(1, (this._dt || 0.016) * 8);
      this.vx += (this.x - this.vx) * k; this.vz += (this.z - this.vz) * k; this.vy += (ty - this.vy) * k;
      let d = this.yaw - this.vyaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.vyaw += d * k;
    } else { this.vx = this.x; this.vz = this.z; this.vy = ty; this.vyaw = this.yaw; }
    const gy = this.world.groundY(this.vx, this.vz);
    this.g.position.set(this.vx, this.vy, this.vz); this.g.rotation.y = this.vyaw;
    this.shadow.position.y = gy - this.g.position.y + 0.006;
  }
  remove() { this.world.scene.remove(this.g); this.J.mesh.geometry.dispose(); this.J.mesh.skeleton.dispose(); this.shadow.geometry.dispose(); this.gone = true; }
  turn(dx, dz, dt, k = 10) { const want = Math.atan2(dx, dz); let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * k); }
  faceTo(x, z, dt, k = 6) { if (Math.hypot(x - this.x, z - this.z) > 0.05) this.turn(x - this.x, z - this.z, dt, k); }
  // is the way to a point clear of walls and things?
  clear(x1, z1, r = 0.24) { const w = this.world, d = Math.hypot(x1 - this.x, z1 - this.z), n = Math.ceil(d / 0.3); for (let k = 1; k <= n; k++) if (!w.free(this.x + (x1 - this.x) * k / n, this.z + (z1 - this.z) * k / n, r)) return false; return true; }
  // take a step towards a point, easing in and out, keeping out of everyone's way. Returns how far is left.
  moveTo(tx, tz, dt, speed, ctx, arrive = true) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    const want = arrive && d < 0.5 ? Math.max(0.3, speed * d / 0.5) : speed;
    this.cur += (want - this.cur) * Math.min(1, dt * 3.5);
    let vx = d > 1e-4 ? dx / d * this.cur : 0, vz = d > 1e-4 ? dz / d * this.cur : 0;
    if (ctx) {
      let px = 0, pz = 0;
      for (const q of ctx.people) {
        if (q === this || q.gone || q.state === 'carried' || q.state === 'seated' || q.state === 'body') continue;
        const ax = this.x - q.x, az = this.z - q.z, dd = ax * ax + az * az;
        if (dd < 0.42 && dd > 1e-6) { const l = Math.sqrt(dd), k = (0.65 - l) / 0.65; px += ax / l * k; pz += az / l * k; }
      }
      const pl = this.world.player, ax = this.x - pl.x, az = this.z - pl.z, dd = ax * ax + az * az;
      if (dd < 0.8 && dd > 1e-6 && this.state !== 'follow') { const l = Math.sqrt(dd), k = (0.9 - l) / 0.9; px += ax / l * k * 2; pz += az / l * k * 2; this.bumped = true; }
      vx += px * 1.3; vz += pz * 1.3;
    }
    const nx = this.x + vx * dt, nz = this.z + vz * dt, w = this.world;
    // (someone stepping out of a doorway starts inside a wall: let them walk out of it)
    if (w.free(nx, nz, 0.2) || !w.free(this.x, this.z, 0.2)) { this.x = nx; this.z = nz; } else if (w.free(nx, this.z, 0.2)) this.x = nx; else if (w.free(this.x, nz, 0.2)) this.z = nz;
    if (Math.hypot(vx, vz) > 0.05) this.turn(vx, vz, dt, 7);
    return d;
  }
  // walk along a field (downhill towards its goal), cutting corners where the way is clear. True on arrival.
  route(f, dt, speed, ctx) {
    const w = this.world, { here, next } = w.downhill(f, this.x, this.z);
    if (here === 0 || !next) return true;
    this.aimT -= dt;
    if (!this.aim || this.aimT <= 0 || Math.hypot(this.aim[0] - this.x, this.aim[1] - this.z) < 0.35) {
      this.aimT = 0.3; let tx = next[0], tz = next[1], cx = tx, cz = tz;
      for (let k = 0; k < 6; k++) { const s = w.downhill(f, cx, cz); if (!s.next || s.here === 0) break; cx = s.next[0]; cz = s.next[1]; if (this.clear(cx, cz)) { tx = cx; tz = cz; } else break; }
      this.aim = [tx, tz];
    }
    this.moveTo(this.aim[0], this.aim[1], dt, speed, ctx, false);
    return false;
  }
  // walk to a point: straight there if it's clear, else along a field to it
  walkTo(x, z, dt, speed, ctx, key) {
    const d = Math.hypot(x - this.x, z - this.z);
    if (d < 0.12) return true;
    if (d < 1.2 || this.clear(x, z)) { this.aim = null; this.moveTo(x, z, dt, speed, ctx); return false; }
    const f = this.world.field(key || `pt${Math.round(x * 2)},${Math.round(z * 2)}`, [[x, z]]);
    if (this.route(f, dt, speed, ctx)) { this.moveTo(x, z, dt, speed, ctx); }
    return false;
  }
  follow(f, dt, speed, ctx) { return this.route(f, dt, speed, ctx); }
  // sit on a seat whose top is at y
  sitAt(x, z, yaw, y, kind = 'sit') {
    const w = this.world, from = this.vx === undefined ? null : [this.vx, this.vz, this.vy, this.vyaw];
    this.glide = 0; this.x = x; this.z = z; this.yaw = yaw; this.sitY = y; this.seatDrop = y - w.groundY(x, z); this.sitKind = kind;
    this.sitAtXZ = [x, z]; this.seatFront = this.freeNear(x + Math.sin(yaw) * 0.72, z + Math.cos(yaw) * 0.72);
    // (from close by, they turn and sit; from far off (after loading) they're simply there)
    this.tr = from && this.g.visible && Math.hypot(from[0] - x, from[1] - z) < 1.9 ? { up: false, t: 0, dur: 0.95, x0: from[0], z0: from[1], y0: from[2], yaw0: from[3], kind } : null;
    this.place(y);
  }
  // getting up out of a seat: step out in front of it (never stay inside the chair), and rise there
  standUp() {
    const w = this.world;
    let fx = this.x, fz = this.z;
    if (this.seatFront && this.sitAtXZ && Math.hypot(fx - this.sitAtXZ[0], fz - this.sitAtXZ[1]) < 0.08) [fx, fz] = this.seatFront;
    [fx, fz] = this.freeNear(fx, fz);
    this.x = fx; this.z = fz; this.y = w.groundY(fx, fz); this.cur = 0; this.aim = null;
    const kind = this.lastSitKind || 'sit';
    this.tr = this.g.visible && this.vx !== undefined && Math.hypot(fx - this.vx, fz - this.vz) < 1.9 ? { up: true, t: 0, dur: 0.85, x0: this.vx, z0: this.vz, y0: this.vy, yaw0: this.vyaw, kind } : null;
    this.sitAtXZ = null;
  }
  // the nearest spot to stand on, clear of furniture
  freeNear(x, z, r = 0.22) {
    const w = this.world; if (w.free(x, z, r)) return [x, z];
    for (let d = 0.12; d < 1.8; d += 0.12) for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (w.free(px, pz, r)) return [px, pz]; }
    return [x, z];
  }

  // one task from the plan; true when it's done
  runTask(k, dt, ctx) {
    k.t = (k.t || 0) + dt;
    switch (k.type) {
      case 'walk': {
        if (k.prop !== undefined) this.hold(k.prop);
        if (k.gest) this.gesture(k.gest, 0.5);
        const sp = (k.run ? 3.0 : this.speed * (k.slow ? 0.55 : 1)) * (this.pale && !k.run ? 0.6 : 1);
        this.moving = true; this.running = !!k.run;
        if (k.t > (k.limit || 90)) return true; // give up, rather than walk into a wall for ever
        return this.walkTo(k.to[0], k.to[1], dt, sp, ctx, k.key);
      }
      case 'stand': {
        if (k.prop !== undefined) this.hold(k.prop);
        if (k.gest) this.gesture(k.gest, 0.5);
        const f = k.face?.x !== undefined ? [k.face.x, k.face.z] : k.face;
        if (f) this.faceTo(f[0], f[1], dt, 4);
        return k.t >= k.dur;
      }
      case 'crouch': {
        if (k.face) this.faceTo(k.face[0], k.face[1], dt, 4);
        if (k.gest) this.gesture(k.gest, 0.5);
        this.base = 'crouch'; return k.t >= k.dur;
      }
      case 'sit': {
        const st = k.seat;
        if (!k.on) { if (st.taken && st.taken !== this.id) return true; k.on = true; st.taken = this.id; this.sitAt(st.x - Math.sin(st.yaw) * 0.05, st.z - Math.cos(st.yaw) * 0.05, st.yaw, st.top, 'sit'); }
        if (k.prop !== undefined) this.hold(k.prop);
        if (k.gest) this.gesture(k.gest, 0.5);
        this.base = 'sit'; this.seated = true;
        if (k.t >= k.dur || k.stop) { st.taken = null; this.x = st.front.x; this.z = st.front.z; this.y = this.world.groundY(this.x, this.z); return true; }
        return false;
      }
      case 'swing': {
        const sw = k.sw;
        if (!k.on) { if (sw.userData.rider && sw.userData.rider !== this.id) return true; k.on = true; sw.userData.rider = this.id; this.hold(null); this.glide = 0.5; }
        sw.userData.amp = Math.min(0.55, (sw.userData.amp || 0.1) + dt * 0.08);
        sw.getWorldPosition(_v); const a = sw.rotation.x;
        this.swingPh = (sw.userData.ph || 0) + 1.2;
        this.x = _v.x; this.z = _v.z - Math.sin(a) * 1.6; this.yaw = 0; this.sitY = _v.y - Math.cos(a) * 1.6 + 0.025; this.seatDrop = this.sitY;
        this.base = 'swing'; this.seated = true; this.swingA = a;
        if (k.t >= k.dur) { sw.userData.rider = null; sw.userData.amp = 0.12; this.x = _v.x; this.z = _v.z + 0.8; this.y = 0; return true; }
        return false;
      }
      case 'talk': {
        const o = k.with;
        if (!o || o.gone || o.state !== 'life' || o.task?.with !== this) return true;
        this.faceTo(o.x, o.z, dt, 4); this.lookAt = o;
        return k.t >= k.dur || k.stop;
      }
      case 'do': return k.fn(this, dt, k);
      case 'vanish': this.wantsGone = true; return false;
    }
    return true;
  }

  update(dt, ctx) {
    this.t += dt; this._dt = dt; this.glide = (this.glide || 0) - dt;
    const w = this.world;
    this.moving = false; this.running = false; this.base = null; this.seated = false; this.bumped = false;
    if (this.tr) { this.tr.t += dt; if (this.tr.t >= this.tr.dur) this.tr = null; }
    const rising = this.tr && this.tr.up && this.state !== 'carried';
    if (!rising) switch (this.state) {
      case 'life': {
        if (!this.task && this.plan.length) { this.task = this.plan.shift(); this.task.t = 0; }
        if (this.task && this.runTask(this.task, dt, ctx)) { const k = this.task; this.task = null; k.done?.(this, k); }
        if (!this.moving) this.cur = 0;
        break;
      }
      case 'goto': { // along a named field; then onArrive
        if (this.follow(this.goal.f, dt, this.speed * 1.05, ctx)) { const g = this.goal; this.goal = null; g.arrive(this); } else this.moving = true;
        break;
      }
      case 'follow': {
        const p = w.player, d = Math.hypot(p.x - this.x, p.z - this.z);
        if (d > 1.4 + (this.slot || 0) * 0.7) {
          if (d < 3 && ctx.clearTo(this.x, this.z, p.x, p.z)) this.moveTo(p.x, p.z, dt, this.speed * 2.4, ctx, false);
          else this.follow(ctx.playerField(), dt, this.speed * 2.4, ctx);
          this.moving = true; this.running = d > 4;
        } else { this.cur = 0; this.faceTo(p.x, p.z, dt, 4); }
        if (d > 30) { this.x = p.x + 1; this.z = p.z; }
        this.lookAt = { x: p.x, y: p.y + 1.55, z: p.z };
        break;
      }
      case 'escape': {
        const sp2 = 3.0 * ctx.flee;
        if (this.timer > 0) { this.timer -= dt; this.squirmAtDoor = true; } else {
          this.squirmAtDoor = false;
          if (this.follow(ctx.exitField(), dt, sp2, ctx)) { this.state = 'escaped'; break; }
          if (ctx.locks && this.z > -1.0 && this.z < 0.6 && Math.abs(this.x) < 1.2 && !this.fought) { this.fought = true; this.timer = 4; }
        }
        this.moving = this.timer <= 0; this.running = true;
        break;
      }
      case 'seated': case 'waiting': case 'body': break;
    }
    this.fleeing = this.state === 'escape';
    const sitting = !rising && (this.state === 'seated' || this.state === 'waiting' || this.state === 'body' || this.seated);
    if (sitting) this.lastSitKind = this.base === 'swing' ? 'swing' : this.state === 'seated' ? this.sitKind || 'strap' : this.state === 'body' ? 'dead' : 'sit';
    if (this.wasSitting && !sitting && !rising && this.state !== 'carried' && !this.dead && this.lastSitKind !== 'swing') this.standUp();
    else if (this.wasSitting && !sitting) { this.glide = 0.5; this.y = w.groundY(this.x, this.z); }
    this.wasSitting = sitting;
    if (!sitting) { const gy = w.groundY(this.x, this.z); this.y += (gy - this.y) * Math.min(1, dt * 12); }
    this.place(sitting ? this.sitY : this.y);
    this.animate(dt);
    return this.moving;
  }

  // the whole body, every frame: legs, then arms and head, then where they're looking, then the face
  animate(dt) {
    const J = this.J, t = this.t;
    let base = this.base;
    if (this.state === 'seated') base = this.sitKind || 'strap';
    else if (this.state === 'waiting') base = 'sit';
    else if (this.state === 'body') base = 'dead';
    else if (!base) base = this.moving ? (this.running ? 'run' : 'walk') : 'stand';
    // turning on the spot takes a few little steps
    let dy = this.yaw - (this.lastYaw ?? this.yaw); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.lastYaw = this.yaw;
    this.turnRate = (this.turnRate || 0) * 0.85 + Math.abs(dy) / Math.max(dt, 1e-3) * 0.15;
    this.turning = base === 'stand' && this.turnRate > (this.turning ? 0.7 : 1.4);
    if (this.turning) { base = 'walk'; this.stride = 0.35; this.walkT += dt * 5; }
    else if (base === 'walk' || base === 'run') { this.stride = Math.max(0.45, Math.min(1.15, this.cur / 1.25)); this.walkT += dt * Math.max(0.6, this.cur) * (base === 'run' ? 2.6 : 4.2) / J.h; }
    const tr = this.tr;
    if (tr) {
      // standing <-> sitting: part way between the two, leaning forward over the knees in the middle
      const u = Math.min(1, tr.t / tr.dur), sk = tr.kind === 'dead' ? 'strap' : tr.kind || 'sit';
      const s = tr.up ? 1 - ease(u / 0.85) : ease((u - 0.32) / 0.62);
      // (turning round first takes a couple of small steps)
      let d = this.yaw - tr.yaw0; d = Math.atan2(Math.sin(d), Math.cos(d));
      const turning = !tr.up && u < 0.4 && Math.abs(d) > 0.6;
      if (turning) { this.stride = 0.3; this.walkT += dt * 6; }
      poseMix(this, turning ? 'walk' : 'stand', sk, s, turning ? this.walkT : t, t);
      const b = Math.sin(Math.PI * s) * (tr.up ? 1 : 0.85);
      J.hips.rotation.x += 0.3 * b; J.torso.rotation.x += 0.42 * b; J.head.rotation.x -= 0.45 * b;
      for (const A of [J.LA, J.RA]) { A.up.rotation.x -= 0.55 * b; A.fore.rotation.x -= 0.45 * b; }
      base = 'trans'; this.blendT = 0;
    } else if (base === 'walk' || base === 'run') pose(this, base, this.walkT); else pose(this, base, t);
    if (base !== this.lastBase) { this.blendT = this.lastBase === 'trans' ? 0.15 : (this.lastBase === 'walk' || this.lastBase === 'run') && base === 'stand' ? 0.3 : base === 'walk' && this.lastBase === 'stand' ? 0.22 : 0.5; this.lastBase = base; }
    if (this.dead) { this.blend(dt); return; }
    // the arms hold whatever they're holding
    let w = 1;
    const T = (o, x, y, z) => { if (x !== null && x !== undefined) o.rotation.x += (x - o.rotation.x) * w; if (y !== null && y !== undefined) o.rotation.y += (y - o.rotation.y) * w; if (z !== null && z !== undefined) o.rotation.z += (z - o.rotation.z) * w; };
    const hold = this.prop && HOLD[this.prop];
    if (hold === 'R') { T(J.RA.up, -0.12, -0.15, 0.1); T(J.RA.fore, -1.3); }
    else if (hold === 'L') { T(J.LA.up, -0.1, 0.2, -0.1); T(J.LA.fore, -1.35); }
    else if (hold === 'low') { T(J.RA.up, -0.35, 0, 0.12); T(J.RA.fore, -0.4); }
    else if (hold === 'can') { T(J.RA.up, -0.1, 0, 0.12); T(J.RA.fore, -0.15); }
    else if (hold === 'phone' && !this.gest) GESTURES.phone(J, t, T);
    else if (hold === 'read' && !this.gest) GESTURES.read(J, t, T);
    if (this.squirmAtDoor) { J.torso.rotation.z = Math.sin(t * 9) * 0.15; J.LA.up.rotation.x = J.RA.up.rotation.x = -2.2 + Math.sin(t * 11) * 0.3; }
    // a gesture, easing in and out
    if (this.gestPrev) {
      // (the one before, fading out under the new one)
      this.gestPrevT += dt; const fo = this.gest ? 1 - Math.min(1, this.gestT / 0.35) : 0;
      if (fo <= 0) this.gestPrev = null; else { w = fo * this.gestPrevW; const fn = GESTURES[this.gestPrev]; if (fn) fn(J, this.gestPrevT, T); w = 1; }
    }
    if (this.gest) {
      this.gestT += dt;
      const fadeOut = this.gestEnd !== Infinity && this.gestT > this.gestEnd ? Math.max(0, 1 - (this.gestT - this.gestEnd) / 0.4) : 1;
      const k = Math.min(1, this.gestT / 0.35); w = k * k * (3 - 2 * k) * fadeOut; this.gestW = w;
      const fn = GESTURES[this.gest]; if (fn) fn(J, this.gestT, T);
      if (fadeOut <= 0) { this.gest = null; this.gestPrev = null; }
      w = 1;
    }
    // drained ones stoop
    if (this.pale && this.state !== 'seated') { J.torso.rotation.x += 0.22; J.head.rotation.x += 0.3; }
    // things in their hands pop in
    if (this.prop && this.propT < 1) { this.propT = Math.min(1, (this.propT || 0) + dt * 5); const u = this.propT, e = 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2; J.props[this.prop].scale.setScalar(Math.max(0.2, e)); }
    // talking: a little nod along with the words
    if (this.talkT > 0) { J.head.rotation.x += Math.sin(t * 7.3) * 0.035; J.head.rotation.z += Math.sin(t * 3.1) * 0.02; }
    // where they're looking: the eyes first, then the head, and a little of the body
    let want = 0, pitch = 0;
    let L = this.lookAt;
    // with nothing to look at, they glance about now and then
    if (!L && (base === 'stand' || base === 'sit') && !this.gest) {
      this.glanceT = (this.glanceT ?? 2 + Math.random() * 4) - dt;
      if (this.glanceT <= 0) { this.glanceT = 2.5 + Math.random() * 5; this.glance = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 1.6; this.glanceP = (Math.random() - 0.6) * 0.3; }
      if (this.glance) L = { x: this.x + Math.sin(this.yaw + this.glance) * 4, z: this.z + Math.cos(this.yaw + this.glance) * 4, y: this.g.position.y + 1.5 * J.h - (this.glanceP || 0) * 4 };
    } else this.glance = 0;
    if (L && !(this.gest && ['phone', 'read', 'sob', 'watch', 'bow', 'tie'].includes(this.gest))) {
      const lx = L.x, lz = L.z, ly = L.J ? L.y + 1.5 * L.J.h : L.y ?? 1.5;
      const dx = lx - this.x, dz = lz - this.z, d = Math.hypot(dx, dz);
      want = Math.atan2(dx, dz) - this.yaw; want = Math.atan2(Math.sin(want), Math.cos(want));
      if (Math.abs(want) > 2.2) want = 0;
      want = Math.max(-1.15, Math.min(1.15, want));
      pitch = Math.max(-0.45, Math.min(0.45, -Math.atan2(ly - (this.g.position.y + 1.5 * J.h), Math.max(0.3, d))));
    }
    this.lookYaw += (want - this.lookYaw) * Math.min(1, dt * 4); this.lookPitch += (pitch - this.lookPitch) * Math.min(1, dt * 4);
    J.head.rotation.y += this.lookYaw * 0.8; J.torso.rotation.y += this.lookYaw * 0.2; J.head.rotation.x += this.lookPitch;
    if (this.pale) J.head.rotation.x -= Math.abs(this.lookYaw) * 0.1;
    this.eyeX += (Math.max(-1, Math.min(1, (want - this.lookYaw) * 3)) - this.eyeX) * Math.min(1, dt * 10);
    J.pupils.position.x = this.eyeX * 0.006; J.pupils.position.y = -this.lookPitch * 0.006;
    this.blend(dt);
    // the face
    this.talkT -= dt;
    const [m0, br] = FACE[this.pale ? (this.face === 'scared' ? 'scared' : 'blank') : this.face] || FACE.happy;
    let m = m0;
    if (this.talkT > 0) { this.mouthT -= dt; if (this.mouthT <= 0) { this.mouthT = 0.07 + Math.random() * 0.1; this.mouthOpen = !this.mouthOpen; } if (this.mouthOpen) m = 'open'; }
    const key = m + br;
    if (key !== this.mouthNow) {
      this.mouthNow = key;
      for (const k in J.mouth) J.mouth[k].scale.setScalar(k === m ? 1 : OFF);
      for (const k in J.brows) J.brows[k].scale.setScalar(k === br ? 1 : OFF);
    }
    // blinking
    this.blink -= dt;
    J.eyes.scale.y = this.blink < 0.12 ? 0.12 : 1;
    if (this.blink < 0) this.blink = (this.pale ? 5 : 2) + Math.random() * 4;
  }
}
// every bone eases from where it was towards where this frame wants it: quickly while walking along,
// slowly for a moment when someone changes what they're doing (sitting down, stopping, getting up)
Person.prototype.blend = function (dt) {
  const J = this.J;
  const B = this.blendB || (this.blendB = bonesOf(J));
  const P = this.prevRot;
  if (!P) { this.prevRot = new Float32Array(B.length * 3 + 1); B.forEach((b, i) => { this.prevRot[i * 3] = b.rotation.x; this.prevRot[i * 3 + 1] = b.rotation.y; this.prevRot[i * 3 + 2] = b.rotation.z; }); this.prevRot[B.length * 3] = J.hips.position.y; return; }
  this.blendT = (this.blendT || 0) - dt;
  const k = 1 - Math.exp(-(this.tr ? 16 : this.blendT > 0 ? 7 : 38) * dt);
  for (let i = 0; i < B.length; i++) {
    const r = B[i].rotation, j = i * 3;
    r.x = P[j] += (r.x - P[j]) * k; r.y = P[j + 1] += (r.y - P[j + 1]) * k; r.z = P[j + 2] += (r.z - P[j + 2]) * k;
  }
  const n = B.length * 3; J.hips.position.y = P[n] += (J.hips.position.y - P[n]) * k;
};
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
