import { afterEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { verify } from "../server/verify";

vi.mock("node:fs", () => ({ readFileSync: vi.fn() }));
vi.mock("../server/verify", () => ({ verify: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
});

it("rejects broken JSON and replay exceptions and still checks the next row", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  readFileSync.mockReturnValueOnce("{").mockReturnValue("{}");
  verify.mockImplementationOnce(() => { throw new Error("invalid event"); })
    .mockReturnValueOnce(false).mockReturnValueOnce(true);
  for (let i = 0; i < 4; i++) {
    vi.resetModules();
    await import("../server/check.mjs");
  }
  expect(log.mock.calls).toEqual([["rejected"], ["rejected"], ["rejected"], ["verified"]]);
});

it("propagates an infrastructure failure for retry", async () => {
  readFileSync.mockImplementationOnce(() => { throw new Error("stdin failed"); });
  await expect(import("../server/check.mjs")).rejects.toThrow("stdin failed");
});
