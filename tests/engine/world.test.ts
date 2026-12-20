import { describe, expect, it } from "vitest";
import type { Cell, World } from "../../src/contracts/board";
import { createWorld, inspectMineForTest } from "../../src/engine";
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
  if (world.view(cell).kind !== "hidden" || inspectMineForTest(world, cell) || !provablySafe(world, cell)) {
    throw new Error(`Invalid hint ${key(cell)} for seed ${world.config.seed}, density ${world.config.density}`);
  }
  return cell;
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
    const hidden = [...this.cells.values()].filter(cell => world.view(cell).kind === "hidden" &&
      (!safeOnly || !inspectMineForTest(world, cell)));
    return hidden[Math.floor(rng() * hidden.length)];
  }
}

describe("world", () => {
  it("opens a 5 by 5 square, records dirty cells, and handles negative chunks", () => {
    const world = createWorld({ seed: 71, density: 0.18 });
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        expect(world.view({ x: world.origin.x + dx, y: world.origin.y + dy }).kind).toBe("revealed");
      }
    }
    expect(world.drainDirty().length).toBeGreaterThanOrEqual(25);
    expect(world.drainDirty()).toEqual([]);
    const cell = { x: -1003, y: -1007 };
    expect(world.toggleFlag(cell)).toBe("flagged");
    expect(world.view(cell)).toEqual({ kind: "flagged" });
    expect(world.reveal(cell)).toEqual({ type: "noop" });
    expect(world.toggleFlag(cell)).toBe("unflagged");
    expect(world.reveal(cell).type).toBe(inspectMineForTest(world, cell) ? "mine" : "safe");
    assertMove(world);
  });

  it("is deterministic for equal seeds and action sequences", () => {
    const config = { seed: 1209, density: 0.24 };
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
      for (const changed of dirty) expect(first.view(changed)).toEqual(second.view(changed));
      assertMove(first);
    }
  });

  it("continues after mine hits and chords with wrong flags and exploded neighbours", () => {
    const world = createWorld({ seed: 12, density: 0.24 });
    const findChord = () => {
      for (let y = 80; y < 140; y++) {
        for (let x = 80; x < 140; x++) {
          const cell = { x, y };
          const adjacent = around(cell);
          const mines = adjacent.filter(other => inspectMineForTest(world, other));
          const safe = adjacent.filter(other => !inspectMineForTest(world, other));
          if (!inspectMineForTest(world, cell) && mines.length === 2 && safe.length === 6) {
            return { cell, mines, safe };
          }
        }
      }
      throw new Error("Expected numbered cell in terrain");
    };
    const { cell, mines, safe } = findChord();
    expect(world.reveal(cell).type).toBe("safe");
    expect(world.view(cell)).toEqual({ kind: "revealed", adjacentMines: 2 });
    expect(world.reveal(mines[0]!).type).toBe("mine");
    expect(world.view(mines[0]!)).toEqual({ kind: "exploded" });
    assertMove(world);
    expect(world.toggleFlag(safe[0]!)).toBe("flagged");
    const outcomes = world.chord(cell);
    expect(outcomes).toContainEqual({ type: "mine", cell: mines[1]! });
    expect(outcomes.some(outcome => outcome.type === "safe")).toBe(true);
    expect(world.view(mines[1]!)).toEqual({ kind: "exploded" });
    expect(world.view(cell)).toEqual({ kind: "revealed", adjacentMines: 2 });
    expect(world.toggleFlag(safe[0]!)).toBe("unflagged");
    expect(world.chord(cell).some(outcome => outcome.type === "safe")).toBe(true);
    expect(world.view(safe[0]!).kind).toBe("revealed");
    assertMove(world);
  });

  it("preserves a hidden proof even if the player tries to flag every suggested move", () => {
    const world = createWorld({ seed: 24, density: 0.24 });
    for (let i = 0; i < 300; i++) {
      world.toggleFlag(assertMove(world));
      assertMove(world);
    }
    for (let i = 0; i < 300; i++) {
      expect(world.reveal(assertMove(world)).type).toBe("safe");
      assertMove(world);
    }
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

  it("maintains a provable hidden move across 600 seeded bot runs", async () => {
    let moves = 0, flags = 0, placed = 0, mineHits = 0, minimumChain = Infinity, minimumHintRun = Infinity;
    for (const density of [0.12, 0.18, 0.24]) {
      for (let seed = 0; seed < 200; seed++) {
        const world = createWorld({ seed, density });
        const rng = random(seed + 201);
        const frontier = new Frontier();
        frontier.update(world);
        let next = assertMove(world);
        let chain = 1, hintRun = 0;
        for (let move = 1; move <= 300; move++) {
          const randomMove = move % 7 === 0;
          const cell = randomMove ? frontier.choose(world, rng) ?? next : next;
          const result = world.reveal(cell);
          if (result.type === "mine") mineHits++;
          if (result.type === "safe" && result.opened.length > 4096) throw new Error("Cascade exceeded cap");
          if (!randomMove) {
            if (result.type !== "safe") throw new Error("Proved move was not safe");
            hintRun++;
          } else {
            minimumHintRun = Math.min(minimumHintRun, hintRun);
            hintRun = 0;
          }
          moves++;
          frontier.update(world);
          next = assertMove(world);
          chain++;
          if (move % 11 === 0) {
            const wrong = frontier.choose(world, rng, true) ?? next;
            if (world.toggleFlag(wrong) === "flagged") placed++;
            flags++;
            frontier.update(world);
            next = assertMove(world);
            chain++;
          }
        }
        minimumChain = Math.min(minimumChain, chain);
        // Yield between worlds so Vitest's worker can deliver progress RPCs.
        if (seed % 10 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    expect(moves).toBe(180_000);
    expect(flags).toBe(16_200);
    expect(placed).toBeGreaterThan(0);
    expect(mineHits).toBeGreaterThan(0);
    expect(minimumChain).toBe(328);
    console.log(`Stress: ${moves} reveal turns, ${placed} wrong flags placed (${flags} attempts), ${mineHits} mine hits, ` +
      `minimum consecutive verified hints ${minimumChain}, minimum uninterrupted hint reveals ${minimumHintRun}`);
  }, 600_000);
});
