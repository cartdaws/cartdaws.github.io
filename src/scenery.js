// The life of the place: details in the clinic and round the town, and things that move (cars and a bus, clouds,
// balloons, a fountain, a ceiling fan, flags and washing in the breeze). There's less of it as things go wrong.
// (Called by World.build; materials are made inside the functions, as world.js and this file need each other.)
import * as THREE from 'three';
import { toon, basic, box, rbox, cyl, sph, add, Parts, canvasTex, mergeStatic, M, sway, uvw, leafT, rnd } from './world.js';

const keep = (o) => { o.userData.keep = true; return o; };
const tri = (a, b, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); g.computeVertexNormals(); return g; };
// a picture in a frame, hung flat on a wall (yaw: which way it faces)
function framed(S, x, y, z, yaw, w, h, draw, frameC = 0xc8885a) {
  const t = canvasTex(256, Math.round(256 * h / w), draw);
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  add(S, rbox(w + 0.1, h + 0.1, 0.04, 0.012), toon(frameC), x + sx * 0.02, y, z + sz * 0.02, yaw);
  add(S, box(w, h, 0.006), toon(0xffffff, { map: t }), x + sx * 0.042, y, z + sz * 0.042, yaw);
}
const sky = (c, w, h, a = '#bfe4ff', b = '#fff4e0') => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, w, h); };
const PICS = {
  hills: (c, w, h) => {
    sky(c, w, h); c.fillStyle = '#ffd860'; c.beginPath(); c.arc(w * 0.76, h * 0.28, 22, 0, 7); c.fill();
    c.fillStyle = '#9fd48a'; c.beginPath(); c.ellipse(w * 0.25, h, w * 0.5, h * 0.42, 0, 0, 7); c.fill();
    c.fillStyle = '#7ab86a'; c.beginPath(); c.ellipse(w * 0.8, h * 1.05, w * 0.55, h * 0.4, 0, 0, 7); c.fill();
    for (let i = 0; i < 18; i++) { c.fillStyle = ['#ff8ab0', '#fff', '#ffd860'][i % 3]; c.beginPath(); c.arc(20 + (i * 47) % (w - 30), h * 0.82 + (i * 13) % 26, 3, 0, 7); c.fill(); }
  },
  flowers: (c, w, h) => {
    c.fillStyle = '#fff2e4'; c.fillRect(0, 0, w, h); c.fillStyle = '#7ac4c0'; c.fillRect(w * 0.36, h * 0.62, w * 0.28, h * 0.3);
    for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4, x = w / 2 + Math.sin(a) * w * 0.26, y = h * 0.42 - Math.cos(a) * h * 0.18; c.strokeStyle = '#5f9e62'; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2, h * 0.64); c.lineTo(x, y); c.stroke(); c.fillStyle = ['#e0607a', '#ffd860', '#ff8ab0', '#b8a0ff'][i % 4]; for (let k = 0; k < 5; k++) { const b = k / 5 * 6.28; c.beginPath(); c.arc(x + Math.cos(b) * 9, y + Math.sin(b) * 9, 8, 0, 7); c.fill(); } c.fillStyle = '#fff6c0'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); }
  },
  heart: (c, w, h) => {
    c.fillStyle = '#fff6ee'; c.fillRect(0, 0, w, h); c.fillStyle = '#e0607a'; c.beginPath(); const x = w / 2, y = h * 0.42, s = h * 0.22;
    c.moveTo(x, y + s * 1.4); c.bezierCurveTo(x - s * 2.2, y - s * 0.2, x - s * 0.9, y - s * 1.6, x, y - s * 0.5); c.bezierCurveTo(x + s * 0.9, y - s * 1.6, x + s * 2.2, y - s * 0.2, x, y + s * 1.4); c.fill();
    c.fillStyle = '#7ac4c0'; c.font = 'bold 26px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('You matter!', w / 2, h * 0.9);
  },
  cert: (c, w, h) => {
    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e0b050'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#8a6a3a'; c.textAlign = 'center'; c.font = 'bold 24px Fredoka, sans-serif'; c.fillText('Certificate', w / 2, 52); c.font = '18px Fredoka, sans-serif'; c.fillText('of Cheerfulness', w / 2, 80);
    c.fillStyle = '#e0607a'; c.beginPath(); c.arc(w / 2, h - 50, 20, 0, 7); c.fill(); c.fillStyle = '#ffd860'; c.beginPath(); c.arc(w / 2, h - 50, 12, 0, 7); c.fill();
  },
};

export function buildScenery(w) {
  const sc = w.sc = { cars: [], clouds: [], balloons: [], night: [], drops: null, beacons: [], fan: null };
  const P = w.pal, spring = !!P.bloom;
  // ------------------------------------------------ in the clinic
  {
    const S = new THREE.Group(); w.clinic.add(S);
    // curtains at the two front windows, on a rod, with a frill along the top
    const curtA = toon(0xf6c4cc), curtB = toon(0xeeb0bc), rodM = M.brass;
    for (const x of [-4.6, 4.6]) {
      add(S, cyl(0.016, 0.016, 2.5, 6), rodM, x, 2.36, -0.25).rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) add(S, sph(0.035, 8, 6), rodM, x + s * 1.25, 2.36, -0.25);
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) add(S, rbox(0.13, 1.42, 0.05, 0.02), k % 2 ? curtB : curtA, x + s * (0.88 + k * 0.11), 1.64, -0.24 - (k % 2) * 0.03);
      add(S, rbox(2.2, 0.2, 0.05, 0.02), curtB, x, 2.27, -0.29);
      for (let k = 0; k < 11; k++) add(S, sph(0.05, 6, 4), curtA, x - 1.0 + k * 0.2, 2.16, -0.3).scale.set(1, 0.6, 0.4);
    }
    // a runner down the middle, from the door to the back
    const runT = canvasTex(128, 512, (c, cw, ch) => {
      c.fillStyle = '#d86a84'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#fff2e4'; c.fillRect(8, 8, cw - 16, ch - 16); c.fillStyle = '#e88aa0'; c.fillRect(16, 16, cw - 32, ch - 32);
      for (let y = 40; y < ch - 30; y += 48) { c.fillStyle = '#fff2e4'; c.beginPath(); c.moveTo(cw / 2, y - 16); c.lineTo(cw / 2 + 18, y); c.lineTo(cw / 2, y + 16); c.lineTo(cw / 2 - 18, y); c.fill(); c.fillStyle = '#7ac4c0'; c.beginPath(); c.arc(cw / 2, y, 6, 0, 7); c.fill(); }
    });
    add(S, box(1.15, 0.01, 4.3), toon(0xffffff, { map: runT }), 0, 0.046, -3.05);
    // pictures on the walls
    // (clear of the curtains, and of the shelf of folders below)
    framed(S, 2.7, 1.85, -0.17, Math.PI, 0.8, 0.6, PICS.hills);
    framed(S, 7.83, 2.2, -3.25, -Math.PI / 2, 0.7, 0.55, PICS.heart, 0xe0607a);
    framed(S, -7.83, 2.1, -1.95, Math.PI / 2, 0.55, 0.7, PICS.flowers);
    // a shelf with folders behind the desk
    add(S, rbox(1.0, 0.04, 0.26, 0.01), M.wood, 7.72, 1.38, -3.25, Math.PI / 2);
    { const fo = new Parts(); for (let k = 0; k < 6; k++) fo.add(box(0.24, 0.3, 0.05), [0xe0607a, 0x7ac4c0, 0xffd860, 0x8ab8f0, 0xf6c4cc, 0xbfe6d6][k], 7.72, 1.55, -3.6 + k * 0.07); S.add(keep(fo.mesh())); }
    add(S, cyl(0.06, 0.05, 0.1, 10), M.pot, 7.72, 1.45, -2.9); add(S, sph(0.08, 8, 6), M.plant, 7.72, 1.56, -2.9);
    // a bookcase by the seats, with books and toys
    {
      const bc = new THREE.Group(); bc.position.set(-7.66, 0.04, -2.03); bc.rotation.y = Math.PI / 2; S.add(bc);
      for (const sx of [-0.35, 0.35]) add(bc, rbox(0.04, 1.36, 0.32, 0.01), M.wood, sx, 0.68, -0.02);
      add(bc, rbox(0.74, 0.04, 0.32, 0.01), M.wood, 0, 1.34, -0.02); add(bc, rbox(0.74, 0.06, 0.32, 0.01), M.wood, 0, 0.03, -0.02);
      for (const y of [0.44, 0.86]) add(bc, box(0.66, 0.025, 0.3), M.wood, 0, y - 0.0125, -0.02);
      add(bc, box(0.66, 1.28, 0.01), toon(0xf6e3c8), 0, 0.68, -0.17);
      const cols = [0xe0607a, 0x7ac4c0, 0xffd860, 0x8ab8f0, 0xb8a0ff, 0xff9a6a, 0xbfe6d6];
      const books = new Parts(); for (const y of [0.06, 0.445, 0.865]) { let x = -0.3; for (let k = 0; x < 0.25; k++) { const bw = 0.04 + rnd() * 0.035, bh = 0.24 + rnd() * 0.1, tilt = k % 7 === 6 ? 0.2 : 0; books.add(box(bw, bh, 0.2), cols[(k + Math.round(y * 10)) % cols.length], x + bw / 2 + tilt * bh / 2, y + bh / 2, 0.03, 0, 0, -tilt); x += bw + 0.006 + tilt * bh; } } bc.add(keep(books.mesh()));
      add(bc, sph(0.07, 10, 8), toon(0xff8ab0), 0.18, 1.43, 0.03); add(bc, rbox(0.12, 0.12, 0.12, 0.02), toon(0xffd860), -0.15, 1.42, 0.03);
      w.solid(-7.85, -2.42, -7.45, -1.64);
    }
    // a sideboard under the clinic plan, with a lamp and a vase of flowers
    add(S, rbox(1.8, 0.74, 0.42, 0.03), M.white, 5.0, 0.41, -5.6);
    for (const s of [-1, 1]) add(S, box(0.84, 0.6, 0.01), toon(0xf6c4cc), 5.0 + s * 0.44, 0.42, -5.385);
    for (const s of [-1, 1]) add(S, sph(0.02, 6, 4), M.brass, 5.0 + s * 0.08, 0.5, -5.37);
    add(S, cyl(0.07, 0.09, 0.05, 12), M.brass, 4.35, 0.81, -5.6); add(S, cyl(0.012, 0.012, 0.3, 6), M.brass, 4.35, 0.98, -5.6);
    const shade = add(S, cyl(0.1, 0.17, 0.18, 14, true), toon(0xfff2dc, { side: THREE.DoubleSide, emissive: 0x000000 }), 4.35, 1.16, -5.6); sc.lampShade = shade.material;
    add(S, cyl(0.06, 0.08, 0.2, 10), toon(0x7ac4c0), 5.7, 0.88, -5.6);
    for (let k = 0; k < 6; k++) { const a = k * 1.05; add(S, cyl(0.005, 0.005, 0.2, 3), toon(0x5a9a5a), 5.7 + Math.cos(a) * 0.03, 1.06, -5.6 + Math.sin(a) * 0.03); add(S, sph(0.035, 6, 4), toon([0xff8ab0, 0xffd860, 0xffffff][k % 3]), 5.7 + Math.cos(a) * 0.06, 1.17, -5.6 + Math.sin(a) * 0.06); }
    for (let k = 0; k < 3; k++) add(S, box(0.2, 0.006, 0.28), toon([0xfff6e8, 0xffd0dc, 0xd0f0d8][k]), 5.15 + k * 0.03, 0.79 + k * 0.006, -5.6, k * 0.25);
    w.solid(4.1, -5.85, 5.9, -5.38);
    // a gumball machine in the corner
    {
      const gm = new THREE.Group(); gm.position.set(7.35, 0.04, -0.6); S.add(gm);
      add(gm, cyl(0.16, 0.2, 0.06, 14), M.pink, 0, 0.03, 0); add(gm, cyl(0.035, 0.035, 0.7, 8), M.chrome, 0, 0.4, 0);
      // (its knob and the flap the sweets come out of face into the room, not the wall)
      add(gm, rbox(0.3, 0.26, 0.3, 0.05), M.pink, 0, 0.86, 0); add(gm, cyl(0.04, 0.04, 0.03, 10), M.chrome, -0.16, 0.9, 0).rotation.z = Math.PI / 2;
      add(gm, box(0.012, 0.07, 0.09), M.chrome, -0.152, 0.79, 0);
      const balls = new Parts(); for (let k = 0; k < 26; k++) { const a = rnd() * 6.28, r = rnd() * 0.13, y = 1.05 + rnd() * 0.17; balls.add(sph(0.035, 6, 5), [0xe0607a, 0xffd860, 0x7ac4c0, 0x8ab8f0, 0xffffff, 0xb8a0ff][k % 6], Math.cos(a) * r, y, Math.sin(a) * r); }
      gm.add(keep(balls.mesh()));
      add(gm, sph(0.19, 14, 10), new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.28, depthWrite: false }), 0, 1.12, 0);
      add(gm, cyl(0.07, 0.09, 0.06, 12), M.pink, 0, 1.32, 0);
      w.solid(7.12, -0.84, 7.6, -0.36);
    }
    // a ceiling fan, turning (it slows as things go wrong)
    {
      const f = keep(new THREE.Group()); f.position.set(0, 3.0, -3.0); w.clinic.add(f);
      add(f, cyl(0.02, 0.02, 0.3, 6), M.brass, 0, -0.15, 0); add(f, cyl(0.06, 0.06, 0.03, 10), M.brass, 0, -0.015, 0);
      const rot = new THREE.Group(); rot.position.y = -0.36; f.add(rot);
      add(rot, cyl(0.12, 0.1, 0.12, 14), M.white, 0, 0, 0); add(rot, sph(0.09, 10, 6), toon(0xfff6dc), 0, -0.07, 0).scale.y = 0.6;
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, b = add(rot, rbox(0.72, 0.014, 0.15, 0.006), M.wood, Math.cos(a) * 0.48, 0.02, Math.sin(a) * 0.48); b.rotation.y = -a; b.rotation.x = 0.12; }
      sc.fan = rot;
    }
    // the back room: a desk for the doctor, a glass cabinet, plants, certificates, a height chart
    add(S, rbox(1.5, 0.05, 0.7, 0.015), M.wood, -4.6, 0.77, -6.52);
    for (const sx of [-0.68, 0.68]) add(S, rbox(0.06, 0.73, 0.62, 0.01), M.white, -4.6 + sx, 0.405, -6.52);
    // (the desk's back is to the wall, so the screen sits at the back facing the chair, the keyboard at the front)
    add(S, rbox(0.5, 0.33, 0.04, 0.015), M.dark, -4.75, 1.1, -6.32); add(S, box(0.46, 0.28, 0.005), basic(0x8ad8c8), -4.75, 1.1, -6.342);
    add(S, cyl(0.02, 0.03, 0.14, 6), M.dark, -4.75, 0.86, -6.29); add(S, rbox(0.16, 0.012, 0.12, 0.005), M.dark, -4.75, 0.8, -6.29); add(S, rbox(0.4, 0.015, 0.13, 0.005), toon(0xe8e0d0), -4.75, 0.8, -6.66);
    add(S, cyl(0.04, 0.035, 0.09, 10), toon(0xe0607a), -4.08, 0.84, -6.34);
    add(S, cyl(0.07, 0.08, 0.03, 10), M.dark, -5.15, 0.81, -6.36); add(S, cyl(0.01, 0.01, 0.35, 5), M.dark, -5.15, 0.98, -6.36).rotation.z = 0.3; add(S, cyl(0.04, 0.09, 0.1, 10, true), toon(0x7ac4c0, { side: THREE.DoubleSide }), -5.2, 1.16, -6.38);
    for (let k = 0; k < 3; k++) add(S, box(0.22, 0.006, 0.3), M.paper, -4.25, 0.8 + k * 0.006, -6.62, k * 0.3);
    add(S, rbox(0.46, 0.07, 0.44, 0.03), M.dark, -4.6, 0.5, -7.2); add(S, rbox(0.44, 0.5, 0.06, 0.03), M.dark, -4.6, 0.8, -7.42);
    add(S, cyl(0.025, 0.025, 0.4, 6), M.steelD, -4.6, 0.26, -7.2);
    for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28; add(S, box(0.28, 0.025, 0.035), M.steelD, -4.6 + Math.cos(a) * 0.13, 0.055, -7.2 + Math.sin(a) * 0.13, -a); }
    w.solid(-5.38, -6.9, -3.82, -6.15); w.solid(-4.85, -7.5, -4.35, -6.95);
    {
      // (its back to the wall, the glass front to the room)
      const cab = new THREE.Group(); cab.position.set(4.6, 0.04, -6.38); cab.rotation.y = Math.PI; S.add(cab);
      // (a back, sides, top and plinth, open at the front behind the glass, so what's on the shelves shows)
      add(cab, box(1.3, 1.9, 0.03), M.white, 0, 0.95, -0.195); add(cab, box(1.24, 1.3, 0.005), toon(0xe4f2ee), 0, 1.05, -0.177);
      for (const s of [-1, 1]) add(cab, box(0.03, 1.9, 0.42), M.white, s * 0.635, 0.95, 0);
      add(cab, rbox(1.32, 0.05, 0.44, 0.015), M.white, 0, 1.905, 0); add(cab, box(1.3, 0.1, 0.42), M.white, 0, 0.05, 0);
      add(cab, box(1.24, 0.3, 0.02), M.white, 0, 0.25, 0.2); for (const s of [-1, 1]) add(cab, box(0.1, 0.02, 0.02), M.steelD, s * 0.08, 0.32, 0.215);
      add(cab, box(1.24, 0.17, 0.02), M.white, 0, 1.79, 0.2); add(cab, box(1.24, 0.03, 0.4), M.white, 0, 0.4, 0);
      for (const y of [0.55, 1.0, 1.45]) add(cab, box(1.2, 0.02, 0.36), toon(0xf0f4f4), 0, y, 0.02);
      const bc = [0xffd860, 0x9fd8ff, 0xff8ab0, 0x9ae8a0, 0xffb070, 0xb8a0ff];
      const jars = new Parts(); for (const y of [0.56, 1.01, 1.46]) for (let k = 0; k < 7; k++) { const h = 0.12 + ((k * 7 + Math.round(y * 10)) % 3) * 0.04, x = -0.48 + k * 0.16; jars.add(cyl(0.035, 0.035, h, 8), bc[(k + Math.round(y * 3)) % bc.length], x, y + 0.01 + h / 2, 0.03); jars.add(cyl(0.03, 0.03, 0.03, 8), 0xfaf6ee, x, y + 0.025 + h, 0.03); } cab.add(keep(jars.mesh()));
      add(cab, box(1.22, 1.3, 0.01), M.glass, 0, 1.05, 0.215);
      add(cab, box(0.02, 1.3, 0.02), M.white, 0, 1.05, 0.215);
      w.solid(3.92, -6.62, 5.28, -6.15);
    }
    for (const [x, z] of [[-7.45, -6.6], [7.45, -6.6]]) {
      add(S, cyl(0.2, 0.15, 0.38, 12), M.pot, x, 0.23, z); add(S, cyl(0.19, 0.19, 0.01, 12), M.soil, x, 0.42, z);
      for (let k = 0; k < 9; k++) { const a = k * 2.4, l = add(S, sph(0.12, 7, 5), k % 2 ? M.plant : M.plantD, x + Math.cos(a) * 0.08, 0.62 + (k % 3) * 0.12, z + Math.sin(a) * 0.08); l.scale.set(0.5, 1.4, 0.25); l.rotation.set(Math.sin(a) * 0.6, -a, Math.cos(a) * 0.6); }
      w.solid(x - 0.22, z - 0.22, x + 0.22, z + 0.22);
    }
    framed(S, 5.0, 1.85, -15.83, 0, 0.42, 0.32, PICS.cert, 0xe0b050); framed(S, 5.7, 1.85, -15.83, 0, 0.42, 0.32, PICS.cert, 0xe0b050);
    const hcT = canvasTex(64, 512, (c, cw, ch) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, cw, ch); for (let i = 0; i < 20; i++) { const y = ch - i * ch / 20; c.fillStyle = ['#e0607a', '#ffd860', '#7ac4c0', '#8ab8f0'][i % 4]; c.fillRect(0, y - ch / 20, 12, ch / 20); c.fillStyle = '#4a3f45'; c.fillRect(12, y - 1, i % 2 ? 10 : 22, 2); } });
    add(S, box(0.3, 1.9, 0.01), toon(0xffffff, { map: hcT }), 7.84, 1.1, -12.6, -Math.PI / 2);
    mergeStatic(S);
  }
  // ------------------------------------------------ round the clinic
  {
    const S = new THREE.Group(); w.clinic.add(S);
    // (clipped bushes are evergreen: in autumn they stay mostly green while the trees turn, rather than going orange like boulders)
    const bushM = sway(toon(new THREE.Color(P.leaf).lerp(new THREE.Color(0x3a7a3a), P.name === 'autumn' ? 0.82 : 0.4).getHex(), { map: leafT }), 0.03, 0.3);
    for (const x of [-7.3, -6.15, -3.35, 3.35, 6.15, 7.3]) { const b = add(S, uvw(sph(0.5, 12, 8), x, 0.38, 0.68, 0.5), bushM, x, 0.38, 0.68); b.scale.set(0.92, 0.78, 0.74); w.solid(x - 0.4, 0.3, x + 0.4, 1.05); }
    // window boxes of flowers under the front windows
    for (const x of [-4.6, 4.6]) {
      add(S, rbox(1.5, 0.2, 0.24, 0.03), M.pink, x, 0.94, 0.4);
      for (let k = 0; k < 9; k++) { add(S, sph(0.06, 6, 4), toon(0x5f9e62), x - 0.6 + k * 0.15, 1.06, 0.4); add(S, sph(0.045, 6, 4), toon([0xffffff, 0xffd860, 0xff8ab0][k % 3]), x - 0.6 + k * 0.15, 1.13, 0.43); }
    }
    // lamps either side of the door
    sc.sconce = basic(0xf6efe0);
    for (const s of [-1, 1]) { add(S, rbox(0.14, 0.2, 0.1, 0.02), M.dark, s * 1.5, 2.15, 0.26); add(S, rbox(0.12, 0.16, 0.12, 0.03), sc.sconce, s * 1.5, 2.1, 0.32); }
    // pipes down the corners, a mat at the door, a rack with two bicycles
    for (const s of [-1, 1]) { add(S, cyl(0.05, 0.05, 3.3, 8), M.white, s * 8.3, 1.65, 0.3); add(S, cyl(0.08, 0.05, 0.12, 8), M.white, s * 8.3, 0.08, 0.3); }
    const matT = canvasTex(256, 128, (c, cw, ch) => { c.fillStyle = '#8a6a4a'; c.fillRect(0, 0, cw, ch); c.strokeStyle = '#a8865e'; c.lineWidth = 6; c.strokeRect(10, 10, cw - 20, ch - 20); c.fillStyle = '#fff2dc'; c.font = 'bold 40px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Welcome', cw / 2, ch / 2 + 2); });
    add(S, box(1.4, 0.02, 0.62), toon(0xffffff, { map: matT }), 0, 0.071, 0.7);
    {
      const br = new THREE.Group(); br.position.set(5.5, 0.0, 1.95); S.add(br);
      for (let k = 0; k < 4; k++) { const hoop = add(br, new THREE.TorusGeometry(0.28, 0.02, 5, 12, Math.PI), M.steelD, -0.6 + k * 0.4, 0.04, 0); hoop.rotation.y = Math.PI / 2; }
      for (const [x, col] of [[-0.4, 0xe0607a], [0.4, 0x7ac4c0]]) {
        // a proper bicycle, side on along its own x: a diamond frame, fork and stays, saddle, bars, spoked wheels
        const b = new THREE.Group(); b.position.set(x, 0, 0); br.add(b); b.rotation.y = Math.PI / 2;
        const fm = toon(col, { rough: 0.32, metal: 0.25 });
        const tube = (a, c, r, m, z = 0) => { const dx = c[0] - a[0], dy = c[1] - a[1]; const o = add(b, cyl(r, r, Math.hypot(dx, dy), 7), m, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, z); o.rotation.z = -Math.atan2(dx, dy); return o; };
        const R = [-0.5, 0.33], F = [0.5, 0.33], BB = [-0.06, 0.3], ST = [-0.2, 0.72], HT = [0.34, 0.72], HB = [0.38, 0.6], SS = [-0.19, 0.69];
        tube(BB, ST, 0.017, fm); tube([-0.19, 0.7], HT, 0.015, fm); tube(BB, HB, 0.019, fm); tube(HB, HT, 0.021, fm);
        for (const z of [-0.035, 0.035]) { tube(BB, R, 0.01, fm, z); tube(SS, R, 0.009, fm, z); tube(HB, F, 0.011, fm, z); }
        tube(ST, [-0.23, 0.8], 0.011, M.chrome); add(b, rbox(0.25, 0.05, 0.11, 0.02), M.dark, -0.25, 0.83, 0);
        tube(HT, [0.31, 0.85], 0.011, M.chrome); add(b, cyl(0.011, 0.011, 0.46, 6), M.chrome, 0.3, 0.85, 0).rotation.x = Math.PI / 2;
        for (const z of [-0.2, 0.2]) add(b, cyl(0.016, 0.016, 0.1, 6), M.dark, 0.3, 0.85, z).rotation.x = Math.PI / 2;
        for (const [hx, hy] of [R, F]) {
          add(b, new THREE.TorusGeometry(0.3, 0.024, 8, 28), M.rubber, hx, hy, 0);
          add(b, new THREE.TorusGeometry(0.272, 0.009, 4, 28), M.chrome, hx, hy, 0);
          add(b, cyl(0.022, 0.022, 0.09, 8), M.chrome, hx, hy, 0).rotation.x = Math.PI / 2;
          for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, zz = k % 2 ? 0.02 : -0.02; tube([hx, hy], [hx + Math.cos(a) * 0.27, hy + Math.sin(a) * 0.27], 0.0022, M.chrome, zz); }
        }
        // the cranks, a chainring and pedals
        add(b, cyl(0.03, 0.03, 0.1, 8), M.steelD, BB[0], BB[1], 0).rotation.x = Math.PI / 2;
        add(b, new THREE.TorusGeometry(0.075, 0.008, 4, 18), M.chrome, BB[0], BB[1], 0.05);
        for (const s2 of [-1, 1]) { const c2 = tube(BB, [BB[0] + s2 * 0.05, BB[1] - s2 * 0.15], 0.01, M.steelD, s2 * 0.06); c2.userData.k = 1; add(b, box(0.09, 0.02, 0.06), M.dark, BB[0] + s2 * 0.05, BB[1] - s2 * 0.15, s2 * 0.1); }
      }
      w.solid(4.85, 1.1, 6.15, 2.8);
    }
    mergeStatic(S);
    // a flag on a pole, at the corner of the clinic
    const fp = new THREE.Group(); fp.position.set(8.95, 0, 1.7); w.clinic.add(fp);
    add(fp, cyl(0.035, 0.05, 5.2, 8), M.white, 0, 2.6, 0); add(fp, sph(0.07, 8, 6), M.brass, 0, 5.24, 0); add(fp, cyl(0.16, 0.2, 0.12, 10), M.white, 0, 0.06, 0);
    const flagT = canvasTex(256, 160, (c, cw, ch) => { c.fillStyle = '#e0607a'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#fff6ee'; c.fillRect(0, ch * 0.72, cw, ch * 0.12); c.fillStyle = '#ffd860'; c.beginPath(); c.arc(cw * 0.42, ch * 0.42, 34, 0, 7); c.fill(); c.strokeStyle = '#ffd860'; c.lineWidth = 6; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; c.beginPath(); c.moveTo(cw * 0.42 + Math.cos(a) * 42, ch * 0.42 + Math.sin(a) * 42); c.lineTo(cw * 0.42 + Math.cos(a) * 54, ch * 0.42 + Math.sin(a) * 54); c.stroke(); } });
    const fg = new THREE.PlaneGeometry(1.5, 0.95, 10, 2); fg.translate(0.78, 0, 0);
    const flag = keep(add(fp, fg, sway(toon(0xffffff, { map: flagT, side: THREE.DoubleSide }), 0.09, 8.98, 'flag'), 0, 4.62, 0)); flag.userData.noCast = false;
    sc.flag = fp;
    w.solid(8.85, 1.6, 9.05, 1.8);
  }
  // ------------------------------------------------ round the town
  const T = new THREE.Group(); w.townG.add(T);
  // zebra crossings, with flashing beacons at the one by the clinic
  for (const x of [0, -28, 28]) for (let k = 0; k < 4; k++) add(T, box(2.6, 0.006, 0.5), M.white, x, 0.034, 8.5 + k * 1.0);
  for (const [x, z] of [[-2.6, 7.55], [2.6, 12.45]]) {
    for (let k = 0; k < 6; k++) add(T, cyl(0.045, 0.045, 0.4, 8), k % 2 ? M.white : M.dark, x, 0.32 + k * 0.4, z);
    const globe = keep(add(w.townG, sph(0.15, 10, 8), basic(0xffa030), x, 2.65, z)); sc.beacons.push(globe);
    w.solid(x - 0.08, z - 0.08, x + 0.08, z + 0.08);
  }
  // a bus stop, with a shelter and a bench
  {
    const bs = new THREE.Group(); bs.position.set(-6, 0.12, 13.5); T.add(bs);
    for (const sx of [-1.15, 1.15]) for (const sz of [-0.32, 0.32]) add(bs, cyl(0.035, 0.035, 2.2, 8), M.steelD, sx, 1.1, sz);
    add(bs, rbox(2.6, 0.08, 0.95, 0.03), toon(0x7ac4c0), 0, 2.22, 0);
    // (glass that takes the light around it, so it isn't left glowing at dusk or after dark)
    add(bs, box(2.3, 1.6, 0.02), new THREE.MeshStandardMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.2, roughness: 0.08, metalness: 0, depthWrite: false }), 0, 1.3, 0.32);
    add(bs, rbox(2.0, 0.05, 0.36, 0.02), M.wood, 0, 0.46, 0.12); for (const sx of [-0.8, 0.8]) add(bs, box(0.05, 0.44, 0.05), M.dark, sx, 0.22, 0.12);
    const bT = canvasTex(128, 128, (c, cw) => { c.fillStyle = '#e0607a'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 64, 44, 0, 7); c.fill(); c.fillStyle = '#e0607a'; c.font = 'bold 36px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BUS', cw / 2, 66); });
    // the stop's sign, on the side of its pole, facing along the road both ways (so a bus driver sees it), the right way up
    add(bs, cyl(0.03, 0.03, 2.5, 6), M.steelD, -1.55, 1.25, -0.3);
    add(bs, cyl(0.3, 0.3, 0.03, 24), M.pink, -1.55, 2.25, -0.64).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) add(bs, new THREE.CircleGeometry(0.285, 24), toon(0xffffff, { map: bT }), -1.55 + s * 0.0165, 2.25, -0.64, s * Math.PI / 2);
    for (const y of [2.1, 2.4]) add(bs, box(0.025, 0.03, 0.08), M.steelD, -1.55, y, -0.355);
    w.solid(-7.2, 13.13, -4.8, 13.9); w.solid(-7.62, 13.13, -7.48, 13.27);
  }
  // a pillar box for letters
  { const pb = new THREE.Group(); pb.position.set(3.0, 0.12, 6.6); T.add(pb); add(pb, cyl(0.22, 0.25, 1.05, 14), toon(0xd83a3a), 0, 0.52, 0); add(pb, sph(0.23, 14, 8), toon(0xd83a3a), 0, 1.05, 0).scale.y = 0.5; add(pb, cyl(0.25, 0.25, 0.06, 14), M.dark, 0, 0.92, 0); add(pb, box(0.2, 0.03, 0.02), M.dark, 0, 0.8, 0.225); add(pb, box(0.16, 0.12, 0.01), M.white, 0, 0.6, 0.235); w.solid(2.75, 6.35, 3.25, 6.85); }
  // a picnic on the green
  {
    const gT = canvasTex(64, 64, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 64); c.fillStyle = 'rgba(224,96,122,0.55)'; for (let i = 0; i < 4; i++) { c.fillRect(i * 16, 0, 8, 64); c.fillRect(0, i * 16, 64, 8); } }, 4, 3);
    add(T, box(1.7, 0.012, 1.25), toon(0xffffff, { map: gT }), 10.8, 0.006, 2.4, 0.2);
    add(T, rbox(0.42, 0.26, 0.3, 0.04), toon(0xc8945a, { map: leafT }), 10.5, 0.14, 2.3, 0.2); add(T, new THREE.TorusGeometry(0.17, 0.018, 5, 12, Math.PI), toon(0x9a6a44), 10.5, 0.27, 2.3, 0.2);
    for (const [x, z, c] of [[11.1, 2.6, 0xe0302a], [11.3, 2.3, 0x9ae860], [11.0, 2.15, 0xffd860]]) add(T, sph(0.05, 8, 6), toon(c), x, 0.06, z);
    w.solid(10.25, 2.1, 10.75, 2.5);
  }
  // a fountain on the green
  if (P.name !== 'dead') {
    const fx = -24.5, fz = 2.6, fo = new THREE.Group(); fo.position.set(fx, 0, fz); T.add(fo);
    const stone = toon(0xe8e0d4, { map: leafT });
    add(fo, cyl(1.25, 1.32, 0.42, 28), stone, 0, 0.21, 0); add(fo, cyl(1.08, 1.08, 0.02, 28), toon(0x5a8aa0), 0, 0.3, 0);
    add(fo, new THREE.TorusGeometry(1.18, 0.09, 6, 28), stone, 0, 0.43, 0).rotation.x = Math.PI / 2;
    add(fo, cyl(0.14, 0.24, 0.95, 12), stone, 0, 0.75, 0); add(fo, new THREE.SphereGeometry(0.5, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), stone, 0, 1.25, 0).scale.y = 0.45;
    add(fo, cyl(0.07, 0.1, 0.32, 8), stone, 0, 1.36, 0); add(fo, sph(0.09, 8, 6), stone, 0, 1.55, 0);
    sc.water = keep(add(w.townG, cyl(1.06, 1.06, 0.02, 28), toon(0x9fd8f0, { emissive: 0x10303a }), fx, 0.33, fz));
    add(w.townG, cyl(0.46, 0.46, 0.02, 16), sc.water.material, fx, 1.24, fz);
    const N = 110, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pos[i * 3 + 1] = -50;
    const dotT = canvasTex(32, 32, (c) => { const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); });
    if (dotT) dotT.wrapS = dotT.wrapT = THREE.ClampToEdgeWrapping;
    const drops = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ color: 0xd8f4ff, size: 0.1, map: dotT, transparent: true, depthWrite: false, opacity: 0.9 }));
    drops.frustumCulled = false; w.townG.add(drops);
    sc.drops = { m: drops, pos, vel, N, x: fx, z: fz, t: 0 };
    sc.ripples = [0, 1, 2].map((k) => { const r = keep(add(w.townG, new THREE.TorusGeometry(1, 0.025, 4, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }), fx, 0.345, fz)); r.rotation.x = Math.PI / 2; r.userData.t = k / 3; return r; });
    w.solid(fx - 1.3, fz - 1.3, fx + 1.3, fz + 1.3);
  }
  // bunting along the street, from lamp post to lamp post
  {
    const bp = new Parts(), cols = [0xe0607a, 0xffd860, 0x7ac4c0, 0xffffff, 0x8ab8f0, 0xff9a6a];
    const flagG = tri([-0.13, 0, 0], [0.13, 0, 0], [0, -0.3, 0]);
    for (const z of [7.9, 12.1]) for (let x0 = -20; x0 < 20; x0 += 8) {
      const x1 = x0 + 8, y0 = 3.45, sag = 0.55, y = (u) => y0 - Math.sin(u * Math.PI) * sag, n = 14;
      for (let k = 0; k < 8; k++) { const u0 = k / 8, u1 = (k + 1) / 8, xa = x0 + 8 * u0, xb = x0 + 8 * u1, ya = y(u0), yb = y(u1); bp.add(cyl(0.008, 0.008, Math.hypot(xb - xa, yb - ya), 3), 0xf6efe4, (xa + xb) / 2, (ya + yb) / 2, z, 0, 0, -Math.atan2(xb - xa, yb - ya)); }
      for (let k = 1; k < n; k++) { const u = k / n; bp.add(flagG, cols[(k + (z > 10 ? 3 : 0) + (x0 + 20) / 8) % cols.length], x0 + 8 * u, y(u), z); }
    }
    sc.bunting = keep(bp.mesh(sway(toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), 0.35, 3.4, 'down')));
    T.add(sc.bunting);
  }
  // washing on lines strung across the alleys between the houses, from wall to wall
  {
    const lp = new Parts(), cols = [0xffffff, 0xf6c4cc, 0x8ab8f0, 0xffd860, 0xbfe6d6, 0xe0607a];
    let k = 0;
    for (const [x0, x1] of [[-18.5, -15.5], [11.5, 14.5]]) for (const [z, y0] of [[16.1, 2.55], [17.5, 2.75]]) {
      const yl = (x) => y0 - Math.sin((x - x0) / (x1 - x0) * Math.PI) * 0.18;
      lp.add(cyl(0.007, 0.007, x1 - x0, 3), 0xf6efe4, (x0 + x1) / 2, y0 - 0.12, z, 0, 0, Math.PI / 2);
      for (const x of [x0, x1]) lp.add(box(0.06, 0.06, 0.06), 0x8a8a90, x + (x === x0 ? 0.03 : -0.03), y0, z);
      let x = x0 + 0.3;
      while (x < x1 - 0.5) {
        const kind = k % 3, c = cols[(k * 5 + 1) % cols.length], y = yl(x + 0.2);
        if (kind === 0) { lp.add(box(0.42, 0.5, 0.012), c, x + 0.21, y - 0.27, z); lp.add(box(0.2, 0.14, 0.012), c, x - 0.03, y - 0.1, z, 0, 0, -0.5); lp.add(box(0.2, 0.14, 0.012), c, x + 0.45, y - 0.1, z, 0, 0, 0.5); x += 0.75; }
        else if (kind === 1) { lp.add(box(0.55, 0.75, 0.012), c, x + 0.27, y - 0.38, z); x += 0.72; }
        else { for (let j = 0; j < 2; j++) { lp.add(box(0.08, 0.24, 0.012), c, x + j * 0.15, y - 0.13, z); lp.add(box(0.12, 0.07, 0.012), c, x + j * 0.15 + 0.03, y - 0.24, z); } x += 0.45; }
        k++;
      }
    }
    T.add(keep(lp.mesh(sway(toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), 0.3, 2.7, 'down'))));
  }
  // grass in tufts
  if (P.name !== 'dead') {
    const gp = new Parts(), base = new THREE.Color(P.ground), cols = [base.clone().multiplyScalar(0.8).getHex(), base.clone().multiplyScalar(0.95).getHex(), base.clone().lerp(new THREE.Color(0xfff0a0), 0.2).getHex()];
    const ok = (x, z) => !(z > 5.4 && z < 14.4) && !(Math.abs(x) < 2.8 && z > 12) && !(x > -9 && x < 9 && z > -17 && z < 1.8) && !(Math.abs(x) < 1.3 && z < 6.5) && w.free(x, z, 0.15);
    const blade = tri([-0.018, 0, 0], [0.018, 0, 0], [0, 1, 0]); blade.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    for (let n = 0, tries = 0; n < 1700 && tries < 9000; tries++) {
      const x = -30 + rnd() * 60, z = -16 + rnd() * 60; if (!ok(x, z)) continue;
      for (let j = 0; j < 4; j++) { const h = 0.12 + rnd() * 0.16, a = rnd() * 6.28, t = 0.15 + rnd() * 0.3; gp.add(blade, cols[(n + j) % 3], x + Math.cos(a) * 0.05, 0, z + Math.sin(a) * 0.05, Math.sin(a) * t, a, Math.cos(a) * t, 1, h, 1); }
      n++;
    }
    const tufts = keep(gp.mesh(sway(toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), 0.4, 0))); tufts.userData.noCast = true; T.add(tufts);
  }
  mergeStatic(T);
  // ------------------------------------------------ far off: hills all round
  {
    const hp = new Parts(), g0 = new THREE.Color(P.ground), far = new THREE.Color(P.bot);
    const hill = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let k = 0; k < 16; k++) { const a = k / 16 * 6.28 + rnd() * 0.3, r = 64 + rnd() * 10, s = 14 + rnd() * 10; hp.add(hill, g0.clone().multiplyScalar(0.82 + rnd() * 0.12).lerp(far, 0.15).getHex(), Math.cos(a) * r, -1.2, 14 + Math.sin(a) * r, 0, rnd() * 3, 0, s, 3 + rnd() * 4, s * (0.7 + rnd() * 0.4)); }
    for (let k = 0; k < 18; k++) { const a = k / 18 * 6.28 + rnd() * 0.25, r = 90 + rnd() * 10, s = 20 + rnd() * 14; hp.add(hill, g0.clone().multiplyScalar(0.7 + rnd() * 0.1).lerp(far, 0.35).getHex(), Math.cos(a) * r, -2, 14 + Math.sin(a) * r, 0, rnd() * 3, 0, s, 9 + rnd() * 9, s * (0.6 + rnd() * 0.5)); }
    const hills = hp.mesh(); hills.userData.keep = true; hills.userData.noCast = true; w.townG.add(hills);
  }
  // ------------------------------------------------ clouds
  {
    const n = 8;
    // (each cloud is a heap of soft puffs, lit from above, that always face you)
    const puffT = canvasTex(128, 128, (c, cw) => {
      let q = 11; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 16; i++) {
        const x = 30 + r() * 68, y = 38 + r() * 52, rr = 14 + r() * 22, g = c.createRadialGradient(x, y - rr * 0.3, 0, x, y, rr);
        g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.55, 'rgba(246,248,252,0.55)'); g.addColorStop(1, 'rgba(230,234,242,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill();
      }
      // a greyer underside
      c.globalCompositeOperation = 'source-atop'; const sh = c.createLinearGradient(0, 40, 0, 128); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(150,160,180,0.55)'); c.fillStyle = sh; c.fillRect(0, 0, cw, 128);
    });
    if (puffT) puffT.wrapS = puffT.wrapT = THREE.ClampToEdgeWrapping;
    for (let k = 0; k < n; k++) {
      const m = 4 + Math.floor(rnd() * 4), size = 2.2 + rnd() * 1.6;
      const sm = new THREE.SpriteMaterial({ map: puffT, color: 0xffffff, transparent: true, depthWrite: false, opacity: 1 }), sg = new THREE.Group();
      for (let j = 0; j < m; j++) {
        const r = size * (0.55 + rnd() * 0.5), px = (j - m / 2) * size * 0.7 + rnd() * 0.5, py = rnd() * size * 0.3, pz = (rnd() - 0.5) * size * 0.8;
        for (let u = 0; u < 3; u++) { const sp = new THREE.Sprite(sm); const a = j * 2.4 + u * 2.1; sp.position.set(px + Math.cos(a) * r * 0.5 * (u > 0), py + (u === 1 ? r * 0.35 : u === 2 ? -r * 0.1 : 0), pz + Math.sin(a) * r * 0.4 * (u > 0)); sp.scale.set(r * (u ? 2.2 : 3.0), r * (u ? 1.6 : 2.1), 1); sg.add(sp); }
      }
      const cl = keep(sg); cl.userData.noCast = true;
      cl.position.set(-70 + rnd() * 140, 25 + rnd() * 9, 14 + (rnd() - 0.5) * 110); w.scene.add(cl);
      sc.clouds.push({ m: cl, mat: sm, v: 0.5 + rnd() * 0.5 });
    }
  }
  // ------------------------------------------------ hot air balloons, drifting round far off (the first town only)
  if (P.name === 'spring' || P.name === 'autumn') {
    const n = 2;
    for (let k = 0; k < n; k++) {
      const cols = k ? ['#7ac4c0', '#fff6ee', '#ffd860'] : ['#e0607a', '#ffd860', '#fff6ee', '#8ab8f0'];
      const st = canvasTex(256, 64, (c, cw, ch) => { const n2 = 12; for (let i = 0; i < n2; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect(i * cw / n2, 0, cw / n2 + 1, ch); } });
      const b = keep(new THREE.Group()); w.scene.add(b);
      const env = add(b, sph(3.0, 18, 14), toon(0xffffff, { map: st, emissive: 0x202020 }), 0, 4.0, 0); env.scale.y = 1.15;
      add(b, cyl(0.9, 0.35, 1.4, 14), toon(cols[0] === '#e0607a' ? 0xe0607a : 0x7ac4c0), 0, 0.9, 0);
      for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2 + 0.78; add(b, cyl(0.02, 0.02, 1.1, 3), M.dark, Math.cos(a) * 0.35, -0.2, Math.sin(a) * 0.35); }
      add(b, rbox(0.75, 0.6, 0.75, 0.06), toon(0x9a6a44), 0, -0.95, 0);
      b.traverse((o) => { o.userData.noCast = true; });
      sc.balloons.push({ g: b, a: k * 2.6 + 0.8, r: 60 + k * 9, y: 22 + k * 5, v: 0.012 + k * 0.004, ph: k * 3 });
    }
  }
  // ------------------------------------------------ traffic: three little cars and a bus
  {
    const skin = [0xf2c8a8, 0xd8a078, 0x9a6a4a, 0xf6d8c0];
    const make = (color, bus, k) => {
      const g = keep(new THREE.Group()), mat = toon(0xffffff, { vertexColors: true }), body = new Parts();
      const L = bus ? 5.4 : 2.1, Wd = bus ? 1.5 : 1.0, R = bus ? 0.32 : 0.21;
      if (bus) {
        body.add(rbox(L, 1.25, Wd, 0.16), color, 0, 0.95, 0); body.add(rbox(L - 0.4, 0.62, Wd + 0.02, 0.1), 0xa8d4ec, -0.05, 1.82, 0);
        body.add(rbox(L, 0.14, Wd, 0.06), 0xfff6ee, 0, 2.18, 0); body.add(rbox(L + 0.04, 0.12, Wd + 0.04, 0.04), 0xfff6ee, 0, 0.55, 0);
        for (let j = 0; j < 5; j++) body.add(box(0.08, 0.6, Wd + 0.03), color, -2.1 + j * 0.95, 1.82, 0);
        for (let j = 0; j < 5; j++) { body.add(sph(0.14, 7, 5), skin[(j + k) % 4], -1.7 + j * 0.85, 1.75, (j % 2 ? 1 : -1) * 0.38); body.add(sph(0.145, 7, 4), [0x4a3226, 0x2a1a14, 0xe0b050, 0x8a4a2a][j % 4], -1.7 + j * 0.85, 1.82, (j % 2 ? 1 : -1) * 0.38, 0, 0, 0, 1, 0.6, 1); }
        body.add(rbox(0.06, 0.24, 0.9, 0.02), 0x2e2a30, L / 2 + 0.01, 2.0, 0);
      } else {
        body.add(rbox(L, 0.44, Wd, 0.15), color, 0, 0.43, 0); body.add(rbox(1.15, 0.42, Wd - 0.08, 0.14), 0xa8d4ec, -0.12, 0.82, 0);
        body.add(rbox(1.2, 0.08, Wd - 0.04, 0.04), color, -0.12, 1.04, 0);
        for (const x of [0.42, -0.66]) body.add(box(0.07, 0.38, Wd - 0.06), color, x, 0.82, 0);
        body.add(sph(0.13, 8, 6), skin[k % 4], 0.08, 0.84, 0.2); body.add(sph(0.135, 8, 4), [0x4a3226, 0x2a1a14, 0xe0b050][k % 3], 0.08, 0.9, 0.2, 0, 0, 0, 1, 0.65, 1);
      }
      for (const s of [-1, 1]) { body.add(rbox(0.12, 0.14, Wd + 0.02, 0.04), 0xe8e8ee, s * (L / 2 + 0.02), 0.32, 0); body.add(box(0.03, 0.08, 0.16), 0xd83a3a, -(L / 2 + 0.03), bus ? 0.8 : 0.52, s * (Wd / 2 - 0.12)); }
      g.add(body.mesh(mat));
      const lights = basic(0xfff6d0, { vertexColors: true }), lp = new Parts();
      for (const s of [-1, 1]) lp.add(sph(bus ? 0.09 : 0.07, 7, 5), 0xffffff, L / 2, bus ? 0.75 : 0.5, s * (Wd / 2 - 0.15));
      g.add(lp.mesh(lights));
      const wheels = [];
      const wp = new Parts(); wp.add(cyl(R, R, bus ? 0.2 : 0.14, 12), 0x2e2a30, 0, 0, 0, Math.PI / 2, 0, 0); wp.add(cyl(R * 0.5, R * 0.5, (bus ? 0.2 : 0.14) + 0.01, 8), 0xe4e8ee, 0, 0, 0, Math.PI / 2, 0, 0); wp.add(box(R * 1.2, 0.03, (bus ? 0.2 : 0.14) + 0.02), 0x9aa0a8, 0, 0, 0);
      const wg = wp.list.length ? wp.mesh(mat).geometry : null;
      for (const sx of bus ? [-1.75, 1.75] : [-0.64, 0.64]) for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(sx, R, s * (Wd / 2 - 0.02)); g.add(piv); if (wg) piv.add(new THREE.Mesh(wg, mat)); wheels.push(piv); }
      g.visible = false; w.townG.add(g);
      return { g, mat, lights, wheels, R, L, Wd, bus, on: false, wait: 1 + k * 3.5 + rnd() * 3, x: 0, v: 0, vmax: bus ? 5.5 : 7 + rnd() * 2.5, dir: 1, lane: 9.05, stop: 0, stopped: false };
    };
    sc.cars.push(make(0xe0607a, false, 0), make(0x7ac4c0, false, 1), make(0xffd860, false, 2), make(0xffb050, true, 3));
    sc.cars[1].dir = -1; sc.cars[3].dir = -1;
  }
  sceneryNight(w, !!w.night, w.act || 1);
}

const life = (w) => (w.act >= 3 || w.pal.name === 'dead' ? 0 : w.act === 2 || w.pal.name === 'grey' ? 0.5 : 1);

export function updateScenery(w, dt) {
  const sc = w.sc; if (!sc) return;
  const t = w.time, L = life(w), p = w.player;
  // the fan
  if (sc.fan) { sc.fanV = (sc.fanV ?? 2.6) + (((w.act >= 3 ? 0.35 : w.act === 2 ? 1.3 : 2.6)) - (sc.fanV ?? 2.6)) * Math.min(1, dt * 0.5); sc.fan.rotation.y += sc.fanV * dt; }
  // beacons blink
  const blink = L > 0 && Math.floor(t * 1.4) % 2 === 0;
  for (const b of sc.beacons) b.material.color.set(blink ? 0xffa030 : 0x6a4020);
  // clouds drift, and fade in and out at the ends
  for (const c of sc.clouds) {
    c.m.position.x += c.v * dt * (w.act >= 3 ? 0.4 : 1);
    if (c.m.position.x > 75) c.m.position.x = -75;
    const e = Math.abs(c.m.position.x); c.mat.opacity = e > 55 ? Math.max(0, 1 - (e - 55) / 20) : 1;
  }
  // balloons, round and round, bobbing
  for (const b of sc.balloons) { b.a += b.v * dt; b.g.position.set(Math.cos(b.a) * b.r, b.y + Math.sin(t * 0.3 + b.ph) * 1.2, 14 + Math.sin(b.a) * b.r); b.g.rotation.y = t * 0.05 + b.ph; b.g.visible = w.act === 1 && !w.night; }
  // the fountain
  const D = sc.drops;
  if (D) {
    const on = w.act < 3, a = D.pos, v = D.vel;
    D.t -= dt;
    for (let i = 0; i < D.N; i++) {
      const j = i * 3;
      if (a[j + 1] < 0) { if (on && D.t <= 0 && Math.random() < 0.5) { const top = Math.random() < 0.6, ang = Math.random() * 6.28, sp = top ? 0.55 + Math.random() * 0.3 : 0.25; a[j] = D.x + (top ? 0 : Math.cos(ang) * 0.46); a[j + 1] = top ? 1.6 : 1.24; a[j + 2] = D.z + (top ? 0 : Math.sin(ang) * 0.46); v[j] = Math.cos(ang) * sp; v[j + 1] = top ? 1.9 + Math.random() * 0.5 : 0.1; v[j + 2] = Math.sin(ang) * sp; } continue; }
      v[j + 1] -= 5.5 * dt; a[j] += v[j] * dt; a[j + 1] += v[j + 1] * dt; a[j + 2] += v[j + 2] * dt;
      const dx = a[j] - D.x, dz = a[j + 2] - D.z;
      if ((a[j + 1] < 1.25 && dx * dx + dz * dz < 0.2 && v[j + 1] < 0) || a[j + 1] < 0.34) a[j + 1] = -50;
    }
    if (D.t <= 0) D.t = 0.02;
    D.m.geometry.attributes.position.needsUpdate = true;
    for (const r of sc.ripples) { r.visible = on; r.userData.t = (r.userData.t + dt * 0.35) % 1; const u = r.userData.t; r.scale.set(0.3 + u * 0.75, 0.3 + u * 0.75, 1); r.material.opacity = (1 - u) * 0.45; }
  }
  // traffic
  const van = w.van && w.van.visible;
  const want = van ? 0 : Math.round(sc.cars.length * L * (w.night ? 0.5 : 1));
  let active = 0;
  for (const c of sc.cars) if (c.on) active++;
  for (const c of sc.cars) {
    if (!c.on) {
      c.g.visible = false;
      if ((c.wait -= dt) <= 0 && active < want) { c.on = true; active++; c.x = -62 * c.dir; c.v = c.vmax; c.lane = c.dir > 0 ? 9.05 : 10.95; c.stopped = false; c.g.rotation.y = c.dir > 0 ? 0 : Math.PI; c.g.position.set(c.x, 0.03, c.lane); }
      continue;
    }
    c.g.visible = true;
    let target = c.vmax;
    const half = c.L / 2;
    const block = (ox, oz, gap) => { const d = (ox - c.x) * c.dir; if (Math.abs(oz - c.lane) < 1.4 && d > 0 && d < half + gap + 5) target = Math.min(target, Math.max(0, (d - half - gap) * 1.6)); };
    block(p.x, p.z, 0.9);
    for (const a of w.agents) block(a.x, a.z, 0.9);
    for (const o of sc.cars) if (o !== c && o.on && o.lane === c.lane) block(o.x - o.dir * o.L / 2, o.lane, 0.8);
    if (c.bus && !c.stopped) { const d = (-6 - c.x) * c.dir; if (d > -0.5 && d < 9) { target = Math.min(target, Math.max(0, d * 1.1)); if (d < 0.6 && c.v < 0.3) { c.stopped = true; c.stop = 4; } } }
    if (c.bus && c.stopped && c.stop > 0) { c.stop -= dt; target = 0; }
    c.v += Math.max(-7 * dt, Math.min(3 * dt, target - c.v));
    c.x += c.v * c.dir * dt; c.g.position.x = c.x;
    for (const wh of c.wheels) wh.rotation.z -= c.v * dt / c.R;
    const e = Math.abs(c.x), o = e > 50 ? Math.max(0, 1 - (e - 50) / 12) : 1, tr = o < 1; if (tr !== c.mat.transparent) { c.mat.transparent = c.lights.transparent = tr; c.mat.needsUpdate = c.lights.needsUpdate = true; } c.mat.opacity = o; c.lights.opacity = o;
    if (c.x * c.dir > 62) { c.on = false; c.g.visible = false; c.wait = 2 + Math.random() * 9; active--; }
  }
}

// night and gloom: lamps lit, cars with their lights on, a greyer sky
export function sceneryNight(w, n, act) {
  const sc = w.sc; if (!sc) return;
  if (sc.sconce) sc.sconce.color.set(n ? 0xffe8a8 : act >= 3 ? 0x8a8478 : 0xf6efe0);
  if (sc.lampShade) sc.lampShade.emissive.set(n ? 0x8a6a30 : 0x000000);
  for (const c of sc.cars) c.lights.color.set(n ? 0xffffff : 0xfff0c8);
  const cc = n ? 0x4a5068 : act >= 3 ? 0x8a8280 : act === 2 ? 0xd8d8de : 0xffffff;
  for (const c of sc.clouds) { c.mat.color.set(cc); c.mat.emissive?.set(n ? 0x101420 : act >= 3 ? 0x302a2a : act === 2 ? 0x6a6a72 : 0x8a8a92); }
  if (sc.bunting) sc.bunting.visible = act < 3;
  if (sc.water) sc.water.material.color.set(act >= 3 ? 0x5a6a50 : 0x9fd8f0);
  if (sc.drops) { sc.drops.m.visible = act < 3; sc.drops.m.material.color.set(n ? 0x5a6a80 : 0xd8f4ff); }
  // (the ripples and spray aren't lit by anything, so after dark they're toned down to match, not left glowing white)
  for (const r of sc.ripples || []) r.material.color.set(n ? 0x5a6a80 : act >= 3 ? 0x9a9a98 : 0xffffff);
  if (sc.water) sc.water.material.emissive.set(n ? 0x000000 : 0x10303a);
}
