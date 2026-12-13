# Bright Side Clinic

A cosy first-person incremental game. You're the new doctor at a little wellness clinic in a snowy town. Gather flowers, toys and glowing mushrooms, pop them in the extraction chair, and bottle the sparkle inside. Spend it on the clinic plan to grow the clinic.

Lab management mixed with wandering about town. The clinic keeps running while you're away.

## Controls

- **Click** to look around
- **WASD / arrows** to walk, **Shift** to hurry
- **E** to use things
- **Tab** to open the clinic plan

Touch and gamepad work too.

## Running it

```
npm install
npm run dev
```

`npm run build` makes a static build in `dist/`.

## Character

`character.html` is a low-poly player character (`src/character.js`) you can walk around with WASD. It has pose, idle and walk animations and a button to download it as a `.glb`.

## Dress up

`dressup.html` is a dress-up game with the same character. Swap her dress (and its pattern and colour), coat, hair, glasses, jewellery, shoes, hat and makeup; pick a backdrop; make her pose, wave, cheer or twirl; save a photo; or take a style challenge and get rated out of five stars. "Her look" puts her back in the outfit from the photo. Her outfit is remembered between visits.
