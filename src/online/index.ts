import type { SupabaseClient } from "@supabase/supabase-js";
import type { Replay } from "../replay";
import type { Run } from "../ui/history";

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_KEY__: string;

export type Board = { difficulty: NonNullable<Run["difficulty"]> } &
  ({ dailyDate: string } | Pick<Run, "track" | "mode">);
export type Row = Pick<Run, "score" | "cells" | "duration"> & {
  rank: number;
  name: string;
  is_me: boolean;
};

export const unavailable = "Online scores are not available right now";
export const unconfigured = "Online scores are not configured.";
export const rejected = "The leaderboard rejected this run.";
export const limited = "Too many scores. Try again later.";
const blockedName = "Choose a different display name in Settings.";
const signedOut = "You are not signed in.";

export function message(error: { code?: string; message?: string; status?: number }) {
  if (error.status === 429 || error.code === "54000") return limited;
  if (error.code === "28000" || error.code === "42501" || error.status === 401) return signedOut;
  if (error.message === "blocked display name") return blockedName;
  if (error.message?.includes("name")) return "Choose a display name first.";
  if (/^(22|23)/.test(error.code ?? "")) return rejected;
  return unavailable;
}

let client: Promise<SupabaseClient> | undefined;
async function load() {
  if (!__SUPABASE_URL__ || !__SUPABASE_KEY__) throw new Error(unconfigured);
  return client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(__SUPABASE_URL__, __SUPABASE_KEY__, {
      db: { retry: false },
      auth: { autoRefreshToken: false, detectSessionInUrl: false },
    }));
}

export function createOnline(getClient = load) {
  async function rpc(name: string, args: Record<string, unknown>) {
    const { data, error, status } = await (await getClient()).rpc(name, args);
    if (error) throw new Error(message({ code: error.code, message: error.message, status }));
    return data;
  }
  return {
    async signIn() {
      const { auth } = await getClient();
      const { data, error } = await auth.getSession();
      if (error || (!data.session && (await auth.signInAnonymously()).error)) throw new Error(signedOut);
    },
    setName: (name: string) => rpc("set_player_name", { p_name: name.trim() }),
    submitRun: (run: Run, replay: Replay) => rpc("submit_run", {
      p_track: run.track, p_mode: run.mode, p_difficulty: run.difficulty ?? "standard",
      p_daily_date: run.dailyDate ?? null, p_score: run.score, p_cells: run.cells,
      p_combo: run.combo, p_perfect: run.perfect, p_duration: run.duration, p_replay: replay,
    }),
    fetchBoard(board: Board, limit = 50): Promise<Row[]> {
      return rpc("leaderboard_with_me", {
        p_difficulty: board.difficulty, p_limit: limit,
        p_daily_date: "dailyDate" in board ? board.dailyDate : null,
        p_track: "track" in board ? board.track : null,
        p_mode: "mode" in board ? board.mode : null,
      });
    },
  };
}

export const online = createOnline();

export function validName(value: string) {
  const length = [...value.trim()].length;
  return length > 0 && length <= 20 && !/\p{Cc}/u.test(value);
}

export function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback; }
  catch { return fallback; }
}

export function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* Keep playing with in-memory state when storage is full. */ }
}

type Pending = { run: Run; replay: Replay };
const key = "sweep.outbox.v1";
const retry = "Could not post, will try again";
export function outbox(name: () => string, api = online) {
  const stored = read<Pending[]>(key, []);
  let queue = Array.isArray(stored)
    ? stored.filter(item => item?.run && item.replay).slice(-20)
    : [];
  let previous = Promise.resolve("");
  async function flush(batch: Pending[], current?: Pending) {
    const player = name();
    if (!player || !queue.length) return "";
    try {
      await api.signIn();
      if (name() !== player) return "";
      await api.setName(player);
    } catch (error) {
      if (error instanceof Error && error.message === blockedName) return blockedName;
      return error instanceof Error && error.message === unavailable ? retry : unavailable;
    }
    for (const item of batch) {
      if (!queue.includes(item)) continue;
      if (name() !== player) return "";
      let result = "Posted to the global leaderboard";
      try {
        await api.submitRun(item.run, item.replay);
      } catch (error) {
        if (!(error instanceof Error) || error.message !== rejected) return retry;
        result = rejected;
      }
      queue = queue.filter(entry => entry !== item);
      save(key, queue);
      if (item === current) return result;
    }
    return retry;
  }
  return (entry?: Pending, playback = false) => {
    if (playback || !name()) return Promise.resolve("");
    if (entry) {
      queue = [...queue, entry].slice(-20);
      save(key, queue);
    }
    // Serialize attempts so a page-load retry cannot also post a new run.
    const batch = queue.slice();
    return previous = previous.then(() => flush(batch, entry));
  };
}
