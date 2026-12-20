import { createWorld } from "../engine";
import { BASE_SIZE, createBoardRenderer } from "./index";

const world = createWorld({ seed: 1, density: 0.18 });
const board = createBoardRenderer(world);
const host = document.body;
board.setCursor(world.origin);
board.setHint(world.nextSafeMove());
await board.mount(host);

let drag: { x: number; y: number; moved: boolean } | undefined;
host.onpointerdown = e => {
  if (e.button !== 0) return;
  host.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, moved: false };
};
host.onpointermove = e => {
  if (!drag) return;
  const { centre, cellSize } = board.viewport;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 3) return;
  board.setViewport({ cellSize, centre: { x: centre.x - dx / cellSize, y: centre.y - dy / cellSize } });
  drag = { x: e.clientX, y: e.clientY, moved: true };
};
host.onpointerup = e => {
  const cell = board.pickCell(e.clientX, e.clientY);
  if (drag && !drag.moved && cell) {
    world.reveal(cell);
    board.setCursor(cell);
    board.setHint(world.nextSafeMove());
  }
  drag = undefined;
};
host.onpointercancel = () => { drag = undefined; };
host.oncontextmenu = e => {
  e.preventDefault();
  const cell = board.pickCell(e.clientX, e.clientY);
  if (cell) world.toggleFlag(cell);
};
host.addEventListener("wheel", e => {
  e.preventDefault();
  board.zoomAt(e.clientX, e.clientY, board.viewport.cellSize / BASE_SIZE * Math.exp(-e.deltaY / 500));
}, { passive: false });
window.addEventListener("pagehide", e => { if (!e.persisted) board.dispose(); });
