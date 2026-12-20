import { describe, expect, it } from "vitest";
import type { Cell } from "../../src/contracts/board";
import { enumerationRules, readConstraints, singleCellRules, subsetRules } from "../../src/engine/solver";

const a = { x: 0, y: 0 }, b = { x: 1, y: 0 }, c = { x: 2, y: 0 }, d = { x: 3, y: 0 };

describe("frontier solver", () => {
  it("subtracts exploded mines and treats every other unknown cell identically", () => {
    const clue = { x: -1, y: -1 };
    const exploded = { x: -2, y: -2 };
    const revealedNumber = (cell: Cell) => cell.x === clue.x && cell.y === clue.y ? 1 : undefined;
    const isKnownMine = (cell: Cell) => cell.x === exploded.x && cell.y === exploded.y;
    const constraints = readConstraints({ revealedNumber, isKnownMine }, [clue]);
    expect(constraints).toHaveLength(1);
    expect(constraints[0]!.cells).toHaveLength(7);
    expect(constraints[0]!.mines).toBe(0);
  });

  it("uses single-cell rules and propagates proved mines into other clues", () => {
    expect(singleCellRules([{ cells: [a, b], mines: 2 }, { cells: [b, c], mines: 1 },
      { cells: [c, d], mines: 0 }])).toEqual({ safe: [c, d], mines: [a, b] });
    expect(singleCellRules([{ cells: [a, b], mines: 1 }])).toEqual({ safe: [], mines: [] });
  });

  it("subtracts a subset to prove both safe cells and mines", () => {
    const constraints = [{ cells: [a, b], mines: 1 }, { cells: [a, b, c], mines: 1 },
      { cells: [a, b, d], mines: 2 }];
    expect(singleCellRules(constraints).safe).toEqual([]);
    expect(subsetRules(constraints)).toEqual({ safe: [c], mines: [d] });
  });

  it("enumerates overlapping constraints when neither simpler rule can decide", () => {
    const constraints = [{ cells: [a, b], mines: 1 }, { cells: [b, c], mines: 1 },
      { cells: [a, c, d], mines: 1 }];
    expect(subsetRules(constraints)).toEqual({ safe: [], mines: [] });
    expect(enumerationRules(constraints)).toEqual({ safe: [a, c], mines: [b, d] });
  });

  it("does not guess in ambiguous or oversized components", () => {
    const cells = Array.from({ length: 17 }, (_, x) => ({ x, y: 1 }));
    expect(enumerationRules([{ cells, mines: 8 }, { cells: [a, b], mines: 1 }]))
      .toEqual({ safe: [], mines: [] });
  });
});
