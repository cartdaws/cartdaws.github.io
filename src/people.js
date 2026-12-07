// The people of the town, and what they do.
import * as THREE from 'three';
import { toon, basic, glow, box, cyl, sph, add, M } from './world.js';

const SKIN = [0xf6d2b8, 0xe8b894, 0xc8916a, 0x9a6a48, 0x6e4a34, 0xf2c8a8];
const HAIR = [0x2a1e18, 0x5a3a22, 0x8a5a30, 0xd8b070, 0xb84a2a, 0x8a8a8a, 0x1a1414];
const TOP = [0xe0607a, 0x7ac4c0, 0xffd860, 0x8a9ae8, 0x6aa86a, 0xf2f0ea, 0xc87a50, 0x9a6ab8];
const LEGS = [0x3a4a6a, 0x5a4a3a, 0x2e2a30, 0x7a7a80, 0x4a5a3a];
export const NAMES = ['Ada', 'Bert', 'Clara', 'Dev', 'Edie', 'Frank', 'Gwen', 'Hal', 'Iris', 'Jonah', 'Kit', 'Lou', 'Mabel', 'Ned', 'Olive', 'Pip', 'Rosa', 'Sam', 'Tess', 'Vic', 'Wren', 'Yusuf', 'Zara', 'Otto', 'June', 'Mo', 'Bea', 'Cass', 'Dot', 'Elif'];

// a little seeded random, so the same person always looks the same
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

export function personModel(seed, opts = {}) {
  const r = rng(seed * 7919 + 13), pickR = (a) => a[Math.floor(r() * a.length)];
  const skinC = pickR(SKIN), hairC = pickR(HAIR), topC = pickR(TOP), legC = pickR(LEGS);
  const tall = 0.92 + r() * 0.16, wide = 0.9 + r() * 0.2;
  const skin = toon(skinC), top = toon(topC), legs = toon(legC), hair = toon(hairC), shoe = toon(0x2a2224);
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root); root.scale.set(wide, tall, wide);
  const hips = new THREE.Group(); hips.position.y = 0.92; root.add(hips);
  add(hips, box(0.32, 0.16, 0.2), legs, 0, 0, 0);
  const leg = (s) => {
    const thigh = new THREE.Group(); thigh.position.set(s * 0.09, -0.04, 0); hips.add(thigh);
    add(thigh, cyl(0.075, 0.06, 0.44, 8), legs, 0, -0.22, 0);
    const shin = new THREE.Group(); shin.position.y = -0.44; thigh.add(shin);
    add(shin, cyl(0.058, 0.045, 0.42, 8), legs, 0, -0.21, 0);
    add(shin, box(0.1, 0.07, 0.22), shoe, 0, -0.44, 0.04);
    return { thigh, shin };
  };
  const L = leg(-1), R = leg(1);
  const torso = new THREE.Group(); torso.position.y = 0.06; hips.add(torso);
  const chest = add(torso, cyl(0.17, 0.15, 0.5, 10), top, 0, 0.27, 0); chest.scale.z = 0.68;
  add(torso, sph(0.17, 10, 6), top, 0, 0.5, 0).scale.set(1.05, 0.45, 0.7);
  add(torso, cyl(0.045, 0.05, 0.1, 8), skin, 0, 0.6, 0);
  const arm = (s) => {
    const up = new THREE.Group(); up.position.set(s * 0.2, 0.5, 0); torso.add(up);
    add(up, sph(0.06, 8, 6), top, 0, 0, 0);
    add(up, cyl(0.055, 0.045, 0.3, 8), top, 0, -0.15, 0);
    const fore = new THREE.Group(); fore.position.y = -0.3; up.add(fore);
    add(fore, cyl(0.042, 0.035, 0.27, 8), skin, 0, -0.135, 0);
    add(fore, sph(0.045, 8, 6), skin, 0, -0.3, 0.01).scale.set(0.8, 1.1, 0.6);
    up.rotation.z = s * 0.08;
    return { up, fore };
  };
  const LA = arm(-1), RA = arm(1);
  const head = new THREE.Group(); head.position.y = 0.66; torso.add(head);
  const skull = add(head, sph(0.12, 14, 10), skin, 0, 0.12, 0); skull.scale.set(0.92, 1.1, 1);
  add(head, sph(0.06, 8, 6), skin, 0, 0.04, 0.03).scale.set(1.2, 0.8, 1.1);
  for (const s of [-1, 1]) add(head, sph(0.026, 6, 5), skin, s * 0.112, 0.11, 0).scale.set(0.5, 1, 0.8);
  const eyes = [], irises = [];
  for (const s of [-1, 1]) {
    const e = add(head, sph(0.022, 8, 6), basic(0xffffff), s * 0.042, 0.135, 0.1); e.scale.z = 0.5; eyes.push(e);
    irises.push(add(head, sph(0.012, 6, 5), basic(0x2a1e18), s * 0.042, 0.135, 0.111));
    add(head, box(0.04, 0.008, 0.01), hair, s * 0.045, 0.17, 0.112).rotation.z = -s * 0.1;
  }
  add(head, box(0.022, 0.04, 0.03), skin, 0, 0.1, 0.12);
  const mouth = add(head, box(0.045, 0.008, 0.01), basic(0x8a3a3a), 0, 0.055, 0.112);
  // hair
  const style = Math.floor(r() * 5);
  if (style !== 4) { const h = add(head, new THREE.SphereGeometry(0.128, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.13, -0.01); h.scale.set(0.95, 1.15, 1.05); }
  if (style === 1) add(head, box(0.22, 0.28, 0.08), hair, 0, 0.04, -0.09);
  if (style === 2) add(head, sph(0.06, 8, 6), hair, 0, 0.26, -0.07);
  if (style === 3) for (const s of [-1, 1]) add(head, box(0.04, 0.16, 0.12), hair, s * 0.11, 0.08, -0.02);
  const parts = { root, hips, torso, head, L, R, LA, RA, eyes, irises, mouth, skin, top, skinC, topC, chest };
  if (opts.pale) makePale(parts);
  return { g, parts };
}

export function makePale(parts) {
  parts.skin.color.set(parts.skinC).lerp(new THREE.Color(0xdcdcd8), 0.75);
  parts.top.color.set(parts.topC).lerp(new THREE.Color(0x9a9a98), 0.6);
  for (const i of parts.irises) { i.material = basic(0xe8e8e8); i.scale.setScalar(0.6); }
  parts.mouth.scale.set(0.7, 1, 1);
  parts.pale = true;
}
// what's left after a deep session
export function makeDead(parts) {
  makePale(parts);
  for (const e of parts.eyes) e.material = basic(0x1a0606);
  for (const i of parts.irises) i.visible = false;
  parts.mouth.material = basic(0x1a0606); parts.mouth.scale.set(0.8, 4, 1);
  const red = basic(0x6a0008);
  const spots = [[0, 0.32, 0.12, 0.09], [0.06, 0.18, 0.11, 0.06], [-0.07, 0.4, 0.115, 0.05]];
  for (const [x, y, z, rr] of spots) { const s = add(parts.torso, sph(rr, 8, 6), red, x, y, z); s.scale.z = 0.25; }
  for (const s of [-1, 1]) add(parts.head, box(0.008, 0.06, 0.006), red, s * 0.042, 0.1, 0.112);
}

// poses
function pose(p, kind, t = 0) {
  const P = p.parts;
  const set = (o, x = 0, y = 0, z = 0) => o.rotation.set(x, y, z);
  if (kind === 'walk' || kind === 'run') {
    const a = Math.sin(t) * (kind === 'run' ? 0.85 : 0.5);
    set(P.L.thigh, a); set(P.R.thigh, -a);
    set(P.L.shin, Math.max(0, -Math.cos(t)) * 0.7); set(P.R.shin, Math.max(0, Math.cos(t)) * 0.7);
    set(P.LA.up, -a * 0.8, 0, -0.08); set(P.RA.up, a * 0.8, 0, 0.08);
    set(P.LA.fore, -0.3); set(P.RA.fore, -0.3);
    set(P.torso, kind === 'run' ? 0.25 : 0.03); set(P.head, kind === 'run' ? -0.15 : 0);
    P.hips.position.y = 0.92 + Math.abs(Math.cos(t)) * 0.025;
  } else if (kind === 'stand') {
    for (const l of [P.L, P.R]) { set(l.thigh); set(l.shin); }
    set(P.LA.up, 0, 0, -0.08); set(P.RA.up, 0, 0, 0.08); set(P.LA.fore, -0.1); set(P.RA.fore, -0.1);
    set(P.torso, Math.sin(t * 0.5) * 0.01); set(P.head, 0, Math.sin(t * 0.3) * 0.3);
    P.hips.position.y = 0.92;
  } else if (kind === 'sit' || kind === 'strap' || kind === 'dead' || kind === 'squirm') {
    for (const l of [P.L, P.R]) { set(l.thigh, -1.5); set(l.shin, 1.45); }
    P.hips.position.y = 0.0;
    if (kind === 'sit') { set(P.torso, -0.12); set(P.head, 0.05, Math.sin(t * 0.4) * 0.25); set(P.LA.up, -0.6, 0, -0.1); set(P.RA.up, -0.6, 0, 0.1); set(P.LA.fore, -0.6); set(P.RA.fore, -0.6); }
    if (kind === 'strap' || kind === 'squirm') {
      const w = kind === 'squirm' ? Math.sin(t * 9) * 0.12 : Math.sin(t * 2) * 0.02;
      set(P.torso, -0.2 + w * 0.5, w); set(P.head, -0.2 + w, w * 2, w);
      set(P.LA.up, -0.3, 0, -0.25); set(P.RA.up, -0.3, 0, 0.25); set(P.LA.fore, -1.2); set(P.RA.fore, -1.2);
    }
    if (kind === 'dead') { set(P.torso, -0.3, 0, 0.12); set(P.head, 0.5, 0.2, 0.5); set(P.LA.up, 0.1, 0, -0.05); set(P.RA.up, 0.1, 0, 0.05); set(P.LA.fore, 0); set(P.RA.fore, 0); }
  }
}

let nextId = 1;
export class Person {
  constructor(world, opt = {}) {
    this.world = world;
    this.id = opt.id || `p${Date.now().toString(36)}${nextId++}`;
    this.seed = opt.seed || Math.floor(Math.random() * 1e6) + 1;
    this.name = opt.name || NAMES[this.seed % NAMES.length];
    const m = personModel(this.seed, opt);
    this.g = m.g; this.parts = m.parts; world.scene.add(this.g);
    this.x = opt.x ?? 0; this.z = opt.z ?? 0; this.yaw = 0; this.t = Math.random() * 6;
    this.state = opt.state || 'wander'; this.wp = Math.floor(Math.random() * 12); this.speed = 1.3 + Math.random() * 0.3;
    this.goal = null; this.seat = null; this.machine = -1; this.timer = 0; this.dead = false;
    this.place();
  }
  get pale() { return !!this.parts.pale; }
  place(y = 0) { this.g.position.set(this.x, y, this.z); this.g.rotation.y = this.yaw; }
  remove() { this.world.scene.remove(this.g); this.gone = true; }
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
  sitAt(x, z, yaw, y, kind = 'sit') { this.x = x; this.z = z; this.yaw = yaw; this.place(y); this.sitKind = kind; }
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
        if (d > 1.4 + this.slot * 0.7) {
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
    this.place(this.state === 'seated' || this.state === 'waiting' || this.state === 'body' ? this.sitY : 0);
    if (this.state === 'seated') pose(this, this.sitKind || 'strap', this.t);
    else if (this.state === 'waiting') pose(this, 'sit', this.t);
    else if (this.state === 'body') pose(this, 'dead', 0);
    else if (this.squirmAtDoor) pose(this, 'squirm', this.t);
    else if (moving) { this.walkT = (this.walkT || 0) + dt * (run ? 11 : 6.5); pose(this, run ? 'run' : 'walk', this.walkT); }
    else pose(this, 'stand', this.t);
    // drained ones stoop
    if (this.pale && !this.dead && this.state !== 'seated') { this.parts.torso.rotation.x += 0.25; this.parts.head.rotation.x += 0.35; }
    return moving;
  }
}

// ------------------------------------------------ the thing that comes up through the floor
export class Threat {
  constructor(world) {
    this.world = world; const g = this.g = new THREE.Group();
    const pale = toon(0xd8d4cc), dark = basic(0x1a0606), red = basic(0x6a0008);
    // a tall stack of what's left: torsos, too many arms, more than one face
    const body = new THREE.Group(); g.add(body); this.body = body;
    for (let k = 0; k < 4; k++) {
      const t = add(body, cyl(0.24 - k * 0.02, 0.26 - k * 0.02, 0.6, 9), pale, Math.sin(k * 2) * 0.06, 0.45 + k * 0.55, 0);
      t.rotation.z = Math.sin(k * 1.7) * 0.15; t.scale.z = 0.7;
    }
    this.arms = [];
    for (let k = 0; k < 8; k++) {
      const a = new THREE.Group(); a.position.set((k % 2 ? 1 : -1) * 0.22, 0.6 + Math.floor(k / 2) * 0.5, 0); body.add(a);
      add(a, cyl(0.045, 0.035, 0.75, 6), pale, 0, -0.37, 0);
      add(a, sph(0.05, 6, 5), pale, 0, -0.78, 0.02);
      a.rotation.z = (k % 2 ? 1 : -1) * (0.5 + (k % 3) * 0.25); this.arms.push(a);
    }
    this.heads = [];
    for (const [x, y, z] of [[0, 2.6, 0], [-0.18, 2.3, 0.1], [0.2, 1.8, 0.14]]) {
      const h = new THREE.Group(); h.position.set(x, y, z); body.add(h);
      add(h, sph(0.13, 10, 8), pale, 0, 0, 0).scale.set(0.9, 1.1, 1);
      for (const s of [-1, 1]) add(h, sph(0.025, 6, 5), dark, s * 0.045, 0.02, 0.11);
      add(h, box(0.05, 0.08, 0.02), dark, 0, -0.06, 0.115);
      add(h, box(0.006, 0.07, 0.004), red, -0.045, -0.03, 0.123);
      this.heads.push(h);
    }
    add(g, sph(0.9, 10, 8), glow(0x400008, 0.18), 0, 1.5, 0);
    this.x = 0; this.z = -11.5; this.active = false; this.cool = 30; this.t = 0; this.rise = 0;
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
    }
    this.g.position.set(this.x, (this.rise - 1) * 3, this.z);
    this.arms.forEach((a, k) => { a.rotation.x = Math.sin(this.t * 6 + k) * 0.8; });
    this.heads.forEach((h, k) => { h.rotation.z = Math.sin(this.t * 2 + k * 2) * 0.4; h.rotation.y = Math.sin(this.t * 1.3 + k) * 0.6; });
    this.body.rotation.z = Math.sin(this.t * 3) * 0.05;
    const d = Math.hypot(p.x - this.x, p.z - this.z);
    return { d, caught: this.rise >= 1 && d < 0.9 };
  }
}

void M;
