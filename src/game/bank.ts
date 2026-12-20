export const START_BANK_SECONDS = 30;
export const REVEAL_SECONDS = 0.8;
export const CHORD_SECONDS = 1.2;
export const PER_EXTRA_CELL_SECONDS = 0.08;
export const MINE_PENALTY_SECONDS = 8;
export const ON_BEAT_SECONDS = 0.2;
export const MAX_BANK_SECONDS = 45;
export const DRAIN_GROWTH_PER_MINUTE = 0.15;
export const HARD_DRAIN_FACTOR = 1.35;

// The mean rate integrates the linear curve exactly, even across dropped frames.
export function drain(elapsed: number, delta: number, hard: boolean) {
  const rate = 1 + (elapsed + delta / 2) * DRAIN_GROWTH_PER_MINUTE / 60;
  return delta * rate * (hard ? HARD_DRAIN_FACTOR : 1);
}
