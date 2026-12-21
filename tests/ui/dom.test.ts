// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import html from "../../index.html?raw";
import { DEFAULT_BINDINGS } from "../../src/contracts/input";
import { boardHelp, chainLabel, hudAnnouncement, livesLabel, scoreLabel } from "../../src/ui/labels";

const doc = new DOMParser().parseFromString(html, "text/html");

function accessibleName(element: Element) {
  return (
    element.getAttribute("aria-label") ??
    element.getAttribute("title") ??
    element.textContent?.replace(/\s+/g, " ").trim() ??
    ""
  );
}

it("labels the start screen controls with no positive tabindex and a reachable order", () => {
  const visible = Array.from(
    doc.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [tabindex]"),
  ).filter((element) => !element.closest("dialog, .palette-swatches, #overlay, #run, [hidden]"));
  expect(
    visible.map((element) => element.getAttribute("aria-label") ?? element.textContent?.replace(/\s+/g, " ").trim()),
  ).toEqual([
    "Accent colour: Ochre",
    "Previous track",
    "Preview track",
    "Next track",
    "Easy",
    "Medium",
    "Hard",
    "New run",
    "Daily run",
    "Settings",
    "Run history",
    "Keys",
  ]);
  for (const element of doc.querySelectorAll("[tabindex]")) {
    expect(Number(element.getAttribute("tabindex")), element.outerHTML).toBeLessThanOrEqual(0);
  }
});

it("gives every button an accessible name", () => {
  for (const button of doc.querySelectorAll("button")) {
    expect(accessibleName(button), button.outerHTML).not.toBe("");
  }
});

it("provides dialog roles, labels and live regions for the HUD and results", () => {
  for (const id of ["settings", "bindings", "history", "confirm-clear"]) {
    const dialog = doc.getElementById(id)!;
    const labelledBy = dialog.getAttribute("aria-labelledby")!;
    expect(labelledBy, id).toBeTruthy();
    expect(doc.getElementById(labelledBy), id + " label target").toBeTruthy();
  }
  const overlay = doc.querySelector("#overlay section")!;
  expect(overlay.getAttribute("role")).toBe("dialog");
  expect(overlay.getAttribute("aria-modal")).toBe("true");
  expect(overlay.getAttribute("aria-labelledby")).toBe("heading");
  expect(overlay.getAttribute("aria-describedby")).toBe("summary");

  const announce = doc.getElementById("announce")!;
  expect(announce.getAttribute("aria-live")).toBe("polite");
  expect(announce.getAttribute("aria-atomic")).toBe("true");
  expect(doc.getElementById("error")!.getAttribute("role")).toBe("alert");
  expect(doc.getElementById("prompt")!.getAttribute("role")).toBe("status");
  expect(doc.getElementById("mode")!.getAttribute("aria-live")).toBe("polite");
  expect(doc.querySelectorAll(".difficulty-help").length).toBe(0);
  expect(doc.body.textContent).not.toContain("More safe choices");
  expect(doc.body.textContent).not.toContain("Some moves need");
  expect(doc.body.textContent).not.toContain("% mines");

  expect(doc.getElementById("health")!.getAttribute("role")).toBe("img");
  expect(doc.getElementById("ticks")!.getAttribute("role")).toBe("img");
  const score = doc.getElementById("score")!;
  expect(score.getAttribute("role")).toBe("group");
  expect(score.getAttribute("aria-label")).toBe(scoreLabel(0));
  const chain = doc.getElementById("chain")!;
  expect(chain.getAttribute("role")).toBe("group");
  expect(chain.getAttribute("aria-label")).toBe(chainLabel(1, 0));
  expect(doc.getElementById("final-score")!.getAttribute("role")).toBe("group");
  expect(doc.getElementById("run")!.getAttribute("aria-label")).toBe("Game");
  const board = doc.getElementById("board")!;
  expect(board.getAttribute("role")).toBe("application");
  expect(board.getAttribute("aria-label")).toBe("Minesweeper board");
  const help = doc.getElementById(board.getAttribute("aria-describedby")!)!.textContent!.replace(/\s+/g, " ").trim();
  expect(help).toBe(boardHelp(DEFAULT_BINDINGS));
});

it("labels the final score in the results dialog through a nameable role", async () => {
  document.body.innerHTML = doc.body.innerHTML;
  const { finish } = await import("../../src/ui/results");
  finish({
    date: "2026-12-20T00:00:00.000Z",
    track: "Prism",
    mode: "medium",
    score: 1234,
    cells: 10,
    combo: 4,
    perfect: 2,
    duration: 65,
  });
  const final = document.getElementById("final-score")!;
  expect(final.getAttribute("role")).toBe("group");
  expect(final.getAttribute("aria-label")).toBe("Final score " + (1234).toLocaleString());
});

it("renders tampered history fields as text and never creates elements from them", async () => {
  const payload = "<img src=x onerror=alert(1)>";
  const run = (number: number, extra = {}) => ({
    date: "2026-12-20T00:00:00.000Z",
    track: payload,
    mode: "medium",
    score: 1234,
    cells: 10,
    combo: 4,
    perfect: 2,
    duration: 65,
    number,
    ...extra,
  });
  const store = { recent: [run(1), run(2, { dailyDate: "2026-12-20" })], bests: [run(1)], mostCells: 10, bestCombo: 4 };
  HTMLDialogElement.prototype.showModal ??= () => {};
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) });
  localStorage.setItem("sweep.history.v2", JSON.stringify(store));
  document.body.innerHTML = doc.body.innerHTML;
  vi.resetModules();
  const { setupHistory } = await import("../../src/ui/results");
  setupHistory(() => {}, () => ({ track: "Prism", mode: "medium" }));
  document.getElementById("show-history")!.click();
  const rows = document.getElementById("rows")!;
  expect(rows.children).toHaveLength(2);
  expect(rows.querySelector("img")).toBeNull();
  expect(rows.textContent).toContain(payload);
  expect(rows.querySelectorAll('svg[aria-label="Personal best"]')).toHaveLength(2);
  expect(rows.querySelectorAll("th[scope=row]")).toHaveLength(2);

  document.body.innerHTML = doc.body.innerHTML;
  localStorage.setItem("sweep.history.v2", JSON.stringify({ ...store, recent: [run(payload as never)] }));
  vi.resetModules();
  const fresh = await import("../../src/ui/results");
  fresh.setupHistory(() => {}, () => ({ track: "Prism", mode: "medium" }));
  document.getElementById("show-history")!.click();
  expect(document.getElementById("rows")!.querySelector("img")).toBeNull();
  expect(document.getElementById("empty")!.hidden).toBe(false);
  vi.unstubAllGlobals();
});

it("builds specific labels for score, lives, combo and the live announcement", () => {
  expect(livesLabel(3)).toBe("3 lives left");
  expect(livesLabel(1)).toBe("1 life left");
  expect(scoreLabel(1234)).toBe("Score " + (1234).toLocaleString());
  expect(chainLabel(2, 4)).toBe("Score multiplier 2, 4 combo");
  expect(hudAnnouncement(120, 3, 1, 0)).toBe("120 points, 3 lives");
  expect(hudAnnouncement(120, 1, 2.5, 6)).toBe("120 points, 1 life, 2.5 multiplier, 6 combo");
});
