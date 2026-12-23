// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import html from "../../index.html?raw";
import { audioContext } from "../audio/context";

vi.mock("../../src/render", () => ({
  createBoardRenderer: () => ({
    setTheme() {}, setPalette() {}, setLook() {}, setReducedMotion() {}, mount() {}, setHint() {},
  }),
}));
vi.mock("../../src/feel/mount", () => ({
  mountFeel: () => ({ feel: { configure() {}, setShakeStyle() {} } }),
}));

function setup(state = "suspended") {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  document.body.innerHTML = new DOMParser().parseFromString(html, "text/html").body.innerHTML;
  const { context, starts } = audioContext();
  context.state = state;
  vi.stubGlobal("AudioContext", class { constructor() { return context; } });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
  vi.stubGlobal("requestAnimationFrame", () => 1);
  return { context, starts, preview: document.getElementById("preview")! };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("plays immediately when autoplay is allowed", async () => {
  const { starts, preview } = setup("running");
  await import("../../src/main");
  await vi.waitFor(() => expect(starts.length).toBeGreaterThan(0));
  expect(preview.ariaPressed).toBe("true");
});

it("lets the first preview click start playback instead of toggling it off", async () => {
  const { context, starts, preview } = setup();
  context.resume.mockRejectedValueOnce(new Error("Gesture required"));
  await import("../../src/main");
  expect(starts).toHaveLength(0);
  preview.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  await Promise.resolve();
  await Promise.resolve();
  preview.click();
  await vi.waitFor(() => expect(starts.length).toBeGreaterThan(0));
  expect(preview.ariaPressed).toBe("true");
});

it("retries blocked autoplay on a background gesture", async () => {
  const { context, starts, preview } = setup();
  context.resume.mockRejectedValueOnce(new Error("Gesture required"));
  await import("../../src/main");
  for (const key of ["Tab", "Shift", "Alt", "Control", "Meta"])
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  expect(context.resume).toHaveBeenCalledOnce();
  expect(starts).toHaveLength(0);
  document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  await vi.waitFor(() => expect(starts.length).toBeGreaterThan(0));
  expect(preview.ariaPressed).toBe("true");
});

it("keeps run music playing when the initial home unlock settles late", async () => {
  const { context, starts, preview } = setup();
  let resolveHome!: () => void;
  context.resume.mockReturnValueOnce(new Promise<void>(resolve => { resolveHome = resolve; }));
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [] } });
  await import("../../src/main");
  document.getElementById("start")!.click();
  await vi.waitFor(() => {
    expect(document.getElementById("error")!.textContent).toBe("");
    expect(starts.length).toBeGreaterThan(0);
  });
  const runNotes = starts.slice();
  resolveHome();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(starts).toEqual(runNotes);
  expect(preview.ariaPressed).toBe("false");
});
