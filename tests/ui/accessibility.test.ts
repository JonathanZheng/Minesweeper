import { expect, it } from "vitest";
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

it("keeps focus and text contrast above the threshold on every theme", () => {
  for (const [name, theme] of Object.entries(themes)) {
    const { focus, ink, base, sub, surface } = theme.color as unknown as Record<string, string | undefined>;
    const background = surface ?? base;
    expect(contrast(ink!, background!), name + " ink").toBeGreaterThanOrEqual(4.5);
    expect(contrast(focus!, background!), name + " focus").toBeGreaterThanOrEqual(3);
    if (sub) expect(contrast(sub!, background!), name + " sub").toBeGreaterThanOrEqual(3);
  }
});
