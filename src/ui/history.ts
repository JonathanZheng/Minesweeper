import type { BeatMode } from "../contracts/events";
import type { Settings } from "./settings";
import { beatModeLabels } from "./labels";

export interface Run {
  date: string;
  dailyDate?: string;
  track: string;
  mode: BeatMode;
  difficulty?: Settings["difficulty"];
  score: number;
  cells: number;
  combo: number;
  perfect: number;
  duration: number;
}

type Entry = Run & { number: number };
interface History {
  recent: Entry[];
  bests: Entry[];
  mostCells: number;
  bestCombo: number;
}

const key = "sweep.history.v2";
const empty = (): History => ({ recent: [], bests: [], mostCells: 0, bestCombo: 0 });
const count = (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

function valid(run: Entry) {
  return (
    run &&
    typeof run.date === "string" &&
    Number.isFinite(Date.parse(run.date)) &&
    (run.dailyDate === undefined ||
      (typeof run.dailyDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(run.dailyDate))) &&
    typeof run.track === "string" &&
    run.track.length > 0 &&
    typeof run.mode === "string" &&
    Object.hasOwn(beatModeLabels, run.mode) &&
    (run.difficulty === undefined || ["relaxed", "standard", "tricky"].includes(run.difficulty)) &&
    [run.number, run.score, run.cells, run.combo, run.perfect, run.duration].every(count)
  );
}

export const difficultyOf = (run: Run) => run.difficulty ?? "standard";

export function historyRows(data: History, bests: boolean, filter: NonNullable<Run["difficulty"]> | "all") {
  const rows = (bests ? data.bests : data.recent).filter(
    (run) => filter === "all" || difficultyOf(run) === filter,
  );
  return bests ? rows.sort((a, b) => b.score - a.score) : rows;
}

function updateBest(data: History, entry: Entry) {
  const best = data.bests.find((b) =>
    difficultyOf(b) === difficultyOf(entry) &&
    (entry.dailyDate
      ? b.dailyDate === entry.dailyDate
      : !b.dailyDate && b.track === entry.track && b.mode === entry.mode),
  );
  if (best && entry.score <= best.score) return false;
  data.bests = [entry, ...data.bests.filter((b) => b !== best)];
  return true;
}

export function createHistory(storage = (): Pick<Storage, "getItem" | "setItem"> => localStorage) {
  function read(): History {
    try {
      const data: History = JSON.parse(storage().getItem(key) ?? "null");
      if (
        data &&
        Array.isArray(data.recent) &&
        data.recent.length <= 50 &&
        data.recent.every(valid) &&
        Array.isArray(data.bests) &&
        data.bests.every(valid) &&
        count(data.mostCells) &&
        count(data.bestCombo)
      ) {
        // Older v2 records combined difficulties. Recover available bests in play order.
        for (const entry of data.recent.slice().reverse()) updateBest(data, entry);
        return data;
      }
    } catch {
      // Invalid data or unavailable storage starts a fresh session.
    }
    return empty();
  }
  let data = read();
  function save() {
    try {
      storage().setItem(key, JSON.stringify(data));
    } catch {
      // Keep the session usable even if the browser refuses writes.
    }
  }
  return {
    get value() {
      return data;
    },
    clear() {
      data = empty();
      save();
    },
    record(run: Run) {
      const entry = { ...run, number: (data.recent[0]?.number ?? 0) + 1 };
      data.recent = [entry, ...data.recent.slice(0, 49)];
      data.mostCells = Math.max(data.mostCells, run.cells);
      data.bestCombo = Math.max(data.bestCombo, run.combo);
      const improved = updateBest(data, entry);
      save();
      return improved;
    },
  };
}
