// The clinic's books, free of the page so they can run while you're away (or in a test).
import { NODES, NODE, BASE, ITEMS, GROW_TIME, MAX_BEDS } from './data.js';

export const MAX_CHAIRS = 6;
const slot = () => ({ hop: [], cur: null, tank: { n: 0, sp: 0, joy: 0, soul: 0 }, body: null });

export function newState() {
  return {
    v: 1, act: 1, sparkle: 0, joy: 0, soul: 0, findings: 0, up: {},
    town: 0, fear: 0, drained: 0, tt: { sp: 0, joy: 0, soul: 0 },
    life: { sp: 0, joy: 0, soul: 0 }, people: 0, escapes: 0, caught: 0, moves: 0,
    machines: Array.from({ length: MAX_CHAIRS }, slot),
    carry: [], chute: [], box: [], boxT: 0, selfT: 0, selfUses: 0,
    beds: [], jobs: [], jobsDone: 0, helpT: 0, golds: 0,
    flags: {}, seen: {}, playTime: 0, lastSeen: Date.now(), firstDate: new Date().toDateString(),
  };
}

export const lvl = (s, id) => s.up[id] || 0;
export function stat(s, k) {
  let v = BASE[k];
  for (const n of NODES) {
    if (n.stat !== k) continue;
    const l = lvl(s, n.id); if (!l) continue;
    if (n.add !== undefined) v += n.add * l; else v *= n.mul ** l;
  }
  return v;
}
export const chairs = (s) => Math.min(MAX_CHAIRS, stat(s, 'machines'));

export const nodeCost = (s, n) => Math.ceil(n.base * n.g ** lvl(s, n.id));
export function nodeVisible(s, n) {
  if (n.act > s.act) return false;
  if (n.cur === 'findings' && !s.moves && !s.findings) return false;
  return true;
}
export const nodeUnlocked = (s, n) => nodeVisible(s, n) && n.req.every((r) => lvl(s, r) > 0);
export const canBuy = (s, n) => nodeUnlocked(s, n) && lvl(s, n.id) < n.max && s[n.cur] >= nodeCost(s, n);
export function buy(s, id) {
  const n = NODE[id]; if (!canBuy(s, n)) return false;
  s[n.cur] -= nodeCost(s, n); s.up[id] = lvl(s, id) + 1;
  return true;
}

// what one thing is worth, and how long it takes
export function value(s, k) {
  const it = ITEMS[k], all = stat(s, 'allMult');
  return { sp: (it.sp || 0) * stat(s, 'spMult') * all, joy: (it.joy || 0) * stat(s, 'joyMult') * all, soul: (it.soul || 0) * stat(s, 'soulMult') };
}
export const isPerson = (k) => k === 'person' || k === 'deep';
export const duration = (s, k) => ITEMS[k].t / stat(s, 'speed') / (isPerson(k) ? stat(s, 'tea') : 1);

export function earn(s, v) {
  s.sparkle += v.sp; s.joy += v.joy; s.soul += v.soul;
  s.tt.sp += v.sp; s.tt.joy += v.joy; s.tt.soul += v.soul;
  s.life.sp += v.sp; s.life.joy += v.joy; s.life.soul += v.soul;
}
export function empty(s, m) {
  const t = m.tank, got = { sp: t.sp, joy: t.joy, soul: t.soul };
  earn(s, got); m.tank = { n: 0, sp: 0, joy: 0, soul: 0 };
  return got;
}

// a random find for the donation box
export function boxItem(r = Math.random()) { return r < 0.5 ? 'flower' : r < 0.8 ? 'toy' : r < 0.95 ? 'shroom' : 'musicbox'; }

// One step of the clinic running. ev collects things the page should show (someone finished, etc).
export function step(s, dt, ev = []) {
  s.playTime += dt;
  s.selfT = Math.max(0, s.selfT - dt);
  // the donation box
  const perMin = stat(s, 'box') * stat(s, 'boxMult');
  if (perMin > 0) {
    s.boxT += dt * perMin / 60;
    while (s.boxT >= 1) { s.boxT -= 1; if (s.box.length < 40) s.box.push(boxItem()); }
  }
  if (stat(s, 'chute')) while (s.box.length && s.chute.length < 200) s.chute.push(s.box.shift());
  // the flower beds
  const nb = beds(s), gr = stat(s, 'grow') / GROW_TIME;
  for (let i = 0; i < nb; i++) { const b = s.beds[i]; if (b && b.p < 1) { b.p = Math.min(1, b.p + dt * gr); if (b.p >= 1) ev.push({ type: 'ripe', i }); } }
  // the chairs
  const n = chairs(s), cap = stat(s, 'tank');
  for (let i = 0; i < n; i++) {
    const m = s.machines[i];
    if (m.body) continue;
    if (!m.cur) {
      if (!m.hop.length && stat(s, 'chute') && s.chute.length) m.hop.push({ k: s.chute.shift() });
      const nx = m.hop.shift();
      if (nx) m.cur = { k: nx.k, who: nx.who || null, t: 0, dur: duration(s, nx.k) };
    }
    if (m.cur && m.tank.n < cap) {
      m.cur.t += dt;
      if (m.cur.t >= m.cur.dur) {
        const c = m.cur, v = value(s, c.k);
        m.tank.n++; m.tank.sp += v.sp; m.tank.joy += v.joy; m.tank.soul += v.soul;
        m.cur = null;
        if (isPerson(c.k)) {
          s.people++; s.drained++; s.fear += c.k === 'deep' ? 2 : 1;
          if (c.k === 'deep') m.body = c.who || { name: 'someone', seed: 1 };
        }
        ev.push({ type: 'done', i, k: c.k, who: c.who });
      }
    }
    if (stat(s, 'pipes') && m.tank.n) { const got = empty(s, m); ev.push({ type: 'piped', i, got }); }
  }
  return ev;
}

// Time away: run the clinic in coarse steps. Nobody new arrives while you're gone.
export function offline(s, secs) {
  const t = Math.min(secs, 12 * 3600), before = { sp: s.life.sp, joy: s.life.joy, soul: s.life.soul };
  const ev = []; let left = t;
  // the wind-up helper keeps filling the donation box
  const hr = helperRate(s);
  while (left > 0) {
    const d = Math.min(5, left); step(s, d, ev); left -= d;
    if (hr) { s.helpT += d * hr / 60; while (s.helpT >= 1) { s.helpT -= 1; if (s.box.length < 40) s.box.push(boxItem(Math.random() * 0.8)); } }
    if (stat(s, 'chute')) while (s.box.length && s.chute.length < 200) s.chute.push(s.box.shift());
  }
  s.playTime -= t; // time away isn't time played
  return { sp: s.life.sp - before.sp, joy: s.life.joy - before.joy, soul: s.life.soul - before.soul, done: ev.filter((e) => e.type === 'done'), secs: t };
}

// the flower beds and the helper
export const beds = (s) => Math.min(MAX_BEDS, stat(s, 'beds'));
export const bedYield = (s) => stat(s, 'bunch');
export const helperRate = (s) => (stat(s, 'helper') ? 3 * stat(s, 'helpSpeed') : 0); // things a minute
export const helperBag = (s) => 2 + lvl(s, 'springs');
export const goldChance = (s) => Math.min(0.5, stat(s, 'gold'));
export const golden = (k) => !!ITEMS[k]?.gold;
export const goldOf = (k) => (ITEMS['g' + k] ? 'g' + k : k);

// the test chair
export const SELF_COOLDOWN = 40;
export function selfTest(s) {
  if (!stat(s, 'self') || s.selfT > 0) return null;
  const v = { sp: 25 * stat(s, 'spMult') * stat(s, 'allMult') * stat(s, 'selfMult'), joy: s.act >= 2 ? 0.5 * stat(s, 'joyMult') * stat(s, 'allMult') : 0, soul: 0 };
  earn(s, v); s.selfT = SELF_COOLDOWN; s.selfUses++;
  return v;
}

// how keen the town still is
export const fearCap = (s) => stat(s, 'fearCap');
export const willing = (s) => Math.max(0.04, 1 - s.fear / fearCap(s));
export const arrivalEvery = (s) => 38 / stat(s, 'ads') / stat(s, 'lure') / willing(s);
export function escaped(s) { s.escapes++; s.fear += 4; }

// moving the clinic to a new town
export const canMove = (s) => s.act >= 2 && s.drained >= 6;
export const findingsFor = (s) => Math.floor((Math.log10(1 + s.tt.sp) * 1.2 + Math.log10(1 + s.tt.joy) * 5 + Math.log10(1 + s.tt.soul) * 3) * stat(s, 'findMult'));
export function move(s) {
  const got = findingsFor(s);
  s.findings += got; s.moves++; s.town++;
  for (const n of NODES) if (n.cur === 'sparkle' && !n.keep) delete s.up[n.id];
  s.sparkle = 0; s.fear = 0; s.drained = 0; s.tt = { sp: 0, joy: 0, soul: 0 };
  s.machines = Array.from({ length: MAX_CHAIRS }, slot); s.carry = []; s.chute = []; s.box = []; s.boxT = 0; s.beds = []; s.helpT = 0;
  return got;
}

export { NODES, NODE, ITEMS };
