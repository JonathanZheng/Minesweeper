import { afterEach, expect, it, vi } from "vitest";
import { Container, Sprite, Texture } from "pixi.js";
import { createWorld } from "../../src/engine";
import { gameTheme, paletteTheme, warmTheme } from "../../src/ui/tokens";
import { createBoardRenderer } from "../../src/render";
import { BIOMES } from "../../src/biomes";

const stage = new Container();
const canvas = Object.assign(new EventTarget(), {
  style: {},
  getBoundingClientRect: () => ({ left: 20, top: 30, width: 520, height: 520 }),
});
vi.mock("pixi.js", async importOriginal => ({
  ...await importOriginal<typeof import("pixi.js")>(),
  Application: class {
    stage = stage;
    canvas = canvas;
    screen = { width: 520, height: 520 };
    renderer = { background: { color: "" }, resolution: 1, resize() {} };
    async init() {}
    render() {}
    destroy() { stage.removeChildren(); }
  },
}));

async function setup() {
  const world = createWorld({ seed: 1, density: 0.18 });
  const board = createBoardRenderer(world);
  let tick: FrameRequestCallback;
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { tick = fn; return 1; });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("window", { devicePixelRatio: 1, matchMedia: () => ({matches: false}) });
  vi.stubGlobal("Path2D", class {});
  const fills = new Map<Texture, string>();
  vi.stubGlobal("document", {
    fonts: { load: async () => [] },
    createElement() {
      const ctx = {
        fillStyle: "", translate() {}, scale() {}, beginPath() {}, roundRect() {}, fill() {},
        arc() {}, fillRect() {}, rotate() {}, measureText: () => ({}), fillText() {},
        stroke() {}, setLineDash() {}, createLinearGradient: () => ({ addColorStop() {} }),
      };
      return { getContext: () => ctx };
    },
  });
  vi.spyOn(Texture, "from").mockImplementation(source => {
    const texture = new Texture();
    fills.set(texture, (source as HTMLCanvasElement).getContext("2d")!.fillStyle as string);
    return texture;
  });
  await board.mount({ clientWidth: 520, clientHeight: 520, append() {} } as unknown as HTMLElement);
  const originGroup = stage.children[0]!.children.find(group => group.x === 0 && group.y === 0)!;
  const tile = (i: number) => (originGroup.children[i] as Sprite).texture;
  return { board, world, fills, tile, draw: () => tick(performance.now()) };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("pans by drag pixels and multiplies zoom around the client pointer", async () => {
  const { board } = await setup();
  board.panBy(104, -52);
  expect(board.viewport.centre).toEqual({ x: -2, y: 1 });
  const cell = board.pickCell(384, 238);
  board.zoomBy(384, 238, 2);
  expect(board.viewport.cellSize).toBe(104);
  expect(board.viewport.centre.x).toBeCloseTo(-1);
  expect(board.viewport.centre.y).toBeCloseTo(0.5);
  expect(board.pickCell(384, 238)).toEqual(cell);
  board.zoomBy(384, 238, 0.75);
  expect(board.viewport.cellSize).toBe(78);
  board.dispose();
});

it("recolours existing flags and the safe marker and rebuilds everything after context loss", async () => {
  const { board, world, fills, tile, draw } = await setup();
  world.toggleFlag({ x: 15, y: 15 });
  draw();
  const flag = tile(255);
  const open = tile(0);
  const marker = stage.children[1] as Sprite;
  const hint = marker.texture;
  const count = fills.size;
  expect(fills.get(flag)).toBe(warmTheme().color.accent);
  board.setAccent("sage");
  draw();
  expect(fills.size).toBe(count + 2);
  expect(tile(255)).not.toBe(flag);
  expect(fills.get(tile(255))).toBe(warmTheme("sage").color.accent);
  expect(marker.texture).not.toBe(hint);
  expect(tile(0)).toBe(open);
  const loss = new Event("webglcontextlost", { cancelable: true });
  canvas.dispatchEvent(loss);
  expect(loss.defaultPrevented).toBe(true);
  draw();
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  draw();
  expect(tile(0)).not.toBe(open);
  expect(fills.get(tile(255))).toBe(warmTheme("sage").color.accent);
  board.dispose();
  expect(canvas.dispatchEvent(new Event("webglcontextlost", {cancelable: true}))).toBe(true);
});

it("keeps relative zoom, pan and picking aligned when changing board size", async () => {
  const { board, draw, fills } = await setup();
  const count = fills.size;
  board.zoomAt(280, 290, 1.5);
  board.setLook({ tileSize: 80, gap: 3, numberScale: 100, fadeWidth: 14 });
  draw();
  expect(board.viewport.cellSize).toBe(120);
  board.panBy(120, -240);
  expect(board.pickCell(280, 290)).toEqual({ x: -1, y: 2 });
  const anchor = board.pickCell(400, 170);
  for (const [zoom, pitch] of [[0.1, 40], [4, 200], [1, 80]] as const) {
    board.zoomAt(400, 170, zoom);
    expect(board.viewport.cellSize).toBe(pitch);
    expect(board.pickCell(400, 170)).toEqual(anchor);
    draw();
  }
  expect(fills.size).toBe(count);
  board.dispose();
});

it("coalesces look changes, repaints once and reuses textures across overview zoom", async () => {
  const { board, draw, fills, tile, world } = await setup();
  const look = { tileSize: 24, gap: 4, numberScale: 60, fadeWidth: 10 };
  const initial = fills.size;
  const old = tile(0);
  board.setLook({ ...look, gap: 5 });
  board.setLook(look);
  draw();
  expect(tile(0)).not.toBe(old);
  expect(fills.size).toBe(initial * 2);
  const index = Array.from({ length: 256 }, (_, i) => i).find(i => {
    const cell = world.view({ x: i % 16, y: Math.floor(i / 16) });
    return cell.kind === "revealed" && cell.adjacentMines > 0;
  })!;
  expect(index).toBeDefined();
  const digit = tile(index);
  board.setLook({ ...look });
  board.zoomAt(280, 290, 0.5);
  draw();
  expect(tile(index)).not.toBe(digit);
  board.zoomBy(280, 290, 2);
  draw();
  expect(tile(index)).toBe(digit);
  expect(fills.size).toBe(initial * 2);
  board.dispose();
});

it("replaces only the affected digit or fade textures", async () => {
  const { board, fills, draw } = await setup();
  const initial = fills.size;
  const look = { tileSize: 52, gap: 3, numberScale: 75, fadeWidth: 14 };
  board.setLook(look);
  draw();
  expect(fills.size).toBe(initial + 8);
  board.setLook({ ...look, fadeWidth: 0 });
  draw();
  expect(fills.size).toBe(initial + 9);
  board.dispose();
});

it("repaints the mounted board when the theme changes with the same accent", async () => {
  const { board, fills, draw, tile } = await setup();
  const initial = tile(0);
  board.setTheme("paper", "ochre");
  draw();
  expect(tile(0)).not.toBe(initial);
  expect(fills.get(tile(0))).toBe(gameTheme("paper", "ochre").color.open);
  board.dispose();
});

it("uses a biome palette until it is cleared and restores the theme palette", async () => {
  const { board, fills, draw, tile } = await setup();
  const biome = paletteTheme(BIOMES[1]!.palette!);
  board.setPalette(biome);
  draw();
  expect(fills.get(tile(0))).toBe(biome.color.open);
  expect(stage.children.length).toBeGreaterThan(0);
  board.setPalette(null);
  draw();
  expect(fills.get(tile(0))).toBe(warmTheme().color.open);
  board.dispose();
});

it("rebuilds biome textures only when the colours they use change", async () => {
  const { board, fills, draw, tile, world } = await setup();
  const color = BIOMES[1]!.palette!;
  board.setPalette(paletteTheme(color));
  draw();
  const open = tile(0);
  const count = fills.size;
  board.setPalette(paletteTheme({ ...color }));
  draw();
  expect(tile(0)).toBe(open);
  expect(fills.size).toBe(count);

  world.toggleFlag({ x: 15, y: 15 });
  draw();
  board.setAccent("sage");
  board.setPalette(paletteTheme({ ...color, accent: warmTheme("sage").color.accent }));
  draw();
  expect(fills.size).toBe(count + 2);
  expect(tile(0)).toBe(open);
  expect(fills.get(tile(255))).toBe(warmTheme("sage").color.accent);

  board.setPalette(paletteTheme(BIOMES[2]!.palette!));
  draw();
  expect(tile(0)).not.toBe(open);
  board.dispose();
});
