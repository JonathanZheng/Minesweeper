/**
 * Renderer and feel contracts.
 */

import type { Cell } from "./board";

export interface Viewport {
  /** World cell at the centre of the screen, fractional. */
  centre: { x: number; y: number };
  /** Screen pixels per cell. */
  cellSize: number;
}

export interface BoardRenderer {
  mount(parent: HTMLElement): Promise<void>;
  /** Cell under a client pixel position, or null outside the canvas. */
  pickCell(clientX: number, clientY: number): Cell | null;
  setViewport(viewport: Viewport): void;
  readonly viewport: Viewport;
  /** Ask the renderer to refresh these cells on the next frame. */
  markDirty(cells: Cell[]): void;
  setCursor(cell: Cell | null): void;
  /** Smoothly follow a cell, used when the cursor nears the screen edge. */
  follow(cell: Cell): void;
  dispose(): void;
}

/** Shake request. Strength is in cell units so it scales with zoom. */
export interface ShakeRequest {
  strength: number;
  durationMs: number;
  /** Direction bias in radians, or undefined for omnidirectional. */
  angle?: number;
}

export interface FeelLayer {
  /** Fired on every beat, strength 0 to 1. */
  pulse(strength: number): void;
  shake(request: ShakeRequest): void;
  flash(color: string, durationMs: number): void;
  setReducedMotion(reduced: boolean): void;
}

/** Temporary CSS pixel translation, independent of logical camera position. */
export interface FeelView {
  readonly viewport: Viewport;
  setShakeOffset(x: number, y: number): void;
}
