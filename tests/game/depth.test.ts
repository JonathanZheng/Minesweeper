import { expect, it, vi } from "vitest";
import type { World } from "../../src/contracts/board";
import { DEFAULT_GAME_CONFIG } from "../../src/contracts/events";
import { createWorld } from "../../src/engine";
import { createGame } from "../../src/game";
import { biomeForDepth, depthOf, trackBiome } from "../../src/biomes";

function stubWorld(initial: { x: number; y: number }[], opened: { x: number; y: number }[] = []): World {
  const revealed = new Set(initial.map(cell => cell.x + "," + cell.y));
  const view = (cell: { x: number; y: number }) =>
    revealed.has(cell.x + "," + cell.y)
      ? { kind: "revealed" as const, adjacentMines: 0 }
      : { kind: "hidden" as const };
  return {
    config: { seed: 1, density: 0.18 },
    origin: { x: 0, y: 0 },
    view,
    reveal: () => ({ type: "safe", opened, cascade: false }),
    chord: () => [],
    toggleFlag: () => "noop",
    nextSafeMove: () => ({ x: 0, y: 0 }),
    drainDirty: () => [],
  };
}

const perfect = { grade: (): { grade: "perfect"; errorSeconds: number } =>
  ({ grade: "perfect", errorSeconds: 0 }) };

it("starts at the depth of the initial opening", () => {
  const initial = Array.from({ length: 7 }, (_, x) => ({ x, y: 0 }));
  const world = stubWorld(initial);
  const game = createGame(world, perfect, DEFAULT_GAME_CONFIG);
  expect(game.state.depth).toBe(6);
  expect(biomeForDepth(game.state.depth).id).toBe("topsoil");
});

it("counts the real engine opening and starts every preset in Topsoil", () => {
  for (const difficulty of ["relaxed", "standard", "tricky"] as const) {
    for (let seed = 1; seed <= 40; seed++) {
      const world = createWorld({ ...DEFAULT_GAME_CONFIG, difficulty, seed });
      let deepest = 0;
      for (let y = -10; y <= 10; y++) {
        for (let x = -10; x <= 10; x++) {
          const kind = world.view({ x, y }).kind;
          if (kind === "revealed" || kind === "exploded") {
            deepest = Math.max(deepest, depthOf({ x, y }, world.origin));
          }
        }
      }
      const game = createGame(world, perfect, DEFAULT_GAME_CONFIG);
      expect(game.state.depth, difficulty + " seed " + seed).toBe(deepest);
      expect(deepest, difficulty + " seed " + seed).toBeGreaterThanOrEqual(3);
      expect(biomeForDepth(game.state.depth).id, difficulty + " seed " + seed).toBe("topsoil");
    }
  }
});

it("tracks the deepest opened cell without changing scoring or time", () => {
  const far = { x: -20, y: 5 };
  const world = stubWorld([], [far]);
  const game = createGame(world, perfect, DEFAULT_GAME_CONFIG);
  game.start(0);
  expect(game.state.depth).toBe(0);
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
