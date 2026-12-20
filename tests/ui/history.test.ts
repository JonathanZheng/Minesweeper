import { expect, it } from "vitest";
import { createHistory, type Run } from "../../src/ui/history";

const run: Run = {
  date: "2026-01-01",
  track: "Prism",
  mode: "medium",
  difficulty: "standard",
  score: 200,
  cells: 22,
  combo: 4,
  perfect: 2,
  duration: 31,
};

it("retains records beyond 50 entries, reloads and clears", () => {
  const store = new Map<string, string>();
  const open = () =>
    createHistory(() => ({
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
    }));
  const history = open();
  expect(history.record(run)).toBe(true);
  expect(history.record(run)).toBe(false);
  for (let i = 0; i < 50; i++) history.record({ ...run, score: i, combo: 0, cells: 1 });
  const loaded = open();
  expect(loaded.value.recent).toHaveLength(50);
  expect(loaded.value.recent[0]?.number).toBe(52);
  expect(loaded.value.bests).toEqual([{ ...run, number: 1 }]);
  expect(loaded.value).toMatchObject({ bestCombo: 4, mostCells: 22 });
  loaded.clear();
  expect(open().value).toEqual({ recent: [], bests: [], mostCells: 0, bestCombo: 0 });
});

it("compares only matching track and mode when storage is blocked", () => {
  const history = createHistory(() => {
    throw Error();
  });
  history.record(run);
  expect(history.record({ ...run, mode: "hard", score: 0 })).toBe(true);
  expect(history.record({ ...run, track: "Bedrock", score: 10 })).toBe(true);
  expect(history.record({ ...run, score: 201 })).toBe(true);
  expect(history.value.bests.map((b) => b.score)).toEqual([201, 10, 0]);
});

it.each(["{", '{"recent":[{}],"bests":[],"mostCells":0,"bestCombo":0}'])(
  "ignores malformed data %s",
  (raw) => {
    const history = createHistory(() => ({
      getItem: () => raw,
      setItem: () => {
        throw Error();
      },
    }));
    expect(history.record(run)).toBe(true);
    expect(history.value.recent).toHaveLength(1);
  },
);

it("keeps one Daily best per UTC date independent of regular records", () => {
  let raw = "";
  const open = () => createHistory(() => ({ getItem: () => raw, setItem: (_, v) => { raw = v; } }));
  const history = open();
  const daily = { ...run, dailyDate: "2025-12-31" };
  history.record(run);
  expect(history.record(daily)).toBe(true);
  expect(history.record({ ...daily, mode: "hard", score: 100 })).toBe(false);
  expect(history.record({ ...daily, track: "Bedrock", score: 300 })).toBe(true);
  history.record({ ...daily, dailyDate: run.date });
  expect(open().value.bests.map((b) => b.number)).toEqual([5, 4, 1]);
});

it("keeps a lower Tricky Daily best alongside a higher Relaxed score on the same date", () => {
  const history = createHistory(() => ({ getItem: () => null, setItem: () => {} }));
  const daily = { ...run, dailyDate: run.date };
  history.record({ ...daily, difficulty: "relaxed", score: 500 });
  expect(history.record({ ...daily, difficulty: "tricky", score: 100 })).toBe(true);
  expect(history.value.bests).toMatchObject([
    { difficulty: "tricky", score: 100 },
    { difficulty: "relaxed", score: 500 },
  ]);
});

it("keeps legacy records separate from time bank bests", () => {
  const store = new Map<string, string>();
  const open = () => createHistory(() => ({
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  }));
  open().record(run);
  const legacy = store.get("sweep.history.v2")!;
  store.clear();
  store.set("sweep.history.v1", legacy);
  const fresh = open();
  expect(fresh.value.recent).toEqual([]);
  expect(fresh.record({ ...run, score: 1 })).toBe(true);
  expect(store.get("sweep.history.v1")).toBe(legacy);
});
