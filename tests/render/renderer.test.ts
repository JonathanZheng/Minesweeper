import { afterEach, expect, it, vi } from "vitest";
import { Container, Sprite, Texture } from "pixi.js";
import { createWorld } from "../../src/engine";
import { warmTheme } from "../../src/ui/tokens";
import { createBoardRenderer } from "../../src/render";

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
    renderer = { resolution: 1, resize() {} };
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
