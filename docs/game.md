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

## Time bank and beat modes

The accent bar starts at 30 seconds and holds up to 45. Reduced motion shows whole seconds. The audio clock drains one second per second at first. The rate increases continuously by 0.3 per active minute, so an idle Medium run lasts about 28 seconds. Hard multiplies the current rate by 1.35. Pause and window blur freeze both time and growth. Daily uses the same curve and UTC seed rules.

Tune these values in src/game/bank.ts. A safe reveal adds 0.8 seconds and a safe chord adds 1.2. Each additional cell adds 0.08. A mine costs 8 seconds and one life. Mixed chords only incur penalties. Placing or removing flags has no effect on the bank. A misplaced flag can cause a chord to open a mine.

## Scoring

Every safe reveal or chord extends the combo. A reveal earns 10 points and a chord earns 25, plus 5 per additional cell. Multiply that total by 2 starting on move four and by 3 starting on move eight. A mine resets the combo. Flags, waiting, off-beat moves and mode changes preserve it.

Medium and Hard add 5 points and 0.2 seconds for a perfect (within 45 ms) or good (within 90 ms) opening. This flat award replaces timing specials. Easy skips timing awards. Every tenth safe opening without a hint or mine earns another 100 points in all modes. Neither award is multiplied.

Depth tracks the deepest opened or exploded cell during the run, including the initial opening, without changing scoring, rules, seeds or replay verification. Topsoil starts at depth 0, Cavern at depth 12 and Abyss at depth 20. Each biome has its own music layer mix and shake style, and Cavern and Abyss add their own palette. See [biomes](biomes.md).

A paid hint resets only hint-free progress. Reusing a visible hint is free until a reveal or chord changes the board. Insufficient points leave the score untouched.

## Completed runs

An empty bank or losing the final life records one result. History and bests use sweep.history.v2 and leave older records untouched. A restart or return to the menu abandons the current run. Play again starts a fresh board with the selected track and mode. The results show a new personal best for the first score or a strict improvement on that track in the finishing beat mode and starting board difficulty for regular runs.

Missing board difficulties count as Standard. History saves the completion date, track name, finishing beat mode, starting board difficulty, score, cells opened, longest combo, total perfect moves and elapsed whole seconds on the audio clock. Perfect moves count across broken streaks. Easy moves and chords that hit mines do not count as perfect.

### Daily runs

Daily run captures the UTC date before loading audio. The pure dailyRun helper converts
that date to a numeric YYYYMMDD seed. The world uses the saved difficulty, so players
should choose the same difficulty to compare boards. Restart and Play again keep Daily
selected and sample the date again. A run crossing midnight scores against its start date.
New run always draws a random seed.

## Replay

Replay on the results screen rebuilds the completed run and follows its moves.
Only recorded timestamps drain the replay bank. A recorded timeout covers the gap after the last beat.
Pause, resume and restart remain available. Watching again leaves history unchanged.
The latest result uses its in-memory log. Local storage key `replays.v1` retains
up to five completed runs newest first, capped at 262144 UTF-16 code units.
Runs over this cap are not stored. Instant playback still works when a run exceeds
the cap or storage is unavailable. Playback of saved runs after a reload is deferred
to a later release. Treat stored logs as untrusted and validate them before playback.
Camera gestures are omitted. Clip export is unavailable.
