import type { Cell } from "../src/contracts/board";
import { createWorld } from "../src/engine";
import { createBoardRenderer } from "../src/render";

export interface FrameMeasurement {
  width: number;
  height: number;
  devicePixelRatio: number;
  frames: number;
  mean: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  fps: number;
}

declare global {
  interface Window {
    __frameBench?: FrameMeasurement;
  }
}

const params = new URLSearchParams(location.search);
const frames = Number(params.get("frames") ?? 240);
const warmup = Number(params.get("warmup") ?? 30);

const world = createWorld({ seed: 9182, density: 0.18 });
const board = createBoardRenderer(world);
const host = document.body;
const output = document.getElementById("result")!;
board.setCursor(world.origin);
board.setHint(world.nextSafeMove());
await board.mount(host);

function hiddenNearView(): Cell | null {
  const { centre } = board.viewport;
  const cx = Math.round(centre.x);
  const cy = Math.round(centre.y);
  for (let radius = 0; radius <= 6; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const cell = { x: cx + dx, y: cy + dy };
        if (world.view(cell).kind === "hidden") return cell;
      }
    }
  }
  return null;
}

function percentile(sorted: number[], fraction: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))]!;
}

function finish(intervals: number[]) {
  const sorted = [...intervals].sort((a, b) => a - b);
  const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  const measurement: FrameMeasurement = {
    width: window.innerWidth,
    height: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio,
    frames: intervals.length,
    mean,
    p50: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    p99: percentile(sorted, 0.99),
    max: sorted[sorted.length - 1]!,
    fps: 1000 / mean,
  };
  window.__frameBench = measurement;
  output.textContent =
    `${measurement.frames} frames at ${measurement.width}x${measurement.height} @${measurement.devicePixelRatio}x\n` +
    `mean ${mean.toFixed(2)} ms (${measurement.fps.toFixed(1)} fps), ` +
    `p50 ${measurement.p50.toFixed(2)}, p95 ${measurement.p95.toFixed(2)}, ` +
    `p99 ${measurement.p99.toFixed(2)}, max ${measurement.max.toFixed(2)} ms`;
  board.dispose();
}

let frame = 0;
let last = 0;
const intervals: number[] = [];

function step(now: number) {
  if (frame >= warmup && last) intervals.push(now - last);
  last = now;
  board.panBy(20, 0);
  const delta = 4 * Math.sin(frame / 20);
  board.zoomBy(window.innerWidth / 2, window.innerHeight / 2, Math.exp(-delta / 500));
  if (frame % 10 === 0) {
    const { centre } = board.viewport;
    const cell = { x: Math.round(centre.x), y: Math.round(centre.y) };
    world.toggleFlag(cell);
    board.setCursor(cell);
  }
  if (frame % 15 === 0) {
    const target = hiddenNearView();
    if (target) world.reveal(target);
    board.setHint(world.nextSafeMove());
  }
  frame++;
  if (frame < warmup + frames) requestAnimationFrame(step);
  else finish(intervals);
}

requestAnimationFrame(step);
