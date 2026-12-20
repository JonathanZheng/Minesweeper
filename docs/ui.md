# Start and settings

Select the track name to start or stop a preview. Previous and Next wrap around the catalogue and play the selection. The dial samples the audio clock's beat phase. New run starts the track from its intro. Choose Easy, Medium or Hard before starting or from Pause. Run history is disabled pending #19.

Settings opens from Start and Pause. Back or Escape returns to the previous screen. Appearance changes apply immediately, including to a paused run. The palette accepts arrow keys and Tab. Use Enter or Space to select a colour.

Open Keys directly or choose Key bindings in Settings. Select one physical key, then press its replacement. Escape always cancels capture, so you cannot assign it to an action. If you replace Escape for Pause, reset to defaults to restore it. A shortcut already in use shows its owner. Zoom shortcuts are reserved, and Tab is available only for Next frontier. Reset to defaults restores both keyboard layouts without changing other preferences. While paused, Tab navigates and Space and Enter activate the focused control.

## Integration

Import `settings` and the `Settings` type from `src/ui/settings.ts`. Read `settings.value`, update with `settings.set({ screenShake: false })` and subscribe with `settings.subscribe(listener)`. The listener receives the current snapshot immediately and on changes. The return value unsubscribes.

Master, music and effects are percentages. Animation speed (`animationSpeed`) runs from 0 to 150 percent with 100 as normal. The feel layer uses the percentage divided by 100, clamped to 0.5 through 1.5. Values below 50 percent use half speed. The preview stays on the audio beat. Screen shake follows `screenShake`. Either the system preference or the Reduce motion switch enables reduced motion, including during a run.

Start and Settings share the saved board difficulty. Relaxed (12% mines), Standard (18%, default) and Tricky (24%) affect the next new run independently of beat mode. See [board difficulty](engine.md#board-difficulty) for the deduction comparison.

Board size sets the normal tile pitch from 24 to 96 CSS pixels, including the gap. Number size scales digits from 50% to 150% of the Warm design. Both sliders update the saved `boardLook` and preserve relative zoom. The defaults are 52 px and 100%.

[Start](screenshots/look-start.png) · [Settings](screenshots/look-settings.png)

The versioned local storage key is `sweep.settings.v1`. Existing track and accent choices are imported when the key is absent. Invalid settings fall back to defaults. Blocked storage keeps session changes in memory.
