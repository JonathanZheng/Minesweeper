import { Texture } from "pixi.js";
import type { CellView } from "../contracts/board";
import type { BoardLook } from "../ui/boardLook";
import { warmTheme } from "../ui/tokens";

export const digitThreshold = 14;

type WarmTheme = ReturnType<typeof warmTheme>;

export function makeTiles(theme: WarmTheme, look: BoardLook) {
  const half = theme.tileSize / 2;
  const pitch = theme.tileSize + look.gap;

  function texture(draw: (ctx: CanvasRenderingContext2D) => void) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    ctx.translate(128, 128);
    ctx.scale(256 / pitch, 256 / pitch);
    draw(ctx);
    const result = Texture.from(canvas, true);
    result.source.autoGenerateMipmaps = true;
    return result;
  }

  function shape(ctx: CanvasRenderingContext2D, inset = 0) {
    const r = half - inset;
    ctx.beginPath();
    ctx.roundRect(-r, -r, r * 2, r * 2, theme.radius.tile - inset);
  }

  function tile(color: string, detail?: (ctx: CanvasRenderingContext2D) => void) {
    return texture(ctx => {
      shape(ctx);
      ctx.fillStyle = color;
      ctx.fill();
      detail?.(ctx);
    });
  }

  function accentTiles(ink: WarmTheme["color"]) {
    const flagged = tile(ink.flag.from, ctx => {
      ctx.fillStyle = ink.accent;
      ctx.fill(new Path2D("M-8 10V-10H-6V-9H9L5 -4L9 1H-6V10Z"));
    });
    const hint = texture(ctx => {
      shape(ctx, 2);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = ink.safe;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    return { flagged, hint };
  }

  const ink = theme.color;
  let accent = accentTiles(ink);
  const hidden = tile(ink.cover.from);
  const open = tile(ink.open);
  const exploded = tile(ink.burst, ctx => {
    ctx.fillStyle = ink.hit;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(-1.2, -11, 2.4, 6);
      ctx.rotate(Math.PI / 4);
    }
  });
  const makeDigits = (scale: number) => Object.values(ink.numbers).map((color, i) => tile(ink.open, ctx => {
    ctx.fillStyle = color;
    ctx.font = `${theme.weight.number} ${theme.size.number * scale / 100}px ${theme.font.display}`;
    ctx.textAlign = "center";
    const digit = String(i + 1);
    const metrics = ctx.measureText(digit);
    ctx.fillText(digit, 0, (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2);
  }));
  const overview = Object.values(ink.numbers).map(color => tile(ink.open, ctx => {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = color;
    ctx.fill();
  }));
  const cursor = texture(ctx => {
    shape(ctx);
    ctx.strokeStyle = ink.focus;
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  const makeFade = (width: number) => texture(ctx => {
    if (!width) return;
    for (let i = 0; i < 4; i++) {
      const gradient = ctx.createLinearGradient(0, -pitch / 2, 0, pitch * (width / 100 - 0.5));
      for (let j = 0; j <= 16; j++) {
        const t = j / 16;
        const opacity = Math.round(255 * (1 - t * t * (3 - 2 * t)));
        gradient.addColorStop(t, ink.base + opacity.toString(16).padStart(2, "0"));
      }
      ctx.fillStyle = gradient;
      ctx.fillRect(-pitch / 2, -pitch / 2, pitch, pitch);
      ctx.rotate(Math.PI / 2);
    }
  });
  let digits = makeDigits(look.numberScale);
  let fade = makeFade(look.fadeWidth);
  return {
    cursor,
    get fade() { return fade; },
    setFade(width: number) {
      fade.destroy(true);
      fade = makeFade(width);
    },
    setNumberScale(scale: number) {
      for (const digit of digits) digit.destroy(true);
      digits = makeDigits(scale);
    },
    get hint() { return accent.hint; },
    setAccent(next: WarmTheme) {
      const old = accent;
      accent = accentTiles(next.color);
      old.flagged.destroy(true);
      old.hint.destroy(true);
    },
    get(view: CellView, size: number) {
      switch (view.kind) {
        case "hidden": return hidden;
        case "flagged": return accent.flagged;
        case "exploded": return exploded;
        case "revealed": return (size < digitThreshold ? overview : digits)[view.adjacentMines - 1] ?? open;
      }
    },
    destroy() {
      for (const item of [hidden, open, accent.flagged, exploded, ...digits, ...overview, cursor, accent.hint, fade])
        item.destroy(true);
    },
  };
}
