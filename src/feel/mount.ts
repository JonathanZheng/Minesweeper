import type { EventBus } from "../contracts/events";
import type { FeelView } from "../contracts/render";
import { tokens } from "../ui/tokens";
import { Feel } from "./index";

export function mountFeel(host: HTMLElement, view: FeelView, bus: EventBus,
  now: () => number, perfect: () => number,
  motion: MediaQueryList | null = matchMedia("(prefers-reduced-motion: reduce)")) {
  const feel = new Feel(now);
  // A host that combines system and player preferences manages motion itself.
  const sync = () => { if (motion) feel.setReducedMotion(motion.matches); };
  sync();
  motion?.addEventListener("change", sync);
  const layer = document.createElement("div");
  layer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden";
  host.append(layer);
  const edge = layer.appendChild(document.createElement("div"));
  edge.style.cssText = "position:absolute;inset:0;border:2px solid " + tokens.color.accent;
  const dots = feel.particles.map(() => {
    const dot = layer.appendChild(document.createElement("i"));
    dot.style.cssText = "position:absolute;left:50%;top:50%;width:4px;height:4px;border-radius:50%;opacity:0";
    return dot.style;
  });
  let frame = 0;
  function draw() {
    const { centre, cellSize } = view.viewport;
    feel.sample(cellSize);
    view.setShakeOffset(feel.x, feel.y);
    edge.style.opacity = String(feel.light * .5);
    layer.style.background = feel.wash && !feel.settings.reducedMotion ? feel.color +
      Math.round(feel.wash * 26).toString(16).padStart(2, "0") : "";
    layer.style.boxShadow = feel.wash && feel.settings.reducedMotion ? "inset 0 0 0 2px " + feel.color : "";
    for (let i = 0; i < dots.length; i++) {
      const p = feel.particles[i]!;
      const style = dots[i]!;
      if (!p.alpha) {
        if (style.opacity !== "0") style.opacity = "0";
        continue;
      }
      const t = 1 - p.alpha;
      const x = (p.x - centre.x + p.vx * t) * cellSize + feel.x;
      const y = (p.y - centre.y + p.vy * t + t * t * .6) * cellSize + feel.y;
      style.transform = `translate(${x - 2}px,${y - 2}px)`;
      style.backgroundColor = p.color;
      style.opacity = String(p.alpha);
    }
    frame = requestAnimationFrame(draw);
  }
  const off = bus.onAny(event => feel.event(event, perfect()));
  draw();
  return { feel, dispose() {
    off();
    motion?.removeEventListener("change", sync);
    cancelAnimationFrame(frame);
    view.setShakeOffset(0, 0);
    layer.remove();
  }};
}
