// The town: who lives here, what they get up to all day, and how they feel about the clinic.
import { NAMES, rng } from './people.js';
import * as C from './chatter.js';
import { fill, rand } from './story.js';

export const RES_N = 16;
const shuffle = (a, r = Math.random) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const chance = (p) => Math.random() < p;
// how much of the town is out and about, by the hour
const DAY = [0.12, 0.08, 0.06, 0.06, 0.06, 0.12, 0.3, 0.5, 0.62, 0.7, 0.75, 0.8, 0.85, 0.8, 0.75, 0.75, 0.75, 0.7, 0.62, 0.55, 0.45, 0.35, 0.25, 0.16];

// everyone who lives in a town: four to a house, each with a friend somewhere else on the street
export function newRoster(town) {
  const r = rng(Math.floor(Math.random() * 1e6) + town * 977);
  const names = shuffle([...NAMES], r).slice(0, RES_N), bios = shuffle(C.BIOS.map((_, i) => i), r).slice(0, RES_N);
  const order = shuffle([...Array(RES_N).keys()], r), fr = [];
  for (let k = 0; k < RES_N; k += 2) { fr[order[k]] = order[k + 1]; fr[order[k + 1]] = order[k]; }
  return names.map((n, i) => ({ n, seed: 1 + Math.floor(r() * 1e6), home: i % 4, bio: bios[i], fr: fr[i], st: 'ok', notes: [], met: 0, gift: 0, jog: r() < 0.2, work: r() < 0.35, play: r() < 0.55 }));
}

export class Town {
  constructor(G) { this.G = G; this.reset(); }
  reset() {
    this.away = new Map(); this.road = new Set(); this.chats = []; this.popT = 0.5; this.ambT = 3; this.donT = 30; this.flyT = 8; this.witT = 0;
    this.doorT = [0, 0, 0, 0]; this.homeSig = ''; this.waitT = 6; this.folT = 12; this._spots = null;
  }
  get s() { return this.G.s; }
  get w() { return this.G.world; }
  R(p) { return p && p.rid >= 0 ? this.s.res[p.rid] : null; }
  instance(rid) { return this.G.people().find((p) => p.rid === rid && !p.gone); }
  out() { return this.G.people().filter((p) => p.rid >= 0 && p.state === 'life' && !p.gone); }
  life() { return this.G.people().filter((p) => p.state === 'life' && !p.gone); }
  // words, with the blanks filled in
  words(t, v = {}) {
    const res = this.s.res, others = res.filter((r) => r.st === 'ok');
    const any = (a) => (a.length ? pick(a).n : 'someone');
    const h = Math.floor(this.G.hour() + 23) % 24, h12 = h % 12 || 12;
    const vars = { x: any(others), pale: any(res.filter((r) => r.st === 'pale')), missing: any(res.filter((r) => r.st === 'missing')), n: String(res.filter((r) => r.st === 'missing').length + (this.s.lost || 0)), time: `${h12} o'clock`, day: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()], ...v };
    return fill(t.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m)), { town: this.G.townName() });
  }
  say(p, t, kind = '', v = {}) { if (!p || p.gone) return; const text = this.words(t, { a: p.name, ...v }); p.say(Math.min(3.2, 0.5 + text.length * 0.045)); this.G.say(p, text, kind); }
  note(rid, kind, v = {}) {
    const r = this.s.res[rid]; if (!r) return;
    const pool = C.NOTES[kind]; let t = Array.isArray(pool[0]) ? pick(pool[Math.min(pool.length, this.s.act) - 1]) : pick(pool);
    t = this.words(t, v); r.notes.push(t); if (r.notes.length > 6) r.notes.shift();
  }
  partOfDay() { const h = this.G.hour(); return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : h >= 17 && h < 22 ? 'evening' : 'night'; }

  // ---------------------------------------------- places to be
  spots() {
    if (this._spots) return this._spots;
    const w = this.w, out = [];
    for (let x = -27; x <= 27; x += 4.5) out.push([x, 6.6], [x + 2, 7.4], [x, 12.7], [x + 2, 13.4]);
    out.push([-24, 3], [-14, 3.4], [-6, 3.8], [6, 3.6], [10, 2.6], [16.5, 1.8], [23, 6], [-26, 0.5], [-11, 1], [4, 18], [-4, 22], [4, 28], [-5, 32]);
    return (this._spots = out.filter(([x, z]) => w.free(x, z, 0.45)));
  }
  doorOf(r) { const H = this.w.houses[r.home]; return { H, step: [H.x, H.z - 3 + 0.22], front: [H.x, H.z - 3 - 0.5] }; }
  openDoor(home) { this.doorT[home] = 1.6; }

  // ---------------------------------------------- coming and going
  comeOut(rid, fromRoad = false) {
    const r = this.s.res[rid];
    if (fromRoad) {
      const p = this.G.add({ rid, name: r.n, seed: r.seed, x: (Math.random() - 0.5) * 2, z: 43.6, look: r.st === 'pale' ? 'pale' : 'alive', yaw: Math.PI });
      p.state = 'life'; p.outT = 0; p.outFor = 30; p.kit = 'bag';
      this.goHome(p, 'bag');
      return p;
    }
    const { H, step, front } = this.doorOf(r);
    const p = this.G.add({ rid, name: r.n, seed: r.seed, x: step[0], z: step[1], look: r.st === 'pale' ? 'pale' : 'alive', yaw: Math.PI });
    p.state = 'life'; p.outT = 0; p.outFor = 140 + Math.random() * 260;
    p.kit = r.st === 'pale' ? null : pick([null, null, 'bag', 'cup', 'phone', 'paper', null, 'bag']);
    this.openDoor(r.home); this.G.sound('door', p);
    p.plan = [{ type: 'stand', dur: 0.7 }, { type: 'walk', to: [front[0] + (Math.random() - 0.5) * 0.6, front[1] - 0.6], prop: p.kit }];
    void H;
    return p;
  }
  goHome(p, prop) {
    const r = this.R(p); if (!r) return;
    const { H, step, front } = this.doorOf(r);
    p.task = null; p.going = true;
    p.plan = [
      { type: 'walk', to: front, key: 'door' + r.home, run: !!p.scared, prop: prop !== undefined ? prop : p.prop },
      { type: 'stand', dur: 0.45, face: [H.x, H.z], done: () => { this.openDoor(r.home); this.G.sound('door', p); } },
      { type: 'do', fn: (q, dt) => { q.faceTo(H.x, H.z, dt); q.z += dt * 1.2; q.moving = true; q.cur = 1; return q.z > step[1] + 0.12; } },
      { type: 'vanish' },
    ];
    this.away.set(p.rid, this.G.now() + 50 + Math.random() * 160 * (p.scared ? 3 : 1));
  }
  leaveTown(p) {
    p.task = null; p.going = true;
    p.plan = [{ type: 'walk', to: [0.6, 44.2], key: 'exit', prop: 'case', slow: p.pale }, { type: 'vanish' }];
    if (p.rid >= 0) { this.away.set(p.rid, this.G.now() + 180 + Math.random() * 240); this.road.add(p.rid); }
  }
  population() {
    const s = this.s, res = s.res, act = s.act, will = this.G.willing(), now = this.G.now();
    const f = act === 1 ? 1 : act === 2 ? 0.85 * (0.6 + 0.4 * will) : 0.25 + 0.45 * will;
    const ok = res.map((_, i) => i).filter((i) => res[i].st === 'ok');
    const out = this.out().filter((p) => !p.pale && res[p.rid]?.st === 'ok' && !p.going);
    const want = Math.max(Math.min(ok.length, act >= 3 ? 2 : 3), Math.round(ok.length * DAY[Math.floor(this.G.hour()) % 24] * f));
    if (out.length < want) {
      const cand = ok.filter((i) => !this.instance(i) && (this.away.get(i) || 0) <= now);
      if (cand.length) { const i = pick(cand); this.comeOut(i, this.road.delete(i)); }
    } else if (out.length > want + 1) {
      const p = out.find((q) => !q.chat && !q.seated && this.far(q, 14));
      if (p) this.goHome(p);
    }
    // the ones who've been to the clinic drift about too, a few at a time
    const pale = res.map((_, i) => i).filter((i) => res[i].st === 'pale');
    const paleOut = this.out().filter((p) => p.pale && !p.going).length;
    if (paleOut < Math.min(pale.length, act >= 3 ? 6 : 4)) {
      const cand = pale.filter((i) => !this.instance(i) && (this.away.get(i) || 0) <= now);
      if (cand.length) this.comeOut(pick(cand));
    }
  }
  far(p, d) { const pl = this.w.player; return Math.hypot(p.x - pl.x, p.z - pl.z) > d; }

  // ---------------------------------------------- what to do next
  plan(p) {
    const r = this.R(p), act = this.s.act;
    if (!r) { this.leaveTown(p); return; } // visitors go home the way they came
    if (p.outT > p.outFor) { this.goHome(p); return; }
    if (r.st === 'pale') { this.palePlan(p, r); return; }
    const hr = this.G.hour(), night = hr >= 22 || hr < 6, missing = this.s.res.filter((q) => q.st === 'missing');
    const friend = this.s.res[r.fr], friendOut = friend && this.instance(r.fr);
    const opts = [
      [3, () => this.stroll(p)],
      [act >= 3 ? 1 : 2.2, () => this.bench(p)],
      [act === 1 ? 1.4 : 0.8, () => this.flowerBed(p)],
      [r.play && act <= 2 ? 1.2 : 0, () => this.swing(p)],
      [act <= 2 ? 1.2 : 0.3, () => this.chores(p, r)],
      [act <= 2 && this.G.boxOpen() && this.donT <= 0 ? 2 : 0, () => this.donate(p)],
      [act === 1 ? 1 : act === 2 ? 0.7 : 0.4, () => this.peek(p)],
      [r.work && (hr >= 7 && hr < 10 ? 3 : 0.4), () => this.leaveTown(p)],
      [r.jog && act <= 2 && !night ? 2.5 : 0, () => this.jog(p)],
      [act >= 3 ? 2 : 0.6, () => this.goHome(p)],
      [friend?.st === 'pale' && friendOut && act >= 2 ? 3 : 0, () => this.startChat(p, friendOut, C.TALKS.console)],
      [friend?.st === 'missing' ? 4 : 0, () => this.search(p, friend)],
      [this.needsFlyer() && this.flyerSpot() !== null ? 2 : 0, () => this.flyer(p, this.needsFlyer())],
      [missing.length && act >= 3 && (night || hr >= 18) && this.vigilSpot() ? 3 : 0, () => this.vigil(p)],
    ];
    let tot = 0; for (const [wt] of opts) tot += wt;
    let x = Math.random() * tot;
    for (const [wt, fn] of opts) { if ((x -= wt) <= 0) { fn(); break; } }
    if (!p.plan.length && !p.task) this.stroll(p);
  }
  // little things to do in between
  fidget(p) {
    if (p.prop === 'phone') return { type: 'stand', dur: 4 + Math.random() * 4, gest: 'phone' };
    if (p.prop === 'cup') return { type: 'stand', dur: 4, gest: 'drink' };
    return pick([
      { type: 'stand', dur: 2.6, gest: 'watch' }, { type: 'stand', dur: 3, gest: 'stretch' }, { type: 'stand', dur: 2.2, gest: 'scratch' },
      { type: 'crouch', dur: 3, gest: 'tie' }, { type: 'stand', dur: 3.5 }, { type: 'stand', dur: 3, gest: 'think' },
    ]);
  }
  stroll(p) {
    const S = this.spots(), n = 2 + Math.floor(Math.random() * 2);
    let cx = p.x, cz = p.z;
    for (let k = 0; k < n; k++) {
      // mostly keep to this side of the road
      const side = cz > 10 ? 1 : -1, same = S.filter(([, z]) => (z > 10 ? 1 : -1) === side);
      const [x, z] = chance(0.75) && same.length ? pick(same) : pick(S);
      const tx = x + (Math.random() - 0.5) * 1.2, tz = z + (Math.random() - 0.5) * 0.5;
      this.cross(p, cx, cz, tx, tz);
      p.plan.push({ type: 'walk', to: [tx, tz], prop: p.kit });
      cx = tx; cz = tz;
      if (chance(0.35)) p.plan.push(this.fidget(p));
    }
  }
  // crossing the road: walk to the kerb, then straight over
  cross(p, x0, z0, x1, z1) {
    const a = z0 > 12 ? 1 : z0 < 8 ? -1 : 0, b = z1 > 12 ? 1 : z1 < 8 ? -1 : 0;
    if (!a || !b || a === b || Math.abs(x0) > 28) return;
    const x = Math.max(-28, Math.min(28, x0 + (x1 - x0) * 0.3 + (Math.random() - 0.5) * 2));
    p.plan.push({ type: 'walk', to: [x, a > 0 ? 12.5 : 7.5], prop: p.kit }, { type: 'walk', to: [x, a > 0 ? 7.5 : 12.5], prop: p.kit });
  }
  bench(p) {
    const seats = this.w.benches.flatMap((b) => b.seats).filter((st) => !st.taken);
    if (!seats.length) return this.stroll(p);
    const st = pick(seats), prop = p.kit || (chance(0.4) ? 'news' : null);
    const gest = this.s.act >= 3 && chance(0.3) ? 'sob' : prop === 'cup' ? 'drink' : prop === 'news' || prop === 'phone' ? null : pick([null, 'cross', 'think', null]);
    p.plan.push({ type: 'walk', to: [st.front.x, st.front.z], prop: p.kit }, { type: 'sit', seat: st, dur: 16 + Math.random() * 26, prop, gest });
  }
  flowerBed(p) {
    const a = Math.random() * Math.PI * 2, cx = -19, cz = 2.2, x = cx + Math.cos(a) * 1.7, z = cz + Math.sin(a) * 1.7 * (Math.sin(a) > 0.5 ? 0.7 : 1);
    if (!this.w.bloom) return this.stroll(p);
    p.plan.push({ type: 'walk', to: [x, z], prop: p.kit });
    if (this.s.act >= 3) p.plan.push({ type: 'stand', dur: 3, face: [cx, cz], gest: 'shake' });
    else p.plan.push(pick([{ type: 'stand', dur: 3, face: [cx, cz], gest: 'point' }, { type: 'crouch', dur: 3.5, face: [cx, cz], gest: 'pat' }, { type: 'stand', dur: 2.5, face: [cx, cz], gest: 'clap' }]));
  }
  swing(p) {
    const sw = this.w.swings.find((q) => !q.userData.rider);
    if (!sw) return this.stroll(p);
    const x = 20 + sw.position.x;
    p.plan.push({ type: 'walk', to: [x, 4.7], prop: null }, { type: 'swing', sw, dur: 12 + Math.random() * 16 });
  }
  chores(p, r) {
    const { H } = this.doorOf(r);
    if (chance(0.5)) {
      const s = chance(0.5) ? -1 : 1;
      p.plan.push({ type: 'walk', to: [H.x + s * 2.2, H.z - 3 - 1.45], prop: 'can' }, { type: 'stand', dur: 9 + Math.random() * 8, face: [H.x + s * 2.2, H.z], gest: 'water' }, { type: 'stand', dur: 0.1, prop: p.kit });
    } else {
      p.plan.push({ type: 'walk', to: [H.x - 0.2, H.z - 3 - 1.4], prop: 'broom' });
      for (let k = 0; k < 3; k++) p.plan.push({ type: 'stand', dur: 3.5, gest: 'sweep', face: [H.x + (k % 2 ? 2 : -2), H.z - 4.4] }, { type: 'walk', to: [H.x + (k % 2 ? 0.25 : -0.25), H.z - 3 - 1.1 - k * 0.3], prop: 'broom' });
      p.plan.push({ type: 'stand', dur: 0.1, prop: p.kit });
    }
  }
  donate(p) {
    this.donT = 50 + Math.random() * 40;
    p.plan.push({ type: 'walk', to: [1.85, 1.85], prop: 'bag' }, { type: 'crouch', dur: 1.6, face: [1.85, 1.05], done: () => { this.G.donate(p); this.say(p, pick(C.DONATE[Math.min(2, this.s.act - 1)])); } }, { type: 'stand', dur: 0.1, prop: p.kit });
  }
  peek(p) {
    const [x, z] = pick([[-3.4, 3.4], [3.6, 3.7], [-2.4, 5.2], [2.6, 5.4]]), act = this.s.act;
    p.plan.push({ type: 'walk', to: [x, z], prop: p.kit });
    if (act === 1) p.plan.push({ type: 'stand', dur: 2.5, face: [0, 0], gest: 'point', done: () => { if (!this.far(p, 9)) this.say(p, pick(['"Is that the new clinic?"', '"Ooh, it\'s ever so smart."', '"Bright Side Clinic! What a lovely name."'])); } });
    else if (act === 2) p.plan.push({ type: 'stand', dur: 4, face: [0, 0], gest: 'think' });
    else p.plan.push({ type: 'stand', dur: 2, face: [0, 0], gest: 'cower' }, { type: 'walk', to: pick(this.spots()), run: true });
  }
  jog(p) {
    const loop = [[-27, 6.8], [27, 6.8], [27, 13.2], [-27, 13.2]];
    let k = loop.reduce((b, pt, i) => (Math.hypot(pt[0] - p.x, pt[1] - p.z) < Math.hypot(loop[b][0] - p.x, loop[b][1] - p.z) ? i : b), 0);
    p.hold(null); p.kit = null;
    for (let n = 0; n < 5; n++) { p.plan.push({ type: 'walk', to: loop[k], run: true }); k = (k + 1) % 4; }
    p.plan.push({ type: 'stand', dur: 3, gest: 'stretch' });
  }
  search(p, friend) {
    const S = this.spots();
    for (let k = 0; k < 3; k++) {
      p.plan.push({ type: 'walk', to: pick(S) });
      p.plan.push({ type: 'stand', dur: 3.2, gest: 'call', done: () => this.say(p, pick(C.CALLING(friend.n)), 'shout') });
    }
    if (chance(0.3)) this.note(p.rid, 'friend', { x: friend.n });
  }
  flyerSpot() {
    const have = this.s.flyers || {};
    const free = this.w.lamps.map((_, i) => i).filter((i) => !have[i] && (this.w.lamps[i].busy || 0) < this.G.now());
    return free.length ? free[Math.floor(Math.random() * free.length)] : null;
  }
  flyer(p, who) {
    const i = this.flyerSpot(); if (i === null) return this.stroll(p);
    // (from the pavement side, where the poster faces)
    const L = this.w.lamps[i], lx = L.lp.position.x, lz = L.lp.position.z, sz = lz > 10 ? lz + 0.55 : lz - 0.55;
    L.busy = this.G.now() + 40;
    p.plan.push({ type: 'walk', to: [lx, sz], prop: 'flyers' }, { type: 'stand', dur: 2.6, face: [lx, lz], gest: 'pin', done: () => { L.busy = 0; if (Object.values(this.s.flyers).filter((x) => x === who.n).length < 2) this.G.pinFlyer(i, who.n); } }, { type: 'stand', dur: 0.1, prop: null });
  }
  // the missing person with the fewest posters up (two each is plenty)
  needsFlyer() {
    if (this.s.act < 3) return null;
    const up = Object.values(this.s.flyers || {}), count = (n) => up.filter((x) => x === n).length;
    const m = this.s.res.filter((r) => r.st === 'missing' && count(r.n) < 2).sort((a, b) => count(a.n) - count(b.n));
    return m[0] || null;
  }
  vigilSpot() { const f = this.s.flyers || {}; const ks = Object.keys(f); return ks.length ? +pick(ks) : null; }
  vigil(p) {
    const i = this.vigilSpot(); if (i === null) return this.stroll(p);
    const L = this.w.lamps[i], lx = L.lp.position.x, lz = L.lp.position.z, sz = lz > 10 ? lz + 0.9 : lz - 0.9;
    const a = Math.random() * Math.PI;
    p.plan.push({ type: 'walk', to: [lx + Math.cos(a) * 0.9, sz + Math.sin(a) * 0.3 * Math.sign(sz - lz)], prop: 'candle' }, { type: 'stand', dur: 25 + Math.random() * 30, face: [lx, lz], gest: 'bow', prop: 'candle' }, { type: 'stand', dur: 0.1, prop: null });
  }
  palePlan(p, r) {
    const act = this.s.act, { front } = this.doorOf(r);
    p.hold(null); p.kit = null;
    const o = [
      [3, () => { const x = -6 + Math.random() * 12, z = 4.4 + Math.random() * 1.6; p.plan.push({ type: 'walk', to: [x, z], slow: true }, { type: 'stand', dur: 25 + Math.random() * 30, face: [0, -2], gest: 'stare' }); }],
      [2, () => p.plan.push({ type: 'walk', to: [front[0], front[1] - 0.4], slow: true }, { type: 'stand', dur: 30, face: [front[0], front[1] - 5], gest: 'stare' })],
      [1.5, () => { const st = this.w.benches.flatMap((b) => b.seats).find((q) => !q.taken); if (st) p.plan.push({ type: 'walk', to: [st.front.x, st.front.z], slow: true }, { type: 'sit', seat: st, dur: 40, gest: 'stare' }); }],
      [act >= 3 ? 2 : 0, () => p.plan.push({ type: 'do', fn: (q, dt, k) => { const pl = this.w.player, d = Math.hypot(pl.x - q.x, pl.z - q.z); q.lookAt = { x: pl.x, y: pl.y + 1.6, z: pl.z }; if (d > 7 && !this.w.inside(pl.x, pl.z)) { q.walkTo(pl.x, pl.z, dt, q.speed * 0.6, this.G.ctx()); q.moving = true; } else q.faceTo(pl.x, pl.z, dt); return k.t > 25; } })],
      [1, () => this.goHome(p)],
    ];
    let tot = 0; for (const [wt] of o) tot += wt; let x = Math.random() * tot;
    for (const [wt, fn] of o) if ((x -= wt) <= 0) { fn(); break; }
    if (!p.plan.length && !p.task) p.plan.push({ type: 'stand', dur: 10, gest: 'stare' });
  }

  // ---------------------------------------------- talking to each other
  startChat(a, b, script) {
    if (!a || !b || a === b || a.chat || b.chat || b.state !== 'life' || b.going || a.going) return false;
    const act = this.s.act;
    if (!script) {
      const pool = C.TALKS[act].filter((L) => typeof L[L.length - 1] !== 'string' || (L[L.length - 1] === 'pale' ? this.s.res.some((r) => r.st === 'pale') : this.s.res.some((r) => r.st === 'missing')));
      script = pick(pool);
    }
    const lines = script.filter((l) => Array.isArray(l));
    const chat = { a, b, lines, i: 0, t: 0.6, on: false, v: { a: a.name, b: b.name } };
    a.chat = b.chat = chat;
    // the first one walks over; the second waits for them
    const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || 1;
    const mx = b.x + dx / d * 1.15, mz = b.z + dz / d * 1.15;
    const begin = () => { if (chat.dead) return; chat.on = true; a.task = { type: 'talk', with: b, dur: 60, t: 0 }; b.task = { type: 'talk', with: a, dur: 60, t: 0 }; a.plan = []; b.plan = []; };
    a.task = null; b.task = null; a.plan = [{ type: 'walk', to: [mx, mz], limit: 25, done: begin }]; b.plan = [{ type: 'stand', dur: 25, face: a }];
    this.chats.push(chat);
    return true;
  }
  endChat(c, wave = true) {
    c.dead = true;
    for (const p of [c.a, c.b]) { if (p.chat === c) p.chat = null; if (p.task?.type === 'talk') p.task.stop = true; if (p.task?.type === 'stand' && p.task.face === c.a) p.task = null; if (wave && !p.gone && p.state === 'life' && !p.pale && this.s.act < 3) p.gesture('wave', 1.1); }
  }
  runChats(dt) {
    for (const c of this.chats) {
      const { a, b } = c;
      if (a.gone || b.gone || a.state !== 'life' || b.state !== 'life' || a.chat !== c || b.chat !== c) { this.endChat(c, false); continue; }
      if (!c.on) { if ((c.wait = (c.wait || 0) + dt) > 30) this.endChat(c, false); continue; }
      if ((c.t -= dt) > 0) continue;
      if (c.i >= c.lines.length) { this.endChat(c); continue; }
      const [who, text, g] = c.lines[c.i++], sp = who ? b : a, li = who ? a : b;
      const words = this.words(text, { ...c.v, a: sp.name, b: li.name });
      sp.say(Math.min(3.2, 0.5 + words.length * 0.045)); this.G.say(sp, words, this.s.act >= 3 ? 'whisper' : sp.pale ? 'pale' : '');
      if (g) sp.gesture(g, Math.max(1.8, words.length * 0.05));
      if (chance(0.5)) li.gesture(pick(['nod', 'nod', null, 'cross']) || 'nod', 1.6);
      sp.face = g === 'laugh' ? 'laugh' : g === 'sob' ? 'sad' : this.mood(sp); li.face = this.mood(li);
      c.t = Math.max(1.8, words.length * 0.065) + 0.5;
    }
    this.chats = this.chats.filter((c) => !c.dead);
  }
  ambient(dt) {
    if ((this.ambT -= dt) > 0) return;
    this.ambT = this.s.act >= 3 ? 9 : 4.5;
    const idle = this.life().filter((p) => p.rid >= 0 && !p.pale && !p.chat && !p.going && !p.seated && (!p.task || p.task.type === 'walk' || p.task.type === 'stand'));
    if (idle.length < 2 || chance(this.s.act >= 3 ? 0.6 : 0.25)) return;
    const a = pick(idle), r = this.R(a);
    const fr = idle.find((q) => q.rid === r.fr && Math.hypot(q.x - a.x, q.z - a.z) < 25);
    const near = idle.filter((q) => q !== a && Math.hypot(q.x - a.x, q.z - a.z) < 9);
    const b = fr || (near.length ? pick(near) : null);
    if (b) this.startChat(a, b);
  }

  // ---------------------------------------------- noticing you
  mood(p) {
    const act = this.s.act, r = this.R(p);
    if (p.scared) return 'scared';
    if (act >= 3) return 'worried';
    if (act === 2) { const fr = r && this.s.res[r.fr]; return fr && fr.st !== 'ok' ? 'worried' : this.G.willing() > 0.6 ? 'happy' : 'neutral'; }
    return 'happy';
  }
  perceive(p, dt) {
    const pl = this.w.player, dx = pl.x - p.x, dz = pl.z - p.z, d = Math.hypot(dx, dz);
    const see = this.w.inside(p.x, p.z) === this.w.inside(pl.x, pl.z) && d < 8;
    const ahead = Math.cos(Math.atan2(dx, dz) - p.yaw) > -0.2;
    const act = this.s.act, r = this.R(p);
    if (!p.chat) p.lookAt = see && ahead && d < 7 ? { x: pl.x, y: pl.y + 1.6, z: pl.z } : null;
    else if (see && d < 3.5 && chance(dt * 0.5)) p.lookAt = { x: pl.x, y: pl.y + 1.6, z: pl.z };
    if (p.state !== 'life' || p.pale) { if (p.pale) p.face = p.scared ? 'scared' : 'blank'; return; }
    if (!p.chat) p.face = this.mood(p);
    p.greetT = (p.greetT || 0) - dt; p.bumpT = (p.bumpT || 0) - dt;
    if (p.bumped && p.bumpT <= 0) { p.bumpT = 8; this.say(p, pick(C.BUMP[Math.min(2, act - 1)])); if (act < 3) p.gesture('shrug', 1.2); }
    if (!r || !see || p.going || p.task?.type === 'swing' || (p.outT || 0) < 1.5 || !this.w.free(p.x, p.z, 0.05)) return;
    if (act <= 2 && d < 4.2 && ahead && p.greetT <= 0 && !p.chat && !p.running) {
      p.greetT = 70 + Math.random() * 60;
      if (act === 1 || this.G.willing() > 0.5) {
        p.gesture(act === 1 ? 'wave' : 'nod', 1.6);
        this.say(p, act === 1 ? pick(r.met ? C.HELLO.again : C.HELLO[this.partOfDay()]) : pick(C.HELLO2));
        if (!r.met) this.note(p.rid, 'met');
        r.met++;
      }
    } else if (act >= 3 && d < 4.5 && !p.scared && this.G.willing() < 0.9) {
      p.scared = true; p.face = 'scared'; p.gesture('cower', 1.4);
      this.say(p, pick(C.BACK_OFF), 'shout');
      if (p.chat) this.endChat(p.chat, false);
      p.task = null; p.plan = [{ type: 'stand', dur: 1.2, face: pl }];
      this.goHome(p); p.plan.unshift({ type: 'stand', dur: 1.0, face: { x: pl.x, z: pl.z }, gest: 'cower' });
    }
  }
  // someone saw something they shouldn't have
  witness(kind, victim) {
    if (this.witT > 0) return 0;
    const pl = this.w.player, night = this.G.night(), range = night ? 7 : 13, inside = this.w.inside(pl.x, pl.z);
    let n = 0;
    for (const p of this.life()) {
      if (p.pale || p.rid < 0 || p.gone) continue;
      const d = Math.hypot(p.x - pl.x, p.z - pl.z);
      if (d > range || this.w.inside(p.x, p.z) !== inside) continue;
      n++;
      p.scared = true; p.face = 'scared'; if (p.chat) this.endChat(p.chat, false);
      this.say(p, pick(C.SAW), 'shout', { v: victim || 'Help' });
      this.goHome(p); p.plan.unshift({ type: 'stand', dur: 0.8, face: { x: pl.x, z: pl.z }, gest: 'cower' });
      if (!this.s.res[p.rid].sawYou) { this.s.res[p.rid].sawYou = 1; this.note(p.rid, 'saw'); }
      if (n === 1) this.G.log(`${p.name} saw ${kind === 'body' ? 'what you were carrying' : 'that'}. The town will hear about it.`, 'bad');
    }
    if (n) { this.witT = 20; this.G.fear(Math.min(3, n)); }
    return n;
  }

  // you, talking to someone
  talkTo(p) {
    const r = this.R(p), act = this.s.act;
    p.lookAt = this.w.player; p.greetT = 60;
    if (p.chat) this.endChat(p.chat, false);
    if (p.task?.type === 'walk') p.task = { type: 'stand', dur: 3, face: { x: this.w.player.x, z: this.w.player.z } };
    if (p.pale) { this.say(p, pick(C.PALE), 'pale'); return null; }
    if (!r) { this.say(p, pick(C.CHAT1)); return null; }
    if (!r.met) { this.note(p.rid, 'met'); r.met = 1; }
    if (act === 1 && this.G.now() - (r.gift || -1e9) > 200 && chance(0.55)) {
      r.gift = this.G.now();
      const item = pick(['flower', 'flower', 'toy', 'toy', 'shroom']);
      p.gesture('talk', 2); this.say(p, pick(C.GIFT));
      return item;
    }
    p.gesture(act === 1 ? pick(['talk', 'laugh', 'wave']) : 'talk', 2);
    this.say(p, chance(0.6) ? pick(C.BIOS[r.bio].say) : pick(C.CHAT1));
    return null;
  }

  // ---------------------------------------------- what happens to people
  setStatus(rid, st) {
    const r = this.s.res[rid]; if (!r) return;
    r.st = st;
    if (st === 'missing') {
      // their friend notices
      const fr = this.instance(r.fr); if (fr && fr.state === 'life' && !fr.pale) { fr.task = null; fr.plan = []; this.search(fr, r); }
    }
  }

  // ---------------------------------------------- every frame
  update(dt) {
    const G = this.G;
    this.donT -= dt; this.witT -= dt;
    if ((this.popT -= dt) <= 0) { this.popT = 1.6; this.population(); }
    for (const p of this.G.people()) {
      if (p.gone || p.dead) continue;
      if (p.state === 'life') {
        p.outT = (p.outT || 0) + dt;
        if (p.wantsGone) { if (p.rid >= 0 && this.s.res[p.rid].st === 'clinic') this.s.res[p.rid].st = 'ok'; G.drop(p); continue; }
        if (!p.task && !p.plan.length && !p.chat) { p.going = false; p.scared = p.scared && this.s.act >= 3 && chance(0.5); this.plan(p); }
      }
      if (['life', 'waiting', 'follow', 'seated', 'goto'].includes(p.state)) this.perceive(p, dt);
    }
    this.runChats(dt);
    this.ambient(dt);
    this.waitingRoom(dt);
    // doors open and close
    this.w.houses.forEach((H, i) => { this.doorT[i] -= dt; H.door.want = this.doorT[i] > 0 ? 1 : 0; });
    // whose lights are on
    const home = [0, 0, 0, 0];
    this.s.res.forEach((r, i) => { if ((r.st === 'ok' || r.st === 'pale') && !this.instance(i) && !this.road.has(i)) home[r.home]++; });
    const sig = home.join(',');
    if (sig !== this.homeSig) { this.homeSig = sig; this.w.houses.forEach((H, i) => { H.home = home[i]; }); this.w.houseLights(); }
  }
  // people waiting at the clinic fidget, and chat; people following you talk
  waitingRoom(dt) {
    const act = this.s.act, ppl = this.G.people();
    if ((this.waitT -= dt) <= 0) {
      this.waitT = 5 + Math.random() * 6;
      const w = ppl.filter((p) => p.state === 'waiting' && !p.gone);
      if (w.length) {
        const p = pick(w);
        const prop = pick([null, 'paper', 'phone', this.G.tea() ? 'cup' : null]); p.hold(prop);
        p.gesture(prop === 'cup' ? 'drink' : prop === 'paper' ? 'read' : prop === 'phone' ? 'phone' : pick(['watch', 'scratch', 'cross', 'think']), 6 + Math.random() * 6);
        if (w.length >= 2 && chance(0.5) && WAITING_OK(act)) {
          const q = pick(w.filter((o) => o !== p)), L = pick(C.WAITING[Math.min(3, act)]);
          L.forEach(([who, text, g], k) => setTimeout(() => { const sp = who ? q : p; if (sp.gone || sp.state !== 'waiting') return; this.say(sp, text); if (g) sp.gesture(g, 2); }, k * 2600));
        } else if (chance(0.25) && !this.far(p, 9)) this.say(p, pick(C.WAIT_SOLO));
      }
    }
    if ((this.folT -= dt) <= 0) {
      this.folT = 9 + Math.random() * 10;
      const f = ppl.filter((p) => p.state === 'follow' && !p.gone);
      if (f.length && chance(0.6)) { const p = pick(f); this.say(p, pick(p.grabbed || act >= 3 ? C.FOLLOW.scared : C.FOLLOW.vol)); p.face = p.grabbed || act >= 3 ? 'scared' : 'happy'; }
    }
  }
}
const WAITING_OK = (act) => act >= 2;
void rand;
