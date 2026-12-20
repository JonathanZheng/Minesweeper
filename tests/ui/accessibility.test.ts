import { expect, it } from "vitest";
import { DEFAULT_BINDINGS } from "../../src/contracts/input";
import { boardHelp } from "../../src/ui/labels";
import { themes } from "../../src/ui/tokens";

function luminance(hex: string) {
  const channels = [0, 2, 4].map((i) => {
    const value = parseInt(hex.slice(1 + i, 3 + i), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
}

it("keeps every digit readable on every theme without relying on colour", () => {
  for (const [name, theme] of Object.entries(themes)) {
    const { numbers, open } = theme.color;
    expect(Object.keys(numbers).sort(), name).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
    for (const [digit, ink] of Object.entries(numbers)) {
      expect(contrast(ink, open), name + " digit " + digit).toBeGreaterThanOrEqual(4.5);
    }
    expect(theme.weight.number, name).toBeGreaterThanOrEqual(700);
    expect(theme.size.number, name).toBeGreaterThanOrEqual(22);
  }
});

it("builds the board instructions from the current key bindings", () => {
  const defaults = boardHelp(DEFAULT_BINDINGS);
  expect(defaults).toContain("Space or Enter to reveal");
  expect(defaults).toContain("F, E or Q to flag");
  expect(defaults).toContain("C or R to chord");
  expect(defaults).toContain("Tab for the next safe cell");
  expect(defaults).toContain("H for a hint");
  expect(defaults).toContain("Escape or P to pause");
  const rebound = boardHelp({
    ...DEFAULT_BINDINGS,
    flag: ["KeyZ", "KeyE", "KeyQ"],
    chord: ["KeyX"],
    hint: ["KeyG"],
    pause: ["KeyB", "KeyP"],
  });
  expect(rebound).toContain("Z, E or Q to flag");
  expect(rebound).toContain("X to chord");
  expect(rebound).toContain("G for a hint");
  expect(rebound).toContain("B or P to pause");
  expect(rebound).not.toContain("H for a hint");
  expect(rebound).not.toContain("F, E or Q to flag");
});

it("keeps focus and text contrast above the threshold on every theme", () => {
  for (const [name, theme] of Object.entries(themes)) {
    const { focus, ink, base, sub, surface } = theme.color as unknown as Record<string, string | undefined>;
    const background = surface ?? base;
    expect(contrast(ink!, background!), name + " ink").toBeGreaterThanOrEqual(4.5);
    expect(contrast(focus!, background!), name + " focus").toBeGreaterThanOrEqual(3);
    if (sub) expect(contrast(sub!, background!), name + " sub").toBeGreaterThanOrEqual(3);
  }
});
