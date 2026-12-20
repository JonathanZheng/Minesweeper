import { CHUNK_SIZE, type Cell, type CellView, type RevealOutcome, type World, type WorldConfig,
  type WorldFactory } from "../contracts/board";
import { cellKey, neighbours } from "./coordinates";
import { readConstraints, singleCellRules, solveFrontier, type Deductions, type SolverView } from "./solver";
import { createTerrain } from "./terrain";

const HIDDEN = 0;
const FLAGGED = 1;
const EXPLODED = 2;
const REVEALED = 3;
const CASCADE_LIMIT = 4096;
const CHUNK_AREA = CHUNK_SIZE * CHUNK_SIZE;

interface Chunk {
  x: number;
  y: number;
  states: Uint8Array;
  mines: Uint8Array;
  unknownNeighbours: Uint8Array;
}

function offset({ x, y }: Cell, chunk: Chunk): number {
  return (y - chunk.y * CHUNK_SIZE) * CHUNK_SIZE + x - chunk.x * CHUNK_SIZE;
}

class ChunkedWorld implements World, SolverView {
  readonly config: WorldConfig;
  readonly origin = Object.freeze({ x: 0, y: 0 });
  private readonly terrain: ReturnType<typeof createTerrain>;
  private readonly chunks = new Map<string, Chunk>();
  private lastChunk: Chunk | undefined;
  private readonly dirty = new Map<string, Cell>();
  private readonly frontier = new Map<string, Cell>();
  private readonly pending = new Map<string, Cell>();
  private pendingStack: Cell[] = [];
  // These are logical consequences of public clues. Evidence only grows, so
  // each proof remains valid until the corresponding cell becomes known.
  private readonly proofs = new Map<string, boolean>();
  private readonly hiddenSafe = new Map<string, Cell>();
  private readonly flaggedSafe = new Map<string, Cell>();

  constructor(config: WorldConfig) {
    this.config = Object.freeze({ ...config });
    this.terrain = createTerrain(this.config);
    this.reveal(this.origin);
  }

  private chunk(cell: Cell, create: true): Chunk;
  private chunk(cell: Cell, create: false): Chunk | undefined;
  private chunk(cell: Cell, create: boolean): Chunk | undefined {
    const x = Math.floor(cell.x / CHUNK_SIZE);
    const y = Math.floor(cell.y / CHUNK_SIZE);
    if (this.lastChunk?.x === x && this.lastChunk.y === y) return this.lastChunk;
    const key = cellKey({ x, y });
    let chunk = this.chunks.get(key);
    if (!chunk && create) {
      const mines = new Uint8Array(CHUNK_AREA);
      for (let j = 0; j < CHUNK_SIZE; j++) {
        for (let i = 0; i < CHUNK_SIZE; i++) {
          mines[j * CHUNK_SIZE + i] = Number(this.terrain(x * CHUNK_SIZE + i, y * CHUNK_SIZE + j));
        }
      }
      chunk = { x, y, mines, states: new Uint8Array(CHUNK_AREA),
        unknownNeighbours: new Uint8Array(CHUNK_AREA) };
      this.chunks.set(key, chunk);
    }
    if (chunk) this.lastChunk = chunk;
    return chunk;
  }

  private state(cell: Cell): number {
    const chunk = this.chunk(cell, false);
    return chunk ? chunk.states[offset(cell, chunk)]! : HIDDEN;
  }

  private mine(cell: Cell): boolean {
    const chunk = this.chunk(cell, true);
    return chunk.mines[offset(cell, chunk)] === 1;
  }

  inspectMineForTest(cell: Cell): boolean {
    const chunk = this.chunk(cell, false);
    return chunk ? chunk.mines[offset(cell, chunk)] === 1 : this.terrain(cell.x, cell.y);
  }

  revealedNumber(cell: Cell): number | undefined {
    const state = this.state(cell);
    return state >= REVEALED ? state - REVEALED : undefined;
  }

  isKnownMine(cell: Cell): boolean {
    return this.state(cell) === EXPLODED;
  }

  view(cell: Cell): CellView {
    const state = this.state(cell);
    if (state === HIDDEN) return { kind: "hidden" };
    if (state === FLAGGED) return { kind: "flagged" };
    if (state === EXPLODED) return { kind: "exploded" };
    return { kind: "revealed", adjacentMines: state - REVEALED };
  }

  private rememberProof(cell: Cell, mine: boolean): void {
    const key = cellKey(cell);
    if (this.proofs.has(key)) return;
    const state = this.state(cell);
    if (state >= EXPLODED) return;
    this.proofs.set(key, mine);
    if (!mine) (state === HIDDEN ? this.hiddenSafe : this.flaggedSafe).set(key, cell);
    for (const neighbour of neighbours(cell)) {
      if (this.frontier.has(cellKey(neighbour))) this.addClue(neighbour);
    }
  }

  private remember(result: Deductions): void {
    for (const cell of result.mines) this.rememberProof(cell, true);
    for (const cell of result.safe) this.rememberProof(cell, false);
  }

  private addClue(cell: Cell): void {
    const key = cellKey(cell);
    this.frontier.set(key, cell);
    if (!this.pending.has(key)) {
      this.pending.set(key, cell);
      this.pendingStack.push(cell);
    }
  }

  private takeClue(): Cell | undefined {
    while (this.pendingStack.length) {
      const clue = this.pendingStack.pop()!;
      if (this.pending.delete(cellKey(clue))) return clue;
    }
    return undefined;
  }

  private recordKnown(cell: Cell, state: number, adjacent: Cell[]): void {
    const chunk = this.chunk(cell, true);
    const index = offset(cell, chunk);
    chunk.states[index] = state;
    const key = cellKey(cell);
    this.hiddenSafe.delete(key);
    this.flaggedSafe.delete(key);
    this.proofs.delete(key);
    this.dirty.set(key, cell);
    let unknown = 0;
    for (const neighbour of adjacent) {
      const other = this.chunk(neighbour, false);
      if (!other || other.states[offset(neighbour, other)]! < EXPLODED) {
        unknown++;
        continue;
      }
      const otherIndex = offset(neighbour, other);
      if (other.states[otherIndex]! < REVEALED) continue;
      const left = other.unknownNeighbours[otherIndex]! - 1;
      other.unknownNeighbours[otherIndex] = left;
      if (left > 0) this.addClue(neighbour);
      else {
        const otherKey = cellKey(neighbour);
        this.frontier.delete(otherKey);
        this.pending.delete(otherKey);
      }
    }
    if (state >= REVEALED) {
      chunk.unknownNeighbours[index] = unknown;
      if (unknown > 0) this.addClue(cell);
    }
  }

  private revealCell(input: Cell, limit: number): RevealOutcome {
    if (this.state(input) !== HIDDEN) return { type: "noop" };
    const cell = { ...input };
    if (this.mine(cell)) {
      this.recordKnown(cell, EXPLODED, neighbours(cell));
      return { type: "mine", cell: { ...cell } };
    }
    const queue = [cell];
    const opened: Cell[] = [];
    const scheduled = new Set([cellKey(cell)]);
    for (let i = 0; i < queue.length && opened.length < limit; i++) {
      const next = queue[i]!;
      const adjacent = neighbours(next);
      let number = 0;
      for (const neighbour of adjacent) number += Number(this.mine(neighbour));
      this.recordKnown(next, REVEALED + number, adjacent);
      opened.push({ ...next });
      if (number !== 0) continue;
      for (const neighbour of adjacent) {
        if (this.state(neighbour) !== HIDDEN) continue;
        const key = cellKey(neighbour);
        if (!scheduled.has(key)) {
          scheduled.add(key);
          queue.push(neighbour);
        }
      }
    }
    return { type: "safe", opened, cascade: opened.length > 1 };
  }

  private localClues(center: Cell): Cell[] {
    const clues: Cell[] = [];
    for (let y = center.y - 3; y <= center.y + 3; y++) {
      for (let x = center.x - 3; x <= center.x + 3; x++) {
        const clue = { x, y };
        if (this.frontier.has(cellKey(clue))) clues.push(clue);
      }
    }
    return clues;
  }

  private ensureMove(): void {
    if (this.pendingStack.length > 2 * this.pending.size + 1024) {
      this.pendingStack = [...this.pending.values()];
    }
    if (this.hiddenSafe.size) return;
    const recent = this.takeClue();
    if (recent) this.remember(solveFrontier(this, this.localClues(recent), this.proofs));
    while (!this.hiddenSafe.size) {
      const clue = this.takeClue();
      if (!clue) break;
      this.remember(singleCellRules(readConstraints(this, [clue], this.proofs)));
    }
    if (this.hiddenSafe.size) return;

    // The passage proof works across every gate. Scan all remaining clues if
    // local searches did not find it, including clues used to infer mines.
    this.remember(singleCellRules(readConstraints(this, this.frontier.values(), this.proofs)));
    if (this.hiddenSafe.size) return;

    // Player flags cannot be allowed to hide every proved move. Release just
    // one proved-safe flag if necessary, and report its change to the renderer.
    const cell = this.flaggedSafe.values().next().value;
    if (!cell) throw new Error("No provably safe frontier cell");
    this.setFlag(cell, false);
  }

  reveal(cell: Cell): RevealOutcome {
    const outcome = this.revealCell(cell, CASCADE_LIMIT);
    this.ensureMove();
    return outcome;
  }

  chord(cell: Cell): RevealOutcome[] {
    const number = this.revealedNumber(cell);
    if (number === undefined) return [];
    const adjacent = neighbours(cell);
    const marked = adjacent.filter(neighbour => {
      const state = this.state(neighbour);
      return state === FLAGGED || state === EXPLODED;
    }).length;
    if (marked !== number) return [];
    const targets = adjacent.filter(neighbour => this.state(neighbour) === HIDDEN);
    const outcomes: RevealOutcome[] = [];
    let budget = CASCADE_LIMIT;
    for (const [i, target] of targets.entries()) {
      if (this.state(target) !== HIDDEN) continue;
      // Reserve one reveal for every remaining direct chord target.
      const outcome = this.revealCell(target, budget - (targets.length - i - 1));
      outcomes.push(outcome);
      if (outcome.type === "safe") budget -= outcome.opened.length;
    }
    this.ensureMove();
    return outcomes;
  }

  private setFlag(input: Cell, flag: boolean): void {
    const cell = { ...input };
    const chunk = this.chunk(cell, true);
    chunk.states[offset(cell, chunk)] = flag ? FLAGGED : HIDDEN;
    const key = cellKey(cell);
    if (flag && this.hiddenSafe.delete(key)) this.flaggedSafe.set(key, cell);
    if (!flag && this.flaggedSafe.delete(key)) this.hiddenSafe.set(key, cell);
    this.dirty.set(key, cell);
  }

  toggleFlag(cell: Cell): "flagged" | "unflagged" | "noop" {
    const state = this.state(cell);
    if (state >= EXPLODED) return "noop";
    this.setFlag(cell, state === HIDDEN);
    this.ensureMove();
    if (state === FLAGGED) return "unflagged";
    return this.state(cell) === FLAGGED ? "flagged" : "noop";
  }

  nextSafeMove(): Cell {
    return { ...this.hiddenSafe.values().next().value! };
  }

  drainDirty(): Cell[] {
    const cells = [...this.dirty.values()].map(cell => ({ ...cell }));
    this.dirty.clear();
    return cells;
  }
}

export const createWorld: WorldFactory = config => new ChunkedWorld(config);

/** Test-only access to the private generated terrain, never part of World. */
export function inspectMineForTest(world: World, cell: Cell): boolean {
  if (!(world instanceof ChunkedWorld)) throw new Error("Expected an engine world");
  return world.inspectMineForTest(cell);
}
