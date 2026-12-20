import type { BeatClock, BeatTick, SectionName, Subdivision, TimingResult, TrackMeta } from "../contracts/audio";

type TimeSource = Pick<AudioContext, "currentTime" | "baseLatency" | "outputLatency">;

export function arrangementBar(track: TrackMeta, bar: number): number {
  const last = track.sections[track.sections.length - 1]!;
  const end = last.startBar + last.bars;
  if (bar < end) return bar;
  return track.loopStartBar + (bar - end) % (end - track.loopStartBar);
}

export function sectionAt(track: TrackMeta, bar: number) {
  const local = arrangementBar(track, bar);
  return track.sections.find(s => local < s.startBar + s.bars)!;
}

export class Transport implements BeatClock {
  private origin = 0;
  private playing = false;
  private frozenTime?: number;
  private nextBeat = 0;
  private section?: SectionName;
  private beats = new Set<(tick: BeatTick) => void>();
  private sections = new Set<(section: SectionName) => void>();

  constructor(private context: TimeSource, private track: TrackMeta) {}

  get bpm() { return this.track.bpm; }
  get period() { return 60 / this.bpm; }

  start(time: number) {
    this.origin = time;
    this.nextBeat = 0;
    this.section = undefined;
    this.playing = true;
  }

  stop(track = this.track) {
    this.playing = false;
    this.track = track;
    this.origin = 0;
  }

  pause() {
    this.frozenTime = this.now();
  }

  resume() {
    this.frozenTime = undefined;
  }

  now() {
    if (this.frozenTime !== undefined) return this.frozenTime;
    // The device is playing samples rendered a little earlier.
    return this.context.currentTime - (this.context.outputLatency || this.context.baseLatency || 0);
  }

  timeAt(beat: number) {
    return this.origin + beat * this.period;
  }

  private positionAt(now: number) {
    const position = Math.max(0, (now - this.origin) / this.period);
    // Avoid reporting the previous beat at an exact grid boundary.
    const rounded = Math.round(position);
    return Math.abs(this.timeAt(rounded) - now) < 0.000001 ? rounded : position;
  }

  beatPosition() { return this.playing ? this.positionAt(this.now()) : 0; }

  beatPhase() { return this.beatPosition() % 1; }

  nextSubdivisionTime(subdivision: Subdivision, after = this.now()) {
    let step = Math.max(0, Math.floor((after - this.origin) * subdivision / this.period));
    while (this.timeAt(step / subdivision) <= after) step++;
    return this.timeAt(step / subdivision);
  }

  grade(audioTime: number): TimingResult {
    const beat = Math.round((audioTime - this.origin) / this.period);
    const nearest = this.timeAt(beat);
    const errorSeconds = audioTime - nearest;
    const inside = (window: number) => audioTime >= nearest - window && audioTime <= nearest + window;
    return { errorSeconds, grade: inside(0.045) ? "perfect" : inside(0.09) ? "good" : "off" };
  }

  currentSection() {
    return sectionAt(this.track, Math.floor(this.beatPosition() / this.track.beatsPerBar)).name;
  }

  onBeat(listener: (tick: BeatTick) => void) {
    this.beats.add(listener);
    return () => { this.beats.delete(listener); };
  }

  onSection(listener: (section: SectionName) => void) {
    this.sections.add(listener);
    return () => { this.sections.delete(listener); };
  }

  // Called once per animation frame. Never derive times from the frame timestamp.
  dispatch() {
    const now = this.now();
    if (!this.playing || this.timeAt(this.nextBeat) > now) return;

    // Frames can stop in a hidden tab. Resync once, without replaying stale ticks.
    const beat = Math.floor(this.positionAt(now));
    const skipped = beat > this.nextBeat;
    this.nextBeat = beat + 1;
    const bar = Math.floor(beat / this.track.beatsPerBar);
    const section = sectionAt(this.track, bar).name;
    const tick = { beat, bar, beatInBar: beat % this.track.beatsPerBar, audioTime: this.timeAt(beat) };
    if (skipped || section !== this.section) {
      this.section = section;
      this.sections.forEach(listener => listener(section));
    }
    this.beats.forEach(listener => listener(tick));
  }
}
