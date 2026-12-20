# Infinite Minesweeper

[![CI status](https://img.shields.io/github/actions/workflow/status/JonathanZheng/Minesweeper/deploy.yml?branch=main&label=CI)](https://github.com/JonathanZheng/Minesweeper/actions/workflows/deploy.yml) · [Play the demo on GitHub Pages](https://jonathanzheng.github.io/Minesweeper/)

An endless Minesweeper that you play to the beat. The board never ends, every move is graded against the music, and there is always a provably safe move nearby, so you never have to guess.

![Game board with the heads up display](docs/screenshots/history/hud-1440.png)

## What makes it different

- **Infinite board.** Pan in any direction and zoom from 0.5x to 2.5x. The board fades into the background at the screen edges, so it reads as an endless field.
- **Never a forced guess.** After every reveal or chord, the engine can point to a cell that is provably safe within 12 cells of where you just played. An independent checker verifies this in the test suite.
- **Played to music.** Four original tracks set the tempo. Safe openings build a multiplier up to 3x. Playing on the beat adds a small bonus.
- **Three lives and a time bank.** Open cells to refill the bank. A mine costs time and a life and breaks your combo. Emptying either ends the run.
- **Calm, premium look.** Warm monochrome dark design with one accent colour, flat tiles and digits only.
- **Global leaderboard.** Compare daily and track scores in Run history. Posting is optional. See [setup and privacy](docs/leaderboard.md).

## Play

To run locally, you need Node.js and npm.

```sh
git clone https://github.com/JonathanZheng/Minesweeper.git
cd Minesweeper
npm install
npm run dev
```

Open the address that Vite prints. Pick a track and a mode, then choose New run. Audio starts on your first click or key press, as browsers require.

## Controls

| Action | Mouse or touch | Keyboard |
| --- | --- | --- |
| Reveal | Left click, tap | Space or Enter |
| Flag | Right click, long press | F, E or Q |
| Chord | Middle click, or click a satisfied number | C or R |
| Move the cursor | | Arrows, WASD or IJKL (hold Shift to leap four cells) |
| Jump to the nearest frontier | | Tab |
| Hint (costs 250 points) | | H |
| Pan | Drag, scroll | Move the cursor to the edge |
| Zoom | Pinch, Ctrl or Cmd with scroll | Plus and minus, Home or 0 to reset |
| Pause or resume | Pause button | Escape or P |
| Restart with a new board | Restart button | N |

## Beat modes and scoring

- **Easy** uses the standard time bank without timing bonuses.
- **Medium** adds 5 points and 0.2 seconds for openings within 90 ms of the beat.
- **Hard** uses Medium scoring and drains time 35% faster.

The bank starts at 30 seconds and holds up to 45. Drain starts at one second per second and increases by 0.3 per active minute, so an idle Medium run lasts about 28 seconds. A safe reveal adds 0.8 seconds, a safe chord adds 1.2 and each extra cell adds 0.08. A mine costs 8 seconds. See [game rules](docs/game.md) for refills, penalties and scoring.

## Tracks

| Track | Tempo | Key |
| --- | ---: | --- |
| Bedrock | 96 BPM | D minor |
| Prism | 118 BPM | A Dorian |
| Switchback | 140 BPM | F# minor |
| Tripwire | 160 BPM | E Phrygian |

All music is synthesised in the browser with Web Audio, so there are no audio files to load.

## How it works

- **Engine.** The world is generated lazily in 16 by 16 chunks from a seed. Mines are committed only as clues are revealed, in small groups, so every new number can be proved from public information. A solver with single number, subset and enumeration rules supplies the hint, and a separate checker in the tests verifies it. See [docs/engine.md](docs/engine.md).
- **One clock.** The Web Audio clock is the only time source. Every input is stamped on it when the key or pointer event fires, so beat grading does not depend on the frame rate. Pausing freezes that clock. See [docs/audio.md](docs/audio.md).
- **Renderer.** PixiJS 8 draws only the visible chunks and reuses sprites as you pan. It measured 60 fps at 4K on an Apple M3. See [docs/render.md](docs/render.md).
- **Contracts.** The modules talk only through the types in `src/contracts/`, which keeps them independent. See [docs/CONTRACTS.md](docs/CONTRACTS.md).

## Project layout

| Path | Purpose |
| --- | --- |
| `src/engine` | Infinite world, solver and the safe move guarantee |
| `src/audio` | Beat clock, tracks, synth and sound effects |
| `src/render` | PixiJS board, camera and picking |
| `src/input` | Keyboard, pointer and touch with audio clock timestamps |
| `src/game` | Rules, lives, scoring and beat modes |
| `src/ui` | Design tokens, base stylesheet and labels |
| `src/contracts` | Shared interfaces between modules |
| `labs/` | Test pages for audio, feel, input, render and frame measurement |
| `public/fonts` | Local webfonts and their licence files |
| `design/` | Approved design direction, screenshots and prototypes in `design/prototypes/` |
| `docs/` | One document per area |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the game with hot reload |
| `npm run build` | Typecheck and build for production |
| `npm run typecheck` | Typecheck only |
| `npm test` | Run the unit tests (about 10 seconds) |
| `npm run test:stress` | Run the full engine stress test (200 seeds per density) |

Small test pages for each area are served by `npm run dev`: `labs/audio-lab.html`, `labs/render-lab.html`, `labs/input-lab.html`, `labs/feel-lab.html` and `labs/perf-lab.html`.

## Status

Merged:
- Audio, engine, input, renderer and the game loop.
- Feel layer, start and settings, board difficulty, board look and run history.
- Accessibility, performance and deploy.
- Warm, Paper and High contrast themes for the board and interface.
- Daily run with a shared seed based on the UTC date and local best scores.
- Replay of a completed run from the results screen.
- Easy dig and easy flag, a long press cell menu and a dismissible tap hint.
- Polished settings animations and clearer contracts for keyboard input, audio and reduced motion.

The game is playable in the browser. The feel layer has lab coverage and automated checks, but playing with sound has not been playtested.

Planned: bring your own track or connect a music app, adaptive music, clips and sharing, and desktop and Android builds.

## Contributing

Work is tracked in [GitHub Issues](https://github.com/JonathanZheng/Minesweeper/issues) and milestones. Read [AGENTS.md](AGENTS.md) for the rules: conventional commits, a `Closes #n` line and a task checklist in every pull request, and reviews with inline comments before merging.

## Licence

[MIT](LICENSE)
