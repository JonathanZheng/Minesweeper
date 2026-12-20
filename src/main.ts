import { mountFeel } from "./feel/mount";
import { createAudioEngine, TRACKS } from "./audio";
import { DEFAULT_GAME_CONFIG, type BeatMode } from "./contracts/events";
import { createWorld } from "./engine";
import { createGame } from "./game";
import { createInput } from "./input";
import { createBoardRenderer } from "./render";
import { beatModeLabels } from "./ui/labels";
import { warmAccents, type WarmAccent } from "./ui/tokens";

const el = (id: string) => document.getElementById(id)!;
const board = el("board");
const modes = Object.keys(beatModeLabels) as BeatMode[];
const help = {
  soft: "Play at your own pace. Timing does not affect points.",
  medium: "Reveal on the beat to build a combo.",
  hard: "Reveal farther down to stay ahead of the line.",
};
function preference(key: string, value?: string) {
  try {
    if (value) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
let track = TRACKS.find((t) => t.id === preference("track")) ?? TRACKS[1]!;
let mode = DEFAULT_GAME_CONFIG.beatMode;
let accent: WarmAccent = "ochre";
let game: ReturnType<typeof createGame> | undefined;
let renderer: ReturnType<typeof createBoardRenderer> | undefined;
let input: ReturnType<typeof createInput> | undefined;
let busy = false;
const audio = createAudioEngine();
const { clock } = audio;
for (const event of ["pointerdown", "keydown"])
  window.addEventListener(
    event,
    () => {
      void audio.unlock().catch(() => {});
    },
    { once: true },
  );

function chooseAccent(name: WarmAccent) {
  accent = name;
  document.documentElement.dataset.accent = name;
  renderer?.setAccent(name);
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-colour]")) {
    const selected = button.dataset.colour === name;
    button.ariaPressed = String(selected);
    if (selected) el("colour-name").textContent = button.title;
    button.onclick = () => {
      chooseAccent(button.dataset.colour as WarmAccent);
      preference("accent", accent);
      el("palette").hidePopover();
    };
  }
}
chooseAccent((Object.keys(warmAccents) as WarmAccent[]).find((a) => a === preference("accent")) ?? "ochre");
function showTrack() {
  el("track").textContent = track.name;
  el("tempo").textContent = track.bpm + " BPM · " + track.key;
}
showTrack();
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-step]"))
  button.onclick = () => {
    track = TRACKS[(TRACKS.indexOf(track) + Number(button.dataset.step) + TRACKS.length) % TRACKS.length]!;
    preference("track", track.id);
    showTrack();
  };
function selectMode(next: BeatMode) {
  mode = next;
  game?.setMode(mode);
  el("mode").textContent = help[mode];
  el("modes")
    .querySelectorAll("button")
    .forEach((button, i) => {
      const value = modes[i]!;
      button.textContent = beatModeLabels[value];
      button.ariaPressed = String(value === mode);
      button.onclick = () => selectMode(value);
    });
  update();
}
function update() {
  if (!game) return;
  const s = game.state;
  el("health").innerHTML =
    "♥".repeat(s.lives) + "♡".repeat(DEFAULT_GAME_CONFIG.startingLives - s.lives) + "<small>Lives</small>";
  el("score").textContent = s.score.toLocaleString();
  el("chain").innerHTML = "×" + s.chain.multiplier + "<small>" + s.chain.combo + " combo</small>";
  el("difficulty").textContent =
    beatModeLabels[mode] +
    (mode === "hard" ? " · " + (s.playerY - s.line) + " rows left" : " · " + track.name);
  el("feedback").textContent = s.feedback;
  renderer?.setHint(s.hint);
  el("line").hidden = mode !== "hard";
  const over = s.phase === "over";
  const paused = s.phase === "paused";
  el("overlay").hidden = !over && !paused;
  el("run").inert = over || paused;
  if (!over && !paused) return;
  el("heading").textContent = over ? "Game over" : "Paused";
  el("summary").textContent =
    s.score.toLocaleString() +
    " points · " +
    s.cellsRevealed +
    (s.cellsRevealed === 1 ? " cell" : " cells") +
    " · Best combo " +
    s.bestCombo;
  el("keys").hidden = el("restart").hidden = el("options").hidden = over;
  el("continue").textContent = over ? "Play again" : "Resume";
  if (paused) el("options").append(el("modes"), el("mode"));
  if (!el("overlay").contains(document.activeElement)) el("continue").focus();
}
selectMode(mode);
let lastCursor: import("./contracts/board").Cell | null = null;
function frame() {
  requestAnimationFrame(frame);
  if (!game || !renderer || !input || game.state.phase !== "playing") return;
  const { active, cell } = input.cursor;
  const cursor = active ? cell : null;
  if (cursor !== lastCursor) {
    lastCursor = cursor;
    renderer.setCursor(cursor);
    if (cursor) renderer.follow(cursor);
  }
  const beat = Math.floor(clock.beatPosition()) % 4;
  el("ticks")
    .querySelectorAll("i")
    .forEach((tick, i) => tick.classList.toggle("active", i === beat));
  if (mode === "hard") {
    const { centre, cellSize } = renderer.viewport;
    const y = board.clientHeight / 2 + (game.state.line - centre.y + 0.5) * cellSize;
    el("line").style.transform = "translateY(calc(" + y + "px - 100%))";
  }
}
frame();
clock.onBeat((tick) => {
  game?.beat(tick);
  if (mode === "hard" && game?.state.phase === "playing") update();
});
clock.onSection((name) => game?.bus.emit({ type: "section", name }));
let detachFeel: (() => void) | undefined;
function attachFeel(run: ReturnType<typeof createGame>, view: ReturnType<typeof createBoardRenderer>) {
  detachFeel = mountFeel(board, view, run.bus, () => clock.now(), () => run.state.chain.perfect).dispose;
}
function dispose() {
  detachFeel?.();
  detachFeel = undefined;
  input?.dispose();
  renderer?.dispose();
  lastCursor = null;
  game = renderer = input = undefined;
  audio.stop();
}
function menu() {
  dispose();
  el("run").hidden = el("overlay").hidden = true;
  el("brand").hidden = el("menu").hidden = false;
  el("menu").insertBefore(el("modes"), el("start"));
  el("menu").insertBefore(el("mode"), el("start"));
  el("start").focus();
}
async function start() {
  if (busy) return;
  busy = true;
  el("error").textContent = "";
  try {
    dispose();
    await audio.unlock();
    await audio.loadTrack(track);
    await document.fonts.load("700 28px 'Space Grotesk'");
    const config = {
      ...DEFAULT_GAME_CONFIG,
      beatMode: mode,
      seed: crypto.getRandomValues(new Uint32Array(1))[0]!,
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    };
    const world = createWorld(config);
    el("brand").hidden = el("menu").hidden = el("overlay").hidden = true;
    el("run").hidden = false;
    renderer = createBoardRenderer(world);
    const view = renderer;
    view.setAccent(accent);
    view.setReducedMotion(config.reducedMotion);
    await view.mount(board);
    const run = createGame(world, clock, config);
    game = run;
    attachFeel(run, view);
    run.bus.on("paused", (e) => {
      if (e.paused) audio.pause();
      update();
    });
    run.bus.on("gameOver", () => {
      audio.stop();
      audio.playSfx("gameOver");
      update();
    });
    run.bus.on("mineHit", () => audio.playSfx("mineHit"));
    run.bus.on("dangerAdvanced", (e) => {
      if (e.distanceToPlayer <= 0) audio.playSfx("lifeLost");
    });
    run.bus.on("reveal", (e) => audio.playSfx(e.cascade ? "cascade" : "reveal", { value: e.adjacentMines }));
    run.bus.on("flag", (e) => audio.playSfx(e.placed ? "flag" : "unflag"));
    run.bus.on("chord", () => audio.playSfx("chord"));
    input = createInput({
      board,
      now: () => clock.now(),
      view: (c) => world.view(c),
      disabled: () => busy || run.state.phase !== "playing",
      hint: () => {
        const cell = run.hint();
        update();
        return cell;
      },
      cursorClient(cell) {
        const { centre, cellSize } = view.viewport;
        const rect = board.getBoundingClientRect();
        return {
          x: rect.left + rect.width / 2 + (cell.x - centre.x) * cellSize,
          y: rect.top + rect.height / 2 + (cell.y - centre.y) * cellSize,
        };
      },
    });
    input.setCellPicker((x, y) => view.pickCell(x, y));
    input.onView((a) => {
      if (a.type === "pan") view.panBy(a.dxPx, a.dyPx);
      else if (a.type === "zoom") view.zoomBy(a.anchorClientX, a.anchorClientY, a.factor);
      else view.zoomAt(a.anchorClientX, a.anchorClientY, 1);
    });
    input.onAction((a) => {
      if (a.type === "restart") return void start();
      run.act(a);
      update();
    });
    run.start();
    audio.start();
    update();
    board.focus();
    if (!document.hasFocus()) run.pause(true);
  } catch (error) {
    menu();
    el("error").textContent = "Could not start. " + String(error);
  } finally {
    busy = false;
  }
}
async function resume() {
  if (busy || game?.state.phase !== "paused") return;
  busy = true;
  try {
    await audio.resume();
    if (document.hasFocus()) {
      game?.pause(false);
      board.focus();
    } else audio.pause();
  } catch {
    el("error").textContent = "Audio could not resume. Please try again.";
  } finally {
    busy = false;
  }
}
el("start").onclick = el("restart").onclick = start;
el("continue").onclick = () => (game?.state.phase === "paused" ? resume() : start());
el("home").onclick = () => {
  if (!busy) menu();
};
el("pause").onclick = () => game?.pause(true);
window.addEventListener("blur", () => game?.pause(true));
window.addEventListener(
  "keydown",
  (e) => {
    if (e.repeat || game?.state.phase !== "paused") return;
    if (e.code === "Escape" || e.code === "KeyP") {
      e.preventDefault();
      void resume();
    }
    if (e.code === "KeyN") void start();
  },
  true,
);
