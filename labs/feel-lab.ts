import { createEventBus, type GameEvent } from "../src/contracts/events";
import { createWorld } from "../src/engine";
import { createBoardRenderer, BASE_SIZE, MIN_ZOOM } from "../src/render";
import { tokens } from "../src/ui/tokens";
import { mountFeel } from "../src/feel/mount";

const host = document.querySelector("main")!;
const nav = document.querySelector("nav")!;
const world = createWorld({ seed: 1, density: .18 });
const cell = world.origin;
const view = createBoardRenderer(world);
view.setViewport({ centre: cell, cellSize: BASE_SIZE * MIN_ZOOM });
await view.mount(host);
const audio = new AudioContext();
const bus = createEventBus();
const { feel } = mountFeel(host, view, bus, () => audio.currentTime, () => 4);
const reduced = document.querySelector("input")!;
reduced.checked = feel.settings.reducedMotion;
reduced.onchange = () => feel.setReducedMotion(reduced.checked);
nav.style.color = tokens.color.ink;
function action(name: string, run: () => void) {
  const button = nav.appendChild(document.createElement("button"));
  button.textContent = name;
  button.style.background = tokens.color.cover.from;
  button.style.color = tokens.color.ink;
  button.onclick = async () => {
    await audio.resume();
    run();
  };
}
const timing = { grade: "perfect", errorSeconds: 0 } as const;
function trigger(name: string, event: GameEvent) {
  action(name, () => bus.emit(event));
}
for (const beat of [1, 0]) {
  action(beat ? "Beat" : "Downbeat", () => bus.emit({ type: "beat",
    tick: { beat, beatInBar: beat, bar: 0, audioTime: audio.currentTime } }));
}
// Repeat the same repaint load even after the origin is already open.
const patch = Array.from({ length: 256 }, (_, i) => ({
  x: cell.x + i % 16 - 8, y: cell.y + Math.floor(i / 16) - 8,
}));
action("Cascade", () => {
  world.reveal(cell);
  view.markDirty(patch);
  bus.emit({ type: "reveal", opened: 40, cell, cascade: true, adjacentMines: 0,
    timing: { grade: "good", errorSeconds: .06 } });
});
trigger("Perfect chord", { type: "chord", cell, opened: 3, timing });
trigger("Perfect run", { type: "comboChanged", combo: 4, multiplier: 2, broke: false });
trigger("Mine", { type: "mineHit", cell, livesLeft: 2 });
trigger("Lost life", { type: "dangerAdvanced", distanceToPlayer: 0, line: 0 });
trigger("Game over", { type: "gameOver", score: 0, cellsRevealed: 0, bestCombo: 0 });
action("Cancel", () => feel.cancel());
