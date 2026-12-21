import { expect, it } from "vitest";
import { verify } from "../server/verify";
import { createGame } from "../src/game";
import { createWorld } from "../src/engine";
import { DEFAULT_GAME_CONFIG } from "../src/contracts/events";
import { recorder, type Replay } from "../src/replay";

function honest() {
  const replay: Replay = { seed: 12, mode: "medium", difficulty: "standard", track: "Bedrock", events: [] };
  const log = recorder(replay, 0);
  const timing = { grade: "perfect" as const, errorSeconds: 0 };
  const game = createGame(createWorld({ ...DEFAULT_GAME_CONFIG, seed: replay.seed, difficulty: replay.difficulty }),
    { grade: () => timing }, { ...DEFAULT_GAME_CONFIG, beatMode: replay.mode });
  game.start();
  const move = { at: 0.1, type: "reveal" as const, cell: { x: 0, y: 0 } };
  log.move(move, timing);
  game.act(move);
  let end = 1;
  while (game.state.seconds > 0) game.advance(end += 0.02);
  log.timeout(end);
  const { score, cellsRevealed, bestCombo, perfectCount } = game.state;
  return { ...replay, replay, score, cells: cellsRevealed, combo: bestCombo,
    perfect: perfectCount, duration: Math.floor(end) };
}

it("reproduces a recorded game and its idle bank drain in Node", () => {
  expect(verify(honest())).toBe(true);
});

it.each(["score", "cells", "combo", "perfect", "duration"] as const)("rejects changed %s", key => {
  const run = honest();
  run[key]++;
  expect(verify(run)).toBe(false);
});

it("rejects incomplete runs, altered timing and padded timeouts", () => {
  const run = honest();
  const timeout = run.events.pop()!;
  expect(verify(run)).toBe(false);
  timeout[0] += 5;
  run.duration += 5;
  run.events.push(timeout);
  expect(verify(run)).toBe(false);
  const altered = honest();
  altered.events[0] = [0.1, "reveal", 0, 0, { grade: "perfect", errorSeconds: 0.15 }];
  expect(verify(altered)).toBe(false);
});
