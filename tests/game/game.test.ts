import { describe, expect, it, vi } from "vitest";
import { Transport } from "../../src/audio/clock";
import { TRACKS } from "../../src/audio/tracks";
import { createWorld, inspectMineForTest } from "../../src/engine";
import { DEFAULT_GAME_CONFIG } from "../../src/contracts/events";
import { createGame } from "../../src/game";
import { initialChain, scoreMove } from "../../src/game/scoring";

function setup() {
  const world = createWorld(DEFAULT_GAME_CONFIG);
  const context = { currentTime: 1, baseLatency: 0, outputLatency: 0 };
  const clock = new Transport(context, TRACKS[0]!);
  clock.start(1);
  const game = createGame(world, clock);
  game.start();
  const safe = (at = 1) => game.act({ type: "reveal", cell: world.nextSafeMove(), at });
  const beat = (bar: number) =>
    game.beat({ bar, beat: bar * 4, beatInBar: 0, audioTime: clock.timeAt(bar * 4) });
  return { ...game, world, clock, context, safe, beat };
}
describe("score", () => {
  it.each([
    ["off", false, 1, 10],
    ["good", false, 3, 30],
    ["perfect", true, 1, 95],
    ["good", false, 12, 150],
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
    expect(move.points).toBe(260);
    expect(move.chain.multiplier).toBe(2);
  });
  it.each([
    [-91, 10],
    [-90, 20],
    [-46, 20],
    [-45, 30],
    [45, 30],
    [46, 20],
    [90, 20],
    [91, 10],
  ])("uses action time at %i ms", (ms, points) => {
    const { safe, state, context } = setup();
    context.currentTime = 45;
    safe(1 + ms / 1000);
    expect(state.score).toBe(points + 5 * (state.cellsRevealed - 1));
  });
});
it("breaks on a miss, ignores flags and noops", () => {
  const { safe, act, state, world } = setup();
  safe();
  const cell = world.nextSafeMove();
  act({ type: "flag", cell, at: 1.2 });
  safe(1.2);
  expect(state.chain.combo).toBe(1);
  act({ type: "flag", cell, at: 1.2 });
  safe(1.2);
  expect(state.chain.combo).toBe(0);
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
it("starts the Hard danger line on the first playing beat without a mid-bar jump", () => {
  const { setMode, state, beat } = setup();
  setMode("hard");
  const start = state.playerY - state.line;
  beat(37);
  expect(state.lives).toBe(3);
  expect(state.playerY - state.line).toBe(start);
  beat(38);
  expect(state.lives).toBe(3);
  expect(state.playerY - state.line).toBe(start - 1);
});
it("switches modes without changing the world and counts elapsed Hard bars", () => {
  const { setMode, safe, state, beat } = setup();
  setMode("soft");
  safe();
  expect(state.score).toBe(10 + 5 * (state.cellsRevealed - 1));
  expect(state.chain.combo).toBe(0);
  beat(10);
  setMode("medium");
  safe();
  expect(state.chain.combo).toBe(1);
  setMode("hard");
  beat(15);
  expect(state.playerY - state.line).toBe(1);
  beat(16);
  expect(state.lives).toBe(2);
  setMode("medium");
  beat(50);
  expect(state.lives).toBe(2);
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
