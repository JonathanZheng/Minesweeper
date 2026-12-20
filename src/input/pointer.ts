import type { ViewAction } from "../contracts/input";
import type { InputOptions } from "./index";

const holdMs = 450;

type Click = "reveal" | "flag" | "chord" | "easyFlag";
interface Contact {
  start: PointerEvent;
  last: PointerEvent;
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
  stamp: (event: Event, offsetMs?: number) => number,
  view: (action: ViewAction) => void,
  click: (type: Click | null, event: PointerEvent, at: number) => void,
  satisfied: (event: PointerEvent) => boolean,
  flaggable: (event: PointerEvent) => boolean,
) {
  const { board } = options;
  const previous = board.style.touchAction;
  board.style.touchAction = "none";
  signal.addEventListener("abort", () => { board.style.touchAction = previous; });
  const contacts = new Map<number, Contact>();
  let hold: ReturnType<typeof setTimeout> | undefined;

  function release(id: number) {
    contacts.delete(id);
    if (board.hasPointerCapture(id)) board.releasePointerCapture(id);
    clearTimeout(hold);
  }

  function reset() {
    for (const id of contacts.keys()) release(id);
  }

  board.addEventListener("contextmenu", event => event.preventDefault(), { signal });
  board.addEventListener("pointerdown", event => {
    if (blocked(event) || event.button > 2) return;
    board.setPointerCapture(event.pointerId);
    const contact = { start: event, last: event, dragged: false, consumed: false,
      chord: event.button === 1 || (event.buttons & 3) === 3 };
    contacts.set(event.pointerId, contact);
    if (contacts.size > 1) {
      clearTimeout(hold);
      contacts.forEach(point => { point.consumed = true; });
    } else if (event.pointerType === "touch") {
      hold = setTimeout(() => {
        contact.consumed = true;
        if (!blocked()) click(options.touchDefault === "flag" ? "reveal" : "flag", event, stamp(event, holdMs));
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
    if (contact.consumed || (!contact.dragged && distance(contact.start, event) <= 5)) return;
    contact.dragged = true;
    clearTimeout(hold);
    const dxPx = event.clientX - contact.last.clientX;
    const dyPx = event.clientY - contact.last.clientY;
    contact.last = event;
    if (dxPx || dyPx) view({ type: "pan", dxPx, dyPx, at });
  }

  board.addEventListener("pointermove", event => {
    if (blocked(event)) return reset();
    const contact = contacts.get(event.pointerId);
    if (contact) update(event, contact, stamp(event));
    else if (event.pointerType === "mouse") click(null, event, 0);
  }, { signal });

  board.addEventListener("pointerup", event => {
    const contact = contacts.get(event.pointerId);
    if (!contact) return;
    if (blocked(event)) return reset();
    const at = stamp(event);
    if (contacts.size === 1) update(event, contact, at);
    release(event.pointerId);
    if (contact.dragged || contact.consumed) return;
    const touch = event.pointerType === "touch";
    const primary = contact.start.button === 0;
    if (contact.chord || (options.easyDig !== false && primary && satisfied(event))) click("chord", event, at);
    else if (options.easyFlag !== false && primary && flaggable(event)) click("easyFlag", event, at);
    else if (touch) click(options.touchDefault ?? "reveal", event, at);
    else click(contact.start.button === 2 ? "flag" : "reveal", event, at);
  }, { signal });

  for (const type of ["pointercancel", "lostpointercapture"] as const) {
    board.addEventListener(type, event => {
      if (contacts.has(event.pointerId)) release(event.pointerId);
    }, { signal });
  }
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
