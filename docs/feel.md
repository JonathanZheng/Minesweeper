# Board feedback

Open [the feel lab](/labs/feel-lab.html) with `npm run dev`. Use the buttons or Tab and Enter. The lab starts at minimum zoom. Beat buttons inject individual ticks for inspection. In play the game forwards BeatClock ticks and the layer samples audio seconds on each frame.

The renderer exposes FeelView.setShakeOffset in CSS pixels. Translating its canvas leaves the camera unchanged and picking follows the translated bounding rectangle. The HUD stays fixed. The impacts table sets strength in cells and duration in milliseconds. A squared decay brings the offset to zero. Pause clears effects and disposal removes the overlay and resets translation before a new run.

A downbeat or perfect move brightens the ochre edge. Perfect chords add a small kick. Cascades emit warm flecks and openings of 12 or more cells shake the board. Mine hits use a clay wash and a stronger burst. Game over replaces the previous shake. Every fourth consecutive perfect move adds an ochre wash. Flashes are separated by at least one third of an audio second.

Use `mountFeel(...).feel.configure({ shakeEnabled, animationSpeed, reducedMotion })` for settings. Speed clamps to 0.5 through 1.5 and affects cosmetics only. The lab follows the system motion preference. The game passes null for the motion query to mountFeel and configures reduced motion from both the system and player preferences at mount and on changes. Reduced motion clears moving effects and replaces washes with a stationary coloured edge. The pool has 32 reusable records and matching DOM nodes. Excess particles are skipped.

`setShakeStyle(style)` changes the frequency, drift, strength and duration of later shakes. Biomes supply their own styles through this hook; the default style is unchanged. Reduced motion still clears shake for every style. See [biomes](biomes.md).

## Frame cadence

Headless Chrome with GPU enabled at 1440 by 900 CSS pixels, device scale 1 and 26 pixels per cell averaged 60.00 fps. The 95th percentile frame interval was 16.7 ms, the maximum was 16.8 ms and zero of 120 intervals exceeded 25 ms.

To repeat, open the lab, click Cascade once and allow textures to settle. Click Cascade every sixth animation frame for 24 warmup frames and 120 measured intervals. Each trigger marks a 16 by 16 patch dirty and emits a synthetic 40-cell opening with shake and particles. Only the first click reveals the origin. This measures browser frame cadence with redraws and excludes repeated solver generation. Other hardware and display densities were not measured.

[Downbeat](screenshots/feel/feel-Downbeat.png) · [Mine hit](screenshots/feel/feel-Mine.png) · [Cascade](screenshots/feel/feel-Cascade.png)
