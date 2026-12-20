import type { AudioEngine, TrackMeta } from "../contracts/audio";
import { Transport } from "./clock";
import { effect } from "./effects";
import { musicLayers, scheduleStep } from "./music";
import { level, mix, Synth } from "./synth";
import { TRACKS } from "./tracks";

export { TRACKS, type Track } from "./tracks";

export const MAX_QUANTISE_WAIT_SECONDS = 0.07;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function createAudioEngine(
  context = new AudioContext(),
  output: AudioNode = context.destination,
): AudioEngine & { setMaxQuantiseWait(seconds: number): void } {
  let track = TRACKS[0]!;
  const clock = new Transport(context, track);
  const synth = new Synth(context);
  const { music, effects, master } = mix(output);
  let layers = musicLayers(music);
  let sounds = level(effects);
  let intensity = 0.7;
  let maxQuantiseWait = MAX_QUANTISE_WAIT_SECONDS;
  let wake: number | undefined;
  let frame: number;
  let step = 0;

  function schedule() {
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
    clock.dispatch();
  }

  function stop() {
    window.clearInterval(wake);
    wake = undefined;
    cancelAnimationFrame(frame);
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

  return {
    clock,
    async unlock() {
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
    start() {
      if (wake !== undefined) return;
      clock.start(context.currentTime + 0.05);
      step = 0;
      layers.setIntensity(intensity);
      schedule();
      wake = window.setInterval(schedule, 25);
      notify();
    },
    stop,
    playSfx(name, options = {}) {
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
    setIntensity(value) {
      intensity = clamp(value);
      layers.setIntensity(intensity);
    },
    setMasterVolume: value => setVolume(master, value),
    setMusicVolume: value => setVolume(music, value),
    setSfxVolume: value => setVolume(effects, value),
  };
}
