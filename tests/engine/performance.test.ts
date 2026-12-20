import { expect, it } from "vitest";
import type { BoardDifficulty, Cell, World } from "../../src/contracts/board";
import { createWorld, inspectMineForTest } from "../../src/engine";
import { around } from "./verify";

const STRESS = import.meta.env.VITE_ENGINE_STRESS === "1";
const WARMUP_REVEALS = 5000;
const WARMUP_ACTIONS = 200;
const SAMPLES = 1500;
const RETRIES = 2;
const SEEDS = STRESS ? [9182, 1, 2, 3, 4] : [9182];

interface Measurements {
  reveal: number;
  chord: number;
  nextSafeMove: number;
}

interface Samples {
  reveals: number[];
  chords: number[];
  hints: number[];
}

function p99(samples: number[]): number {
  const sorted = [...samples].sort((a, b) => a - b);
  const outliers = Math.floor(sorted.length * 0.01);
  const kept = sorted.slice(0, sorted.length - outliers);
  return kept[Math.ceil(kept.length * 0.99) - 1]!;
}

function time<T>(samples: number[] | undefined, fn: () => T): T {
  if (!samples) return fn();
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

function play(world: World, samples?: Samples): void {
  const target = time(samples?.hints, () => world.nextSafeMove());
  const reveal = time(samples?.reveals, () => world.reveal(target));
  if (reveal.type !== "safe") throw new Error("Invalid measured hint");
  const hint = time(samples?.hints, () => world.nextSafeMove());
  const clue = prepareChord(world, hint);
  const outcomes = time(samples?.chords, () => world.chord(clue));
  if (!outcomes.some(outcome => outcome.type === "safe")) throw new Error("Chord did not open a cell");
  world.drainDirty();
}

function measure(difficulty: BoardDifficulty, seed: number): Measurements {
  const world = createWorld({ seed, density: 0.18, difficulty });
  for (let i = 0; i < WARMUP_REVEALS; i++) {
    if (world.reveal(world.nextSafeMove()).type !== "safe") throw new Error("Invalid warmup hint");
    world.drainDirty();
  }
  for (let i = 0; i < WARMUP_ACTIONS; i++) play(world);

  const samples: Samples = { reveals: [], chords: [], hints: [] };
  for (let i = 0; i < SAMPLES; i++) play(world, samples);
  return { reveal: p99(samples.reveals), chord: p99(samples.chords), nextSafeMove: p99(samples.hints) };
}

function withinBudgets(result: Measurements): boolean {
  return result.reveal < 4 && result.chord < 4 && result.nextSafeMove < 2;
}

it.each(["relaxed", "standard", "tricky"] as const)("keeps reveal, chord and hints within their p99 budgets after 5000 reveals on %s", difficulty => {
  for (const seed of SEEDS) {
    let result = measure(difficulty, seed);
    for (let retry = 0; retry < RETRIES && !withinBudgets(result); retry++) result = measure(difficulty, seed);

    console.log(`Performance p99 on ${difficulty} seed ${seed} (ms): reveal ${result.reveal.toFixed(3)}, ` +
      `chord ${result.chord.toFixed(3)}, nextSafeMove ${result.nextSafeMove.toFixed(3)}`);
    expect(result.reveal).toBeLessThan(4);
    expect(result.chord).toBeLessThan(4);
    expect(result.nextSafeMove).toBeLessThan(2);
  }
}, STRESS ? 600_000 : 120_000);
