# Start and settings

The home screen starts the selected track automatically when the browser allows playback. Otherwise the first click or keypress unlocks audio. Tab and modifier keys alone do not start music.

Select the track name to start or stop a preview. Previous and Next wrap around the catalogue and play the selection. The dial samples the audio clock's beat phase. New run starts the track from its intro. Choose Easy, Medium or Hard before starting or from Pause.

Run history opens the score chart and recent runs. Switch to Personal bests for regular records by track, beat mode and board difficulty, highest score first. Both tables show each run's time in minutes and seconds. All, Relaxed, Standard and Tricky filter either table. The chart and totals stay global. Trophies mark those scores. Tab to the table and use arrow keys to scroll. Escape returns home or cancels a pending clear.

Settings opens from Start and Pause. Back or Escape returns to the previous screen. Appearance changes apply immediately, including to a paused run. Touch action picks the default tap action; the caption notes that a long press opens Dig, Flag, Chord and Hint. The accent expand button shows the current accent name. Activating it reveals the five swatches in place. Arrow keys move between swatches, Enter or Space selects a colour, and Escape collapses the swatches and returns focus to the expand button.

Before the first dig, a tap hint pill sits above the board until a reveal action is sent or its dismiss button is pressed. Its wording follows the touch default setting: Tap to dig, hold for more actions when Dig is selected, and Tap to flag, hold for more actions when Flag is selected. The pill is shown only when `matchMedia("(pointer: coarse)")` matches, so a mouse or trackpad only device does not see it. The pill is a normal element in the run layout with a focusable 44 px dismiss button, a flat surface fill and no shadow. Dismissing it saves `tapHintSeen` in settings so later runs skip the pill. Reduced motion keeps the pill still with no entrance animation.

Open Keys directly or choose Key bindings in Settings. Select one physical key, then press its replacement. Escape always cancels capture, so you cannot assign it to an action. If you replace Escape for Pause, reset to defaults to restore it. A shortcut already in use shows its owner. Zoom shortcuts are reserved, and Tab is available only for Next frontier. Reset to defaults restores both keyboard layouts without changing other preferences. While paused, Tab navigates and Space and Enter activate the focused control.

## Integration

Import `settings` and the `Settings` type from `src/ui/settings.ts`. Read `settings.value`, update with `settings.set({ screenShake: false })` and subscribe with `settings.subscribe(listener)`. The listener receives the current snapshot immediately and on changes. The return value unsubscribes.

The seen flag (`tapHintSeen`) is a boolean that defaults to false and persists with the other settings. Master, music and effects are percentages. Animation speed (`animationSpeed`) runs from 0 to 150 percent with 100 as normal. The feel layer uses the percentage divided by 100, clamped to 0.5 through 1.5. Values below 50 percent use half speed. The preview stays on the audio beat. Screen shake follows `screenShake`. Either the system preference or the Reduce motion switch enables reduced motion, including during a run. Reduced motion drops shake, particles, board follow animation, the track preview echo pulse, the beat tick highlight, the accent chevron rotation and large flashes. Hit feedback still shows the exploded tile glyph and the feedback text.

Settings micro motion uses transforms only. Releasing a switch or round button squashes it to 1.02 wide and 0.96 tall over 140 ms before it rests. Segmented groups slide one shared highlight to the chosen option while keeping `aria-pressed` and keyboard activation. Range sliders in the settings dialog tilt the thumb by up to 6 degrees from pointer drag velocity and ease back to zero on release. All three effects are skipped when reduced motion is on or Animation speed is below 50 percent. The accent chevron also skips its rotation and transition under the same gate, including the system reduced motion preference. [Settings motion](screenshots/ui/settings-motion.png)

Start and Settings share the saved board difficulty. Relaxed (12% mines), Standard (18%, default) and Tricky (24%) affect the next new run independently of beat mode. See [board difficulty](engine.md#board-difficulty) for the deduction comparison.

Board size sets the normal tile pitch from 24 to 96 CSS pixels, including the gap. Number size scales digits from 50% to 150% of the Warm design. Both sliders update the saved `boardLook` and preserve relative zoom. The defaults are 52 px and 100%.

[Start](screenshots/ui/look-start.png) · [Settings](screenshots/ui/look-settings.png) · [Tap hint](screenshots/ui/tap-hint.png) · [Tap hint on touch](screenshots/ui/tap-hint-touch.png) · [Tap hint hidden on mouse](screenshots/ui/tap-hint-mouse.png)

The versioned local storage key is `sweep.settings.v1`. Existing track and accent choices are imported when the key is absent. Invalid settings fall back to defaults. Blocked storage keeps session changes in memory.

## Run history and HUD

The local storage key `sweep.history.v2` holds the 50 most recent completed runs, numbered in play order, plus best scores, most cells opened and longest combo across all completed runs. Ties preserve the first record. Runs without a difficulty count as Standard. Loading restores missing difficulty records from retained recent runs. Clear history asks for confirmation before resetting both lists and the totals. If storage is blocked, scores remain available in memory until reload.

The HUD sits above the board. Its four segments follow the audio beat, and the active segment is taller as well as brighter so colour is not the only cue. Digits are painted as glyphs with at least 4.5 to 1 contrast against the open tile on every theme. The hint label shows the point cost or indicates that the current hint is free to revisit. Lives, score and combo carry accessible labels. A polite live region reports changed scores, remaining lives and the current combo at most once per audio second during play. Game over announces the final score immediately and labels the final score in the results dialog as the score. Values in the results and history dialogs are grouped under labelled headings.

[Keyboard HUD](screenshots/accessibility/accessibility-hud.png) · [Game over results](screenshots/accessibility/accessibility-game-over.png)

## Cell menu

A touch long press opens the cell menu near the press point, clamped to the viewport so the finger does not cover the cell. The menu uses a flat `surface` fill, a 1 px `rule` border and `radius-panel` corners with no shadow or perspective. Each row is 44 px tall from `--control-size`, with hover and focus feedback from the existing accent and cover tokens and the standard focus outline. It has no entry animation or transition, and the reduced motion rules turn off the base button transitions, so motion preferences are respected. The same menu opens from Shift+F10 or the ContextMenu key on the keyboard cursor cell. See [input](input.md#actions-and-time) for dismissal and keyboard behaviour.

[Cell menu](screenshots/ui/long-press-menu.png)

## Appearance

Settings offers Warm (default), Paper and High contrast. Each changes the full interface and board palette. Both palette buttons keep the same five accent choices, with darker shades on Paper and brighter ones on High contrast. The theme and accent persist independently in sweep.settings.v1. The head script restores both before the first paint. Missing, unreadable or unknown settings fall back to Warm and Ochre.

In Warm, Topsoil keeps the player's chosen Warm theme and accent. Cavern and Abyss apply their biome background and digit palette while keeping the player's chosen Warm accent, including live changes from Settings. Paper and High contrast never take a biome palette; they keep their selected appearance and accent in every biome. Returning to the menu or starting a new run clears the inline values and restores the saved appearance. The biome name appears in the run HUD beside the beat mode and track, and entering a biome announces its name in the live region. See [biomes](biomes.md).

Keep the gameTheme colours in src/ui/tokens.ts aligned with the root variables in src/ui/tokens.css. The accessibility tests check normal text and all eight digits at 4.5 to 1 or higher.

### Daily run

Choose Daily run beside New run with the pointer or keyboard. Results and Run history
show Daily and the difficulty. History shows the UTC start date and keeps the highest
score per date and difficulty across tracks and modes in Personal bests. Ties keep
the first entry. Regular track and mode records stay separate. Clearing local history
also removes Daily records. No scores leave the device.

## Global scores

Run history includes Global even with no local scores. It starts on Standard and keeps its difficulty separate from the local All filter. Daily uses today's UTC date across beat modes. Track uses the home track and beat mode. The top 50 rows show rank, name, score, cells and elapsed time. Your row uses the accent colour and says "(you)". Retry repeats a failed read.

Settings stores the Global leaderboard switch and display name in `sweep.online.v1`. Posting defaults off and requires a trimmed name of 1 to 20 characters without controls. The switch describes the shared data including every replay move. Results report submission status without delaying play. See [leaderboard setup](leaderboard.md).

Trying to enable posting with an invalid name focuses the display name field. Leaving an invalid name turns posting off and shows the error without moving focus back, so Tab and Shift+Tab work normally. [Focus after pressing Tab](screenshots/ui/display-name-focus.png)
