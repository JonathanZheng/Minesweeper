import type { WorldConfig } from "../contracts/board";

function hash(seed: number, x: number, y: number): number {
  let value = (seed | 0) ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77);
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0;
}

/** A seeded terrain with an endless sequence of deductively connected rooms. */
export function createTerrain({ seed, density }: WorldConfig): (x: number, y: number) => boolean {
  const orientation = hash(seed, 0, 0) % 4;
  return (x, y) => {
    // Rotate or reflect the passage with the seed. It crosses the origin.
    const along = orientation < 2 ? x : y;
    const across = orientation < 2 ? y : x;
    const position = orientation % 2 === 0 ? along : -along;
    if (Math.abs(across) <= 4) {
      const room = Math.floor(position / 24);
      const gate = room * 24 + 9 + hash(seed, room, 17) % 6;
      if (position !== gate) return false;
      const doorway = hash(seed, room, 29) % 3 - 1;
      return across !== doorway;
    }
    return hash(seed, x, y) / 0x100000000 < density;
  };
}
