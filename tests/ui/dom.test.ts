// @vitest-environment jsdom
import { expect, it } from "vitest";
import html from "../../index.html?raw";
import { chainLabel, hudAnnouncement, livesLabel, scoreLabel } from "../../src/ui/labels";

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
  ).filter((element) => !element.closest("dialog, #palette, #overlay, #run, [hidden]"));
  expect(
    visible.map((element) => element.getAttribute("aria-label") ?? element.textContent?.replace(/\s+/g, " ").trim()),
  ).toEqual([
    "Choose accent colour",
    "Previous track",
    "Preview track",
    "Next track",
    "Easy",
    "Medium",
    "Hard",
    "New run",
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
  expect(doc.querySelectorAll(".difficulty-help").length).toBeGreaterThan(0);
  for (const help of doc.querySelectorAll(".difficulty-help"))
    expect(help.getAttribute("aria-live")).toBe("polite");

  expect(doc.getElementById("health")!.getAttribute("role")).toBe("img");
  expect(doc.getElementById("ticks")!.getAttribute("role")).toBe("img");
  expect(doc.getElementById("run")!.getAttribute("aria-label")).toBe("Game");
  const board = doc.getElementById("board")!;
  expect(board.getAttribute("role")).toBe("application");
  expect(board.getAttribute("aria-label")).toBe("Minesweeper board");
  expect(doc.getElementById(board.getAttribute("aria-describedby")!)!.textContent).toContain("arrow keys");
});

it("builds specific labels for score, lives, combo and the live announcement", () => {
  expect(livesLabel(3)).toBe("3 lives left");
  expect(livesLabel(1)).toBe("1 life left");
  expect(scoreLabel(1234)).toBe("Score " + (1234).toLocaleString());
  expect(chainLabel(2, 4)).toBe("Score multiplier 2, 4 combo");
  expect(hudAnnouncement(120, 3, 1, 0)).toBe("120 points, 3 lives");
  expect(hudAnnouncement(120, 1, 2.5, 6)).toBe("120 points, 1 life, 2.5 multiplier, 6 combo");
});
