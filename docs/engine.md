# World engine

The world stores 16 by 16 chunks in a map. Floor division handles negative coordinates. Each cell has a visible state and a separate mine commitment that starts undecided. Reading or flagging a distant cell does not decide whether it contains a mine.

## Board difficulty

Pass `difficulty` to `createWorld` independently of the beat mode. The engine exports `boardDifficultyLabels` and `boardDifficultyPresets`. Omission and `"standard"` preserve the caller's density and the original generation algorithm. Standard uses 0.18 in the comparison below. Relaxed and Tricky override the requested density and expose the effective value in `world.config.density`.

| Board | Density | Mine cluster cap | Cascade radius | Mixed groups |
| --- | ---: | ---: | ---: | --- |
| Relaxed | 0.12 | 6 | 8 | No |
| Standard | 0.18 | 6 | 8 | No |
| Tricky | 0.24 | 7 | 5 | Yes |

The independent verifier in `tests/engine/difficulty.test.ts` follows 40 hints from the origin for each seed from 0 through 7. Before each reveal it counts distinct provably safe cells on the entire frontier. It classifies the selected hint by the weakest sufficient rule, exhausting single number propagation before subset subtraction and finally refuting a mine by enumeration. Another move may be easier. The score divides mean proof depth (1, 2 or 3 respectively) by mean safe choices. Higher scores indicate fewer options or harder hints. Shares are rounded independently.

| Board | Deepest rule | Single | Subset | Enumeration | Mean choices | Score |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Relaxed | Single | 100% | 0% | 0% | 93.11 | 0.01074 |
| Standard | Single | 100% | 0% | 0% | 74.87 | 0.01336 |
| Tricky | Enumeration | 94.69% | 3.13% | 2.19% | 50.63 | 0.02123 |

A cap of four gave Relaxed 96.29 choices but failed the stress check for the previous hint in an explored area. Six kept most of those choices. The denser Tricky board with a shorter cascade averaged 54.44 choices before mixed groups, yet every hint still used single number propagation. Mixed groups reduced that average and introduced both deeper rules.

## Local terrain and proofs

When a cell is revealed, every older neighbouring commitment is fixed. Normally the engine assigns the previously undecided neighbours as one group, either all safe or all mined. A coordinate hash seeded by the world configuration chooses between the two. The probability adjusts towards the target density as commitments accumulate. Mine groups may join older mine groups only if the resulting cluster has fewer than eight cells, which prevents mines from enclosing a region of safe cells.

The engine reveals a clue only after deciding all its neighbours. The clue can never change afterwards. The solver subtracts the already proved neighbouring mines and safes from the number. The remaining group is forced to be all safe or all mined. This follows from the visible number and earlier deductions, so the player can make the same deduction without knowing the generation rule. An exploded mine supplies additional public evidence.

Tricky also looks for three consecutive clues already queued to open in the same zero cascade. It can assign a strip of five cells alongside them if all new unknowns lie in the strip and the middle three are undecided. After subtracting prior proofs the three sums are A+B+C=1, B+C+D=2 and C+D+E=1. Omit either outer term if already known. A mine at C would force both B and D safe, contradicting the middle sum. This proves B and D mined and all remaining terms safe. The engine caches that proof only when all three clues fit the reveal budget, the opening stays safe and the cluster cap holds.

An undecided cell has no revealed number constraining it. Revealing it starts safely, forcing undecided neighbours inside the opening to be safe as well. At the origin this creates a 5 by 5 zero area. A fresh opening is a neighbourhood with no previous mine commitments, revealed cells, or exploded cells. Its centre and the surrounding 3 by 3 area are safe zero cells, with any player-flagged cells left covered. A cell on the edge of earlier commitments can also be undecided and safe to reveal, but its opening depends on the fixed neighbouring mines. All previous commitments, numbers and flags remain intact.

## The guaranteed move

Every hidden cell touched by a revealed clue has a proof of its mine state. These proofs remain valid because clues and exploded mines never change. There is always a safe frontier cell somewhere. Otherwise, all cells bordering a finite revealed safe region would be mines. That would require a connected mine ring with at least eight cells, which the mine cluster restriction prevents.

A zero cascade explores up to eight cells from the action and opens at most 4096 cells per call. A zero at the edge still proves its unclosed neighbours safe. Keeping cascades local preserves a nearby frontier for further play. After a successful reveal or chord, the engine selects the nearest proved safe cell within 12 cells of the action. A mine hit in an old explored area can have no nearby safe frontier. In that case, a valid previous hint is kept, or the closest remaining proof is selected.

Flags are unknowns in every deduction and never change automatically. A flagged cell may be the hint. Flag actions and noops leave the hint in place. A player can unflag a proved safe cell to reveal it.

## Solver and verification

The pure solver reads revealed numbers and exploded mines. Its single number rule propagates forced mines and safes. The subset rule subtracts the unknown set of one clue from a containing clue. The enumeration rule examines every valid mine placement in connected local components of up to 14 unknown cells. The incremental generation strategy lets the single number rule prove new commitments immediately, so caching these deductions keeps the local hint inexpensive. If the cache is exhausted, the engine can search the remaining public frontier using the full solver.

The independent test checker assumes a mine at the suggested cell and searches the connected frontier constraints for a consistent placement. A contradiction rules out every extension of that assignment. A test-only inspector separately checks the committed mine state. The stress bot starts at (500, -300), verifies the hint after each action, tries risky reveals and places deliberately wrong flags. The default test runs 8 seeds per preset. Use `npm run test:stress` for 200 seeds per preset.

## Performance budget

The performance test warms up with 5000 reveals and 200 full reveal, hint and chord actions before timing 1500 measured actions per preset. Each p99 drops the slowest 1 percent of samples as scheduling outliers, then takes the 99th percentile of the remaining samples. Reveal and chord must stay under 4 ms and nextSafeMove under 2 ms. When a trial exceeds a budget, the test reruns the measurement from a fresh warmup up to twice before failing. The normal run measures seed 9182. `npm run test:stress` repeats the measurement on seeds 9182, 1, 2, 3 and 4 per preset.

The engine already met these budgets, so no engine code changed in the performance pass and the measurements before and after are the same. One run on an Apple M3 with Node 25.2.1 gave:

| Board | Reveal p99 | Chord p99 | nextSafeMove p99 |
| --- | ---: | ---: | ---: |
| Relaxed | 0.62 ms | 0.66 ms | under 0.01 ms |
| Standard | 0.43 ms | 0.52 ms | under 0.01 ms |
| Tricky | 0.32 ms | 0.31 ms | under 0.01 ms |

These numbers come from a desktop machine. They do not measure a mid range laptop or phone hardware.
