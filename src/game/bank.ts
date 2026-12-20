export const START_BANK_SECONDS = 60;
export const REVEAL_SECONDS = 1.5;
export const CHORD_SECONDS = 2;
export const PER_EXTRA_CELL_SECONDS = 0.15;
export const CORRECT_FLAG_SECONDS = 0.75;
export const MINE_PENALTY_SECONDS = 10;
export const WRONG_FLAG_PENALTY_SECONDS = 3;
export const ON_BEAT_SECONDS = 0.25;
export const MAX_BANK_SECONDS = 90;
export const DRAIN_GROWTH_PER_MINUTE = 0.1;
export const HARD_DRAIN_FACTOR = 1.35;

// The mean rate integrates the linear curve exactly, even across dropped frames.
export function drain(elapsed: number, delta: number, hard: boolean) {
  const rate = 1 + (elapsed + delta / 2) * DRAIN_GROWTH_PER_MINUTE / 60;
  return delta * rate * (hard ? HARD_DRAIN_FACTOR : 1);
}
