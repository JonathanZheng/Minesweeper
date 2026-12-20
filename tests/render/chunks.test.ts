import { Container, Texture } from "pixi.js";
import { expect, it } from "vitest";
import { createWorld } from "../../src/engine";
import { createChunks } from "../../src/render";
import { visible } from "../../src/render/camera";

it("builds a 4K view, reuses chunks across jumps and repaints only dirty tiles", () => {
  const world = createWorld({ seed: 1, density: 0.18 });
  const field = new Container();
  let paints = 0;
  const pool = createChunks(world, field, () => {
    paints++;
    return Texture.WHITE;
  });
  const bounds = (x: number) => visible({ centre: { x, y: 0 }, cellSize: 26 }, 3840, 2160);
  const start = performance.now();
  pool.update(bounds(0));
  const cold = performance.now() - start;
  const groups = new Set(field.children);
  expect(groups.size).toBe(60);
  expect(field.children.reduce((n, group) => n + group.children.length, 0)).toBe(15360);
  paints = 0;
  const cell = { x: -35, y: -1 };
  world.toggleFlag(cell);
  pool.mark([cell, cell, {x: 1000, y: 0}]);
  expect(pool.update(bounds(0))).toBe(true);
  expect(paints).toBe(1);
  expect(pool.update(bounds(0))).toBe(false);
  const begin = performance.now();
  for (let i = 1; i <= 50; i++) pool.update(bounds(i * 16));
  const pan = (performance.now() - begin) / 50;
  console.log(`4K cold build ${cold.toFixed(2)} ms, mean six chunk pan ${pan.toFixed(2)} ms`);
  pool.update(bounds(-16000));
  expect(field.children.length).toBe(60);
  expect(field.children.every(group => groups.has(group))).toBe(true);
  pool.dispose();
  expect(field.children).toHaveLength(0);
  expect([...groups].every(group => group.destroyed)).toBe(true);
});
