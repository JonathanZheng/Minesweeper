import { expect, it } from "vitest";
import { Feel } from "../../src/feel";
import { tokens } from "../../src/ui/tokens";

const mine = { type: "mineHit", cell: { x: 1, y: 2 }, livesLeft: 1 } as const;

it("scales directional shake by zoom, damps and settles exactly", () => {
  let time = 0;
  const feel = new Feel(() => time);
  feel.shake({ strength: .1, durationMs: 200, angle: Math.PI / 2 });
  feel.sample(26);
  expect(feel.y).toBeCloseTo(2.6);
  expect(feel.x).toBeCloseTo(0);
  feel.sample(52);
  expect(feel.y).toBeCloseTo(5.2);
  time = .1;
  feel.sample(52);
  expect(Math.abs(feel.y)).toBeCloseTo(1.3);
  time = .2;
  feel.sample(52);
  expect(feel.y).toBe(0);
});

it("drops motion and pending effects when paused", () => {
  const feel = new Feel(() => 0);
  feel.event(mine);
  feel.sample(52);
  expect(feel.x).toBeGreaterThan(0);
  feel.event({ type: "paused", paused: true });
  feel.event(mine);
  feel.event({ type: "paused", paused: false });
  feel.sample(52);
  expect([feel.x, feel.y, feel.wash]).toEqual([0, 0, 0]);
  expect(feel.particles.every(p => !p.alpha)).toBe(true);
});

it("drops flash, shake, pulse and particles with reduced motion", () => {
  const feel = new Feel(() => 0);
  feel.setReducedMotion(true);
  feel.event(mine);
  feel.pulse(1);
  feel.sample(52);
  expect(feel.wash).toBe(0);
  expect([feel.x, feel.y, feel.light]).toEqual([0, 0, 0]);
  expect(feel.particles.every(p => !p.alpha)).toBe(true);
});

it("caps flashes below three per second and suppresses all flashes with reduced motion", () => {
  let time = 0;
  const feel = new Feel(() => time);
  feel.flash(tokens.color.burst, 180);
  feel.sample(52);
  expect(feel.wash).toBe(1);
  time = .2;
  feel.flash(tokens.color.accent, 160);
  feel.sample(52);
  expect(feel.color).toBe(tokens.color.burst);
  time = 1 / 3;
  feel.flash(tokens.color.accent, 160);
  feel.sample(52);
  expect(feel.color).toBe(tokens.color.burst);
  time = .34;
  feel.flash(tokens.color.accent, 160);
  feel.sample(52);
  expect(feel.color).toBe(tokens.color.accent);
  time = .67;
  feel.flash(tokens.color.burst, 180);
  expect(feel.color).toBe(tokens.color.accent);
  time = .68;
  feel.flash(tokens.color.burst, 180);
  expect(feel.color).toBe(tokens.color.burst);
  time = 1;
  feel.flash(tokens.color.accent, 160);
  expect(feel.color).toBe(tokens.color.burst);
  time = 1.02;
  feel.flash(tokens.color.accent, 160);
  expect(feel.color).toBe(tokens.color.accent);
  feel.configure({ reducedMotion: true });
  time = 2;
  feel.flash(tokens.color.burst, 180);
  feel.sample(52);
  expect(feel.wash).toBe(0);
  expect(feel.color).toBe(tokens.color.accent);
});

it("samples beat timestamps and distinguishes downbeats and perfect chords", () => {
  let time = 0;
  const feel = new Feel(() => time);
  const beat = (beat: number) => feel.event({ type: "beat",
    tick: { audioTime: 1, beat, bar: 0, beatInBar: beat } });
  beat(1);
  feel.sample(52);
  expect(feel.light).toBe(0);
  time = 1;
  feel.sample(52);
  const regular = feel.light;
  expect(regular).toBeGreaterThan(0);
  beat(0);
  feel.sample(52);
  expect(feel.light).toBeGreaterThan(regular);
  const down = feel.light;
  feel.event({ type: "chord", opened: 3, cell: mine.cell, timing: { grade: "perfect", errorSeconds: 0 } });
  feel.sample(52);
  expect(feel.light).toBeGreaterThan(down);
  time = 1.2;
  feel.sample(52);
  expect(feel.light).toBe(0);
});

it("bounds and reuses the pool and limits flashes independently of speed", () => {
  let time = 0;
  const feel = new Feel(() => time);
  const slots = feel.particles.slice();
  feel.configure({ animationSpeed: 3 });
  expect(feel.settings.animationSpeed).toBe(1.5);
  for (let i = 0; i < 50; i++) feel.event(mine);
  feel.sample(52);
  expect(feel.particles.filter(p => p.alpha)).toHaveLength(32);
  time = .31;
  feel.sample(52);
  expect(feel.particles.every(p => !p.alpha)).toBe(true);
  const combo = { type: "comboChanged", multiplier: 2, combo: 4, broke: false } as const;
  feel.event(combo, 4);
  expect(feel.color).toBe(tokens.color.burst);
  time = .34;
  feel.event(combo, 4);
  expect(feel.color).toBe(tokens.color.accent);
  feel.configure({ animationSpeed: 0, shakeEnabled: false });
  expect(feel.settings.animationSpeed).toBe(.5);
  feel.event(mine);
  feel.sample(52);
  expect(feel.x).toBe(0);
  expect(feel.particles[0]).toBe(slots[0]);
  expect(slots[0]!.alpha).toBe(1);
});
