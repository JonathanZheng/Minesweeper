import { tokens } from "./tokens";

export interface BoardLook {
  tileSize: number;
  gap: number;
  numberScale: number;
  fadeWidth: number;
}

export const defaultLook: BoardLook = {
  tileSize: 52,
  gap: tokens.tileGap,
  numberScale: 100,
  fadeWidth: 14,
};

export const lookRanges = {
  tileSize: [24, 96],
  gap: [0, 8],
  numberScale: [50, 150],
  fadeWidth: [0, 30],
} as const;

export function readLook(value: Partial<BoardLook> | undefined): BoardLook {
  const result = { ...defaultLook };
  for (const key of Object.keys(lookRanges) as (keyof BoardLook)[]) {
    const n = value?.[key];
    const [min, max] = lookRanges[key];
    if (typeof n === "number" && n >= min && n <= max) result[key] = n;
  }
  return result;
}
