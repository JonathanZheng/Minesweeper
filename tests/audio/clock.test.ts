import { describe, expect, it, vi } from "vitest";
import { arrangementBar, Transport } from "../../src/audio/clock";
import { TRACKS } from "../../src/audio/tracks";

const origin = 7.125;

function setup(track = TRACKS[0]!) {
  const context = { currentTime: origin, outputLatency: 0, baseLatency: 0 };
  const clock = new Transport(context, track);
  clock.start(origin);
  return { context, clock };
}

describe.each(TRACKS)("$name at $bpm BPM", track => {
  const period = 60 / track.bpm;

  it("tracks position and phase from the audio clock without accumulating drift", () => {
    const { context, clock } = setup(track);
    for (const position of [0, 1 / 8, 3.75, 15, 80000.375]) {
      context.currentTime = origin + position * period;
      expect(clock.beatPosition()).toBeCloseTo(position, 9);
      expect(clock.beatPhase()).toBeCloseTo(position % 1, 9);
    }
    context.currentTime = origin + 8 * period - 0.0000001;
    expect(clock.beatPhase()).toBe(0);
    clock.stop();
    expect(clock.beatPosition()).toBe(0);
  });

  it("advances past exact boundaries and preserves the order of subdivisions", () => {
    const { context, clock } = setup(track);
    for (const subdivision of [1, 2, 4, 8] as const) {
      for (let step = 0; step < 40; step++) {
        const boundary = origin + (step / subdivision) * period;
        context.currentTime = boundary - 0.00001;
        expect(clock.nextSubdivisionTime(subdivision)).toBe(boundary);
        context.currentTime = boundary;
        const next = clock.nextSubdivisionTime(subdivision);
        expect(next).toBeGreaterThan(clock.now());
        expect(next).toBeCloseTo(boundary + period / subdivision, 10);
      }
    }
    context.currentTime = origin + 0.01;
    const times = ([8, 4, 2, 1] as const).map(n => clock.nextSubdivisionTime(n));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("includes both edges of each grading window and preserves the error sign", () => {
    const { clock } = setup(track);
    const beat = origin + 91 * period;
    for (const sign of [-1, 1]) {
      for (const [error, grade] of [
        [0, "perfect"], [0.045, "perfect"], [0.045001, "good"],
        [0.09, "good"], [0.090001, "off"],
      ] as const) {
        const result = clock.grade(beat + sign * error);
        expect(result.grade).toBe(grade);
        expect(result.errorSeconds).toBeCloseTo(sign * error, 10);
      }
    }
  });

  it("repeats the arrangement from loopStartBar while beats keep advancing", () => {
    const { context, clock } = setup(track);
    const total = track.sections.reduce((sum, s) => sum + s.bars, 0);
    const loop = total - track.loopStartBar;
    for (const section of track.sections) {
      context.currentTime = origin + section.startBar * track.beatsPerBar * period;
      expect(clock.currentSection()).toBe(section.name);
    }
    for (const end of [total, total + loop, total + loop * 60]) {
      context.currentTime = origin + end * track.beatsPerBar * period - 0.001;
      expect(clock.currentSection()).toBe("outro");
      context.currentTime += 0.001;
      expect(clock.currentSection()).toBe("build");
      expect(clock.beatPosition()).toBeCloseTo(end * track.beatsPerBar);
      expect(arrangementBar(track, end)).toBe(track.loopStartBar);
    }
  });
});

it("uses output latency when present and falls back to base latency", () => {
  const { context, clock } = setup();
  context.baseLatency = 0.01;
  context.outputLatency = 0.04;
  expect(clock.now()).toBeCloseTo(origin - 0.04);
  context.outputLatency = 0;
  expect(clock.now()).toBeCloseTo(origin - 0.01);
});

it("dispatches each audible beat once with exact times, including after a missed frame", () => {
  const { context, clock } = setup();
  const beat = vi.fn();
  const section = vi.fn();
  const offBeat = clock.onBeat(beat);
  const offSection = clock.onSection(section);
  context.outputLatency = 0.025;
  clock.dispatch();
  expect(beat).not.toHaveBeenCalled();
  context.currentTime += 0.026;
  clock.dispatch();
  clock.dispatch();
  expect(beat).toHaveBeenCalledTimes(1);
  for (let index = 1; index <= 8; index++) {
    context.currentTime += 60 / 96;
    clock.dispatch();
  }
  expect(beat).toHaveBeenCalledTimes(9);
  expect(beat).toHaveBeenLastCalledWith({ bar: 2, beat: 8, beatInBar: 0, audioTime: origin + 5 });
  expect(section.mock.calls).toEqual([["intro"], ["build"]]);
  offBeat();
  offSection();
  context.currentTime += 30;
  clock.dispatch();
  expect(beat).toHaveBeenCalledTimes(9);
  expect(section).toHaveBeenCalledTimes(2);
});

it("reports only the current beat and section after a minute without frames", () => {
  const { context, clock } = setup(TRACKS[3]!);
  const beat = vi.fn();
  const section = vi.fn();
  clock.onBeat(beat);
  clock.onSection(section);
  clock.dispatch();
  beat.mockClear();
  section.mockClear();

  context.currentTime += 60;
  clock.dispatch();
  clock.dispatch();
  expect(beat.mock.calls).toEqual([[{ beat: 160, bar: 40, beatInBar: 0, audioTime: origin + 60 }]]);
  expect(section.mock.calls).toEqual([["build"]]);
  context.currentTime += clock.period;
  clock.dispatch();
  expect(beat).toHaveBeenCalledTimes(2);
  expect(section).toHaveBeenCalledTimes(1);
});
