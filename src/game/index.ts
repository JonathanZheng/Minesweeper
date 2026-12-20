import type { BeatClock, BeatTick } from "../contracts/audio";
import type { Cell, World } from "../contracts/board";
import type { InputAction } from "../contracts/input";
import { createEventBus, DEFAULT_GAME_CONFIG, type BeatMode } from "../contracts/events";
import { initialChain, scoreMove } from "./scoring";

export function createGame(world: World, clock: Pick<BeatClock, "grade">, config = DEFAULT_GAME_CONFIG) {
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
    playerY: world.origin.y,
    line: world.origin.y - 6,
    feedback: "",
  };
  let lastBar: number | null = null;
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
  function lose(cell?: Cell) {
    state.lives--;
    state.feedback = cell ? "Mine hit" : "Caught by the line";
    chain(initialChain);
    if (cell) bus.emit({ type: "mineHit", cell, livesLeft: state.lives });
    if (!state.lives) {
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
    const bars = lastBar === null ? 0 : tick.bar - lastBar;
    lastBar = tick.bar;
    if (state.mode !== "hard") return;
    for (let i = 0; i < bars && state.lives; i++) {
      state.line++;
      const distanceToPlayer = state.playerY - state.line;
      bus.emit({ type: "dangerAdvanced", line: state.line, distanceToPlayer });
      if (distanceToPlayer <= 0) {
        lose();
        state.line = state.playerY - 6;
      }
    }
  }
  function pause(paused: boolean) {
    if (state.phase !== (paused ? "playing" : "paused")) return;
    state.phase = paused ? "paused" : "playing";
    bus.emit({ type: "paused", paused });
  }
  function act(action: Exclude<InputAction, { type: "restart" }>) {
    if (state.phase !== "playing") return;
    if (action.type === "pause") return pause(true);
    const { cell, type, at } = action;
    if (type === "flag") {
      const change = world.toggleFlag(cell);
      if (change !== "noop") bus.emit({ type: "flag", cell, placed: change === "flagged" });
      return;
    }
    const chord = type === "chord";
    const results = chord ? world.chord(cell) : [world.reveal(cell)];
    const opened = results.reduce((n, r) => (r.type === "safe" ? n + r.opened.length : n), 0);
    const mines = results.filter((r) => r.type === "mine");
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
        state.playerY = cell.y;
        const move = scoreMove(state.chain, state.mode, timing.grade, chord, opened);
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
    for (const mine of mines) if (state.lives) lose(mine.cell);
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
    state.line = state.playerY - 6;
    state.feedback = "";
    chain({ ...initialChain, hintFree: state.chain.hintFree });
  }
  return {
    state,
    bus,
    act,
    beat,
    hint,
    pause,
    setMode,
    start() {
      if (state.phase === "menu") state.phase = "playing";
    },
  };
}
