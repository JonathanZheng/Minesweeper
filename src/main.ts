import { setupPosting } from "./ui/online";
import { MAX_BANK_SECONDS } from "./game/bank";
import { dailyRun } from "./game/daily";
import { recorder, playback, saveReplay, type Replay } from "./replay";
import { setupHistory, finish } from "./ui/results";
import { mountFeel } from "./feel/mount";
import { createAudioEngine, DEFAULT_MUSIC_INTENSITY, TRACKS } from "./audio";
import { BIOMES, paletteForBiome, trackBiome, type Biome } from "./biomes";
import { DEFAULT_GAME_CONFIG, type BeatMode } from "./contracts/events";
import { createWorld } from "./engine";
import { createGame } from "./game";
import { createInput } from "./input";
import { createBoardRenderer } from "./render";
import {
  beatModeLabels, biomeAnnouncement, boardHelp, chainLabel, hudAnnouncement, livesLabel, scoreLabel,
} from "./ui/labels";
import { setupSettingsMotion } from "./ui/motion";
import { feelOptions, settings } from "./ui/settings";
import { setupSettings, setupTracks } from "./ui/screens";
import { setupTapHint } from "./ui/tapHint";
import { applyPalette, paletteTheme, type Appearance, type WarmAccent } from "./ui/tokens";

const el = (id: string) => document.getElementById(id)!;
const board = el("board");
const modes = Object.keys(beatModeLabels) as BeatMode[];
const help = {
  soft: "Open cells to refill time. No beat bonuses.",
  medium: "Play on the beat for extra points and time.",
  hard: "The time bank drains 35% faster.",
};
let mode = DEFAULT_GAME_CONFIG.beatMode;

let game: ReturnType<typeof createGame> | undefined;
let renderer: ReturnType<typeof createBoardRenderer> | undefined;
let input: ReturnType<typeof createInput> | undefined;
let busy = false;
const audio = createAudioEngine();
const { clock } = audio;
setupSettings(audio);
const tapHint = setupTapHint(el("tap-hint"));
const post = setupPosting();
let resultId = 0;
setupHistory(() => start(), () => ({ track: tracks.track.name, mode }));
let recording: ReturnType<typeof recorder> | undefined;
let lastRun: Replay | undefined;
let player: ReturnType<typeof playback> | undefined;
let started = 0;
let nextAnnouncement = 0;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let feedback: ReturnType<typeof mountFeel> | undefined;
let biomeTracker = trackBiome();
let activeBiome: Biome = BIOMES[0]!;
function applyBiomeLook(biome: Biome, appearance: Appearance, accent: WarmAccent) {
  const palette = paletteForBiome(biome, appearance, accent);
  renderer?.setPalette(palette ? paletteTheme(palette) : null);
  applyPalette(document.documentElement, palette);
}
function applyBiome(biome: Biome, immediate: boolean) {
  activeBiome = biome;
  applyBiomeLook(biome, settings.value.theme, settings.value.accent);
  feedback?.feel.setShakeStyle(biome.shake);
  if (immediate) audio.setIntensity(biome.musicLayer.intensity);
  else audio.setMusicIntensityOnBeat(biome.musicLayer.intensity);
}
function applyMotion() {
  const options = feelOptions(settings.value, motion.matches);
  document.documentElement.dataset.reducedMotion = String(options.reducedMotion);
  renderer?.setReducedMotion(options.reducedMotion);
  feedback?.feel.configure(options);
}
motion.addEventListener("change", applyMotion);
const tracks = setupTracks(audio, TRACKS);
// Try immediately where autoplay is allowed. A blocked resume can stay pending
// until a gesture, so let explicit track controls take ownership before click.
const greeting = new AbortController();
function greet(event?: Event) {
  if (event instanceof KeyboardEvent && ["Tab", "Shift", "Alt", "Control", "Meta"].includes(event.key)) return;
  const activates = !(event instanceof KeyboardEvent) || event.key === "Enter" || event.key === " ";
  if (activates && event?.target instanceof Element && event.target.closest("#preview, [data-step]")) {
    greeting.abort();
    return;
  }
  // Gestures may overlap pending unlocks. The first success aborts all other greetings.
  void audio.unlock().then(() => {
    if (greeting.signal.aborted || busy || game) return;
    greeting.abort();
    tracks.play();
  }, () => {});
}
for (const event of ["pointerdown", "keydown", "click"])
  window.addEventListener(event, greet, { signal: greeting.signal });
greet();

function applyBindings() {
  input?.setBindings(settings.value.bindings);
  el("board-help").textContent = boardHelp(settings.value.bindings);
}
settings.subscribe((s) => {
  renderer?.setTheme(s.theme, s.accent);
  renderer?.setLook(s.boardLook);
  applyBiomeLook(activeBiome, s.theme, s.accent);
  applyMotion();
  applyBindings();
});
setupSettingsMotion();
function selectMode(next: BeatMode) {
  recording?.mode(clock.now(), next);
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
  const transition = biomeTracker.observe(game.state.depth);
  if (transition.changed) {
    applyBiome(transition.to, false);
    // A fatal move must not overwrite the game over announcement.
    if (game.state.phase !== "over") {
      el("announce").textContent = biomeAnnouncement(transition.to.name);
      nextAnnouncement = clock.now() + 1;
    }
  }
  const s = game.state;
  el("health").ariaLabel = livesLabel(s.lives);
  el("hint-cost").textContent = " · Hint " + (s.hint ? "free" : DEFAULT_GAME_CONFIG.hintCost);
  el("health").innerHTML =
    "♥".repeat(s.lives) + "♡".repeat(DEFAULT_GAME_CONFIG.startingLives - s.lives) + "<small>Lives</small>";
  el("score").textContent = s.score.toLocaleString();
  el("score").ariaLabel = scoreLabel(s.score);
  el("chain").innerHTML = "×" + s.chain.multiplier + "<small>" + s.chain.combo + " combo</small>";
  el("chain").ariaLabel = chainLabel(s.chain.multiplier, s.chain.combo);
  el("difficulty").textContent =
    (player ? "Replay · " : "") + beatModeLabels[s.mode] +
    " · " + tracks.track.name + " · " + activeBiome.name;
  el("feedback").textContent = s.feedback;
  renderer?.setHint(s.hint);
  showBank(s.seconds);
  const over = s.phase === "over";
  const paused = s.phase === "paused";
  el("overlay").hidden = !over && !paused;
  el("run").inert = over || paused;
  el("replay").hidden = !over || !lastRun;
  el("options").hidden = over || !!player;
  if (!over && !paused) return;
  el("heading").textContent = over ? "Game over" : "Paused";
  el("heading").parentElement!.setAttribute("aria-describedby", over ? "result" : "summary");
  el("result").hidden = !over;
  el("summary").hidden = over;
  el("home").textContent = over ? "Menu" : "Choose track";
  el("summary").textContent =
    s.score.toLocaleString() +
    " points · " +
    s.cellsRevealed +
    (s.cellsRevealed === 1 ? " cell" : " cells") +
    " · Best combo " +
    s.bestCombo;
  el("keys").hidden = el("restart").hidden = over;
  el("continue").textContent = over ? "Play again" : "Resume";
  if (paused) el("options").append(el("modes"), el("mode"));
  if (!el("overlay").contains(document.activeElement)) el("continue").focus();
}
selectMode(mode);
let lastCursor: import("./contracts/board").Cell | null = null;
function frame() {
  requestAnimationFrame(frame);
  tracks.pulse();
  if (!game || !renderer || !input || game.state.phase !== "playing") return;
  if (player) {
    if (player.advance(clock.now(), started, game)) update();
  } else game.advance(clock.now());
  if (game.state.phase !== "playing") return;
  showBank(game.state.seconds);
  if (clock.now() >= nextAnnouncement) {
    const { score, lives, chain: { multiplier, combo } } = game.state;
    const message = hudAnnouncement(score, lives, multiplier, combo);
    if (el("announce").textContent !== message) el("announce").textContent = message;
    nextAnnouncement = clock.now() + 1;
  }
  const { active, cell } = input.cursor;
  const cursor = !player && active ? cell : null;
  if (cursor !== lastCursor) {
    lastCursor = cursor;
    renderer.setCursor(cursor);
    if (cursor) renderer.follow(cursor);
  }
  const beat = Math.floor(clock.beatPosition()) % 4;
  const reduced = document.documentElement.dataset.reducedMotion === "true";
  el("ticks")
    .querySelectorAll("i")
    .forEach((tick, i) => tick.classList.toggle("active", !reduced && i === beat));
}
function showBank(seconds: number) {
  const bar = el("bank");
  const value = document.documentElement.dataset.reducedMotion === "true" ? Math.ceil(seconds) : seconds;
  bar.style.setProperty("--remaining", String(value / MAX_BANK_SECONDS));
  const remaining = String(Math.ceil(seconds));
  if (bar.ariaValueNow !== remaining) bar.ariaValueNow = remaining;
}
frame();
clock.onBeat((tick) => {
  if (player) return;
  if (game?.state.phase === "playing") recording?.beat(clock.now(), tick);
  game?.beat(tick);
});
clock.onSection((name) => game?.bus.emit({ type: "section", name }));
function dispose() {
  player = recording = undefined;
  feedback?.dispose();
  feedback = undefined;
  input?.dispose();
  renderer?.dispose();
  lastCursor = null;
  game = renderer = input = undefined;
  applyPalette(document.documentElement, null);
  audio.setIntensity(DEFAULT_MUSIC_INTENSITY);
  biomeTracker = trackBiome();
  activeBiome = BIOMES[0]!;
  audio.stop();
}
function menu() {
  dispose();
  el("run").hidden = el("overlay").hidden = true;
  el("brand").hidden = el("links").hidden = el("menu").hidden = false;
  el("menu").insertBefore(el("modes"), el("run-options"));
  el("menu").insertBefore(el("mode"), el("run-options"));
  el("start").focus();
}
let daily = false;
async function start(isDaily = false, replay?: Replay) {
  if (busy) return;
  daily = isDaily;
  const challenge = daily ? dailyRun(new Date()) : undefined;
  busy = true;
  el("error").textContent = "";
  try {
    greeting.abort();
    tracks.stop();
    el("links").inert = el("menu").inert = true;
    dispose();
    await audio.unlock();
    const track = TRACKS.find(t => t.name === replay?.track) ?? tracks.track;
    await audio.loadTrack(track);
    await document.fonts.load("700 28px 'Space Grotesk'");
    const config = {
      ...DEFAULT_GAME_CONFIG,
      beatMode: replay?.mode ?? mode,
      seed: replay?.seed ?? challenge?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!,
      reducedMotion: feelOptions(settings.value, motion.matches).reducedMotion,
    };
    const difficulty = replay?.difficulty ?? settings.value.difficulty;
    const world = createWorld({ ...config, difficulty });
    el("brand").hidden = el("links").hidden = el("menu").hidden = el("overlay").hidden = true;
    el("run").hidden = false;
    renderer = createBoardRenderer(world);
    const view = renderer;
    view.setTheme(settings.value.theme, settings.value.accent);
    view.setLook(settings.value.boardLook);
    view.setReducedMotion(config.reducedMotion);
    await view.mount(board);
    if (replay) player = playback(replay, cell => {
      view.setCursor(cell);
      view.follow(cell);
    });
    const run = createGame(world, player ?? clock, config);
    game = run;
    feedback = mountFeel(
      board,
      view,
      run.bus,
      () => clock.now(),
      () => run.state.chain.perfect,
      null,
    );
    applyMotion();
    biomeTracker = trackBiome(run.state.depth);
    applyBiome(biomeTracker.biome, true);
    run.bus.on("paused", (e) => {
      if (e.paused) audio.pause();
      update();
    });
    const log: Replay = replay ?? { seed: config.seed, mode, difficulty, track: track.name, events: [] };
    run.bus.on("gameOver", (e) => {
      if (!run.state.seconds) recording?.timeout(clock.now());
      lastRun = log;
      recording = undefined;
      if (!replay) saveReplay(log);
      const finished = {
        date: new Date().toISOString(),
        track: tracks.track.name,
        mode: run.state.mode,
        difficulty,
        dailyDate: challenge?.dailyDate,
        score: e.score,
        cells: e.cellsRevealed,
        combo: e.bestCombo,
        perfect: run.state.perfectCount,
        duration: Math.max(0, Math.floor(clock.now() - started)),
      };
      if (!replay) finish(finished);
      const id = ++resultId;
      el("post-status").textContent = "";
      void post({ run: finished, replay: log }, !!replay).then(status => {
        if (id === resultId) el("post-status").textContent = status;
      });
      el("announce").textContent = "Game over, " + (run.state.lives ? "time ran out" : "zero lives") + ", " + e.score + " points";
      audio.stop();
      audio.playSfx("gameOver");
      update();
    });
    run.bus.on("mineHit", () => audio.playSfx("mineHit"));
    run.bus.on("reveal", (e) => audio.playSfx(e.cascade ? "cascade" : "reveal", { value: e.adjacentMines }));
    run.bus.on("flag", (e) => audio.playSfx(e.placed ? "flag" : "unflag"));
    run.bus.on("chord", () => audio.playSfx("chord"));
    input = createInput({
      board,
      get easyDig() {
        return settings.value.easyDig;
      },
      get easyFlag() {
        return settings.value.easyFlag;
      },
      get touchDefault() {
        return settings.value.touchDefault;
      },
      now: () => clock.now(),
      view: (c) => world.view(c),
      disabled: () => busy || run.state.phase !== "playing",
      hint: (at) => {
        if (replay) return null;
        run.advance(at);
        recording?.hint(at);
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
    applyBindings();
    input.setCellPicker((x, y) => view.pickCell(x, y));
    input.onView((a) => {
      if (a.type === "pan") view.panBy(a.dxPx, a.dyPx);
      else if (a.type === "zoom") view.zoomBy(a.anchorClientX, a.anchorClientY, a.factor);
      else view.zoomAt(a.anchorClientX, a.anchorClientY, 1);
    });
    input.onAction((a) => {
      if (a.type === "restart") return void start(daily);
      if ("cell" in a) {
        if (replay || run.state.phase !== "playing") return;
        recording?.move(a, clock.grade(a.at));
      }
      if (a.type === "reveal") tapHint.dismiss();
      if (replay && a.type === "pause") return run.pause(true);
      run.act(a);
      update();
    });
    started = nextAnnouncement = clock.now();
    if (!replay) recording = recorder(log, started);
    el("ticks").ariaLabel = track.bpm + " BPM, four beats per bar";
    el("bank").ariaValueMax = String(MAX_BANK_SECONDS);
    run.start(started);
    audio.start();
    update();
    board.focus();
    if (!document.hasFocus()) run.pause(true, player ? undefined : clock.now());
  } catch (error) {
    el("links").inert = el("menu").inert = false;
    menu();
    el("error").textContent = "Could not start. " + String(error);
  } finally {
    el("links").inert = el("menu").inert = false;
    busy = false;
  }
}
async function resume() {
  if (busy || game?.state.phase !== "paused") return;
  busy = true;
  try {
    await audio.resume();
    if (document.hasFocus()) {
      game?.pause(false, player ? undefined : clock.now());
      board.focus();
    } else audio.pause();
  } catch {
    el("error").textContent = "Audio could not resume. Please try again.";
  } finally {
    busy = false;
  }
}
el("start").onclick = () => start();
el("daily").onclick = () => start(true);
el("restart").onclick = () => start(daily);
el("continue").onclick = () => (game?.state.phase === "paused" ? resume() : start(daily));
el("replay").onclick = () => start(daily, lastRun);
el("home").onclick = () => {
  if (busy) return;
  menu();
  tracks.play();
};
el("pause").onclick = () => game?.pause(true, player ? undefined : clock.now());
window.addEventListener("blur", () => game?.pause(true, player ? undefined : clock.now()));
window.addEventListener(
  "keydown",
  (e) => {
    if (e.repeat || game?.state.phase !== "paused") return;
    if (document.querySelector("dialog[open]") || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === "Enter" || e.code === "Space" || e.code === "Tab") return;
    const { pause, restart } = settings.value.bindings;
    if (pause.includes(e.code)) {
      e.preventDefault();
      void resume();
    }
    if (restart.includes(e.code)) {
      e.preventDefault();
      void start(daily);
    }
  },
  true,
);
