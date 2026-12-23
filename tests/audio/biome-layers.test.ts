import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAudioEngine } from "../../src/audio";
import { audioContext } from "./context";

function setup() {
  const { context, starts } = audioContext();
  const engine = createAudioEngine(context as unknown as AudioContext);
  return { context, engine, starts };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("holds a biome layer mix until the next beat on the shared clock", () => {
  const { context, engine, starts } = setup();
  const filter = context.createBiquadFilter.mock.results[0]!.value;
  engine.start();
  const origin = starts[0]!;
  filter.frequency.setTargetAtTime.mockClear();
  engine.setMusicIntensityOnBeat(1);
  expect(filter.frequency.setTargetAtTime).not.toHaveBeenCalled();
  context.currentTime = origin + 60 / 96 + 0.01;
  vi.mocked(requestAnimationFrame).mock.lastCall![0](0);
  expect(filter.frequency.setTargetAtTime).toHaveBeenCalledWith(550 * 10, expect.any(Number), 0.05);
});

it("replaces a pending layer mix and clears it when playback stops", () => {
  const { context, engine, starts } = setup();
  const filter = context.createBiquadFilter.mock.results[0]!.value;
  engine.start();
  filter.frequency.setTargetAtTime.mockClear();
  engine.setMusicIntensityOnBeat(0.3);
  engine.setMusicIntensityOnBeat(0.8);
  engine.stop();
  starts.length = 0;
  engine.start();
  const nextOrigin = starts[0]!;
  context.currentTime = nextOrigin + 60 / 96 + 0.01;
  vi.mocked(requestAnimationFrame).mock.lastCall![0](0);
  const values = filter.frequency.setTargetAtTime.mock.calls.map((call: unknown[]) => call[0]);
  expect(values).not.toContain(550 * 10 ** 0.3);
  expect(values).not.toContain(550 * 10 ** 0.8);
});
