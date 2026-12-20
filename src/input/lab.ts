import { createInput } from "./index";
import type { Cell } from "../contracts/board";

const board = document.querySelector("canvas")!;
const context = board.getContext("2d")!;
const log = document.querySelector("pre")!;
const status = document.querySelector("output")!;
const audio = new AudioContext();
function unlock() {
  if (audio.state === "suspended") void audio.resume();
}
for (const type of ["keydown", "pointerdown", "wheel"]) window.addEventListener(type, unlock, true);
let size = 44;
let left = board.clientWidth / 2;
let top = board.clientHeight / 2;
function record(action: object) {
  log.textContent = [JSON.stringify(action), ...log.textContent.split("\n").slice(0, 24)].join("\n");
}
const input = createInput({
  board, now: () => audio.currentTime,
  view: ({ x, y }) => {
    if (!x && !y) return { kind: "revealed", adjacentMines: 1 };
    return { kind: x === 1 && !y ? "flagged" : "hidden" };
  },
  numbers: () => [{ x: 0, y: 0 }],
  hint(at) { record({ type: "hint", at }); return { x: -1, y: 0 }; },
  cursorClient({ x, y }) {
    const rect = board.getBoundingClientRect();
    return { x: rect.left + left + size * x, y: rect.top + top + size * y };
  },
});
input.setCellPicker((x, y) => {
  const rect = board.getBoundingClientRect();
  return { x: Math.round((x - rect.left - left) / size), y: Math.round((y - rect.top - top) / size) };
});
input.onAction(record);
input.onView(action => {
  record(action);
  if (action.type === "pan") {
    left += action.dxPx;
    top += action.dyPx;
    return;
  }
  const rect = board.getBoundingClientRect();
  const x = action.anchorClientX - rect.left;
  const y = action.anchorClientY - rect.top;
  const next = action.type === "resetZoom" ? 44 : Math.min(120, Math.max(18, size * action.factor));
  left = x + (left - x) * next / size;
  top = y + (top - y) * next / size;
  size = next;
});

function draw() {
  const { cell, active } = input.cursor;
  status.textContent = `Cursor (${cell.x}, ${cell.y}) · ${active ? "Keyboard" : "Pointer"} · ${Math.round(size)} pixels per cell`;
  board.width = board.clientWidth * devicePixelRatio;
  board.height = board.clientHeight * devicePixelRatio;
  context.scale(devicePixelRatio, devicePixelRatio);
  context.font = "bold 16px system-ui";
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (let x = Math.round(-left / size); left + size * x < board.clientWidth + size / 2; x++) {
    for (let y = Math.round(-top / size); top + size * y < board.clientHeight + size / 2; y++) {
      drawCell({ x, y }, x === cell.x && y === cell.y);
    }
  }
  requestAnimationFrame(draw);
}
function drawCell({ x, y }: Cell, selected: boolean) {
  const px = left + size * x;
  const py = top + size * y;
  context.fillStyle = selected ? "#79ebcb" : "#243749";
  context.fillRect(px - size / 2 + 1, py - size / 2 + 1, size - 2, size - 2);
  context.fillStyle = selected ? "#10171f" : "#edf4fc";
  if (!y && (x === 0 || x === 1)) context.fillText(x ? "⚑" : "1", px, py);
}
draw();
