# Board input

Run `npm run dev` and open `/input-lab.html`. The sample number has one flagged neighbour. The log shows the latest action first.

| Operation | Physical keys |
| --- | --- |
| Move | Arrows, IJKL or WASD |
| Leap four cells | Hold either Shift while moving |
| Reveal | Space or Enter |
| Flag | F, E or Q |
| Chord | C or R |
| Nearest frontier | Tab |
| Request hint | H |
| Pause | Escape or P |
| Restart | N |
| Zoom at cursor | Plus or minus |
| Reset zoom at cursor | Home or 0 |

Call `createInput` from `src/input` with the board element, audio `now`, world `view`, and these callbacks.

* `numbers()` yields revealed positive numbers from the game's dirty cell index. Tab checks their hidden neighbours, skipping the cursor itself and choosing the smallest squared distance. Iteration order breaks ties.
* `hint(at)` checks game state, charges the hint cost and returns the safe cell or null if denied.
* `cursorClient(cell)` projects a cell centre to client pixels. Supply the inverse via `setCellPicker((x, y) => renderer.pickCell(x, y))`.
* `disabled()` can block play behind menus. Fields, dialogs and settings marked with `data-settings` or `id="settings"` block input on focus. Dispose the source when unmounting.

Read `cursor` each frame to update the renderer and follow the active keyboard cell. The first step is immediate. A shared timer samples held directions after 140 ms and every 28 ms thereafter. Native repeats are ignored. Changing bindings or tuning clears held keys.

## Actions and time

Subscribe with `onAction`. Game actions dispatch synchronously on key down or pointer release. The handler subtracts the queue age in seconds, computed from `performance.now() - event.timeStamp`, from the injected audio clock. This assumes a running clock and a shared monotonic DOM time origin. Missing or future timestamps use the current audio sample. A long press samples audio when the hold qualifies. Timers govern gestures and key repeat only.

Left click reveals, right click flags, and middle or combined left and right buttons chord. Touch taps use `touchDefault` (reveal by default, optionally flag). Holding for 450 ms flags once. Primary clicks and taps chord a positive number when flags plus exploded mines match it.

## Camera

Subscribe separately with `onView`. Dragging beyond five CSS pixels cancels the click and pans by content displacement. Wheel scrolling sends the opposite of scroll deltas. Subtract pan deltas divided by cell size from the viewport centre. Control or Command plus wheel and two contact pinches send a zoom factor and client anchor. Multiply cell size by the factor or restore the initial size for `resetZoom`. Adjust the centre to keep the world point under the anchor fixed, then call `setViewport`. The lab demonstrates this transform.
