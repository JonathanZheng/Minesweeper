# Project contracts

Infinite web Minesweeper with a music-locked beat. Stack: TypeScript, Vite, PixiJS (WebGL), Web Audio, Vitest.

The interfaces in `src/contracts/` are the only coupling between modules. Do not change a contract file without asking the coordinator. If you need a change, ask and wait.

## Module ownership

Each worker edits only the folders it owns, to keep parallel branches mergeable.

| Folder | Owner task | Purpose |
|---|---|---|
| `src/engine/` and `tests/engine/` | World engine | Chunked generator, constraint solver, `World` implementation, bot stress test |
| `src/audio/` and `tests/audio/` | Audio engine | `AudioEngine`, `BeatClock`, procedural music, quantised sound effects |
| `src/render/` | Board renderer | `BoardRenderer`, camera, picking |
| `src/feel/` | Feel layer | `FeelLayer`: shake, pulses, particles, flashes, combo visuals |
| `src/input/` | Input | `InputSource`: keyboard, mouse, cursor |
| `src/game/` | Integration | Game loop, lives, score, combo, beat modes, wiring |
| `src/ui/` and `design/` | UI design and build | Tokens, base stylesheet, HUD, menus, theme, with static prototypes in `design/prototypes/` and local webfonts in `public/fonts/` |

## Game rules fixed by the owner

- Lives: `startingLives` is 3. A mine hit marks the cell exploded, costs one life, resets combo, and the run continues. Zero lives ends the run.
- Beat modes `soft`, `medium` and `hard` all ship and switch at runtime. See `GameConfig` in `events.ts`. The owner will review every beat mode after the game is done.
- Keyboard play must be as fast as mouse play. See `input.ts`. Both layouts must be usable without reaching. D moves right. C and R chord.
- Guaranteed next safe move: see the INVARIANT on `World` in `board.ts`.

## Time and audio rules

- `AudioContext.currentTime` is the only clock for gameplay and visuals. No `setTimeout`, `setInterval` or frame timestamps for beat logic.
- Input actions carry `at` in audio time, captured in the DOM event handler.
- `MusicSource` pairs play and pause with a shared `BeatClock`. Scoring and rendering depend only on the clock for music timing.
- `AudioEngine.pause()` freezes music and grading time and discards effects requested while paused. Await `resume()` to continue from the paused beat. Calling it during playback has no effect.
- Sound effects quantise to the track grid and stay in the track key.

## Accessibility rules

- With the keyboard cursor active on the board, Tab triggers `nextFrontier` and the input handler calls `preventDefault()`. Shift+Tab always allows focus to leave the board. With the cursor inactive, Tab also keeps its browser behaviour.
- At startup, integration passes `matchMedia("(prefers-reduced-motion: reduce)").matches` and the player settings to `feelOptions` to initialise `GameConfig.reducedMotion`.
- Reduced motion setting disables shake and large flashes and keeps pulses subtle.
- No flash faster than 3 per second. No full screen high contrast strobing.
- Colour is never the only carrier of information. Numbers have shape or glyph differences.

## Code conventions

- TypeScript strict. No `any`. No new dependencies without asking, except tiny dev tools.
- Keep functions small and files focused. Prefer pure functions in the engine so tests are simple.
- Tests with Vitest. Each task lists its own acceptance checks. Run `npm run typecheck` and `npm test` before reporting done.
- Commit subjects use conventional prefixes: `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`. Do not add a co-author trailer.
- Prose, comments and docs contain no em dashes, no en dashes, no timelines and no cryptic abbreviations or labels.
- macOS: use `python3` if Python is needed.
- Open a pull request ready for review against `main` when done. Do not merge it.

## Replay

`src/replay` consumes the existing input, board, event and audio contracts. A Replay
contains seed, board difficulty, initial beat mode, track name and ordered tuples.
Each starts with audio seconds since start and an action name. Cell actions add
x, y and the original timing result. Beat callbacks add beat, bar and beat in bar.
Mode changes add the new mode. Hints have no payload. The suspended audio context
excludes pauses. Playback advances on audio time, dispatching due entries in order
to act, beat, setMode and hint. Live beats and moves stay out of playback.
Only the renderer follows cells and drains dirty state.
