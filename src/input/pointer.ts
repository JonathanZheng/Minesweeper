import { trace, tracing } from "../trace";
import type { Cell } from "../contracts/board";
import type { ViewAction } from "../contracts/input";
import type { InputOptions } from "./index";

// Allow short mouse clicks to drift without nudging the camera.
const CLICK_MAX_MS = 300;
const CLICK_SLOP_PX = 14;
const holdMs = 450;

type Click = "reveal" | "flag" | "chord" | "easyFlag";
interface Contact {
  cell: Cell | null;
  start: PointerEvent;
  last: PointerEvent;
  panOnly: boolean;
  dragged: boolean;
  consumed: boolean;
  chord: boolean;
}

function distance(a: PointerEvent, b: PointerEvent) {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

export function attachPointers(
  options: InputOptions,
  signal: AbortSignal,
  blocked: (event?: Event) => boolean,
  stamp: (event: Event) => number,
  view: (action: ViewAction) => void,
  pick: (event: PointerEvent) => Cell | null,
  click: (type: Click | null, cell: Cell | null, at: number) => void,
  satisfied: (cell: Cell) => boolean,
  flaggable: (cell: Cell) => boolean,
  onHold: (event: PointerEvent) => void,
) {
  const { board } = options;
  const previous = board.style.touchAction;
  board.style.touchAction = "none";
  signal.addEventListener("abort", () => { board.style.touchAction = previous; });
  const contacts = new Map<number, Contact>();
  let holdTimer: ReturnType<typeof setTimeout> | undefined;

  function release(id: number) {
    contacts.delete(id);
    if (board.hasPointerCapture(id)) board.releasePointerCapture(id);
    clearTimeout(holdTimer);
  }

  function reset() {
    for (const id of contacts.keys()) release(id);
  }

  board.addEventListener("contextmenu", event => event.preventDefault(), { signal });
  board.addEventListener("pointerdown", event => {
    if (tracing) trace("down", `btn=${event.button} x=${event.clientX} y=${event.clientY}`);
    if (blocked(event) || event.button > 2) return;
    board.setPointerCapture(event.pointerId);
    const contact = { cell: pick(event), start: event, last: event, dragged: false, consumed: false,
      panOnly: event.defaultPrevented,
      chord: event.button === 1 || (event.buttons & 3) === 3 };
    contacts.set(event.pointerId, contact);
    if (contacts.size > 1) {
      clearTimeout(holdTimer);
      contacts.forEach(point => { point.consumed = true; });
    } else if (!contact.panOnly && event.pointerType === "touch") {
      holdTimer = setTimeout(() => {
        contact.consumed = true;
        if (!blocked()) onHold(event);
      }, holdMs);
    }
  }, { signal });

  // Additional mouse button transitions arrive as pointermove under Pointer Events.
  function update(event: PointerEvent, contact: Contact, at: number) {
    if ((event.buttons & 3) === 3) contact.chord = true;
    if (contacts.size > 1) {
      const other = Array.from(contacts.values()).find(point => point !== contact)!.last;
      const before = distance(contact.last, other);
      const after = distance(event, other);
      contact.last = event;
      if (before && after && contacts.size === 2) {
        view({ type: "zoom", factor: after / before, at,
          anchorClientX: (event.clientX + other.clientX) / 2,
          anchorClientY: (event.clientY + other.clientY) / 2 });
      }
      return;
    }
    if (contact.consumed) return;
    if (!contact.dragged) {
      const mouse = contact.start.pointerType === "mouse" && !contact.panOnly;
      const dist = distance(contact.start, event);
      if (mouse) {
        if (dist <= CLICK_SLOP_PX && event.timeStamp - contact.start.timeStamp <= CLICK_MAX_MS) return;
      } else if (dist <= 5) return;
    }
    contact.dragged = true;
    clearTimeout(holdTimer);
    const dxPx = event.clientX - contact.last.clientX;
    const dyPx = event.clientY - contact.last.clientY;
    contact.last = event;
    if (dxPx || dyPx) view({ type: "pan", dxPx, dyPx, at });
  }

  board.addEventListener("pointermove", event => {
    if (blocked(event)) return reset();
    const contact = contacts.get(event.pointerId);
    if (contact) update(event, contact, stamp(event));
    else if (event.pointerType === "mouse") click(null, pick(event), 0);
  }, { signal });

  board.addEventListener("pointerup", event => {
    const contact = contacts.get(event.pointerId);
    if (!contact) return trace("up no contact");
    if (blocked(event)) {
      trace("up blocked");
      return reset();
    }
    const at = stamp(event);
    if (contacts.size === 1) update(event, contact, at);
    release(event.pointerId);
    const metrics = tracing
      ? `ms=${Math.round(event.timeStamp - contact.start.timeStamp)} dist=${distance(contact.start, event).toFixed(1)}`
      : "";
    if (contact.panOnly || contact.dragged || contact.consumed) {
      if (tracing) trace("up swallowed", `dragged=${contact.dragged} ${metrics} panOnly=${contact.panOnly} consumed=${contact.consumed}`);
      return;
    }
    const touch = event.pointerType === "touch";
    // Camera follow and shake can move the canvas during a stationary press.
    const cell = event.pointerType === "mouse" ? contact.cell : pick(event);
    if (!cell) return trace("up no cell");
    if (tracing) trace("up click", `cell=${cell.x},${cell.y} ${metrics}`);
    const primary = contact.start.button === 0;
    if (contact.chord || (options.easyDig !== false && primary && satisfied(cell))) click("chord", cell, at);
    else if (options.easyFlag !== false && primary && flaggable(cell)) click("easyFlag", cell, at);
    else if (touch) click(options.touchDefault ?? "reveal", cell, at);
    else click(contact.start.button === 2 ? "flag" : "reveal", cell, at);
  }, { signal });

  board.addEventListener("pointercancel", event => {
    trace("pointercancel");
    if (contacts.has(event.pointerId)) release(event.pointerId);
  }, { signal });
  // The browser can drop capture mid-press (focus changes, re-layout). Keep the
  // press alive and take capture back so the release still completes the click.
  board.addEventListener("lostpointercapture", event => {
    trace("lostpointercapture");
    if (!contacts.has(event.pointerId)) return;
    try { board.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
  }, { signal });
  board.addEventListener("wheel", event => {
    if (blocked(event)) return;
    event.preventDefault();
    const at = stamp(event);
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? board.clientHeight : 1;
    const dy = event.deltaY * scale;
    if (event.ctrlKey || event.metaKey) {
      view({ type: "zoom", factor: Math.exp(Math.max(-2, Math.min(2, -dy / 300))),
        anchorClientX: event.clientX, anchorClientY: event.clientY, at });
    } else {
      view({ type: "pan", dxPx: -event.deltaX * scale, dyPx: -dy, at });
    }
  }, { signal, passive: false });
  return reset;
}
