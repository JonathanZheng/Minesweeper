# Infinite Minesweeper

## Three directions

| Study | Static prototype | Full size |
| --- | --- | --- |
| 1. Sounding | [Open the sonar study](prototype-1.html) | [1440 × 900](screenshots/sounding.png) |
| 2. Lunaria | [Open the lunar chart](prototype-2.html) | [1440 × 900](screenshots/lunaria.png) |
| 3. Opaline | [Open the glass study](prototype-3.html) | [1440 × 900](screenshots/opaline.png) |

**Sounding** treats each reveal as a reading of the seabed. Fine depth contours and calibrated rails surround pressure moulded teal keys. A recessed circle catches the light on each key. Space Grotesk sets the widely spaced name and the high contrast figures. The palette pairs deep water `#062831` with petrol `#12606a`, lime `#c9f881` and shrimp `#ff936e`. The kick sends a thin wave out from the keyboard target. Higher notes leave a faint glow behind the numbers, while a cascade would travel outwards like a return echo. This gives the clearest local beat cue. At high density the extra circles compete with the pips.

**Lunaria** makes the infinite field feel like a hand bound atlas. The moon, craters, orbit lines and cut mountain ridges occupy the margins. Inside the brass rule, a raised blue plate gives way to matte ink when opened. A Fraunces title and score sit above Space Grotesk numerals and controls. The palette combines ink `#101925`, slate `#314963`, parchment `#faf0d9`, brass `#f6ca81` and coral `#ff806e`. The kick opens a ring around a fixed four point star. The paired waveforms contract between beats. A reveal note leaves a pip pattern under its numeral, like a short mark in a field book.

**Opaline** borrows the feel of a desktop instrument. A frosted key has a white lip, a cool translucent centre and a soft lower edge. The frame sits over ribbed glass loops. Space Grotesk carries a compact wordmark and large score in the left rail. Celadon `#e4eee9`, porcelain `#f4f8ed`, dark ink `#162c39` and burnt orange `#ae3713` keep the surface legible in daylight. Low notes swell a reflected highlight along the outer glass. A record groove in the rail marks the beat. The raised face drops under a finger, like a synth key. The rail leaves less room for the field on smaller laptops.

## Recommendation

Ship **Lunaria** first. Its most useful distinction is between a plate that still has height and a number printed on a flat surface. That distinction survives a quick glance in greyscale. The ivory brackets, dashed mint circle and red hatched line have three different silhouettes. Brass is reserved for actions and rhythm. The two typefaces put character in the margins and give the player a consistent numeral alphabet in the field. The board can extend in any direction because none of the scenery carries game information.

![Lunaria board with keyboard brackets, a safe hint and the danger boundary](screenshots/lunaria.png)

### Review the studies

Open any HTML file directly in a browser. Each contains its own fonts, artwork, styles and sample data. The board opens in Hard mode to show every state together. Row 1, column 14 is the frozen hover sample. The board is a static 16 by 10 fixture. Click anywhere on it to demonstrate an impact. With the board focused, use the arrows to move the frame over any state. Space or Enter repeats the impact. No tile changes.

Select the wordmark for track selection. The rising line opens history, the sliders open settings and the pause icon or Escape opens pause. Direct previews also work by appending `#start`, `#pause`, `#over`, `#settings` or `#history`. The preview changes the theme, visible settings and movement locally. Start and retry return to the fixture. The 120 BPM board is a motion study. The chooser previews each track's actual tempo separately. Audio, persistent records, game rules, binding capture and device vibration belong to integration.

## Lunaria specification

### Surface and scale

Use [CSS tokens](../src/ui/tokens.css) in the DOM and [the typed theme map](../src/ui/tokens.ts) for renderer inputs. Import the CSS once. `tokens` and `themes.lunaria` are the default. Use `themes[themeName]` and set the document root's `data-theme` to `lunaria`, `sounding` or `opaline`. All three resolve the same roles, including all eight numbers, material, focus and error colours, font, geometry, shadows and timing. Shared spacing and motion rules keep the controls predictable. The direction studies also change the masthead, background and meter art. A release can retain a single public game name across themes.

#### Tile fills for the renderer

`tokens.ts` is the source of truth. In each theme, `color.cover`, `color.flag` and `color.cursor` are `TileGradient` records. Angles run clockwise from up. Draw `from` at 0 and `to` at 1. Preserve the alpha channel in eight digit hex colours. When present, add `via.color` at `via.offset`. Equal endpoints with no middle stop mean a solid fill.

Mirror these three records in `tokens.css` as `--cover`, `--flag` and `--cursor` under the corresponding theme selector. Write the angle in degrees followed by the colours in order, as in `linear-gradient(155deg, #314963, #263a50)`. Insert the middle colour with its percentage when present. Use a single hex value for solid fills. Check these pairs together whenever the palette changes.

| Theme | Cover | Flag | Cursor |
| --- | --- | --- | --- |
| Lunaria | 155°, `#314963` to `#263a50` | 145°, `#494842` to `#393844` | 145°, `#8a673d` to `#534534` |
| Sounding | 165°, `#12606a` to `#0e4854` | Same as cover | Solid `#425f42` |
| Opaline | 150°, `#fcffffaa` through `#c1e2de40` at 52% to `#eefffdaa` | 150°, `#fff5dc` to `#ffbd94` | Solid `#ff9464` |

#### Lunaria colours

| Role | Default | Use |
| --- | --- | --- |
| Base, open, grid | `#101925`, `#152231`, `#293340` | Page, flat paper and hairline cell seams |
| Ink, secondary | `#faf0d9`, `#c5c5bd` | Values and quiet labels |
| Accent, rule | `#f6ca81`, `#85745c` | Flags, meter, selected controls and dividers |
| Cover, hover | `#314963` to `#263a50`, `#48637d` | Raised face at 155 degrees, lifted face |
| Cursor, focus | `#8a673d` to `#534534`, `#fff4c5` | Hidden target only, universal frame |
| Hint, safe | `#204548`, `#9cf2d2` | Safe tile and star |
| Life, spent | `#ff9986`, `#dcc6b9` at 37% | Solid heart and faded socket |
| Burst, hit, danger | `#6c302f`, `#ffc2a6`, `#ff806e` | Crater, mine and striped edge |

Use the 4 px spacing scale from 4 to 32. At 1440 × 900 the 998 × 624 field has 62.4 px cells. The 84 px high masthead sits above an 84 px HUD, the field and an 80 px keyboard legend. The chart has an 8 px dark gutter and two 1 px rules separated by 3 px. A corner stud marks each intersection. Keep the background still when the camera pans. Render it once at the current viewport size.

Allow the field to consume the available viewport. Below 900 px collapse the masthead and tighten HUD spacing. Below 660 px centre the meter on its own line and wrap the legend. The studies show the full fixture for comparison at phone width. In play use a cropped, pannable viewport with at least 44 px touch targets. Keep the selected cell in view during a four cell leap. Menus scroll inside 90% of the viewport height.

| Type | CSS pixels / weight | Use |
| --- | --- | --- |
| Fraunces | 38 / 450, 34 / 450, 32 / 450 | Wordmark, dialog heading, score and combo |
| Space Grotesk | 28 / 700, 22 / 700 | Tile at reference size and multiplier |
| Space Grotesk | 15 / 500, 14 / 500 | Controls and keyboard legend |
| Space Grotesk | 13 / 550, 12 / 650 | Keycaps and uppercase labels |

Use tabular figures where available. Labels track at 0.16 em and the wordmark at minus 0.055 em. Keep tile values upright. The Latin WOFF2 subsets come from [Fraunces](https://github.com/google/fonts/tree/main/ofl/fraunces) and [Space Grotesk](https://github.com/google/fonts/tree/main/ofl/spacegrotesk). Ship the respective [Fraunces licence](fonts/Fraunces-OFL.txt) and [Space Grotesk licence](fonts/SpaceGrotesk-OFL.txt). Both use the SIL Open Font License 1.1. No runtime font service is required.

### Tile anatomy

1. Lay down a square open cell with a half pixel inset seam on each edge. Zero leaves this paper bare.
2. For a cover, inset the plate by 1 px and give it a 4 px radius. Add a white top edge at 15% opacity and a 3 px navy lower lip. Centre a 4 px diamond in muted steel. On hover lift the face 1 px and lighten it. Press it down 2 px on contact.
3. For a flag, replace the diamond with a brass cloth shape and a footed pole on smoke brown. For a hit, remove the cover, draw the coral outline and place the pale mine on the burnt square. Keep the crater visible after losing a life.
4. On reveal centre a bold digit at 44.5% of cell width, shifted up by 2.5% of a cell. Put the pip row 15% above the lower edge. Never fade the number to show timing or hover.
5. In Hard mode place the 2 px danger boundary between rows with inward triangles and diagonal strokes below it. Keep the translucent wash behind the glyphs. Move it on `dangerAdvanced` at the bar. Hide the whole boundary in Soft and Medium.

### Numeral system

One dot represents one. A leading diamond counts as four additional dots. Draw the diamond only for five through eight. At reference size dots are 2.8 px across with 2.5 px gaps. Rotate a 4 px square by 45 degrees for the diamond.

**Pips drop first.** Keep the digit at every zoom. Number pips is on by default. Draw marks only when it is on and the rendered cell width is at least `pipMinTileSize` (32 CSS px). Below that threshold, or when the player turns the setting off, hide the entire row and centre the numeral vertically. Keep the selected preference when zoom changes. The keyboard frame and hint stay visible.

Append `?cell=28`, `?cell=32` or `?cell=36` to any local prototype to inspect the same board at a fixed cell size. Use a desktop viewport and 100% zoom for a one to one comparison. Check the eight in row 2, column 2.

| Cell | Digit | Marks |
| --- | --- | --- |
| [28 px](screenshots/lunaria-28px.png) | Centred 16 px eight with both counters open | None |
| 32 px | 16 px | A 2.5 px diamond and four 2 px dots, with 1.5 px gaps |
| [36 px](screenshots/lunaria-36px.png) | 18 px | Same marks, with 4.3 px of clearance below the digit box |

| Digit | Ink | Marks below | Contrast on open paper |
| --- | --- | --- | --- |
| 1 | `#97ccf8` | 1 dot | 9.43:1 |
| 2 | `#85dec3` | 2 dots | 10.14:1 |
| 3 | `#ffab8e` | 3 dots | 8.79:1 |
| 4 | `#dfbafa` | 4 dots | 9.61:1 |
| 5 | `#ffd57e` | Diamond and 1 dot | 11.55:1 |
| 6 | `#7be6f2` | Diamond and 2 dots | 11.07:1 |
| 7 | `#ff9dbb` | Diamond and 3 dots | 8.27:1 |
| 8 | `#f9efd5` | Diamond and 4 dots | 14.05:1 |

The minimum calculated ratio with the strongest danger wash over the open tile is 7.04:1 for Lunaria, 6.23:1 for Sounding and 4.72:1 for Opaline. For glass, the check assumes black behind the 96% opaque face. Keep the ink above the wash. Recheck the 4.5:1 floor after any palette change.

### Keyboard and glyphs

Draw the focus overlay last. Use a dark outer keyline, a 1.5 px ivory perimeter, a 2 px dark inset and four ivory 4 px brackets extending 3 px past the edge. Each arm spans 30% of the side. Only an otherwise plain cover gets a brass fill and larger diamond. A flag, crater, hint or number keeps its interior. Reserve a dashed circle at 72% diameter with a four point star for a proven safe hint. Both target and frame can coexist. Never blink the frame. Snap it to the active cell immediately on each keyboard action. Follow `CursorState.active` when switching to pointer input.

Each file has the original inline SVG symbols. Use a 24 unit square and rounded 1.8 unit strokes. The flag has a waving pennant above a short foot. The mine has a solid disc, eight spokes and one cut highlight. The heart has a sharp tip and a small glint. The hint has two satellite stars. The beat meter mirrors 24 strokes on each side of a stationary centre star with a growing ring. Give icon controls 44 px hit areas and text alternatives. Read out lives as a count.

Use the arrays in `DEFAULT_BINDINGS` as the source of truth. Move with arrows, WASD or IJKL. Hold Shift to leap. Space or Enter reveals, F, E or Q flags, C or R chords, Tab finds the next frontier and H spends 250 points for a safe hint. Escape or P pauses and N restarts. Reserve Tab for normal focus traversal inside menus. Return focus to the opener on dismissal.

### Rhythm and feedback

**The tiles light in time with the track.** Each kick catches the raised lips of the covered plates. Revealed paper stays matte, so the pulse traces the playable frontier without disturbing the digits. Reduced motion leaves the contrast between plate and paper intact.

Set `--beat-ms` to `60000 / bpm` with the ms suffix. The reference pulse is 500 ms. For 96, 118, 140 and 160 BPM the respective periods are 625, 508.47, 428.57 and 375 ms. The studies animate in CSS alone. In the game, drive the phase from `BeatClock.beatPhase()` and align the bar to the audio tick. Use the audio clock after pause, resume and track changes. Never let an independent CSS loop determine input grading or game time.

| Trigger | Response |
| --- | --- |
| Beat | Start at full meter height, contract to 59% by 70% of the beat and recover. Expand the halo from 11 to 24 units while it fades. Let the cover brightness travel between 100% and 104.5%. |
| Hover, press, reveal | Travel for 80 ms on contact. Set the new value immediately and settle its lip for 120 ms. Stagger cascade highlights with the quantised notes while keeping all digits legible. |
| Flag, combo | Seat the flag on input. Add a short brass glint with the sound. Update combo and multiplier on their event. Keep the number visible through the 180 ms control transition. |
| Mine hit | Remove one heart, clear the combo and shake only the board for 240 ms. Ease through horizontal offsets of minus 5, plus 4, minus 3, plus 1 and zero px. No full screen flash. |
| Speed and accessibility | Speed scales cosmetic durations inversely from 5% to 150%. Zero skips movement. The beat period stays fixed. Either reduced motion source wins over speed. Disable shake, lift, halo, gleam and expansion. Retain the static meter, brackets, warning and count. |

Use the ease out curve `(0, 0, 0.58, 1)` for release and `(0.25, 0.1, 0.25, 1)` for controls. Keep each light cycle to one per beat, at most 2.67 per second on these tracks. Never flash on subdivisions or repeated key presses. Mirror the platform preference and the settings switch into the renderer and the root's `data-reduced-motion` attribute.

### HUD and screens

The left group shows three heart slots and score. The middle stays clear for the beat meter. Combo and a small outlined multiplier sit on the right. Give the score room to grow without shifting the meter. Use 5 px keycap corners, 6 px action corners and 14 px menu corners. Put all information in one plane with a single shadow under a modal.

| Screen | Behaviour |
| --- | --- |
| [Start](screenshots/lunaria-start.png) | A slow reflection crosses the unplayed field over eight beats. Show the name, four track waveforms and a three way mode selector. Bedrock 96, Prism 118, Switchback 140 and Tripwire 160 follow the audio track metadata. Soft has no timing penalty. Medium rewards on beat reveals. Hard adds the advancing boundary. Use Medium for a new player per the config. The review fixture selects Hard. |
| [Pause](screenshots/lunaria-pause.png) | Freeze the run and present Resume first. Keep new run, settings and history accessible. Preserve track position and return the cursor to its cell. |
| [Game over](screenshots/lunaria-over.png) | At zero lives show final score, revealed tiles and best combo. Offer Try again, Choose track and Run history. |
| [Settings](screenshots/lunaria-settings.png) | Compare tile samples in three themes. Group master, music, effects and Sound timing under Audio. Group speed and reduced motion together. Number pips toggles the marks under the digits. Easy dig invokes a chord when flags satisfy the number. Expand Key bindings for all twelve actions. On integration capture individual keys and surface collisions inline. Dig or Flag and vibration preview the future touch layout. |
| [Run history](screenshots/lunaria-history.png) | Lead with highest score, best combo and most tiles. Plot the last twelve scores in run order, enlarge the best point and label its row Best. Include exact values for assistive technology. For an empty history show “Finish a run to see your first score” and New run. |

**Sound timing** limits how long a sound effect can wait for the next grid point. Show 0 to 150 ms in 5 ms steps, starting at 70 ms. On integration pass `milliseconds / 1000` to `setMaxQuantiseWait`. If the next grid point is too far away, the effect plays immediately. This control leaves tempo, grading and animation speed unchanged.

**Copy** should fit between beats. Lead with the action, use sentence case and show a cost before accepting it. Prefer “Hint (250)”, “One life left” and “Try again”. Give the player a clear recovery action on a miss. Keep technical timing grades and internal event names out of the controls.
