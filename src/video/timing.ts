import { round3 } from "../util/round.js";
import { mean, std } from "./num.js";
import type { Track } from "./track.js";

/** A frame counts as a repeat of the one before when almost nothing differs (compression noise is below this). */
const REPEAT = 0.0012;
/** A hold is a run of repeats this long (seconds): a still picture, or a frozen frame. */
const MIN_HOLD = 0.25;

export interface Timing {
  /** Stretches where the picture does not change at all. Natural for a still scene; a freeze frame when the picture moved before and after. */
  holds: { t0: number; t1: number }[];
  /** The frame rate the pictures really change at, when a regular pattern of repeated frames shows the video was made at a lower rate (24 in a 30 fps file). */
  sourceFps: number | null;
}

/** Repeated frames of a video: freezes, and the pattern that gives away a lower source rate. */
export function readTiming(track: Track, timeOf: (i: number) => number): Timing {
  const repeated: boolean[] = [];
  for (let i = 0; i < track.count; i++) repeated.push(i > 0 && (track.pix[i] as number) < REPEAT);
  const holds: Timing["holds"] = [];
  let i = 1;
  while (i < track.count) {
    if (!repeated[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < track.count && repeated[j + 1]) j++;
    if ((j - i + 1) / track.fps >= MIN_HOLD) holds.push({ t0: round3(timeOf(i - 1)), t1: round3(timeOf(j)) });
    i = j + 1;
  }
  // single repeated frames at a steady spacing: the source ran slower than the file
  const singles: number[] = [];
  for (let k = 1; k < track.count - 1; k++) if (repeated[k] && !repeated[k - 1] && !repeated[k + 1]) singles.push(k);
  let sourceFps: number | null = null;
  if (singles.length >= 4) {
    const gaps = singles.slice(1).map((k, n) => k - (singles[n] as number));
    const spacing = mean(gaps);
    if (std(gaps) / spacing < 0.15 && spacing >= 2 && singles.length / track.count >= 0.08) {
      const raw = track.fps * (1 - 1 / spacing);
      // snap to the usual rates
      const usual = [12, 15, 20, 24, 25, 30, 48, 50];
      const near = usual.reduce((a, b) => (Math.abs(b - raw) < Math.abs(a - raw) ? b : a));
      sourceFps = Math.abs(near - raw) <= 1.2 ? near : Math.round(raw * 10) / 10;
    }
  }
  return { holds, sourceFps };
}
