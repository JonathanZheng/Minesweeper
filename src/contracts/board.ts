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

export interface WorldConfig {
  seed: number;
  /** Target mine density in [0.12, 0.24]. Implementations may adapt locally to keep the world solvable. */
  density: number;
}

/**
 * The infinite world.
 *
 * INVARIANT (guaranteed next safe move): after construction and after every
 * call to reveal(), chord() or toggleFlag(), nextSafeMove() returns a hidden
 * cell that is provably safe using ONLY the numbers on revealed cells and
 * known exploded mines. Player flags are never trusted. It must never return
 * null, and the deduction must not need guessing.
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
  /** A hidden cell that is provably safe. See INVARIANT. */
  nextSafeMove(): Cell;
  /** Cells whose state changed since the last call. Used by the renderer. */
  drainDirty(): Cell[];
  /** Spawn point of the opening region, guaranteed already revealed. */
  readonly origin: Cell;
}

export type WorldFactory = (config: WorldConfig) => World;
