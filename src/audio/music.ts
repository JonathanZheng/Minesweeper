import { arrangementBar, sectionAt } from "./clock";
import { level, Synth } from "./synth";
import { pitch, type Track } from "./tracks";

export function musicLayers(output: AudioNode) {
  const bus = level(output);
  const filter = output.context.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = -3;
  filter.connect(bus);
  const rhythm = level(bus);
  const bass = level(filter);
  const lead = level(filter);
  function setIntensity(amount: number, at = output.context.currentTime) {
    rhythm.gain.setTargetAtTime(Math.min(1, amount * 2), at, 0.025);
    bass.gain.setTargetAtTime(Math.max(0, (amount - 0.2) / 0.8), at, 0.025);
    lead.gain.setTargetAtTime(Math.max(0, (amount - 0.45) / 0.55), at, 0.025);
    filter.frequency.setTargetAtTime(550 * 10 ** amount, at, 0.05);
  }
  function cancelScheduled(at: number) {
    rhythm.gain.cancelScheduledValues(at);
    bass.gain.cancelScheduledValues(at);
    lead.gain.cancelScheduledValues(at);
    filter.frequency.cancelScheduledValues(at);
  }
  rhythm.gain.value = bass.gain.value = lead.gain.value = 0;
  filter.frequency.value = 550;
  return { bus, rhythm, bass, lead, filter, setIntensity, cancelScheduled };
}

type Layers = ReturnType<typeof musicLayers>;

export function scheduleStep(synth: Synth, layers: Layers, track: Track, index: number, time: number) {
  const length = track.beatsPerBar * 4;
  const bar = arrangementBar(track, Math.floor(index / length));
  const section = sectionAt(track, bar);
  const step = index % length;
  const unit = 15 / track.bpm;
  const chord = track.chords[bar % track.chords.length]!;
  const progress = (bar - section.startBar + step / length) / section.bars;
  const weight = {
    intro: 0.25, build: 0.45 + progress * 0.55, drop: 1,
    break: 0, outro: 0.8 * (1 - progress),
  }[section.name];

  if (step % 8 === 0) {
    for (const interval of [0, 2, 4, 6]) {
      synth.tone(layers.filter, time, pitch(track, chord + interval, 2),
        unit * 24, 0.053, "triangle", undefined, unit * 2);
    }
  }
  if (track.hat.includes(step)) {
    const accent = step % 4 === 2;
    synth.burst(layers.bus, time, 7800, accent ? 0.15 : 0.075, accent ? 0.095 : 0.057);
  }
  if (track.kick.includes(step)) {
    synth.tone(layers.rhythm, time, 153, Math.min(0.44, unit * 3), 0.52 * weight, "sine", 43, 0.002);
  }
  if (track.snare.includes(step)) {
    synth.burst(layers.rhythm, time, 2200, 0.23, 0.27 * weight);
    synth.tone(layers.rhythm, time, 215, 0.16, 0.17 * weight, "triangle", 145);
  }
  if (section.name === "build" && progress > 0.75 && step % 2 === 1) {
    synth.burst(layers.rhythm, time, 3200, 0.1, 0.12 * weight);
  }
  for (const [at, degree, duration] of track.bass) {
    if (step === at) {
      synth.tone(layers.bass, time, pitch(track, chord + degree), unit * duration * 1.6,
        0.32 * weight, "triangle", undefined, 0.009);
    }
  }
  for (const [at, degree] of track.lead) {
    if (step !== at || section.name === "intro") continue;
    const frequency = pitch(track, chord + degree, 3);
    const peak = (track.leadWave === "square" ? 0.052 : 0.09) * weight;
    synth.tone(layers.lead, time, frequency, unit * 3, peak, track.leadWave);
    synth.tone(layers.lead, time + unit * 3, frequency, unit * 3, peak * 0.32);
  }
}
