// Staff. Two kinds:
//  clerk:   tall, faceless, red uniform. While the store is open they only move
//           when you are not looking at them. When it closes they hunt by sight
//           and by sound.
//  manager: appears from the second night. Black suit, blind. Hunts only by
//           sound, and very fast. Stand still or crouch and it passes you by.
import * as THREE from 'three';

const mat = (color, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });
// skin glows very faintly, so a face can just be made out in the dark
const SKIN = mat(0xcfc6bb, 0x1a1714);
const SHIRT = mat(0x8e2a22);
const PANTS = mat(0x2c2e35, 0x060607);
const TAG = mat(0xf4f1e8);
const SUIT = mat(0x121214);
const GREY_SKIN = mat(0xb9b4ad, 0x121212);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function limb(parent, x, y, parts) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  let off = 0;
  for (const [w, h, m] of parts) {
    const mesh = new THREE.Mesh(box(w, h, w), m);
    mesh.position.y = -off - h / 2;
    off += h;
    g.add(mesh);
  }
  parent.add(g);
  return g;
}

function buildClerk() {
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

function buildManager() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const legL = limb(body, -0.1, 1.3, [[0.13, 1.3, SUIT]]);
  const legR = limb(body, 0.1, 1.3, [[0.13, 1.3, SUIT]]);
  const torso = new THREE.Mesh(box(0.42, 0.85, 0.22), SUIT);
  torso.position.y = 1.72;
  body.add(torso);
  const shirt = new THREE.Mesh(box(0.08, 0.6, 0.01), TAG);
  shirt.position.set(0, 1.82, 0.115);
  body.add(shirt);
  const armL = limb(body, -0.27, 2.08, [[0.12, 0.4, SUIT], [0.07, 1.15, GREY_SKIN]]);
  const armR = limb(body, 0.27, 2.08, [[0.12, 0.4, SUIT], [0.07, 1.15, GREY_SKIN]]);
  const neck = new THREE.Mesh(box(0.08, 0.45, 0.08), GREY_SKIN);
  neck.position.y = 2.33;
  body.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), GREY_SKIN);
  head.scale.set(0.9, 1.7, 1.0);
  head.position.y = 2.75;
  body.add(head);
  return { root, body, legL, legR, armL, armR, head };
}

const CLERK_LINES = ['Can I help you find something?', 'We close soon.', 'Have you found everything you need?'];
const NIGHT_LINES = ['The store is closed.', 'Let me help you.', 'Please follow me.', 'I see you.'];

export class Staff {
  constructor(scene, x, z, kind = 'clerk') {
    this.kind = kind;
    this.m = kind === 'manager' ? buildManager() : buildClerk();
    this.pos = new THREE.Vector3(x, 0, z);
    this.m.root.position.copy(this.pos);
    this.yaw = Math.random() * Math.PI * 2;
    this.state = 'idle';
    this.target = null;
    this.lastSeen = -99;
    this.lastKnown = new THREE.Vector3();
    this.wanderAt = 0;
    this.listenUntil = 0;
    this.detour = 0;
    this.detourDir = 1;
    this.walk = 0;
    this.stepAcc = 0;
    this.clickAt = 0;
    this.talkAt = 0;
    this.knowsHide = null; // the hiding place it saw you climb into
    this.perceiving = false;
    this.scene = scene;
    scene.add(this.m.root);
  }

  remove() { this.scene.remove(this.m.root); }

  moveToward(tx, tz, speed, dt, world) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return 0;
    let ang = Math.atan2(dx, dz);
    if (this.detour > 0) { ang += this.detourDir * Math.PI / 2; this.detour -= dt; }
    const step = Math.min(speed * dt, d);
    const bx = this.pos.x, bz = this.pos.z;
    const p = { x: bx + Math.sin(ang) * step, z: bz + Math.cos(ang) * step };
    world.resolve(p, 0.35);
    this.pos.x = p.x; this.pos.z = p.z;
    const moved = Math.hypot(p.x - bx, p.z - bz);
    if (this.detour <= 0 && moved < step * 0.3) { // stuck on something: slide around it
      this.detour = 0.7 + Math.random() * 0.6;
      this.detourDir = Math.random() < 0.5 ? 1 : -1;
    }
    this.turnTo(ang, dt * 8);
    return moved;
  }

  turnTo(ang, k) {
    const d = Math.atan2(Math.sin(ang - this.yaw), Math.cos(ang - this.yaw));
    this.yaw += d * Math.min(1, k);
  }

  // Can it sense the player right now? Used when you climb into a hiding place too.
  senses(ctx, dist) {
    const { player, world } = ctx;
    if (player.hidden) return false;
    const hears = dist < player.noise * (this.kind === 'manager' ? 1.4 : 1);
    if (this.kind === 'manager') return hears;
    const sees = dist < ctx.visionRange &&
      world.sightClear(this.pos.x, this.pos.z, player.pos.x, player.pos.z, player.crouch ? 0.85 : 1.4);
    return sees || hears;
  }

  // ctx: { dt, time, night, nightAge, player, world, sound, say, chaseSpeed, visionRange, onCatch, onFound }
  update(ctx) {
    const { dt, time, player, world } = ctx;
    const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const toPlayer = Math.atan2(dx, dz);
    const manager = this.kind === 'manager';
    let moved = 0;
    const wasChasing = this.state === 'chase';
    this.perceiving = false;

    if (!ctx.night) {
      // Open hours: clerks creep closer only while unseen, and never touch you.
      this.state = 'idle';
      this.knowsHide = null;
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      const facing = (-dx * fx + -dz * fz) / Math.max(dist, 0.001);
      const watched = !player.hidden && facing > 0.35 && dist < 40 &&
        world.sightClear(player.pos.x, player.pos.z, this.pos.x, this.pos.z);
      if (!watched && dist > 5) moved = this.moveToward(player.pos.x, player.pos.z, 2.2, dt, world);
      if (!watched || dist < 12) this.turnTo(toPlayer, dt * 3);
      if (watched && dist < 4 && time > this.talkAt) {
        this.talkAt = time + 25 + Math.random() * 20;
        ctx.say(CLERK_LINES[Math.floor(Math.random() * CLERK_LINES.length)]);
      }
    } else if (ctx.nightAge < 6) {
      // the store has just closed: they stand still and twitch, waking up
      this.state = 'idle';
      this.m.head.rotation.y = Math.sin(time * 31 + this.yaw * 5) * 0.4 * Math.random();
    } else {
      this.m.head.rotation.y *= 0.9;
      if (this.knowsHide) {
        // it saw you hide: walk straight to that wardrobe or bed
        this.state = 'chase';
        const h = this.knowsHide;
        moved = this.moveToward(h.x + h.fx * 0.9, h.z + h.fz * 0.9, ctx.chaseSpeed * 0.8, dt, world);
        if (Math.hypot(h.x + h.fx * 0.9 - this.pos.x, h.z + h.fz * 0.9 - this.pos.z) < 0.7) {
          if (player.hidden === h) ctx.onFound(this);
          this.knowsHide = null;
        }
      } else {
        this.perceiving = this.senses(ctx, dist);
        if (this.perceiving) {
          this.lastSeen = time;
          this.lastKnown.set(player.pos.x, 0, player.pos.z);
        }
        if (time - this.lastSeen < (manager ? 3 : 6)) {
          this.state = 'chase';
          const t = this.perceiving && !manager ? player.pos : this.lastKnown;
          moved = this.moveToward(t.x, t.z, manager ? ctx.chaseSpeed * 1.35 : ctx.chaseSpeed, dt, world);
          if (Math.hypot(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z) < 0.6 && !this.perceiving) {
            this.lastSeen = -99;
            this.listenUntil = time + 3;
          }
          if (!manager && this.perceiving && time > this.talkAt && dist < 14) {
            this.talkAt = time + 12 + Math.random() * 10;
            ctx.say(NIGHT_LINES[Math.floor(Math.random() * NIGHT_LINES.length)]);
          }
        } else if (time < this.listenUntil) {
          this.state = 'listen';
          this.m.head.rotation.z = Math.sin(time * 2) * 0.5;
        } else {
          this.state = 'wander';
          if (!this.target || time > this.wanderAt) {
            const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 14;
            this.target = new THREE.Vector3(player.pos.x + Math.sin(a) * r, 0, player.pos.z + Math.cos(a) * r);
            this.wanderAt = time + 5 + Math.random() * 5;
          }
          moved = this.moveToward(this.target.x, this.target.z, manager ? 1.3 : 1.5, dt, world);
        }
        if (dist < 0.85 && !player.hidden && (!manager || this.state === 'chase')) ctx.onCatch(this);
      }
    }

    this.animate(dt, time, moved);

    // sounds: footsteps, and the manager's clicking
    const rel = Math.atan2(Math.sin(toPlayer - player.yaw), Math.cos(toPlayer - player.yaw));
    const pan = Math.sin(-rel) * 0.8;
    this.stepAcc += moved;
    if (this.stepAcc > (manager ? 1.3 : 0.9) && dist < 28) {
      this.stepAcc = 0;
      ctx.sound.step(Math.max(0, 1 - dist / 28) * 0.5, pan, manager ? 0.35 : 0.55);
    }
    if (manager && ctx.night && time > this.clickAt && dist < 30) {
      this.clickAt = time + (this.state === 'chase' ? 0.25 : 0.7) + Math.random() * 0.3;
      ctx.sound.click(Math.max(0, 1 - dist / 30) * 0.35, pan);
    }
    return { chasing: this.state === 'chase', startedChase: !wasChasing && this.state === 'chase', dist };
  }

  animate(dt, time, moved) {
    const m = this.m;
    const chase = this.state === 'chase';
    this.walk += moved * (this.kind === 'manager' ? 2.4 : 3.2);
    const swing = moved > 0.001 ? Math.sin(this.walk) : 0;
    const amp = chase ? 0.7 : 0.4;
    m.legL.rotation.x = swing * amp;
    m.legR.rotation.x = -swing * amp;
    if (this.kind === 'manager') {
      // arms reach forward while it hunts
      const reach = chase ? -1.35 : 0;
      m.armL.rotation.x += (reach - swing * 0.2 - m.armL.rotation.x) * Math.min(1, dt * 5);
      m.armR.rotation.x += (reach + swing * 0.2 - m.armR.rotation.x) * Math.min(1, dt * 5);
    } else {
      m.armL.rotation.x = -swing * amp * 0.5;
      m.armR.rotation.x = swing * amp * 0.5;
    }
    const lean = chase ? 0.18 : 0;
    m.body.rotation.x += (lean - m.body.rotation.x) * Math.min(1, dt * 4);
    if (this.state !== 'listen')
      m.head.rotation.z = chase ? Math.sin(time * 9) * 0.25 : Math.sin(time * 0.7 + this.yaw) * 0.08;
    m.root.position.copy(this.pos);
    m.root.rotation.y = this.yaw;
  }
}
