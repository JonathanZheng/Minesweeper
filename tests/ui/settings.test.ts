import { expect, it } from "vitest";
import { DEFAULT_BINDINGS } from "../../src/contracts/input";
import { createSettings, defaults, rebind, storageKey } from "../../src/ui/settings";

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
