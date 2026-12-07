// Everything you can grow and buy. `desc` is how it looks at first; `desc2`
// is how it reads once you know better.

export const BUILDINGS = [
  { id: 'daisy', name: 'Daisy pot', base: 15, prod: 0.3, room: 'nursery',
    desc: 'A cheerful little daisy. It loves you!',
    desc2: 'It turns to follow you. All of them do.' },
  { id: 'tulip', name: 'Tulip bed', base: 110, prod: 2, room: 'nursery',
    desc: 'A row of tulips, all smiling up at you.',
    desc2: 'They whisper when the music stops.' },
  { id: 'rose', name: 'Rose trellis', base: 1200, prod: 12, room: 'hall', needs: 'room_hall',
    desc: 'Climbing roses. Mind the thorns!',
    desc2: 'The thorns are longer every morning. They reach for the sprouts.' },
  { id: 'sun', name: 'Sunflower row', base: 13000, prod: 80, room: 'sunroom', needs: 'room_sunroom',
    desc: 'Tall and golden, always facing the light.',
    desc2: 'They stopped facing the lamp. They face you now.' },
  { id: 'moon', name: 'Moonbloom', base: 150000, prod: 520, room: 'sunroom', needs: 'moonseed',
    desc: 'Shy! Grows three times as fast while nobody is looking at it.',
    desc2: 'When you look away you can hear it opening.' },
  { id: 'heart', name: 'Heartbloom', base: 2.2e6, prod: 3600, sap: 0.06, room: 'cellar', needs: 'heartseed',
    desc: 'Warm to the touch. It has a pulse. Makes sap.',
    desc2: 'Warm to the touch. It has a pulse. Makes sap.' },
  { id: 'mother', name: 'Motherroot', base: 4e7, prod: 30000, sap: 0.6, room: 'cellar', needs: 'motherseed',
    desc: 'She is so proud of you.',
    desc2: 'She is so proud of you.' },
];
export const B = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));
export const GROWTH = 1.15;
export const SPROUT = { base: 40, growth: 1.22, rate: 0.5 }; // clicks per second each

// Upgrades. cur: petals (default) | sap | seeds | ash. act: earliest act it shows in.
// fx keys: sense, room, click, clickAdd, clickPps, bld:[id,mult], all, sprout,
// sap, offline, flag, dmg, rate, range, armour
const U = [];
const up = (o) => U.push({ cur: 'petals', act: 1, ...o });

// --- senses: you start with none of them
up({ id: 'sight', name: 'Open your eyes', cost: 10, fx: { sense: 'sight' }, desc: 'See where you are.', req: (s) => s.totalPetals >= 5 });
up({ id: 'hearing', name: 'Listen', cost: 35, fx: { sense: 'hearing' }, desc: 'Hear the greenhouse. It has music!', req: (s) => s.up.sight });
up({ id: 'color', name: 'Morning light', cost: 90, fx: { sense: 'color' }, desc: 'Let the colour in.', req: (s) => s.up.hearing });
up({ id: 'legs', name: 'Stand up', cost: 220, fx: { sense: 'legs' }, desc: 'Get up and look around. (WASD to walk)', req: (s) => s.up.color && s.b.daisy >= 2 });
up({ id: 'touch', name: 'Green thumb', cost: 600, fx: { sense: 'touch', clickAdd: 1 }, desc: 'Water any flower by clicking it. +1 per click.', req: (s) => s.up.legs });

// --- rooms
up({ id: 'room_hall', name: 'The Long Hall', cost: 7000, fx: { room: 'hall' }, desc: 'A key on a ribbon. Room for roses!', req: (s) => s.up.legs && s.b.tulip >= 5 });
up({ id: 'room_sunroom', name: 'The Sun Room', cost: 180000, fx: { room: 'sunroom' }, desc: 'A glass dome and a big warm lamp.', req: (s) => s.up.room_hall && s.b.rose >= 5 });
up({ id: 'room_library', name: 'The Seed Library', cost: 900000, fx: { room: 'library' }, desc: 'Books about flowers. And letters from the last gardener!', req: (s) => s.up.room_sunroom });
up({ id: 'moonseed', name: 'A shy seed', cost: 4e6, fx: {}, desc: 'Found behind the library shelf. Unlocks Moonbloom.', req: (s) => s.up.room_library && s.b.sun >= 5 });

// --- watering
const can = [[100, 2, 'Bigger watering can'], [1000, 2, 'Copper watering can'], [12000, 2, 'Rose-head spout'], [150000, 3, 'Sprinkler hat'], [3e6, 3, 'Rain cloud (small)'], [8e7, 4, 'Rain cloud (large)'], [3e9, 5, 'Monsoon']];
can.forEach(([cost, m, name], i) => up({ id: 'can' + i, name, cost, fx: { click: m }, desc: `Watering gives ×${m}.`, req: (s) => s.clicks >= [20, 60, 150, 400, 900, 1600, 2500][i] || (i > 1 && s.up['can' + (i - 1)]) }));
up({ id: 'warm1', name: 'Warm hands', cost: 40000, fx: { clickPps: 0.01 }, desc: 'Each watering also gives 1% of your petals per second.', req: (s) => s.up.can2 });
up({ id: 'warm2', name: 'Warmer hands', cost: 2e6, fx: { clickPps: 0.02 }, desc: 'Another 2% of petals per second per watering.', req: (s) => s.up.warm1 && s.b.sun >= 10 });
up({ id: 'warm3', name: 'Hot hands', cost: 2e8, sapCost: 50, fx: { clickPps: 0.04 }, desc: 'Another 4%. Your hands are always warm now.', req: (s) => s.up.warm2 && s.act >= 2 });

// --- building multipliers at 10 / 25 / 50 owned
const tiers = [[10, 2], [25, 2], [50, 3], [100, 4]];
for (const b of ['daisy', 'tulip', 'rose', 'sun', 'moon', 'heart', 'mother']) {
  const names = {
    daisy: ['Plant food', 'Daisy chains', 'Daisy choir', 'Daisy hive'],
    tulip: ['Tulip stakes', 'Bulb sorting', 'Tulip parade', 'Tulip mania'],
    rose: ['Rose pruning', 'Rose arches', 'Rose maze', 'Rose cathedral'],
    sun: ['Sun lamps', 'Sun tracking', 'Second sun', 'Sun worship'],
    moon: ['Blindfolds', 'Night curtains', 'Moonless nights', 'Eyes closed'],
    heart: ['Arteries', 'Two hearts', 'Heart choir', 'Heart of hearts'],
    mother: ['Taproot', 'Deeper', 'Deeper still', 'All the way down'],
  }[b];
  const base = { daisy: 15, tulip: 110, rose: 1200, sun: 13000, moon: 150000, heart: 2.2e6, mother: 4e7 }[b];
  tiers.forEach(([n, m], i) => up({
    id: `${b}_x${i}`, name: names[i], cost: base * n * 6 * (i + 1) ** 2, fx: { bld: [b, m] }, act: b === 'heart' || b === 'mother' ? 2 : 1,
    desc: `${names[i] === 'Eyes closed' ? 'You stop looking. ' : ''}Your ${b === 'mother' ? 'Motherroots' : b + 's'} grow ×${m} faster.`,
    req: (s) => s.b[b] >= n,
  }));
}

// --- sprouts
up({ id: 'sprout0', name: 'Sprout snacks', cost: 600, fx: { sprout: 2 }, desc: 'Happy sprouts work twice as fast!', req: (s) => s.sprouts >= 3 });
up({ id: 'sprout1', name: 'Tiny watering cans', cost: 15000, fx: { sprout: 2 }, desc: 'Sprouts work twice as fast again.', req: (s) => s.sprouts >= 10 });
up({ id: 'sprout2', name: 'Sprout songs', cost: 500000, fx: { sprout: 3 }, desc: 'They sing while they work. ×3.', req: (s) => s.sprouts >= 20 });
up({ id: 'sprout3', name: 'Sprout names', cost: 4e7, fx: { sprout: 4 }, desc: 'They told you their names. You wish they hadn\'t. ×4.', act: 2, req: (s) => s.sprouts >= 25 });

// --- the soil
up({ id: 'compost', name: 'Rich compost', cost: 6e7, fx: { flag: 'compost' }, desc: 'Sprouts love to help! Now and then one will help the soil. :)', req: (s) => s.b.moon >= 8 && s.act === 1 });

// --- act two: sap and grafts
up({ id: 'cellar', name: 'The cellar', cost: 0, sapCost: 0, fx: { room: 'cellar' }, act: 2, desc: 'The hatch in the nursery floor. It is open now.', req: (s) => s.act >= 2 });
up({ id: 'heartseed', name: 'A warm seed', cost: 1.5e6, sapCost: 5, fx: {}, act: 2, desc: 'It beats in your hand. Unlocks Heartbloom.', req: (s) => s.up.cellar });
up({ id: 'trowel', name: 'Trowel', cost: 1e6, fx: { flag: 'trowel' }, act: 2, desc: 'For weeding. Click weeds to hit them.', req: (s) => s.flags.weedSeen });
up({ id: 'graft_teeth', name: 'Graft: teeth', cost: 5e6, sapCost: 20, fx: { click: 5 }, act: 2, desc: 'The daisies bite down when you water them. Watering ×5.', req: (s) => s.sap >= 5 || s.up.graft_teeth });
up({ id: 'graft_veins', name: 'Graft: veins', cost: 2e7, sapCost: 60, fx: { all: 3 }, act: 2, desc: 'Everything is connected now. All flowers ×3.', req: (s) => s.up.graft_teeth });
up({ id: 'graft_eyes', name: 'Graft: eyes', cost: 6e7, sapCost: 150, fx: { flag: 'eyes' }, act: 2, desc: 'The flowers watch for rot and point it out. Rot spreads half as fast.', req: (s) => s.up.graft_veins });
up({ id: 'graft_tongues', name: 'Graft: tongues', cost: 2e8, sapCost: 400, fx: { sap: 3 }, act: 2, desc: 'They lick the sap from the roots. Sap ×3.', req: (s) => s.up.graft_eyes });
up({ id: 'motherseed', name: 'Her seed', cost: 6e8, sapCost: 900, fx: {}, act: 2, desc: 'She wants to be closer to you. Unlocks Motherroot.', req: (s) => s.b.heart >= 10 });
up({ id: 'graft_spine', name: 'Graft: spine', cost: 3e9, sapCost: 3000, fx: { all: 4 }, act: 2, desc: 'They stand up straighter. So do the sprouts. All flowers ×4.', req: (s) => s.up.graft_tongues && s.b.mother >= 3 });
up({ id: 'shears', name: 'Garden shears', cost: 2e9, sapCost: 2500, fx: { flag: 'shears' }, act: 2, desc: 'Sharp enough for anything. Hit harder, and hit further.', req: (s) => s.flags.libraryOpen });
up({ id: 'breakglass', name: 'Break the glass', cost: 6e9, sapCost: 5000, fx: { flag: 'breakglass' }, act: 2, desc: 'There is no door. There never was.', req: (s) => s.up.shears && s.replants >= 2 });

// --- heirlooms: bought with seeds, kept when you replant
const hl = (o) => up({ cur: 'seeds', act: 2, heirloom: true, ...o });
hl({ id: 'h_remember', name: 'Remember the light', cost: 1, fx: { flag: 'keepSenses' }, desc: 'Wake up with all your senses.', req: (s) => s.replants >= 1 });
hl({ id: 'h_sprouts', name: 'Old friends', cost: 2, fx: { flag: 'startSprouts' }, desc: 'Wake up with 10 sprouts.', req: (s) => s.replants >= 1 });
hl({ id: 'h_keys', name: 'Spare keys', cost: 3, fx: { flag: 'keepRooms' }, desc: 'Keep every room unlocked.', req: (s) => s.replants >= 1 });
hl({ id: 'h_offline', name: 'Deep roots', cost: 4, fx: { offline: 2 }, desc: 'Time away counts double.', req: (s) => s.replants >= 1 });
hl({ id: 'h_hands', name: 'Muscle memory', cost: 6, fx: { click: 3 }, desc: 'Watering ×3, forever.', req: (s) => s.replants >= 1 });
hl({ id: 'h_sap', name: 'Old blood', cost: 10, fx: { sap: 2 }, desc: 'Sap ×2, forever.', req: (s) => s.replants >= 1 });
hl({ id: 'h_all', name: 'Perennial', cost: 25, fx: { all: 3 }, desc: 'All flowers ×3, forever.', req: (s) => s.replants >= 2 });
hl({ id: 'h_all2', name: 'Evergreen', cost: 80, fx: { all: 5 }, desc: 'All flowers ×5, forever.', req: (s) => s.replants >= 3 });

// --- act three: ash, bought from what you burn
const ash = (o) => up({ cur: 'ash', act: 3, ...o });
ash({ id: 'burner', name: 'Weed burner', cost: 30, fx: { flag: 'burner' }, desc: 'A gas torch for the garden. Hold the mouse button.', req: (s) => s.act >= 3 });
ash({ id: 'dmg0', name: 'Whetstone', cost: 20, fx: { dmg: 2 }, desc: 'Everything you hold hits ×2.', req: (s) => s.act >= 3 });
ash({ id: 'dmg1', name: 'Serrated edge', cost: 120, fx: { dmg: 3 }, desc: 'Damage ×3.', req: (s) => s.up.dmg0 });
ash({ id: 'dmg2', name: 'Hotter gas', cost: 600, fx: { dmg: 4 }, desc: 'Damage ×4.', req: (s) => s.up.dmg1 && s.up.burner });
ash({ id: 'dmg3', name: 'White flame', cost: 4000, fx: { dmg: 6 }, desc: 'Damage ×6.', req: (s) => s.up.dmg2 });
ash({ id: 'dmg4', name: 'Sunfire', cost: 30000, fx: { dmg: 10 }, desc: 'Damage ×10. You are the lamp now.', req: (s) => s.up.dmg3 });
ash({ id: 'armour0', name: 'Gardening gloves', cost: 40, fx: { armour: 0.7 }, desc: 'Take 30% less damage.', req: (s) => s.act >= 3 });
ash({ id: 'armour1', name: 'Bark skin', cost: 900, fx: { armour: 0.5 }, desc: 'Take half damage.', req: (s) => s.up.armour0 });
ash({ id: 'armour2', name: 'Thorn coat', cost: 9000, fx: { armour: 0.4, flag: 'thorns' }, desc: 'Take far less damage, and things that touch you bleed.', req: (s) => s.up.armour1 });
ash({ id: 'seedgun', name: 'Seed spitter', cost: 300, fx: { flag: 'seedgun' }, desc: 'Right click spits seeds that burst into thorns.', req: (s) => s.up.burner });
ash({ id: 'rate0', name: 'Quick hands', cost: 250, fx: { rate: 1.6 }, desc: 'Attack 60% faster.', req: (s) => s.up.dmg0 });
ash({ id: 'rate1', name: 'Quicker hands', cost: 5000, fx: { rate: 1.8 }, desc: 'Attack faster still.', req: (s) => s.up.rate0 });
ash({ id: 'army0', name: 'The sprouts remember', cost: 500, fx: { flag: 'army' }, desc: 'Your sprouts fight beside you.', req: (s) => s.up.seedgun });
ash({ id: 'army1', name: 'They remember everything', cost: 12000, fx: { flag: 'army2' }, desc: 'Your sprouts fight much harder.', req: (s) => s.up.army0 });
ash({ id: 'heal', name: 'Photosynthesis', cost: 1500, fx: { flag: 'regen' }, desc: 'Heal while standing in light.', req: (s) => s.up.armour0 });
ash({ id: 'final', name: 'Go to her', cost: 60000, fx: { flag: 'final' }, desc: 'The heart of the garden. She is waiting.', req: (s) => s.up.dmg4 || s.kills >= 400 });

export const UPGRADES = U;
export const UP = Object.fromEntries(U.map((u) => [u.id, u]));
