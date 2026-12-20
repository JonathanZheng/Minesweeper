// @vitest-environment jsdom
import { pick } from "../../src/render/camera";
import { Transport } from "../../src/audio/clock";
import { TRACKS } from "../../src/audio/tracks";
import { DEFAULT_GAME_CONFIG } from "../../src/contracts/events";
import { createWorld } from "../../src/engine";
import { createGame } from "../../src/game";
import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_BINDINGS, type InputAction, type ViewAction } from "../../src/contracts/input";
import { createInput, type InputOptions } from "../../src/input";
import { placeMenu } from "../../src/input/menu";

const dispose: (() => void)[] = [];
afterEach(() => {
  dispose.splice(0).forEach(fn => fn());
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

function setup(extra: Partial<InputOptions> = {}) {
  vi.useFakeTimers();
  document.body.innerHTML = "";
  const board = document.createElement("div");
  board.tabIndex = -1;
  board.style.touchAction = "auto";
  document.body.append(board);
  const captures = new Set<number>();
  board.setPointerCapture = (id: number) => { captures.add(id); };
  board.hasPointerCapture = (id: number) => captures.has(id);
  board.releasePointerCapture = (id: number) => { captures.delete(id); };
  board.getBoundingClientRect = () => ({
    left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0,
    toJSON: () => ({}),
  }) as DOMRect;
  const input = createInput({
    board, now: () => 12,
    view: () => ({ kind: "hidden" }), hint: () => null,
    cursorClient: () => ({ x: 80, y: 50 }), ...extra,
  });
  dispose.push(input.dispose);
  input.setCellPicker((x, y) => ({ x, y }));
  const actions: InputAction[] = [];
  const views: ViewAction[] = [];
  input.onAction(action => actions.push(action));
  input.onView(action => views.push(action));
  function fire(type: string, props: Record<string, unknown> = {}) {
    const { eventTarget, timestamp, ...rest } = props;
    const event = Object.assign(new Event(type, { cancelable: true, bubbles: true }), {
      pointerId: 1, pointerType: "mouse", clientX: 10, clientY: 5, button: 0,
      buttons: 0, deltaMode: 0, deltaX: 1, deltaY: -20, ...rest,
    });
    Object.defineProperty(event, "timeStamp", {
      value: typeof timestamp === "number" ? timestamp : performance.now(),
    });
    let target: EventTarget = board;
    if (type.startsWith("key") || type === "blur") target = window;
    if (eventTarget) target = eventTarget as EventTarget;
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }
  const down = (code: string) => fire("keydown", { code });
  const up = (code: string) => fire("keyup", { code });
  return { input, actions, views, down, up, fire, doc: document, captures, board };
}

function menuRoot() {
  return document.getElementById("cell-menu")!;
}

function menuItem(label: string) {
  const item = Array.from(menuRoot().querySelectorAll<HTMLButtonElement>('[role="menuitem"]'))
    .find(button => button.textContent === label);
  if (!item) throw new Error("Missing menu item " + label);
  return item;
}

function openTouchMenu(fire: (type: string, props?: Record<string, unknown>) => boolean) {
  fire("pointerdown", { pointerType: "touch" });
  vi.advanceTimersByTime(450);
}

it("repeats the held diagonal and preserves the remaining direction on rollover", () => {
  const { down, up, fire, input: { cursor } } = setup();
  down("KeyD");
  down("KeyW");
  fire("keydown", { code: "KeyD", repeat: true });
  vi.advanceTimersByTime(139);
  expect(cursor.cell).toEqual({ x: 1, y: -1 });
  vi.advanceTimersByTime(1);
  expect(cursor.cell).toEqual({ x: 2, y: -2 });
  up("KeyD");
  down("ShiftLeft");
  vi.advanceTimersByTime(28);
  expect(cursor.cell).toEqual({ x: 2, y: -6 });
  up("KeyW");
  expect(vi.getTimerCount()).toBe(0);
});

it("swaps bindings and tuning and clears previous movement", () => {
  const { input, down, actions } = setup();
  down("ArrowRight");
  input.setBindings({ ...DEFAULT_BINDINGS, moveRight: ["KeyZ"] });
  input.setTuning({ repeatDelayMs: 40, repeatIntervalMs: 10, leapDistance: 3 });
  expect(down("KeyD")).toBe(false);
  down("ShiftRight");
  down("KeyZ");
  vi.advanceTimersByTime(50);
  expect(input.cursor.cell.x).toBe(10);
  for (const code of ["Space", "KeyQ", "KeyR", "Enter", "KeyF", "KeyC", "Escape", "KeyN"]) down(code);
  expect(actions.map(a => a.type)).toEqual(["reveal","flag","chord","reveal","flag","chord","pause","restart"]);
});

it("selects the nearest frontier and requests a priced hint on the event clock", () => {
  const hint = vi.fn(() => ({ x: 30, y: 1 }));
  const { input, down } = setup({ hint,
    view: ({ x, y }) => x === -3 && !y ? { kind: "revealed", adjacentMines: 1 } : { kind: "hidden" }, });
  input.cursor.active = true;
  down("Tab");
  expect(input.cursor.cell).toEqual({ x: -2, y: 0 });
  down("KeyH");
  expect(hint).toHaveBeenCalledWith(12);
  expect(input.cursor.cell.x).toBe(30);
});

it("subtracts the DOM queue delay from the injected audio time synchronously", () => {
  const { down, actions } = setup();
  vi.spyOn(performance, "now").mockReturnValueOnce(100).mockReturnValue(125);
  down("Space");
  expect(actions[0]?.at).toBeCloseTo(11.975);
});

it("distinguishes clicks, button combinations, context menus and drag", () => {
  const { fire, actions, views } = setup();
  for (const button of [0, 2, 1]) {
    fire("pointerdown", { button });
    fire("pointerup", { clientX: 15 });
  }
  fire("pointerdown");
  fire("pointermove", { buttons: 3 });
  fire("pointerup");
  fire("pointerdown");
  fire("pointermove", { clientX: 26 });
  fire("pointerup", { clientX: 26 });
  expect(fire("contextmenu")).toBe(true);
  expect(actions.map(a => a.type)).toEqual(["reveal", "flag", "chord", "chord"]);
  expect(views).toEqual([{ type: "pan", dxPx: 16, dyPx: 0, at: 12 }]);
  expect(menuRoot().hidden).toBe(true);
});

it.each([
  { ms: 100, dx: 9, clicks: true },
  { ms: 100, dx: 20, clicks: false },
  { ms: 400, dx: 2, clicks: true },
  { ms: 400, dx: 9, clicks: false },
  { ms: 300, dx: 14, clicks: true },
])("handles a $ms ms mouse press moving $dx px", ({ ms, dx, clicks }) => {
  const { fire, actions, views } = setup();
  fire("pointerdown", { timestamp: 100 });
  fire("pointermove", { timestamp: 150, clientX: 10 + Math.min(dx, 9) });
  expect(views).toEqual([]);
  fire("pointermove", { timestamp: 175, clientX: 10 + dx });
  if (dx > 14) expect(views).toHaveLength(1);
  fire("pointerup", { timestamp: 100 + ms, clientX: 10 + dx });
  expect(actions).toEqual(clicks ? [expect.objectContaining({ type: "reveal", cell: { x: 10, y: 5 } })] : []);
  expect(views).toEqual(clicks ? [] : [expect.objectContaining({ type: "pan", dxPx: dx, dyPx: 0 })]);
});

it("opens the menu on touch hold, cancels on drag and chords a satisfied number on tap", () => {
  const { fire, actions } = setup({ view: ({ x, y }) => x === 10 && y === 5
    ? { kind: "revealed", adjacentMines: 1 }
    : { kind: x === 11 && y === 5 ? "flagged" : "hidden" } });
  const touch = { pointerType: "touch" };
  fire("pointerdown", touch);
  vi.advanceTimersByTime(449);
  expect(actions).toHaveLength(0);
  expect(menuRoot().hidden).toBe(true);
  vi.advanceTimersByTime(1);
  expect(menuRoot().hidden).toBe(false);
  expect(actions).toHaveLength(0);
  fire("pointerup", touch);
  expect(actions).toHaveLength(0);
  fire("click", { eventTarget: menuItem("Flag") });
  expect(actions.map(a => a.type)).toEqual(["flag"]);
  expect(menuRoot().hidden).toBe(true);
  fire("pointerdown", touch);
  fire("pointermove", { ...touch, clientX: 25 });
  vi.advanceTimersByTime(500);
  fire("pointerup", touch);
  expect(actions.map(a => a.type)).toEqual(["flag"]);
  fire("pointerdown", touch);
  fire("pointerup", touch);
  expect(actions.map(a => a.type)).toEqual(["flag", "chord"]);
});

it("routes scroll, modified wheel, pinch and keyboard zoom separately", () => {
  const { fire, down, actions, views } = setup();
  expect(fire("wheel")).toBe(true);
  fire("wheel", { ctrlKey: true });
  const second = { pointerId: 2, pointerType: "touch", clientX: 20 };
  fire("pointerdown", { pointerType: "touch" });
  fire("pointerdown", second);
  fire("pointermove", { ...second, clientX: 30 });
  fire("pointerup", second);
  fire("pointerup", { pointerType: "touch" });
  down("Equal");
  down("Digit0");
  expect(actions).toEqual([]);
  expect(views).toMatchObject([
    { type: "pan", dxPx: -1, dyPx: 20 },
    { type: "zoom", anchorClientX: 10 },
    { type: "zoom", anchorClientX: 20, factor: 2 },
    { type: "zoom", anchorClientX: 80 },
    { type: "resetZoom", anchorClientY: 50 },
  ]);
});

it("ignores focused controls, clears on blur and removes handlers and pending holds", () => {
  const { fire, down, input, board, captures, actions } = setup();
  const control = document.createElement("input");
  control.type = "text";
  document.body.append(control);
  control.focus();
  expect(down("Space")).toBe(false);
  expect(fire("wheel")).toBe(false);
  control.blur();
  down("KeyL");
  fire("blur");
  const stopped = { ...input.cursor.cell };
  vi.advanceTimersByTime(500);
  expect(input.cursor.cell).toEqual(stopped);
  fire("pointerdown", { pointerType: "touch" });
  input.dispose();
  expect(board.style.touchAction).toBe("auto");
  expect(captures.size).toBe(0);
  vi.advanceTimersByTime(500);
  expect(document.getElementById("cell-menu")).toBeNull();
  expect(actions).toEqual([]);
  for (const type of ["contextmenu", "wheel", "pointerdown"]) expect(fire(type)).toBe(false);
  expect(down("KeyD")).toBe(false);
  expect(input.cursor.cell.x).toBe(stopped.x);
  expect(captures.size).toBe(0);
});

it("keeps movement and repeat after HUD focus while preserving button activation", () => {
  const { input, down, fire } = setup();
  const button = document.createElement("button");
  button.type = "button";
  document.body.append(button);
  button.focus();
  expect(down("ArrowRight")).toBe(true);
  vi.advanceTimersByTime(140);
  expect(input.cursor.cell.x).toBe(2);
  expect(fire("keydown", { code: "KeyW", eventTarget: button })).toBe(true);
  expect(fire("keydown", { code: "Space", eventTarget: button })).toBe(false);
  expect(fire("keydown", { code: "Enter", eventTarget: button })).toBe(false);
});

it.each(["flag", "reveal"] as const)("keeps %s taps on release and grades a menu choice on activation", touchDefault => {
  const { fire, actions } = setup({ touchDefault, now: () => 20 + performance.now() / 1000 });
  vi.advanceTimersByTime(100);
  const touch = { pointerType: "touch" };
  fire("pointerdown", touch);
  fire("pointerup", touch);
  expect(actions.map(a => a.type)).toEqual([touchDefault]);
  fire("pointerdown", touch);
  vi.advanceTimersByTime(449);
  expect(actions.map(a => a.type)).toEqual([touchDefault]);
  vi.advanceTimersByTime(1);
  expect(menuRoot().hidden).toBe(false);
  fire("pointerup", touch);
  expect(actions.map(a => a.type)).toEqual([touchDefault]);
  vi.spyOn(performance, "now").mockReturnValue(650);
  fire("click", { eventTarget: menuItem("Dig"), timestamp: 600 });
  expect(actions.map(a => a.type)).toEqual([touchDefault, "reveal"]);
  expect(actions[1]?.at).toBeCloseTo(20.6);
});

it("keeps Tab native until movement and releases it on pause", () => {
  const { down, up, fire } = setup();
  expect(down("Tab")).toBe(false);
  down("KeyD");
  up("KeyD");
  expect(down("Tab")).toBe(true);
  up("Tab");
  expect(fire("keydown", { code: "Tab", shiftKey: true })).toBe(false);
  down("Escape");
  expect(down("Tab")).toBe(false);
});

it("stops on the first local hit even with a large revealed set", () => {
  const numbers = new Set(Array.from({ length: 100000 }, (_, i) => i + 2));
  const view = vi.fn<InputOptions["view"]>(({ x, y }) =>
    y === 0 && numbers.has(x) ? { kind: "revealed", adjacentMines: 1 } : { kind: "hidden" });
  const { input, down } = setup({ view });
  input.cursor.active = true;
  down("Tab");
  expect(input.cursor.cell).toEqual({ x: 1, y: 0 });
  expect(view.mock.calls.length).toBeLessThan(10);
});

it("can disable easy dig without disabling explicit chords", () => {
  const { fire, actions } = setup({ easyDig: false, view: ({ x, y }) =>
    x === 10 && y === 5 ? { kind: "revealed", adjacentMines: 1 }
      : { kind: x === 11 && y === 5 ? "flagged" : "hidden" } });
  fire("pointerdown", { pointerType: "touch" });
  fire("pointerup", { pointerType: "touch" });
  fire("pointerdown", { button: 1 });
  fire("pointerup");
  expect(actions.map(a => a.type)).toEqual(["reveal", "chord"]);
});

it("flags every hidden neighbour from a primary click and tap when easy flag matches", () => {
  const view: InputOptions["view"] = ({ x, y }) =>
    x === 10 && y === 5 ? { kind: "revealed", adjacentMines: 2 }
      : (x === 11 && y === 5) || (x === 10 && y === 6) ? { kind: "hidden" }
        : { kind: "revealed", adjacentMines: 0 };
  const { fire, actions } = setup({ view });
  fire("pointerdown", { button: 0 });
  fire("pointerup");
  expect(actions).toEqual([
    { type: "flag", cell: { x: 10, y: 6 }, at: 12 },
    { type: "flag", cell: { x: 11, y: 5 }, at: 12 },
  ]);
  actions.length = 0;
  fire("pointerdown", { pointerType: "touch" });
  fire("pointerup", { pointerType: "touch" });
  expect(actions.map(a => a.type)).toEqual(["flag", "flag"]);
});

it("counts flagged neighbours for easy flag but only flags hidden ones", () => {
  const view: InputOptions["view"] = ({ x, y }) =>
    x === 10 && y === 5 ? { kind: "revealed", adjacentMines: 2 }
      : x === 11 && y === 5 ? { kind: "flagged" }
        : x === 10 && y === 6 ? { kind: "hidden" }
          : { kind: "revealed", adjacentMines: 0 };
  const { fire, actions } = setup({ view });
  fire("pointerdown", { button: 0 });
  fire("pointerup");
  expect(actions).toEqual([{ type: "flag", cell: { x: 10, y: 6 }, at: 12 }]);
});

it("can disable easy flag and prefers easy dig when both apply", () => {
  const plain: InputOptions["view"] = ({ x, y }) =>
    x === 10 && y === 5 ? { kind: "revealed", adjacentMines: 1 }
      : x === 11 && y === 5 ? { kind: "hidden" }
        : { kind: "revealed", adjacentMines: 0 };
  const disabled = setup({ view: plain, easyFlag: false });
  disabled.fire("pointerdown", { button: 0 });
  disabled.fire("pointerup");
  expect(disabled.actions.map(a => a.type)).toEqual(["reveal"]);
  const bothView: InputOptions["view"] = ({ x, y }) =>
    x === 10 && y === 5 ? { kind: "revealed", adjacentMines: 1 }
      : x === 11 && y === 5 ? { kind: "hidden" }
        : x === 9 && y === 5 ? { kind: "exploded" }
          : { kind: "revealed", adjacentMines: 0 };
  const both = setup({ view: bothView });
  both.fire("pointerdown", { button: 0 });
  both.fire("pointerup");
  expect(both.actions.map(a => a.type)).toEqual(["chord"]);
});

it("builds a labelled menu with four focusable items and opens it on a touch hold", () => {
  const { fire, input } = setup();
  const root = menuRoot();
  expect(root.getAttribute("role")).toBe("menu");
  expect(root.getAttribute("aria-label")).toBe("Cell actions");
  expect(Array.from(root.querySelectorAll('[role="menuitem"]')).map(item => item.textContent))
    .toEqual(["Dig", "Flag", "Chord", "Hint"]);
  openTouchMenu(fire);
  expect(root.hidden).toBe(false);
  expect(input.cursor.cell).toEqual({ x: 10, y: 5 });
  expect(document.activeElement?.textContent).toBe("Dig");
});

it.each([["Dig", "reveal"], ["Flag", "flag"], ["Chord", "chord"]] as const)(
  "emits the %s menu choice with the activation timestamp",
  (label, expected) => {
    const { fire, actions } = setup({ now: () => 20 });
    openTouchMenu(fire);
    fire("pointerup", { pointerType: "touch" });
    vi.spyOn(performance, "now").mockReturnValue(1100);
    fire("click", { eventTarget: menuItem(label), timestamp: 1050 });
    expect(actions).toEqual([{ type: expected, cell: { x: 10, y: 5 }, at: 19.95 }]);
    expect(menuRoot().hidden).toBe(true);
  },
);

it("requests a hint from the menu and moves the cursor to the destination", () => {
  const hint = vi.fn(() => ({ x: 3, y: 4 }));
  const { fire, actions, input } = setup({ hint, now: () => 20 });
  openTouchMenu(fire);
  fire("pointerup", { pointerType: "touch" });
  vi.spyOn(performance, "now").mockReturnValue(1100);
  fire("click", { eventTarget: menuItem("Hint"), timestamp: 1050 });
  expect(hint).toHaveBeenCalledWith(19.95);
  expect(actions).toEqual([]);
  expect(input.cursor.cell).toEqual({ x: 3, y: 4 });
});

it("navigates the menu with arrow, Home and End keys and activates with Enter", () => {
  const { fire, actions } = setup();
  openTouchMenu(fire);
  fire("pointerup", { pointerType: "touch" });
  expect(document.activeElement?.textContent).toBe("Dig");
  const send = (key: string) => fire("keydown", {
    key, code: key === " " ? "Space" : key, eventTarget: document.activeElement as Element,
  });
  expect(send("ArrowDown")).toBe(true);
  expect(document.activeElement?.textContent).toBe("Flag");
  expect(send("ArrowDown")).toBe(true);
  expect(document.activeElement?.textContent).toBe("Chord");
  expect(send("ArrowUp")).toBe(true);
  expect(document.activeElement?.textContent).toBe("Flag");
  expect(send("End")).toBe(true);
  expect(document.activeElement?.textContent).toBe("Hint");
  expect(send("ArrowDown")).toBe(true);
  expect(document.activeElement?.textContent).toBe("Dig");
  expect(send("Home")).toBe(true);
  expect(document.activeElement?.textContent).toBe("Dig");
  expect(send("ArrowUp")).toBe(true);
  expect(document.activeElement?.textContent).toBe("Hint");
  expect(send("ArrowDown")).toBe(true);
  expect(send("ArrowDown")).toBe(true);
  expect(send("Enter")).toBe(true);
  expect(actions).toEqual([{ type: "flag", cell: { x: 10, y: 5 }, at: 12 }]);
  expect(menuRoot().hidden).toBe(true);
});

it.each(["touch", "mouse"])("pans from the %s press that dismisses the menu", pointerType => {
  const { fire, actions, views } = setup();
  openTouchMenu(fire);
  fire("pointerup", { pointerType: "touch" });
  const start = { pointerType, clientX: 90, clientY: 80 };
  fire("pointerdown", start);
  expect(menuRoot().hidden).toBe(true);
  vi.advanceTimersByTime(450);
  expect(menuRoot().hidden).toBe(true);
  fire("pointermove", { ...start, clientX: 95 });
  expect(views).toEqual([]);
  const end = { ...start, clientX: 102, clientY: 77 };
  fire("pointermove", end);
  expect(views).toEqual([expect.objectContaining({ type: "pan", dxPx: 12, dyPx: -3 })]);
  fire("pointerup", end);
  expect(actions).toEqual([]);
  fire("pointerdown", start);
  fire("pointerup", start);
  expect(actions.map(action => action.type)).toEqual(["reveal"]);
});

it("dismisses the menu on an outside tap without acting and on Escape without pausing", () => {
  const { fire, actions, board } = setup();
  openTouchMenu(fire);
  fire("pointerup", { pointerType: "touch" });
  const outside = fire("pointerdown", { pointerType: "touch", clientX: 90, clientY: 80 });
  expect(outside).toBe(true);
  expect(menuRoot().hidden).toBe(true);
  fire("pointerup", { pointerType: "touch", clientX: 90, clientY: 80 });
  expect(actions).toEqual([]);
  openTouchMenu(fire);
  fire("pointerup", { pointerType: "touch" });
  const escape = fire("keydown", {
    key: "Escape", code: "Escape", eventTarget: document.activeElement as Element,
  });
  expect(escape).toBe(true);
  expect(menuRoot().hidden).toBe(true);
  expect(actions).toEqual([]);
  expect(document.activeElement).toBe(board);
});

it("opens the menu on the cursor cell with Shift+F10 or the ContextMenu key", () => {
  const hint = vi.fn(() => ({ x: 8, y: 9 }));
  const { fire, actions, input } = setup({ hint });
  input.cursor.cell = { x: 4, y: 6 };
  input.cursor.active = true;
  const shiftF10 = fire("keydown", { key: "F10", code: "F10", shiftKey: true });
  expect(shiftF10).toBe(true);
  expect(menuRoot().hidden).toBe(false);
  expect(document.activeElement?.textContent).toBe("Dig");
  fire("keydown", { key: "Escape", code: "Escape", eventTarget: document.activeElement as Element });
  expect(menuRoot().hidden).toBe(true);
  expect(actions).toEqual([]);
  expect(input.cursor.active).toBe(true);
  const contextKey = fire("keydown", { key: "ContextMenu", code: "ContextMenu" });
  expect(contextKey).toBe(true);
  expect(menuRoot().hidden).toBe(false);
  for (let i = 0; i < 3; i++) {
    fire("keydown", {
      key: "ArrowDown", code: "ArrowDown", eventTarget: document.activeElement as Element,
    });
  }
  expect(document.activeElement?.textContent).toBe("Hint");
  fire("keydown", { key: "Enter", code: "Enter", eventTarget: document.activeElement as Element });
  expect(hint).toHaveBeenCalledWith(12);
  expect(actions).toEqual([]);
  expect(input.cursor.cell).toEqual({ x: 8, y: 9 });
  expect(menuRoot().hidden).toBe(true);
  input.cursor.cell = { x: 2, y: 2 };
  fire("keydown", { key: "ContextMenu", code: "ContextMenu" });
  fire("keydown", {
    key: "Enter", code: "Enter", eventTarget: document.activeElement as Element,
  });
  expect(actions).toEqual([{ type: "reveal", cell: { x: 2, y: 2 }, at: 12 }]);
});

it("clamps the menu inside the viewport and flips below when there is no room above", () => {
  expect(placeMenu({ x: 100, y: 300 }, { width: 152, height: 190 }, { width: 400, height: 400 }))
    .toEqual({ left: 24, top: 98 });
  expect(placeMenu({ x: 380, y: 20 }, { width: 152, height: 190 }, { width: 390, height: 700 }))
    .toEqual({ left: 230, top: 32 });
  expect(placeMenu({ x: 20, y: 760 }, { width: 152, height: 190 }, { width: 390, height: 700 }))
    .toEqual({ left: 8, top: 502 });
  expect(placeMenu({ x: 100, y: 100 }, { width: 300, height: 250 }, { width: 200, height: 200 }))
    .toEqual({ left: 8, top: 8 });

  const { fire } = setup();
  const root = menuRoot();
  root.getBoundingClientRect = () => ({
    left: 0, top: 0, width: 152, height: 190, right: 152, bottom: 190, x: 0, y: 0,
    toJSON: () => ({}),
  }) as DOMRect;
  const width = Object.getOwnPropertyDescriptor(window, "innerWidth");
  const height = Object.getOwnPropertyDescriptor(window, "innerHeight");
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 700 });
  try {
    fire("pointerdown", { pointerType: "touch", clientX: 380, clientY: 20 });
    vi.advanceTimersByTime(450);
    expect(root.style.left).toBe("230px");
    expect(root.style.top).toBe("32px");
  } finally {
    if (width) Object.defineProperty(window, "innerWidth", width);
    if (height) Object.defineProperty(window, "innerHeight", height);
  }
});

it("leaves desktop mouse bindings unchanged and does not open the menu", () => {
  const { fire, actions } = setup();
  fire("pointerdown", { timestamp: 100 });
  vi.advanceTimersByTime(600);
  fire("pointerup", { timestamp: 700 });
  expect(menuRoot().hidden).toBe(true);
  expect(actions.map(a => a.type)).toEqual(["reveal"]);
});

// Seed 1 has adjacent twos sharing two mines. Only the lower two borders a safe hidden cell.
function playingBoard() {
  const world = createWorld({ ...DEFAULT_GAME_CONFIG, seed: 1 });
  const clock = new Transport({ currentTime: 1, baseLatency: 0, outputLatency: 0 }, TRACKS[0]!);
  clock.start(1);
  const game = createGame(world, clock);
  game.start();
  const { input, actions, fire, board } = setup({
    now: () => clock.now(), view: cell => world.view(cell),
    disabled: () => game.state.phase !== "playing",
  });
  input.onAction(action => { if (action.type !== "restart") game.act(action); });
  function click(clientX: number, clientY: number, button = 0) {
    fire("pointerdown", { clientX, clientY, button, buttons: button ? 2 : 1 });
    board.focus(); // Default mouse focus happens after pointerdown.
    fire("pointerup", { clientX, clientY, button });
  }
  return { click, actions, world, input, board, fire };
}

it.each(["board", "field"])("flags then chords immediately from %s focus", focus => {
  const { click, actions, world } = playingBoard();
  const field = document.createElement("input");
  document.body.append(field);
  if (focus === "field") field.focus();
  click(-3, 0);
  expect(actions.map(action => action.type)).toEqual(["flag", "flag"]);
  expect(actions[0]!.at).toBe(actions[1]!.at);
  if (focus === "field") field.focus();
  click(-3, 1);
  expect(world.view({ x: -4, y: 2 }).kind).toBe("revealed");
});

it("counts an exploded mine for easy flag and leaves the adjacent safe cell for a chord", () => {
  const { click, world } = playingBoard();
  click(-4, 0);
  expect(world.view({ x: -4, y: 0 }).kind).toBe("exploded");
  click(-3, 1);
  expect(world.view({ x: -4, y: 2 }).kind).toBe("hidden");
  click(-3, 0);
  expect(world.view({ x: -4, y: 1 }).kind).toBe("flagged");
  click(-3, 1);
  expect(world.view({ x: -4, y: 2 }).kind).toBe("revealed");
});

it("keeps the pressed number when the camera moves under a stationary mouse", () => {
  const { click, input, world } = playingBoard();
  const rect = new DOMRect(0, 0, 200, 200);
  const view = { centre: { x: -3, y: 0 }, cellSize: 32 };
  input.setCellPicker((x, y) => pick(view, rect, x, y));
  const shift = () => { view.centre.x += 0.1; };
  window.addEventListener("pointerdown", shift, { once: true });
  click(115, 100);
  expect(world.view({ x: -4, y: 0 }).kind).toBe("flagged");
});

it("accepts plain flag and reveal on the first press leaving a field", () => {
  const { click, world } = playingBoard();
  const field = document.createElement("input");
  document.body.append(field);
  field.focus();
  click(-4, 0, 2);
  expect(world.view({ x: -4, y: 0 }).kind).toBe("flagged");
  field.focus();
  click(-4, 2);
  expect(world.view({ x: -4, y: 2 }).kind).toBe("revealed");
});

it("completes a click when the browser drops pointer capture mid-press", () => {
  const { board, fire, world } = playingBoard();
  fire("pointerdown", { clientX: -4, clientY: 2, button: 0, buttons: 1 });
  board.releasePointerCapture(1);
  fire("lostpointercapture", {});
  fire("pointerup", { clientX: -4, clientY: 2, button: 0 });
  expect(world.view({ x: -4, y: 2 }).kind).toBe("revealed");
});
