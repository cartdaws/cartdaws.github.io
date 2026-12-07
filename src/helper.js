// The wind-up helper: a little tin toy that toddles round town after things lying about,
// and pops them in the donation box by the front door.
import * as THREE from 'three';
import * as E from './econ.js';

const HOME = [1.85, 1.95]; // just in front of the donation box
const BOX_TOP = new THREE.Vector3(1.85, 0.85, 1.05);

export class Helper {
  // G: { world(), s(), deposit(kinds), near(x, z) }
  constructor(G) { this.G = G; this.reset(); }
  reset() {
    this.x = HOME[0] + 0.7; this.z = HOME[1] + 0.3; this.yaw = Math.PI; this.cur = 0; this.speed = 0;
    this.carry = []; this.state = 'rest'; this.wait = 1.5; this.target = null; this.boost = 0; this.hop = 0; this.hv = 0;
    this.field = null; this.fieldKey = ''; this.aim = null; this.aimT = 0; this.stuck = 0; this.skip = new Set();
  }
  get on() { return E.stat(this.G.s(), 'helper') > 0; }
  // give the key a few turns: it hurries for a while
  wind() { this.boost = 25; this.hv = 2.2; if (this.state === 'rest') this.wait = 0; }
  update(dt) {
    const w = this.G.world(), s = this.G.s();
    if (!this.on) { w.drawHelper(null, dt); return; }
    this.boost = Math.max(0, this.boost - dt);
    this.hv -= 9.8 * dt; this.hop = Math.max(0, this.hop + this.hv * dt); if (this.hop <= 0) this.hv = Math.max(0, this.hv);
    const sp = 1.15 * E.stat(s, 'helpSpeed') * (this.boost > 0 ? 1.9 : 1);
    const x0 = this.x, z0 = this.z;
    if (this.wait > 0) { this.wait -= dt; this.cur = 0; }
    else if (this.state === 'seek') {
      if (!this.target || !w.items.includes(this.target)) { this.target = this.pick(w); this.field = null; this.stuck = 0; }
      if (!this.target) { this.state = this.carry.length ? 'return' : 'home'; }
      else {
        const d = this.walk(w, this.target.x, this.target.z, dt, sp);
        if (d < 0.5) this.grab(w, this.target);
        else if (this.stuck > 2.5) { this.skip.add(this.target); this.target = null; }
      }
    } else if (this.state === 'return' || this.state === 'home') {
      const d = this.walk(w, HOME[0], HOME[1], dt, sp);
      if (d < 0.3) {
        this.yaw += (Math.atan2(BOX_TOP.x - this.x, BOX_TOP.z - this.z) - this.yaw) * 0.5;
        if (this.carry.length) this.drop(w, s);
        this.state = 'rest'; this.wait = this.boost > 0 ? 0.6 : 2.2; this.skip.clear();
      }
    } else if (s.box.length < 40) this.state = 'seek';
    else this.wait = 4;
    this.speed = Math.hypot(this.x - x0, this.z - z0) / Math.max(dt, 1e-4);
    w.drawHelper(this, dt);
  }
  // the nearest thing lying about that you aren't about to pick up yourself
  pick(w) {
    const p = w.player; let best = null, bd = 1e9;
    for (const it of w.items) {
      if (this.skip.has(it) || Math.hypot(it.x - HOME[0], it.z - HOME[1]) > 34 || Math.hypot(it.x - p.x, it.z - p.z) < 3) continue;
      const d = Math.hypot(it.x - this.x, it.z - this.z); if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
  grab(w, it) {
    w.items.splice(w.items.indexOf(it), 1);
    const to = w.helperHand(new THREE.Vector3());
    w.fly(it.m, it.m.position.clone(), to, 0.3, null, 0.6);
    w.burst(it.x, it.y + 0.3, it.z, it.kind.startsWith('g') ? 0xffd040 : 0xffe080, 6, 1.2);
    this.carry.push(it.kind); this.target = null; this.hv = 1.6; this.wait = 0.35;
    if (this.carry.length >= E.helperBag(this.G.s())) this.state = 'return';
    if (this.G.near(this.x, this.z) < 10) this.G.sound?.('pick', this.carry.length);
  }
  drop(w, s) {
    const n = Math.min(this.carry.length, 40 - s.box.length), got = this.carry.splice(0, this.carry.length).slice(0, n);
    const from = w.helperHand(new THREE.Vector3());
    got.forEach((k, i) => w.fly(k, from.clone(), BOX_TOP.clone(), 0.32, () => { if (i === got.length - 1) w.squash(w.donation, 0.12); }, 0.7, i * 0.09));
    this.hv = 2;
    this.G.deposit(got);
  }
  // straight there if the way is clear, else downhill along a walking field
  clear(w, x, z) { const d = Math.hypot(x - this.x, z - this.z), n = Math.ceil(d / 0.3); for (let k = 1; k <= n; k++) if (!w.free(this.x + (x - this.x) * k / n, this.z + (z - this.z) * k / n, 0.18)) return false; return true; }
  walk(w, x, z, dt, sp) {
    const d = Math.hypot(x - this.x, z - this.z);
    if (d < 0.05) return d;
    let tx = x, tz = z;
    if (d > 1 && !this.clear(w, x, z)) {
      const key = Math.round(x * 2) + ',' + Math.round(z * 2);
      if (this.fieldKey !== key || !this.field) { this.field = w.bfs([[x, z]]); this.fieldKey = key; this.aim = null; }
      this.aimT -= dt;
      if (!this.aim || this.aimT <= 0 || Math.hypot(this.aim[0] - this.x, this.aim[1] - this.z) < 0.3) {
        this.aimT = 0.3;
        const st = w.downhill(this.field, this.x, this.z);
        if (st.next) {
          let [ax, az] = st.next, cx = ax, cz = az;
          for (let k = 0; k < 6; k++) { const q = w.downhill(this.field, cx, cz); if (!q.next || q.here === 0) break; [cx, cz] = q.next; if (this.clear(w, cx, cz)) { ax = cx; az = cz; } else break; }
          this.aim = [ax, az];
        } else this.aim = [x, z];
      }
      [tx, tz] = this.aim;
    } else this.aim = null;
    const dx = tx - this.x, dz = tz - this.z, dd = Math.hypot(dx, dz) || 1;
    const want = d < 0.6 ? Math.max(0.35, sp * d / 0.6) : sp;
    this.cur += (want - this.cur) * Math.min(1, dt * 4);
    const st = Math.min(this.cur * dt, dd), nx = this.x + dx / dd * st, nz = this.z + dz / dd * st;
    const ox = this.x, oz = this.z;
    if (w.free(nx, nz, 0.15) || !w.free(this.x, this.z, 0.15)) { this.x = nx; this.z = nz; } else if (w.free(nx, this.z, 0.15)) this.x = nx; else if (w.free(this.x, nz, 0.15)) this.z = nz;
    if (Math.hypot(this.x - ox, this.z - oz) < st * 0.3) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    let a = Math.atan2(dx, dz) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); this.yaw += a * Math.min(1, dt * 8);
    return d;
  }
}
