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
    view: () => ({ kind: "hidden" }), numbers: () => [], hint: () => null,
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
  const { input, down } = setup({ numbers: () => [{ x: 10, y: 0 }, { x: -3, y: 0 }], hint });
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
