import { CHUNK_SIZE, type Cell } from "../contracts/board";
import type { Viewport } from "../contracts/render";

import { defaultLook } from "../ui/boardLook";

export const BASE_SIZE = defaultLook.tileSize;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.5;

export function clampSize(size: number, base = BASE_SIZE) {
  return Math.max(base * MIN_ZOOM, Math.min(base * MAX_ZOOM, size));
}

// Screen offsets are relative to the canvas centre. Integer world points are tile centres.
export function zoomAt(view: Viewport, offset: Cell, zoom: number, base = BASE_SIZE): Viewport {
  const cellSize = clampSize(base * zoom, base);
  const shift = 1 / view.cellSize - 1 / cellSize;
  return { cellSize, centre: {
    x: view.centre.x + offset.x * shift,
    y: view.centre.y + offset.y * shift,
  }};
}

export function pick(view: Viewport, rect: DOMRectReadOnly, x: number, y: number,
  width = rect.width, height = rect.height): Cell | null {
  const u = (x - rect.left) / rect.width;
  const v = (y - rect.top) / rect.height;
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return null;
  return {
    x: Math.floor(view.centre.x + (u - 0.5) * width / view.cellSize + 0.5),
    y: Math.floor(view.centre.y + (v - 0.5) * height / view.cellSize + 0.5),
  };
}

export function visible(view: Viewport, width: number, height: number) {
  const dx = width / (2 * view.cellSize);
  const dy = height / (2 * view.cellSize);
  return {
    left: Math.floor((view.centre.x + 0.5 - dx) / CHUNK_SIZE),
    right: Math.ceil((view.centre.x + 0.5 + dx) / CHUNK_SIZE),
    top: Math.floor((view.centre.y + 0.5 - dy) / CHUNK_SIZE),
    bottom: Math.ceil((view.centre.y + 0.5 + dy) / CHUNK_SIZE),
  };
}
