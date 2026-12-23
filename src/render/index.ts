import { Application, Container, Sprite, type Texture } from "pixi.js";
// Replaces the shader sync code Pixi builds with new Function, so the CSP can omit unsafe-eval.
import "pixi.js/unsafe-eval";
import { CHUNK_SIZE, type CellView, type Cell, type World } from "../contracts/board";
import type { BoardRenderer, FeelView, Viewport } from "../contracts/render";
import { gameTheme, type Appearance, type GameTheme, type WarmAccent } from "../ui/tokens";
import { BASE_SIZE, clampSize, pick, visible, zoomAt } from "./camera";
import { Chunks } from "./chunks";
import { defaultLook, type BoardLook } from "../ui/boardLook";
export type { BoardLook } from "../ui/boardLook";
import { digitThreshold, makeTiles } from "./tiles";

export { BASE_SIZE, MAX_ZOOM, MIN_ZOOM } from "./camera";

function sprite(texture: Texture) {
  const item = new Sprite(texture);
  item.anchor.set(0.5);
  item.setSize(1);
  return item;
}

export function createChunks(world: World, field: Container, lookup: (state: CellView) => Texture) {
  return new Chunks(world, () => {
    const group = new Container();
    const cells = Array.from({ length: CHUNK_SIZE ** 2 }, (_, i) => {
      const item = sprite(lookup({kind: "hidden"}));
      item.position.set(i % CHUNK_SIZE, Math.floor(i / CHUNK_SIZE));
      return group.addChild(item);
    });
    return {
      place(x, y) {
        group.position.set(x, y);
        field.addChild(group);
      },
      paint(index, cell) {
        cells[index]!.texture = lookup(world.view(cell));
      },
      release() { group.removeFromParent(); },
      destroy() { group.destroy({children: true}); },
    };
  });
}

export function createBoardRenderer(world: World): BoardRenderer & FeelView & {
  setLook(look: BoardLook): void;
  setTheme(theme: Appearance, accent: WarmAccent): void;
  setPalette(theme: GameTheme | null): void;
  setAccent(name: WarmAccent): void;
  panBy(dxPx: number, dyPx: number): void;
  zoomBy(clientX: number, clientY: number, factor: number): void;
  zoomAt(clientX: number, clientY: number, zoom: number): void;
  setHint(cell: Cell | null): void;
  setReducedMotion(value: boolean): void;
} {
  let look = defaultLook;
  let view: Viewport = { centre: world.origin, cellSize: BASE_SIZE };
  let app: Application | undefined;
  let disposed = false;
  let started = false;
  let cleanup = () => {};
  let redraw = true;
  let appearance: Appearance = "warm";
  let accent: WarmAccent = "ochre";
  let palette: GameTheme | null = null;
  // Palette colours that need every texture rebuilt. The accent only needs setAccent's.
  let paletteKey = "";
  const currentTheme = () => palette ?? gameTheme(appearance, accent);
  let target: Cell | null = null;
  let reduced: boolean | undefined;
  let cursor: Cell | null = null;
  let hint: Cell | null = null;
  const field = new Container();
  let tiles: ReturnType<typeof makeTiles>;
  const chunks = createChunks(world, field, state => tiles.get(state, view.cellSize));

  function setViewport(next: Viewport) {
    target = null;
    view = { centre: {...next.centre}, cellSize: clampSize(next.cellSize, look.tileSize) };
    redraw = true;
  }

  async function mount(parent: HTMLElement) {
    if (started || disposed) throw new Error("Create a new renderer for each mount");
    started = true;
    const instance = new Application();
    const theme = currentTheme();
    await Promise.all([
      instance.init({ preference: "webgl", autoStart: false, autoDensity: true,
        resolution: window.devicePixelRatio, width: parent.clientWidth, height: parent.clientHeight,
        background: theme.color.base, eventMode: "none" }),
      document.fonts.load(`${theme.weight.number} ${theme.size.number}px ${theme.font.display}`).catch(() => []),
    ]);
    if (disposed) return instance.destroy(true);
    app = instance;
    let paintedTheme = appearance;
    instance.renderer.background.color = currentTheme().color.base;
    let paintedAccent = accent;
    let paintedPalette = paletteKey;
    tiles = makeTiles(currentTheme(), look);
    let paintedLook = look;
    let overview = view.cellSize < digitThreshold;
    const ring = sprite(tiles.cursor);
    const marker = sprite(tiles.hint);
    const fade = sprite(tiles.fade);
    instance.stage.addChild(field, marker, ring, fade);
    instance.canvas.style.display = "block";
    parent.append(instance.canvas);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let previousWidth = -1;
    let previousHeight = -1;
    let frame = 0;
    let last = performance.now();
    let lost = false;
    let rebuild = false;
    function onLost(event: Event) {
      event.preventDefault();
      lost = true;
    }
    function onRestored() {
      lost = false;
      rebuild = true;
    }
    instance.canvas.addEventListener("webglcontextlost", onLost);
    instance.canvas.addEventListener("webglcontextrestored", onRestored);

    function draw(now: number) {
      if (lost) {
        frame = requestAnimationFrame(draw);
        return;
      }
      if (paintedTheme !== appearance || paintedPalette !== paletteKey) {
        paintedTheme = appearance;
        paintedPalette = paletteKey;
        rebuild = true;
        instance.renderer.background.color = currentTheme().color.base;
      }
      const nextOverview = view.cellSize < digitThreshold;
      if (rebuild || paintedLook !== look || paintedAccent !== accent || overview !== nextOverview) {
        const nextTheme = currentTheme();
        if (rebuild || paintedLook.gap !== look.gap) {
          const old = tiles;
          tiles = makeTiles(nextTheme, look);
          ring.texture = tiles.cursor;
          old.destroy();
        } else {
          if (paintedAccent !== accent) tiles.setAccent(nextTheme);
          if (paintedLook.numberScale !== look.numberScale) tiles.setNumberScale(look.numberScale);
          if (paintedLook.fadeWidth !== look.fadeWidth) tiles.setFade(look.fadeWidth);
        }
        fade.texture = tiles.fade;
        marker.texture = tiles.hint;
        if (rebuild || paintedLook.gap !== look.gap || paintedLook.numberScale !== look.numberScale ||
            paintedAccent !== accent || overview !== nextOverview) chunks.repaint();
        rebuild = false;
        paintedLook = look;
        overview = nextOverview;
        paintedAccent = accent;
        redraw = true;
      }
      const requestedWidth = parent.clientWidth;
      const requestedHeight = parent.clientHeight;
      const { renderer } = instance;
      if (requestedWidth !== previousWidth || requestedHeight !== previousHeight ||
          renderer.resolution !== window.devicePixelRatio) {
        previousWidth = requestedWidth;
        previousHeight = requestedHeight;
        renderer.resize(requestedWidth, requestedHeight, window.devicePixelRatio);
        redraw = true;
      }
      // Pixi rounds the backing dimensions at fractional device pixel ratios.
      const { width, height } = instance.screen;
      const size = view.cellSize;
      if (target) {
        const dx = target.x - view.centre.x;
        const dy = target.y - view.centre.y;
        const stop = (reduced ?? motion.matches) || Math.hypot(dx, dy) * size < 0.1;
        const amount = stop ? 1 : 1 - Math.exp(-(now - last) / theme.duration.hover);
        view = { cellSize: size, centre: {
          x: view.centre.x + dx * amount, y: view.centre.y + dy * amount,
        }};
        if (stop) target = null;
        redraw = true;
      }
      last = now;
      if (chunks.update(visible(view, width, height)) || redraw) {
        field.scale.set(size);
        field.position.set(width / 2 - view.centre.x * size, height / 2 - view.centre.y * size);
        for (const [item, cell] of [[ring, cursor], [marker, hint]] as const) {
          item.visible = !!cell;
          if (!cell) continue;
          item.setSize(size);
          item.position.set(width / 2 + (cell.x - view.centre.x) * size,
            height / 2 + (cell.y - view.centre.y) * size);
        }
        fade.position.set(width / 2, height / 2);
        fade.setSize(width, height);
        instance.render();
        redraw = false;
      }
      frame = requestAnimationFrame(draw);
    }
    cleanup = () => {
      cancelAnimationFrame(frame);
      instance.canvas.removeEventListener("webglcontextlost", onLost);
      instance.canvas.removeEventListener("webglcontextrestored", onRestored);
      instance.destroy(true, {children: true});
      tiles.destroy();
      app = undefined;
    };
    draw(last);
  }

  function applyZoom(x: number, y: number, zoom: number) {
    if (!app) return;
    const rect = app.canvas.getBoundingClientRect();
    setViewport(zoomAt(view, {
      x: ((x - rect.left) / rect.width - 0.5) * app.screen.width,
      y: ((y - rect.top) / rect.height - 0.5) * app.screen.height,
    }, zoom, look.tileSize));
  }

  return {
    mount, setViewport,
    setShakeOffset(x, y) {
      if (app) app.canvas.style.translate = x || y ? x + "px " + y + "px" : "";
    },
    get viewport() { return view; },
    pickCell(x, y) {
      return app ? pick(view, app.canvas.getBoundingClientRect(), x, y, app.screen.width, app.screen.height) : null;
    },
    setLook(next) {
      if (look === next) return;
      if (look.tileSize !== next.tileSize) {
        view = { centre: view.centre, cellSize: view.cellSize / look.tileSize * next.tileSize };
        redraw = true;
      }
      look = next;
    },
    setTheme(theme, choice) { appearance = theme; accent = choice; },
    setPalette(theme) {
      palette = theme;
      paletteKey = theme ? JSON.stringify({ ...theme.color, accent: "" }) : "";
    },
    setAccent(name) { accent = name; },
    panBy(dxPx, dyPx) {
      const { centre, cellSize } = view;
      setViewport({ cellSize, centre: {
        x: centre.x - dxPx / cellSize, y: centre.y - dyPx / cellSize,
      }});
    },
    zoomAt: applyZoom,
    zoomBy(x, y, factor) { applyZoom(x, y, view.cellSize * factor / look.tileSize); },
    follow(cell) {
      if (!app) return;
      if (Math.abs(cell.x - view.centre.x) * view.cellSize >= app.screen.width * 0.32 ||
          Math.abs(cell.y - view.centre.y) * view.cellSize >= app.screen.height * 0.32) target = cell;
    },
    setReducedMotion(value) { reduced = value; },
    setCursor(cell) { cursor = cell; redraw = true; },
    setHint(cell) { hint = cell; redraw = true; },
    markDirty(cells) { chunks.mark(cells); },
    dispose() {
      if (disposed) return;
      disposed = true;
      chunks.dispose();
      cleanup();
    },
  };
}
