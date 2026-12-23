// @vitest-environment jsdom
import { expect, it } from "vitest";
import { BIOMES, biomeForDepth, depthOf, paletteForBiome, trackBiome } from "../../src/biomes";
import { applyPalette, paletteTheme, warmAccents, type WarmAccent } from "../../src/ui/tokens";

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

it("defines three biomes with distinct data in one place", () => {
  expect(BIOMES.map((biome) => biome.id)).toEqual(["topsoil", "cavern", "abyss"]);
  expect(BIOMES[0]!.minDepth).toBe(0);
  for (let i = 1; i < BIOMES.length; i++) {
    expect(BIOMES[i]!.minDepth).toBeGreaterThan(BIOMES[i - 1]!.minDepth);
  }
  expect(new Set(BIOMES.map((biome) => biome.name)).size).toBe(3);
  // Topsoil has no palette: it keeps the player's chosen theme.
  expect(BIOMES[0]!.palette).toBeNull();
  expect(new Set(BIOMES.slice(1).map((biome) => JSON.stringify(biome.palette))).size).toBe(2);
  expect(new Set(BIOMES.map((biome) => biome.musicLayer.name)).size).toBe(3);
  expect(new Set(BIOMES.map((biome) => biome.musicLayer.intensity)).size).toBe(3);
  expect(new Set(BIOMES.map((biome) => biome.shake.name)).size).toBe(3);
  for (const biome of BIOMES) {
    expect(biome.musicLayer.intensity).toBeGreaterThanOrEqual(0);
    expect(biome.musicLayer.intensity).toBeLessThanOrEqual(1);
  }
  expect(BIOMES[0]!.musicLayer.intensity).toBeGreaterThan(0.45);
  expect(BIOMES[2]!.shake.frequency).toBeLessThanOrEqual(3);
});

it("measures depth as Chebyshev distance from the origin", () => {
  expect(depthOf({ x: 0, y: 0 })).toBe(0);
  expect(depthOf({ x: 3, y: -7 })).toBe(7);
  expect(depthOf({ x: -12, y: 4 })).toBe(12);
  expect(depthOf({ x: 9, y: -9 }, { x: 4, y: 1 })).toBe(10);
});

it("chooses a biome at each depth boundary", () => {
  const [topsoil, cavern, abyss] = BIOMES;
  expect(biomeForDepth(0)).toBe(topsoil);
  expect(biomeForDepth(-4)).toBe(topsoil);
  expect(biomeForDepth(topsoil!.minDepth)).toBe(topsoil);
  expect(biomeForDepth(cavern!.minDepth - 1)).toBe(topsoil);
  expect(biomeForDepth(cavern!.minDepth)).toBe(cavern);
  expect(biomeForDepth(abyss!.minDepth - 1)).toBe(cavern);
  expect(biomeForDepth(abyss!.minDepth)).toBe(abyss);
  expect(biomeForDepth(100000)).toBe(abyss);
});

it("reports biome transitions only when the deepest reach crosses a boundary", () => {
  const [topsoil, cavern, abyss] = BIOMES;
  const tracker = trackBiome();
  expect(tracker.biome).toBe(topsoil);
  expect(tracker.depth).toBe(0);
  expect(tracker.observe(4)).toMatchObject({ changed: false, from: topsoil, to: topsoil, toDepth: 4 });
  expect(tracker.observe(3)).toMatchObject({ changed: false, from: topsoil, to: topsoil, toDepth: 4 });
  expect(tracker.observe(cavern!.minDepth)).toMatchObject({
    changed: true, from: topsoil, to: cavern, fromDepth: 4, toDepth: cavern!.minDepth,
  });
  expect(tracker.observe(cavern!.minDepth + 2)).toMatchObject({ changed: false, to: cavern });
  expect(tracker.observe(abyss!.minDepth)).toMatchObject({
    changed: true, from: cavern, to: abyss,
    fromDepth: cavern!.minDepth + 2, toDepth: abyss!.minDepth,
  });
  expect(tracker.observe(2)).toMatchObject({ changed: false, from: abyss, to: abyss, toDepth: abyss!.minDepth });
  expect(tracker.observe(abyss!.minDepth + 50)).toMatchObject({ changed: false, to: abyss });
});

it("jumps straight to the deepest biome crossed in one step", () => {
  const [topsoil, , abyss] = BIOMES;
  const tracker = trackBiome();
  expect(tracker.observe(abyss!.minDepth + 3)).toMatchObject({
    changed: true, from: topsoil, to: abyss, toDepth: abyss!.minDepth + 3,
  });
});

it("keeps text and every board digit readable in every biome palette", () => {
  for (const biome of BIOMES.slice(1)) {
    const { color } = paletteTheme(biome.palette!);
    for (const background of [color.base, color.surface, color.cover.from]) {
      for (const ink of [color.ink, color.sub, color.accent]) {
        expect(contrast(ink, background), biome.id + " " + ink + " on " + background)
          .toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(color.base, color.accent), biome.id + " button text").toBeGreaterThanOrEqual(4.5);
    expect(contrast(color.focus, color.base), biome.id + " focus").toBeGreaterThanOrEqual(3);
    expect(Object.values(color.numbers)).toHaveLength(8);
    for (const [digit, ink] of Object.entries(color.numbers)) {
      expect(contrast(ink, color.open), biome.id + " digit " + digit).toBeGreaterThanOrEqual(4.5);
    }
  }
});

it("only applies biome palettes in Warm and keeps the selected accent", () => {
  const [, cavern, abyss] = BIOMES;
  expect(paletteForBiome(BIOMES[0]!, "warm", "sage")).toBeNull();
  for (const appearance of ["paper", "contrast"] as const) {
    for (const biome of BIOMES) {
      expect(paletteForBiome(biome, appearance, "sage"), appearance).toBeNull();
    }
  }
  for (const choice of Object.keys(warmAccents) as WarmAccent[]) {
    for (const biome of [cavern!, abyss!]) {
      const palette = paletteForBiome(biome, "warm", choice)!;
      expect(palette.base).toBe(biome.palette!.base);
      expect(palette.numbers).toEqual(biome.palette!.numbers);
      expect(palette.accent).toBe("#" + warmAccents[choice].toString(16).padStart(6, "0"));
      for (const background of [palette.base, palette.surface, palette.cover.from]) {
        expect(contrast(palette.accent, background), biome.id + " " + choice + " on " + background)
          .toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(palette.base, palette.accent), biome.id + " " + choice + " button")
        .toBeGreaterThanOrEqual(4.5);
    }
  }
});

it("applies and clears a biome palette through CSS custom properties", () => {
  const root = document.documentElement;
  const cavern = BIOMES[1]!;
  const colors = cavern.palette!;
  applyPalette(root, colors);
  expect(root.style.getPropertyValue("--base")).toBe(colors.base);
  expect(root.style.getPropertyValue("--ink")).toBe(colors.ink);
  expect(root.style.getPropertyValue("--accent")).toBe(colors.accent);
  expect(root.style.getPropertyValue("--cover")).toBe(colors.cover.from);
  expect(root.style.getPropertyValue("--cover")).toMatch(/^#[0-9a-f]{6}$/);
  expect(root.style.getPropertyValue("--one")).toBe(colors.numbers[1]);
  expect(root.style.getPropertyValue("--eight")).toBe(colors.numbers[8]);
  applyPalette(root, null);
  expect(root.style.getPropertyValue("--base")).toBe("");
  expect(root.style.getPropertyValue("--cover")).toBe("");
  expect(root.style.getPropertyValue("--one")).toBe("");
});
