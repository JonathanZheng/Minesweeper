# World engine

The world stores 16 by 16 chunks in a map. A chunk is created when play reaches it. Floor division places negative coordinates in their own chunks. A seeded coordinate hash chooses mines, and each chunk stores those choices alongside the visible states of its cells. The numbers on revealed cells therefore stay fixed throughout play, including after a mine has exploded.

The seed chooses the orientation, gate locations and doorways of an endless passage through the origin. Away from the passage, each coordinate has the configured probability of containing a mine. The passage itself has a lower local density and supplies the opening cascade of at least 5 by 5 cells.

## The guaranteed move

Each room of the passage contains zero cells. Revealing any of the zero cells lets the player prove its hidden neighbours safe, and those neighbours allow the zero region to be opened up to the next room's gate. The cascade may stop when it reaches a flag or the 4096 cell limit. In either case the visible zero still proves that a remaining neighbour is safe.

The gate is a column of mines with one safe doorway. When the room reaches the gate, the number three two rows above the doorway identifies three mines in the gate. A matching number three below the doorway identifies three more. The number two directly beside the doorway then proves the doorway safe, since both of its mines have been identified. Once the doorway is revealed, its number proves the next column safe. The number on the far side of the doorway proves the next zero cell safe, using the same two identified mines. This begins the next room. The deductions work in both directions along the passage.

Any finite sequence of actions can open only a finite part of the passage. There will always be another cell along this sequence whose predecessors are revealed and whose safety those predecessors prove. Extra reveals and explosions provide more evidence, so they cannot invalidate a previous deduction.

Player flags are treated as unknowns in every deduction. If all the available proved moves are flagged, the engine clears one proved-safe flag and includes that cell in `drainDirty()`. A request to flag the final available move may therefore return `noop`. This keeps the next move physically hidden and revealable, even after deliberate attempts to flag all safe moves.

## Finding the move efficiently

Each visible number produces a constraint on its unknown neighbours. Exploded cells subtract from the required mine count. The solver first uses numbers that force all remaining cells safe or mined. It then subtracts constraints whose unknown sets are contained in one another, and finally enumerates all valid mine placements within connected local components of up to 14 unknown cells. A cell is proved safe only when the observed constraints exclude a mine there.

The engine remembers these deductions because revealed numbers and exploded mines never disappear. It updates the changed frontier clues and their neighbours instead of re-solving the whole explored world on every action. A local search tries the three rules, then queued clues propagate the simpler deductions, including across gates. If needed, the engine scans the remaining frontier with the single number rule. A cached hidden proof makes `nextSafeMove()` immediate.

No terrain information enters the solver. Tests use a separate checker that assumes a mine at the suggested cell, gathers its connected frontier constraints and exhaustively searches for a consistent placement. A contradiction during propagation rules out every extension to the rest of the component. If propagation alone cannot resolve the assumption, the checker branches over the remaining assignments. A test-only inspector checks the actual mine state independently of these deductions.
