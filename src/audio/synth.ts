export function level(destination: AudioNode, value = 1) {
  const node = destination.context.createGain();
  node.gain.value = value;
  node.connect(destination);
  return node;
}

export function mix(destination: AudioNode) {
  const context = destination.context;
  const limiter = context.createWaveShaper();
  // Unity slope at low levels, smoothly bounded below full scale even on bursts.
  limiter.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const x = 4 * (i / 2048 - 1);
    return 0.95 * Math.tanh(x / 0.95);
  });
  limiter.connect(destination);
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 8;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.16;
  compressor.connect(level(limiter, 0.25));
  const master = level(compressor, 0.8);
  return { master, music: level(master, 0.8), effects: level(master, 0.8) };
}

export class Synth {
  private noise: AudioBuffer;

  constructor(private context: BaseAudioContext) {
    this.noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
  }

  private envelope(out: AudioNode, time: number, duration: number, peak: number, attack: number) {
    const node = level(out, 0);
    node.gain.setValueAtTime(0, time);
    node.gain.linearRampToValueAtTime(peak, time + attack);
    if (attack > 0.1) node.gain.linearRampToValueAtTime(peak * 0.55, time + duration * 0.4);
    node.gain.exponentialRampToValueAtTime(0.00001, time + duration);
    return node;
  }

  tone(out: AudioNode, time: number, frequency: number, duration: number, peak: number,
       wave: OscillatorType = "sine", endFrequency = frequency, attack = 0.004) {
    if (peak <= 0) return;
    const source = this.context.createOscillator();
    source.type = wave;
    source.frequency.setValueAtTime(frequency, time);
    if (frequency !== endFrequency) {
      source.frequency.exponentialRampToValueAtTime(endFrequency, time + duration * 0.42);
    }
    source.connect(this.envelope(out, time, duration, peak, attack));
    source.start(time);
    source.stop(time + duration);
  }

  burst(out: AudioNode, time: number, center: number, duration: number, peak: number) {
    if (peak <= 0) return;
    const noise = this.context.createBufferSource();
    noise.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = center;
    filter.Q.value = 0.85;
    noise.connect(filter).connect(this.envelope(out, time, duration, peak, 0.002));
    noise.start(time, Math.random() * (1 - duration));
    noise.stop(time + duration);
  }
}
