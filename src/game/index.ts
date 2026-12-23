import { trace, tracing } from "../trace";
import * as bank from "./bank";
import type { BeatClock, BeatTick } from "../contracts/audio";
import type { Cell, World } from "../contracts/board";
import type { InputAction } from "../contracts/input";
import { createEventBus, DEFAULT_GAME_CONFIG, type BeatMode } from "../contracts/events";
import { depthOf, initialDepth } from "../biomes";
import { initialChain, scoreMove } from "./scoring";

export function createGame(
  world: World,
  clock: Pick<BeatClock, "grade">,
  config = DEFAULT_GAME_CONFIG,
) {
  const bus = createEventBus();
  const state = {
    phase: "menu" as "menu" | "playing" | "paused" | "over",
    mode: config.beatMode,
    lives: config.startingLives,
    score: 0,
    bestCombo: 0,
    perfectCount: 0,
    cellsRevealed: 0,
    chain: initialChain,
    hint: null as Cell | null,
    seconds: bank.START_BANK_SECONDS,
    feedback: "",
    depth: initialDepth(world),
  };
  let last = 0;
  let elapsed = 0;
  function advance(at: number) {
    if (state.phase !== "playing" || at <= last) return;
    const delta = at - last;
    last = at;
    adjust(-bank.drain(elapsed, delta, state.mode === "hard"));
    elapsed += delta;
  }
  function score(delta: number) {
    state.score += delta;
    bus.emit({ type: "scoreChanged", score: state.score, delta });
  }
  function chain(next: typeof initialChain) {
    const broke = state.chain.combo > 0 && next.combo === 0;
    state.chain = next;
    state.bestCombo = Math.max(state.bestCombo, next.combo);
    bus.emit({ type: "comboChanged", combo: next.combo, multiplier: next.multiplier, broke });
  }
  function adjust(seconds: number) {
    state.seconds = Math.max(0, Math.min(bank.MAX_BANK_SECONDS, state.seconds + seconds));
    if (!state.lives || !state.seconds) {
      if (!state.seconds) state.feedback = "Time ran out";
      state.phase = "over";
      bus.emit({
        type: "gameOver",
        score: state.score,
        cellsRevealed: state.cellsRevealed,
        bestCombo: state.bestCombo,
      });
    }
  }
  function beat(tick: BeatTick) {
    if (state.phase !== "playing") return;
    bus.emit({ type: "beat", tick });
  }
  function pause(paused: boolean, at = last) {
    if (state.phase !== (paused ? "playing" : "paused")) return;
    if (paused) advance(at);
    if (!state.seconds) return;
    last = Math.max(last, at);
    state.phase = paused ? "paused" : "playing";
    bus.emit({ type: "paused", paused });
  }
  function act(action: Exclude<InputAction, { type: "restart" }>) {
    if (tracing) trace("act", `${action.type} phase=${state.phase}`);
    if (state.phase !== "playing") return;
    advance(action.at);
    if (state.phase !== "playing") return;
    if (action.type === "pause") return pause(true);
    const { cell, type, at } = action;
    if (type === "flag") {
      const change = world.toggleFlag(cell);
      trace("result", change);
      if (change !== "noop") bus.emit({ type: "flag", cell, placed: change === "flagged" });
      return;
    }
    const chord = type === "chord";
    const results = chord ? world.chord(cell) : [world.reveal(cell)];
    for (const result of results) {
      if (result.type === "safe") {
        for (const opened of result.opened) state.depth = Math.max(state.depth, depthOf(opened, world.origin));
      } else if (result.type === "mine") {
        state.depth = Math.max(state.depth, depthOf(result.cell, world.origin));
      }
    }
    const opened = results.reduce((n, r) => (r.type === "safe" ? n + r.opened.length : n), 0);
    const mines = results.filter((r) => r.type === "mine");
    if (tracing) trace("result", `opened=${opened} mines=${mines.length}${!opened && !mines.length ? " noop" : ""}`);
    if (!opened && !mines.length) return;
    state.hint = null;
    state.cellsRevealed += opened;
    if (opened) {
      const timing = clock.grade(at);
      const view = world.view(cell);
      if (chord) bus.emit({ type: "chord", cell, opened, timing });
      else if (view.kind === "revealed")
        bus.emit({
          type: "reveal",
          cell,
          opened,
          timing,
          adjacentMines: view.adjacentMines,
          cascade: results.some((r) => r.type === "safe" && r.cascade),
        });
      if (!mines.length) {
        const move = scoreMove(state.chain, state.mode, timing.grade, chord, opened);
        adjust((chord ? bank.CHORD_SECONDS : bank.REVEAL_SECONDS) +
          (opened - 1) * bank.PER_EXTRA_CELL_SECONDS + (move.onBeat ? bank.ON_BEAT_SECONDS : 0));
        state.feedback = [
          state.mode === "soft" ? "" : { perfect: "Perfect", good: "Good", off: "Off beat" }[timing.grade],
          ...move.awards.map((a) => a.name),
          "+" + move.points,
        ]
          .filter(Boolean)
          .join(" · ");
        if (move.chain.perfect) state.perfectCount++;
        chain(move.chain);
        score(move.points);
      }
    }
    for (const mine of mines) {
      if (state.phase !== "playing") break;
      state.lives--;
      state.feedback = "Mine hit";
      chain(initialChain);
      bus.emit({ type: "mineHit", cell: mine.cell, livesLeft: state.lives });
      adjust(-bank.MINE_PENALTY_SECONDS);
    }
  }
  function hint() {
    if (state.phase !== "playing") return null;
    if (state.hint) return state.hint;
    if (state.score < config.hintCost) {
      state.feedback = "Hint needs " + config.hintCost + " points";
      return null;
    }
    state.hint = world.nextSafeMove();
    state.chain = { ...state.chain, hintFree: 0 };
    state.feedback = "Hint · −" + config.hintCost;
    score(-config.hintCost);
    bus.emit({ type: "hintUsed", cell: state.hint, cost: config.hintCost });
    return state.hint;
  }
  function setMode(mode: BeatMode) {
    if (state.mode === mode) return;
    state.mode = mode;
    state.feedback = "";
    state.chain = { ...state.chain, perfect: 0 };
  }
  return {
    state,
    bus,
    act,
    beat,
    hint,
    pause,
    setMode,
    advance,
    start(at = 0) {
      if (state.phase !== "menu") return;
      last = at;
      state.phase = "playing";
    },
  };
}
