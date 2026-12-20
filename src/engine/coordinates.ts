import type { Cell } from "../contracts/board";

export function cellKey({ x, y }: Cell): string {
  return `${x},${y}`;
}

export function neighbours({ x, y }: Cell): Cell[] {
  return [
    { x: x - 1, y: y - 1 }, { x, y: y - 1 }, { x: x + 1, y: y - 1 },
    { x: x - 1, y }, { x: x + 1, y },
    { x: x - 1, y: y + 1 }, { x, y: y + 1 }, { x: x + 1, y: y + 1 },
  ];
}
