# Biomes

Depth is the Chebyshev distance from the world origin of the furthest opened or
exploded cell in the current run. When a run starts, depth includes the cells
already opened by the initial flood, so it begins at the deepest cell of that
opening (up to 8 on Relaxed and Standard, up to 5 on Tricky). Every safe reveal or
chord can only increase the deepest depth, and a mine hit counts the exploded
cell. Returning toward the origin does not decrease depth, so a run never moves
back to an earlier biome.

All biome data lives in `src/biomes/index.ts`. `BIOMES` defines the depth boundary,
music layer mix and shake style for each biome, plus a palette for Cavern and
Abyss.

| Biome | Starts at depth | Music layer | Shake style |
| --- | ---: | --- | --- |
| Topsoil | 0 | Pad, intensity 0.55 | Sway |
| Cavern | 12 | Groove, intensity 0.75 | Rumble |
| Abyss | 20 | Drive, intensity 1 | Jolt |

## Music and track choice

A biome changes the mix of the existing music layers, not the selected track or
beat mode. The player's chosen track keeps playing. At run start the layer mix is
applied immediately before playback begins. On a biome change, `applyBiome` calls
`audio.setMusicIntensityOnBeat`, which schedules the new mix at the next beat's
AudioContext time right away. It lands on the beat without waiting for an
animation frame or the output latency of the previous beat. Music timing, beat
grading, scoring, seeds and replay verification are unchanged. Leaving the run
restores `DEFAULT_MUSIC_INTENSITY`.

## Palette

Cavern and Abyss each supply every colour role plus all eight digit colours.
Topsoil has no palette of its own. Paper and High contrast keep the player's selected appearance and accent in every biome. In Warm,
Topsoil uses the player's Warm theme and chosen accent. Cavern and Abyss apply
their biome background and digits while keeping the player's chosen Warm accent,
including when the accent is changed from Settings during a run.

`applyBiomeLook` passes the resulting palette to `applyPalette` and to the
renderer through `setPalette`. `applyPalette` uses `cover.from` as a flat colour
for `--cover` because CSS borders cannot take a gradient. Returning to the menu or
starting a new run clears the inline palette, restoring the player's selected
appearance. Tests check every palette combination at 4.5 to 1 or higher for text
and digits and 3 to 1 for focus. The renderer rebuilds its textures and repaints
visible chunks only when the colours they use change.

## Shake style

The feel layer keeps its default shake behaviour until `setShakeStyle` supplies a
biome style. Each style controls frequency, drift, strength and duration:
Topsoil sways gently, Cavern rumbles at a medium pace and Abyss jolts sharply at
up to 3 Hz. Reduced motion, including the system preference and the Settings
switch, still suppresses shake for every biome. Screen shake off also suppresses
it.

Entering a biome announces the biome name in the run's live region. If the move
that enters it also ends the run, the game over announcement is kept instead. That
announcement replaces the regular HUD update for one second so it is not
overwritten immediately.

[Screenshot: Topsoil](screenshots/biomes/topsoil.png) · [Screenshot: Cavern](screenshots/biomes/cavern.png) · [Screenshot: Abyss](screenshots/biomes/abyss.png)
