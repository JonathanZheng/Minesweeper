import { feelOptions, settings } from "./settings";
import "./motion.css";

const maxTilt = 6;
const minAnimationSpeed = 50;

export function settingsMotionEnabled() {
  const systemReduced =
    (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) ||
    document.documentElement.dataset.reducedMotion === "true";
  const { reducedMotion } = feelOptions(settings.value, systemReduced);
  return !reducedMotion && settings.value.animationSpeed >= minAnimationSpeed;
}

function syncMotionAttribute() {
  const enabled = settingsMotionEnabled();
  const root = document.documentElement;
  root.dataset.settingsMotion = enabled ? "on" : "off";
  if (!enabled) {
    for (const control of root.querySelectorAll(".squash")) control.classList.remove("squash");
  }
}

let installed = false;

function installSquash() {
  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !settingsMotionEnabled()) return;
    const control = target.closest<HTMLElement>('input[role="switch"], .round');
    if (!control) return;
    control.classList.remove("squash");
    void control.offsetWidth;
    control.classList.add("squash");
  });
  document.addEventListener("animationend", (event) => {
    const target = event.target;
    if (target instanceof Element && target.classList.contains("squash")) {
      target.classList.remove("squash");
    }
  });
}

function enhanceSegment(group: HTMLElement) {
  if (group.dataset.glide === "true") return;
  group.dataset.glide = "true";
  const pill = document.createElement("span");
  pill.className = "pill-glide";
  pill.setAttribute("aria-hidden", "true");
  group.prepend(pill);
  let placed = false;

  function place(animate = true) {
    const selected = group.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    const groupRect = group.getBoundingClientRect();
    const buttonRect = selected?.getBoundingClientRect();
    if (!selected || !buttonRect || buttonRect.width <= 0 || groupRect.width <= 0) {
      pill.style.opacity = "0";
      return;
    }
    const x = buttonRect.left - groupRect.left - group.clientLeft;
    const width = buttonRect.width;
    if (!placed || !animate || !settingsMotionEnabled()) {
      pill.style.transition = "none";
      pill.style.transform = `translateX(${x}px)`;
      pill.style.width = `${width}px`;
      pill.style.opacity = "1";
      void pill.offsetWidth;
      pill.style.transition = "";
      placed = true;
      return;
    }
    pill.style.transform = `translateX(${x}px)`;
    pill.style.width = `${width}px`;
    pill.style.opacity = "1";
  }

  place(false);
  requestAnimationFrame(() => place(false));
  group.addEventListener("click", () => requestAnimationFrame(() => place()));
  new MutationObserver(() => place()).observe(group, {
    attributes: true,
    attributeFilter: ["aria-pressed"],
    subtree: true,
  });
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(() => place(false));
    observer.observe(group);
    for (const button of group.querySelectorAll("button")) observer.observe(button);
  }
}

function installSliders() {
  const dialog = document.getElementById("settings");
  if (!dialog) return;
  const sliders = Array.from(dialog.querySelectorAll<HTMLInputElement>('input[type="range"]'));
  for (const input of sliders) {
    let dragging = false;
    let lastX = 0;
    let lastT = 0;
    let velocity = 0;
    let tilt = 0;
    let frame = 0;
    let running = false;

    const apply = () => input.style.setProperty("--thumb-tilt", tilt.toFixed(2) + "deg");

    function tick() {
      frame = 0;
      const now = performance.now();
      const dt = Math.max(1, now - lastT);
      lastT = now;
      if (!settingsMotionEnabled()) {
        dragging = false;
        velocity = 0;
        tilt = 0;
        apply();
        running = false;
        return;
      }
      if (dragging) {
        velocity *= Math.exp(-dt / 120);
        const target = Math.max(-maxTilt, Math.min(maxTilt, velocity * 6));
        tilt += (target - tilt) * (1 - Math.exp(-dt / 45));
      } else {
        tilt *= Math.exp(-dt / 90);
        if (Math.abs(tilt) < 0.05) {
          tilt = 0;
          apply();
          running = false;
          return;
        }
      }
      apply();
      frame = requestAnimationFrame(tick);
    }

    function start() {
      if (running) return;
      running = true;
      lastT = performance.now();
      frame = requestAnimationFrame(tick);
    }

    input.addEventListener("pointerdown", (event) => {
      if (!settingsMotionEnabled()) {
        tilt = 0;
        apply();
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        running = false;
        return;
      }
      dragging = true;
      lastX = event.clientX;
      lastT = performance.now();
      velocity = 0;
      start();
    });
    window.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = now - lastT;
      if (dt <= 0) return;
      const next = (event.clientX - lastX) / dt;
      velocity += (next - velocity) * 0.5;
      lastX = event.clientX;
      lastT = now;
    });
    const release = () => {
      if (!dragging && !running && tilt === 0) return;
      dragging = false;
      velocity = 0;
      if (!settingsMotionEnabled()) {
        tilt = 0;
        apply();
        return;
      }
      start();
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    input.addEventListener("blur", release);
  }
  settings.subscribe(() => {
    if (settingsMotionEnabled()) return;
    for (const input of sliders) input.style.setProperty("--thumb-tilt", "0deg");
  });
}

export function setupSettingsMotion() {
  syncMotionAttribute();
  if (installed) return;
  installed = true;
  if (typeof matchMedia === "function") {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    motion.addEventListener?.("change", syncMotionAttribute);
  }
  settings.subscribe(syncMotionAttribute);
  installSquash();
  installSliders();
  for (const group of document.querySelectorAll<HTMLElement>(".segments")) enhanceSegment(group);
}
