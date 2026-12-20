import type { Cell, CellView } from "../contracts/board";
import { DEFAULT_BINDINGS, DEFAULT_KEYBOARD_TUNING } from "../contracts/input";
import type { InputAction, InputSource, KeyBindings, ViewAction } from "../contracts/input";
import { attachPointers } from "./pointer";

export interface InputOptions {
  board: HTMLElement;
  now(): number;
  view(cell: Cell): CellView;
  /** Supply the finite set of revealed numbers, or an indexed equivalent. */
  numbers(): Iterable<Cell>;
  /** Game checks eligibility, charges the cost and returns the destination. */
  hint(at: number): Cell | null;
  cursorClient(cell: Cell): { x: number; y: number };
  touchDefault?: "flag" | "reveal";
  disabled?(): boolean;
}

export function* neighbours({ x, y }: Cell) {
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      if (i || j) yield { x: x + i, y: y + j };
}

function frontier(options: InputOptions, from: Cell) {
  let best = Infinity;
  let target = from;
  for (const number of options.numbers()) {
    for (const cell of neighbours(number)) {
      const distance = (cell.x - from.x) ** 2 + (cell.y - from.y) ** 2;
      if (distance && distance < best && options.view(cell).kind === "hidden") {
        target = cell;
        best = distance;
      }
    }
  }
  return target;
}

function channel<T>() {
  const listeners = new Set<(value: T) => void>();
  return {
    subscribe(listener: (value: T) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit(value: T) { listeners.forEach(listener => listener(value)); },
    clear() { listeners.clear(); },
  };
}

const directions = {
  moveUp: [0, -1], moveDown: [0, 1], moveLeft: [-1, 0], moveRight: [1, 0],
} as const;
const ignored = 'input,textarea,select,button,[contenteditable]:not([contenteditable=false]),dialog,[role=dialog],[role=textbox],[data-settings],#settings';

export function createInput(options: InputOptions): InputSource {
  const { board, now } = options;
  const document = board.ownerDocument;
  const win = document.defaultView!;
  const controller = new AbortController();
  const { signal } = controller;
  const cursor = { cell: { x: 0, y: 0 }, active: false };
  const actions = channel<InputAction>();
  const views = channel<ViewAction>();
  let picker: Parameters<InputSource["setCellPicker"]>[0] = () => null;
  let bindings = DEFAULT_BINDINGS;
  let tuning = DEFAULT_KEYBOARD_TUNING;
  const held = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function blocked(event?: Event) {
    const target = event?.target as Element | undefined;
    return !!(options.disabled?.() || target?.closest?.(ignored) || document.activeElement?.closest(ignored));
  }

  function stamp(event: Event) {
    const audio = now();
    const age = performance.now() - event.timeStamp;
    return event.timeStamp > 0 && age > 0 ? Math.max(0, audio - age / 1000) : audio;
  }

  function resetKeys() {
    held.clear();
    clearTimeout(timer);
    timer = undefined;
  }

  const pressed = (name: keyof KeyBindings) => bindings[name].some(code => held.has(code));
  function move(dx: number, dy: number) {
    const step = pressed("leap") ? tuning.leapDistance : 1;
    cursor.cell = { x: cursor.cell.x + step * dx, y: cursor.cell.y + step * dy };
    cursor.active = true;
  }

  function repeat() {
    if (blocked()) return resetKeys();
    const dx = Number(pressed("moveRight")) - Number(pressed("moveLeft"));
    const dy = Number(pressed("moveDown")) - Number(pressed("moveUp"));
    if (dx || dy) move(dx, dy);
    timer = setTimeout(repeat, tuning.repeatIntervalMs);
  }

  const zoomKeys = new Map([
    ["Equal", 1.2], ["NumpadAdd", 1.2], ["Minus", 1 / 1.2], ["NumpadSubtract", 1 / 1.2],
    ["Home", 0], ["Digit0", 0], ["Numpad0", 0],
  ]);
  win.addEventListener("keydown", event => {
    if (blocked(event) || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const { code } = event;
    const key = (Object.keys(bindings) as (keyof KeyBindings)[]).find(k => bindings[k].includes(code));
    const factor = zoomKeys.get(code);
    if (!key && factor === undefined) return;
    event.preventDefault();
    if (event.repeat || held.has(code)) return;
    const at = stamp(event);
    held.add(code);
    cursor.active = true;
    if (!key) {
      const point = options.cursorClient(cursor.cell);
      const anchor = { at, anchorClientX: point.x, anchorClientY: point.y };
      views.emit(factor ? { ...anchor, type: "zoom", factor } : { ...anchor, type: "resetZoom" });
      return;
    }
    switch (key) {
      case "leap": return;
      case "hint": cursor.cell = options.hint(at) ?? cursor.cell; return;
      case "nextFrontier": cursor.cell = frontier(options, cursor.cell); return;
      case "restart": case "pause": actions.emit({ type: key, at }); return;
      case "reveal": case "flag": case "chord":
        actions.emit({ type: key, cell: cursor.cell, at });
        return;
      default: {
        const [dx, dy] = directions[key];
        move(dx, dy);
        timer ??= setTimeout(repeat, tuning.repeatDelayMs);
      }
    }
  }, { signal });

  win.addEventListener("keyup", event => {
    held.delete(event.code);
    if (!pressed("moveLeft") && !pressed("moveRight") && !pressed("moveUp") && !pressed("moveDown")) {
      clearTimeout(timer);
      timer = undefined;
    }
  }, { signal });

  const resetPointers = attachPointers(options, signal, blocked, stamp, views.emit, (type, event, at) => {
    const cell = picker(event.clientX, event.clientY);
    if (!cell) return;
    cursor.cell = cell;
    cursor.active = false;
    if (type) actions.emit({ type, cell, at });
  }, (event) => {
    const cell = picker(event.clientX, event.clientY);
    if (!cell) return false;
    const view = options.view(cell);
    if (view.kind !== "revealed" || !view.adjacentMines) return false;
    let count = 0;
    for (const neighbour of neighbours(cell)) {
      const { kind } = options.view(neighbour);
      if (kind === "flagged" || kind === "exploded") count++;
    }
    return count === view.adjacentMines;
  });

  function reset() { resetKeys(); resetPointers(); }
  win.addEventListener("blur", reset, { signal });
  win.addEventListener("focusin", event => { if (blocked(event)) reset(); }, { signal });
  document.addEventListener("visibilitychange", reset, { signal });
  return {
    cursor,
    onAction: actions.subscribe,
    onView: views.subscribe,
    setBindings(value) { resetKeys(); bindings = value; },
    setTuning(value) { resetKeys(); tuning = value; },
    setCellPicker(value) { picker = value; },
    dispose() {
      controller.abort();
      reset();
      actions.clear();
      views.clear();
    },
  };
}
