# Dibs After Dark

An original third-person 3D stealth heist for the browser. Pick one of six silly bunnies, sneak past the Sergeants, pose as a statue, crack the safe and leave by the rope.

## Play locally

Any simple web server works. From this folder:

    python -m http.server 8000

Then open http://localhost:8000.

## Controls

| Action | Keyboard and mouse |
|---|---|
| Move | WASD |
| Look | Mouse, or left and right arrows |
| Sneak | Shift |
| Take, crack, pose | E or Space |
| Throw a trinket | F or click |
| Smoke | Q |
| Pause, restart, mute | P, R, M |

Phones get an on-screen stick and buttons.

## How it is made

Plain JavaScript, HTML and CSS with [Three.js](https://threejs.org) r128. There is no build step. Models, paintings, animation, music and sound are all generated in code.

| File | What it does |
|---|---|
| `js/core.js` | Rules and levels |
| `js/world.js` | The museum |
| `js/actors.js` | Bunnies, guards and beetles |
| `js/art.js` | Paintings, statues and textures |
| `js/ui.js`, `js/audio.js` | Menus, HUD, music and effects |
| `js/main.js` | Camera, controls and game loop |

A multiplayer mode is in progress.
