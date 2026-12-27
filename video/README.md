# The first demo film

A 41-second shadow-puppet film that was on the landing page until December 27, 2026, drawn in SVG and moved by code. Every voice, tune and sound effect in it was made by Audio Creator Studio.

- `index.html`, `assets/film.css`: the scenes
- `assets/art.js`: the puppets, the tree and the anklet
- `assets/film.js`: the movement; mouths follow the loudness of the real voice clips in `assets/waves.js`
- `soundtrack.mts`: builds `assets/soundtrack.wav` with the studio's own music engine. From the project folder: `node --import tsx video/soundtrack.mts video/assets`

To render it, copy `gsap.min.js` from the `gsap` package into `assets/`, build the soundtrack, then run `npx hyperframes render video`.
