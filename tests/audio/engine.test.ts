import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAudioEngine, TRACKS } from "../../src/audio";

function parameter() {
  return {
    value: 0, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
  };
}

function setup() {
  const starts: number[] = [];
  const node = () => ({
    context,
    connect: (target: unknown) => target,
    disconnect: vi.fn(),
  });
  const source = () => ({
    ...node(), frequency: parameter(),
    start: (at: number) => starts.push(at), stop: vi.fn(),
  });
  const context = {
    currentTime: 1, sampleRate: 8000, baseLatency: 0, outputLatency: 0,
    get destination() { return node(); },
    createGain: vi.fn(() => ({ ...node(), gain: parameter() })),
    createOscillator: vi.fn(source),
    createBufferSource: vi.fn(source),
    createBiquadFilter: vi.fn(() => ({ ...node(), Q: parameter(), frequency: parameter() })),
    createDynamicsCompressor: vi.fn(() => ({
      ...node(), threshold: parameter(), knee: parameter(), ratio: parameter(),
      attack: parameter(), release: parameter(),
    })),
    createWaveShaper: vi.fn(node),
    createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(8000) })),
  };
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

it("skips expired sixteenths after a long scheduler gap", () => {
  const { context, engine, starts } = setup();
  engine.start();
  const origin = starts[0]!;
  expect(origin).toBeGreaterThan(context.currentTime);
  starts.length = 0;
  // At 96 BPM, the next step after this gap is a single hat at step 386.
  context.currentTime = origin + 60.25;
  vi.advanceTimersByTime(25);
  expect(starts).toHaveLength(1);
  expect(starts[0]).toBeCloseTo(origin + 386 * 15 / 96);
  expect(starts[0]).toBeLessThan(context.currentTime + 0.15);
  vi.advanceTimersByTime(25);
  expect(starts).toHaveLength(1);
});

it("disconnects only the retired layers and effects bus once the fade has finished", () => {
  const { context, engine } = setup();
  const gains = context.createGain.mock.results.map(result => result.value);
  const oldLayers = [...gains.slice(-5), context.createBiquadFilter.mock.results[0]!.value];
  engine.start();
  engine.stop();
  engine.start();
  vi.advanceTimersByTime(10);
  for (const node of oldLayers) expect(node.disconnect).not.toHaveBeenCalled();
  vi.advanceTimersByTime(100);
  for (const node of oldLayers) expect(node.disconnect).toHaveBeenCalledOnce();
  for (const result of [...context.createGain.mock.results, ...context.createBiquadFilter.mock.results]) {
    if (!oldLayers.includes(result.value)) expect(result.value.disconnect).not.toHaveBeenCalled();
  }
});

it("plays effects immediately before playback and after stopping, regardless of grid", () => {
  const { context, engine, starts } = setup();
  engine.playSfx("uiMove");
  expect(starts[0]).toBe(context.currentTime);
  engine.start();
  engine.stop();
  context.currentTime = 2.48;
  starts.length = 0;
  engine.playSfx("reveal", { quantise: 1 });
  expect(starts[0]).toBe(context.currentTime);
});

it("snaps effects to nearby grid points and bypasses waits over the limit", () => {
  const { context, engine, starts } = setup();
  engine.start();
  const origin = starts[0]!;
  const next = origin + 15 / 96;
  const play = () => {
    starts.length = 0;
    engine.playSfx("reveal");
    return starts[0];
  };
  context.currentTime = next - 0.071;
  expect(play()).toBe(context.currentTime);
  context.currentTime = next - 0.069;
  expect(play()).toBeCloseTo(next);
  engine.setMaxQuantiseWait(0);
  expect(play()).toBe(context.currentTime);
  engine.setMaxQuantiseWait(0.2);
  context.currentTime = origin + 0.01;
  expect(play()).toBeCloseTo(next);
  starts.length = 0;
  engine.playSfx("flag", { quantise: "none" });
  expect(starts[0]).toBe(context.currentTime);
});

it("rejects an unknown preset, invalid tempo and unsupported meter without changing tracks", async () => {
  const { engine } = setup();
  const track = TRACKS[1]!;
  await expect(engine.loadTrack({ ...track, id: "missing" })).rejects.toThrow("Unknown track");
  await expect(engine.loadTrack({ ...track, beatsPerBar: 3 })).rejects.toThrow("four beats");
  for (const bpm of [0, -1, Infinity, NaN]) {
    await expect(engine.loadTrack({ ...track, bpm })).rejects.toThrow("positive tempo");
  }
  expect(engine.clock.bpm).toBe(TRACKS[0]!.bpm);
  await engine.loadTrack(track);
  expect(engine.clock.bpm).toBe(track.bpm);
});
