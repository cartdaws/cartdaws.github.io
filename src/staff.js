// Staff: tall, faceless, in uniform. While the store is open they only move
// when you are not looking at them. When it closes, they hunt.
import * as THREE from 'three';

const SKIN = new THREE.MeshLambertMaterial({ color: 0xcfc6bb });
const SHIRT = new THREE.MeshLambertMaterial({ color: 0x8e2a22 });
const PANTS = new THREE.MeshLambertMaterial({ color: 0x24262c });
const TAG = new THREE.MeshLambertMaterial({ color: 0xf4f1e8 });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function limb(parent, x, y, parts) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  let off = 0;
  for (const [w, h, mat] of parts) {
    const m = new THREE.Mesh(box(w, h, w), mat);
    m.position.y = -off - h / 2;
    off += h;
    g.add(m);
  }
  parent.add(g);
  return g;
}

function buildModel() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const legL = limb(body, -0.13, 1.05, [[0.17, 1.05, PANTS]]);
  const legR = limb(body, 0.13, 1.05, [[0.17, 1.05, PANTS]]);
  const torso = new THREE.Mesh(box(0.5, 0.78, 0.26), SHIRT);
  torso.position.y = 1.44;
  body.add(torso);
  const tag = new THREE.Mesh(box(0.1, 0.06, 0.01), TAG);
  tag.position.set(0.13, 1.6, 0.135);
  body.add(tag);
  // arms hang too long, past the knees
  const armL = limb(body, -0.32, 1.78, [[0.14, 0.32, SHIRT], [0.085, 0.95, SKIN]]);
  const armR = limb(body, 0.32, 1.78, [[0.14, 0.32, SHIRT], [0.085, 0.95, SKIN]]);
  const neck = new THREE.Mesh(box(0.1, 0.32, 0.1), SKIN);
  neck.position.y = 1.98;
  body.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), SKIN);
  head.scale.set(1, 1.3, 1.05);
  head.position.y = 2.3;
  body.add(head);
  return { root, body, legL, legR, armL, armR, head };
}

export class Staff {
  constructor(scene, x, z) {
    this.m = buildModel();
    this.pos = new THREE.Vector3(x, 0, z);
    this.m.root.position.copy(this.pos);
    this.yaw = Math.random() * Math.PI * 2;
    this.state = 'idle';
    this.target = null;
    this.lastSeen = -99;
    this.lastKnown = new THREE.Vector3();
    this.wanderAt = 0;
    this.detour = 0;
    this.detourDir = 1;
    this.walk = 0;
    this.stepAcc = 0;
    this.scene = scene;
    scene.add(this.m.root);
  }

  remove() {
    this.scene.remove(this.m.root);
  }

  moveToward(tx, tz, speed, dt, world) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return 0;
    let ang = Math.atan2(dx, dz);
    if (this.detour > 0) { ang += this.detourDir * Math.PI / 2; this.detour -= dt; }
    const step = Math.min(speed * dt, d);
    const before = { x: this.pos.x, z: this.pos.z };
    const p = { x: this.pos.x + Math.sin(ang) * step, z: this.pos.z + Math.cos(ang) * step };
    world.resolve(p, 0.35);
    this.pos.x = p.x; this.pos.z = p.z;
    const moved = Math.hypot(p.x - before.x, p.z - before.z);
    if (this.detour <= 0 && moved < step * 0.3) { // stuck on something: slide around it
      this.detour = 0.7 + Math.random() * 0.6;
      this.detourDir = Math.random() < 0.5 ? 1 : -1;
    }
    this.turnTo(ang, dt * 8);
    return moved;
  }

  turnTo(ang, k) {
    let d = ang - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, k);
  }

  // ctx: { dt, time, night, player, world, sound, chaseSpeed, visionRange, onCatch }
  update(ctx) {
    const { dt, time, player, world } = ctx;
    const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const toPlayer = Math.atan2(dx, dz);
    let moved = 0, speed = 0;
    const wasChasing = this.state === 'chase';

    if (!ctx.night) {
      // Open hours: they creep closer only while unseen, and never touch you.
      this.state = 'idle';
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      const facing = (-dx * fx + -dz * fz) / Math.max(dist, 0.001);
      const watched = facing > 0.35 && dist < 40 && world.sightClear(player.pos.x, player.pos.z, this.pos.x, this.pos.z);
      if (!watched && dist > 5) {
        speed = 2.2;
        moved = this.moveToward(player.pos.x, player.pos.z, speed, dt, world);
      }
      if (!watched || dist < 12) this.turnTo(toPlayer, dt * 3);
    } else if (ctx.nightAge < 6) {
      // the store has just closed: they stand still and twitch, waking up
      this.state = 'idle';
      this.m.head.rotation.y = Math.sin(time * 31 + this.yaw * 5) * 0.4 * Math.random();
    } else {
      this.m.head.rotation.y *= 0.9;
      const sees = dist < ctx.visionRange && world.sightClear(this.pos.x, this.pos.z, player.pos.x, player.pos.z);
      const hears = player.loud && dist < 13;
      if (sees || hears) {
        this.lastSeen = time;
        this.lastKnown.set(player.pos.x, 0, player.pos.z);
      }
      if (sees || (time - this.lastSeen < 6)) {
        this.state = 'chase';
        speed = ctx.chaseSpeed;
        const t = sees ? player.pos : this.lastKnown;
        moved = this.moveToward(t.x, t.z, speed, dt, world);
        if (!sees && Math.hypot(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z) < 0.6) this.lastSeen = -99;
      } else {
        this.state = 'wander';
        if (!this.target || time > this.wanderAt) {
          const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 14;
          this.target = new THREE.Vector3(player.pos.x + Math.sin(a) * r, 0, player.pos.z + Math.cos(a) * r);
          this.wanderAt = time + 5 + Math.random() * 5;
        }
        speed = 1.5;
        moved = this.moveToward(this.target.x, this.target.z, speed, dt, world);
      }
      if (dist < 0.85) ctx.onCatch(this);
    }

    // animation
    const m = this.m;
    this.walk += moved * 3.2;
    const swing = moved > 0.001 ? Math.sin(this.walk) : 0;
    const amp = this.state === 'chase' ? 0.7 : 0.4;
    m.legL.rotation.x = swing * amp;
    m.legR.rotation.x = -swing * amp;
    m.armL.rotation.x = -swing * amp * 0.5;
    m.armR.rotation.x = swing * amp * 0.5;
    const lean = this.state === 'chase' ? 0.18 : 0;
    m.body.rotation.x += (lean - m.body.rotation.x) * Math.min(1, dt * 4);
    m.head.rotation.z = this.state === 'chase' ? Math.sin(time * 9) * 0.25 : Math.sin(time * 0.7 + this.yaw) * 0.08;
    m.root.position.copy(this.pos);
    m.root.rotation.y = this.yaw;

    // footsteps
    this.stepAcc += moved;
    if (this.stepAcc > 0.9 && dist < 28) {
      this.stepAcc = 0;
      const rel = Math.atan2(Math.sin(toPlayer - player.yaw), Math.cos(toPlayer - player.yaw));
      ctx.sound.step(Math.max(0, 1 - dist / 28) * 0.5, Math.sin(-rel) * 0.8, 0.55);
    }
    return { chasing: this.state === 'chase', startedChase: !wasChasing && this.state === 'chase', dist };
  }
}
