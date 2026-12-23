import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAudioEngine, DEFAULT_MUSIC_INTENSITY } from "../../src/audio";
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

it("schedules a biome layer mix on the next context-clock beat despite output latency", () => {
  const { context, engine, starts } = setup();
  context.outputLatency = 0.18;
  const filter = context.createBiquadFilter.mock.results[0]!.value;
  engine.start();
  const origin = starts[0]!;
  const period = 60 / 96;
  const beat = origin + period * 2;
  context.currentTime = beat - 0.02;
  filter.frequency.setTargetAtTime.mockClear();

  engine.setMusicIntensityOnBeat(1);
  expect(filter.frequency.setTargetAtTime).toHaveBeenCalledWith(550 * 10, beat, 0.05);
  expect(filter.frequency.setTargetAtTime).toHaveBeenCalledTimes(1);

  context.currentTime = beat + 0.18 + 0.01;
  vi.mocked(requestAnimationFrame).mock.lastCall![0](0);
  expect(filter.frequency.setTargetAtTime).toHaveBeenCalledTimes(1);

  const next = beat + period;
  context.currentTime = beat + 0.01;
  filter.frequency.setTargetAtTime.mockClear();
  engine.setMusicIntensityOnBeat(0.5);
  expect(filter.frequency.setTargetAtTime).toHaveBeenCalledWith(550 * 10 ** 0.5, next, 0.05);
});

it("replaces a pending layer mix and clears it when playback stops", () => {
  const { context, engine, starts } = setup();
  const filter = context.createBiquadFilter.mock.results[0]!.value;
  engine.start();
  const origin = starts[0]!;
  const beat = origin + 60 / 96;
  context.currentTime = origin + 0.01;
  filter.frequency.setTargetAtTime.mockClear();
  filter.frequency.cancelScheduledValues.mockClear();

  engine.setMusicIntensityOnBeat(0.3);
  expect(filter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(550 * 10 ** 0.3, beat, 0.05);
  engine.setMusicIntensityOnBeat(0.8);
  expect(filter.frequency.cancelScheduledValues).toHaveBeenCalledWith(beat);
  expect(filter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(550 * 10 ** 0.8, beat, 0.05);
  engine.stop();

  const nextFilter = context.createBiquadFilter.mock.results.at(-1)!.value;
  starts.length = 0;
  engine.start();
  const values = nextFilter.frequency.setTargetAtTime.mock.calls.map((call: unknown[]) => call[0]);
  expect(values).toContain(550 * 10 ** DEFAULT_MUSIC_INTENSITY);
  expect(values).not.toContain(550 * 10 ** 0.3);
  expect(values).not.toContain(550 * 10 ** 0.8);
});
