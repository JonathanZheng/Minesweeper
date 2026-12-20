import type { BoardDifficulty } from "../contracts/board";

export const boardDifficultyLabels = {
  relaxed: "Relaxed", standard: "Standard", tricky: "Tricky",
} as const satisfies Record<BoardDifficulty, string>;

export const boardDifficultyPresets = {
  relaxed: { density: 0.12, clusterLimit: 6, cascadeRadius: 8, mixedClues: false },
  standard: { density: 0.18, clusterLimit: 6, cascadeRadius: 8, mixedClues: false },
  tricky: { density: 0.24, clusterLimit: 7, cascadeRadius: 5, mixedClues: true },
} as const satisfies Record<BoardDifficulty, {
  density: number; clusterLimit: number; cascadeRadius: number; mixedClues: boolean;
}>;
