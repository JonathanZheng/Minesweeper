import { expect, it, vi } from "vitest";
import { publicConfig } from "../vite.config";
import { createOnline, message, limited, rejected, unavailable, validName } from "../src/online";

it("exposes only the two public Supabase values", () => {
  const result = publicConfig({
    SUPABASE_URL: "url", SUPABASE_PUBLISHABLE_KEY: "key",
    SUPABASE_SECRET_KEY: "sb_secret_test", SUPABASE_PW: "password",
  });
  expect(result).toEqual({ __SUPABASE_URL__: '"url"', __SUPABASE_KEY__: '"key"' });
  expect(JSON.stringify(result)).not.toMatch(/SUPABASE_SECRET_KEY|SUPABASE_PW|sb_secret|password/);
  expect(publicConfig({}).__SUPABASE_URL__).toBe('""');
});

it("uses anonymous auth only for writes without a session and maps RPC arguments", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: [] });
  const auth = {
    getSession: vi.fn().mockResolvedValueOnce({ data: { session: null } }).mockResolvedValue({ data: { session: {} } }),
    signInAnonymously: vi.fn().mockResolvedValue({ error: null }),
  };
  const api = createOnline(async () => ({ rpc, auth }) as never);
  const track = "Stream";
  const mode = "soft";
  await api.fetchBoard({ track, mode, difficulty: "tricky" });
  expect(rpc).toHaveBeenCalledWith("leaderboard_with_me", {
    p_track: track, p_mode: mode, p_difficulty: "tricky", p_daily_date: null, p_limit: 50,
  });
  expect(auth.getSession).not.toHaveBeenCalled();
  await api.signIn();
  await api.signIn();
  expect(auth.signInAnonymously).toHaveBeenCalledTimes(1);
  await api.setName(" Jo ");
  expect(rpc).toHaveBeenCalledWith("set_player_name", { p_name: "Jo" });
  const replay = { seed: 1, events: [], track, mode, difficulty: "standard" } as const;
  await api.submitRun({ track, mode, date: "", score: 42, cells: 5, combo: 3, perfect: 2, duration: 10 },
    { ...replay, events: [] });
  expect(rpc).toHaveBeenCalledWith("submit_run", {
    p_track: track, p_mode: mode, p_difficulty: "standard", p_daily_date: null,
    p_score: 42, p_cells: 5, p_combo: 3, p_perfect: 2, p_duration: 10, p_replay: replay,
  });
});

it("maps database and transport failures", () => {
  expect(message({ code: "54000" })).toBe(limited);
  expect(message({ code: "22023", message: "blocked display name" })).toContain("different display name");
  expect(message({ code: "23514" })).toBe(rejected);
  expect(message({ code: "22023", message: "choose a display name first" })).toContain("display name");
  expect(message({ code: "28000" })).toContain("signed in");
  expect(message({})).toBe(unavailable);
});

it("counts Unicode characters after trimming and rejects controls", () => {
  expect(validName(" " + "🌱".repeat(20))).toBe(true);
  for (const name of [" ", "a\tb", "x".repeat(21)]) expect(validName(name)).toBe(false);
});
