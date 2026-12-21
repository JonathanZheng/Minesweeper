# Music sources for issue #42

Recommend [local files for #29](https://github.com/JonathanZheng/Minesweeper/issues/29)
with tap correction. A single Web Audio context can schedule both a decoded file
and its beat grid, suspend them together and grade input against the sound.
The owner should decide whether custom grids qualify for shared scores. Keep
them in personal results by default because players can choose easier grids.

## Streaming services

Spotify's [27 November 2024 announcement](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api)
removed Audio Features and Audio Analysis from new use cases. Registration
before that date alone did not preserve access. Existing extended mode apps
already relying on them were exempt from that change. Development mode apps
without a pending extension request were affected.

The [Web Playback SDK reference](https://developer.spotify.com/documentation/web-playback-sdk/reference)
documents playback controls and state including position in milliseconds.
It exposes no documented decoded samples, Web Audio node or beat callback.
I could not verify what reaches browser internals or any private access.
Even precise position would need a beat map. Independently, the
[Spotify Developer Policy](https://developer.spotify.com/policy) prohibits
games and synchronizing recordings with visual media. Rule out this connector
even if an existing app has analysis access.

I found no public YouTube Music playback or beat API in Google's
[YouTube developer catalog](https://developers.google.com/youtube/).
The [Data API](https://developers.google.com/youtube/v3) covers resources
such as videos and playlists. The [embedded player](https://developers.google.com/youtube/iframe_api_reference)
offers playback position and controls. Neither documents a beat grid or
sample stream. [YouTube developer policies, section III.I](https://developers.google.com/youtube/terms/developer-policies)
forbid isolating audio from audiovisual content and background players.
Do not extract sound or hide an embed for gameplay. I could not confirm
a partner exception or permission for a visible synchronized game.

## Options and timing

* For files the player has rights to use, decode locally and estimate beat
  times, downbeats and sections before play. Limit decoded memory and handle
  unsupported codecs. Preview a click against the song so players can correct
  half or double tempo and first beat errors. Test changing tempos against
  annotated files before trusting automatic grades.
* For manual calibration, estimate BPM from median tap intervals and align
  the first beat offset to taps stamped on the audio clock. Allow fine
  adjustment and retapping. A fixed grid drifts on live music. Independent
  players can seek or pause without warning, so reserve those for practice.
* Microphone listening needs consent and can capture conversation. Process
  locally and discard samples. Noise, headphones, input latency and the
  delay before detecting a beat make prediction unreliable. It cannot pause
  the external player. Service permissions for this use are unconfirmed.

## Contract boundary

A prepared MusicSource provides play, pause and the existing BeatClock.
For #29 map file seconds to the scheduled audio origin. Derive current bpm,
fractional beatPosition, phase, subdivisions and BeatTick.audioTime from
adjacent beat times. Map detected sections to SectionName and publish changes
through onSection. Keep the map stable during a run and freeze it on pause.

Grade the DOM event's captured audio seconds against the nearest mapped beat,
even if a frame delivers a late tick. Return signed error and the existing
45 ms perfect and 90 ms good windows. Scoring consumes the grade and applies
mode rules. Visuals consume phase and ticks. Neither needs file data or
service state. No detector accuracy or microphone latency was measured here.
