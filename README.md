# Rapper Man

A 3D open-world rapper career and life simulator that runs in the browser (three.js, plain ES modules, no build step).

Start as an unknown artist in Houston, Atlanta, Chicago, Detroit, New York or Los Angeles and work your way up a living music industry of 12.56 million simulated artists: write and record songs, release them, climb the charts and world rankings, play concerts in a rhythm game, sign deals, buy homes and cars, and live your life.

## Run it locally

```
python3 -m http.server 8765
```

Then open http://localhost:8765/ in a browser.

## Layout

- `index.html` – page, HUD and styles
- `src/main.js` – game loop and wiring
- `src/core/` – state, save/load, events, seeded RNG
- `src/world/` – city, interiors, traffic, pedestrians, concert stages
- `src/player/` – movement, camera, input (keyboard, controller, touch)
- `src/systems/` – career, music, jobs, money, relationships, crime, shows, intro and more
- `src/industry/` – artist population, rankings and charts
- `src/music/` – beats, lyrics, producers, voice
- `src/ui/` – menus and screens
- `src/data/` – cities, genres, roster, vehicles, housing
- `tests/` – Playwright tests (run with the local server up, e.g. `node tests/intro.cjs`)
