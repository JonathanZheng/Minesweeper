import { DEFAULT_GAME_CONFIG } from "../contracts/events";
import { actions, rebind, settings, type Action } from "./settings";
const el = (id: string) => document.getElementById(id)!;
const labels: Record<Action, string> = {
  moveUp: "Move up",
  moveDown: "Move down",
  moveLeft: "Move left",
  moveRight: "Move right",
  leap: "Leap",
  reveal: "Reveal",
  flag: "Flag",
  chord: "Chord",
  nextFrontier: "Next frontier",
  hint: `Hint (${DEFAULT_GAME_CONFIG.hintCost} points)`,
  pause: "Pause",
  restart: "Restart",
};
function keyName(code: string) {
  return code.replace(/^(Key|Digit)/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
}
export function setupKeys() {
  const dialog = el("bindings") as HTMLDialogElement;
  const prompt = el("prompt");
  let capture: { action: Action; index: number; button: HTMLButtonElement } | undefined;
  function finish(message = "Select a key to change it.") {
    capture?.button.setAttribute("aria-pressed", "false");
    capture = undefined;
    prompt.textContent = message;
  }
  const refresh: Array<() => void> = [];
  for (const action of actions) {
    const row = document.createElement("div");
    row.className = "row";
    const group = document.createElement("div");
    row.append(labels[action], group);
    el("actions").append(row);
    settings.value.bindings[action].forEach((_, index) => {
      const button = document.createElement("button");
      group.append(button);
      refresh.push(() => {
        const name = keyName(settings.value.bindings[action][index]!);
        button.textContent = name;
        button.ariaLabel = labels[action] + ", " + name;
      });
      button.onclick = () => {
        finish("Press a key for " + labels[action] + ". Escape cancels.");
        capture = { action, index, button };
        button.ariaPressed = "true";
      };
      button.onblur = () => {
        if (capture?.button === button) finish();
      };
    });
  }
  const render = () => refresh.forEach((update) => update());
  render();
  dialog.onkeydown = (e) => {
    if (!capture) return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.code === "Escape") return finish();
    const { action, index } = capture;
    const result = rebind(settings.value.bindings, action, index, e.code);
    if (result.conflict)
      return finish(keyName(e.code) + " is already used for " + labels[result.conflict] + ".");
    if (!result.bindings) return finish(result.error);
    settings.set({ bindings: result.bindings });
    render();
    finish(labels[action] + " now uses " + keyName(e.code) + ".");
  };
  el("reset").onclick = () => {
    settings.resetBindings();
    render();
    finish("Default keys restored.");
  };
  el("done").onclick = el("close-keys").onclick = () => dialog.close();
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-show="keys"]')) {
    button.onclick = () => {
      finish();
      dialog.showModal();
      dialog.scrollTop = 0;
    };
  }
}
