/**
 * Input contracts. Keyboard play must be as fast and as capable as mouse play.
 * Every action is timestamped on the audio clock at the moment the DOM event
 * fired, not when the frame processes it, so beat grading is not frame bound.
 */

import type { Cell } from "./board";

export type InputAction =
  | { type: "reveal"; cell: Cell; at: number }
  | { type: "flag"; cell: Cell; at: number }
  | { type: "chord"; cell: Cell; at: number }
  | { type: "pause"; at: number }
  | { type: "restart"; at: number };

/** Cursor is first class so keyboard and gamepad users have a visible target. */
export interface CursorState {
  cell: Cell;
  /** True when the last input came from the keyboard, so the cursor should be shown. */
  active: boolean;
}

export interface KeyBindings {
  moveUp: string[];
  moveDown: string[];
  moveLeft: string[];
  moveRight: string[];
  /** Hold with a direction to jump several cells. */
  leap: string[];
  reveal: string[];
  flag: string[];
  chord: string[];
  /**
   * Jump to the nearest hidden cell next to revealed numbers.
   * Prevent default for Tab during keyboard play on the board.
   * Leave Shift+Tab and Tab with an inactive cursor to the browser.
   */
  nextFrontier: string[];
  /** Jump the cursor to the cell the solver proves safe. Costs score, see GameConfig.hintCost. */
  hint: string[];
  pause: string[];
  restart: string[];
}

/**
 * Default bindings. Both hands layouts must work without reaching:
 * right hand: arrows or IJKL move, Space or Enter reveal, F flag, C chord.
 * left hand: WASD moves (D moves right), Space reveal, Q or E flag, R chord, Shift leaps.
 */
export const DEFAULT_BINDINGS: KeyBindings = {
  moveUp: ["ArrowUp", "KeyW", "KeyI"],
  moveDown: ["ArrowDown", "KeyS", "KeyK"],
  moveLeft: ["ArrowLeft", "KeyA", "KeyJ"],
  moveRight: ["ArrowRight", "KeyD", "KeyL"],
  leap: ["ShiftLeft", "ShiftRight"],
  reveal: ["Space", "Enter"],
  flag: ["KeyF", "KeyE", "KeyQ"],
  chord: ["KeyC", "KeyR"],
  nextFrontier: ["Tab"],
  hint: ["KeyH"],
  pause: ["Escape", "KeyP"],
  restart: ["KeyN"],
};

export interface KeyboardTuning {
  /** Delay before key repeat starts, milliseconds. */
  repeatDelayMs: number;
  /** Interval between repeated moves, milliseconds. */
  repeatIntervalMs: number;
  /** Cells moved per leap step. */
  leapDistance: number;
}

export const DEFAULT_KEYBOARD_TUNING: KeyboardTuning = {
  repeatDelayMs: 140,
  repeatIntervalMs: 28,
  leapDistance: 4,
};

export type ViewAction = (
  | { type: "pan"; dxPx: number; dyPx: number }
  | { type: "zoom"; factor: number; anchorClientX: number; anchorClientY: number }
  | { type: "resetZoom"; anchorClientX: number; anchorClientY: number }
) & { at: number };

export interface InputSource {
  onView(listener: (action: ViewAction) => void): () => void;
  readonly cursor: CursorState;
  onAction(listener: (action: InputAction) => void): () => void;
  setBindings(bindings: KeyBindings): void;
  setTuning(tuning: KeyboardTuning): void;
  /** Tell the input layer where the viewport is so mouse picking works under pan and zoom. */
  setCellPicker(picker: (clientX: number, clientY: number) => Cell | null): void;
  dispose(): void;
}
