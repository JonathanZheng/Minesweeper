# Playing a run

Choose a track and a beat mode, then select New run. Click a cover to reveal, right click to flag or middle click a number to chord. Drag or scroll to pan. Pinch or hold Control while scrolling to zoom.

Use arrows, WASD or IJKL to move, Shift to leap, Space to reveal, F to flag and C to chord. Tab finds a nearby frontier after moving. H buys a hint for 250 points. A flagged hint needs to be unflagged first. Escape or P pauses and resumes. N restarts with a fresh seed.

## Run states

```text
menu  --> playing  --> over
            ^  |         |
            |  v         |
           paused        |
            |            |
            +--> menu <--+
```

New run, Restart and Play again create a fresh world and session. Pause and window blur suspend the audio clock and block input. Resume waits for the audio engine before enabling play. Each exploded mine costs one of three lives. Losing a life resets every streak. A mixed chord counts opened cells but earns no points. Zero lives ends play.

## Beat modes

Change modes in Pause. Switching clears timing streaks and keeps score, lives, hint progress and the same board. Density is independent of music and mode.

* Easy follows the music visually. Only base, extra cells and hint-free bonuses score.
* Medium grades successful reveals and chords using BeatClock.grade at the input audio timestamp. Off-beat moves still open cells and earn base and extra cell points. They break the timing chain. Flags, ignored moves and waiting do not change the chain.
* Hard adds a horizontal line starting six rows above the origin or last successful action. Each new musical bar moves it down one row, including skipped bars. The first playing beat only sets the bar reference, so starting mid-bar does not advance the line. Reveal or chord farther down to keep ahead. The action target sets your position. Panning and cursor movement do not count. At a bar boundary, if the line reaches or passes your row you lose a life and the line resets six rows above you.

## Scoring

| Component | Points |
| --- | ---: |
| Reveal | 10 |
| Chord | 25 |
| Each additional cell opened by the action | 5 |
| Perfect, up to 45 ms early or late | 20 |
| Good, beyond 45 through 90 ms | 10 |
| Off beat, beyond 90 ms | 0 |
| Every fourth consecutive perfect | 100 |
| On-beat opening of 12 or more cells | 75 |
| On-beat chord | 50 |
| Every tenth successful move without a hint or life loss | 100 |

Multiply base, extra cells and timing together by 1 plus one per four consecutive good or perfect moves, capped at 5. The fourth move already earns double. Add all qualifying special bonuses afterwards. A paid hint resets only hint-free progress. Reusing the same visible hint is free until a reveal or chord changes the board. Insufficient points leave the score untouched.

To add a bonus, append a row to the specials array in src/game/scoring.ts with name, points and the desired conditions. For example, `{ name: "Double time", chord: true, minimumOpened: 6, onBeat: true, points: 80 }` rewards timed chords opening at least six cells. Conditions in a row must all match. Use perfectEvery or hintFreeEvery for repeating milestones. Add an example to tests/game/game.test.ts.

## Completed runs

Losing the final life records one result. A restart or return to the menu abandons the current run. Play again starts a fresh board with the selected track and mode. The results show a new personal best for the first score or a strict improvement on that track in the finishing beat mode.

History saves the completion date, track name, finishing beat mode, starting board difficulty, score, cells opened, longest combo, total perfect moves and elapsed whole seconds on the audio clock. Perfect moves count across broken streaks. Easy moves and chords that hit mines do not count as perfect.

### Daily runs

Daily run captures the UTC date before loading audio. The pure dailyRun helper converts
that date to a numeric YYYYMMDD seed. The world uses the saved difficulty, so players
should choose the same difficulty to compare boards. Restart and Play again keep Daily
selected and sample the date again. A run crossing midnight scores against its start date.
New run always draws a random seed.

## Replay

Replay on the results screen rebuilds the completed run and follows its moves.
Pause, resume and restart remain available. Watching again leaves history unchanged.
The latest result uses its in-memory log. Local storage key `replays.v1` retains
up to five completed runs newest first, capped at 262144 UTF-16 code units.
Runs over this cap are not stored. Instant playback still works when a run exceeds
the cap or storage is unavailable. Playback of saved runs after a reload is deferred
to a later release. Treat stored logs as untrusted and validate them before playback.
Camera gestures are omitted. Clip export is unavailable.
