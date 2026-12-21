// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import html from "../../index.html?raw";
import { message, online, outbox, rejected, limited, unavailable, unconfigured } from "../../src/online";
import { setupPosting } from "../../src/ui/online";
import { setupHistory } from "../../src/ui/results";

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

const el = (id: string) => document.getElementById(id)!;
it("requires a name to enable posting and saves trimmed names", () => {
  document.body.innerHTML = html;
  setupPosting();
  const toggle = el("post-online") as HTMLInputElement;
  expect(toggle.checked).toBe(false);
  toggle.click();
  expect(toggle.checked).toBe(false);
  expect(document.activeElement).toBe(el("display-name"));
  (el("display-name") as HTMLInputElement).value = " Jo ";
  toggle.click();
  expect(JSON.parse(localStorage.getItem("sweep.online.v1")!)).toEqual({ enabled: true, name: "Jo" });
});

it("disables posting without taking focus back when leaving an invalid name", () => {
  document.body.innerHTML = html;
  setupPosting();
  const field = el("display-name") as HTMLInputElement;
  const toggle = el("post-online") as HTMLInputElement;
  field.value = "Jo";
  toggle.click();
  expect(toggle.checked).toBe(true);

  field.focus();
  field.value = "x".repeat(21);
  field.blur();
  field.dispatchEvent(new Event("change"));
  expect(document.activeElement).not.toBe(field);
  expect(field.getAttribute("aria-invalid")).toBe("true");
  expect(el("name-error").hidden).toBe(false);
  expect(toggle.checked).toBe(false);
  expect(JSON.parse(localStorage.getItem("sweep.online.v1")!)).toEqual({ enabled: false, name: "" });
});

it("keeps a blocked player's run queued until they choose another name", async () => {
  const status = message({ code: "22023", message: "blocked display name" });
  const api = {
    ...online, signIn: vi.fn(), submitRun: vi.fn(),
    setName: vi.fn().mockRejectedValueOnce(new Error(status)),
  };
  const settings = { track: "Blue", mode: "soft", difficulty: "standard" } as const;
  const entry = {
    replay: { ...settings, events: [], seed: 1 },
    run: { ...settings, score: 10, date: "", cells: 4, combo: 1, perfect: 0, duration: 4 },
  };
  const pending = () => JSON.parse(localStorage.getItem("sweep.outbox.v1")!);
  expect(await outbox(() => "Blocked", api)(entry)).toBe("Choose a different display name in Settings.");
  expect(api.submitRun).not.toHaveBeenCalled();
  expect(pending()).toEqual([entry]);

  await outbox(() => "Push It", api)();
  expect(api.submitRun).toHaveBeenCalledWith(entry.run, entry.replay);
  expect(pending()).toEqual([]);
});

it("skips playback, bounds failed sign-ins, retries transient errors and drops rejected runs", async () => {
  const api = { ...online, signIn: vi.fn().mockRejectedValue(new Error()), setName: vi.fn(), submitRun: vi.fn() };
  const post = outbox(() => "Jo", api);
  const replay = { track: "Blue", mode: "soft", difficulty: "standard", events: [], seed: 1 } as const;
  const entry = (score: number) => ({
    replay: { ...replay, events: [] },
    run: { ...replay, score, date: "", cells: 4, combo: 1, perfect: 0, duration: 4 },
  });
  await post(entry(1), true);
  expect(api.signIn).not.toHaveBeenCalled();
  for (let i = 1; i <= 21; i++) expect(await post(entry(i))).toBe(unavailable);
  const pending = () => JSON.parse(localStorage.getItem("sweep.outbox.v1")!);
  expect(pending()).toHaveLength(20);
  expect(pending()[0].run.score).toBe(2);
  api.signIn.mockResolvedValue(undefined);
  api.submitRun.mockRejectedValueOnce(new Error(rejected)).mockRejectedValueOnce(new Error(limited))
    .mockRejectedValueOnce(new TypeError());
  const retry = outbox(() => "Jo", api);
  await retry();
  expect(pending()).toHaveLength(19);
  await retry();
  expect(pending()).toHaveLength(19);
  await retry();
  expect(pending()).toEqual([]);
});

it("shows Global without local runs, handles failures and highlights the player safely", async () => {
  document.body.innerHTML = html;
  const fetchBoard = vi.fn().mockRejectedValueOnce(new Error(unconfigured)).mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce([]).mockResolvedValueOnce([{ rank: 1, name: "<b>", is_me: true, score: 2, cells: 1, duration: 65 }]);
  setupHistory(vi.fn(), () => ({ track: "Blue", mode: "soft" }), { ...online, fetchBoard });
  el("global").click();
  expect(el("board-state").textContent).toContain("Loading");
  await Promise.resolve();
  expect(el("board-state").textContent).toBe(unconfigured);
  expect(el("history-levels").querySelector("button")!.hidden).toBe(true);
  el("global-track").click();
  await Promise.resolve();
  expect(el("board-state").textContent).toBe(unavailable);
  expect(el("board-retry").hidden).toBe(false);
  el("board-retry").click();
  await Promise.resolve();
  expect(el("board-state").textContent).toBe("No runs on this board yet.");
  el("global-track").click();
  await Promise.resolve();
  expect(fetchBoard).toHaveBeenLastCalledWith({ difficulty: "standard", track: "Blue", mode: "soft" }, 50);
  expect(el("board-rows").querySelector(".best th")?.textContent).toBe("<b> (you)");
  el("recent").click();
  expect(el("history-levels").querySelector("button")!.hidden).toBe(false);
});

it("moves the player's best into the table when the page expands", async () => {
  document.body.innerHTML = html;
  const rows = Array.from({ length: 75 }, (_, i) => ({
    rank: i + 1, name: "Jo", is_me: i === 74, score: 100 - i, cells: 4, duration: 65,
  }));
  const fetchBoard = vi.fn().mockResolvedValueOnce([...rows.slice(0, 50), rows[74]])
    .mockResolvedValueOnce(rows).mockResolvedValue([...rows.slice(0, 49), rows[74]]);
  setupHistory(vi.fn(), () => ({ track: "Blue", mode: "soft" }), { ...online, fetchBoard });
  el("global").click();
  await Promise.resolve();
  expect(el("board-rows").children).toHaveLength(50);
  expect(el("board-own").textContent).toBe("Your rank: 75 · 26 points · 4 cells · 1:05");
  expect(el("board-size").hidden).toBe(false);
  el("board-size").focus();
  el("board-size").click();
  await Promise.resolve();
  expect(document.activeElement).toBe(el("board-table"));
  expect(fetchBoard).toHaveBeenLastCalledWith(fetchBoard.mock.calls[0]![0], 100);
  expect(el("board-own").hidden).toBe(true);
  expect(el("board-rows").querySelectorAll(".best")).toHaveLength(1);
  el("global-track").click();
  await Promise.resolve();
  expect(el("board-size").hidden).toBe(true);
});
