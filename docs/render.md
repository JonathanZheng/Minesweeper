# Board renderer

Run `npm run dev` and open [/labs/render-lab.html](/labs/render-lab.html). Drag to pan, scroll to zoom around the pointer, click to reveal and right click to flag. The dashed marker shows the engine's next safe move.

Pass a World to `createBoardRenderer` from `src/render`, then await `mount(parent)` on a sized element. Load Space Grotesk as in the lab before mounting. The returned object implements BoardRenderer and adds `zoomAt(clientX, clientY, absoluteZoom)`, `setHint(cellOrNull)` and `setReducedMotion(boolean)`. By default the system motion preference applies. Call `dispose()` when leaving the board.

Pass the player's Warm accent to `setAccent(name)` before mount and whenever the palette changes. This rebuilds the flag and dashed safe hint, preserving the digit colours. Forward input deltas to `panBy(dxPx, dyPx)` and `zoomBy(clientX, clientY, factor)`. Positive deltas drag the board right and down. A factor of 2 doubles the current zoom around the pointer.

Rendering pauses on WebGL context loss. After restoration the renderer rebuilds every texture using the latest accent and repaints active chunks. Dirty cells remain queued during the interruption.

Integer coordinates denote cell centres. The viewport uses CSS pixels per cell, including the gap. The pitch ranges from 0.5x to 2.5x the chosen base, normally 52 pixels. Call `setLook(settings.boardLook)` before mount and on settings changes. Changing the base keeps the centre and zoom factor.

`BoardLook` contains `tileSize` (24 to 96 CSS pixels), `gap` (0 to 8 design units beside a 40 unit Warm tile, default 3), `numberScale` (50 to 150 percent of the Warm digit, default 100) and `fadeWidth` (0 to 30 percent per edge, default 14). The renderer combines pending changes at draw time. Gap changes rebuild the texture set. Number and fade changes replace only their own textures. Pitch changes reuse textures. [Large tiles with small digits](screenshots/ui/look-board.png)

Picking accounts for canvas position and CSS scaling. The camera follows a cursor in the outer 18 percent of either axis. A manual viewport change cancels follow.

The renderer is the only consumer of `world.drainDirty()`. Calling it from the game loop would discard changes before the renderer sees them. The renderer drains world changes each animation frame and combines them with explicit dirty cells. Camera follow moves on the next frame instead of easing when reduced motion is active. Screen shake is suppressed there too, and the feel layer drops flashes entirely rather than leaving a static border cue. Only chunks intersecting the viewport stay attached. Leaving groups supply sprites for incoming groups. The spare pool retains at most the longer side of the visible chunk rectangle in chunks. Each cell uses one sprite with a shared raster texture. Crossing a pitch of 14 pixels repaints visible chunks, replacing digits with colour below that threshold. One stretched texture fades the edges. Idle frames skip drawing.

## Measurements

Run `npx vitest run tests/render/chunks.test.ts` for the CPU benchmark. At 3840 by 2160, centred on the origin at 0.5x, 10 by 6 groups held 15,360 tile sprites. Including the field, stage, cursor, hint and vignette gives 15,425 active display objects. Alignment can increase the range to 11 by 7 groups.

On an Apple M3, the first build took 47.44 ms. A one chunk horizontal pan across six rows averaged 1.49 ms over 50 steps. This measures real Pixi containers, sprites, pooling and engine reads with a placeholder texture. It excludes texture generation and GPU work.

In headless Chrome with Metal acceleration at 3840 by 2160 and device pixel ratio 1, the lab averaged 60 animation frames per second over 120 samples after 24 warmup frames. The test started at minimum zoom, dragged 20 pixels per frame and varied wheel delta sinusoidally with amplitude 4. This measures browser frame cadence on this machine. GPU load and device pixel ratio can change the result.

Run `node scripts/measure-frames.mjs` to repeat the frame measurement. The script starts Vite, opens `labs/perf-lab.html` in headless Chrome at 1440 by 900 with device pixel ratio 2 by default and records 240 animation frame intervals after 30 warmup frames. Each frame pans 20 pixels, varies wheel zoom sinusoidally with amplitude 4, toggles a visible flag every 10 frames and reveals a visible hidden cell every 15 frames. Pass `--width=`, `--height=`, `--dpr=`, `--frames=` or `--warmup=` to change the run, and `--json` for machine readable output. The budget is a mean frame time under 17 ms and a p99 under 20 ms. On an Apple M3, before and after this pass (no renderer code changed), 1440 by 900 at 2x measured mean 16.67 ms (60.0 frames per second) and p99 16.80 ms. At 3840 by 2160 and device pixel ratio 1 it also measured mean 16.67 ms and p99 16.80 ms.

`tests/render/performance.test.ts` guards the JavaScript work in a frame during `npm test`. At 3840 by 2160, a one chunk pan and a 64 cell dirty repaint must each stay under 4 ms p99. On the same machine they measured 0.44 ms and 0.04 ms. This covers chunk updates and repaint work, not GPU rendering, and it does not measure a mid range laptop or phone hardware.

## Lab screenshots

[Fresh start and edge fade](screenshots/render/render-fresh.png) · [Distant opening](screenshots/render/render-far.png) · [Minimum zoom](screenshots/render/render-out.png) · [Maximum zoom](screenshots/render/render-in.png)

The game calls setTheme with the appearance and accent before mounting and on settings changes. A theme change rebuilds textures, updates the clear colour and repaints visible chunks on the next frame. Accent changes alone refresh flags and hints.

Call `setPalette(theme)` to override the theme while a biome is active. The game
only passes a biome palette in Warm for Cavern and Abyss, with the player's chosen
accent. A change to the palette's colours rebuilds textures, updates the clear
colour and repaints visible chunks on the next frame. Passing the same colours
again does nothing. A palette that differs only in accent rebuilds just the flag
and safe hint. Call `setPalette(null)` to restore the
appearance selected with `setTheme`. See [biomes](biomes.md).
