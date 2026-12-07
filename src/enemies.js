// The things in the store.
//  clerk:     faceless, red uniform, a small painted smile. By day they creep
//             closer only while you are not looking. At night they hunt by
//             sight (they can't see behind them) and by sound, and stretch
//             their necks when they run.
//  manager:   from the second night. Blind, very fast, hunts only by sound.
//  mannequin: display figures. At night some of them move, but only while
//             nobody can see them. Keep a light on them.
//  regular:   customers who never left. They stand in the walkways at night
//             and never move. Keep your light on one too long and it screams,
//             and everything in the store comes to see.
import * as THREE from 'three';
import { makeClerk, makeManager, makeMannequin, makeRegular, animate, randomPose } from './models.js';

const CLERK_LINES = ['Can I help you find something?', 'We close soon.', 'Have you found everything you need?', 'Are you lost?'];
const NIGHT_LINES = ['The store is closed.', 'Let me help you.', 'Please follow me.', 'I see you.', 'There you are.'];

// Shared walking: follow an A* path when the way is not straight.
class Walker {
  constructor(scene, rig, x, z) {
    this.rig = rig;
    this.scene = scene;
    this.pos = new THREE.Vector3(x, 0, z);
    this.yaw = Math.random() * Math.PI * 2;
    this.path = null; this.pathIdx = 0; this.goal = null; this.replanAt = 0;
    this.stuck = 0;
    this.phase = 0;
    this.stepAcc = 0;
    rig.root.position.copy(this.pos);
    rig.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(rig.root);
  }

  remove() { this.scene.remove(this.rig.root); }

  turnTo(ang, k) {
    const d = Math.atan2(Math.sin(ang - this.yaw), Math.cos(ang - this.yaw));
    this.yaw += d * Math.min(1, k);
  }

  goTo(tx, tz, speed, ctx, urgent = false) {
    const { world, dt, time } = ctx;
    const nav = world.nav;
    let wx = tx, wz = tz;
    const direct = Math.hypot(tx - this.pos.x, tz - this.pos.z) < 24 && nav.lineClear(this.pos.x, this.pos.z, tx, tz);
    if (direct) this.path = null;
    else {
      const goalMoved = !this.goal || Math.hypot(this.goal.x - tx, this.goal.z - tz) > 1.5;
      if ((!this.path || goalMoved || time > this.replanAt || this.stuck > 0.6) && ctx.budget.n > 0) {
        ctx.budget.n--;
        this.path = nav.find(this.pos.x, this.pos.z, tx, tz);
        this.pathIdx = 0;
        this.goal = { x: tx, z: tz };
        this.replanAt = time + (urgent ? 0.7 : 2.5);
        this.stuck = 0;
      }
      if (this.path) {
        while (this.pathIdx < this.path.length - 1 &&
          Math.hypot(this.path[this.pathIdx].x - this.pos.x, this.path[this.pathIdx].z - this.pos.z) < 0.45) this.pathIdx++;
        // skip ahead when a later waypoint is already in a straight line
        if (this.pathIdx < this.path.length - 1 && nav.lineClear(this.pos.x, this.pos.z, this.path[this.pathIdx + 1].x, this.path[this.pathIdx + 1].z)) this.pathIdx++;
        wx = this.path[this.pathIdx].x; wz = this.path[this.pathIdx].z;
      }
    }
    const dx = wx - this.pos.x, dz = wz - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return 0;
    const step = Math.min(speed * dt, d);
    const bx = this.pos.x, bz = this.pos.z;
    const p = { x: bx + (dx / d) * step, z: bz + (dz / d) * step };
    world.resolve(p, 0.32);
    this.pos.x = p.x; this.pos.z = p.z;
    const moved = Math.hypot(p.x - bx, p.z - bz);
    this.stuck = moved < step * 0.3 ? this.stuck + dt : 0;
    if (moved > 0.0005) this.turnTo(Math.atan2(p.x - bx, p.z - bz), dt * 9);
    return moved;
  }

  footsteps(ctx, moved, stride, tone) {
    this.stepAcc += moved;
    if (this.stepAcc > stride) {
      this.stepAcc = 0;
      ctx.sound.step3d(this.pos.x, this.pos.z, tone, ctx.world.surfaceAt(this.pos.x, this.pos.z), this.occluded(ctx));
    }
  }

  occluded(ctx) {
    return !ctx.world.sightClear(ctx.player.pos.x, ctx.player.pos.z, this.pos.x, this.pos.z, 1.4);
  }
}

export class Staff extends Walker {
  constructor(scene, x, z, kind = 'clerk') {
    super(scene, kind === 'manager' ? makeManager() : makeClerk(), x, z);
    this.kind = kind;
    this.state = 'idle';
    this.lastSeen = -99;
    this.lastKnown = new THREE.Vector3();
    this.target = null; this.wanderAt = 0; this.listenUntil = 0;
    this.clickAt = 0; this.talkAt = 0; this.headSpinAt = 5 + Math.random() * 10;
    this.knowsHide = null;
    this.perceiving = false;
    this.heardId = 0;
    this.humming = false;
  }

  facing(px, pz) {
    const dx = px - this.pos.x, dz = pz - this.pos.z, d = Math.hypot(dx, dz) || 1;
    return (Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) / d;
  }

  // Can it sense the player right now?
  senses(ctx, dist) {
    const { player, world } = ctx;
    if (player.hidden) return false;
    const hears = dist < player.noise * (this.kind === 'manager' ? 1.4 : 1);
    if (this.kind === 'manager') return hears;
    const inView = dist < 3 || this.facing(player.pos.x, player.pos.z) > -0.25;
    const sees = inView && dist < ctx.visionRange &&
      world.sightClear(this.pos.x, this.pos.z, player.pos.x, player.pos.z, player.crouch ? 0.85 : 1.4);
    return sees || hears;
  }

  // Noises: thrown things, doors, eating. Returns a position to investigate.
  hearNoise(ctx) {
    let best = null;
    for (const n of ctx.noises) {
      if (n.id <= this.heardId) continue;
      const d = Math.hypot(n.x - this.pos.x, n.z - this.pos.z);
      if (d < n.r * (this.kind === 'manager' ? 1.4 : 1)) best = n;
    }
    if (ctx.noises.length) this.heardId = ctx.noises[ctx.noises.length - 1].id;
    return best;
  }

  update(ctx) {
    const { dt, time, player } = ctx;
    const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const toPlayer = Math.atan2(dx, dz);
    const manager = this.kind === 'manager';
    const wasChasing = this.state === 'chase';
    let moved = 0;
    let anim = { reach: 0, stretch: 0, lean: 0, run: 0, headTurn: 0, headTilt: 0 };
    this.perceiving = false;

    if (!ctx.night) {
      // Open hours: creep closer only while unseen; the head always follows you.
      this.state = 'idle';
      this.knowsHide = null;
      const watched = !player.hidden && ctx.canSee(this.pos, 1.8);
      if (!watched && dist > 5) { moved = this.goTo(player.pos.x, player.pos.z, 2.2, ctx); this.state = 'creep'; }
      const rel = Math.atan2(Math.sin(toPlayer - this.yaw), Math.cos(toPlayer - this.yaw));
      anim.headTurn = Math.max(-1.3, Math.min(1.3, rel));
      if (Math.abs(rel) > 1.2 && moved === 0) this.turnTo(toPlayer, dt * 1.5);
      anim.headTilt = Math.sin(time * 0.4 + this.yaw) * 0.15;
      if (watched && dist < 4 && time > this.talkAt) {
        this.talkAt = time + 25 + Math.random() * 20;
        ctx.say(CLERK_LINES[Math.floor(Math.random() * CLERK_LINES.length)], this);
      }
    } else if (ctx.nightAge < 6) {
      // just closed: they stand still and twitch, waking up
      this.state = 'idle';
      anim.headTurn = Math.sin(time * 31 + this.yaw * 5) * 0.5 * Math.random();
      anim.headTilt = Math.sin(time * 17) * 0.3;
    } else if (this.knowsHide) {
      // it saw you hide: straight to that wardrobe or bed
      this.state = 'chase';
      const h = this.knowsHide;
      const ex = h.x + h.fx * 1.0, ez = h.z + h.fz * 1.0;
      moved = this.goTo(ex, ez, ctx.chaseSpeed * 0.8, ctx, true);
      anim = { ...anim, reach: 0.6, stretch: 0.5, lean: 0.15, run: 0.5 };
      if (Math.hypot(ex - this.pos.x, ez - this.pos.z) < 0.8) {
        if (player.hidden === h) ctx.onFound(this, this.searching);
        else if (this.searching) { ctx.sound.creak3d(h.x, h.z, false); this.listenUntil = time + 2.5; }
        this.knowsHide = null;
        this.searching = false;
      }
    } else {
      this.perceiving = this.senses(ctx, dist);
      if (this.perceiving) { this.lastSeen = time; this.lastKnown.set(player.pos.x, 0, player.pos.z); }
      const noise = this.hearNoise(ctx);
      if (noise && !this.perceiving) { this.lastSeen = time; this.lastKnown.set(noise.x, 0, noise.z); }

      if (time - this.lastSeen < (manager ? 3.5 : 6)) {
        this.state = 'chase';
        const t = this.perceiving && !manager ? player.pos : this.lastKnown;
        moved = this.goTo(t.x, t.z, manager ? ctx.chaseSpeed * 1.35 : ctx.chaseSpeed, ctx, true);
        if (!this.perceiving && Math.hypot(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z) < 0.7) {
          this.lastSeen = -99;
          this.listenUntil = time + 3;
          // lost you: sometimes it checks the nearest hiding place
          if (!manager && Math.random() < 0.4) {
            let near = null, nd = 5;
            for (const h of ctx.world.hides(this.pos.x, this.pos.z)) {
              const d = Math.hypot(h.x - this.pos.x, h.z - this.pos.z);
              if (d < nd) { nd = d; near = h; }
            }
            if (near) { this.knowsHide = near; this.searching = true; }
          }
        }
        anim = manager
          ? { ...anim, reach: 1, stretch: 0.3, lean: 0.2, run: 0.6 }
          : { ...anim, reach: 1, stretch: 1, lean: 0.25, run: 1, headTilt: Math.sin(time * 9) * 0.3 };
        if (!manager && this.perceiving && time > this.talkAt && dist < 14) {
          this.talkAt = time + 12 + Math.random() * 10;
          ctx.say(NIGHT_LINES[Math.floor(Math.random() * NIGHT_LINES.length)], this);
        }
      } else if (time < this.listenUntil) {
        this.state = 'listen';
        anim.headTilt = Math.sin(time * 2) * 0.6;
        anim.headTurn = Math.sin(time * 1.3) * 1.2;
      } else {
        this.state = 'wander';
        if (!this.target || time > this.wanderAt) {
          const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 14;
          this.target = new THREE.Vector3(player.pos.x + Math.sin(a) * r, 0, player.pos.z + Math.cos(a) * r);
          this.wanderAt = time + 5 + Math.random() * 5;
        }
        moved = this.goTo(this.target.x, this.target.z, manager ? 1.3 : 1.5, ctx);
        if (manager && time > this.headSpinAt) { // the head turns all the way round
          anim.headTurn = Math.PI;
          if (time > this.headSpinAt + 2.5) this.headSpinAt = time + 8 + Math.random() * 10;
        }
      }
      if (dist < 0.85 && !player.hidden && (!manager || this.state === 'chase')) ctx.onCatch(this);
    }

    this.phase += moved * (manager ? 2.2 : 3.0);
    animate(this.rig, { phase: this.phase, amt: moved > 0.0005 ? 1 : 0, dt, time, ...anim });
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;

    // sound
    if (dist < 32) this.footsteps(ctx, moved, manager ? 1.3 : 0.9, manager ? 0.35 : 0.55);
    if (manager && ctx.night && time > this.clickAt && dist < 30) {
      this.clickAt = time + (this.state === 'chase' ? 0.22 : 0.7) + Math.random() * 0.3;
      ctx.sound.click3d(this.pos.x, 2.6, this.pos.z, this.occluded(ctx));
    }
    return { chasing: this.state === 'chase', startedChase: !wasChasing && this.state === 'chase', dist };
  }
}

export class Mannequin extends Walker {
  constructor(scene, spot, rand) {
    super(scene, makeMannequin(rand), spot.x, spot.z);
    this.yaw = spot.yaw;
    randomPose(this.rig, rand);
    this.alive = false;
    this.seen = true;
    this.creakAt = 0;
    this.poseAt = 0;
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
  }

  update(ctx) {
    const { time, player } = ctx;
    if (!ctx.night || !this.alive || player.hidden || ctx.nightAge < 6) return;
    const dist = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    if (dist > 36) return;
    const seen = ctx.canSee(this.pos, 1.3);
    if (seen) {
      if (!this.seen) randomPose(this.rig); // caught mid-step: frozen in a new pose
      this.seen = true;
      return;
    }
    this.seen = false;
    const moved = this.goTo(player.pos.x, player.pos.z, 3.8, ctx, true);
    // stop-motion: the pose only changes in jerks
    this.phase += moved * 3;
    if (time > this.poseAt) {
      this.poseAt = time + 0.12;
      animate(this.rig, { phase: this.phase, amt: 1, dt: 1, time, reach: 0.8, lean: 0.15, headTilt: 0.4 });
      this.rig.root.position.copy(this.pos);
      this.rig.root.rotation.y = this.yaw;
    }
    if (time > this.creakAt && dist < 25) {
      this.creakAt = time + 0.4 + Math.random() * 0.7;
      ctx.sound.creak3d(this.pos.x, this.pos.z, this.occluded(ctx));
    }
    if (dist < 0.8) ctx.onCatch(this);
  }
}

export class Regular extends Walker {
  constructor(scene, x, z, rand = Math.random) {
    super(scene, makeRegular(rand), x, z);
    this.kind = 'regular';
    this.stare = 0;
    this.screamT = -1;
    this.gone = false;
    this.headTurn = 0;
    animate(this.rig, { amt: 0, dt: 1, headTilt: 0.55 });
    for (const a of this.rig.arms) { a.shoulder.rotation.x = 0.05; a.elbow.rotation.x = -0.1; }
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
  }

  // ctx.inBeam(pos): is the flashlight on this point right now?
  update(ctx) {
    const { dt, player } = ctx;
    const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (this.screamT >= 0) {
      this.screamT += dt;
      // shaking, mouth open, then it is not there any more
      this.rig.root.position.set(this.pos.x + (Math.random() - 0.5) * 0.03, 0, this.pos.z + (Math.random() - 0.5) * 0.03);
      this.rig.head.rotation.x = -0.5;
      this.rig.neck.scale.y = 1 + Math.min(1, this.screamT) * 1.6;
      if (this.screamT > 2.4) this.gone = true;
      return { dist, screaming: true };
    }
    const lit = ctx.inBeam(this.pos, 1.5) && dist < 16;
    this.stare = lit ? this.stare + dt : Math.max(0, this.stare - dt * 0.35);
    // it notices: the head comes up and round to face you
    const want = Math.atan2(dx, dz);
    const rel = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    const k = Math.min(1, this.stare / 1.3);
    this.headTurn += (Math.max(-1.3, Math.min(1.3, rel)) * k - this.headTurn) * Math.min(1, dt * 3);
    this.rig.neck.rotation.y = this.headTurn;
    this.rig.neck.rotation.x = 0.55 * (1 - k);
    if (this.stare > 1.5) {
      this.screamT = 0;
      ctx.sound.scream3d(this.pos.x, this.pos.z);
      ctx.noise(this.pos.x, this.pos.z, 38);
      return { dist, screamed: true };
    }
    return { dist };
  }
}
