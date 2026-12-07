# FLATPACK

A first-person horror game set in an endless flat-pack furniture megastore.

You only came in for a lamp. The store has no exit. While it is open, the staff
only move when you are not looking at them. When it closes, they hunt. Keep
eating, hide, keep quiet, and survive five nights. Then your number is called.

## Run it

```
npm install
npm run dev
```

Then open the address Vite prints (http://localhost:5173).

## Controls

WASD move, Shift run, C crouch, mouse look, E use or hide, F flashlight, Esc pause (settings).

- Clerks (red) hunt by sight and by sound. The flashlight doubles how far they can see you. Crouching behind low furniture hides you.
- The Night Manager (black suit, from night two) is blind and hunts only by sound. If you hear clicking, stop moving.
- Wardrobes and beds are hiding places, unless a staff member sees you climb in.
- Food keeps you alive, batteries keep the flashlight going, and notes tell you what happened to the last shoppers.

Testing shortcuts: `?quick` (short days and nights), `?night` (start just before closing), `?day=6` (start on day six).

## Code

- `src/world.js`: the store. Endless grid of seeded cells (showrooms, warehouse racks, market hall, cafeteria, pallets), department signs, hiding places, items, collision, line of sight and the collection point
- `src/staff.js`: clerks and the Night Manager, and how they behave by day and by night
- `src/story.js`: notes, announcements and the ending
- `src/audio.js`: synthesised hum, store music, footsteps, heartbeat, chimes and voices
- `src/main.js`: player, clock, hunger, battery, hiding, spawning, lighting, HUD and endings
