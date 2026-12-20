import { describe, expect, it, vi } from "vitest";
import { Transport } from "../../src/audio/clock";
import { TRACKS } from "../../src/audio/tracks";
import { createWorld, inspectMineForTest } from "../../src/engine";
import { DEFAULT_GAME_CONFIG } from "../../src/contracts/events";
import { createGame } from "../../src/game";
import {
  DRAIN_GROWTH_PER_MINUTE, HARD_DRAIN_FACTOR, MAX_BANK_SECONDS, MINE_PENALTY_SECONDS,
  ON_BEAT_SECONDS, PER_EXTRA_CELL_SECONDS, REVEAL_SECONDS, START_BANK_SECONDS,
} from "../../src/game/bank";
import { initialChain, scoreMove } from "../../src/game/scoring";

function setup() {
  const world = createWorld(DEFAULT_GAME_CONFIG);
  const context = { currentTime: 1, baseLatency: 0, outputLatency: 0 };
  const clock = new Transport(context, TRACKS[0]!);
  clock.start(1);
  const game = createGame(world, clock);
  game.start(1);
  const safe = (at = 1) => game.act({ type: "reveal", cell: world.nextSafeMove(), at });
  const beat = (bar: number) =>
    game.beat({ bar, beat: bar * 4, beatInBar: 0, audioTime: clock.timeAt(bar * 4) });
  return { ...game, world, clock, context, safe, beat };
}
describe("score", () => {
  it.each([
    ["off", false, 1, 10],
    ["good", false, 3, 25],
    ["perfect", true, 1, 30],
    ["good", false, 12, 70],
  ] as const)("grades %s, chord %s and %i cells", (grade, chord, count, total) => {
    expect(scoreMove(initialChain, "medium", grade, chord, count).points).toBe(total);
  });
  it("stacks milestones after multiplication", () => {
    const move = scoreMove(
      { combo: 3, perfect: 3, hintFree: 9, multiplier: 1 },
      "medium",
      "perfect",
      false,
      1,
    );
    expect(move.points).toBe(125);
    expect(move.chain.multiplier).toBe(2);
  });
  it.each([
    [-91, 10],
    [-90, 15],
    [-46, 15],
    [-45, 15],
    [45, 15],
    [46, 15],
    [90, 15],
    [91, 10],
  ])("uses action time at %i ms", (ms, points) => {
    const { safe, state, context } = setup();
    context.currentTime = 45;
    safe(1 + ms / 1000);
    expect(state.score).toBe(points + 5 * (state.cellsRevealed - 1));
  });
});
it("keeps safe moves across misses, ignores flags and noops", () => {
  const { safe, act, state, world } = setup();
  safe();
  const cell = world.nextSafeMove();
  act({ type: "flag", cell, at: 1.2 });
  safe(1.2);
  expect(state.chain.combo).toBe(1);
  act({ type: "flag", cell, at: 1.2 });
  safe(1.2);
  expect(state.chain.combo).toBe(2);
});
it("charges once per visible hint and refuses unaffordable hints", () => {
  const { state, safe, hint, world } = setup();
  expect(hint()).toBeNull();
  while (state.score < 250) safe();
  const before = state.score;
  expect(hint()).toEqual(world.nextSafeMove());
  expect(hint()).toEqual(state.hint);
  expect(state.score).toBe(before - 250);
  expect(state.chain.hintFree).toBe(0);
  safe();
  expect(state.hint).toBeNull();
});
it("loses one life per mine and emits game over once", () => {
  const { world, state, act, bus, safe } = setup();
  const end = vi.fn();
  bus.on("gameOver", end);
  safe();
  let hits = 0;
  for (let x = -10; x <= 10; x++)
    for (let y = -10; y <= 10; y++) {
      const cell = { x, y };
      if (!inspectMineForTest(world, cell)) continue;
      act({ type: "reveal", cell, at: 1 });
      expect(state.lives).toBe(Math.max(0, 3 - ++hits));
      expect(state.chain.combo).toBe(0);
    }
  expect(state.phase).toBe("over");
  expect(end).toHaveBeenCalledTimes(1);
  const score = state.score;
  safe();
  expect(state.score).toBe(score);
});
it("ignores paused actions and resumes on the frozen audio beat", () => {
  const { clock, state, safe, pause, bus, context } = setup();
  bus.on("paused", (e) => (e.paused ? clock.pause() : clock.resume()));
  context.currentTime = 1.04;
  pause(true);
  safe();
  expect(state.score).toBe(0);
  expect(clock.now()).toBe(1.04);
  pause(false);
  safe(clock.now());
  expect(state.chain.perfect).toBe(1);
});
it("drains by active audio time and skips the pause gap", () => {
  const { state, advance, pause } = setup();
  pause(true, 11);
  advance(101);
  expect(state.seconds).toBeCloseTo(START_BANK_SECONDS - 10 - 10 ** 2 * DRAIN_GROWTH_PER_MINUTE / 120);
  pause(false, 101);
  advance(106);
  expect(state.seconds).toBeCloseTo(START_BANK_SECONDS - 15 - 15 ** 2 * DRAIN_GROWTH_PER_MINUTE / 120);
});

it("ends once before a late reveal even with lives remaining", () => {
  const { state, safe, advance, bus } = setup();
  const end = vi.fn();
  bus.on("gameOver", end);
  safe(1 + START_BANK_SECONDS);
  advance(1 + MAX_BANK_SECONDS);
  expect(state).toMatchObject({ phase: "over", lives: 3, seconds: 0, score: 0 });
  expect(end).toHaveBeenCalledTimes(1);
});

it("applies Hard drain independently of frame cadence", () => {
  const normal = setup();
  const hard = setup();
  hard.setMode("hard");
  hard.advance(11);
  hard.advance(16);
  normal.advance(16);
  expect(START_BANK_SECONDS - hard.state.seconds).toBeCloseTo((START_BANK_SECONDS - normal.state.seconds) * HARD_DRAIN_FACTOR);
});

it("refills safe openings and caps the bank and multiplier in Easy", () => {
  const { safe, state, setMode } = setup();
  setMode("soft");
  safe();
  expect(state.seconds).toBeCloseTo(START_BANK_SECONDS + REVEAL_SECONDS + (state.cellsRevealed - 1) * PER_EXTRA_CELL_SECONDS);
  for (let i = 0; i < Math.max(8, Math.ceil((MAX_BANK_SECONDS - START_BANK_SECONDS) / REVEAL_SECONDS)); i++) safe();
  expect(state.seconds).toBe(MAX_BANK_SECONDS);
  expect(state.chain.multiplier).toBe(3);
});

it("keeps the bank unchanged when placing or removing flags across the frontier", () => {
  const { world, state, act } = setup();
  const { x, y } = world.origin;
  for (let dx = -10; dx <= 10; dx++) {
    for (let dy = -10; dy <= 10; dy++) {
      const cell = { x: x + dx, y: y + dy };
      if (world.view(cell).kind !== "hidden") continue;
      for (const kind of ["flagged", "hidden"]) {
        act({ type: "flag", cell, at: 1 });
        expect(world.view(cell).kind).toBe(kind);
        expect(state.seconds).toBe(START_BANK_SECONDS);
      }
    }
  }
});
it("plays 200 safe moves with strictly increasing scores", () => {
  const { safe, state } = setup();
  for (let i = 0; i < 200; i++) {
    const before = state.score;
    safe();
    expect(state.score).toBeGreaterThan(before);
    expect(state.lives).toBe(3);
  }
});
it("keeps total perfect moves across streaks and excludes Easy moves", () => {
  const { safe, state, setMode } = setup();
  safe();
  safe(1.15);
  safe();
  expect(state.chain.perfect).toBe(1);
  setMode("soft");
  safe();
  expect(state.perfectCount).toBe(2);
});

it("adds the same flat beat reward at triple score and keeps off-beat combos", () => {
  const chain = { ...initialChain, combo: 7 };
  for (const grade of ["perfect", "good", "off"] as const) {
    expect(scoreMove(chain, "soft", grade, true, 2).points).toBe(90);
    expect(scoreMove(chain, "hard", grade, true, 2).points).toBe(grade === "off" ? 90 : 95);
  }
});

it("adds beat time once and deducts a mine penalty", () => {
  const { state, world, safe, act } = setup();
  safe();
  expect(state.seconds).toBeCloseTo(START_BANK_SECONDS + REVEAL_SECONDS + ON_BEAT_SECONDS + (state.cellsRevealed - 1) * PER_EXTRA_CELL_SECONDS);
  const before = state.seconds;
  const mine = Array.from({ length: 441 }, (_, i) => ({ x: i % 21 - 10, y: Math.floor(i / 21) - 10 }))
    .find(cell => inspectMineForTest(world, cell))!;
  act({ type: "reveal", cell: mine, at: 1 });
  expect(state.seconds).toBeCloseTo(before - MINE_PENALTY_SECONDS);
});
