import { expect, it } from "vitest";
import { createWorld } from "../src/engine";
import { createGame } from "../src/game";
import { START_BANK_SECONDS } from "../src/game/bank";
import { DEFAULT_GAME_CONFIG } from "../src/contracts/events";
import { playback, recorder, saveReplay, type Replay } from "../src/replay";

it("reproduces a completed run after serialization and a late frame", () => {
  const log: Replay = { seed: 42, mode: "medium", difficulty: "tricky", track: "test", events: [] };
  const config = { ...DEFAULT_GAME_CONFIG, seed: log.seed, beatMode: log.mode, difficulty: log.difficulty };
  const world = createWorld(config);
  const grade = () => ({ grade: "perfect" as const, errorSeconds: 0 });
  const game = createGame(world, { grade }, config);
  const record = recorder(log, 10);
  game.start(10);
  for (let i = 0; i < 8; i++) {
    const action = { type: "reveal" as const, at: 11 + i, cell: world.nextSafeMove() };
    record.move(action, grade());
    game.act(action);
  }
  const flag = { type: "flag" as const, at: 19, cell: { x: 30, y: 30 } };
  record.move(flag, grade());
  game.act(flag);
  record.mode(20, "hard");
  game.advance(20);
  game.setMode("hard");
  const first = { audioTime: 20, beat: 0, bar: 0, beatInBar: 0 };
  record.beat(20, first);
  game.beat(first);
  const tick = { audioTime: 21, beat: 80, bar: 20, beatInBar: 0 };
  record.beat(21, tick);
  game.beat(tick);
  game.bus.on("gameOver", () => record.timeout(110));
  game.advance(110);
  expect(game.state.phase).toBe("over");
  expect(game.state.score).toBeGreaterThan(0);

  const copy = createWorld(config);
  const player = playback(JSON.parse(JSON.stringify(log)), () => {});
  const replay = createGame(copy, player, config);
  replay.start(100);
  expect(player.advance(100, 100, replay)).toBe(false);
  player.advance(112, 100, replay);
  player.advance(200, 100, replay);
  expect(replay.state).toEqual(game.state);
  const snapshot = (board: typeof world) => Array.from({ length: 6561 }, (_, i) =>
    board.view({ x: i % 81 - 40, y: Math.floor(i / 81) - 40 }));
  expect(snapshot(copy)).toEqual(snapshot(world));
});

it("ends an idle replay on the recorded timeout with all lives left", () => {
  const log: Replay = { seed: 42, mode: "medium", difficulty: "standard", track: "test", events: [] };
  recorder(log, 10).timeout(10 + START_BANK_SECONDS);
  const player = playback(log, () => {});
  const game = createGame(createWorld(DEFAULT_GAME_CONFIG), player);
  game.start(100);
  player.advance(100 + START_BANK_SECONDS - 1, 100, game);
  expect(game.state).toMatchObject({ phase: "playing", seconds: START_BANK_SECONDS });
  player.advance(100 + START_BANK_SECONDS, 100, game);
  expect(game.state).toMatchObject({ phase: "over", seconds: 0, lives: 3 });
});

it("keeps five newest logs and evicts older runs to fit the cap", () => {
  let value = "broken";
  const storage = { getItem: () => value, setItem: (_: string, data: string) => { value = data; } };
  const log: Replay = { seed: 0, mode: "soft", difficulty: "standard", track: "test", events: [] };
  for (let seed = 0; seed < 6; seed++) saveReplay({ ...log, seed }, storage);
  expect(JSON.parse(value).map((run: Replay) => run.seed)).toEqual([5, 4, 3, 2, 1]);
  log.track = "a".repeat(150000);
  saveReplay(log, storage);
  saveReplay(log, storage);
  expect(JSON.parse(value)).toHaveLength(1);
});
