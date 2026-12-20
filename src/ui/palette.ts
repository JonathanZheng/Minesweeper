import type { WarmAccent } from "./tokens";

export function setupPalette(root: HTMLElement, select: (accent: WarmAccent) => void) {
  const toggle = root.querySelector<HTMLButtonElement>("[aria-expanded]")!;
  const panel = root.querySelector<HTMLElement>(".palette-swatches")!;
  const swatches = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-colour]"));
  const labels = Array.from(root.querySelectorAll<HTMLElement>("[data-accent-name]"));
  let open = false;

  function expand(next: boolean) {
    open = next;
    toggle.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;
    if (open) panel.scrollIntoView?.({ block: "nearest" });
  }
  function selected() {
    return swatches.find((button) => button.getAttribute("aria-pressed") === "true");
  }
  toggle.addEventListener("click", () => {
    expand(!open);
    if (open) selected()?.focus();
  });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      expand(false);
      toggle.focus();
      return;
    }
    const step =
      event.key === "ArrowUp" || event.key === "ArrowLeft"
        ? -1
        : event.key === "ArrowDown" || event.key === "ArrowRight"
          ? 1
          : 0;
    const index = swatches.indexOf(event.target as HTMLButtonElement);
    if (!step || index < 0) return;
    event.preventDefault();
    swatches[(index + step + swatches.length) % swatches.length]!.focus();
  });
  for (const button of swatches) {
    button.addEventListener("click", () => {
      select(button.dataset.colour as WarmAccent);
      expand(false);
      toggle.focus();
    });
  }
  expand(false);

  return {
    sync(accent: WarmAccent) {
      let name = "";
      for (const button of swatches) {
        const active = button.dataset.colour === accent;
        button.setAttribute("aria-pressed", String(active));
        if (active) name = button.title;
      }
      for (const label of labels) label.textContent = name;
    },
  };
}
