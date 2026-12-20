import { expect, it } from "vitest";
import type { Cell, World } from "../../src/contracts/board";
import { createWorld, inspectMineForTest } from "../../src/engine";
import { around } from "./verify";

function p99(samples: number[]): number {
  return [...samples].sort((a, b) => a - b)[Math.ceil(samples.length * 0.99) - 1]!;
}

function time<T>(samples: number[], fn: () => T): T {
  const start = performance.now();
  const result = fn();
  samples.push(performance.now() - start);
  return result;
}

function prepareChord(world: World, hint: Cell): Cell {
  const clue = around(hint).find(cell => world.view(cell).kind === "revealed");
  if (!clue) throw new Error("Hint has no neighbouring clue");
  for (const cell of around(clue)) {
    if (world.view(cell).kind === "hidden" && inspectMineForTest(world, cell)) world.toggleFlag(cell);
  }
  return clue;
}

it.each([0.12, 0.18, 0.24])("keeps reveal, chord and hints within their p99 budgets after 5000 reveals at density %s", density => {
  const world = createWorld({ seed: 9182, density });
  for (let i = 0; i < 5000; i++) {
    if (world.reveal(world.nextSafeMove()).type !== "safe") throw new Error("Invalid warmup hint");
    world.drainDirty();
  }

  const reveals: number[] = [], chords: number[] = [], hints: number[] = [];
  for (let i = 0; i < 1000; i++) {
    const target = time(hints, () => world.nextSafeMove());
    const reveal = time(reveals, () => world.reveal(target));
    if (reveal.type !== "safe") throw new Error("Invalid measured hint");
    const hint = time(hints, () => world.nextSafeMove());
    const clue = prepareChord(world, hint);
    const outcomes = time(chords, () => world.chord(clue));
    if (!outcomes.some(outcome => outcome.type === "safe")) throw new Error("Chord did not open a cell");
    world.drainDirty();
  }

  const result = { reveal: p99(reveals), chord: p99(chords), nextSafeMove: p99(hints) };
  console.log(`Performance p99 at density ${density} (ms): reveal ${result.reveal.toFixed(3)}, ` +
    `chord ${result.chord.toFixed(3)}, nextSafeMove ${result.nextSafeMove.toFixed(3)}`);
  expect(result.reveal).toBeLessThan(4);
  expect(result.chord).toBeLessThan(4);
  expect(result.nextSafeMove).toBeLessThan(2);
}, 120_000);
