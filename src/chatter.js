// What the people of the town say: to you, to each other, and about each other.
// {a} speaker, {b} the other one, {x} someone else in town, {pale} someone who's been to the clinic,
// {missing} someone who hasn't come home, {n} how many, plus the usual {time} {day} {town}.

// who they are. say: things they'll tell you about themselves
export const BIOS = [
  { t: 'Retired postman. Still knows every door.', say: ['"Forty years of letters. I miss the walking."', '"Number six gets the most post. Don\'t tell anyone."'] },
  { t: 'Bakes on Sundays. Thinks you look thin.', say: ['"You look like you need a scone, Doctor."', '"My lemon drizzle won a ribbon once."'] },
  { t: 'Knits scarves for the whole street.', say: ['"I\'m knitting you a scarf. What\'s your favourite colour?"', '"Every lamp post had a scarf once. The council made me stop."'] },
  { t: 'Training for the fun run. Every single day.', say: ['"Five laps before breakfast!"', '"Personal best this morning!"'] },
  { t: 'New in town. Still unpacking.', say: ['"Everyone\'s so friendly here."', '"I still haven\'t found my kettle."'] },
  { t: 'Grows enormous tomatoes.', say: ['"Do you like tomatoes? I have far too many tomatoes."', '"It\'s all in the soil, you know."'] },
  { t: 'Plays the trumpet. Badly.', say: ['"Did you hear me practising? Sorry about that."', '"I\'m learning a new tune. It\'s going to be wonderful."'] },
  { t: 'Volunteers at the library.', say: ['"You should get a library card, Doctor."', '"Someone returned a book forty years late yesterday."'] },
  { t: 'Paints the sea, though there isn\'t one nearby.', say: ['"I paint the sea from memory. I\'ve never actually seen it."', '"Blue is harder than it looks."'] },
  { t: 'Fixes bikes for anyone who asks.', say: ['"Squeaky wheel? Bring it round."', '"I\'ve got a bike that would suit you, Doctor."'] },
  { t: 'Collects bottle caps. Has nine thousand.', say: ['"Nine thousand and four, as of this morning."', '"Got any bottle caps? No? Never mind."'] },
  { t: 'Sings in the choir. Loudly.', say: ['"Choir practice on Thursday! Come along!"', '"La la laaa. Sorry. Warming up."'] },
  { t: 'Writes letters to the paper about potholes.', say: ['"That pothole on the high street. Unacceptable."', '"I\'ve written to the council again."'] },
  { t: 'Looks after everyone\'s plants on holiday.', say: ['"I\'ve got eleven plants staying with me this week."', '"Talk to them. That\'s the secret."'] },
  { t: 'Makes the best tea in town. Ask anyone.', say: ['"Milk first. Don\'t argue."', '"Pop round for a cuppa some time, Doctor."'] },
  { t: 'Builds model trains in the shed.', say: ['"The little station has a clock that really works."', '"Want to see my trains some time?"'] },
  { t: 'Reads everyone\'s tea leaves.', say: ['"Your tea leaves were very strange this morning, Doctor."', '"I saw a chair in my cup. Isn\'t that odd?"'] },
  { t: 'Grandparent of seven. Remembers every birthday.', say: ['"It\'s my granddaughter\'s birthday on {day}!"', '"Seven grandchildren and not one of them writes."'] },
  { t: 'Lifeguard at the swimming pool.', say: ['"The pool\'s lovely this time of year."', '"No running! Sorry. Habit."'] },
  { t: 'Draws the comic strip in the town paper.', say: ['"Did you see this week\'s comic? You\'re in it!"', '"I\'ve drawn you with a very big coat."'] },
  { t: 'Runs the flower stall on Saturdays.', say: ['"The tulips are in!"', '"Every town needs flowers. Every single one."'] },
  { t: 'Can whistle any song you name.', say: ['"Name a song. Any song."', '"*whistles something cheerful*"'] },
  { t: 'Does the crossword in pen.', say: ['"\'A place of healing\', six letters. Clinic! Got it."', '"I always finish it. Always."'] },
  { t: 'Told everyone the clinic was lovely.', say: ['"I told everyone the clinic was lovely. Don\'t let me down!"', '"You\'ve got kind eyes, Doctor."'] },
];

// saying hello to you, by the real time of day
export const HELLO = {
  morning: ['"Morning, Doctor!"', '"Good morning!"', '"Lovely morning, isn\'t it?"'],
  afternoon: ['"Afternoon, Doctor!"', '"Hello, Doctor!"', '"Nice afternoon for it."'],
  evening: ['"Evening, Doctor!"', '"Nice evening for a walk."', '"Evening!"'],
  night: ['"You\'re up late, Doctor."', '"Can\'t sleep either?"', '"It\'s {time}! Shouldn\'t you be in bed?"'],
  again: ['"Hello again, Doctor!"', '"Oh, hello again!"', '"Twice in one day!"'],
};
export const HELLO2 = ['"Doctor."', '"Hello, Doctor."', '"Busy day at the clinic?"', '"Still paying in biscuits?"'];
export const BACK_OFF = ['"Stay away from me."', '"Please. People would miss me."', '"Don\'t look at me."', '"We know what you do in there."', '"I won\'t tell. I promise I won\'t tell."', '"Not me. Please, not me."'];
export const PALE = ['"Hello, doctor."', '"..."', '"I\'m fine."', '"Is it {day}?"', '"I keep forgetting things."', '"Was I here before?"'];
export const BUMP = [['"Oops! Sorry, Doctor!"', '"Ooh, pardon me!"', '"Whoops!"'], ['"Sorry."', '"Excuse me."'], ['"Don\'t touch me!"', '"Get off!"']];
export const SAW = ['"{v}!"', '"What have you done?"', '"Help! Somebody help!"', '"No, no, no..."', '"I saw that. I saw that!"'];
export const GIFT = ['"Oh, Doctor! I found this. Maybe the clinic can use it?"', '"Here, take this. I\'ve no use for it."', '"For the clinic! I\'ve heard such good things."', '"I was going to give this to {x}, but you have it."'];
export const CHAT1 = ['"Lovely day, isn\'t it?"', '"Is that the new clinic? Ever so smart."', '"Everyone\'s talking about your clinic!"', '"It\'s {time} already? Where does the day go?"'];
export const DONATE = [['"For the clinic!"', '"Every little helps!"'], ['"I don\'t need these any more."', '"Here. Take them."'], ['"..."']];
export const CALLING = (n) => [`"${n}? ${n}!"`, `"${n.toUpperCase()}!"`, `"Has anyone seen ${n}?"`, `"${n}, come home!"`];
export const SCARED_RUN = ['"Help!"', '"Get inside, get inside!"', '"Run!"'];

// little conversations: [who (0 or 1), what, gesture]
export const TALKS = {
  1: [
    [[0, '"Isn\'t it a lovely day?"', 'talk'], [1, '"Lovely! The tulips are out."', 'nod'], [0, '"I do love {town} in spring."', 'talk']],
    [[0, '"Have you been to the new clinic?"', 'point'], [1, '"Not yet! Is it nice?"', 'talk'], [0, '"Ever so nice. The doctor has a lovely coat."', 'laugh']],
    [[0, '"Is it {day} already?"', 'scratch'], [1, '"It is! Where does the week go?"', 'shrug']],
    [[0, '"Did you hear about {x}?"', 'talk'], [1, '"No! What happened?"', 'talk'], [0, '"New hat. Very bold."', 'laugh'], [1, '"Ha! Good for them."', 'laugh']],
    [[0, '"The flower bed looks wonderful this year."', 'point'], [1, '"{x} planted the tulips, you know."', 'talk'], [0, '"Of course they did."', 'laugh']],
    [[0, '"What time is it?"', 'talk'], [1, '"It\'s {time}."', 'watch'], [0, '"Already? I\'d better get on."', 'talk']],
    [[0, '"Are you coming to the bake sale?"', 'talk'], [1, '"Wouldn\'t miss it!"', 'clap']],
    [[0, '"I went on the swings yesterday."', 'talk'], [1, '"At your age!"', 'laugh'], [0, '"Never too old!"', 'laugh']],
    [[0, '"What do you call a doctor who\'s fallen asleep?"', 'talk'], [1, '"Go on."', 'shrug'], [0, '"A doze-tor!"', 'laugh'], [1, '"Oh dear."', 'laugh']],
    [[0, '"Do you ever feel like someone\'s watching?"', 'think'], [1, '"Only the doctor. Always looking about."', 'laugh']],
    [[0, '"The clinic gave {x} a sticker!"', 'talk'], [1, '"I want a sticker."', 'talk'], [0, '"We all want a sticker."', 'nod']],
    [[0, '"Hello, {b}!"', 'wave'], [1, '"Hello, {a}! How are you?"', 'wave'], [0, '"Never better!"', 'laugh']],
  ],
  2: [
    [[0, '"I went to the study at the clinic yesterday."', 'talk'], [1, '"Ooh! How was it?"', 'talk'], [0, '"Good, I think. I can\'t really remember it."', 'shrug']],
    [[0, '"Have you seen {pale} lately?"', 'talk'], [1, '"Yes. Just standing there, staring."', 'cross'], [0, '"I said hello. Nothing."', 'shake'], 'pale'],
    [[0, '"Do you feel tired lately?"', 'talk'], [1, '"All the time."', 'nod'], [0, '"Me too."', 'nod']],
    [[0, '"There\'s always someone waiting at the clinic."', 'point'], [1, '"They pay in biscuits! Can\'t argue with biscuits."', 'laugh'], [0, '"I suppose not."', 'shrug']],
    [[0, '"What was I saying?"', 'scratch'], [1, '"Something about your sister?"', 'talk'], [0, '"Do I have a sister?"', 'think']],
    [[0, '"Don\'t look now. The doctor\'s watching."', 'talk'], [1, '"Smile."', 'nod'], [0, '"I am smiling."', 'talk']],
    [[0, '"It\'s {time}. Shouldn\'t the doctor be asleep?"', 'talk'], [1, '"I don\'t think the doctor sleeps."', 'shrug']],
    [[0, '"{pale} used to whistle all the time."', 'talk'], [1, '"Not any more."', 'shake'], 'pale'],
    [[0, '"Lovely day."', 'talk'], [1, '"Is it?"', 'shrug'], [0, '"...I thought it was."', 'think']],
  ],
  3: [
    [[0, '"{missing} didn\'t come home."', 'sob'], [1, '"I\'m so sorry."', 'console'], [0, '"They went towards the clinic."', 'point'], 'missing'],
    [[0, '"Don\'t go near the clinic."', 'talk'], [1, '"I won\'t. I promise."', 'nod'], [0, '"Lock your door tonight."', 'talk']],
    [[0, '"I heard something under the road last night."', 'talk'], [1, '"So did I. Like something walking."', 'cower']],
    [[0, '"We should leave {town}."', 'talk'], [1, '"And go where?"', 'shake']],
    [[0, '"Don\'t look. The doctor\'s right there."', 'talk'], [1, '"Just keep talking. Normal."', 'nod'], [0, '"Normal. Yes."', 'nod']],
    [[0, '"Someone is making the doctor do it."', 'think'], [1, '"Who?"', 'shrug'], [0, '"Whoever\'s holding the controls."', 'point']],
    [[0, '"How many is it now?"', 'talk'], [1, '"{n} that we know of."', 'sob'], 'missing'],
    [[0, '"Have you seen {missing}?"', 'talk'], [1, '"Not since {day}."', 'shake'], 'missing'],
  ],
  console: [[0, '"{b}? Are you alright?"', 'console'], [1, '"I\'m fine."', 'stare'], [0, '"You don\'t seem fine."', 'console'], [1, '"I\'m fine. I\'m fine. I\'m fine."', 'stare']],
};
// waiting at the clinic
export const WAITING = {
  2: [
    [[0, '"First time?"', 'talk'], [1, '"Third. I keep coming back."', 'nod'], [0, '"Why?"', 'shrug'], [1, '"I can\'t remember."', 'think']],
    [[0, '"Do you know what happens in there?"', 'talk'], [1, '"You get a sticker, I think."', 'talk']],
    [[0, '"How long have we been waiting?"', 'watch'], [1, '"Since before {time}, at least."', 'talk']],
    [[0, '"These biscuits are a bit stale."', 'talk'], [1, '"Shh. The doctor might hear."', 'talk']],
  ],
  3: [
    [[0, '"Is this place still open?"', 'talk'], [1, '"The light was on."', 'talk']],
    [[0, '"Where is everyone?"', 'talk'], [1, '"Maybe they went home."', 'shrug']],
    [[0, '"Something smells odd in here."', 'talk'], [1, '"Don\'t be rude."', 'talk']],
  ],
};
export const WAIT_SOLO = ['"Is the doctor in?"', '"I hope this doesn\'t take long."', '"Hmm hm hmm."', '"Lovely posters."'];
export const FOLLOW = {
  vol: ['"So what does the machine do?"', '"Will it take long?"', '"I\'ve never done a study before!"', '"Do I get a biscuit after?"', '"Lead the way!"'],
  scared: ['"Where are we going?"', '"Please, I can walk, just let go."', '"I won\'t scream. I won\'t."', '"You don\'t have to do this."', '"Someone will come looking for me."'],
};

// the doctor's notes, in the files
export const NOTES = {
  met: ['Waved hello. Lovely smile.', 'Very friendly. Asked about my coat.', 'Said good morning. Twice.', 'Chatty. Nice laugh.'],
  gift: ['Gave me a {item}. Kind.', 'Brought me a {item} for the clinic.', 'Insisted I take a {item}.'],
  vol: [['Volunteered. Brave.'], ['Volunteered. Brave.', 'Signed up for the study. Asked about biscuits.'], ['Brought in.', 'Came in.']],
  drained: ['Session done. Seems tired.', 'Session done. Didn\'t recognise me after.', 'Session done. Very quiet now.', 'Good yield. Went home slowly.'],
  missing: ['Nothing left to file.', 'File closed.', 'Good yield.'],
  fled: ['Ran. Left town. Will talk.', 'Got away.'],
  tired: ['Got tired of waiting. Went home.', 'Left before their turn.'],
  friend: ['Keeps asking about {x}.', 'Putting up posters for {x}.', 'Cries in the street. About {x}.'],
  saw: ['Saw me. Knows.', 'Saw everything.'],
  pale3: ['Stands outside the clinic most days.', 'Waits by the door. For what?'],
};
export const STATUS = { ok: 'Well', clinic: 'At the clinic', pale: 'Visited', missing: 'Missing', fled: 'Left town' };
