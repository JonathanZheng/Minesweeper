import { createWorld } from "../src/engine";
import { createBoardRenderer } from "../src/render";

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
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 3) return;
  board.panBy(dx, dy);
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
  board.zoomBy(e.clientX, e.clientY, Math.exp(-e.deltaY / 500));
}, { passive: false });
window.addEventListener("pagehide", e => { if (!e.persisted) board.dispose(); });
