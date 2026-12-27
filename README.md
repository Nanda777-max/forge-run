# Forge Run

A Ben 10 trivia game where rare answers take you further, inspired by Krillion. Covers the original series, Alien Force, Ultimate Alien and Omniverse, plus the movies and games from those years. Nothing comes from the 2016 reboot.

**Play:** https://nanda777-max.github.io/forge-run/

To run it yourself, open `index.html` in a browser. There is nothing to install or build. The 3D scene uses Three.js from jsDelivr and the fonts come from Google Fonts, so it needs an internet connection. Without one, the game still plays over a plain sky.

## Rules

- Seven questions, 25 seconds each: one from each series and three general ones.
- Any right answer flies you 10 to 1,000 light-years. Rarer answers fly you further.
- The route: Bellwood, the Chimeran Hammer, Primus, Anur Transyl, the Forge of Creation.
- Wrong guesses cost only time. An answer can be used once per run.
- Today's run is the same for everyone on that date. Random runs are unlimited, and a question won't come back for five random runs.

## Files

| File | What it holds |
|---|---|
| `data-questions.js` | Questions and the villain, ally, planet, vehicle and other lists |
| `data-aliens.js` | Every alien form, with series, species, planet and powers |
| `data-episodes.js` | Episode titles |
| `engine.js` | Rules: answer matching, scoring, picking a run, the stops |
| `models.js` | The 3D models, all built from code: ship, town, warship, planets, Forge |
| `scene.js` | Camera, light, sky, smoke, the launch and the flight between stops |
| `ui.js`, `style.css` | Screens and styling |

To accept another answer, add `Name score=other spelling` to a list in `data-questions.js`. Scores run from 1 (common) to 100 (rare).

## Tests

    node --test tests/

## Notes

- Scores are hand-set estimates of rarity, not player statistics.
- Facts come from the Ben 10 fan wiki and Wikipedia. Names were checked against the wiki's tags to keep the reboot out; other details were not all checked one by one.
- Unofficial fan project. Ben 10 belongs to Cartoon Network. The ship, town, warship and planets are original designs.
