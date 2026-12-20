import { expect, it } from "vitest";
import { pitch, TRACKS } from "../../src/audio/tracks";

it("provides four distinct presets", () => {
  expect(TRACKS.map(track => track.bpm)).toEqual([96, 118, 140, 160]);
  expect(new Set(TRACKS.map(track => track.id)).size).toBe(4);
});

it.each(TRACKS)("$name has contiguous sections and valid patterns", track => {
  expect(track.sections.map(s => s.name)).toEqual(["intro", "build", "drop", "break", "outro"]);
  let total = 0;
  for (const section of track.sections) {
    expect(section.startBar).toBe(total);
    expect(Number.isInteger(section.bars)).toBe(true);
    expect(section.bars).toBeGreaterThan(0);
    total += section.bars;
  }
  expect(track.loopStartBar).toBeGreaterThanOrEqual(0);
  expect(track.loopStartBar).toBeLessThan(total);
  expect(track.chords.length).toBeGreaterThan(0);
  const steps = [...track.kick, ...track.snare, ...track.hat,
    ...track.bass.map(([at]) => at), ...track.lead.map(([at]) => at)];
  for (const step of steps) {
    expect(Number.isInteger(step)).toBe(true);
    expect(step).toBeGreaterThanOrEqual(0);
    expect(step).toBeLessThan(track.beatsPerBar * 4);
  }
});

it.each(TRACKS)("$name maps all nine reveals to ascending scale degrees", track => {
  const notes = Array.from({ length: 9 }, (_, i) => pitch(track, i, 3));
  expect(notes[7]).toBeCloseTo(notes[0]! * 2);
  expect(notes[8]).toBeCloseTo(notes[1]! * 2);
  for (let i = 1; i < notes.length; i++) expect(notes[i]).toBeGreaterThan(notes[i - 1]!);
  expect(pitch(track, -1)).toBeCloseTo(pitch(track, 6) / 2);
});
