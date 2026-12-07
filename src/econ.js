// The economy, free of the page so it can be simulated.
import { NODES, NODE, BASE, LAST_FLOOR } from './data.js';

export function newState() {
  return {
    v: 2, act: 1,
    glimmer: 0, amber: 0, dreams: 0, dreamsTotal: 0,
    up: {},            // node id -> level
    best: 0,           // deepest floor ever reached
    cycleBest: 0,      // deepest floor since the last sleep
    totalGlimmer: 0, lifetimeGlimmer: 0,
    trips: 0, deaths: 0, kills: 0, sleeps: 0,
    flags: {}, notes: {}, seen: {},
    playTime: 0, lastSeen: Date.now(), firstDate: new Date().toDateString(),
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
  if (k === 'value' && s.flags?.trunk) v *= 1.5;
  return v;
}

export const nodeCost = (s, n) => Math.ceil(n.base * n.g ** lvl(s, n.id));
export function nodeVisible(s, n) {
  if (n.act > s.act) return false;
  if (n.cur === 'dreams' && !s.sleeps && !s.dreams) return false;
  return true;
}
export function nodeUnlocked(s, n) {
  return nodeVisible(s, n) && n.req.every((r) => lvl(s, r) > 0);
}
export function canBuy(s, n) {
  return nodeUnlocked(s, n) && lvl(s, n.id) < n.max && s[n.cur] >= nodeCost(s, n);
}
export function buy(s, id) {
  const n = NODE[id]; if (!canBuy(s, n)) return false;
  s[n.cur] -= nodeCost(s, n); s.up[id] = lvl(s, id) + 1;
  return true;
}

// How much one piece is worth on a floor.
export const glimmerValue = (s, floor) => 1.42 ** (floor - 1) * stat(s, 'value');
export const amberValue = (s, floor) => Math.max(1, Math.round(1.22 ** (floor - 10) * stat(s, 'amberValue')));
export const pickupsOn = (s, floor) => Math.round((26 + floor * 1.5) * stat(s, 'veins'));

export function startFloor(s) {
  const want = stat(s, 'shortcut') + stat(s, 'dive');
  return Math.max(1, Math.min(1 + want, s.best - 1, LAST_FLOOR - 1));
}

// How tough the things down there are.
export const enemyHp = (floor) => 40 * 1.55 ** Math.max(0, floor - 10);

export function gain(s, g) { s.glimmer += g; s.totalGlimmer += g; s.lifetimeGlimmer += g; }

// Sprites forage on their own: a share of what a piece is worth at your best depth.
export const idleRate = (s) => stat(s, 'sprites') * 0.03 * glimmerValue(s, Math.max(1, s.best)) * stat(s, 'idle');

export function tick(s, dt) { s.playTime += dt; gain(s, idleRate(s) * dt); }

export function offline(s, secs) {
  const t = Math.min(secs, 12 * 3600);
  const g = idleRate(s) * t * 0.5;
  gain(s, g);
  return g;
}

// Sleeping: forget the satchel, keep dreams.
export const dreamsFor = (s) => s.cycleBest < 6 ? 0 : Math.floor(2 * (s.cycleBest - 5) ** 1.7 * stat(s, 'dreamMult'));
export function sleep(s) {
  const got = dreamsFor(s);
  s.dreams += got; s.dreamsTotal += got;
  for (const n of NODES) if (n.cur === 'glimmer') delete s.up[n.id];
  s.glimmer = 0; s.totalGlimmer = 0; s.cycleBest = 0; s.sleeps++;
  return got;
}

export { NODES, NODE, LAST_FLOOR };
