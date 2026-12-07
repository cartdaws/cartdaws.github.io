// Everything the store says to you, and everything earlier shoppers left behind.

// The way out comes flat-packed, in this many parts.
export const PARTS = 5;

// Found in order. Each one is a note from someone who was here before you.
export const NOTES = [
  'Day 1. Came in for a lamp. Couldn\'t find the way out. Asked a member of staff and it just smiled at me. Going to ask again tomorrow.\n\n— M.',
  'They don\'t move while you watch them. I tested it. Stared at one for an hour until my eyes watered.\n\nIt was closer when I blinked.',
  'If you hear CLICKING, stop. Don\'t run. Crouch and wait.\n\nThe tall one in the suit can\'t see. It listens.',
  'Wardrobes work. Under the beds works.\n\nBut not if they see you climb in. Ask me how I know. Actually, don\'t.',
  'The mannequins in the showrooms. They are not where they were last night.\n\nKeep your torch ON them. They cannot move while something is looking. Never turn your back on one in the dark.',
  'There are people standing in the walkways at night. Not staff. Customers, like us. Heads down. Bags still in their hands.\n\nDo NOT shine your torch on them. Not for more than a second. They look up. And then they scream.',
  'Threw a mug down an aisle and every one of them went to look. Every single one.\n\nPick things up. Break them somewhere you are not.',
  'There\'s food on the shelves every morning. Who restocks it?\n\nI have never once seen a delivery.',
  'Day 9. Walked in a straight line for six hours. The aisle numbers came round again. Aisle 23 three times.\n\nThe store is not a building. It is a loop.',
  'Turn your torch off when you can. They see the light from much further away than they can see you. Don\'t stand under the lights that still work.\n\nCrouch behind the sofas. Low things hide you if you are low too. And they can\'t see behind them.',
  'Found a family living in Bedrooms. Their little girl asked me if I was "staff yet".\n\nI didn\'t sleep that night. I don\'t think I have slept since.',
  'Someone has written in pen under a restaurant table:\n\nTHE DOOR COMES IN FIVE PARTS. THE INSTRUCTIONS ARE WRONG. HOLD IT TOGETHER ANYWAY.',
  'The announcer knows my name. It said it last night, very softly, between the chimes.\n\nI never told anyone in here my name.',
  'The old man had four of the five boxes. He kept them under a bed in Bedrooms and slept on top of them.\n\nThe next morning he was wearing red. The boxes were gone.',
  'Assembling it is loud. Every bang of the hammer, they all come running. Get it done fast, or hide and come back.',
  'If you are reading this, I made it to the collection point. Or I am wearing red now.\n\nEither way, I\'m sorry. Keep going.\n\n— M.',
];
export const BLANK_NOTE = 'A receipt. Every line on it is blank except the last:\n\nTHANK YOU FOR STAYING.';

// What the speakers say when the store closes, by night number.
export const CLOSING = [
  'Attention. The store is now closed. Please make your way to the nearest exit. Staff will assist you.',
  'Attention. The store is now closed. Customers remaining in the store will be assisted.',
  'Attention. Please remain still. Our night manager is on the floor.',
  'Attention. The store has always been closed.',
  'Attention. This is your final night as a customer.',
];

// What they say when it opens again, by day number (day 2 onwards).
export const OPENING = [
  null,
  'Good morning. The store is now open. Thank you for staying with us.',
  'Good morning. We noticed you stayed the night. That\'s alright. Many do.',
  'Good morning. Today only, everything is on offer. Prices have never been lower.',
  'Good morning. Have you considered a career with us? We provide the uniform.',
];

export const EXIT_OPEN =
  'Customer number one one four seven, your order is complete. Please take it to the collection point for assembly. Follow the arrows.';
export const FINALE =
  'Attention. Customer one one four seven is trying to leave. Staff, please assist.';
export const ASSEMBLING =
  'Attention. A customer is assembling an exit. This is not permitted. All staff to the collection point.';

// When a part of the way out is ready for pickup, by part number.
export const PART_READY = [
  'Customer number one one four seven, part one of your order is ready for pick-up. Please follow the arrows on the floor.',
  'Customer one one four seven, part two of your order is ready. The arrows will show you the way.',
  'Part three of five is ready. We have moved it somewhere you will need to walk.',
  'Part four is ready. Please hurry. Other customers have been asking about it.',
  'Your final part is ready, one one four seven. It is a long way from where you are standing.',
];
// After picking one up.
export const PART_TAKEN = (n, night) => n >= PARTS
  ? 'That is every part.'
  : `Part ${n} of ${PARTS}. The next part will be ready when the store ${night ? 'opens' : 'closes'}.`;

// Played once around the middle of each day.
export const MIDDAY = [
  'The restaurant is now serving. Please do not ask what.',
  'Would the owner of a blue car please return to it. It has been waiting a very long time.',
  'A reminder that children must be supervised at all times. Unsupervised children will be assembled.',
  'Lost something? Our lost and found department is full. Please stop losing things.',
  'Thank you for shopping with us. You will be shopping with us for some time.',
];
