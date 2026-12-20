import type { SectionName, TrackMeta } from "../contracts/audio";

export interface Track extends TrackMeta {
  key: string;
  root: number; // Bass tonic in MIDI notes
  scale: readonly number[];
  chords: number[]; // Scale degrees, one per bar
  kick: number[];
  snare: number[];
  hat: number[];
  // Sixteenth step, degree relative to chord, length in sixteenths
  bass: [number, number, number][];
  lead: [number, number][];
  leadWave: OscillatorType;
}

const minor = [0, 2, 3, 5, 7, 8, 10];
const dorian = [0, 2, 3, 5, 7, 9, 10];
const phrygian = [0, 1, 3, 5, 7, 8, 10];
const names: SectionName[] = ["intro", "build", "drop", "break", "outro"];

function arrangement(lengths: [number, number, number, number, number]) {
  let startBar = 0;
  const sections = lengths.map((bars, i) => {
    const section = { name: names[i]!, startBar, bars };
    startBar += bars;
    return section;
  });
  return { beatsPerBar: 4, loopStartBar: lengths[0], sections };
}

export const TRACKS: Track[] = [
  {
    id: "bedrock", name: "Bedrock", bpm: 96, key: "D minor", root: 38, scale: minor,
    ...arrangement([2, 4, 8, 4, 2]),
    chords: [0, -2, -1, -3],
    kick: [0, 3, 7, 10], snare: [8], hat: [0, 2, 4, 6, 8, 10, 11, 12, 14],
    bass: [[0, 0, 5], [7, 4, 2], [10, 0, 4], [15, 2, 1]],
    lead: [[0, 4], [3, 7], [6, 2], [10, 4], [14, 0]],
    leadWave: "triangle",
  },
  {
    id: "prism", name: "Prism", bpm: 118, key: "A Dorian", root: 33, scale: dorian,
    ...arrangement([4, 4, 12, 4, 4]),
    chords: [0, 3, 5, 3],
    kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 6, 10, 14],
    bass: [[2, 0, 2], [6, 7, 2], [10, 0, 2], [14, 4, 2]],
    lead: [[0, 0], [2, 2], [4, 4], [6, 6], [8, 7], [10, 6], [12, 4], [14, 2]],
    leadWave: "sine",
  },
  {
    id: "switchback", name: "Switchback", bpm: 140, key: "F# minor", root: 42, scale: minor,
    ...arrangement([4, 8, 12, 4, 4]),
    chords: [0, -2, -4, -1],
    kick: [0, 4, 7, 10, 12], snare: [4, 12, 15], hat: [0, 2, 3, 6, 8, 9, 10, 12, 14],
    bass: [[0, 0, 2], [3, 4, 1], [5, 0, 2], [8, 7, 1], [11, 2, 2], [14, 4, 2]],
    lead: [[1, 7], [3, 4], [6, 2], [7, 4], [9, 7], [12, 9], [15, 4]],
    leadWave: "sawtooth",
  },
  {
    id: "tripwire", name: "Tripwire", bpm: 160, key: "E Phrygian", root: 40, scale: phrygian,
    ...arrangement([4, 8, 16, 4, 4]),
    chords: [0, 1, 0, -1],
    kick: [0, 2, 6, 8, 11, 14], snare: [4, 12], hat: [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15],
    bass: [[0, 0, 3], [4, 7, 1], [6, 0, 2], [8, 4, 2], [11, 0, 3], [15, 7, 1]],
    lead: [[0, 0], [1, 1], [3, 4], [4, 7], [6, 1], [8, 0], [9, 4], [11, 7], [12, 8], [14, 7]],
    leadWave: "square",
  },
];

export function pitch(track: Track, degree: number, octaves = 0): number {
  const size = track.scale.length;
  const octave = Math.floor(degree / size);
  const midi = track.root + 12 * (octave + octaves) + track.scale[degree - octave * size]!;
  return 440 * 2 ** ((midi - 69) / 12);
}
