// The economy, kept free of the page so it can be simulated on its own.
import { BUILDINGS, B, GROWTH, SPROUT, UPGRADES, UP } from './data.js';

export function newState() {
  const b = {}; for (const x of BUILDINGS) b[x.id] = 0;
  return {
    v: 1, act: 1,
    petals: 0, sap: 0, seeds: 0, seedsTotal: 0, ash: 0,
    totalPetals: 0, lifetimePetals: 0, runTime: 0, playTime: 0,
    b, sprouts: 0, up: {}, flags: {}, notes: {}, seen: {},
    clicks: 0, composted: 0, compostOn: true, compostT: 0,
    replants: 0, kills: 0, wave: 0, hp: 100,
    blights: 0, moonWatched: false,
    startedAt: Date.now(), lastSeen: Date.now(), firstDate: new Date().toDateString(),
  };
}

const fxProduct = (s, key, d = 1) => {
  let m = d;
  for (const id in s.up) { const f = UP[id]?.fx; if (f && f[key] !== undefined) m *= f[key]; }
  return m;
};
const fxSum = (s, key) => {
  let a = 0;
  for (const id in s.up) { const f = UP[id]?.fx; if (f && f[key] !== undefined) a += f[key]; }
  return a;
};
export const has = (s, flag) => { for (const id in s.up) if (UP[id]?.fx.flag === flag) return true; return false; };

export function bldMult(s, id) {
  let m = 1;
  for (const k in s.up) { const f = UP[k]?.fx; if (f?.bld && f.bld[0] === id) m *= f.bld[1]; }
  return m;
}

export function allMult(s) {
  let m = fxProduct(s, 'all');
  m *= 1 + 0.25 * s.seedsTotal;
  m *= 1 + 0.08 * Math.min(s.composted, 40);
  m *= Math.max(0.35, 1 - 0.15 * s.blights);
  return m;
}

export function bldRate(s, id) {
  const b = B[id];
  let r = b.prod * bldMult(s, id) * allMult(s);
  if (id === 'moon' && !s.moonWatched) r *= 3;
  return r;
}

export function pps(s) {
  let t = 0;
  for (const b of BUILDINGS) if (s.b[b.id]) t += s.b[b.id] * bldRate(s, b.id);
  return t;
}

export function clickValue(s) {
  return (1 + fxSum(s, 'clickAdd')) * fxProduct(s, 'click') + pps(s) * fxSum(s, 'clickPps');
}

export const sproutRate = (s) => SPROUT.rate * fxProduct(s, 'sprout');
export const sproutPps = (s) => s.sprouts * sproutRate(s) * clickValue(s) * 0.5;

export function sapRate(s) {
  let r = 0;
  for (const b of BUILDINGS) if (b.sap && s.b[b.id]) r += s.b[b.id] * b.sap;
  return r * fxProduct(s, 'sap');
}

export const bldCost = (s, id, n = s.b[id]) => Math.ceil(B[id].base * GROWTH ** n);
export const sproutCost = (s) => Math.ceil(SPROUT.base * SPROUT.growth ** s.sprouts);

export function bldVisible(s, id) {
  const b = B[id];
  if (b.needs && !s.up[b.needs]) return false;
  if (id === 'daisy') return s.up.sight || s.totalPetals >= 15;
  if (id === 'tulip') return s.b.daisy >= 3 || s.b.tulip > 0;
  return true;
}

export function upVisible(s, u) {
  if (s.up[u.id]) return false;
  if (u.act > s.act) return false;
  if (u.heirloom && s.act >= 3) return false;
  if (u.cur !== 'ash' && s.act >= 3 && !u.heirloom) return false;
  try { return !!u.req(s); } catch { return false; }
}

export function canAfford(s, u) {
  const cur = u.cur;
  const main = cur === 'petals' ? s.petals : s[cur];
  if (main < u.cost) return false;
  if (u.sapCost && s.sap < u.sapCost) return false;
  return true;
}

export function buyUpgrade(s, id) {
  const u = UP[id];
  if (!u || s.up[id] || !canAfford(s, u)) return false;
  if (u.cur === 'petals') s.petals -= u.cost; else s[u.cur] -= u.cost;
  if (u.sapCost) s.sap -= u.sapCost;
  s.up[id] = true;
  return true;
}

export function buyBuilding(s, id, n = 1) {
  let bought = 0;
  for (let i = 0; i < n; i++) {
    const c = bldCost(s, id);
    if (s.petals < c) break;
    s.petals -= c; s.b[id]++; bought++;
  }
  return bought;
}

export function buySprout(s) {
  const c = sproutCost(s);
  if (s.petals < c) return false;
  s.petals -= c; s.sprouts++;
  return true;
}

export function gain(s, p) { s.petals += p; s.totalPetals += p; s.lifetimePetals += p; }

export function click(s) {
  const v = clickValue(s);
  gain(s, v); s.clicks++;
  return v;
}

// One step of time. Returns events for the page to show.
export function tick(s, dt) {
  const ev = [];
  s.runTime += dt; s.playTime += dt;
  gain(s, (pps(s) + sproutPps(s)) * dt);
  s.sap += sapRate(s) * dt;
  if (s.up.compost && s.compostOn && s.sprouts > 0) {
    s.compostT += dt;
    if (s.compostT > 40) {
      s.compostT = 0; s.sprouts--; s.composted++;
      if (s.act >= 2) s.sap += 15 * fxProduct(s, 'sap');
      ev.push('composted');
    }
  }
  return ev;
}

// Replanting: start the season over for seeds.
export const seedsFor = (s) => Math.floor(3 * (s.totalPetals / 1e8) ** 0.42);
export const canReplant = (s) => s.flags.replantKnown && s.act === 2 && seedsFor(s) >= 1;

export function replant(s) {
  const got = seedsFor(s);
  s.seeds += got; s.seedsTotal += got;
  const keep = {};
  for (const id in s.up) {
    const u = UP[id];
    if (u.heirloom || id === 'cellar' || id === 'trowel' || id === 'shears') keep[id] = true;
  }
  if (has(s, 'keepSenses')) for (const id of ['sight', 'hearing', 'color', 'legs', 'touch']) keep[id] = true;
  if (has(s, 'keepRooms')) for (const id of ['room_hall', 'room_sunroom', 'room_library', 'moonseed', 'heartseed']) keep[id] = true;
  s.up = keep;
  s.petals = 0; s.sap = 0; s.totalPetals = 0; s.runTime = 0; s.clicks = 0;
  for (const k in s.b) s.b[k] = 0;
  s.sprouts = has(s, 'startSprouts') ? 10 : 0;
  s.composted = 0; s.compostT = 0; s.blights = 0;
  s.replants++;
  return got;
}

// Time away. Counts half, or more with heirlooms, up to twelve hours.
export function offline(s, secs) {
  const t = Math.min(secs, 12 * 3600);
  const k = 0.5 * fxProduct(s, 'offline');
  const p = (pps(s) + sproutPps(s) * 0.25) * t * k;
  const sap = sapRate(s) * t * k;
  gain(s, p); s.sap += sap;
  return { petals: p, sap, secs };
}

export const dmgMult = (s) => fxProduct(s, 'dmg');
export const rateMult = (s) => fxProduct(s, 'rate');
export const armour = (s) => fxProduct(s, 'armour');
export { UPGRADES, BUILDINGS };
