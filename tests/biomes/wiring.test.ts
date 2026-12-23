// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import html from "../../index.html?raw";
import type { Cell } from "../../src/contracts/board";
import type { InputAction } from "../../src/contracts/input";
import type { PaletteColors, WarmAccent } from "../../src/ui/tokens";

const mocks = vi.hoisted(() => ({
  now: 100,
  opened: [] as Cell[],
  mine: undefined as Cell | undefined,
  paletteCalls: [] as unknown[],
  action: undefined as ((action: InputAction) => void) | undefined,
  audio: {
    setIntensity: vi.fn(),
    setMusicIntensityOnBeat: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(async () => {}),
    unlock: vi.fn(async () => {}),
    loadTrack: vi.fn(async () => {}),
    playSfx: vi.fn(),
    setMasterVolume: vi.fn(),
    setMusicVolume: vi.fn(),
    setSfxVolume: vi.fn(),
  },
}));

vi.mock("../../src/audio", () => {
  const clock = {
    now: () => mocks.now,
    timeAt: () => mocks.now,
    grade: () => ({ grade: "off", errorSeconds: 1 }),
    beatPosition: () => 0,
    beatPhase: () => 0,
    nextSubdivisionTime: () => mocks.now,
    onBeat: vi.fn(),
    onSection: vi.fn(),
  };
  return {
    DEFAULT_MUSIC_INTENSITY: 0.7,
    TRACKS: [
      { id: "prism", name: "Prism", bpm: 96, key: "A minor", beatsPerBar: 4 },
      { id: "drift", name: "Drift", bpm: 104, key: "D major", beatsPerBar: 4 },
    ],
    createAudioEngine: () => ({ ...mocks.audio, clock }),
  };
});

vi.mock("../../src/engine", () => ({
  boardDifficultyLabels: { relaxed: "Relaxed", standard: "Standard", tricky: "Tricky" },
  createWorld: () => {
    const view = (cell: Cell) =>
      cell.x === 0 && cell.y === 0
        ? { kind: "revealed" as const, adjacentMines: 0 }
        : { kind: "hidden" as const };
    return {
      config: { seed: 1, density: 0.18 },
      origin: { x: 0, y: 0 },
      view,
      reveal: () => mocks.mine
        ? { type: "mine" as const, cell: mocks.mine }
        : { type: "safe" as const, opened: mocks.opened, cascade: false },
      chord: () => [],
      toggleFlag: () => "noop" as const,
      nextSafeMove: () => ({ x: 0, y: 0 }),
      drainDirty: () => [],
    };
  },
}));

vi.mock("../../src/render", () => ({
  createBoardRenderer: () => ({
    viewport: { centre: { x: 0, y: 0 }, cellSize: 32 },
    setTheme() {},
    setPalette: (palette: unknown) => { mocks.paletteCalls.push(palette); },
    setLook() {},
    setReducedMotion() {},
    setHint() {},
    setCursor() {},
    follow() {},
    pickCell() { return null; },
    panBy() {},
    zoomBy() {},
    zoomAt() {},
    async mount() {},
    dispose() {},
  }),
}));

vi.mock("../../src/input", () => ({
  createInput: () => ({
    cursor: { active: false, cell: null },
    setCellPicker() {},
    onView() {},
    onAction: (action: (action: InputAction) => void) => { mocks.action = action; },
    setBindings() {},
    dispose() {},
  }),
}));

vi.mock("../../src/feel/mount", () => ({
  mountFeel: () => ({
    feel: { configure() {}, setShakeStyle() {} },
    dispose() {},
  }),
}));

function setup() {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => { stored.set(key, value); },
    removeItem: (key: string) => { stored.delete(key); },
  });
  mocks.now = 100;
  mocks.opened = [];
  mocks.mine = undefined;
  mocks.paletteCalls.length = 0;
  mocks.action = undefined;
  for (const fn of Object.values(mocks.audio)) fn.mockClear();
  document.body.innerHTML = new DOMParser().parseFromString(html, "text/html").body.innerHTML;
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [] } });
}

async function load(settingsChange?: { accent?: WarmAccent; theme?: "warm" | "paper" | "contrast" }) {
  await import("../../src/main");
  const { settings } = await import("../../src/ui/settings");
  if (settingsChange) settings.set(settingsChange);
  return settings;
}

async function startRun() {
  document.getElementById("start")!.click();
  await vi.waitFor(() => {
    expect(document.getElementById("error")!.textContent).toBe("");
    expect(document.getElementById("run")!.hidden).toBe(false);
    expect(mocks.action).toBeDefined();
  });
}

async function revealTo(cell: Cell) {
  mocks.opened = [cell];
  mocks.action!({ type: "reveal", cell, at: mocks.now });
}

beforeEach(setup);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("keeps Warm Topsoil on the chosen theme and enters Cavern on the beat", async () => {
  await load({ accent: "sage" });
  await startRun();
  expect(mocks.paletteCalls.at(-1)).toBeNull();
  expect(document.documentElement.style.getPropertyValue("--base")).toBe("");
  expect(mocks.audio.setIntensity).toHaveBeenCalledWith(0.55);
  expect(mocks.audio.setMusicIntensityOnBeat).not.toHaveBeenCalled();

  await revealTo({ x: 12, y: 0 });
  expect(document.getElementById("announce")!.textContent).toBe("Entered Cavern");
  expect(mocks.audio.setMusicIntensityOnBeat).toHaveBeenCalledWith(0.75);
  const palette = mocks.paletteCalls.at(-1) as { color: PaletteColors };
  expect(palette.color.base).toBe("#08181e");
  expect(palette.color.accent).toBe("#9db39a");
  expect(document.documentElement.style.getPropertyValue("--base")).toBe("#08181e");
  expect(document.documentElement.style.getPropertyValue("--accent")).toBe("#9db39a");
  expect(document.documentElement.style.getPropertyValue("--cover")).toBe("#133a44");

  await revealTo({ x: 20, y: 0 });
  expect(document.getElementById("announce")!.textContent).toBe("Entered Abyss");
  expect(mocks.audio.setMusicIntensityOnBeat).toHaveBeenLastCalledWith(1);
  expect((mocks.paletteCalls.at(-1) as { color: PaletteColors }).color.base).toBe("#100a1c");
});

it("keeps the game over announcement when the fatal mine enters a new biome", async () => {
  await load();
  await startRun();
  const hit = (cell: Cell) => {
    mocks.mine = cell;
    mocks.action!({ type: "reveal", cell, at: mocks.now });
  };
  hit({ x: 1, y: 0 });
  hit({ x: 2, y: 0 });
  hit({ x: 12, y: 0 });
  expect(document.getElementById("heading")!.textContent).toBe("Game over");
  expect(document.getElementById("difficulty")!.textContent).toContain("Cavern");
  expect(document.getElementById("announce")!.textContent).toMatch(/^Game over, zero lives/);
});

it("updates a Warm biome palette live when the accent changes", async () => {
  const settings = await load();
  await startRun();
  await revealTo({ x: 12, y: 0 });
  const accent = (name: WarmAccent) => {
    settings.set({ accent: name });
    const palette = mocks.paletteCalls.at(-1) as { color: PaletteColors };
    expect(palette.color.accent).toBe(document.documentElement.style.getPropertyValue("--accent"));
    return palette.color.accent;
  };
  expect(accent("clay")).toBe("#d98c6a");
  expect(document.documentElement.style.getPropertyValue("--base")).toBe("#08181e");
  expect(accent("bone")).toBe("#ece5d6");
  expect(mocks.paletteCalls.at(-1)).not.toBeNull();
});

it.each(["paper", "contrast"] as const)(
  "keeps %s appearance untouched by biome palettes",
  async (appearance) => {
    const settings = await load({ theme: appearance, accent: "clay" });
    await startRun();
    await revealTo({ x: 20, y: 0 });
    expect(document.getElementById("announce")!.textContent).toBe("Entered Abyss");
    expect(mocks.paletteCalls.every((palette) => palette === null)).toBe(true);
    expect(document.documentElement.style.getPropertyValue("--base")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--cover")).toBe("");

    settings.set({ theme: "warm" });
    const palette = mocks.paletteCalls.at(-1) as { color: PaletteColors };
    expect(palette.color.base).toBe("#100a1c");
    expect(palette.color.accent).toBe("#d98c6a");
    settings.set({ theme: appearance });
    expect(mocks.paletteCalls.at(-1)).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--base")).toBe("");
  },
);

it("clears the biome palette when leaving the run", async () => {
  await load();
  await startRun();
  await revealTo({ x: 12, y: 0 });
  expect(document.documentElement.style.getPropertyValue("--base")).toBe("#08181e");
  document.getElementById("home")!.click();
  expect(document.documentElement.style.getPropertyValue("--base")).toBe("");
  expect(document.documentElement.style.getPropertyValue("--cover")).toBe("");
  expect(document.documentElement.style.getPropertyValue("--accent")).toBe("");
});
