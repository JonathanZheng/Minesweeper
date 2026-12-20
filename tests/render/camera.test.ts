import { expect, it } from "vitest";
import { pick, visible, zoomAt } from "../../src/render/camera";

const rect = { left: 29, top: 15, width: 800, height: 600 } as DOMRectReadOnly;

it("round trips tile centres across negative and distant pans and scaled client rectangles", () => {
  for (let i = -100; i <= 100; i++) {
    const centre = { x: i * 10533.75, y: -i * 43.125 };
    const cellSize = 26 + Math.abs(i) * 1.04;
    const cell = { x: Math.round(centre.x) - 2, y: Math.round(centre.y) + 1 };
    const x = 429 + (cell.x - centre.x) * cellSize / 2;
    const y = 315 + (cell.y - centre.y) * cellSize / 2;
    expect(pick({ centre, cellSize }, rect, x, y, 1600, 1200)).toEqual(cell);
  }
});

it("uses half open edges and excludes the outside", () => {
  const view = { centre: { x: -1, y: 0 }, cellSize: 50 };
  expect(pick(view, rect, 404, 315)).toEqual({ x: -1, y: 0 });
  expect(pick(view, rect, 403.99, 315)?.x).toBe(-2);
  expect(pick(view, rect, 829, 315)).toBeNull();
  expect(pick(view, rect, 29, 615)).toBeNull();
});

it("clamps zoom before preserving the pointer anchor", () => {
  const view = { centre: { x: -17, y: 12 }, cellSize: 52 };
  for (const zoom of [0.1, 0.75, 2, 3]) {
    const next = zoomAt(view, { x: 240, y: -97 }, zoom);
    expect(next.cellSize).toBe(Math.max(26, Math.min(130, zoom * 52)));
    expect(next.centre.x + 240 / next.cellSize).toBeCloseTo(-17 + 240 / 52);
    expect(next.centre.y - 97 / next.cellSize).toBeCloseTo(12 - 97 / 52);
  }
});

it("excludes chunks that only touch an edge", () => {
  const view = { centre: { x: -8.5, y: 7.5 }, cellSize: 52 };
  expect(visible(view, 832, 832)).toEqual({ left: -1, right: 0, top: 0, bottom: 1 });
  expect(visible(view, 833, 833)).toEqual({ left: -2, right: 1, top: -1, bottom: 2 });
});
