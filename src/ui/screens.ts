import type { AudioEngine, TrackMeta } from "../contracts/audio";
import type { BoardDifficulty } from "../contracts/board";
import { boardDifficultyLabels } from "../engine";
import { lookRanges } from "./boardLook";
import { setupKeys } from "./keyEditor";
import { setupPalette } from "./palette";
import { appearanceNames } from "./tokens";
import { settings } from "./settings";

const el = (id: string) => document.getElementById(id)!;
export function setupSettings(audio: AudioEngine) {
  setupKeys();
  for (const group of document.querySelectorAll(".difficulty")) {
    for (const level of Object.keys(boardDifficultyLabels) as BoardDifficulty[]) {
      const button = document.createElement("button");
      button.textContent = boardDifficultyLabels[level];
      button.onclick = () => settings.set({ difficulty: level });
      group.append(button);
      settings.subscribe(({ difficulty }) => {
        button.ariaPressed = String(level === difficulty);
      });
    }
  }
  for (const theme of appearanceNames) {
    const button = el("themes").querySelector<HTMLButtonElement>(`[value="${theme}"]`)!;
    button.onclick = () => settings.set({ theme });
    settings.subscribe((s) => { button.ariaPressed = String(s.theme === theme); });
  }
  const dialog = el("settings") as HTMLDialogElement;
  const palettes = Array.from(document.querySelectorAll<HTMLElement>("[data-palette]")).map((root) =>
    setupPalette(root, (accent) => settings.set({ accent })),
  );
  for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-settings]")) {
    button.onclick = () => {
      dialog.showModal();
      dialog.scrollTop = 0;
    };
  }
  el("back").onclick = () => dialog.close();
  for (const input of dialog.querySelectorAll<HTMLInputElement>("input[name]")) {
    const key = input.name;
    const lookKey = key === "tileSize" || key === "numberScale" ? key : null;
    if (lookKey) {
      const [min, max] = lookRanges[lookKey];
      input.min = String(min);
      input.max = String(max);
    }
    const value = lookKey ? settings.value.boardLook[lookKey] : settings.value[key as keyof typeof settings.value];
    function display() {
      const min = Number(input.min);
      const progress = (input.valueAsNumber - min) / (Number(input.max) - min);
      input.style.setProperty("--value", 100 * progress + "%");
      const label = input.value + (key === "tileSize" ? " px" : "%");
      input.nextElementSibling!.textContent = label;
      input.setAttribute("aria-valuetext", label);
    }
    if (typeof value === "boolean") input.checked = value;
    else {
      input.value = String(value);
      display();
    }
    input.oninput = () => {
      if (input.type === "range") display();
      if (lookKey) {
        settings.set({ boardLook: { ...settings.value.boardLook, [lookKey]: input.valueAsNumber } });
        return;
      }
      settings.set({ [key]: input.type === "range" ? input.valueAsNumber : input.checked });
    };
  }
  el("dig").onclick = () => settings.set({ touchDefault: "reveal" });
  el("flag").onclick = () => settings.set({ touchDefault: "flag" });
  settings.subscribe((s) => {
    audio.setMasterVolume(s.master / 100);
    audio.setMusicVolume(s.music / 100);
    audio.setSfxVolume(s.effects / 100);
    document.documentElement.dataset.theme = s.theme;
    document.documentElement.dataset.accent = s.accent;
    for (const palette of palettes) palette.sync(s.accent);
    el("dig").ariaPressed = String(s.touchDefault === "reveal");
    el("flag").ariaPressed = String(s.touchDefault === "flag");
  });
}

export function setupTracks(audio: AudioEngine, tracks: readonly (TrackMeta & { key: string })[]) {
  let track = tracks.find((t) => t.id === settings.value.track) ?? tracks[1]!;
  const button = el("preview");
  const echo = document.querySelector<SVGElement>(".echo")!;
  let generation = 0;
  function display(playing: boolean) {
    button.ariaPressed = String(playing);
    el("track").textContent = track.name;
    el("tempo").textContent = track.bpm + " BPM · " + track.key;
    button.ariaLabel =
      (playing ? "Stop preview of " : "Preview ") + track.name + ", " + el("tempo").textContent;
    if (!playing) echo.style.opacity = "0";
  }
  function stop() {
    generation++;
    if (button.ariaPressed === "true") audio.stop();
    display(false);
  }
  async function preview() {
    const id = ++generation;
    el("error").textContent = "";
    display(true);
    try {
      await audio.unlock();
      if (id !== generation) return;
      await audio.loadTrack(track);
      if (id === generation) audio.start();
    } catch {
      if (id === generation) {
        stop();
        el("error").textContent = "Could not preview this track.";
      }
    }
  }
  button.onclick = () => (button.ariaPressed === "true" ? stop() : preview());
  for (const arrow of document.querySelectorAll<HTMLButtonElement>("[data-step]")) {
    arrow.onclick = () => {
      track = tracks[(tracks.indexOf(track) + Number(arrow.dataset.step) + tracks.length) % tracks.length]!;
      settings.set({ track: track.id });
      void preview();
    };
  }
  display(false);
  return {
    get track() {
      return track;
    },
    stop,
    play() {
      if (button.ariaPressed !== "true") void preview();
    },
    pulse() {
      if (button.ariaPressed !== "true") return;
      if (document.documentElement.dataset.reducedMotion === "true") {
        echo.style.opacity = "0";
        echo.style.transform = "";
        return;
      }
      const phase = Math.max(0, audio.clock.beatPhase());
      echo.style.opacity = String(0.65 * (1 - phase) ** 2);
      echo.style.transform = "scale(" + (0.96 + 0.13 * phase) + ")";
    },
  };
}
