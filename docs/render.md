# Board renderer

Run `npm run dev` and open [/render-lab.html](/render-lab.html). Drag to pan, scroll to zoom around the pointer, click to reveal and right click to flag. The dashed marker shows the engine's next safe move.

Pass a World to `createBoardRenderer` from `src/render`, then await `mount(parent)` on a sized element. Load Space Grotesk as in the lab before mounting. The returned object implements BoardRenderer and adds `zoomAt(clientX, clientY, absoluteZoom)`, `setHint(cellOrNull)` and `setReducedMotion(boolean)`. By default the system motion preference applies. Call `dispose()` when leaving the board.

Pass the player's Warm accent to `setAccent(name)` before mount and whenever the palette changes. This rebuilds the flag and dashed safe hint, preserving the digit colours. Forward input deltas to `panBy(dxPx, dyPx)` and `zoomBy(clientX, clientY, factor)`. Positive deltas drag the board right and down. A factor of 2 doubles the current zoom around the pointer.

Rendering pauses on WebGL context loss. After restoration the renderer rebuilds every texture using the latest accent and repaints active chunks. Dirty cells remain queued during the interruption.

Integer coordinates denote cell centres. The viewport uses CSS pixels per cell, including the gap. The pitch ranges from 0.5x to 2.5x the chosen base, normally 52 pixels. Call `setLook(settings.boardLook)` before mount and on settings changes. Changing the base keeps the centre and zoom factor.

`BoardLook` contains `tileSize` (24 to 96 CSS pixels), `gap` (0 to 8 design units beside a 40 unit Warm tile, default 3), `numberScale` (50 to 150 percent of the Warm digit, default 100) and `fadeWidth` (0 to 30 percent per edge, default 14). The renderer combines pending changes at draw time. Gap changes rebuild the texture set. Number and fade changes replace only their own textures. Pitch changes reuse textures. [Large tiles with small digits](screenshots/look-board.png)

Picking accounts for canvas position and CSS scaling. The camera follows a cursor in the outer 18 percent of either axis. A manual viewport change cancels follow.

The renderer is the only consumer of `world.drainDirty()`. Calling it from the game loop would discard changes before the renderer sees them. The renderer drains world changes each animation frame and combines them with explicit dirty cells. Camera follow moves on the next frame instead of easing when reduced motion is active. Screen shake is suppressed there too, and the feel layer drops flashes entirely rather than leaving a static border cue. Only chunks intersecting the viewport stay attached. Leaving groups supply sprites for incoming groups. The spare pool retains at most the longer side of the visible chunk rectangle in chunks. Each cell uses one sprite with a shared raster texture. Crossing a pitch of 14 pixels repaints visible chunks, replacing digits with colour below that threshold. One stretched texture fades the edges. Idle frames skip drawing.

## Measurements

Run `npx vitest run tests/render/chunks.test.ts` for the CPU benchmark. At 3840 by 2160, centred on the origin at 0.5x, 10 by 6 groups held 15,360 tile sprites. Including the field, stage, cursor, hint and vignette gives 15,425 active display objects. Alignment can increase the range to 11 by 7 groups.

On an Apple M3, the first build took 47.44 ms. A one chunk horizontal pan across six rows averaged 1.49 ms over 50 steps. This measures real Pixi containers, sprites, pooling and engine reads with a placeholder texture. It excludes texture generation and GPU work.

In headless Chrome with Metal acceleration at 3840 by 2160 and device pixel ratio 1, the lab averaged 60 animation frames per second over 120 samples after 24 warmup frames. The test started at minimum zoom, dragged 20 pixels per frame and varied wheel delta sinusoidally with amplitude 4. This measures browser frame cadence on this machine. GPU load and device pixel ratio can change the result.

## Lab screenshots

[Fresh start and edge fade](screenshots/render-fresh.png) · [Distant opening](screenshots/render-far.png) · [Minimum zoom](screenshots/render-out.png) · [Maximum zoom](screenshots/render-in.png)
