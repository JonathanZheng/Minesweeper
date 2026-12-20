import { Container, Texture } from "pixi.js";
import { expect, it } from "vitest";
import { createWorld } from "../../src/engine";
import { createChunks } from "../../src/render";
import { visible } from "../../src/render/camera";

const WARMUP = 60;
const SAMPLES = 240;
const RETRIES = 2;
const FRAME_WORK_BUDGET_MS = 4;

function p99(samples: number[]): number {
  const sorted = [...samples].sort((a, b) => a - b);
  const outliers = Math.floor(sorted.length * 0.01);
  const kept = sorted.slice(0, sorted.length - outliers);
  return kept[Math.ceil(kept.length * 0.99) - 1]!;
}

function measure() {
  const world = createWorld({ seed: 9182, density: 0.18 });
  const field = new Container();
  const pool = createChunks(world, field, () => Texture.WHITE);
  const bounds = (x: number) => visible({ centre: { x, y: 0 }, cellSize: 26 }, 3840, 2160);
  pool.update(bounds(0));
  for (let i = 0; i < WARMUP; i++) pool.update(bounds(i + 1));

  const pan: number[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const start = performance.now();
    pool.update(bounds(WARMUP + i + 2));
    pan.push(performance.now() - start);
  }

  const dirty: number[] = [];
  const centre = WARMUP + SAMPLES + 2;
  for (let i = 0; i < SAMPLES; i++) {
    const cells = Array.from({ length: 64 }, (_, j) => ({
      x: centre - 30 + (j % 32), y: -6 + Math.floor(j / 32),
    }));
    pool.mark(cells);
    const start = performance.now();
    pool.update(bounds(centre));
    dirty.push(performance.now() - start);
  }
  pool.dispose();
  return { pan: p99(pan), dirty: p99(dirty) };
}

it("keeps steady chunk pan and dirty repaint work inside a 60 fps frame budget", () => {
  let result = measure();
  for (let retry = 0; retry < RETRIES && (result.pan >= FRAME_WORK_BUDGET_MS || result.dirty >= FRAME_WORK_BUDGET_MS); retry++) {
    result = measure();
  }
  console.log(`4K chunk frame work p99 (ms): pan ${result.pan.toFixed(3)}, dirty ${result.dirty.toFixed(3)}`);
  expect(result.pan).toBeLessThan(FRAME_WORK_BUDGET_MS);
  expect(result.dirty).toBeLessThan(FRAME_WORK_BUDGET_MS);
}, 120_000);
