import { settings, type Settings } from "./settings";

type HintSettings = {
  readonly value: Settings;
  set(change: Partial<Settings>): void;
  subscribe(listener: (value: Settings) => void): () => void;
};

export function tapHintText(touchDefault: Settings["touchDefault"]) {
  return touchDefault === "flag"
    ? "Tap to flag, hold for more actions"
    : "Tap to dig, hold for more actions";
}

export function setupTapHint(root: HTMLElement, store: HintSettings = settings) {
  const text = root.querySelector<HTMLElement>("[data-tap-hint-text]")!;
  const button = root.querySelector<HTMLButtonElement>("[data-tap-hint-dismiss]")!;

  function sync(s: Settings) {
    text.textContent = tapHintText(s.touchDefault);
    root.hidden = s.tapHintSeen;
  }
  function dismiss() {
    if (!store.value.tapHintSeen) store.set({ tapHintSeen: true });
  }

  button.addEventListener("click", dismiss);
  const unsubscribe = store.subscribe(sync);
  return {
    dismiss,
    dispose() {
      unsubscribe();
      button.removeEventListener("click", dismiss);
    },
  };
}
