import type { Cell, World } from "../contracts/board";
import type { ShakeStyle } from "../feel";
import {
  warmAccentColor, type Appearance, type PaletteColors, type TileGradient, type WarmAccent,
} from "../ui/tokens";

export type BiomeId = "topsoil" | "cavern" | "abyss";
export type MusicLayerName = "pad" | "groove" | "drive";

export interface Biome {
  readonly id: BiomeId;
  readonly name: string;
  /** Deepest Chebyshev distance from the origin at which this biome starts. */
  readonly minDepth: number;
  readonly palette: PaletteColors;
  readonly musicLayer: {
    readonly name: MusicLayerName;
    /** Maps to AudioEngine.setIntensity, which mixes the rhythm, bass and lead layers. */
    readonly intensity: number;
  };
  readonly shake: ShakeStyle;
}

function flat(color: string): TileGradient {
  return { from: color, to: color, angle: 0 };
}

export const BIOMES: readonly Biome[] = [
  {
    id: "topsoil",
    name: "Topsoil",
    minDepth: 0,
    palette: {
      base: "#171a12",
      surface: "#1f2418",
      ink: "#f1ecda",
      sub: "#b8b49c",
      accent: "#e0bd6e",
      rule: "#4a513b",
      veil: "#e8dfbd0a",
      grid: "#171a12",
      open: "#1e2418",
      cover: { from: "#303a28", to: "#273021", angle: 155 },
      hover: "#3b4731",
      point: "#c8c2a8",
      flag: { from: "#303a28", to: "#273021", angle: 155 },
      cursor: { from: "#5a4e32", to: "#453c28", angle: 145 },
      focus: "#fff6d8",
      hint: "#294234",
      safe: "#a8e8bf",
      life: "#ffb09b",
      spent: "#8a8672",
      burst: "#9a3d2e",
      hit: "#ffe0bb",
      danger: "#ff9a84",
      wash: "#e07a5a24",
      numbers: {
        1: "#a9d6f5", 2: "#8fe3bd", 3: "#ffb296", 4: "#e2c0ff",
        5: "#ffd87f", 6: "#82e8ef", 7: "#ffa6c9", 8: "#fff2da",
      },
    },
    musicLayer: { name: "pad", intensity: 0.55 },
    shake: { name: "sway", frequency: 2, drift: 0.25, strength: 0.75, duration: 1.15 },
  },
  {
    id: "cavern",
    name: "Cavern",
    minDepth: 12,
    palette: {
      base: "#08181e",
      surface: "#0e232b",
      ink: "#e6f5f0",
      sub: "#a9c6c4",
      accent: "#77d8c2",
      rule: "#35636b",
      veil: "#9be6dd0e",
      grid: "#08181e",
      open: "#0d242c",
      cover: { from: "#133a44", to: "#0f3039", angle: 165 },
      hover: "#215661",
      point: "#b3d0cc",
      flag: { from: "#16414b", to: "#10333c", angle: 165 },
      cursor: flat("#2f5457"),
      focus: "#d8fff5",
      hint: "#12474c",
      safe: "#8ef4e1",
      life: "#ff9d85",
      spent: "#7f9fa1",
      burst: "#7a3326",
      hit: "#ffddc2",
      danger: "#ff9278",
      wash: "#ff8a6428",
      numbers: {
        1: "#93dcfb", 2: "#8ff0c4", 3: "#ffb89d", 4: "#dcc2ff",
        5: "#ffe08b", 6: "#7ef2f5", 7: "#ffb1d0", 8: "#f2fff9",
      },
    },
    musicLayer: { name: "groove", intensity: 0.75 },
    shake: { name: "rumble", frequency: 3, drift: 0.63, strength: 1, duration: 1 },
  },
  {
    id: "abyss",
    name: "Abyss",
    minDepth: 20,
    palette: {
      base: "#100a1c",
      surface: "#19122b",
      ink: "#f4ecff",
      sub: "#c0b0dc",
      accent: "#e2a8ff",
      rule: "#5a4780",
      veil: "#e4c9ff10",
      grid: "#100a1c",
      open: "#181028",
      cover: { from: "#2e2250", to: "#241a3f", angle: 150 },
      hover: "#3d2c66",
      point: "#cabbe4",
      flag: { from: "#2e2250", to: "#241a3f", angle: 150 },
      cursor: { from: "#5b3b5a", to: "#462e47", angle: 145 },
      focus: "#fbeaff",
      hint: "#2c2254",
      safe: "#b9f2ff",
      life: "#ff9fc4",
      spent: "#9182ab",
      burst: "#8f2d47",
      hit: "#ffe0ef",
      danger: "#ff8ab0",
      wash: "#ff7ab032",
      numbers: {
        1: "#a8d8ff", 2: "#97efd0", 3: "#ffb1a8", 4: "#e7c4ff",
        5: "#ffe082", 6: "#8cecff", 7: "#ffaed6", 8: "#f7efff",
      },
    },
    musicLayer: { name: "drive", intensity: 1 },
    shake: { name: "jolt", frequency: 3, drift: 1.35, strength: 1.2, duration: 0.8 },
  },
];

/** Deepest reach is the furthest opened or exploded cell measured with Chebyshev distance. */
export function depthOf(cell: Cell, origin: Cell = { x: 0, y: 0 }): number {
  return Math.max(Math.abs(cell.x - origin.x), Math.abs(cell.y - origin.y));
}

function opened(world: Pick<World, "view">, x: number, y: number): boolean {
  const kind = world.view({ x, y }).kind;
  return kind === "revealed" || kind === "exploded";
}

/** Depth already opened around the origin when the world is created. */
export function initialDepth(world: Pick<World, "view" | "origin">): number {
  const { origin } = world;
  let depth = 0;
  // The initial opening is a connected flood, so an empty ring ends the opened area.
  for (let ring = 0; ; ring++) {
    let found = false;
    if (ring === 0) {
      found = opened(world, origin.x, origin.y);
    } else {
      for (let dx = -ring; dx <= ring && !found; dx++) {
        found = opened(world, origin.x + dx, origin.y - ring) ||
          opened(world, origin.x + dx, origin.y + ring);
      }
      for (let dy = -ring + 1; dy < ring && !found; dy++) {
        found = opened(world, origin.x - ring, origin.y + dy) ||
          opened(world, origin.x + ring, origin.y + dy);
      }
    }
    if (!found) break;
    depth = ring;
  }
  return depth;
}

/** Paper and High contrast keep the player's appearance; Warm keeps the chosen accent. */
export function paletteForBiome(
  biome: Biome,
  appearance: Appearance,
  accent: WarmAccent,
): PaletteColors | null {
  if (appearance !== "warm" || biome.id === "topsoil") return null;
  return { ...biome.palette, accent: warmAccentColor(accent) };
}

export function biomeForDepth(depth: number): Biome {
  let found = BIOMES[0]!;
  for (const biome of BIOMES) {
    if (depth >= biome.minDepth) found = biome;
  }
  return found;
}

export interface BiomeTransition {
  readonly changed: boolean;
  readonly from: Biome;
  readonly to: Biome;
  readonly fromDepth: number;
  readonly toDepth: number;
}

export interface BiomeTracker {
  readonly biome: Biome;
  readonly depth: number;
  observe(depth: number): BiomeTransition;
}

/** Follows the deepest reach so biomes only advance as the player goes deeper. */
export function trackBiome(initialDepth = 0): BiomeTracker {
  let depth = initialDepth;
  let current = biomeForDepth(initialDepth);
  return {
    get biome() { return current; },
    get depth() { return depth; },
    observe(nextDepth: number): BiomeTransition {
      const fromDepth = depth;
      const from = current;
      if (nextDepth > depth) {
        depth = nextDepth;
        current = biomeForDepth(depth);
      }
      return { changed: current !== from, from, to: current, fromDepth, toDepth: depth };
    },
  };
}
