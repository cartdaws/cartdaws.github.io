# ASSEMBLY REQUIRED

A first-person horror game set in an endless flat-pack furniture megastore.

You only came in for a lamp. The store has no exit, so you will have to build
one. The door comes flat-packed in five parts, scattered across a store that
never ends. The floor arrows point to the next part. While the store is open,
the staff only move when you are not looking at them. When it closes, they hunt,
the mannequins start to move, and the regulars stand in the dark. Collect all
five parts, take them to the collection point, and assemble your way out.
Assembling is loud.

## Run it

```
npm install
npm run dev
```

Then open the address Vite prints (http://localhost:5173). Headphones recommended: sound is 3D.

## Controls

It plays on any device and switches to whichever you touch last.

- **Keyboard and mouse:** WASD move, Shift run, C crouch, mouse look, E use or hide, F flashlight, G or right click throw, Esc pause (settings). If the browser refuses pointer lock (in an embedded frame, say), hold the left button and drag to look.
- **Touch:** the left thumb moves (push the stick all the way to run), drag on the right half to look, and on-screen buttons for use, light, throw, crouch, run and pause. Best held sideways.
- **Gamepad:** left stick move, right stick look, A use, B crouch, X throw, Y flashlight, LT or stick click run, Start pause.

Graphics quality (pause menu) is Auto by default: it starts high on computers and medium on phones and tablets, and steps down if the frame rate drops.

- **Clerks** (red uniform, painted smile) hunt by sight and sound. They can't see behind them. The flashlight doubles how far they see you, and so does standing under one of the lights that still work.
- **The Night Manager** (black suit, from night two) is blind and hunts only by sound. If you hear clicking, stop moving.
- **Mannequins** move only while nothing is looking at them. In the dark, "looking" means your flashlight is on them.
- **Wardrobes and beds** are hiding places, unless something sees you climb in.
- **Throw** mugs, vases and plates to make a noise somewhere else. Everything that hears it goes to look.
- **Food** keeps you alive, **batteries** keep the flashlight going, and **notes** tell you what happened to the last shoppers.
- **Regulars** (from the first night) are customers who never left. They stand still in the walkways. Keep your flashlight on one for more than a second and it screams, and everything nearby comes to look. Mannequins need your light; regulars hate it.
- **Parts** of the exit appear one at a time: a new one is ready each time the store opens or closes after you take the last. Night parts are further away.
- **Assembly**: at the collection point, hold use to build the door. Every hammer blow is a noise. Progress is kept if you have to run.
- Clerks that lose you sometimes check the nearest wardrobe or bed.
- If you die, you can try the day again from that morning.

Testing shortcuts: `?quick` (40-second days and nights), `?day=6` (start on day six), `?noao` (no ambient occlusion).

## Code

- `src/world.js`: the store. Endless grid of seeded cells, chunk loading, lights, items, collision, line of sight, the collection point
- `src/furniture.js`: the furniture and every department (showrooms, self-serve racks, market hall, restaurant, lighting, bathrooms, children's, textiles)
- `src/nav.js`: walkability grids and A* pathfinding with path smoothing
- `src/models.js`: jointed character rigs (clerk, manager, mannequin) and procedural animation
- `src/enemies.js`: how clerks, the manager and mannequins behave
- `src/input.js`: keyboard, mouse, touch and gamepad in one place
- `src/surface.js`: the surface shader (grime, floor tiles, polish)
- `src/post.js`: bloom and the horror post-processing pass
- `src/audio.js`: 3D synthesised sound, reverb, ambience, voices
- `src/story.js`: notes, announcements and the ending
- `src/main.js`: player, clock, hiding, throwing, spawning, lighting, HUD, death and checkpoints
