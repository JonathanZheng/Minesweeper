# Audio engine

Run `npm run dev` and open `/labs/audio-lab.html`. Unlock audio, select a track and press Start. Selecting a track during playback restarts at its intro. The peak readout holds the highest sampled level since Start. Lower intensity to hear the pad and hats alone.

| Track | BPM | Key | Bars | Feel |
| --- | ---: | --- | ---: | --- |
| Bedrock | 96 | D minor | 20 | Heavy half-time snare |
| Prism | 118 | A Dorian | 28 | Four on the floor with offbeat bass |
| Switchback | 140 | F# minor | 32 | Syncopated bass and sawtooth lead |
| Tripwire | 160 | E Phrygian | 36 | Rapid hats and tightly spaced lead notes |

## Integration

Import `createAudioEngine` and `TRACKS` from `src/audio`. Call `await engine.unlock()` from a user gesture. The first track is loaded by default. To switch, call `await engine.loadTrack(track)` followed by `engine.start()`. Loading stops the previous track and preserves clock subscriptions. Stop fades out scheduled music and effects. Effects also work between runs.

During playback, call `engine.pause()` to freeze music and `clock.now()` together. Web Audio suspension keeps scheduled notes, the track origin and the next beat intact. Effects requested during the pause are discarded. Call `await engine.resume()` from a user gesture before accepting input again. Repeated calls are safe. Stopping or loading a track clears the pause. Suspension affects the whole audio context, so use a dedicated context if other audio must keep playing.

`engine.setMusicIntensityOnBeat(value)` schedules a new music layer mix at the next beat's AudioContext time as soon as it is called. Web Audio automation applies the change on that beat, so output latency and animation frame timing do not delay it. A second request before that beat replaces the scheduled change, and stopping cancels any future pending change. `engine.setIntensity(value)` applies a mix immediately. Biomes use the scheduled form so changes land on the beat without changing the player's track. See [biomes](biomes.md).

## Timing

The scheduler wakes every 25 ms and queues 150 ms of sixteenths. Each step starts at the audio origin plus its integer index times `15 / bpm`. A throttled scheduler skips expired notes. The interval only wakes the scheduler. All oscillators, noise and envelopes use Web Audio time.

`clock.now()` subtracts output latency (falling back to base latency) from the render clock to estimate the sample currently playing. Capture this value in the input handler for `grade`. After a gap in animation frames, the clock reports only the latest beat and current section.

During playback, effects snap to the next grid point if it is within 70 ms. Longer waits, stopped playback and `quantise: "none"` trigger immediate feedback. Use **Max quantise wait** in the lab to compare immediate playback (0 ms) with full sixteenth-note quantisation (200 ms for the included tracks). The default is `MAX_QUANTISE_WAIT_SECONDS` in `src/audio/index.ts`.

Beat and bar counters start at zero and advance continuously. The lab displays them starting at one. After the outro, pattern and section lookup wrap to `loopStartBar`.

## Adding a track

Append a unique preset to `TRACKS` in `src/audio/tracks.ts`. Supply the bass tonic as a MIDI note, scale offsets in semitones, and a list of chord roots as zero-based scale degrees. Negative degrees descend into the previous octave. Reveal values use the same scale.

Pass the five section lengths in bars to `arrangement`. It computes contiguous sections and loops from the build. Enter drum steps from 0 to 15 in a four-beat bar. Lead pairs give step and chord-relative scale degree. Bass triples add length in sixteenths. Choose a lead waveform, update the preset expectations in `tests/audio`, run `npm test` and audition both intensity extremes in the lab.

## Music sources

The built-in engine also implements `MusicSource`. After unlock and track selection,
`await source.play()` starts or resumes playback. Repeating it preserves the beat.
Use `source.pause()` and the same `source.clock` throughout. Existing callers can
still use separate start and resume commands. See [music sources](music-sources.md).
