# FLATPACK

A first-person horror game set in an endless flat-pack furniture megastore.

You only came in for a lamp. The store has no exit. While it is open, the staff
only move when you are not looking at them. When it closes, they hunt. Keep
eating, stay out of sight, and survive as many nights as you can.

## Run it

```
npm install
npm run dev
```

Then open the address Vite prints (http://localhost:5173).

## Controls

WASD move, Shift run, mouse look, E eat, F flashlight.
Running is loud, and the flashlight lets staff see you from twice as far.

## Code

- `src/world.js`: the store. Endless grid of seeded cells (showrooms, warehouse racks, market hall, cafeteria, pallets), collision and line of sight
- `src/staff.js`: the staff and how they behave by day and by night
- `src/audio.js`: synthesised hum, footsteps, chimes and announcements
- `src/main.js`: player, clock, hunger, spawning, lighting and HUD
