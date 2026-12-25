# Slantlight

A daily puzzle of light and mirrors. It is day outside and shade inside the glasshouse: put down a few mirrors and lead the light to every flower.

**[Play it here](https://veteran504.github.io/slantlight/)**: free, no account, no ads, no tracking, and it works offline after the first visit.

![A solved puzzle: sunlight falls through a window of the glasshouse, turns on mirrors and opens four flowers](media/screenshot.png)

- One new puzzle a day, the same for everyone, changing at midnight on your own clock.
- About two to five minutes. Monday is gentle, Sunday is not.
- Half-mirrors, which split the light, join on Wednesday. Moonlight, which opens its own flowers, joins at the weekend. Each comes with a short lesson you play.
- Play by touch, mouse or keyboard. Sun and moon differ in shape and pattern, not only in colour.
- A different flower grows every day, and none repeats within a month. Solve the puzzle and it joins your page of past days.
- Practice as much as you like: four levels, a new puzzle at every tap, and a louvre that lets light through along its slats only. Each practice puzzle has its own address to share, and none counts for your streak.
- Past days, streaks and statistics are kept on your device and nowhere else.

## How puzzles are made

Each puzzle comes from its date and nothing else. The date seeds a random generator, which sketches a board that can be solved by construction. Then a solver has to agree:

1. It searches every way the light can go and finds the fewest moves, with every solution of that length. The search is complete, and a test compares it with trying everything on small boards.
2. The puzzle is dropped if it can be solved in fewer moves than planned, has more than three shortest solutions, or starts with a flower already open.
3. The remaining ones are scored on moves, length of the light's path, the number of different routes and the number of near misses. The one closest to the weekday's target wins.
4. It must also look different from the 45 days before it, whichever way you turn or mirror it.

The puzzles up to January 2031 are made ahead and stored in [`docs/js/puzzles.js`](docs/js/puzzles.js), so a published puzzle never changes, not even if the generator does. `npm run make` adds later days. Should nobody do that, the browser makes them itself after that date, slowly (several seconds) and without step 4.

Practice puzzles are made on your device when you ask for them, by the same generator and solver, from a level and a few random letters. The letters are in the address, so the same address gives the same puzzle to everyone.

## Run it and test it

There is nothing to build: the site is the `docs` folder, in plain HTML, CSS and JavaScript. You need [Node.js](https://nodejs.org) 22 or later for the tools.

```sh
npm run serve                 # play at http://localhost:8080
npm test                      # rules, solver, dates, streaks, and all 1,500 stored puzzles
npm install && node tools/playtest.js   # plays the real page in Microsoft Edge
node tools/monkey.js 45       # presses everything at random and checks the rules
node tools/stamp.js           # after any change in docs/: renews the offline copy
```

The play test has only been run in Edge on Windows, at phone, tablet and desktop sizes. The game needs a browser from the middle of 2023 or later; the oldest that have everything it uses are Chrome and Edge 108, Firefox 114 and Safari 15.4.

| File in `docs/js` | Holds |
|---|---|
| `rules.js` | the board and where light goes |
| `solver.js` | the complete search |
| `generator.js` | puzzles from dates, and the plan for each weekday |
| `practice.js`, `maker.js` | practice puzzles, made in the background |
| `game.js`, `record.js` | moves, undo, hints; results and streaks |
| `flowers.js` | the flower variety of each day |
| `view.js`, `app.js` | drawing and input |

## Credits

MIT licence. The font is [Ysabeau Office](https://github.com/CatharsisFonts/Ysabeau) by Christian Thalmann, cut down to the characters the game uses, under the [SIL Open Font License](docs/font/LICENSE.txt).
