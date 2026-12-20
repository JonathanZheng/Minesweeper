import type { BeatMode } from "../contracts/events";

export const beatModeLabels = {
  soft: "Easy",
  medium: "Medium",
  hard: "Hard",
} as const satisfies Record<BeatMode, string>;

export function livesLabel(lives: number) {
  return lives + (lives === 1 ? " life left" : " lives left");
}

export function scoreLabel(score: number) {
  return "Score " + score.toLocaleString();
}

export function chainLabel(multiplier: number, combo: number) {
  return "Score multiplier " + multiplier + ", " + combo + " combo";
}

export function hudAnnouncement(score: number, lives: number, multiplier: number, combo: number) {
  const base = score + " points, " + lives + (lives === 1 ? " life" : " lives");
  return combo ? base + ", " + multiplier + " multiplier, " + combo + " combo" : base;
}
