# Start and settings

Select the track name to start or stop a preview. Previous and Next wrap around the catalogue and play the selection. The dial samples the audio clock's beat phase. New run starts the track from its intro. Choose Easy, Medium or Hard before starting or from Pause. Run history is disabled pending #19.

Settings opens from Start and Pause. Back or Escape returns to the previous screen. Changes apply immediately, including to a paused run. The palette accepts arrow keys and Tab. Use Enter or Space to select a colour.

Open Keys directly or choose Key bindings in Settings. Select one physical key, then press its replacement. Escape cancels capture. A shortcut already in use shows its owner. Zoom shortcuts are reserved, and Tab is available only for Next frontier. Reset to defaults restores both keyboard layouts without changing other preferences. While paused, Tab navigates and Space and Enter activate the focused control.

## Integration

Import `settings` and the `Settings` type from `src/ui/settings.ts`. Read `settings.value`, update with `settings.set({ screenShake: false })` and subscribe with `settings.subscribe(listener)`. The listener receives the current snapshot immediately and on changes. The return value unsubscribes.

Master, music and effects are percentages. Animation speed (`animationSpeed`) runs from 0 to 150 percent with 100 as normal. Use `screenShake` for impacts and `reducedMotion` for the user's explicit preference. Honour system reduced motion and zero speed even when the switch is off. The preview stays on the audio beat at every nonzero speed.

The versioned local storage key is `sweep.settings.v1`. Existing track and accent choices are imported when the key is absent. Invalid settings fall back to defaults. Blocked storage keeps session changes in memory.
