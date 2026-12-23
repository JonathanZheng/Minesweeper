import type { BeatMode } from "../contracts/events";
import type { KeyBindings } from "../contracts/input";

export const beatModeLabels = {
  soft: "Easy",
  medium: "Medium",
  hard: "Hard",
} as const satisfies Record<BeatMode, string>;

export function keyName(code: string) {
  return code.replace(/^(Key|Digit)/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
}

function keyList(codes: readonly string[]) {
  const names = codes.map(keyName);
  return names.length < 2 ? (names[0] ?? "") : names.slice(0, -1).join(", ") + " or " + names.at(-1);
}

export function boardHelp(bindings: KeyBindings) {
  return (
    "Use the configured move keys to move, " +
    keyList(bindings.reveal) + " to reveal, " +
    keyList(bindings.flag) + " to flag, " +
    keyList(bindings.chord) + " to chord, " +
    keyList(bindings.nextFrontier) + " for the next safe cell, " +
    keyList(bindings.hint) + " for a hint, and " +
    keyList(bindings.pause) + " to pause."
  );
}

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

export function biomeAnnouncement(name: string) {
  return "Entered " + name;
}
