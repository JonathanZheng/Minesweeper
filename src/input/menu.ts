export type MenuChoice = "reveal" | "flag" | "chord" | "hint";

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

const entries: readonly (readonly [MenuChoice, string])[] = [
  ["reveal", "Dig"],
  ["flag", "Flag"],
  ["chord", "Chord"],
  ["hint", "Hint"],
];

const edge = 8;
const gap = 12;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function placeMenu(anchor: Point, size: Size, viewport: Size): { left: number; top: number } {
  const maxLeft = Math.max(edge, viewport.width - edge - size.width);
  const left = clamp(anchor.x - size.width / 2, edge, maxLeft);
  let top = anchor.y - gap - size.height;
  if (top < edge) top = anchor.y + gap;
  const maxTop = Math.max(edge, viewport.height - edge - size.height);
  top = clamp(top, edge, maxTop);
  return { left: Math.round(left), top: Math.round(top) };
}

export function createActionMenu(options: {
  document: Document;
  window: Window;
  board: HTMLElement;
  choose(choice: MenuChoice, event: Event): void;
}) {
  const { document: doc, window: win, board, choose } = options;
  const root = doc.createElement("div");
  root.id = "cell-menu";
  root.className = "cell-menu";
  root.setAttribute("role", "menu");
  root.setAttribute("aria-label", "Cell actions");
  root.hidden = true;
  const items = entries.map(([choice, label]) => {
    const button = doc.createElement("button");
    button.type = "button";
    button.setAttribute("role", "menuitem");
    button.tabIndex = -1;
    button.dataset.choice = choice;
    button.textContent = label;
    root.append(button);
    return button;
  });
  doc.body.append(root);
  const controller = new AbortController();
  const { signal } = controller;
  let isOpen = false;

  function focusItem(index: number) {
    const count = items.length;
    items[((index % count) + count) % count]?.focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    const hadFocus = root.contains(doc.activeElement);
    root.hidden = true;
    if (hadFocus) board.focus({ preventScroll: true });
  }
  function openAt(anchor: Point) {
    root.hidden = false;
    isOpen = true;
    const rect = root.getBoundingClientRect();
    const point = placeMenu(
      anchor,
      { width: rect.width, height: rect.height },
      { width: win.innerWidth, height: win.innerHeight },
    );
    root.style.left = point.left + "px";
    root.style.top = point.top + "px";
    focusItem(0);
  }
  function activate(item: HTMLButtonElement, event: Event) {
    const choice = item.dataset.choice as MenuChoice;
    close();
    choose(choice, event);
  }
  function inside(target: EventTarget | null) {
    return !!target && "nodeType" in target && root.contains(target as Node);
  }

  for (const item of items) {
    item.addEventListener("click", event => activate(item, event), { signal });
  }
  root.addEventListener("keydown", event => {
    if (!isOpen) return;
    const key = event.key;
    const index = items.findIndex(item => item === doc.activeElement);
    if (key === "Escape" || key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (key === "ArrowDown" || key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      focusItem(index < 0 ? 0 : index + 1);
      return;
    }
    if (key === "ArrowUp" || key === "ArrowLeft") {
      event.preventDefault();
      event.stopPropagation();
      focusItem(index < 0 ? items.length - 1 : index - 1);
      return;
    }
    if (key === "Home" || key === "End") {
      event.preventDefault();
      event.stopPropagation();
      focusItem(key === "Home" ? 0 : items.length - 1);
      return;
    }
    if (key === "Enter" || key === " " || event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      const item = items[index];
      if (item) activate(item, event);
    }
  }, { signal });
  doc.addEventListener("pointerdown", event => {
    if (!isOpen || inside(event.target)) return;
    event.preventDefault();
    // Let the board track a drag while suppressing tap and hold actions.
    close();
  }, { capture: true, signal });
  doc.addEventListener("keydown", event => {
    if (!isOpen || event.key !== "Escape" || inside(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }, { capture: true, signal });

  return {
    get isOpen() { return isOpen; },
    openAt,
    close,
    contains(target: EventTarget | null) {
      return inside(target);
    },
    dispose() {
      isOpen = false;
      controller.abort();
      root.remove();
    },
  };
}
