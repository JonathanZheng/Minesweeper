/**
 * Audio and beat contracts. The Web Audio clock (AudioContext.currentTime) is
 * the single source of truth for time. Never schedule gameplay or visuals with
 * setTimeout, setInterval or requestAnimationFrame timestamps.
 */

export type SectionName = "intro" | "build" | "drop" | "break" | "outro";

export interface TrackSection {
  name: SectionName;
  startBar: number;
  bars: number;
}

export interface TrackMeta {
  id: string;
  name: string;
  bpm: number;
  beatsPerBar: number;
  /** Looping tracks repeat from loopStartBar once the last section ends. */
  loopStartBar: number;
  sections: TrackSection[];
}

export type Subdivision = 1 | 2 | 4 | 8;

export type TimingGrade = "perfect" | "good" | "off";

export interface TimingResult {
  /** Signed seconds from the nearest beat. Negative means early. */
  errorSeconds: number;
  grade: TimingGrade;
}

export interface BeatTick {
  /** Beats since track start, integer. */
  beat: number;
  bar: number;
  beatInBar: number;
  /** AudioContext time at which this beat sounds. */
  audioTime: number;
}

export interface BeatClock {
  readonly bpm: number;
  /** AudioContext.currentTime, plus output latency compensation. */
  now(): number;
  /** Fractional beats since track start. */
  beatPosition(): number;
  /** 0 at a beat, rising to 1 just before the next beat. */
  beatPhase(): number;
  /** Next audio time on the given subdivision grid, strictly after now(). */
  nextSubdivisionTime(subdivision: Subdivision): number;
  /** Grade an audio time against the nearest beat. Windows: perfect 45ms, good 90ms. */
  grade(audioTime: number): TimingResult;
  currentSection(): SectionName;
  /** Subscribe to beat ticks, fired within one frame of the beat sounding. */
  onBeat(listener: (tick: BeatTick) => void): () => void;
  onSection(listener: (section: SectionName) => void): () => void;
}

export type SfxName =
  | "reveal"
  | "cascade"
  | "flag"
  | "unflag"
  | "chord"
  | "mineHit"
  | "lifeLost"
  | "comboUp"
  | "comboBreak"
  | "gameOver"
  | "uiMove"
  | "uiSelect";

export interface SfxOptions {
  /** For reveal: the cell number 0 to 8, mapped to a scale degree in the track key. */
  value?: number;
  /** 0 to 1. */
  intensity?: number;
  /** Quantise the sound to the next grid point. Default 4 (sixteenth notes in 4/4). */
  quantise?: Subdivision | "none";
}

export interface AudioEngine {
  readonly clock: BeatClock;
  /** Must be called from a user gesture to unlock the AudioContext. */
  unlock(): Promise<void>;
  loadTrack(meta: TrackMeta): Promise<void>;
  start(): void;
  /** Freeze music and grading time. Effects requested while paused are discarded. */
  pause(): void;
  /** Continue from the paused beat, or do nothing if playback is already active. */
  resume(): Promise<void>;
  stop(): void;
  playSfx(name: SfxName, options?: SfxOptions): void;
  /** 0 calm to 1 danger. Drives layer mixing. */
  setIntensity(value: number): void;
  setMasterVolume(value: number): void;
  setMusicVolume(value: number): void;
  setSfxVolume(value: number): void;
}

/** A prepared track. Its clock supplies tempo, fractional beat position and ticks. */
export interface MusicSource {
  readonly clock: BeatClock;
  /** Start or resume from a user gesture after audio unlock. Safe during playback. */
  play(): Promise<void>;
  /** Freeze playback and the grading clock together. No effect before first play. */
  pause(): void;
}
