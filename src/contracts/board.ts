/**
 * Board and world contracts. The world is infinite: cells are addressed by
 * integer coordinates and may be negative. Implementations live in src/engine.
 */

export interface Cell {
  x: number;
  y: number;
}

export const CHUNK_SIZE = 16;

/** What the player is allowed to know about a cell. Never expose hidden mines here. */
export type CellView =
  | { kind: "hidden" }
  | { kind: "flagged" }
  | { kind: "revealed"; adjacentMines: number }
  | { kind: "exploded" };

export type RevealOutcome =
  | { type: "safe"; opened: Cell[]; cascade: boolean }
  | { type: "mine"; cell: Cell }
  | { type: "noop" };

export type BoardDifficulty = "relaxed" | "standard" | "tricky";

export interface WorldConfig {
  /** Independent of beat mode. Standard preserves the supplied density. */
  difficulty?: BoardDifficulty;
  seed: number;
  /** Target mine density in [0.12, 0.24]. Implementations may adapt locally to keep the world solvable. */
  density: number;
}

/**
 * The infinite world.
 *
 * INVARIANT (guaranteed next safe move): after construction and after every
 * call to reveal(), chord() or toggleFlag(), nextSafeMove() returns a cell
 * that is provably safe using ONLY the numbers on revealed cells and known
 * exploded mines. Player flags are never trusted, so the returned cell may
 * be one the player flagged. The engine never changes the player's flags.
 * The deduction must not need guessing.
 *
 * LOCALITY: after a successful reveal() or chord(), the returned cell lies
 * within Chebyshev distance 12 of that action, so the player is never forced
 * to guess where they are playing. A reveal in a neighbourhood with no earlier
 * mine commitments, revealed cells or exploded cells (a fresh start in
 * untouched territory) is always safe and opens a 3 by 3 area with no mines.
 * Beside earlier commitments an undecided cell is still revealed safely, but
 * the 3 by 3 opening is not required and flagged cells stay covered. After a
 * flag action, a noop, or an action inside a fully revealed area, the previous hint is kept while it
 * is still valid, otherwise the nearest proven safe cell to the last
 * successful reveal or chord is returned. Flags never reveal anything.
 *
 * reveal(), chord() and toggleFlag() never throw.
 *
 * Determinism: the same seed plus the same sequence of calls yields the same
 * world. Mines far from the revealed region may be committed lazily.
 */
export interface World {
  readonly config: WorldConfig;
  view(cell: Cell): CellView;
  reveal(cell: Cell): RevealOutcome;
  /** Reveal neighbours of a satisfied number. Returns every outcome produced. */
  chord(cell: Cell): RevealOutcome[];
  toggleFlag(cell: Cell): "flagged" | "unflagged" | "noop";
  /** A provably safe cell near the last action, hidden or player flagged. See INVARIANT and LOCALITY. */
  nextSafeMove(): Cell;
  /** Cells whose state changed since the last call. Used by the renderer. */
  drainDirty(): Cell[];
  /** Spawn point of the opening region, guaranteed already revealed. */
  readonly origin: Cell;
}

export type WorldFactory = (config: WorldConfig) => World;
