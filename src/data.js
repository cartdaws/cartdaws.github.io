// The upgrade tree. Every node can be bought many times (up to max).
// stat: what it changes. add: added per level. mul: multiplied per level.
// cur: glimmer (found on every floor), amber (found deeper), dreams (from sleeping).
// x, y: where it sits on the board (one unit is one node).

const N = [];
const node = (o) => N.push({ cur: 'glimmer', act: 1, max: 1, g: 2, req: [], ...o });

// ---- the satchel (glimmer)
node({ id: 'oil', name: 'Bigger lantern', stat: 'oil', add: 6, base: 10, g: 1.5, max: 25, x: 0, y: 0, desc: 'Your lantern holds more oil. +6 seconds.' });
node({ id: 'pockets', name: 'Deep pockets', stat: 'value', mul: 1.3, base: 30, g: 1.6, max: 25, x: 0, y: -1, req: ['oil'], desc: 'Glimmer is worth 30% more.' });
node({ id: 'boots', name: 'Moss boots', stat: 'speed', mul: 1.07, base: 25, g: 1.68, max: 12, x: -1, y: -1, req: ['oil'], desc: 'Walk 7% faster.' });
node({ id: 'wick', name: 'Long wick', stat: 'radius', add: 0.5, base: 35, g: 1.75, max: 10, x: 1, y: -1, req: ['oil'], desc: 'Your lantern shines further.' });
node({ id: 'magnet', name: 'Sticky fingers', stat: 'magnet', add: 0.4, base: 70, g: 1.7, max: 10, x: -2, y: -2, req: ['boots'], desc: 'Pick up glimmer from further away.' });
node({ id: 'veins', name: 'Rich veins', stat: 'veins', mul: 1.12, base: 140, g: 1.75, max: 15, x: 0, y: -2, req: ['pockets'], desc: '12% more glimmer on every floor.' });
node({ id: 'keep', name: 'Sturdy satchel', stat: 'keep', add: 0.1, base: 120, g: 1.9, max: 5, x: 2, y: -2, req: ['wick'], desc: 'Keep 10% more when your light goes out.' });
node({ id: 'map', name: 'Pencil map', stat: 'map', add: 1, base: 400, x: -1, y: -3, req: ['magnet'], desc: 'Draws a map of each floor as you walk it.' });
node({ id: 'shortcut', name: 'Knotted rope', stat: 'shortcut', add: 1, base: 300, g: 1.85, max: 25, x: 0, y: -3, req: ['veins'], desc: 'Start each trip one floor deeper (never past where you have been).' });
node({ id: 'compass', name: 'Down-compass', stat: 'compass', add: 1, base: 900, x: 1, y: -3, req: ['keep'], desc: 'A needle that always points to the way down.' });
node({ id: 'sprites', name: 'Moss sprite', stat: 'sprites', add: 1, base: 220, g: 1.33, max: 60, x: -2, y: -4, req: ['map'], desc: 'A little helper who forages while you rest, even when the game is closed.' });
node({ id: 'lens', name: 'Jeweller\'s lens', stat: 'value', mul: 2, base: 4000, g: 4, max: 10, x: 0, y: -4, req: ['shortcut'], desc: 'Glimmer is worth double.' });
node({ id: 'flares', name: 'Flares', stat: 'flares', add: 1, base: 1200, g: 2.6, max: 5, x: 2, y: -4, req: ['compass'], desc: 'One more flare each trip. Press F to light one.' });
node({ id: 'choir', name: 'Sprite songs', stat: 'idle', mul: 2, base: 6000, g: 3, max: 10, x: -3, y: -5, req: ['sprites'], desc: 'Sprites forage twice as fast.' });
node({ id: 'jar', name: 'Oil jar', stat: 'oil', add: 20, base: 20000, g: 2.3, max: 10, x: -1, y: -5, req: ['sprites', 'lens'], desc: '+20 seconds of oil.' });
node({ id: 'deeplens', name: 'Second lens', stat: 'value', mul: 3, base: 3e6, g: 6, max: 8, x: 1, y: -5, req: ['lens'], act: 2, desc: 'Glimmer is worth triple.' });

// ---- the hatchet (amber, later)
const am = (o) => node({ cur: 'amber', act: 2, ...o });
am({ id: 'burn', name: 'Hot wick', stat: 'burn', add: 6, base: 4, g: 1.45, max: 25, x: 4, y: 0, desc: 'Your lantern burns whatever stands in its light.' });
am({ id: 'hide', name: 'Thick coat', stat: 'hp', add: 25, base: 8, g: 1.45, max: 20, x: 4, y: -1, req: ['burn'], desc: '+25 health.' });
am({ id: 'hatchet', name: 'Nan\'s hatchet', stat: 'hatchet', add: 1, base: 12, x: 5, y: -1, req: ['burn'], desc: 'Left click to swing.' });
am({ id: 'amberEye', name: 'Amber eye', stat: 'amberValue', mul: 1.3, base: 25, g: 1.75, max: 15, x: 6, y: -1, req: ['burn'], desc: 'Amber is worth 30% more.' });
am({ id: 'regen', name: 'Warm soup', stat: 'regen', add: 1.5, base: 35, g: 1.7, max: 10, x: 4, y: -2, req: ['hide'], desc: 'Heal 1.5 health a second.' });
am({ id: 'edge', name: 'Whetstone', stat: 'dmg', mul: 1.25, base: 18, g: 1.6, max: 25, x: 5, y: -2, req: ['hatchet'], desc: 'Everything you do hurts 25% more.' });
am({ id: 'flaregun', name: 'Flare gun', stat: 'flaregun', add: 1, base: 120, x: 6, y: -2, req: ['hatchet'], desc: 'Right click to fire. It bursts.' });
am({ id: 'bark', name: 'Bark skin', stat: 'armour', mul: 0.85, base: 140, g: 1.8, max: 10, x: 4, y: -3, req: ['regen'], desc: 'Take 15% less damage.' });
am({ id: 'fireflies', name: 'Fireflies', stat: 'fireflies', add: 1, base: 180, g: 1.8, max: 12, x: 5, y: -3, req: ['edge'], desc: 'A firefly circles you and bites what comes close.' });
am({ id: 'thirst', name: 'Thirsty lantern', stat: 'thirst', add: 2, base: 300, g: 2, max: 5, x: 6, y: -3, req: ['flaregun'], desc: 'Every kill refills 2 seconds of oil.' });
am({ id: 'wildfire', name: 'Wildfire', stat: 'burnR', mul: 1.15, base: 1500, g: 2, max: 10, x: 5, y: -4, req: ['fireflies'], act: 3, desc: 'Your light burns further.' });
am({ id: 'slaughter', name: 'Butcher\'s hands', stat: 'dmg', mul: 2, base: 4000, g: 2.4, max: 6, x: 6, y: -4, req: ['thirst'], act: 3, desc: 'Damage ×2.' });
am({ id: 'end', name: 'Go down to her', stat: 'final', add: 1, base: 400000, x: 5, y: -5, req: ['wildfire', 'slaughter'], act: 3, desc: 'The last floor. She is waiting under the cottage.' });

// ---- dreams (from sleeping; never lost)
const dr = (o) => node({ cur: 'dreams', ...o });
dr({ id: 'd_glow', name: 'Golden dreams', stat: 'value', mul: 1.4, base: 1, g: 1.55, max: 25, x: -4, y: 0, desc: 'Glimmer is worth 50% more, forever.' });
dr({ id: 'd_oil', name: 'Long sleep', stat: 'oil', add: 10, base: 2, g: 1.6, max: 10, x: -4, y: -1, req: ['d_glow'], desc: '+10 seconds of oil, forever.' });
dr({ id: 'd_keep', name: 'Dream pockets', stat: 'keep', add: 0.1, base: 4, g: 2, max: 3, x: -4, y: -2, req: ['d_oil'], desc: 'Keep 10% more when the light goes out, forever.' });
dr({ id: 'd_sprite', name: 'Sprites remember', stat: 'idle', mul: 2, base: 3, g: 1.8, max: 10, x: -5, y: -1, req: ['d_glow'], desc: 'Sprites forage twice as fast, forever.' });
dr({ id: 'd_dive', name: 'Falling dream', stat: 'dive', add: 2, base: 5, g: 1.7, max: 10, x: -5, y: -2, req: ['d_sprite'], desc: 'Knotted rope reaches 2 floors further, for free, forever.' });
dr({ id: 'd_dream', name: 'Lucid', stat: 'dreamMult', mul: 1.2, base: 8, g: 1.8, max: 12, x: -5, y: -3, req: ['d_dive'], desc: 'Sleeping gives 25% more dreams.' });
dr({ id: 'd_amber', name: 'Amber dreams', stat: 'amberValue', mul: 2, base: 10, g: 2.2, max: 6, x: -6, y: -2, req: ['d_sprite'], act: 2, desc: 'Amber is worth double, forever.' });

export const NODES = N;
export const NODE = Object.fromEntries(N.map((n) => [n.id, n]));

export const BASE = {
  oil: 30, radius: 3.4, speed: 3.6, value: 1, magnet: 1, keep: 0.4, veins: 1, shortcut: 0, sprites: 0,
  flares: 0, idle: 1, map: 0, compass: 0, burn: 0, burnR: 1, hp: 100, hatchet: 0, flaregun: 0, dmg: 1,
  armour: 1, regen: 0, fireflies: 0, thirst: 0, amberValue: 1, dive: 0, dreamMult: 1, final: 0,
};

export const LAST_FLOOR = 30;
