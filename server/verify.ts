import { TRACKS } from "../src/audio/tracks";
import { DEFAULT_GAME_CONFIG } from "../src/contracts/events";
import { createWorld } from "../src/engine";
import { createGame } from "../src/game";
import type { Replay } from "../src/replay";

type Submission = Pick<Replay, "track" | "difficulty" | "mode"> & {
  replay: Replay;
  score: number;
  cells: number;
  combo: number;
  perfect: number;
  duration: number;
};

const validMode = (mode: unknown) => mode === "soft" || mode === "medium" || mode === "hard";
const coordinate = (n: number) => Number.isSafeInteger(n) && Math.abs(n) <= 0x7fffffff;

// The database already checks daily seeds, board keys and replay size.
export function verify(run: Submission): boolean {
  if (!run?.replay) return false;
  const { seed, difficulty, mode, events, track } = run.replay;
  if (!Array.isArray(events) || !events.length || events.length > 50000) return false;
  const music = TRACKS.find(t => t.name === track);
  if (!music || track !== run.track || difficulty !== run.difficulty || !validMode(mode) ||
      !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return false;

  const period = 60 / music.bpm;
  let origin: number | undefined;
  const config = { ...DEFAULT_GAME_CONFIG, seed, difficulty, beatMode: mode };
  const world = createWorld(config);
  let timing: { grade: "perfect" | "good" | "off"; errorSeconds: number };
  const game = createGame(world, { grade: () => timing }, config);
  const state = game.state;
  game.start();
  let last = 0;
  for (const entry of events) {
    if (!Array.isArray(entry)) return false;
    const [at, action, x, y, result] = entry;
    if (!Number.isFinite(at) || at < last || at >= 86401) return false;
    // A mine penalty can empty the bank and synchronously record a timeout.
    if (state.phase === "over" && !(action === "timeout" && !state.seconds && at - last <= 0.25))
      return false;
    if (action === "timeout") {
      if (entry.length !== 2 || entry !== events.at(-1)) return false;
      // Bound frame delay so a fabricated idle gap cannot extend the run.
      if (state.phase === "playing") {
        game.advance(at - 0.25);
        if (!state.seconds) return false;
        game.advance(at);
      }
      if (state.seconds) return false;
    } else {
      game.advance(at);
      if (state.phase !== "playing") return false;
      switch (action) {
        case "beat":
          if (entry.length !== 5 || ![x, y, result].every(Number.isSafeInteger)) return false;
          break; // Beats only notify visual and audio listeners.
        case "mode":
          if (entry.length !== 3 || !validMode(x)) return false;
          game.setMode(x);
          break;
        case "hint":
          if (entry.length !== 2) return false;
          game.hint();
          break;
        case "reveal":
        case "flag":
        case "chord": {
          if (entry.length !== 5 || !coordinate(x) || !coordinate(y) || !result) return false;
          // Device latency shifts the grid. All moves must share one phase.
          const error = result.errorSeconds;
          if (!Number.isFinite(error) || Math.abs(error) > period / 2 + 1e-8) return false;
          origin ??= at - error;
          const beats = (at - error - origin) / period;
          if (Math.abs(beats - Math.round(beats)) > 1e-7) return false;
          const grade = Math.abs(error) <= 0.045 ? "perfect" : Math.abs(error) <= 0.09 ? "good" : "off";
          if (result.grade !== grade) return false;
          timing = { grade, errorSeconds: error };
          game.act({ type: action, at, cell: { x, y } });
          break;
        }
        default: return false;
      }
    }
    last = at;
  }
  return state.phase === "over" && state.mode === run.mode && state.score === run.score &&
    state.cellsRevealed === run.cells && state.bestCombo === run.combo &&
    state.perfectCount === run.perfect && Math.floor(last) === run.duration;
}
