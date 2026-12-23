import { expect, it } from "vitest";
import { Feel } from "../../src/feel";
import { BIOMES } from "../../src/biomes";

it("uses each biome's shake style and default behaviour when none is set", () => {
  const times = (style: (typeof BIOMES)[number]["shake"] | undefined) => {
    const feel = new Feel(() => 0.05);
    if (style) feel.setShakeStyle(style);
    feel.shake({ strength: 0.1, durationMs: 200 });
    feel.sample(26);
    return [feel.x, feel.y];
  };
  const defaultMotion = times(undefined);
  const [topsoil, cavern, abyss] = BIOMES.map((biome) => times(biome.shake));
  expect(new Set([defaultMotion, topsoil, cavern, abyss].map((point) => JSON.stringify(point))).size)
    .toBeGreaterThanOrEqual(3);
});

it("still drops shake for every biome style with reduced motion", () => {
  for (const biome of BIOMES) {
    const feel = new Feel(() => 0);
    feel.setShakeStyle(biome.shake);
    feel.setReducedMotion(true);
    feel.event({ type: "mineHit", cell: { x: 1, y: 2 }, livesLeft: 1 });
    feel.sample(52);
    expect([feel.x, feel.y], biome.id).toEqual([0, 0]);
  }
});
