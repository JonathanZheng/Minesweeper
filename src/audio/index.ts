import type { AudioEngine, MusicSource, TrackMeta } from "../contracts/audio";
import { Transport } from "./clock";
import { effect } from "./effects";
import { musicLayers, scheduleStep } from "./music";
import { level, mix, Synth } from "./synth";
import { TRACKS } from "./tracks";

export { TRACKS, type Track } from "./tracks";

export const MAX_QUANTISE_WAIT_SECONDS = 0.07;
export const DEFAULT_MUSIC_INTENSITY = 0.7;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function createAudioEngine(
  context = new AudioContext(),
  output: AudioNode = context.destination,
): AudioEngine & MusicSource & {
  setMaxQuantiseWait(seconds: number): void;
  setMusicIntensityOnBeat(value: number): void;
} {
  let track = TRACKS[0]!;
  const clock = new Transport(context, track);
  const synth = new Synth(context);
  const { music, effects, master } = mix(output);
  let layers = musicLayers(music);
  let sounds = level(effects);
  let intensity = DEFAULT_MUSIC_INTENSITY;
  let pendingIntensity: { value: number; at: number } | undefined;
  let maxQuantiseWait = MAX_QUANTISE_WAIT_SECONDS;
  let wake: number | undefined;
  let frame: number;
  let step = 0;

  let paused = false;
  let resuming: Promise<void> | undefined;

  clock.onBeat((tick) => {
    if (!pendingIntensity || tick.audioTime + 1e-6 < pendingIntensity.at) return;
    intensity = pendingIntensity.value;
    pendingIntensity = undefined;
  });

  function pause() {
    if (wake === undefined || (paused && !resuming)) return;
    paused = true;
    resuming = undefined;
    clock.pause();
    // Web Audio processes suspend and resume requests in order, even on a quick toggle.
    void context.suspend().catch(() => {
      if (context.state === "running" && !resuming) unfreeze();
    });
  }

  function unfreeze() {
    paused = false;
    resuming = undefined;
    clock.resume();
  }

  function resume() {
    if (!paused) return Promise.resolve();
    if (resuming) return resuming;
    const pending = context.resume().then(() => {
      if (resuming === pending) unfreeze();
    }, error => {
      if (resuming === pending) resuming = undefined;
      throw error;
    });
    resuming = pending;
    return pending;
  }

  function schedule() {
    if (paused) return;
    const now = context.currentTime;
    // Skip missed steps after background throttling instead of replaying a burst.
    step = Math.max(step, Math.ceil((now - clock.timeAt(0)) * 4 / clock.period));
    while (clock.timeAt(step / 4) < now + 0.15) {
      scheduleStep(synth, layers, track, step, clock.timeAt(step / 4));
      step++;
    }
  }

  function notify() {
    frame = requestAnimationFrame(notify);
    if (!paused) clock.dispatch();
  }

  function stop() {
    window.clearInterval(wake);
    wake = undefined;
    cancelAnimationFrame(frame);
    if (pendingIntensity) {
      if (pendingIntensity.at <= context.currentTime) intensity = pendingIntensity.value;
      else layers.cancelScheduled(pendingIntensity.at);
      pendingIntensity = undefined;
    }
    if (paused) {
      if (!resuming) void context.resume().catch(() => {});
      unfreeze();
    }
    clock.stop(track);
    // Fade pending notes and their tails, including any scheduled for the future.
    for (const node of [layers.bus, sounds]) {
      node.gain.setTargetAtTime(0, context.currentTime, 0.003);
    }
    const retired = [layers.bus, layers.filter, layers.rhythm, layers.bass, layers.lead, sounds];
    // Only cleanup uses a timeout. Capture this run's nodes before a possible restart.
    window.setTimeout(() => retired.forEach(node => node.disconnect()), 100);
    layers = musicLayers(music);
    sounds = level(effects);
  }

  function setVolume(node: GainNode, value: number) {
    node.gain.setTargetAtTime(clamp(value), context.currentTime, 0.015);
  }

  function start() {
    if (wake !== undefined) return;
    clock.start(context.currentTime + 0.05);
    step = 0;
    layers.setIntensity(intensity);
    schedule();
    wake = window.setInterval(schedule, 25);
    notify();
  }

  return {
    clock,
    async unlock() {
      if (paused) return;
      if (context.state !== "running") await context.resume();
      if (context.state !== "running") throw new Error("Audio could not start. Try unlocking again.");
    },
    async loadTrack(meta: TrackMeta) {
      const preset = TRACKS.find(item => item.id === meta.id);
      if (!preset) throw new Error(`Unknown track: ${meta.id}`);
      // The current presets use sixteen sixteenth steps per bar, all in 4/4.
      if (!(meta.bpm > 0 && Number.isFinite(meta.bpm)) || meta.beatsPerBar !== 4) {
        throw new Error("Tracks require a positive tempo and four beats per bar.");
      }
      track = { ...preset, ...meta };
      stop();
    },
    start,
    // MusicSource callers use play. Existing engine callers keep start and resume.
    play() {
      start();
      return resume();
    },
    pause,
    resume,
    stop,
    playSfx(name, options = {}) {
      if (paused) return;
      const now = context.currentTime;
      let time = now;
      if (wake !== undefined && options.quantise !== "none") {
        const next = clock.nextSubdivisionTime(options.quantise ?? 4, now);
        if (next <= now + maxQuantiseWait) time = next;
      }
      effect(synth, sounds, track, time, name, options);
    },
    setMaxQuantiseWait(seconds) {
      maxQuantiseWait = Math.max(0, seconds);
    },
    setMusicIntensityOnBeat(value) {
      const next = clamp(value);
      const at = clock.nextSubdivisionTime(1, context.currentTime);
      if (pendingIntensity) {
        if (pendingIntensity.at <= context.currentTime) intensity = pendingIntensity.value;
        else layers.cancelScheduled(pendingIntensity.at);
      }
      layers.setIntensity(next, at);
      pendingIntensity = { value: next, at };
    },
    setIntensity(value) {
      if (pendingIntensity) {
        if (pendingIntensity.at > context.currentTime) layers.cancelScheduled(pendingIntensity.at);
        pendingIntensity = undefined;
      }
      intensity = clamp(value);
      layers.setIntensity(intensity);
    },
    setMasterVolume: value => setVolume(master, value),
    setMusicVolume: value => setVolume(music, value),
    setSfxVolume: value => setVolume(effects, value),
  };
}
