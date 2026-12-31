# BunnyHeist

An original third-person 3D stealth heist for the browser, alone or with 2 to 8 friends. Pick a silly bunny, sneak into a big museum by day or by night, and throw the art in a very normal van.

## Play locally

Alone, any simple web server works:

    python -m http.server 8000

Then open http://localhost:8000. To play with friends you need Node 18 or newer:

    node server.js

Then open http://localhost:8080. See [HOSTING.md](HOSTING.md) for putting it online.

## How a heist goes

1. Take small pieces quickly. You can only carry a few.
2. For a masterpiece: take a photo, shut yourself in a bathroom cubicle, sketch it, then swap the real one for your sketch.
3. Carry everything out to the van, next to the food truck, or throw it down one of the two garbage chutes. Guards everywhere hear the hatch.
4. Get the prize in the van and drive off.

Guards search where they lost you, knock on cubicles, watch the cameras on a phone, and are not fooled by a pose they saw you strike. Online, thieves hide among computer visitors and the Sergeants have to work out who is who. A thief can grab a visitor, take them to a cubicle and leave in their clothes. An arrest is a whistle, a race for the cuffs and a trip to the jail. Friends open the jail with a key snatched from a guard. The host of a room can remove players.

"Try the mini-games" on the menu is for practice.

## Controls

| Action | Keyboard and mouse |
|---|---|
| Move, look | WASD, mouse or arrow keys |
| Jump | Space |
| Sneak (alone), run (online) | Shift |
| Act | E |
| Trinket (alone), blend in or whistle (online) | F |
| Smoke (alone) | Q |
| Grab a visitor (online thief) | Q |
| Camera phone (Sergeant) | C |
| Emotes | B |
| Back out of a mini-game | X |
| Pause, restart, mute | P, R, M |

Phones get an on-screen stick and buttons.

## How it is made

Plain JavaScript, HTML and CSS with [Three.js](https://threejs.org) r128. There is no build step. Models, paintings, animation, music and sound are all generated in code. The Louvre map is a playful, shortened version of the real building; all art in it is redrawn with bunnies.

| File | What it does |
|---|---|
| `js/core.js`, `js/maps.js` | Rules and levels for one player |
| `js/party.js`, `js/net.js`, `js/team.js`, `server.js` | Playing online |
| `js/fun.js` | Goals, dares and jokes |
| `js/minigames.js` | The stealing mini-games |
| `js/world.js`, `js/art.js` | The museums, paintings and statues |
| `js/actors.js` | Bunnies and guards |
| `js/ui.js`, `js/audio.js` | Menus, screens, music and effects |
| `js/main.js` | Camera, controls and game loop |
