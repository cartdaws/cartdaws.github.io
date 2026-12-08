// Bright Side Clinic: what you can buy, what things are worth.
// A node's name and desc can be a list: one entry per act, so the board can change its tune.

const N = [];
const node = (o) => N.push({ cur: 'sparkle', act: 1, max: 1, g: 2, req: [], ...o });

// ---- the first wing: sparkle (things, plants, you)
node({ id: 'speed', name: ['Happy hum', 'Happy hum', 'Hungry hum'], stat: 'speed', mul: 1.25, base: 6, g: 1.45, max: 20, x: 0, y: 0,
  desc: ['The centrifuges spin a little faster. +25% speed.', 'The machines work faster. +25% speed.', 'They empty quicker. +25% speed.'] });
node({ id: 'bag', name: 'Roomy pockets', stat: 'bag', add: 1, base: 10, g: 1.7, max: 8, x: -1, y: -1, req: ['speed'], desc: 'Carry one more thing at a time.' });
node({ id: 'yield', name: ['Gentle suction', 'Firm suction', 'Thorough suction'], stat: 'spMult', mul: 1.25, base: 16, g: 1.55, max: 12, x: 0, y: -1, req: ['speed'],
  desc: ['Coax out 25% more sparkle.', 'Draw out 25% more sparkle.', 'Leave nothing behind. +25% sparkle.'] });
node({ id: 'spinner', name: 'Another centrifuge', stat: 'spinners', add: 1, base: 14, g: 2.6, max: 3, x: 1, y: -1, req: ['speed'],
  desc: 'One more centrifuge in the back room. Spin more things at once.' });
node({ id: 'shoes', name: 'Squeaky shoes', stat: 'walk', mul: 1.08, base: 14, g: 1.6, max: 10, x: -2, y: -2, req: ['bag'], desc: 'Walk 8% faster.' });
node({ id: 'spawn', name: ['Lost property', 'Lost property', 'Nobody needs these now'], stat: 'spawn', mul: 1.2, base: 30, g: 1.65, max: 12, x: -1, y: -2, req: ['bag'],
  desc: ['20% more things to find around town.', '20% more things lying around town.', 'Their belongings lie everywhere. 20% more.'] });
node({ id: 'tank', name: 'Bigger jars', stat: 'tank', add: 2, base: 20, g: 1.7, max: 10, x: 0, y: -2, req: ['yield'], desc: 'Each jar holds two more helpings before it needs taking to the still.' });
node({ id: 'hopper', name: ['Loading tray', 'Loading tray', 'Queue'], stat: 'hopper', add: 1, base: 28, g: 1.9, max: 5, x: 1, y: -2, req: ['spinner'], desc: 'Each centrifuge (and chair) holds one more thing waiting its turn.' });
node({ id: 'self', name: ['Try it yourself', 'Try it yourself', 'Again'], stat: 'self', add: 1, base: 35, x: 2, y: -2, req: ['spinner'],
  desc: ['Unlocks the test chair. Just a little tingle. Totally safe.', 'The test chair. You know what it does.', 'The test chair. There is not much left to take.'] });
node({ id: 'reach', name: 'Long arms', stat: 'reach', add: 0.6, base: 60, g: 1.8, max: 5, x: -3, y: -3, req: ['shoes'], desc: 'Pick things up from further away.' });
node({ id: 'respawn', name: ['Tidy town', 'Tidy town', 'Quiet town'], stat: 'respawn', mul: 1.25, base: 90, g: 1.7, max: 10, x: -2, y: -3, req: ['spawn'], desc: 'Things turn up around town 25% faster.' });
node({ id: 'box', name: ['Donation box', 'Donation box', 'Donation box'], stat: 'box', add: 1, base: 90, g: 1.4, max: 25, x: -1, y: -3, req: ['spawn'],
  desc: ['Kind neighbours leave something in the box by the door now and then. Even while you\'re away!', 'Neighbours still leave things in the box by the door.', 'Things still turn up in the box. You don\'t ask who brings them.'] });
node({ id: 'chute', name: 'Drop chute', stat: 'chute', add: 1, base: 120, x: 0, y: -3, req: ['tank'], desc: 'A chute in reception. Drop things in and the centrifuges help themselves. The donation box empties into it too.' });
node({ id: 'pipes', name: 'Copper pipes', stat: 'pipes', add: 1, base: 240, x: 1, y: -3, req: ['hopper', 'chute'], desc: 'Pipes from every centrifuge (and chair) to the still. No more carrying jars!' });
node({ id: 'bottler', name: 'Bottling arm', stat: 'bottler', add: 1, base: 650, x: 2, y: -4, req: ['pipes'], desc: 'The still bottles its own sparkle and puts it straight in the till. Nothing left to carry!' });
node({ id: 'still', name: ['Hotter still', 'Hotter still', 'Hotter still'], stat: 'still', mul: 1.5, base: 30, g: 1.8, max: 8, x: 1, y: 0, req: ['speed'], desc: 'The still turns jars into sparkle 50% faster.' });
node({ id: 'steady', name: ['Steady hands', 'Steady hands', 'You can take it'], stat: 'selfMult', mul: 1.6, base: 150, g: 1.8, max: 6, x: 2, y: -3, req: ['self'],
  desc: ['The test chair gives 60% more. You feel great!', 'The test chair gives 60% more. You feel fine.', 'The test chair gives 60% more. You don\'t feel much.'] });
node({ id: 'shine', name: ['Polish', 'Refine', 'Distil'], stat: 'spMult', mul: 2, base: 450, g: 3.2, max: 4, x: 0, y: -4, req: ['chute'], desc: 'Sparkle is worth double.' });
node({ id: 'study', name: 'Wellness study', stat: 'study', add: 1, base: 1800, x: 1, y: -5, req: ['shine', 'pipes'], keep: true,
  desc: 'Open the clinic to the public. Paid volunteers, a nice waiting room, biscuits. Things will never be the same!' });
// the garden, the helper, and lucky finds
node({ id: 'garden', name: ['Flower beds', 'Flower beds', 'Plots'], stat: 'beds', add: 2, base: 25, x: -2, y: -1, req: ['speed'],
  desc: ['Two flower beds out front. Plant something, come back later, pick a whole bunch. They grow while you\'re away too!', 'Two flower beds out front. They grow while you\'re away.', 'Two plots out front. Things come up in them.'] });
node({ id: 'beds', name: ['More beds', 'More beds', 'More plots'], stat: 'beds', add: 1, base: 70, g: 2.1, max: 4, x: -3, y: -2, req: ['garden'], desc: 'One more bed out front.' });
node({ id: 'grow', name: ['Plant food', 'Plant food', 'Rich soil'], stat: 'grow', mul: 1.3, base: 45, g: 1.7, max: 12, x: -3, y: -1, req: ['garden'],
  desc: ['Beds grow 30% faster.', 'Beds grow 30% faster.', 'The soil is very rich here now. 30% faster.'] });
node({ id: 'bunch', name: ['Big bunches', 'Big bunches', 'Thick roots'], stat: 'bunch', add: 1, base: 160, g: 2.2, max: 5, x: -4, y: -3, req: ['beds'], desc: 'Each bed gives one more thing when you pick it.' });
node({ id: 'lucky', name: ['Lucky clover', 'Lucky clover', 'Glint'], stat: 'gold', mul: 1.45, base: 55, g: 1.9, max: 8, x: -3, y: -4, req: ['respawn'],
  desc: ['Golden things turn up 45% more often. Each is worth eight times as much!', 'Golden things turn up 45% more often. Worth eight times as much.', 'Some things still shine. 45% more often.'] });
node({ id: 'helper', name: ['Wind-up helper', 'Wind-up helper', 'It keeps going'], stat: 'helper', add: 1, base: 260, x: -1, y: -4, req: ['box'],
  desc: ['A little tin helper toddles round town picking things up and pops them in the donation box. Even while you\'re away!', 'Your tin helper picks things up and fills the donation box.', 'You never wound it this tight. It doesn\'t stop.'] });
node({ id: 'springs', name: ['Tighter springs', 'Tighter springs', 'Tighter'], stat: 'helpSpeed', mul: 1.3, base: 380, g: 1.8, max: 8, x: -2, y: -4, req: ['helper'], desc: 'Your helper walks 30% faster and carries one more thing.' });

// ---- the second wing: joy (people)
const jo = (o) => node({ cur: 'joy', act: 2, ...o });
jo({ id: 'machine', name: ['Another chair', 'Another chair', 'Another chair'], stat: 'machines', add: 1, base: 6, g: 2.3, sp2: 400, g2: 3, max: 5, x: 6, y: 0,
  desc: ['One more extraction chair in the back room. Everyone deserves a turn!', 'One more chair in the back room.', 'One more chair. They are never empty for long.'] });
jo({ id: 'ads', name: ['Flyers', 'Flyers', 'Word of mouth'], stat: 'ads', mul: 1.3, base: 4, g: 1.55, sp2: 150, g2: 1.9, max: 15, x: 4, y: 0, desc: ['Volunteers come 30% more often.', 'Volunteers come 30% more often.', 'People come 30% more often. Somehow they still come.'] });
jo({ id: 'joyYield', name: ['Deeper reading', 'Deeper reading', 'Wring'], stat: 'joyMult', mul: 1.3, base: 5, g: 1.6, sp2: 250, g2: 1.9, max: 25, x: 5, y: 0, desc: ['Get 30% more joy from each volunteer.', 'Get 30% more joy from each volunteer.', 'Get 30% more joy out of each one.'] });
jo({ id: 'straps', name: ['Comfy straps', 'Straps', 'Buckles'], stat: 'escape', mul: 0.8, base: 8, g: 1.65, sp2: 300, g2: 2, max: 12, x: 4, y: -1, req: ['ads'], desc: ['For their safety. 20% fewer people wander off mid-session.', '20% fewer escapes.', '20% fewer escapes. They pull so hard.'] });
jo({ id: 'checkin', name: 'Self check-in', stat: 'checkin', add: 1, base: 30, sp2: 3000, x: 5, y: -1, req: ['ads'], desc: 'Volunteers find an empty chair by themselves and sit down.' });
jo({ id: 'tea', name: ['Sleepy tea', 'Sleepy tea', 'Something in the tea'], stat: 'tea', mul: 1.25, base: 18, g: 1.7, sp2: 800, g2: 2, max: 10, x: 6, y: -1, req: ['joyYield'], desc: ['People relax. Sessions with people run 25% faster.', 'Sessions with people run 25% faster.', 'They stop struggling sooner. 25% faster.'] });
jo({ id: 'calm', name: ['Soft slippers', 'Soft slippers', 'Short leash'], stat: 'flee', mul: 0.88, base: 14, g: 1.7, sp2: 600, g2: 2, max: 8, x: 3, y: -2, req: ['straps'], desc: 'People who wander off move 12% slower.' });
jo({ id: 'invite', name: 'Friendly chat', stat: 'invite', add: 1, base: 30, sp2: 2500, x: 4, y: -2, req: ['straps'], desc: 'Invite people you meet in town. They\'ll follow you back.' });
jo({ id: 'nerve', name: ['Good reputation', 'Good reputation', 'Nobody talks'], stat: 'fearCap', add: 10, base: 25, g: 1.8, sp2: 1500, g2: 2, max: 10, x: 5, y: -2, req: ['checkin'], desc: ['People take longer to get nervous about the clinic.', 'People take longer to get nervous about the clinic.', 'The town takes longer to notice.'] });
jo({ id: 'waiting', name: 'More chairs in reception', stat: 'waiting', add: 2, base: 45, g: 2.2, sp2: 4000, g2: 3, max: 3, x: 6, y: -2, req: ['tea'], desc: 'Two more seats in the waiting room.' });
jo({ id: 'smile', name: ['Big smiles', 'Big smiles', 'Fixed smiles'], stat: 'joyMult', mul: 2, base: 450, g: 3.2, sp2: 15000, g2: 3.5, max: 8, x: 5, y: -3, req: ['nerve'], desc: 'Joy is worth double.' });
jo({ id: 'deep', name: 'Deep extraction', stat: 'deep', add: 1, base: 500, sp2: 50000, x: 5, y: -4, req: ['smile'], keep: true,
  desc: ['Go all the way.', 'Go all the way down, past the joy, to the part that makes them them.', 'Go all the way.'] });

// ---- the third wing: souls
const so = (o) => node({ cur: 'soul', act: 3, ...o });
so({ id: 'furnace', name: 'Furnace', stat: 'furnace', add: 1, base: 1, x: 8, y: 0, desc: 'The old boiler in the back room. What\'s left of them goes in here, and a little more comes out.' });
so({ id: 'soulYield', name: 'Finer filters', stat: 'soulMult', mul: 1.4, base: 3, g: 1.85, sp2: 15000, g2: 2, max: 20, x: 9, y: 0, desc: '40% more of them in every jar.' });
so({ id: 'sack', name: 'Big sack', stat: 'sack', add: 1, base: 5, g: 2.5, sp2: 30000, g2: 2.5, max: 3, x: 8, y: -1, req: ['furnace'], desc: 'Bring one more person at a time. They don\'t have to walk.' });
so({ id: 'locks', name: 'Locks', stat: 'locks', add: 1, base: 12, sp2: 60000, x: 9, y: -1, req: ['soulYield'], desc: 'The front door is locked now. Anyone who runs has to fight it first.' });
so({ id: 'lure', name: 'Porch light', stat: 'lure', mul: 1.5, base: 20, g: 1.8, sp2: 50000, g2: 1.9, max: 8, x: 10, y: -1, req: ['soulYield'], desc: 'They come to the light. 50% more arrivals.' });
so({ id: 'quiet', name: 'Lullaby', stat: 'hunt', mul: 0.88, base: 30, g: 1.8, sp2: 60000, g2: 1.9, max: 8, x: 8, y: -2, req: ['sack'], desc: 'It moves 12% slower.' });
so({ id: 'final', name: 'The last subject', stat: 'final', add: 1, base: 1600, sp2: 1500000, x: 9, y: -3, req: ['locks', 'quiet', 'lure'], desc: 'There is one person in this town you haven\'t tried yet.' });

// ---- findings: kept when the clinic moves town
const fi = (o) => node({ cur: 'findings', keep: true, ...o });
fi({ id: 'f_all', name: 'Published paper', stat: 'allMult', mul: 1.25, base: 2, g: 1.7, max: 20, x: -5, y: 0, desc: 'Everything is worth 25% more, in every town.' });
fi({ id: 'f_speed', name: 'Better wiring', stat: 'speed', mul: 1.3, base: 2, g: 1.7, max: 10, x: -6, y: -1, req: ['f_all'], desc: 'Machines are 30% faster, in every town.' });
fi({ id: 'f_bag', name: 'Doctor\'s bag', stat: 'bag', add: 2, base: 2, g: 2, max: 5, x: -5, y: -1, req: ['f_all'], desc: 'Carry two more things, in every town.' });
fi({ id: 'f_chairs', name: 'Moving van', stat: 'machines', add: 1, base: 4, g: 3, max: 3, x: -4, y: -1, req: ['f_all'], desc: 'Bring a chair with you. One more chair, in every town.' });
fi({ id: 'f_box', name: 'Charity', stat: 'boxMult', mul: 2, base: 3, g: 2, max: 8, x: -6, y: -2, req: ['f_speed'], desc: 'The donation box fills twice as fast, in every town.' });
fi({ id: 'f_find', name: 'Peer review', stat: 'findMult', mul: 1.3, base: 5, g: 1.9, max: 10, x: -5, y: -2, req: ['f_bag'], desc: 'Get 30% more findings each time you move.' });
fi({ id: 'f_ads', name: 'Good references', stat: 'ads', mul: 1.5, base: 4, g: 2, max: 6, x: -4, y: -2, req: ['f_chairs'], act: 2, desc: 'People come 50% more often, in every town.' });

export const NODES = N;
export const NODE = Object.fromEntries(N.map((n) => [n.id, n]));
export const pick = (v, act) => (Array.isArray(v) ? v[Math.min(v.length, act) - 1] : v);

export const BASE = {
  speed: 1, bag: 4, spMult: 1, machines: 1, spinners: 1, still: 1, bottler: 0, walk: 1, spawn: 1, tank: 4, hopper: 3, self: 0, reach: 1.6, respawn: 1, box: 0,
  chute: 0, pipes: 0, selfMult: 1, study: 0, ads: 1, joyMult: 1, escape: 1, checkin: 0, tea: 1, flee: 1, invite: 0, fearCap: 24,
  waiting: 4, deep: 0, furnace: 0, soulMult: 1, sack: 1, locks: 0, lure: 1, hunt: 1, final: 0, allMult: 1, boxMult: 1, findMult: 1,
  beds: 0, grow: 1, bunch: 3, gold: 0.03, helper: 0, helpSpeed: 1,
};
export const MAX_BEDS = 6;
export const GROW_TIME = 30; // seconds for a bed to come up, before plant food

// things you can put in a chair. sp/joy/soul: what one gives. t: seconds it takes.
export const ITEMS = {
  flower: { name: 'flower', sp: 4, t: 1.5 },
  toy: { name: 'teddy', sp: 10, t: 2.5 },
  shroom: { name: 'glowcap', sp: 24, t: 3.5 },
  musicbox: { name: 'music box', sp: 100, t: 6 },
  gflower: { name: 'golden flower', sp: 32, t: 1.5, gold: 1 },
  gtoy: { name: 'golden teddy', sp: 80, t: 2.5, gold: 1 },
  gshroom: { name: 'golden glowcap', sp: 192, t: 3.5, gold: 1 },
  person: { name: 'volunteer', sp: 15, joy: 5, t: 9 },
  deep: { name: 'person', sp: 20, joy: 6, soul: 4, t: 12 },
};
export const CUR = { sparkle: 'sparkle', joy: 'joy', soul: 'souls', findings: 'findings' };
export const TOWNS = ['Puddingham', 'Little Hollow', 'Greywater', 'Saltmarsh'];
