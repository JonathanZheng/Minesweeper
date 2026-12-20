// @vitest-environment jsdom
import { expect, it } from "vitest";
import html from "../../index.html?raw";
import css from "../../src/ui/tokens.css?raw";
import { storageKey } from "../../src/ui/settings";
import { appearanceNames, gameTheme, themes, warmAccents, type TileGradient, type WarmAccent } from "../../src/ui/tokens";

const accents = Object.keys(warmAccents) as WarmAccent[];
const style = document.createElement("style");
style.textContent = css;
document.head.append(style);

function fill({ from, to, angle, via }: TileGradient) {
  if (from === to && !via) return from;
  const middle = via ? `${via.color} ${via.offset * 100}%, ` : "";
  return `linear-gradient(${angle}deg, ${from}, ${middle}${to})`;
}

function checkPalette(theme: string, accent: string, colors: (typeof themes)[keyof typeof themes]["color"] | ReturnType<typeof gameTheme>["color"]) {
  Object.assign(document.documentElement.dataset, { theme, accent });
  const computed = getComputedStyle(document.documentElement);
  function check(role: string, expected: string) {
    let value = computed.getPropertyValue("--" + role).trim();
    // jsdom can leave the accent and its aliases unresolved.
    for (let i = 0; i < 2 && value.startsWith("var("); i++) {
      value = computed.getPropertyValue(value.slice(4, -1)).trim();
    }
    expect(value.replace(/,\s*/g, ", "), `${theme} ${accent} --${role}`).toBe(expected);
  }
  const { numbers, ...roles } = colors;
  for (const [role, value] of Object.entries(roles)) {
    check(role, typeof value === "string" ? value : fill(value));
  }
  const names = ["one", "two", "three", "four", "five", "six", "seven", "eight"];
  Object.values(numbers).forEach((value, index) => check(names[index]!, value));
}

it("matches the CSS palette to every theme and accent", () => {
  for (const [name, theme] of Object.entries(themes)) checkPalette(name, "ochre", theme.color);
  for (const theme of appearanceNames) {
    for (const accent of accents) checkPalette(theme, accent, gameTheme(theme, accent).color);
  }
});

it("restores saved colours before stylesheets and tolerates invalid storage", () => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const script = doc.querySelector("head script")!;
  expect(script.nextElementSibling?.matches('link[rel="stylesheet"]')).toBe(true);
  const run = new Function("document", "localStorage", script.textContent!);
  function restore(raw: string | null) {
    const root = doc.documentElement;
    root.dataset.theme = "warm";
    delete root.dataset.accent;
    run(doc, { getItem: (key: string) => key === storageKey ? raw : null });
    return { ...root.dataset };
  }
  for (const theme of appearanceNames) {
    for (const accent of accents) {
      expect(restore(JSON.stringify({ theme, accent }))).toEqual({ theme, accent });
    }
  }
  for (const raw of [null, "{", "null", '{"theme":"unknown","accent":"bad"}']) {
    expect(restore(raw)).toEqual({ theme: "warm" });
  }
  expect(() => run(doc, { getItem() { throw new Error("Storage disabled"); } })).not.toThrow();
});
