// The little felt things that live under the cottage.
import * as THREE from 'three';
import { M, toon } from './world.js';
import { bfs, toCell, toWorld, solid } from './dungeon.js';
import { enemyHp } from './econ.js';

const teethMat = new THREE.MeshBasicMaterial({ color: 0xfff6e0 });
const mouthMat = new THREE.MeshBasicMaterial({ color: 0x5a0008 });

function makeHush(scale = 1, felt = M.felt) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14), felt); body.position.y = 0.42; body.scale.set(1, 0.95, 0.92); g.add(body);
  // fluff
  for (let i = 0; i < 14; i++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), felt); const a = i * 2.4, b = (i / 14) * 2.4 - 1.0; f.position.set(Math.cos(a) * 0.31 * Math.cos(b), 0.42 + Math.sin(b) * 0.3, Math.sin(a) * 0.29 * Math.cos(b) - 0.04); f.rotation.set(a, b, 0); g.add(f); }
  // a seam round the middle, and a patch sewn on
  const seam = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.008, 4, 28), M.thread); seam.position.y = 0.42; seam.rotation.set(Math.PI / 2 + 0.25, 0.3, 0); seam.scale.set(1, 0.92, 1); g.add(seam);
  const patch = new THREE.Mesh(new THREE.CircleGeometry(0.08, 6), toon(0x5a4a60)); patch.position.set(0.22, 0.55, 0.2); patch.lookAt(0.66, 0.68, 0.6); g.add(patch);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), M.thread); st.position.set(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.004); st.rotation.z = a + Math.PI / 2; patch.add(st); }
  // ears
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 6), felt); e.position.set(s * 0.17, 0.74, -0.02); e.rotation.z = -s * 0.45; g.add(e); }
  for (const s of [-1, 1]) {
    // button eyes, sewn on with a cross of thread
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 16), M.button); e.rotation.x = Math.PI / 2; e.position.set(s * 0.12, 0.52, 0.3); g.add(e);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.008, 4, 16), toon(0xd8d0c4)); rim.position.set(s * 0.12, 0.52, 0.316); g.add(rim);
    for (const r of [0.785, -0.785]) { const th = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.012, 0.01), M.eye); th.position.set(s * 0.12, 0.52, 0.322); th.rotation.z = r; g.add(th); }
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 4, 8), felt); leg.position.set(s * 0.13, 0.1, 0); g.add(leg); g.userData['leg' + s] = leg;
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 8), felt); arm.position.set(s * 0.34, 0.36, 0.04); arm.rotation.z = s * 0.5; g.add(arm); g.userData['arm' + s] = arm;
  }
  // a stitched smile that opens
  const mouth = new THREE.Group(); mouth.position.set(0, 0.36, 0.29); g.add(mouth);
  const gap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), mouthMat); gap.scale.set(1.2, 0.08, 0.3); mouth.add(gap);
  for (let i = 0; i < 8; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 4), teethMat); t.position.set(-0.11 + i * 0.032, 0.01, 0.03); t.rotation.z = Math.PI; mouth.add(t); }
  for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.04, 0.006), M.thread); st.position.set(-0.1 + i * 0.05, 0, 0.04); mouth.add(st); g.userData['st' + i] = st; }
  g.userData.mouth = mouth; g.userData.gap = gap;
  g.scale.setScalar(scale);
  return g;
}

export class Hush {
  constructor(world, audio) { this.w = world; this.audio = audio; this.list = []; this.shots = []; this.flies = []; this.marks = []; this.boss = null; }

  clear() {
    for (const e of this.list) this.w.floorGroup?.remove(e.g);
    for (const s of this.shots) this.w.floorGroup?.remove(s.m);
    for (const m of this.marks) this.w.floorGroup?.remove(m.m);
    this.list = []; this.shots = []; this.marks = []; this.flies = []; this.boss = null;
  }

  // a new floor: how many, and when
  reset(L, floor, act, night) {
    this.clear(); this.L = L; this.floor = floor; this.act = act;
    this.field = null; this.fieldCell = null;
    this.spawnT = act === 1 ? 7 : 3;
    this.toSpawn = act === 1 ? (floor < 3 ? 0 : 1 + Math.floor(floor / 3) + (night ? 1 : 0)) : act === 2 ? 3 + Math.floor((floor - 10) / 2) + (night ? 2 : 0) : 9999;
    this.horde = act >= 3;
  }

  farCell(minD = 6) {
    const L = this.L, p = this.w.player, [pi, pj] = toCell(L, p.x, p.z);
    const pool = L.cells.filter(([i, j]) => Math.abs(i - pi) + Math.abs(j - pj) >= minD);
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  }

  spawn(at, big = 1) {
    const c = at || this.farCell(this.horde ? 5 : 7); if (!c) return null;
    const [x, z] = toWorld(this.L, c[0], c[1]);
    const g = makeHush(big * (this.act >= 3 ? 1.15 : 1), this.act >= 2 ? toon(0x2a1418) : M.felt); g.position.set(x + (Math.random() - 0.5), 0, z + (Math.random() - 0.5));
    this.w.floorGroup.add(g);
    const hp = enemyHp(this.floor) * (this.horde ? 0.6 : 1) * big * big;
    const e = { g, x: g.position.x, z: g.position.z, hp, max: hp, ph: Math.random() * 6, atk: 0, flee: 0, big, burnT: 0, wander: null,
      speed: (this.act === 1 ? 1.5 + this.floor * 0.06 : this.act === 2 ? 2.4 : 3.1) * (0.85 + Math.random() * 0.3) / Math.sqrt(big),
      dmg: 7 * 1.1 ** Math.max(0, this.floor - 10) * big };
    this.list.push(e);
    return e;
  }

  updateField() {
    const L = this.L, p = this.w.player, c = toCell(L, p.x, p.z);
    if (this.fieldCell && c[0] === this.fieldCell[0] && c[1] === this.fieldCell[1]) return;
    if (solid(L, c[0], c[1])) return;
    this.fieldCell = c; this.field = bfs(L.g, c);
  }

  // which way to go to get to you
  step(e) {
    const L = this.L, p = this.w.player, [i, j] = toCell(L, e.x, e.z);
    if (!this.field) return [p.x - e.x, p.z - e.z];
    const here = this.field[i]?.[j];
    if (here === undefined || here < 0) return [p.x - e.x, p.z - e.z];
    if (here <= 1) return [p.x - e.x, p.z - e.z];
    let best = null, bd = here;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = this.field[i + dx]?.[j + dz]; if (v >= 0 && v < bd) { bd = v; best = [i + dx, j + dz]; } }
    if (!best) return [p.x - e.x, p.z - e.z];
    const [tx, tz] = toWorld(L, best[0], best[1]);
    return [tx - e.x, tz - e.z];
  }

  open(x, z, r = 0.25) { return !solid(this.L, ...toCell(this.L, x + r, z)) && !solid(this.L, ...toCell(this.L, x - r, z)) && !solid(this.L, ...toCell(this.L, x, z + r)) && !solid(this.L, ...toCell(this.L, x, z - r)); }

  // ctx: { light, oilFrac, flare, burn, burnR, dmg, armour, fireflies, hpFrac }
  update(dt, ctx) {
    const ev = { caught: false, hurt: 0, kills: [], near: 99 };
    if (!this.L) return ev;
    const p = this.w.player, t = this.w.time;
    // arriving
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.toSpawn > 0 && (!this.horde || this.list.length < 26)) {
      this.spawnT = this.horde ? 0.5 : this.act === 1 ? 5 + Math.random() * 6 : 2;
      if (this.spawn()) this.toSpawn--;
    }
    this.updateField();
    for (const e of this.list) {
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
      ev.near = Math.min(ev.near, d);
      let goal = 'chase';
      if (e.flee > 0 || ctx.flare > 0) goal = 'flee';
      else if (this.act === 1) {
        // they don't like the light. Not while it's bright.
        const bold = ctx.oilFrac < 0.22 || ctx.light <= 0.01;
        if (!bold && d < ctx.light * 0.95) goal = 'back';
        else if (!bold && d < ctx.light * 1.25) goal = 'wait';
        else if (d > 14 && !bold) goal = e.wander ? 'wander' : 'chase';
      }
      let mvx = 0, mvz = 0, sp = e.speed;
      if (goal === 'chase') { [mvx, mvz] = this.step(e); }
      else if (goal === 'back' || goal === 'flee') { mvx = -dx; mvz = -dz; sp *= goal === 'flee' ? 1.4 : 0.8; e.flee = Math.max(0, e.flee - dt); }
      else if (goal === 'wait') { e.g.rotation.y = Math.atan2(dx, dz); }
      const ml = Math.hypot(mvx, mvz);
      if (ml > 0.01) {
        const nx = e.x + (mvx / ml) * sp * dt, nz = e.z + (mvz / ml) * sp * dt;
        if (this.open(nx, nz)) { e.x = nx; e.z = nz; } else if (this.open(nx, e.z)) e.x = nx; else if (this.open(e.x, nz)) e.z = nz;
        e.ph += dt * sp * 5;
      }
      e.g.rotation.y = Math.atan2(dx, dz); // they never stop looking at you
      // keep apart from each other
      for (const o of this.list) if (o !== e) { const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz); if (od < 0.55 * e.big && od > 0.001) { e.x += ox / od * dt; e.z += oz / od * dt; } }
      e.g.position.set(e.x, Math.abs(Math.sin(e.ph)) * 0.06, e.z);
      if (!e.boss) {
        e.g.userData['leg-1'].rotation.x = Math.sin(e.ph) * 0.7; e.g.userData.leg1.rotation.x = -Math.sin(e.ph) * 0.7;
        // the smile opens as they get close
        const wide = Math.max(0, 1 - d / 3);
        e.g.userData.gap.scale.y = 0.08 + wide * 0.9; e.g.userData.mouth.position.y = 0.36 - wide * 0.04;
        for (let i = 0; i < 5; i++) e.g.userData['st' + i].visible = wide < 0.15;
        e.g.userData['arm-1'].rotation.x = -Math.sin(e.ph) * 0.5 - wide; e.g.userData.arm1.rotation.x = Math.sin(e.ph) * 0.5 - wide;
      }
      // contact
      const reach = 0.65 * e.big;
      if (d < reach) {
        if (this.act === 1) { ev.caught = true; }
        else if ((e.atk -= dt) <= 0) { e.atk = 0.8; ev.hurt += e.dmg * ctx.armour; if (ctx.thorns) this.hit(e, ctx.thorns, ev); }
      }
      // the lantern burns them, once it can
      if (ctx.burn > 0 && d < ctx.light * ctx.burnR) {
        this.hit(e, ctx.burn * ctx.dmg * dt, ev, true);
        e.burnT = 0.3;
      }
      if (e.burnT > 0) { e.burnT -= dt; if (Math.random() < 0.25) this.w.burst(e.x, 0.5, e.z, 0xff9040, 1, 1.2, 0.05); }
    }
    // fireflies
    while (this.flies.length < ctx.fireflies) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshBasicMaterial({ color: 0xd8ff7a })); const l = new THREE.PointLight(0xd8ff7a, 1.5, 3); m.add(l); this.w.floorGroup.add(m); this.flies.push({ m, cool: 0, ph: this.flies.length }); }
    this.flies.forEach((f, i) => {
      const a = t * 2 + (i / Math.max(1, this.flies.length)) * Math.PI * 2;
      f.m.position.set(p.x + Math.cos(a) * 1.3, 1.1 + Math.sin(t * 5 + i) * 0.15, p.z + Math.sin(a) * 1.3);
      if ((f.cool -= dt) <= 0) {
        let best = null, bd = 3.5;
        for (const e of this.list) { const dd = Math.hypot(e.x - f.m.position.x, e.z - f.m.position.z); if (dd < bd) { bd = dd; best = e; } }
        if (best) { f.cool = 0.35; this.hit(best, 4 * ctx.dmg, ev); this.w.burst(best.x, 0.6, best.z, 0xd8ff7a, 3, 1); }
      }
    });
    // flare-gun shots
    for (const s of this.shots) {
      s.life -= dt; s.m.position.addScaledVector(s.v, dt); s.v.y -= 6 * dt;
      const sx = s.m.position.x, sz = s.m.position.z;
      const hitE = this.list.find((e) => Math.hypot(e.x - sx, e.z - sz) < 0.6 * e.big + 0.3 && s.m.position.y < 1.2 * e.big);
      if (hitE || s.m.position.y < 0.05 || solid(this.L, ...toCell(this.L, sx, sz)) || s.life <= 0) {
        for (const e of this.list) if (Math.hypot(e.x - sx, e.z - sz) < 3 + e.big) this.hit(e, s.dmg, ev);
        this.w.burst(sx, 0.6, sz, 0xff6030, 30, 5, 0.07); this.audio.boom();
        s.life = 0; this.w.floorGroup.remove(s.m);
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
    // the big one
    if (this.boss) this.updateBoss(dt, ctx, ev);
    // the dead
    for (const e of this.list) if (e.hp <= 0) {
      this.w.floorGroup.remove(e.g);
      this.w.burst(e.x, 0.45, e.z, 0x7a0010, 26 * e.big, 3.5, 0.06);
      this.w.burst(e.x, 0.45, e.z, 0x2a2430, 10 * e.big, 2.5, 0.08);
      this.w.burst(e.x, 0.5, e.z, 0xf4f0e8, 2, 2.5, 0.07);
      this.w.splat(e.x, e.z, e.big);
      ev.kills.push({ x: e.x, z: e.z, boss: e === this.boss });
    }
    this.list = this.list.filter((e) => e.hp > 0);
    return ev;
  }

  hit(e, amt, ev, quiet = false) {
    e.hp -= amt;
    if (!quiet) { this.w.burst(e.x, 0.5, e.z, 0x8a0010, 5, 2); e.flee = this.act === 1 ? 0 : 0.05; }
    void ev;
  }

  swing(dmg) {
    const p = this.w.player, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let hit = 0;
    for (const e of this.list) {
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
      if (d < 2.3 * Math.max(1, e.big * 0.8) && (dx * fx + dz * fz) / (d || 1) > 0.4) { this.hit(e, dmg, null); hit++; const kx = dx / (d || 1), kz = dz / (d || 1); if (!e.boss && this.open(e.x + kx * 0.6, e.z + kz * 0.6)) { e.x += kx * 0.6; e.z += kz * 0.6; } }
    }
    return hit;
  }

  fire(dmg) {
    const cam = this.w.camera, dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff7040 }));
    m.add(new THREE.PointLight(0xff7040, 3, 5));
    m.position.set(cam.position.x + dir.x * 0.5, cam.position.y + 40 + dir.y * 0.5 - 0.1, cam.position.z + dir.z * 0.5);
    this.w.floorGroup.add(m);
    this.shots.push({ m, v: dir.multiplyScalar(18), dmg, life: 2 });
  }

  // scare them all off (a flare)
  scatter(sec) { for (const e of this.list) e.flee = sec; }

  // ------------------------------------------------ her
  startBoss() {
    const c = this.L.rooms[1]; const [x, z] = toWorld(this.L, c.x + Math.floor(c.w / 2), c.y + 2);
    const g = new THREE.Group();
    const felt = toon(0x6a4a5a);
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.4, 20, 16), felt); body.position.y = 1.6; body.scale.y = 1.15; g.add(body);
    const shawl = new THREE.Mesh(new THREE.SphereGeometry(1.45, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), toon(0x8cc7a8)); shawl.position.y = 1.75; g.add(shawl);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 14), toon(0xf0d8c8)); head.position.y = 3.3; g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), toon(0xe8e8f0)); hair.position.set(0, 3.85, -0.2); g.add(hair);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14), M.button); e.rotation.x = Math.PI / 2; e.position.set(s * 0.26, 3.4, 0.7); g.add(e);
      const gl = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 16), M.brass); gl.position.set(s * 0.26, 3.4, 0.74); g.add(gl);
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.01, 2.4, 6), toon(0xd8d8e0)); needle.position.set(s * 1.5, 1.8, 0.4); needle.rotation.z = s * 0.6; g.add(needle); g.userData['n' + s] = needle;
    }
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), mouthMat); mouth.position.set(0, 3.05, 0.62); mouth.scale.set(1.4, 0.3, 0.4); g.add(mouth);
    g.userData.mouthBig = mouth;
    // an apron, a bun, the bridge of her glasses, rosy cheeks, and seams that don't quite hold
    const apron = new THREE.Mesh(new THREE.SphereGeometry(1.42, 20, 12, Math.PI / 2 - 0.7, 1.4, Math.PI * 0.45, Math.PI * 0.4), toon(0xf6ead6, { side: THREE.DoubleSide })); apron.position.y = 1.6; apron.scale.y = 1.15; g.add(apron);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), toon(0xe8e8f0)); bun.position.set(0, 4.1, -0.35); g.add(bun);
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6), M.brass); bridge.rotation.z = Math.PI / 2; bridge.position.set(0, 3.42, 0.75); g.add(bridge);
    for (const s of [-1, 1]) { const ch = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), toon(0xf0a0a8)); ch.position.set(s * 0.42, 3.15, 0.56); ch.scale.z = 0.4; g.add(ch); }
    const seam = new THREE.Mesh(new THREE.TorusGeometry(1.41, 0.02, 4, 40), M.thread); seam.position.y = 1.9; seam.rotation.x = Math.PI / 2 + 0.2; g.add(seam);
    for (let k = 0; k < 7; k++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 4), teethMat); t.position.set(-0.18 + k * 0.06, 3.1, 0.7); t.rotation.z = Math.PI; g.add(t); }
    g.position.set(x, 0, z); this.w.floorGroup.add(g);
    const hp = enemyHp(30) * 30;
    this.boss = { g, x, z, hp, max: hp, big: 3, boss: true, ph: 0, atk: 0, flee: 0, burnT: 0, speed: 1.1, dmg: 40, slam: 4, adds: 8, t: 0 };
    this.list.push(this.boss);
    this.toSpawn = 0; this.horde = false;
  }

  updateBoss(dt, ctx, ev) {
    const b = this.boss; if (b.hp <= 0) return;
    const p = this.w.player;
    b.t += dt;
    const rage = b.hp < b.max * 0.5 ? 1.7 : 1;
    b.g.userData.mouthBig.scale.y = 0.3 + Math.abs(Math.sin(b.t * 3)) * 0.5 * rage;
    b.g.userData['n-1'].rotation.x = Math.sin(b.t * 4) * 0.8; b.g.userData.n1.rotation.x = -Math.sin(b.t * 4) * 0.8;
    if ((b.slam -= dt * rage) <= 0) {
      b.slam = 3.2;
      const m = new THREE.Mesh(new THREE.CircleGeometry(2.2, 20), new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.3 }));
      m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.03, p.z); this.w.floorGroup.add(m); this.marks.push({ m, t: 1.3 });
    }
    for (const mk of this.marks) {
      mk.t -= dt; mk.m.material.opacity = 0.3 + (1.3 - mk.t) * 0.5;
      if (mk.t <= 0) {
        this.w.floorGroup.remove(mk.m); this.w.burst(mk.m.position.x, 0.2, mk.m.position.z, 0x8a0010, 30, 5, 0.08); this.audio.boom();
        if (Math.hypot(p.x - mk.m.position.x, p.z - mk.m.position.z) < 2.2) ev.hurt += 35 * ctx.armour;
      }
    }
    this.marks = this.marks.filter((mk) => mk.t > 0);
    if ((b.adds -= dt * rage) <= 0) { b.adds = 9; for (let i = 0; i < 4; i++) { const c = this.farCell(3); if (c) this.spawn(c); } }
  }
}
