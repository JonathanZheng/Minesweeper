import { CHUNK_SIZE, type Cell, type CellView, type RevealOutcome, type World, type WorldConfig,
  type WorldFactory } from "../contracts/board";
import { cellKey, neighbours } from "./coordinates";
import { readConstraints, singleCellRules, solveFrontier, type Deductions, type SolverView } from "./solver";
import { canCommitMines, MINE, SAFE, seededFraction, UNDECIDED } from "./terrain";
import { boardDifficultyPresets } from "./difficulty";

export { boardDifficultyLabels, boardDifficultyPresets } from "./difficulty";

const HIDDEN = 0;
const FLAGGED = 1;
const EXPLODED = 2;
const REVEALED = 3;
const CASCADE_LIMIT = 4096;
const HINT_RADIUS = 12;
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

function distance(a: Cell, b: Cell): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

class ChunkedWorld implements World, SolverView {
  readonly config: WorldConfig;
  readonly origin = Object.freeze({ x: 0, y: 0 });
  private readonly chunks = new Map<string, Chunk>();
  private lastChunk: Chunk | undefined;
  private readonly dirty = new Map<string, Cell>();
  private readonly frontier = new Map<string, Cell>();
  // These are logical consequences of public clues. Evidence only grows, so
  // each proof remains valid until the corresponding cell becomes known.
  private readonly proofs = new Map<string, boolean>();
  private readonly safeMoves = new Map<string, Cell>();
  private committedCount = 0;
  private committedMines = 0;
  private hint: Cell = this.origin;

  private readonly preset: typeof boardDifficultyPresets[keyof typeof boardDifficultyPresets];

  constructor(config: WorldConfig) {
    const difficulty = config.difficulty ?? "standard";
    this.preset = boardDifficultyPresets[difficulty];
    const density = difficulty === "standard" ? config.density : this.preset.density;
    this.config = Object.freeze({ ...config, density });
    this.revealCell(this.origin, this.origin, CASCADE_LIMIT, 2);
    this.ensureMove(this.origin);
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
      chunk = { x, y, mines: new Uint8Array(CHUNK_AREA), states: new Uint8Array(CHUNK_AREA),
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

  private commitment(cell: Cell): number {
    const chunk = this.chunk(cell, false);
    return chunk ? chunk.mines[offset(cell, chunk)]! : UNDECIDED;
  }

  inspectMineForTest(cell: Cell): boolean | undefined {
    const commitment = this.commitment(cell);
    return commitment === UNDECIDED ? undefined : commitment === MINE;
  }

  private commit(cell: Cell, mine: boolean): void {
    const chunk = this.chunk(cell, true);
    const index = offset(cell, chunk);
    if (chunk.mines[index] !== UNDECIDED) return;
    chunk.mines[index] = mine ? MINE : SAFE;
    this.committedCount++;
    if (mine) this.committedMines++;
  }

  private commitNeighbours(clue: Cell, adjacent: Cell[], forceSafe: boolean): { number: number; newGroup: boolean } {
    const unknown: Cell[] = [];
    let number = 0;
    for (const cell of adjacent) {
      const commitment = this.commitment(cell);
      if (commitment === UNDECIDED) unknown.push(cell);
      else if (commitment === MINE) number++;
    }
    if (!unknown.length) return { number, newGroup: false };
    // Adjust the probability towards the configured density as forced safe
    // openings and rejected mine groups accumulate.
    const debt = this.config.density * this.committedCount - this.committedMines;
    const probability = Math.max(0, Math.min(0.9, this.config.density + debt / 24));
    const mine = !forceSafe && seededFraction(this.config.seed, clue) < probability &&
      canCommitMines(unknown, cell => this.commitment(cell) === MINE, this.preset.clusterLimit);
    for (const cell of unknown) this.commit(cell, mine);
    return { number: number + (mine ? unknown.length : 0), newGroup: true };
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
    if (!mine) this.safeMoves.set(key, cell);
  }

  private remember(result: Deductions): void {
    for (const cell of result.mines) this.rememberProof(cell, true);
    for (const cell of result.safe) this.rememberProof(cell, false);
  }

  private recordKnown(cell: Cell, state: number, adjacent: Cell[]): void {
    const chunk = this.chunk(cell, true);
    const index = offset(cell, chunk);
    chunk.states[index] = state;
    const key = cellKey(cell);
    this.safeMoves.delete(key);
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
      if (left === 0) this.frontier.delete(cellKey(neighbour));
    }
    if (state >= REVEALED) {
      chunk.unknownNeighbours[index] = unknown;
      if (unknown > 0) this.frontier.set(key, cell);
    }
  }

  // Three collinear clues already queued by a zero will all open this turn.
  // After subtracting older proofs their equations are ABC=1, BCD=2,
  // CDE=1 (A or E may already be known). C=1 would force B=D=0,
  // contradicting the middle clue. Thus only B and D are mines.
  private tryStrip(first: Cell, scheduled: Set<string>, opening: Cell, radius: number): void {
    for (const { x, y } of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      const at = (along: number, across: number) => ({
        x: first.x + along * x - across * y, y: first.y + along * y + across * x,
      });
      const clues = [first, at(1, 0), at(2, 0)];
      if (!clues.every(c => scheduled.has(cellKey(c)) && this.state(c) === HIDDEN)) continue;
      for (const side of [-1, 1]) {
        const strip = [-1, 0, 1, 2, 3].map(i => at(i, side));
        if (!strip.slice(1, 4).every(c => this.commitment(c) === UNDECIDED)) continue;
        const fresh = strip.filter(c => this.commitment(c) === UNDECIDED);
        if (fresh.some(c => distance(c, opening) <= radius + 1)) continue;
        const keys = new Set(fresh.map(cellKey));
        if (clues.some(c => neighbours(c).some(n =>
          this.commitment(n) === UNDECIDED && !keys.has(cellKey(n))))) continue;
        const mines = [strip[1]!, strip[3]!];
        if (!canCommitMines(mines, c => this.commitment(c) === MINE, this.preset.clusterLimit)) continue;
        for (const c of fresh) {
          const mine = mines.includes(c);
          this.commit(c, mine);
          this.rememberProof(c, mine);
        }
        return;
      }
    }
  }

  private revealCell(input: Cell, action: Cell, limit: number, openingRadius = -1): RevealOutcome {
    if (this.state(input) !== HIDDEN) return { type: "noop" };
    const cell = { ...input };
    if (this.commitment(cell) === MINE) {
      this.recordKnown(cell, EXPLODED, neighbours(cell));
      return { type: "mine", cell: { ...cell } };
    }
    // An undecided cell has no revealed clue constraining its mine state.
    // Start there safely, preserving all commitments made by earlier clues.
    if (this.commitment(cell) === UNDECIDED) {
      this.commit(cell, false);
      openingRadius = Math.max(openingRadius, 1);
    }
    const queue = [cell];
    const opened: Cell[] = [];
    const scheduled = new Set([cellKey(cell)]);
    for (let i = 0; i < queue.length && opened.length < limit; i++) {
      const next = queue[i]!;
      const adjacent = neighbours(next);
      if (this.preset.mixedClues && queue.length <= limit && i + 2 < queue.length &&
          adjacent.some(c => this.commitment(c) === UNDECIDED)) {
        this.tryStrip(next, scheduled, cell, openingRadius);
      }
      const { number, newGroup } = this.commitNeighbours(next, adjacent, distance(next, cell) <= openingRadius);
      this.recordKnown(next, REVEALED + number, adjacent);
      // Every older commitment has a public proof. The new clue determines
      // its previously undecided neighbours as one safe or mined group.
      if (newGroup) this.remember(singleCellRules(readConstraints(this, [next], this.proofs)));
      opened.push({ ...next });
      if (number !== 0) continue;
      for (const neighbour of adjacent) {
        if (distance(neighbour, action) > this.preset.cascadeRadius || this.state(neighbour) !== HIDDEN) continue;
        const key = cellKey(neighbour);
        if (!scheduled.has(key)) {
          scheduled.add(key);
          queue.push(neighbour);
        }
      }
    }
    return { type: "safe", opened, cascade: opened.length > 1 };
  }

  private nearestLocal(center: Cell): Cell | undefined {
    for (let radius = 1; radius <= HINT_RADIUS; radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
          const cell = this.safeMoves.get(cellKey({ x: center.x + dx, y: center.y + dy }));
          if (cell) return cell;
        }
      }
    }
    return undefined;
  }

  private ensureMove(action: Cell): void {
    // Normally every commitment is proved as soon as its clue is revealed.
    // The full public solver remains a recovery path if the cache is empty.
    if (!this.safeMoves.size) this.remember(solveFrontier(this, this.frontier.values(), this.proofs));
    const local = this.nearestLocal(action);
    if (local) {
      this.hint = local;
      return;
    }
    // Old mines in an already explored area need not have a live frontier.
    // Keep the previous valid hint, or choose the closest remaining proof.
    if (this.safeMoves.has(cellKey(this.hint))) return;
    let nearest = Infinity;
    for (const cell of this.safeMoves.values()) {
      const separation = distance(action, cell);
      if (separation < nearest) {
        nearest = separation;
        this.hint = cell;
      }
    }
  }

  reveal(cell: Cell): RevealOutcome {
    const outcome = this.revealCell(cell, cell, CASCADE_LIMIT);
    if (outcome.type !== "noop") this.ensureMove(cell);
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
      const outcome = this.revealCell(target, cell, budget - (targets.length - i - 1));
      outcomes.push(outcome);
      if (outcome.type === "safe") budget -= outcome.opened.length;
    }
    if (outcomes.length) this.ensureMove(cell);
    return outcomes;
  }

  private setFlag(input: Cell, flag: boolean): void {
    const cell = { ...input };
    const chunk = this.chunk(cell, true);
    chunk.states[offset(cell, chunk)] = flag ? FLAGGED : HIDDEN;
    const key = cellKey(cell);
    this.dirty.set(key, cell);
  }

  toggleFlag(cell: Cell): "flagged" | "unflagged" | "noop" {
    const state = this.state(cell);
    if (state >= EXPLODED) return "noop";
    this.setFlag(cell, state === HIDDEN);
    return state === FLAGGED ? "unflagged" : "flagged";
  }

  nextSafeMove(): Cell {
    return { ...this.hint };
  }

  drainDirty(): Cell[] {
    const cells = [...this.dirty.values()].map(cell => ({ ...cell }));
    this.dirty.clear();
    return cells;
  }
}

export const createWorld: WorldFactory = config => new ChunkedWorld(config);

/** Test-only access to private commitments. Undefined means still undecided. */
export function inspectMineForTest(world: World, cell: Cell): boolean | undefined {
  if (!(world instanceof ChunkedWorld)) throw new Error("Expected an engine world");
  return world.inspectMineForTest(cell);
}
