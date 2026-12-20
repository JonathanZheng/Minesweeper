import type { BeatMode } from "../contracts/events";

export const beatModeLabels = {
  soft: "Easy",
  medium: "Medium",
  hard: "Hard",
} as const satisfies Record<BeatMode, string>;
