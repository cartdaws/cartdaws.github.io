// Words. {time}, {date}, {day}, {away}, {name}, {town} are filled in when shown.
import { clock } from './num.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function fill(t, ctx = {}) {
  const d = new Date();
  return t.replace(/\{time\}/g, clock(d)).replace(/\{date\}/g, d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }))
    .replace(/\{day\}/g, DAYS[d.getDay()]).replace(/\{away\}/g, ctx.away || 'a while').replace(/\{name\}/g, ctx.name || 'someone')
    .replace(/\{town\}/g, ctx.town || 'town');
}
export const rand = (a) => a[Math.floor(Math.random() * a.length)];

export const INTRO = [
  'Congratulations, Doctor!',
  'The Bright Side Clinic is yours: one waiting room, one back room, one shiny centrifuge.',
  'Everything has a little happiness in it. Flowers. Toys. Mushrooms. You.',
  'Your machine gently draws it out, so it can be studied, bottled and shared.',
  'Collect things around town. Spin them in the centrifuge. Pour the jar into the still. Bottle the sparkle.',
  'Make the world a brighter place!',
];

// subjects, by what they are. Some speak.
export const LINES = {
  flower: [[], [], []],
  toy: [
    ['The teddy squeaks happily.', 'The teddy seems to like the hum.'],
    ['The teddy squeaks.', '"Again?" says the teddy. Teddies don\'t talk.'],
    ['The teddy is empty when it comes out. Its eyes have gone grey.'],
  ],
  shroom: [
    ['The glowcap dims, contentedly.'],
    ['The glowcap goes dark.'],
    ['The glowcap curls up and goes black.'],
  ],
  musicbox: [
    ['The music box plays one last cheerful tune.'],
    ['The music box plays a tune you don\'t know. It sounds like a name.'],
    ['The music box plays your tune, slowly, and stops.'],
  ],
  person: [
    [],
    ['"That tickles!"', '"Is this the bit with the biscuits?"', '"Do I get to keep the sticker?"', '"I feel... lighter."', '"I can\'t remember what I was so happy about."', '"Can I go home now?"', '"It\'s {time}. My kids get home at four."', '"You keep looking at me. Not the you in the coat. You."', '"Why is it so quiet in here?"', '"Wait. Wait. Something is wrong. Something is gone."'],
    [],
  ],
  deep: [
    [], [],
    ['"Please."', '"I\'ll do anything."', '"It\'s {day}. Someone will be looking for me."', '"You could stop. You. The one holding the mouse."', '"I can hear you breathing."', '"Why do you keep going?"', '"There\'s nothing left in the jar for me, is there."', '"{time}. Remember that. That\'s when you did this."', '"Just one more, you\'re thinking. I know."', '"I had a name."'],
  ],
};

// what drained volunteers say on the way out
export const LEAVING = ['"Thank you, doctor."', '"Thank... you."', '"Was I happy before?"', '"I think I left something in there."', '"What\'s my name?"'];
// what the frightened say as they run
export const RUNNING = ['"Help! Somebody help!"', '"Get away from me!"', '"No no no no"', '"You\'re a monster!"', '"Let me OUT!"'];

// the posters in reception, by act
export const POSTERS = [
  [[['Smile!', 'It\'s good', 'for you'], 'smile'], [['Share', 'your', 'sparkle!'], 'smile'], [['Clean', 'hands', 'happy heart'], 'smile'], [['Every', 'little bit', 'helps!'], 'smile'], [['Bright', 'Side', 'Clinic'], 'smile']],
  [[['Smile.'], 'flat'], [['Share', 'your', 'joy'], 'flat'], [['Volunteers', 'wanted'], 'smile'], [['Keep', 'still'], 'flat'], [['It only', 'hurts', 'a little'], 'smile']],
  [[['SMILE'], 'wide'], [['Give', 'it all'], 'wide'], [['Nobody', 'leaves'], 'wide'], [['KEEP', 'STILL'], 'sad'], [['We', 'see', 'you'], 'wide']],
];
export const MISSING = (name) => [`MISSING`, name, 'last seen', 'near the clinic'];

export const ACT2 = [
  'The Wellness Study opens its doors.',
  'People can give so much more than flowers ever could.',
  'A comfy chair is waiting in the back room. Volunteers will come in from the road and wait in reception. Bring one to it.',
  'They love a little present while they wait: a flower, a teddy, a glowcap. Happy volunteers give so much more.',
  'They are paid in biscuits. They are very happy to help.',
  'Mostly.',
];
export const ACT3 = [
  'Joy was only the top layer.',
  'Underneath it there is something heavier, something that doesn\'t come back.',
  'Nobody will be walking out of the back room any more.',
  'The town has started to notice.',
  'Keep going.',
];
export const MOVE = [
  'You pack the chairs into the van at night.',
  'Nobody in {town} waves goodbye.',
  'The next town has never heard of you. It looks like a lovely place.',
];
export const NIGHT = ['It\'s {time}. You should probably be asleep.', 'It\'s late. The machines don\'t need sleep. Neither, it seems, do you.', '{time}. The town is asleep. You aren\'t.'];
export const AWAY = [
  'Welcome back! While you were away ({away}), the clinic kept humming.',
  'You were gone {away}. The chairs kept working. Something in reception has been waiting for you.',
  'You were gone {away}. They counted every second.',
];
export const CAUGHT = ['It has your face, a little. Just one of them.', 'Its hands are warm. They are all so warm.', 'It wants to sit you in a chair.'];

export const FINAL_INTRO = ['There is one subject left who has never been in a chair.', 'Sit down, Doctor.'];
export const ENDING = [
  'The test chair hums.',
  'It is very gentle with you, at first.',
  'Then it finds the thing that made you keep going: one more chair, one more town, one more number.',
  'It drains that last.',
  'The clinic is very quiet now. All the jars are full.',
  'The person playing this is still here, though.',
  'It\'s {time} on {day}. Thank you for your time.',
];
