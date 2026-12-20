# Board input

Run `npm run dev` and open `/labs/input-lab.html`. The sample number has one flagged neighbour. The log shows the latest action first.

| Operation | Physical keys |
| --- | --- |
| Move | Arrows, IJKL or WASD |
| Leap four cells | Hold either Shift while moving |
| Reveal | Space or Enter |
| Flag | F, E or Q |
| Chord | C or R |
| Nearest frontier | Tab |
| Request hint | H |
| Cell menu | Shift+F10 or ContextMenu |
| Pause | Escape or P |
| Restart | N |
| Zoom at cursor | Plus or minus |
| Reset zoom at cursor | Home or 0 |

Call `createInput` from `src/input` with the board element, audio `now`, world `view`, and these callbacks.

* Tab checks square rings around the cursor using `view`. It stops at the first hidden cell beside a revealed positive number. If no match exists within 32 cells, the cursor stays put. No number index is needed.
* `hint(at)` checks game state, charges the hint cost and returns the safe cell or null if denied.
* `cursorClient(cell)` projects a cell centre to client pixels. Supply the inverse via `setCellPicker((x, y) => renderer.pickCell(x, y))`.
* `disabled()` can block play behind menus. A mouse press on the board transfers focus from an ordinary field immediately. For keyboard input, fields, dialogs and settings marked with `data-settings` or `id="settings"` block input on focus. Dispose the source when unmounting.

Move to activate the keyboard cursor. Only then does Tab jump to the frontier. Shift+Tab always navigates focus. Escape pauses and deactivates the cursor so the game can focus the pause dialog and Tab can navigate its controls. Space and Enter activate a focused HUD button. The board carries a descriptive label and keyboard instructions for screen readers built from the current key bindings, so rebinding updates the spoken instructions, and the start, pause, settings and game over screens are reachable and operable with Tab, arrow keys, Space, Enter and Escape alone.

Read `cursor` each frame to update the renderer and follow the active keyboard cell. The first step is immediate. A shared timer samples held directions after 140 ms and every 28 ms thereafter. Native repeats are ignored. Changing bindings or tuning clears held keys.

## Actions and time

Subscribe with `onAction`. Game actions dispatch synchronously on key down, pointer release or cell menu activation. The handler subtracts the queue age in seconds, computed from `performance.now() - event.timeStamp`, from the injected audio clock. This assumes a running clock and a shared monotonic DOM time origin. Missing or future timestamps use the current audio sample. A touch long press opens the cell menu when the 450 ms hold qualifies, and the chosen action is stamped from the event that activates its menu item through the same path. Timers govern gestures and key repeat only.

Mouse clicks target the cell under the press even if camera follow or shake moves the board before release. Release still determines timing and drag cancellation. Left click reveals, right click flags, and middle or combined left and right buttons chord. Touch taps use `touchDefault` (reveal by default, optionally flag). Holding for 450 ms opens the cell menu at the press point instead of performing an action. It offers Dig, Flag, Chord and Hint so the finger does not cover the cell. The menu is anchored above the press point and centred on it, flips below when there is no room above, and clamps inside the viewport with an 8 px edge margin. It is a focusable `role="menu"` with `role="menuitem"` buttons and 44 px targets. Arrow keys move between items with wrap around, Home and End jump to the ends, and Enter or Space activates the focused item. Escape, Tab or a pointer down outside the menu closes it. Closing returns focus to the board. A tap or stationary hold outside only dismisses the menu. Dragging on the board more than 5 px from that same press pans immediately. Dig, Flag and Chord emit the `reveal`, `flag` and `chord` actions on the pressed cell through `onAction`, stamped when the item is activated. Hint calls `hint(at)` and moves the cursor to its result. Shift+F10 or the ContextMenu key opens the same menu on the current cursor cell, positioned from `cursorClient(cell)`, and keeps the cursor active. Mouse clicks and holds keep the bindings below, and the board still suppresses the browser context menu. With `easyDig` enabled (the default), primary clicks and taps chord a positive number when flags plus exploded mines match it. Set `easyDig: false` to require an explicit chord. With `easyFlag` enabled (the default), primary clicks and taps on a positive number whose hidden, flagged and exploded neighbours together equal it emit a flag action for each hidden neighbour. Set `easyFlag: false` to disable it. When both apply, easy dig wins.

## Camera

Subscribe separately with `onView`. A mouse press within five CSS pixels of the press point clicks at any duration. For the first 300 ms, the allowance expands to 14 CSS pixels. Moving or releasing beyond the current allowance starts a pan and cancels the click. The first pan includes the full displacement from the press point. Touch drags and presses that dismiss the menu still pan beyond five CSS pixels. Wheel scrolling sends the opposite of scroll deltas. Subtract pan deltas divided by cell size from the viewport centre. Control or Command plus wheel and two contact pinches send a zoom factor and client anchor. Multiply cell size by the factor or restore the initial size for `resetZoom`. Adjust the centre to keep the world point under the anchor fixed, then call `setViewport`. The lab demonstrates this transform.

## Diagnosing missed clicks

Open the game with `?trace=input` and filter the browser console for `[trace]`.
For persistent tracing, run `localStorage.setItem("sweep.trace", "1")` in the
console and reload. To turn it off, remove the query parameter, run
`localStorage.removeItem("sweep.trace")` and reload. The switch is read once
at startup. Logs stay in the console.

- `t` is milliseconds from the browser performance time origin. Gameplay still uses audio time.
- `down` records the button and client coordinates. `blocked` names the event and the condition that rejected it.
- `lostpointercapture` can occur after a normal release. Between down and up it can indicate interrupted capture. `pointercancel` ends the contact.
- `up click` gives the chosen board cell. Both `up click` and `up swallowed` include press duration (`ms`) and release distance from the press point (`dist`, in CSS pixels). Other releases show a missing contact, a blocked event, a missing cell or a swallowed gesture with drag, pan and consumption flags.
- `emit` shows each input action, including individual easy flags. `act` shows the game phase on receipt. `result` gives the flag change or counts of opened cells and mines. `noop` means nothing changed.
- Compare blur, focus and visibility changes with the press. Where supported, `longtask` gives the start time and duration of main thread tasks over 50 ms. These entries can arrive after the events they overlap.
