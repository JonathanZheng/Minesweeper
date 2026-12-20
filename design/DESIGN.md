# Infinite Minesweeper

## Warm

**Recommendation.** Use Warm as the default, with ochre selected. The charcoal field gives the eyes a quiet place to rest. The score sits directly above the cursor's playing area. Four ticks mark the beat while the numbers stay still. The player can change the accent without relearning the number colours. Lunaria, Sounding and Opaline remain available as alternatives.

[Home](prototypes/warm-home.html) · [Board](prototypes/warm-game.html) · [Settings](prototypes/warm-settings.html) · [Run history](prototypes/warm-history.html)

![Warm board, with the four beat meter above the field](screenshots/warm-game.png)

### Review the screens

Open `design/prototypes/warm-home.html` in the checkout. These four static pages share local styles, scripts and fonts. They work offline. The mine on the home screen carries the same four beat marks as the meter in play. Choose a track with the arrows and a mode with the pill control. Open the [accent popover](screenshots/warm-palette.png) from the circular palette button at top right. Its icon uses the current accent. The labelled native popover focuses the selected swatch, marked by a ring and a pressed state. Use Tab or arrow keys to navigate the five colours and Enter or Space to select. Selection, Escape and outside clicks dismiss it. Save the choice in local storage and pass it through local links for offline browsing.

The game screen always shows a fixed 120 BPM Hard mode example for comparison. Click the board to preview an impact. Pan the field under the centre cursor with the arrow keys. Escape opens Pause. The scores, history and board position are samples. The prototypes preview settings and movement without running the audio engine, saving runs, rebinding game inputs or vibrating the device.

| Screen | Review image | Hierarchy and behaviour |
| --- | --- | --- |
| Home | [1440 × 900](screenshots/warm-home.png) | Centre a mine inside a circular tempo scale. Follow it with the game name, track, mode, a single line of help and New run. Give Settings, Run history and Keys quiet text labels. |
| Board | [40 px](screenshots/warm-game.png) · [36 px](screenshots/warm-game-36px.png) · [28 px](screenshots/warm-game-28px.png) | The score stays centred between three life slots and the multiplier with combo. Hollow slots show lives lost. Place the meter under the score and the keyboard legend in Pause. |
| Settings | [1440 × 900](screenshots/warm-settings.png) | Centre the title above two balanced columns. Sound and Motion stack on the left. Play and Theme stack on the right. At 940 px and below, read down one column. |
| Run history | [1440 × 900](screenshots/warm-history.png) | Show best score, best combo and most cells cleared alongside recent runs. Mark the peak of the twelve run chart and the matching row with a trophy. Hover a row to locate the run on the chart. |

The reference app leaves most of its hierarchy to a single accent. Here the player can scan the controls by shape and position. In the field, two charcoal values separate hidden and open cells. In Settings, short rows pair each slider with its exact value. In History, aligned scores and the highlighted peak put a personal best in context.

### Token map

Use [tokens.css](../src/ui/tokens.css) for the DOM and [tokens.ts](../src/ui/tokens.ts) for renderer data. Both default to Warm. `tokens` is `themes.warm`. Set `data-theme="warm"` on the root or leave the attribute off. `warmAccents` holds five numeric RGB values. `warmTheme(name)` resolves the matching accent, hint and life colours. The CSS counterpart is `data-accent` on the root. The theme changes instantly. The danger line, focus outline and number inks stay fixed.

| Role | Value | Application |
| --- | --- | --- |
| Ground | `#161514` | Page, tile gaps, text on accent |
| Surface | `#1e1c1a` | Control tracks and dialogs |
| Cover / open | `#2b2825` / `#1c1a18` | Hidden plate and revealed cell |
| Hairline | `#38332d` | Frame and control boundaries |
| Ink / secondary | `#ece5d6` / `#9a9183` | Headings, values and supporting labels |
| Hover / cursor | `#35312c` / `#3a352f` | Feedback on plain covers |
| Danger | `#c0654a` | Mine hit and dashed boundary |
| Ochre, sage, clay | `#c3a45e`, `#9db39a`, `#d98c6a` | Accent names `ochre`, `sage`, `clay` |
| Dusty blue, bone | `#8fb0c0`, `#ece5d6` | Accent names `dustyBlue`, `bone` |

Use 4 px spacing increments and 1 px hairlines. Keep fills flat. A 44 px circle holds a single icon. Text actions use a 56 px pill. Keep the main menu controls at most 352 px wide. Let the field reach each edge without a frame, padding or shadow.

### Typography

| Typeface | Size / weight | Role |
| --- | --- | --- |
| Space Grotesk | 44 / 600, 36 / 600, 30 / 600 | Game title, screen title and track |
| Space Grotesk | 48 / 600, 26 / 600, 22 / 600 | Personal bests, live score and multiplier |
| Space Grotesk | 22 / 700, 20 / 700, 16 / 700 | Digits in 40, 36 and 28 px cells |
| Inter | 16 / 400, 14 / 500, 13 / 400 | Control names, actions and short explanations |
| Inter | 12 / 600 | Group names with 0.15 em tracking |

Use tabular figures for measurements, scores and rows of history. The two local variable fonts are [Space Grotesk](../public/fonts/SpaceGrotesk-OFL.txt) and [Inter](../public/fonts/Inter-OFL.txt), under the SIL Open Font License 1.1. The [Inter source](https://github.com/google/fonts/tree/main/ofl/inter) and [Space Grotesk source](https://github.com/google/fonts/tree/main/ofl/spacegrotesk) are available upstream. Only the alternate Lunaria study uses [Fraunces](../public/fonts/Fraunces-OFL.txt).

### The field

Fill the viewport below a 64 px desktop bar. At 100%, use 40 px tiles, 8 px corners and 3 px gaps. Seed each tile by its world coordinates and render two extra rows and columns past each edge. Revisiting a location restores its pattern. The sample numbers illustrate typography and do not encode mine counts.

Intersect horizontal and vertical CSS gradient masks on the viewport with `mask-composite: intersect`. Fade from full opacity at 14% inward to transparent at each edge, revealing the ground colour (#161514). Keep the mask stationary while the tiles move. Keep the bar and zoom controls outside the mask.

- Drag, scroll on either axis or use WASD or arrows to pan. Shift with a movement key advances five cells.
- Pinch around the midpoint, or use Ctrl or Cmd with the wheel or the plus and minus keys around the pointer. Without a pointer, use the centre. The lower right control shows the percentage and zooms in 25 percentage point steps. Reset or 0 restores the origin at 100%.
- Zoom from [50%](screenshots/warm-game-zoomed-out.png) to 250%. Compare the [175% view](screenshots/warm-game-zoomed-in.png). Leave zero empty. Centre one bold digit per numbered tile, sized at half the tile width plus 2 px. This gives 16 px at 28 px and 12 px at 20 px. If a renderer goes below 14 px, hide digits and tint each numbered tile with its number colour.
- Read the numbers in order using linen, ochre, rust, sage, blue, rose, straw and ivory. Each has a distinct lightness. Contrast against open paper ranges from 5.59:1 to 14.75:1. Keep the digits at full opacity, even near danger.
- Use a solid 2 px ivory outline for the keyboard cursor. Deepen it to 3 px on keyboard focus. Preserve the underlying symbol or number. A hint has a dashed accent outline and an outlined four point star. Both indications can occupy one tile.
- The flag has a notched end and upright mast. A hit replaces the cover with a burnt orange cell and a dark eight spoke mine. Remove one life, clear the combo and keep the crater visible. At zero lives show final score, revealed count, best combo and retry.
- Omit the danger line in this static example. A stationary boundary would suggest a last row in an endless field. In live Hard mode the boundary advances on the bar.
- Inspect the eight three columns left and two rows above centre at `prototypes/warm-game.html?cell=28` or `?cell=36`. Both openings stay visible.

### Beat, input and motion

Four 18 × 2 px strokes beneath the score advance one at a time. The numbers and cursor never pulse. A board impact travels up to 5 px and settles over 240 ms at normal speed. Leave the HUD fixed. Both the operating system preference and the Reduce motion switch disable pulses and shake, leaving the first tick visible.

The home ring previews Bedrock at 96 BPM, Prism at 118, Switchback at 140 and Tripwire at 160. The board study uses `--beat-ms: 500ms`. In play derive the period from 60000 divided by BPM and the phase from `BeatClock.beatPhase()` on the audio clock. Use one local light cycle per beat, at most 2.67 per second. Easy leaves scoring independent of timing. Medium rewards on beat reveals with a multiplier. Hard adds the moving boundary.

Sound groups Master, Music, Effects and Sound timing. The last control caps the wait for the next musical subdivision at 70 ms by default. Allow 0 to 150 ms in 5 ms steps. Pass seconds to `setMaxQuantiseWait`. Animation speed ranges from 0 to 150% and changes cosmetic durations only. Play includes Easy dig for a satisfied number, the future touch default of Dig or Flag, vibration and editable key bindings. The Theme row links to **Warm**, Lunaria, Sounding and Opaline, in that order.

Use `DEFAULT_BINDINGS` for keyboard actions. Move with arrows, WASD or IJKL and hold Shift to leap. Space or Enter reveals, F, E or Q flags, C or R chords, Tab finds the next frontier and H spends 250 points on a hint. Escape or P pauses and N restarts. Keep normal Tab navigation inside menus. Keep instructions to one line and show costs before a choice.

## Alternate themes

The three earlier studies share the same board controls and typed token structure. Open their settings for alternate previews or return to Warm. Each alternate has a separate material treatment. Their standalone examples use the same static 120 BPM review tempo.

| Study | Static prototype | Full size |
| --- | --- | --- |
| 1. Sounding | [Open the sonar study](prototypes/prototype-1.html) | [1440 × 900](screenshots/sounding.png) |
| 2. Lunaria | [Open the lunar chart](prototypes/prototype-2.html) | [1440 × 900](screenshots/lunaria.png) |
| 3. Opaline | [Open the glass study](prototypes/prototype-3.html) | [1440 × 900](screenshots/opaline.png) |

**Sounding** treats each reveal as a reading of the seabed. Fine depth contours and calibrated rails surround pressure moulded teal keys. The bevel catches light along the upper edge. Space Grotesk sets the widely spaced name and the high contrast figures. The palette pairs deep water `#062831` with petrol `#12606a`, lime `#c9f881` and shrimp `#ff936e`. The kick sends a thin wave out from the keyboard target. Higher notes leave a faint glow behind the numbers, while a cascade would travel outwards like a return echo. This gives the clearest local beat cue.

**Lunaria** makes the infinite field feel like a hand bound atlas. The moon, craters, orbit lines and cut mountain ridges occupy the margins. Inside the brass rule, a raised blue plate gives way to matte ink when opened. A Fraunces title and score sit above Space Grotesk numerals and controls. The palette combines ink `#101925`, slate `#314963`, parchment `#faf0d9`, brass `#f6ca81` and coral `#ff806e`. The kick opens a ring around a fixed four point star. The paired waveforms contract between beats.

**Opaline** borrows the feel of a desktop instrument. A frosted key has a white lip, a cool translucent centre and a soft lower edge. The frame sits over ribbed glass loops. Space Grotesk carries a compact wordmark and large score in the left rail. Celadon `#e4eee9`, porcelain `#f4f8ed`, dark ink `#162c39` and burnt orange `#ae3713` keep the surface legible in daylight. Low notes swell a reflected highlight along the outer glass. A record groove in the rail marks the beat. The raised face drops under a finger, like a synth key. The rail leaves less room for the field on smaller laptops.

### Tile fills for the renderer

`tokens.ts` is the source of truth. In each theme, `color.cover`, `color.flag` and `color.cursor` are `TileGradient` records. Angles run clockwise from up. Draw `from` at 0 and `to` at 1. Preserve the alpha channel in eight digit hex colours. When present, add `via.color` at `via.offset`. Equal endpoints with no middle stop mean a solid fill.

Mirror these three records in `tokens.css` as `--cover`, `--flag` and `--cursor` under the corresponding theme selector. Write the angle in degrees followed by the colours in order, as in `linear-gradient(155deg, #314963, #263a50)`. Insert the middle colour with its percentage when present. Use a single hex value for solid fills. Check these pairs together whenever the palette changes.

| Theme | Cover | Flag | Cursor |
| --- | --- | --- | --- |
| Warm | Solid `#2b2825` | Solid `#2b2825` | Solid `#3a352f` |
| Lunaria | 155°, `#314963` to `#263a50` | 145°, `#494842` to `#393844` | 145°, `#8a673d` to `#534534` |
| Sounding | 165°, `#12606a` to `#0e4854` | Same as cover | Solid `#425f42` |
| Opaline | 150°, `#fcffffaa` through `#c1e2de40` at 52% to `#eefffdaa` | 150°, `#fff5dc` to `#ffbd94` | Solid `#ff9464` |
