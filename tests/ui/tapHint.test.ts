// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import html from "../../index.html?raw";
import { createSettings } from "../../src/ui/settings";
import { setupTapHint, tapHintText } from "../../src/ui/tapHint";

const doc = new DOMParser().parseFromString(html, "text/html");
let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function render(storage = memory(), pointer: "coarse" | "fine" = "coarse") {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(pointer: coarse)" && pointer === "coarse",
    addEventListener() {},
    removeEventListener() {},
  }));
  const store = createSettings(storage);
  document.body.innerHTML = doc.body.innerHTML;
  const root = document.getElementById("tap-hint")!;
  const text = root.querySelector<HTMLElement>("[data-tap-hint-text]")!;
  const button = root.querySelector<HTMLButtonElement>("[data-tap-hint-dismiss]")!;
  const hint = setupTapHint(root, store);
  dispose = hint.dispose;
  return { root, text, button, store, hint };
}

function memory() {
  const data = new Map<string, string>();
  return () => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
}

it("maps the touch default to the tap hint wording", () => {
  expect(tapHintText("reveal")).toBe("Tap to dig, hold for more actions");
  expect(tapHintText("flag")).toBe("Tap to flag, hold for more actions");
});

it("shows the hint only when the primary pointer is coarse", () => {
  const fine = render(memory(), "fine");
  expect(fine.root.hidden).toBe(true);
  fine.store.set({ touchDefault: "flag" });
  expect(fine.root.hidden).toBe(true);

  dispose?.();
  dispose = undefined;
  const coarse = render(memory(), "coarse");
  expect(coarse.root.hidden).toBe(false);
});

it("renders a focusable pill above the board until the hint has been seen", () => {
  const { root, text, button } = render();
  const board = document.getElementById("board")!;
  expect(root.hidden).toBe(false);
  expect(text.textContent).toBe("Tap to dig, hold for more actions");
  expect(root.parentElement).toBe(board.parentElement);
  expect(root.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(button.getAttribute("aria-label")).toBe("Dismiss tap hint");
  button.focus();
  expect(document.activeElement).toBe(button);
});

it("follows touch default changes while the pill is visible", () => {
  const { text, store } = render();
  store.set({ touchDefault: "flag" });
  expect(text.textContent).toBe("Tap to flag, hold for more actions");
  store.set({ touchDefault: "reveal" });
  expect(text.textContent).toBe("Tap to dig, hold for more actions");
});

it("dismisses on its button and remembers the hint as seen", () => {
  const storage = memory();
  const first = render(storage);
  first.button.click();
  expect(first.root.hidden).toBe(true);
  expect(first.store.value.tapHintSeen).toBe(true);

  dispose?.();
  const next = render(storage);
  expect(next.store.value.tapHintSeen).toBe(true);
  expect(next.root.hidden).toBe(true);
});

it("dismisses on the first dig and skips the hint on later runs", () => {
  const storage = memory();
  const first = render(storage);
  const set = vi.spyOn(first.store, "set");
  first.hint.dismiss();
  expect(first.root.hidden).toBe(true);
  expect(first.store.value.tapHintSeen).toBe(true);
  first.hint.dismiss();
  expect(set).toHaveBeenCalledTimes(1);

  dispose?.();
  const next = render(storage);
  expect(next.root.hidden).toBe(true);
});
