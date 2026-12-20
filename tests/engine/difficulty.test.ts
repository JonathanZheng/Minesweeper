import { expect, it } from "vitest";
import type { BoardDifficulty, Cell } from "../../src/contracts/board";
import { boardDifficultyPresets, createWorld } from "../../src/engine";
import { around, assessMove, key } from "./verify";

function score(difficulty: BoardDifficulty, seeds: number, moves: number) {
  const counts = { single: 0, subset: 0, enumeration: 0 };
  let choices = 0;
  for (let seed = 0; seed < seeds; seed++) {
    const world = createWorld({ seed, density: 0.18, difficulty });
    const frontier = new Map<string, Cell>();
    const radius = boardDifficultyPresets[difficulty].cascadeRadius;
    for (let y = -radius; y <= radius; y++) {
      for (let x = -radius; x <= radius; x++) {
        const cell = { x, y };
        if (world.view(cell).kind === "revealed") frontier.set(key(cell), cell);
      }
    }
    for (let move = 0; move < moves; move++) {
      for (const [id, clue] of frontier) {
        if (!around(clue).some(cell => world.view(cell).kind === "hidden")) frontier.delete(id);
      }
      const result = assessMove(world, frontier.values());
      counts[result.depth]++;
      choices += result.choices;
      const outcome = world.reveal(world.nextSafeMove());
      if (outcome.type !== "safe") throw new Error("Invalid scored hint");
      for (const cell of outcome.opened) frontier.set(key(cell), cell);
    }
  }
  const total = seeds * moves;
  const average = choices / total;
  const share = (n: number) => (100 * n / total).toFixed(2) + "%";
  return { difficulty, deepest: counts.enumeration ? "enumeration" : counts.subset ? "subset" : "single",
    single: share(counts.single), subset: share(counts.subset), enumeration: share(counts.enumeration),
    choices: average, score: (1 + (counts.subset + 2 * counts.enumeration) / total) / average };
}

it("orders boards by proof depth per available safe choice", () => {
  const rows = (["relaxed", "standard", "tricky"] as const).map(level => score(level, 8, 40));
  console.table(rows);
  expect(rows[0]!.score).toBeLessThan(rows[1]!.score);
  expect(rows[1]!.score).toBeLessThan(rows[2]!.score);
  expect(rows[2]!.deepest).toBe("enumeration");
}, 30_000);
