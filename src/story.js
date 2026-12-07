// Everything the game says. Please don't read this before playing.
import { fmtTime, clock } from './num.js';

export const TITLE = 'Bloomhaven';

export const INTRO = [
  'You wake up.',
  'It is warm, and it smells of soil.',
  'There is a flower.',
];
// what the dark says while you feel around
export const DARK = {
  1: 'Your fingers find something soft.',
  3: 'It leans into your hand.',
  6: 'Petals. You are counting petals.',
  9: 'It is warm. It likes this.',
};
// what waking up says after each replant
export const REWAKE = [
  ['You wake up.', 'It is warm, and it smells of soil.', 'There is a flower.'],
  ['You wake up.', 'It is warm, and it smells of soil.', 'There is a flower. You have done this before.'],
  ['You wake up again.', 'The soil is wet.', 'There is a flower. She is counting.'],
  ['You wake up again.', 'You can still taste the soil.', 'There is a flower. It remembers you.'],
  ['You wake up.', 'You never really slept.', 'There is a flower. There is always a flower.'],
];

export const SENSE = {
  sight: 'You open your eyes. A little glasshouse, and a little flower, just for you.',
  hearing: 'A music box is playing somewhere. It is lovely.',
  color: 'Morning light pours in. Everything is so green!',
  legs: 'Your legs are stiff, as if you had been kneeling here a long time.',
  touch: 'Your hands know what to do.',
};

export const ROOM = {
  hall: 'The key turns. The Long Hall smells of roses.',
  sunroom: 'The Sun Room! The lamp in the dome is so bright you cannot look at it for long.',
  library: 'The Seed Library. Rows of little drawers, and a desk with a locked cabinet.',
  cellar: 'The hatch in the nursery floor is open. Warm air comes up from below.',
};

// Letters from Mother, at milestones. key: [condition text id, text]
export const MOTHER = {
  first: 'Good morning, little gardener! Welcome to Bloomhaven. Water the flowers and they will love you back. ♥ Mother',
  sprout: 'The sprouts are here to help! Be kind to them. They are very small. ♥ Mother',
  hall: 'You are doing SO well. I knew you would. The last gardener was slow. ♥ Mother',
  sunroom: 'Please don\'t look at the lamp. It is not for looking at. ♥ Mother',
  library: 'Read as much as you like, sweetheart. Not the cabinet. ♥ Mother',
  moon: 'Moonblooms are shy, like you were. Don\'t stare at them. ♥ Mother',
  compost: 'Some sprouts are ready to help in a different way. Don\'t be sad. It\'s what they\'re for. ♥ Mother',
  act2: 'Oh dear. You saw. That\'s alright. Everyone sees, eventually. Keep watering. ♥ Mother',
  heart: 'Can you feel them beating? That\'s me. I\'m in all of them. ♥ Mother',
  replant: 'You can always start again. You always do. ♥ Mother',
  trowel: 'Weeds are just flowers nobody wanted. Hit them anyway. ♥ Mother',
  shears: 'What are those for, sweetheart? Put them down. ♥ Mother',
};

export const SPROUT_LINES = [
  'hi!!', 'water water water!', 'we love you!', 'do you like it here?', 'you\'re the best gardener!',
  'the flowers are happy!', 'can I help?', 'yay!', 'we like you more than the last one',
  'the last one liked it here too', 'don\'t go in the cellar :)', 'mother is watching! say hi!',
];
export const SPROUT_LINES_2 = [
  'it\'s cold in the soil', 'my name was Daniel', 'please don\'t compost me', 'i had a dog. is my dog ok?',
  'i came in for a sunflower', 'how long have I been here', 'she makes us small', 'it doesn\'t hurt after the first day',
  'you\'re going to be one of us', 'i can still feel my legs', 'we were all gardeners', 'she sings to us at night',
];
export const SPROUT_NIGHT = (t) => [
  `it's ${t}. you should be asleep`, 'why are you still up?', 'mother doesn\'t sleep either',
  'we can see you through the screen', `${t}... the soil is loudest at ${t}`,
];

export const COMPOST = [
  'A sprout hopped into the compost bin! It\'s helping the soil! :)',
  'Another sprout helped the soil. You heard it giggle. Then a crunch.',
  'A sprout looked at you before it jumped in. It was crying.',
];
export const COMPOST_2 = [
  'The bin took another one. Sap runs down the side.',
  'It screamed this time. They don\'t usually scream.',
  'Composted. The bin is warm and it is breathing.',
];

// The previous gardener. Each letter hides a number. The cabinet wants them in order.
export const WREN = {
  nursery: { day: 14, text: 'Day 14.\nThe daisies sang this morning! I counted EIGHT new buds on the table. Mother says I\'m her favourite.\n— Wren' },
  hall: { day: 3, text: 'Day 3.\nI found SIX sprouts asleep in the roses, in a little pile. So cute!! Mother says not to wake them.\n— Wren' },
  sunroom: { day: 21, text: 'Day 21.\nI tried to look at the lamp. FOUR seconds. Then I couldn\'t see for an hour. There is something in the dome.\n— Wren' },
  library: { day: 9, text: 'Day 9.\nThe hatch in the floor is TWO steps from the table. It was warm. I didn\'t open it. I\'m going to tomorrow.\n— Wren' },
};
export const CODE = '6284'; // days 3, 9, 14, 21
export const CABINET_HINT = 'A small brass dial with four numbers. Scratched into the wood: "my days, in order"';
export const CABINET_OPEN = 'Inside: a photograph of a person kneeling at the table where you woke up. Their hands are in the soil up to the wrists. On the back:\n\n"She doesn\'t let you leave. She plants you. The sprouts are us. The flowers are us. The glass is the only thing that isn\'t. If you are reading this, break it.\n— Wren, Day 40"\n\nThere is a key drawn on the back, shaped like a pair of shears.';

export const WREN_CELLAR = 'Something is tangled in the roots against the far wall. It has a name badge. It says WREN.';

export const CRASH1 = 'Bloomhaven is not responding';
export const AFTER_CRASH = [
  'You wake up.',
  'It is warm, and it smells of meat.',
  'There is a flower. It has been waiting.',
];
export const ACT2_START = 'The colours are wrong. The music is slower. The hatch in the nursery floor is open, and something down there is beating.';

export const BLIGHT = 'Rot! A plant is going bad. Click it before it spreads.';
export const WEED = 'Something crawled out of the cellar and into the pots.';

export const REPLANT_ASK = 'Replant the greenhouse? Everything grows back from nothing. You will forget. She won\'t. You keep your seeds.';

export const ACT3_START = [
  'The glass breaks.',
  'There is no outside. There is only more garden: red, wet and enormous, under a sky made of petals.',
  'The things out here used to be gardeners. They have flowers where their faces were.',
  'You have shears. You have fire. You are not small any more.',
];
export const MOTHER3 = [
  'Come back inside, sweetheart.', 'You\'re hurting them. They\'re your brothers and sisters.',
  'I made you. I can make you again.', 'Every one of them was a gardener like you.',
  'You will be so beautiful in the soil.', 'Look at you. So strong. I\'m so proud.',
];
export const BOSS = 'In the middle of the garden, a flower the size of a house opens. Inside, it has a face, and it is smiling at you.';
export const ENDING = [
  'She is quiet now.',
  'The garden is burning. The sprouts are standing in the ashes, getting taller. They look like people again.',
  'One of them is wearing a name badge. It says WREN. They wave at you.',
  'You walk until there is grass that is only grass, and a sky that is only sky.',
  'You only came here for a flower.',
];

export function awayText(act, secs, got) {
  const t = fmtTime(secs), now = clock();
  if (act <= 1) return `Welcome back! You were away for ${t}. The flowers made ${got} petals while you were gone. They missed you!`;
  if (act === 2) return `You were gone for ${t}. It's ${now} now. Something watered the flowers while you were away: ${got} petals. The soil has fingerprints in it.`;
  return `${t}. You left them for ${t}. It's ${now}. She noticed.`;
}

export function nightText(h) {
  const t = clock();
  if (h >= 0 && h < 5) return `It's ${t}. The lamp in the dome has dimmed. Everyone is watching you play.`;
  return `It's getting late (${t}). The flowers are closing up.`;
}
