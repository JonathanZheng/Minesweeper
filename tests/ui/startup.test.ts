// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import html from "../../index.html?raw";
import { audioContext } from "../audio/context";

it.each(["running", "suspended"])("plays the home track with audio initially %s", async (state) => {
  vi.resetModules();
  document.body.innerHTML = new DOMParser().parseFromString(html, "text/html").body.innerHTML;
  const { context, starts } = audioContext();
  context.state = state;
  if (state === "suspended") context.resume.mockRejectedValueOnce(new Error("Gesture required"));
  vi.stubGlobal("AudioContext", class { constructor() { return context; } });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
  vi.stubGlobal("requestAnimationFrame", () => 1);
  try {
    await import("../../src/main");
    const preview = document.getElementById("preview")!;
    if (state === "suspended") {
      expect(starts).toHaveLength(0);
      preview.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
      preview.click();
    }
    await vi.waitFor(() => expect(starts.length).toBeGreaterThan(0));
    expect(preview.ariaPressed).toBe("true");
    preview.click();
  } finally {
    vi.unstubAllGlobals();
  }
});
