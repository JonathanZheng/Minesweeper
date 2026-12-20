import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_BINDINGS, type InputAction, type ViewAction } from "../../src/contracts/input";
import { createInput, type InputOptions } from "../../src/input";

const dispose: (() => void)[] = [];
afterEach(() => {
  dispose.splice(0).forEach(fn => fn());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function setup(extra: Partial<InputOptions> = {}) {
  vi.useFakeTimers();
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { defaultView: win, activeElement: null as unknown });
  const captures = new Set<number>();
  const board = Object.assign(new EventTarget(), {
    ownerDocument: doc, style: { touchAction: "auto" },
    setPointerCapture: (id: number) => captures.add(id),
    hasPointerCapture: (id: number) => captures.has(id),
    releasePointerCapture: (id: number) => captures.delete(id),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }),
  });
  const input = createInput({
    board: board as unknown as HTMLElement, now: () => 12,
    view: () => ({ kind: "hidden" }), hint: () => null,
    cursorClient: () => ({ x: 80, y: 50 }), ...extra,
  });
  dispose.push(input.dispose);
  input.setCellPicker((x, y) => ({ x, y }));
  const actions: InputAction[] = [];
  const views: ViewAction[] = [];
  input.onAction(action => actions.push(action));
  input.onView(action => views.push(action));
  function fire(type: string, props: object = {}) {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      pointerId: 1, pointerType: "mouse", clientX: 10, clientY: 5, button: 0,
      buttons: 0, deltaMode: 0, deltaX: 1, deltaY: -20, ...props,
    });
    if ("eventTarget" in props) Object.defineProperty(event, "target", { value: props.eventTarget });
    Object.defineProperty(event, "timeStamp", { value: performance.now() });
    (type.startsWith("key") || type === "blur" ? win : board).dispatchEvent(event);
    return event.defaultPrevented;
  }
  const down = (code: string) => fire("keydown", { code });
  const up = (code: string) => fire("keyup", { code });
  return { input, actions, views, down, up, fire, doc, captures, board };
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
  fire("pointermove", { clientX: 16 });
  fire("pointerup", { clientX: 16 });
  expect(fire("contextmenu")).toBe(true);
  expect(actions.map(a => a.type)).toEqual(["reveal", "flag", "chord", "chord"]);
  expect(views).toEqual([{ type: "pan", dxPx: 6, dyPx: 0, at: 12 }]);
});

it("flags once on hold, cancels on drag and chords a satisfied number", () => {
  const { fire, actions } = setup({ view: ({ x, y }) => x === 10 && y === 5
    ? { kind: "revealed", adjacentMines: 1 }
    : { kind: x === 11 && y === 5 ? "flagged" : "hidden" } });
  const touch = { pointerType: "touch" };
  fire("pointerdown", touch);
  vi.advanceTimersByTime(449);
  expect(actions).toHaveLength(0);
  vi.advanceTimersByTime(1);
  fire("pointerup", touch);
  fire("pointerdown", touch);
  fire("pointermove", { ...touch, clientX: 25 });
  vi.advanceTimersByTime(500);
  fire("pointerup", touch);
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
  const { fire, down, doc, input, board, captures } = setup();
  doc.activeElement = { closest: () => true };
  expect(down("Space")).toBe(false);
  expect(fire("wheel")).toBe(false);
  doc.activeElement = null;
  down("KeyL");
  fire("blur");
  expect(vi.getTimerCount()).toBe(0);
  fire("pointerdown", { pointerType: "touch" });
  input.dispose();
  expect(board.style.touchAction).toBe("auto");
  expect(captures.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
  for (const type of ["contextmenu", "wheel", "pointerdown"]) expect(fire(type)).toBe(false);
  expect(down("KeyD")).toBe(false);
  expect(input.cursor.cell.x).toBe(1);
  expect(captures.size).toBe(0);
});

it("keeps movement and repeat after HUD focus while preserving button activation", () => {
  const { doc, input, down, fire } = setup();
  const button = { closest: (selector: string) => selector === "button" };
  doc.activeElement = button;
  expect(down("ArrowRight")).toBe(true);
  vi.advanceTimersByTime(140);
  expect(input.cursor.cell.x).toBe(2);
  expect(fire("keydown", { code: "KeyW", eventTarget: button })).toBe(true);
  expect(fire("keydown", { code: "Space", eventTarget: button })).toBe(false);
  expect(fire("keydown", { code: "Enter", eventTarget: button })).toBe(false);
});

it.each(["flag", "reveal"] as const)("inverts %s taps on hold and stamps the hold deadline", touchDefault => {
  const { fire, actions } = setup({ touchDefault, now: () => 20 + performance.now() / 1000 });
  vi.advanceTimersByTime(100);
  const touch = { pointerType: "touch" };
  fire("pointerdown", touch);
  fire("pointerup", touch);
  fire("pointerdown", touch);
  vi.advanceTimersByTime(449);
  expect(actions.map(a => a.type)).toEqual([touchDefault]);
  vi.spyOn(performance, "now").mockReturnValue(600);
  vi.advanceTimersByTime(1);
  fire("pointerup", touch);
  expect(actions.map(a => a.type)).toEqual([touchDefault, touchDefault === "flag" ? "reveal" : "flag"]);
  expect(actions[1]?.at).toBeCloseTo(20.55);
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
