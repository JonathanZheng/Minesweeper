import { expect, it } from "vitest";
import { DEFAULT_BINDINGS } from "../../src/contracts/input";
import { createSettings, defaults, feelOptions, rebind, storageKey } from "../../src/ui/settings";

function memory() {
  const data = new Map<string, string>();
  return () => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
}
it("keeps session changes and publishes them even without storage", () => {
  const store = createSettings(() => {
    throw Error("blocked");
  });
  const values: number[] = [];
  const unsubscribe = store.subscribe((s) => values.push(s.animationSpeed));
  store.set({ animationSpeed: 0 });
  unsubscribe();
  store.set({ animationSpeed: 150 });
  expect(values).toEqual([100, 0]);
  expect(store.value.animationSpeed).toBe(150);
});
it("imports previous preferences and ignores invalid settings", () => {
  const storage = memory();
  storage().setItem("accent", "sage");
  storage().setItem("track", "tripwire");
  expect(createSettings(storage).value).toMatchObject({ accent: "sage", track: "tripwire" });
  storage().setItem(storageKey, "{");
  expect(createSettings(storage).value).toEqual(defaults);
  storage().setItem(
    storageKey,
    JSON.stringify({
      accent: "constructor",
      master: 101,
      music: 0,
      easyDig: "false",
      bindings: { ...DEFAULT_BINDINGS, hint: ["KeyN"] },
    }),
  );
  expect(createSettings(storage).value).toEqual({ ...defaults, music: 0 });
});
it("rejects duplicate and reserved keys", () => {
  expect(rebind(DEFAULT_BINDINGS, "flag", 0, "KeyH").conflict).toBe("hint");
  expect(rebind(DEFAULT_BINDINGS, "flag", 0, "KeyE").conflict).toBe("flag");
  for (const code of ["Home", "Minus", "ControlLeft", ""])
    expect(rebind(DEFAULT_BINDINGS, "flag", 0, code).error).toBeTruthy();
});
it("persists one replacement, preserves alternatives and resets only bindings", () => {
  const storage = memory();
  const next = rebind(DEFAULT_BINDINGS, "flag", 0, "KeyZ");
  createSettings(storage).set({ bindings: next.bindings!, screenShake: false, touchDefault: "flag" });
  const restored = createSettings(storage);
  expect(restored.value.bindings.flag).toEqual(["KeyZ", "KeyE", "KeyQ"]);
  restored.resetBindings();
  expect(createSettings(storage).value).toEqual({ ...defaults, screenShake: false, touchDefault: "flag" });
});

it("converts speed percentages to the feel range and forwards shake", () => {
  for (const [animationSpeed, expected] of [
    [0, 0.5],
    [50, 0.5],
    [100, 1],
    [125, 1.25],
    [150, 1.5],
    [200, 1.5],
  ] as const) {
    expect(feelOptions({ ...defaults, animationSpeed, screenShake: false }, false)).toEqual({
      animationSpeed: expected,
      shakeEnabled: false,
      reducedMotion: false,
    });
  }
});

it("keeps reduced motion active when either preference requires it", () => {
  expect(feelOptions(defaults, false).reducedMotion).toBe(false);
  expect(feelOptions(defaults, true).reducedMotion).toBe(true);
  const reduced = { ...defaults, reducedMotion: true };
  expect(feelOptions(reduced, true).reducedMotion).toBe(true);
  expect(feelOptions(reduced, false).reducedMotion).toBe(true);
});

it("defaults existing saves to standard and persists board difficulty", () => {
  const storage = memory();
  storage().setItem(storageKey, JSON.stringify({ music: 50 }));
  const store = createSettings(storage);
  expect(store.value.difficulty).toBe("standard");
  store.set({ difficulty: "tricky" });
  expect(createSettings(storage).value.difficulty).toBe("tricky");
});

it("persists board preferences and falls back independently for invalid fields", () => {
  const storage = memory();
  const store = createSettings(storage);
  const boardLook = { tileSize: 96, numberScale: 50, gap: 0, fadeWidth: 30 };
  store.set({ difficulty: "tricky", boardLook });
  expect(createSettings(storage).value).toMatchObject({ difficulty: "tricky", boardLook });
  storage().setItem(storageKey, JSON.stringify({
    difficulty: "unknown", boardLook: { tileSize: 23, numberScale: 151, gap: "4", fadeWidth: 0 },
  }));
  expect(createSettings(storage).value).toMatchObject({
    difficulty: "standard", boardLook: { ...defaults.boardLook, fadeWidth: 0 },
  });
  store.set({ boardLook: { tileSize: Infinity, numberScale: 49, gap: -1, fadeWidth: 31 } });
  expect(store.value.boardLook).toEqual(defaults.boardLook);
});

it("defaults easy flag on and persists its setting", () => {
  const storage = memory();
  const store = createSettings(storage);
  expect(store.value.easyFlag).toBe(true);
  store.set({ easyFlag: false });
  expect(createSettings(storage).value.easyFlag).toBe(false);
  storage().setItem(storageKey, JSON.stringify({ easyFlag: "false" }));
  expect(createSettings(storage).value.easyFlag).toBe(true);
});

it("defaults the tap hint to unseen and persists its seen flag", () => {
  const storage = memory();
  const store = createSettings(storage);
  expect(store.value.tapHintSeen).toBe(false);
  store.set({ tapHintSeen: true });
  expect(createSettings(storage).value.tapHintSeen).toBe(true);
  storage().setItem(storageKey, JSON.stringify({ tapHintSeen: "true" }));
  expect(createSettings(storage).value.tapHintSeen).toBe(false);
});

it("persists theme separately from accent and falls back to Warm", () => {
  const storage = memory();
  createSettings(storage).set({ theme: "paper", accent: "sage" });
  expect(createSettings(storage).value).toMatchObject({ theme: "paper", accent: "sage" });
  storage().setItem(storageKey, JSON.stringify({ theme: "constructor" }));
  expect(createSettings(storage).value.theme).toBe("warm");
});
