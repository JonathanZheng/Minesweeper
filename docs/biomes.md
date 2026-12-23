# Biomes

Depth is the Chebyshev distance from the world origin of the furthest opened or
exploded cell in the current run. The initial opening starts the run at depth 1.
Every safe reveal or chord can only increase the deepest depth, and a mine hit
counts the exploded cell. Returning toward the origin does not decrease depth, so
a run never moves back to an earlier biome.

All biome data lives in `src/biomes/index.ts`. `BIOMES` defines the depth boundary,
palette, music layer mix and shake style for each biome.

| Biome | Starts at depth | Music layer | Shake style |
| --- | ---: | --- | --- |
| Topsoil | 1 | Pad, intensity 0.28 | Sway |
| Cavern | 8 | Groove, intensity 0.62 | Rumble |
| Abyss | 16 | Drive, intensity 1 | Jolt |

## Music and track choice

A biome changes the mix of the existing music layers, not the selected track or
beat mode. The player's chosen track keeps playing. At run start the layer mix is
applied immediately before playback begins. On a biome change, `applyBiome` calls
`audio.setMusicIntensityOnBeat`, which holds the new mix until the next beat on
the shared `BeatClock`. Music timing, beat grading, scoring, seeds and replay
verification are unchanged. Leaving the run restores `DEFAULT_MUSIC_INTENSITY`.

## Palette

Each biome supplies every colour role plus all eight digit colours. The integration
applies them inline as CSS custom properties with `applyPalette` and passes
`paletteTheme` to the renderer through `setPalette`. This overrides the appearance
selected in Settings while the run is active. Returning to the menu or starting a
new run clears the inline palette, restoring the player's selected appearance.
Tests check every palette at 4.5 to 1 or higher for text and digits and 3 to 1 for
focus. The renderer rebuilds its textures and repaints visible chunks when the
palette changes.

## Shake style

The feel layer keeps its default shake behaviour until `setShakeStyle` supplies a
biome style. Each style controls frequency, drift, strength and duration:
Topsoil sways gently, Cavern rumbles at a medium pace and Abyss jolts sharply.
Reduced motion, including the system preference and the Settings switch, still
suppresses shake for every biome. Screen shake off also suppresses it.

[Screenshot: Topsoil](screenshots/biomes/topsoil.png) · [Screenshot: Cavern](screenshots/biomes/cavern.png) · [Screenshot: Abyss](screenshots/biomes/abyss.png)
