// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { setupSettingsMotion, settingsMotionEnabled } from "../../src/ui/motion";
import { defaults, settings } from "../../src/ui/settings";

function rect(left: number, width: number) {
  return { left, width } as DOMRect;
}

function pointer(type: string, clientX: number) {
  return Object.assign(new Event(type, { bubbles: true }), { clientX });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  settings.set({ animationSpeed: defaults.animationSpeed, reducedMotion: defaults.reducedMotion });
  delete document.documentElement.dataset.reducedMotion;
  delete document.documentElement.dataset.settingsMotion;
});

beforeAll(() => {
  document.body.innerHTML = `
    <button class="round" id="round">Go</button>
    <input type="checkbox" role="switch" id="toggle" />
    <div class="segments" id="group" role="group" aria-label="Mode">
      <button aria-pressed="false">One</button>
      <button aria-pressed="true">Two</button>
    </div>
    <dialog id="settings"><input type="range" name="master" id="slider" /></dialog>
  `;
  const group = document.getElementById("group")!;
  const buttons = Array.from(group.querySelectorAll("button"));
  group.getBoundingClientRect = () => rect(100, 150);
  buttons[0]!.getBoundingClientRect = () => rect(104, 70);
  buttons[1]!.getBoundingClientRect = () => rect(177, 70);
  settings.set({ animationSpeed: 100, reducedMotion: false });
  setupSettingsMotion();
});

it("skips settings motion for reduced motion or an animation speed below 50 percent", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
  settings.set({ animationSpeed: 100, reducedMotion: false });
  expect(settingsMotionEnabled()).toBe(true);
  settings.set({ animationSpeed: 45 });
  expect(settingsMotionEnabled()).toBe(false);
  settings.set({ animationSpeed: 50 });
  expect(settingsMotionEnabled()).toBe(true);
  settings.set({ reducedMotion: true });
  expect(settingsMotionEnabled()).toBe(false);
  settings.set({ reducedMotion: false });
  document.documentElement.dataset.reducedMotion = "true";
  expect(settingsMotionEnabled()).toBe(false);
  delete document.documentElement.dataset.reducedMotion;
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {} }));
  expect(settingsMotionEnabled()).toBe(false);
});

it("squashes controls on release and glides one pill with pointer and keyboard clicks", async () => {
  const group = document.getElementById("group")!;
  const buttons = Array.from(group.querySelectorAll("button"));
  settings.set({ animationSpeed: 100, reducedMotion: false });
  expect(document.documentElement.dataset.settingsMotion).toBe("on");
  expect(group.dataset.glide).toBe("true");
  expect(group.querySelectorAll(".pill-glide")).toHaveLength(1);
  const pill = group.querySelector<HTMLElement>(".pill-glide")!;
  expect(pill.getAttribute("aria-hidden")).toBe("true");
  expect(pill.style.transform).toBe("translateX(77px)");
  expect(pill.style.width).toBe("70px");
  expect(buttons[1]!.getAttribute("aria-pressed")).toBe("true");

  const round = document.getElementById("round")!;
  round.click();
  expect(round.classList.contains("squash")).toBe(true);
  round.dispatchEvent(new Event("animationend", { bubbles: true }));
  expect(round.classList.contains("squash")).toBe(false);
  const toggle = document.getElementById("toggle")!;
  toggle.click();
  expect(toggle.classList.contains("squash")).toBe(true);

  buttons[1]!.setAttribute("aria-pressed", "false");
  buttons[0]!.setAttribute("aria-pressed", "true");
  buttons[0]!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await Promise.resolve();
  expect(pill.style.transform).toBe("translateX(4px)");
  expect(group.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(1);

  settings.set({ animationSpeed: 40 });
  expect(document.documentElement.dataset.settingsMotion).toBe("off");
  round.classList.remove("squash");
  round.click();
  expect(round.classList.contains("squash")).toBe(false);
  settings.set({ reducedMotion: true, animationSpeed: 100 });
  expect(document.documentElement.dataset.settingsMotion).toBe("off");
});

it("tilts the slider thumb with drag velocity and eases back on release", () => {
  vi.useFakeTimers();
  let now = 1000;
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
    setTimeout(() => {
      now += 16;
      callback(now);
    }, 16),
  );
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  const slider = document.getElementById("slider")!;
  slider.dispatchEvent(pointer("pointerdown", 50));
  now += 16;
  window.dispatchEvent(pointer("pointermove", 150));
  vi.advanceTimersByTime(32);
  const tilted = parseFloat(slider.style.getPropertyValue("--thumb-tilt"));
  expect(tilted).toBeGreaterThan(0.5);
  expect(tilted).toBeLessThanOrEqual(6);
  window.dispatchEvent(pointer("pointerup", 150));
  vi.advanceTimersByTime(2000);
  expect(parseFloat(slider.style.getPropertyValue("--thumb-tilt"))).toBe(0);
});
