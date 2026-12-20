import type { TimingGrade } from "../contracts/audio";
import type { BeatMode } from "../contracts/events";

export const specials = [
  { name: "Perfect run", perfectEvery: 4, points: 100 },
  { name: "Big cascade", minimumOpened: 12, onBeat: true, points: 75 },
  { name: "Rhythm chord", chord: true, onBeat: true, points: 50 },
  { name: "Independent", hintFreeEvery: 10, points: 100 },
];

export const initialChain = { combo: 0, perfect: 0, hintFree: 0, multiplier: 1 };
export function scoreMove(
  previous: typeof initialChain,
  mode: BeatMode,
  grade: TimingGrade,
  chord: boolean,
  opened: number,
) {
  const onBeat = mode !== "soft" && grade !== "off";
  const combo = onBeat ? previous.combo + 1 : 0;
  const perfect = onBeat && grade === "perfect" ? previous.perfect + 1 : 0;
  const hintFree = previous.hintFree + 1;
  const multiplier = Math.min(5, 1 + Math.floor(combo / 4));
  const timing = onBeat ? (grade === "perfect" ? 20 : 10) : 0;
  const awards = specials.filter(
    (rule) =>
      (!rule.onBeat || onBeat) &&
      (!rule.chord || chord) &&
      (!rule.minimumOpened || opened >= rule.minimumOpened) &&
      (!rule.perfectEvery || (perfect > 0 && perfect % rule.perfectEvery === 0)) &&
      (!rule.hintFreeEvery || hintFree % rule.hintFreeEvery === 0),
  );
  const points =
    ((chord ? 25 : 10) + 5 * (opened - 1) + timing) * multiplier +
    awards.reduce((sum, r) => sum + r.points, 0);
  return { chain: { combo, perfect, hintFree, multiplier }, points, awards };
}
