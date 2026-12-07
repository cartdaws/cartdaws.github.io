// Everything the game says. Please don't read this before playing.
import { fmtTime, clock } from './num.js';

export const TITLE = 'Mossbottom';

export const INTRO = [
  'The coach left you at the end of the lane.',
  'Nan\'s cottage is very small, and very warm, and smells of soup.',
  'Nan is having a lie-down. She left you a letter on the table.',
];

// Nan's letters, in the order they arrive. The newest sits on the table.
export const NAN = {
  hello: 'Hello, my little dumpling!\n\nI\'m so glad your mum let you come for the winter. Make yourself at home.\n\nUnder the hatch is the Mossbottom. It\'s where the glimmer grows: little shiny bits that keep the hearth warm. Take my lantern and bring back as much as you can. Come back up the rope before the lantern runs dry, there\'s a good child.\n\nPin anything you want on the board and I\'ll see about it.\n\nLove, Nan x',
  first: 'Well done, dumpling! The hearth is purring.\n\nThe deeper you go, the shinier the glimmer. But mind the dark. Always keep the lantern lit.\n\nLove, Nan x',
  hush: 'Oh, you\'ve met the Hushes! Don\'t mind them, they\'re shy. They won\'t come into the light. Just don\'t let the light go out.\n\nLove, Nan x\n\nP.S. They don\'t bite. Much.',
  sprites: 'I see you\'ve made friends with the moss sprites. They\'ll keep foraging while you sleep. They\'re very loyal. They used to be very naughty, but they\'re very loyal now.\n\nNan x',
  deep: 'Floor five! Nobody\'s been that deep in years. Not since Pip.\n\nNan x',
  sleep: 'You were talking in your sleep, dumpling. You said "let me out." Funny thing to say in a nice warm bed.\n\nNan x',
  eight: 'Almost there now. Almost deep enough.\n\nThe hearth is so hungry this winter.\n\nNan',
  trunk: 'Have you been in my trunk?\n\nThat\'s alright. You\'d have found out eventually. They always do.\n\nKeep going down. You\'re nearly ripe.\n\nNan',
};
export const NAN2 = [
  'NAN IS UNDER THE FLOOR NOW\n\n(the letter is written in something brown. it is still wet.)',
  'dumpling\n\nwhy did you light them\nthey were children once\nthey were MY children\n\ncome down to me',
  'it is {time}. you should be in bed. i can hear you walking about.',
  'the hearth is not a fireplace\nthe hearth is a mouth\n\nNan x',
];
export const NAN3 = [
  'There is no letter. There is a tooth on the table. It is a child\'s tooth.',
  'There is no letter. Somebody has scratched GO DOWN into the wood, over and over.',
];

// The ones who came before. The act-one notes hide the numbers for Nan's trunk.
export const NOTES = {
  2: 'If you find this, I\'m Pip. I\'m nine.\nNan says I\'m her FOURTH helper. I asked where the other three went. She said "home."',
  4: 'Pip again. I counted the Hushes on floor four today. There were SEVEN. One of them had my friend Juniper\'s hair clip stuck in it.',
  6: 'Nan\'s trunk is locked with numbers. I watched her open it once. Her fingers went to the ONE first. Then my numbers, in the order I wrote them down.',
  8: 'The last number is how many eyes they have. Look at their faces next time. Look properly.\n\nI don\'t want to go down any more. Nan says I have to. She says I\'m nearly ripe.\n— Pip',
  11: 'my lantern went out on floor eleven. they didn\'t eat me. they hugged me. they hugged me for a long time and then i was one of them.\n\nit\'s soft in here. it doesn\'t hurt. please don\'t burn me.',
  13: 'There is a room down here full of shoes. Children\'s shoes. Nan\'s handwriting on the labels.',
  15: 'If you can read this you can still think. Good. Most of us can\'t any more.\nThe glimmer is us. It\'s what\'s left when the Hearth is finished with you. She burns it to stay alive.\n— J.',
  17: 'Nan isn\'t Nan. Nan was the first. The Hearth wore her like a coat and it liked it so much it kept her.',
  19: 'Floor twenty is where the floor stops being floor.',
  22: 'You\'re strong now. Stronger than her, maybe. She knows. That\'s why she\'s scared.\n— Pip (what\'s left)',
  25: 'Don\'t feel bad. Every one you burn goes free. I promise. We\'ve been waiting so long for someone to bring a light down here and not go out.',
  28: 'She\'s under the cottage. She\'s always been under the cottage.',
};
export const CODE = '1472'; // one, then Pip's FOURTH and SEVEN, then two button eyes
export const TRUNK_HINT = 'A brass lock with four little number wheels.';
export const TRUNK_OPEN = 'Inside: a ledger in Nan\'s handwriting.\n\n"Winter 1961: Edie. Ripe at floor 9.\nWinter 1972: Thomas. Ripe at floor 11.\nWinter 1988: Juniper. Ripe at floor 10.\nWinter 2003: Pip. Ripe at floor 10.\n..."\n\nThe last line is in fresh ink. It doesn\'t have a name yet. It has today\'s date: {date}.\n\nUnder the ledger is a jar of glimmer someone hid. It hums when you hold it.\n(Glimmer is worth 50% more from now on.)';

export const CAUGHT = [
  'It hugged you. It was so soft.',
  'The light went out, and something held your hand all the way back up the rope.',
  'You woke up in bed. Your pockets were lighter. Your hand smelled of felt.',
];
export const BLACKOUT = 'The lantern went out. You found the rope by feel.';

export const CRASH = 'Mossbottom is not responding';
export const AFTER_CRASH = [
  'You wake up in bed.',
  'The hearth is red. The chair is rocking. Nobody is in it.',
  'The letter on the table is not in Nan\'s handwriting any more.',
];
export const ACT2 = 'The hatch is open on its own. Something under the floor is breathing. There are new things to pin on the board: you can fight back now.';
export const CRASH2 = 'Mossbottom has stopped working';
export const ACT3 = [
  'Floor twenty has no floor.',
  'You fall a long way, and land on something soft, and it screams.',
  'There are hundreds of them now. They are not hiding from the light any more. They are running at it.',
  'Good. So are you.',
];
export const BOSS = 'The floor here is warm and the walls are breathing. In the middle of the room, something wearing Nan\'s shawl and Nan\'s glasses and most of Nan\'s face stands up. "There you are, dumpling. Ripe at last."';
export const BOSS_TAUNTS = ['Come and give Nan a hug.', 'You were always my favourite.', 'I\'ll knit you a new face.', 'It doesn\'t hurt after the first winter.', 'Stop wriggling, dumpling.'];
export const ENDING = [
  'The hearth goes out.',
  'All through the Mossbottom, the Hushes sit down where they are and come undone, stitch by stitch. What climbs out of them is very small, and very tired, and blinking.',
  'One of them is wearing a hair clip. One of them says "I\'m Pip. I\'m nine."',
  'You lead them up the rope, one at a time, into a cottage that is just a cottage.',
  'Outside it is {time} on {date}, and very cold, and the sky is just the sky.',
  'Your mum is coming to collect you tomorrow. You decide not to tell her about the winter.',
];

export const SPRITE_LINES = ['*happy squeak*', 'the sprites found something shiny!', 'a sprite is humming', 'the sprites waved at you'];
export const SPRITE_LINES_2 = ['a sprite is crying very quietly', 'a sprite whispered "don\'t go down"', 'a sprite has stopped moving', 'a sprite whispered a name. it was yours.'];

export const fill = (t) => t.replace(/\{time\}/g, clock()).replace(/\{date\}/g, new Date().toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));

export function awayText(act, secs, got) {
  const t = fmtTime(secs), now = clock();
  if (act <= 1) return `You were away for ${t}. The moss sprites foraged ${got} glimmer while you were gone!`;
  if (act === 2) return `You were gone for ${t}. It's ${now}. The sprites brought back ${got} glimmer, and something brought back the sprites.`;
  return `${t}. You left her alone for ${t}. It's ${now}. She has been counting.`;
}
export function nightText(act) {
  const t = clock();
  return act === 1 ? `It's ${t}. Way past your bedtime, dumpling. The Hushes are busier at night.` : `It's ${t}. Everyone else in your house is asleep. She knows that.`;
}
