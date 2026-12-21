import type { MusicSource } from "../../src/contracts/audio";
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
    state: "running",
    suspend: vi.fn(async () => { context.state = "suspended"; }),
    resume: vi.fn(async () => { context.state = "running"; }),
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

it.each([1, 1234, 3600000])("preserves fractional beats across a %i ms pause", async duration => {
  const { context, engine, starts } = setup();
  const beats: number[] = [];
  engine.clock.onBeat(tick => beats.push(tick.beat));
  engine.start();
  const frame = () => vi.mocked(requestAnimationFrame).mock.lastCall![0](0);
  const origin = starts[0]!;
  const period = 60 / engine.clock.bpm;
  function advance(seconds: number) {
    if (context.state === "running") context.currentTime += seconds;
    frame();
  }
  advance(origin + period * 0.75 - context.currentTime);
  const now = engine.clock.now();
  const grade = engine.clock.grade(now);
  engine.pause();
  vi.advanceTimersByTime(duration);
  advance(duration / 1000);
  expect(engine.clock.now()).toBe(now);
  expect(engine.clock.grade(engine.clock.now())).toEqual(grade);
  expect(engine.clock.beatPosition()).toBeCloseTo(0.75);
  expect(beats).toEqual([0]);
  await engine.resume();
  expect(engine.clock.beatPosition()).toBeCloseTo(0.75);
  advance(period * 0.24);
  expect(beats).toEqual([0]);
  advance(period * 0.02);
  frame();
  advance(period);
  expect(beats).toEqual([0, 1, 2]);
});

it("ignores redundant transitions and drops effects during pause and resume", async () => {
  const { engine, context, starts } = setup();
  engine.start();
  await engine.resume();
  engine.pause();
  engine.pause();
  starts.length = 0;
  engine.playSfx("flag");
  const pending = engine.resume();
  engine.playSfx("uiMove", { quantise: "none" });
  await Promise.all([pending, engine.resume()]);
  await engine.resume();
  expect(context.suspend).toHaveBeenCalledOnce();
  expect(context.resume).toHaveBeenCalledOnce();
  expect(starts).toEqual([]);
  engine.playSfx("flag");
  expect(starts.length).toBeGreaterThan(0);
});

it("keeps a new pause active when a previous resume settles", async () => {
  const { engine, context, starts } = setup();
  engine.start();
  engine.pause();
  const pending = engine.resume();
  engine.pause();
  await pending;
  starts.length = 0;
  engine.playSfx("flag");
  expect(starts).toEqual([]);
  expect(context.state).toBe("suspended");
  engine.stop();
  expect(context.state).toBe("running");
  engine.playSfx("flag");
  expect(starts.length).toBeGreaterThan(0);
});

it.each(TRACKS)("plays $name through the shared music clock", async track => {
  const { context, engine, starts } = setup();
  const source: MusicSource = engine;
  const tick = vi.fn();
  const unsubscribe = source.clock.onBeat(tick);
  await engine.loadTrack(track);
  expect(source.clock.bpm).toBe(track.bpm);
  source.pause();
  expect(context.suspend).not.toHaveBeenCalled();
  expect(source.clock.beatPosition()).toBe(0);
  await source.play();
  const origin = starts[0]!;
  context.currentTime = origin + 30 / track.bpm;
  const frame = vi.mocked(requestAnimationFrame).mock.calls.at(-1)![0];
  frame(0);
  expect(tick).toHaveBeenCalledWith(expect.objectContaining({ beat: 0, audioTime: origin }));
  unsubscribe();
  source.pause();
  expect(source.clock.beatPosition()).toBeCloseTo(0.5);
  await source.play();
  await source.play();
  expect(context.resume).toHaveBeenCalledOnce();
  context.currentTime = origin + 60 / track.bpm;
  frame(0);
  expect(tick).toHaveBeenCalledOnce();
  expect(source.clock.beatPosition()).toBeCloseTo(1);
  expect(source.clock.grade(source.clock.now()).grade).toBe("perfect");
  engine.stop();
});
