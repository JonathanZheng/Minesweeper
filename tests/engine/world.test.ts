import { describe, expect, it } from "vitest";
import type { Cell, World } from "../../src/contracts/board";
import { boardDifficultyPresets, createWorld, inspectMineForTest } from "../../src/engine";
import { around, key, provablySafe } from "./verify";

function random(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 0x100000000;
  };
}

function assertMove(world: World): Cell {
  const cell = world.nextSafeMove();
  const state = world.view(cell).kind;
  if ((state !== "hidden" && state !== "flagged") || inspectMineForTest(world, cell) !== false || !provablySafe(world, cell)) {
    throw new Error(`Invalid hint ${key(cell)} for seed ${world.config.seed}, density ${world.config.density}`);
  }
  return cell;
}

function distance(a: Cell, b: Cell): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

function assertOpening(world: World, center: Cell, radius: number): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const cell = { x: center.x + dx, y: center.y + dy };
      expect(world.view(cell)).toEqual({ kind: "revealed", adjacentMines: 0 });
    }
  }
  expect(distance(assertMove(world), center)).toBeLessThanOrEqual(12);
}

class Frontier {
  private readonly cells = new Map<string, Cell>();

  update(world: World): void {
    for (const cell of world.drainDirty()) {
      const state = world.view(cell);
      if (state.kind === "revealed") {
        this.cells.delete(key(cell));
        for (const neighbour of around(cell)) {
          const view = world.view(neighbour);
          if (view.kind === "hidden" || view.kind === "flagged") this.cells.set(key(neighbour), neighbour);
        }
      } else if (state.kind === "exploded") this.cells.delete(key(cell));
    }
  }

  choose(world: World, rng: () => number, safeOnly = false): Cell | undefined {
    const candidates = [...this.cells.values()];
    const eligible = (cell: Cell) => world.view(cell).kind === "hidden" &&
      (!safeOnly || inspectMineForTest(world, cell) === false);
    // Rejection sampling avoids reading the entire explored frontier for
    // every risky move, while still choosing uniformly among eligible cells.
    for (let attempt = 0; attempt < 16 && candidates.length; attempt++) {
      const cell = candidates[Math.floor(rng() * candidates.length)]!;
      if (eligible(cell)) return cell;
    }
    const hidden = candidates.filter(eligible);
    return hidden[Math.floor(rng() * hidden.length)];
  }

  hasSafeNear(world: World, center: Cell): boolean {
    return [...this.cells.values()].some(cell => distance(cell, center) <= 12 &&
      ["hidden", "flagged"].includes(world.view(cell).kind) && inspectMineForTest(world, cell) === false);
  }
}

describe("world", () => {
  it("opens a 5 by 5 square, records dirty cells, and handles negative chunks", () => {
    const world = createWorld({ seed: 71, density: 0.18 });
    assertOpening(world, world.origin, 2);
    expect(world.drainDirty().length).toBeGreaterThanOrEqual(25);
    expect(world.drainDirty()).toEqual([]);
    const cell = { x: -1003, y: -1007 };
    const previous = assertMove(world);
    expect(inspectMineForTest(world, cell)).toBeUndefined();
    expect(world.toggleFlag(cell)).toBe("flagged");
    expect(inspectMineForTest(world, cell)).toBeUndefined();
    expect(world.view(cell)).toEqual({ kind: "flagged" });
    expect(world.nextSafeMove()).toEqual(previous);
    expect(world.reveal(cell)).toEqual({ type: "noop" });
    expect(world.chord({ x: 8000, y: 8000 })).toEqual([]);
    expect(world.nextSafeMove()).toEqual(previous);
    expect(world.toggleFlag(cell)).toBe("unflagged");
    expect(world.reveal(cell).type).toBe("safe");
    assertOpening(world, cell, 1);
  });

  it("keeps committed numbers and mines fixed as new territory is generated", () => {
    const world = createWorld({ seed: 42, density: 0.18 });
    const clues = world.drainDirty().filter(cell => world.view(cell).kind === "revealed");
    const commitments = new Map<string, { cell: Cell; mine: boolean | undefined }>();
    for (const clue of clues) {
      for (const cell of around(clue)) {
        commitments.set(key(cell), { cell, mine: inspectMineForTest(world, cell) });
      }
      const mineCount = around(clue).filter(cell => inspectMineForTest(world, cell) === true).length;
      expect(world.view(clue)).toEqual({ kind: "revealed", adjacentMines: mineCount });
    }
    const field = { x: 500, y: -300 };
    const flag = { x: 501, y: -300 };
    expect(world.toggleFlag(flag)).toBe("flagged");
    expect(inspectMineForTest(world, flag)).toBeUndefined();
    expect(world.reveal(field).type).toBe("safe");
    expect(world.view(flag)).toEqual({ kind: "flagged" });
    expect(inspectMineForTest(world, flag)).toBe(false);
    for (const { cell, mine } of commitments.values()) {
      expect(mine).toBeDefined();
      expect(inspectMineForTest(world, cell)).toBe(mine);
    }
    expect(distance(assertMove(world), field)).toBeLessThanOrEqual(12);
  });

  it("keeps mine clusters too small to surround a safe region at each target density", () => {
    for (const difficulty of ["relaxed", "standard", "tricky"] as const) {
      const { density, clusterLimit } = boardDifficultyPresets[difficulty];
      const world = createWorld({ seed: 19, density: 0.18, difficulty });
      expect(world.config.density).toBe(density);
      const committed = new Map<string, Cell>();
      for (let i = 0; i < 400; i++) {
        const result = world.reveal(world.nextSafeMove());
        expect(result.type).toBe("safe");
        for (const cell of world.drainDirty()) {
          for (const neighbour of [cell, ...around(cell)]) {
            if (inspectMineForTest(world, neighbour) !== undefined) committed.set(key(neighbour), neighbour);
          }
        }
      }
      const mines = new Map([...committed].filter(([, cell]) => inspectMineForTest(world, cell) === true));
      expect(Math.abs(mines.size / committed.size - density)).toBeLessThan(0.04);
      for (const [id, cell] of mines) {
        const cluster = [cell];
        mines.delete(id);
        for (const member of cluster) {
          for (const neighbour of around(member)) {
            if (mines.delete(key(neighbour))) cluster.push(neighbour);
          }
        }
        expect(cluster.length).toBeLessThanOrEqual(clusterLimit);
      }
    }
  });

  it("keeps custom densities and layouts when standard is omitted", () => {
    const config = { seed: 43, density: 0.21 };
    const legacy = createWorld(config);
    const standard = createWorld({ ...config, difficulty: "standard" });
    expect(standard.config.density).toBe(config.density);
    for (let i = 0; i < 40; i++) {
      expect(legacy.nextSafeMove()).toEqual(standard.nextSafeMove());
      expect(legacy.reveal(legacy.nextSafeMove())).toEqual(standard.reveal(standard.nextSafeMove()));
    }
  });

  it.each(["relaxed", "standard", "tricky"] as const)("is deterministic for equal seeds and actions on %s", difficulty => {
    const config = { difficulty, seed: 1209, density: 0.24 };
    const first = createWorld(config), second = createWorld(config);
    const rng = random(5);
    expect(first.drainDirty()).toEqual(second.drainDirty());
    for (let i = 0; i < 300; i++) {
      const next = first.nextSafeMove();
      expect(second.nextSafeMove()).toEqual(next);
      const cell = i % 7 === 0 ? { x: Math.floor(rng() * 80) - 40, y: Math.floor(rng() * 80) - 40 } : next;
      if (i % 11 === 0) expect(first.toggleFlag(cell)).toEqual(second.toggleFlag(cell));
      else if (i % 13 === 0) expect(first.chord(around(next)[0]!)).toEqual(second.chord(around(next)[0]!));
      else expect(first.reveal(cell)).toEqual(second.reveal(cell));
      const dirty = first.drainDirty();
      expect(second.drainDirty()).toEqual(dirty);
      for (const changed of dirty) {
        expect(first.view(changed)).toEqual(second.view(changed));
        expect(inspectMineForTest(first, changed)).toBe(inspectMineForTest(second, changed));
      }
      assertMove(first);
    }
  });

  it("continues after mine hits and chords with wrong flags and exploded neighbours", () => {
    const world = createWorld({ seed: 12, density: 0.24 });
    const findChord = () => {
      for (let i = 0; i < 300; i++) {
        const dirty = world.drainDirty();
        for (const cell of dirty.flatMap(cell => [cell, ...around(cell)])) {
          const view = world.view(cell);
          if (view.kind !== "revealed" || view.adjacentMines < 2) continue;
          const adjacent = around(cell);
          const hidden = adjacent.filter(other => world.view(other).kind === "hidden");
          const mines = hidden.filter(other => inspectMineForTest(world, other));
          const safe = hidden.filter(other => inspectMineForTest(world, other) === false);
          if (mines.length === view.adjacentMines && mines.length >= 2 && safe.length >= 2) {
            return { cell, mines, safe };
          }
        }
        world.reveal(world.nextSafeMove());
      }
      throw new Error("Expected numbered cell in terrain");
    };
    const { cell, mines, safe } = findChord();
    const clue = world.view(cell);
    expect(world.reveal(mines[0]!).type).toBe("mine");
    expect(world.view(mines[0]!)).toEqual({ kind: "exploded" });
    assertMove(world);
    for (const mine of mines.slice(2)) expect(world.toggleFlag(mine)).toBe("flagged");
    expect(world.toggleFlag(safe[0]!)).toBe("flagged");
    const outcomes = world.chord(cell);
    expect(outcomes).toContainEqual({ type: "mine", cell: mines[1]! });
    expect(outcomes.some(outcome => outcome.type === "safe")).toBe(true);
    expect(world.view(mines[1]!)).toEqual({ kind: "exploded" });
    expect(world.view(cell)).toEqual(clue);
    expect(world.view(safe[0]!)).toEqual({ kind: "flagged" });
    expect(distance(assertMove(world), cell)).toBeLessThanOrEqual(12);
    expect(world.toggleFlag(safe[0]!)).toBe("unflagged");
    expect(world.chord(cell).some(outcome => outcome.type === "safe")).toBe(true);
    expect(world.view(safe[0]!).kind).toBe("revealed");
    expect(distance(assertMove(world), cell)).toBeLessThanOrEqual(12);
  });

  it("preserves flags and returns a flagged proof until the player unflags it", () => {
    const world = createWorld({ seed: 24, density: 0.24 });
    const hint = assertMove(world);
    expect(world.toggleFlag(hint)).toBe("flagged");
    expect(world.nextSafeMove()).toEqual(hint);
    expect(world.reveal(hint)).toEqual({ type: "noop" });
    expect(world.view(hint)).toEqual({ kind: "flagged" });
    const field = { x: 500, y: -300 };
    expect(world.reveal(field).type).toBe("safe");
    assertOpening(world, field, 1);
    expect(world.view(hint)).toEqual({ kind: "flagged" });
    expect(world.toggleFlag(hint)).toBe("unflagged");
    expect(world.view(hint)).toEqual({ kind: "hidden" });
    expect(distance(assertMove(world), field)).toBeLessThanOrEqual(12);
  });

  it("independent checker accepts actual hints and rejects cells without a safe proof", () => {
    const world = createWorld({ seed: 3, density: 0.24 });
    assertMove(world);
    expect(provablySafe(world, { x: -500, y: -500 })).toBe(false);
    const frontierMine = world.drainDirty().flatMap(around).find(cell =>
      world.view(cell).kind === "hidden" && inspectMineForTest(world, cell));
    expect(frontierMine).toBeDefined();
    expect(provablySafe(world, frontierMine!)).toBe(false);
  });

  const seeds = import.meta.env.VITE_ENGINE_STRESS === "1" ? 200 : 8;
  it(`maintains local proved moves across ${seeds * 3} seeded field runs`, async () => {
    let moves = 0, flags = 0, placed = 0, mineHits = 0, minimumChain = Infinity, longestChain = 0;
    let distantHints = 0, exploredAreaActions = 0, unflags = 0;
    for (const difficulty of ["tricky", "standard", "relaxed"] as const) {
      for (let seed = 0; seed < seeds; seed++) {
        const world = createWorld({ seed, density: 0.18, difficulty });
        const rng = random(seed + 201);
        const frontier = new Frontier();
        assertMove(world);
        world.drainDirty();
        const field = { x: 500, y: -300 };
        expect(world.reveal(field).type).toBe("safe");
        assertOpening(world, field, 1);
        frontier.update(world);
        let next = assertMove(world);
        let chain = 2;
        for (let move = 1; move <= 300; move++) {
          const randomMove = move % 7 === 0;
          const cell = randomMove ? frontier.choose(world, rng) ?? next : next;
          if (world.view(cell).kind === "flagged") {
            expect(world.toggleFlag(cell)).toBe("unflagged");
            expect(assertMove(world)).toEqual(next);
            chain++;
            unflags++;
          }
          const result = world.reveal(cell);
          if (result.type === "mine") mineHits++;
          if (result.type === "safe" && result.opened.length > 4096) throw new Error("Cascade exceeded cap");
          if (!randomMove && result.type !== "safe") throw new Error("Proved move was not safe");
          moves++;
          frontier.update(world);
          const previous = next;
          next = assertMove(world);
          if (distance(next, cell) > 12) {
            const insideExploredArea = around(cell).every(neighbour => {
              const mine = inspectMineForTest(world, neighbour);
              return mine === true || (mine === false && world.view(neighbour).kind === "revealed");
            });
            if (frontier.hasSafeNear(world, cell) || !insideExploredArea) distantHints++;
            else {
              // A player may return to an old mine where every nearby safe
              // frontier cell is already revealed. The previous hint survives.
              expect(next).toEqual(previous);
              exploredAreaActions++;
            }
          }
          chain++;
          if (move % 11 === 0) {
            const wrong = frontier.choose(world, rng, true) ?? next;
            if (world.toggleFlag(wrong) === "flagged") placed++;
            flags++;
            frontier.update(world);
            const afterFlag = assertMove(world);
            expect(afterFlag).toEqual(next);
            next = afterFlag;
            chain++;
          }
        }
        minimumChain = Math.min(minimumChain, chain);
        longestChain = Math.max(longestChain, chain);
        // Yield between worlds so Vitest's worker can deliver progress RPCs.
        if (seed % 10 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    expect(moves).toBe(seeds * 3 * 300);
    expect(flags).toBe(seeds * 3 * 27);
    expect(placed).toBeGreaterThan(0);
    expect(mineHits).toBeGreaterThan(0);
    console.log(`Stress: ${moves} reveal turns, ${placed} wrong flags placed (${flags} attempts), ${unflags} unflags, ` +
      `${mineHits} mine hits, minimum consecutive verified hints ${minimumChain}, longest chain ${longestChain}, ` +
      `${distantHints} hints beyond 12 on active frontiers, ${exploredAreaActions} explored-area fallbacks`);
    expect(distantHints).toBe(0);
  }, 600_000);
});
