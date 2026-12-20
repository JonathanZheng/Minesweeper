// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
  history.replaceState(null, "", "/");
});

it("stays silent and creates no observer by default", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const observer = Object.assign(vi.fn(), { supportedEntryTypes: ["longtask"] });
  vi.stubGlobal("PerformanceObserver", observer);
  const { trace } = await import("../../src/trace");
  trace("down");
  expect(log).not.toHaveBeenCalled();
  expect(observer).not.toHaveBeenCalled();
});

it("reports long tasks by start time when opted in through storage", async () => {
  vi.stubGlobal("localStorage", { getItem: (key: string) => key === "sweep.trace" ? "1" : null });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.stubGlobal("PerformanceObserver", class {
    static supportedEntryTypes = ["longtask"];
    constructor(private callback: (list: unknown) => void) {}
    observe() {
      this.callback({ getEntries: () => [{ duration: 50 }, { duration: 61, startTime: 12 }] });
    }
  });
  await import("../../src/trace");
  expect(log.mock.calls).toEqual([["[trace] t=12.0 longtask duration=61ms"]]);
});

it("traces a click through capture loss and a swallowed drag with the query enabled", async () => {
  history.replaceState(null, "", "/?trace=input");
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const { createInput } = await import("../../src/input");
  const board = document.createElement("div");
  board.setPointerCapture = vi.fn();
  board.hasPointerCapture = () => false;
  const input = createInput({
    board, now: () => 1, view: () => ({ kind: "hidden" }), hint: () => null,
    cursorClient: () => ({ x: 0, y: 0 }),
  });
  input.setCellPicker(() => ({ x: 3, y: 4 }));
  function fire(type: string, clientX = 10) {
    const event = Object.assign(new MouseEvent(type, { clientX, clientY: 5 }), {
      pointerType: "mouse", pointerId: 1,
    });
    Object.defineProperty(event, "timeStamp", { value: type === "pointerup" ? 212 : 100 });
    board.dispatchEvent(event);
  }
  fire("pointerdown");
  fire("lostpointercapture");
  fire("pointerup");
  fire("pointerdown");
  fire("pointerup", 80);
  input.dispose();
  expect(log.mock.calls.map(([line]) => line.replace(/^\[trace\] t=\d+\.\d /, ""))).toEqual([
    "down btn=0 x=10 y=5", "lostpointercapture", "up click cell=3,4 ms=112 dist=0.0", "emit reveal cell=3,4",
    "down btn=0 x=10 y=5", "up swallowed dragged=true ms=112 dist=70.0 panOnly=false consumed=false",
  ]);
});
