import { expect, it, vi } from "vitest";
import type { World } from "../../src/contracts/board";
import { DEFAULT_GAME_CONFIG } from "../../src/contracts/events";
import { createGame } from "../../src/game";
import { depthOf, trackBiome } from "../../src/biomes";

function stubWorld(opened: { x: number; y: number }[]): World {
  return {
    config: { seed: 1, density: 0.18 },
    origin: { x: 0, y: 0 },
    view: () => ({ kind: "revealed", adjacentMines: 0 }),
    reveal: () => ({ type: "safe", opened, cascade: false }),
    chord: () => [],
    toggleFlag: () => "noop",
    nextSafeMove: () => ({ x: 0, y: 0 }),
    drainDirty: () => [],
  };
}

it("tracks the deepest opened cell without changing scoring or time", () => {
  const far = { x: -20, y: 5 };
  const world = stubWorld([far]);
  const clock = { grade: (): { grade: "perfect"; errorSeconds: number } =>
    ({ grade: "perfect", errorSeconds: 0 }) };
  const game = createGame(world, clock, DEFAULT_GAME_CONFIG);
  game.start(0);
  expect(game.state.depth).toBe(1);
  expect(game.state.score).toBe(0);
  game.act({ type: "reveal", cell: { x: 0, y: 0 }, at: 0 });
  expect(game.state.depth).toBe(depthOf(far));
  expect(game.state.cellsRevealed).toBe(1);
  expect(game.state.score).toBe(15);
  expect(trackBiome().observe(game.state.depth).to.name).toBe("Abyss");
});

it("keeps the deepest depth after returning near the origin", () => {
  const base = stubWorld([]);
  const world: World = {
    ...base,
    reveal: vi.fn()
      .mockReturnValueOnce({ type: "safe", opened: [{ x: 10, y: 0 }], cascade: false })
      .mockReturnValue({ type: "safe", opened: [{ x: 0, y: 1 }], cascade: false }),
  };
  const game = createGame(world, { grade: () => ({ grade: "off" as const, errorSeconds: 1 }) });
  expect(vi.isMockFunction(world.reveal)).toBe(true);
  game.start();
  game.act({ type: "reveal", cell: { x: 10, y: 0 }, at: 0 });
  game.act({ type: "reveal", cell: { x: 0, y: 1 }, at: 0 });
  expect(game.state.depth).toBe(10);
});
