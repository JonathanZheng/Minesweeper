import { vi } from "vitest";

function parameter() {
  return {
    value: 0, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}

export function audioContext() {
  const starts: number[] = [];
  const node = () => ({
    context,
    connect: (target: unknown) => target,
    disconnect: vi.fn(),
  });
  const source = () => ({
    ...node(), frequency: parameter(),
    start: (at: number) => starts.push(at), stop: vi.fn(),
  });
  const context = {
    currentTime: 1, sampleRate: 8000, baseLatency: 0, outputLatency: 0,
    state: "running",
    suspend: vi.fn(async () => { context.state = "suspended"; }),
    resume: vi.fn(async () => { context.state = "running"; }),
    get destination() { return node(); },
    createGain: vi.fn(() => ({ ...node(), gain: parameter() })),
    createOscillator: vi.fn(source),
    createBufferSource: vi.fn(source),
    createBiquadFilter: vi.fn(() => ({ ...node(), Q: parameter(), frequency: parameter() })),
    createDynamicsCompressor: vi.fn(() => ({
      ...node(), threshold: parameter(), knee: parameter(), ratio: parameter(),
      attack: parameter(), release: parameter(),
    })),
    createWaveShaper: vi.fn(node),
    createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(8000) })),
  };
  return { context, starts };
}
