import { trace, tracing } from "../trace";
import type { Cell, CellView } from "../contracts/board";
import { DEFAULT_BINDINGS, DEFAULT_KEYBOARD_TUNING } from "../contracts/input";
import type { InputAction, InputSource, KeyBindings, ViewAction } from "../contracts/input";
import { createActionMenu } from "./menu";
import { attachPointers } from "./pointer";

export interface InputOptions {
  board: HTMLElement;
  now(): number;
  view(cell: Cell): CellView;
  easyDig?: boolean;
  easyFlag?: boolean;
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

// Visit each square perimeter once, starting at its cardinal points.
function* ring({ x, y }: Cell, radius: number): Generator<Cell> {
  for (let offset = 0; offset < radius; offset++) {
    yield { x: x + radius, y: y + offset };
    yield { x: x - offset, y: y + radius };
    yield { x: x - radius, y: y - offset };
    yield { x: x + offset, y: y - radius };
    const remaining = radius - offset;
    yield { x: x + radius, y: y - remaining };
    yield { x: x + remaining, y: y + radius };
    yield { x: x - radius, y: y + remaining };
    yield { x: x - remaining, y: y - radius };
  }
}

function frontier(options: InputOptions, from: Cell) {
  // Bound work even if the cursor is in unexplored infinite space.
  for (let radius = 1; radius <= 32; radius++) {
    for (const cell of ring(from, radius)) {
      if (options.view(cell).kind !== "hidden") continue;
      for (const neighbour of neighbours(cell)) {
        const view = options.view(neighbour);
        if (view.kind === "revealed" && view.adjacentMines > 0) return cell;
      }
    }
  }
  return from;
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
const focusBlockers = [
  'input:not([type])', 'input[type=text]', 'input[type=email]', 'input[type=number]',
  'input[type=password]', 'input[type=tel]', 'input[type=url]', 'input[type=search]',
  'textarea', 'select', '[contenteditable]:not([contenteditable=false])',
  'dialog', '[role=dialog]', '[role=textbox]',
].join(",");
const ignored = focusBlockers + ',[data-settings],#settings';

export function createInput(options: InputOptions): InputSource {
  const { board, now } = options;
  const document = board.ownerDocument;
  const win = document.defaultView!;
  const controller = new AbortController();
  const { signal } = controller;
  const cursor = { cell: { x: 0, y: 0 }, active: false };
  const actions = channel<InputAction>();
  if (tracing) actions.subscribe(action => trace("emit", "cell" in action ? `${action.type} cell=${action.cell.x},${action.cell.y}` : action.type));
  const views = channel<ViewAction>();
  let picker: Parameters<InputSource["setCellPicker"]>[0] = () => null;
  let bindings = DEFAULT_BINDINGS;
  let tuning = DEFAULT_KEYBOARD_TUNING;
  const held = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let menuCell: Cell | null = null;
  let keyboardMenu = false;
  const menu = createActionMenu({
    document,
    window: win,
    board,
    choose(choice, event) {
      const cell = menuCell;
      menuCell = null;
      if (!cell) return;
      const at = stamp(event);
      if (choice === "hint") {
        cursor.cell = options.hint(at) ?? cell;
        cursor.active = keyboardMenu;
        return;
      }
      cursor.cell = cell;
      cursor.active = keyboardMenu;
      actions.emit({ type: choice, cell, at });
    },
  });

  function blockedBy(reason: string, event?: Event) {
    if (tracing) trace("blocked", `${event?.type ?? "held input"} reason=${reason}`);
    return true;
  }

  function blocked(event?: Event) {
    const target = event?.target as Element | undefined;
    if (menu.isOpen) return blockedBy("menu open", event);
    if (options.disabled?.()) return blockedBy("input disabled", event);
    if (target?.closest?.(ignored)) return blockedBy("ignored target", event);
    const active = document.activeElement;
    if (active?.closest(focusBlockers)) {
      // Native mouse focus transfers after pointerdown. Keep modal controls protected.
      if (event?.type !== "pointerdown" || !("pointerType" in event) || event.pointerType !== "mouse" ||
          active.closest('dialog,[role=dialog],[data-settings],#settings')) return blockedBy("focused control", event);
      board.focus({ preventScroll: true });
    }
    // A focused HUD button receives all keyboard events. Preserve native activation.
    if (!target?.closest?.("button")) return false;
    if (event && "code" in event && event.code !== "Space" && event.code !== "Enter") return false;
    return blockedBy("button", event);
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
    if (menu.isOpen) {
      if (event.key === "Escape" || event.code === "Escape") {
        event.preventDefault();
        menu.close();
      }
      return;
    }
    if (blocked(event) || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const { code } = event;
    if (code === "ContextMenu" || event.key === "ContextMenu" || (code === "F10" && event.shiftKey)) {
      event.preventDefault();
      if (event.repeat) return;
      cursor.active = true;
      menuCell = cursor.cell;
      keyboardMenu = true;
      menu.openAt(options.cursorClient(cursor.cell));
      return;
    }
    if (code === "Tab" && (!cursor.active || event.shiftKey)) return;
    const key = (Object.keys(bindings) as (keyof KeyBindings)[]).find(k => bindings[k].includes(code));
    const factor = zoomKeys.get(code);
    if (!key && factor === undefined) return;
    event.preventDefault();
    if (event.repeat || held.has(code)) return;
    const at = stamp(event);
    held.add(code);
    if (key === "leap") return;
    if (key === "pause") resetKeys();
    cursor.active = key !== "pause";
    if (!key) {
      const point = options.cursorClient(cursor.cell);
      const anchor = { at, anchorClientX: point.x, anchorClientY: point.y };
      views.emit(factor ? { ...anchor, type: "zoom", factor } : { ...anchor, type: "resetZoom" });
      return;
    }
    switch (key) {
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

  const resetPointers = attachPointers(options, signal, blocked, stamp, views.emit,
    event => picker(event.clientX, event.clientY), (type, cell, at) => {
    if (!cell) return;
    cursor.cell = cell;
    cursor.active = false;
    if (type === "easyFlag") {
      for (const neighbour of neighbours(cell))
        if (options.view(neighbour).kind === "hidden") actions.emit({ type: "flag", cell: neighbour, at });
      return;
    }
    if (type) actions.emit({ type, cell, at });
  }, (cell) => {
    const view = options.view(cell);
    if (view.kind !== "revealed" || !view.adjacentMines) return false;
    let count = 0;
    for (const neighbour of neighbours(cell)) {
      const { kind } = options.view(neighbour);
      if (kind === "flagged" || kind === "exploded") count++;
    }
    return count === view.adjacentMines;
  }, (cell) => {
    const view = options.view(cell);
    if (view.kind !== "revealed" || !view.adjacentMines) return false;
    let count = 0;
    for (const neighbour of neighbours(cell)) {
      const { kind } = options.view(neighbour);
      if (kind === "hidden" || kind === "flagged" || kind === "exploded") count++;
    }
    return count === view.adjacentMines;
  }, (event) => {
    const cell = picker(event.clientX, event.clientY);
    if (!cell) return;
    cursor.cell = cell;
    cursor.active = false;
    menuCell = cell;
    keyboardMenu = false;
    menu.openAt({ x: event.clientX, y: event.clientY });
  });

  function reset() { resetKeys(); resetPointers(); menu.close(); }
  win.addEventListener("blur", reset, { signal });
  win.addEventListener("focusin", event => {
    if (menu.contains(event.target)) return;
    if (blocked(event)) reset();
  }, { signal });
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
      menu.dispose();
      actions.clear();
      views.clear();
    },
  };
}
