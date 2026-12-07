# FLATPACK

A first-person horror game set in an endless flat-pack furniture megastore.

You only came in for a lamp. The store has no exit. While it is open, the staff
only move when you are not looking at them. When it closes, they hunt, and the
mannequins start to move. Keep eating, hide, keep quiet, and survive five
nights. Then your number is called.

## Run it

```
npm install
npm run dev
```

Then open the address Vite prints (http://localhost:5173). Headphones recommended: sound is 3D.

## Controls

WASD move, Shift run, C crouch, mouse look, E use or hide, F flashlight, G or right click throw, Esc pause (settings).

- **Clerks** (red uniform, painted smile) hunt by sight and sound. They can't see behind them. The flashlight doubles how far they see you, and so does standing under one of the lights that still work.
- **The Night Manager** (black suit, from night two) is blind and hunts only by sound. If you hear clicking, stop moving.
- **Mannequins** move only while nothing is looking at them. In the dark, "looking" means your flashlight is on them.
- **Wardrobes and beds** are hiding places, unless something sees you climb in.
- **Throw** mugs, vases and plates to make a noise somewhere else. Everything that hears it goes to look.
- **Food** keeps you alive, **batteries** keep the flashlight going, and **notes** tell you what happened to the last shoppers.
- If you die, you can try the day again from that morning.

Testing shortcuts: `?quick` (40-second days and nights), `?night` (start just before closing), `?day=6` (start on day six).

## Code

- `src/world.js`: the store. Endless grid of seeded cells, chunk loading, lights, items, collision, line of sight, the collection point
- `src/furniture.js`: the furniture and every department (showrooms, self-serve racks, market hall, restaurant, lighting, bathrooms, children's, textiles)
- `src/nav.js`: walkability grids and A* pathfinding with path smoothing
- `src/models.js`: jointed character rigs (clerk, manager, mannequin) and procedural animation
- `src/enemies.js`: how clerks, the manager and mannequins behave
- `src/surface.js`: the surface shader (grime, floor tiles, polish)
- `src/post.js`: bloom and the horror post-processing pass
- `src/audio.js`: 3D synthesised sound, reverb, ambience, voices
- `src/story.js`: notes, announcements and the ending
- `src/main.js`: player, clock, hiding, throwing, spawning, lighting, HUD, death and checkpoints
