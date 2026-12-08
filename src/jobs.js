// Little jobs: three small goals at a time, each paying a bonus when it's done.
import * as E from './econ.js';
import { NODES } from './data.js';

const r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const round = (v) => { if (v < 20) return Math.max(1, Math.round(v)); const p = 10 ** Math.floor(Math.log10(v)) / 2; return Math.round(v / p) * p; };

// t: type. text(goal, act). ok(s): can it be offered now. goal(s). w: how often it comes up.
export const JOBS = {
  collect: { text: (g, a) => (a >= 3 ? `Gather ${g} things in town` : `Pick up ${g} things around town`), ok: () => true, goal: (s) => round(Math.max(8, E.stat(s, 'bag') * r(2, 4))), w: 3 },
  load: { text: (g) => `Put ${g} things in the centrifuges`, ok: () => true, goal: (s) => round(Math.max(8, E.stat(s, 'bag') * r(2, 3))), w: 2 },
  jar: { text: (g) => `Take ${g} jars to the still`, ok: (s) => !E.stat(s, 'pipes'), goal: () => r(2, 4), w: 2 },
  bottle: { text: (g) => `Take bottles from the still ${g} times`, ok: (s) => !E.stat(s, 'bottler'), goal: () => r(2, 4), w: 2 },
  empty: { text: (g) => `Empty the chairs' jars ${g} times`, ok: (s) => s.act >= 2 && !E.stat(s, 'pipes'), goal: () => r(3, 6), w: 1 },
  earn: { text: (g, a, f) => `Earn ${f(g)} sparkle`, ok: () => true, goal: (s) => round(Math.max(30, cheapest(s, 'sparkle') * (1 + Math.random()))), w: 2 },
  buy: { text: (g) => `Buy ${g} things on the plan`, ok: () => true, goal: () => r(2, 4), w: 2 },
  talk: { text: (g, a) => (a >= 3 ? `Speak to ${g} of them` : `Say hello to ${g} people in town`), ok: (s) => s.act < 3, goal: () => r(2, 4), w: 1 },
  harvest: { text: (g, a) => (a >= 3 ? `Dig ${g} things out of the plots` : `Pick ${g} things from your flower beds`), ok: (s) => E.beds(s) > 0, goal: (s) => round(E.bedYield(s) * r(2, 3)), w: 3 },
  plant: { text: () => 'Plant something in a flower bed', ok: (s) => E.beds(s) > 0 && s.beds.slice(0, E.beds(s)).filter(Boolean).length < E.beds(s), goal: () => 1, w: 3 },
  gold: { text: () => 'Find something golden', ok: (s) => s.jobsDone >= 2, goal: () => 1, w: 1 },
  box: { text: (g) => `Empty the donation box ${g} times`, ok: (s) => E.stat(s, 'box') > 0 && !E.stat(s, 'chute'), goal: () => r(2, 3), w: 2 },
  self: { text: (g) => `Use the test chair ${g} times`, ok: (s) => E.stat(s, 'self') > 0, goal: () => r(1, 2), w: 1 },
  chute: { text: (g) => `Drop ${g} things down the chute`, ok: (s) => E.stat(s, 'chute') > 0, goal: (s) => round(Math.max(10, E.stat(s, 'bag') * r(2, 4))), w: 2 },
  wind: { text: () => 'Wind up your helper', ok: (s) => E.stat(s, 'helper') > 0, goal: () => 1, w: 1 },
  gift: { text: (g, a) => (a >= 3 ? `Calm ${g} of them with something they asked for` : `Give ${g} volunteers what they wish for`), ok: (s) => s.act >= 2, goal: () => r(2, 3), w: 3 },
  seat: { text: (g, a) => (a >= 3 ? `Bring in ${g} more` : `Seat ${g} volunteers in a chair`), ok: (s) => s.act >= 2, goal: () => r(2, 3), w: 3 },
};

// the cheapest thing on the plan in a currency, or a guess from what you've made so far
function cheapest(s, cur, nth = 0) {
  const cs = [];
  for (const n of NODES) if (n.cur === cur && E.nodeUnlocked(s, n) && E.lvl(s, n.id) < n.max) cs.push(E.nodeCost(s, n));
  cs.sort((a, b) => a - b);
  if (!cs.length) return Math.max(20, (cur === 'sparkle' ? s.tt.sp : cur === 'joy' ? s.tt.joy : s.tt.soul) * 0.05);
  return cs[Math.min(nth, cs.length - 1)];
}

export function newJob(s, have = []) {
  const types = Object.keys(JOBS).filter((t) => JOBS[t].ok(s) && !have.includes(t));
  let tot = 0; for (const t of types) tot += JOBS[t].w;
  let x = Math.random() * tot, t = types[0];
  for (const k of types) { x -= JOBS[k].w; if (x <= 0) { t = k; break; } }
  const goal = JOBS[t].goal(s);
  const cur = t === 'seat' || t === 'gift' ? (s.act >= 3 ? 'soul' : 'joy') : 'sparkle';
  const hard = t === 'earn' ? 0.75 : t === 'gold' ? 1.6 : t === 'plant' || t === 'wind' ? 0.45 : 0.95;
  const reward = round(cheapest(s, cur, 1) * hard * (0.85 + Math.random() * 0.3));
  return { t, goal, n: 0, cur, reward, id: Math.random().toString(36).slice(2, 8) };
}
export function fill(s) {
  if (!Array.isArray(s.jobs)) s.jobs = [];
  s.jobs = s.jobs.filter((j) => j && JOBS[j.t] && JOBS[j.t].ok(s));
  while (s.jobs.length < 3) s.jobs.push(newJob(s, s.jobs.map((j) => j.t)));
}
