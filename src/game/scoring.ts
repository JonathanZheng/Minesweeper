import type { TimingGrade } from "../contracts/audio";
import type { BeatMode } from "../contracts/events";

export const initialChain = { combo: 0, perfect: 0, hintFree: 0, multiplier: 1 };
export function scoreMove(
  previous: typeof initialChain,
  mode: BeatMode,
  grade: TimingGrade,
  chord: boolean,
  opened: number,
) {
  const onBeat = mode !== "soft" && grade !== "off";
  const combo = previous.combo + 1;
  const perfect = onBeat && grade === "perfect" ? previous.perfect + 1 : 0;
  const hintFree = previous.hintFree + 1;
  const multiplier = Math.min(3, 1 + Math.floor(combo / 4));
  const awards = hintFree % 10 === 0 ? [{ name: "Independent", points: 100 }] : [];
  const points =
    ((chord ? 25 : 10) + 5 * (opened - 1)) * multiplier + (onBeat ? 5 : 0) +
    awards.reduce((sum, r) => sum + r.points, 0);
  return { chain: { combo, perfect, hintFree, multiplier }, points, awards, onBeat };
}
