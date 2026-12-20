// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { setupPalette } from "../../src/ui/palette";

const colours = [
  ["ochre", "Ochre"],
  ["sage", "Sage"],
  ["clay", "Clay"],
  ["dustyBlue", "Dusty blue"],
  ["bone", "Bone"],
] as const;

function render() {
  document.body.innerHTML = `
    <div id="root">
      <button aria-expanded="false" aria-controls="panel">
        <span data-accent-name>Ochre</span>
      </button>
      <div class="palette-swatches" id="panel" hidden>
        ${colours
          .map(
            ([value, name], i) =>
              `<button data-colour="${value}" title="${name}" aria-label="${name}" aria-pressed="${i === 0}"></button>`,
          )
          .join("")}
      </div>
    </div>`;
  const root = document.getElementById("root")!;
  const select = vi.fn();
  const palette = setupPalette(root, select);
  return {
    root,
    select,
    palette,
    toggle: root.querySelector<HTMLButtonElement>("[aria-expanded]")!,
    panel: root.querySelector<HTMLElement>(".palette-swatches")!,
    swatches: Array.from(root.querySelectorAll<HTMLButtonElement>("[data-colour]")),
    label: root.querySelector<HTMLElement>("[data-accent-name]")!,
  };
}

function key(target: Element, name: string) {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

it("expands the swatches in place and focuses the selected colour", () => {
  const { toggle, panel, swatches } = render();
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(panel.hidden).toBe(true);
  toggle.click();
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(panel.hidden).toBe(false);
  expect(document.activeElement).toBe(swatches[0]);
});

it("moves between swatches with arrow keys and wraps around", () => {
  const { toggle, swatches } = render();
  toggle.click();
  swatches[0]!.focus();
  key(swatches[0]!, "ArrowRight");
  expect(document.activeElement).toBe(swatches[1]);
  key(swatches[1]!, "ArrowDown");
  expect(document.activeElement).toBe(swatches[2]);
  key(swatches[2]!, "ArrowLeft");
  expect(document.activeElement).toBe(swatches[1]);
  key(swatches[1]!, "ArrowUp");
  expect(document.activeElement).toBe(swatches[0]);
  key(swatches[0]!, "ArrowLeft");
  expect(document.activeElement).toBe(swatches[4]);
  key(swatches[4]!, "ArrowRight");
  expect(document.activeElement).toBe(swatches[0]);
});

it("collapses on Escape and keeps focus on the expand button", () => {
  const { toggle, panel, swatches } = render();
  toggle.click();
  const event = key(swatches[2]!, "Escape");
  expect(event.defaultPrevented).toBe(true);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(panel.hidden).toBe(true);
  expect(document.activeElement).toBe(toggle);
});

it("selects a colour, collapses and returns focus to the expand button", () => {
  const { toggle, panel, swatches, select } = render();
  toggle.click();
  swatches[3]!.click();
  expect(select).toHaveBeenCalledWith("dustyBlue");
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(panel.hidden).toBe(true);
  expect(document.activeElement).toBe(toggle);
});

it("syncs the pressed swatch and the accent name", () => {
  const { palette, swatches, label } = render();
  palette.sync("clay");
  expect(swatches.map((button) => button.getAttribute("aria-pressed"))).toEqual([
    "false",
    "false",
    "true",
    "false",
    "false",
  ]);
  expect(label.textContent).toBe("Clay");
});
