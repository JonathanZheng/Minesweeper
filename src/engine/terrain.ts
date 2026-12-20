import type { Cell } from "../contracts/board";
import { cellKey, neighbours } from "./coordinates";

export const UNDECIDED = 0;
export const SAFE = 1;
export const MINE = 2;

// A finite cluster smaller than the eight-cell ring around a single cell
// cannot enclose an eight-connected region of safe cells.
const MAX_MINE_CLUSTER = 6;

export function seededFraction(seed: number, { x, y }: Cell): number {
  let value = (seed | 0) ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77);
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b);
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000;
}

/** Keep mine groups small and prevent new groups from joining into walls. */
export function canCommitMines(cells: readonly Cell[], isMine: (cell: Cell) => boolean): boolean {
  if (cells.length > MAX_MINE_CLUSTER) return false;
  const connected = [...cells];
  const seen = new Set(cells.map(cellKey));
  for (const cell of connected) {
    for (const neighbour of neighbours(cell)) {
      if (!isMine(neighbour)) continue;
      const key = cellKey(neighbour);
      if (seen.has(key)) continue;
      seen.add(key);
      if (seen.size > MAX_MINE_CLUSTER) return false;
      connected.push(neighbour);
    }
  }
  return true;
}
