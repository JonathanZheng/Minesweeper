import { CHUNK_SIZE as size, type Cell, type World } from "../contracts/board";
import type { visible } from "./camera";

type Bounds = ReturnType<typeof visible>;
export interface Chunk {
  place(x: number, y: number): void;
  paint(index: number, cell: Cell): void;
  release(): void;
  destroy(): void;
}

export class Chunks {
  private active = new Map<string, { x: number; y: number; chunk: Chunk }>();
  private spare: Chunk[] = [];
  private bounds?: Bounds;
  private dirty = new Map<string, Cell>();

  constructor(private world: World, private create: () => Chunk) {}

  mark(cells: Cell[]) {
    for (const cell of cells) this.dirty.set(`${cell.x},${cell.y}`, cell);
  }

  private paintChunk(chunk: Chunk, x: number, y: number) {
    for (let i = 0; i < size * size; i++) {
      chunk.paint(i, { x: x * size + i % size, y: y * size + Math.floor(i / size) });
    }
  }

  repaint() {
    for (const { chunk, x, y } of this.active.values()) this.paintChunk(chunk, x, y);
  }

  update(bounds: Bounds) {
    this.mark(this.world.drainDirty());
    const old = this.bounds;
    const { left, right, top, bottom } = bounds;
    const moved = !old || old.left !== left || old.right !== right ||
      old.top !== top || old.bottom !== bottom;
    if (moved) {
      this.bounds = bounds;
      for (const [key, {x, y, chunk}] of this.active) {
        if (x >= left && x < right && y >= top && y < bottom) continue;
        this.active.delete(key);
        chunk.release();
        this.spare.push(chunk);
      }
    }
    let changed = moved;
    for (const cell of this.dirty.values()) {
      const x = Math.floor(cell.x / size);
      const y = Math.floor(cell.y / size);
      const entry = this.active.get(`${x},${y}`);
      if (!entry) continue;
      entry.chunk.paint((cell.y - y * size) * size + (cell.x - x * size), cell);
      changed = true;
    }
    this.dirty.clear();
    if (!moved) return changed;
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const key = `${x},${y}`;
        if (this.active.has(key)) continue;
        const chunk = this.spare.pop() ?? this.create();
        chunk.place(x * size, y * size);
        this.active.set(key, { x, y, chunk });
        this.paintChunk(chunk, x, y);
      }
    }
    while (this.spare.length > Math.max(right - left, bottom - top)) this.spare.pop()!.destroy();
    return true;
  }

  dispose() {
    for (const {chunk} of this.active.values()) chunk.destroy();
    for (const chunk of this.spare) chunk.destroy();
    this.active.clear();
    this.spare.length = 0;
    this.dirty.clear();
    this.bounds = undefined;
  }
}
