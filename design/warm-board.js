// A camera over a repeatable design sample. No game state or audio clock.
(() => {
  const view = document.querySelector(".viewport");
  const board = view.querySelector(".board");
  const styles = getComputedStyle(root);
  const base = parseFloat(styles.getPropertyValue("--tile-size"));
  const gap = parseFloat(styles.getPropertyValue("--tile-gap"));
  const clamp = value => Math.min(2.5, Math.max(.5, value));
  let zoom = clamp(Number(query.get("cell")) / base || Number(query.get("zoom")) || 1);
  const pitch = () => (base + gap) * zoom;
  const center = { x: 0, y: 0 };
  const tiles = new Map();
  let cursor, frame, lastPitch;

  // Hash integer coordinates so revisiting a region never rerolls it.
  function sample(x, y) {
    let seed = Math.imul(x, 0x1f1f1f1f) ^ Math.imul(y, 0x45d9f3b) ^ 0x51ee9;
    seed = Math.imul(seed ^ seed >>> 16, 0x7feb352d);
    seed = Math.imul(seed ^ seed >>> 15, 0x846ca68b);
    return ((seed ^ seed >>> 16) >>> 0) / 4294967296;
  }

  function state(x, y) {
    // A few permanent landmarks for inspecting the smallest glyphs and symbols.
    if (x === 0 && y === 0) return "covered";
    if (x === -4 && y === 2) return "hint";
    if (x === 5 && y === -2) return "mine";
    if (x === -3 && y === -2) return 8;
    if (x === 2 && y === 3) return 7;
    if (x === 3 && y === 1) return "flag";
    // Broad patches of cleared ground with a more irregular numbered frontier.
    const value = sample(x, y);
    const field = Math.sin(.49 * x + .31 * y) + Math.cos(.76 * y - .25 * x)
      + .6 * Math.sin(.83 * x + .35 * y) + (sample(x + 51, y) - .5) * 1.6;
    if (field > .15) return field < .9 && value < .17 ? "flag" : "covered";
    if (field < -1 || value < .12) return 0;
    return value < .49 ? 1 : value < .77 ? 2 : value < .91 ? 3 : value < .97 ? 4 : value < .99 ? 5 : 6;
  }

  function tileAt(x, y) {
    const tile = document.createElement("div");
    const type = state(x, y);
    tile.className = "tile ";
    if (typeof type === "number") {
      tile.className += "open n" + type;
      if (type) tile.appendChild(document.createElement("b")).textContent = type;
    } else {
      tile.className += type;
      if (type !== "covered") tile.append(byId(type + "-icon").content.cloneNode(true));
    }
    return tile;
  }

  function render() {
    frame = null;
    const step = pitch(), size = base * zoom;
    const halfWidth = view.clientWidth / 2, halfHeight = view.clientHeight / 2;
    const cx = Math.round(center.x), cy = Math.round(center.y);
    const cols = Math.ceil(halfWidth / step) + 2, rows = Math.ceil(halfHeight / step) + 2;
    const left = halfWidth - center.x * step - size / 2;
    const top = halfHeight - center.y * step - size / 2;
    board.style.transform = "translate3d(" + left + "px," + top + "px,0)";
    if (lastPitch !== step) {
      board.style.setProperty("--cell", size + "px");
      board.classList.toggle("overview", size < 14);
      byId("zoom-level").value = Math.round(zoom * 100) + "%";
      byId("zoom-out").disabled = zoom <= .5;
      byId("zoom-in").disabled = zoom >= 2.5;
    }
    // Keep only the visible rectangle plus two rows of overscan on each side.
    for (const [key, { x, y, tile }] of tiles) {
      if (Math.abs(x - cx) > cols || Math.abs(y - cy) > rows) {
        tile.remove();
        tiles.delete(key);
      }
    }
    const added = document.createDocumentFragment();
    for (let y = cy - rows; y <= cy + rows; y++) {
      for (let x = cx - cols; x <= cx + cols; x++) {
        const key = x + "," + y;
        let cell = tiles.get(key);
        if (!cell) {
          cell = { x, y, tile: tileAt(x, y) };
          tiles.set(key, cell);
          added.append(cell.tile);
        } else if (step === lastPitch) continue;
        cell.tile.style.left = x * step + "px";
        cell.tile.style.top = y * step + "px";
      }
    }
    board.append(added);
    lastPitch = step;
    const next = tiles.get(cx + "," + cy).tile;
    if (cursor !== next) {
      cursor?.classList.remove("cursor");
      cursor = next;
      cursor.classList.add("cursor");
    }
  }

  function draw() {
    frame ??= requestAnimationFrame(render);
  }
  new ResizeObserver(draw).observe(view);
  render();

  function pan(dx, dy) {
    center.x += dx / pitch();
    center.y += dy / pitch();
    draw();
  }

  function scale(value, anchor) {
    const before = pitch();
    zoom = clamp(value);
    if (anchor) {
      const rect = view.getBoundingClientRect();
      const factor = 1 / before - 1 / pitch();
      center.x += (anchor.x - rect.left - rect.width / 2) * factor;
      center.y += (anchor.y - rect.top - rect.height / 2) * factor;
    }
    draw();
  }

  function reset() {
    center.x = center.y = 0;
    scale(1);
  }
  byId("zoom-in").onclick = () => scale(zoom + .25);
  byId("zoom-out").onclick = () => scale(zoom - .25);
  byId("zoom-reset").onclick = reset;

  let pointer;
  view.addEventListener("wheel", event => {
    event.preventDefault();
    pointer = event;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? view.clientHeight : 1;
    const dy = event.deltaY * unit;
    if (event.ctrlKey || event.metaKey) scale(zoom * Math.exp(-dy * .004), event);
    else if (event.shiftKey && !event.deltaX) pan(dy, 0);
    else pan(event.deltaX * unit, dy);
  }, { passive: false });

  // Pointer capture keeps a drag alive across edges. Two contacts supply both
  // translation and scale, with the world point under their midpoint held fixed.
  const contacts = new Map();
  function gesture() {
    const [a, b] = contacts.values();
    if (!b) return a;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  let start, dragged;
  view.onpointerdown = event => {
    if (event.button !== 0 || contacts.size >= 2) return;
    if (!contacts.size) {
      start = event;
      dragged = palette.matches(":popover-open");
    } else dragged = true;
    contacts.set(event.pointerId, event);
    view.setPointerCapture(event.pointerId);
  };
  view.onpointermove = event => {
    pointer = event;
    if (!contacts.has(event.pointerId)) return;
    const before = gesture();
    contacts.set(event.pointerId, event);
    const after = gesture();
    if (before.span && after.span) scale(zoom * after.span / before.span, before);
    pan(before.x - after.x, before.y - after.y);
    if (Math.hypot(start.x - event.x, start.y - event.y) > 4) dragged = true;
  };
  view.onpointerleave = () => { pointer = null; };
  view.onpointerup = event => {
    if (!contacts.delete(event.pointerId) || dragged || read("shake", "true") === "false") return;
    const speed = Number(read("speed", "100"));
    if (!speed) return;
    board.style.animationDuration = 24000 / speed + "ms";
    board.classList.remove("impact");
    void board.offsetWidth;
    board.classList.add("impact");
  };
  view.onpointercancel = view.onlostpointercapture = event => contacts.delete(event.pointerId);

  const directions = {
    arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0]
  };
  document.addEventListener("keydown", event => {
    if (document.querySelector("dialog[open], :popover-open") || event.altKey || event.metaKey || event.ctrlKey) return;
    const key = event.key.toLowerCase();
    if (Object.hasOwn(directions, key)) {
      const [dx, dy] = directions[key];
      const cells = event.shiftKey ? 5 : 1;
      pan(dx * pitch() * cells, dy * pitch() * cells);
      view.focus({ preventScroll: true });
    } else if (key === "+" || key === "=") scale(zoom + .25, pointer);
    else if (key === "-") scale(zoom - .25, pointer);
    else if (key === "0") reset();
    else if (key === "escape" || key === "p") byId("pause").showModal();
    else return;
    event.preventDefault();
  });
})();
