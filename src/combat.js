// The garden outside the glass, and fighting in it.
import * as THREE from 'three';
import { M } from './world.js';
import * as E from './econ.js';

const C = new THREE.Vector3(0, 0, -90), R = 42;
const toon = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, ...o });
const skin = toon(0xd8c0b0), apron = toon(0x6a5a4a), bloomMat = toon(0xc8243a, { emissive: 0x300008 }), fire = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.8 });

function petals(n, len, wid) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), bloomMat);
    p.scale.set(wid, 0.03, len); p.position.set(Math.sin((i / n) * Math.PI * 2) * len * 0.8, 0, Math.cos((i / n) * Math.PI * 2) * len * 0.8);
    p.rotation.y = (i / n) * Math.PI * 2; g.add(p);
  }
  return g;
}

export class Combat {
  constructor(world, audio, hooks) {
    this.w = world; this.audio = audio; this.hooks = hooks;
    this.enemies = []; this.shots = []; this.allies = []; this.marks = [];
    this.wave = 0; this.queue = 0; this.spawnT = 0; this.cool = 0; this.altCool = 0; this.built = false;
    this.boss = null; this.hp = 100; this.maxHp = 100; this.hurtT = 0; this.flames = [];
  }

  build() {
    if (this.built) return; this.built = true;
    const g = this.g = new THREE.Group(); this.w.scene.add(g);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(R + 30, 48), toon(0x5a0c12)); ground.rotation.x = -Math.PI / 2; ground.position.set(C.x, -0.05, C.z); ground.receiveShadow = true; g.add(ground);
    // a path of broken glass from the greenhouse
    for (let i = 0; i < 40; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.15), M.glass); s.position.set((Math.random() - 0.5) * 3, 0.01, -45 - Math.random() * 6); s.rotation.y = Math.random() * 3; g.add(s); }
    // huge stalks around the edge
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, r = R + 3 + Math.random() * 6;
      const h = 10 + Math.random() * 18;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.2, h, 8), M.flesh); st.position.set(C.x + Math.cos(a) * r, h / 2, C.z + Math.sin(a) * r); g.add(st);
      const top = petals(8, 2.5 + Math.random() * 2, 1.1); top.position.set(st.position.x, h, st.position.z); top.rotation.x = 0.4; g.add(top);
    }
    // light flowers you can heal in
    this.pools = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4, p = new THREE.Vector3(C.x + Math.cos(a) * 22, 0, C.z + Math.sin(a) * 22);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff0a0 })); glow.position.copy(p).setY(1.6); g.add(glow);
      const l = new THREE.PointLight(0xfff0a0, 20, 9, 1.5); l.position.copy(glow.position); g.add(l);
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.8, 32), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.4 })); ring.rotation.x = -Math.PI / 2; ring.position.copy(p).setY(0.02); g.add(ring);
      this.pools.push(p);
    }
    // a sky of petals
    const pg = new THREE.PlaneGeometry(0.6, 0.35);
    this.sky = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ color: 0xd84a5a, side: THREE.DoubleSide }), 400);
    this.skyData = [];
    const d = new THREE.Object3D();
    for (let i = 0; i < 400; i++) {
      const p = { x: C.x + (Math.random() - 0.5) * 120, y: 3 + Math.random() * 30, z: C.z + (Math.random() - 0.5) * 120, s: Math.random() * 6 };
      this.skyData.push(p); d.position.set(p.x, p.y, p.z); d.updateMatrix(); this.sky.setMatrixAt(i, d.matrix);
    }
    g.add(this.sky);
    this._d = d;
    // the shears, in your hands
    const metal = toon(0xd8d8e0), grip = toon(0xc8243a);
    const held = this.held = new THREE.Group(); held.position.set(0.32, -0.3, -0.55); this.w.camera.add(held);
    this.blades = [-1, 1].map((sd) => {
      const b = new THREE.Group(); b.rotation.z = sd * 0.12; held.add(b);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.006, 0.34), metal); bl.position.z = -0.17; b.add(bl);
      const hd = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 6, 12), grip); hd.position.set(sd * 0.03, 0, 0.06); hd.rotation.x = Math.PI / 2; b.add(hd);
      return b;
    });
    this.swingT = 0;
  }

  makeEnemy(pos, wave, big = 1) {
    const g = new THREE.Group();
    for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.7, 3, 6), skin); l.position.set(s * 0.13, 0.45, 0); g.add(l); g.userData['leg' + s] = l; }
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.6, 4, 8), apron); body.position.y = 1.25; g.add(body);
    for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.65, 3, 6), skin); a.position.set(s * 0.3, 1.3, 0.15); a.rotation.x = -1.2; g.add(a); }
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.3, 6), M.stem); neck.position.y = 1.8; g.add(neck);
    const head = new THREE.Group(); head.position.set(0, 2.05, 0.05); g.add(head);
    const pt = petals(7, 0.32, 0.16); pt.rotation.x = Math.PI / 2; head.add(pt);
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), M.blood); mouth.scale.z = 0.4; head.add(mouth);
    for (let i = 0; i < 10; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.07, 4), M.white); const a = (i / 10) * Math.PI * 2; t.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.06); t.rotation.z = a + Math.PI / 2; head.add(t); }
    g.scale.setScalar(big);
    g.position.copy(pos);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.w.scene.add(g);
    const hp = 25 * 1.32 ** (wave - 1) * big ** 3;
    const e = { g, head, hp, max: hp, speed: (2.1 + Math.min(wave, 30) * 0.06) * (big > 1 ? 0.7 : 1) * (0.85 + Math.random() * 0.3), atk: 0, ph: Math.random() * 6, dmg: 7 * (1 + wave * 0.12) * big, ash: Math.ceil(1.5 * 1.2 ** wave * big), burn: 0 };
    this.enemies.push(e);
    return e;
  }

  playerPos() { return new THREE.Vector3(this.w.player.x, 0, this.w.player.z); }
  inArena() { return Math.hypot(this.w.player.x - C.x, this.w.player.z - C.z) < R + 2; }

  spawnAllies(s) {
    const want = E.has(s, 'army') ? Math.min(8, Math.max(3, s.sprouts)) : 0;
    while (this.allies.length < want) { const m = this.w.makeSprout(); this.w.scene.add(m); this.allies.push({ m, ph: this.allies.length * 0.8, cool: Math.random() }); }
  }

  damage(e, amt) {
    e.hp -= amt;
    if (e.hp <= 0 && !e.dead) {
      e.dead = true;
      const p = e.g.position.clone().setY(1.4);
      this.w.burst(p, 0x8a0010, 26, 4, 0.07);
      this.w.burst(p, 0xe8dcc4, 6, 3, 0.09);
      this.w.burst(p, 0xc8243a, 10, 5, 0.12);
      const splat = new THREE.Mesh(new THREE.CircleGeometry(0.6 + Math.random() * 0.6, 10), M.blood); splat.rotation.x = -Math.PI / 2; splat.position.copy(e.g.position).setY(0.02 + Math.random() * 0.01); this.g.add(splat);
      this.w.scene.remove(e.g);
      this.audio.squelch();
      if (e.boss) this.hooks.onBossDead(); else this.hooks.onKill(e.ash);
    }
  }

  // The player attacks: returns true if anything was hit.
  swing(s) {
    const pp = this.playerPos(), fwd = new THREE.Vector3(-Math.sin(this.w.player.yaw), 0, -Math.cos(this.w.player.yaw));
    const dmg = 12 * E.dmgMult(s) * (s.up.shears ? 1.5 : 1);
    let hit = false;
    for (const e of this.enemies) {
      const to = e.g.position.clone().sub(pp); to.y = 0; const d = to.length();
      const reach = e.boss ? 7 : 3.2;
      if (d < reach && to.normalize().dot(fwd) > 0.45) { this.damage(e, dmg); hit = true; this.w.burst(e.g.position.clone().setY(1.5), 0x8a0010, 6); }
    }
    this.audio.hit(); this.swingT = 0.22;
    return hit;
  }

  burn(s, dt) {
    const pp = this.playerPos(), fwd = new THREE.Vector3(-Math.sin(this.w.player.yaw), 0, -Math.cos(this.w.player.yaw));
    const dps = 45 * E.dmgMult(s);
    for (const e of this.enemies) {
      const to = e.g.position.clone().sub(pp); to.y = 0; const d = to.length();
      if (d < (e.boss ? 10 : 7.5) && to.normalize().dot(fwd) > (e.boss ? 0.6 : 0.8)) { this.damage(e, dps * dt); e.burn = 1.2; }
    }
    // flames
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.12 + Math.random() * 0.1, 6, 5), fire);
      const cam = this.w.camera.position;
      f.position.set(cam.x + fwd.x * 0.6 + (Math.random() - 0.5) * 0.1, cam.y - 0.35, cam.z + fwd.z * 0.6);
      const sp = 9 + Math.random() * 3;
      this.w.scene.add(f);
      this.flames.push({ m: f, v: new THREE.Vector3(fwd.x * sp + (Math.random() - 0.5) * 1.5, Math.random() * 1 - 0.2, fwd.z * sp + (Math.random() - 0.5) * 1.5), life: 0.6 });
    }
  }

  shoot(s, from, dir, dmg, friendly = true, speed = 22, size = 0.12, aoe = 3) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), friendly ? M.leaf : M.heart);
    m.position.copy(from); this.w.scene.add(m);
    this.shots.push({ m, v: dir.clone().multiplyScalar(speed), dmg, friendly, life: 3, aoe });
  }

  update(dt, s, act) {
    if (!this.built) return;
    const pp = this.playerPos();
    const t = this.w.time;
    // sky drift
    for (let i = 0; i < this.skyData.length; i += 4) {
      const p = this.skyData[i]; p.y -= dt * 0.6; if (p.y < 0) p.y = 30;
      this._d.position.set(p.x + Math.sin(t + p.s) * 1.5, p.y, p.z); this._d.rotation.set(t + p.s, p.s, 0); this._d.updateMatrix(); this.sky.setMatrixAt(i, this._d.matrix);
    }
    this.sky.instanceMatrix.needsUpdate = true;
    for (const f of this.flames) { f.life -= dt; f.m.position.addScaledVector(f.v, dt); f.m.scale.multiplyScalar(1 + dt * 2.5); if (f.life <= 0) this.w.scene.remove(f.m); }
    this.flames = this.flames.filter((f) => f.life > 0);

    this.swingT = Math.max(0, this.swingT - dt);
    const sw = Math.sin((this.swingT / 0.22) * Math.PI);
    this.held.rotation.set(-sw * 0.5, sw * 0.6, -sw * 0.9);
    this.blades[0].rotation.y = 0.35 * (1 - sw); this.blades[1].rotation.y = -0.35 * (1 - sw);
    const fighting = this.inArena();
    // waves
    if (fighting && !this.boss) {
      if (!this.enemies.length && this.queue <= 0) { this.wave++; this.queue = Math.min(6 + this.wave * 2, 46); this.hooks.onWave(this.wave); }
      this.spawnT -= dt;
      if (this.queue > 0 && this.spawnT <= 0 && this.enemies.length < 26) {
        this.spawnT = Math.max(0.2, 0.7 - this.wave * 0.02);
        const a = Math.random() * Math.PI * 2;
        const p = new THREE.Vector3(C.x + Math.cos(a) * 34, 0, C.z + Math.sin(a) * 34);
        if (p.distanceTo(pp) > 12) { this.makeEnemy(p, this.wave, this.wave % 5 === 0 && this.queue === 1 ? 2.2 : 1); this.queue--; }
      }
    }
    // enemies
    const arm = E.armour(s);
    for (const e of this.enemies) {
      if (e.boss) { this.updateBoss(e, dt, s, pp, arm); continue; }
      const to = pp.clone().sub(e.g.position); to.y = 0; const d = to.length();
      e.g.rotation.y = Math.atan2(to.x, to.z);
      if (d > 1.3) {
        e.g.position.addScaledVector(to.normalize(), e.speed * dt * (e.burn > 0 ? 0.6 : 1));
        e.ph += dt * e.speed * 3;
        e.g.userData['leg-1'].rotation.x = Math.sin(e.ph) * 0.6; e.g.userData.leg1.rotation.x = -Math.sin(e.ph) * 0.6;
      } else if ((e.atk -= dt) <= 0 && fighting) {
        e.atk = 1;
        this.hurt(e.dmg * arm, s);
        if (E.has(s, 'thorns')) this.damage(e, 30 * E.dmgMult(s));
      }
      e.head.rotation.z = Math.sin(t * 8 + e.ph) * 0.3;
      e.head.children[0].scale.setScalar(d < 3 ? 1.3 : 1);
      if (e.burn > 0) { e.burn -= dt; if (Math.random() < 0.3) this.w.burst(e.g.position.clone().setY(1 + Math.random()), 0xff8030, 1, 1.5, 0.08); }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    // allies
    this.spawnAllies(s);
    this.allies.forEach((a, i) => {
      const ang = t * 0.8 + (i / this.allies.length) * Math.PI * 2;
      a.m.position.set(pp.x + Math.cos(ang) * 2.8, Math.abs(Math.sin(t * 6 + i)) * 0.15, pp.z + Math.sin(ang) * 2.8);
      a.cool -= dt;
      let best = null, bd = 14;
      for (const e of this.enemies) { const d = e.g.position.distanceTo(a.m.position); if (d < bd) { bd = d; best = e; } }
      if (best) a.m.rotation.y = Math.atan2(best.g.position.x - a.m.position.x, best.g.position.z - a.m.position.z);
      if (best && a.cool <= 0) {
        a.cool = 0.6;
        const from = a.m.position.clone().setY(0.4), dir = best.g.position.clone().setY(1.3).sub(from).normalize();
        this.shoot(s, from, dir, 6 * E.dmgMult(s) * (E.has(s, 'army2') ? 6 : 1), true, 18, 0.06, 0);
      }
    });
    // shots
    for (const sh of this.shots) {
      sh.life -= dt; sh.m.position.addScaledVector(sh.v, dt); sh.v.y -= dt * (sh.friendly ? 2 : 0);
      if (sh.friendly) {
        for (const e of this.enemies) {
          const hitR = e.boss ? 5 : 0.8;
          if (e.g.position.clone().setY(e.boss ? 6 : 1.3).distanceTo(sh.m.position) < hitR) {
            if (sh.aoe) { for (const o of this.enemies) if (o.g.position.distanceTo(sh.m.position) < sh.aoe + (o.boss ? 5 : 0)) this.damage(o, sh.dmg); this.w.burst(sh.m.position, 0x7fd37c, 14, 3); }
            else this.damage(e, sh.dmg);
            sh.life = 0; break;
          }
        }
        if (sh.m.position.y < 0) { if (sh.aoe) { for (const o of this.enemies) if (o.g.position.distanceTo(sh.m.position) < sh.aoe) this.damage(o, sh.dmg); this.w.burst(sh.m.position, 0x7fd37c, 14, 3); } sh.life = 0; }
      } else if (sh.m.position.distanceTo(this.w.camera.position) < 0.7) { this.hurt(sh.dmg * arm, s); sh.life = 0; }
      if (sh.life <= 0) this.w.scene.remove(sh.m);
    }
    this.shots = this.shots.filter((x) => x.life > 0);
    // slam marks from the boss
    for (const m of this.marks) {
      m.t -= dt; m.mesh.material.opacity = 0.3 + (1.5 - m.t) * 0.4;
      if (m.t <= 0) {
        this.w.scene.remove(m.mesh); this.w.burst(m.mesh.position.clone().setY(0.2), 0x8a0010, 30, 6, 0.1); this.audio.hit();
        if (pp.distanceTo(m.mesh.position) < 3.2) this.hurt(40 * arm, s);
      }
    }
    this.marks = this.marks.filter((m) => m.t > 0);
    // healing
    let heal = 1.5;
    for (const p of this.pools) if (pp.distanceTo(p) < 2.8) heal += E.has(s, 'regen') ? 25 : 6;
    this.hp = Math.min(this.maxHp, this.hp + heal * dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
  }

  hurt(n, s) {
    this.hp -= n; this.hurtT = 0.4;
    if (this.hp <= 0) {
      this.hp = this.maxHp;
      for (const e of this.enemies) if (!e.boss) this.w.scene.remove(e.g);
      this.enemies = this.enemies.filter((e) => e.boss);
      this.queue = 0; this.wave = Math.max(0, this.wave - 2);
      this.w.player.x = 0; this.w.player.z = -50; this.w.player.yaw = Math.PI;
      this.hooks.onDeath();
    }
    void s;
  }

  // ---------------------------------------------------------------- her
  startBoss() {
    for (const e of this.enemies) this.w.scene.remove(e.g);
    this.enemies = []; this.queue = 0;
    const g = new THREE.Group(); g.position.copy(C); this.w.scene.add(g);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.2, 9, 12), M.flesh); stalk.position.y = 4.5; g.add(stalk);
    const head = new THREE.Group(); head.position.y = 9.5; g.add(head);
    const pt = petals(12, 3.4, 1.4); pt.rotation.x = Math.PI / 2; head.add(pt);
    const face = new THREE.Mesh(new THREE.SphereGeometry(1.6, 20, 16), M.bone); face.scale.z = 0.5; head.add(face);
    for (const sx of [-0.6, 0.6]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), M.eye); e.position.set(sx, 0.4, 0.75); head.add(e); }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.08, 6, 20, Math.PI), M.blood); mouth.position.set(0, -0.3, 0.78); mouth.rotation.z = Math.PI; head.add(mouth);
    for (let i = 0; i < 8; i++) { const ten = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.45, 7, 6), M.flesh); const a = (i / 8) * Math.PI * 2; ten.position.set(Math.cos(a) * 3, 2.5, Math.sin(a) * 3); ten.rotation.z = Math.cos(a) * 0.6; ten.rotation.x = Math.sin(a) * 0.6; g.add(ten); }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const hp = 6e6;
    this.boss = { g, head, hp, max: hp, boss: true, t: 0, spit: 2, adds: 10, slam: 5, phase: 1 };
    this.enemies.push(this.boss);
    this.audio.roar();
  }

  updateBoss(b, dt, s, pp, arm) {
    b.t += dt;
    const to = pp.clone().sub(b.g.position);
    b.head.rotation.y = Math.atan2(to.x, to.z);
    b.head.rotation.x = -0.3 + Math.sin(b.t) * 0.05;
    b.g.position.copy(C).add(new THREE.Vector3(0, 0, 0));
    const frac = b.hp / b.max;
    const rage = frac < 0.5 ? 1.8 : 1;
    if ((b.spit -= dt * rage) <= 0) {
      b.spit = 1.6;
      const from = b.g.position.clone().setY(9.5), dir = this.w.camera.position.clone().sub(from).normalize();
      for (let k = -1; k <= 1; k++) this.shoot(s, from, dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), k * 0.15), 14, false, 14, 0.25, 0);
    }
    if ((b.adds -= dt * rage) <= 0) {
      b.adds = 11;
      for (let i = 0; i < 4; i++) { const a = Math.random() * Math.PI * 2; this.makeEnemy(new THREE.Vector3(C.x + Math.cos(a) * 14, 0, C.z + Math.sin(a) * 14), Math.max(this.wave, 15)); }
    }
    if ((b.slam -= dt * rage) <= 0) {
      b.slam = 4;
      const m = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.3 }));
      m.rotation.x = -Math.PI / 2; m.position.copy(pp).setY(0.03); this.w.scene.add(m);
      this.marks.push({ mesh: m, t: 1.5 });
    }
    if (Math.hypot(pp.x - C.x, pp.z - C.z) < 3) this.hurt(20 * arm * dt, s);
  }
}
