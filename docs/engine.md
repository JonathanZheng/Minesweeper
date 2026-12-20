# World engine

The world stores 16 by 16 chunks in a map. Floor division handles negative coordinates. Each cell has a visible state and a separate mine commitment that starts undecided. Reading or flagging a distant cell does not decide whether it contains a mine.

## Local terrain and proofs

When a cell is revealed, every older neighbouring commitment is fixed. The engine assigns the previously undecided neighbours as one group, either all safe or all mined. A coordinate hash seeded by the world configuration chooses between the two. The probability adjusts towards the target density as commitments accumulate. Mine groups may join older mine groups only if the resulting cluster has at most six cells, which prevents mines from enclosing a region of safe cells.

The engine reveals a clue only after deciding all its neighbours. The clue can never change afterwards. The solver subtracts the already proved neighbouring mines and safes from the number. The remaining group is forced to be all safe or all mined. This follows from the visible number and earlier deductions, so the player can make the same deduction without knowing the generation rule. An exploded mine supplies additional public evidence.

An undecided cell has no revealed number constraining it. Revealing it starts safely, forcing undecided neighbours inside the opening to be safe as well. At the origin this creates a 5 by 5 zero area. A fresh opening is a neighbourhood with no previous mine commitments, revealed cells, or exploded cells. Its centre and the surrounding 3 by 3 area are safe zero cells, with any player-flagged cells left covered. A cell on the edge of earlier commitments can also be undecided and safe to reveal, but its opening depends on the fixed neighbouring mines. All previous commitments, numbers and flags remain intact.

## The guaranteed move

Every hidden cell touched by a revealed clue has a proof of its mine state. These proofs remain valid because clues and exploded mines never change. There is always a safe frontier cell somewhere. Otherwise, all cells bordering a finite revealed safe region would be mines. That would require a connected mine ring with at least eight cells, which the mine cluster restriction prevents.

A zero cascade explores up to eight cells from the action and opens at most 4096 cells per call. A zero at the edge still proves its unclosed neighbours safe. Keeping cascades local preserves a nearby frontier for further play. After a successful reveal or chord, the engine selects the nearest proved safe cell within 12 cells of the action. A mine hit in an old explored area can have no nearby safe frontier. In that case, a valid previous hint is kept, or the closest remaining proof is selected.

Flags are unknowns in every deduction and never change automatically. A flagged cell may be the hint. Flag actions and noops leave the hint in place. A player can unflag a proved safe cell to reveal it.

## Solver and verification

The pure solver reads revealed numbers and exploded mines. Its single number rule propagates forced mines and safes. The subset rule subtracts the unknown set of one clue from a containing clue. The enumeration rule examines every valid mine placement in connected local components of up to 14 unknown cells. The incremental generation strategy lets the single number rule prove new commitments immediately, so caching these deductions keeps the local hint inexpensive. If the cache is exhausted, the engine can search the remaining public frontier using the full solver.

The independent test checker assumes a mine at the suggested cell and searches the connected frontier constraints for a consistent placement. A contradiction rules out every extension of that assignment. A test-only inspector separately checks the committed mine state. The stress bot starts at (500, -300), verifies the hint after each action, tries risky reveals and places deliberately wrong flags. The default test runs 8 seeds at each of three densities. Use `npm run test:stress` for 200 seeds at each density.

## Performance budget

The performance test warms up with 5000 reveals and 200 full reveal, hint and chord actions before timing 1500 measured actions at each density. Each p99 drops the slowest 1 percent of samples as scheduling outliers, then takes the 99th percentile of the remaining samples. Reveal and chord must stay under 4 ms and nextSafeMove under 2 ms. When a trial exceeds a budget, the test reruns the measurement from a fresh warmup up to twice before failing.
