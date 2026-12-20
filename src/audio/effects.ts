import type { SfxName, SfxOptions } from "../contracts/audio";
import { Synth } from "./synth";
import { pitch, type Track } from "./tracks";

export function effect(synth: Synth, out: AudioNode, track: Track, time: number,
                       name: SfxName, options: SfxOptions) {
  const amount = Math.min(1, Math.max(0, options.intensity ?? 1));
  const unit = 15 / track.bpm;
  const phrase = (degrees: number[], spacing: number, duration: number, peak = 0.16, octave = 3) => {
    degrees.forEach((degree, i) => {
      const at = time + spacing * i;
      const frequency = pitch(track, degree, octave);
      synth.tone(out, at, frequency, duration, amount * peak);
      synth.tone(out, at, frequency * 2, duration / 2, amount * peak * 0.22, "triangle");
    });
  };
  switch (name) {
    case "reveal":
      phrase([Math.round(Math.max(0, Math.min(8, options.value ?? 0)))], 0, 0.34);
      break;
    case "cascade": phrase([0, 2, 4, 7, 9], unit / 2, 0.35, 0.1); break;
    case "flag": phrase([2, 6], unit / 2, 0.25); break;
    case "unflag": phrase([6, 2], unit / 2, 0.19); break;
    case "chord": phrase([0, 2, 4, 7], 0, 0.5, 0.095); break;
    case "mineHit":
      synth.tone(out, time, 135, 0.58, amount * 0.56, "sine", 36);
      synth.burst(out, time, 680, 0.43, amount * 0.45);
      break;
    case "lifeLost":
      synth.burst(out, time, 420, 0.28, amount * 0.38);
      synth.tone(out, time, pitch(track, 4, 2), 0.7, amount * 0.4, "triangle", pitch(track, 0));
      break;
    case "comboUp": phrase([0, 4, 7, 11], unit / 2, 0.4); break;
    case "comboBreak": phrase([7, 4, 2, 0], unit / 2, 0.36, 0.2, 2); break;
    case "gameOver": phrase([7, 6, 4, 2, 0], unit * 2, 1.1, 0.22, 2); break;
    case "uiMove": phrase([4], 0, 0.08, 0.075); break;
    case "uiSelect": phrase([4, 7], unit / 2, 0.2, 0.11); break;
  }
}
