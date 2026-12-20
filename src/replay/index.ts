import type { BeatTick, TimingResult } from "../contracts/audio";
import type { BoardDifficulty, Cell } from "../contracts/board";
import type { BeatMode } from "../contracts/events";
import type { InputAction } from "../contracts/input";

type Move = Extract<InputAction, { cell: Cell }>;
type Entry =
  | [number, Move["type"], number, number, TimingResult]
  | [number, "beat", number, number, number]
  | [number, "mode", BeatMode]
  | [number, "hint" | "timeout"];

export interface Replay {
  seed: number;
  difficulty: BoardDifficulty;
  track: string;
  mode: BeatMode;
  events: Entry[];
}

export function recorder(log: Replay, start: number) {
  return {
    move(a: Move, timing: TimingResult) {
      log.events.push([a.at - start, a.type, a.cell.x, a.cell.y, timing]);
    },
    beat(now: number, tick: BeatTick) {
      log.events.push([now - start, "beat", tick.beat, tick.bar, tick.beatInBar]);
    },
    mode(now: number, mode: BeatMode) {
      log.events.push([now - start, "mode", mode]);
    },
    timeout(now: number) {
      log.events.push([now - start, "timeout"]);
    },
    hint(now: number) {
      log.events.push([now - start, "hint"]);
    },
  };
}

interface Target {
  advance(at: number): void;
  act(move: Move): void;
  beat(tick: BeatTick): void;
  setMode(mode: BeatMode): void;
  hint(): unknown;
}

export function playback(log: Replay, follow: (cell: Cell) => void) {
  let index = 0;
  let timing: TimingResult;
  return {
    // Game grades synchronously during act. Keep the original latency calibration.
    grade: () => timing,
    advance(now: number, start: number, game: Target) {
      const before = index;
      while (index < log.events.length && log.events[index]![0] <= now - start) {
        const entry = log.events[index++]!;
        const at = start + entry[0];
        game.advance(at);
        switch (entry[1]) {
          case "timeout":
            // The final advance drains the idle gap after the last beat.
            break;
          case "beat":
            game.beat({ audioTime: at, beat: entry[2], bar: entry[3], beatInBar: entry[4] });
            break;
          case "mode":
            game.setMode(entry[2]);
            break;
          case "hint":
            game.hint();
            break;
          default: {
            const cell = { x: entry[2], y: entry[3] };
            timing = entry[4];
            follow(cell);
            game.act({ at, type: entry[1], cell });
          }
        }
      }
      return before !== index;
    },
  };
}

const key = "replays.v1";
export function saveReplay(log: Replay, storage?: Pick<Storage, "getItem" | "setItem">) {
  try {
    storage ??= localStorage;
    const fresh = JSON.stringify(log);
    if (fresh.length + 2 > 262144) return;
    let previous: unknown;
    try {
      previous = JSON.parse(storage.getItem(key) ?? "[]");
    } catch {
      previous = [];
    }
    const recent = Array.isArray(previous) ? previous.slice(0, 4) : [];
    let value = JSON.stringify([log, ...recent]);
    while (value.length > 262144) {
      recent.pop();
      value = JSON.stringify([log, ...recent]);
    }
    storage.setItem(key, value);
  } catch {
    // Private browsing and exhausted quotas still allow instant replay.
  }
}
