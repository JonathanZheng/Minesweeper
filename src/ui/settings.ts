import { DEFAULT_BINDINGS, type KeyBindings } from "../contracts/input";
import { appearanceNames, type Appearance, warmAccents, type WarmAccent } from "./tokens";

import { defaultLook, readLook, type BoardLook } from "./boardLook";

export interface Settings {
  boardLook: BoardLook;
  master: number;
  music: number;
  effects: number;
  animationSpeed: number;
  screenShake: boolean;
  reducedMotion: boolean;
  easyDig: boolean;
  easyFlag: boolean;
  touchDefault: "flag" | "reveal";
  tapHintSeen: boolean;
  theme: Appearance;
  accent: WarmAccent;
  track: string;
  difficulty: "relaxed" | "standard" | "tricky";
  bindings: KeyBindings;
}

export const defaults: Settings = {
  boardLook: defaultLook,
  master: 80,
  music: 70,
  effects: 85,
  animationSpeed: 100,
  screenShake: true,
  reducedMotion: false,
  easyDig: true,
  easyFlag: true,
  touchDefault: "reveal",
  tapHintSeen: false,
  theme: "warm",
  accent: "ochre",
  track: "prism",
  difficulty: "standard",
  bindings: DEFAULT_BINDINGS,
};
export function feelOptions(s: Settings, systemReduced: boolean) {
  return {
    shakeEnabled: s.screenShake,
    animationSpeed: Math.max(0.5, Math.min(1.5, s.animationSpeed / 100)),
    reducedMotion: s.reducedMotion || systemReduced,
  };
}

export type Action = keyof KeyBindings;
export const actions = Object.keys(DEFAULT_BINDINGS) as Action[];
const zoom = new Set(["Equal", "Minus", "Home", "Digit0", "Numpad0", "NumpadAdd", "NumpadSubtract"]);

function available(code: string) {
  return (
    /^[A-Za-z][A-Za-z0-9]{0,30}$/.test(code) &&
    !/^(Control|Alt|Meta|Unidentified)/.test(code) &&
    !zoom.has(code)
  );
}

export function rebind(bindings: KeyBindings, action: Action, index: number, code: string) {
  if (code === "Tab" && action !== "nextFrontier")
    return { error: "Tab is reserved for navigation and the frontier." };
  if (!available(code))
    return { error: "Choose a single key other than a zoom shortcut or system modifier." };
  const conflict = actions.find((a) => bindings[a].includes(code));
  if (conflict && bindings[action][index] !== code) return { conflict };
  const keys = [...bindings[action]];
  keys[index] = code;
  return { bindings: { ...bindings, [action]: keys } };
}

function validBindings(value: unknown): value is KeyBindings {
  if (!value || typeof value !== "object") return false;
  const seen = new Set<string>();
  return actions.every((action) => {
    const keys = (value as KeyBindings)[action];
    if (!Array.isArray(keys) || keys.length !== DEFAULT_BINDINGS[action].length) return false;
    for (const code of keys) {
      if (typeof code !== "string" || !available(code) || seen.has(code)) return false;
      seen.add(code);
    }
    return true;
  });
}

export const storageKey = "sweep.settings.v1";
type StorageAccess = Pick<Storage, "getItem" | "setItem">;
function read(storage: StorageAccess): Settings {
  const raw = storage.getItem(storageKey);
  const data: Partial<Settings> = raw
    ? JSON.parse(raw)
    : { accent: storage.getItem("accent"), track: storage.getItem("track") };
  const result = { ...defaults };
  for (const key of ["master", "music", "effects", "animationSpeed"] as const) {
    const n = data[key];
    if (typeof n === "number" && n >= 0 && n <= (key === "animationSpeed" ? 150 : 100)) result[key] = n;
  }
  for (const key of ["screenShake", "reducedMotion", "easyDig", "easyFlag", "tapHintSeen"] as const) {
    if (typeof data[key] === "boolean") result[key] = data[key];
  }
  result.boardLook = readLook(data.boardLook);
  if (data.touchDefault === "flag") result.touchDefault = "flag";
  if (data.theme && appearanceNames.includes(data.theme)) result.theme = data.theme;
  if (typeof data.accent === "string" && Object.hasOwn(warmAccents, data.accent)) result.accent = data.accent;
  if (typeof data.track === "string") result.track = data.track;
  if (data.difficulty === "relaxed" || data.difficulty === "tricky") result.difficulty = data.difficulty;
  if (validBindings(data.bindings)) result.bindings = data.bindings;
  return result;
}

export function createSettings(storage = (): StorageAccess => localStorage) {
  let current = { ...defaults };
  try {
    current = read(storage());
  } catch {
    /* Missing or inaccessible storage. */
  }
  const listeners = new Set<(value: Settings) => void>();
  function set(change: Partial<Settings>) {
    current = { ...current, ...change };
    if (change.boardLook) current.boardLook = readLook(change.boardLook);
    try {
      storage().setItem(storageKey, JSON.stringify(current));
    } catch {
      /* Keep session changes. */
    }
    for (const listener of listeners) listener(current);
  }
  return {
    get value() {
      return current;
    },
    set,
    resetBindings: () => set({ bindings: DEFAULT_BINDINGS }),
    subscribe(listener: (value: Settings) => void) {
      listeners.add(listener);
      listener(current);
      return () => listeners.delete(listener);
    },
  };
}
export const settings = createSettings();
