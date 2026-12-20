/**
 * Typed event bus connecting engine, audio, rendering and juice. Producers emit
 * facts, consumers react. Nothing reads another module's internals.
 */

import type { Cell } from "./board";
import type { BeatTick, SectionName, TimingResult } from "./audio";

export type BeatMode = "soft" | "medium" | "hard";

export interface GameConfig {
  seed: number;
  density: number;
  startingLives: number;
  /**
   * soft: audio and visuals follow the beat, timing never affects play.
   * medium: on beat reveals build a combo multiplier.
   * hard: medium plus a danger line that advances on the bar.
   * All three modes ship and are switchable at runtime so they can be compared.
   */
  beatMode: BeatMode;
  /** Score cost of using the hint key. */
  hintCost: number;
  /** Integration resolves the user setting and prefers-reduced-motion before play. */
  reducedMotion: boolean;
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  seed: 1,
  density: 0.18,
  startingLives: 3,
  beatMode: "medium",
  hintCost: 250,
  reducedMotion: false,
};

export type GameEvent =
  | { type: "reveal"; cell: Cell; adjacentMines: number; opened: number; cascade: boolean; timing: TimingResult }
  | { type: "flag"; cell: Cell; placed: boolean }
  | { type: "chord"; cell: Cell; opened: number; timing: TimingResult }
  | { type: "mineHit"; cell: Cell; livesLeft: number }
  | { type: "comboChanged"; combo: number; multiplier: number; broke: boolean }
  | { type: "scoreChanged"; score: number; delta: number }
  | { type: "hintUsed"; cell: Cell; cost: number }
  | { type: "dangerAdvanced"; line: number; distanceToPlayer: number }
  | { type: "beat"; tick: BeatTick }
  | { type: "section"; name: SectionName }
  | { type: "gameOver"; score: number; cellsRevealed: number; bestCombo: number }
  | { type: "paused"; paused: boolean };

export type GameEventType = GameEvent["type"];

export interface EventBus {
  emit(event: GameEvent): void;
  on<T extends GameEventType>(type: T, listener: (event: Extract<GameEvent, { type: T }>) => void): () => void;
  onAny(listener: (event: GameEvent) => void): () => void;
}

export function createEventBus(): EventBus {
  const typed = new Map<GameEventType, Set<(event: GameEvent) => void>>();
  const any = new Set<(event: GameEvent) => void>();
  return {
    emit(event) {
      typed.get(event.type)?.forEach((fn) => fn(event));
      any.forEach((fn) => fn(event));
    },
    on(type, listener) {
      const set = typed.get(type) ?? new Set();
      set.add(listener as (event: GameEvent) => void);
      typed.set(type, set);
      return () => set.delete(listener as (event: GameEvent) => void);
    },
    onAny(listener) {
      any.add(listener);
      return () => any.delete(listener);
    },
  };
}
